# AI Graph Builder — P5 Sources (initial slice)

**Date:** 2026-12-20  
**Specification:** AI Graph Builder technical specification v1.1, sections 6.1 and 10  
**Branch:** feat/component-registry-core

## Repository audit

- No dedicated YouTube transcript or PDF parsing dependency/service was present in the repository.
- The existing Browser Use service supports read-only browser tasks through the configured local sidecar/gateway. Browser Harness itself is a handoff-only runtime and is not used as a fetch implementation.
- The LLM message contract already supports base64 inlineData; GeminiRequestBuilder and Gemini adapter preserve multimodal parts.
- The existing VLM tool service currently sends an image reference as text, so it is not suitable as the actual image ingestion path. P5 uses the existing Gemini multimodal adapter directly for file inputs.
- The current AttachmentService is a separate visual-evidence store and is not used as the graph's source ingestion pipeline.

## Implemented initial slice

- Added a Zod-validated GraphSourceInput contract and generateFromSource service operation.
- URL and YouTube sources use the injected Browser Use service to extract readable page content or available captions/transcript. YouTube ingestion fails explicitly when no transcript is available; it does not invent one.
- PDF and image sources are sent as Gemini inlineData, with strict MIME allowlists and a 20 MB input limit.
- Source-created graph nodes receive source-kind provenance and createdBy=ai; KnowledgeGraph stores sourceType and sourceRef.
- Added typed source-ingest started/completed/failed events.
- Injected the existing Browser Use service through phase114; no new browser runtime or parser dependency was added.
- Added source controls to the AI Graph Builder panel and tests for URL ingestion, PDF multimodal input and invalid source rejection.

## Boundaries / remaining P5 work

- URL and YouTube extraction requires a reachable Browser Use sidecar/gateway. The default local sidecar may not be running in every installation.
- PDF/image analysis requires a configured Gemini key and a model with multimodal support. It is not routed through arbitrary text-only providers.
- This first slice does not yet add source-level chunking for very large documents, transcript pagination, retry/repair of malformed graph JSON, or source citation spans per node.
- No OCR engine was added; image understanding relies on Gemini vision. This matches the v1 exclusion of a separate OCR engine.
- The panel currently creates a new graph from a source; attaching additional sources to an existing graph and source-library management remain follow-up work.


## P5 follow-up — Node-level provenance and panel coverage

- Extended the GraphNode metadata schema with an optional `sourceRef` (maximum 2,048 characters).
- Source-generated nodes now carry both `metadata.source` and `metadata.sourceRef`, in addition to graph-level `sourceType` and `sourceRef`.
- Added assertions for per-node URL and PDF provenance.
- Expanded panel tests to cover URL, YouTube, PDF and image selection and import payload construction.
- These tests are included through the existing Graph Builder service and panel entries in `test:stable`.

## Verification status

The code and documentation are committed to the feature branch. TypeScript and Vitest have not been run here; no passing test or CI status is claimed.
