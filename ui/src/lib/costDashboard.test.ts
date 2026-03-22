// @vitest-environment node

import { describe, expect, it } from "vitest";
import { estimateLiveCost, getAgentLegendOrder } from "./costDashboard";

describe("cost dashboard ui helpers", () => {
  it("keeps the legend ordered by total spend", () => {
    const order = getAgentLegendOrder({
      companyId: "company-1",
      period: "day",
      snapshotAt: "2026-03-22T12:00:00Z",
      summary: {
        selectedRangeSpendCents: 0,
        monthSpendCents: 0,
        allTimeSpendCents: 0,
        budgetCents: 0,
        utilizationPercent: 0,
        activeRunEstimateCents: 0,
        activeRunCount: 0,
      },
      breakdown: [
        {
          bucketStart: "2026-03-21T00:00:00.000Z",
          bucketLabel: "Mar 21",
          totalCostCents: 300,
          agents: [
            { agentId: "agent-b", agentName: "Beta", costCents: 100 },
            { agentId: "agent-a", agentName: "Alpha", costCents: 200 },
          ],
        },
      ],
      efficiency: [],
      liveRuns: [],
      topRuns: [],
      pricing: {
        pricedRunCount: 0,
        unpricedRunCount: 0,
      },
    });

    expect(order).toEqual(["agent-a", "agent-b"]);
  });

  it("ticks the live estimate forward from the snapshot timestamp", () => {
    const value = estimateLiveCost(
      {
        runId: "run-1",
        agentId: "agent-1",
        agentName: "Alpha",
        issueId: null,
        issueIdentifier: null,
        issueTitle: null,
        model: "claude-sonnet-4-6",
        startedAt: "2026-03-22T11:00:00Z",
        status: "running",
        estimatedCostCents: 120,
        estimatedRateCentsPerHour: 240,
      },
      "2026-03-22T12:00:00Z",
      new Date("2026-03-22T12:30:00Z").getTime(),
    );

    expect(value).toBe(240);
  });
});
