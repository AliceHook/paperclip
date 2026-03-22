import type { CostDashboardBucket, CostDashboardPeriod, CostEfficiencyPoint } from "@paperclipai/shared";
import { addPeriods, formatBucketLabel, periodWindowCount, startOfPeriod } from "@paperclipai/shared";

export interface CostDashboardRunRecord {
  runId: string;
  agentId: string;
  agentName: string | null;
  status: string;
  startedAt: Date | null;
  finishedAt: Date | null;
  costCents: number;
  outputTokens: number;
}

export function buildBucketTimeline(period: CostDashboardPeriod, now: Date) {
  const count = periodWindowCount(period);
  const end = startOfPeriod(now, period);
  const start = addPeriods(end, period, -(count - 1));
  return Array.from({ length: count }, (_, index) => {
    const bucketStart = addPeriods(start, period, index);
    return {
      bucketStart,
      key: bucketStart.toISOString(),
      label: formatBucketLabel(bucketStart, period),
    };
  });
}

export function buildCostBreakdown(
  runs: CostDashboardRunRecord[],
  period: CostDashboardPeriod,
  now: Date,
): CostDashboardBucket[] {
  const timeline = buildBucketTimeline(period, now);
  const bucketMap = new Map(
    timeline.map((bucket) => [
      bucket.key,
      {
        bucketStart: bucket.key,
        bucketLabel: bucket.label,
        totalCostCents: 0,
        agents: new Map<string, { agentId: string; agentName: string | null; costCents: number }>(),
      },
    ]),
  );

  for (const run of runs) {
    const sourceDate = run.finishedAt ?? run.startedAt;
    if (!sourceDate) continue;
    const bucketStart = startOfPeriod(sourceDate, period).toISOString();
    const bucket = bucketMap.get(bucketStart);
    if (!bucket) continue;
    bucket.totalCostCents += run.costCents;
    const agent =
      bucket.agents.get(run.agentId) ??
      { agentId: run.agentId, agentName: run.agentName, costCents: 0 };
    agent.costCents += run.costCents;
    bucket.agents.set(run.agentId, agent);
  }

  return timeline.map((bucket) => {
    const entry = bucketMap.get(bucket.key)!;
    return {
      bucketStart: entry.bucketStart,
      bucketLabel: entry.bucketLabel,
      totalCostCents: entry.totalCostCents,
      agents: Array.from(entry.agents.values()).sort((a, b) => b.costCents - a.costCents),
    };
  });
}

export function buildEfficiencyTrend(
  runs: CostDashboardRunRecord[],
  period: CostDashboardPeriod,
  now: Date,
): CostEfficiencyPoint[] {
  const timeline = buildBucketTimeline(period, now);
  const bucketMap = new Map(
    timeline.map((bucket) => [
      bucket.key,
      {
        bucketStart: bucket.key,
        bucketLabel: bucket.label,
        totalCostCents: 0,
        totalRuns: 0,
        successfulRuns: 0,
        outputTokens: 0,
      },
    ]),
  );

  for (const run of runs) {
    const sourceDate = run.finishedAt ?? run.startedAt;
    if (!sourceDate) continue;
    const bucketStart = startOfPeriod(sourceDate, period).toISOString();
    const bucket = bucketMap.get(bucketStart);
    if (!bucket) continue;
    bucket.totalCostCents += run.costCents;
    bucket.totalRuns += 1;
    bucket.outputTokens += run.outputTokens;
    if (run.status === "succeeded") bucket.successfulRuns += 1;
  }

  return timeline.map((bucket) => {
    const entry = bucketMap.get(bucket.key)!;
    const dollars = entry.totalCostCents / 100;
    return {
      bucketStart: entry.bucketStart,
      bucketLabel: entry.bucketLabel,
      totalCostCents: entry.totalCostCents,
      successfulRuns: entry.successfulRuns,
      totalRuns: entry.totalRuns,
      outputTokensPerDollar: dollars > 0 ? Number((entry.outputTokens / dollars).toFixed(2)) : 0,
      successfulRunsPerDollar: dollars > 0 ? Number((entry.successfulRuns / dollars).toFixed(2)) : 0,
    };
  });
}

export function estimateLiveRunCost(input: {
  startedAt: Date;
  now: Date;
  historicalCostCents: number;
  historicalDurationMs: number;
}) {
  const elapsedMs = Math.max(0, input.now.getTime() - input.startedAt.getTime());
  if (input.historicalCostCents <= 0 || input.historicalDurationMs <= 0) {
    return { estimatedCostCents: 0, estimatedRateCentsPerHour: 0 };
  }
  const rateCentsPerMs = input.historicalCostCents / input.historicalDurationMs;
  return {
    estimatedCostCents: Math.max(0, Math.round(rateCentsPerMs * elapsedMs)),
    estimatedRateCentsPerHour: Math.max(0, Math.round(rateCentsPerMs * 60 * 60 * 1000)),
  };
}
