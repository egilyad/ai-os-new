# E1 Runtime Capture — safe browser snapshot

## Source audit (branch `feat/component-registry-core`)

This capture deliberately reuses the existing `src/components/RuntimeConfigInspection.tsx` UI without changing `src/`.

Verified source facts:

- The existing panel reads only the embedding projection from `CONFIG.services.memory.providerEmbeddings`, saved fallback settings through `settingsService.getSettings()`, and router policy metadata through `routerService.getRawConfig()`.
- Its own report explicitly marks Analyst and Judge as `NOT_VERIFIED`. The source audit did not find a single active Analyst/Judge model binding exposed by this panel.
- `LLMClientService.chat()` accepts provider/model per call and otherwise uses its configured defaults. That is not a persistent Analyst/Judge assignment.
- `ProviderEmbeddingService.describe()` returns model/dimension metadata, but `isAvailable()` resolves a credential and `embed()` performs a request. Neither is called by this capture.
- The provider-backed embedding config is read from `CONFIG.services.memory.providerEmbeddings`; its optional `baseUrl` is never exported.
- No safe boolean-only credential-presence API was established. Therefore `hasCredential` remains `unknown`; no key-store/vault lookup is performed.
- Search/fetch runtime reachability is not represented by this inspection and remains `unknown`.

## Capture procedure

1. Open the running SuperAgents OS instance.
2. In a Vite development build, the exact existing read-only collector can also be called from DevTools Console:

   ```javascript
   const { collectRuntimeConfigReport } = await import('/src/components/RuntimeConfigInspection.tsx');
   const report = collectRuntimeConfigReport();
   copy(JSON.stringify(report, null, 2));
   ```

   This imports the existing module and invokes its exported collector; it does not access a guessed `window` global. The import path is for the Vite dev server, not a production bundle. If the app build exposes the **E1 · Runtime Configuration Inspection** panel, its **Refresh** and **Copy JSON** controls call the same collector.

3. Save the copied JSON locally as `runtime-inspection.json`. Do not edit it to add credentials, URLs, headers, cookies, or guessed role assignments.
4. From the repository root run:

   ```powershell
   python scripts/kgd_pilot/runtime_capture.py runtime-inspection.json
   ```

6. The command prints a sanitized JSON snapshot. Save it as a local pilot artifact if needed; do not commit any local secrets or unrelated browser data.

The parser accepts the current collector's exact schema, rejects unknown fields, secret-like dynamic keys, canary token patterns, URLs and query/fragment-bearing values, and prints only an explicit allowlist. It does not read browser storage itself and performs no network, provider, credential, or vault calls.

## Honest interpretation

- **P1 — Analyst zero-cost route:** `unknown`. The current UI does not expose an active Analyst assignment, credential presence or billing attestation. A provider/model default is not an Analyst assignment.
- **P2 — independent Judge:** `unknown`. The current UI does not expose an active Judge assignment. Distinct names, if manually guessed, would not establish independent underlying models.
- **P3 — real embeddings:** `unverified` only when the runtime report shows enabled provider/model/dimensions; otherwise `blocked` (disabled) or `unknown` (missing). A configured route is not proof that a real vector request succeeds or is free.
- The output's `pricingStatus` remains `unknown` unless separate exact per-model evidence is supplied to the pricing audit. A zero catalogue price is `zero-unverified`, never proof of zero billed cost.
- `searchAvailability` and `fetchAvailability` remain `unknown` until a separately authorized reachability test.
- No P1–P3 gate is promoted to `verified` by this offline capture. It is a safe configuration snapshot, not live model proof.

## Why there is no generic DevTools global snippet

The inspected code does not expose `CONFIG`, the DI container, or a public runtime inspection API on `window`. A guessed `window.*` accessor or direct IndexedDB/key-store scan would violate the safety boundary. The existing panel is the verified browser-side read-only path; its missing Analyst/Judge data is preserved as unknown rather than fabricated.

## Safety boundary

- No `src/`, DI, KGD or production runtime changes.
- No API-key/token/vault/cookie/header reads.
- No credential-value inspection or key-store lookup.
- No provider calls, health checks, model listing, embedding/chat calls or network requests.
- No full endpoint URLs, query strings or URL fragments in the output.


## Post-change CI baseline

Both focused suites passed on the same commit `12975f2efb876200a5d0144b43a2271d53e27b77`:

- E1 offline pilot: **48/48 tests**, run [50852626612](https://github.com/egilyad/ai-os-new/actions/runs/50852626612).
- KGD focused tests: **34/34 tests**, run [50852626857](https://github.com/egilyad/ai-os-new/actions/runs/50852626857).

This is the common post-capture validation SHA. It is not a full-repository TypeScript/build claim.
