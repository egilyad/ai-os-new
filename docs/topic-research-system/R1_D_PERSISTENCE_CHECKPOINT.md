# TRS R1-D implementation checkpoint — Dexie persistence

**Date:** 2026-12-21  
**Branch:** `feat/component-registry-core`  
**Scope:** Local-first session repository, revision-safe checkpoints and explicit run recovery.

## Implemented

- `src/kernel/contracts/topic-research-persistence.ts` defines persisted session, profile snapshot, answer revision, source reference, cycle history, run lease and repository contracts.
- `src/kernel/services/topic-research/dexie-topic-research-session-store.ts` implements `DexieTopicResearchSessionStore` over the existing shared Dexie `keyValue` table.
- Persisted answer revisions retain claim-to-source links, depth, perspectives, implementation references, contradictions and cross-check state.
- `coverage-evidence-adapter.ts` deterministically projects persisted answers and source references into the R1-C `CoverageEvidenceRecord` shape; unprofiled questions are not assigned to arbitrary coverage cells.
- Records are namespaced under `topic-research:session:`; no new database or IndexedDB object store is created.
- Create, checkpoint, claim, recovery and owned-save operations use read/write Dexie transactions.
- Checkpoints use an expected session revision (compare-and-swap) and increment the stored KV version.
- Answer revisions, source references, Coverage Matrix snapshots and cycle history are append-only.
- Run claims and explicit recovery increment a fencing epoch. A previous owner cannot save after a newer epoch takes over.
- Read boundaries validate the session envelope, profile identity/parent references and cycles, Question Grid DAG/profile references, source identity, answer-to-question/source links, contiguous answer revisions, and Coverage Matrix ownership/provenance references.

## Why no Dexie schema migration

The repository already has an established shared `keyValue` store and multiple domain repositories use namespaced, typed records there. TRS uses that existing storage contract rather than adding tables or changing the global Dexie schema. This is intentional: no migration is required for R1-D, and existing browser databases remain readable.

## Tests authored

- Create/read and duplicate protection.
- Real IndexedDB close/reopen durability and recovery integration tests.
- Corrupt/mismatched record rejection.
- Compare-and-swap checkpoint revision.
- Append-only answer revision history.
- Explicit recovery and monotonically increasing fencing epochs.
- Stale-owner fencing and current-owner persistence.
- Coverage evidence adapter preserves answer/source provenance for the pure R1-C calculation.
- Duplicate profile/source identity, unresolved profile parent, dependency-cycle and provenance rejection.
- Added `.github/workflows/topic-research-tests.yml` to run the focused TRS planner, coverage, persistence, journal and orchestrator test files on relevant branch/PR changes; the typecheck step is informational because the repository currently has unrelated baseline type errors.

Tests are authored. The dedicated TRS workflow has been added, but no completed run for the latest head has been observed yet. Do not treat the suite as passing until that workflow completes.

## Remaining R1-D work / limits

- Added an IndexedDB integration suite using `fake-indexeddb` to verify close/reopen durability, atomic compare-and-swap and recovery after a simulated restart. It is included in the focused TRS workflow but has not yet completed in CI.
- Tighten the domain validators for complete QuestionGrid and Coverage Matrix cell semantics before treating imported/exported records as trusted.
- Full browser restart integration for the operation journal remains pending.
- R1-E journal/orchestrator implementation is documented separately in `R1_E_JOURNAL_ORCHESTRATOR_CHECKPOINT.md`.
- DI/service registration is deliberately not included in this storage checkpoint.
