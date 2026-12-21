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

## Validation honesty

The B6.11 test additions are authored but have not been executed in the recorded state. Do not report them as passing. A dedicated `.github/workflows/browser-sidecar-tests.yml` workflow exists on this feature branch, but the file is absent from `main`; therefore it cannot validate this PR through its `pull_request` trigger yet. No workflow run was returned for the current PR head. Once the workflow is present on the base branch, its path filters cover `docker/browser-use-sidecar/**` and the workflow file; it installs FastAPI, compiles `server.py` and `ssrf_guard.py`, and runs the Python unittest suite. `npm run test:sidecar` remains the documented local command and requires the Sidecar Python dependencies.

## B6.12 findings and fixes recorded during audit

- Fixed the container image dependency omission: `server.py` imports `ssrf_guard`, so the Dockerfile now copies `ssrf_guard.py` into `/app`. Added a Python regression test that asserts this COPY instruction remains present.
- Fixed quickstart Compose defaults to `google` + `gemini-3.8-flash`, matching the current Sidecar's explicit Gemini/Google-only provider gate. Explicit unsupported providers still fail closed.
- Added optional constant-time bearer-token validation to the FastAPI Sidecar. `/health` remains available for liveness checks; all other routes require `Authorization: Bearer ...` when `BROWSER_USE_TOKEN` is configured. Quickstart Compose now passes that environment variable through. The token must match the Assistant's configured `browserUse.token`; when unset, the existing loopback/local-network deployment mode remains in effect. Added unit coverage for configured and unconfigured token behavior.
- Corrected the `server.py` security docstring: loopback is blocked by default and is allowed only when `BROWSER_USE_ALLOW_LOCALHOST=1`.
- The FastAPI Sidecar now validates an optional bearer token when `BROWSER_USE_TOKEN` is configured. The quickstart host port is bound to `127.0.0.1`, while the container listens on `0.0.0.0` inside the Compose network. Keep the shared token configured when the Sidecar is reachable by other local processes or containers; an unset token retains the prior network-isolation-only mode.
- The Sidecar workflow is present only on this branch and no run is available for the current PR head; Python tests remain authored, not CI-validated in this PR.
