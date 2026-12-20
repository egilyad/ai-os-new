# AI Graph Builder — P7a: source merge

Date: 2026-12-20
Branch: `feat/component-registry-core`

## Goal

Allow a URL, YouTube, PDF or image source to be generated directly into the currently selected knowledge graph, instead of always creating a separate graph.

## Changes

- `GraphSourceInput.targetGraphId` optionally selects the destination graph and is Zod-validated.
- `GraphBuilderService.generateFromSource` maps all imported node IDs to fresh IDs, preserves the imported subtree, attaches its root beneath the destination root, remaps imported edges, and updates the destination through the service/repository path.
- A destination with a different source type becomes `mixed`; existing graph tags are unioned with imported tags.
- Every imported node retains its source kind and source reference in metadata.
- A typed `graph-builder:source:merged` EventBus event reports destination, source, version and imported node count.
- The panel adds a **Merge into current graph** option. When unchecked, source import keeps the existing create-new-graph behavior.
- Service tests cover ID remapping, subtree attachment, mixed source type, event emission, absence of a second graph create, and rejection of a missing target before extraction/provider use.
- Panel test covers selecting **Merge into current graph** and forwarding the active graph ID.

## Explicit boundaries

This batch does not yet implement exact quote/page/paragraph citation spans or an evidence viewer. Existing source references remain provenance links, not proof that each generated statement is supported by a precise excerpt. PDF/image source citations in particular need modality-aware locators before they can be represented as page-level evidence.

## Verification

- Source and test changes are committed to the feature branch.
- Added `.github/workflows/ai-graph-builder-tests.yml` for the five focused Graph Builder suites. It is committed, but GitHub currently reports no push or pull-request run for this head; the new workflow is not yet observed executing.
- TypeScript/Vitest/CI have not yet been run or confirmed. Do not mark this batch verified until those checks execute.
- PR #57 remains draft and unmerged.
