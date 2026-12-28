# Demo capability audit — Pass 124

Date: 2026-12-28  
Base commit: `17b94b185784057126bdea8a5c563b6fee2b68d5`

## CI blocker

The CI run for the base commit failed in the Type-check & Lint job. The exact remaining TypeScript diagnostic was:

`src/DemoApp.tsx(136,71): TS2604 / TS2786 — Icon may be undefined and is not a valid JSX element type.`

The workspace-card icon lookup used an array index without a fallback. The sidebar lookup already had a fallback; the workspace-card lookup did not. This pass applies the same `?? Grid2X2` fallback there. ESLint and all downstream build/test/deploy jobs were skipped because type-check failed.

## Panel dependency audit

### Component Registry — promising read-only candidate, not enabled yet

Inspected:
- `src/components/ComponentRegistry/ComponentRegistryPage.tsx`
- `src/components/ComponentRegistry/ComponentInfoPage.tsx`
- `src/component-registry/selectors.ts`
- `src/component-registry/registry.ts`
- `src/component-registry/types.ts`

The list page reads `listComponentPassports()`; selectors read the static `COMPONENT_REGISTRY` object. The registry module imports only the passport type and contains bundled project metadata. No Kernel, provider, local filesystem, browser host, API key, or storage dependency was found in this inspected path. This makes the registry a good candidate for a separately authored, read-only Demo presentation.

It is not approved in this pass. Before enabling it, define explicitly how bundled public project metadata fits the Demo data policy (it is neither live user data nor synthetic fixture data), then add a Demo-owned view rather than mounting the operational route component. Detail pages also include Wiki links, which require their own link-safety review.

### Wiki Panel — not safe to mount as-is

Inspected:
- `src/components/WikiPanel/WikiPanel.tsx`
- `src/components/WikiPanel/wiki-articles.ts`
- `src/components/WikiPanel/wiki-user-articles.ts`
- `src/components/WikiPanel/wiki-catalog.ts`

The operational Wiki imports `NAV_SECTIONS` from the runtime route aggregator and merges user-authored articles from localStorage. The user article module reads and writes `localStorage`. WikiPanel also exposes create/edit behavior. Therefore the full operational Wiki panel must not be mounted in the public Demo. A future read-only Demo Wiki should use a deliberately isolated static article corpus, without the runtime route aggregator or user article storage.

## Decision

- Keep all operational routes fail-closed.
- Fix the exact TypeScript blocker.
- Treat Component Registry as the first candidate for a Demo-specific read-only view, pending a documented public-static data policy.
- Do not reuse the operational Wiki Panel; a separate static-only presentation is required.
- No panel capability is granted by this pass.

## Verification

The fix is committed to `main`; the new commit's CI must be checked independently. No local build or test result is claimed.
