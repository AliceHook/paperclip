import { describe, expect, it } from "vitest";
import {
  buildCostBreakdown,
  buildEfficiencyTrend,
  estimateLiveRunCost,
} from "../services/cost-dashboard.js";

describe("cost dashboard helpers", () => {
  const now = new Date("2026-03-22T12:00:00Z");

  it("groups run costs into stacked buckets", () => {
    const buckets = buildCostBreakdown(
      [
        {
          runId: "run-1",
          agentId: "agent-a",
          agentName: "Alpha",
          status: "succeeded",
          startedAt: new Date("2026-03-21T10:00:00Z"),
          finishedAt: new Date("2026-03-21T10:10:00Z"),
          costCents: 250,
          outputTokens: 1_000,
        },
        {
          runId: "run-2",
          agentId: "agent-b",
          agentName: "Beta",
          status: "succeeded",
          startedAt: new Date("2026-03-21T13:00:00Z"),
          finishedAt: new Date("2026-03-21T13:05:00Z"),
          costCents: 150,
          outputTokens: 400,
        },
      ],
      "day",
      now,
    );

    const target = buckets.find((bucket) => bucket.bucketStart.startsWith("2026-03-21"));
    expect(target?.totalCostCents).toBe(400);
    expect(target?.agents.map((agent) => agent.agentName)).toEqual(["Alpha", "Beta"]);
  });

  it("builds efficiency points with output and success rates", () => {
    const points = buildEfficiencyTrend(
      [
        {
          runId: "run-1",
          agentId: "agent-a",
          agentName: "Alpha",
          status: "succeeded",
          startedAt: new Date("2026-03-22T09:00:00Z"),
          finishedAt: new Date("2026-03-22T09:05:00Z"),
          costCents: 200,
          outputTokens: 2_000,
        },
        {
          runId: "run-2",
          agentId: "agent-a",
          agentName: "Alpha",
          status: "failed",
          startedAt: new Date("2026-03-22T10:00:00Z"),
          finishedAt: new Date("2026-03-22T10:02:00Z"),
          costCents: 100,
          outputTokens: 500,
        },
      ],
      "day",
      now,
    );

    const target = points.find((point) => point.bucketStart.startsWith("2026-03-22"));
    expect(target?.successfulRuns).toBe(1);
    expect(target?.totalRuns).toBe(2);
    expect(target?.outputTokensPerDollar).toBeCloseTo(833.33, 2);
    expect(target?.successfulRunsPerDollar).toBeCloseTo(0.33, 2);
  });

  it("estimates live run cost from historical burn rate", () => {
    const estimate = estimateLiveRunCost({
      startedAt: new Date("2026-03-22T11:30:00Z"),
      now,
      historicalCostCents: 600,
      historicalDurationMs: 60 * 60 * 1000,
    });

    expect(estimate.estimatedCostCents).toBe(300);
    expect(estimate.estimatedRateCentsPerHour).toBe(600);
  });
});
