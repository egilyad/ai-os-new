# Public Demo navigation completeness — Pass 123

Date: 2026-12-28  
Base commit: `d4aeca50bc4af7eb0f151c64c628649837c5b4a9`

## Audit result

The public Demo navigation is built from the lightweight `src/navigation/workspace-placements.ts` projection, not from the operational route aggregator.

The current placement snapshot contains 281 entries:
- 222 static route placements;
- 58 generated technique placements;
- 1 component passport directory entry.

A source-level comparison against `route-registry-core.ts`, `route-registry-system.ts`, and `route-registry-content.ts` found 222 unique static route IDs. All 222 are represented in the placement snapshot. The separate `component-registry` directory entry is an intentional additional passport entry. Generated techniques remain represented by their own placement kind.

The operational `route-registry.tsx` must not be imported into the Demo shell: it reads `pluginHost` from the Kernel and builds dynamic plugin navigation. `routes.tsx` mounts operational panels and is likewise excluded. The Demo therefore cannot enumerate live plugin registrations. Instead, Administration → Integrations and plugins now contains a clearly marked `plugin:catalog` placeholder. It does not load or execute plugins; the fail-closed capability resolver keeps it informational.

## Corrections made

- Fixed DemoApp imports to use the actual `src/navigation/` module paths.
- Kept the six workspace structure and added the plugin catalog placeholder inside the existing Administration integrations tab.
- Made navigation item identity globally unique across tabs/workspaces to prevent duplicate route IDs from being rendered twice.
- Added tests for the six-workspace projection, uniqueness, and the plugin placeholder.
- Narrowed denied capability decisions before reading their `reason` field in tests and the Demo notice.
- Added a safe fallback for the workspace icon array under strict indexed access.

## Runtime and safety boundary

No operational route component, Kernel service, PluginHost, provider adapter, API key manager, local filesystem integration, or desktop host bridge is imported into the public Demo entry point. All route cards remain informational until each route receives an explicit reviewed capability. Plugin execution remains disabled.

## CI finding on the base commit

GitHub Actions for the base commit had two successful workflows and a failed CI workflow. The failing job was Type-check & Lint; TypeScript reported:
- incorrect DemoApp import paths for the two navigation modules;
- resulting implicit-any and icon-index errors;
- unsafe access to the discriminated capability decision's `reason` field in tests.

This pass addresses those reported TypeScript issues. The new commit's CI result must be checked independently; no local test or build result is claimed here.

## Remaining work

- Audit panel imports and side effects route-by-route before granting any Demo capability.
- Add reviewed screenshots from actual local panels where useful; no screenshots are fabricated.
- Verify the public GitHub Pages deployment separately. A committed Demo entry point does not itself prove that Pages is configured or deployed.
