import { pgTable, uuid, text, timestamp, uniqueIndex, index, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { companies } from "./companies.js";
import { issues } from "./issues.js";
import { agents } from "./agents.js";

export const issueRelations = pgTable(
  "issue_relations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id").notNull().references(() => companies.id),
    sourceIssueId: uuid("source_issue_id").notNull().references(() => issues.id, { onDelete: "cascade" }),
    targetIssueId: uuid("target_issue_id").notNull().references(() => issues.id, { onDelete: "cascade" }),
    relationType: text("relation_type").notNull(),
    createdByAgentId: uuid("created_by_agent_id").references(() => agents.id),
    createdByUserId: text("created_by_user_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    noSelfRelation: check("issue_relations_no_self", sql`${table.sourceIssueId} != ${table.targetIssueId}`),
    uniqueRelation: uniqueIndex("issue_relations_source_target_type_idx").on(table.sourceIssueId, table.targetIssueId, table.relationType),
    targetTypeIdx: index("issue_relations_target_type_idx").on(table.targetIssueId, table.relationType),
    companyIdx: index("issue_relations_company_idx").on(table.companyId),
  }),
);
