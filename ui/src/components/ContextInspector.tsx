import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { formatTokens } from "@/lib/utils";
import type { HeartbeatRun } from "@paperclipai/shared";

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

interface UsageData {
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number;
  costUsd: number | null;
  model?: string;
}

interface ContextSection {
  label: string;
  key: string;
  value: string | number | boolean | null;
}

/* ------------------------------------------------------------------ */
/*  Main component                                                     */
/* ------------------------------------------------------------------ */

interface ContextInspectorProps {
  run: HeartbeatRun;
  className?: string;
}

export function ContextInspector({ run, className }: ContextInspectorProps) {
  const { t } = useTranslation();
  const usage = useMemo(() => parseUsage(run.usageJson), [run.usageJson]);
  const contextSections = useMemo(
    () => parseContextSnapshot(run.contextSnapshot),
    [run.contextSnapshot],
  );
  const totalTokens = usage.inputTokens + usage.outputTokens;

  return (
    <div className={cn("space-y-6", className)}>
      {/* Token Usage Breakdown */}
      <section>
        <h3 className="text-sm font-medium mb-3">{t("components.contextInspector.tokenUsage")}</h3>
        {totalTokens > 0 ? (
          <div className="space-y-3">
            {/* Stacked bar */}
            <TokenBar usage={usage} />

            {/* Token stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <TokenStat
                label={t("components.contextInspector.input")}
                value={usage.inputTokens}
                color="bg-blue-500"
                percentage={totalTokens > 0 ? (usage.inputTokens / totalTokens) * 100 : 0}
              />
              <TokenStat
                label={t("components.contextInspector.output")}
                value={usage.outputTokens}
                color="bg-violet-500"
                percentage={totalTokens > 0 ? (usage.outputTokens / totalTokens) * 100 : 0}
              />
              <TokenStat
                label={t("components.contextInspector.cached")}
                value={usage.cachedInputTokens}
                color="bg-emerald-500"
                percentage={usage.inputTokens > 0 ? (usage.cachedInputTokens / usage.inputTokens) * 100 : 0}
                percentageLabel={t("components.contextInspector.ofInput")}
              />
              <TokenStat
                label={t("components.contextInspector.cost")}
                value={usage.costUsd != null ? `$${usage.costUsd.toFixed(4)}` : "—"}
                color="bg-amber-500"
              />
            </div>

            {/* Model info */}
            {usage.model && (
              <p className="text-xs text-muted-foreground">
                {t("components.contextInspector.modelLabel")} <span className="font-mono">{usage.model}</span>
              </p>
            )}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{t("components.contextInspector.noUsage")}</p>
        )}
      </section>

      {/* Context Snapshot */}
      <section>
        <h3 className="text-sm font-medium mb-3">{t("components.contextInspector.contextSnapshot")}</h3>
        {contextSections.length > 0 ? (
          <div className="border border-border rounded-lg overflow-hidden">
            {contextSections.map((section, i) => (
              <div
                key={section.key}
                className={cn(
                  "flex items-start gap-3 px-3 py-2 text-xs",
                  i > 0 && "border-t border-border/50",
                )}
              >
                <span className="text-muted-foreground font-mono shrink-0 min-w-[160px]">
                  {t(`components.contextInspector.label_${section.key}`, { defaultValue: section.label })}
                </span>
                <span className="font-mono break-all">
                  {section.value != null ? String(section.value) : "—"}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{t("components.contextInspector.noSnapshot")}</p>
        )}
      </section>

      {/* Raw Context JSON */}
      {run.contextSnapshot && Object.keys(run.contextSnapshot).length > 0 && (
        <section>
          <h3 className="text-sm font-medium mb-3">{t("components.contextInspector.rawContext")}</h3>
          <pre className="text-xs font-mono bg-muted/50 rounded-md p-3 overflow-x-auto max-h-60 whitespace-pre-wrap break-all">
            {JSON.stringify(run.contextSnapshot, null, 2)}
          </pre>
        </section>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Token Stacked Bar                                                  */
/* ------------------------------------------------------------------ */

function TokenBar({ usage }: { usage: UsageData }) {
  const { t } = useTranslation();
  const total = usage.inputTokens + usage.outputTokens;
  if (total === 0) return null;

  const inputPct = (usage.inputTokens / total) * 100;
  const outputPct = (usage.outputTokens / total) * 100;
  // Cached is a subset of input — show as overlay
  const cachedPct = usage.inputTokens > 0
    ? (usage.cachedInputTokens / total) * 100
    : 0;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{t("components.contextInspector.totalTokens", { value: formatTokens(total) })}</span>
        {usage.cachedInputTokens > 0 && (
          <span>{t("components.contextInspector.cachedSummary", { value: formatTokens(usage.cachedInputTokens), percent: ((usage.cachedInputTokens / usage.inputTokens) * 100).toFixed(0) })}</span>
        )}
      </div>

      {/* Stacked bar */}
      <div className="h-6 w-full rounded-md overflow-hidden bg-muted/30 flex relative">
        {/* Input tokens bar */}
        <div
          className="h-full bg-blue-500/80 transition-all relative"
          style={{ width: `${inputPct}%` }}
          title={t("components.contextInspector.barInputTitle", { tokens: formatTokens(usage.inputTokens), percent: inputPct.toFixed(1) })}
        >
          {/* Cached overlay within input */}
          {cachedPct > 0 && (
            <div
              className="absolute inset-y-0 left-0 bg-emerald-500/60"
              style={{ width: `${(usage.cachedInputTokens / usage.inputTokens) * 100}%` }}
              title={t("components.contextInspector.barCachedTitle", { tokens: formatTokens(usage.cachedInputTokens) })}
            />
          )}
        </div>

        {/* Output tokens bar */}
        <div
          className="h-full bg-violet-500/80 transition-all"
          style={{ width: `${outputPct}%` }}
          title={t("components.contextInspector.barOutputTitle", { tokens: formatTokens(usage.outputTokens), percent: outputPct.toFixed(1) })}
        />
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 text-[10px] text-muted-foreground">
        <LegendItem color="bg-blue-500" label={t("components.contextInspector.input")} />
        <LegendItem color="bg-violet-500" label={t("components.contextInspector.output")} />
        {usage.cachedInputTokens > 0 && (
          <LegendItem color="bg-emerald-500" label={t("components.contextInspector.cached")} />
        )}
      </div>
    </div>
  );
}

function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <span className={cn("h-2 w-2 rounded-sm", color)} />
      {label}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/*  Token Stat Card                                                    */
/* ------------------------------------------------------------------ */

function TokenStat({
  label,
  value,
  color,
  percentage,
  percentageLabel,
}: {
  label: string;
  value: number | string;
  color: string;
  percentage?: number;
  percentageLabel?: string;
}) {
  const { t } = useTranslation();
  return (
    <div className="rounded-md border border-border p-2.5">
      <div className="flex items-center gap-1.5 mb-1">
        <span className={cn("h-2 w-2 rounded-sm", color)} />
        <span className="text-[10px] text-muted-foreground uppercase tracking-wider">{label}</span>
      </div>
      <p className="text-sm font-medium tabular-nums">
        {typeof value === "number" ? formatTokens(value) : value}
      </p>
      {percentage != null && percentage > 0 && (
        <p className="text-[10px] text-muted-foreground tabular-nums">
          {percentage.toFixed(1)}% {percentageLabel ?? t("components.contextInspector.ofTotal")}
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Parsers                                                            */
/* ------------------------------------------------------------------ */

function parseUsage(usageJson: Record<string, unknown> | null): UsageData {
  if (!usageJson) {
    return { inputTokens: 0, outputTokens: 0, cachedInputTokens: 0, costUsd: null };
  }
  return {
    inputTokens: asNumber(usageJson.inputTokens ?? usageJson.input_tokens) ?? 0,
    outputTokens: asNumber(usageJson.outputTokens ?? usageJson.output_tokens) ?? 0,
    cachedInputTokens: asNumber(usageJson.cachedInputTokens ?? usageJson.cached_input_tokens) ?? 0,
    costUsd: asNumber(usageJson.costUsd ?? usageJson.cost_usd) ?? null,
    model: typeof usageJson.model === "string" ? usageJson.model : undefined,
  };
}

function asNumber(v: unknown): number | null {
  if (typeof v === "number") return v;
  if (typeof v === "string") {
    const n = Number(v);
    return Number.isNaN(n) ? null : n;
  }
  return null;
}

function parseContextSnapshot(ctx: Record<string, unknown> | null): ContextSection[] {
  if (!ctx) return [];

  const sections: ContextSection[] = [];

  // Wake context
  if (ctx.wakeReason) sections.push({ label: "Wake Reason", key: "wakeReason", value: String(ctx.wakeReason) });
  if (ctx.wakeSource) sections.push({ label: "Wake Source", key: "wakeSource", value: String(ctx.wakeSource) });
  if (ctx.wakeTriggerDetail) sections.push({ label: "Trigger Detail", key: "wakeTriggerDetail", value: String(ctx.wakeTriggerDetail) });

  // Task context
  if (ctx.issueId) sections.push({ label: "Issue ID", key: "issueId", value: String(ctx.issueId) });
  if (ctx.taskId) sections.push({ label: "Task ID", key: "taskId", value: String(ctx.taskId) });
  if (ctx.taskKey) sections.push({ label: "Task Key", key: "taskKey", value: String(ctx.taskKey) });
  if (ctx.commentId) sections.push({ label: "Comment ID", key: "commentId", value: String(ctx.commentId) });
  if (ctx.approvalId) sections.push({ label: "Approval ID", key: "approvalId", value: String(ctx.approvalId) });
  if (ctx.approvalStatus) sections.push({ label: "Approval Status", key: "approvalStatus", value: String(ctx.approvalStatus) });

  // Workspace context
  const ws = ctx.paperclipWorkspace as Record<string, unknown> | undefined;
  if (ws) {
    if (ws.cwd) sections.push({ label: "Working Directory", key: "ws.cwd", value: String(ws.cwd) });
    if (ws.source) sections.push({ label: "Workspace Source", key: "ws.source", value: String(ws.source) });
    if (ws.mode) sections.push({ label: "Workspace Mode", key: "ws.mode", value: String(ws.mode) });
    if (ws.repoUrl) sections.push({ label: "Repo URL", key: "ws.repoUrl", value: String(ws.repoUrl) });
    if (ws.branchName) sections.push({ label: "Branch", key: "ws.branchName", value: String(ws.branchName) });
    if (ws.projectId) sections.push({ label: "Project ID", key: "ws.projectId", value: String(ws.projectId) });
  }

  // Runtime services
  if (ctx.paperclipRuntimePrimaryUrl) {
    sections.push({ label: "Primary Service URL", key: "runtimeUrl", value: String(ctx.paperclipRuntimePrimaryUrl) });
  }

  // Any remaining top-level string/number/boolean values
  const handled = new Set([
    "wakeReason", "wakeSource", "wakeTriggerDetail", "issueId", "taskId",
    "taskKey", "commentId", "wakeCommentId", "approvalId", "approvalStatus",
    "paperclipWorkspace", "paperclipWorkspaces", "paperclipRuntimeServices",
    "paperclipRuntimeServiceIntents", "paperclipRuntimePrimaryUrl", "projectId",
  ]);
  for (const [k, v] of Object.entries(ctx)) {
    if (handled.has(k)) continue;
    if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
      sections.push({ label: k, key: k, value: v });
    }
  }

  return sections;
}
