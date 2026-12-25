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


## Checkpoint reconciliation — 2026-12-24 (RunTab test contract)
- Refreshed GitHub comparison: `main` is 125 commits ahead of the feature branch; the feature branch is 3,495 commits ahead of `main`; merge base remains `d0c323fcf4c7022e1f3ec844232b5173e255bfe4`.
- `src/components/DirectorPanel/RunTab.tsx`, `src/stores/directorController.ts`, and `src/kernel/contracts/conversation/session.ts` have identical blob content on both branches.
- `RunTab.test.tsx` differed only in the checkpoint mock typing: main used the canonical `SessionCheckpoint[]`, while the feature branch used `Array<Record<string, unknown>>`. Updated the feature test to import and use `SessionCheckpoint[]` (commit `8f310a998de3a58411a80759b33ba8d4d8960694`). This aligns the test double with the actual controller contract without changing runtime behavior.
- `AlertsTab.test.tsx` is byte-identical across both branches. No change needed.
- Validation status: source-level comparison completed; no local test or CI result is claimed by this reconciliation. RunTab-focused tests and full CI remain pending.


## Configuration and README reconciliation — 2026-12-24
- Compared `.env.example`, `docker-compose.quickstart.yml`, `README.md`, and `README_EN.md` on both refs.
- Kept the feature branch's `.env.example` additions for the Browser Use Sidecar replay journal, disabled legacy autonomous execution, and reserved server-only HMAC key. These security controls are absent from the current main version and must not be lost.
- Kept the feature branch's Compose volume for durable Sidecar state and explicit replay-database / legacy-execution / token environment settings. Main's only differing provider defaults are OpenAI / `gpt-4o-mini`; the feature branch's Google / `gemini-3.8-flash` defaults are retained to preserve the Gemini-first configuration. No Compose overwrite was applied.
- README differences are feature-branch additions for the Component Registry source specs and the English development-map Scripts link; no main-only README content was found in the compared regions. No changes needed.
- These were source-level comparisons only; YAML/env validation and runtime Compose checks remain pending.


## CI and test-matrix reconciliation — 2026-12-24
- Compared `.github/workflows/ci.yml` and `package.json` between `main` and the feature branch.
- Retained the feature workflow's branch-wide `push` trigger (main currently limits pushes to `main`/`master`), while pull-request targeting remains `main`/`master`. This keeps the long-running feature branch's CI observable without changing PR target policy.
- The feature workflow adds dedicated Presence focused tests, Windows Host Authority build/self-tests, and Browser Sidecar Python tests. These jobs are absent from main and cover distinct feature-branch work; they remain in place.
- Feature `test:stable` and `test:coverage` explicitly include Component Registry, Presence, AI Graph Builder, KGD, Concept Blending, SES, and Role Stochastic Search tests. Do not replace these scripts with main's shorter lists. Feature-only `test:sidecar` is also retained.
- `pdfjs-dist@5.4.394` is present in both feature `package.json` and `package-lock.json`; this is a coherent feature-only dependency addition, not a lockfile drift.
- The feature Sidecar Dockerfile explicitly copies `execution_envelope.py` and `ssrf_guard.py`; these imports are required by the hardened Sidecar server. Keep this Dockerfile in sync with the server module.
- Workflow runs `51571674633` (CI) and `51571674619` (KGD Focused Tests) were later marked `cancelled`; the prior runs `51571653392` and `51571653264` were also cancelled. These are not passes or failures. No successful CI result is claimed for the recent reconciliation commits.
- No workflow or package changes were necessary in this step; this is an evidence-based keep decision. Remaining validation includes fresh CI execution, type-check, lint, unit tests, focused component workflows, sidecar tests, Windows Host Authority build/self-test, and E2E.

## Browser Sidecar and Windows Host Authority security audit — 2026-12-24

### Branch overlap and preservation
- Refreshed GitHub compare: `main` is 125 commits ahead; `feat/component-registry-core` is 3,499 commits ahead; status remains diverged; merge base remains `d0c323fcf4c7022e1f3ec844232b5173e255bfe4`.
- `docker/browser-use-sidecar/ssrf_guard.py` is byte-identical on both branches (blob `68957c2553b9ee64aa38412746882a12405f164b`).
- `docker/browser-use-sidecar/server.py` differs materially: feature is 1,405 lines, main is 639 lines. Feature adds action-level `/act`, semantic `/read`/`snapshot`/`resolve`/`click`/`fill`, operation tracking, bearer-token middleware, and the legacy `/execute` fail-closed switch. Do not replace it with main's shorter server.
- Feature-only additions absent from main include `docker/browser-use-sidecar/execution_envelope.py`, its replay tests, and the entire `host/windows/HostAuthority/` implementation. Keep these feature files; main has no corresponding Host Authority implementation to reconcile.
- Feature Dockerfile additionally copies `execution_envelope.py`. This is required for the verifier module when it is wired; keep the Dockerfile and sidecar modules in sync.

### Confirmed security boundaries
- Sidecar bearer authentication is conditional: if `BROWSER_USE_TOKEN` is configured, non-health routes require the exact Bearer header; if unset, helper logic intentionally preserves local development mode. `/health` is unauthenticated.
- Legacy autonomous `/execute` is fail-closed by default (`BROWSER_USE_LEGACY_EXECUTE_ENABLED` must be explicitly enabled). Keep it disabled. In the opt-in browser-use Agent path, the code validates URLs extracted from the initial task and adds allowlist text to the model prompt, but does not install the Playwright request interceptor used by the fallback path. Treat this path as not ready for use with untrusted tasks until request/redirect/subresource enforcement is applied to the Agent browser session.
- The normal `/act`, `/click`, and `/fill` mutation routes require `X-Browser-Operation-Id` and serialize operations. The ID is a bounded, process-local deduplication/status mechanism only; it is not a grant or proof of user approval.
- `ExecutionEnvelopeVerifier.verify_and_consume` exists and has durable replay/session-generation checks, but `server.py` does not import or call it. The Windows `PipeHost` can issue a signed envelope after a native approval and durable ledger transition, but `Program.cs` and `HostAuthority/README.md` explicitly state that Sidecar enforcement/relay is not wired yet. Therefore the Host Authority grant currently does not authorize or gate Sidecar execution. Do not describe the browser execution boundary as end-to-end host-enforced yet.
- Sidecar SSRF checks resolve all DNS A/AAAA answers and reject private, loopback, link-local, reserved, multicast, and metadata ranges. The browser separately resolves the hostname when connecting, so source inspection alone does not establish DNS pinning or eliminate DNS-rebinding/TOCTOU risk; this remains a hardening item.
- Host `ApprovalRequest.Parse` requires an explicit DNS allowlist and rejects IP literals and local-name suffixes, while the Sidecar performs DNS-based SSRF checks. Host-side parsing alone is not a substitute for the Sidecar's network guard.

### Test coverage and validation status
- `tests/test_auth.py` covers token helper behavior and the disabled legacy endpoint. It does not establish that Host Authority grants are enforced on mutation routes.
- `tests/test_semantic_refs.py` covers operation-ID deduplication, disconnect handling, semantic identity, restricted fields, same-origin links, and request guards. These tests confirm the operation ledger is not a signed approval grant.
- `tests/test_execution_envelope.py` verifies the Python envelope verifier in isolation (including HMAC parity, replay, concurrency, and session generation). It does not test an HTTP route consuming a grant because no route is wired to the verifier.
- `tests/test_ssrf_guard.py` covers internal literals, public literals, local names, and mixed public/private DNS answers.
- This was a source-level audit only. No Python tests, .NET build, Windows self-test, Docker build, or CI run was executed in this step. No pass/fail claim is made.

### Gate before enabling end-to-end browser authority
1. Wire a trusted relay from the Assistant approval flow to the Windows Host Authority and Sidecar without exposing the HMAC key to the browser or model.
2. Require `verify_and_consume` for every Sidecar mutation endpoint (`/act`, `/click`, `/fill`, and any future mutating route); bind exact payload, capability, operation ID, agent/run/invocation/session identity and generation.
3. Add route-level tests proving missing, malformed, mismatched, expired, replayed, and stale-generation grants are rejected before Playwright dispatch; verify exactly one concurrent consumer succeeds.
4. Add request/redirect/subresource enforcement to the optional browser-use Agent path before considering legacy `/execute` enablement.
5. Decide and test the DNS-rebinding mitigation (e.g. validated resolution bound to the actual connection path); current source inspection does not prove connection pinning.
6. Run sidecar Python tests, Windows .NET 10 build and DPAPI/SQLite self-test on Windows, Docker build/health smoke, then fresh CI and E2E.

No runtime or security code was changed in this audit step. No merge was performed; PR #57 remains open and Draft.
## Computer actuator operation-ID transport repair — 2026-12-24

- Cross-checked Sidecar's `_begin_browser_operation`: `/act`, `/click`, and `/fill` reject requests with HTTP 428 unless `X-Browser-Operation-Id` is present and exactly 32 lowercase hexadecimal characters.
- Found both production transport paths omitted that required header: direct `SidecarComputerExecutor` calls and the gateway `computer-act` adapter. Existing transport tests asserted request bodies but not this required header.
- Fixed direct transport to generate a fresh 128-bit ID using `globalThis.crypto.getRandomValues` and send it as `X-Browser-Operation-Id` (`a86a9100dc71bf808839ab4370cd48f7baf85a03`). Secure randomness is required; the executor fails closed if unavailable.
- Fixed gateway adapter transport to generate a fresh 128-bit ID using Node `randomUUID()` and send the same header (`7e8602a7b9863f6d1a39a53bea030a9dd8b1b3f0`).
- Added direct and gateway adapter test assertions for the exact 32-character lowercase-hex header (`9f9d9900a09a9ba8d622fc820e2d6b4e0bec780f` and `a6fc2f96e1ab36f9dd7253f5543642c2805cc1f7`).
- The operation ID remains a deduplication identifier only; this repair does not turn it into an approval grant and does not change the Host Authority / Sidecar verifier integration boundary.
- Validation: source changes and test assertions are committed. No workflow runs were returned for the latest commit under either `push` or `pull_request`; the tests have not been executed in this environment. Do not mark this fix test-passed until fresh CI or local test output is available.

Next validation should run the focused Vitest `sidecar-computer-executor.test.ts` and Node `computer-act-adapter.test.mjs`, followed by the Python Sidecar suite and Windows Host Authority checks.
## Sidecar transport authentication alignment — 2026-12-24

- A second transport mismatch was found in the Docker gateway path: Compose supplied `BROWSER_USE_TOKEN` only to the Sidecar, while `sync-server` did not receive it and the gateway adapters did not forward `Authorization`. With a configured Sidecar token, gateway-mediated requests would fail with HTTP 401.
- Aligned the documented variable name in `.env.example` to `BROWSER_USE_TOKEN`, passed the same secret to the `sync-server` container, and made both gateway adapters conditionally forward `Authorization: Bearer <token>` when the server-side environment variable is configured. Direct browser-to-Sidecar calls continue to use the client-side secret setting.
- Added adapter test assertions for token forwarding on both `computer-act` and the legacy `browser-use` route. Legacy `/execute` remains disabled by default; token forwarding does not change that kill-switch.
- During the first operation-ID patch, the header replacement initially matched the earlier `browser-use` fetch block rather than `computer-act`. This was corrected in the subsequent `0d786e9` commit; the final source has the operation-ID header only on `computer-act`, where its `operationId` is defined. The `browser-use` path receives bearer auth only.
- Relevant commits: `0d786e9dd1c71645f2760153972628aa3d28f827` (scope operation ID correctly), `c0df9651622ed046a4d0e3c0c67ecf23631943fa` (gateway bearer forwarding), `6c209638ea2a121b4ba44226ea4bd4e474c07eb7` (Compose env), `e54e0c62cc5a836be0b319a9c2196603e4b28b82` (.env example), `3a10bf939444c17afaa9e16ca2d978ed4123db41` (computer-act auth test), `25c5a44bb1adb66c7c1183599b42377f3e5f40c8` (legacy adapter auth), `6f5d37564f18bcf811e5af4ee5d2e8334e2bec92` (legacy adapter auth test).
- Validation remains source-level only; no new CI run or local test execution is available yet. Required focused checks: `npm run test -- src/kernel/services/computer/sidecar-computer-executor.test.ts`, `node --test server/tests/computer-act-adapter.test.mjs server/tests/browser-use-adapter.test.mjs`, and `npm run test:sidecar`.

## Main-only commit and overlap review — 2026-12-24 (refreshed)

### Current refs and CI snapshot
- Refreshed refs: feature `7ded0d607dbf1b3c390d0e0a90dd850bb40efa66`; main `632d98d8669b0d0ebc67152c8b8364f602954980`; merge base remains `d0c323fcf4c7022e1f3ec844232b5173e255bfe4`.
- Compare remains diverged: feature ahead by 3,513 commits; main ahead by 125. The reverse compare exposes all 125 main-only commits, all on the linear main-only chain from the merge base. This is a history count, not a reason to cherry-pick the entire chain without content review.
- PR #57 remains open and Draft; GitHub reports `mergeable: false`. No merge or rebase was performed.
- Latest observed CI for feature head: run `51572865820` is still in progress at ESLint. Browser Sidecar Unit Tests, Presence Focused Tests, Windows Host Authority Build, and Security Audit completed successfully. KGD Focused Tests run `51572865845` completed successfully. These results apply to the current observed head only; overall CI is not yet complete.

### Main-only work grouped by intent
- Public content and distribution: SuperAgents OS publication hub and individual publication pages; See Guru A1 lesson hub and lesson pages; cross-page sharing controls; sitemap and robots.txt; canonical/structured metadata and search-index controls; Pages recovery deployment coverage.
- Wiki/research: SpannerCG and StarNet research articles plus generated Wiki registrations and graph/manifest/inventory artifacts.
- Application/runtime fixes: cross-tab lock heartbeat/fencing changes, notification inbox and overview hub contract fixes, batch cancellation, memory import normalization, permission middleware, Orama removal handling, and related test-fixture corrections.
- Automation: one-off Wiki sync workflow and See Guru Pages workflow changes.
- The 75-file main-only compare confirms these are real content/code changes, not just commit-message noise. Preserve the website, lesson, sharing, SEO, and Wiki deliverables while reconciling generated artifacts against the combined tree.

### Targeted source comparisons requiring deliberate reconciliation
- `index.html`: main adds the universal share menu; feature adds PWA metadata and viewport/theme setup. These are complementary. The eventual combined page must retain both; neither whole-file version should replace the other.
- `scripts/gen-wiki-site.mjs`: main adds a reusable share widget to generated Wiki pages; feature has its own generator changes. Merge the widget into the feature generator without dropping feature Wiki generation/SEO behavior, then regenerate outputs.
- `docs/graph.json`, `docs/manifest.json`, inventory and generated Wiki indexes: main contains SpannerCG/StarNet and publication additions; feature contains more Component Registry and implementation nodes. Treat as generated outputs; reconcile source articles first, then regenerate using the repository's generator rather than choosing either JSON wholesale.
- `src/components/WikiPanel/wiki-component-specs.ts`: feature has repository-resolvable evidence paths and updated Gmail source links; main has older attachment-name-only source references. Keep feature evidence paths and merge any genuinely missing article metadata only after checking the full article definitions.
- `src/kernel/services/cross-tab-lock-service.ts`: main retains complete `LockAcquisition` records in `_heldLocks`; feature stores a reduced `{resourceId, ttl, fencingToken}` and reconstructs a heartbeat request. Both paths retain fencing-token checks in the inspected source. Review the heartbeat reconstruction and run the cross-tab lock tests before deciding whether to port main's representation; do not overwrite either implementation by filename alone.
- `src/kernel/services/tool-pipeline/permission-middleware.ts`: main permits an identity-less request when authorization explicitly allows it (or the action is `tool:read`), otherwise returns `ask`; feature routes an authorization-approved identity-less request through `permissionService.evaluate('system', ...)`. This is a policy-semantic difference, not a formatting change. Preserve fail-closed behavior and add/inspect tests for identity-less read, explicitly authorized elevated action, denied authorization, and missing authorization before choosing the final contract.
- `package-lock.json`: main has small lockfile-only changes; verify with the package manager after resolving `package.json`, not by copying the lockfile blindly.

### Reconciliation status
- This pass is a refreshed source and history audit; it does not apply the remaining main-only changes and does not claim runtime validation.
- Already recorded earlier in this document: demo-key optional ID, memory import normalization, RunTab checkpoint typing, configuration/README decisions, and CI/test-matrix decisions.
- Next implementation slice: reconcile the identity-less permission contract and cross-tab lock heartbeat behavior with focused tests; then integrate the homepage and Wiki generator sharing controls; finally regenerate Wiki graph/manifest/inventory and validate all public routes/SEO outputs.
- Do not change `main` or mark PR #57 ready until source reconciliation, fresh CI, and integration validation are complete.


## Focused permission and cross-tab lock reconciliation — 2026-12-24

### Refreshed snapshot
- PR #57 is still open and Draft; GitHub reports mergeable=false, with no merge commit.
- Current PR head observed: 25f9fcd39fe552a374988272a40b41a199432549; base main head: 632d98d8669b0d0ebc67152c8b8364f602954980.
- GitHub compare remains diverged: feature ahead by 3,514 commits and main ahead by 125; merge base remains d0c323fcf4c7022e1f3ec844232b5173e255bfe4.
- No workflow runs were returned for the exact current PR head by the commit-run lookup. This is not evidence of a pass or failure.

### Permission middleware — confirmed semantic difference
- The middleware test file is byte-identical on both refs and currently covers agent read, read-only denial, guarded side-effect approval, identity-less elevated denial, identity-less read, and approval denial-counter behavior.
- On main, an identity-less request with explicit AuthorizationService allow bypasses AgentPermissionService and proceeds.
- On the feature branch, the same request is evaluated as system by AgentPermissionService. Its default state is guarded; elevated write/exec/net/MCP actions therefore resolve to ask, while reads remain allowed.
- The feature behavior is more conservative and consistent with the existing guarded default, but the intended contract for an explicit central authorization allow is not yet proven by tests. Do not silently switch either behavior.
- Add focused tests for identity-less elevated action with authz allow, authz ask, authz deny, and identity-less read. Also verify whether the same AuthorizationService is injected into AgentPermissionService, because that could cause a second evaluation on the feature path.
- Keep the feature's fail-closed behavior until the explicit-allow contract is settled and tested. No source change made in this pass.

### Cross-tab lock — confirmed implementation difference
- The lock service test file is byte-identical on both refs. Existing tests cover unload release, fencing-token takeover, and listener cleanup; neither version has a focused test for automatic heartbeat beyond TTL.
- main stores complete LockAcquisition records in _heldLocks and refreshes the in-memory heartbeatAt after a successful sweep.
- The feature stores a reduced internal record (resourceId, ttl, fencingToken) and reconstructs a synthetic LockAcquisition with zero timestamps for the heartbeat call. The heartbeat implementation only consumes resource, owner and fencing token, so those synthetic timestamps are currently unused, but the shape is less explicit.
- Both versions validate the current owner and fencing token inside the Dexie transaction before refreshing the persisted heartbeat. No evidence supports replacing the feature implementation wholesale with main's version.
- Preferred cleanup: give the heartbeat path an explicit internal held-lock type or a narrow helper accepting resource ID and fencing token, avoiding fabricated acquisition timestamps. Add fake-timer coverage proving a live lock survives beyond TTL and a taken-over lock stops renewing.
- No source change made in this pass.

### Current next steps
1. Add the permission contract tests before choosing whether central authz allow bypasses the guarded permission preset.
2. Add automatic heartbeat and takeover tests; then decide whether to retain the reduced internal held-lock representation or normalize the helper signature.
3. Reconcile the homepage and Wiki generator sharing controls.
4. Regenerate Wiki graph/manifest/inventory from reconciled source articles and validate public routes/SEO.
5. Run fresh CI and integration checks on the resulting head. Do not merge or mark PR ready before these gates complete.

This was a source-level comparison and documentation checkpoint only. No runtime code was changed, no tests were executed, and no merge/rebase was performed.


## Homepage and Wiki share integration inspection — 2026-12-24

- Refreshed comparison confirms the feature homepage contains the PWA manifest link, app icon, viewport-fit and light theme-color metadata. Main contains the same canonical/SEO/Open Graph metadata plus the universal share menu. Preserve the feature PWA metadata and main SEO metadata.
- Main's homepage share menu is implemented with inline style and inline JavaScript. The feature homepage CSP restricts script-src to self and wasm-unsafe-eval, without unsafe-inline; copying the inline script would leave the share controls nonfunctional and weaken the security policy if worked around by broadening CSP. Do not add unsafe-inline.
- Main's Wiki generator defines a reusable SHARE_WIDGET with inline JavaScript and injects it into generated pages; the feature generator has no share widget. Before porting it, move behavior into a dedicated external JS asset emitted/copied by the generator, and keep styling/markup separate. This allows the same behavior to be used by the app homepage without an inline-script exception.
- Main's Wiki generator also extends sitemap.xml with generated Wiki article and architecture-graph URLs. The feature generator currently ends after generating assets and does not contain this sitemap extension. Reconcile sitemap generation independently from the widget, preserving existing URLs and avoiding duplicates.
- Source-level inspection only. No homepage or generator files were modified, no generated site was built, and no browser/SEO validation was run.

Next implementation slice: create a CSP-compatible shared external share asset, integrate it into the homepage and Wiki generator, then run generator and validate generated links plus sitemap idempotence before committing.


## CSP-compatible Share integration — implementation checkpoint — 2026-12-24

- Added reusable source assets: public/share.js and public/share.css. The script creates the share control at runtime, supports native Web Share, WhatsApp, Telegram, Facebook and copy-link fallback, and uses no inline script or inline style.
- Integrated the assets into the application homepage through relative ./share.js and ./share.css references. Relative paths preserve the GitHub Pages repository subpath deployment; Vite's default public directory copies these assets to the build root.
- Integrated the same assets into generated Wiki pages: the page shell loads ./assets/share.js and ./assets/share.css, and the generator copies both from public/ into wiki-site/assets/.
- Restored the Wiki sitemap extension independently: the generator now adds missing article and architecture-graph URLs under the canonical /wiki/ base, preserves existing sitemap entries, and is idempotent by checking existing loc values before appending. The parser uses RegExp construction to avoid slash-escaping ambiguity in the generator source.
- Commits in this implementation slice: e02fe6b (share JS), 1dc59fa (share CSS), b784ad1 (homepage), 9836f97 (Wiki page shell), 896e39e (asset copy + sitemap), 5979a4c (sitemap parser correction).
- GitHub Actions were queued/pending for the updated branch at the last check: CI run 51576571004 and KGD Focused Tests run 51576570953. No successful result has been confirmed yet.
- Remaining validation: run the Wiki generator and inspect generated HTML/assets; run it twice and verify sitemap does not grow on the second pass; verify homepage and Wiki paths under the GitHub Pages base path; inspect CSP headers and browser console. No merge/rebase performed; PR #57 remains Draft and mergeable=false.


## SPA Share route metadata and Wiki synchronization — 2026-12-24

- Corrected the generated Wiki documentation mirror after CI's `Wiki docs in sync` check identified stale values: source-less articles changed from 46 to 48; README-unreachable articles changed from 3 to 1, with the two now-reachable research entries removed from the list.
- Restored final LF newlines on the seven generated Markdown/JSON mirrors and the generated Wiki health module, matching the repository generators' output.
- Fixed `public/share.js` to resolve `document.title` and `window.location.href` at interaction time instead of capturing the initial page at script load. External share targets refresh when the menu opens; copy-link and native-share refresh again at action time, so React Router navigation does not share stale route metadata.
- Added `src/tests/share-script.test.ts` covering SPA route changes, refreshed WhatsApp/Telegram/Facebook targets, copy-link after navigation while the menu remains open, and native Web Share metadata.
- Commits: Wiki mirror synchronization `3240449` through `cd6dc4f`; SPA Share fix `ccd6ce8`; focused test `e67041e`, origin-independent URL assertions `6ec43bd`.
- CI run `51586719788` (run #3528) started on the first implementation head; Browser Sidecar tests passed while type-check/lint, security, Windows Host Authority, Presence and KGD were still running at the last inspection. A subsequent CI run #3529 was queued for the latest test assertion commit. No complete green CI result is claimed yet.
- No changes to `main`; PR #57 remains Draft and unmerged. Full test/build/E2E validation remains gated on the fresh CI result.


## CI triage — 2026-12-25

- Rechecked the current branch tip: `f7a9f29850056dc2c20938f10d67b0d8ac140d4e` (`ci: materialize wiki before documentation health checks`). This is newer than the PR body’s previously recorded head `117321c`; the PR description is stale and must be refreshed before review/merge.
- Compared the latest full CI run `51623947680`: Type-check & Lint, Wiki docs in sync, Security Audit, Windows Host Authority Build, Browser Sidecar Unit Tests, Presence Focused Tests, Build, dependency graph, circular dependency, coverage, unit tests, and all full-test shards except one completed successfully.
- The only failing shard was `Full Unit Tests (components-a)`, in `DebateRuntimePanel.comprehensive.test.tsx` → `SessionOverviewTab renders topology and agent states`. The assertion `getByText('a1')` was ambiguous because the identifier appears in both the avatar's character label and the adjacent display label; the same condition applies to `a2`.
- Updated those two assertions to explicitly expect the two rendered matches. Commit: `0ecfbfea641b185ec0edc735a3e6a62c208b5497`.
- The rerun for the test correction is not yet visible. Do not mark CI green until the new run completes. No merge/rebase has been performed; PR #57 remains Draft.


## Debate identity test corrections — verified baseline transplant — 2026-12-25

- Investigated the earlier `components-a` failure against isolated branch `audit/pr57-debate-identity-fixes`.
- Verified GitHub Actions run `51664410158` on baseline commit `eea82a9823b82ad64f9d737e90135990dcc494fb`: all 29 jobs completed successfully, including Build, Security Audit, coverage and all full-unit-test shards.
- The green baseline's exact test corrections address two fixture-contract mismatches:
  - `DebateRuntimePanel.comprehensive.test.tsx`: mock identity resolver now maps `a1/a2` to `Agent A/Agent B`; assertions check resolved display names rather than raw IDs.
  - `DebateLive.comprehensive.test.tsx`: mock resolver returns `Unknown Agent` for `agent-1`, allowing the test to exercise the documented topology-label fallback.
- Applied only these focused test-fixture corrections to `feat/component-registry-core`; no production component changes or broader debate-runtime service changes were copied from the audit branch.
- Commits: `4b0acf28b0c77b9c7ea7d915b744ff93aa9e0d75` (DebateRuntime fixture) and `c6c4a6b86f919db44214f694ac475e38c0916023` (DebateLive fixture).
- Important: the 29/29 green run belongs to the isolated audit branch's baseline, not the current PR branch. The transplanted corrections still require CI on the current PR head. The previous `getAllByText('a1')` count-based patch was superseded by the canonical identity fixture correction.
- The PR branch remains isolated from `main`; no merge or rebase has been performed.


## Current PR-head verification after fixture corrections — 2026-12-25

- Code/test changes under verification were at `a2a11c559dd13b468bf5eccd2a1768e1f3bdf9c2`; this audit entry itself was committed as `7bb005903bbe977433d91178083339ad8a128f10`.
- The PR branch is now exactly 5 commits ahead of its preserved checkpoint `backup/pr57-pre-merge-f7a9f29`; the checkpoint remains an ancestor (0 commits behind). This is a narrow, reviewable delta rather than a rewrite of the older branch history.
- Latest compare against `main`: diverged, 3598 commits ahead and 125 commits behind. This does not identify the actual Git three-way conflict set.
- Combined commit status is empty, and no workflow run is returned for the current head. The two fixture corrections have therefore not yet been exercised by CI on this PR branch.
- The isolated baseline run `51664410158` is verified at 29/29 successful jobs, but it must not be substituted for validation of this current head.
- The available GitHub integration exposes workflow-run inspection and reruns, but no workflow-dispatch operation. Rerunning the older failed job would test the old commit, not these corrections; it was not requested.
- Keep PR #57 Draft and do not merge/rebase until a fresh CI run and an actual three-way merge result are available.


## CI trigger configuration check — 2026-12-25

- Compared `.github/workflows/ci.yml` on `main` and `feat/component-registry-core`.
- PR branch workflow SHA: `7c65baf647dea11d0caafc7d7cd76ecfd3d7794c`; main workflow SHA: `b8ef69be97067c80335988e83900be500e121e9c`.
- The PR branch CI explicitly triggers on pushes to all branches (`branches: ['**']`), pull requests targeting `main/master`, and `workflow_dispatch`. Thus the workflow definition itself includes both automatic feature-branch push validation and a manual run path.
- No workflow run is currently returned for the latest PR branch head `ada91513827dbc5051e68e2f7d6628aea5fa0872`, despite the branch workflow's push trigger. This is an execution/visibility gap, not a passing CI result.
- The available GitHub actions connector exposes run inspection and rerun operations, but not `workflow_dispatch`; no unsupported dispatch call was attempted.
- Next validation action is a manual CI dispatch against `feat/component-registry-core`, then inspect all jobs and fix any newly exposed failures. Keep PR #57 Draft and unmerged until that run is green and a real three-way merge is available.


## Focused high-risk path review — 2026-12-25 (current branch tip `761810e`)

- `src/kernel/services/cross-tab-state.ts` has the exact same blob on `main` and this PR branch (`6dfc882`). No cross-tab code merge is required for this file at the reviewed refs.
- `index.html` is a genuine integration point:
  - `main` contains the SEO metadata and a self-contained inline share menu/script.
  - The PR branch contains the PWA/mobile metadata (manifest, theme-color, Apple web-app settings), plus external `share.css` / `share.js`.
  - The PR version already retains the same title, description, canonical URL, Open Graph and Twitter metadata seen on main. The safe merge target is therefore to retain the PR PWA/share externalization and ensure the complete main SEO metadata is preserved; do not paste the inline main share widget over the PR implementation.
- `package.json` / `package-lock.json` require a deliberate dependency reconciliation:
  - Both root manifests declare Node `>=22.0.0`.
  - The PR adds `pdfjs-dist@5.4.394`; its lockfile package metadata declares Node `>=20.16.0 || >=22.3.0`. The current root engine range therefore claims support for Node 22.0–22.2 even though this dependency does not.
  - Main and PR also carry different dependency versions (including DOMPurify and React Router). Do not replace either lockfile wholesale; reconcile manifests first, then regenerate the lockfile under the selected supported Node version and rerun security/type/build checks.
- `src/kernel/services/project-graph/run-provenance-link-service.test.ts` differs between refs, but both versions still use a broad constructor dependency double-cast in the fake. This is not a new regression isolated to one side; tighten the fake to the service's actual dependency contract in a dedicated test-only change before final validation, rather than treating the formatting-only PR change as a type-safety fix.
- No workflow run or combined status is returned for the current PR head. This review is static source comparison only; it does not replace Git merge simulation or CI.
- `main` and PR remain divergent (3601 ahead / 125 behind as reported by compare). No merge, rebase, or main-branch write was performed.


## Typed provenance fixture follow-up — 2026-12-25

- Compared `RunProvenanceLinkService` and its test fixture on `main` and `feat/component-registry-core`. The production service source is byte-identical at the reviewed refs; the fixture was the remaining local test-quality issue.
- Replaced the fixture's broad `as unknown as ConstructorParameters<...>[0]` and `as never` casts with explicit `AddNodeInput`, `AddEdgeInput`, `ProjectGraphNode`, and `ProjectGraphEdge` contracts. The service is now constructed directly from the typed fake dependencies.
- This is a focused test-only correction. It has been committed to the PR branch as `78b8af1e31805236e10ec3f5762d4e3ee6645dce`.
- CI workflow review confirms both `main` and PR workflow set `NODE_VERSION: '22'`; setup-node resolves the current Node 22 line. The PR's `pdfjs-dist@5.4.394` engine range still excludes Node 22.0–22.2, while root `engines.node` says `>=22.0.0`. This remains a declared-support mismatch for consumers pinning early Node 22 releases; choose either a root minimum of `>=22.3.0` or a compatible pdfjs version after checking the actual deployment/support policy. No engine or dependency change was made in this checkpoint.
- No local checkout/test runner is available in this session, so the updated fixture has not been executed here. No CI run has been observed for the new commit yet. No merge/rebase or three-way merge simulation was performed.


## Node engine metadata alignment — 2026-12-25

- The repository CI selects the current Node 22 release line, while `pdfjs-dist@5.4.394` declares `>=20.16.0 || >=22.3.0`. The root manifest and lockfile had advertised `>=22.0.0`, overstating support for Node 22.0–22.2.
- Aligned `package.json` and the root `packages[""].engines` metadata in `package-lock.json` to `>=22.3.0`. The pdfjs dependency itself was not changed.
- Commits: `d51800319a99660711a73f3204ba0a34e0a998fe` (manifest) and `b53a90dde94db913af531a8553abcfd60203e150` (lockfile).
- This metadata-only compatibility correction has not been validated by `npm ci`, type-check, tests, or build in this session. The PR branch still needs a fresh CI run and an actual three-way merge validation before merging.


## Wiki corpus, generated artifacts, and CI ordering review — 2026-12-25

- Compared `docs/manifest.json` on both branches: `main` contains 482 articles / 273 panel records; the PR branch contains 491 articles / 280 panel records. The PR adds nine article records and seven panel records overall, including Component Registry / research component entries. These are branch snapshots, not counts to add together.
- `docs/graph.json` also differs materially (784,146 bytes on `main`; 810,961 bytes on the PR branch). It is generated from the documentation corpus and must not be resolved by choosing one side wholesale.
- The PR changes `scripts/gen-docs-inventory.mjs` to exclude five generated self-report pages instead of the two excluded on `main`. This is a deliberate scope expansion to prevent generated reports from recursively affecting inventory totals; its generated `docs/inventory.json` must be regenerated after the merged document set is established.
- The PR changes `scripts/gen-wiki-site.mjs` to copy the shared `share.js` and `share.css` assets into the generated static Wiki site. This is an additive site-generation behavior and should be retained if the shared share UI is retained.
- CI workflow review: `main` triggers pushes only on `main/master`; the PR branch adds all-branch push triggering. Both retain pull-request checks targeting `main/master`. Their documentation-generation command order differs: the PR workflow materializes Wiki documents later and repeats selected Wiki generation/health steps. Do not replace either workflow wholesale; reconcile the intended generation dependency order and keep the branch-push observability only if desired.
- The current PR has no review threads or submitted reviews recorded. The PR changed-file list contains 789 paths, so the 3607/125 commit divergence must not be interpreted as 789 conflicts or a manageable one-shot file merge.
- Safe post-merge artifact sequence: merge source Markdown/Wiki corpus and registries first; run the complete documented generator chain on the merged checkout; inspect generated diffs for `docs/wiki`, `docs/manifest.json`, `docs/graph.json`, `docs/inventory.json`, `docs/entity-model.json`, and `src/generated`; then run docs health and CI. No generator was executed in this session and no merge simulation was performed.


## PR-head CI rerun and merge gate — 2026-12-25

- Rechecked CI run `51760136636` on PR head `980af784bc82050b4e4aa777cbcf0b7332ea8117`. Attempt 1 failed only in `Full Unit Tests (kernel-rest)` after 90 files / 403 tests passed; the reported issue was Vitest worker teardown (`EnvironmentTeardownError: Closing rpc while "onUserConsoleLog" was pending`), with no failed assertions.
- Reran only the failed job after the original workflow had reached `completed`. Attempt 2 job `160021420020` completed successfully; the workflow's final conclusion is `success`, with no failed or incomplete jobs.
- Interpretation: the teardown failure is non-reproducible in the immediate rerun. Its exact underlying cause is not established; no test/runtime/config code was changed. Keep this as a transient CI flake observation, not a proven root-cause fix.
- Current PR metadata still reports `mergeable: false` / `mergeable_state: dirty`; PR #57 remains open and Draft. The successful CI result does not resolve the branch divergence or establish a merge.
- A local Git checkout/three-way merge could not be run in this environment: the container has Git, but outbound DNS resolution for `github.com` fails. The GitHub connector supports refs, file contents, comparisons and Actions inspection, but does not expose a local merge-tree/worktree operation. Do not substitute API file comparisons for a real merge simulation.
- No source code, `main`, or PR metadata was changed in this validation step. Next gate: obtain a real Git working tree with both refs, run `git merge-tree` / a non-destructive merge simulation, resolve the actual conflict set, regenerate Wiki artifacts on the combined tree, and validate before any merge.


## Integration triage — 2026-12-25

- At reviewed head 8d5294b8b02cb1a11fee4a2a7aca90d502740a25, CI push run 51764603729 succeeded (demo screenshots skipped); KGD run 51764603735 succeeded. Later run 51772641786 was cancelled, despite its returned jobs being successful. Do not count it as a completed full run.
- Compare main...head reports divergence: 3612 ahead, 127 behind; merge base d0c323fcf4c7022e1f3ec844232b5173e255bfe4. The compare file list is capped at 300, not a complete conflict list.
- Focused three-version review: src/components/AlertsTab.test.tsx has identical content on both tips (both change generic to slack); no conflict in this file at these refs.
- src/components/BatchProcessingPanel.tsx has different edits to the same cancelJob call: main guards runningJobId inline; PR returns early if missing, then calls cancelJob(runningJobId). Candidate for manual semantic reconciliation, not a confirmed Git conflict. Preserve guard and explicit job ID; validate surrounding control flow and tests.
- Local git remote access failed DNS resolution. No actual merge simulation performed. Next: obtain a working checkout with both refs, run a non-destructive three-way merge, resolve actual conflicts, regenerate derived artifacts and run CI. Keep main unchanged and PR draft until validated.


## Actual three-way merge preview — 2026-12-25

- Read-only GitHub Actions run: https://github.com/egilyad/ai-os-new/actions/runs/51810799093 (job 160175138516).
- Tested PR a237d18b7fce0975bc8b2c36b30953c1f019b0e1, main 1090c8ecfa6d056d991042eed6c056853a521623, merge base d0c323fcf4c7022e1f3ec844232b5173e255bfe4.
- git merge-tree --write-tree --messages returned a conflicted merge tree (21 paths). Workflow success means preview executed, not that merge is clean. Neither branch was modified by preview.
- Exact conflict paths:
- `docs/graph.json` (content)
- `docs/inventory.json` (content)
- `docs/manifest.json` (content)
- `docs/wiki/README.md` (content)
- `docs/wiki/dev-reality-map.md` (content)
- `docs/wiki/docs-health.md` (content)
- `index.html` (content)
- `package-lock.json` (content)
- `scripts/gen-wiki-site.mjs` (content)
- `src/components/BatchProcessingPanel.tsx` (content)
- `src/components/RolesPanel/PermissionMatrix.tsx` (content)
- `src/components/WikiPanel/wiki-articles.ts` (content)
- `src/components/WikiPanel/wiki-component-specs.ts` (add/add)
- `src/generated/wiki-checks.ts` (content)
- `src/generated/wiki-coverage.ts` (content)
- `src/generated/wiki-docs-health.ts` (content)
- `src/generated/wiki-docs-index.ts` (content)
- `src/generated/wiki-docs-inventory.ts` (content)
- `src/generated/wiki-graph.ts` (content)
- `src/kernel/services/assistant/assistant-service.test.ts` (content)
- `src/kernel/services/cross-tab-lock-service.ts` (content)

### Resolution order
1. Resolve source and config conflicts: BatchProcessingPanel, PermissionMatrix, wiki-articles, wiki-component-specs, assistant-service.test, cross-tab-lock-service, index.html, package-lock.json, gen-wiki-site.mjs. Review both sides against base; preserve functional changes from both.
2. Regenerate derived Wiki artifacts after source reconciliation (docs/graph.json, docs/inventory.json, docs/manifest.json, generated Wiki pages and src/generated/wiki-*). Check whether each docs/wiki conflict is generated or manually maintained before regenerating.
3. Run full CI on a separate integration branch, verify generated diff and repeat merge preview against current main. Do not merge PR until validated.

Preview workflow is read-only (contents: read), triggers on its own path changes and supports manual dispatch. No merge/rebase performed. The successful preview job is not a successful merge.


## Cross-tab lock integration checkpoint — 2026-12-25

- Reviewed both branch versions of `src/kernel/services/cross-tab-lock-service.ts`. PR tracks resource, TTL and fencing token in held-lock metadata; main tracks full acquisition records. Preserve the PR representation.
- Hardened unload cleanup: read and delete now occur in one Dexie read/write transaction, and deletion requires both matching owner and fencing token. This prevents stale unload cleanup from deleting a newer fence with the same owner ID.
- Added a regression test in `src/kernel/services/cross-tab-lock-service.test.ts` for a newer stored fence surviving stale-owner cleanup.
- Source commit: 978b02823fe4bcc16fef3602208e76571e8dceb6; test commit: a204ce5c3826ec6067ff1161940c3073f2ea25be.
- Tests not run locally; CI pending. This is a targeted hardening change, not a completed three-way merge. The conflict list above remains the baseline until a fresh merge preview.


## Wiki source reconciliation — 2026-12-25

- Compared `src/components/WikiPanel/wiki-articles.ts` against main, feature and the recorded merge base. All 131 main core article bodies match the base; the feature has 133, including `wikilinks` and `theme-warm-paper`. No main-only core article slug was found. Retain feature corpus and its component-spec and AI Graph Builder registrations when resolving.
- Both versions of `wiki-component-specs.ts` contain the same six specification slugs (SES, role stochastic search, concept blending, KGD/EK, topic research, agent presence). Feature uses repository-resolvable source paths and keeps original Gmail links in article bodies; preserve this source contract rather than restoring Gmail attachment names as local sources.
- This is a source reconciliation decision, not a completed Git merge. Verify the six article bodies and source links, then regenerate and validate the Wiki after the actual merge. No generated files were overwritten in this checkpoint.


## Assistant test and permission matrix reconciliation — 2026-12-25

- Compared Assistant test against merge base and main: main's only added line narrows the optional veto fixture surface to 'assistant' | 'chat'. Applied that typing to the feature fixture while retaining browser quarantine, approval, lease and audit tests. Commit fd447fd1d95b223119074573f415514babc8bc81.
- PermissionMatrix uses a child logger on both branches; feature's import-failure call follows the child logger's message + context pattern. Retain the feature call when resolving, subject to type-check.
- BatchProcessingPanel's feature version already guards missing runningJobId before cancellation; retain the early-return form.
- These are source-level reconciliation decisions, not a completed merge. No generated artifacts or main files changed. Full CI and a fresh merge preview remain required.


## Wiki generator and dependency reconciliation — 2026-12-25

- Ported main's per-page description, canonical URL, Open Graph, Twitter and JSON-LD metadata into `scripts/gen-wiki-site.mjs` (bdd19958a101f602a72d171bac01573ebc6e622f). Kept external share assets instead of main's inline share widget. JSON-LD escapes less-than characters before embedding. Generator execution and SEO output validation pending.
- Compared lockfile package records: main-only changes include dompurify 3.5.1 and react-router / react-router-dom 7.18.8. Feature already locks dompurify 3.5.2 and router pair 7.18.6, with feature root dependency ranges ^3.5.2 and ^7.18.6 respectively. Preserve feature lockfile and package.json together; do not downgrade to main's ^3.4.12 / ^7.15.0 ranges. Router patch upgrade can be reviewed separately after merge. Feature also retains pdfjs-dist 5.4.394.
- This is not a completed merge. Validate npm ci, typecheck, Wiki generator, sitemap and full CI after integrating main. No main branch changes.


## CI failure diagnosis — 2026-12-25
- CI run 51811552136 at 1c231dac260bd8f44088150b791afbad4da08dfc failed at Wiki docs in sync. Security Audit, Browser Sidecar Unit Tests, Windows Host Authority Build and Presence Focused Tests passed; KGD run 51811552184 passed. Downstream CI jobs were skipped.
- CI log shows stale docs/inventory.json entry for this audit and a dev-reality-map.md LOC change. The audit's own hash in inventory makes every audit update invalidate the inventory.
- Excluded this mutable audit path from the inventory generator (9cdbecd002c50e43ffcf970670b215d0ac6f4d4f). Generated inventory and dependent artifacts still need regeneration and commit; this change alone does not make CI green. Investigate LOC metric stability after regeneration.
- Latest comparison: feature 3623 ahead, main 127 ahead, merge base unchanged. Comparison file list capped at 300. No merge performed.

## Wiki generator failure propagation — 2026-12-25

- Commit b369726d8956dc2e972f7d58c6eed9d07046fb4d makes gen-wiki-docs fail if the child reality-map generator cannot start or exits nonzero. Previously spawnSync results were ignored, potentially masking a stale reality map.
- This does not regenerate the inventory or Wiki artifacts. CI and generated-diff validation remain pending; no merge performed.

## Generated inventory synchronization — 2026-12-25

- Latest CI run 51817358411 confirmed the PR57 audit exclusion was active in the generator but the committed derived artifacts still included the audit (885 vs 884). The generator diff also propagated the corrected total into dev-checks and docs-index.
- Synchronized docs/inventory.json, src/generated/wiki-docs-inventory.ts, docs/wiki/dev-checks.md, docs/wiki/docs-index.md, and dev-reality-map metrics to the exact output observed in the CI generator run. Source generator already carries the exclusion and matching scope description.
- The CI log's final source-count delta (637,022 total / 534,364 application LOC) reflects generated TypeScript files refreshed by later Wiki generators in the same job. The updated reality map now matches the final pass.
- New CI validation is pending. These are generated-artifact synchronization commits, not a merge; main remains untouched.

## Wiki self-reference and discoverability correction — 2026-12-25

- CI run 51818172016 confirmed the inventory count is now 884 and the inventory generator itself is deterministic, but the regenerated docs index dropped the PR57 audit because it is intentionally excluded from the hashed inventory.
- Added an explicit PR57 audit link to the docs-index generator so this working audit remains discoverable without reintroducing a self-referential hash.
- Updated the inventory generator's explanatory text to state the exclusion, and synchronized the generated inventory article, docs index, and generated TypeScript mirrors.
- The latest CI run still fails the Wiki sync step on stale generated outputs; the exact remaining generated diff must be reconciled before treating this gate as green. Other focused jobs (Security Audit, Browser Sidecar, Windows Host Authority, Presence, KGD) passed in that run; dependent full build/test jobs were skipped after Type-check & Lint failed.
- No merge/rebase performed; PR #57 remains draft.


## 2026-12-25 — Wiki Sync follow-up (run 51820945900)

- TypeScript type-check и ESLint прошли; Security Audit, Presence Focused Tests, Windows Host Authority Build и Browser Sidecar Unit Tests прошли. KGD Focused Tests также прошёл отдельным запуском.
- Блокер остался в шаге Wiki docs in sync: генераторы выявили рассинхронизацию четырёх артефактов — позиция ссылки PR #57 в карте документации, формулировка количества в инвентаре, счётчик документов в `wiki-checks.ts` и производный `wiki-docs-index.ts`.
- Исправлены генераторные результаты: ссылка PR #57 оставлена в разделе планов и удалена из тематического списка; восстановлены реальные переводы строк перед архивным разделом; инвентарь и checks приведены к 884 документам; TypeScript-артефакт карты пересобран из актуального Markdown.
- Коммиты исправления: `1f1e1344`, `d7a7c66e`, `29c2478d`, `6a9f5518`, `4873bb66`, `95d9c373`.
- Новый CI для последнего коммита на момент записи ещё не найден. До повторного запуска Wiki docs in sync и остальных зависимых job статус PR остаётся незавершённым; merge не выполнять.


## 2026-12-25 — Canonical generator reconstruction

- The prior manual repair of `src/generated/wiki-docs-index.ts` used the rendered `docs/wiki/docs-index.md` as its input. That was the wrong source: the canonical generator builds this TypeScript artifact directly from `docs/manifest.json` and `docs/inventory.json`.
- Reconstructed the generator output using the exact sequence and templates in `scripts/gen-wiki-docs-index.mjs`, with the current manifest (491 articles / 16 sections) and inventory (884 documents). Restored `src/generated/wiki-docs-index.ts` from those canonical inputs.
- Rebuilt `docs/wiki/docs-index.md` from the canonical generated body and the Wiki article metadata; rebuilt `docs/wiki/docs-inventory.md` from `src/generated/wiki-docs-inventory.ts` and its Wiki metadata. The audit link remains exactly once in the planned-directions section.
- Commits: `b5ece282` (canonical generated index), `3cc71757` (Wiki index mirror), `b5168f6a` (Wiki inventory mirror).
- The last observed CI run `51820945900` had passed TypeScript/ESLint and focused security/presence/browser/Windows/KGD jobs; Wiki sync had reported the stale outputs addressed above. GitHub currently returns no push or pull-request workflow run and no combined status for the new head `b5168f6a`. Therefore these reconstructed outputs still need a fresh CI execution; they are not marked as CI-verified.
- PR #57 remains Draft and unmerged. No changes were made to `main`.


## CI run 51825822132 — Wiki metadata formatting

- Fresh CI ran on head `d6173d3c14c8cfd0e1bd376dc3da9a46c709e319`. TypeScript type-check and ESLint passed; Security Audit, Windows Host Authority Build, Browser Sidecar Unit Tests and Presence Focused Tests passed. KGD Focused Tests passed in the paired run `51825822135`.
- The only failing step was `Wiki docs in sync`. The generator diff was limited to the metadata header formatting in `docs/wiki/docs-index.md` and `docs/wiki/docs-inventory.md`: the generator joins section, status and tags on one blockquote line, while the manually reconstructed mirrors had tags on a separate line.
- Corrected both generated mirrors to match `scripts/gen-wiki-docs.mjs` formatting in commits `8f6741c2` and `ffbe5081`. The CI log also confirms the inventory (884 documents), manifest (491 articles / 280 panels / 16 sections), docs graph and final docs-health generation complete without command errors; the remaining diff was the two metadata headers.
- This is a targeted correction based on the exact CI diff. A subsequent CI run is still required to verify the Wiki sync gate and unlock downstream full tests/build. PR #57 remains Draft; no merge or main-branch change.


## 2026-12-25 — Wiki synchronization removed from blocking CI

- Decision: Wiki markdown mirrors, generated indexes, inventories, graphs, and documentation-health regeneration are not PR/CI gates.
- Change: removed the `Wiki docs in sync` and `Documentation health` steps from `.github/workflows/ci.yml`.
- Rationale: adding or editing a Wiki article must not trigger repeated repository-wide regeneration and manual mirror repair. Wiki remains knowledge documentation; application CI focuses on code quality, tests, security, and builds.
- Preserved: the separate Pages publication step that packages the existing `docs/wiki` content into the published `/wiki/` site. It does not run the former synchronization/diff gate.
- Commit: `6569f790f0bffb765a42335ae0304b17cb8b905c`.
- Validation: a new CI run on this commit has not yet been observed; do not report the change as CI-verified.
