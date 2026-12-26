# SuperAgents OS — Unified Knowledge Portal

> Public architecture decision · 2026-12-26

## Decision

The public Dev Hub is the central entry point for the project's knowledge and development environment. The existing Wiki remains the canonical article library and keeps its own stable public route. We connect the two through shared navigation and cross-links instead of moving or duplicating the Wiki corpus.

## Public entry points

- **Knowledge & Development portal:** `/website/dev-hub/`
- **Project Wiki:** `/wiki/`
- **Component Registry:** `/website/dev-hub/component-registry.html`
- **Component Status Dashboard:** `/website/dev-hub/component-status.html`
- **Research & Decision Records:** `/website/dev-hub/records/index.html`
- **Unified Knowledge Search:** `/website/dev-hub/search.html`
- **Project website:** `/website/`

## Canonical sources

| Content | Source of truth | Published representation |
|---|---|---|
| Wiki articles | `src/components/WikiPanel/wiki-articles.ts` | `docs/wiki/` → generated `wiki-site/` |
| Wiki structure and links | `docs/manifest.json`, `docs/graph.json` | Wiki manifest, search index and architecture graph |
| Component passports | `src/component-registry/registry.ts` | Generated `website/dev-hub/data/components.json` |
| Research and decisions | Markdown records plus `website/dev-hub/records/index.json` | Public searchable records page |
| Portal navigation | Dev Hub HTML and `scripts/gen-wiki-site.mjs` | GitHub Pages |

## Unified search

The public search page loads three published sources at runtime: the Wiki `search-index.json`, generated `data/components.json`, and `records/index.json`. It ranks title matches above body matches, supports source filters, accepts a `?q=` query parameter, and links directly to the source article, component passport, or Markdown decision record. No duplicate corpus is maintained.

## Navigation contract

- Dev Hub links to the Wiki, Component Registry and Research & Decision Records.
- Wiki pages link back to the Dev Hub and directly to the Component Registry and Records.
- Component Registry and Records pages link to the Wiki and back to the Dev Hub.
- Existing direct URLs and Wiki article slugs remain valid.
- The Wiki generator copies the canonical SuperAgents mark into its generated assets and uses the shared light warm-paper palette.

## Publishing

The existing GitHub Pages workflow remains the single publishing pipeline. It generates the component snapshot, validates decision-record metadata, generates the Wiki site, and publishes both `/wiki/` and `/website/` from the same Pages artifact.

The Wiki source and generated Markdown mirror remain separate from code validation. Do not introduce a requirement to commit generated Wiki mirrors merely to satisfy the portal navigation.

## Component status dashboard

The public Component Status Dashboard at `/website/dev-hub/component-status.html` reads the generated `data/components.json` snapshot. It summarizes implementation, documentation, repository audit, menu visibility and registered test references. Filters are derived from the values present in the snapshot rather than a second manually maintained list.

The dashboard deliberately distinguishes **registered test references** from **passing tests**. It does not execute tests or infer CI success from the presence of a test file. The canonical status fields remain in `src/component-registry/registry.ts`; the snapshot is generated during Pages publishing.

The dashboard also reads `records/index.json` and displays the six most recent published Research & Decision Records. This is a global activity feed: a record marked `cross-cutting` is not falsely assigned to every individual component. Component-specific record links remain available through the Records page's `?component=<componentId>` filter.

## Next phase

Validate the deployed unified search and component dashboard against the Pages artifact, including the recent-record feed. Continue adding only evidence-backed records and keep cross-cutting records distinct from component-specific records.
