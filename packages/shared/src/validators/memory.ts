import { z } from "zod";

export const createMemorySchema = z.object({
  content: z.string().min(1).max(50000),
  summary: z.string().max(500).optional().nullable(),
  source: z.enum(["manual", "heartbeat_run", "issue", "tool", "retrieval", "system"]).default("manual"),
  sourceId: z.string().uuid().optional().nullable(),
  tokenCount: z.number().int().min(0).optional().nullable(),
  metadata: z.record(z.unknown()).optional().nullable(),
});

export type CreateMemory = z.infer<typeof createMemorySchema>;

export const updateMemorySchema = z.object({
  content: z.string().min(1).max(50000).optional(),
  summary: z.string().max(500).optional().nullable(),
  metadata: z.record(z.unknown()).optional().nullable(),
  archived: z.boolean().optional(),
});

export type UpdateMemory = z.infer<typeof updateMemorySchema>;

export const searchMemorySchema = z.object({
  query: z.string().min(1).max(1000),
  limit: z.number().int().min(1).max(100).default(20),
  includeArchived: z.boolean().default(false),
});

export type SearchMemory = z.infer<typeof searchMemorySchema>;
