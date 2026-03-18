import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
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
}

export function memoryService(db: Db) {
  return {
    list: async (filters: MemoryFilters) => {
      const conditions = [
        eq(agentMemories.companyId, filters.companyId),
        eq(agentMemories.agentId, filters.agentId),
      ];

      if (!filters.includeArchived) {
        conditions.push(eq(agentMemories.archived, false));
      }
      if (filters.source) {
        conditions.push(eq(agentMemories.source, filters.source));
      }

      return db
        .select()
        .from(agentMemories)
        .where(and(...conditions))
        .orderBy(desc(agentMemories.createdAt))
        .limit(filters.limit ?? 50)
        .offset(filters.offset ?? 0);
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

      // Text-based search using ILIKE and ts_rank for relevance
      // When pgvector is available, this can be upgraded to semantic search
      const searchPattern = `%${query.replace(/%/g, "\\%").replace(/_/g, "\\_")}%`;

      const results = await db
        .select({
          memory: agentMemories,
          relevance: sql<number>`
            CASE
              WHEN ${agentMemories.content} ILIKE ${`%${query}%`} THEN 1.0
              WHEN ${agentMemories.summary} ILIKE ${`%${query}%`} THEN 0.8
              ELSE 0.0
            END
          `.as("relevance"),
        })
        .from(agentMemories)
        .where(
          and(
            ...conditions,
            or(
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
  };
}
