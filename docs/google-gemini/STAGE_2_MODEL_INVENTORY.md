# Google Gemini Update — Stage 2 Model Inventory

Date: 2026-12-21  
Branch: `feat/component-registry-core`  
Scope: source inventory before changing model IDs. No API calls.

## Current source of truth and drift

Primary file: `src/kernel/utils/provider-default-models.ts`

- `PROVIDER_DEFAULT_MODELS.gemini` and `gemini_flash`: `gemini-3.1-flash-lite`.
- `PROVIDER_DEFAULT_MODELS.gemini_pro`: `gemini-3.1-pro`.
- `GEMINI_FREE_MODELS`: `gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`.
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
- 2.2 Update text defaults and preferred/free model lists using verified IDs.
- 2.3 Update embedding model and its dimension-sensitive consumers/tests.
- 2.4 Update image generation only after verifying the exact API model ID, endpoint, and free-tier status.
- 2.5 Separate Live and Computer Use defaults and verify their feature-specific endpoint/model compatibility.
- 2.6 Search the repository for remaining stale model IDs and add focused tests.

## Verification boundary

This is a static source inventory. No live Google API requests were made. Free-tier eligibility and account-specific quota must be verified independently; this document does not authorize paid usage.
