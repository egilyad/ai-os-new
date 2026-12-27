# Navigation workspace design — pass 12

Date: 2026-12-27. Design only; no runtime changes.

## Decisions
Model Explorer belongs to Administration / Providers: ModelExplorerPanel reads key list and model catalog, refreshes models for a key, and opens Assistant with keyId. Remove duplicate ownership from Engineering; allow cross-links.
Graph Workbench contains routing, cost, task, UCB1, debate, keys, calibration, embeddings and coverage lenses. It is an operational graph workbench, not a generic project graph editor. Propose Engineering / Observability with links from Knowledge / Graphs.
Graph Studio uses project graph, Wiki Brain and navigation data, with visualization presets and agent previews. Universal Graph provides project/navigation/documents source selection and read-only viewing. Keep both in Knowledge / Graphs as distinct tools.

## Six top-level workspaces
1. Workspace: Overview; Assistant & conversations; Projects & missions; Tasks & execution; Files & tools; Collaboration; Voice. Approvals are linked here but owned by Administration.
2. Cognitive Lab: Debates; Techniques library; Research; Strategy & experiments; Synthesis. Individual techniques remain addressable by ID; category P0/P1/P2 filters instead of one sidebar item each.
3. Agents: Directory & presence; Roles & personas; Teams & fleets; Agent operations; Agent graph. Keep role and persona distinct.
4. Knowledge: Library & Wiki; Memory; Graphs; Provenance; Learning. Generation remains owned by Cognitive Lab, outputs linked here.
5. Engineering: Architecture; Runtime; Observability; Quality; Developer tools. Graph Workbench belongs to Observability.
6. Administration: Settings; Security & approvals; Providers & models; Integrations; Usage; Prompts. Model Explorer belongs to Providers. Budget tools remain optional.

## Interaction contract
Sidebar shows six workspaces, each with local navigation. Existing route IDs, paths, query parameters, aliases and deep links remain valid. Workspace ownership determines active sidebar item; contextual links may point across workspaces without duplicating ownership. Preserve lazy loading, error boundaries, experimental labels and dynamic plugin routes. Sidebar, desktop and navigation graph must use the same ownership registry. Dashboard stays special until its rendering path is verified. Unknown/unmapped routes must remain reachable via a fallback, not silently disappear.

## Implementation sequence (proposal, not authorization)
1. Complete machine-readable inventory of static, generated, special, alias and plugin routes; resolve all unassigned entries.
2. Add pure ownership metadata and tests without changing current navigation.
3. Build workspace shell and local tabs behind an opt-in switch; keep old navigation available.
4. Verify deep links, back/forward, query parameters, plugin registration, aliases, lazy boundaries, light theme, mobile layout and desktop/sidebar parity.
5. Switch default only after coverage and regression checks; document migration and rollback.
No deletion, functional merge, route renaming or runtime change approved by this document.
