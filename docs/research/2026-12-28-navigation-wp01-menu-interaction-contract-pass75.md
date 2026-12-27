# Pass 75 — Navigation Menu Interaction Contract

**Status:** proposed; NAV-027 pending. No runtime changes.

## Baseline
6 workspaces, 28 tabs, 281 features. Dynamic plugins are separate. This is a behavioral contract, not a shipped interface.

## Interaction rules
- **desktop:** Workspace groups expand to reveal tabs and feature entries; active route is visibly marked. Expansion alone does not navigate.
- **active:** Derive active workspace and tab from resolved route ownership; unknown ownership shows no fabricated active item.
- **navigation:** Selecting a navigable entry uses its registered route and router history. Do not construct URLs from labels or IDs.
- **mobile:** Use a dismissible navigation drawer with the same hierarchy; close after successful selection. Preserve access to all visible entries.
- **keyboard:** Use semantic buttons for expansion and links for navigation; expose expanded state, focus visibility and keyboard operation.
- **legacy:** Keep existing deep links and redirects; no menu entry is required for every reachable route.
- **plugins:** Show installed eligible plugin entries from runtime registry; do not count them as static features.
- **state:** Expansion and drawer state are presentation state; no last-route persistence. URL remains authoritative.
- **visual:** Light theme by default; retain existing OS logo and warm palette. Do not conflate visual redesign with route migration.

## Open decisions
- Exact responsive breakpoint and drawer implementation
- Whether multiple workspace groups may remain expanded
- Legacy route ownership
- Final visual design and accessibility verification

## Acceptance criteria
- Active state follows direct links and back/forward
- Keyboard focus remains usable on drawer open and close
- Hidden entries do not disable routes
- No synthetic routes or seventh workspace
- Existing router behavior verified before migration

## Verification
No runtime changes, tests, typecheck, lint, build or CI executed. Validate against existing router and menu before implementation. No new routes, aliases or last-route persistence.

Inputs: Pass71 inventory, Pass72 ownership, Pass73 resolution rules, Pass74 test matrix.
