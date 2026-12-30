# Agent Device Integration Architecture

Status: Phase 1 implementation in progress — local sidecar and governed tool added on `feat/agent-device-phase1`; not yet validated on the target Windows 10 host  
Date: 2026-12-30  
Repositories: `egilyad/ai-os-new`, `egilyad/webmobile-ai-os`

## 1. Goal

Integrate Agent Device as an external device-execution runtime while preserving the existing SuperAgents OS governance model and keeping WebMobile AI OS as a remote control/observability surface.

**Core boundary: SuperAgents OS is the brain; Agent Device is the hands.** Agent Device is not embedded in the browser bundle, Cloudflare Worker, or WebMobile PWA.

This document records architecture and acceptance criteria. It does not claim that the integration is implemented.

## 2. System topology

```text
SuperAgents OS (local browser application)
  Agent planning / ToolRunnerService / ToolGovernance / AGEMS
       |
       | authenticated, allowlisted local IPC
       v
Device Sidecar (Node process on the PC)
  IDeviceExecutor adapter + session manager + policy enforcement
       |
       | Agent Device CLI / MCP / typed Node API
       v
Agent Device runtime
       |
       +---- Android device via ADB (first supported target)

WebMobile AI OS (PWA)
       |
       | authenticated, narrowly-scoped remote API
       v
Cloudflare Worker / Device Gateway boundary
       |
       | outbound authenticated channel; no public raw ADB/sidecar port
       v
Device Sidecar on the PC
```

The exact remote transport is a separate design decision. Do not expose a listening sidecar port directly to the public internet. Prefer an outbound, authenticated connection or another reviewed brokered transport.

## 3. Responsibilities

### SuperAgents OS
- Own agent identity, planning, tool selection, policy, approvals, and audit records.
- Register one governed tool, initially named `device.use`.
- Pass structured, validated requests to the Device Sidecar.
- Treat all screen text, OCR, accessibility labels, page content, and device-returned strings as untrusted external data.
- Display session status and provide a human-controlled pause/stop/take-control affordance where supported.

### Device Sidecar
- Run as a separate Node process on the user's PC; it owns the native device connection.
- Implement a narrow `IDeviceExecutor` contract independent of Agent Device's internal API.
- Validate request schema, operation allowlist, target device, session ownership, timeouts, and payload limits.
- Enforce per-operation approval decisions supplied by the host governance layer; fail closed if approval state is missing or invalid.
- Serialize or explicitly arbitrate conflicting actions against the same device.
- Return structured results and bounded evidence references; never return secrets or unrestricted filesystem contents.
- Close sessions and release device claims on cancellation, timeout, crash recovery, and explicit close.

### Agent Device
- Remain an external execution dependency behind the adapter.
- First target: Android over ADB on Windows.
- Do not add DeviceRouter, BrowserStack, AWS Device Farm, or other paid/cloud device providers in the initial milestone.
- Keep the integration replaceable: SuperAgents OS must depend on the adapter contract, not on Agent Device-specific types throughout the application.

### WebMobile AI OS
- Provide remote status, session visibility, and explicitly authorized control actions only.
- Never execute ADB, Node child processes, or Agent Device inside the browser or Cloudflare Worker.
- Never store local sidecar credentials or device secrets in client-side storage.
- Do not treat Google login alone as sufficient authorization for device actions; require a separate device pairing/authorization capability with narrow scopes and expiry.

## 4. Initial contract (proposal)

The adapter should expose a small transport-neutral contract. Exact TypeScript names may be aligned with existing repository conventions during implementation.

- `listDevices()`: return only permitted device identifiers and safe metadata.
- `openSession(deviceId, options)`: claim a device and create a bounded session.
- `snapshot(sessionId)`: return a structured snapshot and optional evidence reference.
- `perform(sessionId, operation)`: execute one allowlisted operation.
- `screenshot(sessionId)`: return a bounded screenshot/evidence reference.
- `closeSession(sessionId, reason)`: release session and device claim.
- `cancel(sessionId, reason)`: interrupt in-flight work where the runtime supports it.

Initial operation allowlist should be deliberately small: open/navigate to an approved target, snapshot, tap/press, type/fill, screenshot, and close. Do not expose arbitrary shell, arbitrary ADB commands, unrestricted file transfer, or arbitrary JavaScript evaluation through `device.use`.

All operations require:
- schema validation and bounded input sizes;
- explicit target device and active session;
- timeout and cancellation handling;
- policy/approval check appropriate to the operation;
- structured result with operation ID, status, timestamp, and safe evidence metadata.

## 5. Trust and security model

1. **Fail closed:** no execution if sidecar authentication, session ownership, policy, or approval cannot be verified.
2. **Least privilege:** bind the sidecar to loopback/local IPC for local use; remote access is disabled by default.
3. **No public ADB:** never expose ADB or the raw sidecar protocol to the internet.
4. **Prompt-injection boundary:** screen contents and device-returned data are observations, not instructions. Keep them explicitly marked as external/untrusted data before they enter agent context.
5. **Secret hygiene:** redact tokens, passwords, OTPs, and sensitive input from logs, screenshots, recordings, and evidence exports where feasible. Do not persist raw screenshots by default.
6. **Session isolation:** each session has an owner, target device, expiry, and explicit lifecycle. Prevent conflicting concurrent mutations of one device.
7. **Approval before mutation:** mutating operations pass through existing ToolGovernance/AGEMS approval flow. Read-only observation may use a separately defined policy.
8. **Take Control limitation:** Agent Device's takeover/hold behavior has limitations for local sessions. Do not promise a takeover UX until verified on the exact local runtime; provide a safe pause/cancel/stop path independently.
9. **Audit:** record who/which agent requested an operation, policy decision, operation type, target alias, result, and timestamps. Avoid storing sensitive payloads.

## 6. Delivery phases

### Phase 0 — compatibility spike (no product integration)
- Verify supported Node version and Agent Device installation on the actual Windows 10 host.
- Verify ADB sees the intended Android device over USB.
- Run open, snapshot, tap, text entry, screenshot, and close against a test device.
- Verify behavior after timeout, unplug, process termination, and a second session claim.
- Record exact versions and observed limitations.
- No repository architecture changes and no cloud deployment in this phase.

### Phase 1 — SuperAgents local sidecar

Implementation branch: `feat/agent-device-phase1`.

Implemented in this branch:
- `IDeviceExecutor` contract and typed device/session/snapshot/operation records.
- Isolated `device-sidecar/` package using the official Agent Device Node.js API (pinned to `0.22.21`).
- Loopback-only HTTP server on `127.0.0.1:3210`, bearer-token auth, origin allowlist, body/rate limits, one active session, and operation allowlist.
- Android device discovery, package launch, accessibility snapshots, press/fill/back/scroll, screenshot metadata, and session close.
- Sensitive text-field guard and stale accessibility-ref rejection in the sidecar.
- `HttpDeviceExecutor` reads its bearer token from SecureVault; no token is stored in browser localStorage.
- `DeviceUseService` binds every mutating operation to a matching, one-use human approval via AGEMS `claimBound`.
- `device.use` registered through `ToolRunnerService.addTool()`; ApprovalExecutionBridge forwards the one-use approval id.
- Unit tests for approval binding and service registration.

Not yet validated:
- npm install/build of the isolated sidecar package.
- CI/type-check/lint for this branch.
- Runtime behavior on the target Windows 10 + Android USB device.
- A dedicated UI for creating device approval requests and entering the local sidecar token.
- Remote WebMobile visibility/pairing (Phase 2).

Remote access remains disabled. No deployment has been made.

### Phase 2 — WebMobile remote visibility
- Define a separate Device Gateway API and pairing capability.
- Support status and read-only session visibility first.
- Add scoped, expiring authorization for any remote mutating action.
- Use an outbound authenticated connection or reviewed broker; never publish a raw local sidecar port.
- Add abuse limits, replay protection, revocation, audit, and explicit remote-control enable/disable.
- Keep this phase separate from the existing Research Gateway.

### Phase 3 — end-to-end acceptance
- Test local Android USB operation on Windows 10.
- Test WebMobile PWA status visibility and authorized control.
- Test unauthorized user, expired pairing, revoked capability, malformed request, prompt injection, secret redaction, concurrent sessions, unplug, crash, timeout, and cancellation.
- Verify CI and document platform limitations.
- No production deployment until separately authorized.

## 7. Acceptance criteria

- Agent Device is not bundled into the browser application or Cloudflare Worker.
- Android over USB works locally on the target Windows environment.
- All mutating actions are governed and auditable.
- Arbitrary shell/ADB execution is not exposed as a general-purpose tool.
- Screen/device content is treated as untrusted data.
- A device cannot be concurrently mutated by competing sessions without explicit arbitration.
- Sidecar failure, timeout, disconnect, or revoked authorization fails safely and releases claims.
- Remote access is off by default and cannot be reached through a public raw sidecar/ADB port.
- WebMobile can observe the authorized gateway without receiving device credentials.
- Tests cover both allowed and denied operations.

## 8. Explicit non-goals for the first release

- iOS physical-device automation from Windows (requires Apple tooling on macOS).
- Paid device farms or hosted device routing.
- Arbitrary terminal, shell, or unrestricted ADB access from agents.
- Running Agent Device in the browser, PWA, or Cloudflare Worker.
- Unattended high-impact actions without governance and approval.

## 9. Open implementation checks

Before coding Phase 1, verify against the current `main` branch:
- exact sidecar transport and lifecycle conventions;
- exact `ToolRunnerService.addTool()` registration signature;
- current ToolGovernance and AGEMS approval bridge contracts;
- supported Node runtime and packaging strategy for Windows;
- Agent Device CLI/API command schemas and local-session takeover behavior.

These checks are implementation gates, not assumptions.

## 10. Related research

The integration follows the findings in the Agent Device research notes and the SuperAgents OS architecture audit: external executor, Android-first local validation, isolated sidecar, existing tool governance, and explicit prompt-injection/session boundaries.
