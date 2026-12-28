# Public Admin Runtime Reliability

**Status:** implemented on `main`; awaiting the GitHub Pages Chromium verification added with this change.

## Observed failure

The public admin reported a Vite dynamic-import failure for a hashed DashboardPanel asset:

`Failed to fetch dynamically imported module: .../ai-os-new/assets/DashboardPanel-....js`

The published Pages workflow had a green result, but its browser smoke test opened only `demo.html`. It did not load the admin entry point or DashboardPanel. Therefore that green result did not establish that the public admin worked.

The exact historical cause of the reported missing chunk has not been proven. The investigation did identify a separate, reproducible path-handling defect in the Service Worker: it matched root-hosted `/assets/...` URLs, while this GitHub Pages app is deployed beneath `/ai-os-new/`.

## Changes made

1. **Service Worker cache version:** moved from `superagents-shell-v1` to `superagents-shell-v2`, so activation removes the prior cache.
2. **Base-path-aware asset matching:** derive the relative asset path from `self.registration.scope`; cache only same-origin JS/CSS under the app's scoped `assets/` directory. API traffic, provider requests, IndexedDB, credentials, and user data remain outside the cache.
3. **One-time stale-chunk recovery:** handle Vite's `vite:preloadError`, prevent the unhandled preload event, and reload once per 60-second window. A session guard prevents an endless reload loop if an asset is genuinely unavailable.
4. **Deployed admin smoke test:** `scripts/smoke-public-admin.mjs` opens the real Pages admin, checks the six workspace cards, waits for Service Worker installation, reloads under worker control, and verifies that the DashboardPanel chunk returns HTTP 200 through the Service Worker.
5. **GitHub Pages SPA fallback:** the Pages assembly step copies the built `dist/index.html` to `dist/404.html`. GitHub Pages therefore serves the SPA shell for direct BrowserRouter deep links such as `/ai-os-new/agents`; the app's `BrowserRouter basename` resolves the original pathname. GitHub Pages may still return HTTP 404 for that fallback document, but the browser renders the requested application route rather than its stock 404 page.
6. **Deep-link regression test:** the admin smoke test opens `/agents`, `/debate`, and `/settings` directly, reloads each route, and checks that the SPA root renders without the GitHub Pages error document or browser runtime errors.
7. **Pages workflow coverage:** the deployment workflow runs the Demo smoke test and the admin/deep-link/Service Worker smoke test, and triggers when the Service Worker or either smoke test changes.

## Verification criteria

The GitHub Pages workflow must complete both browser checks:

- Public Demo: six workspaces and navigation.
- Public admin: DashboardPanel renders, six workspace cards are present, the app is controlled by the scoped Service Worker, and the DashboardPanel chunk is served successfully with HTTP 200.
- Direct routes: `/agents`, `/debate`, and `/settings` each boot the SPA when opened directly and remain available after browser reload.

A passing build alone is not sufficient. The admin smoke result is the required deployment check for this failure class.

## Remaining uncertainty

The fix hardens the identified Service Worker path bug and provides recovery from stale Vite chunk references. It does not retroactively prove which condition caused the original user-visible failure. The new deployed browser check will provide direct evidence for the current published build.


## Public UI translation cleanup — 2026-12-28

The first user-visible localization pass replaced generic English labels in the command palette, dashboard onboarding, and Agents filters; added the missing `nav.debate` key in English and Russian; and corrected the Russian provenance label typo.

A broader dictionary scan then found generated/template wording in Russian locale files. The following dictionaries were corrected on `main` using their English source meanings as context:

- `budget.ts`: cost optimization, pricing, and budget headings/descriptions.
- `workspace.ts`: batch processing, workflows, cognitive builder, pressure map, aquarium, docs, patterns, playground, session bindings, and tasks.
- `integrations.ts`: tools, cache, MCP, connectors, skills, and webhooks.
- `observability.ts`: SRE, logs, docs health, quotas, health, performance profiler, router trace, state inspector, and traces.
- `debate.ts`: debate panel/configuration, thesis and injection prompts, provider probe, and related subtitles.
- `analytics.ts`: A/B testing, evaluation datasets, metrics, research engine, and analytics.
- `memory.ts`: memory palace, key notes, knowledge, and memory descriptions.

This is a targeted cleanup, not a claim that every locale key across the application has been audited. Follow-up work should scan all locale dictionaries for generic translated values and compare parity of keys across languages. CI must validate the edited dictionaries and the deployed Pages smoke tests.


### Additional Russian locale cleanup — 2026-12-28

A second scan corrected remaining generic labels in `common.ts`, `agents.ts`, `governance.ts`, and `providers.ts`: keyboard shortcuts and layout selection; role/consortia headings; agent empty, pause/resume, search, start-all, and wizard labels; prompt security scan text; provider pool status, key groups, key rotation, and routing descriptions. This remains a targeted pass; a complete locale-key parity and placeholder audit is still outstanding.
