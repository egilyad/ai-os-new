# Bug: Preserve completed debate history before the history view is opened

- Date: 2026-12-26
- Author / runtime: SuperAgents OS repository change; GitHub source and test review
- Type: bug
- Status: needs-validation
- Related components: cross-cutting
- Base commit: 412a89adc1e3adbf1266dc55e877794346b221e1
- Evidence level: E2
- Confidence: high

## Objective

Record the verified fix for a persistence gap in completed debate sessions: a debate could finish before the history UI had ever been opened.

## Confirmed facts

- `SessionManagerService.saveToDebateHistory()` buffers a completed session while history is not yet loaded.
- The fix starts `ensureHistoryLoaded()` from that buffered-save path. This allows the history load to complete and replay buffered saves into the durable history flow.
- A focused regression test covers saving the first completed debate before history has ever been opened, then verifies that the snapshot is persisted and the session appears in the in-memory history.

## Interpretation and hypotheses

The defect was caused by coupling history persistence to lazy history initialization: when no history consumer had mounted, the lazy load might never start. Triggering that load from the save path closes the lifecycle gap while retaining lazy loading for ordinary reads.

## Evidence

- Fix commit: [311ce743](https://github.com/egilyad/ai-os-new/commit/311ce743f3c77f5aa1009771e443af39e151be9f) — `fix(debate): flush completed history even before history page is opened`.
- Regression-test commit: [cc3b28c](https://github.com/egilyad/ai-os-new/commit/cc3b28cb8156d080a92e68cdfae6697dbd340bd5) — `test(debate): cover first completed run before history mount`.
- Implementation: `src/kernel/services/session-manager-service.ts`, in `saveToDebateHistory()`.
- Regression test: `src/kernel/services/session-manager-service.test.ts`, test `persists a completed debate before history has ever been opened`.

## Validation performed

- Reviewed both commit diffs and the current implementation and regression test on `main`.
- The full CI run for base commit `412a89a` is still in progress at the time of this record. This record remains `needs-validation` until that run completes successfully.

## Gaps / risks

- The reviewed regression test uses mocked stores; it verifies service-level persistence intent and history visibility, not a real-browser IndexedDB lifecycle.
- Full CI completion is still pending.

## Recommendation

Keep the regression test as a guard for the no-history-view lifecycle. Consider an IndexedDB integration test if this lifecycle is later changed or moved across storage boundaries.

## Decision and follow-up

- Preserve the current fix and regression test.
- Update this record to `completed` only after the relevant CI run is confirmed successful.
