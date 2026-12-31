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