# PR #57 — main integration audit

## Snapshot (2026-12-24)
- Branch: `feat/component-registry-core` at `ef3846fdfea31053e5bc89e8b41eede7a7242376`.
- Merge base: `d0c323fcf4c7022e1f3ec844232b5173e255bfe4`.
- GitHub compare reports diverged: main has 125 commits not in the feature branch; feature has 3474 commits not in main.
- Compare file listings may be truncated; overlap below is not an exhaustive conflict list.

## Confirmed file comparisons
- `src/components/AlertsTab.test.tsx`: main and feature have identical blob SHA.
- `src/components/BatchProcessingPanel.tsx`: both sides differ from base and each other; reconcile changes.
- `src/components/DirectorPanel/RunTab.test.tsx`: both sides differ from base and each other; reconcile changes.
- `index.html`: both sides differ from base and each other; preserve main landing/SEO changes and feature app bootstrap.
- Generated docs and lockfile require careful reconciliation; regenerate using the repository tooling where appropriate.

## Integration gate
1. Snapshot both heads and perform a real three-way merge in a Git working tree.
2. Preserve security middleware, cross-tab coordination, feature identity and UI changes.
3. Review all conflict markers and generated artifacts; run relevant checks and CI.
4. Record merge commit and validation results here before declaring resolution.

No merge has been performed by this audit. Do not treat the compare file list as proof of mergeability.

## Integration progress
- `index.html`: integrated main SEO metadata while retaining feature PWA metadata and CSP (commit 1a9e174).
- Main's inline share widget is not copied: current CSP blocks inline scripts; review a CSP-compatible implementation separately.
- Permission middleware: feature evaluates the system permission store even when authorization allows; retain this stricter behavior pending integration tests.
- No merge commit yet; remaining main changes, generated artifacts and CI still require reconciliation.


## Research integration — SpannerCG and StarNet

Imported both research notes from main into docs/wiki and WikiPanel, registering both articles in WIKI_ARTICLES. Research remains preliminary (needs-check). Main unchanged. CI verification pending.


## Publication discovery

Commit d1a02f2 imported root robots.txt, sitemap.xml and website/publications/index.html from main. Individual publication pages and sitemap coverage remain to be reconciled; do not assume deployment is complete. The write-enabled one-off sync workflow was not imported. CI verification pending.


## Publication pages completed

Imported all 10 missing individual `website/publications/*/index.html` pages listed in the main comparison (commits 64d7620 through 3e0ffd5). Index and crawler files imported earlier. Deployment and link validation remain pending; no main branch changes.


## Kernel and UI reconciliation

- Applied main's `isDemoKey` signature allowing a missing ID before key creation (df71491).
- Applied main's memory import metadata normalization (5fcb7d6).
- Cross-tab state and memory worker match between branches. Kept feature implementations of cross-tab lock, notification inbox, overview hub and permission middleware; import paths and lock lifecycle differ and need targeted tests before any further changes.
- Batch cancel handler is functionally equivalent; retained feature version. Test differences remain to be reconciled, especially assistant browser quarantine and run history mocks.
- No full merge commit yet. Generated Wiki artifacts must be regenerated against the combined tree; CI and deployment validation pending.
