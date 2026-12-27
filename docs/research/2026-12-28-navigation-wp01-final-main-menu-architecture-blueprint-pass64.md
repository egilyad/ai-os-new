# Pass64 — Final Main Menu Architecture Blueprint

**Date:** 2026-12-28  
**Repository:** `egilyad/ai-os-new` · **Branch:** `main`  
**Status:** consolidated target architecture; recommendation set pending approval; runtime implementation not approved

## 1. Executive architecture

SuperAgents OS main navigation is defined as one responsive, route-aware navigation shell with three nested destination levels and a separate global utility layer.

**Destination hierarchy**

`Workspace → Tab → Canonical Feature → Existing registered route`

**Global layer**

Command Palette · Notifications/Approvals · Assistant entry · Quick Access · dynamic Extensions contributions

The global layer is not a seventh workspace. The main content remains the existing FeatureOutlet and existing feature panels; navigation does not replace them with synthetic landing pages or a new content system.

This document consolidates Pass54–63 architecture, composition, identity, interaction, readiness, and decision recommendations. It is a target blueprint, not authorization to implement.

## 2. Protected product inventory

| Workspace | Tabs | Canonical features | Existing primary route reference |
|---|---:|---:|---|
| Workspace | 6 | 32 | `/` |
| Cognitive Lab | 6 | 131 | `/synthesis` |
| Agents | 4 | 24 | `/agents` |
| Knowledge | 3 | 18 | `/knowledge` |
| Engineering | 4 | 32 | `/project-os` |
| Administration | 5 | 44 | `/keys` |
| **Total** | **28** | **281** | — |

Additional route classes remain distinct:
- 58 techniques grouped under Cognitive Lab → Библиотека техник;
- 8 Component Registry passport routes;
- 7 redirects;
- 17 nested routes;
- 2 legacy direct routes;
- dynamic plugin routes outside the static 281-feature baseline.

No feature, tab, workspace, ownership assignment, or route is removed, merged, or reassigned by this architecture.

## 3. Canonical shell composition

### 3.1 Desktop target

Three destination zones plus one global utility/header row:

1. **Workspace rail** — six peer selectors with identity icon, full label, and selected state.
2. **Contextual navigation pane** — active workspace title, its tabs, and features belonging to the currently browsed tab.
3. **Main content surface** — existing FeatureOutlet and existing route content.
4. **Global header/utility row** — product identity, route-derived breadcrumbs, and cross-workspace utilities.

The workspace rail is not duplicated in the global header. The contextual pane must not become a second content dashboard. Pane/rail dimensions and collapse behavior require visual approval.

### 3.2 Tablet target

Keep the same hierarchy and identity semantics. Recommended presentation is a compact persistent workspace selector plus a contextual overlay/panel for tabs and features. At narrower widths the selector may become a compact header control. Breakpoints and exact form require validation.

### 3.3 Mobile target

Recommended full-height or near-full-height drill-in sheet:
- level 1: six workspaces;
- level 2: tabs for the selected workspace;
- level 3: features for the selected tab;
- visible back and close controls;
- route navigation closes the sheet after successful resolution;
- dismissal without navigation preserves the current route.

BottomNav/BottomShortcutBar remains secondary and cannot be the only way to reach destinations. Exact shortcut membership remains deferred.

## 4. Workspace identity system

Use one Lucide icon family, consistent optical sizing, stroke, alignment, and squircle-like surfaces. Proposed icon and accent pairings:

| Workspace | Icon candidate | Accent reference |
|---|---|---|
| Workspace | `panels-top-left` | `#6486A8` |
| Cognitive Lab | `brain-circuit` | `#9476B8` |
| Agents | `bot` | `#568F83` |
| Knowledge | `network` | `#78966B` |
| Engineering | `blocks` | `#6F8298` |
| Administration | `sliders-horizontal` | `#B18A55` |

These are candidates, not final tokens. Product foundation remains warm paper:
- canvas `#FAF9F5`;
- secondary surface `#F4F2EC`;
- primary ink `#141413`;
- terracotta brand accent `#D97757` / `#C96442`.

Workspace accents are small identity cues, not separate themes. Never communicate active, focus, disabled, loading, readiness, availability, security, approval, or domain status by color alone.

## 5. Navigation component architecture

The following component boundaries are proposed logical responsibilities, not a commitment to exact filenames:

| Component | Responsibility |
|---|---|
| NavigationShell | Responsive shell composition and shared route context |
| WorkspaceSwitcher | Six peer workspace selectors |
| WorkspaceTabNavigator | Tabs belonging to the active/browsed workspace |
| FeatureNavigator | Canonical feature destinations for selected tab |
| GlobalUtilityBar | Global utilities independent of workspace ownership |
| CommandPaletteHost | One approved global palette host/shortcut owner |
| QuickAccessPanel | Pinned/recent canonical feature shortcuts |
| BreadcrumbTrail | Breadcrumbs derived from resolved route metadata |
| MobileNavigationSheet | Mobile drill-in navigation surface |
| BottomShortcutBar | Secondary shortcuts only |
| NavigationDescriptorAdapter | Read-only projection from specialized registries |
| RouteContextResolver | Explicit route metadata → active navigation context |

The Feature Descriptor is a read-only presentation projection. It must not replace or mutate the route registry, Component Registry, PluginRegistry, PluginHost, passport registry, or domain registries.

## 6. Data flow and source of truth

`Specialized registries + explicit route metadata`
→ `read-only descriptor projection`
→ `RouteContextResolver`
→ `NavigationShell`
→ `workspace / tab / feature presentation`

Rules:
- URL/router location and resolved route metadata are authoritative for current route state.
- Workspace, browsed tab, route-current tab, and current feature are distinct concepts.
- UI-local state may control only transient presentation: pane open/collapse, selected browsing group, sheet visibility, disclosure, hover, and focus.
- Back/Forward, deep links, redirects, refresh, query/hash changes, and viewport changes recompute active context from route metadata.
- Never construct a URL from a feature ID or tab ID. Use exact registered paths and route compatibility metadata.
- Preserve query strings, hashes, aliases, redirects, nested and legacy behavior.
- No last-workspace/tab/route persistence in v1 unless separately approved.

### Route classes

The resolver must distinguish:
- root route;
- canonical feature route;
- alias/redirect;
- nested route;
- legacy direct route;
- passport detail route;
- dynamic plugin route;
- not-found route.

Passport and plugin pages must not be falsely represented as ordinary canonical feature routes. Unknown or ambiguous paths must not select an unrelated workspace.

## 7. Interaction contract

- Hover is preview feedback only; it never navigates.
- Workspace activation is click/tap/keyboard and uses its approved existing primary route.
- Tab activation selects/expands a feature group; it does not create a synthetic tab route.
- Feature activation navigates to its exact registered path.
- Opening/closing a navigation surface changes presentation only, never route identity.
- Destination activation closes the mobile sheet after route resolution.
- Escape dismisses only the topmost dismissible layer.
- Closing a modal sheet restores focus to its opener.
- Use semantic links for navigation and buttons for actions.
- Keyboard and touch expose the same destinations; hover is never required.
- Active workspace, active/browsed tab, and current feature have visually distinct states.

Candidate motion ranges from Pass62 (not approved tokens):
- hover/pressed 100–140 ms;
- workspace marker 140–180 ms;
- tab disclosure 160–200 ms;
- contextual pane 180–220 ms;
- mobile sheet 220–280 ms;
- tooltip delay 250–350 ms.

Prefer opacity/transform, avoid bounce and large staggered lists, and respect reduced-motion preferences.

## 8. Global utilities

- **Command Palette:** target one global host and one shortcut owner. Audit both existing implementations and their actual mounts/listeners before any consolidation.
- **Notifications/Approvals:** remain global and preserve their existing domain-specific semantics.
- **Assistant entry / ChatDock:** remain global entry points but ChatDock/domain session state stays separate from navigation UI state.
- **Quick Access:** global utility, not a workspace. Store canonical feature IDs and resolve through explicit ID-to-route mapping; never treat stored IDs as URLs.
- **Extensions:** dynamic plugin contributions remain outside the static 281. Optional placement metadata is presentation-only. A neutral Extensions fallback is recommended when placement is absent, pending plugin contract review.
- Specialized Message, Knowledge, Memory, and Wiki search surfaces remain domain-specific; they are not silently merged into the global palette.
- Search Center `/search` remains unapproved and out of scope.

## 9. Visual and accessibility requirements

- Default appearance remains light; do not default to dark mode.
- Warm-paper foundation, restrained terracotta brand accent, subtle texture, Lucide icons, consistent squircle geometry.
- Workspace selectors show full labels in expanded surfaces. Icon-only collapsed controls require accessible names and discoverable labels/tooltips.
- Visible keyboard focus, correct selected/current semantics, accessible names and roles.
- Verify text and non-text contrast using actual rendered combinations.
- Verify touch targets at final dimensions.
- Reduced-motion behavior must be tested.
- Metadata density remains restrained: feature title first; category/description only when it improves distinction.
- Do not add readiness/availability badges to every menu item.

## 10. Domain and state boundaries

Navigation presentation must not collapse or mutate:
- project vs agent task ownership;
- project runs vs agent executions;
- chat/debate sessions vs Workbench UI state;
- provider, approval, security, and runtime availability statuses;
- passport visibility vs implementation readiness;
- menu visibility vs route reachability;
- feature flags vs runtime availability.

Do not introduce a universal status enum or move domain sessions into navigation state.

## 11. Recommended decision set — approval pending

| ID | Recommendation | Status |
|---|---|---|
| NAV-010 | Workspace activation opens existing primary route | Pending |
| NAV-011 | Tabs group/expand; features navigate | Pending |
| NAV-012 | No navigation persistence in v1 | Pending |
| NAV-013 | Desktop workspace rail + contextual pane + content | Pending |
| NAV-014 | Tablet compact selector + contextual overlay | Pending |
| NAV-015 | Mobile drill-in sheet | Pending |
| NAV-016 | Bottom shortcuts secondary; exact members deferred | Deferred |
| NAV-017 | One palette host after mount/listener audit | Pending |
| NAV-018 | Quick Access in global utility layer | Pending |
| NAV-020 | Plugin placement metadata + neutral fallback | Pending |
| NAV-026 | Pass62 motion candidates and restrained metadata/color | Pending |
| NAV-027 | Runtime implementation approval | Not approved |

Pass64 consolidates recommendations but does not convert them into user-approved decisions. Only NAV-027 is intentionally closed as a hard gate: no runtime implementation is authorized.

## 12. Implementation readiness and sequence

After explicit decision lock, implementation should proceed in independently reviewable phases:

- **P0 — Decision lock:** record approved/modified/deferred decisions and bounded scope.
- **P1 — Baseline characterization:** capture 281 IDs, 28 tabs, owners, routes, 58 techniques, passports, redirects, nested/legacy and plugin behavior in tests.
- **P2 — Read-only descriptor projection:** pure projector and narrow adapters; no React route elements or domain runtime imports.
- **P3 — Route context resolver:** explicit route metadata, route-class handling, ID-to-route index; test direct loads/history/query/hash.
- **P4 — Desktop shell:** shared navigation primitives integrated while preserving existing FeatureOutlet and global layers.
- **P5 — Tablet/mobile:** same descriptors and route context, responsive presentation only.
- **P6 — Global utilities:** palette, Quick Access, breadcrumbs, plugin contributions only within approved scope.
- **P7 — Parity cutover:** E2E and acceptance evidence, isolated cutover, later cleanup, documented rollback.

No phase begins until its gate is approved. Keep existing Sidebar and route registry intact until parity and separate cutover approval.

## 13. Acceptance matrix

| Area | Required evidence |
|---|---|
| Inventory | 6 workspaces, 28 tabs, 281/281 features, 58 techniques; no missing/duplicate IDs |
| Ownership | No reassignment; descriptors reconcile with source registries |
| Route classes | Root, canonical, aliases, redirects, nested, legacy, passports, plugins, not-found |
| History | Deep links, refresh, Back/Forward, query/hash, redirect behavior |
| Context | Active workspace/tab/feature derived from route metadata |
| Responsive | Desktop/tablet/mobile reach every canonical destination |
| Utilities | Palette shortcut ownership, Quick Access resolution, breadcrumbs, notifications, assistant |
| Accessibility | Keyboard, screen reader semantics, focus, Escape, touch, contrast, reduced motion |
| Compatibility | Existing feature panels and domain sessions unchanged |
| Release | Typecheck, lint, build, targeted tests, browser E2E, rollback evidence |

Wiki generated-document auto-sync is not a PR/CI code gate. CI should validate code/build/test behavior rather than block on derived Markdown synchronization.

## 14. Explicit non-goals

- No new workspace or feature.
- No synthetic tab routes or overview landing pages.
- No Search Center `/search`.
- No implicit persistence or new navigation storage schema.
- No route generation from IDs.
- No plugin runtime redesign.
- No domain status/session unification.
- No removal of existing Sidebar, palette, or route code before parity.
- No runtime source changes in this pass.

## 15. Verification

- Inputs read from `main`: Pass59 implementation readiness, Pass60 composition, Pass61 identity, Pass62 interaction/motion, Pass63 decision resolution.
- Inventory baseline: 6 workspaces, 28 tabs, 281 canonical features, 58 grouped techniques.
- This document is a consolidated target architecture and recommendation set.
- No runtime source changed.
- Tests, typecheck, lint, build, CI, and browser E2E were not run.
- Status: **architecture documented / decisions pending / runtime implementation not approved**.
