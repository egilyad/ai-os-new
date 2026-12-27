# Navigation reorganization — Pass 30: Search Center Interaction Model

Date: 2026-12-27
Branch inspected: `main`
Scope: read-only UX and architecture proposal. No runtime/UI changes.

## Executive result

The current product has a global Command Palette and several independent domain search panels, but no single Search Center interaction model.

Verified UI foundations:
- AppLayout already exposes a global search trigger in the content header and mounts a lazy-loaded CommandPalette.
- Ctrl/Cmd+K is wired globally through `useCommandPalette`.
- The main CommandPalette supports fuzzy navigation, recent paths, and dynamic agent/topic/run-failure entries.
- A second Common/CommandPalette implementation exists with different behavior and dynamic agent/debate-session/crystal entries.
- MessageSearchPanel has richer filters, a 200-result request limit and JSON export.
- Knowledge search is a local text/type filter; Memory search has a semantic-mode toggle.
- Mobile BottomNav currently exposes five shortcuts (Home, Agents, Tasks, Inbox, Chat), not the six proposed workspaces.
- ResponsiveShell uses mobile <768px, tablet <1024px and desktop otherwise.
- Breadcrumbs are route-derived from the existing NAV_SECTIONS model; six-workspace ancestry will require canonical workspace/tab metadata.

Conclusion: Search Center should be a shared global utility inside the existing application shell, not a seventh top-level workspace. Keep Command Palette as the fast entry surface and provide a richer Search Center for complete federated search.

## Current implementation findings

### 1. AppLayout and entry points
File: `src/components/AppLayout.tsx`

- Global search button in content header calls `openPalette`.
- CommandPalette is lazy-loaded with Suspense.
- Breadcrumbs are rendered in the same header.
- KeyboardShortcutsModal is mounted globally.
- BottomNav is rendered only when `isMobile`.
- Existing app shell already has AlertLayer, ToolApprovalLayer and ChatDock; search should integrate without obscuring or replacing these global surfaces.

### 2. Main CommandPalette
File: `src/components/CommandPalette.tsx`

- Fuzzy subsequence scoring on labels.
- Static navigation plus dynamic agents, forum topics and run failures.
- Recent navigation paths stored locally, maximum eight.
- ArrowUp/ArrowDown, Enter and Escape are supported.
- Selection navigates or runs a small command.
- It is lazy-loaded and sized as a compact modal.

Limitations for a full Search Center:
- Search is predominantly navigation-oriented.
- No explicit four-mode switch, unified filters, source coverage or result preview.
- No common SearchResult envelope across adapters.
- Existing dynamic sources have independent limits and ordering.

### 3. Second CommandPalette
File: `src/components/Common/CommandPalette.tsx`

- Uses substring matching against label and ID.
- Shows at most 14 results in source order.
- Dynamically includes agents, debate sessions and crystals.
- Supports arrow keys, Enter and Escape.
- Its matching, result sources and ordering differ from the main palette.

Proposal: treat it as legacy/duplicate UI to reconcile after feature-parity tests. Do not delete or replace it as part of this design pass.

### 4. Domain search panels
- MessageSearchPanel: role/provider/model/session/date/token filters, 200-result query limit, live index subscription, JSON export.
- Knowledge SearchAndFilter: local text query and node-type filters.
- Memory SearchBar: exact/full-text vs semantic mode.
- Wiki search: separate local search implementation.
- ChatSearchBar and other feature-specific search surfaces remain useful domain-scoped tools.

Proposal: Search Center federates safe result projections from domain adapters; it does not force every domain panel to lose specialized controls.

### 5. Mobile and accessibility foundations
- BottomNav: five fixed destinations; conflicts with six-workspace navigation proposal.
- Responsive breakpoints: mobile <768, tablet <1024, desktop >=1024.
- Main palette has keyboard selection and scrolls the active result into view.
- KeyboardShortcutsModal has a focus trap and marks some documented shortcuts as not wired.
- Breadcrumbs are not yet based on the six-workspace/tab metadata model.
- The inspected CommandPalette markup should be audited for full dialog semantics, focus restoration, screen-reader result announcements and focus trapping before calling it accessible.

## Proposed experience: two connected surfaces

### A. Quick Search / Command Palette
Purpose: fast, low-friction lookup and navigation.

Entry:
- Existing header search button.
- Ctrl/Cmd+K.
- Search icon / keyboard hint.
- Mobile header action.

Behavior:
- Opens a compact modal/overlay.
- Focuses query input immediately.
- Default mode: All, with navigation and safe high-signal results.
- Shows recent items only when query is empty.
- Shows top 5–8 results with type, workspace and concise match reason.
- Enter opens the selected result; Escape closes and restores focus.
- A “View all results” action opens full Search Center with the current query and filters preserved.
- Do not turn every action into a navigation result; commands are a distinct result group.

### B. Full Search Center
Purpose: complete federated discovery, filtering, comparison and preview.

Route proposal: `/search` (utility route, not a seventh workspace). It should preserve current workspace context and appear in breadcrumbs as a global utility.

Header:
- Search input, clear action, shortcut hint.
- Four mode tabs:
  1. All
  2. Navigation
  3. Objects
  4. Content
  5. Actions

The four search modes from Pass 26 remain distinct; “All” is a composite view, not a fifth backend mode. If the UI uses five tabs, document this distinction clearly.

Filters:
- Workspace (six workspaces).
- Object/result type.
- Status dimensions from Pass 25 (only relevant dimensions appear for each type).
- Source / adapter.
- Date range.
- Availability/freshness.
- Content vs metadata scope, only where permissions allow.
- Clear all filters.
- Active filters shown as removable chips.
- Counts must reflect only authorized records (Pass 29); never leak hidden objects through facets or counts.

Result layout:
- Group by workspace, then result kind.
- Each result row/card includes title, type, workspace/tab, source, short safe snippet, primary status, freshness/availability, match reason and last updated time.
- Use neutral status indicators; do not imply approval or validation from generic status.
- Show partial-source state when an adapter is offline, unsupported or permission-limited.
- Show “No results” separately from “Some sources unavailable”.
- Result rows should be keyboard-focusable and have a clear primary open action.
- Additional actions are contextual and only those authorized by the current policy are displayed.

Preview:
- Desktop: results list + optional right preview pane.
- Tablet: preview opens as a drawer or overlay.
- Mobile: full-screen result preview with explicit Back to results; preserve query, mode, filters and scroll position.
- Preview uses safe projection and source-owned renderer; it is not a substitute for permission checks at open time.
- Do not preload full sensitive content just to render result cards.

## Search modes and behavior

### All
Federated mix with deterministic ranking from Pass 28. Group results by workspace and type. Actions remain a separate group.

### Navigation
Search six workspaces, their tabs, features and routes. Selecting a result navigates; it does not create or mutate domain objects.

### Objects
Search canonical object identities: agents, tasks, runs, sessions, projects, documents, research artifacts, crystals, plugins and other registered object kinds. Preserve domain-qualified refs.

### Content
Search authorized content in messages, Wiki, memory and documents. Each adapter declares whether it supports lexical, semantic or both. Semantic mode must be clearly marked as semantic, not silently enabled.

### Actions
Show executable commands as commands, with exact effect preview. Actions are not ordinary search hits. Every action is reauthorized at execution time; ask requires explicit approval; destructive operations require confirmation.

## Keyboard and focus model

Global:
- Ctrl/Cmd+K: open Quick Search.
- ?: open keyboard shortcut reference, unless focus is in an editable control.
- Escape: close the topmost overlay or return from preview; do not close unrelated layers.
- Tab / Shift+Tab: predictable focus order; no keyboard trap outside modal scope.

Quick Search:
- Typing: update query with debounce.
- ArrowDown / ArrowUp: move active result.
- Enter: open/execute the focused item according to its type.
- Tab: move between mode selector, query, results and “View all”.
- Escape: close and restore focus to the invoking element.
- Screen reader announces result count and active result.

Full Search Center:
- Enter submits/commits query where needed; live suggestions must not steal Enter.
- Arrow keys navigate within result list only when focus is in that list.
- Space/Enter activates focused result.
- Filter controls have visible labels and selected state.
- Focus returns to originating result after closing preview.

Avoid conflicting with chat Enter-to-send behavior and existing keyboard shortcuts. Shortcut handling should ignore editable controls unless the action is explicitly intended there.

## Mobile behavior

- Search entry stays available in the global header.
- Quick Search uses a full-width bottom sheet or near-full-screen modal with safe-area insets.
- Full Search Center uses a single-column layout: query → mode → filters → grouped results.
- Filters open in a dedicated sheet; selected filters remain visible as chips.
- Preview replaces the result list temporarily; Back restores scroll and query state.
- Touch targets >=44px.
- Do not rely on hover-only actions.
- The six-workspace switcher remains the primary mobile navigation; Search is a global utility, not a workspace replacing one of the six destinations.

## Loading, empty and partial-result states

Each adapter reports:
- pending;
- ready;
- empty;
- unavailable;
- permission_limited;
- failed;
- stale/rebuilding.

UI rules:
- Show progressive results as adapters complete.
- Preserve results from ready sources when another source fails.
- Display source coverage and timestamp/revision state.
- Retry is adapter-scoped where possible.
- Never present partial results as complete coverage.
- Empty query is not equivalent to no results; show recent items and supported discovery shortcuts.
- No-results state should suggest query broadening only when the UI can do so without changing user intent.

## Trust and privacy constraints

Pass 29 remains mandatory:
- Source-side authorization before aggregation.
- Separate list, metadata, content, snippet, open, export and action permissions.
- No secrets in index, snippets, highlights, embeddings, logs or exports.
- No hidden-object leakage through counts, autocomplete or facets.
- Search-result open/action must re-resolve ref, validate revision and reauthorize.
- Permission errors should not disclose hidden object names or content.
- Recent searches/queries should not be persisted by default if they may contain private text; recent opened object refs may be persisted as safe metadata under an explicit policy.
- No query text in telemetry unless explicitly redacted and policy-approved.

## Visual and design language

- Use existing warm light theme as default; no dark-first palette.
- Reuse SuperAgents OS design tokens, Lucide icons, current spacing/radii and accessible contrast.
- Compact quick palette; calm, readable full results.
- Avoid oversized cards and unnecessary dashboards inside search.
- Use type and workspace labels to disambiguate; do not rely on color alone.
- Keep the six-workspace shell and navigation hierarchy intact.

## Recommended component boundaries (proposal)

- `SearchEntryButton`: shell-level trigger and shortcut hint.
- `QuickSearchDialog`: compact overlay and keyboard interaction.
- `SearchCenterPage`: full federated search route.
- `SearchModeTabs`: mode selection.
- `SearchFilterBar` / `SearchFilterSheet`: responsive filters.
- `SearchResultsList` and `SearchResultGroup`: grouped result rendering.
- `SearchResultItem`: safe metadata, match reason and allowed actions.
- `SearchPreviewPane`: source-owned safe preview.
- `SearchSourceStatus`: partial availability and coverage.
- Shared types/adapters remain in kernel; components do not query Dexie/provider services directly.

These are proposed boundaries, not claims that these files or components already exist.

## Reversible implementation sequence

1. Define interaction contract and route ownership; no UI changes.
2. Reconcile CommandPalette implementations with behavior parity tests.
3. Add Search Center route behind a feature flag, initially navigation-only.
4. Add canonical SearchResult presentation and source coverage.
5. Add object adapters one by one, with Pass 29 policy tests.
6. Add content adapters after secret/redaction and freshness tests pass.
7. Add preview renderers and Workbench integration.
8. Add mobile sheet/preview behavior and accessibility tests.
9. Add action results only after action-specific reauthorization/approval.
10. Compare old and new navigation/search; keep rollback path until acceptance passes.

## Acceptance criteria

- Search Center is not a seventh top-level workspace.
- Quick Search remains reachable by header and Ctrl/Cmd+K.
- Four modes from Pass 26 are represented clearly; All is only a composite.
- Search result rows identify workspace, type, source and match reason.
- Full Search Center supports filters, groups, preview and partial-source states.
- Mobile preserves query/filter/scroll state through preview navigation.
- Keyboard operation and focus restoration work without conflicting with chat input.
- Screen-reader labels, dialog semantics, result announcements and focus management are tested.
- Hidden data and secrets remain excluded at source.
- All open/export/action permissions are rechecked at execution time.
- Six-workspace navigation remains unchanged.
- Existing domain-specific search panels retain specialized features.
- Runtime/UI work is not performed by this pass.

## Relationship to previous passes

- Pass 21: six workspaces and 28 tabs.
- Pass 22: shell, global search entry, responsive layout and breadcrumbs.
- Pass 23: Workbench tabs and Work Sessions.
- Pass 25: independent status dimensions.
- Pass 26: federated search modes and SearchResult contract.
- Pass 27: index lifecycle and freshness.
- Pass 28: ranking and duplicate handling.
- Pass 29: visibility, redaction and safe actions.
- Pass 30: interaction model and responsive/accessibility behavior.

## Next recommended pass

Pass 31 — Search Center state, URL/deep-link contract and Workbench integration: query/mode/filter serialization, back/forward behavior, saved searches policy, result-to-object route resolution, preview restoration, tab identity and session persistence.
