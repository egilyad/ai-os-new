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
