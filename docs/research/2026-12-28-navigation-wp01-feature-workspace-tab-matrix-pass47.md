# Recovered 281-row Feature / Workspace / Tab Matrix — Pass 47

Date: 2026-12-28  
Branch: `main`  
Status: read-only reconstruction; no runtime changes.

## 1. Recovery result

The original row-level source was found. Pass33 JSON itself records aggregate reconciliation, but its source list points to two underlying manifests that contain the rows:

- Pass20 `navigation-migration-manifest-pass20.json`: 281 feature entries with ID, source, kind, workspace, group and canonical path.
- Pass21 `navigation-six-workspace-layout-pass21.json`: 281 feature assignments nested under 6 workspaces and 28 tabs.
- Pass15 route inventory: independent 281-ID source inventory.
- Pass33 reconciliation: reports 281 inventory IDs, 281 layout assignments, 0 missing, 0 extra, 0 duplicates, 0 workspace mismatches.

A deterministic join of Pass20 and Pass21 was recomputed:

<badge color="success">281 / 281 matched</badge>

| Check | Result |
|---|---:|
| Pass20 canonical feature rows | 281 |
| Pass21 tab assignments | 281 |
| Missing feature assignments | 0 |
| Extra layout assignments | 0 |
| Duplicate assignments | 0 |
| Workspace mismatches | 0 |
| Workspaces | 6 |
| Tabs | 28 |

## 2. Workspace totals

| Workspace | Features |
|---|---:|
| Workspace | 32 |
| Cognitive Lab | 131 |
| Agents | 24 |
| Knowledge | 18 |
| Engineering | 32 |
| Administration | 44 |
| **Total** | **281** |

## 3. Canonical tab structure

The exact 28 tabs and per-tab feature counts are recorded in the JSON artifact. The 58 generated techniques remain grouped inside Cognitive Lab → Technique Library; they are not promoted to independent top-level sidebar destinations.

## 4. Row schema

Every one of the 281 rows now contains:

- `featureId`, `kind`;
- `workspaceId`, `tabId`, `tabLabel`;
- `canonicalPath`;
- `panelKey` (dashboard is explicit null);
- `rendererKind`, `rendererRef`;
- `sourceRef`, `classification`, `ownershipStatus`;
- `coverageStatus` and explanatory notes.

The JSON includes the full 281-row matrix, workspace totals, all 28 tab counts, reconciliation checks and source artifact references.

## 5. Important boundaries

1. This proves the **structural feature-to-workspace-to-tab assignment**, not that all 281 screens render correctly in a browser.
2. Pass20 ownership is proposed. UI placement is not proof of semantic domain-object ownership.
3. Dashboard is a special root route `/` rendered by `DashboardWrapper → DashboardPanel`; it has no ordinary panel key.
4. Technique rows are children of Technique Library.
5. Passport detail routes, redirects, nested/legacy routes and dynamic plugins are separate compatibility surfaces, not additional canonical feature rows.
6. Panel key convention in the matrix follows Pass20's panel-resolution inventory. The next pass must verify exact `componentId` fallbacks and panel exceptions against route source and actual renderer selection.
7. No source code, tests, build or CI were changed/run.

## 6. Next pass

Pass48 will reconcile each feature row with the actual route builder and renderer selection, especially the cases where `componentId` exists and the panel key may not equal the feature ID. No implementation begins without a separate approval.
