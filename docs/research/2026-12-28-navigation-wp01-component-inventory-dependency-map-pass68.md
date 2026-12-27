# Pass68 — Navigation Component Inventory & Dependency Map

**Date:** 2026-12-28  
**Repository:** `egilyad/ai-os-new` · **Branch:** `main`  
**Status:** logical component inventory documented; source-path verification required before implementation; runtime implementation not approved

## 1. Purpose and evidence boundary

Map the proposed navigation components to their responsibilities, inputs, dependencies, and forbidden ownership. This is a logical architecture map based on the Pass64–67 blueprints and earlier source-audit findings carried into this workstream.

**Important evidence boundary:** this pass re-read Pass64, Pass65, and Pass67 from `main`. It did not inspect current runtime source files or execute the application. Component names below are logical boundaries, not assertions that these exact React components already exist. Exact source imports, mount points, providers, and filenames must be re-verified from current `main` before any code change.

## 2. Protected inventory and invariants

- 6 workspaces, 28 tabs, 281 canonical features.
- 58 techniques remain grouped under Cognitive Lab → Библиотека техник.
- 8 passport routes, 7 redirects, 17 nested routes, 2 legacy direct routes.
- Dynamic plugin routes remain outside the static 281.
- Existing FeatureOutlet and feature panels remain the content surface.
- Router location and explicit route metadata are authoritative.
- No feature ID or tab ID is converted into a URL by slug/string generation.
- Feature Descriptor is a read-only projection, not a mutable mega-registry.
- Specialized registries retain ownership of their domain records and status.
- Global utilities are not a seventh workspace.
- No `/search`, synthetic tab route, new persistence, or feature ownership change.
- Runtime implementation gate NAV-027 remains not approved.

## 3. Logical component inventory

| ID | Logical component | Responsibility | Primary consumers |
|---|---|---|---|
| C01 | NavigationShell | Compose responsive shell and pass resolved route context | App layout boundary |
| C02 | WorkspaceSwitcher | Present six peer workspace destinations | NavigationShell |
| C03 | WorkspaceTabNavigator | Present tabs for selected/browsed workspace | NavigationShell |
| C04 | FeatureNavigator | Present features in selected tab using exact route refs | WorkspaceTabNavigator |
| C05 | GlobalUtilityBar | Present global utility entry points | App shell |
| C06 | CommandPaletteHost | Own one approved palette mount/shortcut boundary | GlobalUtilityBar / app-level host |
| C07 | QuickAccessPanel | Present pinned/recent canonical feature shortcuts | GlobalUtilityBar |
| C08 | BreadcrumbTrail | Present route-derived hierarchy | App shell / content header |
| C09 | MobileNavigationSheet | Present one-level-at-a-time mobile navigation | NavigationShell |
| C10 | BottomShortcutBar | Secondary shortcut presentation only | Mobile shell |
| C11 | NavigationDescriptorAdapter | Project specialized sources into read-only descriptors | RouteContextResolver / NavigationShell |
| C12 | RouteContextResolver | Resolve pathname + route metadata into navigation context | NavigationShell / BreadcrumbTrail |

These are responsibility boundaries, not necessarily twelve separate files. Small presentational elements may remain colocated where doing so avoids needless abstraction.

## 4. Dependency map

### 4.1 Data and route foundation

`Specialized registries + explicit route metadata`
→ `NavigationDescriptorAdapter (read-only)`
→ `RouteContextResolver` + current router location
→ `NavigationShell`
→ `WorkspaceSwitcher / WorkspaceTabNavigator / FeatureNavigator`

Parallel shell consumers:
- `BreadcrumbTrail` consumes resolved route context.
- `GlobalUtilityBar` hosts global entry points without owning navigation identity.
- `MobileNavigationSheet` and `BottomShortcutBar` reuse the same descriptor and route-context model.
- Existing `FeatureOutlet` remains the route-rendered content surface; the navigation shell does not render feature panels itself.

### 4.2 Authority and dependency direction

| Concern | Authoritative owner | Navigation may consume | Navigation must not own |
|---|---|---|---|
| Current location/history | Existing router | Location and resolved route metadata | A parallel current-route store |
| Static feature identity/ownership | Existing static navigation/source registries | Read-only feature descriptors | Mutable duplicate feature catalog |
| Registered paths/aliases/redirects | Existing route registry and route metadata | Exact route refs and route class | Slug generation or guessed URLs |
| Techniques | Existing technique registry/mapping | Grouped descriptors | A second 58-item source of truth |
| Passport identity/routes | Component Registry/passport route system | Explicit passport route class/ref | Treating passport pages as ordinary static features |
| Plugins | PluginRegistry/PluginHost and plugin route source | Dynamic contribution descriptors | Static insertion into the 281 baseline or plugin runtime redesign |
| Panel rendering | Existing FeatureOutlet/panel map | Route-current identity | New panel resolver or duplicate panel host |
| Command Palette | Existing palette implementations until audit | Approved global invocation boundary | Premature second host/shortcut owner |
| Notifications/Approvals | Owning notification/approval systems | Entry point and supplied counts/state | Generic navigation status enum |
| Assistant/ChatDock | Existing assistant/chat systems | Global entry point | Navigation-owned chat/debate session state |
| Quick Access | Existing pin/recent source (to be audited) | Canonical feature IDs + explicit route resolution | Storing guessed URL strings |
| UI appearance | Existing UI preferences/theme system | Light theme and approved visual tokens | New competing theme persistence |

## 5. Component contracts

### C01 — NavigationShell
**Consumes:** router-derived RouteContext; read-only descriptor snapshot; viewport/presentation state.  
**Composes:** workspace rail/switcher, contextual pane, global utility region, responsive mobile surface, existing content layout boundary.  
**Must not:** own route tables, feature business logic, plugin lifecycle, or domain sessions.  
**Verification:** source-level layout boundary and existing FeatureOutlet placement must be confirmed.

### C02 — WorkspaceSwitcher
**Consumes:** six workspace descriptors and route-current workspace identity.  
**Emits:** explicit workspace activation intent using approved primary route refs.  
**Must not:** infer workspace from arbitrary path fragments or make hover navigate.  
**Dependency:** C01 + route map. NAV-010 remains pending.

### C03 — WorkspaceTabNavigator
**Consumes:** tabs scoped to selected/browsed workspace; current route context for route-current styling.  
**Emits:** transient tab browsing/expansion state.  
**Must not:** generate tab routes or conflate browsed tab with route-current tab.  
**Dependency:** C01 + descriptor snapshot. NAV-011 remains pending.

### C04 — FeatureNavigator
**Consumes:** features belonging to the selected tab, each with explicit route compatibility metadata.  
**Emits:** semantic link navigation to exact registered paths.  
**Must not:** construct paths from feature IDs, hide routes based on readiness, or merge specialized feature statuses.  
**Dependency:** C03 + route metadata.

### C05 — GlobalUtilityBar
**Consumes:** utility entry-point contracts and route-derived breadcrumbs where appropriate.  
**Composes:** palette, notifications/approvals, Assistant entry, Quick Access, product/menu control.  
**Must not:** create a seventh workspace or absorb utility domain state.  
**Dependency:** app shell and existing utility owners.

### C06 — CommandPaletteHost
**Consumes:** one explicitly selected palette implementation and its established invocation contract.  
**Must not:** consolidate implementations until both mounts, shortcut listeners, search scopes, and behavior are audited.  
**Dependency:** existing CommandPalette implementations; exact host unresolved. NAV-017 pending.

### C07 — QuickAccessPanel
**Consumes:** pinned/recent canonical feature IDs and an explicit ID-to-route lookup.  
**Must not:** treat IDs as URLs, migrate storage, or create a second pin/recent persistence source.  
**Dependency:** existing Quick Access source and route map; source ownership must be re-audited before integration. NAV-018 pending.

### C08 — BreadcrumbTrail
**Consumes:** RouteContext and explicit route metadata.  
**Must not:** derive labels/hierarchy from naive pathname splitting or create navigation paths from labels.  
**Dependency:** C12 and existing breadcrumb host; existing pathname heuristic needs characterization.

### C09 — MobileNavigationSheet
**Consumes:** same workspace/tab/feature descriptors and RouteContext as desktop.  
**Owns:** transient sheet visibility and drill-in level only.  
**Must not:** own a second destination catalog or alter route until a feature/workspace activation resolves.  
**Dependency:** C01–C04; NAV-015 pending.

### C10 — BottomShortcutBar
**Consumes:** separately approved shortcut set and same canonical route resolver.  
**Must not:** become the only access path or duplicate a second workspace switcher.  
**Dependency:** C12 and approved shortcut membership. NAV-016 deferred.

### C11 — NavigationDescriptorAdapter
**Consumes:** narrow read-only snapshots from static navigation, technique, passport, and plugin sources.  
**Produces:** normalized presentation descriptors with stable identity and explicit route refs/classes.  
**Must not:** import React route elements/lazy components, mutate registries, become a mega-registry, or own domain status.  
**Dependency:** specialized registries and route metadata. Pure projection boundary must be verified.

### C12 — RouteContextResolver
**Consumes:** current router location and explicit route compatibility metadata.  
**Produces:** route class, workspace/tab/feature context where valid, passport/plugin/legacy/nested identity, and not-found/unknown outcome.  
**Must not:** guess ownership, derive URL from IDs, collapse route classes, or override router state with transient menu state.  
**Dependency:** route registry and descriptor index. Must be pure/testable where source contracts allow.

## 6. Import and layering constraints

Proposed dependency direction:
1. **Source/domain layer:** specialized registries, route metadata, plugin contracts.
2. **Pure navigation layer:** descriptor types, projector, route-context resolution contracts.
3. **Adapter layer:** narrow adapters that read source registries and normalize metadata.
4. **Presentation layer:** NavigationShell and presentational components.
5. **Existing content layer:** router renders existing FeatureOutlet/panels independently of menu presentation.

Pure projector/resolver modules should not import:
- React components or `React.lazy` route elements;
- AppLayout/Sidebar/NavigationShell;
- FeatureOutlet or panel implementation modules;
- plugin runtime/permission execution;
- domain session stores or mutable service containers.

Presentation components may consume the pure contracts. Adapters may import the source registries they adapt, but the pure projector must not depend on their runtime implementation.

Do not introduce circular dependencies between route registry, descriptor projection, and presentation.

## 7. Existing system reuse map (source audit required)

Earlier audits recorded the following existing systems; Pass68 treats these as reuse targets, not freshly re-verified source facts:

| Existing system | Intended reuse | Required re-check |
|---|---|---|
| `src/App.tsx` / ResponsiveShell / AppLayout | App-level shell boundary | Current mount tree and ownership |
| `src/components/AppLayout.tsx` | Existing layout, AppRoutes, FeatureOutlet integration, breadcrumbs/palette hooks | Current imports, route rendering and layout slots |
| `src/components/Sidebar.tsx` | Baseline behavior/parity reference until cutover | Current sections, QuickAccess, pinned state |
| `src/routes.tsx` | Existing route declarations, passports, redirects, plugins | Exact route metadata and route class mapping |
| `src/plugin-panels.tsx` | Dynamic plugin route source | Plugin route contract and ownership |
| Existing CommandPalette implementations | Preserve behavior until mount/shortcut audit | Both mount trees, shortcuts, search scopes, duplicate listeners |
| Existing UI preferences/theme service | Preserve light default and user settings | No new persistence or conflicting theme source |
| Existing FeatureOutlet/panel map | Continue rendering existing feature panels | Exact component and route host path |

This table does not claim those exact files are unchanged or current; it identifies the next source-inspection targets.

## 8. Dependency risk register

| Risk | Impact | Guard |
|---|---|---|
| Duplicate feature catalog | Drift from 281 canonical features | Read-only projection; parity fixture |
| URL generation from IDs | Broken aliases/deep links | Explicit route refs only |
| Route class flattening | Passport/plugin/legacy pages misclassified | Typed route classes and dedicated tests |
| Dual Command Palette hosts | Duplicate shortcuts/listeners/UI | Audit mounts before consolidation |
| Quick Access storage duplication | Lost pins or inconsistent navigation | Reuse existing persistence owner |
| Plugin contribution leakage | Dynamic plugin routes pollute static inventory | Keep plugin adapter and static baseline separate |
| Domain state imported into nav | Coupling and status corruption | Presentation-only descriptor contract |
| Sidebar removed too early | Regression and rollback difficulty | Keep old Sidebar through parity phase |
| Viewport-specific route logic | Back/Forward/deep-link mismatch | One shared resolver |
| Unverified assumptions about source paths | Incorrect implementation plan | Re-read exact source from main before edits |

## 9. Implementation sequence and gates

No automatic authorization is implied. If separately approved, recommended order:

1. **Source characterization:** inspect current source paths and mount tree; freeze route/feature manifest fixture.
2. **Pure contracts:** descriptor types and route-context types, with no UI change.
3. **Read-only adapters/projector:** compare exactly against existing registries.
4. **Resolver:** route-class and navigation context tests.
5. **Presentation prototype:** integrate one shell slice while old Sidebar remains available.
6. **Responsive surfaces:** tablet/mobile use the same model.
7. **Global utilities:** only after their current ownership/mounts are audited.
8. **Parity and cutover:** full route E2E, accessibility, rollback evidence; old navigation cleanup only later.

Each step requires its own scope review; approval of one step does not authorize the next.

## 10. Acceptance criteria

- [ ] Logical components have single, non-overlapping responsibilities.
- [ ] No second mutable feature catalog or route table is created.
- [ ] Static 281 inventory remains distinct from dynamic plugin contributions.
- [ ] Techniques, passports, redirects, nested routes, legacy routes, and plugins retain their route classes.
- [ ] Resolver uses explicit route metadata and preserves query/hash/history behavior.
- [ ] FeatureOutlet and current panels remain the content renderer.
- [ ] Global utility owners remain authoritative for their state.
- [ ] No duplicate Command Palette host/shortcut owner is introduced.
- [ ] Quick Access reuses its current persistence owner.
- [ ] Pure navigation modules remain free of UI/domain runtime imports.
- [ ] Old Sidebar remains until measured parity and separate cutover approval.

## 11. Verification and status

Inputs re-read from `main`: Pass64, Pass65, Pass67.

Inventory carried forward: 6 workspaces, 28 tabs, 281 canonical features, 58 techniques; 8 passport routes, 7 redirects, 17 nested routes, 2 legacy direct routes; plugin routes dynamic.

**Not performed in Pass68:** runtime source inspection, code edits, tests, typecheck, lint, build, CI, browser E2E.

**Final status:** logical component inventory and dependency boundaries documented; exact source dependencies require fresh verification; NAV-027 runtime implementation remains **not approved**.
