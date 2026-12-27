# Cognitive components — repository audit, pass 1

Date: 2026-12-27. Baseline: main at 418e73cca543ffe770d455fd2cf562b62d2aa0a5.
Scope: email intake task task-email-cognitive-components. Read-only code inspection; no runtime changes. This is an inventory, not acceptance or a test run.

## Evidence and status

| Component | Evidence in main | Assessment |
|---|---|---|
| SES | src/kernel/services/ses/; service-registration/phase112-stochastic-search.ts; tests for loop, session and executor | Runtime present; verify full end-to-end flow |
| Role Stochastic Search | src/kernel/services/role-stochastic-search/; phase115-role-stochastic-search.ts; runner and store integration tests | Runtime present; verify live provider path |
| Concept Blending | src/kernel/services/concept-blending/; phase116-concept-blending.ts; pipeline, adapter, session tests | Runtime present; verify UI-to-provider flow |
| KGD | src/kernel/services/kgd/; pipeline, service, cross-check and store tests | Runtime present; verify evidence quality and integration |
| EK | src/kernel/services/ek/; phase119-ek.ts; workflow and coordinator tests | Workflow present; network and approval ports explicitly supplied per run |
| Topic Research / Question Grid | src/kernel/services/topic-research/; phase118-topic-research.ts; planner, journal, recovery and coverage tests | Runtime present; verify complete UI flow and recovery |
| AI Graph Builder | src/kernel/services/graph-builder/; src/components/AIGraphBuilderPanel/; service and UI tests | Runtime and UI present; verify actual provider execution |
| Agent Presence | docs/agent-presence-system/R0_AUDIT_REPORT.md; R1_STATE_MACHINE_DESIGN.md | Design evidence; separate unified runtime not yet established by this pass |
| Internal Browser Agent | src/kernel/services/browser/; browser-use, session, approval and guard services and tests | Browser foundation present; exact spec parity unverified |
| Failure Mode Catalog | docs/research/sources/email-import-2026-12/cognitive-specs/Failure_Mode_Catalog_* | Design and engineering specs found; runtime not yet established |

Paths abbreviated after src/kernel/ refer to that directory. Test files are evidence of authored tests, not evidence of a successful run. No tests executed in this pass.

## Findings
- The archived Concept Blending repository audit explicitly says source code was unavailable to its author. Treat it as historical, not a current code audit.
- The SES/RSS R0 integration audit (docs/sessions/2026-12-20-ses-role-stochastic-integration-r0.md) predates subsequent implementation. Do not carry its missing-feature list forward without checking current code.
- EK phase 119 registers workflow and storage; explicit fetch and approval ports are required. Do not infer automatic network execution.
- Topic Research R1-E checkpoint describes durable journal, fencing and replay. It is historical branch evidence; verify current wiring and tests before declaring production readiness.

## Next pass
1. Compare each imported specification's acceptance criteria against current implementation and tests.
2. Trace panel -> DI -> service -> persistence/provider; record missing seams.
3. Check Failure Mode Catalog and Presence for implementation beyond documentation.
4. Record test execution separately from test existence. Do not change runtime code during this audit.
