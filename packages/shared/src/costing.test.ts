import { describe, expect, it } from "vitest";
import {
  estimateUsageCostCents,
  formatBucketLabel,
  resolveRunCost,
  startOfPeriod,
} from "./costing.js";

describe("costing helpers", () => {
  it("prices known models from the pricing table when usage cost is absent", () => {
    expect(
      estimateUsageCostCents({
        model: "claude-sonnet-4-6",
        inputTokens: 1_000_000,
        outputTokens: 100_000,
      }),
    ).toBe(450);
  });

  it("prefers explicit usage cost over pricing-table estimation", () => {
    const resolved = resolveRunCost({
      usageJson: {
        model: "claude-sonnet-4-6",
        inputTokens: 1_000_000,
        outputTokens: 100_000,
        costUsd: 9.87,
      },
    });

    expect(resolved.costCents).toBe(987);
    expect(resolved.pricedFrom).toBe("usage");
  });

  it("computes UTC bucket boundaries and labels", () => {
    const bucket = startOfPeriod(new Date("2026-03-22T18:45:00Z"), "week");
    expect(bucket.toISOString()).toBe("2026-03-16T00:00:00.000Z");
    expect(formatBucketLabel(bucket, "month")).toBe("Mar 2026");
  });
});
