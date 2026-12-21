# Assistant Browser MVP

Status: implementation in progress on `feat/component-registry-core` (PR #57). This is an Assistant capability, not a separate Browser Agent or a universal browser framework.

## Architecture

- The existing Assistant exposes one action: `assistant.browser`.
- The action calls the already registered `BrowserUseService` (Phase 70).
- Browser execution remains in the existing Playwright sidecar at `docker/browser-use-sidecar/server.py`.
- `AssistantService` requires an explicit `ToolApprovalService` approval for every browser task, even if the permission profile otherwise allows execution. A hard permission deny still blocks it.
- The Assistant turn's `AbortSignal` is forwarded through the action and BrowserUseService to direct sidecar and gateway HTTP requests.
- No new Dexie tables, BrowserAgentPanel, separate agent identity, or multi-agent browser delegation are introduced.

## Gemini-only sidecar configuration

The sidecar full-agent path is Gemini-only. Its defaults are:

- `BROWSER_USE_LLM_PROVIDER=google`
- `BROWSER_USE_LLM_MODEL=gemini-3.8-flash`
- `BROWSER_USE_LLM_API_KEY=<Google AI Studio API key>`

The key must belong to a project eligible for the Gemini API Free Tier. Configure it in the sidecar process environment, not in a browser task or Assistant prompt. The sidecar rejects explicitly configured OpenAI or Anthropic providers with HTTP 403; it does not silently switch to a paid provider.

If `BROWSER_USE_LLM_API_KEY` is absent, the sidecar uses its limited Playwright fallback: it can open the first HTTP(S) URL found in the task and return a screenshot/final page state. It does not provide full autonomous page interaction in this mode. A configured Gemini key plus the `browser_use` package is required for the full browser-use agent.

The default local sidecar URL is `http://localhost:3100/execute`. Remote setups can use the existing gateway configuration. `BROWSER_USE_ALLOWED_DOMAINS` can restrict visited domains. The sidecar validates HTTP(S) URLs and applies its SSRF host checks.

## Chat presentation

The latest browser screenshot is passed through the Assistant tool event and rendered inline in the Assistant chat. It is treated as ephemeral UI media: it is not inserted into the model transcript and is intentionally not serialized into the existing chat-history records. Loading an older session therefore restores the text and action trace, but not the screenshot binary.

## Initial safety boundary

The first Assistant browser action is for navigation and information gathering. It blocks explicit task requests for purchases, payments, transfers, account changes, deletions, and sending/publishing actions. It never accepts passwords, payment details, or one-time codes as task input. Browser tasks are approval-gated before execution.

This is a conservative MVP boundary, not a complete action-by-action browser policy. The browser-use agent may encounter untrusted page content; robust prompt-injection isolation, per-action approval, secure credential vaulting, and transaction workflows remain future work and are not enabled by this integration.

## Validation

Tests use mocked LLM/browser transports; no live Gemini API calls are part of the test suite. The Assistant action, action cancellation propagation, BrowserUseService abort path, computer-loop abort path, and sidecar executor transport suites are included in stable/coverage test commands. A GitHub Actions run is still required before treating the changes as validated.
