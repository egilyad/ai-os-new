# B6.12.4.5 — Windows Host Authority protocol and implementation baseline

**Status:** Design baseline for the first Windows vertical slice.  
**Date:** 2026-12-22  
**Depends on:** B6.12.4.4 Host Authority decision record.

## 1. Concrete implementation choice

Use a small **.NET 10 Windows Forms executable** as the first Host Authority implementation.

- Target: `net10.0-windows`, Windows Forms, x64 self-contained publish for the first supported desktop package.
- Process: one per interactive Windows user session; starts explicitly with the local SuperAgents OS development/runtime launcher. It is not a Windows service and does not run elevated.
- IPC: local Windows named pipe, fixed product-specific pipe name, byte-mode length-prefixed UTF-8 JSON frames, one request per connection.
- Pipe ACL: create a single-instance `NamedPipeServerStream` with `PipeOptions.CurrentUserOnly | PipeOptions.Asynchronous`. The .NET Windows implementation restricts access to the current Windows user. The server must still treat every message as untrusted.
- Key at rest: generate 32 random bytes once and protect the key blob with Windows DPAPI using `DataProtectionScope.CurrentUser`. Keep plaintext key only in Host Authority process memory. Do not send it over IPC or write it to logs.
- Native confirmation: Windows Forms dialog owned by the Host Authority process. It renders the action summary from the validated canonical request, not from a caller-supplied display object.
- Durable state: SQLite owned and opened only by Host Authority. Use a transaction to claim the approval and persist grant issuance before returning a signed envelope. The Sidecar keeps its separate SQLite replay journal.
- Cryptography: HMAC-SHA256 over a versioned, canonical UTF-8 payload. Use fixed-time comparison and strict schema validation. Do not invent a second envelope format: share the canonical field names and signing rules with `execution_envelope.py`.

The .NET 10 API references for ACL-aware named pipes and Windows DPAPI are listed below. The selected APIs are documented for .NET 10; DPAPI is Windows-only. This choice avoids adding an Electron/Tauri shell to the React app.

## 2. Security properties and limits

### What this design is intended to stop

- A compromised renderer silently forging an approval result.
- A renderer changing a target, field value, capability, or payload after the native confirmation.
- Reuse of an approval or grant, including concurrent duplicate claims.
- A Sidecar accepting an unsigned, expired, stale-session, wrong-capability, or wrong-payload mutation.
- Other Windows user accounts connecting to the local pipe or decrypting the current-user DPAPI key blob.

### What this design does not claim to stop

- Malware or a hostile process already running as the same Windows user.
- A local administrator or kernel compromise.
- A malicious user intentionally approving an action after reading a misleading but accurately rendered request.
- A compromised Host Authority executable or its update/install chain.

DPAPI protects key material at rest; it is not a same-user process isolation mechanism. `CurrentUserOnly` restricts the pipe to the current Windows user; it does not make every same-user client trustworthy. Therefore **pipe connection is never approval**. The native dialog must show the exact effect and require an explicit user decision.

## 3. IPC protocol v1

All messages are UTF-8 JSON, length-prefixed with a 4-byte unsigned big-endian byte length. Maximum frame size: 64 KiB. Reject duplicate JSON keys, unknown top-level fields, invalid UTF-8, oversized frames, trailing data, and unsupported protocol versions.

### 3.1 Request a native approval

```json
{
  "protocolVersion": 1,
  "type": "approval.request",
  "requestId": "32-lowercase-hex",
  "operationId": "32-lowercase-hex",
  "binding": {
    "agentId": "assistant-reserved-id",
    "runId": "run-id",
    "invocationId": "invocation-id",
    "sessionId": "browser-session-id",
    "sessionGeneration": 4,
    "capability": "browser.navigate",
    "args": {
      "url": "https://example.com/",
      "allowedDomains": ["example.com"]
    }
  }
}
```

The example is illustrative, not a production schema. Each capability must have a strict allowlisted argument schema. The host rejects unsupported capabilities and unknown fields. It computes the canonical JSON and SHA-256 digest itself. A caller-provided digest is not accepted.

The host also validates operationId format and uniqueness. The host derives all prompt text from the validated binding. It must not accept caller-provided `displayText`, `approvalReason`, `resolverId`, `approved`, or `inputDigest` fields.

### 3.2 Native confirmation

The host dialog must show, in plain native controls:

- action type and capability;
- destination origin / URL or exact browser element identity;
- exact field name, role, and value for a fill;
- whether the action submits or triggers page event handlers (fill does not submit, but may trigger input handlers);
- the requesting agent/run context as untrusted context metadata;
- a short expiry countdown.

The dialog must sanitize control characters, bidi overrides, zero-width characters and excessive lengths. It must not render HTML/Markdown. For URL targets, show the ASCII/punycode host as the authoritative value. Do not silently truncate material values; require a separate expandable detail view or refuse oversized prompts.

Approve and Reject are separate native buttons. Closing the dialog, timeout, host shutdown, or any UI error is Reject. No automatic approval is available in this first slice.

### 3.3 Response

On rejection or timeout:

```json
{
  "protocolVersion": 1,
  "type": "approval.result",
  "requestId": "32-lowercase-hex",
  "decision": "rejected"
}
```

On approval, the host first atomically consumes its pending approval record and persists the issued grant, then returns:

```json
{
  "protocolVersion": 1,
  "type": "approval.result",
  "requestId": "32-lowercase-hex",
  "decision": "approved",
  "envelope": {
    "version": 1,
    "grantId": "32-lowercase-hex",
    "operationId": "32-lowercase-hex",
    "capability": "browser.field.fill",
    "agentId": "assistant-reserved-id",
    "runId": "run-id",
    "invocationId": "invocation-id",
    "sessionId": "browser-session-id",
    "sessionGeneration": 4,
    "argsDigest": "64-lowercase-hex",
    "issuedAt": 1797960000000,
    "expiresAt": 1797960030000,
    "proof": "64-lowercase-hex-hmac-sha256"
  }
}
```

The envelope fields must exactly match the verifier contract and canonical signing format in `execution_envelope.py`:
- `issuedAt` and `expiresAt` are Unix milliseconds, not seconds.
- `proof` is 64 lowercase hexadecimal characters (HMAC-SHA256), not base64url.
- The proof covers canonical JSON with recursively sorted object keys, UTF-8 encoding, no insignificant whitespace, and no ASCII escaping for non-ASCII characters.
- The verifier expects `argsDigest` to hash the exact Sidecar request payload. For the current `/act` navigation operation, the payload includes `action: "goto"`, `url`, and the effective `allowedDomains` list. The prototype currently hashes its own approval binding and is **not yet compatible** with the Sidecar payload digest. Do not connect these two until a golden vector proves byte-for-byte parity.

No caller can request an arbitrary expiry; the host chooses a maximum 60-second validity window. The host returns the envelope once. If the response is lost, the host must not reissue another envelope for the same approval; recovery requires a new approval request.

The DPAPI-protected random 32-byte key must be encoded as lowercase hex when configuring the Python verifier's UTF-8 string secret, so both sides HMAC the same 64 ASCII bytes. The private key material remains in Host Authority and the verifier-side secret remains server-side only; neither is ever sent to the renderer.

**Current prototype behavior:** for a valid `browser.navigate` request, Host Authority shows the native prompt, signs a 30-second envelope, and atomically transitions the matching SQLite approval from `PENDING` to `GRANT_ISSUED` while persisting the unique grant ID and envelope digest. The response includes `grantStatus: issued` and the signed envelope. Rejection and expiry return no envelope. Duplicate request or grant issuance fails closed.

**Important:** the Python Sidecar verifier is still not wired into `/act`; the current Sidecar will not independently accept or consume this envelope yet. Do not treat grant issuance as proof that the browser action ran.

### 3.4 Health request

A non-sensitive `health` request may return protocol version and host build ID only. It must never return signing-key material, DPAPI blobs, active approval payloads, or a generic signing oracle.

## 4. Durable approval state machine

Host-owned SQLite is the security ledger. The current implementation contains:

- `approval_requests`: request ID, operation ID, capability, canonical binding digest, created/expiry timestamps, and status.
- `issued_grants`: unique grant ID, request ID, operation ID, issued/expiry timestamps, signed-envelope digest, and status.
- `audit_events`: event type, timestamp, request ID, and safe metadata. Raw URLs and signing keys are not copied into the ledger.

State transitions:

```text
PENDING -> REJECTED
PENDING -> EXPIRED
PENDING -> GRANT_ISSUED
GRANT_ISSUED -> SIDE_CAR_CONSUMED (future Sidecar report; not a second approval)
```

For approval, the host signs the exact operation in memory, then updates the matching pending row and inserts the unique grant row plus audit event in one SQLite transaction. The update is bound to the persisted request ID, operation ID, and binding digest. If the process crashes before commit, the transaction rolls back and no envelope is returned. If it crashes after commit but before the IPC response, the grant remains issued and cannot be reissued; the caller must create a new approval. This deliberately prefers safety over transparent retry.

The Sidecar's durable replay journal remains the final one-use fence. The host ledger and Sidecar journal are separate because the host decides whether an action may be authorized, while the Sidecar decides whether a particular signed grant has already been used.

## 5. Required negative tests before route integration

1. A renderer sends `approved=true`, `resolverId`, `argsDigest`, or `displayText`: strict schema rejects it.
2. Caller mutates any argument after native confirmation: Sidecar digest mismatch.
3. Caller swaps capability or operation ID: signature/binding verification fails.
4. Two concurrent approve requests for one request ID: exactly one grant is issued.
5. Reuse a consumed approval: rejected.
6. Reuse a grant after Sidecar restart: SQLite replay journal rejects it.
7. Use grant with a stale session generation: rejected.
8. Expired grant and clock-skew boundary: rejected.
9. Corrupt or unavailable host DB, DPAPI blob, or Sidecar replay DB: fail closed.
10. Host restarts after decision but before IPC response: no second grant is issued.
11. A different Windows account connects to the pipe: OS ACL denies connection.
12. Same-user arbitrary process connects: it can request a prompt but cannot execute without an explicit native approval for the exact binding.
13. Dialog closes, loses focus, or times out: reject; no envelope.
14. Prompt strings contain HTML, bidi controls, null bytes, long values, or deceptive Unicode hostnames: render safely or refuse.

## 6. Implementation progress

The first prototype is now committed under `host/windows/HostAuthority/`:

- .NET 10 Windows Forms executable, separate from the Vite/React bundle.
- Current-user-only, single-instance named pipe with asynchronous length-prefixed UTF-8 JSON framing and a 64 KiB frame limit.
- Strict top-level and nested field allowlists, recursive duplicate-property rejection, and fail-closed handling for malformed frames.
- First supported capability is `browser.navigate` only. The native dialog shows the exact submitted URL, its ASCII/IDN host, explicit domain allowlist, agent/run/invocation context, and session generation. IP literals and local hostnames are rejected.
- Raw control and Unicode format characters are rejected in prompt-bound strings.
- A 256-bit signing key is generated once and protected with Windows DPAPI using `DataProtectionScope.CurrentUser`; plaintext key material is held only in Host Authority memory and zeroed on disposal.
- Host-owned SQLite ledger uses WAL, `synchronous=FULL`, a bounded busy timeout, unique request/operation IDs, expiry checks, and append-only audit events. The `PENDING` → `GRANT_ISSUED` transition and unique grant insertion are one transaction. It stores a SHA-256 binding digest rather than copying the raw URL.
- A Windows CI self-test exercises DPAPI key recovery after reopening the host store, one-time decisions, expired decisions, and duplicate request rejection.
- A canonical JSON/HMAC-SHA256 envelope signer has a fixed golden vector shared by the C# self-test and Python Sidecar verifier test; the exact `/act` navigation payload is signed.
- The first real issuance path is implemented for `browser.navigate`: the request must include an explicit allowlist, the native prompt displays it, and the signature covers the exact Sidecar `/act` payload (`action: goto`, `url`, `allowedDomains`). IP literals and local-name targets are rejected by Host Authority.
- Host SQLite atomically transitions `PENDING` to `GRANT_ISSUED` and inserts the unique grant record plus envelope digest. The response is returned only after commit; duplicate issuance is rejected.
- The Host Authority can now return `grantStatus: issued` with a 30-second envelope. **The Sidecar verifier is still not wired to `/act`; this grant is not yet accepted by the browser actuator.** The renderer relay and Sidecar mutation integration remain unimplemented.

The host build is added to the repository CI as a Windows runner job. A local .NET SDK is not available in the current editing environment, so the project has not been compiled here. The Windows CI result must be checked before treating the scaffold as build-verified.

### Remaining integration sequence

1. Add protocol and native UI tests on Windows, including malformed frames, duplicate keys, hostile Unicode, and close/timeout behavior.
2. Add DPAPI key lifecycle and host-owned SQLite transaction tests.
3. Add HMAC envelope issuer and cross-language signing vectors shared with Python verifier tests.
4. Add a development launcher that starts the host process and waits for its health handshake.
5. Add a narrowly scoped untrusted Sync Server relay to the pipe; it must not become an approval authority.
6. Wire Sidecar verification into every mutation route only after the end-to-end negative suite passes.

## 7. Browser-to-pipe bridge: relay is not authority

A normal browser page cannot open a Windows named pipe. The existing local Node Sync Server may be used as a **thin, untrusted relay**:

```text
React renderer
   -> existing local HTTP / Sync Server (relay only)
      -> Windows named pipe
         -> Host Authority native confirmation + signing
            -> signed envelope returned through the relay
```

The relay may authenticate its ordinary application session and rate-limit requests, but its `SYNC_SECRET`, Origin checks, and process identity are not evidence of human approval. The relay must not possess the HMAC key, create resolver principals, set an approved flag, or transform a pending decision into a grant. Host Authority independently validates the complete request, renders the native prompt from that request, and signs only after the native Approve button is clicked.

This keeps the existing Sync Server in its current role as transport and avoids adding an Electron/Tauri shell. A compromised relay can request prompts, delay/drop responses, or cause denial of service; it cannot silently mint a grant or alter a signed action. Host Authority should serialize prompts, bound pending requests, rate-limit abusive callers, and fail closed if the relay disconnects before the approval is committed.

For the initial development slice, exercise the Host Authority with a local Node test client and prove the named-pipe ACL. Then add a narrowly scoped relay endpoint that forwards opaque protocol frames without interpreting approval state. Production React integration is a later gate; no browser-sidecar mutation route should accept grants until the full bridge and negative tests are complete.

## 8. References

- Microsoft Learn — `NamedPipeServerStreamAcl.Create` (.NET 10): https://learn.microsoft.com/en-us/dotnet/api/system.io.pipes.namedpipeserverstreamacl.create?view=net-10.0
- Microsoft Learn — `NamedPipeServerStream` and platform support: https://learn.microsoft.com/en-us/dotnet/api/system.io.pipes.namedpipeserverstream?view=net-10.0
- Microsoft Learn — DPAPI / `ProtectedData`: https://learn.microsoft.com/en-us/dotnet/standard/security/how-to-use-data-protection
- Microsoft Learn — named pipes and client impersonation: https://learn.microsoft.com/en-us/dotnet/standard/io/how-to-use-named-pipes-for-network-interprocess-communication

