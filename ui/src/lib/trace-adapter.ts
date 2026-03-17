/**
 * Custom adapter: heartbeat_runs + events → AgentPrism TraceSpan format.
 *
 * Maps our HeartbeatRun and HeartbeatRunEvent data into the TraceSpan tree
 * expected by the trace visualization components.
 */
import type {
  TraceSpan,
  TraceSpanCategory,
  TraceSpanStatus,
  TraceSpanAttribute,
  TraceRecord,
} from "@evilmartians/agent-prism-types";
import type { HeartbeatRun, HeartbeatRunEvent } from "@paperclipai/shared";

/* ------------------------------------------------------------------ */
/*  HeartbeatRun → TraceRecord (list-level metadata)                  */
/* ------------------------------------------------------------------ */

export function runToTraceRecord(run: HeartbeatRun): TraceRecord {
  const usage = run.usageJson as Record<string, number> | null;
  const durationMs =
    run.startedAt && run.finishedAt
      ? new Date(run.finishedAt).getTime() - new Date(run.startedAt).getTime()
      : 0;

  return {
    id: run.id,
    name: run.id.slice(0, 8),
    spansCount: 0, // updated after converting events
    durationMs,
    agentDescription: run.invocationSource,
    totalCost: usage?.cost_usd ?? undefined,
    totalTokens:
      usage
        ? (usage.input_tokens ?? 0) + (usage.output_tokens ?? 0)
        : undefined,
    startTime: run.startedAt
      ? new Date(run.startedAt).getTime()
      : new Date(run.createdAt).getTime(),
  };
}

/* ------------------------------------------------------------------ */
/*  HeartbeatRunEvent → TraceSpan tree                                */
/* ------------------------------------------------------------------ */

/** Map our event types to AgentPrism span categories */
function eventTypeToCategory(eventType: string): TraceSpanCategory {
  const lower = eventType.toLowerCase();
  if (lower.includes("tool") || lower === "tool_call" || lower === "tool_result") return "tool_execution";
  if (lower.includes("llm") || lower === "api_call" || lower === "model_call") return "llm_call";
  if (lower.includes("agent") || lower === "agent_invocation") return "agent_invocation";
  if (lower.includes("retrieval") || lower === "search") return "retrieval";
  if (lower.includes("chain")) return "chain_operation";
  if (lower.includes("guard")) return "guardrail";
  if (lower === "event" || lower === "lifecycle") return "event";
  return "span";
}

/** Map run status to span status */
function runStatusToSpanStatus(status: string): TraceSpanStatus {
  switch (status) {
    case "succeeded": return "success";
    case "failed":
    case "timed_out": return "error";
    case "running":
    case "queued": return "pending";
    default: return "warning";
  }
}

/** Map event level to span status */
function eventLevelToStatus(level: string | null): TraceSpanStatus {
  switch (level) {
    case "error": return "error";
    case "warn": return "warning";
    default: return "success";
  }
}

function makeAttributes(event: HeartbeatRunEvent): TraceSpanAttribute[] {
  const attrs: TraceSpanAttribute[] = [];

  if (event.stream) {
    attrs.push({ key: "stream", value: { stringValue: event.stream } });
  }
  if (event.level) {
    attrs.push({ key: "level", value: { stringValue: event.level } });
  }
  if (event.eventType) {
    attrs.push({ key: "event_type", value: { stringValue: event.eventType } });
  }
  if (event.payload) {
    for (const [k, v] of Object.entries(event.payload)) {
      if (typeof v === "string") {
        attrs.push({ key: k, value: { stringValue: v } });
      } else if (typeof v === "number") {
        attrs.push({ key: k, value: { intValue: String(v) } });
      } else if (typeof v === "boolean") {
        attrs.push({ key: k, value: { boolValue: v } });
      }
    }
  }
  return attrs;
}

/**
 * Convert a flat list of HeartbeatRunEvents into a tree of TraceSpans.
 *
 * Strategy: each event becomes a leaf span. Events are grouped by eventType
 * into parent spans when there are multiple events of the same type.
 * If events have payload.parentId, we use that for tree building.
 */
export function eventsToSpanTree(
  events: HeartbeatRunEvent[],
  run: HeartbeatRun,
): TraceSpan[] {
  if (events.length === 0) {
    // Create a single root span from the run itself
    return [runToRootSpan(run)];
  }

  const sorted = [...events].sort((a, b) => a.seq - b.seq);

  // Group events by type for a cleaner tree
  const grouped = new Map<string, HeartbeatRunEvent[]>();
  for (const ev of sorted) {
    const key = ev.eventType || "unknown";
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(ev);
  }

  const runStart = run.startedAt
    ? new Date(run.startedAt)
    : new Date(run.createdAt);
  const runEnd = run.finishedAt
    ? new Date(run.finishedAt)
    : new Date();

  const rootChildren: TraceSpan[] = [];

  for (const [eventType, groupEvents] of grouped) {
    if (groupEvents.length === 1) {
      // Single event → leaf span
      rootChildren.push(eventToSpan(groupEvents[0], runStart, runEnd));
    } else {
      // Multiple events of same type → group span with children
      const groupStart = new Date(groupEvents[0].createdAt);
      const groupEnd = new Date(groupEvents[groupEvents.length - 1].createdAt);
      const groupDuration = groupEnd.getTime() - groupStart.getTime();

      const children = groupEvents.map((ev) =>
        eventToSpan(ev, groupStart, groupEnd),
      );

      rootChildren.push({
        id: `group-${eventType}-${groupEvents[0].id}`,
        title: `${eventType} (${groupEvents.length})`,
        startTime: groupStart,
        endTime: groupEnd,
        duration: groupDuration,
        type: eventTypeToCategory(eventType),
        raw: JSON.stringify(groupEvents.map((e) => e.payload)),
        status: children.some((c) => c.status === "error")
          ? "error"
          : "success",
        children,
        attributes: [
          { key: "count", value: { intValue: String(groupEvents.length) } },
        ],
      });
    }
  }

  // Wrap everything in a root span representing the run
  const rootSpan: TraceSpan = {
    id: run.id,
    title: `Run ${run.id.slice(0, 8)}`,
    startTime: runStart,
    endTime: runEnd,
    duration: runEnd.getTime() - runStart.getTime(),
    type: "agent_invocation",
    raw: JSON.stringify({
      usageJson: run.usageJson,
      resultJson: run.resultJson,
      contextSnapshot: run.contextSnapshot,
    }),
    status: runStatusToSpanStatus(run.status),
    cost: (run.usageJson as Record<string, number> | null)?.cost_usd,
    tokensCount: run.usageJson
      ? ((run.usageJson as Record<string, number>).input_tokens ?? 0) +
        ((run.usageJson as Record<string, number>).output_tokens ?? 0)
      : undefined,
    children: rootChildren,
    input: run.contextSnapshot
      ? JSON.stringify(run.contextSnapshot, null, 2)
      : undefined,
    output: run.resultJson
      ? JSON.stringify(run.resultJson, null, 2)
      : run.error ?? undefined,
    attributes: buildRunAttributes(run),
  };

  return [rootSpan];
}

function eventToSpan(
  event: HeartbeatRunEvent,
  parentStart: Date,
  parentEnd: Date,
): TraceSpan {
  const evTime = new Date(event.createdAt);
  // Events are point-in-time, give them a small duration for visualization
  const duration = Math.max(1, parentEnd.getTime() - parentStart.getTime()) / 20;

  return {
    id: String(event.id),
    title: event.message || event.eventType || `Event #${event.seq}`,
    startTime: evTime,
    endTime: new Date(evTime.getTime() + duration),
    duration,
    type: eventTypeToCategory(event.eventType),
    raw: JSON.stringify(event.payload ?? {}),
    status: eventLevelToStatus(event.level),
    attributes: makeAttributes(event),
    input: event.payload
      ? JSON.stringify(event.payload, null, 2)
      : undefined,
    output: event.message ?? undefined,
  };
}

function runToRootSpan(run: HeartbeatRun): TraceSpan {
  const start = run.startedAt
    ? new Date(run.startedAt)
    : new Date(run.createdAt);
  const end = run.finishedAt ? new Date(run.finishedAt) : new Date();

  return {
    id: run.id,
    title: `Run ${run.id.slice(0, 8)}`,
    startTime: start,
    endTime: end,
    duration: end.getTime() - start.getTime(),
    type: "agent_invocation",
    raw: JSON.stringify(run),
    status: runStatusToSpanStatus(run.status),
    cost: (run.usageJson as Record<string, number> | null)?.cost_usd,
    tokensCount: run.usageJson
      ? ((run.usageJson as Record<string, number>).input_tokens ?? 0) +
        ((run.usageJson as Record<string, number>).output_tokens ?? 0)
      : undefined,
    input: run.contextSnapshot
      ? JSON.stringify(run.contextSnapshot, null, 2)
      : undefined,
    output: run.resultJson
      ? JSON.stringify(run.resultJson, null, 2)
      : run.error ?? undefined,
    attributes: buildRunAttributes(run),
  };
}

function buildRunAttributes(run: HeartbeatRun): TraceSpanAttribute[] {
  const attrs: TraceSpanAttribute[] = [
    { key: "run.id", value: { stringValue: run.id } },
    { key: "run.status", value: { stringValue: run.status } },
    { key: "run.invocation_source", value: { stringValue: run.invocationSource } },
  ];
  if (run.triggerDetail) {
    attrs.push({ key: "run.trigger", value: { stringValue: run.triggerDetail } });
  }
  if (run.errorCode) {
    attrs.push({ key: "run.error_code", value: { stringValue: run.errorCode } });
  }
  if (run.error) {
    attrs.push({ key: "run.error", value: { stringValue: run.error } });
  }
  const usage = run.usageJson as Record<string, number> | null;
  if (usage) {
    if (usage.input_tokens != null) {
      attrs.push({ key: "gen_ai.usage.input_tokens", value: { intValue: String(usage.input_tokens) } });
    }
    if (usage.output_tokens != null) {
      attrs.push({ key: "gen_ai.usage.output_tokens", value: { intValue: String(usage.output_tokens) } });
    }
    if (usage.cached_input_tokens != null) {
      attrs.push({ key: "gen_ai.usage.cached_tokens", value: { intValue: String(usage.cached_input_tokens) } });
    }
    if (usage.cost_usd != null) {
      attrs.push({ key: "gen_ai.usage.cost", value: { stringValue: `$${usage.cost_usd.toFixed(4)}` } });
    }
  }
  return attrs;
}

/* ------------------------------------------------------------------ */
/*  Helper: count all spans in a tree                                 */
/* ------------------------------------------------------------------ */

export function countSpans(spans: TraceSpan[]): number {
  let count = 0;
  for (const span of spans) {
    count += 1;
    if (span.children) count += countSpans(span.children);
  }
  return count;
}

/* ------------------------------------------------------------------ */
/*  Helper: flatten spans tree into a list                            */
/* ------------------------------------------------------------------ */

export function flattenSpans(spans: TraceSpan[]): TraceSpan[] {
  const result: TraceSpan[] = [];
  const traverse = (items: TraceSpan[]) => {
    for (const item of items) {
      result.push(item);
      if (item.children?.length) traverse(item.children);
    }
  };
  traverse(spans);
  return result;
}

/* ------------------------------------------------------------------ */
/*  Helper: format duration                                           */
/* ------------------------------------------------------------------ */

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  const mins = Math.floor(ms / 60000);
  const secs = Math.round((ms % 60000) / 1000);
  return `${mins}m ${secs}s`;
}
