# Navigation reorganization — Pass 27: Search Index Lifecycle, Freshness and Cross-Tab Consistency

Date: 2026-12-27
Branch inspected: `main`
Scope: read-only audit and architecture proposal. No runtime/UI changes.

## Executive result

The project has useful lifecycle primitives (Dexie persistence, event-driven updates, BroadcastChannel cross-tab state sync, and distributed locks), but the inspected search paths do not yet share a complete index-consistency protocol.

The clearest verified gaps are in Wiki Brain:
- ingestion explicitly refreshes the Wiki index and search adapter;
- the staged Wiki edit commit writes a page and emits an event, but does not explicitly refresh BM25 or embeddings;
- page/source deletion in the Wiki store does not invoke search-adapter cleanup;
- embedding records are persisted with model/dimension metadata, but the loader does not validate them against the currently selected embedding model/dimension;
- the existing cross-tab state protocol has no Wiki/search-index invalidation message.

The message index has a separate bounded persistence lifecycle and no verified cross-tab message-index invalidation in the inspected wiring.

These findings do not prove every search request is currently stale. They identify mutation paths where freshness is not guaranteed by the inspected contracts.

## Verified findings

### 1. Wiki BM25 lifecycle
Files:
- `src/kernel/services/wiki-brain/wiki-search-adapter.ts`
- `src/kernel/services/wiki-brain/store.dexie.ts`
- `src/kernel/services/wiki-brain/wiki-ingest.service.ts`

Observed:
- BM25 index is in-memory and lazily rebuilt when `bm25Dirty` is true.
- `upsertPages()` marks BM25 dirty.
- `removeBySlugs()` marks BM25 dirty and attempts to delete matching persisted embedding rows.
- `WikiIngestService.ingest()` bulk-writes pages, refreshes the Wiki overview index, then calls `searchAdapter.upsertPages(pages)`.
- `WikiDexieStore.putPage()`, `bulkPutPages()`, `deletePage()`, and `deleteSource()` directly mutate Dexie; the store has no search-adapter dependency or invalidation event contract.
- `deleteSource()` transactionally removes the source and affected pages, but does not notify the search adapter.

Implication:
- The BM25 lazy-rebuild strategy is sound only when every content mutation invalidates it.
- Current service-level pathways do not make that guarantee. Direct store mutations can leave a previously built in-memory BM25 index dirty flag unchanged.

### 2. Wiki embedding lifecycle
File: `src/kernel/services/wiki-brain/wiki-search-adapter.ts`

Observed:
- Embeddings are persisted in `wikiEmbeddings` with `pageId`, `model`, `dim`, vector and `createdAt`.
- Loading persisted vectors copies rows into an in-memory map, and records the first model/dimension values encountered.
- `ensureEmbeddingSpace()` reads the current embedder description, but there is no observed migration/re-embedding pass for rows created by a different model or dimension.
- Semantic search embeds pages missing from the map and then scores vectors with cosine similarity.
- Existing vectors for changed page content are not inherently recognized as stale by page content hash/version.
- `removeBySlugs()` removes persisted vectors only when called. The inspected store delete methods do not call it.
- `WikiEditService.commitStaged()` writes the edited page through `store.putPage()`, persists the staged edit state, and emits `WIKI_EDIT_COMMITTED`; it does not call `searchAdapter.upsertPages()`.
- The Wiki edit service registration injects the store, KV and event bus, but not the search adapter.

Implication:
- A changed page may retain an old vector if its ID remains the same and the vector is already loaded.
- Deleted pages can leave orphaned persisted vectors until explicit cleanup/rebuild.
- Model/dimension metadata is present but not yet demonstrated as an enforced compatibility boundary.

### 3. Wiki tests
File: `src/kernel/services/wiki-brain/wiki-search-adapter.test.ts`

Observed:
- Tests cover BM25 ranking without an embedder and semantic retrieval with an embedder.
- The inspected test file does not cover edit-after-index, delete-after-index, source deletion, stale vector model/dimension, or cross-tab invalidation.

This is a coverage gap in the inspected test suite, not proof that no other tests exist elsewhere.

### 4. Message index lifecycle
Files:
- `src/kernel/services/message-index-service.ts`
- `src/components/MessageSearchPanel.tsx`

Observed:
- Message index is event-fed from stream/send events.
- It loads from database KV key `message_index_v1`.
- Persistence is debounced by one second and uses a three-attempt KV/CAS loop.
- It caps retained messages at 1,000 and pending user messages at 500.
- It handles chat rewind by truncating the indexed tail and handles CLEAR_DATA by clearing the index.
- Search is performed over the instance's in-memory `messages` array.
- The inspected code does not demonstrate a cross-tab message-index invalidation/reload protocol.

Implication:
- The persistent KV record is shared by the browser profile, but an already initialized service instance in another tab is not guaranteed to refresh its in-memory search array when a different tab writes.
- Bounded retention must be visible in search coverage; “no results” must not imply that no older message exists.

### 5. Cross-tab infrastructure
Files:
- `src/kernel/services/cross-tab-state.ts`
- `src/kernel/contracts/cross-tab-state.ts`
- `src/kernel/services/cross-tab-lock-service.ts`

Observed:
- CrossTabStateSync uses BroadcastChannel with localStorage fallback, heartbeat, sync request/response and echo-loop protection.
- Current message types cover provider/circuit-breaker/rate-limit state, errors, debate updates, key updates, kernel state, chat session updates and settings updates.
- The contract explicitly describes the service as infrastructure-state synchronization, not mutual exclusion.
- DistributedLockService provides IndexedDB-backed locks with TTL, heartbeat and fencing tokens for operations requiring mutual exclusion.
- No search-index invalidation message is present in the inspected CrossTabStateMessage union.

Implication:
- Existing cross-tab infrastructure can inform a future index invalidation design, but search index events should not be mixed into provider-state payloads without a deliberate contract extension.
- Broadcast messages should carry object refs/version metadata, not full document bodies or secrets.
- Locks should be reserved for rebuild/compaction jobs that truly require single-writer behavior; ordinary index invalidation should remain lightweight.

## Risk register

| Risk | Evidence | Severity |
|---|---|---|
| BM25 not invalidated on all Wiki writes/deletes | Store mutation paths bypass adapter | High |
| Wiki embeddings stale after same-ID content edit | No content revision/hash check in vector record | High |
| Orphaned embeddings after source/page deletion | Cleanup exists only in adapter method | Medium |
| Model/dimension mismatch not enforced | Metadata stored but not validated on load | High |
| Message index stale across tabs | In-memory snapshot + no verified invalidation event | Medium |
| Search coverage overstated | Message index bounded to 1,000 | Medium |
| Rebuild races across tabs | No search-specific rebuild coordination observed | Medium |

## Target lifecycle contract

Every indexable object should expose a monotonic content revision or deterministic content hash and a domain-qualified stable reference.

A search adapter should support:
- `upsert(ref, revision, searchableProjection)`
- `remove(ref, revision)`
- `invalidate(scope, revision)`
- `getHealth()` returning source revision, indexed revision, lag, pending count and last error
- `rebuild(cursor?)` with resumable progress
- `query()` that can validate candidate refs against authoritative storage before display

The index record should include:
- stable object ref;
- source revision/content hash;
- index schema version;
- tokenizer/normalizer version;
- embedding model ID and dimensions where relevant;
- indexed timestamp;
- source deletion/tombstone state where needed.

## Proposed consistency model

### Authoritative write first
1. Domain service commits the authoritative object mutation.
2. The same domain transaction or a durable outbox/event record captures the index mutation.
3. The adapter processes the event idempotently.
4. It advances indexed revision only after successful index update.
5. Search exposes freshness/coverage state and validates returned refs before opening.

Do not make the index the source of truth. If an index update fails, the domain write should remain committed and the index should show lag/error, with retry available.

### Deletion and tombstones
- Delete events must be durable and versioned; a missing object cannot be rediscovered by an old index snapshot.
- Remove the searchable projection and embedding vector; preserve only a minimal tombstone/version long enough to prevent stale replay.
- Rebuild must respect tombstones and must not resurrect deleted records.
- Deleting a source should invalidate all dependent pages and all associated vectors in one coordinated domain operation.

### Embedding compatibility
- A vector is usable only when its object content revision/hash, embedding model ID and dimensions match the current record and active embedding configuration.
- Model changes create a new embedding generation; do not mix incompatible vector spaces.
- Failed embedding generation must leave lexical search usable and mark semantic coverage partial.
- Orphan cleanup should be a safe, repeatable maintenance operation.

### Cross-tab invalidation
- Broadcast only `domain`, `objectRef`, `revision`, `operation` and a small event ID.
- On receipt, another tab marks its local cache/index dirty and reloads from IndexedDB or authoritative service.
- BroadcastChannel is a notification path, not the durable event log; tabs must reconcile from persisted state after startup or missed messages.
- Include an echo-loop guard and monotonic revision check.
- LocalStorage fallback should be bounded and schema-validated.
- Never broadcast content bodies, credentials or embedding vectors.

### Rebuild and concurrency
- Rebuilds must be idempotent, resumable and observable.
- Use a distributed lock only for exclusive rebuild/compaction phases, with TTL and fencing-token validation.
- Normal incremental updates should continue or queue safely during rebuild; a rebuild must not overwrite newer revisions.
- On startup, compare source and indexed generations, then repair only missing/outdated entries rather than blocking application boot.

## Recommended Wiki-specific repair sequence (proposal only)

1. Define a domain-owned Wiki mutation event/outbox for page upsert/delete and source cascade delete.
2. Ensure all mutation routes (ingest, staged edit, direct update, source delete, page delete, vault import/reconciliation) feed the same invalidation path.
3. Make BM25 dirty state respond to every committed mutation, including deletions.
4. Store vector metadata with page content hash/revision, model ID, dimensions and embedding generation.
5. Reject stale vectors and re-embed only changed/missing pages.
6. Add orphan-vector cleanup and a full consistency check.
7. Add tests for edit, delete, source cascade, model change, failed embed, restart and duplicate/out-of-order events.
8. Add cross-tab invalidation for Wiki index revisions, with startup reconciliation from Dexie.

## Recommended MessageIndex sequence (proposal only)

1. Keep the current bounded retention policy explicit in UI and search result metadata.
2. Add a monotonic index generation/revision to persisted state.
3. On writes, update durable KV and emit a small cross-tab invalidation notification.
4. Other tabs reload the persisted snapshot when generation advances.
5. Resolve message/session references against authoritative chat storage before navigation.
6. Test concurrent writes, CAS contention, rewind, clear-data, reload and tab-open-after-write.
7. Consider pagination or a larger configurable retention policy only after measuring storage and query performance.

## Acceptance criteria

- Every domain mutation path has a documented index invalidation/update contract.
- Every index can report source revision vs indexed revision.
- Search results cannot surface deleted or superseded content as current.
- Same-ID content edits cannot reuse stale embeddings.
- Embedding model/dimension changes are detected and handled explicitly.
- Failed embedding generation never disables lexical search.
- Deletions and source cascades remove associated search projections/vectors.
- Cross-tab messages carry refs/revisions only; durable reconciliation comes from IndexedDB.
- A tab that missed broadcasts catches up on focus/startup.
- Rebuilds are resumable, idempotent and safe against concurrent writes.
- Bounded index coverage is disclosed to users.
- No domain data or UI changes are made by this audit.

## Next pass recommendation

Pass 28 — **search quality, ranking and deduplication**: inspect exact-ID/title precedence, BM25 normalization across adapters, semantic-vs-lexical fusion, stale/duplicate candidate handling, result explanations and ranking tests.
