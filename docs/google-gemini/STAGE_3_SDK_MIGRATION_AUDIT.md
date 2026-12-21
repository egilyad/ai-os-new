# Google Gemini Update — Stage 3 SDK migration audit

Date: 2026-12-21  
Branch: `feat/component-registry-core`  
Scope: static dependency and call-surface inventory; no SDK dependency changes in this commit.

## Dependency state

- `package.json` currently depends on `@google/generative-ai@^0.24.1`.
- `package-lock.json` resolves `@google/generative-ai` to exactly `0.24.1`.
- `@google/genai` is not present in either dependency manifest or lockfile.
- The current official `@google/genai` release observed on 2026-12-21 is `3.12.0` (published 2026-12-18). The official SDK documentation identifies the legacy Google generative AI SDKs as previous iterations that no longer receive new Gemini 2.0+ features.

## Application call sites and responsibilities

| Surface | Current implementation | Migration target |
|---|---|---|
| `src/kernel/services/google-genai-service.ts` | Imports `GoogleGenerativeAI`, creates client with API key, calls `getGenerativeModel`, `generateContent`, `generateContentStream`, `countTokens`, `embedContent`. | Use `GoogleGenAI` and `ai.models.generateContent`, `generateContentStream`, `countTokens`, `embedContent`. Preserve response/error shape expected by current service callers. |
| `buildSDKContents` in same file | Converts app chat messages to legacy SDK `Content/Part` shape, including inline data, function calls, and function responses. | Re-type against `@google/genai` types and preserve role ordering, tool-call arguments, inline media, and system instruction. |
| `GoogleStudioPanel` | Uses `googleGenAIService`; header still displays `SDK v0.24.1`. | Remove the hardcoded legacy version label; show neutral SDK label or installed version after lockfile update. |
| `GeminiAdapter` | Custom REST adapter; sends hardcoded `x-goog-api-client: genai-js/0.24.1` despite not using the official SDK. | Remove the misleading SDK-version header. Do not change its custom REST request/stream implementation as part of the service SDK migration. |
| `GeminiLiveService` | Uses `GoogleGenAIService.streamContent` with browser SpeechRecognition/SpeechSynthesis. | Preserve current behavior; this is not the native Gemini Live API. |
| `GeminiCacheService` | Direct REST calls through `buildGeminiApiUrl`. | Keep as a separate REST surface unless the new SDK cache API is deliberately adopted; preserve exact proxy path behavior. |

## API mapping and compatibility requirements

1. Construct the new client as `new GoogleGenAI({ apiKey, httpOptions })`; use Gemini Developer API mode, not Vertex/Gemini Enterprise mode.
2. For the Vite proxy, the SDK base URL must be an absolute same-origin URL ending in `/proxy/gemini`, e.g. `window.location.origin + '/proxy/gemini'`. The SDK appends its API version and resource path; do not append `/v1` or `/v1beta` twice.
3. The SDK defaults to stable `v1` for Gemini Developer API. Keep stable endpoints where supported; explicitly request `v1beta` only for a capability that requires it. Do not force all services onto one version.
4. Preserve abort-signal propagation. The new SDK supports request cancellation through the per-call config/HTTP options; verify the exact call signature during implementation.
5. `generateImage` is blocked before network access by `GEMINI_FREE_TIER_ONLY`. During migration, replace its unreachable legacy implementation with the same immediate policy error; do not accidentally activate Imagen or Nano Banana.
6. Grounding and Vertex Search are blocked by the same policy. Do not re-enable tools during the SDK rewrite.
7. Embeddings use `GEMINI_MODEL_CONFIG.embedding = 'gemini-embedding-2'`. Preserve the current model config and the separate provider-backed memory re-index flow; do not change vector storage format or output dimensionality in the SDK migration.
8. `getModels` currently uses a direct stable `v1/models` request. It may remain direct REST or move to `ai.models.list()`, but model discovery must continue to normalize IDs and keep the configured free-text fallback list if listing fails.

## Test plan before implementation is considered complete

- Add focused `GoogleGenAIService` tests with an injected/mock fetch implementation; no real Gemini API calls.
- Cover client construction with the same-origin proxy base URL and exactly one API-version segment.
- Cover text generation request mapping, system instruction, multimodal inline data, function call/result parts, response text/token extraction, and API errors.
- Cover streaming chunk accumulation and abort propagation.
- Cover `countTokens` and `embedContent` response mapping.
- Assert image generation and paid grounding paths reject/block before fetch.
- Run focused Vitest tests, `npm run typecheck`, then the requested stable/coverage suites when a local/CI runner is available.
- Update `package.json` and `package-lock.json` together. Do not commit a manifest-only dependency change.

## Verification boundary

Static repository inspection only. No package install, no live Gemini API calls, and no paid API requests were made. The branch currently has no GitHub Actions push or pull-request run associated with its tip, so test execution is not confirmed.

## Official references checked (2026-12-21)

- SDK release history: https://github.com/googleapis/js-genai/releases — v3.12.0 released 2026-12-18.
- SDK package/docs: https://www.npmjs.com/package/@google/genai — new `GoogleGenAI` interface, Gemini Developer API/browser initialization, and legacy SDK status.
- SDK HTTP options: https://googleapis.github.io/js-genai/release_docs/interfaces/types.HttpOptions.html — `baseUrl`, `apiVersion`, headers, fetch, timeout, and retry options.
- SDK API client source: https://github.com/googleapis/js-genai/blob/main/src/_api_client.ts — SDK appends API version and resource path to `httpOptions.baseUrl`.


## Stage 3.1 cleanup already applied

- Removed the misleading `x-goog-api-client: genai-js/0.24.1` header from the custom REST `GeminiAdapter`; this adapter is not the legacy Google SDK.
- Replaced the stale `SDK v0.24.1` label in Google Studio with a neutral `Google GenAI` label. The actual dependency remains on `@google/generative-ai@0.24.1` until the full SDK and lockfile migration is completed.


## Dependency lockfile prerequisites

- The `@google/genai@3.12.0` package declares Node.js `>=22`, compatible with this repository's `engines.node >=22` and the currently recorded Node 24 desktop environment.
- Its runtime dependencies are `google-auth-library ^10.3.0`, `p-retry ^4.6.2`, `protobufjs ^7.6.5`, and `ws ^8.21.0`. The current lockfile already has `ws@8.21.0`, but does not yet contain the other three packages.
- Therefore the lockfile must be regenerated by npm when the dependency is added. A hand-written package-lock entry would be incomplete and is explicitly avoided. The current GitHub-only editing environment cannot run `npm install`; no dependency manifest has been changed yet.

## Stage 3.2 — service contract and consumer audit (2026-12-21)

This is a preparation-only audit. It does not change runtime code or dependencies.

### Direct consumers found

| Consumer | Service method | Contract to preserve |
|---|---|---|
| `src/components/GoogleStudio/GoogleChatTab.tsx` | `generateContent` | `ProviderResponse`; caller supplies messages, model, and options. |
| `src/components/GoogleStudio/GoogleMultimodalTab.tsx` | `generateContent` | Multimodal `ChatMessage.inlineData`; caller passes an `AbortSignal`. |
| `src/components/GoogleStudio/GoogleImagenTab.tsx` | `generateImage` | Must continue to reject immediately under `GEMINI_FREE_TIER_ONLY`; no request may be sent. |

The service also exposes `streamContent`, `countTokens`, `getEmbedding`, `getEmbeddings`, `clusterMemories`, and `getModels`. No dedicated `google-genai-service.test.ts` currently exists. Existing Gemini adapter/cache tests cover separate REST components and are not substitutes for service-level SDK tests.

### Runtime contract details

- `ChatMessage` supports `user | assistant | system | tool`, `inlineData`, `toolCalls`, `toolCallId`, and `reasoningContent`. The current Gemini mapper sends system content as `systemInstruction`, assistant messages as `model`, and tool results as user-role `functionResponse` parts.
- Inline data maps `mimeType/data` to Gemini `inlineData`; assistant tool calls parse their JSON arguments into `functionCall.args`. Invalid tool-call JSON currently degrades to a text marker rather than throwing. Preserve this behavior unless a separate contract change is approved.
- `ProviderResponse` requires `content`, `latency`, and `tokens`; it optionally carries `error`, `finishReason`, and `groundingMetadata`. The SDK migration must normalize the new SDK response into this application-owned type rather than leaking SDK response objects.
- Cancellation is part of both generation methods. `AbortError` is rethrown; other failures are logged and returned as an error-shaped `ProviderResponse`.
- `countTokens` currently returns `0` on SDK failure. Embedding methods return an empty vector on failure. Preserve these fallback semantics in the SDK-only migration; do not silently change error policy.
- `generateImage` checks `GEMINI_FREE_TIER_ONLY` before configuration or network access. Its currently unreachable legacy implementation should be removed during migration, retaining the same immediate policy rejection.
- `getModels` uses stable `v1/models` REST directly, with the API key in `x-goog-api-key`, and falls back to the configured free-text model list. Keep its stable API version and fallback behavior; evaluate proxy routing separately rather than accidentally forcing this endpoint to `v1beta`.

### Scope boundaries for the eventual code migration

1. Replace only the SDK client and SDK call sites in `google-genai-service.ts`; do not rewrite `GeminiAdapter`, `GeminiCacheService`, or the native Gemini Live surface as part of this change.
2. Keep `GEMINI_MODEL_CONFIG.chat` and `GEMINI_MODEL_CONFIG.embedding` as the sole model defaults. Do not add model IDs locally in the service.
3. Preserve the current free-tier guard. Search grounding, Vertex Search, and image generation must remain disabled under the current policy.
4. Do not opportunistically implement currently ignored generic options (`topP`, `tools`, `toolChoice`, `cachedContent`) in this SDK migration. First reproduce current behavior; handle feature expansion separately with tests and an explicit scope.
5. Do not change vector dimensions, persisted embedding metadata, or memory re-index behavior here.

### Focused test matrix to implement when npm is available

- Client: same-origin `/proxy/gemini` base URL; SDK appends exactly one API version and resource path.
- Content mapping: system instruction, user/model role order, inline image/audio/video data, function call, function response, malformed tool-call JSON.
- Generation: text and usage extraction; finish/error normalization; non-abort failure; abort propagation.
- Streaming: ordered chunk concatenation, callback receives each chunk once, final usage extraction, abort propagation.
- Utility calls: count tokens, one embedding, empty embedding input batch, multi-batch embedding order.
- Policy: image generation and paid grounding are blocked before fetch; test with a fetch spy that records zero requests.
- Model discovery: stable `v1/models` and configured free fallback list remain intact.

### Audit conclusion

The service migration can be isolated behind the existing application-owned interface. The three direct UI consumers found do not require a public interface redesign. The remaining blocker is environmental: install `@google/genai` and regenerate `package-lock.json` together on a machine with npm access, then implement and execute the focused tests. Until then, this stage is preparation only and is not represented as a completed SDK migration.
