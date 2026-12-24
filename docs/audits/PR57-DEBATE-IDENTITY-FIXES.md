# PR #57 — Debate identity test corrections

## Scope

Isolated verification branch: `audit/pr57-debate-identity-fixes`

Base: PR #57 head `f7a9f29850056dc2c20938f10d67b0d8ac140d4e`

The original PR branch and `main` were not modified.

## Findings addressed

### 1. DebateLive / SpeakerNode label fallback

File: `src/components/DebateLive/DebateLive.comprehensive.test.tsx`

The fixture supplies topology label `Agent A`, while the mocked identity resolver previously returned `Agent 1` for `agent-1`. Since the component intentionally prefers a known canonical identity and falls back to the topology label only when the resolver returns `UNKNOWN_AGENT_LABEL`, the fixture did not exercise the fallback contract it asserted.

Change: the test mock now returns `Unknown Agent` for `agent-1`. The existing assertion for `Agent A` then verifies the topology-label fallback without changing component behavior.

### 2. DebateRuntimePanel / SessionOverviewTab identity rendering

File: `src/components/DebateRuntimePanel/DebateRuntimePanel.comprehensive.test.tsx`

The mock resolver returned raw IDs (`a1`, `a2`) while the test expected IDs even though the component now renders resolved display names in the agent-state list.

Change: the mock now maps `a1` → `Agent A` and `a2` → `Agent B`; assertions check those canonical names and allow intentional repeated occurrences across topology and state-list UI.

## Changes deliberately not made

- No production component changes.
- No change to canonical identity precedence.
- No changes to PR #57 or `main`.

## Verification

A GitHub Actions CI run was automatically created for the isolated branch:

- Run: [CI #3594](https://github.com/egilyad/ai-os-new/actions/runs/51628626657)
- Run ID: `51628626657`
- The initial push run was interrupted by GitHub Actions concurrency cancellation after the documentation commit arrived on the same branch; only Browser Sidecar Unit Tests completed successfully, while the remaining jobs were cancelled before dependency installation or test execution.
- A rerun of the Full Unit Tests job was requested, but GitHub completed the workflow run as cancelled again; the available job listing did not show the targeted full-unit-test job completing. The two corrected test files therefore remain unverified by CI.

## Commits

- `4e5c8763497c8ed25860c5efe29cdbe1444e9f09` — SpeakerNode fallback fixture
- `0f6a33b9c0aca0885ed2b40add8d6fe8be85b29d` — canonical identity fixtures and assertions

## Dedicated CI attempt

A fresh push was issued after the previous run was cancelled. No further commits are planned on this branch while this CI attempt runs, to avoid triggering the workflow's `cancel-in-progress` concurrency behavior.


## Green baseline and subsequent history replay fix

- [CI run 51664410158](https://github.com/egilyad/ai-os-new/actions/runs/51664410158) completed successfully: all 29 jobs succeeded, including full debate tests, build, coverage and security.
- Baseline commit: `eea82a9823b82ad64f9d737e90135990dcc494fb`.
- Follow-up: saves arriving while initial history replay is awaiting persistence could remain queued. Commit `1c71d9e17efb1ba40f000f081bb0c4879f444726` drains the queue before marking history loaded; `b0abb7ec587ba9a69a4aaf5a3b60dd85fd8ee6ea` adds a regression test.
- Reality map synchronized in `b26405ea4f9ad9e39ad04a519c9f46c535e5fbf2`. Follow-up changes require a new CI run; the green baseline does not verify them.
- Remaining reliability question: `persistHistoryList` catches individual write errors; awaiting it does not guarantee all records were persisted. Review separately before claiming durable success.
- Work remains on the isolated audit branch; no merge into `main` or changes to the PR #57 branch were made.
