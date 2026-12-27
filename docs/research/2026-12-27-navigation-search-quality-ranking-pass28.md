# Navigation reorganization — Pass 28: Search Quality, Ranking and Deduplication

Date: 2026-12-27
Branch inspected: `main`
Scope: read-only source audit and architecture proposal. No runtime/UI changes.

## Executive result

Search quality is currently implemented by several domain-specific algorithms. They should remain specialized where appropriate, but a future federated search layer needs a common ranking policy and an evaluation suite.

The audit found:
- BM25 is deterministic lexical ranking, but raw scores are corpus-dependent.
- The current reranker is explicitly a heuristic stub, not a production cross-encoder; it blends differently scaled scores.
- Two Command Palette implementations use different matching/ranking strategies.
- Debate duplicate detection uses word Jaccard, synonym-normalized Jaccard and bigram overlap.
- SimilarityMonitor detects repeated arguments within a per-agent sliding window.
- Wiki's static BM25 cache invalidates based on article count, not content revision; same-count edits can leave the cache stale.

No automatic cross-domain deduplication layer was verified.

## Verified source findings

### 1. BM25 lexical ranking
File: `src/kernel/services/rag/bm25-service.ts`

- In-memory deterministic BM25 with k1=1.2 and b=0.75.
- Tokenization lowercases and splits on non-alphanumeric characters; tokens of length ≤2 are discarded.
- Score is based on term frequency, document frequency, document length and corpus size.
- Results are sorted by raw score and sliced to the requested limit.
- The service has no corpus-independent score normalization or cross-adapter calibration.

Implication: BM25 scores from two separately built corpora should not be directly compared as if they share one scale.

### 2. Reranker
File: `src/kernel/services/rag/reranker-service.ts`

- StubReranker computes query-token coverage and a chunk-length prior.
- It combines `0.7 * fusedScore + 0.3 * heuristic`.
- The comment itself notes fused scores are roughly 0..2 while heuristic scores are 0..1; the blend is not calibrated.
- ProviderReranker is marked PROVIDER-PENDING / BLOCKED-RUNTIME and falls back to the stub.
- The stub is not a cross-encoder and should not be presented as one.

Implication: use it as a deterministic heuristic stage only; measure its effect before treating the output as a calibrated relevance probability.

### 3. Command Palette implementations
Files:
- `src/components/CommandPalette.tsx`
- `src/components/Common/CommandPalette.tsx`

Main palette:
- Uses a custom subsequence fuzzy scorer over labels.
- Gives a large bonus to matching the first query character and a smaller bonus to consecutive characters.
- Adds a small text-length term; does not explicitly score exact stable IDs.
- Empty query shows recent paths or the first eight items.

Common palette:
- Uses case-insensitive substring match against label or ID.
- Returns the first 14 matching items in existing order.
- Does not rank by match quality.

Implication: same query can yield different ordering and coverage depending on which palette is active. The two implementations need parity tests before consolidation.

### 4. Debate duplicate detection
File: `src/kernel/services/debate-runtime/debate-duplicate-detection.ts`

- Normalizes text to lowercase and strips punctuation.
- Compares token-set Jaccard, synonym-normalized Jaccard and adjacent bigram Jaccard.
- Combined score: 0.5 word similarity + 0.3 synonym similarity + 0.2 bigram similarity.
- Default duplicate threshold is 0.6; match is returned only when score is strictly greater than threshold.
- Existing arguments already marked `duplicateOf` are skipped.
- This is scoped to debate arguments, not general document identity.

Potential limitation: synonym groups are manually curated; multiword synonym phrases and morphology are not handled as a general multilingual semantic model.

### 5. SimilarityMonitor
File: `src/kernel/services/debate-runtime/similarity-monitor.ts`

- Uses token-set Jaccard within a per-agent sliding window (default 3).
- Exact content hash equality guarantees redundancy.
- Default threshold 0.65; content shorter than 30 characters is ignored.
- State is in-memory and scoped to the monitor/session lifecycle.
- It detects repeated contributions, not duplicate persistent objects.

### 6. Wiki article search cache
File: `src/components/WikiPanel/wiki-search.ts`

- Uses BM25 over title, tags and body.
- Caches the index in module memory.
- Rebuild condition is `builtFor !== all.length`.
- A content edit that leaves article count unchanged does not trigger rebuild.
- One-character queries use a title-prefix fallback with a fixed score of 0.5.

Implication: this cache can return rankings from old content after same-count edits. It needs content revision/hash invalidation, consistent with Pass 27.

### 7. Existing tests
- Debate embedding pipeline tests cover retrieval round-trip, chunk cap, persistence and memory-only operation.
- Memory search tests cover metadata filters, namespace, tags and time range, not relevance ranking quality.
- The inspected BM25 and reranker paths did not expose dedicated evaluation tests in the searched tree.
- No common search-quality benchmark or cross-adapter ranking parity suite was verified.

This is an audit coverage statement, not proof that no tests exist in other uninspected locations.

## Target ranking policy

### Tier 0 — identity and exactness
1. Exact domain-qualified object reference / stable ID.
2. Exact title or canonical name.
3. Exact alias.
4. Prefix match on title/name.

These matches must outrank semantic-only similarity.

### Tier 1 — lexical relevance
5. Exact phrase in content.
6. Title token coverage and ordered proximity.
7. BM25 within the adapter's corpus.
8. Metadata match and source-specific filters.

### Tier 2 — semantic relevance
9. Semantic similarity within a compatible embedding space.
10. Optional domain-specific reranker score, only if its calibration and evaluation are known.

### Tie-breakers
- Freshness and indexed revision health.
- Current workspace/context, if relevant and transparent.
- Recency as a modest tie-breaker, never a substitute for relevance.
- Availability and permission filtering happen before ranking, not as ranking bonuses.

## Cross-adapter score fusion

Do not sort heterogeneous raw scores directly.

Recommended approach:
- Each adapter returns local rank, match class, match features and optional local score.
- Apply deterministic exact-match tiers globally.
- Within each tier, use rank fusion (e.g. reciprocal-rank fusion) or calibrated adapter-specific normalization.
- Preserve source adapter and explanation features.
- Never describe a score as probability unless calibrated against labeled relevance judgments.
- Deduplicate only repeated representations of the same stable object ref; preserve distinct objects even if their content is similar.

## Deduplication model

Three different concepts must remain distinct:

1. **Same object** — identical domain-qualified stable ref. Collapse duplicate adapter representations into one result while retaining all source paths.
2. **Exact duplicate content** — same normalized content hash, but possibly different object identities. Show as a duplicate candidate; do not merge.
3. **Similar content** — lexical or semantic similarity. Show “related” or “possible duplicate” with a reason and confidence band.

Candidate evidence may include:
- normalized content hash;
- canonical title/alias match;
- source identity and version;
- lexical overlap;
- semantic similarity within a compatible model space;
- provenance relation.

Never merge, overwrite, archive or delete automatically. A future merge must be domain-owned, previewable, reversible where possible and provenance-preserving.

## Search result explanation

Every result should be explainable with a compact reason:
- Exact ID match.
- Exact title match.
- Alias match.
- Phrase match.
- Keyword/BM25 match.
- Semantic match.
- Recent item / current context.
- Possible duplicate or related item.

Do not expose internal raw scores as if they were user-facing certainty. Provide a neutral match label or calibrated confidence band only where evaluation supports it.

## Evaluation plan

Build a versioned, deterministic benchmark set across all six workspaces.

Include:
- exact IDs, exact titles and aliases;
- prefix, typo and fuzzy queries;
- multilingual Russian/English queries;
- phrase and keyword queries;
- semantic paraphrases;
- ambiguous short queries;
- same-title distinct objects;
- exact duplicate content with distinct refs;
- near-duplicate content that must remain separate;
- stale/deleted records and partial adapters;
- permission-hidden records that must never appear.

Metrics:
- Recall@k and Precision@k;
- MRR and nDCG@k;
- exact-ID/title top-1 rate;
- duplicate false-positive and false-negative rates;
- stale/deleted result rate (target zero);
- latency by adapter and overall;
- coverage/partial-source reporting accuracy.

Keep golden expected results and ranking thresholds in fixtures. Run regression tests on every ranking-policy or tokenizer change.

## Recommended implementation order (proposal only)

1. Fix Wiki static cache invalidation using content generation/hash, not article count.
2. Add explicit exact-ID/title/alias match tiers to the shared search coordinator.
3. Keep adapter-local scoring isolated; add rank fusion rather than raw-score sorting.
4. Add result explanation metadata.
5. Define same-object vs duplicate-content vs similar-content contracts.
6. Wrap existing debate duplicate algorithms as domain-specific candidate generators; do not generalize their thresholds blindly.
7. Add benchmark fixtures and ranking regression tests before changing weights.
8. Measure the heuristic reranker against lexical baseline; keep provider cross-encoder optional.
9. Consolidate palette UI only after feature parity and keyboard/navigation tests.
10. Add user-visible candidate review only after a separate interaction design and explicit approval.

## Acceptance criteria

- Exact stable ref, exact title and exact alias outrank semantic-only matches.
- Heterogeneous raw scores are never compared without normalization or rank fusion.
- Same object representations collapse by stable ref; similar objects remain separate.
- Duplicate detection emits candidates, not destructive actions.
- Search results explain why they matched.
- Wiki cache invalidates on same-count content changes.
- Reranker is truthfully labeled as heuristic until a production model is wired and evaluated.
- Golden benchmark covers six workspaces and RU/EN queries.
- Relevance metrics and duplicate error rates are tracked.
- Stale/deleted records never appear as current.
- Permissions are enforced before ranking.
- No runtime/UI changes are made by this audit.

## Relationship to previous passes

- Pass 26 defines federated search and canonical SearchResult.
- Pass 27 defines index freshness, invalidation and rebuild safety.
- Pass 28 defines relevance, ranking, duplicate semantics and evaluation.
- Pass 25 status dimensions remain independent; freshness is a filter/quality signal, not a relevance substitute.
