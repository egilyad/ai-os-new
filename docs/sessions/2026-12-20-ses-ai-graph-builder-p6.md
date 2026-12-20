# AI Graph Builder — P6a Styles and Export

**Date:** 2026-12-20  
**Specification:** AI Graph Builder technical specification v1.1, sections 6.4–6.5  
**Branch:** `feat/component-registry-core`

## Implemented

- Added persisted Style controls: Classic, Outline, Sticky and Editorial.
- Added persisted Layout controls: Hierarchical, Radial, Force and Manual.
- Updated React Flow element projection so style and layout choices affect the canvas. Manual drag saves coordinates and switches the graph to Manual layout.
- Added GraphBuilderService JSON and Markdown export methods.
- JSON export preserves the complete graph object, including source provenance.
- Markdown export renders a cycle-safe outline, node notes and graph/node source references. Disconnected nodes are retained rather than silently omitted.
- Added typed `graph-builder:export:requested` events for JSON and Markdown.
- Added service tests for JSON/Markdown output, source references and missing-graph errors; added canvas tests for visual styles/layouts and panel tests for persisted style/layout controls.
- Fixed an extra JSX closing brace in the Auto-Expand toolbar discovered during P6 audit.

## Remaining P6 scope

- PNG canvas snapshot export.
- Memory Mesh indexing hook for graph/node content.
- Graph history / last-20 versions and restore.
- Source merge into existing graphs and richer citation locations.
- Dedicated AI Graph Builder Wiki article and final i18n/polish audit.

## Verification

The service, panel and canvas tests are included in `test:stable`. TypeScript and Vitest have not been run in this environment. No passing CI status is claimed.
