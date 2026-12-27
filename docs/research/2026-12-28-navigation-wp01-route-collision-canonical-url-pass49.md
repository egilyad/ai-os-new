# WP-01 Route Collision, Alias & Canonical URL Audit — Pass 49

Date: 2026-12-28  
Branch: `main`  
Status: read-only source audit; no runtime changes.

## 1. Result

<badge color="success">0 static path collisions</badge>

The audit reconciled 315 statically declared route records:

| Route family | Count |
|---|---:|
| Canonical feature routes | 281 |
| Component passport detail routes | 8 |
| Redirect routes | 7 |
| Nested routes | 17 |
| Legacy direct routes | 2 |
| **Total** | **315** |

There are zero exact path collisions across these static route families and zero canonical collisions after applying the current leading-slash normalization rule. All non-Dashboard canonical paths follow the `/{featureId}` convention. Dashboard remains the special `/` route.

The current canonical inventory also has no static feature inside the dynamic `/plugin/{panelId}` or `/components/{passportId}` namespaces.

## 2. Redirect target integrity

All seven redirects have a resolvable destination:

| Old URL | Destination | Destination type |
|---|---|---|
| `/dashboard` | `/` | Canonical |
| `/events` | `/timeline` | Legacy direct |
| `/message-search` | `/chat` | Canonical |
| `/chat-export` | `/chat` | Canonical |
| `/debate-runtime` | `/debate?mode=runtime` | Canonical `/debate` + query |
| `/topic-suggester` | `/topics` | Canonical |
| `/debates/live` | `/debates/arena` | Nested route |

The `/events` redirect still points to `/timeline`, despite a nearby source comment describing `/logs`. This is a documentation mismatch, not a missing target; the existing redirect should be preserved until a separate migration decision is made.

## 3. Normalization behavior

Source: `src/shared/utils/normalize-app-route.ts`.

The helper:
- trims surrounding whitespace;
- removes all leading slashes;
- adds exactly one leading slash;
- maps an empty result to `/`.

It does **not**:
- remove trailing slashes;
- normalize letter case;
- parse or normalize query strings or hashes;
- decode or canonicalize URL encoding;
- resolve aliases;
- check route uniqueness.

Examples:

| Input | Normalized output |
|---|---|
| ` /assistant ` | `/assistant` |
| `assistant` | `/assistant` |
| `///assistant` | `/assistant` |
| `/assistant/` | `/assistant/` |
| `/Assistant` | `/Assistant` |
| `/assistant?tab=x` | `/assistant?tab=x` |
| `/assistant#panel` | `/assistant#panel` |
| `//assistant//` | `/assistant//` |
| whitespace only | `/` |

`routes.tsx` does not set a `caseSensitive` prop. Actual case/trailing-slash matching behavior belongs to React Router and was not browser-tested here; the helper itself does not canonicalize those variants.

## 4. Important architecture finding

**The navigation projection's path deduplication does not protect the router.**

- `getNavigationSections()` filters duplicate IDs and normalized paths.
- `AppRoutes` constructs primary routes directly from `NAV_SECTIONS`, not from `getNavigationSections()`.
- The development guard in `route-registry.tsx` checks duplicate navigation IDs, but not duplicate route paths.

There are no collisions today. However, a future duplicate path could be hidden from the sidebar projection while still being emitted by the route builder. A shared route-set validator should be considered before implementing the new navigation shell. This is a recommendation for a later implementation step, not an approved code change.

## 5. Compatibility boundaries

Preserve without alteration during menu reorganization:
- all seven redirects;
- all 17 nested routes;
- both legacy direct routes;
- all eight passport detail URLs;
- dynamic plugin URLs, subject to PluginHost registration.

`/search` remains unregistered and is not silently added by this audit. The Search Center decision remains open.

## 6. Verification

Inspected:
- `src/routes.tsx`
- `src/route-registry.tsx`
- `src/shared/utils/normalize-app-route.ts`
- `src/plugin-panels.tsx`
- Pass20 migration manifest, Pass45 route compatibility report and Pass48 renderer matrix.

No source code changed. No tests, build, CI or browser E2E were run.

## 7. Next pass

Pass50 will reconcile the exact route set emitted by `AppRoutes` against the route set shown by `getNavigationSections()`, including the special, passport, plugin, redirect, nested and legacy route families. This will establish the safe boundary for the new navigation shell.
