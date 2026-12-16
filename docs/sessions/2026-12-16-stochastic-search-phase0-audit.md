# Stochastic Search — Phase 0 audit

## Existing project infrastructure

- Provider calls flow through `ILLMClientService` and provider adapters. The common chat API supports cancellation, temperature, and token limits; sampling parameter support was extended with `topP`. Providers expose usage and, where available, a system fingerprint. The application does not expose deterministic seed or provider schema-constrained output capabilities through the common interface.
- The project uses one Dexie database behind `getDexieDb()` with explicit versioned schemas. Stochastic search records and analysis artifacts are stored in this database, with indexes for research and run identifiers.
- Embeddings are provided through the existing configured embedding port. The analysis reports a clear setup error when it is unavailable rather than silently substituting synthetic vectors.
- Orama is already used for BM25 search in the memory worker. Search analysis combines that candidate-generation approach with cached provider embeddings and cosine similarity.
- Services are registered through the existing phase registration and lazy instance registries. Events use the typed event registry.
- Existing file export uses a Blob and download link. The new exporter prefers the browser save picker when available and falls back to the established download behavior.
- The repository already includes Zod, Dexie, and Orama. No queue, retry, Markdown parser, graph clustering, or JSON-repair package was found for this feature; the implementation uses bounded internal helpers and browser workers.

## Decisions

1. Use the existing Dexie database and current schema version for the unreleased feature tables, avoiding a second database and unnecessary schema churn.
2. Keep research runs separate from extracted findings and versioned analysis artifacts so raw provider output remains immutable and thresholds can be recalibrated.
3. Use a bounded in-browser scheduler with editable RPM/TPM limits and estimated cost/time before starting a run.
4. Preserve each provider answer with a SHA-256 hash and capture available usage and model fingerprint metadata.
5. Extract findings from prose segments with Zod validation, limited JSON repair, retries, and an explicitly marked heuristic fallback.
6. Keep deduplication explainable: combine exact/near-duplicate matching, BM25 candidates, embedding similarity, a negation guard, and an optional LLM judge; persist confidence and provenance.
7. Keep contradiction review human-addressable and retain status and evidence rather than presenting uncertain pairs as established contradictions.
8. Generate Markdown deterministically from stored run/analysis records, with stable finding anchors and links back to source runs; optional LLM synthesis is separately cached.

## Scope and known limits

The integration uses existing provider and embedding configuration, so it requires the project's API credentials and an enabled embedding provider for semantic analysis. Sampling seeds are not available through the shared provider interface. Large answers may be segmented into multiple extraction calls. The in-browser graph clustering implementation is a local-moving Louvain-style pass rather than a separate graphology dependency.
