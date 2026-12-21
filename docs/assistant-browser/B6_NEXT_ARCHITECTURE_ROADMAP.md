# Browser Operator — B6 closeout and next architecture

Date: 2026-12-21  
Working branch: `feat/component-registry-core`  
PR: [#57](https://github.com/egilyad/ai-os-new/pull/57)

## Purpose

Preserve the useful conclusions from the Gemini review without interrupting the current B6.12 safety/integration audit or duplicating existing implementation.

## Current decision

Finish **B6.12** first. Do not start a parallel browser rewrite, do not change `main`, and do not merge PR #57 as part of this work.

B6.12 must verify the actual code paths and contracts for:
- Assistant browser tool loop, action registry, approval, cancellation and audit.
- Every browser mutation path and Sidecar endpoint, including semantic snapshot/resolve/click/fill routes.
- Shared mutation serialization, distributed lock, fencing and quarantine/recovery.
- Operation ID uniqueness, duplicate handling, ledger capacity, process restart and no-replay behavior.
- Sidecar binding/auth/CORS/network boundaries within the existing design.
- Test scripts, CI coverage and exact validation commands. Tests must be described as authored, not passed, unless actually executed.

## Architecture roadmap after B6

### B7 — Browser Session & Live Takeover

Build on the existing BrowserUseService and Sidecar session rather than creating a second browser subsystem.

Candidate scope:
- Explicit browser session lifecycle and ownership.
- Live user takeover and return-to-agent control.
- Current URL/origin, active tab, pending approval and current operation state.
- Session persistence designed separately from credential persistence.
- Login/2FA/captcha handoff as a user-controlled interaction; no secret extraction or automatic bypass.
- Reconnect and crash semantics, with safe pause rather than blind continuation.

Important correction to the review: the current Sidecar already has a persistent local Edge process/profile path in `_ensure_agent_browser()`, using a dedicated temporary profile. This is not yet a full interactive user profile or live takeover.

### B8 — Shared Browser Gateway / MCP adapter

MCP should be an adapter to a single OS-owned Browser Gateway, not a second browser implementation and not a way around Assistant policy.

Required design questions:
- Client identity and scoped authorization.
- Session ownership and whether multiple clients may observe or control a session.
- One mutation queue and one approval/audit authority.
- Per-client session isolation and revocation.
- Stable typed contracts for snapshot/read/navigate/click/fill/inspect.
- Cancellation, timeout, disconnect and operation reconciliation.
- Local-only transport versus authenticated remote access.

The Sidecar already contains semantic browser routes; inspect the actual route inventory before proposing new gateway endpoints. Avoid duplicating `/snapshot`, `/resolve`, `/click`, or `/fill` behavior.

### B9 — Durable operation ledger

The current B6 ledger is intentionally process-local and bounded (256 entries), with no terminal-entry eviction or persistence. Full capacity fails closed; after restart, old operation IDs become unknown. Assistant quarantine remains active.

A durable ledger may use SQLite, but only after specifying:
- Atomic reservation of operation IDs and duplicate semantics.
- Durable transitions and crash windows.
- TTL/retention and safe cleanup.
- Distinction among `queued`, `running`, `completed`, `not_started`, `uncertain`, and `unknown`.
- Why a recorded `completed` status is not proof that the target website persisted the intended state.
- No automatic replay of a browser mutation after timeout, disconnect or restart.

## Controlled action expansion

Buttons, submit, Enter and cross-origin navigation must not be enabled by simply relaxing current guards. Treat each as a separate policy capability with:
- exact target and origin binding;
- fresh DOM evidence and stale-target rejection;
- explicit per-operation approval;
- action-specific risk classification;
- audit intent before dispatch;
- post-action verification where possible;
- no automatic retry on uncertain outcome.

High-impact actions (publishing, sending, deletion, payment, transfer, security/account changes, uploads) remain denied until separately designed and reviewed.

## Non-goals

- Do not create a separate Browser Agent identity or duplicate browser panel.
- Do not let MCP clients bypass Assistant approval, audit, quarantine or lock.
- Do not treat screenshots or Sidecar `completed` as proof of website state.
- Do not persist credentials, cookies or page contents in the operation ledger.
- Do not automatically clear quarantine or replay uncertain mutations.

## Review corrections to Gemini's summary

- The current implementation is more granular than a single `assistant.browser` tool; Phase 78 registers separate read/recovery and mutation actions.
- Semantic Sidecar endpoints already exist; inventory and audit them before adding a gateway layer.
- A dedicated Edge profile exists for the local CDP path, but there is no complete live takeover workflow yet.
- The operation ledger's 256-entry process-local limit is real and intentionally fail-closed; persistence is a future design decision, not a reason to weaken current behavior.

## Assistant boundary versus raw Sidecar surface

- Phase 78 exposes semantic snapshot/read and the individually approved Assistant mutations: `assistant.browser.navigate`, `assistant.browser.click`, and `assistant.browser.fill`. The Assistant mutation gate, durable intent audit, local lane, cross-tab lock/fence, and quarantine apply to these three action IDs.
- Phase 78 does not call `BrowserUseService.execute()`. The Sidecar `POST /execute` endpoint is a separate autonomous full-agent/fallback path and is not covered by the Assistant's per-action approval/quarantine pipeline or the B6.7 operation ledger. In full-agent mode, the domain allowlist is added to the model prompt, but no equivalent Playwright request-route enforcement is installed in `_run_agent`; initial task URLs are checked, while subsequent agent navigations are not proven constrained. Do not expose this endpoint through a future Shared Browser Gateway/MCP adapter until request-level SSRF/allowlist enforcement and an independent policy/audit contract exist.
- The raw `POST /act` endpoint accepts a broader computer-use action set than the Assistant currently exposes. Phase 78 uses it only for the approved `goto` navigation; it does not expose arbitrary click/type/key actions. The `goto` path now guards every request (including redirects and subresources) and rechecks the final URL. The persistent page also keeps a baseline SSRF guard active between operations, including delayed requests; semantic clicks now apply the per-request guard to subresources as well as main-frame navigation. A future gateway must expose typed semantic capabilities, not raw `/act`.
- `/click` and `/fill` are the semantic mutation endpoints with per-operation IDs; `/read`, `/snapshot`, and `/resolve` are read-only. `/operation/{id}` is read-only reconciliation. The in-memory operation ledger wraps `/act`, `/click`, and `/fill`, but not `/execute`.
- The optional Sidecar bearer token is enforced by FastAPI when configured. With no `BROWSER_USE_TOKEN`, the service relies on the local host port binding and Docker network isolation; do not expose it on a wider network in that mode.

## Additional cross-phase design constraints (Gemini review, verified against this branch)

### B6.12 — close the autonomous execution boundary

- Phase 78 registers no `assistant.browser.execute` action and its three mutations call `BrowserUseService.act`, `clickSemantic`, and `fillSemantic`; the recovery flow is separate. `BrowserUseService.execute()` nevertheless remains a public service method that posts to `/execute`, and the Sidecar route remains mounted. This confirms the boundary at the Phase 78 registry, but does not prove that no other module can call the service directly; complete the branch-wide call-site audit before declaring `/execute` unreachable.
- `/execute` has bearer authentication only when `BROWSER_USE_TOKEN` is configured; it has no per-operation `X-Browser-Operation-Id` ledger, Assistant approval, shared mutation lock, durable intent audit, or quarantine integration. The route performs initial task URL extraction/checks, but the full-agent path relies on prompt text for subsequent domain restrictions. Treat it as a separate privileged capability.
- Before B6 closes, either disable `/execute` by default for the Assistant deployment (feature flag / explicit opt-in) or give it a separately approved policy boundary with request-level SSRF/domain enforcement, exclusive browser-session ownership, operation identity/status reconciliation, and audit/quarantine. Do not assume the `/act` stepwise controls protect it.

### B6.12 source audit — additional legacy execution paths found

The branch-wide source audit found two additional browser execution paths beyond the Phase 78 semantic Assistant tools. The earlier statement that Phase 78 does not call `BrowserUseService.execute()` remains true, but it is not a complete inventory of browser mutations in the application.

| Entry point | Registration / execution path | Sidecar endpoint | Approval model | Phase 78 protections |
|---|---|---|---|---|
| `assistant.browser.navigate/click/fill` | `phase78-assistant.ts` → `AssistantService` action gate | `/act`, `/click`, `/fill` | Per-action `ToolApprovalService` approval | Yes: local mutation lane, Dexie cross-tab lock/fence, intent audit, quarantine/recovery; operation ledger for `/act`/`click`/`fill` |
| `browser.act` | `phase70-browser-use.ts` registers a ToolRunner tool → `BrowserUseService.execute()` | `/execute` (or company gateway run adapter `browser-use`) | Legacy ToolRunner governance/pipeline when gating applies to the agent; registration comment documents AgemsApproval/bridge, but this is task-level autonomous approval, not Phase 78 per-action approval | No: no Phase 78 browser mutation lane, lock, quarantine, recovery ticket, or operation ledger |
| `computer.use` | `phase71-computer-use-loop.ts` → `ComputerUseLoopService.runApproved()` → `SidecarComputerExecutor` | raw `/act` (or company gateway `computer-act`) | Fresh, task-bound AgemsApproval request; one approval authorizes a bounded multi-turn computer loop, and the request is claimed once | No: separate approval subsystem; no Phase 78 mutation lane/quarantine/operation ledger; no per-action Assistant approval |
| `BrowserHarnessService.act` | `BrowserHarnessService` → `ComputerService` (`src/kernel/services/rivals5/computer-service.ts`) | No live Sidecar endpoint: `ComputerService.act()` validates, then returns `handoff:` without an approved sandbox ticket or `queued` when a ticket is approved; it does not dispatch to Sidecar | Sandbox ticket check plus harness validation | Not a live browser mutation path in the current wiring; classify it as a stub/handoff path, not another active Sidecar route |

Important distinctions:
- `browser.act` is not necessarily an unapproved route: ToolRunner applies the permissions/approval pipeline only when `gatingApplies(agentId)` is true (the code explicitly preserves legacy ungated behavior for agents that never joined the permission system). Otherwise it falls back to the legacy governance check, which may be absent. Even when the pipeline applies, its task-level approval is not equivalent to the Phase 78 per-action gate and does not add the latter's lock, quarantine, recovery, or operation reconciliation.
- `computer.use` is also explicitly approval-gated and binds the approval to agent, tool, task, and optionally provider. One approved task can nevertheless drive multiple raw `/act` actions in a computer-use loop. Those individual actions do not pass through Phase 78's approval gate or mutation serialization.
- `POST /act` is wrapped by the Sidecar operation ledger only when called through the newer `BrowserUseService.act()` transport. `SidecarComputerExecutor` posts directly to `/act` without `X-Browser-Operation-Id`, so `computer.use` mutations do not get B6.7 operation reconciliation.
- `POST /execute` is called by `BrowserUseService.execute()` and is not wrapped by the Sidecar operation ledger. The `browser.act` tool can also select the company-gateway `browser-use` adapter path, so auditing only the direct Sidecar URL would miss that route.
- The Phase 70 tool registration and Phase 71 computer loop are active registrations in the branch; they are not merely dead service classes. The Phase 59 BrowserHarness registration does not expose a direct Sidecar call in its registration file, but its injected executor wiring still needs a concrete resolution trace.

B6.12 must therefore produce a policy decision for all four entry points, not only the Phase 78 action IDs. Until a single Browser Operator control plane exists, the legacy paths must either be explicitly disabled in the Assistant-facing deployment or documented and enforced as separate privileged capabilities with their own approval, session-ownership, audit, cancellation, and recovery contracts. Do not describe the entire application as protected by the Phase 78 mutation gate.

### B7 — Session & Takeover fencing

- Add a monotonically increasing session generation (epoch/fencing token) owned by the browser-session controller. Increment it whenever control changes between agent and user, a browser context/page is replaced, or the session is reset.
- Bind every semantic snapshot/ref, pending browser operation, and agent command to the generation that created it. At dispatch and again at the Sidecar boundary, reject stale generations; clear/dispose all outstanding semantic snapshots on generation change.
- On user takeover, stop accepting agent mutations, cancel in-flight work where possible, invalidate old refs immediately, and grant the user exclusive control. On return, capture a fresh read-only snapshot under a new generation; never resume old ElementHandles or automatically replay queued work.
- The existing snapshot TTL, page identity, URL, and DOM-element identity checks are useful but do not replace a generation fence: the page can return to the same URL and still represent a different user-controlled state.

### B8 — Shared Gateway: separate identity from session ownership

- Model two independent controls: (1) authenticated client identity with explicit scopes (read/snapshot, request navigation, request click/fill, takeover request, administrative control); and (2) an exclusive session lease for the active operation/turn, with queueing and cancellation semantics.
- A client scope is not ownership. A client permitted to request a click must still pass the common approval/audit/quarantine pipeline and acquire the session lease; a read-only client must never gain mutation rights by sharing the browser connection.
- MCP is a thin adapter over the Browser Operator capability contract. It must not call raw `/execute` or `/act` around the policy layer, and must preserve client identity, scopes, session generation, operation ID, approval provenance, and audit correlation.

### B9 — Preserve the four-state operation contract

- Keep `completed`, `not_started`, `uncertain`, and `unknown` as distinct externally meaningful states. `unknown` is not equivalent to `not_started`; a Sidecar restart or missing ledger record must never authorize retry.
- Define the state machine independently of storage before replacing the in-memory ledger with SQLite. Storage must preserve atomic operation-ID reservation, duplicate rejection, transition ordering, restart semantics, bounded retention/cleanup, and fail-closed behavior. Never persist credentials, cookies, page contents, or form values in the ledger.

## Validation commands (not yet executed)

- `npm run test:stable` — includes `assistant-service.test.ts`, `phase78-assistant.test.ts`, and `browser-use-service.test.ts`.
- `npm run test:coverage` — includes the same Phase 78 and BrowserUseService suites in its configured coverage scope.
- `npm run test:sidecar` — Python unittest discovery, including semantic references, SSRF guard, operation ledger, and bearer-token tests (currently 43 authored test methods).
- The three targeted suites currently contain 33 BrowserUseService + 15 Phase 78 integration + 43 Sidecar Python test methods = 91 authored test methods. None are reported as passing without an actual run.
- `docker compose -f docker-compose.quickstart.yml --profile browser build browser-use-sidecar` — validates the actual container build and dependency packaging.
- `docker compose -f docker-compose.quickstart.yml --profile browser up -d browser-use-sidecar` followed by `curl http://127.0.0.1:3100/health` — validates startup/health in the local quickstart environment. If `BROWSER_USE_TOKEN` is configured, also verify an unauthenticated protected request returns 401 and a matching bearer token succeeds.
## Validation honesty

The B6.11 test additions are authored but have not been executed in the recorded state. Do not report them as passing. A dedicated `.github/workflows/browser-sidecar-tests.yml` workflow exists on this feature branch, but the file is absent from `main`; therefore it cannot validate this PR through its `pull_request` trigger yet. No workflow run was returned for the current PR head. Once the workflow is present on the base branch, its path filters cover `docker/browser-use-sidecar/**` and the workflow file; it installs FastAPI, compiles `server.py` and `ssrf_guard.py`, and runs the Python unittest suite. `npm run test:sidecar` remains the documented local command and requires the Sidecar Python dependencies.

## B6.12 findings and fixes recorded during audit

- Fixed the container image dependency omission: `server.py` imports `ssrf_guard`, so the Dockerfile now copies `ssrf_guard.py` into `/app`. Added a Python regression test that asserts this COPY instruction remains present.
- Fixed `/act` `goto`: it now installs a request guard for redirects and subresources and validates the final page URL before reporting success. Added tests for private redirect/subresource blocking and final-URL revalidation.
- Fixed quickstart Compose defaults to `google` + `gemini-3.8-flash`, matching the current Sidecar's explicit Gemini/Google-only provider gate. Explicit unsupported providers still fail closed.
- Added optional constant-time bearer-token validation to the FastAPI Sidecar. `/health` remains available for liveness checks; all other routes require `Authorization: Bearer ...` when `BROWSER_USE_TOKEN` is configured. Quickstart Compose now passes that environment variable through. The token must match the Assistant's configured `browserUse.token`; when unset, the existing loopback/local-network deployment mode remains in effect. Added unit coverage for configured and unconfigured token behavior.
- Corrected the `server.py` security docstring: loopback is blocked by default and is allowed only when `BROWSER_USE_ALLOW_LOCALHOST=1`.
- The FastAPI Sidecar now validates an optional bearer token when `BROWSER_USE_TOKEN` is configured. The quickstart host port is bound to `127.0.0.1`, while the container listens on `0.0.0.0` inside the Compose network. Keep the shared token configured when the Sidecar is reachable by other local processes or containers; an unset token retains the prior network-isolation-only mode.
- The Sidecar workflow is present only on this branch and no run is available for the current PR head; Python tests remain authored, not CI-validated in this PR.

## External reference: Buddy Android (B7/B8 UX and execution-boundary patterns)

Repository reviewed: https://github.com/ghorbelhamdi/buddy-android (Apache-2.0; reviewed against `main` on 2026-12-21). Relevant implementation files:
- `app/src/main/java/app/buddy/assistant/TakeOver.java`
- `app/src/main/java/app/buddy/assistant/Guard.java`
- `app/src/main/java/app/buddy/assistant/Reviewer.java`
- `app/src/main/java/app/buddy/assistant/BrowserTools.java`
- `app/src/main/java/app/buddy/assistant/McpServer.java`

### Patterns to carry into SuperAgents OS

1. **Move the existing task; do not relaunch it.** Buddy moves the Android task between the agent's hidden display and the user's display, preserving the app/page instance. For Browser Operator, takeover must preserve the same browser context/page and its current state; a fresh page is not an equivalent handoff.
2. **Pause at the execution loop.** `TakeOver.hold()` blocks the next screen step while the user owns the app. On return, the agent is told to read the screen again; the optional user note is explicitly marked untrusted. Our implementation should express this as a session state transition plus cancellation/fencing, not a UI-only pause.
3. **Notice manual intervention.** Buddy polls displays and notices when the app task moves to the user's display. Browser Operator should treat manual interaction, page/context replacement, and ownership changes as generation changes that invalidate stale refs and queued work.
4. **Enforce risky actions outside the model.** `Guard` checks the actual Accessibility target; `BrowserTools` checks the actual semantic browser target, including risky labels/IDs and generic submit controls on checkout/payment pages. Sensitive password, OTP, and payment fields are blocked from agent typing. Adopt the execution-boundary principle, but do not rely on text heuristics as the sole policy.
5. **Bind approval to provenance.** Buddy's pending approval is scoped to caller chat and run token; `takeApproval` consumes a one-action grant and checks run identity, time window, send-vs-other-risk, and known message content. This supports our stricter binding of approval to authenticated client, agent run, session generation, exact capability/action, operation ID, and audit record.
6. **Treat observed content as untrusted.** Buddy's Reviewer prompt explicitly treats screen content and agent notes as untrusted; the MCP run token determines chat identity rather than a caller-supplied `?chat=` parameter. Preserve this separation in our context provenance and gateway identity model.

### Gaps / do not copy as-is

- Buddy's takeover state (`taken`, `unheard`, `BUSY`) is process-local in-memory state. Its run tokens have separate persistence, but that does not make takeover itself crash-durable. SuperAgents OS needs explicit recoverable session state and lease/fencing semantics.
- `hold()` polls every 400 ms and has an eight-minute wait bound. Use cancellation/event-driven waiting and bounded leases rather than copying the polling loop.
- Buddy's approval lifetime and risky-button detection are app-specific heuristics. Labels, IDs, and checkout URL patterns can miss deceptive or ambiguous controls; retain deny-by-default capabilities and human approval for high-impact actions.
- Buddy's per-run token and one-action approval are useful provenance patterns, not substitutes for separate client scopes, exclusive session ownership, Sidecar enforcement, durable operation state, or audit correlation.

### B7/B8 acceptance criteria inspired by Buddy

- Takeover preserves the exact live browser context/page and produces a visible ownership state.
- While user-owned, all agent mutations are blocked at dispatch and Sidecar boundaries; in-flight work is cancelled or marked uncertain, never silently resumed.
- Return requires a fresh snapshot under a new session generation; the user note is untrusted context, not an instruction override.
- Manual interaction triggers the same takeover/fencing path as an explicit takeover command.
- Every approval is bound to the authenticated principal, run, session generation, exact action/capability, and operation ID; it is one-use and cannot authorize a different action.
- Passwords, OTPs, payment credentials, and equivalent secrets are excluded from agent input APIs and logs; the user can complete those fields directly.
- Read-only MCP clients cannot mutate; mutation-capable clients still use the shared policy, approval, lease, audit, and recovery path.

