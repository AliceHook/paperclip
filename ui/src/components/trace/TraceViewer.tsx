import { useState, useCallback } from "react";
import { cn } from "@/lib/utils";
import type { TraceSpan } from "@evilmartians/agent-prism-types";
import { TreeView } from "./TreeView";
import { DetailsView } from "./DetailsView";
import { useSidebar } from "@/context/SidebarContext";

interface TraceViewerProps {
  spans: TraceSpan[];
  className?: string;
}

export function TraceViewer({ spans, className }: TraceViewerProps) {
  const [selectedSpan, setSelectedSpan] = useState<TraceSpan | undefined>();
  const { isMobile } = useSidebar();

  const handleSpanSelect = useCallback(
    (span: TraceSpan) => {
      setSelectedSpan((prev) => (prev?.id === span.id ? undefined : span));
    },
    [],
  );

  const handleClose = useCallback(() => setSelectedSpan(undefined), []);

  if (spans.length === 0) {
    return (
      <p className="text-sm text-muted-foreground text-center py-8">
        No trace data available
      </p>
    );
  }

  // Mobile: show either tree or detail
  if (isMobile) {
    if (selectedSpan) {
      return (
        <div className={cn("border border-border rounded-lg overflow-hidden", className)}>
          <DetailsView span={selectedSpan} onClose={handleClose} />
        </div>
      );
    }
    return (
      <div className={cn("border border-border rounded-lg overflow-hidden", className)}>
        <TreeView
          spans={spans}
          selectedSpan={selectedSpan}
          onSpanSelect={handleSpanSelect}
        />
      </div>
    );
  }

  // Desktop: side-by-side with resizable panels
  return (
    <div
      className={cn(
        "flex border border-border rounded-lg overflow-hidden",
        className,
      )}
      style={{ height: "calc(100vh - 16rem)" }}
    >
      {/* Tree view */}
      <div className={cn("overflow-hidden", selectedSpan ? "w-3/5" : "w-full")}>
        <TreeView
          spans={spans}
          selectedSpan={selectedSpan}
          onSpanSelect={handleSpanSelect}
        />
      </div>

      {/* Detail view */}
      {selectedSpan && (
        <div className="w-2/5 min-w-[300px]">
          <DetailsView
            span={selectedSpan}
            onClose={handleClose}
          />
        </div>
      )}
    </div>
  );
}
