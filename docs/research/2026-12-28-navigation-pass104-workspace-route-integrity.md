# Navigation Pass 104 — Workspace and Route Integrity

Date: 2026-12-28  
Branch: `main`

## Audit result

Compared the approved placement snapshot with the live static navigation registry.

- 6 workspaces and 28 tabs.
- 281 placement entries: 222 static routes, 58 generated-technique entries, and 1 component-registry directory entry.
- All 222 static route IDs exist in the live registry exactly once.
- No live static route is missing from the placement snapshot; no stale static placement IDs were found.
- The static placement paths match the canonical route paths.
- The component registry directory remains a separate `/components` destination; individual passport detail pages are generated separately by the router.
- Dynamic plugin navigation is additive and intentionally remains outside the fixed placement snapshot. The Sidebar's additional workspace preserves these entries and their canonical paths, while duplicate IDs are emitted only once.

## Gap closed

Existing integration coverage checked that the rendered workspace projection contains all static routes, but did not directly assert that each fixed placement record points to the matching canonical route and path. This could allow a stale placement snapshot to be masked by the Sidebar's fallback section.

## Changes

- Added an integration assertion comparing the exact set of static placement IDs with the live `NAV_SECTIONS` IDs.
- Added a per-entry canonical path comparison using `normalizeAppRoute`.
- Added an explicit assertion distinguishing the component registry directory from passport detail routes.
- Strengthened dynamic plugin coverage to assert that an unplaced plugin route remains in the additional workspace with its canonical path.

## Validation boundary

The current `main` source was inspected and the change was committed atomically. No local test execution is claimed. GitHub Actions status is checked for the exact commit after publication.
