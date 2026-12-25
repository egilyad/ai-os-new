# Topic Research System — R0 Repository Audit Report

**Date:** 2026-12-20  
**Repository:** `egilyad/ai-os-new`  
**Branch:** `feat/component-registry-core`  
**Audited source:** current repository tree and code, not the 2026-12-17 offline audit.  
**Source pack:** `TOPIC_PROFILER_REPOSITORY_AUDIT_RU.md`, `QUESTION_GRID_COVERAGE_RESEARCH_RU.md`, `TOPIC_RESEARCH_SYSTEM_PRE_SPEC_RU.md` (3 Gmail attachments).  
**Status:** R0 audit completed. No TRS runtime code was created or modified.

## 1. Executive conclusion

**Topic Research System (TRS) is not implemented as a unified workflow.** No `TopicProfiler`, `QuestionGridRunner`, `CoverageEvaluator`, or `ResearchSessionOrchestrator` implementation was found.

However, the repository contains a substantial adjacent subsystem: **Topic Graph already supports source ingestion, claim extraction, evidence/provenance, concepts, relations, conflicts, aspect decomposition, weak-aspect question suggestions, and a basic coverage summary.** This is a meaningful building block for TRS, not proof that TRS exists.

A second adjacent subsystem, **Research Engine**, runs iterative research loops and produces follow-up questions, but it does not persist a typed question grid, question lifecycle, wave/budget controls, or the TP→QGR→CM feedback cycle.

### R0 architectural decision

1. Keep Topic Graph as the knowledge graph / source-derived evidence substrate.
2. Do not relabel TopicGraph's `TopicAspect` as the full Topic Profile. Its aspects are generated from already-ingested claims, while TP must establish and evolve a research space before and during research.
3. Do not reuse TopicGraph's scalar `coverage` as TRS completeness. It is a rough entity-count score; the existing aspect coverage is a useful baseline but not the nine-dimensional Coverage Matrix with knownUnknowns and external calibration.
4. Build a persistent Question Grid as a new TRS domain. `aspectQuestions()` is a useful seed generator, not a QuestionGridRunner.
5. Keep Research Engine as a reusable research/search channel or adapter. Do not make it the owner of TRS session state.
6. Implement a thin `ResearchSessionOrchestrator` that owns checkpoints and cycle transitions; keep TP, QGR and CM as independently testable services.
7. Keep existing TopicGraphPanel, ResearchEnginePanel and their menu entries. TRS will need its own panel/menu entry later; it must not replace either.

**Documentation readiness:** the current package is a PRE-SPEC, not an approved engineering specification. R0 is complete, but R1 implementation should not start until the PRE-SPEC is converted into an engineering spec with exact contracts, storage, events, UI and test acceptance criteria.

## 2. Existing code — confirmed building blocks

### 2.1 Topic Graph: strong substrate, different responsibility

- Service: `src/kernel/services/topic-graph/topic-graph-service.ts:148-208` — topic CRUD and lifecycle.
- Ingest pipeline: `.../topic-graph-service.ts:214-484` — source hashing/dedup, optional LLM claim extraction, evidence offsets, claim dedup, conflicts, concepts, relations, aspect reassignment.
- LLM claim extraction: `.../topic-graph-service.ts:882-964` — chunked extraction into standalone factual claims and relations; JSON parsing currently local to this service.
- Contract: `src/kernel/contracts/topic-graph/index.ts:23-160`.
- Domain types: `src/kernel/contracts/topic-graph/types.ts:20-170` — TopicSource, TopicClaim, TopicConcept, TopicEvidence, TopicConflict, TopicProcessingRun, TopicAspect.
- Panel: `src/components/TopicGraphPanel/TopicGraphPanel.tsx:23-29, 44-151` — graph/knowledge/sources/coverage/candidates/diff views.
- Registration: `src/kernel/service-registration/phase86-topic-graph.ts:1-30` — lazy DI registration; LLM and embedding adapters are passed in.

**What can be reused:** topic graph projection; source records and content hashes; claims and source IDs; evidence quotes/offsets; conflict records; concept relations; SimHash and embedding-assisted dedup; import run history; topic dossier and Markdown export.

### 2.2 Existing aspect decomposition and questions

- `decomposeAspects()`: `src/kernel/services/topic-graph/topic-graph-service.ts:1171-1284`. It asks an LLM for 5–10 aspects using an existing topic and its already-ingested claims; it stores TopicAspect records and maps claims by token/embedding similarity.
- `aspectQuestions()`: `.../topic-graph-service.ts:1285-1335`. For weak aspects it generates 3–5 plain-string questions, up to five aspects.
- `TopicAspect`: `src/kernel/contracts/topic-graph/types.ts:148-160`. It has name, claimIds and minFacts; it is not a hierarchical, provenance-rich TopicProfile node.
- The current question suggestions are not persisted as Question entities and have no type, priority, dependency DAG, lifecycle, budget, wave, retry or answer records.

**Decision:** adapt the aspect decomposition as a corpus-derived seed for TP and as a prompt/template reference for QGR. Do not treat it as the TP or QGR implementation.

### 2.3 Existing coverage calculation — important limitation

- `completeness()`: `src/kernel/services/topic-graph/topic-graph-service.ts:1106-1163`.
- Current scalar coverage is a weighted count heuristic: 50% concept count (capped at 5), 30% source count (capped at 3), 20% claim count (capped at 20).
- Aspect coverage marks an aspect covered when it has at least `minFacts` claims in validated/contradicted state (default 2), partial when it has any claims, and empty otherwise.
- Contract comments explicitly note that the aggregate entity score is not true coverage; real coverage requires aspects/subtopics.

**Decision:** retain this metric as a Topic Graph collection-progress signal only. TRS CM must be a separate multidimensional matrix (Topic, Question, Evidence, Source, Depth, Perspective, Temporal, Implementation, Dependency, per PRE-SPEC/research) with state detail, confidence boundaries and knownUnknowns. Never present a scalar as “topic completeness”.

### 2.4 Research Engine: iterative search, not a question grid

- Contract: `src/kernel/contracts/research-engine.ts:7-14, 109-130, 418-471`.
- Session persistence: `src/kernel/services/research-engine-service.ts:100-220` uses BucketStorageAdapter, not a dedicated question-grid Dexie schema.
- Session start/loop: `.../research-engine-service.ts:279-380`.
- Next question selection: `src/kernel/services/research-algorithms.ts:35-45` selects an unused follow-up question from earlier synthesis or falls back to “deeper analysis, iteration N”.
- Search/extraction/synthesis: `.../research-algorithms.ts:79-157` extracts up to three sentences per source snippet, performs Jaccard-style contradiction marking and deterministic synthesis.

**What can be reused:** source-adapter registry, iterative research concept, source dedup, cancellation via AbortSignal, session history pattern, citation/report export.

**What is missing for QGR:** persistent question records; question types; priority and dependency DAG; 10-state lifecycle; batches/waves; model/web/SS/Debates/documents channel orchestration; per-question retries; budgets/cost forecasts; user-approved grid and cycle checkpoints; replay-safe answer records; adaptive question regeneration.

### 2.5 Other adjacent components

- Topic Graph UI is already a distinct route `topic-graph` in `src/route-registry-core.ts:36-42`.
- Research Engine is a separate route in `src/route-registry-content.ts:165-186`.
- Topic Suggester (`src/components/TopicSuggesterPanel.tsx`, `src/hooks/useTopicSuggester.ts`, `src/kernel/utils/topic-suggestions.ts`) suggests from a curated list and can start a debate; it is not topic profiling.
- Research Cockpit / ResearchHub aggregate existing research sessions and processes; they are not the TP/QGR/CM state machine.
- Topic Graph uses its own Dexie DB: `src/kernel/services/topic-graph/topic-graph-dexie.ts:14-58`, database name `aios-topic-graph`, schema v2. Do not silently place TRS session data in this DB.
- Tests exist: `topic-graph-service.test.ts`, `topic-graph-quality.test.ts`, `topic-graph-golden.test.ts`, `topic-graph-perf.test.ts`, `topic-graph-views.test.tsx`, and `ResearchEnginePanel.test.tsx`. No TP/QGR/CM or TRS orchestrator tests were found.

## 3. PRE-SPEC status and boundaries

The three source documents describe three distinct functions:
- **Topic Profiler (TP):** what should be known — a pre-research and evolving topic space.
- **Question Grid Runner (QGR):** how to ask systematically — a persistent typed grid with dependencies and lifecycle.
- **Coverage Matrix (CM):** what the evidence currently supports — a multidimensional, inspectable measurement.

They compose one workflow, but are not three independent top-level products and not one monolithic service. The proposed hybrid (orchestrator + functional services) remains the recommended target.

The PRE-SPEC explicitly prohibits:
- claiming that an open topic is “fully researched”;
- treating a single numeric completeness score as ground truth;
- auto-resolving contradictions;
- silently writing final results into Wiki Brain;
- running expansion or spending beyond a user's approved mandate.

The earlier `TOPIC_PROFILER_REPOSITORY_AUDIT_RU.md` states that code was unavailable on 2026-12-17. That statement describes the earlier preparation environment only. This R0 report is the current code audit and supersedes its code-access limitation; the original file remains unchanged as historical provenance.

## 4. Integration decisions

| Existing subsystem | TRS integration | Boundary |
|---|---|---|
| Topic Graph | corpus-derived aspects/claims/evidence and graph projection | no replacement of TopicGraph's domain; no reuse of scalar completeness as CM |
| Research Engine | optional source/search execution adapter and citation/report patterns | TRS orchestrator owns session and question state |
| Stochastic Search | optional N-run execution channel for selected questions | no assumption of accepted-run state |
| Debates | explicit escalation for comparison/contradiction questions | never silently auto-resolve |
| Wiki Brain | internal-first search; save finalized results only by explicit action | no automatic Wiki writes |
| KGD/EK | CM gaps can be adapted to GapCandidate; EK enrichment returns evidence to CM | KGD is post-hoc; TRS is proactive |
| Project/Topic Graph | visualization/projection of the research graph | do not create another graph engine |

## 5. R0 outcome and next gates

- **R0 — completed.**
- **R1 — NO-GO for code until the PRE-SPEC is converted to an engineering specification.** First define typed entities/contracts, migration strategy, event names/payloads, service DI registration, UI route/menu placement, and test matrix.
- **R2 — NO-GO** until R1 skeleton passes persistence, lifecycle, provenance and replay invariants.
- **R3 — NO-GO** until R2 core works; add channels and bridges only after their contracts are tested.
- **R4 — mandatory pilot A/B/C/D** on four paired domains with external reference trees and blind assessment before choosing V2/V3.
- **R5+ — conditional**: adaptive regeneration, taxonomy anchors, graph projection and multi-model disagreement only after pilot evidence.

### Recommended implementation split

1. **TP:** define TopicProfileNode with origin (expected/external/corpus-derived), parent/child, evidence refs, confidence and cycle version. Existing TopicAspect may seed corpus-derived nodes through an adapter, not become canonical profile storage.
2. **QGR:** create persistent Question, QuestionDependency and Answer records with types, priority, status, wave, source channel, retry/budget and provenance. One question is an entity, not an ephemeral string.
3. **CM:** create a deterministic CoverageEvaluator over stored answers/evidence; retain knownUnknowns and explicit state explanations; adversarial LLM review is a separate optional pass.
4. **Orchestrator:** own session state, user checkpoints, budget, pause/resume/stop and bounded cycles; services remain independently callable and testable.
5. **Storage:** decide in engineering spec whether TRS gets a dedicated Dexie DB or adds versioned stores to the main DB. TopicGraph's separate DB is not an implicit TRS store.
