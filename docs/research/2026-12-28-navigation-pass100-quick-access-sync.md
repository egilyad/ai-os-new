# Navigation Pass 100 — Quick Access Synchronization

Date: 2026-12-28  
Branch: `main`

## Findings

- The command palette writes recent paths to local storage, but the sidebar listened only for the browser `storage` event. That event does not fire in the same document, so Quick Access could remain stale after a palette selection.
- The command palette memoized its recent list only once at mount, so reopening the palette could continue showing an old history snapshot.
- Pinned navigation was persisted, but an already-mounted sidebar did not refresh when another tab changed the pinned list.
- Recent history parsing needed to normalize malformed shapes, duplicate entries, and empty values at the storage boundary.

## Changes

- Centralized recent-history reads and writes in sidebar utilities; retain the newest eight unique non-empty paths.
- Dispatch same-document custom events after recent and pinned preference writes.
- Quick Access listens for same-document recent updates and cross-tab storage changes.
- The command palette refreshes recent history whenever it opens.
- Sidebar pinned state listens for same-document updates and cross-tab storage changes.
- Added tests for recent-history normalization, bounded newest-first ordering, and same-document update events.

## Scope

Canonical routes, workspace placement, navigation taxonomy, and mobile shortcuts are unchanged. Stale route IDs continue to be removed when Quick Access resolves stored history against the live route map.
