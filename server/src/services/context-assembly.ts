import { and, desc, eq, sql } from "drizzle-orm";
import type { Db } from "@paperclipai/db";
import { agents, companies, issues, projects, goals, agentMemories, activityLog } from "@paperclipai/db";
import type { ContextAssemblyResult, ContextLayer, ContextLayerLevel, ContextSection } from "@paperclipai/shared";

// ---------------------------------------------------------------------------
// Token estimation — approximate by chars / 4
// ---------------------------------------------------------------------------

function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

// ---------------------------------------------------------------------------
// Assembly input
// ---------------------------------------------------------------------------

export interface ContextAssemblyInput {
  companyId: string;
  agentId: string;
  issueId?: string | null;
  projectId?: string | null;
  wakeReason?: string | null;
  maxTokenBudget?: number;
  enabledLayers?: ContextLayerLevel[];
}

const DEFAULT_MAX_BUDGET = 8000;

const DEFAULT_LAYER_BUDGETS: Record<ContextLayerLevel, number> = {
  L0: 500,
  L1: 2000,
  L2: 3000,
  L3: 2500, // remaining budget fills this
};

const ALL_LAYERS: ContextLayerLevel[] = ["L0", "L1", "L2", "L3"];

// ---------------------------------------------------------------------------
// Layer builders
// ---------------------------------------------------------------------------

async function buildL0(db: Db, input: ContextAssemblyInput): Promise<ContextLayer> {
  const sections: ContextSection[] = [];

  const [agent, company] = await Promise.all([
    db.select({ name: agents.name, role: agents.role, capabilities: agents.capabilities })
      .from(agents)
      .where(eq(agents.id, input.agentId))
      .then((rows) => rows[0] ?? null),
    db.select({ name: companies.name, description: companies.description })
      .from(companies)
      .where(eq(companies.id, input.companyId))
      .then((rows) => rows[0] ?? null),
  ]);

  if (agent) {
    const agentDesc = [
      `Agent: ${agent.name}`,
      `Role: ${agent.role}`,
      agent.capabilities ? `Capabilities: ${agent.capabilities}` : null,
    ].filter(Boolean).join("\n");
    sections.push({
      key: "agent_identity",
      content: agentDesc,
      tokenCount: estimateTokens(agentDesc),
      priority: 100,
      source: "agent",
    });
  }

  if (company) {
    const companyDesc = [
      `Company: ${company.name}`,
      company.description ? company.description : null,
    ].filter(Boolean).join("\n");
    sections.push({
      key: "company_context",
      content: companyDesc,
      tokenCount: estimateTokens(companyDesc),
      priority: 90,
      source: "company",
    });
  }

  const tokenCount = sections.reduce((sum, s) => sum + s.tokenCount, 0);
  return {
    level: "L0",
    label: "Identity & Company",
    tokenBudget: DEFAULT_LAYER_BUDGETS.L0,
    tokenCount,
    sections,
  };
}

async function buildL1(db: Db, input: ContextAssemblyInput): Promise<ContextLayer> {
  const sections: ContextSection[] = [];

  if (input.issueId) {
    const issue = await db
      .select({
        title: issues.title,
        description: issues.description,
        status: issues.status,
        priority: issues.priority,
        identifier: issues.identifier,
        parentId: issues.parentId,
      })
      .from(issues)
      .where(and(eq(issues.id, input.issueId), eq(issues.companyId, input.companyId)))
      .then((rows) => rows[0] ?? null);

    if (issue) {
      const issueDesc = [
        `Issue: ${issue.identifier ?? input.issueId}`,
        `Title: ${issue.title}`,
        `Status: ${issue.status} | Priority: ${issue.priority}`,
        issue.description ? `\n${issue.description}` : null,
      ].filter(Boolean).join("\n");
      sections.push({
        key: "current_issue",
        content: issueDesc,
        tokenCount: estimateTokens(issueDesc),
        priority: 100,
        source: "issue",
      });

      // Fetch ancestors (parent chain) — max 3 levels
      if (issue.parentId) {
        const ancestors = await db
          .select({ title: issues.title, identifier: issues.identifier, status: issues.status })
          .from(issues)
          .where(eq(issues.id, issue.parentId))
          .then((rows) => rows[0] ?? null);

        if (ancestors) {
          const ancestorDesc = `Parent: ${ancestors.identifier ?? "?"} — ${ancestors.title} [${ancestors.status}]`;
          sections.push({
            key: "issue_ancestor",
            content: ancestorDesc,
            tokenCount: estimateTokens(ancestorDesc),
            priority: 70,
            source: "issue",
          });
        }
      }
    }
  }

  if (input.wakeReason) {
    const wakeDesc = `Wake reason: ${input.wakeReason}`;
    sections.push({
      key: "wake_reason",
      content: wakeDesc,
      tokenCount: estimateTokens(wakeDesc),
      priority: 80,
      source: "wake",
    });
  }

  const tokenCount = sections.reduce((sum, s) => sum + s.tokenCount, 0);
  return {
    level: "L1",
    label: "Issue & Task Context",
    tokenBudget: DEFAULT_LAYER_BUDGETS.L1,
    tokenCount,
    sections,
  };
}

async function buildL2(db: Db, input: ContextAssemblyInput): Promise<ContextLayer> {
  const sections: ContextSection[] = [];
  const projectId = input.projectId;

  if (projectId) {
    const [project, projectGoal, projectMemories] = await Promise.all([
      db.select({ name: projects.name, description: projects.description, status: projects.status })
        .from(projects)
        .where(and(eq(projects.id, projectId), eq(projects.companyId, input.companyId)))
        .then((rows) => rows[0] ?? null),
      db.select({ title: goals.title, description: goals.description })
        .from(goals)
        .innerJoin(projects, eq(projects.goalId, goals.id))
        .where(and(eq(projects.id, projectId), eq(projects.companyId, input.companyId)))
        .then((rows) => rows[0] ?? null),
      db.select({ content: agentMemories.content, summary: agentMemories.summary })
        .from(agentMemories)
        .where(
          and(
            eq(agentMemories.companyId, input.companyId),
            eq(agentMemories.projectId, projectId),
            eq(agentMemories.scope, "project"),
            eq(agentMemories.archived, false),
          ),
        )
        .orderBy(desc(agentMemories.createdAt))
        .limit(5),
    ]);

    if (project) {
      const projDesc = [
        `Project: ${project.name} [${project.status}]`,
        project.description ? project.description : null,
      ].filter(Boolean).join("\n");
      sections.push({
        key: "project",
        content: projDesc,
        tokenCount: estimateTokens(projDesc),
        priority: 90,
        source: "project",
      });
    }

    if (projectGoal) {
      const goalDesc = [
        `Goal: ${projectGoal.title}`,
        projectGoal.description ? projectGoal.description : null,
      ].filter(Boolean).join("\n");
      sections.push({
        key: "project_goal",
        content: goalDesc,
        tokenCount: estimateTokens(goalDesc),
        priority: 80,
        source: "goal",
      });
    }

    if (projectMemories.length > 0) {
      const memContent = projectMemories
        .map((m) => m.summary ?? m.content.slice(0, 200))
        .join("\n---\n");
      sections.push({
        key: "project_memories",
        content: memContent,
        tokenCount: estimateTokens(memContent),
        priority: 60,
        source: "memory:project",
      });
    }
  }

  const tokenCount = sections.reduce((sum, s) => sum + s.tokenCount, 0);
  return {
    level: "L2",
    label: "Project & Goal",
    tokenBudget: DEFAULT_LAYER_BUDGETS.L2,
    tokenCount,
    sections,
  };
}

async function buildL3(db: Db, input: ContextAssemblyInput, remainingBudget: number): Promise<ContextLayer> {
  const sections: ContextSection[] = [];
  const budget = Math.max(remainingBudget, 500);

  const [privateMemories, recentActivity] = await Promise.all([
    db.select({ content: agentMemories.content, summary: agentMemories.summary, source: agentMemories.source })
      .from(agentMemories)
      .where(
        and(
          eq(agentMemories.companyId, input.companyId),
          eq(agentMemories.agentId, input.agentId),
          eq(agentMemories.archived, false),
          eq(agentMemories.scope, "private"),
        ),
      )
      .orderBy(desc(agentMemories.createdAt))
      .limit(10),
    db.select({
      action: activityLog.action,
      details: activityLog.details,
      createdAt: activityLog.createdAt,
    })
      .from(activityLog)
      .where(
        and(
          eq(activityLog.companyId, input.companyId),
          eq(activityLog.agentId, input.agentId),
        ),
      )
      .orderBy(desc(activityLog.createdAt))
      .limit(5),
  ]);

  if (privateMemories.length > 0) {
    // Prioritize session summaries, then other memories
    const summaries = privateMemories.filter((m) => m.source === "session_summary");
    const other = privateMemories.filter((m) => m.source !== "session_summary");
    const ordered = [...summaries, ...other];

    let memContent = "";
    let tokensSoFar = 0;
    for (const m of ordered) {
      const line = (m.summary ?? m.content.slice(0, 300)) + "\n---\n";
      const lineTokens = estimateTokens(line);
      if (tokensSoFar + lineTokens > budget * 0.7) break;
      memContent += line;
      tokensSoFar += lineTokens;
    }

    if (memContent) {
      sections.push({
        key: "private_memories",
        content: memContent.trimEnd(),
        tokenCount: estimateTokens(memContent),
        priority: 80,
        source: "memory:private",
      });
    }
  }

  if (recentActivity.length > 0) {
    const actContent = recentActivity
      .map((a) => `${a.action}${a.details ? `: ${JSON.stringify(a.details)}` : ""}`)
      .join("\n");
    const actTokens = estimateTokens(actContent);
    if (actTokens <= budget * 0.3) {
      sections.push({
        key: "recent_activity",
        content: actContent,
        tokenCount: actTokens,
        priority: 40,
        source: "activity",
      });
    }
  }

  const tokenCount = sections.reduce((sum, s) => sum + s.tokenCount, 0);
  return {
    level: "L3",
    label: "Agent Memory & Activity",
    tokenBudget: budget,
    tokenCount,
    sections,
  };
}

// ---------------------------------------------------------------------------
// Truncation
// ---------------------------------------------------------------------------

function truncateLayer(layer: ContextLayer): string[] {
  const truncated: string[] = [];
  if (layer.tokenCount <= layer.tokenBudget) return truncated;

  // Sort by priority desc, truncate lowest-priority sections first
  const sorted = [...layer.sections].sort((a, b) => a.priority - b.priority);
  let excess = layer.tokenCount - layer.tokenBudget;

  for (const section of sorted) {
    if (excess <= 0) break;
    const idx = layer.sections.indexOf(section);
    if (idx !== -1) {
      excess -= section.tokenCount;
      layer.tokenCount -= section.tokenCount;
      layer.sections.splice(idx, 1);
      truncated.push(section.key);
    }
  }

  return truncated;
}

// ---------------------------------------------------------------------------
// Main assembler
// ---------------------------------------------------------------------------

export function contextAssemblyService(db: Db) {
  return {
    assemble: async (input: ContextAssemblyInput): Promise<ContextAssemblyResult> => {
      const maxBudget = input.maxTokenBudget ?? DEFAULT_MAX_BUDGET;
      const enabledLayers = input.enabledLayers ?? ALL_LAYERS;
      const warnings: string[] = [];
      const truncatedSections: string[] = [];
      const layers: ContextLayer[] = [];

      let usedTokens = 0;

      if (enabledLayers.includes("L0")) {
        const l0 = await buildL0(db, input);
        truncatedSections.push(...truncateLayer(l0));
        layers.push(l0);
        usedTokens += l0.tokenCount;
      }

      if (enabledLayers.includes("L1")) {
        const l1 = await buildL1(db, input);
        truncatedSections.push(...truncateLayer(l1));
        layers.push(l1);
        usedTokens += l1.tokenCount;
      }

      if (enabledLayers.includes("L2")) {
        const l2 = await buildL2(db, input);
        truncatedSections.push(...truncateLayer(l2));
        layers.push(l2);
        usedTokens += l2.tokenCount;
      }

      if (enabledLayers.includes("L3")) {
        const remaining = maxBudget - usedTokens;
        const l3 = await buildL3(db, input, remaining);
        truncatedSections.push(...truncateLayer(l3));
        layers.push(l3);
        usedTokens += l3.tokenCount;
      }

      if (usedTokens > maxBudget) {
        warnings.push(`Total tokens (${usedTokens}) exceeds budget (${maxBudget})`);
      }

      return {
        layers,
        totalTokens: usedTokens,
        truncatedSections,
        warnings,
      };
    },
  };
}
