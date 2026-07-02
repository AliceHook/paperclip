import { Router } from "express";
import { z } from "zod";
import type { Db } from "@paperclipai/db";
import { validate } from "../middleware/validate.js";
import { assertCompanyAccess } from "./authz.js";
import { routingRuleService } from "../services/routing-rules.js";

// ---------------------------------------------------------------------------
// Validation schemas
// ---------------------------------------------------------------------------

const routingConditionsSchema = z.object({
  titlePatterns: z.array(z.string()).optional(),
  descriptionPatterns: z.array(z.string()).optional(),
  labelIds: z.array(z.string().uuid()).optional(),
  projectId: z.string().uuid().optional(),
  priorityIn: z.array(z.string()).optional(),
  createdByAgentId: z.string().uuid().optional(),
});

const routingActionSchema = z.object({
  assignToAgentId: z.string().uuid(),
  setStatus: z.string().optional(),
});

const createRuleSchema = z.object({
  name: z.string().min(1).max(200),
  priority: z.number().int().nonnegative().optional(),
  enabled: z.boolean().optional(),
  conditions: routingConditionsSchema,
  action: routingActionSchema,
});

const updateRuleSchema = createRuleSchema.partial();

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

export function routingRuleRoutes(db: Db) {
  const router = Router();
  const svc = routingRuleService(db);

  // List all routing rules for a company
  router.get("/companies/:companyId/routing-rules", async (req, res) => {
    const companyId = req.params.companyId as string;
    assertCompanyAccess(req, companyId);
    const rules = await svc.list(companyId);
    res.json(rules);
  });

  // Get a single routing rule
  router.get("/routing-rules/:id", async (req, res) => {
    const rule = await svc.getById(req.params.id as string);
    if (!rule) {
      res.status(404).json({ error: "Routing rule not found" });
      return;
    }
    assertCompanyAccess(req, rule.companyId);
    res.json(rule);
  });

  // Create a routing rule
  router.post("/companies/:companyId/routing-rules", validate(createRuleSchema), async (req, res) => {
    const companyId = req.params.companyId as string;
    assertCompanyAccess(req, companyId);
    const rule = await svc.create(companyId, req.body);
    res.status(201).json(rule);
  });

  // Update a routing rule
  router.patch("/routing-rules/:id", validate(updateRuleSchema), async (req, res) => {
    const existing = await svc.getById(req.params.id as string);
    if (!existing) {
      res.status(404).json({ error: "Routing rule not found" });
      return;
    }
    assertCompanyAccess(req, existing.companyId);
    const rule = await svc.update(existing.id, req.body);
    res.json(rule);
  });

  // Delete a routing rule
  router.delete("/routing-rules/:id", async (req, res) => {
    const existing = await svc.getById(req.params.id as string);
    if (!existing) {
      res.status(404).json({ error: "Routing rule not found" });
      return;
    }
    assertCompanyAccess(req, existing.companyId);
    await svc.remove(existing.id);
    res.status(204).end();
  });

  // Routing stats
  router.get("/companies/:companyId/routing-stats", async (req, res) => {
    const companyId = req.params.companyId as string;
    assertCompanyAccess(req, companyId);
    const stats = await svc.getStats(companyId);
    res.json(stats);
  });

  return router;
}
