# TRS R1-E — Idempotent Journal & Research Orchestrator

**Date:** 2026-12-21  
**Branch:** `feat/component-registry-core`

## Scope decision

Budget Reservation is intentionally **not part of TRS**. The current research workflow uses free API access, so R1-E does not reserve, meter or allocate monetary budgets. Provider quotas and rate limits are operational concerns and must not be represented as financial spend.

## Implemented

- `TopicResearchOperationJournal` contract and `DexieTopicResearchOperationJournal` implementation, persisted in the existing `keyValue` table under `topic-research:operation:`.
- Stable operation identity per session/cycle/grid/question and deterministic request fingerprint; a key cannot silently be reused for a different question payload.
- Journal state machine: `running → result_ready → completed`, with retryable/non-retryable `failed`.
- Fencing epochs prevent a reclaimed operation's previous owner from persisting results.
- Result payload is written to the journal before the session checkpoint. If the browser closes after the provider returns but before the session save, a later run can replay the durable result without repeating the provider call.
- `TopicResearchOrchestrator` claims or recovers a session, runs only currently eligible questions, replans after each persisted answer, and computes a Coverage Matrix snapshot at the end of the cycle.
- Shallow/partial outcomes remain eligible for a later cycle; terminal outcomes are not re-executed.
- No provider SDK, network access, pricing logic, budget service or hidden wall-clock call is embedded in the orchestrator. Provider execution is injected through `TopicResearchQuestionExecutor`; timestamps and stale cutoff are supplied by the caller.

## Tests authored

- Journal acquisition, concurrent busy state, stale takeover, fencing, result replay, completion, idempotency-key collision and retryable failure.
- Orchestrator happy path: answer checkpoint, journal completion and Coverage Matrix snapshot.
- Recovery path: replay a persisted `result_ready` result after session takeover without invoking the executor a second time.

The focused workflow includes these tests, but no completed CI run for the current branch head has been observed. **Tests are not yet verified as passing.**

## Remaining before R1-E acceptance

- Run the focused TRS workflow and fix actual type/test failures.
- Add browser-level IndexedDB integration for operation journal restart/replay (the current journal unit tests use a mocked Dexie boundary).
- Add provider-specific transient error classification and bounded retry/backoff for HTTP 429/quota and temporary unavailability. This is operational rate-limit handling, not Budget Reservation.
- Wire the orchestrator through the existing DI/service registration only after contracts and tests are verified; no provider is selected by this checkpoint.

## Finalization boundary hardening (2026-12-21)

- Confirmed both DexieTopicResearchOperationJournal and DexieResearchFollowUpPersistence use the same SuperAgentsDB.keyValue object store; operation rows use topic-research:operation: and finalization rows use topic-research:follow-up:finalization:.
- appendFinalization compares the complete cycle-scoped operation snapshot and appends the immutable finalization record in one read-write transaction on keyValue.
- Closed the post-finalization mutation gap in DexieTopicResearchOperationJournal.acquire: before creating a new operation or reclaiming a retryable/stale operation, it checks the session's persisted finalization records inside the same read-write transaction. A finalized cycle is immutable and cannot receive another attempt. Read-only replay of an already completed or non-retryable failed record remains available.
- Added mocked unit coverage for both first acquisition and retryable-failure reclaim after finalization, plus an IndexedDB integration test proving that a persisted finalization blocks a new operation record.
- No new Dexie table, schema migration, paid budget service, or provider change was introduced.

**Verification status:** source and test files are committed on the PR branch. The GitHub workflow-run and commit-status endpoints currently return no runs/statuses for the latest head; therefore these tests are authored but not yet CI-verified.
