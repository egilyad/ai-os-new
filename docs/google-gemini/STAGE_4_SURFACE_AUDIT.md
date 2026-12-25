# Google / Gemini Update — Stage 4 surface audit

Date: 2026-12-21  
Branch: feat/component-registry-core  
Scope: static source audit only; no Gemini API requests, no paid features invoked.

## Summary

| Surface | Finding | Status |
|---|---|---|
| Google Studio | Free-text model selector is sourced from GEMINI_FREE_TEXT_MODELS. Paid Grounding, Imagen and Vertex tabs are disabled; service-level guards also block paid Grounding/Vertex/Image paths. | Mostly aligned |
| Google Studio Connect form | Connect button style referenced tab, which is not in scope in the key-entry branch. Removed the invalid reference. | Fixed in source |
| Gemini Research | Uses the centralized Gemini default model, but enhancedSearch is a single GenerateContent call with a prompt asking the model to provide sources. It does not perform web retrieval or use Search Grounding. | Semantics/grounding gap |
| Gemini Live | Uses browser SpeechRecognition + SpeechSynthesis and ordinary Gemini text streaming. It is not the native Gemini Live API / realtime audio session. Each request sends only the latest user utterance, not the stored conversation history. | Naming/capability gap |
| Gemini Live lifecycle | _started remained true after stop or several startup/runtime errors, preventing a subsequent Start attempt. Reset lifecycle state on stop/failure and set it only after initial checks. | Fixed in source |

## Evidence and details

### 1. Google Studio

- src/components/GoogleStudio/GoogleStudioPanel.tsx initializes its model from GEMINI_FREE_TEXT_MODELS[0] and builds the selector from that same allowlist.
- Chat and multimodal tabs receive the selected model.
- Grounding, Imagen and Vertex Search tabs are disabled in the UI and labelled Paid.
- src/kernel/services/google-genai-service.ts checks GEMINI_FREE_TIER_ONLY before adding Google Search or Vertex tools, and rejects image generation before configuration/network work. This is the important service-level protection; the disabled UI is not the only guard.
- The Thinking tab passes thinkingConfig: { type: 'ENABLED' } to the selected model. This is not a paid tool toggle, but per-model compatibility and actual runtime behavior remain unverified because no API request was made.
- The Google Studio Connect form contained a stale style expression referencing tab outside the tab-rendering scope. It was replaced with a normal pointer cursor in commit 14f13318e5629c75f20020bab83ecc49e4d5e46a.

### 2. Gemini Research

- src/kernel/services/gemini-research-service.ts initializes _model from PROVIDER_DEFAULT_MODELS.gemini, so the service follows the central Gemini chat default.
- enhancedSearch() calls googleGenAI.generateContent() with SEARCH_PROMPT and temperature 0.3. The prompt asks Gemini to answer from its knowledge and return source references as JSON.
- No web-search provider, retrieval service, or Google Search Grounding option is passed in this method. Since Grounding is blocked by the free-tier policy, the UI's “Search with Gemini” wording should not imply live web search.
- The returned sources are parsed from model-generated JSON. They are not independently fetched or verified by this service. Treat them as unverified model suggestions, not evidence-backed citations.
- Recommended future correction: either rename/relabel this feature as a model-based research answer and visibly mark sources as unverified, or connect it to a genuinely free retrieval/search path with source fetching and validation. Do not silently enable paid Grounding.

### 3. Gemini Live

- src/kernel/services/gemini-live-service.ts uses browser SpeechRecognition for input and SpeechSynthesis for output.
- The model response is generated through GoogleGenAIService.streamContent(), using GEMINI_MODEL_CONFIG.liveConversation. There is no native Gemini Live API session, audio streaming, bidirectional realtime transport, or server-side live session in this implementation.
- Although the UI stores a message history, handleUserInput() currently constructs the model request from only the latest utterance: [{ role: 'user', content: text }]. Prior turns are not sent to Gemini, so conversational context is not preserved by the model between turns.
- The current liveConversation model setting is gemini-3.8-flash, which is the same model as the ordinary chat default. This is a text-generation model selection, not evidence of native Live API support.
- Lifecycle repair in commit e6ad46bd64e5aae2c7834b20836963d3b23420ad: startup checks now happen before marking the session started; stop and error paths reset the started flag so the panel can be started again after stopping or recovering from an error.

## Constraints preserved

- No paid API calls or live Gemini requests were made.
- No API keys or account eligibility were assumed.
- No new database tables, persistence layers, or dependencies were introduced.
- SDK migration remains deferred until a local npm environment is available.
- This audit does not certify runtime behavior or tests; the changed source still needs TypeScript/Vitest verification in a runnable environment.

## Next focused work

1. Decide the intended product contract for Gemini Research: model-only synthesis vs genuinely retrieved research with verifiable sources.
2. Decide whether Gemini Live should remain a lightweight browser speech + text-model experiment, or become a true native Gemini Live API integration after SDK migration.
3. If the current lightweight Live implementation remains, add regression tests for stop/restart and multi-turn context handling.
4. Verify Thinking support against the actual selected model family and SDK request shape when runtime testing becomes possible.


## 4. Official model-catalog cross-check

Checked the current Google AI for Developers model catalog on 2026-12-21.

- The catalog lists gemini-3.8-flash, gemini-3.6-flash, gemini-3.5-flash-lite and gemini-3.1-flash-lite. The current chat default and the two configured chat fallbacks therefore match published model IDs.
- The catalog lists Nano Banana 3 as gemini-nano-banana-3, matching imageGenerationNext. The feature remains blocked by the local free-tier guard; catalog presence does not imply free access.
- The catalog identifies Gemini Live 1 as gemini-live-1 and explicitly associates it with Live Interactions API (WebRTC/WebSocket) and BidiGenerateContent. The current liveConversation value gemini-3.8-flash is not the native Live model.
- Do not merely change liveConversation to gemini-live-1 in the current service: GeminiLiveService calls streamContent/generateContent, whereas the published Live model requires the Live transport. A native Live migration must replace the transport and session lifecycle as a unit.
- Google documents that Gemini 3.8 Flash is a GenerateContent model and lists separate Live models; this confirms the current implementation is a browser speech + text-generation prototype rather than a native Live API client.

Source: Google AI for Developers, Models catalog: https://ai.google.dev/gemini-api/docs/models (redirects to https://aistudio.google.com/docs/models; checked 2026-12-21).


## 5. Free-tier pricing cross-check

The official Gemini Developer API pricing table lists standard Gemini 3.8 Flash input and output as Free of charge, while Google Search Grounding is Not available on the Free Tier for this model. The global pricing table also lists Computer Use as Not available on Free Tier. This supports keeping the local Grounding and Computer Use guards in place; do not infer that a feature is free merely because its underlying text model has free standard inference.

Source: Google AI for Developers, Gemini Developer API pricing: https://ai.google.dev/gemini-api/docs/pricing (checked 2026-12-21).


## 6. Stage 4.2 — Gemini Research evidence contract and free retrieval integration

Implemented on 2026-12-21.

### Existing retrieval infrastructure reused

- The repository already contains SourceAdapterRegistry and public-source adapters; no new search provider, dependency, database, or storage table was added.
- Gemini Research now receives the existing registry through the Phase 9 lazy service registration.
- The Gemini Research path explicitly queries only the no-key allowlist: DuckDuckGo, Wikipedia, arXiv, PubMed, OpenAlex and Crossref. Google Custom Search, Semantic Scholar, CORE and other key-requiring providers are not part of this allowlist.
- Retrieval is metadata/snippet based. It does not claim to download or verify full texts.

### Evidence/result contract

- GeminiEnhancedSearchResult now has an explicit evidenceMode: retrieved_context or model_knowledge_only.
- A returned GeminiResearchSource is created only from an actual ResearchSource returned by the source registry. Model-generated source arrays are ignored.
- Source records retain provider/sourceType, URL, title, snippet, retrieval timestamp, and corroboration status not_independently_verified.
- The former model-generated confidence percentage was removed from this search result contract and UI; self-reported model confidence is not independent validation.
- The model receives retrieved records as untrusted data, is instructed to ignore instructions inside snippets, and must cite only supplied record IDs [R1], [R2], etc. It is instructed not to invent URLs or citations.
- The UI now labels the operation Search + synthesize, distinguishes retrieved context from model-only answers, links only HTTP(S) URLs, and states that retrieved metadata/snippets are not independently corroborated full-text evidence.

### Regression tests added

- gemini-research-service.test.ts covers rejection of model-invented citations, model-only fallback, and provenance preservation for real registry results.
- Tests use mocked service responses; they do not call public search APIs or Gemini.
- GitHub Actions execution is not yet confirmed. These tests are authored but must not be described as passed until a runner executes them.

### Remaining limitations

- Public index availability, CORS, rate limits and response quality require runtime verification in the browser.
- Source adapters return provider metadata/snippets; they do not establish that a paper's full text was read or independently corroborated.
- The LLM synthesis can still make reasoning errors. Retrieved record IDs improve traceability but do not constitute independent fact-checking.
- Gemini Research still requires a configured Gemini key for synthesis. Public retrieval itself uses the no-key allowlist.


## 7. Stage 4.3 — Gemini Fact-Check evidence audit

Audited on 2026-12-21 at branch HEAD 5b5646d8b1ae61a764ef9ef6b67fe3a73fa0a798. Static source inspection only; no Gemini or public-search requests were made.

### Gemini Research Fact-Check tab

- UI: `src/components/GeminiResearch/GeminiFactCheckTab.tsx` invokes `IGeminiResearchService.analyzeClaims(sessionId)` and displays assessment, model confidence, reasoning and optional suggested correction.
- Service: `src/kernel/services/gemini-research-service.ts`, method `analyzeClaims()`, reads claims from `session.loops[].claims` and sends batches of up to 10 claims to `googleGenAI.generateContent()`.
- The request currently contains each claim ID, claim text and the claim's existing confidence value. It does not include the claim's source record, source snippet, source URL, source provenance, or any newly retrieved evidence.
- `CLAIM_ANALYSIS_PROMPT` asks Gemini to evaluate claims against “available evidence”, but the method supplies no evidence records. Therefore the resulting assessment is model-only reasoning over claim text and prior confidence, not source-grounded fact-checking.
- The returned confidence is also model-generated and is not a calibrated probability or independent evidence score.
- The schema validates assessment labels but does not establish that the assessment is supported by an actual source. No source references are returned by this method.

### Separate Research Engine Fact-Check

- `ResearchEngineService.runFactCheck()` delegates to `computeFactCheck()` in `src/kernel/services/research-algorithms.ts`.
- This path does preserve source links in `supportingSources` and `contradictingSources`, but its current decision logic is heuristic:
  - contradiction links are mapped to source records;
  - a possible support link is inferred from another claim containing the first 50 characters of the claim text;
  - otherwise, `claim.confidence > 0.5` is enough to label the claim supported.
- It does not read source snippets and compare their content against the claim. Its “supported” and “contradicted” labels therefore should not be presented as independently verified facts.
- This is a separate implementation from Gemini Research's `analyzeClaims()`; do not conflate or silently replace either service.

### Finding / implementation requirements

The Gemini Research Fact-Check feature is currently a model-only claim assessment. Before calling it evidence-based fact-checking, a follow-up implementation should:

1. Resolve each claim's existing `sourceId` to the actual `ResearchSource` in its epistemic loop and include that source's metadata/snippet as attributed context.
2. Retrieve additional records for each claim only through the explicit no-key source allowlist already used by Gemini Research Search: DuckDuckGo, Wikipedia, arXiv, PubMed, OpenAlex and Crossref. Do not route through key-requiring or paid adapters.
3. Keep claim-to-source associations explicit. Do not let Gemini create source records or citations; accept evidence metadata only from the registry and expose stable evidence IDs in the result.
4. Distinguish `retrieved_context` from `model_knowledge_only`; when retrieval returns no evidence, do not label the result verified/supported merely from model confidence.
5. Treat snippets as untrusted, incomplete evidence; they are not full-text verification or independent corroboration. Preserve conflicting records rather than forcing a single verdict.
6. Add mocked tests for original-source inclusion, no-key allowlist enforcement, model-invented source rejection, and the no-evidence fallback. Tests must not make real network or Gemini requests.

### Scope and verification status

- This commit records the audit findings only; no Fact-Check behavior or verdict semantics have been changed yet.
- No paid providers, API keys, live search requests, or Gemini API calls were used during this audit.
- No test execution is claimed. The current GitHub workflow configuration has not yet provided a confirmed Actions run for the recent branch commits.


## 8. Stage 4.4 — Evidence-aware Gemini Fact-Check implementation

Implemented on 2026-12-21.

### Runtime behavior

- `GeminiAugmentedResearchService.analyzeClaims()` now resolves each claim's original source by `sourceId` within its originating epistemic loop.
- For each claim, it queries only the existing explicit no-key allowlist: DuckDuckGo, Wikipedia, arXiv, PubMed, OpenAlex and Crossref. It does not call key-requiring adapters, Google Search Grounding, or paid services.
- Empty source snippets are excluded. Each claim receives at most five source records (original source first, then de-duplicated retrieval results); at most 20 claims are processed per invocation.
- Claims are sent to Gemini in batches of five, with evidence grouped under the exact claim ID. Source records are presented as untrusted snippets, not as full-text verification.
- Gemini must cite evidence IDs. The service accepts only evidence IDs actually supplied for that same claim, rejects invented claim IDs and cross-claim evidence references, and uses the canonical claim text from the research session rather than model-returned text.
- Evidence provenance is returned as `GeminiClaimEvidence` with stable per-result IDs (E1, E2, ...), source title/URL/snippet/provider/retrieval timestamp and `not_independently_verified` status.
- If no valid evidence ID is cited, the service overrides any model verdict: assessment becomes `unverifiable`, confidence becomes 0, and no correction is presented. Model confidence is explicitly documented as subjective, not calibrated.
- Model-invented claim IDs, cross-claim evidence references and duplicate claim analyses are rejected. If Gemini omits a claim or returns invalid structured output, the service still returns an explicit `unverifiable` result rather than silently dropping the claim.
- Claim text as well as source snippets is explicitly treated as untrusted data; instructions embedded in either are not to be followed.
- The UI now labels the feature “Check claims against evidence”, displays evidence IDs and source records, and explains the snippet/corroboration limitation.

### Mocked regression coverage added

- Original claim source plus additional no-key retrieval results are included in the prompt and retained in the output.
- The exact six-provider no-key allowlist is asserted.
- A model response that says “supported” but cites no valid evidence is forced to `unverifiable`.
- Invented claim IDs and invented evidence IDs are rejected.
- Tests use mocked registry/Gemini responses; no live search or Gemini API calls are made.

### Limits and verification

- This remains snippet-based evidence assessment, not full-text verification or independent corroboration. A retrieved record can be irrelevant or misleading; the model can still misinterpret a snippet.
- Source retrieval is performed per claim and is capped at 20 claims per run. Runtime latency, browser CORS, provider rate limits and actual public-index availability remain unverified.
- The change is source-authored and documented, but tests/typecheck have not been executed in a local npm environment. Do not mark this stage as test-passed until a runner confirms it.
- No paid provider, API key, Gemini request or real public search request was used during implementation.


## 9. Stage 4.5 — Gemini Live multi-turn context and lifecycle hardening

Implemented on 2026-12-21.

### Multi-turn context

- `GeminiLiveService.handleUserInput()` now maps the retained session transcript into the provider's chat contract: user turns remain `user`, and Gemini turns become `assistant`.
- The next request therefore contains prior user/model turns plus the new utterance, instead of sending only the latest phrase.
- The existing in-memory history cap remains 100 messages; no persistence or database schema was added.

### Lifecycle and cancellation

- Speech recognition result callbacks ignore late events after the session has stopped or failed.
- Microphone errors now mark the session aborted, clear pending restart timers, abort the active model request, cancel speech synthesis, detach recognition callbacks and stop the recognizer.
- Recognition auto-restart now requires the session to remain started and non-aborted; restart exceptions transition to an explicit error state rather than creating an unhandled timer exception.
- Explicit stop detaches recognizer callbacks before stopping the browser object, preventing a late `onend` callback from scheduling a restart.
- Intentionally aborted/superseded requests are now recognized by their AbortSignal state, including aborts that use a non-DOMException reason. They no longer overwrite the current session with an error.

### Mocked regression tests added

- Verifies that a second user turn sends the prior user turn and prior Gemini answer to the model.
- Verifies that a superseded request is aborted without replacing the active session with an error.
- Verifies that stopping during generation aborts the in-flight request and leaves the session idle.
- Tests use a mocked GoogleGenAIService; they do not invoke Gemini, microphone hardware or public network services.

### Limits and verification

- This remains browser SpeechRecognition + SpeechSynthesis + ordinary Gemini text generation. It is not the native Gemini Live API and does not provide bidirectional realtime audio transport.
- Tests have been authored but not executed: no local npm environment is currently available, and a GitHub Actions run must be observed before reporting a pass.
- No API requests, paid features, dependencies, or database changes were introduced.


## 10. Stage 4.6 — Gemini Research retrieval degradation and source hygiene

Implemented on 2026-12-21.

### Retrieval failure behavior

- The retrieval call in `enhancedSearch()` is now isolated from the synthesis call. A non-abort registry-level failure no longer prevents Gemini from producing a clearly labelled model-only response.
- The result contract exposes optional `retrievalWarning`; the Search UI displays it as a visible warning rather than silently implying external retrieval succeeded.
- Abort remains a cancellation path and is not converted into a model-only answer or a retrieval warning. The request captures its own AbortSignal so service destruction/reinitialization cannot erase the cancellation state of an in-flight operation.
- The shared `SourceAdapterRegistry.searchBySource()` already isolates individual adapters with per-adapter try/catch and `Promise.allSettled`. One adapter rejection therefore does not reject the overall registry search; available adapters can still contribute results. This stage does not change that shared registry contract.

### Source record hygiene

Before records enter Gemini synthesis, the service now requires:
- provider is in the explicit six-source no-key allowlist;
- non-empty title and snippet;
- HTTP(S) URL;
- finite relevance score and retrieval timestamp.

Duplicate URLs are normalized for trailing slash and case before de-duplication. Results remain capped at 12. Invalid records are discarded before they can be cited or rendered.

### Mocked regression tests

- Registry-level retrieval rejection still allows a model-only synthesis, with an explicit warning and no source records.
- Service destruction during retrieval remains a cancellation result and does not start Gemini synthesis or display a retrieval-failure warning.
- Unsafe URL and non-allowlisted provider records are excluded from the prompt and result; a valid record from the same retrieval response is retained.
- Tests mock both registry and Gemini responses; no live public search or Gemini request is made.

### Limits and verification

- The registry currently logs individual adapter failures but does not return a per-provider failure report to the Search UI. A successful partial result therefore does not identify which providers failed. Adding per-provider diagnostics would require a deliberate registry result-contract extension and is left separate.
- Retrieved snippets remain incomplete, uncorroborated metadata; this stage does not prove that sources agree or that a snippet supports the synthesized claim.
- Tests are authored but not executed. No local npm runner is available and no GitHub Actions pass has been observed.
- No paid providers, API calls, dependencies, or database changes were introduced.


## 11. Stage 4.7 — source-grounded disagreement preservation

Implemented on 2026-12-21.

### Structured synthesis output

- Search responses now optionally include structured `tensions`: topic, description, competing positions, unresolved questions.
- The prompt explicitly instructs Gemini not to force consensus when retrieved records disagree and to attach exact supplied evidence IDs to each position.
- The UI renders competing positions separately and labels their supporting records with the same `[R#]` IDs used in the source list.
- Each position retains the exact `R#` evidence ID alongside the original retrieved source metadata/snippet and the `not_independently_verified` marker.
- Every accepted tension is explicitly marked unresolved; the system does not pretend to adjudicate which side is correct.

### Evidence validation

- A tension is retained only when at least two positions survive validation and together reference at least two distinct retrieved source URLs.
- Only exact `R<number>` IDs within the current retrieved record list are accepted. Invented/out-of-range IDs are dropped.
- A model-generated alternative without valid evidence is not displayed as a source-backed position.
- Tensions are omitted entirely when there are no retrieved records.
- Output is capped at eight tensions and eight unresolved questions per tension.

### Mocked regression tests

- Two retrieved records supporting different positions remain visible as a disagreement.
- An invented third position citing `R999` is discarded.
- A purported conflict with one valid source and one invented source is rejected.
- Tests mock registry and Gemini output; no external search or model API is invoked.

### Limits and verification

- This is structured disagreement detection from retrieved snippets, not an adjudication engine. It does not establish which position is correct or prove that snippets represent full papers.
- Evidence records may be methodologically incomparable; the UI preserves that uncertainty rather than ranking the positions.
- Individual provider failures are still not exposed as a per-source diagnostics list.
- Tests are authored but not executed; no local npm runner or GitHub Actions result is available.
- No paid APIs, live API calls, dependencies, or database schema changes were introduced.


## 12. Stage 4.8 — evidence-grounded anomaly detection

Implemented on 2026-12-21.

### Evidence model

- Anomaly results now distinguish `observed`, `inferred`, and `hypothesis` as separate evidence bases.
- Session sources receive request-local IDs (`S1...`) and session claims receive request-local IDs (`C1...`). The model is instructed to cite only these IDs.
- The analysis context includes source titles, URLs, provider types and bounded snippets, plus claim text, source linkage, recorded contradiction notes, synthesis findings and known gaps.
- Returned source and claim references are resolved against the session maps. Unknown or invented IDs are discarded; original source metadata and snippets are attached to accepted references.
- Observed findings require at least one valid source reference. Inferences require a valid source or claim reference. Hypotheses require an explicit unresolved question.
- The prompt requires concrete signals for source-bias and methodology concerns; source category alone is not evidence of bias.
- Result count is capped at 20 anomalies and eight unresolved questions per anomaly.
- The anomaly context has a 12,000-character budget. Source/claim IDs are entered into the validation maps only when their complete bounded record is actually included in the prompt, preventing references to truncated or unseen records.

### Result states and UI

- `complete`: the scan returned no anomalies, or at least one anomaly passed evidence validation.
- `inconclusive`: the model output could not be parsed or every proposed anomaly failed evidence validation.
- `failed`: the service encountered an execution error.
- The UI no longer renders an empty/invalid scan as a clean bill of health. It distinguishes “No anomalies detected in the supplied session records” from inconclusive and failed scans.
- Each finding displays its epistemic basis, exact source/claim IDs, unresolved questions and bounded recommendation.

### Mocked regression tests

- A valid observed contradiction maps `S1` and `C1` back to the actual session source and claim; invented IDs are dropped.
- A hypothesis remains explicitly a hypothesis and requires a question to verify.
- Observed/inferred findings without valid references are rejected.
- A scan where every proposed finding is rejected returns `inconclusive`, not “no anomalies”.
- Tests use mocked Gemini responses and session data; no external API is called.

### Limits and verification

- This is evidence-linked triage, not an automated scientific adjudicator. “Observed” means present in the supplied record/snippet, not independently verified against a full paper.
- Severity is still a model-assigned triage label, not a calibrated risk score.
- Hypotheses are displayed as questions to investigate, never as established facts.
- Existing session claims and source snippets may themselves be incomplete or wrong.
- Tests are authored but not executed; local npm and Actions execution remain unverified.
- No paid API calls, live model/search requests, new dependencies, or database schema changes were introduced.


## 13. Stage 4.9 — unified Evidence Integrity Layer

Implemented on 2026-12-21.

### Shared request-local evidence registry

- Added `buildGeminiEvidenceIntegrityReport()`, a deterministic merge function that consumes existing Fact-Check results, anomaly results and optional search tensions. It makes no Gemini or retrieval call itself.
- Sources are deduplicated by canonical HTTP(S) URL. URL host/scheme are normalized, trailing path slashes and fragments are ignored, while case-sensitive path segments are preserved.
- Unified evidence receives request-local IDs (`EI1...`). Original references are retained with their surface and source-local ID: Fact-Check, tension, or anomaly.
- Claim assessments, competing tension positions and anomaly findings now point to the same unified evidence IDs.
- The original `not_independently_verified` marker is preserved. Deduplication does not imply independent corroboration.
- Unsafe or malformed URLs are excluded from the unified registry.

### Gemini Research UI

- Added an Evidence Integrity tab to the research workspace.
- The tab runs existing Fact-Check and Anomaly Detection operations in parallel, then merges their results locally. No third Gemini synthesis call is introduced.
- The most recent search tensions are attached only when the search query exactly matches the selected session's initial research question. Otherwise, the report omits them rather than mixing unrelated research contexts.
- UI sections: unified evidence register, claim assessments, unresolved retrieved-source disagreements, and anomaly findings.
- Report status remains inconclusive if the anomaly scan was inconclusive or failed.

### Mocked/unit regression tests

- Same URL referenced by Fact-Check, a tension, and an anomaly becomes one `EI#` record while retaining all three provenance references.
- Distinct case-sensitive URL paths are not merged.
- Unsafe schemes are excluded.
- An inconclusive anomaly scan remains an inconclusive integrity report.
- Tests are deterministic and do not call Gemini or public retrieval providers.

### Limits and verification

- The registry is request-local and in-memory; it does not persist results or introduce a database table.
- Search tensions are ephemeral and only included when their query exactly matches the selected session's initial question.
- The Fact-Check service currently returns an empty array on some internal failures, so an empty claim list alone cannot distinguish “no claims” from a swallowed Fact-Check error. The overall status therefore follows the explicit anomaly scan status; this is a known contract limitation.
- The UI triggers the existing Fact-Check and Anomaly Detection calls, both subject to the configured Gemini free-tier routing. The merge itself performs no model call.
- Tests are authored but not executed; local npm and GitHub Actions execution remain unverified.
- No paid API calls, new dependencies, or database schema changes were introduced.


## 14. Stage 4.10 — Evidence Lifecycle & Confidence Context

Implemented on 2026-12-21.

### Retrieval-record lifecycle

- Unified evidence records now expose `ageDays` and a retrieval freshness bucket: `fresh` (0–7 days), `recent` (8–30 days), `stale` (over 30 days), or `unknown`.
- Important distinction: research adapters currently set `ResearchSource.timestamp = Date.now()`. Therefore these fields describe the age of the retrieved record in the local research session, not the age/publication date of the underlying paper or webpage.
- Future or missing timestamps are marked unknown rather than fresh.
- The aggregation helper accepts an optional `asOf` timestamp to keep lifecycle calculations deterministic in tests.

### Conservative source-origin clusters

- Evidence records receive a request-local source cluster ID.
- DOI URLs are grouped by DOI; arXiv abstract/PDF URLs by arXiv identifier; otherwise URLs are grouped by normalized hostname (with leading `www.` removed).
- Cluster membership is an origin/duplicate-risk hint only. It does not prove common ownership, syndication, or lack of independence.
- Claim context reports the number of distinct domains and uses `multiple_domains_unverified` rather than claiming independent corroboration.
- The existing `not_independently_verified` provenance marker remains unchanged.

### Confidence and evidence context

- Model confidence remains a separate subjective score and is explicitly displayed as not calibrated.
- Each claim now also reports cited unique record count, distinct domain count, source-diversity classification, and retrieval-record freshness.
- No weighted confidence formula or synthetic probability is introduced. Evidence count/domain spread is context for review, not a replacement confidence score.

### UI and regression tests

- Evidence cards show record age, freshness bucket, source cluster and cluster basis.
- Claim rows show model confidence separately from source/domain/freshness context.
- Added deterministic tests for fresh/recent/stale age buckets, same-domain clustering, multiple-domain-but-unverified classification, and missing timestamp handling.
- Existing tests continue to cover URL deduplication, provenance preservation, unsafe URL rejection and inconclusive status propagation.

### Limits and verification

- Domain-level clustering is deliberately coarse; different independent publishers may share a domain, and syndicated copies may appear on different domains.
- DOI/arXiv recognition depends on identifiers being present in the URL; metadata-only DOI fields are not currently part of the unified evidence contract.
- Record freshness measures retrieval time because adapter timestamps are generated at retrieval. Publication-date freshness requires a separate verified publication-date field and is not inferred here.
- Tests are authored but not executed; no local npm runner or GitHub Actions result is available.
- No paid API calls, new dependencies, or database schema changes were introduced.


## 15. Stage 4.11 — Evidence Dependency Graph

Implemented on 2026-12-21.

### Deterministic graph model

- Added a pure request-local graph builder over the existing Evidence Integrity report.
- Typed nodes represent claims, unified evidence records, source-origin clusters, unresolved tensions, competing positions and anomalies. Namespaced IDs prevent collisions between different node types.
- Edges represent only validated report references: claims to cited evidence, evidence to source clusters, tensions to positions, positions to cited evidence, anomalies to cited evidence and anomalies to affected claims.
- Missing evidence/claim references are ignored rather than materialized as orphan nodes or edges. Duplicate edges are suppressed.
- Node and edge ordering follows the deterministic report order; no timestamps, network calls, AI synthesis or persistence are introduced.

### Research UI

- Evidence Integrity now includes an accessible relationship explorer with separate node and edge lists. It remains usable without a graph-rendering library and exposes IDs, node types, labels, details and relationship types.
- Competing tension positions remain separate under an explicitly unresolved tension node.
- The UI labels links as recorded references, not proof of truth or causality.

### Regression tests

- Deterministic graph output and expected claim/evidence/cluster/tension/position/anomaly relationships.
- No dangling edges when report references point to missing evidence or claims.
- Competing positions remain separate and unresolved.
- Empty inconclusive reports produce an empty graph.

### Limits and verification

- This is a relationship explorer, not a force-directed spatial graph or a causal inference engine.
- The graph is rebuilt from the current in-memory report and is not persisted.
- Tests have been authored but not executed. No local npm runner or confirmed GitHub Actions run is available.
- No paid APIs, new dependencies, or database schema changes were introduced.


## 16. Stage 4.12 — Graph Integrity Diagnostics

Implemented on 2026-12-21.

- Extended the request-local dependency graph result with typed warning diagnostics.
- Missing endpoints in claim/evidence, tension-position/evidence, and anomaly/claim/evidence relationships are reported rather than silently discarded.
- Duplicate typed node identifiers are reported; intentional reuse of a shared source-cluster node is allowed.
- Invalid edges are still excluded, so the returned graph never contains dangling endpoints.
- The Evidence Integrity UI displays warning count and diagnostic messages beside the graph summary.
- Regression coverage asserts that malformed references are surfaced, excluded from edges, and that an empty report has no diagnostics.
- Diagnostics are structural observations only. They do not invalidate the source report or change claim confidence, tension status, or anomaly severity.
- Tests have been authored but not executed; no local npm runner or confirmed GitHub Actions run is available.


## 17. Stage 4.13 — Evidence Graph Explorer

Implemented on 2026-12-21.

- Added deterministic graph filtering by case-insensitive query across node ID, label, detail and status, and by node type.
- Filtered relationship lists retain only edges whose source and destination nodes are both visible; no dangling links are introduced by filtering.
- The UI now provides a search field, node-type selector, reset action, selectable nodes and a direct-neighborhood inspector with navigation between connected nodes.
- The selected-node inspector displays only direct recorded relationships; it does not infer transitive support, truth or causality.
- Filtering is a pure helper in the graph service and has unit coverage for text search, type selection, endpoint integrity and unchanged diagnostics.
- No new dependency, database persistence, API request or model call was added.
- Tests have been authored but not executed. No local npm runner or confirmed GitHub Actions run is available.


## 18. Stage 4.14 — Evidence Traceability

Implemented on 2026-12-21.

- Added a deterministic breadth-first traversal from any selected graph node across its recorded connected component.
- Traversal treats edges as navigable in either direction while preserving each edge's original direction and relationship type in the trace result.
- Evidence Integrity UI adds a "Trace connected evidence" action and a trace panel with ordered node steps and the relationship used to discover each step.
- Each trace step can be opened in the existing node inspector; trace can be cleared or reset.
- Added tests for a claim-rooted trace through evidence, anomaly, source cluster and unresolved tension, plus unknown-root handling.
- The trace is a navigational view of recorded references, not a causal path or proof of claim validity. Disconnected records remain outside the selected node's trace.
- No new dependency, persistence, database schema, network request or model call was introduced.
- Tests have been authored but not executed; no local npm runner or confirmed GitHub Actions run is available.


## 19. Stage 4.15 — Evidence Graph Insights

Implemented on 2026-12-21.

- Added a pure deterministic graph-insight analyzer over the request-local dependency graph.
- Reports cross-type connectors when a node has at least two distinct neighbors spanning at least two node types. This is a structural degree/diversity heuristic, not graph centrality or semantic importance.
- Identifies isolated nodes, claims with zero linked evidence records, and claims with exactly one linked record.
- Surfaces unresolved tension nodes and anomaly nodes that reference affected claims.
- The UI presents graph-level counts and per-node insights; each insight can open the existing node inspector.
- Dangling endpoints are ignored by the analyzer. The existing graph diagnostics remain visible separately.
- These signals do not assess truth, evidence quality, source independence, causal importance, or calibrated confidence. A single evidence link is not automatically weak evidence; it is only low structural coverage.
- Added deterministic tests for connectors, isolated nodes, claim coverage, unresolved tensions, anomaly-to-claim links, empty graphs and dangling-edge handling.
- No new dependency, persistence, database schema, model call or network request was introduced.
- Tests are authored but not executed; no local npm runner or confirmed GitHub Actions run is available.
