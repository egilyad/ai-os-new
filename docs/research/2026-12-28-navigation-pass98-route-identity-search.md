# Navigation Pass 98 — Search by Route Identity

Date: 2026-12-28  
Branch: `main`

## Finding

Sidebar search matched translated workspace labels, tab labels, and visible route labels, but not route IDs or canonical paths. This made known destinations difficult to find when the operator remembered an internal route key or URL rather than its display label.

## Change

- Route search now checks the visible label, stable route ID, and canonical path.
- Workspace and tab matches retain their existing reveal-all behavior.
- Route matches remain scoped to matching entries; unrelated workspaces and tabs stay hidden.
- Added tests for route-ID and canonical-path search.

## Navigation integrity

No workspace assignments, route registrations, canonical paths, quick-access storage formats, or mobile shortcuts changed. The existing route placement completeness checks remain the source of truth for the six-workspace navigation map.
