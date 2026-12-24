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