# Navigation reorganization — Pass 34: Feature Registry and Plugin Ownership Contract

Date: 2026-12-27
Branch inspected: `main`
Scope: read-only audit of route registry, panel map, component passports and plugin lifecycle. No runtime changes.

## Executive result

The repository currently has several specialized registries, each with a valid but different responsibility:
- Route registry: static navigation sections and dynamic plugin panel navigation.
- Panel map: feature/panel ID to lazy React component.
- Component Registry: component passports, evidence and independent lifecycle/status dimensions.
- PluginRegistry: plugin manifests and inactive/active/error state.
- PluginHost: runtime-registered tools, panels, services, subscriptions and MCP servers.
- Route builder: turns the navigation projection and additional compatibility surfaces into routes.

These registries should not be collapsed into one mutable mega-registry. Pass 34 proposes a read-only unified **Feature Descriptor projection** assembled from the specialized sources. The projection is the navigation/search/workbench contract; each existing registry remains authoritative for its own data.

Important verified findings:
- `NAV_SECTIONS` is composed from CORE, SYSTEM, CONTENT and one Component Registry entry.
- `getPluginNavSections()` derives plugin nav from PluginHost panels. IDs are currently `plugin:<panelId>`; paths are `/plugin/<panelId>`.
- `getNavigationSections()` deduplicates by item ID and normalized path, silently filtering later duplicates.
- Dev-time duplicate check covers static `NAV_SECTIONS` IDs, not dynamic plugin IDs/paths.
- PluginHost globally keys panels by panel ID and rejects cross-plugin collisions; plugin panel route paths also use panel ID alone.
- PluginManifest panel contributions currently carry `id`, optional `titleKey`, and `entry`; there is no workspace, navigation tab, stable feature ID, or owner metadata.
- PluginLoader's declared host port and `load()` path register tools/subscriptions/MCP/services but do not register panels in that path. PluginHost has a separate `registerPanels()` method. The complete panel registration call chain must be traced before implementation; do not assume loader currently wires it.
- Component Registry explicitly documents that it does not replace route, panel, plugin or documentation registries.
- Component passports are linked to navigation through `RouteMeta.componentId`; the current tests require one visible nav entry per passport and verify panel map connections.
- `RouteMeta` currently has navigation-oriented fields, but no canonical workspace/tab owner, feature kind, registry status or plugin owner.
- `normalizeAppRoute` only normalizes leading slash and whitespace; it does not resolve aliases, validate segments, or encode plugin identity.

## 1. Existing registries and source-of-truth boundaries

| Registry | Authoritative for | Must not become authoritative for |
|---|---|---|
| Route registry | Static nav IDs, labels, paths, grouping, UI flags | Component implementation status, plugin manifest lifecycle, domain objects |
| Panel map | Feature/panel ID → lazy component | Navigation ownership, plugin permissions, passport status |
| Component Registry | Passport identity, docs/evidence, implementation/menu statuses | Route generation or panel registration |
| PluginRegistry | Plugin manifest and plugin status | Current rendered route availability by itself |
| PluginHost | Runtime contributions and executable host entries | Canonical workspace ownership unless declared by metadata |
| Route builder | URL-to-renderer compatibility | Canonical feature/domain identity |
| Wiki catalog | Wiki document identity and content metadata | Component or feature registry authority |

No one registry should be made to overwrite another registry's authoritative facts.

## 2. Proposed unified projection: FeatureDescriptorV1

Conceptual read model, not runtime code:

```ts
type FeatureKind =
  | 'workspace-home'
  | 'panel'
  | 'tool'
  | 'library'
  | 'utility'
  | 'plugin-panel'
  | 'component-passport';

type FeatureAvailability =
  | 'available'
  | 'planned'
  | 'experimental'
  | 'plugin-inactive'
  | 'plugin-error'
  | 'plugin-unavailable'
  | 'missing-panel'
  | 'permission-limited'
  | 'deprecated'
  | 'hidden';

interface FeatureDescriptorV1 {
  schema: 1;
  featureId: string;          // stable, namespaced identity
  kind: FeatureKind;
  title: string;              // safe display metadata
  workspaceId: string;       // one canonical navigation owner
  tabId: string;              // one local navigation category
  canonicalRoute?: string;
  aliases?: string[];         // compatibility only, not extra features
  panelId?: string;
  componentPassportId?: string;
  plugin?: { pluginId: string; contributionId: string };
  availability: FeatureAvailability;
  source: 'static-route' | 'component-passport' | 'plugin';
  sourceRevision?: string;
}
```

Rules:
- Feature identity is not route identity, panel implementation identity, component passport identity or domain ObjectRef identity.
- `featureId` must be stable across title changes and route aliases.
- Namespaced plugin identity must include both plugin ID and contribution ID; a bare panel ID is not globally unique.
- `workspaceId` and `tabId` describe navigation placement only; they do not alter domain object ownership.
- Aliases resolve to one feature descriptor and never inflate feature counts.
- Projection is rebuilt from source registries and reports conflicts. It must not mutate those registries.
- Descriptor contains no plugin entry HTML, credentials, secrets, tool input schemas or private runtime context.

## 3. Static feature identity

For static features:
- Keep existing canonical feature IDs unchanged for migration compatibility.
- Existing IDs become explicit stable `featureId` values.
- The six-workspace assignment and 28 tab groups from Pass 21 remain the target placement.
- Route aliases and redirects remain compatibility metadata.
- A feature may have no panel component (e.g. special route renderer) and must declare its renderer kind rather than being treated as missing.
- Dashboard remains a special root renderer.
- Feature-only tools do not require ObjectResolver.
- Feature surfaces that display objects link to domain ObjectRefs through resolver adapters.

No renaming of existing IDs is proposed in this pass.

## 4. Panel map contract

Current `PANEL_COMPONENTS` maps string keys to lazy React components. The map contains explicit keys and generated technique mappings; it is not the canonical feature inventory.

Proposed panel resolution states:
- `mapped`: panel ID resolves to a known local component.
- `special-renderer`: known route is rendered by explicit route-level handler.
- `plugin-panel`: panel resolves through PluginHost and plugin identity.
- `passport-detail`: route resolves to ComponentInfoPage, not the component's working panel.
- `missing`: expected mapping absent; show diagnostic fallback and preserve feature identity.

Rules:
- A missing component mapping must not silently remove a feature from search/navigation metadata.
- A component passport detail page is not a replacement for its actual panel.
- Multiple feature IDs may intentionally route to one panel implementation, but the relationship must be declared and visible in the descriptor.
- One feature ID must not resolve to two unrelated panel implementations.
- Generated technique IDs remain a generated feature family with stable technique identity, not hand-copied duplicates.

## 5. Component Passport relationship

Verified current contract:
- Passport ID is stable component identity.
- Passport status dimensions (documentation, repository audit, implementation, menu) are independent.
- Passport implementation metadata may reference `routeId`, `panelId`, `panelPath`, store, services, contracts and tests.
- Navigation links to a passport through `componentId`.
- Registry tests require one sidebar entry per passport and check panel mappings.

Proposed rules:
- Passport remains the authoritative component lifecycle/evidence record.
- Feature descriptor may reference `componentPassportId`, but cannot derive implementation status from `experimental` or route availability.
- `statuses.menu` controls passport/menu visibility semantics; it is not a general route or plugin availability flag.
- If a passport has a dedicated working panel, its feature descriptor references the panel ID. Its detail page remains `/components/<passportId>`.
- A component can expose multiple feature surfaces only when each has its own stable feature ID and an explicit relationship to the same passport.
- Do not add every passport as a top-level sidebar item; keep the single Component Registry entry and current one-entry-per-visible-passport mapping.

## 6. Plugin identity and ownership contract

### 6.1 Namespaced identity

Current behavior:
- Plugin manifest has stable `manifest.id`.
- Panel contribution has local `panel.id`.
- PluginHost stores panels in a Map keyed by `panel.id`.
- Route path is `/plugin/<panel.id>`.
- Dynamic nav ID is `plugin:<panel.id>`.

Risk: two different plugins contributing the same local panel ID conflict globally. A bare panel ID does not identify its plugin owner.

Proposed canonical identity:
- Plugin: `pluginId`.
- Contribution: `contributionId` scoped to plugin.
- Feature: `plugin:<pluginId>:panel:<contributionId>`.
- Route: `/plugin/<encoded-plugin-id>/<encoded-contribution-id>`.
- Legacy route `/plugin/<panel-id>` remains a compatibility alias only when unambiguous.
- Tool/service/MCP identities should follow the same explicit owner namespace; preserve existing names as aliases while migration is active.

### 6.2 Plugin workspace metadata

Current PluginManifest does not declare navigation ownership. Proposed optional metadata:
- `workspaceId`: one of the six workspace IDs.
- `tabId`: valid tab within that workspace.
- `title` or `titleKey`, icon token from a safe allowlist, sort/order hint.
- optional `featureId` override only if namespaced and collision-checked.

Rules:
- Plugin owner must be explicit to place it outside the fallback.
- Missing metadata uses Administration / Integrations & Plugins as the visible fallback, marked `fallback-owner`.
- A plugin panel's navigation owner is not the domain owner of data it displays.
- Plugins may provide cross-links to other workspaces, not duplicate primary ownership.
- Plugin cannot claim reserved system IDs or route prefixes.
- Validate workspace/tab pair against the six-workspace manifest; invalid pair is rejected or uses explicit fallback with diagnostic.
- Plugin title and icon metadata are untrusted presentation data; sanitize/allowlist.

### 6.3 Plugin lifecycle and availability

PluginRegistry status currently includes inactive/active/error. This does not fully describe panel route state.

Projection should distinguish:
- manifest known but inactive;
- active and panel registered;
- activation/load error;
- plugin uninstalled;
- panel contribution conflict;
- panel entry unavailable;
- permission-limited contribution.

Rules:
- Deactivation removes runtime contributions but does not delete stable feature identity metadata while the manifest remains installed.
- Uninstall removes active contribution but Workbench tabs retain an unavailable reference.
- Error state is not the same as missing plugin.
- Conflict rejects only the conflicting contribution; do not silently replace an existing panel.
- Never fall back to a different plugin's panel with the same local ID.
- Do not expose plugin entry URL or tool data in global search snippets.

### 6.4 Registration lifecycle gap to audit

PluginHost implements `registerPanels()`, `unregisterPanels()` and `listPanels()`. The inspected PluginLoader host contract currently omits `registerPanels()`, and its `load()` path does not call it. Before changing code, trace PluginManager and any alternate registration call sites and tests to establish whether panel registration is wired elsewhere. Treat this as an integration seam to verify, not a proven runtime failure.

## 7. Route and alias contract

Current:
- `normalizeAppRoute` only trims and ensures one leading slash.
- Static navigation path defaults to item ID.
- Plugin path currently uses local panel ID.
- Route builder separately handles passports, plugins, aliases, legacy routes and redirects.

Proposed:
- Each FeatureDescriptor has one canonical route when it is route-addressable.
- Aliases resolve to the canonical feature, preserve old deep links and never create duplicate nav entries.
- Canonicalization must be deterministic and segment-safe; plugin IDs and contribution IDs must be URL-encoded as path segments.
- Query strings and hashes are not part of feature identity.
- Duplicate canonical routes are hard registry conflicts, not silently filtered.
- Duplicate aliases pointing to different features are hard conflicts.
- Missing/deactivated plugin routes show stable unavailable state for a known descriptor.
- Special route renderers declare their renderer type explicitly.
- Keep redirects and legacy routes separate from canonical feature count.

## 8. Registry build and validation pipeline

Proposed deterministic build:
1. Read static route metadata.
2. Read Component Registry passport metadata.
3. Read plugin manifests and runtime contribution state.
4. Normalize into candidate descriptors.
5. Resolve stable namespaced identities.
6. Validate workspace/tab ownership and reserved IDs.
7. Validate route/alias uniqueness.
8. Validate panel resolution against local panel map or explicit special renderer.
9. Validate passport references and panel links.
10. Record plugin lifecycle/availability.
11. Emit immutable read-only projection plus diagnostics.
12. Search, sidebar, command palette, breadcrumbs and Workbench consume this same projection.

Conflict handling:
- Static-vs-static duplicate ID/route: build error.
- Plugin-vs-static collision: reject plugin contribution, retain static feature.
- Plugin-vs-plugin collision: reject conflicting contribution, retain first valid registration deterministically; diagnostic includes both owners.
- Alias collision: reject alias mapping, do not guess.
- Missing panel mapping: preserve descriptor with `missing-panel`.
- Unknown workspace/tab: fallback or reject per explicit policy; never silently invent a seventh workspace.

## 9. Migration strategy

- Phase A: read-only inventory and projection report; no behavior change.
- Phase B: add schema/types and validator alongside current registries; no consumers switched.
- Phase C: adapt static route metadata to descriptors without changing feature IDs/routes.
- Phase D: add plugin namespace and optional owner metadata; support legacy aliases.
- Phase E: expose diagnostics and compare projection against existing nav/routes.
- Phase F: switch one consumer at a time (search, command palette, sidebar, Workbench).
- Phase G: remove duplicate derivation only after parity tests and explicit approval.

No runtime changes are authorized or made in Pass 34.

## 10. Required acceptance tests

1. All 281 canonical feature IDs remain present exactly once.
2. All six workspaces and 28 tabs validate.
3. Generated 58 techniques remain present exactly once.
4. Every visible passport maps to exactly one intended navigation feature.
5. Passport detail route and component working panel remain distinct.
6. Every feature has an explicit panel/special-renderer/plugin resolution state.
7. Missing panel does not silently remove descriptor.
8. Two plugins can contribute same local panel ID without global identity collision after namespacing.
9. Legacy plugin path resolves only if unique.
10. Plugin cannot claim static reserved feature ID or route.
11. Invalid workspace/tab metadata is rejected or marked fallback.
12. Plugin inactive/error/uninstalled states remain distinguishable.
13. Uninstall preserves unavailable Workbench tab metadata.
14. Route aliases never inflate feature count.
15. Duplicate alias target is a hard diagnostic.
16. Static duplicate IDs/paths fail validation.
17. Registry projection is deterministic across runs.
18. Projection contains no secret/plugin entry payload.
19. Feature and ObjectRef types cannot be substituted.
20. No seventh workspace is introduced.
21. Existing redirects/nested/legacy routes remain compatible.
22. Plugin panel registration call chain is covered by integration tests.

## 11. Decisions requiring explicit approval

1. Adopt namespaced plugin feature identity `plugin:<pluginId>:panel:<contributionId>`.
2. Adopt optional plugin workspace/tab metadata, with Administration / Integrations & Plugins as explicit fallback.
3. Adopt a read-only FeatureDescriptor projection while keeping source registries specialized.
4. Preserve legacy plugin routes only when panel ID is unambiguous.

## Next recommended pass

Pass 35 — Route and navigation resolver contract: route canonicalization, alias resolution, deep-link restoration, special renderers, plugin unavailable states and Workbench open semantics.
