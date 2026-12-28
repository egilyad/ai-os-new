# Public Demo navigation interaction audit — Pass 135

Date: 2026-12-28  
Base commit: `5a5d55076bca9d3395ffd235b338ae3d84a77e06`

## Audit findings

- The public Demo has its own `demo.html` entry and `demo-main.tsx`; the shell imports only the Demo app, curated Demo catalog/Wiki, navigation snapshot, capability resolver and styles. It does not import the desktop Sidebar, AppLayout, AppRoutes, Kernel, provider adapters, host bridge or local runtime.
- Workspace selection is local React state. Each of the six workspace entries opens its workspace hub; tabs switch the visible section without navigating into operational application routes.
- Selecting a product-area entry opens an informational preview notice. The Component Registry and Wiki have dedicated curated, read-only presentations. The plugin catalog is an explicit disabled placeholder.
- The capability registry is intentionally empty, so unreviewed operational panels remain fail-closed in the public Demo.
- The mobile sidebar is a separate responsive drawer with backdrop and close behavior; the public shell has no desktop Sidebar import. The drawer collapses to a single-column content layout on narrow screens.
- Search previously filtered only IDs in the currently selected tab. That made entries in other tabs of the same workspace undiscoverable unless the user manually switched tabs.

## Pass 135 change

- Added `searchDemoWorkspaceItems` to search across every tab in the currently selected workspace.
- Search matches both kebab-case IDs and readable ID text, as well as tab labels.
- Results identify their originating tab; opening a result selects that tab before showing its informational preview. Returning from the preview therefore preserves the correct section context.
- Updated the search placeholder to state its actual scope.
- Added unit tests for cross-tab discovery, result-tab identity and empty queries.

## Explicit boundaries

- Search is workspace-scoped, not a global search across all six workspaces.
- Demo route cards do not mount real product panels or navigate to their local routes.
- No operational local-only panel, provider connection, API key, browser/desktop process or user data is enabled.
- The legacy desktop Sidebar remains untouched and must remain available until the user personally validates the new desktop menu and explicitly approves removal.

## Verification status

- Source-level audit completed against the base commit.
- Unit tests were added but were not executed in this environment.
- GitHub Actions status must be checked for the exact resulting commit before describing CI as green.
