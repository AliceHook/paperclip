import { pgTable, uuid, text, varchar, integer, boolean, timestamp, jsonb, index } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { agents } from "./agents.js";
import { companies } from "./companies.js";
import { projects } from "./projects.js";
import { issues } from "./issues.js";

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
    scope: text("scope").notNull().default("private"),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
    issueId: uuid("issue_id").references(() => issues.id, { onDelete: "set null" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    companyAgentIdx: index("agent_memories_company_agent_idx").on(table.companyId, table.agentId),
    agentIdIdx: index("agent_memories_agent_id_idx").on(table.agentId),
    sourceIdx: index("agent_memories_source_idx").on(table.source),
    archivedIdx: index("agent_memories_archived_idx").on(table.archived),
    createdAtIdx: index("agent_memories_created_at_idx").on(table.createdAt),
    scopeIdx: index("agent_memories_scope_idx").on(table.scope),
    projectIdx: index("agent_memories_project_id_idx").on(table.projectId).where(sql`project_id IS NOT NULL`),
    issueIdx: index("agent_memories_issue_id_idx").on(table.issueId).where(sql`issue_id IS NOT NULL`),
  }),
);
