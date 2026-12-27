# Navigation reorganization — Pass 26: Unified Search and Object Discovery

Date: 2026-12-27
Branch inspected: `main`
Scope: read-only source audit and target architecture. No runtime/UI changes.

## Executive result

SuperAgents OS already has multiple useful search mechanisms, but they are domain-specific and do not yet form a unified object-discovery layer. The target should be one user-facing search entry point over multiple adapters, not one giant duplicated index.

Four capabilities must remain conceptually distinct:
1. **Navigation search** — find a workspace, tab, panel, route, or component.
2. **Object search** — find an agent, task, run, project, document, research session, crystal, provider, plugin, etc.
3. **Content search** — find text inside messages, Wiki pages, documents, knowledge, and research artifacts.
4. **Command/action search** — find an operation that can be executed, with its own confirmation and permission rules.

The command center may present all four together, but the backend should route to the relevant source adapters and indexes.

## Verified source findings

### Command palettes
- `src/components/CommandPalette.tsx` builds entries from `NAV_SECTIONS` plus common actions. It adds agents from `agentService`, up to 30 forum topics, and up to 30 run failures. It uses a local fuzzy-score helper and stores up to eight recent paths under `mavis:palette:recent`.
- `src/components/Common/CommandPalette.tsx` is a second implementation. It combines navigation entries with up to eight agents, eight debate-history sessions, and eight crystals. It filters label/id by substring and displays up to 14 results.
- `src/hooks/useCommandPalette.ts` separately handles Ctrl/Cmd+K state.
- These are overlapping UI entry points with different result coverage and ranking. Consolidation should be planned, not performed as an unreviewed deletion.

### Message search
- `src/kernel/services/message-index-service.ts` maintains an event-fed index of user/assistant messages, including request/session IDs, provider/model, timestamp, token count and latency.
- It persists under `message_index_v1` through the database KV/CAS path, debounced by one second.
- It caps the in-memory/persisted collection at 1,000 messages and the pending user-message buffer at 500.
- Search supports literal substring or guarded regex, plus role/provider/model/session/time/min-token filters. Results are limited and sorted by match ratio then recency.
- `src/components/MessageSearchPanel.tsx` exposes filtering, export, and clear-index operations. This is a domain search, not a complete search of all conversations or all application objects.

### Wiki, Knowledge and Memory
- `src/kernel/services/wiki-brain/wiki-search-adapter.ts` implements BM25 and semantic search over Wiki pages. It lazily builds the BM25 index and persists embedding vectors in the Wiki Dexie database. Semantic search falls back to BM25 when embeddings are unavailable or fail.
- `src/kernel/services/rag/bm25-service.ts` is a deterministic in-memory BM25 implementation; it is rebuilt from the supplied chunks.
- `src/kernel/services/embedding-service.ts` tries registered embedding providers in order and falls back when a provider is unavailable or fails.
- `src/components/KnowledgePanel/SearchAndFilter.tsx` provides a local query field and node-type filters.
- `src/components/MemoryPanel/SearchBar.tsx` exposes distinct exact/full-text and semantic modes.
- These mechanisms have different source schemas, persistence and lifecycle behavior. They should be integrated through adapters, not forced into one storage model.

## Current coverage assessment

| Search domain | Existing mechanism | Pass 26 assessment |
|---|---|---|
| Navigation/panels | NAV_SECTIONS + CommandPalette | Present |
| Common actions | Palette action list | Partial; action catalog is local to palette |
| Agents | agentService in palettes | Partial object discovery |
| Forum topics | forumService in main palette | Partial, capped |
| Run failures | runHistoryService in main palette | Partial, capped |
| Debate sessions | sessionManager in second palette | Partial, capped |
| Crystals | crystalVault in second palette | Partial, capped |
| Chat messages | MessageIndexService | Present, bounded to 1,000 indexed messages |
| Wiki pages | WikiSearchAdapter | Present; BM25 + optional embeddings |
| Knowledge graph objects | KnowledgePanel local search/filter | Domain-local |
| Memory records | MemoryPanel local exact/semantic modes | Domain-local |
| Projects/tasks/runs/documents/research artifacts/plugins/providers | No unified adapter demonstrated by this audit | Coverage must be audited and explicitly registered |

“Not demonstrated” does not mean the underlying domain has no search. It means this pass did not verify a reusable global-search adapter for that domain.

## Target architecture

### 1. One Search Center, multiple query modes
A single entry point (Ctrl/Cmd+K on desktop; full-screen search on mobile) should support:
- default mixed discovery;
- explicit scopes: Everything, Navigation, Objects, Content, Actions;
- optional workspace scope: one of the six workspaces;
- filters that appear only when relevant to the active scope.

The UI should not promise “search everything” until source coverage is measured and reported.

### 2. Adapter-based federated search
Define a read-only search adapter contract. Each adapter owns its authoritative source and declares:
- supported object kinds and workspace ownership;
- query modes (exact, lexical, semantic, metadata);
- filters and pagination/cursor support;
- result freshness and index status;
- deep-link resolver;
- permission/visibility predicate;
- invalidation/update subscription;
- whether snippets may safely be shown.

Initial adapters should wrap existing mechanisms (navigation registry, agents, forum topics, run failures, debate sessions, crystals, message index, Wiki, Knowledge, Memory). Additional adapters for tasks, projects, research artifacts, documents, providers and plugins should be added only after source-specific audit.

### 3. Canonical SearchResult envelope
Proposed fields:
- `ref`: stable, domain-qualified object reference (never a bare ambiguous ID);
- `kind`, `title`, optional `snippet`;
- `workspaceId`, `tabId`, `canonicalRoute`;
- optional projected status dimensions from Pass 25;
- `matchedFields`, `matchMode`, `score`;
- `updatedAt`, `sourceId`, `sourceFreshness`;
- optional `relatedRefs` and provenance/source reference;
- `availability` and safe-action capabilities.

The envelope is a projection for discovery, not a replacement for domain records or domain state machines. Missing status dimensions remain absent. Never fabricate a status merely to fill a card.

### 4. Index strategy
- Keep authoritative records in their existing domain repositories.
- Keep specialized indexes where they already make sense (message, Wiki, memory, knowledge).
- Add only lightweight metadata/search projections where cross-domain retrieval requires them.
- Do not copy entire source documents, conversations, secrets, or large payloads into a universal index.
- BM25/exact search should work locally and without an embedding provider.
- Semantic retrieval is an optional enrichment. Provider failure must degrade to lexical search, not make search unavailable.
- Embedding records must be versioned by model/dimension and invalidated when source content changes.
- Index rebuilds must be resumable and observable; do not block app startup on a full rebuild.

### 5. Ranking and grouping
Suggested ranking order:
1. exact stable ID/ref;
2. exact title/name;
3. prefix/title token match;
4. exact content phrase;
5. lexical BM25 relevance;
6. semantic similarity;
7. recency and active/recent context as tie-breakers.

Do not let semantic similarity outrank an exact identifier. Do not combine incomparable scores from different adapters without normalization or rank fusion. Show result groups by workspace and object kind, with a truthful “more results” path.

### 6. Filters and navigation
- Workspace: six canonical workspaces.
- Object kind: agent, task, run, project, document, research, knowledge, message/session, plugin/provider, navigation item, action.
- Status: use Pass 25 projected dimensions only when a source actually supplies them.
- Source, updated range, availability and owner where meaningful.
- Opening a result resolves its canonical route and object identity, then opens/focuses the corresponding Workbench tab (Pass 23). Do not create duplicate tabs for the same canonical object unless the user explicitly requests comparison.
- Preserve the originating workspace/tab context and provide a route back to the source context.
- “Continue” should reopen the domain object; it must not silently mutate or resume an execution.

### 7. Actions and safety
Actions are not ordinary search results. They must declare required capability, confirmation level, and whether execution is reversible. Search must never bypass approval gates, provider permissions, plugin permissions, or object-level visibility. Secret values, API keys, vault contents and private credentials must never appear in search snippets or indexed text.

### 8. Duplicates and related objects
Search may show “possibly related” or “possible duplicate” candidates based on stable IDs, normalized titles, content hashes or similarity. It must never merge, overwrite, or delete objects automatically. Any future merge remains a domain-owned operation with explicit preview and provenance.

### 9. Local-first and offline behavior
- Navigation, local metadata, local records and lexical indexes remain usable offline.
- Remote/provider-backed semantic search is optional and clearly identified.
- Search should return partial results when one adapter is unavailable, with source-level status rather than a false global success.
- No mandatory hosted search backend is introduced.

## Rollout plan (read-only design first)

1. Inventory each domain's authoritative repository, search capability, visibility rules and route resolver.
2. Define and test the SearchResult and adapter contracts without changing existing search behavior.
3. Add adapters around existing search services; keep legacy panels and palettes operational.
4. Build a coverage registry that reports indexed, partial, unavailable and not-yet-integrated domains.
5. Add a federated coordinator with bounded parallel adapter calls, timeouts, cancellation and per-adapter error isolation.
6. Add one Search Center UI behind a feature flag; retain legacy search entry points until parity is demonstrated.
7. Add ranking, grouping, workspace/status filters, deep-link resolution and Workbench integration.
8. Add event-driven index invalidation, rebuild/resume diagnostics and migration tests.
9. Compare legacy vs unified result coverage and performance before changing the default entry point.
10. Only after explicit approval, retire duplicate UI implementations; do not delete underlying domain search features.

## Acceptance criteria

- All six workspaces can be used as search scopes.
- Every registered adapter declares object kinds, source ownership, permissions, freshness and route resolution.
- The UI clearly distinguishes complete, partial and unavailable source coverage.
- Search continues when an adapter or embedding provider fails.
- Exact ID/title matches outrank semantic-only matches.
- Results use domain-qualified stable references and open the correct object, not just its generic landing page.
- Search never leaks secrets or hidden objects.
- Index updates, deletes and source changes cannot leave stale results indefinitely.
- Rebuilds are versioned, resumable and observable.
- No domain lifecycle/status machine is replaced by a global search-specific status.
- Legacy search remains available until parity and rollback are proven.
- No runtime/UI changes are authorized by this audit.

## Open questions for later design passes

- Should the search center default to mixed results or remember the last scope?
- Should message search include all chat history or preserve the current bounded index with an explicit coverage indicator?
- Which domains have authoritative full-text content suitable for local indexing, and which should expose metadata-only results?
- Which adapters need semantic search, versus exact/BM25 only?
- Should search history be persisted, and if so, what privacy/retention controls apply?

## Relationship to previous passes

- Pass 21: six workspace ownership.
- Pass 22: global shell and current command palette behavior.
- Pass 23: Workbench tabs and object identity.
- Pass 24: stable references, provenance and handoffs.
- Pass 25: independent status dimensions.
- Pass 26: federated search and object discovery across those foundations.
