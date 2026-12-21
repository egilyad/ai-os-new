# Google Gemini Update — Stage 2 Model Inventory

Date: 2026-12-21  
Branch: `feat/component-registry-core`  
Scope: source inventory before changing model IDs. No API calls.

## Current source of truth and drift

Primary file: `src/kernel/utils/provider-default-models.ts`

- `PROVIDER_DEFAULT_MODELS.gemini` and `gemini_flash`: `gemini-3.1-flash-lite`.
- `PROVIDER_DEFAULT_MODELS.gemini_pro`: `gemini-3.1-pro`.
- `GEMINI_CHAT_MODELS`: configured Google Studio chat choices; the name deliberately makes no Free Tier eligibility claim.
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
- Embedding migration target: `gemini-embedding-001`, **not activated yet**. Existing stored vectors may use a different dimension/space; migration and re-indexing must be planned first.
- Image migration target: `gemini-nano-banana-3`, **not activated yet**. Existing image method still uses the legacy Imagen SDK request shape; Nano Banana requires a compatible API path and must not be routed through it.
- Existing `gemini_pro` provider alias is preserved to avoid silently changing its semantics.

### Verification status

- Static source checks confirm the new config is imported by the chat service and Computer Use adapter.
- Focused Vitest tests were added, but no GitHub Actions push run was returned for the tip commit. Test execution is not confirmed.
- No live API calls were made; no paid usage was triggered.


## Stage 2.2 selector/catalog audit

- Renamed `GEMINI_FREE_MODELS` to `GEMINI_CHAT_MODELS`; the previous name implied verified Free Tier eligibility that had not been established for the direct Gemini Developer API and this account. Google Studio now consumes the neutral configured-choice list.
- The configured list is the chat default, its ordered fallbacks, and the existing `gemini-3.6-flash` option. This is a UI/model configuration list, **not** a billing guarantee.
- `src/llm/catalog/models-catalog-detail.ts` is generated from models.dev and contains Google entries with non-zero reference pricing, including Gemini 3.8 Flash, 3.5 Flash-Lite, and 3.1 Flash-Lite. That catalog is a general model/pricing directory, not a Gemini Developer API Free Tier entitlement source. `ModelExplorerPanel` can surface those entries for exploration; do not infer free quota from catalog presence.
- `ModelCatalogView` is likewise a general provider/model catalog and displays reference pricing. It is not a runtime routing policy.
- No model IDs were changed in the generated catalog, and no API requests were made. The generic model explorer remains a separate catalog surface; enforcing account-specific free-only eligibility requires authoritative provider-tier data, which is not available from this static repository audit.
- The existing model-config test wording was corrected so it no longer asserts Free Tier status. Added an assertion for the exact configured Google Studio choices.

### Stage 2.2 verification boundary

Static edits only. Vitest execution is not confirmed; no GitHub Actions run has yet been observed for these commits. No paid or live API calls were made.
