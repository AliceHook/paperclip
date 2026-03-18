import type { AgentMemory, AgentMemorySearchResult } from "@paperclipai/shared";
import { api } from "./client";

export interface MemoryStats {
  total: number;
  archived: number;
  totalTokens: number;
  bySource: Record<string, number>;
}

export const memoriesApi = {
  list: (agentId: string, params?: { source?: string; includeArchived?: boolean; limit?: number; offset?: number }) => {
    const query = new URLSearchParams();
    if (params?.source) query.set("source", params.source);
    if (params?.includeArchived) query.set("includeArchived", "true");
    if (params?.limit) query.set("limit", String(params.limit));
    if (params?.offset) query.set("offset", String(params.offset));
    const qs = query.toString();
    return api.get<AgentMemory[]>(`/agents/${agentId}/memories${qs ? `?${qs}` : ""}`);
  },

  get: (agentId: string, memoryId: string) =>
    api.get<AgentMemory>(`/agents/${agentId}/memories/${memoryId}`),

  create: (agentId: string, data: { content: string; summary?: string; source?: string; metadata?: Record<string, unknown> }) =>
    api.post<AgentMemory>(`/agents/${agentId}/memories`, data),

  update: (agentId: string, memoryId: string, data: { content?: string; summary?: string; archived?: boolean; metadata?: Record<string, unknown> }) =>
    api.patch<AgentMemory>(`/agents/${agentId}/memories/${memoryId}`, data),

  delete: (agentId: string, memoryId: string) =>
    api.delete<{ ok: boolean }>(`/agents/${agentId}/memories/${memoryId}`),

  search: (agentId: string, query: string, limit?: number, includeArchived?: boolean) =>
    api.post<AgentMemorySearchResult[]>(`/agents/${agentId}/memories/search`, {
      query,
      limit: limit ?? 20,
      includeArchived: includeArchived ?? false,
    }),

  stats: (agentId: string) =>
    api.get<MemoryStats>(`/agents/${agentId}/memories/stats`),
};
