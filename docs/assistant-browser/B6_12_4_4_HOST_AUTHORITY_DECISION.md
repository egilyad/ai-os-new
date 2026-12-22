# B6.12.4.4 — Host Authority decision record

**Status:** Proposed architecture; implementation blocked on a trusted resolver surface.  
**Date:** 2026-12-22  
**Scope:** Browser mutation authorization from Assistant approval through the Playwright Sidecar.

## Decision summary

Do not turn the existing Sync Server, either Browser Sidecar, or the React renderer into the signing authority.

The repository currently has no app-owned Electron/Tauri main process or preload bridge. The root package is a Vite/React application with Node server scripts; Electron is not a declared dependency. The existing local Playwright Sidecar is a browser actuator, not a trusted host. Its optional shared bearer token and loopback/Origin checks do not establish a human resolver identity.

The preferred future shape is a small, separately launched local Host Authority. It must own the signing key, validate a one-use approval, and issue a short-lived signed execution envelope. It must not accept a renderer-provided `approved: true`, resolver ID, AGEMS request ID, or digest as proof of human approval.

## Current repository facts

1. `src/kernel/services/agems-approval-service.ts` stores approval requests in Dexie/IndexedDB. `claimBound()` atomically checks the stored agent, tool, canonical input digest, expiry, resolver field and consumes the request. This is valuable application-level approval bookkeeping, but the IndexedDB record and the caller's result live in the renderer trust domain. A compromised renderer can forge or alter the claim path; the Sidecar cannot independently authenticate it.
2. `server/browser-approval-store.mjs` is a server-owned durable JSON journal with exact binding and one-use `claimBound()`. Its `decide()` method requires an internal `resolverPrincipal` carrying authenticated subject, authentication context and timestamp. The module explicitly does not authenticate the caller and exposes no HTTP route. No trusted resolver adapter currently supplies that principal.
3. `server/sync-server.mjs` authenticates its clients with the shared `SYNC_SECRET` bearer. That proves possession of a shared client secret, not that a human approved a specific browser mutation.
4. `server/browser-sidecar.mjs` is a loopback Node/Playwright actuator. Its optional shared `BROWSER_SIDECAR_TOKEN` and Origin checks are not a human-approval mechanism.
5. `docker/browser-use-sidecar/server.py` is a FastAPI/Playwright actuator. The HMAC verifier and SQLite replay journal exist, but the verifier is not yet called by mutation routes and no trusted issuer is implemented.
6. Root `package.json` does not declare Electron or Tauri dependencies. There is no established native main/preload process to hold a signing key.

## Required trust flow

```text
Assistant / React renderer (untrusted request origin)
    |
    | exact action + canonical binding + operationId
    v
Local Host Authority (separate process; trusted boundary)
    |-- obtains an authenticated, explicit resolver decision
    |-- validates approval binding and expiry
    |-- atomically consumes the approval
    |-- signs one-use envelope; key never leaves this process
    v
Browser Sidecar (actuator, not issuer)
    |-- verifies signature, capability, digest, operationId,
    |   session generation and validity window
    |-- atomically consumes grant in durable SQLite
    v
One narrowly scoped browser mutation
```

The approval UI must be controlled by the Host Authority (or another independently trusted native surface). A renderer-owned button that merely sends `approved=true` is not sufficient. The trusted surface must display the action, target, and material arguments that are cryptographically bound into the grant.

## Host Authority requirements

- **Separate process:** not a module imported into the React bundle and not a route in the current shared-token Sync Server.
- **Local IPC:** Windows named pipe with an ACL scoped to the logged-in user, or an equivalent OS-protected local channel. Reject remote clients. IPC peer access alone is not human approval; it is only transport isolation.
- **Trusted resolver surface:** native confirmation controlled by the Host Authority. It must render the canonical action details itself, not trust display text supplied separately by the renderer. A user decision is captured directly by that surface.
- **Key custody:** signing key generated and retained by the host. On Windows, use DPAPI or the OS credential/key store through a reviewed native integration. Do not store it in `VITE_*`, browser storage, the repository, Docker Compose environment, or Sidecar configuration.
- **Approval binding:** bind agentId, runId, invocationId, sessionId, sessionGeneration, capability, canonical args digest, operationId, issuer identity, resolver identity, issuedAt, expiresAt and unique grantId.
- **One-use semantics:** approval claim and grant issuance must be one atomic host-owned operation, or use a recoverable state machine that cannot issue two grants from one approval. Sidecar replay consumption remains a separate final fence.
- **Fail closed:** no host, no native confirmation, stale authentication, mismatch, expired request, unavailable durable state, bad signature, replay, or uncertain result means no mutation.
- **Audit:** record approval request, resolver decision, grant issue, Sidecar verification/consumption and operation result without logging secrets or sensitive field values.

## Options considered

| Option | Assessment |
|---|---|
| Put HMAC key in React/Vite | Rejected: renderer compromise exposes the signing authority. |
| Put issuer in `sync-server.mjs` | Rejected for current architecture: shared bearer authentication does not prove human approval; no trusted resolver UI/principal adapter exists. |
| Put issuer in either Browser Sidecar | Rejected: the actuator would become its own authority and could not independently validate the human decision. |
| Reuse `browser-approval-store.mjs` | Reuse its binding/journal concepts, but not as a trust solution by itself. It needs a trusted host caller and authenticated resolver source. Its current JSON journal is single-process only. |
| Separate local Host Authority + native confirmation | Preferred direction. It creates an explicit host boundary without converting the React application or browser actuator into the signer. Requires a small native host component and a reviewed Windows key-storage/IPC implementation. |

## Integration with existing AGEMS

Keep AGEMS as the application-level approval request and policy/history surface. Do not pretend a renderer-side AGEMS claim is independently verifiable by the Sidecar.

A future Host Authority adapter may accept an opaque approval reference only if it can independently retrieve and verify the corresponding canonical request from a trusted host-owned source. If the only copy is renderer-owned IndexedDB, the host must create a host-owned approval record before presenting the native confirmation. The native decision must be attached to that record and consumed once.

This means the first secure vertical slice may bridge AGEMS into a host-owned mirror/journal rather than trying to make the Sidecar trust Dexie. The mirror is not a second user-facing approval system; it is the security ledger for the one mutation.

## Implementation gates

Do not wire `ExecutionEnvelopeVerifier` into `/act`, `/click`, or `/fill` until all gates are met:

1. Select and document the Windows host runtime and packaging/lifecycle model.
2. Prove named-pipe ACL behavior and reject remote/unexpected clients.
3. Implement and test the native confirmation surface, including exact action/argument rendering.
4. Implement key creation/storage and rotation using OS-protected storage; demonstrate that the key is absent from renderer and Sidecar environments.
5. Add host-owned durable approval state with atomic claim-and-issue semantics.
6. Add end-to-end negative tests: renderer-forged approval, changed arguments after display, replay, concurrent issue, stale session generation, host restart, Sidecar restart, expired grant and unavailable storage.
7. Only then wire signature verification into every mutating Sidecar route. Keep legacy `/execute` disabled by default.

## Immediate code follow-up

- The server approval journal already has a focused Node test file, but that file was not included in the `test:server` npm script. It has now been added to the script so the existing server CI test command will execute it.
- The existing repository CI Sidecar job now compiles `execution_envelope.py` as well as the server and SSRF modules, then discovers the Python unit tests.
- These CI changes are committed, but GitHub has not yet returned a run/status for the latest PR head. No test pass is claimed.

## Explicit non-goals

- No new Browser Agent, browser panel, or second browser automation framework.
- No trust in shared bearer tokens, CORS/Origin, operation IDs, renderer claims, localStorage or Dexie as proof of human approval.
- No production HMAC key in Compose or environment variables.
- No weakening of the legacy execution kill switch.
