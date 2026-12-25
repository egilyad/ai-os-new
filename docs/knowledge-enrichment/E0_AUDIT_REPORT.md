# KGD + EK — E0 Repository Audit Report

**Date:** 2026-12-20  
**Repository:** `egilyad/ai-os-new`  
**Branch:** `feat/component-registry-core`  
**Audited commit:** `941a6930983c3af459414f6b394206805507a84c`  
**Source specification:** KGD/EK document pack v1.1 (12 attachments retrieved from the original Gmail message).  
**Scope:** E0 only. No KGD/EK runtime code, schema, event, or UI was created by this audit.

## 1. Executive decision

**E0 audit: completed. KGD/EK implementation: not present as a standalone capability.**

The repository contains useful adjacent infrastructure, but no `KgdEkOrchestrator`, no KGD corpus/coverage/gap pipeline, no EK gap-query/retrieval/enrichment pipeline, no KGD/EK domain stores/events, and no dedicated Knowledge Enrichment panel. Existing Knowledge Generator, Wiki Brain, Research Engine, Stochastic Search and debate mechanisms must not be relabelled as KGD/EK.

**Recommended architecture:** implement KGD and EK as two separate capabilities coordinated by one orchestrator, as the source specification requires. KGD remains diagnostic/read-only against an immutable corpus snapshot. EK works only on approved gaps and writes append-only enrichment records with provenance. Preserve existing KnowledgePanel and KnowledgeGenPanel; add a distinct Knowledge Enrichment panel when E5 reaches UI.

**E0 phase gate:** the core technical foundations exist, so E1 pilot preparation is a **conditional GO**. Before any E2+ implementation, the pilot must confirm access to two suitable model configurations for analyst/judge separation (or explicitly record the v1.1 degradation), real provider-backed embeddings, and an external retrieval adapter that supports both search and fetch. No production implementation should start before E1 acceptance.

## 2. Verified repository inventory

| Mechanism | Verified implementation | E0 decision |
|---|---|---|
| SS / RSS / SES | Stochastic Search exists: `src/kernel/services/stochastic-search/stochastic-search-service.ts`; contract `src/kernel/contracts/stochastic-search.ts`; run statuses are queued/running/completed/failed. No accepted/rejected run state in `StochasticRunRecord`; no dedicated RSS or SES pipeline found. | SS runs can be a read-only corpus source after explicit selection; do not call them “accepted runs”. RSS/SES remain separate future components. JSON corpus import remains the fallback. |
| Debates | Debate sessions/runtime and claim graph exist; `src/kernel/services/debate-runtime/debate-governor/claim-extractor.ts`, `claim-graph.ts`, `contradiction-detector.ts`. | E5 export of a contradiction as a debate topic is feasible through an adapter; do not couple KGD/EK to debate internals. |
| Wiki Brain | `WikiQueryService.search()`, `WikiResearchService.research()`, source/page/knowledge-unit store and graph exist. | Internal Wiki adapter is feasible. Search API exists; keep it read-only. |
| Knowledge Graph | Research Engine contracts contain `KnowledgeGraph`, entities, relations and clusters; Wiki Brain has graph services. | Graph infrastructure exists, but no stable KGD-facing GraphKnowledgeAdapter contract was verified. Keep graph adapter optional/v2. |
| Web/external search | `SourceAdapterRegistry` registers DuckDuckGo, Google Custom Search, Wikipedia, academic, news, GitHub and other adapters. | Search capability exists. The shared `ISourceAdapter` contract exposes `search()` only; EK still needs a safe fetch abstraction and provenance-preserving wrapper. |
| LLM | `LLMClientService`, `ProviderAdapterRegistry`, provider/model selection, AbortSignal, token/latency response metadata. | Reuse `ILLMClientService`; there is no service named `LLMRegistry` or verified model-profile registry with knowledge cutoffs and complete price accounting. Two suitable configured models remain runtime-dependent. |
| Embeddings | `EmbeddingService` / `IEmbeddingService`; opt-in `ProviderEmbeddingService` uses real provider vectors. | Reuse provider-backed embeddings only when enabled and available. Never use hash embeddings as a production semantic signal. |
| Contradictions | Debate claim-graph detector; Wiki rule-based cross-document detector; Stochastic Search post-analysis has contradiction records. | No single generic claims+citations contradiction service. Adapt or build a KGD/EK-specific claims-level service; preserve unresolved conflicts. |
| Finding/claim extraction | `FindingExtractor` extracts verbatim/normalized findings with category and source offsets from Stochastic Search answers. Debate has a separate `extractClaims()`. | Reuse segmentation/JSON/Zod/span-guard patterns, not the finding schema as-is. KGD needs a corpus-level atomic ClaimsExtractor with immutable source references. |
| Deduplication | Stochastic Analysis has embedding/cosine similarity and merge groups; debate duplicate detection uses token/Jaccard heuristics. | No generic `DeduplicationEngine` contract. Reuse algorithms behind KGD-specific thresholds and tests; do not create a second global registry. |
| Dexie | Main `SuperAgentsDB` uses `DEXIE_VERSION_DEFS`; latest schema is v45. Existing stores include `genJobs` and Stochastic Search tables. No `kgd_*`/`ek_*` tables found. Wiki Brain has a separate DB, `aios-wiki-brain`, schema v3. | Main DB can be extended with v46 after migration review. Do not put KGD/EK tables into Wiki Brain's isolated database. |
| EventBus | `EventBus`, typed `EVENT_REGISTRY`, Zod validators and grouped event registry exist. Current group 10 is Stochastic Search. | Reuse the existing bus; add a dedicated KGD/EK event group and Zod payloads. |
| DI | `Container.registerFactory()`; `makeHelpers.register()` wraps service registration in lazy factories; phased registration is established. | Reuse Kernel DI and phase registration; no new service locator. |
| Navigation/UI | `KnowledgePanel` (route id `knowledge`) and `KnowledgeGenPanel` (route id `knowledge-generator`) already exist. | These are distinct existing tools, not KGD/EK. Add a third Knowledge Enrichment panel; do not replace either existing entry. |
| Markdown/export | `exportResearch()` and Stochastic Search export helpers exist. No generic `MarkdownExporter` accepting the KGD/EK section AST was found. | Reuse formatting/download conventions; implement KgdEkExporter or a local renderer only after confirming no compatible exporter. |
| Tests | Vitest-style unit/UI tests exist across Knowledge Generator, Wiki Brain, Stochastic Search and provider embeddings. No KGD/EK-specific tests exist. | Test framework exists. Verify the exact jsdom/Testing Library setup before E5 UI tests. |

## 3. Evidence and exact code paths

### 3.1 KGD-adjacent mechanisms

- `src/kernel/services/obs-gaps-service.ts:397-543` — observes service instrumentation coverage (events/loggers/lifecycle/health/tracing). It does **not** analyse knowledge corpora.
- `src/kernel/contracts/obs-gaps.ts:1-55` — service-observability report contract, not knowledge gaps.
- `src/kernel/services/knowledge-generator/knowledge-generator-service.ts:85-176` — trigger/job lifecycle and cancellation.
- `.../knowledge-generator-service.ts:187-252` — hypothesis → evidence → peer review → crystallization stages.
- `.../knowledge-generator-service.ts:254-337` — hypothesis generation is deterministic role/lens text and heuristic scoring, not a model-driven coverage analysis.
- `.../knowledge-generator-service.ts:339-416` — evidence comes from Crystal Vault search plus synthetic counter-example placeholders; peer-review archetypes are static.
- `.../knowledge-generator-service.ts:418-468` — crystallization and job persistence.
- `src/kernel/contracts/knowledge-generator.ts:1-24` — autonomous generation triggers include `gap`, but this is a generation trigger, not a corpus gap-detection API.
- `src/kernel/services/stochastic-search/finding-extractor.ts:162-282` — structured findings with verbatim text, normalized text, category and source offsets; useful extraction patterns, but not the KGD Claim contract.
- `src/kernel/services/debate-runtime/debate-governor/claim-extractor.ts:21-68` — debate-specific claim extraction.
- `src/kernel/services/debate-runtime/debate-governor/contradiction-detector.ts:184-277` — contradiction detection over a debate ClaimGraph, not arbitrary corpus claims with source citations.

### 3.2 EK-adjacent mechanisms

- `src/kernel/contracts/research-adapter.ts:9-25` — `ISourceAdapter` has a `search()` method; it does not define a separate fetch operation.
- `src/kernel/services/research-adapters/source-adapter-registry.ts:50-89, 226-274` — adapter registration and multi-source search.
- `src/kernel/contracts/research-engine.ts:53-114` — source and claim records with source IDs; useful provenance precedent, but not the five EK categories/trust dossier.
- `src/kernel/services/wiki-brain/wiki-query.service.ts:14-63` — Wiki search by BM25/semantic/exact slug.
- `src/kernel/services/wiki-brain/wiki-research.service.ts:36-128` — search → optional LLM synthesis → knowledge units/hypothesis; it searches from a question, not from KGD-verified gap IDs.
- `src/kernel/services/wiki-brain/wiki-contradiction-detector.ts:101-137` — conservative token/contrary-marker detector, not a general evidence adjudicator.
- `src/kernel/services/crystal-vault/crystal-vault-service.ts:30-100, 230-331` — immutable versioned crystals, search and hashed-vector similarity; not an EK provenance store.

### 3.3 Shared infrastructure

- `src/kernel/services/llm-client-service.ts:14-44, 65-130` — per-call provider/model selection and AbortSignal; response includes token/latency metadata.
- `src/kernel/contracts/provider-adapter.ts:27-43, 62-85, 112-153` — provider adapter, streaming metadata, available-model discovery and chat options.
- `src/kernel/service-registration/phase5-routing-llm.ts:172-190` — lazy `llmClientService` registration.
- `src/kernel/services/eval/llm-judge-service.ts:1-6, 41-77` — existing general judge is explicitly marked stub/provider-pending; it must not be treated as a production judge.
- `src/kernel/services/embedding-service.ts:15-59` and `src/kernel/contracts/embedding.ts:9-33` — provider-based embedding service contract.
- `src/kernel/service-registration/phase75-provider-embeddings.ts:1-53` and `src/kernel/services/memory/provider-embedding-service.ts:48-103` — real embeddings are opt-in by configuration.
- `src/kernel/services/parity/default-embedding-service.ts:1-48` — offline deterministic hash embeddings; not acceptable for KGD semantic validation.
- `src/kernel/services/dexie/schema-versions.ts:2810-2845` — current schema v45.
- `src/kernel/services/dexie-schema.ts:172-183, 334-362` — main DB class and Stochastic Search tables.
- `src/kernel/services/wiki-brain/wiki-brain-dexie.ts:14-58` — Wiki Brain owns a separate Dexie database, currently v3.
- `src/kernel/events/event-registry.ts:1-59` and `src/kernel/events/event-bus.ts:55-120` — grouped typed event registry, validators and EventBus.
- `src/kernel/container.ts:11-21, 34-93` and `src/kernel/service-registration/helpers.ts:38-70` — lazy DI factories.
- `src/route-registry-core.ts:30-34, 140-146` — existing Knowledge and Knowledge Generator navigation entries.
- `src/utils/research-export.ts:62-161, 284-299` — research-specific Markdown/JSON export, not a generic KGD/EK AST exporter.

## 4. Open questions and decisions

| Source question | E0 result |
|---|---|
| AU-Q1/Q2 — Dexie instance and migrations | Confirmed for main product DB: shared schema definitions, v45, single migration chain. Wiki Brain is deliberately isolated in its own DB. Proposed KGD/EK path: main DB v46, subject to migration review. |
| AU-Q3 — accepted SS/RSS/SES runs | Partial: SS run data is queryable; `StochasticRunRecord` has no accepted/rejected flag. No dedicated RSS/SES execution pipeline confirmed. Use explicit user-selected completed runs or JSON import; do not invent an “accepted” state. |
| AU-Q4/Q5 — Debates and Wiki Brain | Confirmed as adjacent systems; integration adapters only. |
| AU-Q6/Q6a/Q23 — LLM, embeddings, model cutoff and second judge model | Partial: ILLMClientService/provider adapters and real provider embeddings exist; embeddings are opt-in. No `LLMRegistry` name, no verified knowledgeCutoff field, and no guarantee that two comparable models are configured. `LlmJudgeService` is provider-pending. Verify model configuration at E1 runtime. |
| AU-Q7/Q8 — external search and documents | Search adapters confirmed; common fetch contract and a unified documents API not confirmed. Add a safe fetch adapter or documents-only fallback. |
| AU-Q8a/AU-Q22 — domain taxonomies | No ACM CCS / MeSH taxonomy integration or managed taxonomy registry found. Use curated component-owned question/checklist banks and mark LLM-derived classes as heuristic until supported. |
| AU-Q9/Q9a — EventBus and typed events | Confirmed. No KGD/EK events or explicit accepted-run event found; add a new typed group and retain state hydration/liveQuery fallback. |
| AU-Q10 — DI | Confirmed; use phase registration and lazy factories. |
| AU-Q11/Q11a — navigation and UI patterns | Navigation registry and existing Knowledge panels confirmed. No KGD/EK panel. Preserve existing Knowledge and Knowledge Generator entries. |
| AU-Q12 — import-boundary lint | Not closed in this audit; inspect ESLint config before creating module boundaries. |
| AU-Q13 — MarkdownExporter | Partial: specialized exporters exist; generic structured Markdown exporter not found. Decide in E5. |
| AU-Q14/AU-Q14a — test stack | Vitest tests exist. Exact UI test environment configuration must be checked before E5. |
| AU-Q16 — contradiction detector | Partial: debate claim graph, Wiki heuristic detector and Stochastic Search post-analysis exist; none is a universal evidence-backed KGD/EK detector. |
| AU-Q17 — FindingExtractor | Partial: finding extractor preserves spans but uses Stochastic finding categories; build KGD claims separately, reusing parsing/guard patterns. |
| AU-Q18 — DeduplicationEngine | No generic engine found. Reuse Stochastic cosine/merge and debate Jaccard algorithms through KGD-specific adapters. |
| AU-Q19 — Knowledge Graph | Graph functionality exists in Wiki Brain and Research Engine; no KGD-facing graph adapter contract. Optional/v2. |
| AU-Q20 — ID/hash utilities | Existing `genId`, UUID and answer-hash patterns exist; select one canonical helper during E2 design. |
| AU-Q21 — source layout | Confirmed: `src/kernel/{contracts,services,service-registration,events}`, `src/components`, route registries, colocated tests. |

## 5. E0 Go / No-Go by phase

- **E0 — GO / completed:** report and exact paths recorded.
- **E1 — CONDITIONAL GO:** pilot prototype outside `src/`. Preconditions: confirm at least two usable model configurations (or document degradation), enable a real embedding provider, and validate external search+fetch access. The pilot's manual labelling and trap-corpus tests remain mandatory.
- **E2 — NO-GO until E1 passes:** no production KGD code before precision/recall and false-gap gates are met.
- **E3 — NO-GO until E2 passes:** no EK retrieval pipeline before KGD emits verified gaps with stable IDs.
- **E4 — NO-GO until E3 passes:** trust, contradiction dossiers and metrics depend on real provenance chains.
- **E5 — NO-GO until E4 passes:** add a separate Knowledge Enrichment panel, exporter and optional Debates integration only after earlier gates.

## 6. Non-negotiable architecture boundaries

1. KGD diagnoses the existing corpus; it does not search the web or enrich the corpus.
2. EK receives only KGD-verified gaps that pass the explicit approval gate.
3. Original corpus answers and source material remain immutable; enrichment is append-only and provenance-linked.
4. Wiki Brain is a read-only internal source adapter, not the EK database.
5. Existing KnowledgePanel and KnowledgeGenPanel remain separate and unchanged.
6. No second LLM registry, event bus, DI container, embedding registry or global dedup registry.
7. Do not claim “accepted SS runs” until a real acceptance field/workflow exists.
