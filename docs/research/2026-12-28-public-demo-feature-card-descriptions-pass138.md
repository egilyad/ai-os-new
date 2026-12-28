# Public Demo feature-card descriptions — Pass 138

Date: 2026-12-28  
Base commit: `868d517e4fbbaf7f25800bf207d92985fbee8bba`

## Audit

The navigation contains 282 unique entries. Most cards previously displayed a humanized internal ID and a broad status label. Route registries provide identifiers and localization keys, but those alone do not justify detailed functional claims.

Reviewed a limited set of high-visibility entries against route-registry definitions and their workspace placement: dashboard and assistant; project/planning surfaces; debate surfaces; agent directory, roles and journal; Wiki; memory and graph areas; research; MCP/plugins; settings, approvals and diagnostics.

## Change

Added feature-specific, conservative public descriptions for 22 reviewed IDs in `src/navigation/demo-item-presentation.ts`. The Demo now uses each curated label in the detail heading and shows the description on its navigation card.

Remaining entries retain a generic local-feature description rather than guessed capabilities. All items remain preview-only except existing curated read-only content and the disabled plugin placeholder.

## Safety

No operational panel is mounted. No provider requests, local runtime, credentials, filesystem access, plugin activation, approvals or settings mutations are enabled. Route IDs, paths, workspace placements and capability decisions are unchanged.

## Verification

Updated tests to assert all 282 items remain covered and the 22 reviewed IDs have specific descriptions. Tests were added but not executed in this GitHub API-only pass; exact-SHA CI status must be checked separately.
