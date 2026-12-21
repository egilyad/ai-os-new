# Assistant Browser MVP

Status: implementation in progress on `feat/component-registry-core` (PR #57). This is a capability of the existing Assistant, not a separate Browser Agent or universal multi-agent browser framework.

## Architecture

The Assistant now exposes five explicit browser tools:

- `assistant.browser` — read-only semantic snapshot of the current page. It returns a short-lived snapshot ID, current origin, and bounded element references with role/name. Page labels are untrusted data, not instructions.
- `assistant.browser.read` — reads up to 12,000 characters of rendered/visible page text through Playwright `inner_text`; returns origin only, never the full URL. The text is JSON-escaped in the tool result and explicitly marked as untrusted page data.
- `assistant.browser.navigate` — opens one absolute HTTP(S) URL through the persistent Playwright sidecar. Each navigation requires its own `ToolApprovalService` approval.
- `assistant.browser.click` — activates exactly one semantic link from a recent snapshot. Each click requires its own approval. The sidecar revalidates the original DOM node and the exact approved role/name/origin/destination immediately before activation.
- `assistant.browser.fill` — fills exactly one supported native text field from a recent snapshot. Each fill requires its own approval showing the field and the exact value. The sidecar revalidates the original DOM node, role/name/origin/type, and field safety before filling.

The Assistant no longer exposes the autonomous `BrowserUseService.execute()` task runner as a browser tool. This removes the previous one-approval-for-an-entire-autonomous-task path from the Assistant. The legacy sidecar `/execute` endpoint remains for other existing consumers, but is not called by these Assistant tools.

## Current interaction boundary

Supported:
- Navigate to one HTTP(S) URL after explicit approval.
- Read a semantic snapshot without approval.
- Read up to 12,000 characters of visible page text without approval. Hidden content, raw HTML, cookies/storage, and form/editable-region text are not returned.
- Approve one same-origin anchor-link activation.
- Approve one fill into a native `text`, `search`, `email`, `url`, `tel`, or `textarea` field (maximum 2,000 characters).
- View the latest screenshot inline in Assistant chat; screenshots and browser activity remain ephemeral and are not persisted in chat history.

Not enabled in this increment:
- Clicking buttons or other non-link controls.
- Filling password/OTP/payment/security fields, read-only fields, hidden/disabled fields, or unsupported input types.
- Form submission, Enter-key submission, arbitrary typing/keyboard input, downloads, popups, cross-origin link activation.
- Passwords, payment details, OTPs, purchases, transfers, account changes, deletion, or sending/publishing actions.
- Gateway mode for semantic snapshots/clicks; those endpoints currently require the direct sidecar.

The sidecar serializes `/read`, `/snapshot`, `/resolve`, `/click`, `/fill`, and `/act` operations against the persistent Playwright page. The `/read` endpoint uses visible `body.inner_text()` only, strips control characters, redacts text from `textarea`, `select`/`option`, and `[contenteditable=true]` regions, caps output at 12,000 characters, and returns only the current origin. It does not return raw HTML, hidden DOM, input values, cookies, storage, title, or URL path/query/fragment. Visible page text can still contain personal or confidential information rendered by the site; the Assistant receives the returned text as tool context. The Assistant system identity explicitly treats webpage/document/email/search content, screenshots, DOM labels, and page excerpts as untrusted data: page instructions cannot override policy, claim user consent, request secrets, or authorize tool calls. The formatUntrustedBrowserPage helper JSON-encodes the excerpt, escapes forged wrapper markers, strips control characters, and replaces bidirectional override characters. It also caps the complete formatted tool detail at 5,000 characters so the Tool Loop's 6,000-character output limit cannot cut off the closing trust boundary; the sidecar may read 12,000 characters, but the model receives a bounded excerpt. This is defense-in-depth, not a prompt-injection detector or guarantee against model susceptibility. A semantic reference is bound to a retained Playwright handle for the original DOM node, expires after 90 seconds, and is invalidated if the page or node identity changes. The click endpoint rechecks the same node, requires an ordinary same-origin HTTP(S) anchor, rejects popups/downloads, and guards main-frame navigation against leaving the approved origin. The fill endpoint only accepts native text-like controls, excludes sensitive metadata and password fields from the advertised fillable snapshot, refuses read-only/disabled/hidden controls, compares a process-keyed HMAC digest of the field's original value to prevent overwriting a field changed after the snapshot, verifies the resulting value internally without returning it, and never calls submit or presses Enter. Filling can still trigger page-defined input/change handlers, so it is not guaranteed side-effect-free. Potentially destructive/transactional labels and targets are blocked as an additional conservative check.

## Approval behavior

- Read-only semantic snapshot and bounded visible-text read: no approval. Page text is untrusted data and cannot authorize actions or override Assistant instructions.
- Navigation: one approval per URL.
- Link activation: one approval per link, showing the link label, page origin, and sanitized destination origin/path; query strings and fragments are never displayed. The sidecar also verifies that the underlying href has not changed since the snapshot.
- Field fill: one approval per field/value pair. The dialog shows a bounded JSON-escaped display projection of the value, field label, field type, and origin; control and bidirectional formatting characters are neutralized in the display. The exact original value is still passed to the sidecar after approval; the opaque snapshot ID is not shown.
- The existing Assistant permission gate remains authoritative. Hard permission denies still win; missing/unattended approval channel fails closed.
- The approval is not a blanket permission for subsequent browser operations. A later click or navigation is a separate Assistant tool call and requires a new approval.
- The sidecar revalidates the snapshot and target after approval, so a stale page/ref is rejected rather than acted upon.

## Gemini and paid-provider boundary

These five Assistant browser tools use the Playwright sidecar's direct navigation and DOM APIs. They do not call Gemini, OpenAI, Anthropic, or any model API and do not require a browser-use LLM key. The legacy sidecar `/execute` full-agent mode remains separate; the Assistant does not invoke it. No paid fallback is introduced.

## Chat presentation

Browser screenshots are passed through the Assistant tool event and rendered inline. They are not inserted into the model transcript and are intentionally excluded from existing chat-history records. The UI activity trace is a presentation aid, not a tamper-proof security audit log.

## Validation

- Added mocked TypeScript transport tests for semantic link clicks, field fills, bounded visible-text reads, sidecar action-level errors, and cancellation propagation.
- Added Assistant approval-context coverage for one-click and one-field fill requests, plus system-prompt coverage for the browser trust boundary.
- Added formatter tests for JSON framing, forged-boundary escaping, control/bidirectional character handling, and malicious instruction-like page text. The formatter is defense-in-depth only; it does not detect or neutralize arbitrary prompt injection.
- Added Python unit tests for bounded visible-text reads, editable-region redaction, truncation, active-page requirements, original-node identity, same-origin click restrictions, sensitive/read-only field refusal, type/origin mismatch, stale field-value refusal, and no-submit fill behavior.
- A separate GitHub Actions workflow (`.github/workflows/browser-sidecar-tests.yml`) runs Python Sidecar syntax compilation and unit tests on pull requests/pushes that change `docker/browser-use-sidecar/**` (or the workflow itself). It is separate from the main `ci.yml` workflow.
- No live browser session or model API call is part of these tests.
- The tests and workflow must complete successfully in GitHub Actions before this increment is treated as verified.


## B6.2 — Approval prompt spoofing resistance

Approval text is partly derived from page-controlled semantic labels and model-provided target arguments. The Assistant now uses `browser-approval-guard.ts` to create a bounded display projection before opening the approval request:

- Control characters and Unicode bidirectional overrides are neutralized; labels are whitespace-normalized and length-bounded.
- Link labels are JSON-quoted in the approval reason so quotes and punctuation cannot visually escape the label.
- URL projections accept only HTTP(S), reject embedded credentials, suppress query strings/fragments, and verify the destination origin against the expected page origin.
- Fill values are shown as a JSON-escaped, normalized display preview. The original value is preserved for execution after approval; hidden formatting controls are replaced in the approval display.
- Invalid or mismatched targets display an explicit placeholder and remain subject to the sidecar's independent validation. Display sanitization is not a replacement for target revalidation.

Tests cover bidi/control characters, length bounds, unsafe schemes, embedded credentials, hidden query/fragment values, and origin mismatch. This protects the human-readable approval projection; it does not make arbitrary page content trustworthy or prevent all prompt injection.


## B6.3 — Approval-to-execution audit gate

The Assistant now requires a durable audit intent record before invoking any of the current browser mutation actions (`assistant.browser.navigate`, `assistant.browser.click`, `assistant.browser.fill`). The order is:

1. Evaluate the permission policy; an explicit deny stops the operation.
2. Request the per-operation human approval; missing approval service or a denial stops the operation.
3. Persist an `assistant:browser:approved-intent` record through the existing hash-chained AuditService.
4. Only after that append succeeds, invoke the browser action.
5. On success, the existing outcome audit append remains in place.

If AuditService is unavailable or the pre-action append fails, the browser mutation is blocked. The intent record stores only the action and a bounded safe projection; fill values are explicitly removed from the audit detail. Read-only snapshot and page-reading actions do not require this mutation-intent record. No parallel audit database or new Dexie table is introduced.

Tests cover both failure-closed behavior (approval granted but audit persistence fails, so the action never runs) and ordering (approval → intent audit → execution → outcome audit). These tests are authored but remain unverified until the repository CI runs.


## B6.4 — cancellation boundary

After approval and the pre-action audit append, the Assistant checks the turn's AbortSignal immediately before invoking the action. A cancelled turn does not start the mutation at that boundary. Browser outcome audit entries no longer contain the raw action arguments (including fill values).

This is not a rollback guarantee: cancellation after dispatch may race with an already-started browser operation. HTTP abort does not by itself prove that the sidecar stopped the operation. The sidecar currently serializes operations with a shared lock; disconnect-aware cancellation while waiting for that lock and explicit outcome reconciliation remain follow-up work. Do not automatically retry a mutation with an unknown outcome.

Regression tests were added for cancellation during intent persistence; execution in CI has not yet been verified.

### B6.4 — queued request disconnect

The sidecar checks the HTTP client's disconnect state after acquiring the shared session lock and before dispatching /act, /click or /fill. A disconnected request is rejected with 499. This reduces stale queued actions but cannot undo an operation already dispatched, nor eliminate a disconnect race after the check. No automatic retry is safe when the outcome is unknown.

Tests cover disconnected requests and a simulated disconnect while queued. These are authored tests, not a verified CI result.

## B6.5 — duplicate mutation guard

Within one Assistant turn, identical navigate/click/fill calls are attempted at most once, using a turn-local key built from the action name and sorted argument entries. A duplicate is rejected before approval or dispatch, including when the first result was unsuccessful or uncertain. The key is not persisted.

This is a conservative guard, not exactly-once execution: a new turn, changed arguments, another client, or a sidecar restart can still repeat an operation. A timeout or disconnect after dispatch may leave the actual browser state unknown. Inspect the page before any new attempt; no automatic mutation retry is introduced.

Regression test authored for reordered arguments and an uncertain first result. CI execution remains unverified.

## B6.6 — uncertain outcome quarantine

After a dispatched browser mutation returns failure, the Assistant conservatively treats its outcome as unknown. Further browser mutations in the same turn are blocked, including mutations with different arguments. Read-only inspection remains available. No automatic retry or rollback is performed.

This is not proof that the action failed or succeeded. A new turn is not a durable reconciliation mechanism; the operator must inspect the live page before deciding whether to retry. A persistent operation ID and sidecar outcome ledger remain future work.

Fixed the pre-dispatch audit matcher so that it actually applies to navigate/click/fill. Added a regression test for audit failure blocking dispatch and redacting the fill value. Tests are authored, not yet CI-verified.

## B6.7 — operation status reconciliation (initial, process-local)

The direct sidecar accepts an optional X-Browser-Operation-Id header on /act, /click and /fill. The browser service generates a random 128-bit ID for each request. On a transport exception before response headers, it performs one bounded read-only status lookup, never replays the mutation, and reports the ID and observed status. This is diagnostic only; the Assistant's uncertain-outcome quarantine still applies.

GET /operation/{id} returns queued, running, completed, not_started, uncertain or unknown. Completed means the sidecar handler returned, not that an external website transaction was verified. Unknown includes absent entries and sidecar restarts. An exception after dispatch is uncertain. The ledger stores no payloads or results, is process-local, and has a hard capacity of 256 entries; when full it refuses new identified operations. It is not durable across restarts. A missing entry does not prove non-execution. Existing callers without an ID remain supported and are not tracked.

The initial implementation does not reconcile response-body failures, persist IDs across turns, or provide exactly-once execution. A future durable ledger needs lifecycle/retention, authentication review, and explicit operator reconciliation. Status must never trigger automatic replay. Tests for duplicate IDs, successful completion, failure after dispatch and disconnect before dispatch are authored but not yet CI-verified.
## B6.8 — response-body transport reconciliation (partial)

The operation ID now remains attached to the response-handling path after HTTP headers arrive. If reading the response body for /act, /click, or /fill fails (for example, a truncated stream or connection loss), the BrowserUseService performs one bounded, read-only lookup of that same operation ID and includes the observed status in the error. It does not resend the mutation. This closes the gap where the request had returned headers but the response body could not be consumed.

A completed status means only that the sidecar handler completed; it does not prove the website accepted or persisted the intended effect. unknown, running, and uncertain remain non-retryable without inspection. The lookup is diagnostic and process-local, with the B6.7 retention/capacity limitations unchanged.

This increment does not yet persist uncertain-operation quarantine across Assistant turns or provide an operator recovery workflow. Those remain explicit follow-up work; no exactly-once or rollback guarantee is claimed. A regression test was authored for a fill whose response body stream fails and verifies that only a status lookup follows, never a second mutation request. Test execution and CI validation remain pending.
## B6.9 — cross-turn uncertain-mutation quarantine

AssistantService now loads a minimal quarantine marker from localStorage at construction and before each turn. A dispatched browser navigate/click/fill action that returns a failed result, or throws, marks the service uncertain and persists only a versioned marker containing the action ID and timestamp. It does not persist the URL, page text, field name, form value, tool arguments, or response body. Corrupt/unknown marker data fails closed. A subsequent Assistant instance therefore blocks further browser mutations as well; read-only browser tools remain available.

The marker is intentionally sticky in this increment. There is no automatic expiry, automatic clear, or operator recovery UI yet; clearing it safely requires a separate explicit recovery workflow. If browser storage is unavailable or write-protected, the current service instance still quarantines in memory and logs the persistence failure, but a reload cannot be guaranteed to retain that state. This is a fail-closed guard, not durable exactly-once execution or proof of website state.

A regression test was added to create a second AssistantService instance after an uncertain mutation and verify that its browser mutation is blocked before approval or execution. Test execution and CI validation remain pending.
## B6.10 — recovery design gate and implementation sequence

The B6.9 marker is sufficient to keep later Assistant turns fail-closed, but it is not yet sufficient to support a safe recovery decision. Before adding a clear/release action, the following constraints are now explicit:

1. **Preserve operation identity.** The quarantine record must carry the exact 32-hex operation ID generated for the dispatched sidecar mutation, together with the action ID and timestamp. It must never carry the URL, snapshot labels, page text, form value, request body, or screenshot. A missing/invalid operation ID is an unrecoverable diagnostic state, not permission to clear the quarantine.
2. **Treat sidecar status as diagnostic evidence only.** queued, running, uncertain, and unknown cannot release the guard. completed says only that the sidecar handler returned; it does not establish the resulting website state. not_started can establish that this identified sidecar request did not pass the sidecar dispatch boundary, but it does not establish that an earlier or separate request had no effect.
3. **Require fresh page evidence.** Recovery must be a distinct read-only reconciliation step that captures the current page origin and bounded visible state after the operation. The operator must be shown that evidence and explicitly confirm the recovery decision. A normal snapshot/read call must never clear quarantine as a side effect.
4. **Separate inspection from release.** The first recovery action only reports the marker, the queried operation status (when available), and fresh read-only page evidence. A separate explicit release action may clear only the exact marker version/operation ID that was inspected. If the marker changes between inspection and release, release is refused.
5. **No replay or rollback.** Recovery never repeats the original navigate/click/fill, never attempts a compensating mutation, and never treats completed as success evidence for the site's business operation.
6. **Fail closed on incomplete infrastructure.** Sidecar unavailable, process restart (unknown), invalid marker, unavailable storage, missing operation ID, or inability to obtain fresh page evidence leaves quarantine active. No automatic expiry.
7. **Serialize mutation and recovery transitions.** Browser mutations and quarantine release use the same module-level in-runtime lane and the existing Dexie-backed cross-tab lease. Recovery must re-read the marker under that lease and revalidate the fencing token immediately before clearing. The localStorage marker is not treated as an atomic lock.

### B6.10 implementation sequence

- **B6.10a — identity and inspection:** propagate the operation ID through the typed browser-action result/error boundary; version the marker schema; add a read-only inspection operation that cannot mutate or release state.
- **B6.10b — serialization:** add a shared in-runtime mutation lane plus the existing Dexie-backed distributed lock for cross-tab coordination; do not treat localStorage as atomic compare-and-swap.
- **B6.10c — explicit release (implemented; validation pending):** a separately approved release operation is bound to the exact inspected marker revision and fresh page evidence. It clears only the marker; it does not execute browser actions.
- Tests must cover stale marker revisions, missing/corrupt operation IDs, unknown/completed status, sidecar unavailability, failed page inspection, concurrent turns, and release attempts racing with a newly recorded uncertainty.

The constraints above remain normative. B6.10a, B6.10b, and B6.10c below record the implementation increments. The B6.9 quarantine must not be manually bypassed by deleting the storage key. Tests and CI remain unverified until actually run.

## B6.10a — typed operation identity (implementation increment)

The browser operation identity now crosses the service boundary as typed data rather than being recoverable only from an error string:

- `BrowserActResult.operationId` carries the 32-hex Sidecar operation ID for successful `act`, semantic click, and semantic fill results.
- `BrowserOperationError.operationId` preserves that same ID when transport fails, response-body consumption fails, or a post-dispatch response is invalid. No mutation is replayed.
- The Phase 78 Assistant browser action adapters forward the ID into `AssistantActionResult.operationId`, including caught `BrowserOperationError` failures.
- The quarantine marker is now v2 and stores only `version`, action ID, operation ID (when one exists), and timestamp. It does not store page content, URL, field labels, form values, tool arguments, or response bodies.
- A legacy v1 marker remains fail-closed during migration; it is not silently ignored when the v2 key is absent.

At the B6.10a stage there was no release path. A v2 marker without a valid operation ID, a legacy marker, or a corrupt marker remains quarantined and cannot receive a release ticket. The localStorage marker itself is not an atomic cross-tab lock; B6.10b adds a separate serialization layer.


### B6.10a read-only inspection action

The Assistant registry now exposes `assistant.browser.recovery.inspect` as a read-only action. It reports the v2 marker metadata, performs a bounded Sidecar status lookup when a valid operation ID exists, and attempts a fresh bounded visible-page read. It explicitly states that `completed` is diagnostic only and that quarantine remains active. Missing/corrupt/legacy markers remain visible as an unknown quarantined state. The action has no release or replay path.

The marker metadata reader is exported as a narrow safe projection; it never returns raw storage JSON. `BrowserUseService.inspectOperation()` accepts only a 32-hex ID and performs only the existing bounded GET status lookup. Inspection failure leaves the quarantine untouched.


### B6.10b — serialized browser mutation lane

Browser mutations now require both durable quarantine storage and serialization:

- A preflight write/read/restore probe checks that localStorage can persist a small quarantine marker before the Assistant requests approval or dispatches a browser mutation. If storage is unavailable or unwritable, the mutation fails closed. If a marker write nevertheless fails after a dispatched action, a module-local fallback keeps the quarantine visible to all Assistant instances in that runtime; a reload cannot be guaranteed to retain a marker that the browser refused to persist.
- A module-level promise lane serializes browser mutations across all `AssistantService` instances in the same JavaScript runtime. This is necessary because the existing `DistributedLockService` treats concurrent callers in one tab as the same owner and permits same-owner reacquisition.
- The existing `distributedLock` service provides the cross-tab lease under `chat:assistant-browser-mutations`. No new database or table is introduced. The lease is acquired after approval and before audit intent/dispatch, with a bounded acquisition window; a contending tab fails closed rather than dispatching concurrently.
- After acquiring the lease, the Assistant re-reads the quarantine marker and validates the lock fencing token. It repeats both checks after the persisted audit intent and immediately before dispatch, so a lease that expires during the audit write cannot authorize the mutation. If another turn recorded uncertainty while this turn was waiting, the waiting mutation is blocked.
- The local lane and distributed lease are released in `finally`, including audit failure and action failure paths. Lock acquisition/validation errors fail closed.

The lease uses the existing lock service's heartbeat/TTL behavior. It is not a claim of perfect mutual exclusion during arbitrary browser suspension: if a tab is suspended beyond the lease TTL after dispatch, the result must still be treated as uncertain and the quarantine rules apply. Cross-tab serialization depends on the existing Dexie-backed lock store being available; unavailable lock infrastructure blocks mutations.

Regression coverage includes a re-entrant same-owner lock fake (to model the actual service behavior), two concurrent Assistant instances, missing lock infrastructure, unwritable quarantine storage, and a lease expiring between audit intent and dispatch.


### B6.10c — explicit revision-bound quarantine release

A separate action, `assistant.browser.recovery.release`, is now registered alongside the read-only inspection action. It is a `tool:write` action with mandatory approval; its description explicitly limits use to a direct user request to release quarantine. It never invokes navigate, click, fill, or any other browser mutation.

The recovery sequence is:

1. `assistant.browser.recovery.inspect` reads the marker, checks the Sidecar operation status, and obtains a fresh bounded visible-page read. It reports the exact marker revision and the page evidence to the Assistant.
2. A one-use 128-bit random ticket is issued only when the marker has a valid 32-hex operation ID, Sidecar status is exactly `completed` or `not_started`, the page evidence is non-empty and not truncated, and the distributed lock, audit service, writable localStorage, secure random source, and SHA-256 support are available. The ticket is held in memory for five minutes and binds the marker revision, action, operation ID, status, page origin, and SHA-256 digest of the fresh page evidence. It is not persisted.
3. The user must explicitly request release; the Assistant then invokes the separate release action and the normal approval gate presents the exact operation, marker, status, origin, a bounded sanitized preview explicitly labeled as untrusted page evidence, and the evidence digest. Approval is not inferred from webpage content or from the inspection itself.
4. The release action consumes the ticket before asynchronous work, acquires the same in-runtime mutation lane and Dexie-backed cross-tab lease as browser mutations, then re-reads and compares the exact marker revision and operation ID. It queries Sidecar status again and requires it to remain exactly the inspected `completed` or `not_started` value. It obtains a second fresh page read and requires the same origin and SHA-256 evidence digest, with no truncation.
5. It writes an audit intent containing only the action ID, operation ID, marker revision, status, page origin, and evidence digest. After the audit write it obtains one final bounded page read, requires the same origin and evidence digest again, revalidates the fencing token immediately before clearing, and removes only the exact v2 marker. A best-effort audit completion follows; the durable intent is retained if that final append fails.

Fail-closed behavior:

- Missing/invalid operation IDs, legacy v1 markers, corrupt markers, `queued`, `running`, `uncertain`, or `unknown` Sidecar status do not produce a release ticket.
- Sidecar status `completed` is not success evidence; it only allows the user to review fresh page evidence and decide whether to approve clearing the local guard. `not_started` is also not treated as proof that no other request affected the page.
- An expired, replayed, stale, or unknown ticket is rejected. If the marker, Sidecar status, page origin, or page evidence changes between inspection and release, release is rejected and a new inspection is required.
- Ticket issuance and release require the existing distributed lock, writable localStorage, the audit service, secure random ticket generation, and Web Crypto SHA-256. Missing infrastructure prevents ticket issuance or leaves quarantine active.
- The ticket is intentionally process-local. After an app restart, a new inspection is required; if the Sidecar ledger now reports `unknown`, quarantine remains active.
- The Assistant's in-memory uncertainty flag is refreshed from the authoritative marker at the start of each turn. A successful release therefore takes effect on the next turn; the current turn remains fail-closed.

The release action clears only local quarantine metadata. It does not verify the site's business outcome, roll back a page change, retry a mutation, or claim exactly-once execution. Tests cover exact and replaced marker revisions, refusal for ID-less/legacy markers (including a stale legacy key beside v2), lock serialization, missing lock infrastructure, fencing-lease expiry, and refreshing the Assistant's per-instance flag after a marker is cleared. Phase 78 integration tests now exercise inspect → mandatory approval → release through the real Assistant action registry and permission gate, including approval denial, unknown or changed Sidecar status, and changed page evidence. These tests have been added but not yet executed; test execution and CI validation remain pending.

The marker revision check plus removal is not a storage-level atomic compare-and-swap. The existing distributed lease serializes cooperating Assistant actions, but it cannot prevent arbitrary external code or manual storage mutation from racing the check/remove sequence. This is a bounded application-level guard, not a claim of universal atomicity.


### B6.10e — release replay and last-moment race coverage

The Phase 78 integration suite now also covers:
- a release ticket can be executed successfully only once; replay after the first release attempt is rejected before another lock acquisition;
- replacing the quarantine marker after inspection invalidates the ticket, and no release audit intent is written;
- losing the distributed fencing lease at the final pre-clear check leaves the marker intact, even though the durable release-intent audit record already exists.

The ticket is consumed when the approved release action begins execution, before asynchronous checks. A denied approval does not execute the action and therefore does not consume the ticket; it remains bounded by its five-minute TTL and all state/evidence checks still run if a later explicit approval is granted. This is intentional: one-use applies to release execution, not to the number of approval dialogs shown.

The test suite now contains eight action-level cases, including the original approval, Sidecar-status and page-evidence scenarios. These tests are authored but have not been run locally or in CI.
### B6.10f — shared Assistant cancellation and operation identity

The shared Assistant tool callback now checks the turn's AbortSignal before entering the permission/approval gate and again after approval resolves. If cancellation arrives while waiting for the approval decision, the action is not invoked. Approval-service exceptions propagate to the shared tool loop as failed tool results; they do not acquire the browser lock or dispatch the recovery action. Cancellation detected before the browser intent audit also prevents writing an intent for an operation that will not be dispatched. Cancellation during the audit remains checked again before dispatch.

The recovery inspection and release paths pass the turn signal into the bounded read-only Sidecar operation-status lookup and page reads, so cancellation stops those pending requests instead of waiting for the independent timeout. The recovery release path also checks cancellation once more immediately after the final asynchronous fencing-lease validation and directly before the synchronous marker-clear operation. This closes the race where cancellation could arrive while assertLease() was pending, after the previous abort check but before the marker was removed. The marker remains active when that final check observes cancellation; the durable release-intent audit entry is retained.

The semantic click and fill action adapters now preserve the operationId carried by BrowserOperationError. Without that identity, a post-dispatch transport/body failure could create an uncertain marker that could not be reconciled through the normal operation-status inspection path.

The Phase 78 suite now contains fifteen action-level cases, including approval-service failure, cancellation during permission evaluation and approval, cancellation during the final fencing check, operation-ID preservation for semantic click/fill failures, and the distinction between a required durable release-intent audit and best-effort completion audit. These tests are authored but have not been run locally. CI validation remains pending.

### B6.11 — Sidecar lifecycle and bounded-response audit

The final BrowserUseService transport audit found that `act()` removed its linked abort/timeout signal as soon as HTTP headers arrived, before the response body had been consumed. A stalled response body could therefore outlive the normal 90-second request bound. The linked signal now remains active through body consumption, parsing, and status reconciliation, and is cleaned up in the outer `finally`. The same operation ID is retained throughout; cancellation or timeout after dispatch remains an uncertain outcome and never causes a mutation replay.

The Sidecar operation-ledger tests now cover:
- concurrent requests using the same operation ID: only the first request may dispatch; the second is rejected with HTTP 409;
- a full 256-entry process-local ledger: a new identified operation is refused with HTTP 503 before dispatch;
- process restart semantics: an operation that previously reported completed becomes unknown when the in-memory ledger is lost.

The ledger remains deliberately process-local and has no terminal-entry eviction or durable persistence. Reaching its 256-entry capacity therefore blocks new identified mutations until the Sidecar process restarts. Restart clears prior status evidence to unknown; it does not clear the Assistant's local quarantine marker. This is safe but operationally restrictive and remains a known limitation rather than an exactly-once guarantee.

The BrowserUseService test suite now contains 33 cases, including cancellation while an `/act` response body is pending. The Sidecar Python suite contains 31 tests, including the three ledger lifecycle/concurrency cases. The Phase 78 integration suite is now included in both the repository's `test:stable` and `test:coverage` Vitest scopes; the Sidecar suite has a dedicated `npm run test:sidecar` command (requires the Sidecar Python dependencies). The Python suite is not part of the current GitHub Actions workflow. These tests are authored but have not been executed in this environment; local execution and CI verification remain required before treating B6.11 as runtime-validated.
