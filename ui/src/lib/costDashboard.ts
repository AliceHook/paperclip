import type { CostDashboard, CostDashboardBucketAgent, LiveCostRun } from "@paperclipai/shared";

const AGENT_COLORS = [
  "bg-[color:var(--chart-1)]",
  "bg-[color:var(--chart-2)]",
  "bg-[color:var(--chart-3)]",
  "bg-[color:var(--chart-4)]",
  "bg-[color:var(--chart-5)]",
];

export function getAgentColorClass(agentId: string, order: string[]) {
  const index = Math.max(0, order.indexOf(agentId));
  return AGENT_COLORS[index % AGENT_COLORS.length] ?? AGENT_COLORS[0]!;
}

export function getAgentLegendOrder(dashboard: CostDashboard) {
  const totals = new Map<string, { agentId: string; agentName: string | null; costCents: number }>();
  for (const bucket of dashboard.breakdown) {
    for (const agent of bucket.agents) {
      const entry = totals.get(agent.agentId) ?? {
        agentId: agent.agentId,
        agentName: agent.agentName,
        costCents: 0,
      };
      entry.costCents += agent.costCents;
      totals.set(agent.agentId, entry);
    }
  }
  return Array.from(totals.values())
    .sort((a, b) => b.costCents - a.costCents)
    .map((entry) => entry.agentId);
}

export function estimateLiveCost(run: LiveCostRun, snapshotAt: string, now: number) {
  const snapshotMs = new Date(snapshotAt).getTime();
  const deltaMs = Math.max(0, now - snapshotMs);
  const additional = (run.estimatedRateCentsPerHour / (60 * 60 * 1000)) * deltaMs;
  return Math.max(0, Math.round(run.estimatedCostCents + additional));
}

export function topAgentsForBucket(agents: CostDashboardBucketAgent[], limit = 3) {
  return agents.slice(0, limit);
}
