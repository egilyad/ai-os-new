# Navigation migration — pass 7: overlap and consolidation candidates

Static source spot check on main. No runtime changes or tests. This is a grouping proposal, not a declaration of functional equivalence.

## Debate workspace
- DebateWorkspacePanel: room entries and new debate topic; candidate landing view for Cognitive Lab → Debates.
- DebateHistoryPage: history view; candidate History tab.
- DebateLivePanel: retain live session view and direct links; do not replace with history.
- ExperimentalPanel: catalog consolidating about 33 orphaned ComingSoonPanel debate sub-service routes (source comment). Keep discoverability as an experimental catalog; individual mapped panels must not all be assumed stubs.
- Debate analysis, replay, argument graph and strategy builder remain distinct capabilities; candidate contextual tabs or linked tools, subject to session context verification.

## Graph tools
- GraphWorkbenchPanel imports router, budget, key and task services: operational graph workbench, not simply another project graph.
- GraphStudioPanel imports project graph repository and Wiki-Brain; UniversalGraphPanel also imports project graph repository. Shared storage is not proof of duplicate behavior. Candidate sibling views under Graph tools; preserve distinct routes and capabilities.
- AI Graph Builder remains a separate creation workflow, not a replacement for graph viewers.

## Memory
- MemoryCenterPanel has overview, storage, explorer, search, graph and health tabs and imports memory, Wiki-Brain and crystal services.
- Candidate central Memory entry in Cognitive Lab, with existing specialized Memory Palace and federated memory views retained as linked tools. Verify whether shared search or storage operations actually overlap before merging.

## Migration rules
- Group by user task, not filename or similar label.
- Preserve legacy URLs, query parameters, browser history and session identity.
- Do not delete duplicate-looking panels or conflate different services.
- Status: static evidence only; functional verification pending. Remaining inventory is not yet fully audited.

## Next pass
Inspect assistant, knowledge and agent management panels; map their actual operations and navigation dependencies. Record overlap, unique functions, proposed owner and unresolved questions. Then inspect administration and engineering.
