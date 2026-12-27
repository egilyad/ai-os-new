# Pass51 — Navigation Surface Ownership and Reachability Matrix

- Date: 2026-12-28
- Repository: `egilyad/ai-os-new`
- Branch: `main`
- Status: read-only source audit
- Runtime changes: none

## Purpose

Distinguish canonical feature ownership from secondary ways to reach a feature. This pass compares the planned six-workspace/28-tab manifest with the navigation surfaces actually present in the current application.

## 1. Planned ownership baseline

The Pass47 manifest assigns all 281 canonical features to six workspaces and 28 tabs, with no missing, extra, duplicate, or workspace-mismatched assignments.

| Workspace | Assigned features |
|---|---:|
| Workspace | 32 |
| Cognitive Lab | 131 |
| Agents | 24 |
| Knowledge | 18 |
| Engineering | 32 |
| Administration | 44 |
| **Total** | **281** |

The complete tab-level distribution remains in the Pass47 manifest and is reproduced in the companion JSON. **Important:** the Pass47 row-level `ownershipStatus` is `proposed`; the six-workspace shell is not yet the live navigation implementation. Current Sidebar still renders legacy `NAV_SECTIONS`.

## 2. Current navigation surfaces

| Surface | Current role | Coverage / boundary |
|---|---|---|
| Desktop/tablet Sidebar | Primary legacy navigation | Static canonical navigation projection plus registered plugin panels |
| Mobile BottomNav | Five fixed shortcuts | Home, Agents, Tasks, Inbox, Chat; not the full mobile menu |
| Sidebar Quick Access | Personal shortcuts | Up to 5 pinned and 4 recent entries; stored separately in local storage |
| Sidebar filter | Local menu filter | Filters displayed navigation item labels; not global content search |
| Main Command Palette | Global quick navigation/actions | Static sections + actions + dynamic agents/topics/run-failure items |
| Common Command Palette | Second keyboard palette | Static sections + agents/debate sessions/crystals |
| Dashboard / Overview Hubs | Contextual entry points | Selected status and quick-action links, not the complete feature inventory |
| Component Registry | Component catalogue | Registry entry at `/components` |
| Component passports | Documentation/status detail | 8 visible detail routes at `/components/{passportId}` |
| Canonical direct URLs | Deep links | 281 canonical feature routes, Dashboard at `/` |
| Plugin URLs | Dynamic contributed panels | `/plugin/{panelId}`, dependent on PluginHost registration |
| 404 suggestions | Recovery links | Static NAV_SECTIONS only; plugin panels omitted |

## 3. Source-confirmed findings

### F51-01 — Workspace hierarchy is planned, not live

Pass47 provides a complete six-workspace/28-tab ownership proposal. Current `Sidebar` calls `getNavigationSections()`, which projects legacy `NAV_SECTIONS` and dynamic plugin items. It does not consume the six-workspace matrix. Do not describe the new workspace shell as already implemented.

### F51-02 — Two CommandPalette implementations overlap

- `src/App.tsx` mounts `src/components/Common/CommandPalette.tsx` globally.
- `src/components/AppLayout.tsx` separately lazy-loads `src/components/CommandPalette.tsx`, controlled by `useCommandPalette`.
- Both implementations register a Ctrl/Cmd+K keyboard listener and independently construct navigation lists from static `NAV_SECTIONS`.

This is a source-confirmed overlap and duplication risk. Simultaneous browser behavior was not tested. The two palettes also have different dynamic data sources, so they are not interchangeable by assumption.

### F51-03 — Mobile BottomNav is not a workspace menu

The current mobile strip contains five fixed destinations: `/dashboard` (redirects to `/`), `/agents`, `/tasks`, `/chat-sessions`, and `/chat`. It is a compact shortcut bar, not a representation of all six workspaces or 28 tabs.

### F51-04 — Sidebar does not currently enforce featureFlags

`AppLayout` passes a `featureFlags` prop to `Sidebar`, but the inspected Sidebar implementation does not read it while building or filtering navigation items. Do not assume feature-flag state controls Sidebar visibility.

### F51-05 — Quick Access is personal state, not ownership

Pinned and recent IDs are stored under `mavis:sidebar:pinned` and `mavis:palette:recent`. Quick Access displays up to five pinned and four recent entries, excluding the active tab. These are shortcuts layered over canonical feature IDs; they must not become another ownership registry.

### F51-06 — Search and discovery surfaces have different coverage

- Sidebar: filtered `getNavigationSections()`, including registered plugin entries.
- Main Command Palette: static `NAV_SECTIONS`, common actions, agents, topics and run-failure entries.
- Common Command Palette: static `NAV_SECTIONS`, agents, debate sessions and crystals.
- 404: static `NAV_SECTIONS` only; it omits plugins and builds targets from `item.id`, rather than honoring custom `item.path`.

Neither command palette's static item list includes dynamic plugin panels.

### F51-07 — Component passports are documentation, not workspace ownership

The Component Registry is a canonical navigation entry. Its eight visible passport detail routes expose component purpose, documents, relations, implementation references, and separate documentation/audit/implementation/menu statuses. A passport should be linked from the relevant feature or workspace, but should not be counted as another workspace feature.

## 4. Ownership model for the new menu — proposal only

| Concept | Meaning | Must not be confused with |
|---|---|---|
| Workspace | Sole canonical owner of a feature | A shortcut or passport |
| Tab | Primary grouping inside its workspace | A second owner |
| Contextual entry | Secondary link from a related panel, dashboard, task, or agent | Canonical placement |
| Quick Access | User-pinned/recent shortcut state | Global ownership |
| Passport | Component documentation and status record | A feature route or workspace |
| Direct route | Stable deep-link/compatibility surface | Menu visibility |
| Plugin entry | Dynamically contributed route under plugin ownership | One of the 281 static features by default |

This model is not an implementation approval. Plugin placement and the exact relationship between feature IDs and passport IDs remain explicit ownership decisions.

## 5. Recommendations — not approved implementation

1. Keep the six-workspace/28-tab matrix as the target hierarchy while preserving all 281 IDs and canonical URLs.
2. Keep Sidebar/workspace navigation as primary ownership; BottomNav as a small mobile shortcut surface; Quick Access as personal state; contextual links as secondary entry points; passports as documentation.
3. Consolidate or explicitly distinguish the two CommandPalette implementations before finalizing global navigation/search.
4. Decide whether plugin panels should be discoverable in both palettes and 404 recovery.
5. Do not claim feature flags or passport status are enforced Sidebar visibility until a dedicated contract is implemented and tested.
6. Preserve redirects, nested/legacy routes, passports, and dynamic plugin routes independently of the new workspace presentation.

## 6. Verification boundary

- Source files read from `main`.
- Pass47 six-workspace/28-tab manifest reused as the assignment baseline.
- Runtime/source code unchanged.
- Tests, build, CI, and browser E2E were not run.
- The two-palette simultaneous-open behavior remains unverified in a browser.

## Next

Pass52 — Main Navigation Information Architecture and Menu Hierarchy Blueprint.
