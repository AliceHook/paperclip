import { pgTable, uuid, text, integer, boolean, timestamp, jsonb, index, uniqueIndex } from "drizzle-orm/pg-core";
import { companies } from "./companies.js";
import { agents } from "./agents.js";

/**
 * Routing rules for automatic task assignment.
 * Rules are evaluated in priority order (lower number = higher precedence).
 * First matching rule wins.
 */
export const routingRules = pgTable(
  "routing_rules",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    priority: integer("priority").notNull().default(100),
    enabled: boolean("enabled").notNull().default(true),
    conditions: jsonb("conditions").$type<RoutingConditions>().notNull(),
    action: jsonb("action").$type<RoutingAction>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    companyPriorityIdx: index("routing_rules_company_priority_idx").on(table.companyId, table.priority),
    companyNameIdx: uniqueIndex("routing_rules_company_name_idx").on(table.companyId, table.name),
  }),
);

export interface RoutingConditions {
  /** Regex patterns matched against issue title (OR — any match counts) */
  titlePatterns?: string[];
  /** Regex patterns matched against issue description (OR — any match counts) */
  descriptionPatterns?: string[];
  /** Issue must have ALL of these label IDs */
  labelIds?: string[];
  /** Issue must belong to this project */
  projectId?: string;
  /** Issue priority must be one of these values */
  priorityIn?: string[];
  /** Issue was created by this agent */
  createdByAgentId?: string;
}

export interface RoutingAction {
  /** Agent ID to assign the issue to */
  assignToAgentId: string;
  /** Optional status to set (defaults to current status) */
  setStatus?: string;
}

/**
 * Audit log of routing decisions for metrics.
 */
export const routingDecisions = pgTable(
  "routing_decisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
    issueId: uuid("issue_id").notNull(),
    ruleId: uuid("rule_id").references(() => routingRules.id, { onDelete: "set null" }),
    method: text("method").notNull(), // 'rule' | 'manual' | 'unmatched'
    matchedRuleName: text("matched_rule_name"),
    assignedAgentId: uuid("assigned_agent_id").references(() => agents.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    companyIdx: index("routing_decisions_company_idx").on(table.companyId),
    issueIdx: index("routing_decisions_issue_idx").on(table.issueId),
    methodIdx: index("routing_decisions_method_idx").on(table.companyId, table.method),
  }),
);
