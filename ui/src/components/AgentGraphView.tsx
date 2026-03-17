import { useMemo, useCallback } from "react";
import { useNavigate } from "@/lib/router";
import {
  ReactFlow,
  MiniMap,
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
import dagre from "dagre";
import "@xyflow/react/dist/style.css";

import type { OrgNode } from "../api/agents";
import { agentStatusDot, agentStatusDotDefault } from "../lib/status-colors";
import { StatusBadge } from "./StatusBadge";
import { agentUrl, agentRouteRef, cn } from "../lib/utils";
import { AGENT_ROLE_LABELS, type Agent } from "@paperclipai/shared";

const roleLabels = AGENT_ROLE_LABELS as Record<string, string>;

// --- dagre layout -----------------------------------------------------------

const NODE_WIDTH = 220;
const NODE_HEIGHT = 80;

function getLayoutedElements(
  nodes: Node[],
  edges: Edge[],
): { nodes: Node[]; edges: Edge[] } {
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({ rankdir: "TB", ranksep: 80, nodesep: 40 });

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

// --- custom node ------------------------------------------------------------

interface AgentNodeData {
  label: string;
  role: string;
  status: string;
  title: string | null;
  agentRef: string | null;
  isFrozen: boolean;
  liveCount: number;
  liveRunId: string | null;
  [key: string]: unknown;
}

function AgentNode({ data }: NodeProps<Node<AgentNodeData>>) {
  const statusColor = agentStatusDot[data.status] ?? agentStatusDotDefault;
  const isFrozen = data.isFrozen;

  return (
    <>
      <Handle type="target" position={Position.Top} className="!bg-border !w-2 !h-2 !border-0" />
      <div
        className={cn(
          "bg-card border border-border px-3 py-2.5 cursor-pointer hover:bg-accent/30 transition-colors select-none",
          "w-[220px]",
          isFrozen && "opacity-50",
        )}
      >
        <div className="flex items-center gap-2">
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            <span
              className={`absolute inline-flex h-full w-full rounded-full ${statusColor}`}
            />
          </span>
          <span className="text-sm font-medium truncate flex-1">{data.label}</span>
        </div>
        <div className="flex items-center gap-2 mt-1">
          <span className="text-[11px] text-muted-foreground truncate">
            {roleLabels[data.role] ?? data.role}
            {data.title ? ` — ${data.title}` : ""}
          </span>
        </div>
        <div className="flex items-center justify-between mt-1.5">
          <StatusBadge status={data.status} />
          {data.liveCount > 0 && (
            <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-blue-500/10 text-[10px] font-medium text-blue-600 dark:text-blue-400">
              <span className="relative flex h-1.5 w-1.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-blue-500" />
              </span>
              Live{data.liveCount > 1 ? ` (${data.liveCount})` : ""}
            </span>
          )}
        </div>
      </div>
      <Handle type="source" position={Position.Bottom} className="!bg-border !w-2 !h-2 !border-0" />
    </>
  );
}

const nodeTypes: NodeTypes = { agent: AgentNode };

// --- tree -> flat nodes/edges -----------------------------------------------

function flattenOrgTree(
  tree: OrgNode[],
  agentMap: Map<string, Agent>,
  liveRunByAgent: Map<string, { runId: string; liveCount: number }>,
): { nodes: Node[]; edges: Edge[] } {
  const nodes: Node[] = [];
  const edges: Edge[] = [];

  function walk(node: OrgNode, parentId?: string) {
    const agent = agentMap.get(node.id);
    const live = liveRunByAgent.get(node.id);
    const isFrozen = node.status === "paused" || node.status === "terminated";

    nodes.push({
      id: node.id,
      type: "agent",
      position: { x: 0, y: 0 }, // will be set by dagre
      data: {
        label: node.name,
        role: node.role,
        status: node.status,
        title: agent?.title ?? null,
        agentRef: agent ? agentRouteRef(agent) : null,
        isFrozen,
        liveCount: live?.liveCount ?? 0,
        liveRunId: live?.runId ?? null,
      } satisfies AgentNodeData,
    });

    if (parentId) {
      edges.push({
        id: `${parentId}->${node.id}`,
        source: parentId,
        target: node.id,
        type: "smoothstep",
        style: { stroke: "hsl(var(--border))", strokeWidth: 1.5 },
      });
    }

    for (const child of node.reports) {
      walk(child, node.id);
    }
  }

  for (const root of tree) {
    walk(root);
  }

  return getLayoutedElements(nodes, edges);
}

// --- minimap color ----------------------------------------------------------

function minimapNodeColor(node: Node): string {
  const status = (node.data as AgentNodeData).status;
  switch (status) {
    case "running": return "#22d3ee"; // cyan-400
    case "active": return "#4ade80"; // green-400
    case "paused": return "#facc15"; // yellow-400
    case "idle": return "#facc15";
    case "error": return "#f87171"; // red-400
    case "pending_approval": return "#fbbf24"; // amber-400
    default: return "#a3a3a3"; // neutral-400
  }
}

// --- main component --------------------------------------------------------

export function AgentGraphView({
  orgTree,
  agentMap,
  liveRunByAgent,
}: {
  orgTree: OrgNode[];
  agentMap: Map<string, Agent>;
  liveRunByAgent: Map<string, { runId: string; liveCount: number }>;
}) {
  const navigate = useNavigate();

  const { nodes: initialNodes, edges: initialEdges } = useMemo(
    () => flattenOrgTree(orgTree, agentMap, liveRunByAgent),
    [orgTree, agentMap, liveRunByAgent],
  );

  const [nodes, , onNodesChange] = useNodesState(initialNodes);
  const [edges, , onEdgesChange] = useEdgesState(initialEdges);

  const onNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      const data = node.data as AgentNodeData;
      const ref = data.agentRef ?? node.id;
      navigate(agentUrl({ urlKey: ref, id: node.id } as Agent));
    },
    [navigate],
  );

  return (
    <div className="border border-border h-[600px] bg-background">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={onNodeClick}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        minZoom={0.3}
        maxZoom={2}
        proOptions={{ hideAttribution: true }}
        nodesDraggable
        nodesConnectable={false}
        elementsSelectable
      >
        <Background variant={BackgroundVariant.Dots} gap={16} size={1} className="!bg-background" />
        <MiniMap
          nodeColor={minimapNodeColor}
          maskColor="hsl(var(--background) / 0.7)"
          className="!bg-card !border-border"
          pannable
          zoomable
        />
      </ReactFlow>
    </div>
  );
}
