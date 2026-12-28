# Public Demo navigation completeness audit — Pass 133

Date: 2026-12-28  
Audited base: `85e271ed832ba1bf4c857cfc6d4c062739a69a75`

## Inventory verified on main

The navigation placement source contains **281 unique item IDs**:

| Kind | Count | Meaning |
|---|---:|---|
| `static-route` | 222 | Existing routes from Core, System and Content registries |
| `generated-technique` | 58 | Technique entries grouped under the Cognitive Lab techniques tab |
| `component-passport` | 1 | Component Registry directory entry |
| **Total** | **281** | Unique IDs in the placement snapshot |

The three route registry files contain 242 unique `id` declarations in total: 222 actual route items and 20 section-header IDs. The 20 section headers are not routes and are not expected to appear as Demo items.

The six workspace IDs are:
- `workspace`
- `cognitive-lab`
- `agents`
- `knowledge`
- `engineering`
- `administration`

The component directory entry is a navigation destination, not eight separate routes. The public Demo's separate curated component catalog contains eight passport summaries; it deliberately does not import full passport records.

## Desktop navigation behavior

- `buildSidebarWorkspaces` receives live static sections and available sections.
- Static routes are projected through the workspace placement map.
- Unplaced and dynamically contributed entries are retained under the Additional workspace rather than silently discarded.
- Plugin contributions are kept separate from the fixed workspace taxonomy.
- This preserves the existing desktop navigation model; this pass does not remove or replace the old Sidebar.

## Public Demo behavior

- `buildDemoNavigation` uses only the static placement snapshot; it does not import the operational route aggregator or PluginHost.
- All 281 placement IDs are included once, and a non-operational plugin catalog placeholder is added under Administration → Integrations.
- Live plugin routes are intentionally not enumerated in the public Demo because doing so would require runtime plugin discovery. The placeholder communicates that the catalog is unavailable in the public preview.
- Generated techniques remain entries within the Cognitive Lab techniques tab; they are not treated as independently registered routes.
- Component Registry opens the Demo-owned allowlisted catalog of eight records, not the live registry/detail pages.

## Test coverage and identified gap

Existing Demo navigation tests verify:
- workspace and tab structure;
- six expected workspace IDs;
- unique item IDs;
- the non-operational plugin placeholder;
- duplicate suppression for repeated IDs.

The generic `validateWorkspaceMapping` helper can report duplicate, unknown and unassigned static routes, but `buildDemoNavigation` does not call it, and the Demo tests do not compare the final navigation IDs against the complete canonical static-route and generated-technique inventories.

**Recommended next implementation step:** add a parity test that builds an explicit expected ID set from the canonical static route registries, the generated technique inventory and the component directory entry, then compares it with Demo navigation (excluding the separately added plugin placeholder). Keep the test in the Demo-owned boundary and do not import the runtime route aggregator into the Demo application bundle. Also assert the six workspace IDs and the eight curated component passport IDs.

## Boundary decision

The public Demo should show all six fixed workspaces and all 281 known static navigation entries, while dynamic plugins remain represented by a clearly disabled placeholder. Desktop retains live plugin discovery and Additional entries. No live plugin registry, Kernel, provider service, host integration or operational panel should enter the Demo bundle.

## Verification

Source audit and documentation only. No application code or test was changed in this pass. No CI result or deployment is claimed.
