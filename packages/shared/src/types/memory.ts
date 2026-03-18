export type MemorySource = "manual" | "heartbeat_run" | "issue" | "tool" | "retrieval" | "system";

export interface AgentMemory {
  id: string;
  companyId: string;
  agentId: string;
  content: string;
  summary: string | null;
  source: MemorySource;
  sourceId: string | null;
  tokenCount: number | null;
  metadata: Record<string, unknown> | null;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AgentMemorySearchResult extends AgentMemory {
  relevance?: number;
}
