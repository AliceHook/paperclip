# Design: Task DAG & Integration Lifecycle (P0.1 + P0.3)

**Status**: Implemented
**Date**: 2026-04-14

---

## P0.1 — Task DAG (Issue Relations)

### Overview

Issue relations enable dependency tracking between issues. An issue can `depend_on` another (blocking), be `related` (informational), or be a `duplicate`.

### Schema: `issue_relations`

| Column | Type | Constraints |
|--------|------|-------------|
| id | uuid | PK, default gen_random_uuid() |
| company_id | uuid | FK → companies, NOT NULL |
| source_issue_id | uuid | FK → issues (CASCADE), NOT NULL |
| target_issue_id | uuid | FK → issues (CASCADE), NOT NULL |
| relation_type | text | NOT NULL (depends_on / related / duplicate) |
| created_by_agent_id | uuid | FK → agents, nullable |
| created_by_user_id | text | nullable |
| created_at | timestamptz | NOT NULL, default now() |

**Constraints:**
- CHECK: source_issue_id != target_issue_id (no self-relations)
- UNIQUE INDEX: (source_issue_id, target_issue_id, relation_type)
- INDEX: (target_issue_id, relation_type)
- INDEX: (company_id)

### Relation Semantics

| Type | Meaning | Direction |
|------|---------|-----------|
| `depends_on` | Source is blocked until target is done | source → target |
| `related` | Informational link | bidirectional |
| `duplicate` | Source is duplicate of target | source → target |

`blocks` is NOT stored — it's the inverse view of `depends_on`.

### API Endpoints

```
GET    /issues/:id/relations              — List all relations (as source and target)
POST   /issues/:id/relations              — Create relation {targetIssueId, relationType}
DELETE /issues/:id/relations/:relationId  — Remove relation
```

### Service Methods

- `listRelations(issueId)` — All relations where issue is source or target, with enriched issue data
- `addRelation(companyId, sourceIssueId, data, actor)` — Validates same company, no self-relation
- `removeRelation(relationId)` — Delete by ID
- `getUnresolvedDependencies(issueId)` — depends_on targets where status ∉ {done, cancelled}
- `isBlocked(issueId)` — True if any unresolved depends_on exists

### Blocking Logic

- **Transition to `in_progress`**: Checks `isBlocked()`, prevents if true
- **Transition to `done`**: Cascades — checks all issues depending on this one; if their dependencies are now fully resolved, they can be unblocked

---

## P0.3 — Integration Lifecycle

### Overview

Extends the issue lifecycle with self-verification and integration gates, ensuring quality checks before review.

### New Statuses

Added between `in_progress` and `in_review`:
- **`self_verified`** — Agent completed work and ran self-tests
- **`integration_ready`** — All gates passed, ready for human review

### Transition Map

```
backlog           → todo, cancelled
todo              → in_progress, blocked, cancelled
in_progress       → self_verified, done (fast-track), blocked, cancelled
self_verified     → integration_ready, in_progress (rollback), blocked, cancelled
integration_ready → in_review, in_progress (rollback), blocked, cancelled
in_review         → done, in_progress (rollback), blocked, cancelled
blocked           → todo, in_progress, cancelled
done              → todo (reopen)
cancelled         → todo (reopen)
```

### Schema: `issue_lifecycle_gates`

| Column | Type | Constraints |
|--------|------|-------------|
| id | uuid | PK, default gen_random_uuid() |
| company_id | uuid | FK → companies, NOT NULL |
| issue_id | uuid | FK → issues (CASCADE), NOT NULL |
| gate_type | text | NOT NULL (tests_pass / lint_clean / review_approved / ci_green / custom) |
| status | text | NOT NULL, default 'pending' |
| gate_config | jsonb | nullable |
| checked_at | timestamptz | nullable |
| checked_by_agent_id | uuid | FK → agents, nullable |
| checked_by_user_id | text | nullable |
| result_detail | jsonb | nullable |
| created_at | timestamptz | NOT NULL, default now() |
| updated_at | timestamptz | NOT NULL, default now() |

**Indexes:**
- (issue_id, gate_type)
- (company_id)

### Gate Enforcement Rules

| Transition | Gate Requirement |
|-----------|-----------------|
| self_verified → integration_ready | `tests_pass` gate must be `passed` |
| integration_ready → in_review | ALL gates must be `passed` or `skipped` |
| Rollback to in_progress | All gates reset to `pending` |

### API Endpoints

```
GET    /issues/:id/gates              — List gates for issue
POST   /issues/:id/gates              — Create gate {gateType, gateConfig?}
PATCH  /issues/:id/gates/:gateId      — Update status {status, resultDetail?}
```

### Service Methods

- `listForIssue(issueId)` — All gates for an issue
- `createGate(companyId, issueId, gateType, config?)` — Provision a gate
- `updateGateStatus(gateId, status, detail?, actor?)` — Update gate result
- `allGatesPassed(issueId)` — True if all gates are passed or skipped
- `resetGates(issueId)` — Reset all gates to pending (on rollback)

---

## Files Changed

### P0.1
- **NEW** `packages/db/src/schema/issue_relations.ts`
- **NEW** `packages/shared/src/types/issue-relation.ts`
- **NEW** `packages/shared/src/validators/issue-relation.ts`
- **MOD** `packages/shared/src/constants.ts` — ISSUE_RELATION_TYPES
- **MOD** `server/src/services/issues.ts` — relation methods + blocking logic
- **MOD** `server/src/routes/issues.ts` — relation endpoints

### P0.3
- **NEW** `packages/db/src/schema/issue_lifecycle_gates.ts`
- **NEW** `packages/shared/src/types/lifecycle-gate.ts`
- **NEW** `packages/shared/src/validators/lifecycle-gate.ts`
- **NEW** `server/src/services/lifecycle-gates.ts`
- **MOD** `packages/shared/src/constants.ts` — new statuses, gate types, transition map
- **MOD** `server/src/services/issues.ts` — transition enforcement + gate checks
- **MOD** `server/src/routes/issues.ts` — gate endpoints
