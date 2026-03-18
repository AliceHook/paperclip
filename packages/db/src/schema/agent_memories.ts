import { pgTable, uuid, text, varchar, integer, boolean, timestamp, jsonb, index } from "drizzle-orm/pg-core";
import { agents } from "./agents.js";
import { companies } from "./companies.js";

export const agentMemories = pgTable(
  "agent_memories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id").notNull().references(() => companies.id),
    agentId: uuid("agent_id").notNull().references(() => agents.id, { onDelete: "cascade" }),
    content: text("content").notNull(),
    summary: text("summary"),
    source: varchar("source", { length: 50 }).notNull().default("manual"),
    sourceId: uuid("source_id"),
    tokenCount: integer("token_count"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    archived: boolean("archived").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    companyAgentIdx: index("agent_memories_company_agent_idx").on(table.companyId, table.agentId),
    agentIdIdx: index("agent_memories_agent_id_idx").on(table.agentId),
    sourceIdx: index("agent_memories_source_idx").on(table.source),
    archivedIdx: index("agent_memories_archived_idx").on(table.archived),
    createdAtIdx: index("agent_memories_created_at_idx").on(table.createdAt),
  }),
);
