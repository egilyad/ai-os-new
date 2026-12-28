# Performance & Reliability — P0 baseline

## Scope
Preserve the full local-first OS. Public Web/Mobile is a demo and design/navigation surface, with no real keys, personal data or access to local working processes. Keep both old and new navigation until the old menu is explicitly approved for removal after desktop verification.

## Known verification
- User confirmed public demo opens and installs on Android.
- User confirmed Codespaces dev server starts and dashboard renders.
- Published Pages admin and demo smoke checks passed at 3889194; CI, Pages, Skill checks and Draft release passed at that SHA. This is a historical checkpoint, not a guarantee for later commits or every browser.
- Local Windows full functionality and cold/warm performance require separate verification.

## Static findings (main)
- src/main.tsx renders a boot splash, registers debate adapters, then awaits runtime.start() before mounting App.
- src/kernel/runtime.ts registers core services, creates Dexie storage and awaits bootstrap; cross-tab sync and health checks start after bootstrap.
- src/kernel/bootstrap.ts starts a memory watchdog during initialization. Measure its cost and service startup phases before changing lifecycle behavior.
- vite.config.ts already splits several vendor and kernel chunks; sourcemaps are hidden. Chunk names alone do not establish the initial transfer size.
- scripts/build-analyze.mjs enables VITE_BUNDLE_ANALYZE and builds the app; npm run build:analyze produces dist/stats.html. Run typecheck separately before shipping.

## Baseline measurements — pending
Record commit SHA, browser/device, build mode, cache state and network profile for each run. Measure cold and warm navigation, time to dashboard ready, initial transferred JS/CSS, largest chunks, heap after idle and after opening heavy panels. Repeat runs and report median and range. Do not compare dev-server timings directly with production.

## Verification matrix
| Surface | Required checks |
| --- | --- |
| Local Windows | Full runtime, providers, persistence, old and new menus |
| Pages admin | Dashboard, six workspaces, direct routes, reload, service worker and stale chunks |
| Public demo / Android PWA | Navigation, install, demo-only boundaries |
| Codespaces | Dev startup, dashboard and onboarding |
| CI | Typecheck, lint, tests, browser smoke; keep generated Wiki sync outside required gates |

## Next steps
P1 measure and reduce initial load; P2 profile bootstrap and DI; P3 heavy panels and dependencies; P4 memory and IndexedDB; P5 mobile and public demo; P6 repeat measurements and regression checks. No feature removal or broad architectural rewrite. Make small changes on main with CI verification; record evidence and remaining uncertainty.
