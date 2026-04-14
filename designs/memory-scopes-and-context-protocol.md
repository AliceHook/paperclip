# Design: Memory Scopes & Context Protocol (P0.5 + P0.4)

**Status**: Implemented
**Date**: 2026-04-14

---

## P0.5 — Memory Scopes

### Overview

Extends agent memories with scoping — memories can be private, project-wide, team-wide, or ephemeral (tied to an issue's lifetime).

### Schema Changes: `agent_memories`

New columns added:

| Column | Type | Default | Constraints |
|--------|------|---------|-------------|
| scope | text | 'private' | NOT NULL |
| project_id | uuid | null | FK → projects (SET NULL) |
| issue_id | uuid | null | FK → issues (SET NULL) |
| expires_at | timestamptz | null | — |

**New indexes:**
- `agent_memories_scope_idx` on (scope)
- `agent_memories_project_idx` on (project_id) WHERE project_id IS NOT NULL
- `agent_memories_issue_idx` on (issue_id) WHERE issue_id IS NOT NULL

All existing records default to `scope = 'private'`. No backfill needed.

### Scope Definitions

| Scope | Visibility | Lifetime | Use Case |
|-------|-----------|----------|----------|
| `private` | Only the owning agent | Permanent | Personal learnings, preferences |
| `project` | All agents in the project | Permanent | Project conventions, architecture notes |
| `team` | All agents in the company | Permanent | Cross-project knowledge, company standards |
| `ephemeral` | Agent + issue context | Until issue completion | Working notes, scratch context |

### Validation Rules

- `scope = "project"` → `projectId` is required
- `scope = "ephemeral"` → `issueId` is required
- `scope = "private"` or `"team"` → no additional requirements

### Service Changes

**`list()` extended filters:**
- `scope` — filter by specific scope
- `projectId` — filter by project
- `includeProjectScope` — include project-scoped memories from other agents in same project
- `includeTeamScope` — include team-scoped memories from any agent in the company

**New methods:**
- `listByProject(companyId, projectId)` — all project-scoped memories across agents
- `cleanupExpiredEphemeral()` — delete ephemeral memories where expires_at < now()

**Lifecycle hooks:**
- When issue transitions to done/cancelled → archive linked ephemeral memories

### API Changes

**Modified:** `GET /agents/:agentId/memories`
- New query params: `scope`, `projectId`, `includeProjectScope`, `includeTeamScope`

**New:** `GET /companies/:companyId/projects/:projectId/memories`
- Returns all project-scoped memories across all agents

---

## P0.4 — Scoped Context Loading (L0/L1/L2/L3)

### Overview

Structured context assembly for agent execution. Builds a layered context object with token budgets, injected into the adapter execution pipeline via heartbeat.

### Context Layers

| Layer | Label | Budget | Content | Priority |
|-------|-------|--------|---------|----------|
| **L0** | Identity | ~500 tok | Agent name/role/capabilities, company name/description | Required |
| **L1** | Task | ~2000 tok | Issue title/description/status, parent ancestors, wake reason | Required |
| **L2** | Project | ~3000 tok | Project description, linked goal, related issues (from DAG), project-scoped memories | Important |
| **L3** | Memory | Remaining | Private memories (session summaries prioritized), recent activity log | Optional |

**Default total budget:** 8000 tokens

### Types

```typescript
type ContextLayerLevel = "L0" | "L1" | "L2" | "L3";

interface ContextSection {
  key: string;        // e.g. "agent_identity", "issue_description"
  content: string;
  tokenCount: number;
  priority: number;   // higher = more important, used for truncation
  source: string;     // "agent", "issue", "project", "memory", "activity"
}

interface ContextLayer {
  level: ContextLayerLevel;
  label: string;
  tokenBudget: number;
  tokenCount: number;
  sections: ContextSection[];
}

interface ContextAssemblyResult {
  layers: ContextLayer[];
  totalTokens: number;
  truncatedSections: string[];
  warnings: string[];
}
```

### Assembly Algorithm

1. **L0** (static): Query agent + company → build identity sections → ~1-2 DB queries
2. **L1** (task): Query issue + parent chain + format wake reason → ~1-2 DB queries
3. **L2** (project): Parallel queries for project details, goal, DAG relations, project memories → ~3-4 queries
4. **L3** (memory): Parallel queries for private memories (session summaries first), activity log → ~2-3 queries
5. **Token counting**: `Math.ceil(text.length / 4)` approximation
6. **Truncation**: Per-layer budget enforcement, lowest priority sections truncated first

### Integration Point

**`server/src/services/heartbeat.ts`**: Context assembly is called between workspace resolution and adapter invocation. The result is:
- Injected as `context.paperclipContext` in the execution context object
- Added as `assembledContext` on `AdapterExecutionContext`
- **Non-fatal**: On failure, logs warning and continues without context

### Configuration

Added to `ProjectExecutionWorkspacePolicy`:

```typescript
contextPolicy?: {
  maxTokenBudget?: number;              // default: 8000
  enabledLayers?: ContextLayerLevel[];  // default: all four
}
```

### Adapter Types

`AdapterExecutionContext` extended with:
```typescript
assembledContext?: ContextAssemblyResult;
```

---

## Files Changed

### P0.5
- **MOD** `packages/db/src/schema/agent_memories.ts` — scope, projectId, issueId, expiresAt columns + indexes
- **MOD** `packages/shared/src/constants.ts` — MEMORY_SCOPES
- **MOD** `packages/shared/src/types/memory.ts` — scope fields on AgentMemory
- **MOD** `packages/shared/src/validators/memory.ts` — scope validation + refinements
- **MOD** `server/src/services/memory.ts` — scope filtering, listByProject, cleanupExpiredEphemeral
- **MOD** `server/src/routes/memories.ts` — scope query params + project memories endpoint

### P0.4
- **NEW** `packages/shared/src/types/context-protocol.ts` — all context types
- **NEW** `server/src/services/context-assembly.ts` — 4-layer assembler
- **MOD** `server/src/services/heartbeat.ts` — assembly integration
- **MOD** `packages/adapter-utils/src/types.ts` — assembledContext field
- **MOD** `packages/shared/src/types/workspace-runtime.ts` — contextPolicy config
