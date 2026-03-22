import { and, desc, eq, gte, inArray, isNotNull, lte, not, sql } from "drizzle-orm";
import type { Db } from "@paperclipai/db";
import type { CostDashboardPeriod } from "@paperclipai/shared";
import { addPeriods, resolveRunCost, startOfPeriod } from "@paperclipai/shared";
import { activityLog, agents, companies, costEvents, heartbeatRuns, issues, projects } from "@paperclipai/db";
import { notFound, unprocessable } from "../errors.js";
import {
  buildCostBreakdown,
  buildEfficiencyTrend,
  estimateLiveRunCost,
  type CostDashboardRunRecord,
} from "./cost-dashboard.js";

export interface CostDateRange {
  from?: Date;
  to?: Date;
}

export function costService(db: Db) {
  return {
    createEvent: async (companyId: string, data: Omit<typeof costEvents.$inferInsert, "companyId">) => {
      const agent = await db
        .select()
        .from(agents)
        .where(eq(agents.id, data.agentId))
        .then((rows) => rows[0] ?? null);

      if (!agent) throw notFound("Agent not found");
      if (agent.companyId !== companyId) {
        throw unprocessable("Agent does not belong to company");
      }

      const event = await db
        .insert(costEvents)
        .values({ ...data, companyId })
        .returning()
        .then((rows) => rows[0]);

      await db
        .update(agents)
        .set({
          spentMonthlyCents: sql`${agents.spentMonthlyCents} + ${event.costCents}`,
          updatedAt: new Date(),
        })
        .where(eq(agents.id, event.agentId));

      await db
        .update(companies)
        .set({
          spentMonthlyCents: sql`${companies.spentMonthlyCents} + ${event.costCents}`,
          updatedAt: new Date(),
        })
        .where(eq(companies.id, companyId));

      const updatedAgent = await db
        .select()
        .from(agents)
        .where(eq(agents.id, event.agentId))
        .then((rows) => rows[0] ?? null);

      if (
        updatedAgent &&
        updatedAgent.budgetMonthlyCents > 0 &&
        updatedAgent.spentMonthlyCents >= updatedAgent.budgetMonthlyCents &&
        updatedAgent.status !== "paused" &&
        updatedAgent.status !== "terminated"
      ) {
        await db
          .update(agents)
          .set({ status: "paused", updatedAt: new Date() })
          .where(eq(agents.id, updatedAgent.id));
      }

      return event;
    },

    summary: async (companyId: string, range?: CostDateRange) => {
      const company = await db
        .select()
        .from(companies)
        .where(eq(companies.id, companyId))
        .then((rows) => rows[0] ?? null);

      if (!company) throw notFound("Company not found");

      const conditions: ReturnType<typeof eq>[] = [eq(costEvents.companyId, companyId)];
      if (range?.from) conditions.push(gte(costEvents.occurredAt, range.from));
      if (range?.to) conditions.push(lte(costEvents.occurredAt, range.to));

      const [{ total }] = await db
        .select({
          total: sql<number>`coalesce(sum(${costEvents.costCents}), 0)::int`,
        })
        .from(costEvents)
        .where(and(...conditions));

      const spendCents = Number(total);
      const utilization =
        company.budgetMonthlyCents > 0
          ? (spendCents / company.budgetMonthlyCents) * 100
          : 0;

      return {
        companyId,
        spendCents,
        budgetCents: company.budgetMonthlyCents,
        utilizationPercent: Number(utilization.toFixed(2)),
      };
    },

    byAgent: async (companyId: string, range?: CostDateRange) => {
      const conditions: ReturnType<typeof eq>[] = [eq(costEvents.companyId, companyId)];
      if (range?.from) conditions.push(gte(costEvents.occurredAt, range.from));
      if (range?.to) conditions.push(lte(costEvents.occurredAt, range.to));

      const costRows = await db
        .select({
          agentId: costEvents.agentId,
          agentName: agents.name,
          agentStatus: agents.status,
          costCents: sql<number>`coalesce(sum(${costEvents.costCents}), 0)::int`,
          inputTokens: sql<number>`coalesce(sum(${costEvents.inputTokens}), 0)::int`,
          outputTokens: sql<number>`coalesce(sum(${costEvents.outputTokens}), 0)::int`,
        })
        .from(costEvents)
        .leftJoin(agents, eq(costEvents.agentId, agents.id))
        .where(and(...conditions))
        .groupBy(costEvents.agentId, agents.name, agents.status)
        .orderBy(desc(sql`coalesce(sum(${costEvents.costCents}), 0)::int`));

      const runConditions: ReturnType<typeof eq>[] = [eq(heartbeatRuns.companyId, companyId)];
      if (range?.from) runConditions.push(gte(heartbeatRuns.finishedAt, range.from));
      if (range?.to) runConditions.push(lte(heartbeatRuns.finishedAt, range.to));

      const runRows = await db
        .select({
          agentId: heartbeatRuns.agentId,
          apiRunCount:
            sql<number>`coalesce(sum(case when coalesce((${heartbeatRuns.usageJson} ->> 'billingType'), 'unknown') = 'api' then 1 else 0 end), 0)::int`,
          subscriptionRunCount:
            sql<number>`coalesce(sum(case when coalesce((${heartbeatRuns.usageJson} ->> 'billingType'), 'unknown') = 'subscription' then 1 else 0 end), 0)::int`,
          subscriptionInputTokens:
            sql<number>`coalesce(sum(case when coalesce((${heartbeatRuns.usageJson} ->> 'billingType'), 'unknown') = 'subscription' then coalesce((${heartbeatRuns.usageJson} ->> 'inputTokens')::int, 0) else 0 end), 0)::int`,
          subscriptionOutputTokens:
            sql<number>`coalesce(sum(case when coalesce((${heartbeatRuns.usageJson} ->> 'billingType'), 'unknown') = 'subscription' then coalesce((${heartbeatRuns.usageJson} ->> 'outputTokens')::int, 0) else 0 end), 0)::int`,
        })
        .from(heartbeatRuns)
        .where(and(...runConditions))
        .groupBy(heartbeatRuns.agentId);

      const runRowsByAgent = new Map(runRows.map((row) => [row.agentId, row]));
      return costRows.map((row) => {
        const runRow = runRowsByAgent.get(row.agentId);
        return {
          ...row,
          apiRunCount: runRow?.apiRunCount ?? 0,
          subscriptionRunCount: runRow?.subscriptionRunCount ?? 0,
          subscriptionInputTokens: runRow?.subscriptionInputTokens ?? 0,
          subscriptionOutputTokens: runRow?.subscriptionOutputTokens ?? 0,
        };
      });
    },

    byProject: async (companyId: string, range?: CostDateRange) => {
      const issueIdAsText = sql<string>`${issues.id}::text`;
      const runProjectLinks = db
        .selectDistinctOn([activityLog.runId, issues.projectId], {
          runId: activityLog.runId,
          projectId: issues.projectId,
        })
        .from(activityLog)
        .innerJoin(
          issues,
          and(
            eq(activityLog.entityType, "issue"),
            eq(activityLog.entityId, issueIdAsText),
          ),
        )
        .where(
          and(
            eq(activityLog.companyId, companyId),
            eq(issues.companyId, companyId),
            isNotNull(activityLog.runId),
            isNotNull(issues.projectId),
          ),
        )
        .orderBy(activityLog.runId, issues.projectId, desc(activityLog.createdAt))
        .as("run_project_links");

      const conditions: ReturnType<typeof eq>[] = [eq(heartbeatRuns.companyId, companyId)];
      if (range?.from) conditions.push(gte(heartbeatRuns.finishedAt, range.from));
      if (range?.to) conditions.push(lte(heartbeatRuns.finishedAt, range.to));

      const costCentsExpr = sql<number>`coalesce(sum(round(coalesce((${heartbeatRuns.usageJson} ->> 'costUsd')::numeric, 0) * 100)), 0)::int`;

      return db
        .select({
          projectId: runProjectLinks.projectId,
          projectName: projects.name,
          costCents: costCentsExpr,
          inputTokens: sql<number>`coalesce(sum(coalesce((${heartbeatRuns.usageJson} ->> 'inputTokens')::int, 0)), 0)::int`,
          outputTokens: sql<number>`coalesce(sum(coalesce((${heartbeatRuns.usageJson} ->> 'outputTokens')::int, 0)), 0)::int`,
        })
        .from(runProjectLinks)
        .innerJoin(heartbeatRuns, eq(runProjectLinks.runId, heartbeatRuns.id))
        .innerJoin(projects, eq(runProjectLinks.projectId, projects.id))
        .where(and(...conditions))
        .groupBy(runProjectLinks.projectId, projects.name)
        .orderBy(desc(costCentsExpr));
    },

    dashboard: async (companyId: string, period: CostDashboardPeriod = "day") => {
      const company = await db
        .select()
        .from(companies)
        .where(eq(companies.id, companyId))
        .then((rows) => rows[0] ?? null);

      if (!company) throw notFound("Company not found");

      const now = new Date();
      const selectedRangeStart = addPeriods(
        startOfPeriod(now, period),
        period,
        -(period === "day" ? 13 : 11),
      );
      const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

      const completedRunRows = await db
        .select({
          runId: heartbeatRuns.id,
          agentId: heartbeatRuns.agentId,
          agentName: agents.name,
          status: heartbeatRuns.status,
          startedAt: heartbeatRuns.startedAt,
          finishedAt: heartbeatRuns.finishedAt,
          createdAt: heartbeatRuns.createdAt,
          usageJson: heartbeatRuns.usageJson,
          resultJson: heartbeatRuns.resultJson,
          issueId: sql<string | null>`${heartbeatRuns.contextSnapshot} ->> 'issueId'`.as("issueId"),
        })
        .from(heartbeatRuns)
        .innerJoin(agents, eq(heartbeatRuns.agentId, agents.id))
        .where(
          and(
            eq(heartbeatRuns.companyId, companyId),
            not(inArray(heartbeatRuns.status, ["queued", "running"])),
          ),
        )
        .orderBy(desc(heartbeatRuns.createdAt));

      const activeRunRows = await db
        .select({
          runId: heartbeatRuns.id,
          agentId: heartbeatRuns.agentId,
          agentName: agents.name,
          status: heartbeatRuns.status,
          startedAt: heartbeatRuns.startedAt,
          finishedAt: heartbeatRuns.finishedAt,
          createdAt: heartbeatRuns.createdAt,
          usageJson: heartbeatRuns.usageJson,
          resultJson: heartbeatRuns.resultJson,
          issueId: sql<string | null>`${heartbeatRuns.contextSnapshot} ->> 'issueId'`.as("issueId"),
        })
        .from(heartbeatRuns)
        .innerJoin(agents, eq(heartbeatRuns.agentId, agents.id))
        .where(
          and(
            eq(heartbeatRuns.companyId, companyId),
            inArray(heartbeatRuns.status, ["queued", "running"]),
          ),
        )
        .orderBy(desc(heartbeatRuns.createdAt));

      const eventRows = await db
        .select({
          id: costEvents.id,
          agentId: costEvents.agentId,
          agentName: agents.name,
          issueId: costEvents.issueId,
          occurredAt: costEvents.occurredAt,
          inputTokens: costEvents.inputTokens,
          outputTokens: costEvents.outputTokens,
          costCents: costEvents.costCents,
        })
        .from(costEvents)
        .leftJoin(agents, eq(costEvents.agentId, agents.id))
        .where(eq(costEvents.companyId, companyId));

      const issueIds = Array.from(
        new Set(
          [...completedRunRows, ...activeRunRows, ...eventRows]
            .map((row) => row.issueId)
            .filter((value): value is string => !!value),
        ),
      );
      const issueRows =
        issueIds.length > 0
          ? await db
              .select({
                id: issues.id,
                identifier: issues.identifier,
                title: issues.title,
              })
              .from(issues)
              .where(inArray(issues.id, issueIds))
          : [];
      const issuesById = new Map(issueRows.map((row) => [row.id, row]));

      const completedRuns = completedRunRows.map((row) => {
        const resolved = resolveRunCost({
          usageJson: row.usageJson ?? null,
          resultJson: row.resultJson ?? null,
        });
        const issue = row.issueId ? issuesById.get(row.issueId) ?? null : null;
        const durationMs =
          row.startedAt && row.finishedAt
            ? Math.max(0, row.finishedAt.getTime() - row.startedAt.getTime())
            : null;
        return {
          runId: row.runId,
          agentId: row.agentId,
          agentName: row.agentName,
          status: row.status,
          startedAt: row.startedAt,
          finishedAt: row.finishedAt,
          createdAt: row.createdAt,
          issueId: row.issueId,
          issueIdentifier: issue?.identifier ?? null,
          issueTitle: issue?.title ?? null,
          durationMs,
          ...resolved,
        };
      });

      const selectedRuns = completedRuns.filter((run) => {
        const sourceDate = run.finishedAt ?? run.startedAt ?? run.createdAt;
        return sourceDate.getTime() >= selectedRangeStart.getTime();
      });
      const monthRuns = completedRuns.filter((run) => {
        const sourceDate = run.finishedAt ?? run.startedAt ?? run.createdAt;
        return sourceDate.getTime() >= monthStart.getTime();
      });

      const selectedEventRows = eventRows.filter((event) => event.occurredAt.getTime() >= selectedRangeStart.getTime());
      const monthEventRows = eventRows.filter((event) => event.occurredAt.getTime() >= monthStart.getTime());

      const selectedRunSpendCents = selectedRuns.reduce((sum, run) => sum + run.costCents, 0);
      const selectedEventSpendCents = selectedEventRows.reduce((sum, event) => sum + event.costCents, 0);
      const monthRunSpendCents = monthRuns.reduce((sum, run) => sum + run.costCents, 0);
      const monthEventSpendCents = monthEventRows.reduce((sum, event) => sum + event.costCents, 0);
      const allTimeRunSpendCents = completedRuns.reduce((sum, run) => sum + run.costCents, 0);
      const allTimeEventSpendCents = eventRows.reduce((sum, event) => sum + event.costCents, 0);

      const selectedRangeSpendCents = selectedEventSpendCents > 0 ? selectedEventSpendCents : selectedRunSpendCents;
      const monthSpendCents = monthEventSpendCents > 0 ? monthEventSpendCents : monthRunSpendCents;
      const allTimeSpendCents = allTimeEventSpendCents > 0 ? allTimeEventSpendCents : allTimeRunSpendCents;
      const utilizationPercent =
        company.budgetMonthlyCents > 0
          ? Number(((monthSpendCents / company.budgetMonthlyCents) * 100).toFixed(2))
          : 0;

      const historyByKey = new Map<string, { costCents: number; durationMs: number }>();
      const historyByModel = new Map<string, { costCents: number; durationMs: number }>();
      for (const run of completedRuns) {
        if (!run.startedAt || !run.finishedAt || run.durationMs == null || run.durationMs <= 0 || run.costCents <= 0) {
          continue;
        }
        const modelKey = run.model ?? "unknown";
        const combinedKey = `${run.agentId}::${modelKey}`;
        const combined = historyByKey.get(combinedKey) ?? { costCents: 0, durationMs: 0 };
        combined.costCents += run.costCents;
        combined.durationMs += run.durationMs;
        historyByKey.set(combinedKey, combined);

        const modelHistory = historyByModel.get(modelKey) ?? { costCents: 0, durationMs: 0 };
        modelHistory.costCents += run.costCents;
        modelHistory.durationMs += run.durationMs;
        historyByModel.set(modelKey, modelHistory);
      }

      const liveRuns = activeRunRows.map((row) => {
        const resolved = resolveRunCost({
          usageJson: row.usageJson ?? null,
          resultJson: row.resultJson ?? null,
        });
        const issue = row.issueId ? issuesById.get(row.issueId) ?? null : null;
        const modelKey = resolved.model ?? "unknown";
        const history =
          historyByKey.get(`${row.agentId}::${modelKey}`) ??
          historyByModel.get(modelKey) ??
          { costCents: 0, durationMs: 0 };
        const startedAt = row.startedAt ?? row.createdAt;
        const estimate = estimateLiveRunCost({
          startedAt,
          now,
          historicalCostCents: history.costCents,
          historicalDurationMs: history.durationMs,
        });
        return {
          runId: row.runId,
          agentId: row.agentId,
          agentName: row.agentName,
          issueId: row.issueId,
          issueIdentifier: issue?.identifier ?? null,
          issueTitle: issue?.title ?? null,
          model: resolved.model,
          startedAt,
          status: row.status,
          estimatedCostCents: estimate.estimatedCostCents,
          estimatedRateCentsPerHour: estimate.estimatedRateCentsPerHour,
        };
      });

      const runRecords: CostDashboardRunRecord[] = selectedRuns.map((run) => ({
        runId: run.runId,
        agentId: run.agentId,
        agentName: run.agentName,
        status: run.status,
        startedAt: run.startedAt,
        finishedAt: run.finishedAt,
        costCents: run.costCents,
        outputTokens: run.outputTokens,
      }));
      for (const event of selectedEventRows) {
        runRecords.push({
          runId: `cost-event:${event.id}`,
          agentId: event.agentId,
          agentName: event.agentName,
          status: "reported",
          startedAt: event.occurredAt,
          finishedAt: event.occurredAt,
          costCents: event.costCents,
          outputTokens: event.outputTokens,
        });
      }

      const topRuns = [...selectedRuns]
        .sort((a, b) => b.costCents - a.costCents)
        .slice(0, 5)
        .map((run) => ({
          runId: run.runId,
          agentId: run.agentId,
          agentName: run.agentName,
          issueId: run.issueId,
          issueIdentifier: run.issueIdentifier,
          issueTitle: run.issueTitle,
          model: run.model,
          status: run.status,
          startedAt: run.startedAt,
          finishedAt: run.finishedAt,
          durationMs: run.durationMs,
          inputTokens: run.inputTokens,
          outputTokens: run.outputTokens,
          costCents: run.costCents,
          pricedFrom: run.pricedFrom,
        }));

      return {
        companyId,
        period,
        snapshotAt: now.toISOString(),
        summary: {
          selectedRangeSpendCents,
          monthSpendCents,
          allTimeSpendCents,
          budgetCents: company.budgetMonthlyCents,
          utilizationPercent,
          activeRunEstimateCents: liveRuns.reduce((sum, run) => sum + run.estimatedCostCents, 0),
          activeRunCount: liveRuns.length,
        },
        breakdown: buildCostBreakdown(runRecords, period, now),
        efficiency: buildEfficiencyTrend(runRecords, period, now),
        liveRuns,
        topRuns,
        pricing: {
          pricedRunCount: selectedRuns.filter((run) => run.pricedFrom !== "unknown").length,
          unpricedRunCount: selectedRuns.filter((run) => run.pricedFrom === "unknown").length,
        },
      };
    },
  };
}
