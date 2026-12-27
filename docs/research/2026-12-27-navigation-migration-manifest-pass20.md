# Canonical navigation migration manifest — pass 20

Date: 2026-12-27. Audit and planning only; no runtime changes.

## Result

A unified manifest has been assembled from the previously audited 281-feature inventory and reconciled against the current route, panel, passport, redirect and plugin sources.

- **281 canonical feature entries:** 222 static nav entries, 58 generated techniques and one Component Registry nav entry.
- **8 component passports:** each has a generated detail URL while its menu status is not hidden.
- **290 unique panel-map identities:** 232 explicit keys plus 58 generated technique mappings.
- **10 panel keys outside the 281 canonical inventory:** eight passport-panel aliases (one is already represented in the canonical inventory) and three extra tools; note the alias count overlaps the inventory and should not be added to the feature count.
- **7 redirects, 17 nested compatibility routes and 2 legacy direct routes.**
- Plugin routes are runtime-dependent and are recorded separately.
- Dashboard is a special renderer at `/`, not a `PANEL_COMPONENTS.dashboard` entry.

The machine-readable manifest is `docs/research/2026-12-27-navigation-migration-manifest-pass20.json`.

## Six-workspace ownership

The canonical feature list retains the pass-15 proposed ownership distribution:

| Workspace | Feature IDs |
|---|---:|
| Workspace | 32 |
| Cognitive Lab | 131 |
| Agents | 24 |
| Knowledge | 18 |
| Engineering | 32 |
| Administration | 44 |
| **Total** | **281** |

This is a proposed ownership map, not a statement that all 281 destinations should become visible sidebar links. The six workspaces are containers; their internal tabs and tools are to be designed separately.

## Reconciliation details

### Feature IDs and panel map

The route inventory contains 281 IDs. Current navigation source files contain 222 static IDs; generated techniques contribute 58; the Component Registry nav entry is included among the static IDs. The dashboard is included as a feature identity but rendered separately.

The current explicit `PANEL_COMPONENTS` map has 232 written keys. The technique bundle contributes another 58. There are 290 unique panel keys across both sources. Only the dashboard inventory ID lacks a panel-map entry, by design.

The ten panel-map keys outside the canonical inventory are:
- Seven component-prefixed aliases other than `component-enriched-knowledge` (that one is already an inventory ID).
- `model-distillation`, `deploy`, and `health-sla`.

The eight passport panel aliases and their explicit target IDs are preserved in the JSON manifest. Several passport `implementation.panelId` values differ from the passport ID; never infer these mappings by naming convention.

### Component passports

All eight current passport records have `statuses.menu = 'visible'`. The route builder generates `/components/{passportId}` independently of the top-level nav entry. A visible passport detail route is not equivalent to a separate sidebar item.

### URL compatibility

- Redirects: `/dashboard`, `/events`, `/message-search`, `/chat-export`, `/debate-runtime`, `/topic-suggester`, `/debates/live`.
- Nested debate routes: 7.
- Nested diagnostics routes: 6.
- Nested services routes: 4.
- Legacy direct routes: `/chat-admin`, `/timeline`.
- Plugin paths are created at runtime through the plugin panel route builder and are not part of the fixed 281 count.

One comment in `routes.tsx` describes the old `/events` route as replaced by `/logs`, while the actual redirect sends `/events` to `/timeline`. The implementation is the compatibility source of truth for this manifest; the comment should be reconciled in a later code change, not silently “corrected” in this audit.

### Special extra panels

| Panel | Proposed owner | Current capability note |
|---|---|---|
| `model-distillation` | Cognitive Lab | UI/service exist; job progress is simulated, no real distillation API call. |
| `deploy` | Engineering | Default deploy workflow is MOCK; Phase 57 local bundle is a separate capability. |
| `health-sla` | Administration | Evaluation reads live provider tracker metrics; service still has a deprecated MOCK annotation and has dedicated tests. |

## Route-builder behavior that migration must preserve

1. Dashboard renders through `DashboardWrapper` at `/`.
2. Primary routes are generated from `NAV_SECTIONS`.
3. A primary nav item with neither a panel component nor `componentId` is skipped.
4. A `componentId` entry renders `ComponentInfoPage`.
5. Passport detail routes are generated separately from `listComponentPassports()`.
6. Plugin routes are generated separately from `getPluginPanelRoutes()`.
7. Redirects, nested aliases and legacy routes are explicit route declarations.

## Implementation gates

Before changing the shell, add automated checks for:
- one canonical owner per feature;
- every nav ID resolves, with the explicit dashboard exception;
- every panel-map key has a declared disposition;
- all 58 techniques are represented and preserve priority;
- all passport detail routes remain valid;
- all compatibility routes preserve their exact target and query string;
- plugin panels remain discoverable, with an explicit visible fallback for missing owner metadata;
- menu visibility, passport visibility and implementation readiness remain independent statuses.

## Remaining risks

- Plugin fallback ownership is proposed but not enforced in current sources.
- Passport IDs and panel IDs are not uniformly identical.
- Three extra panel tools have different execution readiness; do not flatten them into one “implemented” state.
- The ownership counts do not define final sidebar density or tab layout.

## Next pass — pass 21

Review the six proposed workspace boundaries against user journeys and cross-workspace flows. For each workspace, identify its home screen, primary tabs, secondary tools, shared objects and cross-links. Keep the 281 feature identities intact; produce a reversible screen-and-tab structure without modifying runtime code.
