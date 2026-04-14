# PaperClip Roadmap v3

**Status**: approved
**Created**: 2026-04-01
**Updated**: 2026-04-14

---

## P0 — Core Execution Discipline

### Implementation Status: Complete

All P0 items have been implemented. See design documents for detailed specifications.

| Item | Description | Complexity | Status |
|------|-------------|-----------|--------|
| P0.1 | Task DAG (issue relations & dependencies) | M | Done |
| P0.2 | Isolation Default (git worktree) | S | Done |
| P0.3 | Integration Lifecycle (statuses & gates) | L | Done |
| P0.4 | Scoped Context Loading (L0-L3) | L | Done |
| P0.5 | Memory Scopes (private/project/team/ephemeral) | M | Done |

### Dependency Graph

```
P0.1 (Task DAG)          — independent
P0.2 (Isolation Default)  — independent
P0.5 (Memory Scopes)      — independent
          │
          ▼
P0.4 (Scoped Context)     — depends on P0.5
P0.3 (Integration LC)     — depends on P0.1
```

### P0 Implementation Spec

**Design Documents:**
- [`designs/task-dag-and-integration-lifecycle.md`](designs/task-dag-and-integration-lifecycle.md) — P0.1 + P0.3: schema, API, transitions, gate enforcement
- [`designs/memory-scopes-and-context-protocol.md`](designs/memory-scopes-and-context-protocol.md) — P0.4 + P0.5: scopes, layers, assembly algorithm

**DB Migrations (3):**
- `0030` — `issue_relations` table (P0.1)
- `0031` — `issue_lifecycle_gates` table + extended statuses (P0.3)
- `0032` — Memory scope columns on `agent_memories` (P0.5)

**Key Changes Summary:**

**P0.1 — Task DAG**: New `issue_relations` table with `depends_on`, `related`, `duplicate` types. Blocking logic prevents `in_progress` transition when dependencies unresolved. Cascade check on issue completion.

**P0.2 — Isolation Default**: Changed `resolveExecutionWorkspaceMode` fallback from `project_primary` to `isolated`. Existing projects with explicit policy unaffected.

**P0.3 — Integration Lifecycle**: Added `self_verified` and `integration_ready` statuses. New `issue_lifecycle_gates` table with gate enforcement (tests must pass before integration, all gates before review). Full transition map with rollback support.

**P0.4 — Scoped Context Loading**: 4-layer context assembly (L0 identity, L1 task, L2 project, L3 memory) with configurable token budgets. Integrated into heartbeat → adapter pipeline. Non-fatal on failure.

**P0.5 — Memory Scopes**: Extended `agent_memories` with `scope` (private/project/team/ephemeral), `project_id`, `issue_id`, `expires_at`. Scope-aware filtering. Ephemeral cleanup on issue completion.

### Verification

```bash
pnpm db:generate          # generate migrations from schema changes
pnpm db:migrate           # apply migrations
pnpm -r typecheck         # all packages
pnpm test:run             # unit tests
pnpm build                # production build
```

---

## P1 — Planned (Next)

_To be detailed in future iterations._

## P2 — Future

_To be detailed in future iterations._
