import { Command } from "commander";
import { execSync } from "node:child_process";
import pc from "picocolors";
import {
  addCommonClientOptions,
  handleCommandError,
  resolveCommandContext,
  type BaseClientOptions,
} from "./client/common.js";
import type { Issue, IssueLifecycleGate } from "@paperclipai/shared";

interface QaOptions extends BaseClientOptions {
  base?: string;
  pollInterval?: string;
  timeout?: string;
  sentinelId?: string;
  lensId?: string;
  shieldId?: string;
}

interface Agent {
  id: string;
  name: string;
  role: string;
}

const DEFAULT_POLL_MS = 30_000;
const DEFAULT_TIMEOUT_MS = 600_000; // 10 min

function resolveGitBase(preferred: string): string {
  try {
    execSync(`git rev-parse --verify ${preferred}`, { encoding: "utf8", stdio: "pipe" });
    return preferred;
  } catch {
    // fallback: try common base branch names
    for (const candidate of ["master", "develop"]) {
      try {
        execSync(`git rev-parse --verify ${candidate}`, { encoding: "utf8", stdio: "pipe" });
        return candidate;
      } catch { /* skip */ }
    }
    return "HEAD~1";
  }
}

function gitDiffStat(base: string): { summary: string; fileCount: number } {
  try {
    const resolved = resolveGitBase(base);
    const stat = execSync(`git diff --stat ${resolved}`, { encoding: "utf8" }).trim();
    const lines = stat.split("\n").filter(Boolean);
    const fileCount = Math.max(lines.length - 1, 0); // last line is summary
    return { summary: stat, fileCount };
  } catch {
    return { summary: "(no git diff available)", fileCount: 0 };
  }
}

function currentBranch(): string {
  try {
    return execSync("git rev-parse --abbrev-ref HEAD", { encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function statusIcon(status: string): string {
  switch (status) {
    case "passed": return pc.green("PASSED");
    case "skipped": return pc.yellow("SKIPPED");
    case "failed": return pc.red("FAILED");
    case "pending": return pc.dim("PENDING");
    default: return status;
  }
}

export function registerQaCommand(program: Command): void {
  addCommonClientOptions(
    program
      .command("qa")
      .description("Run QA pipeline: create issue with gates, wake agents, poll results")
      .option("-C, --company-id <id>", "Company ID")
      .option("--base <ref>", "Git ref to diff against", "main")
      .option("--poll-interval <ms>", "Poll interval in ms", String(DEFAULT_POLL_MS))
      .option("--timeout <ms>", "Max wait time in ms", String(DEFAULT_TIMEOUT_MS))
      .option("--sentinel-id <id>", "Agent ID for tests_pass gate (overrides auto-detect)")
      .option("--lens-id <id>", "Agent ID for review_approved gate (overrides auto-detect)")
      .option("--shield-id <id>", "Agent ID for security gate (overrides auto-detect)")
      .action(async (opts: QaOptions) => {
        try {
          await runQa(opts);
        } catch (err) {
          handleCommandError(err);
        }
      }),
    { includeCompany: false },
  );
}

async function runQa(opts: QaOptions): Promise<void> {
  const ctx = resolveCommandContext(opts, { requireCompany: true });
  const companyId = ctx.companyId!;
  const base = opts.base ?? "main";
  const pollInterval = Number(opts.pollInterval) || DEFAULT_POLL_MS;
  const timeout = Number(opts.timeout) || DEFAULT_TIMEOUT_MS;

  // 1. Determine what changed
  const branch = currentBranch();
  const diff = gitDiffStat(base);
  console.log(pc.bold(`QA: ${branch} (${diff.fileCount} files vs ${base})`));
  if (diff.summary) {
    console.log(pc.dim(diff.summary));
  }
  console.log();

  // 2. Resolve agent IDs (explicit flags or auto-detect by role)
  const agentMap = await resolveAgents(ctx, companyId, opts);

  // 3. Create issue
  console.log("Creating QA issue...");
  const issue = await ctx.api.post<Issue>(`/api/companies/${companyId}/issues`, {
    title: `QA: ${branch} (${diff.fileCount} files)`,
    description: `Automated QA pipeline for branch \`${branch}\`.\n\n\`\`\`\n${diff.summary}\n\`\`\``,
    status: "todo",
    priority: "high",
  });
  if (!issue) throw new Error("Failed to create issue");
  console.log(`  ${pc.green(issue.identifier)} created`);

  // 4. Create gates
  const gateConfigs = [
    {
      gateType: "tests_pass" as const,
      label: "tests_pass",
      agentId: agentMap.sentinel,
      agentLabel: "Sentinel",
    },
    {
      gateType: "review_approved" as const,
      label: "review_approved",
      agentId: agentMap.lens,
      agentLabel: "Lens",
    },
    {
      gateType: "custom" as const,
      label: "security",
      agentId: agentMap.shield,
      agentLabel: "Shield",
    },
  ];

  const createdGates: IssueLifecycleGate[] = [];
  for (const gc of gateConfigs) {
    const gateConfig: Record<string, unknown> = {};
    if (gc.gateType === "custom") gateConfig.name = gc.label;
    if (gc.agentId) gateConfig.assignedAgentId = gc.agentId;

    const gate = await ctx.api.post<IssueLifecycleGate>(
      `/api/issues/${issue.id}/gates`,
      {
        gateType: gc.gateType,
        gateConfig: Object.keys(gateConfig).length > 0 ? gateConfig : null,
      },
    );
    if (gate) {
      createdGates.push(gate);
      const agentSuffix = gc.agentId ? ` → ${gc.agentLabel}` : "";
      console.log(`  Gate: ${gc.label}${agentSuffix}`);
    }
  }

  if (createdGates.length === 0) {
    console.log(pc.yellow("No gates created. Exiting."));
    return;
  }

  // 5. Transition to self_verified → triggers agent wakeups
  // in_progress requires an assignee — pick the first available sentinel (or any agent)
  const assigneeId = agentMap.sentinel
    ?? agentMap.lens
    ?? agentMap.shield
    ?? (await findAnyAgent(ctx, companyId));
  console.log("\nSetting status to self_verified...");
  await ctx.api.patch(`/api/issues/${issue.id}`, {
    status: "in_progress",
    ...(assigneeId ? { assigneeAgentId: assigneeId } : {}),
  });
  await ctx.api.patch(`/api/issues/${issue.id}`, { status: "self_verified" });
  console.log(pc.green("Agents notified. Waiting for results...\n"));

  // 6. Poll gates
  const startTime = Date.now();
  let lastPrintedStates: string[] = [];

  while (Date.now() - startTime < timeout) {
    const gates = await ctx.api.get<IssueLifecycleGate[]>(`/api/issues/${issue.id}/gates`);
    if (!gates) break;

    const currentStates = gates.map((g) => `${g.gateType}:${g.status}`);
    const statesChanged = JSON.stringify(currentStates) !== JSON.stringify(lastPrintedStates);

    if (statesChanged) {
      for (const g of gates) {
        const label = g.gateType === "custom"
          ? (g.gateConfig as Record<string, unknown> | null)?.name as string ?? "custom"
          : g.gateType;
        const detail = g.resultDetail
          ? ` — ${(g.resultDetail as Record<string, unknown>).summary ?? JSON.stringify(g.resultDetail)}`
          : "";
        console.log(`  ${statusIcon(g.status)} ${label}${detail}`);
      }
      lastPrintedStates = currentStates;
    }

    const allResolved = gates.every(
      (g) => g.status === "passed" || g.status === "skipped" || g.status === "failed",
    );

    if (allResolved) {
      const passed = gates.filter((g) => g.status === "passed" || g.status === "skipped").length;
      const failed = gates.filter((g) => g.status === "failed").length;
      console.log(`\nQA: ${passed}/${gates.length} passed, ${failed} failed`);
      process.exit(failed > 0 ? 1 : 0);
    }

    await sleep(pollInterval);
  }

  console.log(pc.red("\nTimeout waiting for gates to resolve."));
  process.exit(1);
}

async function resolveAgents(
  ctx: { api: { get: <T>(path: string) => Promise<T | null> }; companyId?: string },
  companyId: string,
  opts: QaOptions,
): Promise<{ sentinel?: string; lens?: string; shield?: string }> {
  // Use explicit IDs if provided
  if (opts.sentinelId || opts.lensId || opts.shieldId) {
    return {
      sentinel: opts.sentinelId,
      lens: opts.lensId,
      shield: opts.shieldId,
    };
  }

  // Auto-detect by role
  try {
    const allAgents = await ctx.api.get<Agent[]>(`/api/companies/${companyId}/agents`);
    if (!allAgents) return {};

    const byRole = (role: string) => allAgents.find((a) => a.role === role)?.id;
    return {
      sentinel: byRole("sentinel"),
      lens: byRole("lens"),
      shield: byRole("shield"),
    };
  } catch {
    return {};
  }
}

async function findAnyAgent(
  ctx: { api: { get: <T>(path: string) => Promise<T | null> } },
  companyId: string,
): Promise<string | undefined> {
  try {
    const allAgents = await ctx.api.get<Agent[]>(`/api/companies/${companyId}/agents`);
    return allAgents?.[0]?.id;
  } catch {
    return undefined;
  }
}
