# Memory Evidence Contract — OS-native design proposal

**Date:** 2026-12-27  
**Status:** design proposal; no code or Dexie schema migration implemented.  
**Grounding:** source-level review of the current SuperAgents OS memory contracts, types, repository and Dexie schema, plus the Hindsight, MemPalace and Cognee audits.

## 1. Existing foundation

SuperAgents OS already has a browser-local memory foundation:
- Dexie table `memories` is the durable source of truth for the current MemoryRepository.
- `MemoryEntry` already carries source, type, collection, timestamp, importance, agentId, roleId, chatId, requestId, sessionId, parentId, childrenIds, tags, relations, and embedding model/vector-space metadata.
- `MemoryRepository` supports deterministic IDs, upsert, batch writes, updates, deletes, cache, pruning and simple keyword search.
- `IMemoryEngine` exposes store/search/get/delete/update/prune/clear and optional advanced search.
- `SessionMemoryRecord` is a separate session-scoped scratchpad with objective, items, createdAt and updatedAt.
- Seven memory store categories exist: working, episodic, semantic, procedural, emotional, social and spatial.
- Dexie indexes currently include `id`, `content`, `metadata.source`, `metadata.type`, and `metadata.timestamp` for memories.

This means the new contract should extend the existing memory model, not introduce a second database or duplicate memory engine.

## 2. Gaps exposed by the external projects

The external audits point to a few concerns that are only partially represented in the current OS model:

1. **Source episode vs extracted memory:** a MemoryEntry stores content but does not guarantee a stable immutable source snapshot or a precise source span/message reference.
2. **Provenance chain:** `relations` can mark a derived relation, but there is no typed source-evidence record that proves which source fragment supports a claim.
3. **Temporal validity:** `metadata.timestamp` records an event time, but does not distinguish observed-at from valid-from/valid-until or the time a claim was superseded.
4. **Proposal vs canonical fact:** current memory entries do not have a universal review state for proposed, accepted, superseded, disputed or retracted facts.
5. **Agent boundaries:** `agentId` and `roleId` exist, but a first-class visibility scope and explicit cross-agent sharing policy are not guaranteed by the memory type.
6. **Derived index lifecycle:** deletion, re-embedding, and re-indexing should not accidentally destroy or rewrite the original source episode.

## 3. Proposed logical records

These are logical types, not a mandate for six new Dexie tables. First implementation should use additive metadata on existing records or a single sidecar table only if required by transactional/query needs.

### EpisodeRecord

Represents an immutable captured source event or source document.

| Field | Meaning |
|---|---|
| `episodeId` | Stable ID |
| `sourceKind` | chat, email, file, tool_output, web_page, task_report, etc. |
| `sourceRef` | Existing session/file/task/message reference where available |
| `capturedAt` | When OS captured it |
| `occurredAt` | Source event time, if known |
| `agentId` / `roleId` | Capturing identity |
| `scope` | private, agent, project, shared |
| `contentRef` | Local content/blob reference or existing record ID |
| `contentHash` | Integrity/deduplication hash |
| `redactionState` | none, partial, redacted |
| `retentionPolicy` | Policy key, not an implicit deletion timer |

An episode should not be silently overwritten by summarization. Corrections create a new revision or a linked replacement.

### EvidenceRef

Points to the exact part of an episode or external artifact supporting a claim.

Fields: `evidenceId`, `episodeId`, `sourceRef`, `locator` (message ID, line range, JSON pointer, timestamp range, or byte range), `quoteHash` (optional), `capturedAt`, `contentHash`.

Store only the minimum excerpt needed for review; do not duplicate large source files in every MemoryEntry.

### MemoryFact

A structured claim extracted from an episode.

Fields: `factId`, `claim`, `factType`, `evidenceIds[]`, `observedAt`, `validFrom?`, `validUntil?`, `confidence?`, `extractorAgentId`, `scope`, `status`, `supersedesFactId?`, `createdAt`, `updatedAt`.

Allowed statuses: `proposed`, `accepted`, `disputed`, `superseded`, `retracted`, `archived`.

A model's confidence is not evidence. An accepted fact must have at least one resolvable EvidenceRef or an explicit reason why it is an axiomatic/user-provided fact.

### MemoryProposal

A non-canonical suggested operation against an existing fact or knowledge document.

Fields: `proposalId`, `operation` (`add`, `update`, `supersede`, `retract`, `link`), `targetId?`, `proposedPayload`, `evidenceIds[]`, `taskId?`, `agentId`, `createdAt`, `status` (`new`, `review`, `accepted`, `rejected`).

The proposal must never mutate canonical content before review.

### MemoryReview

A durable decision record, linked to proposal and evidence.

Fields: `reviewId`, `proposalId`, `reviewer`, `verdict`, `criteria[]`, `summary`, `evidenceRefs[]`, `reviewedAt`.

Reuse the existing Agent Review semantics where appropriate; do not invent a second conflicting review lifecycle.

### MemoryIndexState

Tracks derived search representations separately from source records.

Fields: `recordId`, `indexKind` (`keyword`, `embedding`, `graph`, `summary`), `modelOrVersion`, `status` (`pending`, `ready`, `stale`, `failed`), `updatedAt`, `error?`.

Re-embedding should mark only the relevant index stale; it must not rewrite the episode or claim.

## 4. Scope and access rules

Recommended scope values:
- `private`: visible only to the originating agent/session context and explicit owner scope;
- `agent`: visible to the named agent identity;
- `project`: visible to agents explicitly assigned to the project;
- `shared`: visible through an explicit OS-level share policy.

Rules:
1. No automatic promotion from private/agent to shared.
2. Every cross-agent read must preserve the original author and source provenance.
3. Agent identity is not inferred from a display name alone; use stable agent IDs where available.
4. Unknown or unregistered agent IDs remain unknown; do not silently merge identities.
5. User-provided, tool-observed, model-inferred and externally sourced facts remain distinguishable.
6. An agent may propose a status or memory update, but applying it is a separate authorized operation.

## 5. Lifecycle and deletion semantics

Keep distinct operations:
- **Archive:** hide from routine recall while preserving source and history.
- **Retract:** mark a claim invalid while preserving the audit trail.
- **Supersede:** link a newer claim to an older claim; do not erase history.
- **Forget derived index:** remove embeddings/graph/search representation while preserving source.
- **Delete source:** remove the exact source episode and dependent derived records according to explicit policy.
- **Rebuild:** regenerate derived indexes from retained source episodes.

No automatic destructive deletion should be triggered by model output. A destructive operation must identify exact record IDs, show what will be removed, and require explicit confirmation.

## 6. Mapping to current OS structures

| Proposed concept | Current OS candidate | Change required |
|---|---|---|
| EpisodeRecord | ChatSession, ConversationSession, ExecutionTrace, MemoryEntry | Add stable source reference/hash; do not duplicate all transcripts |
| EvidenceRef | ExecutionTrace, task evidence URLs, source artifact references | Add typed locator contract |
| MemoryFact | MemoryEntry | Add optional evidence IDs, validity interval and claim status |
| MemoryProposal | Knowledge Inbox + Work Queue taskId | Add typed proposal operation and target reference |
| MemoryReview | Agent Review | Reuse criterion/verdict model; link review to proposal |
| MemoryIndexState | MemoryEntry.vectorData + worker/index state | Track stale/failed index version explicitly |
| Scope | agentId, roleId, sessionId, project references | Add explicit scope and sharing grants |

## 7. Proposed minimal implementation sequence

1. **Contract-only phase:** define TypeScript types and validators without changing Dexie schema.
2. **Read-only adapter phase:** map existing MemoryEntry and SessionMemoryRecord into the new logical views; identify missing provenance without inventing it.
3. **Proposal phase:** write proposed MemoryProposal records into Knowledge Inbox using existing taskId/evidence flow.
4. **Review phase:** link proposals to Agent Review; acceptance creates a new canonical MemoryEntry or Vault revision while retaining old versions.
5. **Index-state phase:** add explicit stale/ready/failed state for embeddings and graph projections.
6. **Migration only if justified:** additive Dexie version migration after a fixture-based compatibility test and backup/export path.

## 8. Non-goals

- No PostgreSQL, Redis, server, or mandatory external memory engine.
- No replacement of the existing MemoryRepository, Orama, Dexie or graph services.
- No automatic sharing between agents.
- No autonomous production code mutation.
- No silent summarization that destroys source episodes.
- No new Dexie migration until the read-only adapter proves a concrete need.

## 9. Acceptance criteria for a first prototype

- Every extracted claim can link to a source episode and exact locator, or is visibly marked as unsupported.
- A source episode remains unchanged when a summary/fact is edited.
- A proposed change cannot alter canonical memory until accepted.
- Private/agent/project/shared scope is enforced in query filters.
- Re-indexing can be repeated without duplicating source episodes.
- Deleting an embedding does not delete its source episode.
- Superseded/retracted facts remain inspectable in history.
- Existing memory APIs and old Dexie records continue to work without migration.
