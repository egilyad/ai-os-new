# Three-layer route reconciliation — pass 17

Date: 2026-12-27. Read-only source audit; documentation only.

## Scope and sources

Inspected on `main`:
- `src/route-registry-core.ts`
- `src/route-registry-system.ts`
- `src/route-registry-content.ts`
- `src/route-registry.tsx`
- `src/route-imports.ts`
- `src/routes.tsx`
- pass-15 route inventory JSON

## Reconciliation results

| Layer | Observed count | Notes |
|---|---:|---|
| Static route IDs in the pass-15 inventory | 222 | Includes the dashboard nav identity; dashboard is rendered manually |
| Generated technique IDs | 58 | Added to the menu by `...TECHNIQUE_NAV_ITEMS` and component map by `...TECHNIQUE_PANEL_COMPONENTS` |
| Component passport inventory entry | 1 | Detail routes are generated from `listComponentPassports()` |
| Explicit keys in `PANEL_COMPONENTS` | 232 | Does not include the technique bundle spread |
| Dashboard special route | 1 | `/` uses `DashboardWrapper`, not `PANEL_COMPONENTS.dashboard` |
| Extra explicit component-map keys outside the 281-ID inventory | 10 | See list below |

The 232 count is the number of explicitly written object keys in `PANEL_COMPONENTS`; technique entries are spread in from the separate bundle and must be counted separately. The dashboard is an intentional special case, not a missing implementation.

## Extra component-map keys

Seven component passport / compatibility aliases:
- `component-stochastic-exclusion-search`
- `component-role-stochastic-search`
- `component-concept-blending`
- `component-knowledge-gap-discovery`
- `component-topic-research-system`
- `component-agent-presence-system`
- `component-ai-graph-builder`

Three additional panel keys not represented as ordinary navigation IDs in the inventory:
- `model-distillation`
- `deploy`
- `health-sla`

These three are not automatically dead code. Before any menu migration, determine whether each is intentionally hidden, passport-only, feature-gated, reachable from another panel, or accidentally orphaned. Do not add them to the visible menu by assumption; do not delete them either.

## URL surface in `src/routes.tsx`

### Main route generation
- `/` renders Dashboard separately.
- Primary route elements are generated from `NAV_SECTIONS` and `PANEL_COMPONENTS`.
- Component passport detail URLs are generated as `/components/:passportId` for passports not marked hidden.
- Plugin-contributed routes are generated at runtime by `getPluginPanelRoutes()`.

### Explicit redirects observed
- `/dashboard` → `/`
- `/events` → `/timeline`
- `/message-search` → `/chat`
- `/chat-export` → `/chat`
- `/debate-runtime` → `/debate?mode=runtime`
- `/topic-suggester` → `/topics`
- `/debates/live` → `/debates/arena`

### Explicit nested compatibility routes
- Debate surfaces: `/debates/arena`, `/debates/replay`, `/debates/tournament`, `/debates/history`, `/debates/analysis`, `/debates/graph`, `/debates/topics`.
- Diagnostics surfaces: `/diagnostics/logs`, `/diagnostics/health`, `/diagnostics/system`, `/diagnostics/traces`, `/diagnostics/memory`, `/diagnostics/aquarium`.
- Services surfaces: `/services/keys`, `/services/groups`, `/services/connectors`, `/services/mcp`.
- Legacy standalone routes: `/chat-admin`, `/timeline`.

The route registry also supplies path values for the primary routes, so the explicit JSX `path="..."` scan is not a count of all live routes. Dynamic plugin and passport paths must be treated as runtime-generated.

## Correctness findings

1. The dashboard exception is intentional and should remain explicitly represented in the future route manifest.
2. Technique panels are spread-based. Any static regex inventory of `PANEL_COMPONENTS` will undercount them unless it reads the technique bundle.
3. Component passport aliases are compatibility/registry identities, not necessarily user-facing menu destinations.
4. The three additional panel keys (`model-distillation`, `deploy`, `health-sla`) need an explicit disposition in the next audit.
5. Redirects and nested aliases must remain separate from canonical workspace ownership. A route alias is not a second feature.
6. Legacy routes `/chat-admin` and `/timeline` are still directly routable despite not being ordinary sidebar items.
7. Plugin routes are runtime-dependent and cannot be certified by the fixed 281-ID inventory.
8. The current route builder filters out a primary nav item when it has neither a mapped component nor a `componentId`; future validation must fail visibly on unexpected omissions instead of silently hiding them.

## Required migration contract

Before implementing the six-workspace shell, create one manifest with distinct collections:
- canonical feature entries (one owner each);
- component passport aliases;
- generated technique entries with their priority metadata;
- canonical URL paths;
- redirects and nested compatibility aliases;
- legacy non-menu routes;
- runtime plugin routes and fallback ownership;
- special renderers such as Dashboard.

Add tests for:
- every visible nav ID resolves to a component or a passport renderer;
- every panel-map key has a declared disposition (canonical, alias, internal, legacy, or intentionally hidden);
- all technique IDs are represented;
- route paths and redirect targets resolve;
- no duplicate canonical owner;
- hidden/experimental/status metadata is preserved;
- plugin routes remain discoverable and are never silently dropped.

## Next pass

Pass 18 should resolve the three additional panel keys and the seven component aliases against passport metadata and actual navigation reachability. Then produce the final migration manifest and a reversible implementation sequence. No runtime changes are authorized by this audit.
