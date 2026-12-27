# Navigation WP-01 Targeted Trace — Pass 44

**Date:** 2026-12-28  
**Branch:** `main`  
**Mode:** read-only source trace + documentation-only write  
**Runtime implementation:** not authorized; no source code changed

## Executive result

Pass 44 confirms the exact panel-key arithmetic from the current source:

- `PANEL_COMPONENTS` has **232 explicit, unique keys**.
- `TECHNIQUE_PANEL_COMPONENTS` has **58 unique technique keys**.
- The explicit and technique key sets have **zero overlap**.
- Combined total: **290 unique panel keys**, with no duplicate key found in either set or their union.

The plugin-panel registration path has an important unresolved implementation gap:

- `PluginHost.registerPanels(manifest)` exists and `getPluginNavSections()` reads `pluginHost.listPanels()`.
- But `PluginLoader.load()` does not call `registerPanels()`; its host dependency type does not even declare that method.
- `PluginLoader.unload()` delegates to `host.unregisterAll()`, which *does* remove registered panels.
- The inspected plugin integration test manifest has tools/subscriptions/MCP contributions but no panel contribution, and its test does not exercise panel registration.
- `PluginManagerPanel` loads manifests through `pluginLoader.loadFromJson()`.

Therefore, in the traced built-in path, manifest panel contributions can be persisted/activated in PluginRegistry without being made visible to PluginHost navigation. The host API can register panels when called directly, but the current loader path does not wire it. This is a source-level finding, not a claim that no external/custom caller can ever invoke the host API.

## 1. Exact panel inventory

Parsed the literal object keys from the current `main` source declarations. Component values were not evaluated.

| Source | Keys | Unique | Duplicate keys |
|---|---:|---:|---:|
| `src/route-imports.ts` → `PANEL_COMPONENTS` literal entries | 232 | 232 | 0 |
| `src/components/TechniquePanels/technique-panels-bundle.tsx` → `TECHNIQUE_PANEL_COMPONENTS` | 58 | 58 | 0 |
| Combined effective key set | **290** | **290** | **0** |

The explicit 232-key map includes `...TECHNIQUE_PANEL_COMPONENTS` as a spread, so the 232 literal-key count is not the effective total by itself. Adding the 58 separately declared technique keys gives 290.

The two key sets have no intersection. This reconciles the previously reported 290 panel mappings at the source-key level. It does **not** establish that every canonical feature has exactly one panel key: special renderers, aliases, auxiliary panels, and route-only entries remain separate cases.

### Component-prefixed keys

The explicit map contains nine keys beginning with `component-`:

- `component-registry` — the Component Registry page binding;
- `component-stochastic-exclusion-search`;
- `component-role-stochastic-search`;
- `component-concept-blending`;
- `component-knowledge-gap-discovery`;
- `component-enriched-knowledge`;
- `component-topic-research-system`;
- `component-agent-presence-system`;
- `component-ai-graph-builder`.

The latter eight correspond to the eight passport aliases previously inventoried. They are panel aliases, not eight extra canonical feature identities.

### Explicit auxiliary keys confirmed

The map includes `model-distillation`, `deploy`, and `health-sla`. Their presence in the panel map does not by itself create canonical navigation features.

## 2. Plugin panel call-site trace

### Contracts and APIs

- `src/kernel/contracts/plugin.ts`: `PluginPanelContribution` is `{ id, titleKey?, entry }`; manifests expose optional `contributes.panels`.
- `src/kernel/services/plugins/plugin-host.ts`: `registerPanels(manifest)` maps panel contributions to host records carrying `id`, `titleKey`, `entry`, and `manifestId`; duplicate panel IDs are reported as conflicts.
- The same host exposes `listPanels()`, `unregisterPanels()`, and `unregisterAll()`.

### Loader path

`src/kernel/services/plugins/plugin-loader.ts` was inspected in full.

Its `PluginLoaderDeps.host` contract includes:
- `registerTools`;
- `unregisterTools`;
- `registerSubscriptions`;
- `registerMcpServers`;
- `registerServices`;
- `unregisterAll`.

It does **not** include `registerPanels`.

The `load()` sequence is:
1. validate manifest;
2. check optional tool permissions;
3. `registry.register(manifest)`;
4. register tools;
5. register subscriptions;
6. register MCP servers;
7. register services;
8. `registry.activate(manifest.id)`.

There is no `registerPanels(manifest)` call in this sequence.

The `unload()` path calls `host.unregisterAll(id)`. The host's `unregisterAll()` includes `unregisterPanels(manifestId)`, which means cleanup is wired for panels even though the corresponding loader registration is not.

### Built-in UI and route path

- `src/components/PluginManagerPanel/PluginManagerPanel.tsx` calls `pluginLoader.loadFromJson(manifestText)` to load a user-provided manifest.
- `src/route-registry.tsx` builds dynamic plugin nav items by calling `pluginHost.listPanels()`.
- The generated nav ID is `plugin:<panelId>`; the path is `/plugin/<panelId>`.
- `src/plugin-panels.tsx` resolves those paths and reads the panel record from PluginHost to render the sandboxed iframe.
- `src/kernel/instances/services-core.ts` exposes `pluginRegistry`, `pluginHost`, and `pluginLoader` as lazy service references. This is not itself a manifest-to-panel registration bridge.
- `src/kernel/services/plugins/plugin-integration.test.ts` exercises loader lifecycle for tools, subscriptions and MCP. Its manifest does not include `contributes.panels`, and the test does not assert that a panel becomes registered.

### Finding classification

**Confirmed:** the built-in PluginLoader does not register manifest panels in the inspected `main` implementation.

**Confirmed:** dynamic plugin navigation depends on the PluginHost panel map, not directly on PluginRegistry manifests.

**Not established:** whether a separate runtime composition module or external caller invokes `PluginHost.registerPanels()` in some deployment. The repository code search endpoint returned no usable code matches, so this pass does not claim a repository-wide proof of absence beyond the inspected loader, manager, route, service-reference and test paths.

**Impact on Descriptor Projector:** plugin descriptors must be sourced from an observed PluginHost panel snapshot, not from PluginRegistry's manifest list alone. A registered/active manifest with `contributes.panels` is not sufficient evidence that a navigable plugin panel exists.

## 3. Navigation and panel identity boundaries

Keep these identities separate:

1. Canonical feature ID — the navigation function in the 281-feature inventory.
2. Route ID/path — route compatibility and direct navigation surface.
3. Panel key — renderer lookup key in `PANEL_COMPONENTS` or technique map.
4. Passport ID — Component Registry identity.
5. Plugin manifest ID — plugin owner.
6. Plugin panel ID — contributed panel identity; current nav ID/path are derived as `plugin:<id>` and `/plugin/<id>`.

Do not equate any of these solely because their strings happen to match. In particular, `component-*` aliases are panel keys and should resolve to passport/feature identities only through explicit mapping evidence.

## 4. Consequences for the WP-01 adapter plan

The pure projector contract from Pass42 remains valid. The source adapter plan needs one adjustment:

- Static navigation and technique metadata can be provided as explicit snapshots.
- Panel bindings can be supplied as a scalar key inventory extracted from the declarations, without importing or evaluating React component values.
- Passport metadata remains a separate snapshot.
- Plugin contribution input must be the **currently registered PluginHost panel snapshot** plus provenance/availability evidence. Do not synthesize plugin navigation from all registered manifests.

Do not repair plugin lifecycle wiring as part of the navigation projector. That would be a separate plugin-system change with its own approval, tests, conflict policy and rollback plan.

## 5. Updated exact implementation boundary

The previously proposed isolated module files remain appropriate:
- `src/navigation-descriptors/types.ts`
- `src/navigation-descriptors/projector.ts`
- `src/navigation-descriptors/validators.ts`
- `src/navigation-descriptors/normalize.ts`
- `src/navigation-descriptors/adapters/static-navigation.ts`
- `src/navigation-descriptors/adapters/techniques.ts`
- `src/navigation-descriptors/adapters/passports.ts`
- `src/navigation-descriptors/adapters/plugins.ts`
- three focused test files under `src/navigation-descriptors/__tests__/`.

For the first implementation slice, the adapters should accept snapshots as arguments. Do not create a composition module that imports the current route aggregator, plugin singletons, or React component map until its import graph is separately reviewed.

## 6. Verification

| Check | Result |
|---|---|
| Explicit `PANEL_COMPONENTS` keys | 232 |
| Technique panel keys | 58 |
| Combined unique keys | 290 |
| Overlap between explicit and technique keys | 0 |
| Duplicate keys in combined set | 0 |
| Component-prefixed explicit keys | 9 (1 registry page + 8 passport aliases) |
| Auxiliary examples | 3 confirmed |
| PluginLoader calls `registerPanels` | No |
| PluginLoader host contract exposes `registerPanels` | No |
| Dynamic nav reads PluginHost panel snapshot | Yes |
| Build/tests/CI executed | No |
| Runtime files changed | No |

This was a source inspection and literal-key parse; no project build or test command was run.

## Pass44 conclusion

**Panel-key inventory is now source-reconciled at 290/290. Plugin panel lifecycle is not source-reconciled as a complete active path:** the PluginHost API and dynamic route reader exist, but the built-in loader path does not register panel contributions. The descriptor projector must report only observed host registrations and must not treat manifest presence as route availability.

Next safe step: Pass45 — route compatibility source trace and canonical feature ↔ route ↔ panel reconciliation, still read-only. Plugin lifecycle wiring remains a separate explicitly approved workstream.
