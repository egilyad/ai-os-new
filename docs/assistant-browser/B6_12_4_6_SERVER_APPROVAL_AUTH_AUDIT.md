# B6.12.4.2.4.1.f.4.1 — Server-owned Browser Approval authentication audit

**Date:** 2026-12-22  
**Status:** BLOCKED — no authenticated human-resolver source exists in the current Sync Server.

## Scope

Audit the existing server approval surfaces before connecting `server/browser-approval-store.mjs` to Windows Host Authority. The goal is to identify whether an existing authenticated principal can safely populate the store's `resolverPrincipal` contract.

## Findings

### 1. Sync Server authentication is client/company bearer authentication

In `server/sync-server.mjs`, `hasAuth(req)` accepts either:

- the process-wide `SYNC_SECRET`; or
- a company sync secret resolved by `resolveCompanyFromBearer()`.

For company credentials, the server sets `req.syncCompanyId`. This establishes possession of a shared client credential and, in the company-secret case, a tenant binding. It does not establish an individual human subject, authentication context, recent interactive authentication, or a resolver session.

The following are therefore **not** valid resolver identities:

- `req.syncCompanyId`;
- a company/member ID supplied in JSON;
- a `by` or `resolverId` string supplied by the caller;
- possession of `SYNC_SECRET` or a company sync bearer;
- Origin/CORS validation.

### 2. Existing governance approval route is not a trusted resolver

The route `POST /api/approvals/:id/decide` in `server/sync-server.mjs`:

1. calls `hasAuth(req)`;
2. checks company access;
3. parses request JSON;
4. calls `decideApproval(id, body)`.

The `decidedBy` value is populated from the caller-controlled `body.by` field in `server/company-store.mjs`. This is audit display metadata, not authenticated resolver identity. It must not be adapted into `resolverPrincipal`.

The company member records and roles in `company-store.mjs` are not tied to an authenticated per-person session in this server path. A member record alone is not proof that the current caller is that member.

### 3. Browser Approval Store correctly refuses to invent identity

`server/browser-approval-store.mjs` requires an internal principal with:

- `authenticated === true`;
- non-empty `subject`;
- non-empty `authnContext`;
- a recent `authenticatedAt` timestamp.

The store intentionally exposes no HTTP route and documents that the caller must be a trusted server-side adapter. No such adapter or underlying per-person authentication source was found in the audited Sync Server path.

The current JSON journal is explicitly single-process and serializes writes only within one Node event loop. It is not safe as a multi-process shared journal. Do not deploy multiple writers against the same file.

## Decision

**Do not implement a resolver adapter or publish a decide endpoint yet.** Any adapter built from the current bearer token, `req.syncCompanyId`, member metadata, request body, or legacy `decidedBy` field would manufacture a trust claim that the server cannot substantiate.

Keep the Browser Approval Store internal and fail closed. Keep the Windows Host Authority native confirmation as the only current prototype surface that directly captures an approval decision; do not yet claim that its IPC caller identity is authenticated.

## Required prerequisite for a future resolver adapter

A future source must provide a server-verifiable, per-person authentication session with at least:

- stable authenticated subject;
- authentication context / assurance method;
- authentication timestamp and expiry;
- session identifier and revocation/expiry check;
- authorization to resolve this exact approval in the relevant tenant.

The adapter must derive the principal from verified server-side session state, never from request JSON. It must reject expired, revoked, stale, tenant-mismatched, or insufficiently authorized sessions. The trust source and verification method must be documented and tested before wiring it into `createBrowserApprovalStore().decide()`.

## Integration sequence after the prerequisite exists

1. Introduce a narrow `BrowserResolverAuthAdapter` around the real authentication source.
2. Add negative tests for forged subject, forged timestamp, stale/revoked session, wrong tenant, insufficient role, and bearer-only callers.
3. Make the approval decision and one-use claim durable and concurrency-safe for the actual deployment topology (single-process file journal only if process topology is enforced; otherwise use a transactional store).
4. Relay the host-owned, exact binding to Windows Host Authority over the protected local channel. Do not accept renderer-supplied `approved=true`.
5. Only after the full chain is proven, enable Sidecar envelope verification on the narrow `browser.navigate` route.

## Explicit non-goals

- No use of `SYNC_SECRET`, company bearer, Origin, `memberId`, `body.by`, or `decidedBy` as human identity.
- No new public approval endpoint in this change.
- No connection of Host Authority grants to Sidecar execution yet.
- No enabling of legacy `/execute`.
