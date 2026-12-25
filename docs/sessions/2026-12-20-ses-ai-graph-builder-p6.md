# AI Graph Builder — P6 Styles, Export, Memory and History

**Date:** 2026-12-20  
**Specification:** AI Graph Builder technical specification v1.1, sections 6.4–6.5  
**Branch:** `feat/component-registry-core`

## Implemented

- Persisted Style controls: Classic, Outline, Sticky and Editorial.
- Persisted Layout controls: Hierarchical, Radial, Force and Manual. Manual drag saves coordinates and switches the graph to Manual layout.
- JSON and Markdown export methods in GraphBuilderService. JSON preserves the complete graph, including source provenance. Markdown renders a cycle-safe outline, notes, source references and disconnected nodes.
- PNG snapshot export based on the same graph projection used by the canvas. It preserves visible node positions, edges, selection and selected visual style; it is an SVG-to-PNG image export, not a screenshot of the application window.
- Typed export-request events for JSON, Markdown and PNG.
- Explicit Memory Mesh indexing through the existing IMemoryEngine; no second memory store or background auto-indexing.
- Per-node Memory Mesh records include graph/node/version tags, hierarchy path, notes and available source reference.
- Dedicated `knowledgeGraphVersions` Dexie table; create/update/restore and history pruning are transactionally managed. Latest 20 snapshots are retained; restore creates a new version.
- Graph and version records participate in DatabaseService JSON backup/export and validated import.
- Source import can merge into the currently selected graph through `targetGraphId`; source/evidence snapshots and PDF page-relative evidence locators are supported by the current implementation.
- Dedicated Wiki article and generated `docs/wiki/panel-ai-graph-builder.md` mirror; the generated mirror is not edited manually.
- Focused service, repository, source-ingestion, tool, panel, canvas and navigation tests are included in the AI Graph Builder workflow.

## Verification

- Earlier focused workflow #94 passed for the export additions.
- The first PNG-renderer workflow #97 exposed one failing panel test: the PNG path still referenced dimensions from the removed inline renderer.
- Fixed the implementation to derive canvas dimensions from the loaded SVG image (`naturalWidth/naturalHeight`, with width/height fallback) and reject zero dimensions explicitly.
- Updated the Image test double to provide the intrinsic dimensions required by the browser image-loading contract.
- GitHub Actions run **#99** (`50671447851`) on commit `e3a1a6091ec463db49681f1388c4288ad5a4bc4d` completed successfully:
  - dependency installation: PASS;
  - `npm run typecheck:fast`: PASS;
  - focused AI Graph Builder Vitest suites: PASS (82 tests).
- The CI result validates the current focused workflow. It does not claim that unrelated repository-wide TypeScript/security blockers are resolved.

## P6 status

**P6 is complete for the scoped AI Graph Builder v1.1 work.** No P6 blocker remains in the focused workflow. The PNG export regression is fixed and covered by the passing CI run.

Future enhancements such as OCR for scanned PDFs, image-region coordinates, YouTube timestamps, collaboration and cloud sync remain outside this P6 scope.
