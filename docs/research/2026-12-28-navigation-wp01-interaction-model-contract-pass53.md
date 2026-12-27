# Pass53 — Menu Interaction Model and Navigation State Contract

- Date: 2026-12-28
- Repository: `egilyad/ai-os-new`
- Branch: `main`
- Status: proposed interaction contract; not implemented
- Runtime/source changes: none

## 1. Core rule: the URL is authoritative

The resolved router location and canonical route manifest are the source of truth for the active destination. Workspace, tab and active feature are **derived from the resolved route descriptor**, not guessed from the first URL segment and not restored from stale local UI state.

Resolution order:

1. Match an exact canonical route.
2. Apply existing redirects/aliases and resolve the final destination.
3. Resolve Component Registry passport routes.
4. Resolve dynamic plugin routes.
5. Resolve nested and legacy routes.
6. Otherwise show a deliberate not-found state.

The current `normalizeAppRoute` only trims whitespace and normalizes leading slashes. It is not a complete route resolver or canonicalization policy.

## 2. State ownership

| State | Owner | Persistence |
|---|---|---|
| Current URL, query, hash, history | Router | Browser history |
| Active workspace | Derived from route descriptor | Not independently authoritative |
| Active tab | Derived from route descriptor | Optional preference only |
| Active feature | Derived from route descriptor | URL |
| Last destination per workspace | Navigation UI preference | Proposed, approval required |
| Sidebar collapsed / menu open | Shell presentation | Existing local UI behavior / ephemeral |
| Pinned and recent features | Quick Access | Existing local preference |
| Chat, debate, project, task, agent execution sessions | Their domain registries | Independent; never navigation state |

**Hard boundary:** navigation preferences must never overwrite or become a storage layer for domain sessions, task execution, project runs, debate sessions, agent executions, crystals, or provenance objects.

## 3. Interaction contract

### 1. Select workspace

- Behavior: Navigate to that workspace's home route on first visit; optional restore-last-destination behavior is proposed and awaits approval.
- Result: URL changes; active workspace is derived from resolved route.

### 2. Select tab

- Behavior: Navigate to the tab's designated entry destination; if a tab is a group rather than a route, show its feature list without inventing a URL.
- Result: Active tab is derived from route-to-feature mapping.

### 3. Select feature

- Behavior: Navigate to the exact canonicalPath for the feature; preserve query/hash when the destination contract requires them.
- Result: Canonical feature ID remains stable.

### 4. Open Quick Access item

- Behavior: Resolve stored feature ID through canonical feature-to-route mapping; never treat an ID as a URL.
- Result: Pinned/recent shortcut does not become an owner.

### 5. Open direct/deep link

- Behavior: Resolve URL first, then derive workspace, tab, and feature context from the route manifest.
- Result: Deep link takes precedence over saved navigation preference.

### 6. Browser Back/Forward

- Behavior: Let router history restore the URL; recompute active workspace/tab from the resolved route; do not manually replay stale menu state.
- Result: URL/history is authoritative.

### 7. Redirect / alias

- Behavior: Follow existing router redirect/alias behavior, then derive active context from final destination.
- Result: Do not rewrite legacy links in menu state.

### 8. Open passport route

- Behavior: Show Component Registry/passport context without pretending the passport is one of 281 canonical features.
- Result: Passport is documentation layer.

### 9. Open plugin route

- Behavior: Resolve plugin route and use plugin-declared placement if present; otherwise show neutral extension context.
- Result: Do not assign plugin panel to a static feature ID.

### 10. Resize viewport

- Behavior: Change presentation only; keep route, active feature, and selected workspace unchanged.
- Result: Responsive shell must not reset navigation.

### 11. Close mobile menu

- Behavior: Close the presentation surface after navigation; do not change destination a second time.
- Result: UI-only transition.

### 12. Use keyboard navigation

- Behavior: Provide focus order, visible focus, Enter/Space activation, Escape close, and documented palette shortcut without duplicate global handlers.
- Result: Keyboard state is ephemeral.

## 4. Workspace switching policy

Each workspace has the home route defined in Pass52. First visit should open that home route.

For subsequent visits, the recommended behavior is to restore the last valid destination within that workspace. This is **a proposal, not an approved decision**. Always opening the workspace home is the safe fallback until this behavior is approved.

A direct URL always takes precedence over any saved workspace or tab preference.

## 5. Tab behavior

Every tab must declare one of two behaviors:

- **Destination tab:** selecting it navigates to an explicit canonical landing route.
- **Grouping tab:** selecting it displays the tab's feature list without inventing a route from the tab ID.

No route may be generated by concatenating workspace IDs, tab IDs, or feature IDs. Each destination must come from a canonical route descriptor.

## 6. Quick Access contract

Current Quick Access stores feature IDs and displays up to five pinned and four recent items. It calls the navigation callback with an ID. Under the new contract:

1. Keep the stored canonical feature ID.
2. Resolve it through a feature-ID → canonical-path index.
3. Navigate only to the resolved path.
4. If an ID no longer resolves, do not send the user to an unrelated route.

Quick Access is a shortcut layer, not a second feature registry.

## 7. Browser history, deep links and redirects

- Browser Back/Forward restores the URL; active workspace, tab and feature are recalculated from it.
- Direct links work without first opening the owning workspace.
- Preserve query and hash state where the destination requires it.
- Keep existing redirects and use their current replace semantics.
- Do not create duplicate history entries while reflecting a redirect.
- Keep passport, plugin, nested and legacy routes separate from canonical workspace ownership.

## 8. Breadcrumb contract

Breadcrumbs should be generated from resolved route metadata and the approved hierarchy:

`Workspace → Tab → Feature`

Special cases:
- Root Dashboard: `Workspace → Обзор`.
- Component passport: `Component Registry → Passport`.
- Plugin route: `Extensions → Plugin panel`, or a neutral extension context when placement metadata is absent.
- Legacy route: show the resolved destination hierarchy, not a guessed hierarchy from the old URL.

The current Breadcrumbs implementation searches legacy `NAV_SECTIONS` and infers parents from URL segments. That is not sufficient for the proposed six-workspace hierarchy.

## 9. Responsive and keyboard behavior

### Desktop
- Workspace switcher, active workspace tabs and feature destinations remain synchronized with the route.
- Global utilities remain available regardless of workspace.

### Mobile
- Workspace selector opens the workspace list.
- Tab sheet/drawer exposes the selected workspace's tabs.
- Feature list exposes the same canonical destinations as desktop.
- BottomNav remains a secondary shortcut bar.
- Closing a navigation overlay changes presentation only; it must not navigate again.

### Keyboard and accessibility
- One canonical Ctrl/Cmd+K handler.
- Enter/Space activates the focused item.
- Escape closes the topmost navigation overlay.
- Focus is visible and returns to the trigger when an overlay closes.
- No duplicate palette listeners or competing shortcut owners.

## 10. Acceptance criteria

- [ ] Each of the 281 canonical feature IDs resolves to exactly one canonical route and one workspace/tab owner.
- [ ] Every workspace switch selects the expected workspace and never changes feature identity.
- [ ] Each of the 28 tabs has a defined landing behavior; no tab points to a fabricated route.
- [ ] Direct navigation to any canonical URL selects the correct workspace, tab, and active feature.
- [ ] Browser Back and Forward restore both content and active navigation state.
- [ ] Query strings and hash fragments survive navigation when required by the destination.
- [ ] All 8 passport detail routes remain reachable and visibly separate from canonical feature ownership.
- [ ] All 7 redirects preserve their existing targets and do not create duplicate history entries when replace is used.
- [ ] All 17 nested routes and 2 legacy direct routes remain reachable.
- [ ] Dynamic plugin routes work with and without optional workspace placement metadata.
- [ ] Quick Access resolves IDs through the canonical resolver and does not navigate to a raw feature ID as if it were a path.
- [ ] Mobile and desktop expose the same canonical destinations and ownership.
- [ ] Responsive resizing does not reset route or active workspace/tab.
- [ ] Keyboard navigation has one unambiguous Ctrl/Cmd+K handler and predictable Escape behavior.
- [ ] Navigation preference persistence is namespaced and never writes chat, debate, project, task, or agent execution domain state.
- [ ] Unknown routes show a deliberate not-found state and do not silently select an unrelated workspace.
- [ ] Breadcrumbs are generated from resolved route metadata, not URL segment guessing.
- [ ] Route transitions do not expose a transient mismatch between content and active menu state.

## 11. Decisions requiring approval

1. Restore last valid destination per workspace, or always open workspace home?
2. Approve the navigation preference storage schema and migration.
3. Define explicit landing behavior for all 28 tabs.
4. Define plugin placement metadata and neutral fallback.
5. Consolidate Command Palette ownership and keyboard shortcut.
6. Define breadcrumb hierarchy source and labels.
7. Confirm BottomNav shortcuts and mobile overlay behavior.

## 12. Current implementation gaps identified by source inspection

- AppLayout derives `activeTab` from the first pathname segment; this does not represent the proposed workspace/tab hierarchy.
- Breadcrumbs use legacy NAV_SECTIONS and pathname heuristics.
- Quick Access passes stored IDs to a navigation callback; a canonical ID-to-route resolver contract is needed.
- BottomNav contains five static shortcuts, including `/dashboard` which redirects to `/`; it is not a complete mobile navigation model.
- Two Command Palette implementations and shortcut listeners remain a known overlap from Pass51.
- Route normalization is intentionally minimal and should not be mistaken for route identity resolution.

These are source observations, not claims of reproduced runtime failures.

## 13. Verification boundary

- Reused Pass47 full manifest and Pass50/Pass51 source audit evidence.
- All 281 canonical IDs and paths are embedded in the companion JSON for traceability.
- Source code unchanged.
- Tests, build, CI and browser E2E were not run.
