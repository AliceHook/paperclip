import { useState, useMemo, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { flattenSpans } from "@/lib/trace-adapter";
import type { TraceSpan } from "@evilmartians/agent-prism-types";
import { SpanCard } from "./SpanCard";
import {
  ChevronsDownUp,
  ChevronsUpDown,
  Search,
} from "lucide-react";
import { Input } from "@/components/ui/input";

interface TreeViewProps {
  spans: TraceSpan[];
  className?: string;
  selectedSpan?: TraceSpan;
  onSpanSelect?: (span: TraceSpan) => void;
}

export function TreeView({
  spans,
  className,
  selectedSpan,
  onSpanSelect,
}: TreeViewProps) {
  const { t } = useTranslation();
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => {
    // Auto-expand root + first level
    const ids = new Set<string>();
    for (const span of spans) {
      ids.add(span.id);
      if (span.children) {
        for (const child of span.children) {
          ids.add(child.id);
        }
      }
    }
    return ids;
  });

  const [searchQuery, setSearchQuery] = useState("");

  const allSpans = useMemo(() => flattenSpans(spans), [spans]);
  const allIds = useMemo(() => new Set(allSpans.map((s) => s.id)), [allSpans]);

  // Timeline range
  const { timelineStart, timelineEnd } = useMemo(() => {
    if (allSpans.length === 0) return { timelineStart: 0, timelineEnd: 1 };
    let min = Infinity;
    let max = -Infinity;
    for (const s of allSpans) {
      const start = s.startTime.getTime();
      const end = s.endTime.getTime();
      if (start < min) min = start;
      if (end > max) max = end;
    }
    return { timelineStart: min, timelineEnd: max };
  }, [allSpans]);

  // Filter spans by search query
  const filteredSpans = useMemo(() => {
    if (!searchQuery.trim()) return spans;
    const q = searchQuery.toLowerCase();
    return filterSpansRecursively(spans, q);
  }, [spans, searchQuery]);

  const toggleExpand = useCallback((id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const expandAll = useCallback(() => setExpandedIds(allIds), [allIds]);
  const collapseAll = useCallback(() => setExpandedIds(new Set()), []);

  return (
    <div className={cn("flex flex-col h-full", className)}>
      {/* Search + controls */}
      <div className="flex items-center gap-2 p-2 border-b border-border">
        <div className="relative flex-1">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t("components.trace.searchSpans")}
            className="h-7 pl-7 text-xs"
          />
        </div>
        <button
          type="button"
          onClick={expandAll}
          className="p-1 rounded-md hover:bg-accent text-muted-foreground"
          title={t("components.trace.expandAll")}
        >
          <ChevronsUpDown className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={collapseAll}
          className="p-1 rounded-md hover:bg-accent text-muted-foreground"
          title={t("components.trace.collapseAll")}
        >
          <ChevronsDownUp className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Span tree */}
      <div className="flex-1 overflow-y-auto">
        {filteredSpans.length === 0 ? (
          <p className="text-xs text-muted-foreground p-4 text-center">
            {searchQuery ? t("components.trace.noMatching") : t("components.trace.noSpans")}
          </p>
        ) : (
          filteredSpans.map((span) => (
            <SpanCard
              key={span.id}
              span={span}
              level={0}
              selectedSpanId={selectedSpan?.id}
              onSpanSelect={onSpanSelect}
              expandedIds={expandedIds}
              onToggleExpand={toggleExpand}
              timelineStart={timelineStart}
              timelineEnd={timelineEnd}
            />
          ))
        )}
      </div>
    </div>
  );
}

/** Recursively filter spans, keeping parents if any descendant matches. */
function filterSpansRecursively(
  spans: TraceSpan[],
  query: string,
): TraceSpan[] {
  const result: TraceSpan[] = [];
  for (const span of spans) {
    const titleMatch = span.title.toLowerCase().includes(query);
    const filteredChildren = span.children
      ? filterSpansRecursively(span.children, query)
      : [];

    if (titleMatch || filteredChildren.length > 0) {
      result.push({
        ...span,
        children: titleMatch ? span.children : filteredChildren,
      });
    }
  }
  return result;
}
