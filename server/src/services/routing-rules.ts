import { and, asc, eq, sql } from "drizzle-orm";
import type { Db } from "@paperclipai/db";
import { agents, routingRules, routingDecisions } from "@paperclipai/db";
import { logger } from "../middleware/logger.js";

// ---------------------------------------------------------------------------
// Types — mirrors the JSONB shapes defined in routing_rules schema
// ---------------------------------------------------------------------------

export interface RoutingConditions {
  titlePatterns?: string[];
  descriptionPatterns?: string[];
  labelIds?: string[];
  projectId?: string;
  priorityIn?: string[];
  createdByAgentId?: string;
}

export interface RoutingAction {
  assignToAgentId: string;
  setStatus?: string;
}

export interface CreateRoutingRule {
  name: string;
  priority?: number;
  enabled?: boolean;
  conditions: RoutingConditions;
  action: RoutingAction;
}

export interface UpdateRoutingRule {
  name?: string;
  priority?: number;
  enabled?: boolean;
  conditions?: RoutingConditions;
  action?: RoutingAction;
}

export interface RoutingResult {
  matched: boolean;
  ruleId: string | null;
  ruleName: string | null;
  assignToAgentId: string | null;
  setStatus: string | null;
}

// ---------------------------------------------------------------------------
// Rule evaluation engine
// ---------------------------------------------------------------------------

function testPatterns(patterns: string[], text: string): boolean {
  if (!patterns.length) return false;
  for (const pattern of patterns) {
    try {
      const re = new RegExp(pattern, "i");
      if (re.test(text)) return true;
    } catch {
      // Invalid regex — skip silently
      logger.warn({ pattern }, "routing-rules: invalid regex pattern, skipping");
    }
  }
  return false;
}

interface IssueForRouting {
  title: string;
  description?: string | null;
  projectId?: string | null;
  priority?: string | null;
  labelIds?: string[];
  createdByAgentId?: string | null;
}

function evaluateConditions(conditions: RoutingConditions, issue: IssueForRouting): boolean {
  // All non-empty conditions must match (AND logic)

  if (conditions.titlePatterns?.length) {
    if (!testPatterns(conditions.titlePatterns, issue.title)) return false;
  }

  if (conditions.descriptionPatterns?.length) {
    if (!issue.description || !testPatterns(conditions.descriptionPatterns, issue.description)) return false;
  }

  if (conditions.projectId) {
    if (issue.projectId !== conditions.projectId) return false;
  }

  if (conditions.priorityIn?.length) {
    if (!issue.priority || !conditions.priorityIn.includes(issue.priority)) return false;
  }

  if (conditions.labelIds?.length) {
    const issueLabelSet = new Set(issue.labelIds ?? []);
    if (!conditions.labelIds.every((id) => issueLabelSet.has(id))) return false;
  }

  if (conditions.createdByAgentId) {
    if (issue.createdByAgentId !== conditions.createdByAgentId) return false;
  }

  return true;
}

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

export function routingRuleService(db: Db) {
  return {
    // -----------------------------------------------------------------------
    // CRUD
    // -----------------------------------------------------------------------

    async list(companyId: string) {
      return db
        .select()
        .from(routingRules)
        .where(eq(routingRules.companyId, companyId))
        .orderBy(asc(routingRules.priority), asc(routingRules.createdAt));
    },

    async getById(id: string) {
      const [rule] = await db.select().from(routingRules).where(eq(routingRules.id, id));
      return rule ?? null;
    },

    async create(companyId: string, data: CreateRoutingRule) {
      const [rule] = await db
        .insert(routingRules)
        .values({
          companyId,
          name: data.name,
          priority: data.priority ?? 100,
          enabled: data.enabled ?? true,
          conditions: data.conditions,
          action: data.action,
        })
        .returning();
      return rule!;
    },

    async update(id: string, data: UpdateRoutingRule) {
      const [rule] = await db
        .update(routingRules)
        .set({
          ...data,
          updatedAt: new Date(),
        })
        .where(eq(routingRules.id, id))
        .returning();
      return rule ?? null;
    },

    async remove(id: string) {
      const [rule] = await db
        .delete(routingRules)
        .where(eq(routingRules.id, id))
        .returning();
      return rule ?? null;
    },

    // -----------------------------------------------------------------------
    // Route evaluation — the core engine
    // -----------------------------------------------------------------------

    /**
     * Evaluate routing rules for an issue and return the first matching rule.
     * Does NOT apply the assignment — caller is responsible for that.
     */
    async evaluate(companyId: string, issue: IssueForRouting): Promise<RoutingResult> {
      const rules = await db
        .select()
        .from(routingRules)
        .where(
          and(
            eq(routingRules.companyId, companyId),
            eq(routingRules.enabled, true),
          ),
        )
        .orderBy(asc(routingRules.priority), asc(routingRules.createdAt));

      for (const rule of rules) {
        const conditions = rule.conditions as RoutingConditions;
        if (evaluateConditions(conditions, issue)) {
          const action = rule.action as RoutingAction;

          // Verify target agent is available (not terminated/paused)
          const [targetAgent] = await db
            .select({ id: agents.id, status: agents.status })
            .from(agents)
            .where(
              and(
                eq(agents.id, action.assignToAgentId),
                eq(agents.companyId, companyId),
              ),
            );

          if (!targetAgent || targetAgent.status === "terminated" || targetAgent.status === "pending_approval") {
            logger.warn(
              { ruleId: rule.id, agentId: action.assignToAgentId, agentStatus: targetAgent?.status },
              "routing-rules: target agent unavailable, skipping rule",
            );
            continue;
          }

          return {
            matched: true,
            ruleId: rule.id,
            ruleName: rule.name,
            assignToAgentId: action.assignToAgentId,
            setStatus: action.setStatus ?? null,
          };
        }
      }

      return { matched: false, ruleId: null, ruleName: null, assignToAgentId: null, setStatus: null };
    },

    // -----------------------------------------------------------------------
    // Decision logging (metrics)
    // -----------------------------------------------------------------------

    async logDecision(companyId: string, issueId: string, method: string, ruleId?: string | null, ruleName?: string | null, assignedAgentId?: string | null) {
      await db.insert(routingDecisions).values({
        companyId,
        issueId,
        ruleId: ruleId ?? null,
        method,
        matchedRuleName: ruleName ?? null,
        assignedAgentId: assignedAgentId ?? null,
      });
    },

    // -----------------------------------------------------------------------
    // Stats
    // -----------------------------------------------------------------------

    async getStats(companyId: string) {
      const rows = await db
        .select({
          method: routingDecisions.method,
          count: sql<number>`count(*)::int`,
        })
        .from(routingDecisions)
        .where(eq(routingDecisions.companyId, companyId))
        .groupBy(routingDecisions.method);

      const total = rows.reduce((sum, r) => sum + r.count, 0);
      const byMethod: Record<string, number> = {};
      for (const r of rows) {
        byMethod[r.method] = r.count;
      }

      const topRules = await db
        .select({
          ruleName: routingDecisions.matchedRuleName,
          count: sql<number>`count(*)::int`,
        })
        .from(routingDecisions)
        .where(
          and(
            eq(routingDecisions.companyId, companyId),
            eq(routingDecisions.method, "rule"),
          ),
        )
        .groupBy(routingDecisions.matchedRuleName)
        .orderBy(sql`count(*) desc`)
        .limit(10);

      return {
        total,
        byMethod,
        ruleBasedPercent: total > 0 ? Math.round(((byMethod["rule"] ?? 0) / total) * 100) : 0,
        topRules,
      };
    },
  };
}
