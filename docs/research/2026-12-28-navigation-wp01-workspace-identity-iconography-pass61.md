# Pass61 — Workspace Identity & Iconography System

**Date:** 2026-12-28  
**Repository:** `egilyad/ai-os-new` · **Branch:** `main`  
**Status:** visual identity proposal; not approved for runtime implementation

## 1. Purpose

Define a recognizable visual identity for the six peer workspaces without changing their ownership, feature inventory, routes, or status semantics. The system must make the active workspace easy to recognize while keeping the main menu calm, compact, accessible, and consistent across desktop, tablet, and mobile.

This is a design proposal, not a final brand decision and not authorization to edit runtime code.

## 2. Protected navigation inventory

| Workspace | Tabs | Canonical features | Existing primary route reference |
|---|---:|---:|---|
| Workspace | 6 | 32 | `/` |
| Cognitive Lab | 6 | 131 | `/synthesis` |
| Agents | 4 | 24 | `/agents` |
| Knowledge | 3 | 18 | `/knowledge` |
| Engineering | 4 | 32 | `/project-os` |
| Administration | 5 | 44 | `/keys` |
| **Total** | **28** | **281** | — |

The six workspaces remain peer-level navigation destinations. No feature is added, removed, renamed, merged, or reassigned in this pass.

## 3. Workspace identity proposals

The icon names below are Lucide icon identifiers and should be checked against the installed lucide-react version before implementation. Colors are proposed navigation accents, not global theme replacements.

| Workspace | Identity concept | Icon candidate | Accent token | Reference |
|---|---|---|---|---|
| Workspace | Daily work and active flow | `panels-top-left` | `workspace` | `#6486A8` |
| Cognitive Lab | Inquiry, reasoning, synthesis | `brain-circuit` | `cognitive` | `#9476B8` |
| Agents | Agent identities and coordinated action | `bot` | `agents` | `#568F83` |
| Knowledge | Connected knowledge and memory | `network` | `knowledge` | `#78966B` |
| Engineering | Architecture and system construction | `blocks` | `engineering` | `#6F8298` |
| Administration | Control plane and configuration | `sliders-horizontal` | `administration` | `#B18A55` |

### Identity rationale

- **Workspace — panels-top-left:** communicates a working surface and organized daily activity, not a generic home button.
- **Cognitive Lab — brain-circuit:** signals cognition and connected reasoning; it should not imply that every feature is an autonomous agent.
- **Agents — bot:** gives the agent domain a direct, recognizable symbol without using a human avatar as the workspace mark.
- **Knowledge — network:** represents connected information, graphs, and memory rather than a passive document folder.
- **Engineering — blocks:** suggests modular construction, architecture, and system composition.
- **Administration — sliders-horizontal:** indicates configuration and operational control rather than a generic settings gear.

These are candidates. No icon choice is approved until checked in the real menu at the intended optical size.

## 4. Accent-color rules

The existing warm-paper product foundation remains unchanged:

- Canvas: `#FAF9F5`
- Secondary surface: `#F4F2EC`
- Primary ink: `#141413`
- Brand accent: `#D97757`
- Strong brand accent: `#C96442`

Workspace accents are subordinate identifiers. They should appear in small, consistent doses:
- icon tint or a narrow accent marker;
- a restrained selected-state surface or outline;
- optional small workspace identity detail in the contextual pane.

They must not recolor the entire workspace, replace the product's terracotta brand accent, or create six competing themes. Keep text in the normal high-contrast ink palette. Do not assume the proposed reference hex values pass contrast requirements for text; use them for non-text accents unless verified.

**Never encode state using workspace color alone.** Active, focus, hover, disabled, loading, availability, implementation readiness, feature flags, approvals, and security states remain independently represented.

## 5. Main-menu icon system

### Geometry and optical consistency

- Use one icon family (Lucide) throughout the navigation.
- Use a common stroke weight and optical size; proposed workspace mark size is 20–22 px in desktop rail and 22–24 px in touch-oriented mobile surfaces.
- Place workspace icons in consistent squircle-like surfaces; do not mix circles, sharp squares, and unrelated containers.
- Keep icon bounding boxes, alignment, and internal padding consistent even when glyph silhouettes differ.
- Avoid decorative emoji, mixed icon libraries, or bespoke one-off SVGs for these six workspace selectors.
- Feature-level icons may vary by feature, but should not visually compete with workspace identity marks.

### Labeling

- Every workspace selector has a visible text label in the expanded navigation state.
- A collapsed rail may use icon-only presentation only when each icon has an accessible name and a tooltip or equivalent discoverability affordance.
- Do not abbreviate workspace names in the canonical descriptor.
- The active workspace name should also appear in the contextual navigation pane or its heading.

## 6. Interaction states

| State | Required treatment |
|---|---|
| Default | Neutral surface; icon uses restrained workspace accent |
| Hover | Subtle neutral surface change; no large color fill |
| Keyboard focus | Clearly visible focus ring, independent of workspace accent |
| Active/selected | Persistent selected surface plus a non-color cue (marker, border, or shape) and clear label |
| Pressed | Brief tactile surface response; no layout shift |
| Disabled | Reduced emphasis and actual disabled semantics; do not confuse with inactive |
| Current route mismatch | Never fabricate selection; resolved router context remains authoritative |

Active workspace selection and active tab/feature selection are separate levels. A workspace may be active while a different tab or feature is selected. The workspace selector must not imply that all features inside it are active.

## 7. Responsive application

### Desktop

- Six identity marks appear as a stable peer-level workspace rail, consistent with Pass60's composition candidate.
- Expanded state shows icon and full label.
- Collapsed state retains accessible names and a discoverable tooltip.
- The contextual pane repeats the active workspace identity in its heading, but does not create a second competing selector.

### Tablet

- Retain the same icon, color, label, and selected-state semantics.
- If the navigation becomes an overlay or compact rail, do not introduce a new icon language.
- The active workspace must remain identifiable while tabs/features are exposed.

### Mobile

- The navigation sheet presents workspace choices as clearly labeled, comfortably tappable rows or squircle tiles.
- Workspace identity remains icon + full label; color remains supplementary.
- In drill-in navigation, the selected workspace identity stays visible in the sheet heading or breadcrumb while its tabs/features are shown.
- Bottom shortcuts, if retained, must not become a second differently styled workspace switcher.

## 8. Accessibility and motion

- Meet WCAG contrast requirements for text and meaningful non-text controls; verify actual rendered combinations rather than relying on the reference hex values.
- Provide accessible names for icon-only controls and preserve visible keyboard focus.
- Selected state must be programmatically exposed (for example, the appropriate current/selected semantics for the control type).
- Respect reduced-motion preferences. Motion should clarify selection or sheet transitions, never be required to understand state.
- Do not use animation, color, or icon changes as the sole indication of route changes.

## 9. Separation of semantics

Workspace identity is a navigation concern only. It must not be reused as a status taxonomy.

Keep these dimensions independent:
- workspace identity and ownership;
- menu visibility and route reachability;
- passport visibility and implementation readiness;
- runtime availability and feature flags;
- task, project, agent execution, provider, approval, and security domain statuses.

Plugin contributions remain dynamic and outside the static 281-feature baseline. Plugin-provided icons or colors must not silently redefine the six core workspace identities.

## 10. Decisions still open

This pass does not close the broader navigation decision register. In particular:
- final icon choices and final accent values require visual review;
- exact desktop rail dimensions and collapsed behavior remain open;
- tablet compact-rail versus overlay remains open;
- mobile drill-in versus accordion remains open;
- final motion tokens and metadata density remain open;
- no runtime implementation is approved.

## 11. Acceptance criteria for a future implementation

- [ ] Exactly six peer-level workspace selectors are shown.
- [ ] All six retain their existing names and ownership.
- [ ] Icon family, stroke, optical size, and squircle geometry are consistent.
- [ ] Workspace accents are restrained and do not replace the warm-paper/terracotta product foundation.
- [ ] Text remains readable and state is never communicated by color alone.
- [ ] Active workspace, tab, and feature remain distinct.
- [ ] Desktop, tablet, and mobile use the same identity semantics.
- [ ] Keyboard focus, accessible names, touch targets, contrast, and reduced motion are verified.
- [ ] All 281 canonical features, 28 tabs, and 58 grouped techniques remain unchanged.
- [ ] Existing route, alias, redirect, nested, legacy, passport, and plugin compatibility is preserved.

## 12. Scope and verification

- Inputs reviewed: Pass56 workspace inventory and Pass60 main-menu composition blueprint on `main`.
- Inventory totals: 6 workspaces, 28 tabs, 281 canonical features; Pass56 records 58 techniques grouped under Cognitive Lab → Библиотека техник.
- This pass defines candidate visual identity only.
- No runtime source changed.
- Tests, typecheck, lint, build, CI, and browser E2E were not run.
- Status remains **proposal / documentation-only / not approved for implementation**.
