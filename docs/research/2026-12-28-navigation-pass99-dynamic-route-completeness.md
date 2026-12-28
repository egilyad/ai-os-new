# Navigation Pass 99 — Dynamic Route Completeness

Date: 2026-12-28  
Branch: `main`

## Finding

The sidebar projection preserved plugin contributions and static routes without a workspace placement in the additional workspace. However, the final fallback pass filtered against IDs already assigned to a workspace without marking newly emitted IDs as assigned. If the live registry supplied the same dynamic route ID in more than one section, the route could appear more than once.

## Change

- The additional-section projection now tracks emitted route IDs while traversing live registry sections.
- The first occurrence wins, preserving registry order and its metadata.
- Dynamic plugin routes and unplaced static routes remain visible.
- Added regression coverage for duplicate plugin contributions and an unplaced static route.

## Scope

No route registrations, canonical paths, workspace assignments, tab taxonomy, quick-access storage format, or mobile shortcuts changed. This pass only hardens the final sidebar projection against duplicate live registry contributions.
