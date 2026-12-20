# AI Graph Builder — P2 Visual Canvas

Date: 2026-12-20
Repository: `egilyad/ai-os-new`
Branch: `feat/component-registry-core`

## Scope

Implement the visual Canvas step from AI Graph Builder specification v1.1. In that specification, P2 is the React Flow Canvas and P3 is chat tool-calling. The existing Outline-first editor remains available alongside the Canvas.

## Implemented

- Added `GraphCanvas` using the already-installed `@xyflow/react`; no new dependency.
- Added a graph-to-React-Flow adapter for knowledge nodes and valid graph edges.
- Preserved saved node positions; generated a deterministic hierarchical fallback layout for nodes without positions.
- Added selection synchronization between the Outline/editor and Canvas.
- Added drag-and-drop node positioning; a drag-stop persists the node position through `graphBuilderService.update`, which remains the mutation boundary and emits the existing graph update lifecycle event.
- Added Canvas branch collapse/expand using the existing `GraphNode.style.collapsed` field; hidden descendants and their edges are omitted from the visual projection.
- Added React Flow controls, minimap, background, zoom and pan.
- Added focused mapping tests and included them in `test:stable`.
- Updated the Component Registry implementation note for P2.

## Boundaries

- No changes to Cognitive Builder, Graph Workbench, or the workflow `graphs` table.
- No new graph-rendering dependency.
- No chat/tool-calling, Auto-Expand, source ingestion, export, graph versions, or Memory Mesh integration in this batch.
- The Canvas uses the current `KnowledgeGraph` contract and the existing `knowledgeGraphs` persistence path.

## Verification status

- Source and package manifests were updated on the feature branch.
- Tests were authored and added to `test:stable`.
- TypeScript, Vitest, and GitHub Actions have not been executed/confirmed in this environment; do not interpret authored tests as passing.
- Draft PR #57 remains unmerged.
