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
