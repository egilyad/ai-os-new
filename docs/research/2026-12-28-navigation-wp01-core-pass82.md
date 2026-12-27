# Pass 82 — NAV-027: navigation core

## Approval and scope
Runtime core approved by user. Implemented isolated pure projection and mapping validation on main. No UI wiring or route changes.

## Delivered
- src/navigation/workspace-core.ts: typed workspace/tab descriptors, mapping validation and projection from existing NavSection metadata.
- src/navigation/workspace-core.test.ts: five Vitest cases covering order, metadata identity, duplicate/unknown/unassigned references, missing routes, planned metadata and empty inputs.

## Boundaries
No concrete six-workspace/28-tab mapping is wired yet. The core accepts descriptors supplied by the caller; the full 281-feature mapping must be reconciled against the earlier mapping before integration. Dynamic plugin entries need separate additive handling at integration. No synthetic routes or changes to existing sidebar, theme, storage, or navigation events.

## Verification
Both files fetched back from main. Tests were written, not executed in this pass; CI status not verified. Run npm test -- src/navigation/workspace-core.test.ts and npm run typecheck:fast before wiring UI. Existing route metadata is preserved by reference. Invalid mappings should be rejected by the integration caller after validation.

## Next
Pass 83: reconcile concrete workspace descriptors with the approved mapping and current registry, then add integration coverage. Keep existing UI untouched until mapping is verified.
