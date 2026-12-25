# Gemini Components — implementation roadmap

Date: 2026-12-21
Source: email thread **Gemini components**, attachment `gemini-components.zip`.
The original archive is preserved in the ChatGPT Library at:
`/SuperAgents OS/Reference/Gemini Components/gemini-components.zip`.

This is the control list for implementing the eight Gemini components one at a time. The archive remains the source specification; each implementation is adapted to SuperAgents OS architecture (Kernel → Services → Panels, EventBus, DI, Dexie, existing provider and tool infrastructure).

## Component sequence

| # | Component | Current state | Next action |
|---:|---|---|---|
| 1 | Stochastic Exclusion Search (SES) | Partially implemented: engine, provider adapter, Dexie sessions, shared dataset port, panel and 36 focused tests. | Harden stale-session recovery and cross-tab fencing. |
| 2 | Role Stochastic Search (RSS) | Partially implemented: existing Research panel is registered; Phase 115 wires the runner, durable lease/fencing, token reservations and shared analysis-source integration. | Complete real-browser multi-tab and end-to-end UI verification; reconcile the alternate RoleExperimentAnalysisReader with the canonical shared dataset reader. |
| 3 | Concept Blending | Partially implemented: six-phase pipeline, structured LLM adapter, Dexie checkpoints, session service and standalone workspace are wired through Phase 116. | Complete real-provider and browser-level recovery verification; document the explicit-recovery model for sessions left running after a crash. |
| 4 | Knowledge Gap Discovery (KGD) | Not yet audited against the archive. | Implement as a distinct component. |
| 5 | Enriched Knowledge (EK) | Not yet audited against the archive. | Implement as a distinct component coupled to KGD; do not merge KGD and EK into one component. |
| 6 | Topic Research System | Not yet audited against the archive. | Inspect dependencies on KGD/EK outputs and integrate. |
| 7 | Agent Presence System | Not yet audited against the archive. | Inspect role/presence contracts and integrate. |
| 8 | AI Graph Builder | Previously integrated and verified through P7c3. | Audit parity against the archive's #8 guide; avoid rebuilding completed work. |

## Shared architecture decisions

- SES and RSS use the shared `AnalysisDatasetPort`; they must not create synthetic Stochastic Search records to exchange results.
- Completed Stochastic Search or Role Experiment runs are not automatically accepted SES candidates. Only an explicit acceptance decision is represented as `accepted`; generated but unevaluated source outputs remain `pending`.
- SES external datasets are snapshotted into the session and passed as untrusted reference context, separate from SES accepted history.
- RSS uses a durable experiment lease shared by its parallel workers plus per-run claim tokens. Dexie checks the lease owner and fencing epoch in the same transaction that commits terminal run results. Token budgets reserve estimated prompt plus max-output tokens before provider calls and settle actual usage afterward.
- KGD and EK are separate components with a coupled workflow and contracts.
- Review each component's source guide and code before changing architecture. Reuse existing SuperAgents OS services; do not introduce a parallel database/provider stack.

## Current implementation checkpoint

- SES Component Tests workflow #50833818502: 8 test files / 36 tests passed.
- The previously reported literal-newline syntax error in `GeminiEvidenceIntegrityTab.tsx` was corrected; re-run the fast typecheck after the current component batch to verify no remaining project-wide errors.
- RSS core integration and the existing Research panel are now in place; the next RSS task is real-browser multi-tab and end-to-end UI verification. Its source-specific `RoleExperimentAnalysisReader` remains an alternate adapter because the canonical shared `DexieStochasticAnalysisSourceReader` already exposes Role Experiment runs through `AnalysisDatasetPort`.
- Concept Blending now has a separate standalone six-phase workflow alongside the original debate-deadlock helper. The pipeline uses the shared `StochasticRunExecutor`, explicit provider/model selection, durable Dexie checkpoints with optimistic version checks, phase-level structured outputs, candidate ranking/selection, and Markdown/JSON export. The initial running transition and each checkpoint use an atomic updatedAt compare-and-swap, so only one tab can claim a session; there is no lease expiry, so crash-left running sessions require explicit recovery.
