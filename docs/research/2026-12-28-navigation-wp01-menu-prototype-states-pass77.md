# Pass 77 — Navigation Menu Prototype & Layout States

Status: proposal only; NAV-027 pending. Baseline: 6 workspaces, 28 tabs, 281 features. Dynamic plugins are outside static counts.

## State contract
### desktop-expanded
Trigger: Desktop shell expanded.

Show logo, search, quick access, workspace groups and eligible entries; scroll navigation independently.

### desktop-compact
Trigger: Collapse control.

Show icon rail with accessible names and tooltips; workspace control reveals entries without navigation; active ancestor remains visible.

### workspace-open
Trigger: Workspace disclosure.

Toggle children only; no route change. Multiple-open versus accordion remains undecided.

### route-active
Trigger: Router location changes.

Resolve active feature and ancestors from registered ownership; unknown owner has no fabricated highlight.

### mobile-closed
Trigger: Responsive shell mobile.

Hide drawer, expose menu opener and current content.

### mobile-open
Trigger: Menu opener.

Show dismissible drawer with same eligible hierarchy; close on selection, Escape or backdrop; restore focus appropriately.

### search
Trigger: Search input.

Filter visible entries without changing URL; preserve keyboard access and clear empty state.

### focus
Trigger: Keyboard navigation.

Visible focus, semantic disclosure buttons and links, current-page and expanded semantics; respect reduced motion.

### legacy-unknown
Trigger: Unresolved ownership.

Keep route reachable without invented active workspace; no synthetic route.

## Layout
Desktop: existing OS logo, search, quick access, workspace navigation, runtime status. Navigation scrolls independently. Compact rail retains accessible names and a way to reveal children. Mobile uses the same hierarchy in a dismissible drawer. Light default, warm paper surfaces, terracotta accent and Lucide icons; workspace color is supplementary.

## Transitions
- Disclosure changes presentation only; selecting a registered destination uses the existing router.
- Direct links and back/forward update active state from route ownership.
- Drawer dismissal does not change route; selection closes drawer. Restore focus to opener on dismissal and manage focus after navigation.
- Search filters eligible entries without creating a search route. No last-route persistence.
- Preserve existing redirects and actual query/hash behavior; do not promise new compatibility behavior.
- Plugin entries remain dynamic; menu visibility does not disable routes.

## Open decisions
- Multiple open workspaces versus accordion
- Exact responsive breakpoint
- Compact rail disclosure placement
- Final colors and contrast
- Legacy ownership

## Acceptance checks
Use Pass 74 matrix for route resolution; verify keyboard focus, narrow screens, zoom, reduced motion, contrast, compact access and history. No new routes or seventh workspace. Runtime implementation requires NAV-027 approval.

## Verification
Documentation only; runtime unchanged; tests not executed.
