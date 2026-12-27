# Memory Projects — first-pass source verification

**Date:** 2026-12-27  
**Origin:** curated leads from the Meta AI WhatsApp export, imported into Knowledge Inbox on 2026-12-27.  
**Scope:** public GitHub repository metadata and upstream README inspection. This is a first-pass source check, not a source-code audit, benchmark replication, security review, or integration test.

## Evidence labels

- **[R] Repository metadata:** fetched from GitHub repository API on 2026-12-27 (canonical repo, default branch, license identifier, archived flag, last push).
- **[D] Upstream documentation:** statements present in the repository README at the time of inspection.
- **[I] Integration assessment:** preliminary fit against SuperAgents OS constraints; not an implementation decision.

Star counts and benchmark scores are volatile or project-authored and are deliberately excluded from decision criteria. No project has been cloned, executed, or security-reviewed in this pass.

## Executive summary

The most interesting candidates are not interchangeable memory products:

1. **Hindsight** — explicit retain/recall/reflect learning loop; MIT. Worth studying for memory lifecycle and evaluation boundaries.
2. **MemPalace** — local-first, verbatim conversation archive with pluggable backends; MIT. Worth studying for preserving raw episodes alongside summaries.
3. **Cognee** — graph-oriented memory with remember/recall/forget/improve operations and CPU/local-model option; Apache-2.0. Worth studying for graph extraction and lifecycle.
4. **Graphiti** — temporal context graph with provenance and historical queries; Apache-2.0. Worth studying for time-aware fact lineage, while checking graph database requirements.
5. **OpenViking** — inspectable virtual filesystem for resources, memories and skills; AGPL-3.0. Strong conceptual fit, but the copyleft license is a material adoption constraint.
6. **Mem0** — memory layer with multi-level and temporal retrieval; Apache-2.0. Its README distinguishes OSS SDK from managed-platform optimizations; benchmark claims must not be transferred to OSS.
7. **claude-mem** — local session capture and cross-session retrieval across multiple coding agents; Apache-2.0. Useful operational reference, but telemetry defaults and auto-update behavior deserve a careful privacy/configuration review.
8. **Letta** — stateful agents and self-hosted App Server. The inspected `letta` repository points to `letta-ai/letta-code` as the current source for runtime and agent harness; inspect that repository before any technical conclusion.
9. **Supermemory** — memory/context engine with self-hosting documentation and MIT license. Its repository topics include PostgreSQL/Cloudflare components; because SuperAgents OS avoids PostgreSQL and mandatory backend infrastructure, it is not a direct adoption candidate without a dependency audit.

## Project cards

### Hindsight — `hindsightai/hindsight`

- **[R]** Canonical repository exists; default branch `main`; MIT; not archived; pushed 2026-12-24.
- **[D]** README documents three operations: `retain`, `recall`, `reflect`; memory banks; mental models; API/server and embedded Python usage. It lists hosted and local model providers, including Ollama, LM Studio and llama.cpp. Docker is a documented server path; the README also exposes an embedded/no-server path.
- **[I]** Strong reference for separating memory ingestion, retrieval and reflective updates. For OS, borrow the lifecycle concepts rather than adding a Python service or Docker dependency. Verify embedded mode, storage backend, Windows behavior and resource footprint before any prototype.
- **Primary source:** https://github.com/hindsightai/hindsight

### Mem0 — `mem0ai/mem0`

- **[R]** Canonical repository exists; `main`; Apache-2.0; not archived; pushed 2026-12-16.
- **[D]** README describes User, Session and Agent memory levels, temporal reasoning, and OSS SDK / self-hosted / managed options. It explicitly says some reported benchmark results include proprietary managed-platform optimizations and that OSS users should not expect identical numbers.
- **[I]** Useful for hierarchical memory scope and temporal updates. Do not use managed benchmark figures as evidence for OSS performance. Compare its fact-update semantics against existing Dexie memory and the already documented CrossMem/Chronicle research.
- **Primary source:** https://github.com/mem0ai/mem0

### MemPalace — `MemPalace/mempalace`

- **[R]** Canonical repository exists; default branch `develop`; MIT; not archived; pushed 2026-12-25.
- **[D]** README describes local-first verbatim conversation storage and semantic retrieval without summarizing or paraphrasing the source transcript. It documents MCP integration and Docker as an optional serving path. Its README warns that some coding-agent session retention requires explicit auto-save hooks.
- **[I]** Particularly relevant to provenance: retain original episodes and derive summaries as separate, traceable layers. Verify the actual storage backend, indexing, deletion/export, and whether the zero-API-call claim holds for all supported paths.
- **Primary source:** https://github.com/MemPalace/mempalace

### OpenViking — `volcengine/OpenViking`

- **[R]** Canonical repository exists; `main`; AGPL-3.0; not archived; pushed 2026-12-27.
- **[D]** README describes a context database with a browsable `viking://` virtual filesystem for resources, memories and skills; directory-scoped search; session archival; Markdown memory extraction; and context compilation into wiki/graph/report outputs. README documents local Ollama as a model option and a self-hosted/local server mode.
- **[I]** High conceptual relevance to Knowledge Vault and inspectable agent memory. AGPL-3.0 is a major licensing constraint: do not copy, embed, or distribute derived code without a deliberate legal/license review. Consider only architectural study unless license compatibility is resolved. Server/runtime footprint also needs measurement.
- **Primary source:** https://github.com/volcengine/OpenViking

### Cognee — `topoteretes/cognee`

- **[R]** Canonical repository exists; `main`; Apache-2.0; not archived; pushed 2026-12-27.
- **[D]** README describes persistent agent memory and a self-hosted knowledge graph; operations include `remember`, `recall`, `forget` and `improve`. It states that memory can be built/searched with small models running on CPU when no LLM key is available. Its local UI requires Node/npm; its MCP service requires Docker.
- **[I]** Worth studying for knowledge-graph ingestion and explicit forgetting/improvement lifecycle. CPU support is promising but does not establish acceptable performance on the project's low-end Windows target. Identify default graph/database dependencies before considering an adapter.
- **Primary source:** https://github.com/topoteretes/cognee

### Graphiti — `getzep/graphiti`

- **[R]** Canonical repository exists; `main`; Apache-2.0; not archived; pushed 2026-12-25.
- **[D]** README describes temporal context graphs, source provenance, incremental updates, hybrid retrieval and historical queries over validity windows.
- **[I]** Strong conceptual match for document status history, changing facts and knowledge lineage. It is a framework, not a drop-in browser database; verify graph-store backends and runtime dependencies before proposing integration.
- **Primary source:** https://github.com/getzep/graphiti

### Supermemory — `supermemoryai/supermemory`

- **[R]** Canonical repository exists; `main`; MIT; not archived; pushed 2026-12-27.
- **[D]** README describes fact extraction, temporal updates, contradiction handling, forgetting, user profiles, hybrid search and self-hosting documentation.
- **[I]** Useful product-level reference for memory/context API design. Repository topics include PostgreSQL and Cloudflare components; given the OS's no-PostgreSQL/no-required-backend constraints, treat it as a comparison target, not a direct dependency, until a complete self-host dependency audit is done.
- **Primary source:** https://github.com/supermemoryai/supermemory

### Letta — `letta-ai/letta`

- **[R]** Canonical repository exists; `main`; Apache-2.0; not archived; last push observed 2026-10-18.
- **[D]** Its README says current source code for the agent harness, interactive terminal UI, App Server and runtime lives in `letta-ai/letta-code`; it documents local/self-hosted server use.
- **[I]** The original repository alone is not sufficient for a current architecture audit. Follow the source-of-truth pointer and inspect `letta-code` before evaluating runtime design. No integration recommendation yet.
- **Primary sources:** https://github.com/letta-ai/letta and https://github.com/letta-ai/letta-code

### claude-mem — `thedotmack/claude-mem`

- **[R]** Canonical repository exists; `main`; Apache-2.0; not archived; pushed 2026-12-27.
- **[D]** README describes capturing coding-agent session observations, compressing them and injecting relevant context into future sessions. It documents local storage under `~/.claude-mem`, optional cloud sync, telemetry enabled by default with an opt-out command, and automatic updates enabled by default. It lists integrations across several coding agents.
- **[I]** Strong operational reference for session hooks and cross-session recall. Before adoption, review telemetry, auto-update, data redaction, per-agent isolation and deletion controls. Its local data layout may inform an OS adapter, but should not be copied blindly.
- **Primary source:** https://github.com/thedotmack/claude-mem

## Fit against SuperAgents OS

| Candidate | Main transferable idea | Constraint / risk | First-pass disposition |
|---|---|---|---|
| Hindsight | Retain → Recall → Reflect lifecycle | Server/container and Python runtime paths; measure embedded mode | Study deeply |
| MemPalace | Verbatim episodes + derived retrieval | Verify backend, hooks, zero-network claim | Study deeply |
| Cognee | Graph memory + remember/forget/improve | CPU footprint and graph-store dependencies | Study deeply |
| Graphiti | Temporal facts + provenance | External graph store/runtime likely required | Extract data model |
| OpenViking | Inspectable context filesystem | AGPL-3.0 and service footprint | Architecture reference only pending license review |
| Mem0 | Multi-level + temporal memory | OSS/managed feature and benchmark boundary | Compare semantics |
| claude-mem | Session capture and cross-agent retrieval | Telemetry defaults, auto-update, agent-specific hooks | Study safety and event model |
| Letta | Stateful agent runtime | Source moved to letta-code; separate runtime | Defer pending current-source audit |
| Supermemory | Unified memory/context API | PostgreSQL/Cloudflare-oriented components | Do not adopt directly under current constraints |

## What this changes — and what it does not

- This pass does **not** justify replacing Dexie/IndexedDB, Orama, the existing graph, or the Knowledge Vault.
- The most promising near-term work is to compare data models and lifecycle semantics: episode preservation, fact provenance, temporal validity, contradiction handling, explicit forgetting, and reflective updates.
- Existing research already covers MegaMemory, CrossMem/Chronicle, and self-evolving ecosystems. This new pass complements those documents; it does not supersede them.
- No dependency, service, provider, or external runtime was added to SuperAgents OS.
- All nine Inbox records remain in moderation state `review` and lifecycle `analyzing` until a deeper audit is completed.

## Next verification pass

1. Clone and inspect source for Hindsight, MemPalace and Cognee.
2. Determine exact storage/database dependencies and whether a no-server/local mode is real and usable on Windows.
3. Inspect data schemas and deletion/forgetting semantics.
4. Compare the findings with the existing MegaMemory and CrossMem research before writing any implementation proposal.
5. Run no code from these repositories on the user's machine; any experiments belong in an isolated, resource-limited sandbox.

## Related SuperAgents OS research

- `MEGAMEMORY_COMPARISON.md`
- `MEGAMEMORY_MEMORY_MODEL.md`
- `Report_CrossMem_Memory_RU.md`
- `Self_Evolving_Multi_Agent_Ecosystems_Research.md`


## Source-level correction (2026-12-27)

The deeper audit in [`Memory_Projects_Deep_Audit_2026-12-27.md`](./Memory_Projects_Deep_Audit_2026-12-27.md) supersedes any ambiguity in the first-pass Cognee assessment: its inspected defaults are SQLite + Ladybug + LanceDB, not PostgreSQL. PostgreSQL/Neo4j are optional configurations. Hindsight's embedded client, conversely, starts a separate pg0 PostgreSQL daemon and is not a lightweight browser-style embedded store. MemPalace's default Chroma backend is local/embedded; its optional SQLite exact-vector backend performs full exact scans. Use the deep audit for current architectural conclusions.
