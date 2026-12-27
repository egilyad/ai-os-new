# Pass66 — Navigation Visual Layout Specification

**Date:** 2026-12-28  
**Repository:** `egilyad/ai-os-new` · **Branch:** `main`  
**Status:** visual geometry proposal documented; approval pending; runtime implementation not approved

## 1. Purpose and authority

Translate the Pass64 target architecture and Pass65 approval boundary into measurable layout guidance for Desktop, Tablet, and Mobile.

This is a design specification, not a code change or approval. All dimensions below are proposed starting ranges. They must be validated in a rendered prototype against real content, localization, accessibility, and supported viewport sizes before becoming implementation tokens.

Protected inventory remains 6 workspaces, 28 tabs, 281 canonical features, and 58 grouped techniques. Existing route classes, aliases, redirects, query/hash behavior, deep links, and dynamic plugin routes remain intact. No menu layout may hide a feature from route reachability.

## 2. Existing responsive baseline

Earlier source audit recorded the current responsive thresholds as mobile below 768px and tablet below 1024px. Pass66 uses these only as provisional bands for design exploration; exact breakpoint ownership must be confirmed from current source before implementation.

| Band | Provisional width | Navigation mode |
|---|---:|---|
| Mobile | <768px | Full-height drill-in navigation sheet |
| Tablet | 768–1023px | Compact workspace selector + contextual overlay |
| Desktop | >=1024px | Persistent workspace rail + contextual pane + content |
| Wide desktop | >=1440px | Same desktop model; allow content breathing room, not extra navigation levels |

Do not introduce a breakpoint-specific destination model. All bands consume the same route context and descriptor projection.

## 3. Desktop geometry

### 3.1 Standard desktop (1024–1439px)

Proposed shell:
- Global header: 60–64px high.
- Workspace rail: 72–80px wide.
- Contextual pane: 280–320px wide.
- Main content: remaining width, with 24–32px inner horizontal padding.
- Header content aligns with the main shell; no duplicate workspace rail in the header.
- Main content keeps the existing FeatureOutlet and existing route panel.

At 1024px, the combined rail, pane, and content padding must not force the content surface below a usable minimum. If necessary, the contextual pane may use its compact approved presentation; do not silently shrink text or clip feature labels.

### 3.2 Wide desktop (>=1440px)

- Keep the same three-zone information architecture.
- Rail remains 72–80px; do not widen it merely because the viewport is larger.
- Context pane remains 280–320px unless a validated content need justifies a bounded adjustment.
- Main content receives the additional width.
- Optional maximum content width belongs to the individual feature surface, not to the navigation shell.
- Do not add a fourth navigation column or duplicate quick links.

### 3.3 Rail behavior

- Six workspaces remain peer destinations, in stable order.
- Expanded rail displays icon and full label.
- A compact/icon-only rail is permitted only when the control has an accessible name and visible focus state; tooltip is supplementary, not the sole label.
- Selected workspace is derived from resolved route context, not hover or stale local state.
- Hover and focus previews never navigate.
- Candidate rail width 72–80px is not an approved token.

### 3.4 Context pane behavior

- Header shows current/browsed workspace identity and optional concise context.
- Tabs appear as a compact hierarchical list; feature rows appear only for the selected/browsed tab.
- Do not render all 281 features simultaneously.
- Feature title is primary. Secondary description/category is shown only when it materially distinguishes similar entries.
- Long labels wrap or truncate with a discoverable full accessible name; no silent clipping.
- Pane scrolling is independent from the main content surface.
- Collapse/overlay state is presentation-only and is not persisted in v1 unless separately approved.

## 4. Tablet geometry (768–1023px)

Recommended composition:
- Header: 56–64px.
- Workspace selector: compact persistent control, approximately 56–64px wide when rail-based, or a clearly labeled selector in the header.
- Context pane: overlay/drawer approximately 300–340px wide, constrained to the available viewport.
- Main content padding: 20–24px.
- Opening the pane must not change the current route.
- Selecting a feature navigates using its exact registered path and closes the overlay after route resolution.
- Dismissal without navigation leaves the route unchanged.
- Overlay supports Escape, backdrop dismissal where appropriate, focus containment, and focus restoration.

The exact choice between compact rail and header selector remains an approval item; do not implement both competing selectors.

## 5. Mobile geometry (<768px)

Recommended full-height or near-full-height drill-in sheet:
- Header: approximately 56px.
- Horizontal page/sheet padding: 16px.
- One navigation level is visible at a time.
- Level 1: six workspaces.
- Level 2: tabs for the selected workspace.
- Level 3: features for the selected tab.
- Persistent visible Back and Close controls at deeper levels.
- Use the full label and a generous touch row; proposed row height 48–56px.
- Keep the current route visible behind/under the sheet only as the host layout allows; do not create a replacement content route.
- Selecting a destination closes the sheet after route resolution.
- Closing or swiping away without destination selection preserves the current route.
- BottomNav/BottomShortcutBar remains secondary and is never the only access path to any canonical feature.

Mobile navigation must not become a horizontally compressed version of the desktop three-column layout.

## 6. Global header and utility geometry

Global utilities remain independent of workspace/tab ownership:
- Product identity / menu opener;
- route-derived breadcrumbs where space permits;
- Command Palette entry;
- Notifications/Approvals;
- Assistant entry;
- Quick Access.

Desktop may show utility labels where space allows. Tablet and mobile may use icon controls with accessible names and tooltips where supported. Do not place every utility inside the workspace hierarchy or create a seventh workspace.

Utility ordering and exact iconography remain subject to decision lock. Existing utility behavior and domain semantics must be preserved.

## 7. Visual tokens — candidates only

| Token | Candidate |
|---|---|
| Canvas | `#FAF9F5` |
| Secondary surface | `#F4F2EC` |
| Primary ink | `#141413` |
| Brand terracotta | `#D97757` |
| Deeper terracotta | `#C96442` |
| Large surface radius | 16–20px |
| Control/small surface radius | 10–14px |
| Desktop rail width | 72–80px |
| Context pane width | 280–320px |

Workspace identity candidates from Pass61/64 remain subordinate accents:
- Workspace: `#6486A8`
- Cognitive Lab: `#9476B8`
- Agents: `#568F83`
- Knowledge: `#78966B`
- Engineering: `#6F8298`
- Administration: `#B18A55`

These values are not approved production tokens. Validate actual foreground/background pairs for WCAG contrast; never use workspace color alone to express active, disabled, readiness, approval, security, or runtime status. Default appearance remains light.

## 8. Density, typography, and touch

- Navigation labels must remain readable at the smallest supported viewport and normal system text scaling.
- Proposed desktop feature row height: 40–44px; tablet/mobile touch row: 48–56px.
- Use one consistent icon family and optical size; icon-only controls require accessible names.
- Keep hierarchy visible through spacing, weight, indentation, and selected-state treatment rather than excessive badges.
- Avoid displaying status metadata for every feature.
- Preserve long translated labels and narrow-window behavior; test both Russian and English labels.
- Ensure focus indicators remain visible on warm-paper surfaces.
- Verify pointer, keyboard, touch, and screen-reader semantics.

## 9. Motion and interaction

Candidate ranges inherited from Pass62; not approved tokens:
- Hover/pressed: 100–140ms.
- Workspace marker: 140–180ms.
- Tab disclosure: 160–200ms.
- Context pane: 180–220ms.
- Mobile sheet: 220–280ms.
- Tooltip delay: 250–350ms.

Prefer opacity and restrained transform. Avoid bounce, large staggered lists, or motion that delays access. Respect `prefers-reduced-motion`; reduced motion must not remove state feedback. Hover is never required for navigation.

## 10. Content and viewport stress cases

Prototype and test at minimum:
- 360×800 and 390×844 mobile;
- 768×1024 and 900×800 tablet;
- 1024×768, 1280×800, and 1440×900 desktop;
- 1920×1080 wide desktop;
- narrow landscape mobile;
- browser zoom / enlarged text;
- long Russian and English workspace/tab/feature labels;
- empty, loading, error, and populated feature panels;
- deep link into nested, passport, legacy, redirect, and plugin routes.

These are proposed validation viewports, not a claim that every device class has been tested.

## 11. Acceptance criteria for a future prototype

1. All six workspaces, 28 tabs, 281 canonical features, and 58 techniques remain represented without duplication or loss.
2. All current route classes resolve to the same content as before; route identity is not derived from layout state.
3. Desktop uses the three-zone hierarchy without horizontal overflow at 1024px.
4. Tablet overlay and mobile drill-in navigation do not mutate route until a destination is selected.
5. Back/Forward, refresh, query/hash, aliases, redirects, nested routes, legacy routes, passport routes, and plugin routes preserve behavior.
6. Every feature remains reachable without hover and without BottomNav.
7. Keyboard focus, Escape, focus restoration, touch targets, contrast, text scaling, and reduced motion pass accessibility review.
8. No new persistence, route, workspace, feature, domain model, or plugin runtime contract is introduced.
9. Existing FeatureOutlet and feature panels remain the content surface.
10. Prototype dimensions are measured against actual rendered UI before final token approval.

## 12. Approval status and implementation boundary

- Dimensions, breakpoints, typography density, row heights, and visual tokens: **proposal / approval pending**.
- Tablet selector form and utility ordering: **open decision**.
- Bottom shortcut membership: **deferred**.
- Runtime implementation NAV-027: **not approved**.
- No source/runtime files changed in Pass66.
- No tests, typecheck, lint, build, CI, or browser E2E were run.
- This pass documents visual requirements only; it does not authorize Slice 1 or later implementation.

## 13. Inputs and verification

Inputs read from `main`:
- Pass64 — Final Main Menu Architecture Blueprint;
- Pass65 — Navigation Approval & Implementation Scope.

Inventory arithmetic carried forward:
- Workspaces: 6;
- Tabs: 28;
- Canonical features: 281;
- Techniques: 58;
- Workspace feature totals: 32 + 131 + 24 + 18 + 32 + 44 = 281.

**Final status:** visual layout specification documented; all proposed values remain reviewable; runtime implementation not approved.
