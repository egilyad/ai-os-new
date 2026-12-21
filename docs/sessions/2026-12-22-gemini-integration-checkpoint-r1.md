# Gemini components — integration checkpoint R1

Scope: static review of component passports, service registration, selected EK and TRS entry points, and CI availability. This is not a full source-spec parity audit or a successful test run.

## Registry checkpoint

| Component | Registry implementation status | Remaining verification |
|---|---|---|
| SES | partially-implemented | real multi-tab fencing and end-to-end |
| RSS | partially-implemented | browser multi-tab, canonical dataset reader |
| Concept Blending | partially-implemented | real-provider and crash recovery |
| KGD | partially-implemented | full corpus-to-enrichment flow |
| EK | partially-implemented | source adapter, approval UI, evidence review |
| TRS | partially-implemented | real-provider and browser execution |
| Agent Presence | partially-implemented | lifecycle and runtime verification |
| AI Graph Builder | implemented | regression against archive specification |

Statuses reflect existing passports, not a new certification of all eight components.

## Confirmed integration seams

- Phase 119 registers ekMaterialStore and ekWorkflow; KGD is obtained through kgdService.
- EK requires explicit source and approval ports per run; no implicit auto-approval.
- EK stores append-only material records in the existing Dexie keyValue table.
- Repeated enrichment uses unique material IDs.
- Phase 118 registers TRS session, run, journal, recovery, review and follow-up services.
- TRS has a TopicResearchPanel; UI source exists.
- EK and TRS passports now describe the implementation rather than only planned work.

## Open integration risks

1. EK has no confirmed production adapter binding or approval UI. The workflow is callable by DI consumers supplying ports, but not yet an end-user complete workflow.
2. EK retrieval does not itself resolve KGD gaps. Evidence must be reviewed and incorporated in a new analysis.
3. Cross-component event and Assistant action exposure require a separate audit; service registration alone does not establish agent accessibility.
4. Latest EK commit had no pull_request workflow runs returned by the GitHub Actions lookup. Tests were added but not executed in this session.
5. Source-spec parity for all eight components and browser E2E remain unverified.

## Next verification gates

- Run focused EK tests, project typecheck and existing regression suites.
- Check registry paths, route registration and actual panel access.
- Connect explicit approval and existing source adapters without a new backend.
- Verify KGD -> EK -> review -> new analysis on a local corpus.
- Verify TRS and Agent Presence integration with Assistant actions and event bus.
- Review each original Gemini guide against implementation and record missing requirements.
