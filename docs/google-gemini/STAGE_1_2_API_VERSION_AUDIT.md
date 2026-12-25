# Google Gemini Update — Stage 1.2 API Version Audit

Date: 2026-12-21  
Branch: `feat/component-registry-core`  
Scope: API-version and proxy compatibility only. No SDK migration and no live API requests.

## Findings

| Path / component | Current endpoint or behavior | Assessment |
|---|---|---|
| `src/llm/gemini/gemini-adapter.ts` | `/v1beta/models/{model}:generateContent` and `:streamGenerateContent?alt=sse` | Explicit Gemini Developer API beta route. Keep unchanged until model-by-model endpoint compatibility is verified. |
| `src/llm/gemini-computer/gemini-computer-adapter.ts` | `/v1beta/interactions`, model listing at `/v1beta/models` | Interactions/Computer Use integration is documented in this code as beta. Keep on beta route; do not normalize to stable `v1` blindly. |
| `src/kernel/services/gemini-cache-service.ts` | `buildGeminiApiUrl()` builds exactly one `/v1beta` segment for `cachedContents`, item IDs and model listing | The helper removes duplicate leading `v1beta/`; proxy and direct URL forms are covered by unit tests. |
| `src/kernel/services/google-genai-service.ts` | Legacy `@google/generative-ai` SDK for generate/stream/count; direct model discovery uses `GET https://generativelanguage.googleapis.com/v1/models` | Stable `v1` is used only for the direct model-list request. SDK endpoint version is selected internally by the installed SDK; this service does not explicitly configure it. |
| `vite.config.ts` | `/proxy/gemini` targets `https://generativelanguage.googleapis.com` and strips only the local prefix | The adapter's `/v1beta/...` suffix is forwarded intact. No path rewrite removes or duplicates the API version. |
| `scripts/cors-proxy.mjs` | Generic allowlisted URL proxy; validates host and forwards request path/query | Separate proxy mechanism. It does not rewrite Gemini API versions; it forwards the parsed upstream path. |

## Compatibility conclusion

1. There is no evidence that the adapter's `v1beta` paths and the direct model-list `v1` path are an accidental duplicate-version bug. They are separate API consumers, and the stable model-list route is explicitly versioned.
2. Beta-only capabilities (notably Interactions / Computer Use and cached content in the current implementation) must retain their supported beta endpoint until Google documents stable equivalents for the exact methods being called.
3. The Vite proxy is path-transparent after removing `/proxy/gemini`; therefore `/proxy/gemini/v1beta/...` correctly reaches upstream `/v1beta/...`.
4. The legacy SDK path remains an unresolved compatibility boundary: its API version is implicit in SDK behavior. Do not change or migrate it in Stage 1.2. Record the SDK version and verify its endpoint behavior as part of the later SDK migration stage.
5. No live Google API request was made. This audit is source-level only.

## Decision

Stage 1.2 source-level API-version/proxy audit is complete. Keep per-capability API versions explicit rather than forcing one global version across all Gemini methods. SDK migration remains deferred until adapters, proxy behavior, and tests are covered.

## Verification status

- Source files inspected on `feat/component-registry-core`.
- No runtime or live-key test performed.
- Existing Gemini Cache URL tests were added in the preceding commits; GitHub Actions did not return a workflow run for those commits, so their execution is **not confirmed**.
- No paid API calls, credentials, or new database tables were introduced.
