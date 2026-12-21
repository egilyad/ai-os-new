# Topic Research System (TRS) — R1 Engineering Specification

**Status:** Engineering specification draft, ready for contract review  
**Date:** 2026-12-21  
**Branch:** `feat/component-registry-core`  
**Inputs:** `TOPIC_RESEARCH_SYSTEM_PRE_SPEC_RU.md`, `QUESTION_GRID_COVERAGE_RESEARCH_RU.md`, current R0 repository audit  
**Scope:** Component 6 of the Gemini component sequence. This document converts the PRE-SPEC into implementable contracts; it does not authorize a production rollout or live research calls.

## 1. Purpose and architectural decision

TRS organizes a research process around a topic. It consists of three separately testable domain services and one thin state-owning orchestrator:

1. **TopicProfiler (TP)** — builds and evolves a provenance-bearing research profile.
2. **QuestionGridRunner (QGR)** — creates and executes a typed question DAG, tracks lifecycle, waves and budgets.
3. **CoverageEvaluator (CM)** — deterministically derives an inspectable multidimensional coverage matrix from persisted profile, questions, answers and sources.
4. **ResearchSessionOrchestrator** — owns session transitions, checkpoints, cycle gates, pause/resume/stop and export coordination.

Topic Graph remains the knowledge/evidence substrate. Research Engine remains a reusable execution/search adapter. Neither becomes the owner of TRS session state. TRS does not replace KGD/EK: TRS organizes proactive research; KGD diagnoses a completed corpus; EK enriches verified gaps.

**Release target:** modular V2 as the first complete product, implemented in gates. R1 builds the minimal typed/persistent skeleton; R2 adds the bounded feedback cycle and full nine-dimension matrix; R3 adds optional channels and bridges. V3 adaptive regeneration, taxonomy anchors, graph projection and multi-model map disagreement are explicitly out of scope until pilot evidence supports them.

## 2. Non-negotiable invariants

- **I-1 Immutable evidence history:** answers, source references and coverage snapshots are append-only/versioned. Reopening a question creates a new answer revision; it does not overwrite prior evidence.
- **I-2 Provenance:** every profile node, question, answer, claim and source has origin/provenance sufficient to trace it to user input, model proposal, source evidence, prior answer or cycle.
- **I-3 Deterministic coverage:** CM recomputation is a pure deterministic operation over persisted records. It performs no LLM, embedding, search or network call.
- **I-4 Dependency safety:** a question is runnable only when every dependency is satisfied by an accepted terminal research result under the dependency policy. Missing dependencies, cycles, failed dependencies and merely queued/running dependencies never count as complete.
- **I-5 No scalar topic-completeness claim:** do not expose a single topic-completeness percentage, total coverage ratio, or “fully researched” verdict. Show per-dimension/per-node evidence and known unknowns.
- **I-6 No automatic contradiction resolution:** contradictory evidence remains visible; resolution requires a separately recorded manual decision or an explicit Debates result. The system never silently chooses a side.
- **I-7 Human gates:** profile approval, grid/budget approval and each cycle decision are explicit checkpoints. Profile expansion and budget increase always require approval.
- **I-8 Bounded execution:** per-session budgets, per-question limits, maximum cycle count, maximum profile depth and question caps are enforced before dispatch, not after spending.
- **I-9 Replay safety:** restart/retry cannot duplicate accepted answers, charge twice for a completed operation, or advance a wave before its persisted outcomes are reconciled.
- **I-10 Explicit Wiki write:** Wiki Brain is internal-first read/search where supported; writing finalized material to Wiki Brain is always a user-triggered action.

## 3. Domain contracts

### 3.1 Shared identity and provenance

All IDs are stable opaque strings. All timestamps are ISO-8601 UTC. All records include `schemaVersion`.

```ts
type TRSOriginKind =
  | 'user' | 'model_proposal' | 'external_source'
  | 'corpus_derived' | 'adversarial' | 'imported_prior_session';

interface TRSOrigin {
  kind: TRSOriginKind;
  sourceIds: readonly string[];
  evidenceIds: readonly string[];
  firstSeenCycle: number;
  createdBy?: string;
  rationale?: string;
}

interface TRSRecordMeta {
  id: string;
  sessionId: string;
  schemaVersion: 1;
  createdAt: string;
  updatedAt: string;
}
```

Origin is not a confidence score. A model proposal without independent support remains a proposal and cannot be relabelled as externally verified.

### 3.2 ResearchSession

Required fields:

- `id`, `topicTitle`, optional `topicDescription`;
- `granularity`: `overview | working | deep`;
- `status`: `created | profiling | profile_review | grid_generation | grid_review | running | paused | coverage_eval | cycle_gate | finalized | failed | stopped`;
- `cycleNumber`, `maxCycles` (hard maximum 3 in the first V2 release);
- `budget`: max model calls, max external fetches, max wall-clock duration, optional approved monetary ceiling, and consumed counters;
- `autonomyMode`: `manual | confirm | bounded_auto`;
- `profileVersion`, `gridVersion`, `lastCoverageSnapshotId`;
- `failureStage` and `failureReason` when failed; `predecessorSessionId` when a substantially changed topic starts a successor session.

A transition is persisted before its side effect starts. A failed transition records the stage and can be resumed only through an idempotent command.

### 3.3 TopicProfileNode

Fields:

- metadata + `parentId`, `label`, `description`;
- `kind`: `direction | subtopic | concept | open_problem | controversy | adjacent`;
- `origin: TRSOrigin`;
- `importance` in [0,1], `status: active | deprecated`;
- `depth` (root depth 1; maximum depth 3);
- `relatedNodeIds`, `version`, `deprecationReason`.

Profile constraints:

- Default depth is two levels; maximum three.
- Default width per parent is at most 12.
- Granularity target ranges: overview 6–10 top-level directions; working 10–16; deep 16–24. These are generation targets, not acceptance guarantees.
- Each generation pass is capped by the session novelty budget. Excess candidates remain queued for a later approved cycle.
- A candidate is not an active profile node until external/multi-signal evidence or the user-approved profile gate supports inclusion. Uncorroborated model proposals are visibly marked.
- Nodes are deprecated, not deleted. Merge retains all origin references and a merge record.
- TopicGraph `TopicAspect` can seed corpus-derived candidates through an adapter; it is not canonical TRS profile storage.

### 3.4 Question and dependency DAG

Canonical question types:

`definition | mechanism | inventory | comparison | limitation | open_problem | case_study | transfer | verification | evidence`.

A question contains:

- metadata, `profileNodeId`, `type`, `text`, `priority` [0,1];
- `dependsOn`: typed edges `answer_dependency | context_dependency`;
- `dedupGroupId?`, `preferredChannels[]`, `estimatedCalls`, `maxFetches`;
- `epistemicStatus`, `executionState`, `disposition`;
- `origin`, `version`, `answerRevisionIds[]`, `checkpointRequired`.

To resolve an ambiguity in the PRE-SPEC, the implementation separates the ten **epistemic research states** from operational execution and terminal dispositions:

**Epistemic state (exactly ten):**
`unresearched | answered_shallow | answered_unverified | verified_single | verified_multi | contradicted | outdated | partial | hypothesis_flagged | complete`.

**Execution state:**
`pending | queued | running | paused | failed | blocked | skipped`.

**Disposition (not a research-quality state):**
`none | not_found | out_of_scope | dismissed`.

Debates escalation is a linked escalation record, not a replacement epistemic state. Manual resolution is a separate decision record with actor, timestamp, rationale and selected evidence; it does not erase the contradiction history.

Allowed high-level epistemic transitions:

- `unresearched → answered_shallow | answered_unverified | hypothesis_flagged`;
- `answered_shallow → answered_unverified | researching` (reopen);
- `answered_unverified → verified_single | contradicted | partial | hypothesis_flagged`;
- `verified_single → verified_multi | outdated | contradicted | partial`;
- `verified_multi → complete | outdated | contradicted | partial`;
- `contradicted → verified_single | verified_multi` only after a recorded manual/Debates decision; otherwise it remains contradicted;
- `partial → researching` after child questions are created;
- `outdated → researching` after a new revision is queued;
- `hypothesis_flagged → answered_unverified | dismissed` only with an explicit review record;
- `complete` is terminal for that revision; reopening creates a new revision and preserves the completed one.

`complete` is permitted only for a question, within its declared criteria. Default minimum: at least two independent source-origin clusters, a recorded cross-check, no unresolved contradiction for the answer scope, and freshness policy satisfied. A policy may strengthen this rule but may not silently weaken it.

A `not_found` result is recorded as `disposition=not_found` after a bounded search attempt; it is a researched negative result, not an answered fact. It may satisfy a dependency only if that edge explicitly sets `acceptNotFound=true`. `out_of_scope` and `dismissed` never satisfy dependencies by default.

### 3.5 Dependency and wave rules

- DAG validation rejects duplicate IDs, blank IDs, self-edges, missing references, duplicate edges and cycles.
- A node enters the ready set only if its execution state is pending/queued, its own gate is satisfied, and **every incoming dependency is satisfied**.
- Default dependency satisfaction requires the prerequisite question to be `complete`. A dependency may explicitly accept `verified_multi` or `not_found`; this policy is stored on the edge and visible in the grid.
- A dependency whose prerequisite is blocked, failed, paused, skipped, contradicted, partial or merely queued/running blocks the dependent question and reports the exact reason.
- Wave construction is state-aware and recalculated after each persisted wave outcome. It must not mark every topologically ordered node as complete simply because it appeared in a previous wave.
- Within a ready wave, ordering is priority descending then stable ID ascending. Parallel execution is bounded by the session scheduler.
- A wave is complete only when every dispatched question has a persisted terminal outcome or an explicit retry/blocked decision. A crash during a wave reconciles existing operation IDs before dispatching anything again.

### 3.6 Answer and source evidence

`Answer` is immutable and revisioned. Required fields:

- `id`, `questionId`, `revision`, `channelId`, `text`;
- `claims[]` with claim text, support classification, and evidence references;
- `sourceRefIds[]`, `unknowns[]`, `confidenceBand: low | medium | high`;
- `createdAt`, `operationId`, `model/provider/prompt identifiers` when applicable;
- `usage` with calls/tokens/cost when available; unknown cost remains unknown.

`SourceRef` stores canonical URL, title, publication/access dates, source class, excerpt hash, origin/syndication cluster, trust metadata and provenance. A URL or citation alone does not establish independence or truth. Full page content is not copied into every answer record; use the existing bounded source/evidence storage pattern after the integration audit.

### 3.7 Coverage Matrix

The matrix has nine independent dimensions:

1. Topic
2. Question
3. Evidence
4. Source
5. Depth
6. Perspective
7. Temporal
8. Implementation
9. Uncertainty

Each matrix cell is addressable by `profileNodeId × dimension` and includes a qualitative state, supporting question/answer/source IDs, explanation and known unknowns. A snapshot records `sessionId`, `cycleNumber`, `profileVersion`, `gridVersion`, calculation version and timestamp.

Rules:

- CM is deterministic and replayable without model calls.
- It reports per-dimension states/counts and supporting records, never an aggregate topic-completeness percentage.
- `knownUnknowns` is mandatory in every snapshot and export, including an explicit empty list when none are recorded.
- `researchConfidence` is qualitative per direction (`low | medium | high`) and must include evidence/rationale; it is not inferred from the fraction of questions answered.
- Unknown publication dates remain unknown; they are not treated as fresh.
- Uncertainty coverage rewards transparent recording of unknowns and contradictions; a larger number of unknowns is not a failure score.
- Adversarial matrix review is a separate optional assessment record. It cannot overwrite deterministic CM cells.

### 3.8 Cycle and checkpoint records

A cycle consists of: approved profile → approved grid/budget → bounded question waves → coverage snapshot → cycle gate.

The gate offers only explicit actions: `stop | expand_profile | generate_questions | reopen_questions | send_verified_gap_to_ek`. Every action has a persisted decision, rationale and actor. Profile expansion and budget increases require approval regardless of autonomy mode. First V2 release caps at three cycles; no implicit infinite loop.

`SessionCycleDiff` stores added/deprecated profile nodes, added/reopened/closed questions, snapshot references, budget delta and stop reason. Snapshots and diffs are append-only.

## 4. Persistence and service boundaries

### 4.1 Storage decision

Use a **dedicated Dexie database** named `aios-topic-research`, separate from `aios-topic-graph` and Wiki Brain. This avoids silently coupling TRS session lifecycle to Topic Graph's independently versioned schema.

Initial stores (eight):

- `sessions`
- `profileNodes`
- `questions`
- `answers`
- `sourceRefs`
- `coverageSnapshots`
- `sessionCycleDiffs`
- `contradictionRefs`

Indexes must support `sessionId`, `parentId`, `profileNodeId`, `epistemicStatus`, `executionState`, `cycleNumber`, `questionId`, `canonicalUrl` and creation time where relevant. Exact compound indexes are finalized with migration tests before implementation. Schema upgrades must preserve prior records; no destructive migration.

### 4.2 Services

- `TopicProfiler`: candidate generation, external calibration adapter, profile validation, version/merge operations.
- `QuestionGridPlanner`: deterministic validation, dependency graph, state-aware wave planning and dedup-group references.
- `QuestionGridRunner`: channel dispatch, budget reservation, idempotent operation tracking, answer persistence and lifecycle transitions.
- `CoverageEvaluator`: pure deterministic matrix calculation and snapshot generation.
- `ResearchSessionOrchestrator`: session state machine, persistence-before-side-effect, checkpoints, cycle gate, pause/resume/stop and export coordination.

Pure planners/evaluators accept plain typed input and have no container, EventBus, Dexie, UI or provider dependency. Side-effect services receive explicit ports through constructor injection.

### 4.3 Integration ports

R1 must define ports, not hard-wire unverified adapters:

- `ResearchChannelPort`: execute a question through a named channel and return a normalized answer/evidence envelope.
- `ProfileCalibrationPort`: return external calibration references for a proposed profile node.
- `TopicGraphReadPort`: read topic aspects/claims/evidence for seeding; read-only.
- `WikiKnowledgeReadPort`: internal-first lookup, only after a stable read API is verified.
- `DebatesEscalationPort`: create an escalation record for a qualifying contradiction/comparison.
- `EnrichmentGapPort`: submit a verified CM gap as a KGD/EK candidate only after the target contract is confirmed.
- `WikiWritePort`: explicit user-confirmed finalization only; no automatic writes.

Missing adapters are represented as unavailable capabilities. They must not be simulated as successful empty results. R1 must not introduce provider credentials, paid API calls, direct browser storage access or live network behavior.

### 4.4 DI and EventBus

- Register TRS lazily through the existing DI phase-registration mechanism; do not instantiate Dexie or providers at module import time.
- Use the canonical typed EventBus registry; do not emit undocumented raw strings.
- Reserve an event registry group for TRS and define Zod payload schemas before emitting events.
- Event families: session lifecycle; profile built/extended/merged; grid generated; question state changed; wave started/completed; coverage recomputed; cycle gate reached/decision recorded; export completed.
- Event payloads contain IDs, versions and status deltas, not full answer text, credentials or source page bodies.
- Events are notifications, not the source of truth. Persist state before emitting the corresponding event.

## 5. UI and user control

TRS gets its own route, sidebar entry and panel. It must not replace Topic Graph, Research Engine, Wiki Brain, Assistant or the existing research cockpit.

V1-Lite screens:

1. Session setup and budget preview.
2. Topic profile tree with provenance and profile approval.
3. Question grid with types, priorities, dependency edges and grid/budget approval.
4. Wave monitor with question execution states, channel, retry and pause/stop.
5. Coverage matrix with per-dimension drill-down and known unknowns.
6. Cycle decision and immutable cycle history.
7. Session report/export preview.
8. Explicit Wiki save/export action.

A view may be deferred from the first skeleton, but the domain state and explicit checkpoints may not be omitted. The UI must never display “topic completeness 73%” or equivalent.

## 6. Export contract

Markdown export is a projection of persisted records, not an LLM-generated replacement for them. It contains:

- topic/session configuration and budget accounting;
- versioned profile with node origins;
- question grid with types, priorities, dependencies and statuses;
- answer revisions, claims, evidence and source provenance;
- nine-dimension coverage matrix;
- mandatory knownUnknowns and unresolved contradictions;
- cycle decisions, stop reason, model/provider/prompt versions and usage/cost uncertainty.

Export generation is deterministic for a fixed snapshot. Wiki Brain save is a separate explicit user action.

## 7. Test and acceptance matrix

### R1 skeleton gate — required before any provider/channel integration

- Contract tests: runtime schema validation, unknown enum rejection, stable IDs, origin required.
- DAG tests: missing dependency, self-edge, duplicate edge, duplicate ID, multi-node cycle, deterministic order.
- Critical regression: a dependent question remains blocked when its prerequisite is pending, queued, running, failed, paused, skipped, contradicted or partial; it becomes ready only when the edge policy is satisfied.
- Lifecycle tests: every allowed transition accepted; every forbidden transition rejected; completed revision immutable; reopen creates a new revision.
- Coverage tests: all nine dimensions represented; deterministic replay; no aggregate scalar; unknown dates remain unknown; every cell traceable to source records.
- Persistence tests: migration preserves data; crash/restart mid-wave is idempotent; operation IDs prevent duplicate dispatch.
- Orchestrator tests: profile/grid/cycle checkpoints block progression; budget reservation happens before dispatch; pause/stop works from every active state.
- Security tests: no credentials or full source content in events/logs; no network calls in pure services.
- UI tests: separate route; no replacement of existing Topic Graph/Research Engine routes; visible provenance, dependencies, blockers and known unknowns.

### R2 full V2 gate

- End-to-end scenarios S1 (deep technical topic), S4 (alternatives comparison) and S6 (competing explanations) pass with controlled adapters.
- All nine coverage dimensions and all ten epistemic states are reachable and inspectable.
- Coverage snapshot can be rebuilt from stored records without LLM/network.
- Contradictions remain unresolved until a recorded decision.
- Cycle progression is impossible without an explicit gate decision.
- Exports include provenance and knownUnknowns.
- The four-arm A/B/C/D pilot is run on four paired domains with external reference trees, blind review, randomized order, prompt/model/provider versions, budget and usage recorded. Pilot evidence is separate from automated tests; no self-evaluation of completeness.

## 8. Existing prototype audit and required corrections

Current branch contains a small prototype:

- `src/kernel/contracts/topic-research-system.ts`
- `src/kernel/services/topic-research/question-grid-planner.ts`
- `src/kernel/services/topic-research/coverage-matrix.ts`
- `src/kernel/services/topic-research/topic-research.test.ts`

It is **not an implementation of this specification**. Specifically:

1. `QuestionStatus` has six operational labels and does not represent the ten epistemic states.
2. `buildExecutionWaves()` topologically groups every node without checking its persisted execution/epistemic state. A dependency is treated as complete merely because it was placed in an earlier wave. This is the critical premature-launch defect.
3. `computeCoverageMatrix()` returns a single `coverageRatio` and only counts answered questions by dimension; it does not implement the nine evidence dimensions or traceable cells.
4. There is no TopicProfiler, QuestionGridRunner, persistent store, session orchestrator, checkpoint, budget reservation, answer/source provenance, cycle history or UI route.
5. The existing Topic Graph and Research Engine are adjacent subsystems, not substitutes for the missing TRS services.

**Disposition:** treat these files as an isolated prototype pending replacement/refactor under R1. Do not wire them into production DI, panels or provider execution until the R1 acceptance tests pass. Do not delete or overwrite unrelated Topic Graph/Research Engine behavior.

## 9. Implementation sequence and stop gates

| Gate | Deliverable | Exit condition |
|---|---|---|
| R1-A | Freeze domain contracts and transition tables | contracts reviewed; contradictory state semantics resolved |
| R1-B | Pure DAG planner and lifecycle engine | critical dependency regression tests pass |
| R1-C | Deterministic nine-dimension CM model | replay, provenance and no-scalar tests pass |
| R1-D | Dexie schema and repository ports | migration, persistence and crash/restart tests pass |
| R1-E | Thin orchestrator and typed events | checkpoint, budget and idempotency tests pass |
| R1-F | Minimal panel/route/export | user-control and provenance tests pass |
| R2 | Bounded cycle and complete V2 | S1/S4/S6 and pilot protocol ready |
| R3 | Optional channel and subsystem bridges | each adapter contract independently verified |

No gate may be marked complete by documentation alone. A code gate requires tests and CI evidence on the exact commit. No live provider or paid request is part of R1.
