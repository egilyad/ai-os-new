# Navigation registry contract — pass 13

Date: 2026-12-27. Planning only; no runtime changes.

## Existing source of truth
src/route-registry.tsx exports NAV_SECTIONS and getNavigationSections(). It combines CORE_SECTIONS, SYSTEM_SECTIONS, CONTENT_SECTIONS, component-registry (/components), and dynamic plugin panels. getNavigationSections filters duplicate IDs and normalized paths, then removes empty sections. PluginHost may be unavailable during early boot; unexpected errors propagate. Development mode checks duplicate static IDs.

src/types/routing.ts defines RouteMeta: id, optional path, labelKey, icon, color, lazy, featureFlag, experimental, status (live/beta/planned), componentId and label. NavSection contains id, labelKey and items. Preserve these fields and current behavior.

## Proposed ownership overlay
Add a pure, typed metadata layer keyed by existing route ID, not a second route registry. Each route has exactly one canonical workspace and one local group; optional contextual links are references only. Six workspace IDs: workspace, cognitive-lab, agents, knowledge, engineering, administration. Local group IDs should be stable and scoped by workspace. Use translation keys for labels, not hardcoded display text.

Do not infer ownership from old section names: the current dashboard section mixes knowledge, engineering, cognitive and administration routes. Preserve original RouteMeta objects, path normalization and lazy behavior. Derive grouped navigation from getNavigationSections(), retaining ordering within each group. Keep dashboard as Workspace overview. Component registry belongs provisionally to Engineering / Developer tools; verify passport navigation before switching. Dynamic plugin panels belong to Administration / Integrations by default, with fallback for missing metadata. Unknown routes must remain visible in an Unassigned group rather than disappear.

## Suggested contract
- ownership: route ID -> { workspaceId, groupId }
- workspace catalog: six ordered workspaces with ordered groups and translation keys
- resolve ownership after canonical route deduplication
- contextual links reference route IDs; no duplicate route registrations
- preserve path, query, feature flags, status, experimental badges and componentId
- never mutate the original registry

## Acceptance checks
1. Every visible static route has exactly one owner or an explicit unassigned exception.
2. No unknown IDs in ownership metadata; no duplicate IDs or normalized paths.
3. Dynamic plugin registration and removal update navigation without requiring a rebuild.
4. Old deep links and query parameters still resolve; back/forward and active workspace follow route ownership.
5. Sidebar, desktop and navigation graph agree on ownership; aliases remain functional.
6. Feature flags and planned/beta/experimental status remain intact.
7. Six top-level entries only in the new shell; all existing routes reachable through local groups or fallback.
8. Default light theme, narrow viewport and keyboard navigation remain usable.
9. Compare pre/post route inventory and run relevant tests before default switch.

## Next step
Build a machine-readable inventory of route IDs and ownership, including generated techniques, aliases, special routes and plugins. Resolve remaining ambiguities before implementing the shell. This document does not authorize runtime changes or removal.
