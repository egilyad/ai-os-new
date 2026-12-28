# Public Demo capability audit — Pass 125

Date: 2026-12-28  
Base commit: `644bdce6d31b8db6dc42be591e8f393c872c121e`

## CI blocker found and corrected

The GitHub Actions run for the base commit failed in `Type-check & Lint`. TypeScript completed; ESLint reported exactly one error (3,765 warnings):

`src/DemoApp.tsx:61:9 — react-hooks/preserve-manual-memoization`

The manually memoized `filteredItems` value depended on `activeTab`, a value derived from the current workspace and tab. React Compiler could not preserve the manual memoization because it could not guarantee that dependency remained unchanged. The filtered array is small navigation metadata, so this pass removes the unnecessary `useMemo` and derives the filtered list directly. No runtime or route behavior is changed.

The remaining 3,765 findings in that run are warnings, not errors. Build, unit tests, E2E and deployment jobs were skipped because the lint job failed. They must be verified on this commit before enabling additional Demo content.

## Component Registry public-data boundary

The current registry contains eight bundled component passports. Its module imports only the `ComponentPassport` type and exports a static object; selectors are pure reads over that object. It does not itself access Kernel services, providers, local storage, filesystem, host bridge, or network.

However, the full passport objects are not an appropriate public Demo payload. They include detailed implementation paths, historical engineering notes, internal verification snapshots, and references to source attachments. In particular, some notes describe source material originating from private email/attachments. The Demo must not render those fields wholesale.

A safe catalog should be a Demo-owned projection with an explicit allowlist: component ID, public name, short summary, category, lifecycle, and the four current status dimensions. Exclude purpose text until separately reviewed, all notes, document refs, Wiki slugs, external URLs, implementation paths, store IDs, test paths, and raw relations. The catalog must remain read-only and bundled; it must not mount `ComponentRegistryPage` or `ComponentInfoPage`.

## Data-policy decision

The existing Demo data policy permits only `empty` or `synthetic`, which does not describe a curated, bundled public product catalog. Do not weaken this rule globally. If a curated catalog is implemented, add a narrowly scoped `public-static` policy and permit it only for the Demo-owned catalog presentation, never as permission to mount an operational route.

## Current safety boundaries

- All operational routes remain fail-closed in the public Demo.
- The operational Component Registry and Wiki panels remain excluded.
- Wiki remains unsuitable for direct mounting because it reads/writes user-authored localStorage articles and imports runtime navigation metadata.
- All six Demo workspaces remain visible.
- Desktop Sidebar and local app routing remain unchanged.

## Verification

This commit addresses the single ESLint error identified in the base CI run. No build, test, screenshot, or deployment result is claimed here; the exact commit's GitHub Actions run is the source of truth.
