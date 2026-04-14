import { describe, expect, it } from "vitest";
import {
  buildSessionSummary,
  getSessionMemoryGroupKey,
} from "../services/memory.ts";

function buildMemory(overrides: Record<string, unknown> = {}) {
  return {
    id: "mem-1",
    companyId: "company-1",
    agentId: "agent-1",
    content: "Completed run details",
    summary: "Completed run",
    source: "heartbeat_run",
    sourceId: "run-1",
    tokenCount: 30,
    metadata: {
      runId: "run-1",
      issueId: "issue-1",
      issueIdentifier: "PAP-101",
      taskKey: "task-1",
      sessionId: "session-1",
      outcome: "succeeded",
      startedAt: "2026-03-22T10:00:00.000Z",
      finishedAt: "2026-03-22T10:01:00.000Z",
      inputTokens: 10,
      outputTokens: 20,
      costUsd: 0.0123,
    },
    archived: false,
    createdAt: new Date("2026-03-22T10:01:00.000Z"),
    updatedAt: new Date("2026-03-22T10:01:00.000Z"),
    ...overrides,
  };
}

describe("getSessionMemoryGroupKey", () => {
  it("prefers session id over task and issue identifiers", () => {
    expect(
      getSessionMemoryGroupKey({
        sessionId: "session-1",
        taskKey: "task-1",
        issueId: "issue-1",
      }),
    ).toBe("session:session-1");
  });

  it("falls back to task key then issue id", () => {
    expect(getSessionMemoryGroupKey({ taskKey: "task-1", issueId: "issue-1" })).toBe("task:task-1");
    expect(getSessionMemoryGroupKey({ issueId: "issue-1" })).toBe("issue:issue-1");
    expect(getSessionMemoryGroupKey({})).toBeNull();
  });
});

describe("buildSessionSummary", () => {
  it("aggregates heartbeat memories into a distilled session summary", () => {
    const result = buildSessionSummary([
      buildMemory(),
      buildMemory({
        id: "mem-2",
        sourceId: "run-2",
        summary: "Second run",
        metadata: {
          runId: "run-2",
          issueId: "issue-1",
          issueIdentifier: "PAP-101",
          taskKey: "task-1",
          sessionId: "session-1",
          outcome: "failed",
          startedAt: "2026-03-22T10:02:00.000Z",
          finishedAt: "2026-03-22T10:03:00.000Z",
          inputTokens: 5,
          outputTokens: 15,
          costUsd: 0.02,
        },
        createdAt: new Date("2026-03-22T10:03:00.000Z"),
        updatedAt: new Date("2026-03-22T10:03:00.000Z"),
      }),
    ]);

    expect(result).not.toBeNull();
    expect(result?.summary).toBe("Session summary for PAP-101 (2 runs)");
    expect(result?.content).toContain("Runs distilled: 2");
    expect(result?.content).toContain("Outcomes: succeeded=1, failed=1");
    expect(result?.metadata).toMatchObject({
      kind: "session_summary",
      groupKey: "session:session-1",
      issueIdentifier: "PAP-101",
      sessionId: "session-1",
      sourceMemoryCount: 2,
      sourceMemoryIds: ["mem-1", "mem-2"],
      runIds: ["run-1", "run-2"],
      totalInputTokens: 15,
      totalOutputTokens: 35,
      totalTokenCount: 50,
      totalCostUsd: 0.0323,
      outcomeCounts: {
        succeeded: 1,
        failed: 1,
      },
    });
  });

  it("returns null when no grouping key can be derived", () => {
    const result = buildSessionSummary([
      buildMemory({
        metadata: {
          outcome: "succeeded",
        },
      }),
    ]);

    expect(result).toBeNull();
  });
});
