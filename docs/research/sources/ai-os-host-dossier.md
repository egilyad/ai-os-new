# SuperAgents OS (ai-os-new) — Host Application Dossier

**Repo:** https://github.com/egilyad/ai-os-new (shallow-cloned to `/tmp/ai-os-new`, read-only analysis)
**Analyzed:** 2026-12-09 · Last commit: `1e96f3d` 2026-11-25 ("fix(replay): stop auto-advance on step back...") by evgeny <egilyad@gmail.com> · package version **4.5.0** · MIT license
**Scale:** 4,492 files · 756 unit test files (`*.test.ts(x)` in src/) · 29 Playwright e2e specs (`e2e/`) · 381 wiki docs (`docs/wiki/`)
Note: `https://github.com/egilyad/ai-os-new` **exists and clones successfully**; the fallback `ai-os` was not needed. GitHub REST API metadata was rate-limited (unauthenticated, from this sandbox), so stars/forks could not be fetched — the clone itself is the ground truth used here.

Legend: marks below are **[VERIFIED]** (I read the code in the clone), **[DOC CLAIM]** (repo docs/wiki say so, not fully re-verified in code), **[UNVERIFIED]** (could not confirm).

---

## 1. Stack & Build

**[VERIFIED]** `package.json` (v4.5.0, `"type": "module"`, engines node ≥22):

- **React 19.2.5** + `react-router-dom` 7.15 + `zustand` 4.5.7 (state) + `framer-motion`, `lucide-react`
- **Vite 8.1.6** + **TypeScript ~6.0.2** (`tsc -b` runs in `npm run build` before vite build), Vitest 4, Playwright
- **Dexie ^4.4.2** (IndexedDB), **zod ^4.4.3** (event/payload schemas), `@google/generative-ai`, `groq-sdk`, `meriyah` (AST sandbox), `@xyflow/react` + `vis-network` (graphs), TipTap (rich text), Monaco, Orama (BM25), mermaid
- Build is client-side SPA: `vite.config.ts` — workers built as ES modules, hidden sourcemaps, `manualChunks` vendor bucketing. `Dockerfile` = 2-stage: node:22-alpine build → **nginx-unprivileged (port 8080)** serving static UI.
- `docker-compose.quickstart.yml`: `ui` (nginx) + `gateway` (node:22-alpine running `server/sync-server.mjs`, port 3001) + opt-in `browser-use-sidecar` (Playwright+FastAPI, port 3100).

**[VERIFIED]** But it is NOT purely client-side: an optional Node backend exists under `server/` (details in §9).

## 2. Kernel → Services → Panels architecture

**[VERIFIED]** Layering (README_EN + code confirms): **UI (React panels; import services+contracts only) → Kernel (SystemKernel, EventBus, DI Container, ~112 registration phases) → Infrastructure (LLM adapters, Web Workers, Dexie)**.

Key kernel files:

- `src/kernel/kernel.ts` — `SystemKernel implements IKernel` (adaptive SLA weights, state persisted to KV key `super_agents_kernel_state`)
- `src/kernel/bootstrap.ts` — `SystemBootstrap` orchestrates init phases `pending→kernel→services→topology→ready|degraded|failed`; injects EventBus into module-singletons, registers the assistant as a **first-class system agent node** (`agentSvc.registerSystemAgents([ASSISTANT_AGENT_NODE])`)
- `src/kernel/runtime.ts` — runtime manager that boots the app (`src/main.tsx` calls `runtime.start()`)
- `src/kernel/DEPENDENCY_MAP.md` — self-documented DI graph

### DI Container (lazy factory registration) — **[VERIFIED]**

`src/kernel/container.ts`: `Container implements IContainer` with `register / registerFactory / registerTransient / override / get / getOptional / has / clear` + **circular-dependency detection** (`resolving` set), **failure cache TTL 5s**, LIFO `destroy()` with 5s timeout, dependency-edge recording. Singleton export: `export const defaultContainer = new Container();`

Registration idiom (`src/kernel/service-registration/helpers.ts`):

```ts
const register = <T>(name: string, factory: (c: IContainer) => T | null): void => {
    if (ctx.container.has(name)) return;            // additive, first-wins
    ctx.container.registerFactory(name, (c) => {   // LAZY: runs on first get()
        const instance = factory(c);
        if (instance !== null) { ctx.registerWithLifecycle(name, instance); ... }
        return instance;
    });
};
export type Phase = (helpers: PhaseHelpers, ctx: PhaseContext) => void;
```

**[VERIFIED]** Phases: `src/kernel/service-registration/index.ts` → `registerServices(container, eventBus, registerWithLifecycle)` calls **~112 phase functions** (`registerPhase0` … `registerPhase111`, gaps: no phase10/12), each in `src/kernel/service-registration/phaseNN-*.ts`. Init tiers in `src/kernel/bootstrap-phases.ts` (`INIT_TIERS`, tier 0 configService/logger → … → tier 7 `'*'`).

Example — mcpService registration (`phase4-agents-roles.ts`):

```ts
register(
  'mcpService',
  (c) =>
    new MCPService({
      database: c.get<IDatabaseService>('database'),
      eventBus: c.get<IEventBus>('eventBus'),
    }),
);
```

**[VERIFIED]** Service-locator layer for UI/consumers: `src/kernel/service-helper.ts` `lazyService<T>(name, fallbacks)` returns a **Proxy** that resolves from the container on first property access (binds methods, 1s not-found cache, throws `ServiceNotRegisteredError`). Exported singletons in `src/kernel/instances/` (`services-core.ts`, `core-references.ts`, `events.ts`, …) — e.g. `export const mcpService = lazyService<MCPService>('mcpService');`, `export const database = lazyService<IDatabaseService>('database');`, `export const eventBus = lazyService<IEventBus>('eventBus');`. Panels import from `kernel/instances` and never from concrete services directly.

## 3. EventBus — typed, validated, lossy by contract

**[VERIFIED]** `src/kernel/events/event-bus.ts` — `class EventBus implements IEventBus`:

- **286 typed events** (counted via `event('<name>', zodSchema)` entries in `src/kernel/events/registry-groups/event-registry-group-1..9.ts`), each with a **Zod payload schema**; strict-mode validation on emit (failures → dead-letter queue, `MAX_DEAD_LETTER=1000`).
- Single source of truth `src/kernel/events/event-registry.ts`: composes `EVENT_REGISTRY` groups → derives `EVENTS` (frozen string map), `EventMap` (type-level name→payload), `EventValidators` (runtime Zod lookup). `event-names.ts` re-exports for back-compat.
- Fire-and-forget/lossy: docs state observers must hydrate from Dexie on mount and treat events as live delta (e.g. `invocationStore.loadHistory()` pattern). Backpressure warnings via `EVENTBUS_BACKPRESSURE`; `HOT_EVENTS` (`chat:stream:chunk`, `chat:stream:end`, `cognitive:*`) bypass depth-deferral.
- Example event names: `key:loaded`, `key:vault:created`, `mcp:updated` (`MCP_UPDATED`), `mcp:harness:reconnected`, `mcp:harness:proxy`, `webhook:delivery:failed`, `graph:completed`, `council:phase`, `crew:started`, `conversation:completed`, `task:hitl`, `workspace:initialized`.

## 4. Persistence (Dexie / IndexedDB)

**[VERIFIED]** Main DB: `src/kernel/services/dexie-schema.ts` — `class SuperAgentsDB extends Dexie`. Versions **v5→v45** (41 version defs) in `src/kernel/services/dexie/schema-versions.ts` (`DEXIE_VERSION_DEFS` single source of truth + `validateMigrationChain` guard + `installValidationHooks`), **129 tables** in the final def, incl.: `apiKeys, sessions, memories, keyValue, debateSessions, debateVerdicts, eventLog, mcpServers, toolGrants, graphs, graphRuns, projects, projectTasks, projectRuns, provenanceNodes, provenanceEdges, a2aAgents, fedPeers, extensions, bundles, orgs, evalRuns…`
Key-value generic store: `keyValue` table via `database.getKv/setKv` (`IDatabaseService`) — MCP server configs, webhooks, notebook docs etc. persist through it (e.g. key `super_agents_mcp_servers`).

**[VERIFIED]** Separate Dexie instances (same pattern, isolated versioning):

| DB                                      | File                                                       | Tables                                                                                             |
| --------------------------------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `SuperAgentsDB`                         | `src/kernel/services/dexie-schema.ts`                      | 129 (v45)                                                                                          |
| `WikiBrainDB` (`aios-wiki-brain`)       | `src/kernel/services/wiki-brain/wiki-brain-dexie.ts`       | sources, pages, links, log, queue, issues, wikiEmbeddings, knowledgeUnits, knowledgeRelations (v3) |
| `ProjectGraphDB` (`aios-project-graph`) | `src/kernel/services/project-graph/project-graph-dexie.ts` | nodes, edges (v1)                                                                                  |
| `TopicGraphDB`                          | `src/kernel/services/topic-graph/topic-graph-dexie.ts`     | topic-graph nodes                                                                                  |
| `AttachmentDB`                          | `src/kernel/services/attachments/attachment-dexie.ts`      | attachments                                                                                        |
| `AssistantPlannerDB`                    | `src/kernel/services/assistant/assistant-planner-dexie.ts` | assistant plans                                                                                    |

## 5. Subsystem Inventory (real names, paths, data models)

### 5.1 Assistant (project assistant) — **[VERIFIED]**

- Contract: `src/kernel/contracts/assistant.ts` — "the assistant is a normal agent with a special toolset"; actions are declarative, permission-checked ops (`AssistantAction { id, group: research|navigation|work|coordination, description, parameters (OpenAI function schema), action: 'tool:read'|'tool:write'|'tool:exec'|'tool:net'|'tool:mcp'|'tool:memory', run(args) }`), trust levels `declared|discovered|verified`.
- Brain: `src/kernel/services/assistant/assistant-service.ts` (`AssistantService` — "a harness, not a personality"; 4 knowledge layers: wiki docs / structural / episodic / operational; runs `runToolLoop` from `src/kernel/services/tool-loop/tool-loop.ts`, MAX_ROUNDS=5).
- Ecosystem: `AssistantActionRegistry` (assistant-action-registry.ts), `panel-action-registry.ts`, `assistant-planner-service.ts` (+ own Dexie), diary/exam/diagnosis/navigation/ops actions.
- Registration: `src/kernel/service-registration/phase78-assistant.ts` (service name `assistantService`), diary in phase80.
- UI: `src/components/Assistant/AssistantPanel.tsx` (+ `assistant-wiring.ts` — "the kernel owns the assistant's brain"; `panel-actions-catalog.ts` maps every panel's capabilities for the assistant).

### 5.2 Wiki-Brain (LLM-compiled knowledge base) — **[VERIFIED]**

- Contracts: `src/kernel/contracts/wiki-brain/types.ts` (Zod: `WikiPageSchema` w/ frontmatter types `source-summary|entity|concept|overview|index|log|curated|core`, tags, reviewState; `WikiSourceSchema` kinds `pdf|docx|epub|mobi|org|markdown|html|url|image|plain`; `WikiLinkSchema` kinds `wikilink|mention|citation`; lint rules; embeddings; `KnowledgeRelationSchema` 18 relations) + service interfaces in `contracts/wiki-brain/`.
- Services (all in `src/kernel/services/wiki-brain/`): `WikiDexieStore`, `WikiIngestService` (analyze→generate→persist via LLM), `WikiQueryService` (BM25 search), `WikiSearchAdapter` (embeddings, `DefaultEmbeddingService` fallback), `WikiGraphService`, `WikiLintService`, `WikiBrainService` (facade), `WikiBrainContextProvider` (agent context), `WikiVaultSyncService`, `KnowledgeUnitService` (evidence-carrying knowledge units), `WikiResearchService`.
- Registration: `src/kernel/service-registration/phase81-wiki-brain.ts` (names: `wikiStore`, `wikiQueryService`, `wikiIngestService`, `wikiBrainService`, `knowledgeUnitService`, `wikiResearchService`, `openCodeInfoSeedBootstrap` — seeds an "OpenCodeInfo" project).
- UI: `src/components/WikiBrainPanel/` (nav id `wiki-brain`); also `src/components/WikiPanel/` (documentation wiki about the app itself).
- **MCP server**: `src/kernel/services/wiki-brain/wiki-brain-mcp-server.ts` — `WikiBrainMcpServer` exposes tools `wiki.search`, `wiki.read_page`, `wiki.graph_query`, `wiki.add_knowledge_unit` (see §6).

### 5.3 Knowledge Graph — three distinct graph subsystems **[VERIFIED]**

1. **Project Graph** (universal entity-relationship graph): types `src/kernel/types/project-types.ts` — `ProjectGraphNodeKind` = `project|goal|concept|requirement|decision|task|document|note|codebase|website|research|debate|agent|knowledge|artifact|subgraph`; `ProjectGraphRelation` = 18 relations (`contains, depends_on, created_from, implements, improves, contradicts, supports, derived_from, connected_to, refines, extends, evidence_for, evidence_against, responds_to, duplicates, cites, assigned_to, produces`); node status `proposed→active→superseded` ("Knowledge Potential Graph"), edge `strength` 0..1, `validFrom/validTo`. Service `src/kernel/services/project-graph/project-graph-service.ts` (+repository, projection, file-tree projection, run-provenance links). Registered phase66 (`projectGraphService`). Store: own Dexie `ProjectGraphDB`.
2. **Topic Graph**: `src/kernel/services/topic-graph/` (simhash index, own Dexie, quality tests) — registered phase86.
3. **Topology/graphs for agents**: `src/kernel/services/graph/graph-service.ts` + `graph-modes.ts`, tables `graphs/graphRuns/graphCheckpoints/graphDecisions` (nav `fleet-graphs`), contracts `contracts/graph.ts`.

### 5.4 Debate System (multi-model debates) — **[VERIFIED]**

- 277 files under `src/kernel/services/debate-runtime/` (judge, bayesian-judge, best-of-n, burden-of-proof, cross-examination, critic, concession, blind-evaluation, … plus `debateplus/` extension pack and ~90 `contracts/debate-*.ts` strategy contracts: hegelian, socratic-pivot, fog-of-war, prediction-market, …).
- Core types: `src/kernel/contracts/debate-types.ts` — `TopologyType = linear|roundtable|judge|tree-of-thought|red-blue`; `DebatePhase` = `created|queued|initializing|active|deliberating|consensus|summarizing|paused|completed|failed|cancelled`; store records `DebateSessionRecord`/`DebateVerdictRecord` (`contracts/storage/debate-store.ts`, tables `debateSessions`, `debateVerdicts`, `debateTimeline`, `sessionLinks`), verdicts with `ConclusionType = consensus|dominance|stalemate|partial_agreement|inconclusive`.
- Orchestrated via EventBus + `debateLiveStore`/`activeDebateStore` zustand stores; registered phase3.
- Integration: `project-debate-integration.ts` links debates ↔ projects; `router-debate-selector.ts` picks models.

### 5.5 Existing NotebookLM-style subsystem — **[VERIFIED] (important!)**

`src/kernel/services/rivals10/notebook-service.ts` — **`NotebookService` ("P.1 NotebookLM-style notebooks, additive")**: `createNotebook(title, sourceIds)` (KV `notebooks/<id>`), `audioScript(notebookId)` (2-host podcast script via LLM, TTS delegate port), `askNotebook(notebookId, question)` (RAG scoped to member sources), mindmap builder. Contract `INotebookService` in `src/kernel/contracts/rivals10.ts`; registered in `phase42-rivals10.ts`. **This is an internal local notebook engine — NOT a NotebookLM integration; no Google NotebookLM API anywhere in the repo** (searches for "notebooklm" only hit this local service and docs).

### 5.6 Research subsystems — **[VERIFIED]**

- `src/kernel/services/research-engine-service.ts` + `src/kernel/contracts/research-engine.ts` (`ResearchSession`, `ResearchQuestion`, `ResearchSource` (Zod), claims, synthesis, systematic review, fact-check, citation graph, peer review; `SourceType` enum with 33 adapters: arxiv, pubmed, semantic_scholar, openalex, crossref, dblp, reddit, github, …), adapters in `research-adapters/source-adapters.ts` (+ registry). Registered `phase9-research-engine.ts` (`researchEngine`, `geminiResearchService`).
- `gemini-research-service.ts` (Gemini-augmented research over GoogleGenAIService), `literature-fetcher-service.ts` (arXiv/web → `TWikiSource` into Wiki-Brain).

## 6. MCP & Provider Infrastructure

### 6.1 MCP — real client + in-process servers exist today **[VERIFIED]**

- **`MCPService`** (`src/kernel/services/mcp-service.ts`): JSON-RPC 2.0 over HTTP(S) `fetch` to user-configured servers; `initialize` with `protocolVersion: '2025-03-26'`; `resources/list|read`, `tools/list|call` with required-arg validation; reconnect with exponential backoff+jitter (MAX_RETRIES=5); config persisted in Dexie KV key `super_agents_mcp_servers`; default servers `mcp-local-files` (localhost:3001), `mcp-github` (localhost:3002). Security: https required for non-localhost, private-IP block, URI scheme allowlist (`http:, https:, memory:`), prompt-injection sanitization of all external strings (`sanitizeMcpResult`), timeout `safeFetchTimeoutMs ?? 5000`.
  - **In-process local servers**: `registerLocalServer(id, name, handle)` — routed without network, `memory://` URIs, never persisted. **This is the built-in extension point for adding a "NotebookLMService" as a local MCP tool provider.**
- **Built-in MCP servers**: `MemoryMcpServer` (`src/kernel/services/memory/memory-mcp-server.ts`, id `mcp-memory`, resources stats/entries + tools search/store/recall/delete/stats; registered `phase72-memory-mcp.ts` which calls `mcp.registerLocalServer(...)`), `WikiBrainMcpServer` (above; wired via phase81 deps, "a stdio CLI can mount it" per doc comment), `McpDeepService` (`rivals14/mcpdeep-service.ts`, registered `phase46-anthropic.ts` as `mcpDeepService`).
- **`McpHarnessService`** (`src/kernel/services/interop/mcp-harness-service.ts`, contract `contracts/mcp-harness.ts`, registered `phase60-mcp-harness.ts` as `mcpHarnessService`): reconnect-all with backoff, validated tool proxy (`proxyTool(serverId, tool, args)` delegates to `MCPService.callTool`), health stats.
- Events: `mcp:updated`, `mcp:harness:reconnected`, `mcp:harness:proxy`.
- Tool catalog: `contracts/tool-catalog.ts` — `ToolCatalogEntry { group: 'core'|'workspace'|'knowledge'|'mcp'|'platform'|'external', source: 'toolRunner'|'skillMarket'|'mcp'|'external' }`; MCP tools surface through it (phase55). Tool execution loop: `tool-loop/tool-loop.ts`, `tool-executor.ts` (10 default tools `t-search, t-code, t-web, t-mcp, t-read-file, t-list-files, t-summarize, t-translate, t-web-search, t-api-call`), `parity/tool-runner-service.ts` (`mcp.call` tool), governance `ops/tool-governance-service.ts`, sandbox `sandbox.worker.ts` (meriyah AST validation), `tool-loop-detector.ts`, `tool-repair-service.ts`.
- UI: `src/components/MCPPanel/` (MCPPanel, MCPServerCard, MCPEditorModal) — nav id `mcp`, route `/mcp`.
- Wiki: `docs/wiki/comp-tools-mcp.md`, `docs/wiki/comp-flow-tools.md` describe the full tool/MCP loop (status "verified").

### 6.2 LLM providers — pluggable adapter registry **[VERIFIED]**

- Interface: `src/kernel/contracts/provider-adapter.ts` — `IProviderAdapter { id; sendMessage(...); streamMessage?(...); batch*?(...) }`, messages/options from `src/kernel/types/llm-types.ts`.
- Factory: `src/llm/registry/adapter-factory.ts` — `AdapterFactory.SUPPORTED_PROVIDERS` + `create(provider)` switch with aliases: **gemini, openrouter, nvidia/nvidia-nim, groq, openai, together, fireworks, deepseek, kimi/moonshot, minimax, qwen/dashscope/alibaba, anthropic/claude, gemini-computer, mercury, inception, blackboxapi, scaleway, cometapi, github, mistral, cohere, azure, huggingface, perplexity, cerebras, cloudflare, ollama, lmstudio, mock**. Directories under `src/llm/`: `anthropic, cerebras, cloudflare, deepseek, gemini, gemini-computer, groq, kimi, minimax, mock, nvidia, openai-compatible, openrouter, qwen`.
- Decorator stack (`src/llm/decorators/`): logging, cache, fallback, circuit-breaker, retry, rate-limit, semantic-router, compress-route, priority-queue, canary-router, cost-manager.
- Runtime: `src/kernel/services/provider-adapter-registry.ts` (`ProviderAdapterRegistry implements IAdapterRegistry`, registered as `providerAdapterRegistry`) + `provider-router.ts` (multi-strategy routing, UCB1 bandit per README), `provider-runtime/`, budgets (`budget-service.ts`), pricing.

### 6.3 Key storage & security posture — **[VERIFIED]**

- `src/kernel/services/key-management/key-service.ts` — `KeyService` with vault, registry, health, quotas, analytics, fingerprints, alerts, lifecycle, pool selector, group manager (12+ subsystems). Registered tier-1 (`keyService` is CRITICAL_SERVICE).
- **`KeyVault`** (`key-management/key-vault.ts` + `crypto/vault-crypto.ts`): passphrase-derived master key (WebCrypto), per-key sealed `VaultPackage` (salt+IV) stored via Dexie/localStorage, verifier in localStorage `key-vault:verifier`, fail-closed (`[VAULT LOCKED]`). KV storage key `super_agents_api_keys` (`key-service-constants.ts`). _(No actual secrets were read or printed.)_
- Misc secrets: `src/kernel/utils/secret-storage.ts` — session-storage preferred for a small allowlist (`browserUse.token`, `companyGateway.secret`, webhook secret), legacy migration off localStorage.

## 7. Agent Infrastructure — **[VERIFIED]**

- **Definitions**: two layers. (a) `src/kernel/agents/registry.ts` — `AGENT_REGISTRY` of 15 built-in agents (SreAgent, ArchitectAgent, **ResearchAgent** (`agent-research`, "Mira Castellan", tools `['web_search','summarize','document_query']`), NetworkAgent, RiskAgent, DocAuditorAgent, Thermodynamics, Materials, Schematics, AiArchitect, Patent, OpenCode, Hermes, DeepSeekHarness, OpenClaw), each `<dir>/persona.ts` with `metadata { id, name, role, provider, model, specializations }` + persona prompt + tools. (b) Capability layer `src/kernel/types/capability-types.ts` — `AgentDefinition { id, name, roleId, personaId?, skillIds[], toolIds[], model? }`, capability lifecycle `DISCOVER→SELECT→VALIDATE→AUTHORIZE→BIND→EXECUTE→PERSIST→OBSERVE`.
- **Runtime**: `agent-service.ts` (`agentService`, phase4), `agent-runtime/`, `contracts/agent-runtime.ts` (`IAgentRuntime`), permissions (`permissions/permission-service.ts` + `contracts/agent-permissions.ts`, phase76), approvals (`approval-service.ts`, HITL `phase91`), mailbox (`contracts/agent-mailbox.ts`), health monitor, journal, marketplace/wizard/generator.
- **Orchestration**: `orchestration-service.ts` (`orchestrator`, phase87) — `ExecutionQueue` with priorities over `ISTopology/ISNode`; cognitive service executes agent nodes; policy gate (`policyService.enforcePrivacy`). Crews (`crew-service`, `crewStore`, phase23), councils (phase24/65), swarms (phase94), topologies (`contracts/topology.ts`), interop A2A (`a2aAgents`, `fedPeers`, `contracts/a2a.ts`, GatewayService protocols `a2a|mcp|acp|webhook|websocket`).
- A "research agent" fits by: adding a persona dir (or DB-defined agent via `agent-generator.ts`/wizard), toolIds referencing ToolCatalog entries, and skills — the **ResearchAgent** precedent already exists with `web_search` tool.

## 8. Panels / UI registration — **[VERIFIED]**

1. Add component dir under `src/components/<Name>Panel/`.
2. Register lazy import in `src/route-imports.ts` (`PANEL_COMPONENTS` map, e.g. `'assistant': AssistantPanelLazy`).
3. Add `RouteMeta` entry (id, path, labelKey, icon, section) in `src/route-registry-core.ts` / `route-registry-system.ts` / `route-registry-content.ts` → composed into `NAV_SECTIONS` in `src/route-registry.tsx`; duplicate-id dev guard.
4. `src/routes.tsx` renders via `Panel(key)` + `PanelLoader` with `React.lazy` and an `ErrorBoundary`.
5. Plugin panels: `src/plugin-panels.tsx` — `PluginHost.listPanels()` (from `contributes.panels` plugin manifests) → route `/plugin/<id>` rendered in sandboxed iframe (`sandbox="allow-scripts"`); nav section auto-generated.
6. i18n label keys in `src/i18n/translations/{en,ru}/nav.ts`.
7. Assistant visibility: add a `PanelActionDescriptor` in `src/components/Assistant/panel-actions-catalog.ts` so the assistant can `panel.list|read|act` on it.
   Nav ids seen: `wiki`, `wiki-brain`, `assistant`, `mcp`, `research-engine`, `research-cockpit`, `debate-system-research`, `google-studio`, `gemini-live`, `research-gemini`, `hypothesis-gen`, `rival-labs`, `fleet-*`, `companies`, `agent-tasks`, `provenance`…

## 9. Client-side vs Backend

**[VERIFIED]** Default mode is 100% browser (README: "No server, no cloud dependency"; keys/data in IndexedDB; tool sandbox in Web Workers). Optional Node sidecars exist and are opt-in:

- `server/sync-server.mjs` — "Company Gateway": HTTP+WS server (Bearer `SYNC_SECRET`, per-company tenant isolation `http-tenant.mjs`, write queue, SSE live-events replay, heartbeat loop, approval flows, tasks router; company store in `./data`). Used for multi-agent/company scenarios and the autocycle; API: `/api/health`, `/api/db`, `/api/companies`, `/api/wakeups`, `/api/adapters`, `/api/debates`…
- `server/adapters.mjs` — process spawn adapters (allowlist `node`), SSRF-guarded HTTP adapter; opt-in `browser_use` (Playwright) and `computer_act` (→ browser-sidecar `/act`).
- `server/browser-sidecar.mjs` (loopback :3100, optional bearer token, Playwright actions) and `server/code-runner-sidecar.mjs` (loopback :3102, `node` only, sandboxed cwd).
- `npm run proxy` = `scripts/cors-proxy.mjs` dev LLM CORS proxy; `npm run sync-server`; `npm run browser:sidecar`.

**Implication for MCP stdio:** a stdio MCP client cannot run in the browser tab. The established pattern for local capabilities outside the browser is exactly these sidecars (browser/code-runner): a NotebookLM bridge would be either (a) in-app via MCPService HTTP JSON-RPC (https or localhost), or (b) a Node sidecar like `server/notebooklm-sidecar.mjs` speaking the existing sidecar conventions (loopback, optional token, bounded bodies), or (c) in-process `registerLocalServer` if pure browser APIs suffice.

## 10. External-tool integration already present — **[VERIFIED]**

- **Webhooks**: `notification-webhook-service.ts` (HTTPS-only, private-IP block, HMAC-SHA256 signing, Zod `WebhookConfig`), `compromise-webhook-service.ts`, event `webhook:delivery:failed`; contracts `contracts/webhook.ts`.
- **N8N**: `n8n-service.ts` — triggers n8n workflows (`POST {url}/api/v1/workflows/{id}/execute`, `X-N8N-API-KEY`, bounded retry), per-agent config.
- **Telegram**: `telegram-service.ts`.
- **Connectors**: `connector-service.ts` + `ConnectorsPanel` (nav `connectors`).
- **Gateway**: `src/kernel/services/interop/gateway-service.ts` — universal ingress normalizing `a2a|mcp|acp|webhook|websocket` to `GatewayEnvelope` and re-emitting on EventBus.
- **External secrets**: `external-secrets-service.ts` (`secrets:lookup:failed` event).
- **Browser-use / computer-use**: `browser/browser-use-service.ts`, computer-use loop (phase70/71) via sidecars; `gemini-computer` adapter.
- **OpenAPI tools**: `contracts/openapi-tools.ts` + phase97 (external API surfaces as tools).

## 11. Integration surface candidates — where a NotebookLMService / NotebookRegistry would hook in

Exact files/classes an integration would touch (all **[VERIFIED]** as real code paths):

1. **DI registration** — add a `register('notebooklmService', (c) => new NotebookLMService({...}))` inside a new `src/kernel/service-registration/phase112-notebooklm.ts` (or extend `phase42-rivals10.ts` where `notebookService` is registered); import + call it in `src/kernel/service-registration/index.ts::registerServices`. Consumers resolve via `lazyService('notebooklmService')` exported from `src/kernel/instances/services-*.ts`.
2. **Existing local notebook precedent** — `src/kernel/services/rivals10/notebook-service.ts` (`NotebookService implements INotebookService`, contract `src/kernel/contracts/rivals10.ts`): extend or wrap; its TTS delegate port and KV storage (`notebooks/<id>`) are natural seams.
3. **MCP path (recommended for tool exposure)** — register an in-process server: `MCPService.registerLocalServer(id, name, handler)` (`src/kernel/services/mcp-service.ts`), following `phase72-memory-mcp.ts` / `MemoryMcpServer` and `wiki-brain/wiki-brain-mcp-server.ts` patterns; tools then appear through `contracts/tool-catalog.ts` (group `mcp`), are callable by agents via `parity/tool-runner-service.ts` (`mcp.call`) and by the Assistant through the `tool:mcp` permission class (`contracts/assistant.ts`) + `AgentPermissionService` grants (`mcpServers`/`toolGrants` tables).
4. **EventBus events** — add typed entries to a registry group (`src/kernel/events/registry-groups/event-registry-group-*.ts`): e.g. `notebooklm:synced`, `notebooklm:imported` (Zod payload schemas auto-derived into `EVENTS`/`EventMap`/`EventValidators`).
5. **Persistence** — either Dexie KV via `database.getKv/setKv` (lightest, matches MCPService's `super_agents_mcp_servers` pattern) or a new table in `DEXIE_VERSION_DEFS` (`src/kernel/services/dexie/schema-versions.ts`, next version v46) — a `notebooklmNotebooks` store would mirror `wikiStore`'s isolated-DB option (`wiki-brain-dexie.ts`).
6. **Knowledge graph linkage** — write `ProjectGraphNode`(kind `research`/`knowledge`/`document`) + `ProjectGraphEdge` (relations `created_from`, `evidence_for`, `cites`) through `ProjectGraphService` (`src/kernel/services/project-graph/project-graph-service.ts`); or push imported corpus into Wiki-Brain via `WikiIngestService`/`TWikiSource` for BM25+embedding retrieval (`phase81-wiki-brain.ts` wiring, `literature-fetcher-service.ts` precedent).
7. **UI** — new `src/components/NotebookLMPanel/` + entry in `src/route-imports.ts` `PANEL_COMPONENTS` + `RouteMeta` in `route-registry-content.ts` + i18n keys; plus a `PanelActionDescriptor` in `src/components/Assistant/panel-actions-catalog.ts` so the project assistant can operate it.
8. **Research agent wiring** — reuse `ResearchAgent` (`src/kernel/agents/ResearchAgent/persona.ts`) tools or add `notebooklm_query` tool to `ToolCatalog`; the orchestrator (`orchestration-service.ts`) consumes it through the standard tool loop.
9. **Sidecar (if stdio/network bridge needed)** — mirror `server/browser-sidecar.mjs` conventions (loopback bind, optional bearer, bounded body/timeouts) and surface through `server/adapters.mjs` + `GatewayService` ingress (`interop/gateway-service.ts` accepts `webhook|mcp|...` protocols).
10. **Auth/keys** — any NotebookLM credential goes through `KeyService`/`KeyVault` (`src/kernel/services/key-management/`) or `external-secrets-service.ts`, never plain localStorage.

## 12. Tests, docs, repo health

- **[VERIFIED]** 756 test files under `src/` (vitest; `npm run test:stable` runs a curated list; `test:full:*` splits kernel/components/rest; Playwright e2e in `e2e/` incl. `wiki-brain.spec.ts`, `assistant-panel.spec.ts`); server tests `npm run test:server` (node:test). CI gates: madge circular-dep check (`check:circular-kernel`), dependency-cruiser, commitlint+husky.
- **[VERIFIED]** Docs: 381 files in `docs/wiki/` (auto-generated from in-app Wiki corpus), incl. `architecture.md`, `comp-di-container.md`, `comp-event-bus.md`, `comp-tools-mcp.md`, `comp-flow-tools.md`, `comp-knowledge-rag.md`, `panel-integrations.md`; `src/kernel/DEPENDENCY_MAP.md`; huge `CHANGELOG.md`, `AUTONOMOUS_PROGRESS.md`, `OPENCODE_PROFILE.md`.
- **[UNVERIFIED]** Stars/forks/open-issues: GitHub API rate-limited from this sandbox; last commit 2026-11-25, author evgeny <egilyad@gmail.com>, single squashed history in shallow clone.

## Evidence Appendix (short quotes)

1. `src/kernel/container.ts:34` — `export class Container implements IContainer { private services = new Map... private factories = new Map...` and `:265` — `export const defaultContainer = new Container();`
2. `src/kernel/service-registration/helpers.ts:53` — `const register = <T>(name: string, factory: (c: IContainer) => T | null) => { if (ctx.container.has(name)) return; ctx.container.registerFactory(name, ...)`
3. `src/kernel/service-registration/phase4-agents-roles.ts:273` — `register('mcpService', (c) => new MCPService({ database: c.get<IDatabaseService>('database'), eventBus: c.get<IEventBus>('eventBus') }));`
4. `src/kernel/services/mcp-service.ts:308` — `const result = (await this.rpc(server, 'initialize', { protocolVersion: '2025-03-26', capabilities: {} }))` and `:499` — `registerLocalServer(id, name, handle) { this.localHandlers.set(id, ...); this.deps.eventBus.emit(EVENTS.MCP_UPDATED, ...)`
5. `src/kernel/services/rivals10/notebook-service.ts:1` — `NotebookService — P.1 (NotebookLM-style notebooks, additive). Notebooks bind knowledge source ids (kv).`
6. `src/kernel/services/wiki-brain/wiki-brain-mcp-server.ts:24` — `F8 — thin MCP wrapper over Wiki-Brain: search, readPage, graph.query, addKnowledgeUnit. Runs in-process (local-first); a stdio CLI can mount it.`
7. `src/kernel/events/event-registry.ts:41` — `export type EventMap = { [K in keyof Registry as Registry[K]['name']]: z.infer<Registry[K]['schema']> } & { '*': ... }`
8. `src/kernel/events/registry-groups/event-registry-group-1-session-binding.ts:991` — `MCP_UPDATED: event('mcp:updated', z.array(MCPServerConfigSchema))`
9. `src/kernel/services/dexie-schema.ts:157` — `export class SuperAgentsDB extends Dexie {` ; `dexie/schema-versions.ts` header — `Версии схемы Dexie (v5..v43) — единственный источник истины` (actual final v45, 129 tables).
10. `src/kernel/contracts/assistant.ts:30` — `The assistant is a normal agent with a special toolset ... Every action goes through the permission gate: reads are free, writes and executions ask the human first.`
11. `src/kernel/types/project-types.ts:160` — `export type ProjectGraphNodeKind = 'project' | 'goal' | ... | 'knowledge' | 'artifact' | 'subgraph';` and `:186` — `export type ProjectGraphRelation = 'contains' | 'depends_on' | ... | 'produces';`
12. `src/kernel/services/key-management/key-vault.ts:15` — `Мастер-ключ выводится из passphrase (VaultCrypto) и НЕ хранится.` (master key derived from passphrase, not stored)
13. `src/llm/registry/adapter-factory.ts:66` — `static readonly SUPPORTED_PROVIDERS: readonly string[] = [...]` (29+ providers/aliases incl. gemini, openrouter, groq, openai, anthropic, ollama…)
14. `server/browser-sidecar.mjs:14` — `W4-025 / W8-004: bind to loopback only by default — never expose the unauthenticated browser driver to the LAN.`
15. `src/kernel/service-registration/phase72-memory-mcp.ts:31` — `const mcp = c.get<MCPService>('mcpService'); mcp.registerLocalServer(MEMORY_MCP_SERVER_ID, MEMORY_MCP_SERVER_NAME, (method, params) => server.handle(method, params));`
16. `src/components/Assistant/assistant-wiring.ts:1` — `the kernel owns the assistant's brain ... the UI-owned actions (keys, MCP, skills) and the navigation channel`
17. `docs/wiki/architecture.md` — `UI (React-панели, только сервисы+контракты) → Kernel (SystemKernel, шина, DI-контейнер, ~50 фаз регистрации) → Infrastructure (LLM-адаптеры, воркеры, Dexie)` (doc says ~50 phases; actual index.ts has ~112 — code wins).
18. `src/kernel/instances/services-core.ts:73` — `export const mcpService = lazyService<MCPService>('mcpService');`

---

_Method note: shallow `git clone --depth 1 https://github.com/egilyad/ai-os-new /tmp/ai-os-new` (succeeded, 4,492 files); all findings from local grep/read of that clone; nothing in the repo was modified._
