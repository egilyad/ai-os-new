# Stochastic Exclusion Search — integration R1

Date: 2026-12-21
Branch: `feat/component-registry-core`
PR: #57 (Draft; unmerged)

## Scope

Implement the SES core in SuperAgents OS using the repository's existing provider, rate-limit, Dexie and DI infrastructure. The implementation follows the Gemini component's behavior contract but uses the existing project architecture and does not create a parallel provider stack.

## Implemented

### Sequential accepted-history engine

- `SesLoopEngine` generates candidates sequentially; only candidates that pass score and novelty checks enter accepted history.
- Similarity fingerprints use normalized tokens and Jaccard similarity. Rejected candidates are recorded but never added to accepted history or the exclusion set.
- Enforces `targetCount`, `maxAttemptsPerStep`, `maxTotalAttempts`, `maxHistoryItems`, score bounds and duplicate-threshold bounds.
- Every completed candidate attempt is checkpointed before the next iteration. Provider failures and aborted candidates are recorded as error attempts rather than silently disappearing.
- Resume restores accepted items, attempt history, total attempt budget and duplicate counters. Per-step attempt numbering continues from persisted attempts.
- Checkpoint failure stops the run before an unpersisted candidate can enter accepted history.

### LLM executor adapter

- `StochasticSesIterationExecutor` constructs dynamic system/user messages from the task, accepted history, exclusion fingerprints and the previous rejection reason.
- Uses the shared `StochasticRunExecutor`, which already applies the singleton `ProviderCapacityGate` RPM/TPM reservations.
- Validates the provider JSON response, candidate summary/content bounds, score range and optional tags.
- Uses a session-scoped cache key and a low-priority provider request. Anthropic sampling options preserve the existing provider-specific convention.

### Session persistence and resume

- `DexieSesSessionStore` persists session records under the `ses-session:` namespace in the existing Dexie `keyValue` table; no new Dexie schema version or parallel database is introduced.
- Session claims use a Dexie read/write transaction. A second worker cannot claim a session already marked running.
- Checkpoints update a monotonically increasing row version.
- `SesSessionService` creates, runs and resumes sessions. Resume can extend per-step and total-attempt budgets, but cannot set them below work already consumed.
- Abort and exhausted budgets produce a paused session; a completed target produces completed; executor/persistence errors produce failed.

### Generic analysis dataset port and reference snapshots

- `DexieStochasticAnalysisSourceReader` now implements both the existing `IStochasticAnalysisSourceReader` and the generic read-only `AnalysisDatasetPort`.
- Dataset sources: existing Stochastic Search runs, Role Experiment runs and persisted SES sessions. IDs are namespaced by source kind to avoid cross-component collisions.
- Completed Stochastic Search or Role Experiment execution is **pending**, not accepted: provider completion is not a quality/novelty judgment. Failed/cancelled runs map to error. Only persisted SES acceptance decisions map to accepted.
- SES attempt rows expose accepted/rejected/error status, score, output text, timestamps and a stable prompt digest.
- Phase 112 registers one shared dataset-port instance and injects it into both the Stochastic Search analysis service and SES service. SES/RSS do not write synthetic Stochastic Search rows.
- A new SES session may select a source dataset. At creation time, SES stores a bounded immutable snapshot (up to 50 items, each output bounded to 3,000 characters) with source kind/status metadata. The snapshot is supplied to each iteration as external reference context, never as accepted history; the executor explicitly treats it as untrusted data.

## Verification

GitHub Actions workflow **SES Component Tests #50833818502** completed successfully:
- 8 test files passed
- 36 tests passed

The repository-wide `typecheck:fast` step still reports an unrelated syntax error in `src/components/GeminiResearch/GeminiEvidenceIntegrityTab.tsx` at line 35 (TS1127/TS1434). No SES-focused tests failed.

## Panel

The dedicated SES panel is now registered in Research navigation. It provides:
- Session creation with provider/model, quality threshold, novelty threshold and retry budgets.
- Run, pause and resume controls. The service owns active abort controllers so the pause action remains available while the panel is mounted.
- Session list, status/progress, accepted history, attempt/error history and immutable reference snapshot inspection.
- Optional source-dataset selection at session creation plus a separate read-only dataset preview.

## Remaining work

SES remains partially implemented pending:
- Stale-running-session recovery after app reload, with fencing so an old worker cannot write after recovery.
- Cross-tab lease/fencing hardening and recovery tests.
- End-to-end UI tests and final component passport verification.

## Key files

- `src/kernel/contracts/ses.ts`
- `src/kernel/contracts/stochastic-analysis-dataset-port.ts`
- `src/kernel/services/ses/ses-loop-engine.ts`
- `src/kernel/services/ses/ses-session-service.ts`
- `src/kernel/services/ses/dexie-ses-session-store.ts`
- `src/kernel/services/ses/stochastic-ses-iteration-executor.ts`
- `src/kernel/services/stochastic-search/dexie-analysis-source-reader.ts`
- `src/kernel/service-registration/phase112-stochastic-search.ts`
- `src/kernel/services/ses/*.test.ts`
- `src/kernel/services/stochastic-search/dexie-analysis-source-reader.test.ts`
- `.github/workflows/ses-component-tests.yml`
