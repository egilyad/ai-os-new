# Cross-domain object links, context handoff and provenance — pass 24

Date: 2026-12-27. Source audit and architecture proposal only; no runtime code changed.

## Goal

Make the six workspaces behave as one cognitive system. A user should be able to follow an agent, task, project, research run, artifact, document and knowledge item without losing context or confusing a derived result with verified knowledge.

## What already exists

| Existing mechanism | Current capability | Limitation to resolve |
|---|---|---|
| `ProvenanceLinker` | Typed refs, relations, BFS trail, JSON export/import | In-memory only; bounded to 5,000 links |
| Trust `ProvenanceService` | Dexie-backed nodes/edges, temporal validity, upstream trace | Separate node/edge vocabulary and API |
| `UnifiedProvenanceBridge` | Mirrors selected project/task/wiki/debate/goal events into durable provenance | Partial event coverage; in-memory ref→node cache |
| `ProjectGraphService` | Project-scoped entity graph, upsert, links, traversal, proposed/active/superseded node lifecycle | Project graph is another graph model, not the global provenance API |
| `SessionLinkRepository` | Durable chat/debate session links | Only session-to-session links |
| `RunProvenanceLinkService` | Connects run artifacts to source step inputs | Project-graph-specific path |
| Crystal Vault | Versioned claims with origin, agents/models, evidence, validation and contradictions | Lifecycle and approval semantics must be displayed separately |

## Important audit findings

1. **Three overlapping graph mechanisms exist.** Do not add a fourth. Define a canonical facade/read model over existing stores.
2. **Persistence is uneven.** The simple linker is in-memory. The durable provenance service stores nodes/edges in Dexie. The bridge's ref cache is in-memory and the repository has no lookup by stable external ref; restart-safe idempotency needs attention.
3. **Event coverage is partial.** Project/task/wiki/debate/goal events are mirrored by one bridge; debate verdict/crystal/memory/synthesis events by another collector. The inspected code does not yet establish a complete agent→task→run→artifact→research→document→knowledge chain.
4. **Two task models coexist.** `ProjectTask` and `AgemsTask` are not interchangeable. References must retain their domain discriminator.
5. **Artifacts have several owners.** Project files, project artifacts, build artifacts and run artifacts must link to their authoritative records rather than duplicate payloads.
6. **Crystal lifecycle is rich but needs careful interpretation.** Crystals track origin, contributors, evidence, validation debate, reviewers, human approval, confidence, version and content hash. The current `crystallize()` path does not enforce `humanApproved`; therefore a crystal status must not be displayed as proof of human approval.
7. **Relation vocabularies differ.** Direction and semantics must be normalized without losing the original relation/source.
8. **Trust signals are separate.** Evidence quality, validation verdict, human approval, provenance completeness, applicability and runtime readiness are not one confidence score.

## Canonical model

### Stable object reference

Every cross-domain link should identify an object by a domain-qualified stable reference. Never use a title as identity and never coerce ProjectTask and AGEMS task IDs into one untyped namespace.

Suggested object kinds: agent, project, goal, task, run, tool call, research, hypothesis, debate, decision, artifact, file, document, knowledge item, memory, crystal, provider and external source.

Each kind retains its existing authoritative repository. Provenance stores references and relationships, not duplicate domain payloads.

### Relationship direction

For `derived_from`, the edge points from the source/input to the derived/output. Tracing upstream from an output follows incoming edges.

Normalize common relations: contains, assigned_to, executed_by, produced, derived_from, evidenced_by, cites, supports, contradicts, validated_by, supersedes and references.

Preserve the original source relation, source event, source system and timestamps. Temporal links retain validFrom/validTo/observedAt.

## Context handoff

A handoff should be a small, immutable record containing:
- source and optional target object references;
- purpose and requested action;
- compact task-specific summary;
- relevant input/output references;
- constraints, assumptions and open questions;
- creator and timestamp;
- handoff status and provenance edge references.

Do not pass an indiscriminate full conversation dump. Preserve citations and stable IDs. The receiver should acknowledge missing or unresolved references. A handoff creates a new record; it does not mutate the source object.

### Core flows

- Research → Knowledge: candidate knowledge with source URLs, citations, run and agent refs.
- Knowledge → Cognitive Lab: selected claims/evidence to debate or synthesis, preserving crystal version.
- Workspace → Agents: task, project constraints and only relevant files.
- Agents → Engineering: run/tool events, outputs and errors, with secrets redacted.
- Engineering → Administration: provider/runtime issue and policy context, without secret values.
- Administration → Engineering: policy/approval decision linked to runtime enforcement.

## Knowledge maturity

Use explicit lifecycle stages: candidate → proposed → under review → validated → approved (when required) → active. Later states include superseded, refuted and expired.

These are not interchangeable:
- **Validated** means a specified validation procedure completed.
- **Approved** means an explicit human or policy approval was recorded.
- **Active** means the item is eligible for use within its applicability bounds.
- **Superseded** means a newer version replaces it; history remains.
- **Refuted** means evidence indicates it is false; retain the reason and counter-evidence.
- **Expired** means temporal/context validity ended, not that the claim was disproven.

Do not infer approval from confidence, a crystal badge, a debate verdict or successful artifact verification.

## Object inspector

A shared object inspector should show canonical title/type, owning workspace, lifecycle, version and update time. Its context view should expose creator, parent project/task/run, inputs, citations, outputs, evidence, counter-evidence and validation history.

Useful actions: open source, trace upstream, show downstream outputs, create handoff, compare versions and record contradiction/supersession where the domain supports it.

Warnings should be factual: missing source, unresolved object, stale evidence, absent validation, absent approval, conflicting claims or partial provenance.

## Reversible migration

1. Inventory provenance stores, relations, event emitters and stable refs.
2. Add a canonical ref resolver and relation map in read-only mode.
3. Add durable idempotent ref→node mapping and restart tests.
4. Expand event coverage only where event payloads provide stable IDs.
5. Add typed handoff records with bounded context summaries.
6. Build a read-only unified object inspector and trace view.
7. Consolidate duplicate writers only after parity tests; do not delete legacy stores in the first rollout.

## Acceptance criteria

- Every reference resolves to one authoritative object or an explicit unresolved state.
- Task models remain domain-qualified.
- Restart and repeated event delivery do not duplicate provenance nodes/edges.
- Edge direction is correct and source metadata is preserved.
- Upstream traces reach source objects; temporal queries honor validity windows.
- Handoffs are bounded and reference-based, not full-history dumps.
- Human approval is never inferred.
- Evidence, validation, approval, confidence and provenance completeness remain separate.
- UI tab closure never deletes domain objects or provenance.
- Missing sources remain traceable.
- Secrets and approval tokens never enter labels, summaries or handoffs.

## Decisions still open

1. Should the durable Trust ProvenanceService become the canonical write path, with project graph and legacy linker as adapters/read models?
2. Should Work Session handoffs be first-class persisted records, or start as immutable event-linked payloads?
3. Should active knowledge require human approval, or may policy-defined validation promote selected knowledge automatically?

The machine-readable manifest is `docs/research/2026-12-27-navigation-object-context-provenance-pass24.json`.
