# WP-01 Route-to-Feature Coverage Matrix — Pass 46

Date: 2026-12-28  
Branch: `main`  
Status: read-only audit; documentation only; no runtime changes.

## 1. Executive result

The source trace confirms the shape of the current route pipeline, but it does **not** provide a reproducible row-level mapping for all 281 target features. The approved Pass39 workspace plan records counts and ownership totals, not the complete `featureId → workspaceId → tabId` row set. Therefore this pass does not claim 281/281 route coverage.

Two distinct inventories must remain separate:

- **Target feature inventory:** 281 canonical features = 222 static feature IDs + 58 generated technique IDs + 1 Component Registry navigation entry.
- **Panel inventory:** 290 unique panel mappings, independently counted; panel keys are not feature IDs.
- **Passport inventory:** 8 component passports; passport detail paths are a separate route family.
- **Compatibility inventory:** 7 redirects, 17 nested routes, 2 legacy direct routes, plus dynamic plugin routes.

## 2. Reproducible source counts

Directly inspected `route-registry-core.ts`, `route-registry-system.ts`, and `route-registry-content.ts`:

- 242 literal `id:` declarations in those files.
- 20 are section IDs.
- 222 are static feature IDs.
- No duplicate literal feature IDs were found in this extraction.
- `TECHNIQUE_NAV_ITEMS` is spread into the core registry and is defined separately; its panel bundle contains 58 technique IDs.
- `component-registry` is appended by `route-registry.tsx` as the separate Component Registry navigation entry.

The panel source contains literal entries plus composed/spread entries. Pass44's full source trace established 232 explicit `PANEL_COMPONENTS` keys and 58 technique panel keys, for 290 unique mappings. A simple literal-only extraction of the panel object is incomplete and must not be used as the denominator.

## 3. Coverage matrix — what can be proven now

| Feature class | Count | Route source / path rule | Renderer rule | Coverage status |
|---|---:|---|---|---|
| Static registry features | 222 | `NAV_SECTIONS`; `item.path ?? item.id`, normalized | `PANEL_COMPONENTS[item.id]`, otherwise `ComponentInfoPage(item.componentId)`; omitted if neither exists | Registry IDs confirmed; complete row-level route/panel matrix not persisted |
| Generated techniques | 58 | Technique navigation metadata is injected through `TECHNIQUE_NAV_ITEMS`; feature path defaults to technique ID | `TECHNIQUE_PANEL_COMPONENTS[techniqueId]` is merged into the panel map | 58 technique IDs and panel entries confirmed; workspace/tab row mapping not independently persisted |
| Component Registry entry | 1 | `/components` | Component Registry panel | Confirmed as separate navigation entry |
| Passport detail routes | 8 | `/components/{passportId}` | `ComponentInfoPage(passport.id)` | Route family confirmed; registration currently depends on `statuses.menu !== 'hidden'` |
| Plugin contributions | Dynamic | `/plugin/{panelId}` | PluginHost panel snapshot → sandboxed plugin frame | Runtime-dependent; built-in loader registration gap documented in Pass44 |
| Root dashboard | Special | `/` | `DashboardWrapper → DashboardPanel` | Confirmed; no ordinary `dashboard` panel binding required |

**Important:** the first three rows sum to 281 canonical features. Passport details, redirects, nested aliases, legacy routes and plugin routes are additional addressability surfaces; they must not be added to the 281 feature denominator.

## 4. Compatibility route matrix

### Redirects (7)

| From | To |
|---|---|
| `/dashboard` | `/` |
| `/events` | `/timeline` |
| `/message-search` | `/chat` |
| `/chat-export` | `/chat` |
| `/debate-runtime` | `/debate?mode=runtime` |
| `/topic-suggester` | `/topics` |
| `/debates/live` | `/debates/arena` |

### Nested routes (17)

| Path | Renderer |
|---|---|
| `/debates/arena` | panel: debate |
| `/debates/replay` | panel: debate-replay |
| `/debates/tournament` | panel: debate-tournament |
| `/debates/history` | panel: debate-history |
| `/debates/analysis` | panel: debate-analysis |
| `/debates/graph` | panel: argument-graph |
| `/debates/topics` | panel: topics |
| `/diagnostics/logs` | panel: logs |
| `/diagnostics/health` | panel: health |
| `/diagnostics/system` | panel: system-health |
| `/diagnostics/traces` | panel: debugger |
| `/diagnostics/memory` | panel: memory |
| `/diagnostics/aquarium` | panel: aquarium |
| `/services/keys` | direct: ProviderManager |
| `/services/groups` | direct: GroupsPanel |
| `/services/connectors` | direct: ConnectorsPanel |
| `/services/mcp` | direct: MCPPanel |

### Legacy direct routes (2)

| Path | Renderer |
|---|---|
| `/chat-admin` | direct: ChatAdminPanel |
| `/timeline` | direct: EventsTimeline |

## 5. Unresolved coverage dimensions

These are not automatically missing features; they are unproven mappings that need an authoritative row-level manifest and/or runtime tests.

1. **Workspace/tab placement:** Pass39 has the six workspace totals (32/131/24/18/32/44) and 28 tab names, but not a committed 281-row assignment table in the machine-readable artifact inspected here.
2. **Canonical path vs feature ID:** many registry entries use the default `item.id` path; some specify `item.path`. A route must be read from the actual metadata, not reconstructed from a panel key.
3. **Panel fallback:** some features use a component passport via `componentId`; panel-key equality is not a universal rule.
4. **Special/nested renderers:** nested service routes use direct lazy components, while other nested routes resolve through `Panel(key)`. A matrix based only on `PANEL_COMPONENTS` is incomplete.
5. **Plugin routes:** only panels currently registered in PluginHost are addressable. Manifest contribution alone does not prove runtime registration.
6. **Passport visibility:** detail route registration currently follows the menu visibility status; menu visibility and direct addressability are coupled.
7. **Search Center:** `/search` is not registered; this remains an unapproved design decision, not a missing one of the 281 features.

## 6. Required canonical matrix schema

Before implementation, commit a machine-readable manifest with one row per canonical feature and explicit provenance:

| Field | Meaning |
|---|---|
| `featureId` | Stable feature identity from the approved 281 inventory |
| `workspaceId` | One of six canonical workspaces |
| `tabId` | One of 28 canonical tabs |
| `routeKind` | canonical, special-renderer, generated-technique, or component-registry |
| `canonicalPath` | Exact path or explicit null for a non-route surface |
| `panelKey` | Exact panel key or explicit null |
| `rendererKind` | panel, passport, direct, or special |
| `rendererRef` | Exact source symbol / passport ID |
| `sourceRef` | Authoritative source file and declaration |
| `compatibilityRefs` | Aliases/redirects/nested routes that resolve to this feature |
| `coverageStatus` | verified, unresolved, unavailable, or not-applicable |
| `diagnostics` | Stable diagnostic IDs; never silently omit a row |

Validation gates:
- exactly 281 unique feature IDs;
- exactly one workspace and tab per feature;
- 58 generated techniques remain identifiable as techniques within Technique Library;
- Component Registry entry remains separate from the eight passport detail routes;
- panel mappings reconcile independently to 290;
- zero unexplained route collisions;
- every legacy URL resolves to its prior feature/renderer;
- plugin contributions remain a separate dynamic collection.

## 7. Findings and recommended order

- **F46-01 — Missing persisted row-level workspace manifest (high):** aggregate counts cannot prove per-feature ownership or tab assignment.
- **F46-02 — Feature/panel identity separation (high):** route fallback through `componentId` means feature-to-panel mapping is not a simple equality join.
- **F46-03 — Heterogeneous renderer paths (medium):** direct lazy routes and special routes must be explicit matrix rows.
- **F46-04 — Plugin runtime coverage is dynamic (high):** manifest presence is not proof of a registered route.
- **F46-05 — Passport route gating follows menu status (medium):** this couples two separate visibility/reachability dimensions.
- **F46-06 — Search Center remains outside baseline (informational):** do not silently add it to the 281.

Recommended next audit: recover or reconstruct the exact 281-row feature/workspace/tab manifest from the original Pass33 inventory source, then join it to current route metadata and panel bindings. Do not begin route resolver or shell implementation until the row-level join has zero unexplained gaps.

## 8. Verification boundary

Inspected: `src/routes.tsx`, `src/route-registry.tsx`, `src/route-registry-core.ts`, `src/route-registry-system.ts`, `src/route-registry-content.ts`, `src/route-imports.ts`, `src/components/TechniquePanels/technique-panels-bundle.tsx`, Pass39 JSON/Markdown, Pass45 JSON.

No source code changed. No tests, build, CI or browser E2E were run. This is a source-level inventory audit, not runtime route verification.
