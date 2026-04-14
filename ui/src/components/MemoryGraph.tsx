import { useMemo } from "react";
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  type Node,
  type Edge,
  type NodeTypes,
  type NodeProps,
  Handle,
  Position,
  useNodesState,
  useEdgesState,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import dagre from "dagre";
import { cn } from "@/lib/utils";
import type { AgentMemory } from "@paperclipai/shared";

const NODE_WIDTH = 200;
const NODE_HEIGHT = 60;

/* ------------------------------------------------------------------ */
/*  Source-based colors                                                 */
/* ------------------------------------------------------------------ */

const sourceColors: Record<string, { bg: string; border: string; text: string }> = {
  manual: { bg: "bg-blue-50 dark:bg-blue-950", border: "border-blue-300 dark:border-blue-700", text: "text-blue-700 dark:text-blue-300" },
  heartbeat_run: { bg: "bg-cyan-50 dark:bg-cyan-950", border: "border-cyan-300 dark:border-cyan-700", text: "text-cyan-700 dark:text-cyan-300" },
  session_summary: { bg: "bg-rose-50 dark:bg-rose-950", border: "border-rose-300 dark:border-rose-700", text: "text-rose-700 dark:text-rose-300" },
  issue: { bg: "bg-violet-50 dark:bg-violet-950", border: "border-violet-300 dark:border-violet-700", text: "text-violet-700 dark:text-violet-300" },
  tool: { bg: "bg-amber-50 dark:bg-amber-950", border: "border-amber-300 dark:border-amber-700", text: "text-amber-700 dark:text-amber-300" },
  retrieval: { bg: "bg-emerald-50 dark:bg-emerald-950", border: "border-emerald-300 dark:border-emerald-700", text: "text-emerald-700 dark:text-emerald-300" },
  system: { bg: "bg-neutral-50 dark:bg-neutral-900", border: "border-neutral-300 dark:border-neutral-700", text: "text-neutral-700 dark:text-neutral-300" },
};

const defaultColors = sourceColors.system;

/* ------------------------------------------------------------------ */
/*  Custom node                                                        */
/* ------------------------------------------------------------------ */

interface MemoryNodeData {
  label: string;
  source: string;
  tokenCount: number | null;
  createdAt: string;
  issueIdentifier: string | null;
  [key: string]: unknown;
}

function MemoryNode({ data }: NodeProps<Node<MemoryNodeData>>) {
  const colors = sourceColors[data.source] ?? defaultColors;
  return (
    <div
      className={cn(
        "rounded-md border px-2.5 py-1.5 shadow-sm",
        colors.bg,
        colors.border,
      )}
      style={{ width: NODE_WIDTH, minHeight: NODE_HEIGHT }}
    >
      <Handle type="target" position={Position.Top} className="!w-1.5 !h-1.5 !bg-muted-foreground/40" />
      <div className="flex items-center gap-1 mb-0.5">
        <span className={cn("text-[9px] font-medium uppercase", colors.text)}>
          {data.source}
        </span>
        {data.issueIdentifier && (
          <span className="text-[9px] text-muted-foreground font-mono ml-auto">
            {data.issueIdentifier}
          </span>
        )}
      </div>
      <p className="text-[10px] text-foreground/80 line-clamp-2 leading-tight">
        {data.label}
      </p>
      {data.tokenCount != null && data.tokenCount > 0 && (
        <span className="text-[8px] text-muted-foreground font-mono">
          {data.tokenCount.toLocaleString()} tok
        </span>
      )}
      <Handle type="source" position={Position.Bottom} className="!w-1.5 !h-1.5 !bg-muted-foreground/40" />
    </div>
  );
}

const nodeTypes: NodeTypes = { memory: MemoryNode };

/* ------------------------------------------------------------------ */
/*  Layout                                                             */
/* ------------------------------------------------------------------ */

function getLayoutedElements(nodes: Node[], edges: Edge[]) {
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({ rankdir: "LR", ranksep: 60, nodesep: 30 });

  for (const node of nodes) {
    g.setNode(node.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
  }
  for (const edge of edges) {
    g.setEdge(edge.source, edge.target);
  }

  dagre.layout(g);

  const layoutedNodes = nodes.map((node) => {
    const pos = g.node(node.id);
    return {
      ...node,
      position: {
        x: pos.x - NODE_WIDTH / 2,
        y: pos.y - NODE_HEIGHT / 2,
      },
    };
  });

  return { nodes: layoutedNodes, edges };
}

/* ------------------------------------------------------------------ */
/*  Build graph from memories                                          */
/* ------------------------------------------------------------------ */

function buildGraph(memories: AgentMemory[]) {
  const nodes: Node<MemoryNodeData>[] = [];
  const edges: Edge[] = [];

  // Group memories by issue (from metadata.issueId)
  const issueGroups = new Map<string, AgentMemory[]>();
  // Group by sourceId for run-based connections
  const sourceIdGroups = new Map<string, AgentMemory[]>();

  for (const mem of memories) {
    const meta = mem.metadata as Record<string, unknown> | null;
    const issueId = meta?.issueId as string | undefined;
    const issueIdentifier = meta?.issueIdentifier as string | undefined;

    nodes.push({
      id: mem.id,
      type: "memory",
      position: { x: 0, y: 0 },
      data: {
        label: mem.summary ?? mem.content.slice(0, 80),
        source: mem.source,
        tokenCount: mem.tokenCount,
        createdAt: mem.createdAt,
        issueIdentifier: issueIdentifier ?? null,
      },
    });

    if (issueId) {
      const group = issueGroups.get(issueId) ?? [];
      group.push(mem);
      issueGroups.set(issueId, group);
    }

    if (mem.sourceId) {
      const group = sourceIdGroups.get(mem.sourceId) ?? [];
      group.push(mem);
      sourceIdGroups.set(mem.sourceId, group);
    }
  }

  // Connect memories within the same issue (chain by creation time)
  for (const [, group] of issueGroups) {
    if (group.length < 2) continue;
    const sorted = [...group].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    );
    for (let i = 0; i < sorted.length - 1; i++) {
      edges.push({
        id: `issue-${sorted[i].id}-${sorted[i + 1].id}`,
        source: sorted[i].id,
        target: sorted[i + 1].id,
        type: "smoothstep",
        style: { stroke: "var(--color-violet-400)", strokeWidth: 1.5, opacity: 0.6 },
        label: "same issue",
        labelStyle: { fontSize: 8, fill: "var(--color-muted-foreground)" },
      });
    }
  }

  // Connect memories that share the same sourceId (e.g., same run)
  for (const [, group] of sourceIdGroups) {
    if (group.length < 2) continue;
    const sorted = [...group].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    );
    for (let i = 0; i < sorted.length - 1; i++) {
      const edgeId = `src-${sorted[i].id}-${sorted[i + 1].id}`;
      // Avoid duplicate edges
      if (!edges.some((e) => e.id === edgeId)) {
        edges.push({
          id: edgeId,
          source: sorted[i].id,
          target: sorted[i + 1].id,
          type: "smoothstep",
          style: { stroke: "var(--color-cyan-400)", strokeWidth: 1, opacity: 0.4 },
        });
      }
    }
  }

  // Also chain memories chronologically within each source type
  const bySource = new Map<string, AgentMemory[]>();
  for (const mem of memories) {
    const group = bySource.get(mem.source) ?? [];
    group.push(mem);
    bySource.set(mem.source, group);
  }

  for (const [, group] of bySource) {
    if (group.length < 2) continue;
    const sorted = [...group].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    );
    for (let i = 0; i < sorted.length - 1; i++) {
      const edgeId = `time-${sorted[i].id}-${sorted[i + 1].id}`;
      if (!edges.some((e) => e.id === edgeId)) {
        edges.push({
          id: edgeId,
          source: sorted[i].id,
          target: sorted[i + 1].id,
          type: "smoothstep",
          animated: false,
          style: { stroke: "var(--color-border)", strokeWidth: 1, opacity: 0.3, strokeDasharray: "4 2" },
        });
      }
    }
  }

  return getLayoutedElements(nodes, edges);
}

/* ------------------------------------------------------------------ */
/*  Main component                                                     */
/* ------------------------------------------------------------------ */

interface MemoryGraphProps {
  memories: AgentMemory[];
  className?: string;
}

export function MemoryGraph({ memories, className }: MemoryGraphProps) {
  const { nodes: layoutedNodes, edges: layoutedEdges } = useMemo(
    () => buildGraph(memories),
    [memories],
  );

  const [nodes, , onNodesChange] = useNodesState(layoutedNodes);
  const [edges, , onEdgesChange] = useEdgesState(layoutedEdges);

  if (memories.length === 0) {
    return (
      <div className="flex items-center justify-center h-64 text-sm text-muted-foreground">
        No memories to visualize
      </div>
    );
  }

  return (
    <div className={cn("h-[500px] rounded-lg border border-border overflow-hidden", className)}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        minZoom={0.2}
        maxZoom={2}
        nodesDraggable
        nodesConnectable={false}
        elementsSelectable
        proOptions={{ hideAttribution: true }}
      >
        <Background variant={BackgroundVariant.Dots} gap={16} size={0.5} />
      </ReactFlow>
    </div>
  );
}
