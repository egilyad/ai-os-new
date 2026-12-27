# Pass54 — Navigation Component Architecture and UI Composition Blueprint

- Date: 2026-12-28
- Repository: `egilyad/ai-os-new`
- Branch: `main`
- Status: architecture blueprint; not implemented
- Runtime/source changes: none

## 1. Architecture objective

Translate the Pass52 six-workspace / 28-tab / 281-feature information architecture and Pass53 interaction contract into a component composition model.

The design uses **one shared navigation descriptor model and one route context** for desktop and mobile. Only presentation changes by viewport.

## 2. Component composition

### Desktop target

```
AppLayout
└── NavigationShell
    ├── DesktopNavigationRail
    │   ├── WorkspaceSwitcher
    │   ├── WorkspaceTabNavigator
    │   ├── FeatureNavigator
    │   └── QuickAccessPanel
    ├── WorkspaceHeader
    │   ├── WorkspaceTabNavigator (compact / optional placement)
    │   └── GlobalUtilityBar
    │       ├── CommandPaletteTrigger
    │       ├── NotificationsEntry
    │       ├── AssistantEntry
    │       └── QuickAccessEntry
    ├── BreadcrumbTrail
    └── FeatureOutlet
```

### Mobile target

```
AppLayout
└── NavigationShell
    ├── MobileNavigationSheet
    │   ├── WorkspaceSwitcher
    │   ├── WorkspaceTabNavigator
    │   └── FeatureNavigator
    ├── GlobalUtilityBar
    ├── BreadcrumbTrail
    ├── FeatureOutlet
    └── BottomShortcutBar
```

The same workspace, tab and feature descriptors feed both compositions. BottomShortcutBar is a convenience layer only; it does not replace MobileNavigationSheet.

## 3. Component responsibility matrix

| Component | Layer | Responsibility |
|---|---|---|
| `NavigationShell` | shell | Compose global navigation surfaces and provide responsive layout slots. |
| `WorkspaceSwitcher` | primary-navigation | Display and switch between the six workspaces. |
| `WorkspaceTabNavigator` | secondary-navigation | Display only the 28 tabs belonging to the active workspace. |
| `FeatureNavigator` | feature-navigation | Present canonical features belonging to the selected tab. |
| `GlobalUtilityBar` | global-utility | Expose cross-workspace tools without changing feature ownership. |
| `CommandPaletteHost` | global-utility | Own one canonical command/navigation palette instance and its keyboard shortcut. |
| `QuickAccessPanel` | personal-shortcuts | Show pinned and recent canonical feature shortcuts. |
| `BreadcrumbTrail` | context | Render workspace > tab > feature hierarchy from resolved route metadata. |
| `MobileNavigationSheet` | responsive-presentation | Expose the same workspace/tab/feature hierarchy in a touch-friendly overlay. |
| `BottomShortcutBar` | responsive-shortcuts | Offer a small curated set of shortcuts on mobile. |
| `NavigationDescriptorAdapter` | data-adapter | Project existing static route metadata, technique entries, passport metadata and plugin contributions into a read-only navigation view model. |
| `RouteContextResolver` | routing-adapter | Resolve current location to canonical feature, workspace and tab context, including special route classes. |

## 4. Component contracts

### NavigationShell

**Responsibility:** Compose global navigation surfaces and provide responsive layout slots.

**Inputs:** resolved route context; responsive breakpoint; navigation actions

**Owns:** mobile overlay visibility; shell presentation

**Must not own:** canonical feature manifest; domain sessions; route resolution logic

### WorkspaceSwitcher

**Responsibility:** Display and switch between the six workspaces.

**Inputs:** workspace descriptors; active workspace ID

**Owns:** open/closed selector state

**Must not own:** tab registry; feature list; workspace destination inference

### WorkspaceTabNavigator

**Responsibility:** Display only the 28 tabs belonging to the active workspace.

**Inputs:** active workspace descriptor; active tab ID

**Owns:** expanded/collapsed presentation state

**Must not own:** invented tab URLs; feature ownership reassignment

### FeatureNavigator

**Responsibility:** Present canonical features belonging to the selected tab.

**Inputs:** tab feature descriptors; active feature ID

**Owns:** filter/query presentation state

**Must not own:** duplicate feature registry; readiness inference

### GlobalUtilityBar

**Responsibility:** Expose cross-workspace tools without changing feature ownership.

**Inputs:** global actions and availability

**Owns:** utility popover visibility

**Must not own:** workspace/tab selection state

### CommandPaletteHost

**Responsibility:** Own one canonical command/navigation palette instance and its keyboard shortcut.

**Inputs:** canonical route descriptors; registered actions; authorized dynamic entries

**Owns:** palette open state; focus restoration

**Must not own:** second global key listener; domain command execution without authorization

### QuickAccessPanel

**Responsibility:** Show pinned and recent canonical feature shortcuts.

**Inputs:** feature IDs; canonical ID-to-route resolver

**Owns:** pinned/recent preference data

**Must not own:** canonical feature ownership; raw ID-as-path navigation

### BreadcrumbTrail

**Responsibility:** Render workspace > tab > feature hierarchy from resolved route metadata.

**Inputs:** resolved route context; localized labels

**Owns:** no domain or navigation identity state

**Must not own:** pathname segment heuristics; route registration

### MobileNavigationSheet

**Responsibility:** Expose the same workspace/tab/feature hierarchy in a touch-friendly overlay.

**Inputs:** same navigation descriptors; resolved route context

**Owns:** sheet open state; expanded workspace/tab

**Must not own:** mobile-only feature inventory; independent route mapping

### BottomShortcutBar

**Responsibility:** Offer a small curated set of shortcuts on mobile.

**Inputs:** approved shortcut descriptors

**Owns:** no domain or navigation identity state

**Must not own:** complete navigation ownership; different route identity

### NavigationDescriptorAdapter

**Responsibility:** Project existing static route metadata, technique entries, passport metadata and plugin contributions into a read-only navigation view model.

**Inputs:** existing specialized registries

**Owns:** no domain or navigation identity state

**Must not own:** mutable mega-registry; React component imports in pure projection; domain status normalization

### RouteContextResolver

**Responsibility:** Resolve current location to canonical feature, workspace and tab context, including special route classes.

**Inputs:** router location; read-only descriptors; plugin route metadata

**Owns:** no domain or navigation identity state

**Must not own:** changing router history; guessing owner from URL segments

## 5. Data and event flow

### Descriptor flow

`specialized registries → pure read-only NavigationDescriptorAdapter → workspace/tab/feature view models → presentation components`

The adapter is a projection, not a mutable mega-registry. It must not import React.lazy values, panel component maps, or runtime plugin host internals.

### Route-context flow

`router location → RouteContextResolver → resolved route context → active state in all navigation surfaces`

Resolved context should expose:
- route class (canonical, passport, plugin, nested, legacy, redirect destination, not-found);
- canonical feature ID where applicable;
- workspace ID and tab ID where applicable;
- canonical path and preserved query/hash;
- localized display labels and readiness metadata as separate dimensions.

### Navigation action flow

`user action → canonical navigation callback → router navigate(path) → new location → RouteContextResolver → synchronized active states`

Components do not manufacture paths from IDs.

## 6. State ownership boundaries

| State | Owner |
|---|---|
| Current route, query, hash, browser history | React Router |
| Active workspace/tab/feature | Derived route context |
| Expanded/collapsed groups, mobile sheet visibility | Navigation presentation components |
| Pinned/recent shortcuts | Quick Access preference adapter |
| Last destination per workspace | Future navigation preference adapter; approval required |
| Chat/debate/project/task/agent execution state | Existing domain systems |
| Plugin contribution identity and lifecycle | Plugin system |

No navigation component may become a second owner of domain sessions or execution state.

## 7. Current components mapped to target architecture

| Current source surface | Target responsibility | Important boundary |
|---|---|---|
| `AppLayout` | NavigationShell composition host | Keep route/shell composition; do not accumulate all menu rules here |
| `Sidebar` | DesktopNavigationRail composition | Split workspace, tab and feature presentation responsibilities |
| `BottomNav` | BottomShortcutBar | Curated shortcuts only |
| `Breadcrumbs` | BreadcrumbTrail | Consume resolved route metadata, not legacy path heuristics |
| `QuickAccess` | QuickAccessPanel | Resolve stored IDs through canonical descriptor index |
| Two CommandPalette implementations | One CommandPaletteHost | Consolidation needs explicit approval and regression coverage |
| `route-registry`, `route-imports`, `plugin-panels` | Read-only adapters + existing router bindings | Preserve specialized registries and route behavior |

## 8. Plugin and passport boundaries

- Component Registry and its eight passport detail routes remain a documentation/catalogue surface.
- Plugin routes remain dynamic under `/plugin/{panelId}`.
- A plugin may declare workspace/tab placement through an explicit future contract.
- Without placement metadata, plugin panels appear in a neutral Extensions grouping.
- Plugin IDs and route IDs must be validated against static route collisions before activation.
- Neither passports nor plugins are silently added to the 281 canonical feature inventory.

## 9. Implementation sequence proposal

1. Define read-only navigation descriptor types and projection boundaries.
2. Define RouteContextResolver contract and route-class handling.
3. Add pure tests for descriptor projection, identity uniqueness and route-to-context mapping.
4. Build WorkspaceSwitcher, WorkspaceTabNavigator and FeatureNavigator as presentation components.
5. Compose desktop NavigationShell.
6. Compose mobile NavigationSheet and preserve BottomShortcutBar.
7. Migrate BreadcrumbTrail and QuickAccess to resolved descriptors.
8. Resolve CommandPalette duplication and shortcut ownership.
9. Add route-spine, responsive and keyboard E2E coverage.
10. Roll out behind a reversible UI flag only after baseline comparisons pass.

This is a proposed sequence, not authorization to implement.

## 10. Decisions still requiring approval

1. Approve this component decomposition and names.
2. Approve desktop rail/header arrangement.
3. Approve mobile sheet/drawer and BottomNav shortlist.
4. Approve one canonical Command Palette host.
5. Approve the read-only descriptor adapter as the first implementation work package.
6. Approve plugin placement metadata and neutral fallback.
7. Approve navigation preference persistence.

## 11. Explicit non-goals

- No runtime component implementation.
- No route or canonical URL changes.
- No changes to visual theme or design tokens.
- No creation of `/search`.
- No forced plugin workspace ownership.
- No persistence migration.
- No removal, merging or renaming of the 281 canonical features.

## 12. Verification boundary

- Pass52 hierarchy and Pass53 interaction contract reread from `main`.
- Inspected AppLayout, Sidebar, BottomNav, Breadcrumbs, QuickAccess, route registry and route definitions.
- Source code unchanged.
- Tests, build, CI and browser E2E were not run.
