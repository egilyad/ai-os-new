# TRS R1 implementation checkpoint — A/B

**Date:** 2026-12-21  
**Branch:** `feat/component-registry-core`  
**Scope:** Contract separation and state-aware Question Grid planning only.

## Implemented in the branch

- `src/kernel/contracts/topic-research-system.ts`
  - Separates ten epistemic research states from execution state and terminal disposition.
  - Introduces typed dependency edges, explicit acceptance policy for `verified_multi` and `not_found`.
  - Adds a plan result with runnable waves, explicit blockers and deferred node IDs.
- `src/kernel/services/topic-research/question-grid-planner.ts`
  - Validates blank/duplicate IDs, duplicate edges, missing references, unsupported dependency acceptance and cycles.
  - Plans only the currently runnable wave; dependent questions remain blocked until their prerequisite has a persisted accepted epistemic result.
  - Does not schedule already terminal `complete`, `verified_multi`, `not_found`, `out_of_scope` or `dismissed` question revisions again.
  - Returns blocker reason and prerequisite ID; callers must persist outcomes and re-run the planner before the next wave.
  - Removes the old waves-only API: callers must consume the full plan so blocked dependencies cannot be silently hidden.
- `src/kernel/services/topic-research/coverage-matrix.ts`
  - Updates the legacy prototype to read the new epistemic status field so the contract refactor remains type-consistent. Its scalar ratio is still explicitly legacy and is not the R1-C deliverable.
- `src/kernel/services/topic-research/topic-research.test.ts`
  - Adds cases for unsatisfied/running prerequisites, accepted completed prerequisites, explicit `verified_multi` and `not_found` policy, failed/paused/blocked/skipped prerequisites, epistemic blockers, DAG validation, deterministic ordering and terminal revision exclusion.

## Important behavior change

A prerequisite appearing in a plan is **not** treated as completed. The planner returns only work runnable against the state currently persisted. After execution and answer persistence, the caller must invoke the planner again. This avoids speculative future waves that could dispatch dependents before the predecessor result exists.

## Not yet implemented

- Full epistemic transition validator and immutable answer revisions.
- Nine-dimension evidence-backed Coverage Matrix (R1-C).
- Dexie repository and migrations (R1-D).
- Budget reservation, idempotent operation journal and orchestrator (R1-E).
- UI, route and deterministic export (R1-F).

## Verification status

Tests have been authored but **not executed in this environment**. No CI workflow run has yet been confirmed for the latest implementation commit. This checkpoint is not an R1-A/B acceptance declaration and does not authorize DI/provider wiring.
