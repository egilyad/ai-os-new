# B6.12.4.3 — Browser Execution Architecture Integration Audit

Date: 2026-12-21  
Repository: `egilyad/ai-os-new`  
Target branch: `feat/component-registry-core`  
Scope: compare the B6.12.4.2.4.1 browser execution contracts with the implementation currently present on the target branch. This is an evidence-based integration audit, not an implementation-complete claim.

## Executive result

The branch contains meaningful building blocks, but the proposed execution trust boundary is not integrated end-to-end. The TypeScript contracts for grants, a gate, an authority, an approval-claim port and a facade exist. The session registry is implemented and registered. However, the current Assistant and legacy tool entrypoints still call the transport-level `BrowserUseService` directly; the grant/gate/facade path is not registered or injected. The Python envelope verifier exists as a module but is not imported or invoked by the Sidecar HTTP server.

**Conclusion: B6.12.4.2.4.1 is contract/design groundwork, not a functioning enforcement boundary. No browser mutation should be described as grant-gated yet.**

## Evidence matrix

| Area | Existing implementation | Integration status |
|---|---|---|
| Contracts | `src/kernel/contracts/browser-execution.ts` declares caller/session identity, request/binding, execution grant/envelope, grant store, gate, approval claim port, authority and facade. | Contract only; no concrete gate, grant store, authority or facade implementation found in the audited branch paths. |
| Browser session | `src/kernel/services/browser/browser-session-registry.ts` stores records and agent pointers in Dexie's existing `keyValue` table. Create/get and generation changes use IndexedDB transactions; stale generation writers are rejected. | Implemented and registered in Phase 70, but not injected into Assistant browser actions or BrowserUseService. |
| Phase 70 legacy tool | `src/kernel/service-registration/phase70-browser-use.ts` registers `browserUseService` and `browserSessionRegistry`. It also registers `browser.act`; its handler calls `svc.execute(task, ...)` directly. | Bypasses the proposed grant/gate/facade. This autonomous legacy entrypoint must be explicitly disabled or migrated before the trust boundary can be considered complete. |
| Assistant mutations | `src/kernel/service-registration/phase78-assistant.ts`: navigate calls `browserUse.act('goto', ...)`; click and fill call `clickSemantic` / `fillSemantic`. Snapshot and page read use read-only methods. | Mutations still call BrowserUseService directly; no BrowserExecutionFacade is resolved. |
| Assistant approval | `src/kernel/services/assistant/assistant-service.ts` calls `ToolApprovalService.request`, supplying action ID, assistant agent ID, and `approvalInput` projection. A returned `allow` permits the action. A durable audit-intent append is performed before browser mutation. | Useful existing HITL and audit controls, but the request path does not return a durable AGEMS approval request ID to the action runner and does not call `BrowserApprovalClaimPort.claimBound`. Approval projection and actual execution arguments are not cryptographically bound by the proposed grant flow. |
| AGEMS bound claim | `src/kernel/services/agems-approval-service.ts` implements `claimBound`: checks agent/tool/input digest, trusted resolver, expiry, and atomically changes APPROVED to CONSUMED. | Strong reusable primitive, but separate from the ToolApprovalService path currently used by Phase 78. An adapter and a single canonical approval lifecycle are still required. |
| Sidecar verifier | `docker/browser-use-sidecar/execution_envelope.py` implements signature, capability, argument digest, expiry, session-generation and one-use checks. | The audited `docker/browser-use-sidecar/server.py` contains no import or call to `ExecutionEnvelopeVerifier` / `verify_and_consume`. The verifier therefore does not currently guard the HTTP mutation endpoints. |
| Sidecar HTTP routes | `server.py` exposes `/execute`, `/act`, `/click` and `/fill`; middleware optionally checks the shared Sidecar token. Existing domain/SSRF and semantic-target guards remain valuable. | Shared-token authentication and route-level validation are not substitutes for a one-use, capability- and args-bound execution envelope. |
| Operation reconciliation | `BrowserUseService` assigns operation IDs to mutation requests and offers bounded read-only status inspection; AssistantService maintains a quarantine marker and blocks later mutations after uncertain outcomes. | Existing safety layer should be preserved and linked to the new `executionId`; do not replace it with a second retry/recovery mechanism. |
| Tool execution metadata | `ToolExecutionLink` in `src/kernel/services/tool-executor.ts` can carry run/task/agent/invocation/session IDs into policy and history records. | It is not yet a complete BrowserExecutionIdentity handoff into the Phase 78 action handler or Sidecar request. |

## Confirmed integration gaps

1. **No single mutation choke point.** Phase 70 and Phase 78 can dispatch mutations without the new gate.
2. **Approval lifecycle mismatch.** Assistant uses `ToolApprovalService`; the new claim port expects a bound AGEMS claim. The current Assistant approval API returns a verdict, not the consumed approval evidence required by the grant authority.
3. **No end-to-end identity propagation.** The session registry exists, but Phase 78 does not bind caller/run/task/invocation/session generation into a BrowserExecutionRequest.
4. **Verifier is not on the server path.** The Python envelope verifier is currently isolated from the Sidecar routes.
5. **No durable execution audit stream.** Current audit intent/completion and uncertainty records are useful, but there is no unified append-only event sequence for approval, grant issue, consume, dispatch, result, denial, expiry, revoke and reconciliation under one execution ID.
6. **Legacy autonomous task path remains.** `browser.act` still accepts a natural-language task and calls `BrowserUseService.execute` directly. It cannot be left as an alternate route around the new gate.

## Required target flow

```text
Assistant / agent caller
  -> resolve trusted caller + BrowserSessionIdentity
  -> canonicalize exact capability arguments
  -> existing permission + human approval lifecycle
  -> atomically claim bound approval evidence (when policy requires it)
  -> BrowserGrantAuthority issues one-use signed envelope
  -> BrowserExecutionFacade is the only mutation entrypoint
  -> Sidecar verifies signature + capability + exact args + expiry
     + session generation + replay protection before dispatch
  -> BrowserUseService performs transport only
  -> result / uncertain operation is linked to executionId
  -> BrowserExecutionAudit appends outcome and reconciliation events
```

Read-only methods may use the same identity and audit correlation, but must not be forced through a human-approval policy intended for mutations.

## Implementation order

### B6.12.4.4 — Canonical approval evidence adapter
- Reconcile `ToolApprovalService` and `AgemsApprovalService` without creating a second approval system.
- Ensure the action runner receives a durable approval reference and the exact canonical approved-input digest.
- Use `claimBound` (or a narrowly scoped adapter over the same persisted approval lifecycle) exactly once before issuing a human-approved grant.
- Prove that changing any argument, agent, tool/capability or session identity invalidates the claim.

### B6.12.4.5 — Browser grant authority and durable store
- Implement the authority and grant store behind Kernel ports.
- Bind capability, canonical args digest, agent/run/task/invocation, session ID and generation, issue/expiry times and authorization.
- Atomically consume one-use grants; reject stale, revoked, expired, mismatched and replayed grants.
- Keep signing material and replay state outside browser UI code.

### B6.12.4.6 — Facade integration and bypass closure
- Register the authority, gate and facade through the existing DI/lifecycle pattern.
- Inject the facade into Phase 78; migrate navigate/click/fill mutation dispatch to it.
- Disable or migrate the Phase 70 `browser.act` autonomous entrypoint so no mutation path bypasses the facade.
- Keep read-only snapshot/read/inspect paths available with explicit capability policy.

### B6.12.4.7 — Sidecar enforcement and audit correlation
- Wire envelope verification into every mutation endpoint before browser dispatch.
- Ensure replay protection survives the required failure/restart model; the current in-memory verifier map alone is not durable.
- Correlate Sidecar operation ID and the unified `executionId` without logging page text, secrets, form values or full sensitive URLs.
- Preserve existing operation quarantine and read-only recovery semantics.

## Required tests before claiming enforcement

- Approval ID / agent / tool / canonical-input digest mismatch is rejected.
- A human-approved request is atomically claimable once; concurrent claims produce one winner.
- A grant is bound to exact args, caller identity, session ID and generation.
- Two concurrent consumes of one grant produce exactly one success.
- Expired, revoked, stale-generation, invalid-signature and replayed envelopes are rejected before dispatch.
- Every Sidecar mutation route rejects a missing or mismatched envelope even when the shared Sidecar token is valid.
- Phase 70 legacy `browser.act` cannot dispatch around the facade.
- Phase 78 navigate/click/fill all traverse the same facade and preserve the existing audit/quarantine behavior.
- Unknown transport outcome remains quarantined; no automatic replay is introduced.
- Audit events are append-only/idempotent and correlate approval → grant → dispatch → operation result/reconciliation by `executionId`.
- No audit record contains page text, form values, credentials, tokens or unnecessary URL query/fragment data.

## Non-goals and constraints retained

- Do not create a parallel approval subsystem.
- Do not enable `/execute` through the general MCP Gateway.
- Do not add PostgreSQL, Redis or new server infrastructure.
- Preserve the existing Kernel → Services → Panels architecture, EventBus, DI, Dexie/IndexedDB, Assistant, ToolApprovalService, BrowserUseService and Playwright Sidecar.
- Keep Gemini-first behavior and existing SSRF, domain allowlist, semantic target validation, mutation serialization, quarantine and reconciliation safeguards.
- This audit makes no claim that tests or CI were run; the GitHub file reads establish source-level findings only.

## B6.12.4.6 follow-up — Assistant identity isolation

A narrow mitigation was added in `src/kernel/services/tools/tool-exposure-service.ts`:

- When the resolved caller identity is the reserved `assistant` agent, `browser.act` and `computer.use` are hard-denied by the unified tool exposure layer.
- The hard deny is applied after profile/allow-list resolution and therefore wins even if a persisted agent selection explicitly lists either legacy tool.
- Other agents retain the existing opt-in behavior: the legacy tools remain available only when explicitly included in that agent's tool selection.
- Regression tests cover both sides: the Assistant cannot list or invoke either legacy tool even with an explicit allow-list; a different agent can still opt in.

This closes the **Assistant identity exposure** route through `ToolExposureService`; it does not disable the legacy tools globally and does not claim that their own execution contracts have been migrated to the Phase 78 browser mutation lane. The Assistant's supported browser surface remains the dedicated Phase 78 `assistant.browser.*` actions. The grant/facade/Sidecar envelope integration described above remains unfinished.

Validation status for this follow-up: tests are authored but not yet executed. GitHub Actions returned no workflow run for the two follow-up commits at the time of this note.

## B6.12.4.4 — Canonical approval adapter: implementation boundary

A closer source inspection confirms that the existing approval systems cannot yet be connected by a thin adapter:

- `ToolApprovalService.request()` creates an in-memory request with a string ID and returns only `'allow' | 'deny'`. Its `resolve()` is synchronous and settles the waiting promise immediately.
- `AgemsApprovalService.claimBound()` requires a persisted numeric `approvalRequestId`, exact `agentId`, exact `toolName`, and SHA-256 digest of the persisted canonical `toolInput`; it atomically consumes only a human `APPROVED` request and rejects `AUTO_APPROVED`.
- Phase 78 Assistant calls only `ToolApprovalService.request()`. The returned decision carries no AGEMS request ID or digest, so Phase 78 cannot currently call `claimBound()` safely.
- The existing AGEMS `claimBound` tests already cover exact binding, digest mismatch, expiry, AUTO_APPROVED rejection and concurrent one-winner consumption. These are useful primitives, not evidence that the Assistant uses them.

### Required integration shape

1. Keep the existing Assistant approval UI/event channel; do not create a second dialog or approval panel.
2. Add a durable approval-request path behind the existing ToolApproval request lifecycle for browser mutations. The UI's existing resolve action must persist the human decision before the waiting Assistant action can continue.
3. Return trusted approval evidence to the Assistant execution path: numeric AGEMS request ID plus the digest of the exact canonical approved projection. Do not accept either value from model/tool arguments or UI payloads.
4. Immediately before issuing a browser grant, call `claimBound()` once with the reserved Assistant agent ID, exact Assistant action ID, and trusted digest. A failed claim must stop before Sidecar dispatch.
5. Preserve the existing fail-closed behavior on timeout, cancellation, missing UI, persistence failure and duplicate resolution.

### Sensitive browser fill payload

The current ephemeral approval prompt displays the proposed field value, while the durable AGEMS record would persist `toolInput`. The integration must not blindly copy the current `assistant.browser.fill` approval projection into persistent storage: it contains `valueJson`. Prefer a durable projection containing a one-way digest of the exact value and non-sensitive field identity, while keeping the human-readable value in the existing ephemeral approval prompt only. Tests must prove that changing the actual fill value invalidates the binding without persisting the raw value.

### Explicit non-goals

- Do not retrofit a fabricated numeric ID onto the in-memory `approval-*` string.
- Do not substitute the weaker `AgemsApprovalService.claim()` for `claimBound()`.
- Do not let an `allow` decision alone authorize a Sidecar grant.
- Do not change unrelated tool approval flows until their compatibility is proven.

Status: source-level contract and lifecycle audit complete for this seam; implementation is not yet present and no tests are claimed as run.

## B6.12.4.7 — Assistant browser durable approval claim wired

Implemented on the existing Phase 78 Assistant path:

- `AssistantAction` now supports an optional asynchronous `approvalBindingInput` projection. It is separate from `approvalInput`, which remains the human-readable, ephemeral approval dialog projection.
- The three canonical browser mutation actions (navigate, click, fill) now provide complete binding projections. URL and link destinations are represented by SHA-256 digests; field contents are represented by SHA-256 only. The fill binding also includes snapshot ID, semantic ref, role, field, origin and input kind.
- After the existing ToolApproval UI returns `allow`, `AssistantService` creates an AGEMS request for the reserved Assistant identity and exact action ID, records a generic description (never the approval prompt, which may contain field text), resolves it as approved, then calls `claimBound()` with the digest of the complete binding projection.
- The browser action is not dispatched unless the durable request is created, resolved, and atomically claimed. Missing authority, malformed IDs, persistence errors, digest mismatch, identity mismatch, expiry, replay, or claim failure all stop execution.
- The existing approval dialog is unchanged; no second dialog, panel, or browser subsystem was added.
- Regression coverage was added for the ordering (human UI decision → durable pending record → durable human approval → one-use claim → audit intent → action), fail-closed behavior when the authority is missing, and the absence of plaintext field values/URL query secrets from durable binding records.

Important boundary: the durable AGEMS request is created only after the existing ephemeral UI returns `allow`. A crash before the durable record/claim completes therefore results in no browser dispatch. The UI remains the human decision point; AGEMS is the durable, identity-bound, one-use execution proof. The resolver marker `ui:direct:assistant-approval` deliberately uses the existing `ui:direct:` convention so Phase 69's `ApprovalExecutionBridge` will not invoke ToolRunner a second time. It identifies the direct Assistant approval path, not an individual account identity.

Validation status: implementation and regression tests are committed; tests have not yet been executed in this environment. Do not treat them as passed until the matching GitHub Actions run completes.


## B6.12.4.5 — Sidecar verifier integration: trust-boundary re-audit (2026-12-22)

This checkpoint re-opened the exact verifier, its tests, the Sidecar routes, the BrowserUse transport, the Assistant approval path, and the existing Node browser-approval journal. It deliberately does **not** wire a client-supplied envelope into the Sidecar: the required trusted issuer is still missing.

### Confirmed current state

- `docker/browser-use-sidecar/execution_envelope.py` implements HMAC-SHA256 proof verification, exact capability and canonical payload digest checks, issued/expiry bounds (maximum 60 seconds), session-generation fencing, and one-use grant IDs.
- `ExecutionEnvelopeVerifier` currently keeps consumed grant IDs and session generations in process memory. Its replay protection therefore does not survive a Sidecar restart; this is not yet a durable replay authority.
- `docker/browser-use-sidecar/server.py` does not import or invoke the verifier. `/act`, `/click`, and `/fill` currently require an operation ID, but an operation ID is only a reconciliation key and is not an authorization grant.
- The legacy autonomous `/execute` endpoint is disabled by default and requires the explicit `BROWSER_USE_LEGACY_EXECUTE_ENABLED=1` opt-in. It must remain disabled.
- `BrowserUseService` is renderer-side TypeScript. Its current configuration reads Sidecar URL/token from Vite/local storage and its mutation methods send operation IDs; no trusted local signing authority is injected into it. A signing key placed in this service, Vite variables, local storage, or Dexie would be exposed to the renderer and is prohibited.
- The existing `server/browser-approval-store.mjs` is a useful server-owned durable journal with exact binding, expiry, authenticated resolver principal validation, and one-use `claimBound`. However, its own module documentation explicitly says it has no HTTP routes and does not authenticate callers. No server adapter was found that supplies a trusted resolver principal or connects this journal to the Assistant's AGEMS claim.
- The Assistant's AGEMS claim currently runs in the Kernel/renderer approval path. A result returned to renderer code is not, by itself, a proof that a separate Sidecar or local server can independently trust. Passing a claimed flag, approval ID, or digest from renderer to a new `/grant` endpoint would simply move the trust assumption and would not establish the requested boundary.

### Security decision — do not fake the authority

Do not:
- add a Sidecar `/grant` endpoint that accepts a renderer assertion that AGEMS was claimed;
- ship the HMAC key through `VITE_*`, frontend configuration, local storage, IndexedDB/Dexie, or browser code;
- treat `BROWSER_USE_TOKEN` or `X-Browser-Operation-Id` as proof of human approval;
- claim that the in-memory replay map is durable across restarts;
- enable `/execute` as a workaround.

The verifier is a valid protocol primitive, but connecting it before a trustworthy issuer exists would create a security-shaped bypass rather than enforcement.

### Required architecture decision before implementation

A privileged local authority must own both the grant-signing key and the source of approval truth. Select and implement one real process boundary:

1. **Preferred local-host boundary:** a trusted desktop/main-process or local host service owns the signing key, validates a server/host-owned one-use approval record, issues the envelope, and exposes only narrow capability-specific issue/consume operations to the renderer. The renderer never receives the key. The authority must derive caller/session identity from its trusted host context, not from request JSON.
2. **Server-owned approval boundary:** move the browser mutation approval record and resolver decision into the existing Node server-owned journal, add an authenticated resolver adapter that supplies `resolverPrincipal` internally, and make that same authority atomically claim the exact binding and sign the one-use envelope. The current renderer-only AGEMS claim cannot be treated as server-verifiable evidence without an explicit migration/bridge.

Whichever boundary is selected, the Sidecar must independently verify the signed envelope before dispatch and bind it to the exact route capability, canonical route payload, operation ID, browser session ID/generation, caller identity and expiry. Replay state must be durable or the system must fail closed after restart until a safe recovery/fencing procedure advances the session generation. Every mutation route, including raw `/act`, must have a narrow action-to-capability mapping; `computer.use` cannot inherit a broad grant for arbitrary actions.

### Next implementation sequence

1. Choose the actual trusted host boundary and establish how it authenticates the resolver and obtains the one-use approval claim.
2. Implement a small authority port/adapter in that process; add contract tests proving that renderer-supplied approval claims cannot issue grants.
3. Make the envelope include and cryptographically bind the Sidecar operation ID (the current Python verifier's envelope schema does not yet contain that field).
4. Add durable one-use replay storage and restart/session-fencing tests; do not rely on the verifier's current process-local dictionaries.
5. Propagate the envelope from the existing Assistant mutation facade through BrowserUseService as a request header, without exposing signing material.
6. Wire capability-specific verification into `/click`, `/fill`, and the explicitly allowed `/act` action subset before any browser state is touched. Keep `/execute` disabled.
7. Test that missing, malformed, substituted, expired, replayed, wrong-session, wrong-operation-ID, and wrong-capability envelopes are rejected before dispatch, even when the ordinary Sidecar bearer token is valid.

Validation: source-level inspection only. No local tests or GitHub Actions run was available during this checkpoint. This is an architecture boundary decision, not an implementation-complete claim.


## B6.12.4.5.1 — Existing Node process boundary audit (2026-12-22)

### Processes found in the repository

| Process | Existing role | Why it is not yet a trusted grant authority |
|---|---|---|
| Vite / React UI | Browser-rendered application; `npm run dev` starts Vite. | Renderer is untrusted for signing-key custody. |
| `server/sync-server.mjs` | Node HTTP + WebSocket Company Gateway, started by `npm run sync-server` / `npm run dev:shared`. | Its primary authentication is a shared `SYNC_SECRET` bearer, accepted by browser clients. That authenticates possession of a shared token, not a distinct human approval decision. CORS/Origin checks are browser request controls, not resolver authentication. |
| `server/browser-sidecar.mjs` | Optional Node + Playwright browser process, bound to loopback by default. | Optional `BROWSER_SIDECAR_TOKEN` is another shared bearer; the implementation explicitly permits requests with no Origin from local tooling. It has no authenticated human-resolver principal or AGEMS claim adapter. |
| `docker/browser-use-sidecar/server.py` | FastAPI + Playwright sidecar, optionally token-protected. | Same distinction: ordinary Sidecar token is transport authentication, not an approval authority. |
| `server/run-dev.mjs` | Starts sync server and Vite as child processes. | It is a development supervisor, not an authenticated desktop host or privilege broker. |
| Electron/Tauri main process | No app-owned Electron/Tauri main/preload entrypoint or corresponding dependency was found in the inspected root package manifest and process launch scripts. | There is no existing desktop IPC trust boundary to reuse in this repository today. |

### Decision

Do **not** attach the HMAC signer to `sync-server.mjs` or either browser sidecar yet. Doing so would put grant issuance behind a shared bearer credential that the renderer already needs, and would let a caller with that credential request grants without proving the exact human approval lifecycle. A strict Origin allowlist does not repair that issue: non-browser local clients can omit Origin, and Origin is not a cryptographic user identity.

The existing `server/browser-approval-store.mjs` remains useful as a durable journal primitive, but its `decide()` contract intentionally requires a trusted resolver principal supplied internally by a server adapter. No such adapter or host-authenticated resolver was found. The current Assistant's ToolApproval/AGEMS path lives in the renderer, so it cannot simply be relabelled as a server-authenticated resolver.

### Safe implementation boundary

The repository currently has no demonstrated privileged host process. Therefore the next code change must **not** add a permissive `/grant` endpoint. First introduce a real host-owned authority boundary (for example, a narrowly scoped local broker launched and supervised by a trusted desktop host with authenticated IPC, or an equivalent OS-protected local service). Its resolver principal must originate outside renderer-controlled JSON and its key must never be returned to the renderer.

Until that host boundary exists:
- keep all browser mutation grants unavailable;
- keep `/execute` disabled by default;
- keep the current Phase 78 approval, audit intent, operation ID and quarantine safeguards;
- do not claim Sidecar envelope enforcement is active;
- do not enable mutation dispatch merely because a renderer-side AGEMS claim succeeded.

This is a deliberate fail-closed architecture finding, not a stalled implementation. It prevents a false security boundary from being introduced into the existing product.

### Next concrete work item

Define and test the host-authority protocol independently of browser dispatch: authenticated host channel, resolver principal provenance, approval claim input/output, canonical capability payload, operation ID binding, durable nonce consumption, session-generation fencing, and failure/restart behavior. Only after those invariants are executable in a host-owned process should the Sidecar verifier be wired to accept envelopes.


## B6.12.4.5.2 — Bind signed envelopes to operation IDs (2026-12-22)

A protocol-level hardening step is now implemented, without pretending that the missing trusted issuer has been solved.

### Changes

- Added mandatory `operationId` to the signed Python envelope schema. It must be a 32-character lowercase hex identifier, matching the Sidecar's UUID-hex operation ID convention.
- `ExecutionEnvelopeVerifier.verify_and_consume()` now requires the endpoint's independently obtained `expected_operation_id` and compares it in constant time with the signed envelope value before consuming the grant.
- The verified result includes the operation ID.
- Added `operationId` to the TypeScript `BrowserExecutionEnvelope` contract.
- Updated the envelope unit tests to exercise operation-ID substitution rejection and assert the verified operation identity.

### Important remaining boundary

This change is **not yet connected to** `/act`, `/click`, or `/fill`; those routes still do not call the verifier. It does not add durable replay storage, a grant issuer, or a resolver authentication mechanism. All envelope producers/fixtures must be updated to the new mandatory field before any future integration. Missing or mismatched operation IDs must fail closed.

### Validation

Source changes and test cases are committed. Tests have not been run in this environment, so no pass claim is made. The next step is to add verifier tests for mandatory operation IDs and then implement durable replay/session fencing before wiring the verifier into the mutation routes.


## B6.12.4.5.3 — Durable Sidecar replay journal (2026-12-22)

### Implemented

- Replaced the verifier's process-local `_consumed` and `_session_generations` dictionaries with a SQLite replay journal.
- Grant consumption and session-generation fencing now run in one `BEGIN IMMEDIATE` transaction. The primary key on `grant_id` makes one-use consumption atomic across verifier instances/processes sharing the same database.
- SQLite uses WAL mode, a 5-second busy timeout and `synchronous=FULL`. Expired replay rows are pruned inside the transaction; the 10,000-live-grant capacity limit remains.
- The verifier now fails closed if `BROWSER_EXECUTION_REPLAY_DB` is absent, the database cannot be opened, or a transaction fails. It no longer silently falls back to memory-only replay protection.
- Added tests for replay rejection after constructing a fresh verifier (simulated process restart), stale session generation after restart, missing database configuration, and unavailable database storage.
- Added a persistent `./data/browser-use-sidecar:/app/data` bind mount to the opt-in quickstart Sidecar service and set its replay database path to `/app/data/execution-replay.sqlite3`.

### Boundaries and operational notes

- This database is durable only while the configured path is backed by persistent storage. Do not place it on a container ephemeral layer or a temporary directory.
- SQLite is the single-host/single-volume replay journal; do not share this file over an unreliable network filesystem or use it as a multi-host consensus store.
- The verifier is still not imported or invoked by `server.py`; therefore no Sidecar route is currently enforcing the journal. The new storage path is infrastructure preparation, not an active mutation gate.
- No HMAC key was added to Compose or frontend configuration. The trusted grant issuer/host authority remains unimplemented; no renderer-supplied approval claim is trusted.
- `/execute` remains disabled by default. The operation ID remains a reconciliation identifier as well as a signed-envelope binding; it is not itself authorization.

### Validation

Tests were updated but have not been executed in this environment. GitHub Actions status must be checked independently; no successful CI result is claimed. Before wiring the verifier, run the Sidecar unit suite and test concurrent consumption against the same SQLite file, process restart, disk-full/read-only failure, and backup/restore behavior.


## B6.12.4.5.4 — Wire envelope module into the existing CI gate (2026-12-22)

- Repository audit found that `.github/workflows/ci.yml` already contains a dedicated `browser-sidecar-tests` job. A second branch-local workflow would have duplicated that gate and would not be a reliable substitute for the repository's default-branch workflow.
- Updated the existing CI job's Python compilation step to include `execution_envelope.py` alongside `server.py` and `ssrf_guard.py`. The same job runs `unittest discover -s tests -v`, including the durable replay and concurrency tests.
- Removed the redundant branch-local workflow file.
- The PR head was verified as `d2f25084373f53db184e3a801c6ce3cbbc722843`; PR #57 remains open, draft, and unmerged.
- GitHub returned no workflow runs or combined status for this head at audit time. CI execution is therefore still unverified; no pass is claimed.
