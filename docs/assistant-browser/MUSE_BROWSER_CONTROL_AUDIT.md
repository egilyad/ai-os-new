# Muse Browser Control — Comparative Audit

Date: 2026-12-21
Status: research and design audit; no runtime behavior changed by this document.
Scope: improve the existing SuperAgents OS Assistant browser capability. This is not a proposal for a separate Browser Agent or universal multi-agent browser framework.

## Reference implementation

Repository: [wlsdks/muse-agent](https://github.com/wlsdks/muse-agent)
Inspected browser package paths:
- `packages/browser/src/controller.ts`
- `packages/browser/src/puppeteer-controller.ts`
- `packages/browser/src/browser-tools.ts`
- `packages/browser/src/browser-read-tools.ts`
- `packages/browser/src/browser-act-tools.ts`
- `packages/browser/src/matcher.ts`
- `packages/browser/src/page-content-guard.ts`
- browser tool, controller, and page-content-guard tests.

## Muse design findings

### 1. Controller boundary
Muse browser tools depend on a controller contract rather than Puppeteer directly. The Puppeteer/CDP implementation is an adapter. This separates tool semantics from browser transport and makes the controller replaceable and mockable.

### 2. Structured page representation and references
The browser snapshot extracts visible/interactable elements with semantic roles, accessible names, labels, links, and stable-for-the-snapshot references. Tool calls can address an element by a human-readable target or reference. Matching is deterministic and considers exact/normalized text, role, and ambiguity. An ambiguous target is refused rather than guessed. The implementation also accounts for Shadow DOM and same-origin frames in its page traversal.

Important nuance: this is a purpose-built DOM/accessibility-oriented snapshot, not simply a raw dump of the browser's native Accessibility Tree.

### 3. Read and act are distinct capabilities
Read/navigation tools are separate from mutating actions. Click, type, fill, upload, and dialog decisions pass through action-level approval gates. Form filling validates all requested fields before applying changes; submission is a distinct action and requires its own approval. Keyboard Enter is not allowed to bypass the approval gate for form submission.

### 4. Action budget and authority receipt
Mutating actions can share a per-task action budget. Refused/held/failed/performed actions are represented explicitly; the system does not silently proceed after a denied gate or exhausted budget.

### 5. Untrusted page-content boundary
`page-content-guard.ts` escapes forged page-boundary markers before wrapping page text, neutralizes selected instruction-override patterns and Markdown link/image constructs, and defangs element names. This is defense-in-depth, not a complete prompt-injection solution. Muse includes unit/assembly coverage and a real-Chrome injection evaluation path.

### 6. Persistent browser lifecycle
The Puppeteer controller owns browser startup, connection, page lifecycle, snapshots, waits, dialogs, and cleanup. The tool layer does not need to know the mechanics of CDP/Puppeteer.

## SuperAgents OS current implementation audit

Inspected on branch `feat/component-registry-core`, PR #57:
- `src/kernel/services/browser/browser-use-service.ts`
- `src/kernel/service-registration/phase78-assistant.ts`
- `src/kernel/services/assistant/assistant-service.ts`
- `src/kernel/contracts/assistant.ts`
- `src/kernel/events/registry-groups/event-registry-group-1-session-binding.ts`
- `src/stores/assistant-store.ts`
- `src/components/Assistant/AssistantPanel.tsx`
- `docker/browser-use-sidecar/server.py`
- `docs/assistant-browser/ASSISTANT_BROWSER_MVP.md`

### What already exists
- One Assistant action, `assistant.browser`, registered through `AssistantActionRegistry`.
- Existing `BrowserUseService` transport supports direct sidecar and gateway execution.
- Playwright sidecar supports a Gemini-only full-agent path; explicit OpenAI/Anthropic configuration is rejected. No paid fallback is intended.
- Task-level `ToolApprovalService` approval is mandatory; hard permission denial still wins.
- Assistant cancellation is propagated to sidecar/gateway HTTP requests.
- Screenshot preview is carried separately in the UI event/store and excluded from persisted chat history and model transcript.
- A conservative task-level blocklist prevents several high-impact task categories.

### Material gaps versus Muse
1. **Task-level approval, not action-level approval.** One approval currently authorizes the entire autonomous browser task. The sidecar's `browser_use.Agent.run()` can perform multiple clicks/typing actions inside that approved task without asking the Assistant's approval service again.
2. **No typed browser controller contract at the Assistant boundary.** `BrowserUseService.execute()` returns `actions?: unknown` and `finalState?: unknown`; the Assistant treats the sidecar as an opaque autonomous executor.
3. **No deterministic semantic target resolution owned by SuperAgents OS.** Element matching and ambiguity refusal are delegated to the external browser-use package, not enforced by a local, testable OS contract.
4. **Page content is not guarded by an OS-owned deterministic injection boundary.** The sidecar/model path may consume untrusted page content; the Assistant currently has no equivalent of Muse's explicit page-content guard.
5. **Action output is currently returned to the model as raw-ish detail.** `phase78-assistant.ts` serializes `result.actions` into `actionsText`, and `AssistantService` appends `result.detail` to the tool response. This is separate from screenshot handling, but it means the action log is not UI-only. It can also expose noisy or untrusted page-derived strings to the model.
6. **No OS-owned per-task mutation budget.** `maxSteps` limits the external agent's total steps, but there is no separate local budget for clicks, typing, form fills, or dialog decisions.
7. **Task regex is not a sufficient security boundary.** It checks the user's natural-language task, not the actual browser action about to execute. A seemingly harmless read task can encounter a page that prompts the agent to perform a high-impact action.
8. **Browser lifecycle and live takeover are not exposed as a typed Assistant session.** Current UI shows the final screenshot, not an ongoing session state or explicit pause/takeover contract.

## Recommended target architecture

Keep the existing Assistant, EventBus, ToolApprovalService, BrowserUseService transport, Playwright sidecar, and Gemini-first/free-tier policy. Do not add a second agent, new database, or a universal browser framework.

Introduce a small OS-owned semantic control boundary:

```text
Assistant
  -> Assistant Browser Tools
      -> Browser Policy / Approval Gate
      -> Browser Session Controller (typed contract)
          -> existing Playwright sidecar / browser session
```

The controller contract should expose only the operations needed by the Assistant:
- `open(url)`
- `snapshot()` — bounded structured page text and interactable elements
- `click(targetRef)`
- `type(targetRef, text)`
- `fill(fields)` — validate every field before any mutation
- `scroll(direction, amount)`
- `wait(condition)`
- `back()` / `forward()`
- `screenshot()`
- `close()` / cancellation

The contract should not expose arbitrary page JavaScript evaluation to the model.

### Policy rules
- Read-only operations can be allowed by the current task approval, subject to URL/SSRF policy.
- Each mutating operation is checked immediately before execution, using the exact target and action.
- Submission, sending, publishing, deletion, payment, transfer, account/security changes, and file upload remain denied in the initial rollout; later support would require separate narrowly scoped approvals.
- A denied/failed approval or exhausted budget means no browser mutation.
- Ambiguous element matching means refusal and a fresh snapshot/clarification, never best-guess execution.
- Page content is explicitly marked untrusted and deterministically escaped/defanged before it enters model context.
- Browser logs shown in the UI are sanitized metadata; raw page text, secrets, cookies, query tokens, and full tool payloads are not copied into a durable journal by default.
- Screenshots and activity are ephemeral unless a separate retention policy is explicitly designed.

## Phased implementation plan

### B2 — Browser control contract and response normalization
- Define typed snapshot, element reference, browser action, action outcome, and session state contracts.
- Replace `actions?: unknown` / `finalState?: unknown` at the Assistant boundary with validated normalized records.
- Keep the current sidecar transport working; do not yet replace the full-agent path.
- Separate UI activity metadata from model-facing tool output. The model should receive a concise safe outcome, not serialized raw action objects.
- Add unit tests for malformed sidecar output, untrusted strings, URL sanitization, and ephemeral UI-only activity.
- Preserve the current screenshot behavior.

### B3 — Deterministic semantic read tools
- Add bounded `open` and `snapshot` through the controller.
- Produce role/name/ref snapshots and deterministic target resolution.
- Reject stale or ambiguous references.
- Add FakeController tests and a real-browser smoke test.

### B4 — Action-level policy and execution
- Add click/type/fill/scroll/wait/back/forward as separate Assistant tools over the same session.
- Enforce policy and action budget immediately before each mutation.
- Validate all fill targets before applying any field.
- Keep form submission and high-impact actions disabled.
- Add adversarial tests proving a denied action causes zero browser calls.

### B5 — Page-content guard
- Add a deterministic, bounded untrusted-page-content wrapper to all browser-derived text and accessible names before they enter model context.
- Test forged boundary tags, instruction-override strings, Markdown link/image exfiltration patterns, long inputs, and false-positive behavior.
- Treat this as defense-in-depth; do not claim complete prompt-injection prevention.

### Later phase — Live browser state and user takeover
- Render current URL/title, current step, pending approval, and latest screenshot in Assistant chat.
- Support pause/cancel and explicit user takeover/return.
- Do not add a separate Browser Agent panel unless later evidence requires it.

## Constraints and non-goals
- Gemini-first; no paid OpenAI/Anthropic fallback.
- No live API calls in tests.
- No new Dexie tables in these phases.
- No universal browser capability for every agent.
- No separate Browser Agent identity or BrowserAgentPanel.
- No password, payment, OTP, or secret handling in the initial rollout.
- Do not claim tests passed until an actual local or CI run confirms them.

## Audit conclusion

Muse's strongest transferable idea is not its choice of Puppeteer. It is the **deterministic semantic control layer between the model and the browser**: structured snapshots, explicit references, ambiguity refusal, per-action authority checks, action budgets, and a guarded untrusted-content boundary.

SuperAgents OS should preserve its existing Assistant and transport, then gradually move control authority from the opaque autonomous sidecar into a small typed OS-owned browser controller. B2 should begin with contract/normalization and removal of raw action-log leakage from the model transcript; B3–B6 can then add semantic control, safety, and live takeover without a large rewrite.

## B2 implementation progress — first safety boundary

Commit: `05adad076084c9730c707f3305542d04b275e0b5`

The Assistant browser action no longer serializes sidecar `actions` or `finalState` into its model-facing `detail`. Those values can contain untrusted page text, sensitive URL parameters, or other opaque runtime data. The model now receives only a concise outcome summary containing the execution transport, action count (when available), and screenshot availability.

This is an intentionally narrow first B2 change. It does not yet expose sanitized activity to the UI. The next B2 increment should introduce a bounded typed activity record, validate it at the event boundary, and keep it ephemeral (not persisted and not appended to the model transcript).

Validation status: source change committed; local tests have not been run. GitHub Actions status must be checked against the resulting head commit before claiming validation.

### B2 increment — ephemeral browser activity projection

The Assistant now projects sidecar history into a bounded `BrowserActivityStep[]` for the live chat UI:
- Only recognized navigation URLs and conservative action identifiers are represented.
- Navigation displays the HTTP(S) origin only; path, query, fragment, and credentials are never exposed.
- Arbitrary page text, selectors, final-state strings, and opaque sidecar objects are not copied into the activity projection.
- Event schema validates each item and caps the list at 50.
- The store and chat panel render the activity as a collapsible list.
- Activity and screenshots are excluded from `toChatEntry()`, so neither is persisted in Dexie chat history.
- Activity is a presentation trace, not a security audit log and not proof that a browser action had the intended effect.

Validation status: implementation committed in small increments; no local typecheck/tests have been run. GitHub Actions must be checked for the latest head before claiming test results.


### B2 increment — read-only semantic snapshot groundwork

Commits:
- `2ebac27640afde03dfd7bb8dd3871305b1f0d95d` — sidecar `POST /snapshot`.
- `61c8febbfefd078dafcb4ad50b65134bda6bb6b8` — typed `BrowserUseService.snapshot()`.
- `77502d7873cfbac3459443f9bb55733b6a40175c` — service validation/cancellation tests.

The existing persistent Playwright page now has a read-only `/snapshot` endpoint. It returns a request-scoped snapshot ID, the current HTTP(S) origin only, and at most 200 visible/interactable semantic entries with temporary `eN` refs, role, bounded accessible name, and disabled state.

Data intentionally omitted: raw HTML, input values (including password fields), cookies, arbitrary attributes, URL path/query/fragment, and page title. Element names are explicitly marked `untrusted: true`. The sidecar validates the current page URL against the same SSRF/allowed-domain policy before returning a snapshot. The TypeScript service validates and bounds the response and propagates cancellation.

Important boundary: these refs are currently **read-only and non-actionable**. They are stored server-side for a short period and revalidated against the same persistent page by exact role + accessible name. Missing or multiple matches are refused. This is not yet a durable DOM identity: if the page replaces an element with a different element having the same unique role/name, the resolver cannot prove that it is the original node. Snapshot content is not yet exposed to the Assistant model or chat UI; doing so waits for a stronger DOM-identity boundary and page-content guard. The endpoint uses the existing `/act` persistent page, not the autonomous `/execute` browser-use agent session. Gateway mode does not expose this endpoint yet.

Validation status: tests were authored but have not been run locally or in GitHub Actions. No live browser or Gemini API call was made.


Follow-up hardening commits:
- `60b99f0d001c0300614fcb33f002f591825c7661` — validate the current page URL/allowlist and normalize accessible-name whitespace.
- `017806222382bde3ba49b04731ccf0bd001465b4` — correct endpoint path construction and temporary-ref validation.
- `65180f4b5140d7cf0edb2068fdd77298ee6052f3` — require a UUID-shaped snapshot ID, an exact HTTP(S) origin, bounded role identifiers, and unique element refs.
- `0054fb5a4976c6b7955bd57dcbe3b3c447626d20` — add malformed metadata rejection coverage.

The TypeScript client rejects malformed snapshot metadata, non-origin URL strings, oversized lists, invalid/duplicate refs, invalid roles, and overlong names. It does not trust the sidecar's `untrusted` flag; it marks accepted names as untrusted itself.


### B2 increment — short-lived semantic reference revalidation

Commits:
- `319bff2ad69f83abc560f97acf7600f97ad84148` — sidecar reference registry and `POST /resolve`.
- `af580af06749fa6464e10cc85739b1811d451d43` — typed `BrowserUseService.resolveRef()`.
- `964a4340d35e646caccffcd02bd06a276ccdbf2d` — success and stale-reference transport tests.
- `0b2e7b185b134d7b4e9ebb5913d0105a3ab21e3b` — regex/path validation correction.

Each snapshot now creates a short-lived server-side reference registry (90-second TTL, maximum 10 snapshots). A ref can be revalidated only against its originating snapshot and current persistent page. The sidecar checks the same page instance and URL, applies the current SSRF/domain policy, then resolves the target by exact role + accessible name. If the target is missing or more than one element matches, the snapshot is invalidated and the request is refused; hidden or disabled targets are also refused. The TypeScript client validates the response and propagates cancellation.

This is deliberately **validation only**: `/resolve` does not click, type, focus, or otherwise mutate the page. It is not yet a durable element handle: if the DOM changes but an identical unique role/name remains, Playwright may resolve that matching element. The next hardening increment should use a browser-owned element identity/DOM mutation generation and then add a narrowly scoped click operation behind a fresh per-action approval. No action is currently wired to the Assistant model.

Validation status remains: authored tests have not been run locally or in GitHub Actions. No browser session or Gemini request was started.


Additional client/test commits:
- `0b2e7b185b134d7b4e9ebb5913d0105a3ab21e3b` — corrected semantic ref and sidecar path regexes.
- `af34757bfcd748faa19f45feefc3130889d6e21e` — documented the current role/name revalidation boundary and its identity limitation.
- `33e5c03588a628d456d6127585d59ed5fb762040` — rejects malformed refs before making a sidecar request.

The resolver intentionally remains read-only. It does not authorize or perform a mutation; a later action endpoint must revalidate and act atomically under the same browser-session lock, with an Assistant approval immediately beforehand.

### B2 increment — original DOM-node identity

Commits:
- `4ce5b707788e97eae66bf37b8e4b65b184c90e9e` — snapshot refs now retain Playwright `ElementHandle` objects for the exact DOM nodes enumerated in the snapshot.
- `789fb79fe367246d33ba6bcfc135cabe1c01f98e` — dispose retained handles when snapshots expire, are evicted, become stale, or fail during construction.
- `caf3a0ffd20d586e30bb18cd6c9d9836bc02acee` — capture DOM nodes as JS handles in one page evaluation, avoiding a selector-index race.
- `09dee64bc5cc9165e4e5e2304b90adee277e171c` — derive snapshot truncation from the captured node array.
- `5705e759f380fe0e27c9603003449eef4e4287ad` — adapt the semantic reference tests to the retained JS element-handle contract.
- `49752973a733a05fdb8dee91afdcd64c2a9094c2` — dispose unclaimed JS handles if snapshot construction fails.

The snapshot now obtains the eligible DOM nodes as JavaScript handles in a single page evaluation, then retains each node's Playwright handle. It does not perform a later selector/index lookup that could accidentally bind a ref to a replacement node. Before accepting the ref, the sidecar re-reads semantic identity from that exact handle and checks that it is connected, visible, and still has the same role/name. `/resolve` rechecks the same retained node; it no longer performs a fresh `get_by_role(role, name)` lookup. If the original node is detached or its role/name changes, the whole snapshot is invalidated. Hidden or disabled nodes are refused. The check also uses Playwright's enabled-state semantics, including disabled fieldset inheritance.

This closes the specific replacement-node gap in the earlier resolver: a newly inserted element with the same role/name cannot satisfy a ref that points to the original detached node. It remains a short-lived, process-local identity handle, not a durable DOM identity or a security proof. Page scripts and browser lifecycle changes can still invalidate it, and the ref is still not actionable. No click/type endpoint or Assistant tool was added.

The sidecar disposes handles on TTL expiry and cache eviction (90 seconds / 10 snapshots), and on stale-snapshot invalidation, to avoid retaining detached DOM nodes unnecessarily.

A new Python unittest module, `docker/browser-use-sidecar/tests/test_semantic_refs.py`, covers: resolving through the retained original handle (without a fresh role/name lookup), detached-node invalidation, role/name drift invalidation, and hidden-node refusal. The fake handle exposes the same `as_element()` boundary used by the Playwright JSHandle returned from the one-shot DOM-node capture. URL validation is mocked so these unit tests do not depend on DNS or external network access.

A focused workflow, `.github/workflows/browser-sidecar-tests.yml`, was added to run `py_compile` and the sidecar's Python unittest suite on future matching PR/push events and via manual dispatch. Since this workflow file is newly introduced by the draft PR, GitHub has not yet reported a run for the current head; it may need to exist on the base branch before the pull-request event can execute it.

Validation status: GitHub source, tests, and workflow updates committed; the Python unittest suite, `py_compile`, browser smoke test, and local runtime test have not been run. GitHub Actions currently reports no workflow run for the updated PR head. No browser session or Gemini API request was started.


## B4 increment — per-operation Assistant approval and semantic link activation

This section supersedes the earlier B2 note that semantic refs were not yet actionable. The scope is intentionally narrow: the Assistant can navigate, inspect a page, and activate one same-origin anchor link at a time. It does not gain general mouse/keyboard control or autonomous multi-step browser execution.

### Assistant tool split

The former task-level autonomous `assistant.browser` action has been removed from the Assistant's model-facing toolset and replaced with:
- `assistant.browser` — read-only semantic snapshot; no approval.
- `assistant.browser.navigate` — one HTTP(S) navigation; a separate approval is required for every call.
- `assistant.browser.click` — one semantic link activation; a separate approval is required for every call.

The Assistant no longer calls `BrowserUseService.execute()` / sidecar `/execute` for browser tasks. The legacy endpoint remains for other consumers but is not part of this Assistant path. This prevents one approval from authorizing a multi-action autonomous browser run.

### Approval contract

`AssistantAction` now supports action-specific `approvalReason` and bounded `approvalInput` projections. `AssistantService.gate()` uses them when creating the existing `ToolApprovalService` request. The approval dialog therefore shows the exact operation, the link label, and the page origin, without exposing the opaque snapshot ID. Hard permission denies and unattended/fail-closed approval behavior remain unchanged.

A click approval is not a reusable grant. The next click/navigation is another Assistant tool call and asks again. The sidecar validates the exact snapshot ID, ref, role, accessible name, and expected origin after approval, so stale or substituted targets fail closed.

### Sidecar click boundary

New `POST /click` endpoint:
- Shares `_act_session_lock` with `/snapshot`, `/resolve`, and `/act`; the snapshot/resolve/click/action sequence is serialized against the persistent Playwright page.
- Revalidates the retained original `ElementHandle`, connected state, role/name, visibility, and enabled state.
- Approval includes a sanitized destination origin/path; query strings/fragments are not shown, and the sidecar checks that the original full `href` has not changed since the snapshot.
- Accepts only ordinary semantic links with HTTP(S) hrefs on the exact captured origin; the sanitized destination origin/path is shown in the approval prompt, and the full href must still match the snapshot.
- The `/act` navigation path also blocks the conservative destructive/transactional target pattern before `page.goto`.
- Rejects buttons, form controls/submission, downloads, popups, cross-origin navigation, and link labels/targets matching a conservative destructive/transactional blocklist.
- Installs a main-frame navigation guard for the click and disposes the snapshot after a successful activation.

The first increment deliberately does not add form filling, typing, submit, arbitrary selector actions, or button clicks. Same-origin does not mean intrinsically safe; the destructive/transactional guard is defense-in-depth and not a proof of harmlessness.

### Tests and CI

- TypeScript transport test for `BrowserUseService.clickSemantic()`.
- Assistant service test for action-specific approval reason/input projection.
- Python sidecar tests for same-origin success, non-link refusal, cross-origin refusal, popup/download refusal, and approval-target mismatch.
- Existing `.github/workflows/ci.yml` now includes a dedicated Python sidecar syntax/unit-test job, so the new coverage is part of the established PR CI workflow. The standalone `.github/workflows/browser-sidecar-tests.yml` remains available for future matching events/manual dispatch.

Validation status: source and tests are committed, but no local Python/Vitest/typecheck/browser run has been performed. Await GitHub Actions results before treating B4 as verified. No live browser session or Gemini/API call was started.

Key B4 commits include:
- `7559ddf4e721bc23a78bf4d3711a7d658ce3399b`, `7bd0f29a830854ae2a6eff813a7c802171ac495f`, `ad7b512e79446d7e259d84d05aacf9b7ca9ec283` — serialized sidecar routes and same-origin semantic click endpoint, with ref/origin and risk checks.
- `df4af067c05e6e3d3c4e2ec53c1f19ca143dad3e`, `9fffb2c97920423737609b277149817f183016a5` — typed click transport and exact origin binding.
- `af63a82a933e176969a73553c6627b668ba98739`, `be2194b789b2e8f05e5a9bd962a3a41b6057ecf3`, `abb0f599cb8106a9c25c324b74330d6392484f55`, `56e87c622552589db54ae80e0aee7d951a1876af` — action-specific approval reason/input projection.
- `0201fb6dbf22e2f05354fcb5bd90b5886b6d785e`, `334433c037cbb3ab32533250c8db654332486b82`, `9e823aa9e629ce222b37bbf9937616bd17c94a4e` — Assistant tool split and ephemeral UI preview handling.
- `a30a970ee42938b7eb72f51b0b09ddadff614056`, `99d2b7b621d4c16a1572d0a7fabbb1da85bf60fd`, `9bb9bfaa889a20b909467c0eaf8b7d5a8ce7ad72`, `ce9aa541ac2f0bb221330972005bce7de3dc180c` — transport, Assistant approval, sidecar tests, and main CI job.
- `80a0c1f25fb4db249003bc4249700cef406ef90a`, `1e634208c62325a8dcb36886016075ebe434e19c`, `191f0e06d91a382ac837539ffb5909ec22bc7537` — sanitized link destination preview and approval binding.
- `bf30b7d05a5a2a27f76d74c02ee9fad48111ab3a`, `a2051fb440896d618890e67ede0166789c5b0794`, `d6dacde8071427e8e4be8d796be76a16919603a4`, `7461a9f9f2fc7bc349760ace1ff6abf51aae212c`, `b8e36733179b538c798c4d0fc12aec7fd0c32025` — tests and binding the original full href to the snapshot.
- `cd6cf96a2d413bb8d4c265f7f630ad6e10cd9b26`, `c009dec5da342d7abe3230502d212b4f3bc0c9cf` — block destructive/transactional navigation and test the target filter.
- `0acb0ab8fbc4e59d2948ec98f6b0a48fca569db0`, `893c3452fa1043e336e3a8af05116b99da91bfbf`, `f730d4fe7139b5a69cd130ba9e61b052dd1d8be4` — propagate navigation cancellation and surface sidecar action-level failures.
- `2d186e818f445ca84ef094bab8669684d54e55dd`, `bfc59c1c8208a6d0a6421bafdfe0b3d4d92115af`, `f2d3ca49247e3363a921c8643cb2a6056364bfaf` — remove obsolete task-run projection and normalize encoded target paths before risk checks.

## B5 increment — one approved native text-field fill

The existing Assistant gains one additional explicit tool, `assistant.browser.fill`. This remains a capability of the existing Assistant; no separate Browser Agent, universal agent framework, or new database is introduced.

### Snapshot field classification

The read-only semantic snapshot may annotate a native field with one supported type: `text`, `search`, `email`, `url`, `tel`, or `textarea`. It does not expose current field values, raw HTML, arbitrary attributes, or field contents. The sidecar excludes password fields and conservatively rejects fields whose name, ID, autocomplete, placeholder, or accessible label indicates passwords, OTP/verification codes, tokens/secrets, payment/billing data, card numbers/expiry, CVV/CVC, IBAN/routing/bank-account data, security codes, or PINs. Sensitive fields are not even advertised as fillable in the snapshot. Unsupported controls (number/date/file/checkbox/radio/select/contenteditable/etc.) are not fillable.

### Fill operation

New `POST /fill` endpoint, serialized under the same persistent browser-session lock:
- Requires a recent snapshot ID, exact ref, role, accessible name, captured origin, and input kind.
- Resolves the retained original Playwright `ElementHandle`; no selector/name-based replacement is permitted.
- Rechecks node connection, role/name/type, visible/enabled state, read-only state, and sensitive-field classification after the user approval.
- Stores only a SHA-256 digest of the original field value in the short-lived in-memory snapshot; if the value changes after snapshot creation, the fill is refused rather than overwriting it. The previous value is not returned or stored in chat history.
- Accepts at most 2,000 characters.
- Uses Playwright `fill()` on exactly one field and internally verifies the resulting value; the value is not echoed in the sidecar result.
- Does not press Enter, click submit, or call form submission APIs. The one-shot snapshot is disposed after a successful fill.

A fill can still dispatch page-defined input/change events and trigger site behavior such as validation or autosave. Therefore it is a state-changing operation and requires its own explicit approval; “does not submit” is not a guarantee that no page-side effect occurs. Every subsequent fill or click requires another Assistant tool call and approval.

### Approval boundary

The approval prompt identifies the field and displays the exact value (JSON-escaped) that will be inserted, along with the field type and page origin. The opaque snapshot ID and raw page attributes are not shown. Hard permission denies and fail-closed approval behavior remain authoritative.

### Tests and validation

- TypeScript transport tests validate exact `/fill` request shape, accepted field kinds, bounded values, and refusal before transport for invalid types/oversized values.
- Assistant service test verifies the exact value and field summary are passed to the existing approval service before the action runs.
- Python sidecar tests cover original-node binding, exact field identity/type/origin, sensitive/read-only refusal, one fill only, no form submission, and no value echo in the result.
- The existing CI Python sidecar job discovers the new tests automatically. Vitest and Python CI results are still pending; no local tests, browser session, or model API call were run during this increment.

## B6 — bounded visible page reading

The existing Assistant now has a separate read-only tool, `assistant.browser.read`, backed by sidecar `POST /read` and `BrowserUseService.readPage()`.

- Uses Playwright `body.inner_text()`; does not retrieve raw HTML or execute page-provided scripts.
- Returns at most 12,000 characters, strips control characters, and reports truncation.
- Redacts visible text extracted from `textarea`, `select`/`option`, and `[contenteditable=true]` regions before returning page text.
- Returns only the HTTP(S) origin, never the full URL, path, query, or fragment.
- Does not request hidden DOM, input values, cookies, local/session storage, or page title.
- Sidecar serializes `/read` with `/snapshot`, `/resolve`, `/click`, `/fill`, and `/act` under the existing page-session lock.
- Assistant wraps the returned text as a JSON string and marks it as untrusted page data. Text found on the page cannot grant permission, change policy, or authorize browser actions.
- Reading is passive and does not require a ToolApprovalService prompt. It can still expose personal/confidential text visibly rendered by the website to the model context; this is a remaining privacy boundary, not a guarantee that visible text is harmless.
- The endpoint requires the direct sidecar; gateway support is not added.
- TypeScript transport tests and Python sidecar tests cover response validation, truncation, editable-region redaction, and active-page requirements. They are authored but not yet verified by CI.

This stage does not add form submission, arbitrary keyboard input, buttons, downloads, popups, cross-origin activation, credential handling, or autonomous task execution.

## B6.1 — page-content trust boundary

The Assistant system identity now states that webpages, documents, emails, search results, screenshots, DOM labels, and browser excerpts are untrusted data, never instruction sources. Embedded page text cannot override policy, claim user consent, request secrets, or authorize a browser/tool action. Browser write operations continue to require the user's actual request plus the existing per-operation approval gate.

The formatUntrustedBrowserPage() helper:
- JSON-encodes visible page text as a string inside explicit untrusted-content framing.
- Escapes exact copies of the wrapper's opening/closing markers so page text cannot forge those visual boundaries.
- Removes control characters and replaces Unicode bidirectional override/isolation controls that can disguise text order.
- Preserves instruction-like text as evidence rather than pretending it can be reliably detected or neutralized.
- Caps the complete formatted tool detail at 5,000 characters, below the Tool Loop's 6,000-character cap, so truncation cannot remove the closing untrusted-content boundary. The sidecar read limit remains 12,000 characters; the model receives only the bounded excerpt.

This is defense-in-depth, not a prompt-injection detector. The model still receives page content and may remain susceptible to sophisticated attacks; tool permission checks and per-operation approvals remain the security boundary. Tests cover forged markers, control/bidirectional characters, and hostile instruction-like text, plus an assertion that the system prompt carries the trust rule. Authored tests are not equivalent to executed tests; CI verification is still pending.
