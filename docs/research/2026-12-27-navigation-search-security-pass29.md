# Navigation reorganization — Pass 29: Search Security, Visibility and Safe Actions

Date: 2026-12-27
Branch inspected: `main`
Scope: read-only source audit and architecture proposal. No runtime/UI changes.

## Executive result

The project already has useful security primitives: a passphrase KeyVault, a deterministic secret scanner/redactor, an authorization service with default-deny evaluation, per-agent permission policies, and a fail-closed approval channel.

However, these controls are not yet a universal security boundary for federated search. Several important gaps remain:
- External LocalSecretStore explicitly stores values as plaintext in the application KV store.
- KeyVault integration is real for API keys, but vault creation is optional; before creation, the documented first-run mode leaves keys in plaintext.
- MessageIndexService indexes message content, and MessageSearchPanel can export raw result content. No redaction hook was verified in that indexing/export path.
- AgentSecurityGuard recognizes a finite list of secret formats; it is not a complete DLP classifier.
- AuthorizationService is optional in tool middleware, while AgentPermissionService retains its own rules and legacy default allow rules.
- AuthorizationService.assertAllowed rejects only `deny`; an `ask` decision does not throw. Callers must not treat assertAllowed as a human-approval workflow.
- Search source adapters do not yet share a verified, mandatory object-visibility contract.

The safe architecture is source-side authorization and redaction before candidate results enter the global aggregator, with a second permission check before opening or acting on a result.

## Verified source findings

### 1. KeyVault and API-key lifecycle

Files:
- `src/kernel/services/key-management/key-vault.ts`
- `src/kernel/services/key-management/key-service.ts`
- `src/kernel/services/key-management/key-vault.test.ts`

Verified:
- KeyVault derives a passphrase-protected vault verifier and encrypts/decrypts key values; locked encrypt/decrypt operations return null.
- KeyService leaves a not-yet-created vault in a documented plaintext first-run mode.
- Creating a vault unlocks it and attempts to save/re-encrypt existing keys.
- Locking saves keys, locks the vault, redacts in-memory registry keys and emits vault state events.
- KeyVault tests cover locked behavior, wrong passphrase, encryption round-trip and redaction.
- The KeyVault source comment still describes full KeyService integration/passphrase UI as follow-up work, while KeyService contains a real integration path. The integration should be assessed by its actual call sites, not by treating the comment as current truth.

Search requirement:
- Never index or return API-key values, ciphertext payloads, verifier material or passphrases.
- Search only safe metadata such as provider, key label, status, creation date and usage summaries.
- Vault locked/unlocked state must not change what secret metadata is searchable; it only changes permitted key operations.

### 2. External Secret Store — plaintext at rest

Files:
- `src/kernel/services/local-secret-store.ts`
- `src/kernel/services/external-secrets-service.ts`
- `src/kernel/contracts/secret-store.ts`

Verified:
- LocalSecretStore stores secret values directly under `external_secret:<path>` in the app KV store.
- Its source comment explicitly says values are plaintext at rest and encryption is a follow-up to KeyVault wiring.
- ExternalSecretsService initializes the local backend and can read, write, list, delete and migrate secrets.
- The local backend label/config path can say “Local Encrypted Vault” even though the implementation is plaintext. This is a naming/claim mismatch, not proof of encryption.
- Lookup failure events include the secret path and error string; paths may themselves contain sensitive identifiers and should be treated as metadata requiring redaction policy.

Search requirement:
- Never index secret values, secret paths, backend auth fields, endpoint credentials or raw errors.
- Do not expose the local secret index as ordinary Knowledge/search content.
- Until encryption is wired, the UI and documentation must describe local secret storage as plaintext-at-rest, not encrypted.

### 3. AgentSecurityGuard — finite pattern redaction

Files:
- `src/kernel/services/security/agent-security-guard.ts`
- `src/kernel/contracts/agent-security.ts`
- `src/kernel/services/security/agent-security-guard.test.ts`

Verified patterns include:
- `sk-...` / long alphanumeric tokens;
- Telegram-like bot tokens;
- Bearer credentials;
- Slack token prefixes;
- PEM private-key headers.

The scanner also checks a short list of suspicious prompt-injection phrases. Tests cover representative examples and simple redaction.

Limitations:
- This is a deterministic regex helper, not complete DLP.
- It cannot guarantee detection of arbitrary provider tokens, passwords, cookies, session IDs, database URLs, cloud credentials or encoded/fragmented secrets.
- Search must use field-level classification and source-specific exclusion, not rely on regex redaction as the only protection.
- Redaction should happen before snippets, highlights, embeddings, logs and exports are generated.

### 4. AuthorizationService and policy divergence

Files:
- `src/kernel/contracts/authorization.ts`
- `src/kernel/services/permissions/authorization-service.ts`
- `src/kernel/contracts/agent-permissions.ts`
- `src/kernel/services/permissions/permission-service.ts`
- `src/kernel/services/tool-pipeline/permission-middleware.ts`

Verified:
- AuthorizationService evaluates explicit rules by priority and defaults to deny when no rule matches.
- Tool middleware accepts AuthorizationService as an optional dependency.
- AgentPermissionService remains a separate policy mechanism with per-agent modes, presets, rules and saved rules.
- The base agent permission rules include a catch-all allow; secret protection rules are layered later.
- Middleware checks AuthorizationService deny first, then continues to AgentPermissionService; an authz allow does not bypass agent policy.
- AuthorizationService.assertAllowed throws only for `deny`. An `ask` result does not throw and is not equivalent to completed approval.
- The authorization contract itself describes historical fail-open mechanisms and the intended default-deny unification, so the existence of the service does not prove every operation uses it.

Search requirement:
- Search adapters must receive an explicit actor/context and ask a central policy decision before retrieving protected objects.
- Missing policy service, policy error, unknown actor or unavailable permissions must fail closed for protected data.
- `ask` must return an explicit pending/approval state; it must never be silently treated as allow.
- A search visibility policy must cover read/list/search/snippet/export/open/action separately.

### 5. ToolApprovalService — safe execution boundary

Files:
- `src/kernel/services/tool-pipeline/tool-approval-service.ts`
- `src/kernel/contracts/tool-approval.ts`
- `src/kernel/services/tool-pipeline/tool-approval-service.test.ts`

Verified:
- Pending requests include tool, agent, action, resource, reason, optional input, creation and expiry times.
- The service denies immediately when no UI is attending.
- Timeout and destroy resolve pending approvals as deny.
- Unknown request IDs cannot be resolved.
- Tests cover allow, reject, timeout, destroy, unknown ID and unattended state.

Requirement:
- Search-result actions must call the domain/tool permission pipeline; they must not invoke tool bodies directly.
- Approval should bind to the exact action, object ref, target and relevant input. If those change, require a fresh decision.
- Approval to open/view an object must not imply approval to edit/export/delete/execute it.

### 6. Message search and content exposure

Files:
- `src/kernel/services/message-index-service.ts`
- `src/components/MessageSearchPanel.tsx`

Verified:
- IndexedMessage contains raw message content and metadata.
- MessageSearchPanel displays results and exports the selected result array as JSON.
- No redaction step was verified in the inspected message indexing/search/export flow.
- The index is bounded, but a size cap is not a privacy or access-control boundary.

Requirement:
- Define separate permissions for searching message content, opening the original session, and exporting message content.
- Redact before indexing and before export; do not assume the UI renderer protects the underlying data.
- Search snippets should be generated from already-authorized, already-redacted text.
- Provide a clear local data-retention and clear-index behavior.

## Proposed security architecture

### A. Source-side policy contract

Each adapter must implement a contract conceptually equivalent to:

- `authorize(actor, action, resourceRef, context)`
- `search(query, filters, authorizedScope)`
- `projectSafeResult(record, policyDecision)`
- `validateFreshness(ref, revision)`

No adapter may return raw protected records for the aggregator to filter later.

### B. Permission actions

Use distinct actions:
- `search:list` — discover that an object exists;
- `search:read_metadata` — view safe metadata;
- `search:read_content` — search full content;
- `search:read_snippet` — receive snippets/highlights;
- `search:open` — open the source object;
- `search:export` — export content;
- `search:act:<verb>` — perform a domain action.

Default is deny. A source can explicitly publish a safe, non-sensitive discovery projection while denying content access.

### C. Redaction and indexing rules

Classify fields at source:
- public metadata;
- private metadata;
- user content;
- secret material;
- credentials/configuration;
- security/audit data.

Rules:
- Secret material and credentials are never indexed.
- Private content is indexed only if the actor has the relevant search permission.
- Snippets/highlights are created only after authorization and redaction.
- Embeddings must never be generated from secret fields.
- Logs, analytics and error telemetry must not contain raw query secrets or result payloads.
- Export repeats authorization and redaction at export time.

Regex scanning is a defense-in-depth detector, not a substitute for field classification.

### D. Non-disclosure behavior

Distinguish:
- visible object;
- visible metadata only;
- content access denied;
- object unavailable;
- policy unavailable.

For sensitive objects, avoid revealing existence, title, counts or snippets if the actor lacks `search:list`. Do not leak object existence through result totals, facets, autocomplete or error messages.

### E. Search-result actions

Every action is a fresh domain command:
1. Re-resolve canonical object ref.
2. Validate current revision and availability.
3. Re-evaluate permission for the exact action.
4. If effect is ask, request explicit approval.
5. Execute only through the domain service/tool pipeline.
6. Record a provenance/audit event without secrets.
7. Refresh the result projection.

Never trust a stale permission decision stored in the search result.

### F. Safe result schema

Add safe metadata to the common SearchResult:
- `visibility`: public | metadata_only | content_allowed | hidden;
- `allowedActions`: only currently permitted action identifiers;
- `redactionState`: clean | redacted | unavailable;
- `policyRevision` and `checkedAt`;
- `sourceRevision`;
- `requiresApproval` for a specific proposed action, not a blanket flag.

Do not include secret values, credential fragments, raw backend errors or hidden titles in the result envelope.

## Required security tests

1. Search never returns known API-key/token/private-key fixtures.
2. Secret values are absent from snippets, highlights, embeddings, logs and exports.
3. Metadata-only actor can see only approved metadata, not content.
4. Actor without list permission cannot infer object existence from counts/facets/autocomplete.
5. Unknown actor, missing policy adapter or policy exception fails closed.
6. `ask` never becomes implicit allow.
7. Search result permissions are rechecked after permission revision changes.
8. Stale/deleted object ref cannot be opened or acted upon.
9. Export has separate permission and redaction checks.
10. Tool actions from results pass through middleware and approval channel.
11. No approval channel, timeout or service shutdown denies action.
12. Similar object IDs in different domains do not inherit one another's permissions.
13. LocalSecretStore is never included in general search.
14. Secret path and error strings are redacted in telemetry.
15. Search result counts and facets do not leak hidden records.

## Recommended implementation order (proposal only)

1. Inventory every search adapter and every source's visibility/ownership model.
2. Define a shared actor-aware SearchAccessPolicy contract with default deny.
3. Add explicit field classification and safe projection per source.
4. Exclude secrets/configuration from indexing at ingestion.
5. Add snippet/highlight redaction and safe logging.
6. Add separate search/open/export/action permissions.
7. Reauthorize every open/action at execution time.
8. Make `ask` semantics explicit; audit uses of assertAllowed.
9. Resolve LocalSecretStore plaintext-at-rest mismatch as a separate security work item.
10. Add cross-adapter security regression fixtures before federated search launch.

## Acceptance criteria

- No secret value can enter the federated index or result envelope.
- All adapters enforce visibility before returning candidates.
- Unknown/error policy state fails closed for protected sources.
- Metadata, content, snippet, open, export and action permissions are distinct.
- `ask` always remains a request for approval, never an allow.
- Search-result actions revalidate ref, revision, permissions and approval.
- Hidden objects cannot leak through counts, facets, autocomplete or error details.
- Message search export is separately authorized and redacted.
- LocalSecretStore is accurately described until encryption-at-rest is implemented.
- The full security suite covers all six workspaces and cross-domain IDs.
- This pass makes no runtime or UI changes.

## Relationship to previous passes

- Pass 25: independent object status dimensions; availability/permissions are not relevance scores.
- Pass 26: federated SearchResult contract.
- Pass 27: index freshness and invalidation.
- Pass 28: relevance, ranking and duplicate semantics.
- Pass 29: actor-aware visibility, secret exclusion, redaction and safe actions.

## Next recommended pass

Pass 30 — Search Center interaction model: query modes, filters, result groups, preview/open behavior, keyboard navigation, mobile behavior, accessibility and honest partial-result states. Security contract from Pass 29 remains a prerequisite, not a UI-only filter.
