# Public Demo workspace and tab copy — Pass 137

Date: 2026-12-28  
Base commit: `87c721902709552890ec5aab884aff0d17554f43`

## Audit

The Demo already had six workspace labels and short summaries embedded in `DemoApp.tsx`. The 28 tab groups had labels but no explanatory copy. A visitor could see category names without knowing what each group contained.

The navigation placement snapshot contains six workspaces and 28 tabs. Existing IDs, labels, order and placements are preserved.

## Change

Added `src/navigation/demo-workspace-presentation.ts`:

- explicit labels and scope summaries for all six workspaces;
- explanatory descriptions for all 28 tabs;
- conservative descriptions based on the route-group inventory;
- a validator that reports missing workspace or tab metadata.

The Demo now uses the shared catalog for workspace cards, sidebar labels and workspace headings. The active tab description appears beneath the tab strip. No route IDs, tab IDs, placements, runtime imports or operational capabilities changed.

## Safety and accuracy

Descriptions explain group scope, not a promise that every listed feature is currently operational. Provider credentials, live usage data, runtime controls, plugin activation and settings changes remain unavailable in the public Demo.

## Verification

Added `src/navigation/demo-workspace-presentation.test.ts` to assert six-workspace coverage, all 28 tab descriptions and the fallback for future unreviewed tabs.

Tests were added but not executed in this GitHub API-only pass. CI status must be checked for the exact resulting commit.
