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
5. **Pages workflow coverage:** the deployment workflow now runs the admin smoke test after the existing Demo smoke test and triggers when the Service Worker or the new test changes.

## Verification criteria

The GitHub Pages workflow must complete both browser checks:

- Public Demo: six workspaces and navigation.
- Public admin: DashboardPanel renders, six workspace cards are present, the app is controlled by the scoped Service Worker, and the DashboardPanel chunk is served successfully with HTTP 200.

A passing build alone is not sufficient. The admin smoke result is the required deployment check for this failure class.

## Remaining uncertainty

The fix hardens the identified Service Worker path bug and provides recovery from stale Vite chunk references. It does not retroactively prove which condition caused the original user-visible failure. The new deployed browser check will provide direct evidence for the current published build.
