import { and, asc, desc, eq, ilike, inArray, lt, ne, or, sql } from "drizzle-orm";
import type { Db } from "@paperclipai/db";
import { agentMemories } from "@paperclipai/db";
import type { CreateMemory, UpdateMemory } from "@paperclipai/shared";

export interface MemoryFilters {
  agentId: string;
  companyId: string;
  source?: string;
  includeArchived?: boolean;
  limit?: number;
  offset?: number;
  scope?: string;
  projectId?: string;
  includeProjectScope?: boolean;
  includeTeamScope?: boolean;
}

type MemoryRecord = typeof agentMemories.$inferSelect;

type HeartbeatMemoryMetadata = {
  runId?: string | null;
  issueId?: string | null;
  issueIdentifier?: string | null;
  taskKey?: string | null;
  sessionId?: string | null;
  outcome?: string | null;
  startedAt?: string | null;
  finishedAt?: string | null;
  durationMs?: number | null;
  inputTokens?: number | null;
  outputTokens?: number | null;
  costUsd?: number | null;
};

type SessionSummaryMetadata = {
  kind: "session_summary";
  groupKey: string;
  issueId: string | null;
  issueIdentifier: string | null;
  taskKey: string | null;
  sessionId: string | null;
  firstRunStartedAt: string | null;
  lastRunFinishedAt: string | null;
  sourceMemoryCount: number;
  sourceMemoryIds: string[];
  runIds: string[];
  outcomeCounts: Record<string, number>;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalTokenCount: number;
  totalCostUsd: number;
  distilledAt: string;
};

export const SESSION_SUMMARIZATION_TRIGGER_COUNT = 4;
export const SESSION_SUMMARIZATION_ARCHIVE_COUNT = 3;

function asMetadata(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function readString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function readNumber(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

export function getSessionMemoryGroupKey(metadata: unknown): string | null {
  const record = asMetadata(metadata);
  const sessionId = readString(record.sessionId);
  if (sessionId) return `session:${sessionId}`;
  const taskKey = readString(record.taskKey);
  if (taskKey) return `task:${taskKey}`;
  const issueId = readString(record.issueId);
  if (issueId) return `issue:${issueId}`;
  return null;
}

export function buildSessionSummary(sourceMemories: MemoryRecord[]) {
  if (sourceMemories.length === 0) return null;

  const sorted = [...sourceMemories].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
  const first = sorted[0];
  const firstMetadata = asMetadata(first.metadata) as HeartbeatMemoryMetadata;
  const groupKey = getSessionMemoryGroupKey(first.metadata);
  if (!groupKey) return null;

  const outcomeCounts: Record<string, number> = {};
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalCostUsd = 0;

  const highlights = sorted.map((memory) => {
    const metadata = asMetadata(memory.metadata) as HeartbeatMemoryMetadata;
    const outcome = readString(metadata.outcome) ?? "unknown";
    outcomeCounts[outcome] = (outcomeCounts[outcome] ?? 0) + 1;
    totalInputTokens += readNumber(metadata.inputTokens);
    totalOutputTokens += readNumber(metadata.outputTokens);
    totalCostUsd += readNumber(metadata.costUsd);

    const timestamp = readString(metadata.finishedAt) ?? readString(metadata.startedAt) ?? memory.createdAt.toISOString();
    const summaryLine = (memory.summary ?? memory.content)
      .split("\n")[0]
      ?.trim()
      .slice(0, 140);

    return `- ${timestamp} [${outcome}] ${summaryLine}`;
  });

  const lastMetadata = asMetadata(sorted[sorted.length - 1]?.metadata) as HeartbeatMemoryMetadata;
  const issueIdentifier = readString(firstMetadata.issueIdentifier) ?? readString(lastMetadata.issueIdentifier);
  const issueId = readString(firstMetadata.issueId) ?? readString(lastMetadata.issueId);
  const sessionId = readString(firstMetadata.sessionId) ?? readString(lastMetadata.sessionId);
  const taskKey = readString(firstMetadata.taskKey) ?? readString(lastMetadata.taskKey);
  const label = issueIdentifier ?? sessionId ?? taskKey ?? groupKey.replace(/^[^:]+:/, "");

  const contentLines = [
    `Session summary for ${label}`,
    `Runs distilled: ${sorted.length}`,
    `Group: ${groupKey}`,
    issueIdentifier ? `Issue: ${issueIdentifier}` : issueId ? `Issue ID: ${issueId}` : null,
    sessionId ? `Session: ${sessionId}` : null,
    taskKey ? `Task key: ${taskKey}` : null,
    `Window: ${(readString(firstMetadata.startedAt) ?? first.createdAt.toISOString())} -> ${(readString(lastMetadata.finishedAt) ?? sorted[sorted.length - 1].createdAt.toISOString())}`,
    `Outcomes: ${Object.entries(outcomeCounts)
      .map(([outcome, count]) => `${outcome}=${count}`)
      .join(", ")}`,
    totalInputTokens || totalOutputTokens ? `Tokens: ${totalInputTokens} in / ${totalOutputTokens} out` : null,
    totalCostUsd > 0 ? `Cost: $${totalCostUsd.toFixed(4)}` : null,
    "",
    "Highlights:",
    ...highlights,
  ].filter((line): line is string => Boolean(line));

  const metadata: SessionSummaryMetadata = {
    kind: "session_summary",
    groupKey,
    issueId,
    issueIdentifier,
    taskKey,
    sessionId,
    firstRunStartedAt: readString(firstMetadata.startedAt),
    lastRunFinishedAt: readString(lastMetadata.finishedAt),
    sourceMemoryCount: sorted.length,
    sourceMemoryIds: sorted.map((memory) => memory.id),
    runIds: sorted
      .map((memory) => readString(asMetadata(memory.metadata).runId))
      .filter((value): value is string => Boolean(value)),
    outcomeCounts,
    totalInputTokens,
    totalOutputTokens,
    totalTokenCount: totalInputTokens + totalOutputTokens,
    totalCostUsd: Number(totalCostUsd.toFixed(4)),
    distilledAt: new Date().toISOString(),
  };

  return {
    content: contentLines.join("\n"),
    summary: `Session summary for ${label} (${sorted.length} runs)`,
    metadata,
  };
}

export function memoryService(db: Db) {
  return {
    list: async (filters: MemoryFilters) => {
      const conditions = [
        eq(agentMemories.companyId, filters.companyId),
      ];

      if (!filters.includeArchived) {
        conditions.push(eq(agentMemories.archived, false));
      }
      if (filters.source) {
        conditions.push(eq(agentMemories.source, filters.source));
      }

      // Build scope-aware ownership filter
      if (filters.includeProjectScope || filters.includeTeamScope) {
        const ownershipClauses = [
          eq(agentMemories.agentId, filters.agentId),
        ];

        if (filters.includeProjectScope && filters.projectId) {
          // Include memories from other agents in the same project with scope="project"
          ownershipClauses.push(
            and(
              eq(agentMemories.scope, "project"),
              eq(agentMemories.projectId, filters.projectId),
              ne(agentMemories.agentId, filters.agentId),
            )!,
          );
        }

        if (filters.includeTeamScope) {
          // Include memories with scope="team" from any agent in the same company
          ownershipClauses.push(
            and(
              eq(agentMemories.scope, "team"),
              ne(agentMemories.agentId, filters.agentId),
            )!,
          );
        }

        conditions.push(or(...ownershipClauses)!);
      } else {
        conditions.push(eq(agentMemories.agentId, filters.agentId));
      }

      if (filters.scope) {
        conditions.push(eq(agentMemories.scope, filters.scope));
      }
      if (filters.projectId && !filters.includeProjectScope) {
        conditions.push(eq(agentMemories.projectId, filters.projectId));
      }

      return db
        .select()
        .from(agentMemories)
        .where(and(...conditions))
        .orderBy(desc(agentMemories.createdAt))
        .limit(filters.limit ?? 50)
        .offset(filters.offset ?? 0);
    },

    listByProject: async (companyId: string, projectId: string, opts?: { limit?: number; offset?: number; includeArchived?: boolean }) => {
      const conditions = [
        eq(agentMemories.companyId, companyId),
        eq(agentMemories.projectId, projectId),
        eq(agentMemories.scope, "project"),
      ];

      if (!opts?.includeArchived) {
        conditions.push(eq(agentMemories.archived, false));
      }

      return db
        .select()
        .from(agentMemories)
        .where(and(...conditions))
        .orderBy(desc(agentMemories.createdAt))
        .limit(opts?.limit ?? 50)
        .offset(opts?.offset ?? 0);
    },

    getById: async (id: string) =>
      db
        .select()
        .from(agentMemories)
        .where(eq(agentMemories.id, id))
        .then((rows) => rows[0] ?? null),

    create: async (companyId: string, agentId: string, data: CreateMemory) =>
      db
        .insert(agentMemories)
        .values({
          companyId,
          agentId,
          content: data.content,
          summary: data.summary ?? null,
          source: data.source ?? "manual",
          sourceId: data.sourceId ?? null,
          tokenCount: data.tokenCount ?? null,
          metadata: data.metadata ?? null,
          scope: data.scope ?? "private",
          projectId: data.projectId ?? null,
          issueId: data.issueId ?? null,
          expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
        })
        .returning()
        .then((rows) => rows[0]),

    update: async (id: string, data: UpdateMemory) => {
      const updates: Partial<typeof agentMemories.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (data.content !== undefined) updates.content = data.content;
      if (data.summary !== undefined) updates.summary = data.summary ?? null;
      if (data.metadata !== undefined) updates.metadata = data.metadata ?? null;
      if (data.archived !== undefined) updates.archived = data.archived;
      if (data.scope !== undefined) updates.scope = data.scope;
      if (data.projectId !== undefined) updates.projectId = data.projectId ?? null;
      if (data.issueId !== undefined) updates.issueId = data.issueId ?? null;
      if (data.expiresAt !== undefined) updates.expiresAt = data.expiresAt ? new Date(data.expiresAt) : null;

      return db
        .update(agentMemories)
        .set(updates)
        .where(eq(agentMemories.id, id))
        .returning()
        .then((rows) => rows[0] ?? null);
    },

    delete: async (id: string) =>
      db
        .delete(agentMemories)
        .where(eq(agentMemories.id, id))
        .returning()
        .then((rows) => rows[0] ?? null),

    search: async (companyId: string, agentId: string, query: string, limit: number = 20, includeArchived: boolean = false) => {
      const conditions = [
        eq(agentMemories.companyId, companyId),
        eq(agentMemories.agentId, agentId),
      ];

      if (!includeArchived) {
        conditions.push(eq(agentMemories.archived, false));
      }

      // Full-text search using tsvector + ts_rank with ILIKE fallback
      // tsquery uses websearch_to_tsquery for natural language queries
      const tsQuery = sql`websearch_to_tsquery('english', ${query})`;
      const hasTsMatch = sql`search_vector @@ ${tsQuery}`;

      // Try FTS first, fall back to ILIKE for partial/substring matches
      const searchPattern = `%${query.replace(/%/g, "\\%").replace(/_/g, "\\_")}%`;

      const results = await db
        .select({
          memory: agentMemories,
          relevance: sql<number>`
            CASE
              WHEN search_vector @@ ${tsQuery} THEN ts_rank(search_vector, ${tsQuery})
              WHEN ${agentMemories.content} ILIKE ${searchPattern} THEN 0.01
              WHEN ${agentMemories.summary} ILIKE ${searchPattern} THEN 0.005
              ELSE 0.0
            END
          `.as("relevance"),
        })
        .from(agentMemories)
        .where(
          and(
            ...conditions,
            or(
              hasTsMatch,
              ilike(agentMemories.content, searchPattern),
              ilike(agentMemories.summary, searchPattern),
            ),
          ),
        )
        .orderBy(sql`relevance DESC`, desc(agentMemories.createdAt))
        .limit(limit);

      return results.map((r) => ({
        ...r.memory,
        relevance: r.relevance,
      }));
    },

    stats: async (companyId: string, agentId: string) => {
      const result = await db
        .select({
          total: sql<number>`count(*)::int`,
          archived: sql<number>`count(*) filter (where ${agentMemories.archived} = true)::int`,
          totalTokens: sql<number>`coalesce(sum(${agentMemories.tokenCount}), 0)::int`,
          bySource: sql<Record<string, number>>`jsonb_object_agg(
            coalesce(${agentMemories.source}, 'unknown'),
            source_count
          )`,
        })
        .from(agentMemories)
        .leftJoin(
          sql`(
            SELECT ${agentMemories.source} AS source, count(*)::int AS source_count
            FROM ${agentMemories}
            WHERE ${agentMemories.companyId} = ${companyId}
              AND ${agentMemories.agentId} = ${agentId}
            GROUP BY ${agentMemories.source}
          ) AS src`,
          sql`true`,
        )
        .where(
          and(
            eq(agentMemories.companyId, companyId),
            eq(agentMemories.agentId, agentId),
          ),
        )
        .then((rows) => rows[0] ?? { total: 0, archived: 0, totalTokens: 0, bySource: {} });

      return result;
    },

    countForAgent: async (companyId: string, agentId: string) =>
      db
        .select({
          count: sql<number>`count(*)::int`,
        })
        .from(agentMemories)
        .where(
          and(
            eq(agentMemories.companyId, companyId),
            eq(agentMemories.agentId, agentId),
            eq(agentMemories.archived, false),
          ),
        )
        .then((rows) => rows[0]?.count ?? 0),

    cleanupExpiredEphemeral: async () =>
      db
        .delete(agentMemories)
        .where(
          and(
            eq(agentMemories.scope, "ephemeral"),
            lt(agentMemories.expiresAt, new Date()),
          ),
        )
        .returning()
        .then((rows) => rows.length),

    distillRecentSessionMemories: async (companyId: string, agentId: string, latestMemoryId?: string | null) => {
      const rawMemories = await db
        .select()
        .from(agentMemories)
        .where(
          and(
            eq(agentMemories.companyId, companyId),
            eq(agentMemories.agentId, agentId),
            eq(agentMemories.archived, false),
            eq(agentMemories.source, "heartbeat_run"),
          ),
        )
        .orderBy(asc(agentMemories.createdAt));

      const targetMemory = latestMemoryId ? rawMemories.find((memory) => memory.id === latestMemoryId) ?? null : rawMemories.at(-1) ?? null;
      const groupKey = targetMemory ? getSessionMemoryGroupKey(targetMemory.metadata) : null;
      if (!groupKey) return null;

      const groupMemories = rawMemories.filter((memory) => getSessionMemoryGroupKey(memory.metadata) === groupKey);
      if (groupMemories.length < SESSION_SUMMARIZATION_TRIGGER_COUNT) return null;

      const sourceMemories = groupMemories.slice(0, Math.min(groupMemories.length - 1, SESSION_SUMMARIZATION_ARCHIVE_COUNT));
      if (sourceMemories.length === 0) return null;

      const summary = buildSessionSummary(sourceMemories);
      if (!summary) return null;

      const [created] = await db
        .insert(agentMemories)
        .values({
          companyId,
          agentId,
          content: summary.content,
          summary: summary.summary,
          source: "session_summary",
          sourceId: null,
          tokenCount: summary.metadata.totalTokenCount || null,
          metadata: summary.metadata,
        })
        .returning();

      await db
        .update(agentMemories)
        .set({
          archived: true,
          updatedAt: new Date(),
        })
        .where(inArray(agentMemories.id, summary.metadata.sourceMemoryIds));

      return created ?? null;
    },
  };
}
