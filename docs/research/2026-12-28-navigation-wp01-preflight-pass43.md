# Navigation WP-01 Preflight — Pass 43

**Date:** 2026-12-28  
**Branch:** `main`  
**Mode:** read-only repository audit; documentation-only write  
**Decision status:** evidence gathered; no runtime implementation authorized

## Executive result

The repository has enough explicit source seams to implement a read-only Descriptor Projector, but the projector must not import the current route aggregator or invoke plugin lifecycle services directly.

The safe boundary is **input snapshots in, plain DTOs out**:
- the projector accepts already-obtained, typed snapshots for static navigation, technique metadata, component passports, panel bindings, and currently registered plugin panels;
- it performs only deterministic mapping, normalization, and validation;
- it does not call `pluginHost`, `PluginRegistry`, `PluginLoader`, DI, lazy loaders, React components, or browser storage.

A direct import of `src/route-registry.tsx` is not an acceptable pure-projector dependency: it imports the kernel singleton `pluginHost`, plugin route helpers, and normalization utilities. Route metadata itself is TSX-shaped and carries ReactNode icons. The technique bundle also creates React.lazy component descriptors at module evaluation. These are manageable as *upstream snapshot sources*, but should not enter serializable DTOs.

## Evidence inspected on main

| Source | Observed contract | Preflight consequence |
|---|---|---|
| `src/types/routing.ts` | `RouteMeta`: id, optional path, labelKey, ReactNode icon, color, optional lazy/featureFlag/experimental/status/componentId/label. | DTO adapter must whitelist scalar fields; exclude icon and functions/components. |
| `src/route-registry.tsx` | Composes CORE/SYSTEM/CONTENT sections; imports `pluginHost` and `pluginPanelPath`; `getPluginNavSections()` reads live host panels; `getNavigationSections()` silently filters duplicate IDs and normalized paths. | Do not import this aggregator in pure projector. Duplicate filtering is not a substitute for diagnostics. |
| `src/route-registry-core.ts`, `-system.ts`, `-content.ts` | Static arrays of `NavSection`; core imports `TECHNIQUE_NAV_ITEMS`. | These are static source declarations, but TSX/React-shaped metadata must be reduced to plain values before serialization. |
| `src/route-imports.ts` | Top-level React.lazy declarations and `PANEL_COMPONENTS`; imports `TECHNIQUE_PANEL_COMPONENTS`. | Never enumerate component values into DTOs; project only known panel keys / symbolic bindings. |
| `src/components/TechniquePanels/technique-panels-bundle.tsx` | `TECHNIQUE_PANEL_COMPONENTS` maps technique IDs to React components via `lazyTechnique`; `TECHNIQUE_NAV_ITEMS` separately declares route metadata. | Technique identity and panel-key inventory can be read from an explicit snapshot; do not serialize lazy components or import their behavior. |
| `src/component-registry/registry.ts` | `COMPONENT_REGISTRY` is a readonly record of passport objects; its maintenance note explicitly separates passport metadata from route metadata. | Passport adapter can accept passport snapshots; preserve independent componentId/featureId identities. |
| `src/component-registry/selectors.ts` | `listComponentPassports()` returns `Object.values(COMPONENT_REGISTRY)`. | Selector is a read-only source seam; projector should receive its result, not own registry access. |
| `src/kernel/services/plugins/plugin-registry.ts` | Registry supports list/listActive/get; register/activate/unregister mutate state and may persist/emit events. | No lifecycle methods in projector. If availability is required, accept an already-computed status snapshot. |
| `src/kernel/services/plugins/plugin-host.ts` | `listPanels()` reads currently registered panels; register/unregister methods mutate host maps. | Snapshot may be supplied by an outer adapter; projector must not own or mutate PluginHost. |
| `src/kernel/services/plugins/plugin-loader.ts` | `load()` validates, registers, registers tools/subscriptions/MCP/services, then activates; `unload()` unregisters host contributions and registry entry. | Plugin loading is lifecycle activation, categorically outside descriptor projection. |
| `src/plugin-panels.tsx` | Dynamic routes use PluginHost panels and `/plugin/<panel-id>`; frame renders iframe entry. | Keep plugin panel contribution descriptors separate from static features and route compatibility. |

## Important source-chain findings

### Static navigation

The static source chain is:
`route-registry.tsx` → `route-registry-core.ts` + `route-registry-system.ts` + `route-registry-content.ts` + passport section.

The aggregate also adds dynamic plugin navigation by querying `pluginHost.listPanels()`. The aggregate is therefore not a pure data module. In addition, `getNavigationSections()` filters duplicate IDs and normalized paths rather than returning collision diagnostics. The new projector must preserve raw candidates and report collisions itself; it must not rely on that filtered view.

### Technique catalog

The technique bundle contains two related but distinct structures:
- `TECHNIQUE_NAV_ITEMS`: route-like display metadata;
- `TECHNIQUE_PANEL_COMPONENTS`: React.lazy component map.

The descriptor source must use technique identity and explicit route metadata, while panel binding is a separate symbolic relation. Do not infer feature IDs from panel keys. Avoid making the projector import React.lazy values.

### Component passports

`COMPONENT_REGISTRY` is a dedicated identity/evidence/lifecycle registry. Its own maintenance comment says route metadata remains in route-registry. Passport menu visibility (`statuses.menu`) is not a route, implementation-readiness, or workspace-ownership signal. Keep these dimensions separate.

### Plugin contributions

The confirmed chain is:
`PluginManifest.contributes.panels` → `PluginLoader.load()` → `PluginHost.registerPanels()` (through host integration) → `PluginHost.listPanels()` → plugin navigation/routes.

The inspected `PluginLoader.load()` excerpt directly registers tools, subscriptions, MCP servers, and services, then activates the registry. The panel registration call is not in that visible loader body; do not claim that the loader itself currently calls `registerPanels()`. The host exposes the panel registration API and the navigation reads the host panel map. A later focused trace should locate the exact caller that connects manifest panels to `registerPanels()`.

Plugin panel IDs are host-global keys; the host detects duplicate panel IDs within a manifest and cross-manifest collisions. The nav ID is namespaced as `plugin:<panelId>`, but the URL is `/plugin/<panelId>`. The descriptor should retain both plugin manifest ownership and panel identity. Availability should be captured from the already-registered panel snapshot, not inferred from manifest registration alone.

## Safe projection boundary

**Allowed projector inputs (plain snapshots):**
1. Static navigation candidates: section ID plus route scalar fields.
2. Technique candidates: technique ID, category/priority if required, route scalar fields, and an explicit symbolic panel key.
3. Passport candidates: passport ID, menu visibility, implementation status, and evidence refs needed by the contract.
4. Panel binding candidates: canonical feature ID → symbolic panel key, plus source kind.
5. Plugin panel candidates: plugin manifest ID, panel ID, title key/label, entry reference (if allowed by DTO policy), and observed active/registered availability.

**Projector may:**
- map source snapshots into the Pass42 DTO contracts;
- normalize only fields whose normalization rule is explicit;
- retain diagnostics for duplicate IDs, duplicate paths, unresolved passport references, missing panel bindings, and plugin collisions;
- return stable, deterministic, serializable output.

**Projector must not:**
- import `src/route-registry.tsx`, `src/routes.tsx`, or `src/route-imports.ts`;
- import React component values or invoke React.lazy;
- query `pluginHost`, PluginRegistry, or DI on its own;
- call PluginLoader load/unload/reload, registry register/activate/deactivate/unregister, or host register/unregister methods;
- read/write Dexie, localStorage, sessionStorage, or network resources;
- mutate any source registry or alter route/menu behavior.

## Exact minimal implementation file plan (proposed, not authorized)

| File | Responsibility |
|---|---|
| `src/navigation-descriptors/types.ts` | Plain serializable DTO and snapshot input types; no React imports. |
| `src/navigation-descriptors/projector.ts` | Pure mapping from explicit snapshot arguments to DescriptorSnapshotV1. |
| `src/navigation-descriptors/validators.ts` | Pure validation and diagnostic generation; no source imports. |
| `src/navigation-descriptors/normalize.ts` | Deterministic route/key normalization helpers, only if not folded into validators. |
| `src/navigation-descriptors/adapters/static-navigation.ts` | Whitelist scalar route fields from caller-provided navigation snapshots. |
| `src/navigation-descriptors/adapters/techniques.ts` | Convert technique metadata and explicit symbolic panel-key mappings. |
| `src/navigation-descriptors/adapters/passports.ts` | Convert passport identity/status/evidence fields. |
| `src/navigation-descriptors/adapters/plugins.ts` | Convert caller-provided registered plugin-panel snapshots; no PluginHost import. |
| `src/navigation-descriptors/__tests__/projector.test.ts` | Positive vectors, count reconciliation, determinism, immutability. |
| `src/navigation-descriptors/__tests__/validators.test.ts` | Negative vectors, collision and unresolved-binding diagnostics. |
| `src/navigation-descriptors/__tests__/serialization.test.ts` | JSON-safe DTO guard: reject functions, React elements/components, DOM values, cycles. |

This is the smallest cleanly separated plan. If source adapters need imports from current TSX registries, keep those imports in a later, explicitly reviewed composition layer—not in the pure projector. The composition layer's import graph must be checked separately for side effects.

## Test plan and acceptance

1. Use the Pass42 seven positive fixtures and twelve negative fixtures unchanged as baseline test cases.
2. Verify the audited inventory totals against the same explicit snapshot used for the run: 222 static features + 58 generated techniques + 1 Component Registry navigation entry = 281 canonical entries.
3. Verify the expected panel mapping reconciliation: 232 explicit panel keys plus 58 technique panel mappings = 290 unique mappings, without assuming every feature has a one-to-one route.
4. Verify the eight passport identities independently of the 281 feature count.
5. Verify duplicate candidates are reported, not silently dropped.
6. Verify root dashboard special handling and legacy/redirect route compatibility are not fabricated from feature IDs.
7. Verify plugin snapshots are distinct from static features and carry manifest ownership.
8. Freeze input objects before projection and assert deep immutability.
9. Project identical snapshots twice and assert byte-stable JSON output.
10. Assert DTO output contains no functions, React elements/components, DOM objects, cyclic references, or lazy module values.

No build, test suite, or CI run was performed in this read-only preflight.

## Remaining uncertainties / blockers

- Exact caller wiring `PluginManifest.contributes.panels` into `PluginHost.registerPanels()` still needs a targeted call-site search. The inspected loader body does not establish that edge.
- The exact panel-map export shape and all panel keys should be re-read from the current full `route-imports.ts` before implementation.
- The current static route declarations are TS/TSX modules with ReactNode icons. A pure projector can be isolated now, but a side-effect-free source composition adapter may require a future extraction of plain metadata. That extraction is not part of this preflight.
- Route compatibility (redirects, nested routes, legacy direct routes, passport detail routes, root dashboard) is authored in `routes.tsx` and related route modules. It must be snapshotted separately; it is not safely derivable from NAV_SECTIONS alone.

## Pass43 conclusion

**WP-01 is feasible as a pure snapshot projector, but not as a projector that directly imports and traverses the current runtime route aggregator.** The implementation plan should begin with the DTO types, pure projector, validators, and fixture-driven tests. Source acquisition/composition must remain an explicit outer boundary. Plugin panel activation and route compatibility remain separate source concerns.

No source code, registry, route, UI, storage, plugin lifecycle, CI, or Wiki workflow was changed in this pass.
