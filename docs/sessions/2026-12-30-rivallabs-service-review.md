# RivalLabs service review — 2026-12-30

Partial static review, not runtime certification. No routes or navigation removed.

## Reviewed
- GuardrailService: local rule registry, optional DAL persistence, block/flag events; regex safety heuristic. Caller enforcement must be verified.
- MemoryBlocksService: repository-backed editable blocks and prompt assembly; actual prompt injection and tool wiring need tracing.
- PlannerService: provider/tool-dependent planning, local filters and optional replanning; inspect actual wiring and fallback paths before marking ready.
- RagService: hybrid or knowledge retrieval, optional LLM synthesis and critique; offline extractive fallback. Fixed a verdict matching bug: "insufficient" previously matched /sufficient/i and prematurely stopped refinement. Added regression tests for both verdicts.
- CodeExecService: queues validated tickets; execution requires an attached delegate. Static checks are not a security sandbox. No executor availability established.

## Next
Trace DI, UI consumers and tests for each service. Verify executor attachment and provider configuration before claiming live functionality. Keep legacy navigation and routes. Full unit/coverage/E2E remain separate verification gates; PR checks can skip them.
