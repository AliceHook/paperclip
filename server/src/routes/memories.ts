import { Router } from "express";
import type { Db } from "@paperclipai/db";
import { createMemorySchema, updateMemorySchema, searchMemorySchema } from "@paperclipai/shared";
import { validate } from "../middleware/validate.js";
import { memoryService, agentService, logActivity } from "../services/index.js";
import { assertCompanyAccess, getActorInfo } from "./authz.js";

export function memoryRoutes(db: Db) {
  const router = Router();
  const memories = memoryService(db);
  const agents = agentService(db);

  async function resolveAgentCompany(agentId: string) {
    const agent = await agents.getById(agentId);
    if (!agent) return null;
    return agent;
  }

  // List memories for an agent
  router.get("/agents/:agentId/memories", async (req, res) => {
    const agentId = req.params.agentId as string;
    const agent = await resolveAgentCompany(agentId);
    if (!agent) {
      res.status(404).json({ error: "Agent not found" });
      return;
    }
    assertCompanyAccess(req, agent.companyId);

    const source = req.query.source as string | undefined;
    const scope = req.query.scope as string | undefined;
    const projectId = req.query.projectId as string | undefined;
    const includeArchived = req.query.includeArchived === "true";
    const includeProjectScope = req.query.includeProjectScope === "true";
    const includeTeamScope = req.query.includeTeamScope === "true";
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 50;
    const offset = req.query.offset ? parseInt(req.query.offset as string, 10) : 0;

    const result = await memories.list({
      companyId: agent.companyId,
      agentId,
      source,
      scope,
      projectId,
      includeArchived,
      includeProjectScope,
      includeTeamScope,
      limit: Math.min(limit, 100),
      offset,
    });
    res.json(result);
  });

  // Get single memory
  router.get("/agents/:agentId/memories/:memoryId", async (req, res) => {
    const agentId = req.params.agentId as string;
    const memoryId = req.params.memoryId as string;
    const agent = await resolveAgentCompany(agentId);
    if (!agent) {
      res.status(404).json({ error: "Agent not found" });
      return;
    }
    assertCompanyAccess(req, agent.companyId);

    const memory = await memories.getById(memoryId);
    if (!memory || memory.agentId !== agentId) {
      res.status(404).json({ error: "Memory not found" });
      return;
    }
    res.json(memory);
  });

  // Create memory
  router.post("/agents/:agentId/memories", validate(createMemorySchema), async (req, res) => {
    const agentId = req.params.agentId as string;
    const agent = await resolveAgentCompany(agentId);
    if (!agent) {
      res.status(404).json({ error: "Agent not found" });
      return;
    }
    assertCompanyAccess(req, agent.companyId);

    const memory = await memories.create(agent.companyId, agentId, req.body);

    const actor = getActorInfo(req);
    await logActivity(db, {
      companyId: agent.companyId,
      actorType: actor.actorType,
      actorId: actor.actorId,
      agentId: actor.agentId,
      action: "memory.created",
      entityType: "agent_memory",
      entityId: memory.id,
      details: { source: memory.source, scope: memory.scope },
    });

    res.status(201).json(memory);
  });

  // Update memory
  router.patch("/agents/:agentId/memories/:memoryId", validate(updateMemorySchema), async (req, res) => {
    const agentId = req.params.agentId as string;
    const memoryId = req.params.memoryId as string;
    const agent = await resolveAgentCompany(agentId);
    if (!agent) {
      res.status(404).json({ error: "Agent not found" });
      return;
    }
    assertCompanyAccess(req, agent.companyId);

    const existing = await memories.getById(memoryId);
    if (!existing || existing.agentId !== agentId) {
      res.status(404).json({ error: "Memory not found" });
      return;
    }

    const updated = await memories.update(memoryId, req.body);

    const actor = getActorInfo(req);
    await logActivity(db, {
      companyId: agent.companyId,
      actorType: actor.actorType,
      actorId: actor.actorId,
      agentId: actor.agentId,
      action: req.body.archived !== undefined ? "memory.archived" : "memory.updated",
      entityType: "agent_memory",
      entityId: memoryId,
    });

    res.json(updated);
  });

  // Delete memory
  router.delete("/agents/:agentId/memories/:memoryId", async (req, res) => {
    const agentId = req.params.agentId as string;
    const memoryId = req.params.memoryId as string;
    const agent = await resolveAgentCompany(agentId);
    if (!agent) {
      res.status(404).json({ error: "Agent not found" });
      return;
    }
    assertCompanyAccess(req, agent.companyId);

    const existing = await memories.getById(memoryId);
    if (!existing || existing.agentId !== agentId) {
      res.status(404).json({ error: "Memory not found" });
      return;
    }

    await memories.delete(memoryId);

    const actor = getActorInfo(req);
    await logActivity(db, {
      companyId: agent.companyId,
      actorType: actor.actorType,
      actorId: actor.actorId,
      agentId: actor.agentId,
      action: "memory.deleted",
      entityType: "agent_memory",
      entityId: memoryId,
    });

    res.json({ ok: true });
  });

  // Search memories
  router.post("/agents/:agentId/memories/search", validate(searchMemorySchema), async (req, res) => {
    const agentId = req.params.agentId as string;
    const agent = await resolveAgentCompany(agentId);
    if (!agent) {
      res.status(404).json({ error: "Agent not found" });
      return;
    }
    assertCompanyAccess(req, agent.companyId);

    const { query, limit, includeArchived } = req.body;
    const results = await memories.search(agent.companyId, agentId, query, limit, includeArchived);
    res.json(results);
  });

  // Memory stats for an agent
  router.get("/agents/:agentId/memories/stats", async (req, res) => {
    const agentId = req.params.agentId as string;
    const agent = await resolveAgentCompany(agentId);
    if (!agent) {
      res.status(404).json({ error: "Agent not found" });
      return;
    }
    assertCompanyAccess(req, agent.companyId);

    const stats = await memories.stats(agent.companyId, agentId);
    res.json(stats);
  });

  // List project-scoped memories across all agents
  router.get("/companies/:companyId/projects/:projectId/memories", async (req, res) => {
    const companyId = req.params.companyId as string;
    const projectId = req.params.projectId as string;
    assertCompanyAccess(req, companyId);

    const includeArchived = req.query.includeArchived === "true";
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 50;
    const offset = req.query.offset ? parseInt(req.query.offset as string, 10) : 0;

    const result = await memories.listByProject(companyId, projectId, {
      includeArchived,
      limit: Math.min(limit, 100),
      offset,
    });
    res.json(result);
  });

  return router;
}
