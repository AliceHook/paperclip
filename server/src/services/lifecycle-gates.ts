import { and, eq, asc } from "drizzle-orm";
import type { Db } from "@paperclipai/db";
import { issueLifecycleGates } from "@paperclipai/db";
import { notFound } from "../errors.js";

export function lifecycleGateService(db: Db) {
  return {
    listForIssue: async (issueId: string) =>
      db
        .select()
        .from(issueLifecycleGates)
        .where(eq(issueLifecycleGates.issueId, issueId))
        .orderBy(asc(issueLifecycleGates.createdAt)),

    getById: async (gateId: string) =>
      db
        .select()
        .from(issueLifecycleGates)
        .where(eq(issueLifecycleGates.id, gateId))
        .then((rows) => rows[0] ?? null),

    createGate: async (
      companyId: string,
      issueId: string,
      data: { gateType: string; gateConfig?: Record<string, unknown> | null },
    ) => {
      const [created] = await db
        .insert(issueLifecycleGates)
        .values({
          companyId,
          issueId,
          gateType: data.gateType,
          gateConfig: data.gateConfig ?? null,
        })
        .returning();
      return created;
    },

    updateGateStatus: async (
      gateId: string,
      data: { status: string; resultDetail?: Record<string, unknown> | null },
      actor: { agentId?: string | null; userId?: string | null },
    ) => {
      const existing = await db
        .select()
        .from(issueLifecycleGates)
        .where(eq(issueLifecycleGates.id, gateId))
        .then((rows) => rows[0] ?? null);
      if (!existing) throw notFound("Gate not found");

      const [updated] = await db
        .update(issueLifecycleGates)
        .set({
          status: data.status,
          resultDetail: data.resultDetail ?? null,
          checkedAt: new Date(),
          checkedByAgentId: actor.agentId ?? null,
          checkedByUserId: actor.userId ?? null,
          updatedAt: new Date(),
        })
        .where(eq(issueLifecycleGates.id, gateId))
        .returning();
      return updated;
    },

    allGatesPassed: async (issueId: string) => {
      const gates = await db
        .select()
        .from(issueLifecycleGates)
        .where(eq(issueLifecycleGates.issueId, issueId));
      if (gates.length === 0) return true;
      return gates.every((g) => g.status === "passed" || g.status === "skipped");
    },

    resetGates: async (issueId: string) =>
      db
        .update(issueLifecycleGates)
        .set({ status: "pending", checkedAt: null, resultDetail: null, updatedAt: new Date() })
        .where(eq(issueLifecycleGates.issueId, issueId))
        .returning(),

    /**
     * Provision gates from a company's gate policy (settings.gatePolicies).
     * Each policy entry: { gateType, assignedAgentId?, gateConfig? }
     */
    provisionFromPolicy: async (
      companyId: string,
      issueId: string,
      policies: Array<{ gateType: string; assignedAgentId?: string; gateConfig?: Record<string, unknown> }>,
    ) => {
      const created = [];
      for (const policy of policies) {
        const gateConfig: Record<string, unknown> = { ...policy.gateConfig };
        if (policy.assignedAgentId) {
          gateConfig.assignedAgentId = policy.assignedAgentId;
        }
        const [gate] = await db
          .insert(issueLifecycleGates)
          .values({
            companyId,
            issueId,
            gateType: policy.gateType,
            gateConfig: Object.keys(gateConfig).length > 0 ? gateConfig : null,
          })
          .returning();
        created.push(gate);
      }
      return created;
    },
  };
}
