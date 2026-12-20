# AI Graph Builder — P4 Auto-Expand

**Date:** 2026-12-20  
**Specification:** AI Graph Builder technical specification v1.1, section 6.3  
**Branch:** `feat/component-registry-core`

## Implemented

- Added `AutoExpandOptions` and `AutoExpandResult` to the graph-builder contract.
- Added `GraphBuilderService.autoExpand`, using the configured LLM provider to propose child topics for leaf nodes.
- Added hard bounds: max 20 steps, max depth 8, max 6 children per step; UI defaults are 5 steps, depth 3 and 3 children per step.
- Added cancellation through `AbortSignal`, including a Stop control in the panel.
- Each successful step is persisted through `GraphBuilderService.update`; created nodes are marked `source: auto` and `createdBy: ai`.
- Added progress callback and typed lifecycle events: started, step and finished (completed/stopped/failed).
- Added service tests for bounded expansion and pre-aborted cancellation, plus a panel test for Start/progress.
- Updated Component Registry passport.

## Scope and safety

- The initial algorithm expands leaf nodes breadth-first, once per run, while respecting the configured depth.
- A model may return an empty children array to leave a branch unchanged.
- Cancellation is checked before each step and after the provider response. An in-flight provider call is not forcibly interrupted by every provider adapter; Stop prevents subsequent steps and persistence for the in-flight response.
- No background loop survives page/component lifetime; panel unmount aborts the run.
- This is a first bounded Auto-Expand implementation, not yet a preview/accept workflow or undoable multi-step transaction.

## Verification

GitHub files were written and re-read. TypeScript, Vitest and GitHub Actions have not been executed/confirmed for this batch. Tests are authored, not reported as passing.
