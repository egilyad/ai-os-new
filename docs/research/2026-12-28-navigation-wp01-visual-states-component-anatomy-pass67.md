# Pass67 — Navigation Visual States & Component Anatomy

**Date:** 2026-12-28  
**Repository:** `egilyad/ai-os-new` · **Branch:** `main`  
**Status:** component anatomy and state contract documented; visual approval pending; runtime implementation not approved

## 1. Purpose and boundaries

Define the visual anatomy and interaction-state contract for each part of the proposed main navigation. Pass67 builds on Pass61 (workspace identity), Pass62 (interaction/motion), Pass64 (final architecture), Pass65 (approval boundary), and Pass66 (layout geometry).

This remains a design/documentation pass. It does not approve implementation, change feature identity, add routes, or replace existing panels.

Protected baseline:
- 6 workspaces;
- 28 tabs;
- 281 canonical features;
- 58 techniques grouped under Cognitive Lab → Библиотека техник;
- 8 passport routes, 7 redirects, 17 nested routes, 2 legacy direct routes;
- dynamic plugin routes remain separate from the static 281-feature inventory.

## 2. Shared visual language

### 2.1 Surface hierarchy

Use a restrained three-level surface system:
1. **Application canvas:** warm paper `#FAF9F5`.
2. **Navigation surface:** secondary paper `#F4F2EC`, separated by subtle border/tonal contrast.
3. **Interactive item surface:** transparent at rest; subtle neutral surface on hover/focus/pressed; persistent but restrained selected treatment.

Primary ink candidate: `#141413`. Brand terracotta candidates: `#D97757` and `#C96442`.

No dark-by-default state. No six independent workspace themes. Workspace accents remain small identity cues and never replace the brand palette or encode domain status.

### 2.2 Geometry

Carry Pass66 candidates forward:
- Large surfaces: 16–20px radius.
- Controls/small surfaces: 10–14px radius.
- Desktop rail: 72–80px.
- Desktop contextual pane: 280–320px.
- Desktop feature row: 40–44px.
- Tablet/mobile touch row: 48–56px.
- Workspace icon: 20–22px desktop; 22–24px touch surfaces.

These are design ranges, not approved CSS tokens. Validate with actual rendered controls and text.

### 2.3 Icon rules

Use Lucide consistently, checking exact icon availability in the installed package before implementation. Workspace identity candidates:
- Workspace — `panels-top-left`, accent `#6486A8`.
- Cognitive Lab — `brain-circuit`, accent `#9476B8`.
- Agents — `bot`, accent `#568F83`.
- Knowledge — `network`, accent `#78966B`.
- Engineering — `blocks`, accent `#6F8298`.
- Administration — `sliders-horizontal`, accent `#B18A55`.

Keep icon bounding boxes, optical weight, and alignment consistent. Do not use emoji or mix icon families for the six core workspace selectors.

## 3. Workspace selector anatomy

Each of the six peer selectors contains:
- consistent icon surface;
- full workspace label in expanded/touch contexts;
- selected/current visual treatment;
- accessible name and selected/current semantics appropriate to the control.

### State matrix

| State | Visual contract | Behavior |
|---|---|---|
| Default | Neutral/transparent surface; restrained workspace icon accent | No route change |
| Hover | Subtle neutral surface | Preview only; never navigates |
| Keyboard focus | Clearly visible focus ring, independent of accent | No route change until activation |
| Selected/current | Persistent neutral selected surface plus marker/border/shape cue and clear label | Derived from resolved route context |
| Pressed | Brief tactile surface response; no layout shift | Activation follows approved workspace decision |
| Disabled | Explicit disabled semantics and distinct muted treatment | Only when actual owning system marks it unavailable; never inferred from inactive state |

Active workspace is not the same as active tab or current feature. These states must remain visually distinguishable.

### Compact rail

Icon-only presentation is permitted only if accessible names are exposed and labels are discoverable. Tooltip is supplementary. Do not use workspace color as the sole selected indicator.

## 4. Tab row anatomy

A tab row contains:
- concise tab title;
- optional disclosure indicator;
- optional restrained feature count only if it improves orientation and is verified against the source manifest;
- distinct selected/browsed treatment.

### State matrix

| State | Visual contract | Behavior |
|---|---|---|
| Default | Neutral row, normal text | Group remains collapsed/unselected |
| Hover | Subtle row surface | Does not change tab context |
| Focus | Visible keyboard ring | Activation available via native semantics |
| Selected/browsed | Clear neutral highlight and non-color cue | Shows that tab's feature group |
| Expanded | Disclosure indicator and visible child feature list | Presentation state only |
| Pressed | Brief surface response | No layout jump |
| Disabled | Explicit disabled semantics only when justified | Must not imply that features are deleted or routes unavailable |

Tab selection/expansion remains subject to NAV-011 approval. No synthetic tab route is created.

## 5. Feature row anatomy

A feature row contains:
- feature title as the primary label;
- optional short descriptor/category only where it distinguishes similar features;
- optional icon only when a meaningful, source-backed icon mapping exists;
- current-route indication derived from route metadata.

Do not add status badges to every row. Do not infer readiness, availability, or implementation status from menu visibility.

### State matrix

| State | Visual contract | Behavior |
|---|---|---|
| Default | Text-first neutral row | Link to exact registered route |
| Hover | Subtle neutral surface | Preview only |
| Keyboard focus | Visible focus indicator | Enter activates link |
| Current route | Persistent selected surface plus non-color cue | Expose current-page semantics where appropriate |
| Pressed | Brief tactile response | No layout shift |
| Loading | Only if route transition state is truly exposed by router | Never fabricate loading from click alone |
| Disabled | Only if route owner supplies a real disabled state | Must not silently remove route reachability |

Use semantic links for actual destinations. Do not create URLs from feature IDs. Preserve aliases, query/hash, nested routes, and existing canonical path behavior.

## 6. Contextual pane anatomy

The pane is composed of:
1. workspace heading (identity icon + full label);
2. optional concise workspace description;
3. tab list;
4. selected tab's feature list;
5. optional contextual utility only if already part of approved navigation scope.

Behavior:
- Pane scroll is independent from the main FeatureOutlet.
- Feature list is scoped to one selected/browsed tab; never dump all 281 items into one flat list.
- Long labels wrap or truncate with full accessible text; no silent clipping.
- Pane open/collapse is presentation state only.
- Route changes from Back/Forward or deep links refresh route-derived context even if the pane is closed.
- Do not persist pane state in v1 without separate approval.

## 7. Global utility controls

Global utilities are not workspace destinations and do not count as a seventh workspace:
- Command Palette;
- Notifications/Approvals;
- Assistant entry;
- Quick Access;
- product identity/menu opener;
- route-derived breadcrumbs where space permits.

Each utility control needs:
- stable icon family and optical size;
- accessible name;
- visible focus treatment;
- clear distinction between action and navigation;
- notification count/state only when supplied by its owning system.

Do not redesign the internal semantics of notifications, approvals, Assistant sessions, or Quick Access as part of this visual pass. Command Palette consolidation remains gated by the existing dual-implementation mount/shortcut audit.

## 8. Mobile drill-in anatomy

One navigation level is shown at a time:
- Level 1: six workspace rows/tiles.
- Level 2: selected workspace heading and its tabs.
- Level 3: selected tab heading and feature links.

At levels 2 and 3:
- visible Back control returns exactly one level;
- visible Close control dismisses the sheet;
- heading/breadcrumb makes the current drill-in level clear;
- destination selection closes the sheet after route resolution;
- dismissal without selection preserves current route;
- focus returns to the opener after dismissal where modal semantics apply.

A mobile accordion remains an alternative only if separately selected; do not mix drill-in and accordion patterns in the same implementation without a coherent, approved rule.

## 9. Empty, loading, error, and unavailable states

Navigation must not invent domain status. State ownership remains with the relevant feature, router, plugin, or domain service.

| Condition | Navigation treatment | Constraint |
|---|---|---|
| Empty feature group | Neutral empty explanation within the group | Do not fabricate features or hide the tab |
| Route transition pending | Use existing router transition signal if available | No click-triggered fake spinner |
| Route not found | Preserve existing not-found behavior and suggestions | Do not guess a workspace from path fragments |
| Plugin unavailable/error | Preserve plugin-owned error/availability semantics | Do not reclassify as a core static feature |
| Passport detail route | Use explicit passport route identity | Do not mark as ordinary canonical feature |
| Feature disabled by owning flag | Show only according to existing visibility contract | Keep menu visibility distinct from route reachability |
| No search results in palette | Palette-owned empty state | Does not change navigation hierarchy |

The menu should remain stable while main content panels load or fail. A panel error must not make its workspace selector look disabled.

## 10. Accessibility and interaction requirements

- Semantic links for destinations; buttons for actions.
- Native keyboard activation behavior wherever possible.
- Predictable tab order; no hover-only affordance.
- Visible focus ring independent of workspace accent.
- Correct accessible names for icon-only controls.
- Programmatic selected/current state appropriate to control semantics.
- Escape dismisses only the topmost dismissible layer.
- Modal sheet restores focus to its opener.
- Touch targets follow Pass66 proposed 48–56px row height and are verified in prototype.
- Verify rendered text and non-text contrast; do not assume accent hex values pass.
- Respect enlarged text and browser zoom.
- Reduced-motion mode removes nonessential movement without removing state feedback.
- Test Russian and English labels, including long labels.

## 11. Motion reference

Pass62 candidate ranges remain provisional:
- hover/pressed: 100–140ms;
- workspace marker: 140–180ms;
- tab disclosure: 160–200ms;
- contextual pane: 180–220ms;
- mobile sheet: 220–280ms;
- tooltip delay: 250–350ms.

Use restrained opacity/transform. No bounce, parallax, large staggered feature lists, or animation that delays activation.

## 12. Cross-viewport consistency

The visual form changes, but meaning does not:
- workspace selected/current semantics remain route-derived;
- tab browsed/expanded semantics remain local presentation state unless route metadata explicitly defines otherwise;
- feature current-route state remains router-derived;
- global utilities remain global;
- route identity never changes because the viewport changes.

Desktop: persistent workspace rail + contextual pane + existing content.  
Tablet: compact workspace selector + contextual overlay/pane.  
Mobile: one-level-at-a-time drill-in sheet.

## 13. Prototype acceptance checklist

- [ ] Exactly six workspace selectors, with stable names and identity.
- [ ] 28 tabs and 281 canonical features reconcile with the source manifest.
- [ ] 58 techniques remain grouped under the Cognitive Lab technique library.
- [ ] Default, hover, focus, selected, pressed, disabled states are distinguishable and semantically correct.
- [ ] Current route is never confused with hover or browsing selection.
- [ ] All destinations use exact registered paths.
- [ ] Passport, nested, legacy, redirect, and plugin route classes remain distinct.
- [ ] Empty/loading/error states do not corrupt navigation identity.
- [ ] No universal status enum or status badges are introduced.
- [ ] Keyboard, touch, screen reader, zoom, contrast, and reduced motion are validated.
- [ ] Desktop/tablet/mobile share one destination and route-context model.
- [ ] Existing FeatureOutlet and panels remain the content surface.

## 14. Approval and verification status

- Component anatomy: documented proposal.
- Visual states: documented proposal.
- Workspace icon/accent candidates: not approved production tokens.
- Exact dimensions/motion: provisional; require rendered prototype validation.
- Tablet selector pattern and mobile drill-in vs accordion: remain approval items.
- Bottom shortcut membership: deferred.
- Runtime implementation NAV-027: **not approved**.
- No runtime source files changed in Pass67.
- Tests, typecheck, lint, build, CI, and browser E2E were not run.

Inputs read from `main`: Pass61, Pass62, Pass66.  
Inventory carried forward: 6 workspaces, 28 tabs, 281 canonical features, 58 grouped techniques.

**Final status:** visual component/state contract documented; implementation approval remains separate and pending.
