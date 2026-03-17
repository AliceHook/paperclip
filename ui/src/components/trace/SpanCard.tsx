import { cn } from "@/lib/utils";
import { formatDuration } from "@/lib/trace-adapter";
import type { TraceSpan, TraceSpanCategory } from "@evilmartians/agent-prism-types";
import {
  ChevronRight,
  ChevronDown,
  Cpu,
  Wrench,
  Bot,
  Link2,
  Search,
  Database,
  Shield,
  Zap,
  Circle,
  AlertCircle,
} from "lucide-react";

/* ---- Category visuals ---- */

const categoryConfig: Record<
  TraceSpanCategory,
  { icon: typeof Cpu; color: string; bg: string; label: string }
> = {
  llm_call: { icon: Cpu, color: "text-violet-600 dark:text-violet-400", bg: "bg-violet-500", label: "LLM" },
  tool_execution: { icon: Wrench, color: "text-blue-600 dark:text-blue-400", bg: "bg-blue-500", label: "Tool" },
  agent_invocation: { icon: Bot, color: "text-cyan-600 dark:text-cyan-400", bg: "bg-cyan-500", label: "Agent" },
  chain_operation: { icon: Link2, color: "text-amber-600 dark:text-amber-400", bg: "bg-amber-500", label: "Chain" },
  retrieval: { icon: Search, color: "text-green-600 dark:text-green-400", bg: "bg-green-500", label: "Retrieval" },
  embedding: { icon: Database, color: "text-pink-600 dark:text-pink-400", bg: "bg-pink-500", label: "Embed" },
  create_agent: { icon: Bot, color: "text-teal-600 dark:text-teal-400", bg: "bg-teal-500", label: "Create" },
  guardrail: { icon: Shield, color: "text-red-600 dark:text-red-400", bg: "bg-red-500", label: "Guard" },
  span: { icon: Circle, color: "text-neutral-500 dark:text-neutral-400", bg: "bg-neutral-500", label: "Span" },
  event: { icon: Zap, color: "text-yellow-600 dark:text-yellow-400", bg: "bg-yellow-500", label: "Event" },
  unknown: { icon: Circle, color: "text-neutral-400", bg: "bg-neutral-400", label: "?" },
};

const statusColors: Record<string, string> = {
  success: "bg-green-500",
  error: "bg-red-500",
  pending: "bg-yellow-500",
  warning: "bg-amber-500",
};

interface SpanCardProps {
  span: TraceSpan;
  level: number;
  selectedSpanId?: string;
  onSpanSelect?: (span: TraceSpan) => void;
  expandedIds: Set<string>;
  onToggleExpand: (id: string) => void;
  /** Timeline range (ms since epoch) */
  timelineStart: number;
  timelineEnd: number;
}

export function SpanCard({
  span,
  level,
  selectedSpanId,
  onSpanSelect,
  expandedIds,
  onToggleExpand,
  timelineStart,
  timelineEnd,
}: SpanCardProps) {
  const hasChildren = span.children && span.children.length > 0;
  const isExpanded = expandedIds.has(span.id);
  const isSelected = selectedSpanId === span.id;

  const cat = categoryConfig[span.type] ?? categoryConfig.unknown;
  const CategoryIcon = cat.icon;

  // Timeline bar position
  const totalDuration = Math.max(1, timelineEnd - timelineStart);
  const spanStart = span.startTime.getTime();
  const spanEnd = span.endTime.getTime();
  const leftPercent = Math.max(0, ((spanStart - timelineStart) / totalDuration) * 100);
  const widthPercent = Math.max(0.5, ((spanEnd - spanStart) / totalDuration) * 100);

  return (
    <>
      <button
        type="button"
        onClick={() => onSpanSelect?.(span)}
        className={cn(
          "flex items-center w-full text-left py-1.5 px-2 border-b border-border/50 transition-colors text-sm group",
          isSelected
            ? "bg-accent/50"
            : "hover:bg-accent/20",
        )}
        style={{ paddingLeft: `${level * 20 + 8}px` }}
      >
        {/* Expand/collapse toggle */}
        <span className="w-4 h-4 shrink-0 flex items-center justify-center mr-1">
          {hasChildren ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleExpand(span.id);
              }}
              className="hover:bg-accent rounded-sm"
            >
              {isExpanded ? (
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
              )}
            </button>
          ) : null}
        </span>

        {/* Status dot */}
        <span
          className={cn("h-2 w-2 rounded-full shrink-0 mr-2", statusColors[span.status] ?? "bg-neutral-400")}
        />

        {/* Category icon */}
        <CategoryIcon className={cn("h-3.5 w-3.5 shrink-0 mr-1.5", cat.color)} />

        {/* Title */}
        <span className="truncate mr-2 min-w-0 flex-1 font-mono text-xs">
          {span.title}
        </span>

        {/* Tokens badge */}
        {span.tokensCount != null && span.tokensCount > 0 && (
          <span className="text-[10px] text-muted-foreground shrink-0 mr-2 tabular-nums">
            {span.tokensCount.toLocaleString()} tok
          </span>
        )}

        {/* Cost badge */}
        {span.cost != null && span.cost > 0 && (
          <span className="text-[10px] text-muted-foreground shrink-0 mr-2 tabular-nums">
            ${span.cost.toFixed(4)}
          </span>
        )}

        {/* Duration */}
        <span className="text-[10px] text-muted-foreground shrink-0 mr-3 tabular-nums">
          {formatDuration(span.duration)}
        </span>

        {/* Timeline bar */}
        <span className="w-24 h-3 shrink-0 relative bg-muted/30 rounded-sm overflow-hidden">
          <span
            className={cn("absolute top-0 h-full rounded-sm opacity-80", cat.bg)}
            style={{
              left: `${leftPercent}%`,
              width: `${Math.min(widthPercent, 100 - leftPercent)}%`,
            }}
          />
        </span>
      </button>

      {/* Render children if expanded */}
      {hasChildren && isExpanded && (
        <>
          {span.children!.map((child) => (
            <SpanCard
              key={child.id}
              span={child}
              level={level + 1}
              selectedSpanId={selectedSpanId}
              onSpanSelect={onSpanSelect}
              expandedIds={expandedIds}
              onToggleExpand={onToggleExpand}
              timelineStart={timelineStart}
              timelineEnd={timelineEnd}
            />
          ))}
        </>
      )}
    </>
  );
}

/* ---- Error indicator for span status ---- */
export function SpanStatusIcon({ status }: { status: string }) {
  if (status === "error") {
    return <AlertCircle className="h-3.5 w-3.5 text-red-500" />;
  }
  return null;
}
