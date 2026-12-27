# Pass 83 — concrete feature placements

## Delivered
- src/navigation/workspace-placements.ts: 28 tab placement records and 281 feature entries copied from Pass 47.
- src/navigation/feature-placement.ts: lookup and validation of duplicate identities and technique placement.
- src/navigation/feature-placement.test.ts: five test cases for counts, workspace distribution, technique grouping, passport identity and invalid inputs.

## Scope and identity
Workspace 32; Cognitive Lab 131; Agents 24; Knowledge 18; Engineering 32; Administration 44. Generated techniques (58) stay in the techniques tab. Feature IDs are not necessarily route IDs; the component passport is not a new route. The snapshot is not yet connected to the sidebar or route registry. Plugin contributions remain dynamic and outside the snapshot.

## Verification
All three files fetched back from main. Tests written but not executed; no build or CI result claimed. Validation covers internal placement consistency, not live renderer availability or full route compatibility. No existing UI or routing changed.

## Next
Reconcile placements against current route registry and canonical destinations, including generated techniques and passport identity. Then connect the new menu behind a controlled integration step and run the navigation test matrix.
