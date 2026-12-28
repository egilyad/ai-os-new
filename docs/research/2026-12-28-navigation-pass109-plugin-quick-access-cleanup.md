# Navigation Pass 109 — stale plugin links and Quick Access cleanup

Date: 2026-12-28

## Finding

Quick Access resolved persisted IDs and canonical URLs against the live navigation map, so unloaded plugin links were hidden. However, the invalid values remained in local storage. Plugin panel frames also memoized their panel lookup only by panel ID, which could retain stale entry metadata when a panel was replaced under the same ID.

## Change

- Added canonical pruning for persisted Quick Access values: pins retain live route IDs and recent history retains live canonical paths.
- Sidebar runs the cleanup when the plugin navigation version changes; it updates local state and emits the existing same-tab storage events only when data actually changes.
- Recent-history persistence now supports an ordered list and avoids redundant writes/events.
- PluginPanelFrame subscribes to panel-registry changes and reads the current panel record on each update, so replacement metadata is not stale.
- Added unit coverage for unloaded plugin pins/history and cleanup persistence/event behavior.

## Lifecycle behavior

After plugin unload, the route is removed from the live route table; a direct visit to its old URL falls through to the existing 404 route. Sidebar cleanup removes its pinned ID and recent URL from persistent Quick Access state. Re-registering the plugin does not resurrect old entries.

## Verification

Changes and tests are committed to main. GitHub Actions status is checked for the exact commit separately; no test pass is claimed unless reported by the workflow.
