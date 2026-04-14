import { z } from "zod";
import { ISSUE_LIFECYCLE_GATE_TYPES, ISSUE_LIFECYCLE_GATE_STATUSES } from "../constants.js";

export const createLifecycleGateSchema = z.object({
  gateType: z.enum(ISSUE_LIFECYCLE_GATE_TYPES),
  gateConfig: z.record(z.unknown()).optional().nullable(),
});

export type CreateLifecycleGate = z.infer<typeof createLifecycleGateSchema>;

export const updateLifecycleGateSchema = z.object({
  status: z.enum(ISSUE_LIFECYCLE_GATE_STATUSES),
  resultDetail: z.record(z.unknown()).optional().nullable(),
});

export type UpdateLifecycleGate = z.infer<typeof updateLifecycleGateSchema>;
