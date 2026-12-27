# Pass 85 — sidebar workspace integration

Sidebar now projects the existing registry into six workspace groups and their tabs. Canonical RouteMeta remains authoritative for paths, flags, status, icons and labels. Dynamic plugins and newly unassigned entries remain accessible under an additional group. No new routes or persistence of last route.

Search, pinning, badges, mobile drawer and navigation callbacks retain the existing implementation. Workspace tabs use the existing collapsible section controls. Compact mode shows destinations even when a section was collapsed. Existing logo retained.

Added projection tests for canonical metadata, plugin and unassigned fallback, and unavailable entries. Tests and browser interaction have not been run in this pass. CI and visual verification remain necessary; workspace labels are currently Russian and need localization. Empty search groups and technique presentation require UI review.

Next: verify build and tests, then refine search, accessibility, workspace hierarchy and responsive behavior.
