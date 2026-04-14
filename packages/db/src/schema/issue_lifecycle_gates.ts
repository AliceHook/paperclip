import { pgTable, uuid, text, timestamp, jsonb, index } from "drizzle-orm/pg-core";
import { companies } from "./companies.js";
import { issues } from "./issues.js";
import { agents } from "./agents.js";

export const issueLifecycleGates = pgTable(
  "issue_lifecycle_gates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id").notNull().references(() => companies.id),
    issueId: uuid("issue_id").notNull().references(() => issues.id, { onDelete: "cascade" }),
    gateType: text("gate_type").notNull(),
    status: text("status").notNull().default("pending"),
    gateConfig: jsonb("gate_config").$type<Record<string, unknown>>(),
    checkedAt: timestamp("checked_at", { withTimezone: true }),
    checkedByAgentId: uuid("checked_by_agent_id").references(() => agents.id),
    checkedByUserId: text("checked_by_user_id"),
    resultDetail: jsonb("result_detail").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    issueGateTypeIdx: index("issue_lifecycle_gates_issue_gate_type_idx").on(table.issueId, table.gateType),
    companyIdx: index("issue_lifecycle_gates_company_idx").on(table.companyId),
  }),
);
