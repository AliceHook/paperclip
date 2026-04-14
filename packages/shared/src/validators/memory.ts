import { z } from "zod";
import { MEMORY_SCOPES } from "../constants.js";

export const createMemorySchema = z
  .object({
    content: z.string().min(1).max(50000),
    summary: z.string().max(500).optional().nullable(),
    source: z.enum(["manual", "heartbeat_run", "session_summary", "issue", "tool", "retrieval", "system"]).default("manual"),
    sourceId: z.string().uuid().optional().nullable(),
    tokenCount: z.number().int().min(0).optional().nullable(),
    metadata: z.record(z.unknown()).optional().nullable(),
    scope: z.enum(MEMORY_SCOPES).default("private"),
    projectId: z.string().uuid().optional().nullable(),
    issueId: z.string().uuid().optional().nullable(),
    expiresAt: z.string().datetime().optional().nullable(),
  })
  .refine(
    (data) => data.scope !== "project" || (data.projectId != null),
    { message: "projectId is required when scope is 'project'", path: ["projectId"] },
  )
  .refine(
    (data) => data.scope !== "ephemeral" || (data.issueId != null),
    { message: "issueId is required when scope is 'ephemeral'", path: ["issueId"] },
  );

export type CreateMemory = z.infer<typeof createMemorySchema>;

export const updateMemorySchema = z.object({
  content: z.string().min(1).max(50000).optional(),
  summary: z.string().max(500).optional().nullable(),
  metadata: z.record(z.unknown()).optional().nullable(),
  archived: z.boolean().optional(),
  scope: z.enum(MEMORY_SCOPES).optional(),
  projectId: z.string().uuid().optional().nullable(),
  issueId: z.string().uuid().optional().nullable(),
  expiresAt: z.string().datetime().optional().nullable(),
});

export type UpdateMemory = z.infer<typeof updateMemorySchema>;

export const searchMemorySchema = z.object({
  query: z.string().min(1).max(1000),
  limit: z.number().int().min(1).max(100).default(20),
  includeArchived: z.boolean().default(false),
});

export type SearchMemory = z.infer<typeof searchMemorySchema>;
