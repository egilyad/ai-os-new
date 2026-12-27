# Pass 84 — registry reconciliation

## Findings
Static inspection of the current registry found all 222 static-route feature IDs in the registry and all 58 generated technique IDs in TECHNIQUE_NAV_ITEMS. The component passport ID is component-registry, whose actual path is /components, not the snapshot's /component-registry. Dashboard's snapshot / is an alias assumption; do not infer the canonical destination from it. Registry metadata and existing routing remain authoritative.

## Implementation
registry-adapter.ts converts placements to descriptors and projects existing RouteMeta objects. It reports unknown and unassigned IDs; plugin sections are supplied separately, not frozen into the taxonomy. Tests cover canonical metadata, missing IDs, plugins and ordering. The 58 techniques remain in their designated tab.

## Limits
Static source inspection is not a runtime route test. No UI or route changes. Tests are written but not executed in this pass. The adapter is not yet wired into the sidebar. Next: verify against the live registry and integrate the menu with feature flags, search, pinned items and mobile behavior.
