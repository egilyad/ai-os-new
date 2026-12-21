# Google Gemini Update — Stage 2 Model Inventory

Date: 2026-12-21  
Branch: `feat/component-registry-core`  
Scope: source inventory before changing model IDs. No API calls.

## Current source of truth and drift

Primary file: `src/kernel/utils/provider-default-models.ts`

- `PROVIDER_DEFAULT_MODELS.gemini` and `gemini_flash`: `gemini-3.1-flash-lite`.
- `PROVIDER_DEFAULT_MODELS.gemini_pro`: `gemini-3.1-pro`.
- `GEMINI_FREE_TEXT_MODELS`: Google Studio chat choices whose Standard text input/output are listed as Free Tier in Google's Gemini Developer API pricing table. This is not a claim that every Google project is eligible.
- `PROVIDER_PREFERRED_MODELS.gemini`: still prefers `gemini-3.1-flash-lite` and `gemini-3.1-pro`.

## Additional hardcoded model consumers found

| File | Current value / behavior | Required Stage 2 action |
|---|---|---|
| `src/kernel/services/google-genai-service.ts` | Text defaults `gemini-3.1-flash-lite`; embedding `text-embedding-004`; image generation `imagen-3.0-generate-001`; fallback model list includes `gemini-3.1-pro` | Replace stale defaults with central capability-specific config; migrate embedding to `gemini-embedding-001`; evaluate image model replacement separately. |
| `src/llm/gemini-computer/gemini-computer-adapter.ts` | `GEMINI_COMPUTER_DEFAULT_MODEL = 'gemini-3.5-flash'` | Centralize as Computer Use model, but preserve the feature-specific supported model rather than reusing the chat default. |
| `src/kernel/services/gemini-live-service.ts` | Uses `PROVIDER_DEFAULT_MODELS.gemini` | Introduce a dedicated Live model setting; Live must not inherit the ordinary chat model by accident. |
| `src/llm/gemini/gemini-adapter.ts` | API version is beta; model is validated against a live model list | Keep model validation and API endpoint compatibility independent from the display/catalog list. |

## Migration principles

1. Keep one central model configuration, but separate capability roles: text/chat, embeddings, image generation, Live, and Computer Use.
2. A model being listed in the catalog does not prove that it is available on the Gemini Developer API, supported by a specific endpoint, or included in the user's free tier.
3. Do not classify Nano Banana image models as free without explicit confirmation in Google AI Studio pricing/tier documentation. Do not enable a paid image model by default.
4. Keep a free-tier-only runtime policy. If free-tier eligibility cannot be established, mark the model as unverified/opt-in and do not route to it automatically.
5. Do not change existing user-selected model IDs silently; defaults and explicit selections must remain distinct.
6. Do not migrate the legacy SDK in this stage.

## Stage 2 implementation order

- 2.1 Add a capability-specific Gemini model configuration to the existing central defaults module.
- 2.2 Synchronize the configured chat selector list and preferred models; keep Free Tier eligibility separate from model-ID validity.
- 2.3 Update embedding model and its dimension-sensitive consumers/tests.
- 2.4 Update image generation only after verifying the exact API model ID, endpoint, and free-tier status.
- 2.5 Separate Live and Computer Use defaults and verify their feature-specific endpoint/model compatibility.
- 2.6 Search the repository for remaining stale model IDs and add focused tests.

## Verification boundary

This is a static source inventory. No live Google API requests were made. Free-tier eligibility and account-specific quota must be verified independently; this document does not authorize paid usage.


## Stage 2.1 implementation update

Commit sequence on `feat/component-registry-core`:

- `5003b52` — introduced `GEMINI_MODEL_CONFIG` in `src/kernel/utils/provider-default-models.ts`.
- `9b20001` — switched `GoogleGenAIService` chat defaults and model-discovery fallback list to the central config.
- `cb6a19b` — switched Computer Use default to the central capability config.
- `c33ff93` — preserved the existing embedding and image-generation runtime model IDs until their API/storage migrations are ready.
- `929eadd` — centralized the model-discovery fallback list.
- `b1dec80` — added unit tests for the model configuration.

### Current configuration

- Chat: `gemini-3.8-flash`.
- Chat fallback preference: `gemini-3.5-flash-lite`, then `gemini-3.1-flash-lite`.
- Live conversation: `gemini-3.8-flash` (this is the existing browser speech + text-generation flow, not the native Gemini Live API).
- Computer Use: `gemini-3.5-flash`.
- Gemini embedding helper: `gemini-embedding-2` (current stable model). `GoogleGenAIService` uses it for its embedding/clustering helper. The separate opt-in memory provider configuration remains unchanged (`enabled: false`, provider `openai`, model `text-embedding-3-small`).
- Image migration target: `gemini-nano-banana-3`, **not activated yet**. Existing image method still uses the legacy Imagen SDK request shape; Nano Banana requires a compatible API path and must not be routed through it.
- Existing `gemini_pro` provider alias is preserved to avoid silently changing its semantics.

### Verification status

- Static source checks confirm the new config is imported by the chat service and Computer Use adapter.
- Focused Vitest tests were added, but no GitHub Actions push run was returned for the tip commit. Test execution is not confirmed.
- No live API calls were made; no paid usage was triggered.


## Stage 2.2 selector/catalog audit

- Renamed `GEMINI_FREE_MODELS` to `GEMINI_FREE_TEXT_MODELS` so the scope is explicit: only standard text input/output models listed as Free Tier in Google's current Gemini Developer API pricing table. Google Studio consumes this list.
- The list contains `gemini-3.8-flash`, `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`, and `gemini-3.6-flash`. Google's pricing table lists Standard text input/output as Free Tier for these model entries. This does not guarantee that a specific Google project is eligible for Free Tier or has remaining quota.
- `src/llm/catalog/models-catalog-detail.ts` is generated from models.dev and contains Google entries with non-zero reference pricing, including Gemini 3.8 Flash, 3.5 Flash-Lite, and 3.1 Flash-Lite. That catalog is a general model/pricing directory, not a Gemini Developer API Free Tier entitlement source. `ModelExplorerPanel` now filters Google/Gemini launch choices to `GEMINI_FREE_TEXT_MODELS`; the general `ModelCatalogView` remains a reference catalog and may display paid models with pricing.
- `ModelCatalogView` is likewise a general provider/model catalog and displays reference pricing. It is not a runtime routing policy.
- No model IDs were changed in the generated catalog, and no API requests were made. The generic model explorer remains a separate catalog surface; enforcing account-specific free-only eligibility requires authoritative provider-tier data, which is not available from this static repository audit.
- The existing model-config test wording was corrected so it no longer asserts Free Tier status. Added an assertion for the exact configured Google Studio choices.

### Stage 2.2 verification boundary

Google's current pricing documentation lists standard text input/output as Free Tier for the selected chat models. It separately marks Search Grounding unavailable on the Free Tier for Gemini 3+; Computer Use is not available on the Free Tier; image generation is not included in this free-text allowlist. Explicit caching is also not included. Google Studio now disables its Grounding, Imagen, and Vertex Search tabs, and the chat-level Search Grounding toggle is disabled, preventing these UI paths from issuing paid/non-free feature requests in the free-only workflow. The Computer Use adapter is outside Google Studio and remains a separate Stage 2.5 gating item before it can be treated as free-tier safe.

The account/project's actual Free Tier eligibility and quota remain external state; the application must not silently fall back to a paid tier. Static edits only. Vitest execution is not confirmed; no GitHub Actions run has yet been observed for these commits. No paid or live API calls were made.


### Pricing references checked (2026-12-21)

- Gemini Developer API pricing: https://ai.google.dev/gemini-api/docs/pricing — Standard Free Tier rows for Gemini 3.8 Flash, Gemini 3.6 Flash, Gemini 3.5 Flash-Lite, and Gemini 3.1 Flash-Lite; Search Grounding is not available on Free Tier for Gemini 3+.
- Gemini Developer API pricing also states Computer Use is not available on Free Tier. Image-generation models have separate pricing and are not part of the text-model allowlist.
- Account/project Free Tier eligibility is not guaranteed by model listing; Google staff forum answers note eligibility is evaluated at account/project level.

- Code-level free-tier UI guard: Google Studio's Search Grounding, Imagen, and Vertex Search tabs are disabled and visibly marked Paid; the chat Search Grounding toggle is disabled. This prevents the current Google Studio UI from accidentally initiating these non-free features.

- The model-launch surface `ModelExplorerPanel` now filters Google/Gemini choices against `GEMINI_FREE_TEXT_MODELS`; the general provider catalog remains read-only/reference-oriented and can continue showing paid model entries with their reference prices.


## Stage 2.3 embedding audit and safe model update

- Google’s current model lifecycle lists `text-embedding-004` as retired on 2026-01-14 and recommends `gemini-embedding-2`; `gemini-embedding-001` is itself scheduled for retirement on 2028-05-14. The migration target was therefore advanced from `gemini-embedding-001` to stable `gemini-embedding-2`.
- `gemini-embedding-2` supports text, image, video, audio, and PDF inputs; input limit 8,192 tokens; output dimensions 128–3,072 (recommended 768, 1,536, 3,072). Standard text embedding input is listed as Free Tier. This does not imply free batch pricing or account/project quota eligibility.
- `GEMINI_MODEL_CONFIG.embedding` now points to `gemini-embedding-2`; `GoogleGenAIService.getEmbedding/getEmbeddings` use this capability-specific setting. The old `text-embedding-004` default is no longer selected by this helper.
- The main `MemoryEngine` provider-backed embedding path is now configured for Gemini by default: `services.memory.providerEmbeddings.enabled` remains `false`, while provider is `gemini` and model is `GEMINI_MODEL_CONFIG.embedding`. With the option off, memory continues to use offline hash embeddings; no request is made.
- Google's OpenAI-compatibility documentation explicitly supports `gemini-embedding-2` through `POST /v1beta/openai/embeddings`. The existing `ProviderEmbeddingService` already uses that endpoint shape, so no separate native adapter is required for standard text embeddings. The new focused test checks the endpoint and model in the outgoing request without making a network call.
- The OpenAI-compatibility example does not document an output-dimension parameter for embeddings. The current memory path therefore leaves dimensions unspecified and accepts the model's default 3,072 dimensions. The native embeddings API documents configurable dimensions (768, 1,536, or 3,072); changing this path to a smaller dimension should wait until the compatibility endpoint's parameter mapping is verified.
- `MemoryEngine` persists vector metadata (`space`, `model`, and `dimensions`), detects model changes, and exposes `backfillProviderEmbeddings` to rebuild hash or stale provider vectors. Settings changes clear the in-memory embedding cache and trigger a backfill. The default backfill limit now follows `services.memory.maxEntries` (default 1,000), rather than stopping at 500. A focused test covers re-embedding after the model ID changes.
- The GoogleGenAIService clustering helper computes vectors in-memory and returns cluster assignments; it does not persist those vectors. Its direct embedding helper now uses the central Gemini Embedding 2 ID. The persistent memory path remains opt-in and has its own reindex flow.
- No live API calls were made. Tests were added/updated but have not been confirmed running in CI.

### Stage 2.3 source checks (2026-12-21)

- Gemini model lifecycle: https://ai.google.dev/gemini-api/docs/deprecations — `text-embedding-004` retired; `gemini-embedding-2` stable and recommended replacement.
- Gemini Embedding 2 model page: https://ai.google.dev/gemini-api/docs/models/gemini-embedding-2 — supported modalities, token limit, output dimensions, and Standard Free Tier pricing.


## Stage 2.4 image generation audit and free-only guard

- Current official Gemini Developer API pricing lists `gemini-nano-banana-3` as **not available on Free Tier**. Standard image output is paid: $0.0336 (1K), $0.0504 (2K), $0.113 (4K), and $0.3402 (8K). `gemini-3.1-flash-image` and `gemini-3.1-flash-lite-image` also show no Free Tier availability.
- The ID `gemini-nano-banana-3` is a valid current image model and is supported through the Interactions API; however, it is not a free replacement. Keep `imageGenerationNext` as a migration target only; do not activate it in this free-only build.
- The existing `GoogleGenAIService.generateImage` still uses the legacy Imagen SDK request shape and `imagen-3.0-generate-001`. It is not migrated to Nano Banana and is now blocked locally under the central `GEMINI_FREE_TIER_ONLY` policy.
- Added a central `GEMINI_FREE_TIER_ONLY = true` policy. `GoogleGenAIService` now suppresses Google Search Grounding and Vertex Search Grounding, and blocks image generation before network access. `GeminiAugmentedResearchService` no longer requests paid Search Grounding.
- `GeminiComputerAdapter` now blocks Computer Use locally by default (Free Tier does not include Computer Use). Its wire-format tests explicitly opt into a non-free test mode; production construction remains blocked by default.
- Google Studio's Grounding, Imagen, and Vertex Search tabs remain disabled; its chat-level Search Grounding toggle remains disabled. Model Explorer filters Google/Gemini launch models to the free standard text allowlist, including the dynamic provider-model fallback path.

### Stage 2.4 source checks (2026-12-21)

- Gemini Nano Banana 3 pricing and Free Tier availability: https://ai.google.dev/gemini-api/docs/pricing — no Free Tier; standard image costs are documented per output resolution.
- Gemini image generation API guide: https://ai.google.dev/gemini-api/docs/image-generation — Nano Banana image generation uses the Interactions API with `@google/genai`.
- Computer Use is listed as not available on the Free Tier in the same pricing documentation.

Static changes only. No image generation, grounding, computer-use, or other paid API requests were made. CI/Vitest execution is still not confirmed.


## Stage 2.5 Gemini-first routing and free-provider boundary

- Added `FREE_TIER_ROUTING_PROVIDERS = ['gemini', 'groq']` as the current free-only routing allowlist. Gemini is primary; Groq is the only provider-level fallback.
- All default semantic route rules now target the central Gemini chat model, including code, Russian code, analysis, factual, math, creative, and complex reasoning.
- Complexity fallback now resolves to Gemini chat regardless of stale persisted `providerByComplexity` values. The source defaults in `config-registry.ts` also use Gemini for every complexity class.
- Default `free_first`, `cost`, and `default` fallback chains now contain only Gemini followed by Groq. OpenRouter and OpenAI are removed from these defaults.
- `RouterRankingService` filters candidates to the allowlist, orders Gemini before Groq, and rebinds an old Groq session affinity to a healthy Gemini key; its `free_first` strategy no longer falls through to untagged/paid keys when no free-tagged key is usable.
- `RouterFallbackResolver` filters both configured fallback chains and its last-resort active-key scan to Gemini/Groq, so stale persisted chains cannot select OpenRouter/OpenAI.
- `RouterDebateSelector` uses Gemini keys when any healthy Gemini key exists; Groq is considered only when Gemini is unavailable. This avoids launching Groq in parallel with a healthy Gemini route.
- Added tests for semantic route targets, complexity defaults, fallback filtering, debate provider preference, and the free-only allowlist. These tests are added but not yet confirmed executing in CI.

### Routing verification boundary

This is a source-level policy update. Runtime IndexedDB settings and real provider quota state cannot be inspected from GitHub. Routing code now enforces the Gemini/Groq provider boundary even when saved fallback chains contain other providers. The actual Free Tier status of each configured Gemini/Groq key remains account-side; no API requests were made.

- Parallel provider race is also disabled at candidate resolution (`getRaceCandidates` / `getRaceCandidateDetails` return only the primary candidate). ChatExecutor therefore follows normal Gemini-first execution and invokes Groq only after Gemini fails.

- Stage 2.3 follow-up (2026-12-21): default memory embedding provider changed from OpenAI to Gemini, model centralized as `GEMINI_MODEL_CONFIG.embedding`; the feature remains disabled by default. `MemoryEmbeddingsCard` now uses Gemini as its fallback selection. Provider-backed memory uses Google's documented OpenAI-compatible embeddings endpoint for `gemini-embedding-2`. Added tests for this endpoint, default config, and stale-vector re-embedding. Backfill now defaults to the configured memory cache capacity.


## Stage 2.6 remaining Gemini default audit

- `GeminiAdapter` had an independent hardcoded default `gemini-3.5-flash`, bypassing the central Free Tier chat model allowlist. Its default now resolves through `GEMINI_MODEL_CONFIG.chat`; explicit user-selected model IDs remain unchanged. Added a pure resolver test for empty, `auto`, and explicit model values.
- `GeminiLiveService` previously inherited `PROVIDER_DEFAULT_MODELS.gemini` implicitly. It now reads `GEMINI_MODEL_CONFIG.liveConversation`, keeping Live/browser speech flow independently configurable. This remains browser SpeechRecognition + SpeechSynthesis around text generation, not the native Gemini Live API.
- The legacy Imagen model ID remains in `GoogleGenAIService.generateImage` only because that method still uses the old SDK request shape; the central free-tier guard blocks the method before configuration/network access. It is not an active default path.
- Computer Use keeps its capability-specific model setting but is blocked under the free-tier policy. Google Studio Grounding, Vertex Search, and Imagen tabs are disabled; the direct service also blocks those tool paths.
- No live API requests were made. Static code checks only; the current branch tip still has no associated push or pull-request Actions runs, so Vitest/TypeScript execution is not confirmed.
