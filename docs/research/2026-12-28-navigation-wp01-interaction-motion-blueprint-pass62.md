# Pass62 — Navigation Interaction & Motion Blueprint

**Date:** 2026-12-28  
**Repository:** `egilyad/ai-os-new` · **Branch:** `main`  
**Status:** interaction proposal; not approved for runtime implementation

## 1. Purpose

Specify how the proposed main navigation should respond to pointer, touch, keyboard, route changes, viewport changes, and reduced-motion preferences. This pass connects the structural hierarchy (Pass60) and workspace identity language (Pass61) into one coherent interaction model.

This is a design blueprint only. It does not settle unresolved navigation decisions, create routes, change feature ownership, or authorize runtime edits.

## 2. Protected scope

| Item | Protected baseline |
|---|---:|
| Workspaces | 6 |
| Tabs | 28 |
| Canonical features | 281 |
| Grouped techniques | 58 |
| Passport routes | 8 |
| Redirects | 7 |
| Nested routes | 17 |
| Legacy direct routes | 2 |
| Plugin routes | Dynamic, outside the static 281 |

The six workspaces, all tabs, and all canonical feature identities remain unchanged. The 58 techniques remain grouped under Cognitive Lab → Библиотека техник.

## 3. Interaction model

### Three navigation levels

1. **Workspace selection** establishes which workspace context is being browsed.
2. **Tab selection/expansion** scopes the feature list to one of that workspace's tabs.
3. **Feature activation** navigates to the exact registered feature destination.

The active workspace, active tab, and current feature are separate states. Do not infer one from another by string parsing or visual proximity.

### Source of truth

- Current URL/router location and resolved route metadata determine the actual active workspace, tab, and feature.
- Local interaction state may control only transient presentation: whether a pane is open, a sheet is visible, a disclosure is expanded, or a hover/focus treatment is active.
- Browser Back/Forward must recompute active states from the resolved route.
- Opening or closing navigation must not alter the current route.
- Viewport changes must not alter route identity.
- Never construct feature URLs from feature IDs. Use explicit registered paths and route compatibility metadata.
- Preserve query strings and hashes according to the existing route contract.

## 4. Pointer and touch behavior

| Gesture/action | Expected behavior |
|---|---|
| Hover workspace selector | Show restrained hover treatment and optional tooltip; do not navigate |
| Click/tap workspace selector | Request workspace selection; destination behavior remains gated by NAV-010 |
| Hover tab row | Highlight only the row; do not change selected tab |
| Click/tap tab row | Expand/select its feature group or navigate only according to the still-open NAV-011 decision |
| Click/tap feature row | Navigate to its exact registered route |
| Click current feature | Keep current route; avoid unnecessary duplicate transitions where router semantics permit |
| Open navigation surface | Change presentation state only |
| Close navigation surface | Restore focus to its opener where appropriate; preserve current route |
| Tap outside modal sheet | May dismiss only if the sheet pattern is approved and dismissal does not discard user input |
| Select a destination on mobile | Close the navigation surface after route transition succeeds; retain route context |

Hover is an enhancement, never a prerequisite. Touch users receive the same destinations and state information without hover-only controls.

## 5. Keyboard and focus behavior

- All actionable workspace, tab, feature, and utility controls must be reachable by keyboard in a predictable order.
- Use semantic buttons for actions and links for actual navigation destinations; do not use clickable generic containers as substitutes.
- Tab navigation follows the visible reading order. Arrow-key behavior may be added only where the final widget pattern and semantics justify it; do not introduce conflicting nested keyboard models.
- Enter/Space activate controls according to their native semantics.
- Escape closes the topmost dismissible navigation surface or popover, not the entire application context.
- On closing a modal navigation sheet, restore focus to the control that opened it.
- On route navigation, focus handling should follow the application's established route/content accessibility pattern; do not steal focus during unrelated panel expansion.
- Focus indicators remain visible and independent of workspace accent colors.
- Collapsed icon-only controls require accessible names and discoverable labels/tooltips.

## 6. Proposed motion language

These values are starting points for later visual validation, not approved implementation tokens.

| Interaction | Candidate duration | Motion character |
|---|---:|---|
| Hover / pressed surface | 100–140 ms | Immediate, subtle color/surface transition |
| Workspace selection marker | 140–180 ms | Short opacity/position transition |
| Tab disclosure | 160–200 ms | Compact height/opacity transition |
| Contextual pane reveal | 180–220 ms | Small horizontal/opacity transition |
| Mobile sheet open/close | 220–280 ms | Smooth, controlled slide with dimmed backdrop |
| Tooltip | 250–350 ms delay | Fade, no travel-heavy motion |

### Motion constraints

- Prefer opacity and transform over layout-triggering animation.
- Avoid spring overshoot, bouncing, parallax, and large-scale movement in the primary navigation.
- Do not animate the entire 281-feature list as one large sequence.
- Avoid moving the content surface when a local row selection can provide sufficient feedback.
- Keep motion consistent across workspace identities; accent color must not change animation behavior.
- Respect `prefers-reduced-motion`: remove nonessential movement and use immediate state changes or minimal opacity changes.
- Motion must not delay activation or make navigation feel slower.
- No animation is used to imply loading, availability, or readiness unless that state is actually supplied by its owning system.

## 7. State and transition contract

Transient navigation presentation may use the following conceptual states. This is not a proposal for a new persistent domain store.

| State | Meaning | Exit/transition |
|---|---|---|
| `closed` | Contextual/mobile navigation surface hidden | Open action → `open` |
| `open` | Navigation surface visible | Close/Escape/destination → `closed` |
| `workspace-context` | A workspace's tab list is being browsed | Workspace change, route change, or close |
| `tab-context` | A tab's feature list is being browsed | Tab change, workspace change, route change, or close |
| `route-transition` | Router is processing a destination change | Resolved route → derive active states |
| `route-resolved` | Active context derived from router metadata | Subsequent route event |

Rules:
- The router-derived context always outranks stale transient selection.
- If a route changes externally (Back/Forward, deep link, redirect), update the active workspace/tab/feature without requiring a menu click.
- If the route cannot be mapped to a canonical workspace feature (for example, a passport or plugin route), use its explicit route metadata and existing fallback behavior; do not force it into a guessed workspace.
- Do not persist these transient states across reloads in this pass.
- Do not add last-workspace/tab restoration; NAV-012 remains open.

## 8. Responsive interaction

### Desktop

- Workspace rail remains the first-level navigation surface in the Pass60 candidate.
- Hover provides preview feedback only; click/keyboard activation performs the action.
- The contextual pane exposes tabs and selected-tab features.
- If the rail or pane is collapsed, labels remain available through accessible names and tooltips.
- Pane collapse/width and persistence remain open under NAV-013.

### Tablet

- Preserve identical hierarchy, route authority, selected states, and control semantics.
- If the approved design uses an overlay, opening/closing it must not reset the route or selected context.
- Avoid leaving a partially clipped contextual pane or inaccessible controls behind the overlay.
- Compact rail versus overlay remains open under NAV-014.

### Mobile

- Use the Pass60 full-height/near-full-height sheet candidate until NAV-015 is decided.
- The user must be able to understand the current drill-in level and return to the preceding level.
- The sheet has a visible close control, accessible title, and predictable Escape/back behavior where supported.
- Destination activation closes the sheet after navigation; dismissal without destination preserves the current page.
- BottomNav/BottomShortcutBar remains a secondary layer and does not replace access to all workspaces, tabs, or features.
- Drill-in versus accordion and shortcut membership remain open under NAV-015/NAV-016.

## 9. Global utilities and overlays

Command Palette, Notifications/Approvals, Assistant entry, and Quick Access remain outside the six-workspace hierarchy.

- Utility activation must not accidentally select or expand a workspace.
- Overlays and popovers have a clear dismissal model and focus restoration.
- Only one modal layer should own Escape at a time; nested overlays must close topmost-first.
- Command Palette host/shortcut ownership remains unapproved under NAV-017.
- Quick Access placement and behavior remain unapproved under NAV-018.
- Notifications/Approvals grouping and Assistant entry placement remain open; ChatDock remains a separate domain surface.
- Search Center `/search` remains explicitly unapproved.

## 10. Error, loading, and unavailable states

- Navigation controls must not invent destination availability.
- Pending route transitions may show a restrained progress indication only when the router/runtime exposes a real pending state.
- A failed navigation must not leave the UI claiming a destination is active; keep the last resolved route context authoritative.
- Disabled controls must expose disabled semantics and must not look merely unselected.
- Runtime availability, implementation readiness, feature flags, passport visibility, and domain status remain separate dimensions.
- Do not add a generic status enum to the navigation model.

## 11. Accessibility and performance acceptance

- Keyboard-only navigation covers all six workspaces, 28 tabs, and all 281 features.
- Screen readers receive meaningful names, roles, and selected/current state.
- Focus is visible and restored after dismissing modal navigation.
- Touch targets meet the project's accessibility target; exact dimensions require final layout review.
- Text and non-text contrast are verified against rendered colors.
- Reduced-motion behavior is verified.
- No hover-only action or color-only status exists.
- Large lists avoid unnecessary staggered animation and expensive per-item effects.
- Route changes, deep links, redirects, query/hash, Back/Forward, passport routes, and plugin routes preserve compatibility.

## 12. Decisions intentionally left open

This pass does not close:
- NAV-010 — workspace entry destination behavior;
- NAV-011 — tab navigation versus grouping behavior;
- NAV-012 — last workspace/tab/route restoration;
- NAV-013 — desktop rail/pane dimensions and collapse;
- NAV-014 — tablet compact rail versus overlay;
- NAV-015 — mobile drill-in versus accordion;
- NAV-016 — BottomShortcutBar membership;
- NAV-017 — canonical Command Palette host and shortcut owner;
- NAV-018 — Quick Access placement and behavior;
- NAV-020 — plugin placement/fallback;
- NAV-026 — final motion tokens and metadata density;
- NAV-027 — explicit runtime implementation approval.

The timing values in this pass are candidates only. They do not silently resolve NAV-026.

## 13. Acceptance criteria for a future implementation

- [ ] Pointer, touch, and keyboard interactions expose the same navigation capabilities.
- [ ] Hover never causes navigation.
- [ ] Workspace, tab, and feature states remain distinct.
- [ ] URL/router metadata remains authoritative after clicks, deep links, redirects, Back/Forward, and viewport changes.
- [ ] Opening/closing navigation does not alter route identity.
- [ ] Feature activation uses exact registered paths.
- [ ] Focus order, Escape behavior, and focus restoration are verified.
- [ ] Reduced-motion mode removes nonessential movement.
- [ ] No animation or color is the sole carrier of state.
- [ ] All six workspaces, 28 tabs, 281 features, and 58 grouped techniques remain intact.
- [ ] Existing aliases, redirects, nested/legacy routes, passports, and dynamic plugin routes remain compatible.
- [ ] No Search Center, new workspace, synthetic route, or new persistence is introduced without approval.

## 14. Scope and verification

- Inputs reviewed on `main`: Pass58 decision register, Pass60 main-menu composition, Pass61 workspace identity and iconography.
- Inventory baseline carried forward: 6 workspaces, 28 tabs, 281 canonical features, 58 grouped techniques.
- This pass defines interaction contracts and candidate motion values only.
- No runtime source changed.
- Tests, typecheck, lint, build, CI, and browser E2E were not run.
- Status remains **proposal / documentation-only / not approved for implementation**.
