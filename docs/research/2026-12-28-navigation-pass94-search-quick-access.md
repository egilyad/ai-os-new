# Navigation Pass 94 — Search and Quick Access

Date: 2026-12-28  
Branch: `main`

## Search behavior

Sidebar search now matches three levels of the navigation hierarchy:
- Workspace headings.
- Tab/section headings.
- Individual route labels.

A workspace match reveals its tabs and routes; a tab match reveals all routes in that tab; a route match keeps only matching routes. Empty queries restore the complete navigation projection.

## Quick Access routing fix

Pinned and recent entries are stored as route IDs, but the Quick Access component previously passed those IDs directly to the router callback. This could construct an incorrect URL when an ID differs from its canonical path (for example, `component-registry` versus `/components`).

Quick Access now resolves each stored ID against the live workspace route registry and navigates to the canonical route path. Removed routes and duplicate/stale stored IDs are omitted instead of creating dead links. Recent-history parsing also filters invalid non-string values.

## Automated coverage added

- Search by route label, tab label, and workspace label.
- Full navigation restoration for a blank query.
- Canonical path resolution for Quick Access.
- Filtering stale and duplicate pinned/recent IDs.

## Scope

No route definitions, workspace assignments, feature flags, or plugin registrations changed.
