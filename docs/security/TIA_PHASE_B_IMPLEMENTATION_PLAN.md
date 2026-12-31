# Trusted Execution Protocol v2 — Phase B implementation plan

Status: approved for implementation; branch `feat/tia-phase-b-trusted-identity-grant-authority`.
Base: Phase A merge commit `ac3c8d1c80faaff1efd5111606e6e8288710fae8`.

## Objective

Implement the trusted identity and grant-authority foundation for TIA v2. A grant must be issued only by a host-owned authority after it resolves the caller from trusted sources and validates the exact execution binding. Renderer-provided identity, approval flags, digests, or resolver labels are claims, never proof.

## Verified starting point

- Phase A provides RFC 8785 JCS + SHA-256 primitives and transport-neutral v2 contracts.
- `host/windows/HostAuthority/` already contains a Windows-only native prototype with a current-user named pipe, DPAPI-protected HMAC key, native approval prompt, SQLite ledger, and a v1 browser.navigate envelope issuer.
- The v1 prototype is not the TIA v2 authority: it has a different envelope schema and HMAC proof format, supports only browser.navigate, and the Python Sidecar verifier is not wired to mutation routes.
- The architecture decision rejects signing keys in React/Vite, IndexedDB, the Sync Server, or the browser Sidecar. The Host Authority must remain a separate process.

## Phase B scope

### B1 — Trusted identity resolution

- Define the host-authenticated principal and the provenance of every field in `TrustedCallerContext`.
- Derive the local subject from the Windows security principal (SID), not a renderer-supplied user ID.
- Define a stable local tenant boundary and host-owned device identity.
- Resolve actor, runtime, run, invocation, and session identities through explicit host-validated registrations/bindings. Reject missing, stale, substituted, or renderer-only identity claims.
- Preserve the distinction between the authenticated OS principal and the agent/runtime identity it is operating.

### B2 — Grant authority

- Implement the v2 grant signing representation exactly once, with domain separation and the Phase A JCS canonicalization rules.
- Keep the signing key inside the separate Host Authority process and protect it with OS-backed storage.
- Include the complete caller, capability, resource, operation, payload, audience, validity window, nonce, key ID, and protocol version in the signed binding.
- Use Ed25519 for independently verifiable v2 grants when the selected host/runtime crypto API is verified; HMAC-SHA256 remains compatibility-only for the existing local v1 prototype.
- Never reuse or silently reinterpret the v1 browser envelope as a v2 grant.

### B3 — Durable grant lifecycle

- Persist key metadata, grant issuance, expiry, revocation, and one-use state in host-owned durable storage.
- Make approval consumption and grant issuance atomic or use a crash-safe state machine that cannot issue twice.
- Fail closed on unavailable storage, key mismatch, identity mismatch, expiry, replay, stale session generation, and uncertain state.
- Add shared signing/canonicalization vectors and negative/concurrency/restart tests.

## Explicit non-goals for Phase B

- Do not wire the v2 authority into Browser, MCP, Plugin, Computer Use, or Sidecar mutation routes yet.
- Do not enable the legacy `/execute` endpoint.
- Do not move signing material into the renderer, Sync Server, Sidecar, localStorage, Dexie, Vite variables, or repository files.
- Do not create a second user-facing approval subsystem; preserve AGEMS and the existing native Host Authority confirmation boundary.
- Do not add PostgreSQL, Redis, or a new remote backend.
- Do not claim end-to-end execution enforcement until a later integration phase proves the complete path.

## Required verification before Phase B completion

- Caller identity fields are host-derived or host-validated; forged renderer fields are rejected.
- Actor/runtime/session substitutions and stale generations are rejected.
- Signature verification rejects altered grants, wrong audience, unknown key IDs, expired/not-yet-valid grants, and unsupported algorithms.
- Concurrent issuance/consumption has one winner.
- Key and grant state survive Host Authority restart; unavailable/corrupt state fails closed.
- The v2 signer and verifier consume the same Phase A JCS golden vectors.
- Existing v1 Host Authority and Browser Sidecar behavior remains unchanged.
- Windows Host Authority build/self-tests and repository CI pass.

## Current implementation checkpoint

- Added `TrustedIdentityResolver` in the Windows Host Authority. It accepts a Windows `SecurityIdentifier` obtained from an authenticated OS principal, derives opaque subject/tenant/device identifiers with domain-separated HMAC-SHA256, and binds actor/runtime/run/invocation/session values from a host session registration.
- The resolver rejects malformed identifiers, non-positive session generations, expired registrations, and registrations longer than ten minutes. Its derivation key is cleared on disposal.
- HostSecurityStore now creates a dedicated 256-bit DPAPI CurrentUser-protected identity derivation key (`identity-key-v2.dpapi`) with purpose-specific entropy, separate from the legacy v1 grant-signing key. The identity key survives restart independently; self-tests assert the keys differ and that the derived subject ID remains stable across Host Authority restart.
- Added Windows Host Authority self-tests for stable derivation, per-user separation, registration expiry, malformed SID, unsafe runtime ID, and stale generation.
- Added `HostSessionRegistry`, a process-local host-owned registration store keyed by the opaque subject ID and session ID. It rejects cross-principal lookup, stale generations, duplicate registration and revoked sessions; runtime/actor/run/invocation values are returned only from the host registration.
- Added self-tests for session registration, per-principal isolation, generation mismatch, duplicate registration and revocation.
- Updated the named-pipe connection handler to capture the client SID inside `NamedPipeServerStream.RunAsClient` and reject a client whose authenticated SID differs from the Host Authority process SID. The v1 request payload schema and signed envelope remain unchanged.
- Added self-tests for same-principal acceptance and cross-principal rejection. Rejected impersonation/authorization attempts are caught at the connection boundary so a hostile local client cannot terminate the Host Authority listener.
- Remaining B1 integration: provide a trusted runtime adapter that populates the process-local registry and resolve the incoming session selector against that registration before any v2 issuance. The legacy v1 approval path remains a compatibility path and is not yet converted into TIA v2.

The existing Windows Host Authority is a useful host boundary and persistence baseline, but its current HMAC v1 issuer does not satisfy the v2 grant contract. Phase B must extend it additively and preserve the v1 path until a separately approved migration phase.

## B1 runtime-attestation boundary review (2026-12-31)

A repository review compared the Phase B prototype with the existing Windows Host Authority protocol baseline and the browser execution integration audit.

### Verified facts

- The Host Authority protocol design says the process is expected to be started by a local SuperAgents OS development/runtime launcher, but the reviewed repository paths do not provide a launcher/supervisor that starts an agent runtime and owns its process lifetime.
- The existing Node Sync Server is documented as an untrusted relay only. Its bearer secret, Origin checks, and renderer session are not a trusted runtime identity source.
- The browser execution audit explicitly records that the current Assistant/AGEMS approval path is in the renderer and that no authenticated host resolver principal or complete host bridge exists.
- Windows named-pipe impersonation proves the connecting Windows SID. PipeOptions.CurrentUserOnly and the SID comparison do not distinguish a trusted SuperAgents runtime from an arbitrary process running as the same Windows user.
- HostSessionRegistry is currently a process-local data structure. Its Register method is not connected to a process supervisor or runtime attestation mechanism. Its presence must not be described as proof that a runtime was authenticated.

### Decision — fail closed

Do not add an IPC session.register or /grant endpoint that accepts agentId, runtimeId, runId, invocationId, PID, executable path, or similar claims from a renderer/relay. Such an endpoint would only convert untrusted claims into host-stored claims.

A real registration authority requires a host-owned launcher/supervisor that creates or adopts a runtime process, retains the process handle, records its PID plus creation-time identity, validates its executable/runtime adapter and lifecycle, and is the only code path allowed to mint a registration. Any later request must be bound to that still-live process identity and the authenticated pipe client. PID alone is insufficient because it can be reused; a renderer-supplied path or runtime label is insufficient because it is a claim.

The current repository has no proven launcher/supervisor boundary to connect to. Implementing one would be a separate architectural slice involving runtime process ownership and lifecycle, not a safe small addition to the current pipe protocol. Keep B1 explicitly incomplete until that boundary is designed and implemented.

### B1 status after review

- Implemented foundation: Windows SID capture from named-pipe impersonation; same-user comparison; DPAPI-persisted independent identity derivation key; opaque local subject derivation; host-session registry mechanics and unit tests.
- Not implemented: trusted runtime process attestation; host-owned runtime launch/supervision; production registration source; binding the existing approval request to a registry-resolved TrustedCallerContext.
- Security consequence: the existing v1 approval request still carries renderer-originated agent/run/session claims. They remain untrusted metadata. No TIA v2 grants may be issued from those claims, and no execution route is authorized by this Phase B branch.
## Host Runtime Supervisor — architecture proposal (2026-12-31)

### Existing runtime topology that affects the design

- The Host Authority protocol baseline explicitly expects a local development/runtime launcher to start Host Authority, but its implementation checklist still lists that launcher as future work.
- The repository's current external-agent topology is inverted: OpenCode connects into SuperAgents OS through the tasks MCP / task API path; SuperAgents OS does not currently launch OpenCode Desktop or own its process lifetime.
- The existing `server/adapters.mjs` process adapter is a short-lived, opt-in, allowlisted Node command runner with a timeout and bounded output. It is not a long-lived runtime supervisor and must not be repurposed as one.
- The current Host Authority pipe authenticates the Windows user, not a specific same-user process.

### Proposed trust boundary

Host Authority should own the runtime supervisor and its process table. A future trusted runtime adapter/launcher shim should be the only component permitted to register a runtime session. For the first OpenCode vertical slice, the supervisor should launch the trusted shim; the shim should launch or attach to the OpenCode process and mediate the authenticated control/MCP channel. Direct, independently launched OpenCode connections remain untrusted and cannot mint TIA sessions.

The supervisor-to-shim bootstrap must use an OS-protected, one-time channel (for example, an explicitly inherited anonymous-pipe handle restricted to the intended child process), not a command-line secret, renderer JSON, Sync Server bearer token, or environment variable treated as proof. The handshake must be bound to the process handle/lifetime held by the supervisor, a fresh challenge, the expected adapter identity/version, and a session generation. PID alone is not an identity because it can be reused. The shim must not be able to register arbitrary child PIDs supplied by the renderer.

Host Authority should create the `HostSessionRegistration` internally only after the bootstrap handshake succeeds. The registration should retain a supervisor-owned process identity/liveness reference, not just strings. Every authority operation must re-check that the process is still alive and that the registration generation is current. Process exit, shim crash, adapter restart, user logoff, or Host Authority restart invalidates the registration; recovery requires a new supervised launch and handshake.

### Important distinction

The authenticated principal should identify the Windows user; the trusted runtime identity should identify the supervised adapter instance; the agent identity should identify the logical agent assigned by Host Authority. These are three different claims and must remain separate in the contracts and audit trail. The OpenCode child process is not automatically trusted merely because a trusted shim launched it: requests must traverse the shim-owned authenticated channel, and the supervisor must retain and validate the child process relationship. This design does not claim to attest arbitrary independently launched third-party processes.

### Implementation slices (proposal; not yet implemented)

1. **Supervisor bootstrap:** Host Authority process lifecycle, single-instance startup, health handshake, and safe shutdown. Preserve the existing named-pipe v1 protocol.
2. **Process ownership:** allowlisted adapter manifest, absolute executable path, expected signer/hash policy, restricted environment/cwd, retained process handles, process creation-time identity, bounded lifecycle and termination.
3. **Trusted shim channel:** one-time inherited-handle bootstrap, challenge/response, protocol version negotiation, session generation, replay rejection, and channel teardown.
4. **OpenCode adapter:** launch/attach through the shim and route the supported MCP/task channel through it; do not accept direct renderer or Sync Server registration.
5. **TIA binding:** create HostSessionRegistration only from the supervisor's verified process record; resolve each request against the live registration before any v2 grant issuance.
6. **Negative tests:** forged PID/path/runtime IDs, inherited-handle substitution, replayed bootstrap, stale generation, process exit/restart, same-user rogue pipe client, shim/child mismatch, supervisor crash, and concurrent registration.

### Scope decision

This is an architecture proposal, not an assertion that a launcher, shim, or process supervisor exists today. Do not add a partial `session.register` endpoint or issue v2 grants before slices 1–5 establish the complete trust chain. Keep B1 open; do not merge Phase B as complete.

## Host Runtime Supervisor — first executable slice (2026-12-31)

A deliberately narrow Windows self-test slice now exists in `HostRuntimeSupervisor`:

- Host Authority starts only its own executable as a dedicated self-test shim. This is not a generic executable launcher and cannot launch OpenCode.
- The bootstrap challenge is sent over the child's redirected standard-input pipe; the challenge is not placed in command-line arguments or environment variables.
- The child response is checked for the exact protocol fields, one-time 256-bit nonce, child PID, executable image SHA-256, and entry-assembly SHA-256. The host independently checks the launched process image path/hash.
- Host Authority retains the OS process handle through the `Process` object. The process must remain alive for its session to resolve. The host creates the `HostSessionRegistration` only after the bootstrap checks pass.
- Runtime exit and explicit stop revoke the corresponding session. Resolution checks the authenticated Windows principal and process liveness/image path before consulting `HostSessionRegistry`.
- Windows Host Authority self-tests now start this child shim, resolve its host-created session, stop it, and assert that the session can no longer resolve.

### Explicit limits of this slice

This is a process-ownership and bootstrap test, **not production runtime attestation**:

- The shim is the Host Authority executable itself; there is no external adapter manifest, signer policy, or independent trusted-runtime allowlist yet.
- The image/assembly hashes prove that the test child is running the same files as the parent at the time checked. They are not a substitute for a signed installation/update trust chain.
- The current test uses redirected standard streams supplied by `Process.Start` and a small OS/.NET environment allowlist; it does not yet implement a dedicated inherited-handle allowlist, production IPC framing, runtime capability negotiation, or a per-adapter production environment/cwd policy.
- There is no OpenCode process launch, OpenCode child/adapter mediation, MCP/task channel ownership, renderer registration endpoint, v2 grant issuance, or mutation-route enforcement.
- A same-user process cannot register itself through this slice. Direct OpenCode connections remain untrusted for TIA v2 identity.

### Next implementation boundary

Before this becomes a production supervisor, add a separately allowlisted trusted adapter/shim executable, a constrained launch manifest (canonical path, signer/hash policy, version, environment, working directory and inherited handles), a dedicated authenticated duplex bootstrap channel, process-tree/lifecycle ownership, and negative tests for spoofed handshakes, executable substitution, early exit, PID reuse, replay, and Host Authority restart. Only after that should an OpenCode adapter be introduced. No v2 grant or executor route should be enabled until the full identity-to-approval-to-consumption chain is proven.


### Verification checkpoint (2026-12-31)

- GitHub Actions run `52941210486` executed the Windows Host Authority build and DPAPI/SQLite self-tests against commit `bd3bbd8de19b72e094f2a2ef0366eb4125184e2f`; both steps completed successfully. This run included the supervisor process bootstrap, process ownership, session registration, and stop/revocation tests.
- The same run passed Browser Sidecar Unit Tests and Security Audit. Skill checks run `52941213901` passed.
- Other jobs in that CI run were cancelled while the branch continued receiving commits.
- The current branch head adds a final environment-hardening change that clears the inherited child environment before applying the explicit OS/.NET allowlist. No workflow run is currently associated with the latest head, so that final delta and the full CI matrix still require a fresh verification run.


### OpenCode integration boundary — verified from current configuration

The repository's `opencode.jsonc` and `cli/tasks-mcp-server.mjs` confirm the current direction of the connection:

- The `aios-tasks` entry is configured as a **local stdio MCP server** with command `node ./cli/tasks-mcp-server.mjs`. OpenCode starts this process; Host Authority does not.
- The MCP process reads `AIOS_SYNC_URL` and `AIOS_SYNC_TOKEN` from its environment and forwards task operations to the Sync Server REST API.
- The exposed tools are task-board operations (list/get/create/next/claim/release/status/delete). Worker/assignee identifiers arrive as MCP arguments; they are not OS-attested runtime identity.
- The configured local Playwright and desk-mcp servers are also launched from OpenCode's local MCP configuration, outside Host Authority's process table.
- The existing OpenCode E2E test verifies the task API/MCP workflow, not a trusted runtime process identity or a TIA v2 grant path.

**Decision:** do not treat the Sync Server bearer token, MCP stdio connection, workerId/assigneeId, or a renderer-originated runtime label as proof of OpenCode identity. Do not add a registration endpoint to `tasks-mcp-server.mjs`. The production OpenCode slice must establish a Host Authority-owned launch/attach boundary and a separate authenticated adapter channel first; only then can a host registration bind the OpenCode adapter session to a live process record.
