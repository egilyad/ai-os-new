# WP-01 Feature → Route → Panel Renderer Verification — Pass 48

Date: 2026-12-28  
Branch: `main`  
Status: read-only source audit; no runtime changes.

## 1. Result

All 281 canonical rows resolve to a renderer branch in the current source-level route builder.

| Renderer class | Rows |
|---|---:|
| Ordinary panel-map routes | 222 |
| Generated technique routes | 58 |
| Special root Dashboard | 1 |
| ComponentInfoPage fallback | 0 |
| Missing renderer | 0 |
| **Total** | **281** |

The panel source reconciles to 232 explicit `PANEL_COMPONENTS` keys plus 58 generated technique mappings = 290 unique keys. Ten keys are outside the canonical 281 inventory. Dashboard is the one canonical feature without an ordinary panel key because it uses the special root route.

## 2. Actual route selection order

The decisive logic is in `src/routes.tsx`:

1. `/` is registered separately as `DashboardWrapper → DashboardPanel`.
2. For each primary nav item other than dashboard, the route builder first reads `PANEL_COMPONENTS[item.id]`.
3. If the panel exists, it renders that panel (lazy entries through `PanelLoader`; non-lazy entries through `ErrorBoundary`).
4. Only when the panel is absent and `item.componentId` exists does it render `ComponentInfoPage(componentId)`.
5. If neither exists, the route is omitted.

The technique bundle is spread into `PANEL_COMPONENTS`; all 58 technique keys therefore follow the same primary route builder.

This precedence matters: `componentId` metadata does not override a matching panel-map entry.

## 3. Passport and alias separation

- Eight passport detail URLs are registered separately as `/components/{passportId}`, subject to `statuses.menu !== 'hidden'`.
- `/components` is the Component Registry page.
- Seven `component-*` panel aliases are compatibility/alternate panel keys, not additional canonical feature IDs.
- Three auxiliary panels (`model-distillation`, `deploy`, `health-sla`) are also outside the 281 canonical feature inventory.

## 4. Coverage boundaries

- All 281 rows have a source-confirmed renderer branch: 222 ordinary panel-map routes, 58 technique routes and one special Dashboard route.
- Some route metadata also has `componentId`, but a matching panel-map entry takes precedence; the passport fallback branch is not used for those rows.
- This does not prove every lazy import resolves successfully or that every panel mounts without runtime errors.
- Redirects, nested aliases and legacy direct routes remain their own compatibility inventory from Pass45.
- Plugin routes remain dynamic and depend on actual PluginHost registration.
- Feature readiness and passport implementation status remain separate from route availability.

## 5. Verification

Inspected `src/routes.tsx`, the three static route registry files, `src/route-imports.ts`, the technique panel bundle, component passport registry, Pass20 manifest and Pass47 matrix.

No source code changed. No tests, build, CI or browser E2E were run.

## 6. Next pass

Pass49 will audit duplicate/colliding canonical paths, normalized path behavior, aliases and the relationship between canonical paths and redirects before any route resolver implementation is approved.
