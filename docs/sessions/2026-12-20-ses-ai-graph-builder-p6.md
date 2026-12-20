# AI Graph Builder — P6a Styles and Export

**Date:** 2026-12-20  
**Specification:** AI Graph Builder technical specification v1.1, sections 6.4–6.5  
**Branch:** `feat/component-registry-core`

## Implemented

- Added persisted Style controls: Classic, Outline, Sticky and Editorial.
- Added persisted Layout controls: Hierarchical, Radial, Force and Manual.
- Updated React Flow element projection so style and layout choices affect the canvas. Manual drag saves coordinates and switches the graph to Manual layout.
- Added GraphBuilderService JSON and Markdown export methods.
- Added a PNG snapshot exporter that projects the current graph into an SVG image and rasterizes it to PNG in the browser; it preserves node positions, edges, selection and the selected visual style. PNG export is announced through the typed export-request event.
- JSON export preserves the complete graph object, including source provenance.
- Markdown export renders a cycle-safe outline, node notes and graph/node source references. Disconnected nodes are retained rather than silently omitted.
- Added typed `graph-builder:export:requested` events for JSON and Markdown.
- Added service tests for JSON/Markdown output, source references, missing-graph errors and PNG export requests; added canvas tests for visual styles/layouts and panel tests for persisted style/layout controls.
- Fixed an extra JSX closing brace in the Auto-Expand toolbar discovered during P6 audit.

## Remaining P6 scope

- Memory Mesh indexing hook for graph/node content.
- Graph history / last-20 versions and restore.
- Source merge into existing graphs and richer citation locations.
- Dedicated AI Graph Builder Wiki article and final i18n/polish audit.


## P6b — Memory Mesh indexing hook

- Injected the existing `IMemoryEngine` into GraphBuilderService through phase114; no second memory store or new backend was introduced.
- Added explicit `indexInMemory(graphId)` operation and a panel action. Indexing is user-triggered, not an automatic background job.
- Each graph node is indexed into the existing `rag_sources` collection with its graph/node IDs, graph version, hierarchy path, notes and best available source reference in the content/tags.
- Stable graph/node/version tags make the indexed snapshot discoverable and repeat indexing of unchanged content idempotent through MemoryService's existing content identity.
- Added typed `graph-builder:memory:indexed` event and service/panel tests.
- Added a dedicated Dexie `knowledgeGraphVersions` table. Graph create/update/restore and history pruning run in one Dexie transaction; each graph retains the latest 20 snapshots.
- Added repository/service history listing and restore operations. Restore creates a new version instead of rewriting history; deleting a graph also deletes its snapshots.
- Added a Version history section to the panel, with snapshot title/date and a Restore action.
- Included both graph records and version snapshots in DatabaseService JSON backup/export and validated import/restore, so user-created graphs are not omitted from backups.
- The UI reports the number of matching entries actually visible in MemoryService after the batch completes; if Memory is disabled by configuration, the count can be zero.

## Wiki integration

- Added the Russian AI Graph Builder article to the static Wiki corpus and linked it from the Component Registry passport.
- Added the generated Markdown mirror under `docs/wiki/panel-ai-graph-builder.md` and indexed it in the Wiki README. The article records real capabilities, runtime requirements and current boundaries.

## Current P6 boundary

Source merge into existing graphs and richer citation locations remain follow-up work rather than blockers for the v1 scope described in the supplied specification.

## Verification

The service, panel and canvas tests are included in `test:stable`. TypeScript and Vitest have not been run in this environment. No passing CI status is claimed.
