# CI Optimization for Research Gateway Work

## Decision

Feature-branch pull requests use a fast validation path. The full repository-wide test matrix, coverage run, and browser E2E matrix are reserved for pushes to `main`/`master` and explicit `workflow_dispatch` runs.

## Why

The previous CI workflow ran on every branch push as well as on pull requests. A feature-branch commit could therefore start duplicate workflows. Each PR also started the 23-group full unit-test matrix, coverage, and the multi-shard browser E2E suite, even when a change was limited to one internal service.

## PR validation remains

- TypeScript build/type-check and ESLint.
- Production build.
- Stable unit tests and server tests.
- Security audit and existing focused repository checks (including Browser Sidecar, Presence, and Windows Host Authority).

## Heavy validation

- Full unit-test matrix: main push or manual workflow dispatch.
- Coverage: main push or manual workflow dispatch.
- Full E2E matrix: main push or manual workflow dispatch.

For a pre-merge full validation, use GitHub Actions → CI → Run workflow and select the feature branch. The run is explicit and does not change the PR or merge it.

## Safety boundaries

- No checks are removed from the workflow; heavy jobs are moved off every-PR execution.
- Main-branch CI retains the full validation and deployment dependency chain.
- This change does not merge the Research Gateway PR or deploy it.
- Revisit path-based focused jobs after measuring the new PR cycle time; avoid broad path filters that could silently skip required checks.

## Implemented in

Research Gateway PR #66, commit `4b7e0a69c47183bf66d59a4deb084a3f11d47441`.
