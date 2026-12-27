# Navigation WP01 — Existing Navigation Source Audit (Pass69)

**Date:** 2026-12-28  
**Branch audited:** `main`  
**Scope:** read-only inspection of the current navigation/runtime source.  
**Change policy:** documentation only; no runtime/source changes authorized or made.

## 1. Executive result

The current application has a working, layered navigation implementation, but it is not yet the target six-workspace / 28-tab / 281-feature navigation model described in the preceding architecture passes. The existing system is assembled from several independently maintained surfaces:

- `NAV_SECTIONS` and `getNavigationSections()` provide the primary Sidebar taxonomy.
- `AppRoutes` separately generates routes from `NAV_SECTIONS`, then adds passport, plugin, redirect, nested-alias and legacy routes.
- `AppLayout` derives a coarse `activeTab` from the first URL segment and passes it into Sidebar and other UI.
- `BottomNav` maintains a separate hard-coded five-destination mobile shortcut set.
- Two separate Command Palette implementations are mounted and each registers its own Ctrl/Cmd+K listener.
- Breadcrumbs reconstruct labels from URL segments rather than consuming a canonical route-context object.

This is a source characterization, not a runtime test. It does not establish which surfaces are currently visible in every build configuration or whether every route resolves successfully in the running application.

## 2. Source files inspected

All listed files were fetched from `main` during this pass. SHA values are Git blob SHAs returned by GitHub.

| Source | Blob SHA | Bytes | Observed responsibility |
|---|---|---:|---|
| `src/App.tsx` | `45ed590889f489fcf4c2ec8cfc55eb331b419e4e` | 501 | Mounts ResponsiveShell, AppLayout, Common CommandPalette and NotificationToasts |
| `src/components/AppLayout.tsx` | `02600c9bb385379dbeedaa0e384dd0240e7d80ef` | 18869 | Main shell, URL-derived activeTab, header, Sidebar, routes, lazy palette, mobile BottomNav |
| `src/components/Sidebar.tsx` | `43067ab78faf7508214450ffa4cdc9733f153f8d` | 21551 | Primary nav rendering, search, collapse, pinning, feature-flag gating, mobile overlay |
| `src/routes.tsx` | `e9ebeb242f6faed2dbd51ffbd69b9d25f046216d` | 19028 | Route generation and explicit special/compatibility routes |
| `src/route-registry.tsx` | `d1aff5fb6c2a7ac749920502ee5b9e404c4d6cf9` | 3578 | Static NAV_SECTIONS composition, plugin navigation contribution, duplicate filtering |
| `src/plugin-panels.tsx` | `8c190f0a6cecd3b2ba175260497e7d5c759946bd` | 1959 | Dynamic plugin panel paths and iframe route element |
| `src/components/Layout/ResponsiveShell.tsx` | `00808f07cb3f2ae6582d8907cdaa065815fa629f` | 2299 | Responsive context and breakpoint classification |
| `src/hooks/useBreakpoint.ts` | `e1d68887afc863d05866a37e4f5e08f3d8556d27` | 1078 | Breakpoint thresholds and resize handling |
| `src/components/Layout/BottomNav.tsx` | `0df7e0f34462611fb63fc346f9252041ec0ed358` | 3100 | Five fixed mobile shortcut destinations |
| `src/components/Common/Breadcrumbs.tsx` | `07eede5adcd6a37432d698299540891f2aaf8afb` | 3307 | URL-segment-based breadcrumb reconstruction |
| `src/components/Common/CommandPalette.tsx` | `55e5f1791719c48d4b4db3fa1bc7e8457bf4adf0` | 8044 | Global palette mounted directly by App |
| `src/components/CommandPalette.tsx` | `51c6d99ecffd2eef438cc291154fa1311b736db7` | 22344 | Separate lazy palette mounted by AppLayout |
| `src/hooks/useCommandPalette.ts` | `3a5c243b818bd079a0b264a431337a25efac6ff8` | 489* | Ctrl/Cmd+K state hook used by AppLayout |
| `src/components/Sidebar/sidebar-utils.ts` | `8b250c7836be1727d3fbdc49c905c5e9a937117b` | 1254 | Local persistence for pinned items and collapsed sections |

*The hook byte count is not included as an audited metric in this pass; SHA and behavior were inspected.

## 3. Confirmed source findings

### 3.1 Application composition and duplicate Command Palette hosts

`src/App.tsx` mounts `<CommandPalette />` from `components/Common/CommandPalette` beside `<AppLayout />`.

Separately, `AppLayout.tsx` imports `useCommandPalette`, registers its keyboard listener, and renders a lazy-loaded `components/CommandPalette` with controlled `open/onClose` props.

The two palette implementations are materially different:

- Common palette has its own internal open state and Ctrl/Cmd+K listener. Its dynamic items include agents, debate sessions and crystals.
- Lazy palette uses AppLayout's hook state and its own controlled visibility. It includes actions, agents, forum topics, run failures and recent destinations.
- Both build static navigation items from `NAV_SECTIONS`, but use different item models, search behavior, persistence and dynamic sources.
- Both listen to the same Ctrl/Cmd+K keystroke. Since both listeners are mounted, the same key event can toggle both independent states. The code therefore permits two palette overlays to open from one shortcut; the topmost overlay is governed by their z-index/DOM stacking.

**Audit conclusion:** the target's single canonical Command Palette host is not present in the inspected composition. Consolidation is a separate implementation decision; this pass does not select which implementation should become canonical.

### 3.2 URL state and active navigation identity

In `AppLayout.tsx`, `activeTab` is computed as:

```ts
const activeTab = location.pathname.split('/')[1] || 'dashboard';
```

This first-segment value is passed to Sidebar and used for other presentation decisions, including the route-content animation key and the debate-specific NextActionPredictions condition.

`BottomNav.tsx` independently repeats the same first-segment extraction.

This does not resolve the full semantic identity of workspace, tab and feature. Nested paths such as `/debates/arena`, passport paths such as `/components/{id}`, plugin paths such as `/plugin/{panelId}`, and redirects can have first segments that are not equivalent to a canonical workspace/tab identity.

**Audit conclusion:** URL remains the current source of location, but the existing consumers use a coarse path heuristic rather than a shared RouteContextResolver.

### 3.3 Primary Sidebar taxonomy and behavior

`Sidebar.tsx` calls `getNavigationSections()` from `route-registry.tsx`.

The Sidebar currently supports:
- collapsible navigation sections;
- a text filter over displayed item labels;
- pinned shortcuts through QuickAccess;
- feature-flag-based disabling;
- a visual distinction for planned and experimental entries;
- active styling based on `activeTab === item.id` or exact pathname equality with `item.path`;
- a desktop collapsed rail;
- a mobile fixed overlay containing the same Sidebar content.

The current mobile Sidebar is not the target workspace → tab → feature drill-in sheet. It is a fixed, full-height version of the existing section/item navigation, with a backdrop and close control.

The pinned-item and collapsed-section state is stored through `ssrSafeStorage` under `mavis:sidebar:pinned` and `mavis:collapsedSections`. This is navigation presentation state; it is not evidence of persisted active workspace/tab/route.

### 3.4 Static and plugin navigation composition

`route-registry.tsx` composes `NAV_SECTIONS` from three imported groups — `CORE_SECTIONS`, `SYSTEM_SECTIONS`, `CONTENT_SECTIONS` — plus a Component Registry section.

It separately derives plugin navigation from `pluginHost.listPanels()`:
- plugin item IDs use `plugin:{panelId}`;
- paths are created by `pluginPanelPath(panelId)`, which returns `/plugin/{panelId}`;
- plugin entries are marked lazy and experimental;
- the plugin section is named `section-plugins`.

`getNavigationSections()` combines static and plugin sections, then filters duplicate item IDs and normalized paths. This is a presentation projection with filtering, not a complete route registry or route-context model.

The three section source modules were referenced by the fetched registry file but could not be fetched at the guessed flat paths during this pass. Their individual item definitions were therefore not independently re-audited here.

### 3.5 Route generation and compatibility surfaces

`routes.tsx` generates primary routes from `NAV_SECTIONS`, excluding the dashboard entry and using `normalizeAppRoute(item.path ?? item.id)`.

It then separately adds:
- Component Passport detail routes, filtered by `passport.statuses.menu !== 'hidden'`;
- dynamic plugin panel routes from `getPluginPanelRoutes()`;
- explicit redirects;
- nested debate, diagnostics and services routes;
- legacy routes such as `/chat-admin` and `/timeline`;
- a catch-all NotFound route.

This confirms that a navigation descriptor must not be treated as the complete route inventory. Primary menu entries and route reachability are separate concerns. The route file also contains special routes whose paths are not simply derived from a feature ID.

Plugin panel routes are created from PluginHost contributions and rendered through `PluginPanelRouteElement`; the plugin frame uses an iframe with `sandbox="allow-scripts"`.

### 3.6 Breadcrumbs

`Breadcrumbs.tsx` receives the current pathname and reconstructs crumbs from its path segments:
- it attempts a section lookup using `section-{firstSegment}`;
- for nested paths it attempts to match an item ID built by joining the remaining segments with hyphens;
- otherwise it falls back to looking up the first segment as a navigation item;
- unmatched paths become a single raw-segment crumb.

It deduplicates crumbs with identical paths before rendering.

**Audit conclusion:** breadcrumbs do not consume a shared route-context identity and may fall back to raw path labels for special route families. Passport, plugin, redirect and legacy breadcrumb semantics need explicit compatibility characterization before replacing this behavior.

### 3.7 Responsive behavior

`useBreakpoint.ts` defines:
- mobile: width < 768;
- tablet: 768–1023;
- desktop: width >= 1024.

`ResponsiveShell` exposes all three values through context. However, `AppLayout` currently consumes only `isDesktop` and `isMobile` for its main navigation decisions:
- Sidebar is treated as non-desktop on both mobile and tablet, and therefore uses the fixed overlay/open-menu pattern;
- BottomNav is rendered only when `isMobile` is true;
- tablet therefore gets the non-desktop Sidebar interaction but not the mobile BottomNav.

The target tablet compact selector/contextual overlay and mobile drill-in navigation are not implemented by these inspected components.

### 3.8 Separate navigation utilities and global surfaces

The inspected AppLayout includes a header palette trigger, Breadcrumbs, LayoutSelector, session timer, profile label, theme selector and keyboard-shortcut control. The shell also mounts AlertLayer, ToolApprovalLayer, NextActionPredictions and ChatDock.

These are existing shell surfaces and should not be accidentally collapsed into the six-workspace taxonomy. Their ownership and placement in the future global utility layer require a dedicated mapping pass.

## 4. Gap register

| ID | Confirmed gap | Consequence for target architecture | Severity |
|---|---|---|---|
| SRC-01 | Two Command Palette components and two Ctrl/Cmd+K listeners are mounted | Single-host consolidation must precede reliable global shortcut ownership | High |
| SRC-02 | Active tab is inferred from first pathname segment in two components | Cannot safely drive workspace/tab/feature selection or nested route context | High |
| SRC-03 | Sidebar, route generation and breadcrumbs each interpret navigation separately | Shared read-only descriptors and route-context resolution need explicit adapters | High |
| SRC-04 | BottomNav is a hard-coded five-item list | It is not derived from canonical workspace/tab/feature metadata | Medium |
| SRC-05 | Tablet uses non-desktop Sidebar behavior but has no BottomNav | Tablet needs its own deliberate navigation presentation | Medium |
| SRC-06 | Mobile Sidebar is a fixed version of the desktop section list | Does not satisfy the approved drill-in interaction model | Medium |
| SRC-07 | Breadcrumbs reconstruct labels heuristically from URL segments | Special routes need explicit route metadata/context | Medium |
| SRC-08 | Dynamic plugin entries are appended to a generic plugin section | Workspace/tab ownership and fallback placement remain unresolved | Medium |
| SRC-09 | Sidebar persists pinned/collapsed presentation state | Must remain distinct from active-route persistence and domain sessions | Low |
| SRC-10 | Route inventory includes passport/plugin/redirect/nested/legacy paths outside the primary nav list | Cutover must preserve deep links and compatibility paths | High |

## 5. Target architecture implications

The inspected code supports the direction already documented in Pass64–Pass68:

1. Keep the router's actual location authoritative; do not replace it with a second active-route store.
2. Add a read-only descriptor projection over existing registries and explicit route metadata. Do not turn the descriptor projection into a mutable mega-registry.
3. Resolve current workspace/tab/feature from exact route metadata, not by splitting the pathname and guessing.
4. Keep route compatibility metadata separate from menu visibility and passport visibility.
5. Preserve plugin contributions as dynamic and optional; do not count them among the 281 canonical static features.
6. Preserve the five BottomNav shortcuts only as a candidate legacy shortcut set until explicit membership is decided; do not silently convert them into a new workspace taxonomy.
7. Treat mobile and tablet as separate presentation modes, both backed by the same route/descriptor model.
8. Consolidate Command Palette only after comparing the two implementations' actions and dynamic sources; do not discard capabilities by choosing one based on file location.
9. Keep pinned items and collapsed sections as presentation preferences; do not introduce active workspace/tab persistence in this pass.
10. Retain all special route families and exact paths through any future navigation cutover.

## 6. Not established by this pass

- No runtime app was launched.
- No route-by-route browser verification was performed.
- No unit, integration, E2E, typecheck, lint or build command was run.
- No feature totals were recalculated from source.
- No route inventory counts were independently recounted.
- The underlying CORE/SYSTEM/CONTENT section modules were not fetched at the attempted paths.
- No plugin runtime state was queried.
- No source files were changed.
- No implementation approval is implied.

## 7. Recommended next audit pass

**Pass70 — Route & Feature Registry Reconciliation.** Inspect the actual CORE/SYSTEM/CONTENT section modules, route metadata types, route normalizer, panel map and passport selectors. Build a path-by-path reconciliation table that distinguishes:
- canonical feature ID;
- workspace/tab ownership (only where evidenced);
- menu item path;
- actual route path;
- aliases and redirects;
- nested/legacy/passport/plugin route family;
- menu visibility, passport visibility and feature-flag state;
- panel binding and implementation readiness.

This is still an audit/documentation pass. No runtime implementation should begin without separate explicit approval.
