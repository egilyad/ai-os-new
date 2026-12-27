# Pass50 — Navigation Projection vs Router Route-Set Reconciliation

- Date: 2026-12-28
- Repository: `egilyad/ai-os-new`
- Branch: `main`
- Status: read-only source audit
- Runtime changes: none

## Purpose

Reconcile the static navigation composition, the filtered navigation projection, and the route set emitted by `AppRoutes`. Preserve the full 281-feature inventory and distinguish top-level menu entries from passport, compatibility, and dynamic plugin routes.

## Result

**All 281 canonical features are present in the static navigation composition.** The source-derived count is:

| Source | Entries |
|---|---:|
| Core sections, explicit items | 89 |
| System sections | 36 |
| Content sections | 97 |
| Technique navigation items | 58 |
| Component Registry | 1 |
| **Total** | **281** |

The set matches the Pass47 281-row canonical manifest: missing IDs **0**, extra IDs **0**, duplicate IDs in the extracted item set **0**. Pass48 separately confirmed renderer coverage for all 281 canonical routes.

Dashboard is a special root route `/`; it is included in the 281 total.

## How the surfaces are built

### Navigation projection

`src/route-registry.tsx:getNavigationSections()` combines static `NAV_SECTIONS` with `getPluginNavSections()`. It removes duplicate item IDs and duplicate normalized paths, then removes empty sections. It does not filter by implementation readiness or a planned status.

### Router

`src/routes.tsx:AppRoutes` builds primary routes directly from raw `NAV_SECTIONS`, not from `getNavigationSections()`. For each item other than Dashboard, a route is emitted when `PANEL_COMPONENTS[item.id]` exists or `item.componentId` exists. Pass48 verified all 281 canonical items have a renderer path.

The root Dashboard is registered separately. Eight visible component passports create separate `/components/{passportId}` detail routes. Plugin routes are separately read from `PluginHost.listPanels()` and use `/plugin/{panelId}`.

## Findings

1. **Navigation projection and router use different source expressions.** The menu projection filters duplicate IDs and normalized paths, while `AppRoutes` uses raw `NAV_SECTIONS`. Pass49 found zero current canonical path collisions, so current canonical parity is intact. This is a future divergence risk, not a current missing-feature defect.
2. **404 suggestions omit dynamic plugin panels.** `NotFound` searches only `NAV_SECTIONS`; plugin panels can be visible in the navigation projection and routable, but are absent from 404 suggestions.
3. **Menu visibility is not implementation readiness.** The navigation projection does not filter planned status or passport readiness. A visible route must not be represented as proof that its implementation is complete.
4. **Plugin initialization has a source-level asymmetry.** `getPluginNavSections()` catches an early `ServiceNotRegisteredError` and returns an empty section; `getPluginPanelRoutes()` has no matching catch. This is not a reproduced runtime failure because tests/browser verification were not run.
5. **Passport details are a separate surface.** Eight passport records currently have `statuses.menu: visible` and generate detail URLs. They are not extra top-level canonical feature entries; Component Registry remains the top-level menu entry.

## Route compatibility inventory

Preserve the Pass49 compatibility surface unchanged:

- 8 passport detail routes
- 7 redirects
- 17 nested routes
- 2 legacy direct routes
- Dynamic `/plugin/{panelId}` routes

The static declared route-record baseline remains 315 (281 canonical + 8 passport + 7 redirects + 17 nested + 2 legacy). Dynamic plugin routes are not included in that static count.

## Recommendations — not approved implementation

- Use one shared validated static route-set projection for navigation and route construction, or apply the same validator before route construction.
- Decide separately whether 404 suggestions should include plugin-contributed entries.
- Keep menu visibility, route reachability, passport visibility, and implementation readiness as separate dimensions.
- Preserve all 281 canonical features and every compatibility route family. No feature removal, merging, or new canonical URL is proposed by this audit.

## Verification boundary

- Source files were read from `main`.
- Runtime/source code unchanged.
- Tests, build, CI, and browser E2E were not run.
- This is a static source reconciliation, not proof of rendered browser behavior.

## Next

Pass51 — Navigation Surface Ownership and Reachability Matrix.
