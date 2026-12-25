# PR #57 / main integration audit

## Baseline
- Feature: 8d5294b8b02cb1a11fee4a2a7aca90d502740a25 (CI 51764603729 successful after retry).
- Main: 632d98d8669b0d0ebc67152c8b8364f602954980.
- Merge base: d0c323fcf4c7022e1f3ec844232b5173e255bfe4.
- Feature ahead 3612, behind 125 at comparison.
- Isolated draft PR #60 (main into audit/pr57-main-integration): GitHub reported mergeable=false. No merge performed.

## Findings
- AlertsTab.test.tsx: feature and main blob identical; no resolution needed.
- BatchProcessingPanel.tsx: both changed cancellation; preserve job ID argument and check behavior against service signature.
- scripts/gen-wiki-site.mjs: main adds canonical/OG metadata and share widget; preserve these alongside feature generator changes.
- index.html: both changed; preserve CSP and app entry point alongside SEO and sharing.
- package-lock.json: both changed; feature has 840 package entries vs 839 in main; reconcile with package.json and validate npm ci.
- Generated docs (inventory, graph, manifest, wiki) should be regenerated after source merge, not blindly selected.

## Limitations and next steps
File overlap is not a definitive conflict list. GitHub reports non-mergeable but exact conflict markers require a real three-way merge in a working checkout. Preserve See Guru landing, lessons, website publications, sitemap and robots changes from main. Resolve source conflicts, regenerate docs, run full CI and KGD before considering promotion. Do not merge this audit PR into main or modify PR #57 until integration is validated.

## Follow-up: source comparison
- BatchProcessingPanel cancellation in main and feature is behaviorally equivalent for a nonempty runningJobId: both call cancelJob(runningJobId). Feature uses an early return. Keep feature implementation unless other changes require reconciliation.
- AlertsTab.test.tsx has identical blob SHA 2022280b5e2d7733e1f67e05bfc4036dabb255fa in both branches.
- Main changes 75 paths from the merge base. These include generated wiki outputs, new See Guru lessons and website publications, and kernel service/test changes; integration must include more than the initially identified overlaps.
- index.html main includes canonical and social metadata plus share UI; preserve feature CSP and verify script-src compatibility of share UI before release.
- No source changes applied in this follow-up. A real checkout with Git merge support remains necessary to enumerate actual conflicts and run validation.

## Actual Git merge-tree diagnostic
Workflow run: https://github.com/egilyad/ai-os-new/actions/runs/51784425115 (job 160091141348). Diagnostic completed successfully; git merge-tree exit 1 (conflicts). HEAD 2625fe51fc72554006592dab3e3aa9c107ee269b, main 632d98d8669b0d0ebc67152c8b8364f602954980. No branch merge performed.

### Conflict paths (21)
Generated outputs (12):
- docs/graph.json
- docs/inventory.json
- docs/manifest.json
- docs/wiki/README.md
- docs/wiki/dev-reality-map.md
- docs/wiki/docs-health.md
- src/generated/wiki-checks.ts
- src/generated/wiki-coverage.ts
- src/generated/wiki-docs-health.ts
- src/generated/wiki-docs-index.ts
- src/generated/wiki-docs-inventory.ts
- src/generated/wiki-graph.ts

Source and configuration (9):
- index.html
- package-lock.json
- scripts/gen-wiki-site.mjs
- src/components/BatchProcessingPanel.tsx
- src/components/RolesPanel/PermissionMatrix.tsx
- src/components/WikiPanel/wiki-articles.ts
- src/components/WikiPanel/wiki-component-specs.ts (add/add)
- src/kernel/services/assistant/assistant-service.test.ts
- src/kernel/services/cross-tab-lock-service.ts

Reconcile source first, regenerate generated outputs, then run npm ci --legacy-peer-deps, typecheck, lint, tests and KGD. Preserve both sides' behavior; no blanket ours/theirs resolution.


## Review checkpoint: source/config reconciliation

- PermissionMatrix: aligned import failure logging with main (structured logger).
- index.html: retain feature version with external share.js/share.css and manifest; inline main share script conflicts with script-src 'self'. Confirmed the referenced public assets exist on this branch.
- wiki-articles.ts: retain feature additions (AI Graph Builder, component specs, wikilinks and warm paper); main lines are present in the feature version.
- wiki-component-specs.ts: same six article slugs on both sides; retain feature version with repository-resolvable sources and original Gmail links in bodies. Verify link integrity in CI.
- package.json and package-lock.json: feature root dependency declarations agree (dompurify ^3.5.2, react-router-dom ^7.18.6, pdfjs-dist 5.4.394); retain the matching feature pair pending npm ci validation. Main has older versions of the first two and no pdfjs-dist.
- These are manual reconciliation decisions on the audit branch, not a completed Git merge. No merge ancestry or successful integration CI is claimed. Generated artifacts must be rebuilt from the integrated source, not resolved by hand. Main and PR #57 remain untouched.

## Integration validation checkpoint

- Merge commit: 7ae0db49. Generated artifacts rebuilt successfully in [run 51789703087](https://github.com/egilyad/ai-os-new/actions/runs/51789703087), committed as 5f97dcc3.
- [Run 51789703114](https://github.com/egilyad/ai-os-new/actions/runs/51789703114) checked the earlier commit d9140db9 and failed at Wiki docs in sync; downstream jobs were skipped. The regeneration commit is newer than that run. Security, browser sidecar, presence and Windows authority jobs passed on the earlier commit.
- A new push is required to validate the regenerated artifacts: Actions token pushes do not automatically trigger CI. This documentation update requests that validation. Do not mark integration green until the new run and all required jobs pass. Main and PR #57 remain untouched.
