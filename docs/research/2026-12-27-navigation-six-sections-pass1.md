# Navigation reorganization — six sections, pass 1

Status: design proposal, not implemented. 2026-12-27.
Source: current main navigation registries and historical menu inventory. No runtime changes.

## Proposed top-level sections

1. Workspace — Overview, Assistant, Chat, sessions, projects, rooms, channels, tasks, files, planner, scheduler.
2. Cognitive Lab — Research, debates, debate strategy and techniques, synthesis, lenses, knowledge, graph tools, memory, hypothesis generation, concept blending.
3. Agents — agents, roles, consortia, presence, skills, fleet, protocols, marketplace, agent tasks and provenance.
4. Knowledge & Documentation — Wiki, Wiki Brain, architecture map, knowledge gap discovery, tutorials, component passports, project documentation.
5. Engineering & Operations — diagnostics, health, logs, traces, performance, lab experiments, provider routing, costs, system services, integrations, plugins.
6. Administration & Security — settings, policies, approvals, governance, audit, security, import/export, configuration history.

These are proposed destinations, not an exhaustive route mapping. Overlapping functions need a canonical owner and contextual links, not duplicated routes.

## First migration rules
- Keep existing URLs and route IDs stable.
- Group techniques under Debate Strategy / Techniques, not as individual sidebar entries.
- Keep cognitive modules accessible independently of debates.
- Move provider and budget administration into operations, preserving quick access where needed.
- Treat plugin panels as dynamic contributions, not a seventh permanent top-level section.
- Preserve desktop and navigation graph compatibility; audit all consumers of getNavigationSections.
- No runtime changes before route-by-route mapping and approval.

## Next pass
Inventory each actual route with ID, path, current section, target section, destination tab, visibility, decision (keep/move/merge/hide), and rationale. Verify dynamically generated technique and plugin entries separately. Check duplicates and deep links. Record counts from actual source, not historical estimates.

## Validation
Six top-level sections; every existing route accounted for; no broken deep links; keyboard and mobile navigation; no loss of component discoverability. Tests not yet run.
