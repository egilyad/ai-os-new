# Global shell and workspace home specification — pass 22

Date: 2026-12-27. Architecture proposal only; no runtime files changed.

## Core model

The application shell has three levels:

1. **Global shell** — workspace switcher, global search, breadcrumbs, alerts, approvals, assistant dock and help.
2. **Workspace navigation** — one of six workspaces, its home screen and its local tabs.
3. **Feature surface** — the existing feature panel and its contextual actions.

The global shell persists while the workspace context changes. Feature IDs and existing routes remain canonical.

Machine-readable specification: `docs/research/2026-12-27-navigation-shell-pass22.json`.

## Six home screens

Each workspace home should be a launchpad and status summary, not a duplicate copy of all tools.

| Workspace | Existing home route | Home purpose |
|---|---|---|
| Workspace | `/` | Active work, tasks, recent sessions, pinned tools and actionable alerts |
| Cognitive Lab | `/synthesis` | Continue research, start experiments/debates, inspect findings and hand results to Knowledge |
| Agents | `/agents` | Agent directory, runtime state, roles/personas, teams and recent runs |
| Knowledge | `/knowledge` | Recent knowledge objects, sources, graphs, memory and saved research |
| Engineering | `/project-os` | Project/repository overview, build/test status, runtime health, diagnostics and architecture |
| Administration | `/keys` | Provider configuration health, usage/costs, integrations, approvals and policy alerts |

The home content is proposed. Existing routes and panels are reused; no seventh home route is introduced.

## Persistent global elements

- **Workspace switcher:** exactly six primary destinations.
- **Global search:** features and IDs first; then agents, knowledge, tasks/runs, sessions and plugin panels as supported.
- **Breadcrumbs:** workspace → tab → feature, based on explicit metadata rather than guessing from URL segments.
- **Alerts:** actionable alerts with severity and a link to the source.
- **Approvals:** preserve the existing approval gate on desktop and mobile.
- **Assistant dock:** contextual assistant that knows the current route; mobile opens it as a full-screen sheet.
- **Help:** keyboard shortcuts and contextual help, not another top-level destination.

## Desktop layout

1. Primary navigation presents six workspaces.
2. Selecting a workspace opens its home and a local tab rail.
3. The header contains search, breadcrumbs and global status/actions.
4. The main area contains the home screen or selected feature.
5. An optional right inspector may show contextual details, but must remain collapsible.

Do not expose the 281 feature inventory as a flat sidebar. Long tab labels may truncate visually, but their accessible names must remain complete.

## Mobile layout

- Use the same six workspaces, through a compact switcher or drawer.
- Tabs scroll horizontally or move into an overflow list.
- Search and alerts remain accessible from the top bar.
- Complex desktop-oriented panels retain honest capability notices and do not silently disappear.
- Respect safe-area insets and bottom-sheet clearance.

Current `ResponsiveShell` already centralizes breakpoints: mobile below 768px, tablet below 1024px. Keep one breakpoint source.

## Existing implementation findings

The current application already contains many shell capabilities:

| Existing component | Current responsibility | Pass 22 implication |
|---|---|---|
| `AppLayout` | Global layout, header, route content, alerts, approvals, dock | Evolve, do not replace wholesale |
| `Sidebar` | Large navigation from `getNavigationSections()` | Replace flat/section-heavy model with six workspaces and local tabs |
| `CommandPalette` | Ctrl/Cmd+K, navigation and dynamic agent/session entries | Expand typed search and owner metadata |
| `Breadcrumbs` | Current route path | Add explicit workspace/tab ancestry |
| `BottomNav` | Five fixed destinations: Home, Agents, Tasks, Inbox, Chat | Conflicts with six-workspace model; redesign without losing shortcuts |
| `ResponsiveShell` | Central responsive breakpoints | Retain as breakpoint authority |
| `DashboardPanel` | Existing stats, quick actions, runtime/system views and onboarding | Reuse/reorganize for Workspace home; avoid duplicate dashboard |

### Two important conflicts to resolve during implementation

1. The current mobile BottomNav is a five-item product shortcut menu, not a six-workspace switcher. It must not compete with the new primary navigation. Its useful shortcuts can move into workspace tabs or quick actions.
2. The current command palette is not yet a universal object search. The proposed search scope is broader, but must be introduced incrementally and without indexing secrets.

The current theme initialization uses a light fallback, while the theme selector offers multiple themes including dark. The light-default requirement should be enforced at initialization/default; it does not require removing user-selectable themes.

## Search and status model

Search results should show:
- title and object type;
- canonical workspace and tab;
- truthful readiness/runtime status;
- destination.

Suggested status vocabulary: Ready, Experimental, Partially implemented, Mock/simulated, Provider required, Desktop recommended, Unavailable.

Do not collapse implementation readiness, menu visibility, route reachability, runtime availability and device capability into one badge. A visible and reachable feature may still be experimental or simulated.

Never index API key contents, secrets, private vault values or approval tokens.

## Acceptance criteria

- Exactly six primary workspace destinations.
- All 28 tabs reachable.
- All 281 feature IDs assigned exactly once.
- Six homes use existing routes and provide useful next actions.
- Search returns canonical owner metadata.
- Ctrl/Cmd+K remains supported; mobile has an equivalent search entry.
- Breadcrumbs work on direct deep links and redirects.
- Browser Back/Forward restores workspace and tab.
- No competing legacy five-item bottom navigation.
- Alerts, approvals, assistant dock and keyboard shortcuts remain available.
- Route aliases, passports, legacy URLs and plugin routes remain compatible.
- Light remains the default theme.

## Reversible rollout

1. Build a read-only clickable shell prototype from pass21/pass22 metadata.
2. Add route metadata selectors and tests without changing paths.
3. Prototype desktop navigation.
4. Prototype mobile switcher and tab overflow.
5. Expand command palette search.
6. Validate the acceptance criteria alongside the existing sidebar.
7. Only after explicit approval, migrate default navigation.

## Decisions still open

- Desktop workspace switcher: vertical sidebar or compact horizontal switcher?
- Alerts and approvals: one center or separate surfaces with a shared indicator?
- Assistant dock: persistently visible or collapsed by default?
- First search increment: feature routes only, or features plus agents, knowledge, tasks and sessions?

These decisions refine the shell; they do not change the six-workspace ownership model.
