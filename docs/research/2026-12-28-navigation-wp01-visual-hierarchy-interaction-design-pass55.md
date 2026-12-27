# Pass55 — Navigation Visual Hierarchy and Interaction Design Specification

- Date: 2026-12-28
- Repository: `egilyad/ai-os-new`
- Branch: `main`
- Status: design specification; proposed, not implemented
- Scope: visual hierarchy and interaction presentation for the main navigation
- Runtime/source changes: none
- Tests/build/CI/browser E2E: not run

## 1. Purpose

Define how the approved information architecture (6 workspaces, 28 tabs, 281 canonical features) should be perceived and operated across desktop, tablet, and mobile. This pass specifies presentation and interaction rules; it does not authorize component implementation, route changes, feature removal, feature merging, registry mutation, or persistence changes.

The navigation hierarchy must remain legible at a glance:

1. **Workspace** — the primary context (one of six).
2. **Tab** — a meaningful functional group inside the active workspace (one of its 28 tabs).
3. **Feature** — an individual destination/action surface (281 canonical features in total).

Global utilities, personal shortcuts, passports, and dynamic plugins are adjacent layers, not additional canonical workspaces or features.

## 2. Evidence baseline: current implementation vs target

### Source-confirmed current behavior

- `AppLayout` composes `Sidebar`, a content header with a command-palette trigger, `Breadcrumbs`, global alert/tool-approval layers, `ChatDock`, and `BottomNav`.
- `Sidebar` currently renders `getNavigationSections()` from `route-registry`, with collapsible sections, a local label filter, Quick Access, and feature-flag disabled presentation.
- Quick Access currently displays up to five pinned items and up to four recent items, with existing visibility rules. Its active comparison currently uses the first pathname segment, not the Pass53 canonical active-feature contract.
- Mobile currently uses a slide-in sidebar sheet and a five-item bottom shortcut bar (Home, Agents, Tasks, Inbox, Chat). The bottom bar is a shortcut layer, not the full navigation catalogue.
- The current breadcrumb helper derives labels heuristically from pathname segments and static navigation sections. Pass54's target is to resolve breadcrumbs from route metadata.
- Responsive breakpoints are mobile below 768px, tablet below 1024px, and desktop at/above 1024px.
- The current static sidebar is not yet the proposed six-workspace → active-workspace-tabs → active-tab-features presentation.

### Target design direction

The six-workspace hierarchy is the target information architecture from Pass52–54. Do not describe it as already implemented. The current sidebar remains the compatibility surface until a separately approved implementation replaces or adapts it.

## 3. Visual principles

1. **Context before catalogue.** Make the active workspace unmistakable before showing its tabs or features.
2. **Progressive disclosure.** Show six workspaces first; show only the active workspace's tabs; show features for the selected tab. Do not render all 281 features as one flat list.
3. **Stable spatial hierarchy.** Workspace, tab, and feature levels must have visibly different treatments, labels, and indentation/placement.
4. **Content remains dominant.** Navigation should orient rather than compete with the active feature surface.
5. **One visual language across devices.** Desktop, tablet, and mobile use the same descriptor and route context; only presentation changes.
6. **No status conflation.** Active selection, availability, feature flag, implementation readiness, passport status, and plugin status are distinct signals.
7. **No invented destinations.** A tab without an explicit landing route is a grouping surface; never synthesize a URL from an ID.
8. **Light-first.** The default presentation remains light. A dark appearance may exist as a user-selectable theme, but must not become the startup default.

## 4. Design token direction (reference values, not applied changes)

| Token role | Reference | Intended use |
|---|---|---|
| Warm canvas | `#FAF9F5` | Main app background |
| Secondary paper | `#F4F2EC` | Sidebar, grouped navigation surfaces |
| Primary ink | `#141413` | Main labels and headings |
| Terracotta accent | `#D97757` | Primary active accent |
| Deep terracotta | `#C96442` | Strong active/interactive accent where contrast permits |
| Muted text | Existing semantic theme token | Secondary labels and metadata |
| Divider/border | Existing semantic theme token | Subtle separation |

These are design references, not a request to hardcode colors or replace existing theme tokens. Prefer semantic CSS variables and existing theme infrastructure. Validate text and icon contrast in both light and optional dark themes before implementation. Avoid using color as the sole active-state indicator.

## 5. Desktop hierarchy

### 5.1 Navigation rail / sidebar

Recommended vertical order:

1. Brand mark and product name.
2. Workspace switcher: six clearly named workspace choices.
3. Active workspace context header, including its label and optional short purpose.
4. Tabs belonging only to that active workspace.
5. Features belonging only to the selected tab.
6. Personal Quick Access (pinned and recent), visually separated from canonical navigation.
7. Dynamic extensions/plugins in a neutral extension area when they do not declare placement.

The exact placement of Quick Access (above or below the tab/feature catalogue) remains a design choice for a later visual prototype. Its identity must remain personal shortcuts, not canonical navigation.

### 5.2 Workspace switcher

- Present all six workspaces as peer choices; no workspace is presented as a subcategory of another.
- Each item uses a consistent icon, readable label, and optional count/summary metadata.
- The selected workspace has a persistent active treatment: accent marker plus stronger text/background; do not rely on color alone.
- Counts are optional secondary information and must not visually dominate the workspace name.
- Switching follows Pass53 destination rules. The URL and resolved route context remain authoritative.
- Workspace roles/purpose text may appear in an expanded selector or detail area, not as long paragraphs in the compact rail.

### 5.3 Tab navigator

- Display only the tabs of the active workspace.
- Tabs form the second visual tier: smaller/lighter than workspace identity but more prominent than individual features.
- Each tab may show a concise label and optional feature count.
- Selected tab receives a clear active marker and expanded feature list.
- Collapsed tabs remain discoverable; expansion/collapse is presentation state only.
- A tab may navigate to an explicitly declared landing destination or reveal a grouping surface. No generated path from `tabId`.

### 5.4 Feature navigator

- Display only features associated with the selected tab.
- Use compact rows with icon, label, and optional small status/availability affordance.
- Active feature treatment: left/leading accent rail or equivalent shape, subtle warm-tint surface, stronger label, and `aria-current="page"` on the destination link.
- Avoid large cards for ordinary feature links; reserve larger tiles for workspace-level entry points or a deliberate overview surface.
- Long lists (notably the 58-item Technique Library) must remain grouped, searchable/filterable within their own presentation, and scroll independently where appropriate. They must not spill into the workspace switcher.
- Search/filter presentation must not silently become the unapproved global Search Center.

### 5.5 Desktop content header

The content header should answer: “Where am I, and what can I do globally?”

- Breadcrumb trail: Workspace → Tab → Feature, from resolved route metadata.
- Global utility controls: command palette, notifications/approvals, assistant, and Quick Access entry.
- Keep global utilities visually distinct from workspace navigation.
- Search Center `/search` remains future/unapproved and must not be presented as an implemented destination.
- Preserve the existing assistant/chat dock and alert/approval surfaces as separate application layers; this pass does not redefine their domain behavior.

## 6. Tablet presentation (768–1023px)

- Keep the same hierarchy and route context as desktop.
- Prefer a compact/collapsible navigation rail or an overlay drawer when width is insufficient; do not reduce the six workspaces to ambiguous icon-only controls without accessible labels/tooltips.
- Keep the active workspace label visible in the content header when the rail is collapsed.
- Tabs and features may be shown in a single contextual drawer, but their levels must remain visually distinct.
- Do not reset selected workspace, tab, feature, query, or hash on viewport changes.
- Avoid placing a five-item bottom shortcut bar on tablet by default unless the existing responsive shell explicitly requires it.

## 7. Mobile presentation (below 768px)

### 7.1 Main navigation sheet

- The menu button opens a full-height or near-full-height navigation sheet with a clear close affordance.
- Sheet hierarchy: workspace selector → active workspace tabs → selected tab features.
- Use progressive drill-in or accordion disclosure; do not show all six workspaces, all 28 tabs, and 281 features simultaneously.
- Keep a visible title/context and a clear back path when using drill-in navigation.
- Selecting a canonical feature navigates to its exact canonical path and closes the sheet after navigation.
- Escape closes the sheet; focus returns to the menu trigger. Touch outside may close only when it does not risk losing an in-progress interaction.
- The sheet must not create a second, divergent navigation model.

### 7.2 Bottom shortcut bar

- Preserve its role as a small, high-frequency shortcut layer, not the canonical catalogue.
- Existing five shortcuts are source-confirmed; this pass does not authorize changing their destinations or labels.
- Active state should be derived from resolved route context, not a fragile first-segment string comparison.
- Respect safe-area insets and a minimum 44×44 CSS-pixel interactive target.
- If a route is outside the five shortcut destinations, the bar may show no selected shortcut rather than falsely highlighting a nearby item.

### 7.3 Mobile content header

- Keep menu trigger, compact page/workspace context, and global utility access.
- Avoid crowding: secondary utilities may be grouped into a menu/popover, but approvals and critical runtime states must remain discoverable.
- Breadcrumbs may collapse visually on narrow screens, but the current feature title and a navigable route back to its parent context must remain available.

## 8. Interaction states

| State | Required visual/behavioral treatment |
|---|---|
| Default | Neutral surface, readable label, no accent emphasis |
| Hover | Subtle surface change; no layout shift |
| Keyboard focus | Clearly visible focus ring with sufficient contrast |
| Active workspace | Persistent accent marker + stronger label; selected state announced |
| Active tab | Distinct second-tier selection, separate from workspace selection |
| Active feature | Feature row highlighted and exposed as current page |
| Expanded/collapsed | Disclosure indicator and accurate `aria-expanded` |
| Disabled by feature flag | Disabled affordance, explanatory accessible label/tooltip; no misleading active styling |
| Unavailable / desktop-recommended | Explicit availability cue; do not silently remove or mislabel as planned |
| Planned / beta / live | Use only source-backed status metadata; never infer from visual style or menu visibility |
| Pinned | Personal shortcut marker; does not change canonical ownership |
| Recent | Recency cue only; not equivalent to pinned or active |
| Plugin without placement | Neutral Extensions grouping; do not assign static workspace ownership |
| Passport detail | Documentation/catalogue context; not counted as one of 281 canonical features |

Badges should be sparse. Do not display a badge on every row merely because metadata exists.

## 9. Global utilities and personal shortcuts

- **Command Palette:** one visible global entry point; one canonical host and one keyboard shortcut owner are the Pass54 target. Consolidation is not yet implemented or approved.
- **Notifications / approvals:** global utility, not a workspace or tab.
- **Assistant:** global access point; current ChatDock remains a distinct surface.
- **Quick Access:** pinned/recent canonical feature IDs resolved through the canonical ID-to-route mapping. It must not treat IDs as paths.
- **Search:** local sidebar filtering and Command Palette behavior are existing distinct mechanisms. A future Search Center is not part of this pass and remains unapproved.
- **Plugins:** dynamic extension entries remain separate from the 281-feature static baseline. Plugin-declared placement may be honored when available; otherwise use a neutral extension group.

## 10. Breadcrumb and route-state rules

- The browser URL/router location is authoritative.
- Resolve the route against canonical descriptors and compatibility rules, then derive active workspace, tab, feature, and breadcrumbs.
- Do not infer workspace from the first URL segment.
- Preserve query and hash unless a destination explicitly defines safe canonicalization.
- Browser Back/Forward recomputes active menu state from the resolved URL.
- Redirects, aliases, nested routes, legacy routes, passport routes, and plugin routes must retain Pass50–53 compatibility semantics.
- Breadcrumb labels and parent destinations come from resolved metadata, not pathname heuristics.
- Passport pages should display a documentation context; they must not masquerade as canonical feature rows.

## 11. Accessibility and input behavior

- Use semantic navigation landmarks and real links/buttons according to action semantics.
- Every icon-only control needs an accessible name; visible labels are preferred for primary navigation.
- Keyboard: Tab/Shift+Tab traversal; Enter/Space activation; Escape closes overlays; focus is restored to the invoking control.
- Keep a visible focus indicator independent of hover.
- Announce selected workspace/tab/feature and expanded/collapsed state to assistive technology.
- Ensure touch targets are at least 44×44 CSS px where practical.
- Respect reduced-motion preferences; avoid essential information conveyed only through animation.
- Maintain sufficient contrast for text, icons, active markers, disabled states, and focus rings.
- Keep the existing skip-to-content affordance.

## 12. Motion and micro-interaction

- Use short, restrained transitions for disclosure, sheet open/close, and active-state changes.
- Motion must not delay navigation or obscure the active destination.
- Avoid spring/bounce effects on the entire navigation tree.
- Reduced-motion mode removes or minimizes nonessential transitions.
- No new animation dependency is required by this specification.

## 13. Information density and scroll ownership

- Workspace selector remains compact and stable.
- Tab list may scroll independently from the feature list when both are long.
- Feature list owns its own overflow; page content must not become trapped inside the navigation scroll region.
- On mobile, the sheet owns its vertical scroll; prevent background-page scroll while the sheet is modal.
- Keep the global header and primary close/back affordance reachable during scroll.
- Do not hide features solely because their implementation readiness is not `live`; menu visibility and readiness remain separate dimensions.

## 14. Acceptance criteria for a future implementation

1. All six workspaces are represented as peer-level choices.
2. Only the active workspace's tabs are shown in the primary tab navigator.
3. Only the selected tab's canonical features are shown in its feature navigator.
4. All 281 canonical feature IDs remain represented; no removal or merge occurs.
5. The 58 techniques remain grouped under Technique Library.
6. Desktop, tablet, and mobile use the same canonical descriptor and resolved route context.
7. Active workspace/tab/feature are derived from route resolution, not ad-hoc pathname splitting.
8. Deep links, query/hash, redirects, aliases, nested/legacy routes, passports, and plugin routes preserve their existing compatibility behavior.
9. Global utilities are visually separate from workspace navigation.
10. Quick Access resolves canonical IDs through the route mapping and remains a personal shortcut layer.
11. The mobile bottom bar remains a shortcut layer and does not replace the full menu.
12. Feature flags, availability, implementation readiness, passport status, and plugin status are not conflated.
13. Keyboard focus, Escape handling, focus restoration, accessible names, and touch targets meet this specification.
14. Light theme is the default; reference palette values are applied only through approved semantic tokens.
15. Viewport resizing changes presentation only and does not reset route or active context.
16. No unapproved Search Center, persistence schema, route, or workspace is introduced.

## 15. Open decisions (not silently resolved)

- Final visual placement of Quick Access relative to tabs/features.
- Whether workspace switching uses a popover, selector panel, or always-visible rail.
- Whether tab navigation uses accordion expansion or drill-in on mobile.
- Whether feature rows show counts/status metadata and which metadata is useful enough to display.
- Exact desktop rail width and collapsed icon treatment.
- Exact tablet navigation mode.
- Whether the mobile bottom shortcut set changes; this pass preserves the current five-item baseline.
- Exact motion durations and final token mapping.
- Approval for component decomposition/implementation and any persistence behavior remains separate.

## 16. Non-goals and implementation gate

This pass does not:
- modify React/TypeScript/CSS/runtime code;
- change routes, route aliases, query/hash behavior, or redirects;
- create `/search`;
- change the six-workspace / 28-tab / 281-feature manifest;
- remove or merge features;
- change plugin ownership or registration;
- change Workbench/domain session storage;
- approve navigation preference persistence;
- claim that tests, builds, CI, or browser E2E passed.

**Gate:** implementation requires a separate explicit approval after the visual choices and open decisions are reviewed.

## 17. Source files inspected

- `src/components/AppLayout.tsx`
- `src/components/Sidebar.tsx`
- `src/components/Layout/BottomNav.tsx`
- `src/components/Layout/ResponsiveShell.tsx`
- `src/components/Sidebar/QuickAccess.tsx`
- `src/components/Common/Breadcrumbs.tsx`
- Pass52 information architecture JSON
- Pass53 interaction contract JSON
- Pass54 component architecture JSON

**Verification statement:** Source files and prior design documents were read from `main`. This pass is a documentation-only specification. No source code was changed. Tests, build, CI, and browser E2E were not run.
