# Claude audit remediation — 2026-12-30

## Scope

Follow-up to the Claude audit of `main` at `bdd3a118a5dc40a49f3666990743262be206221f`.
Changes are isolated on `fix/research-audit-safety-metrics`; `main` is not modified.

## Implemented in this branch

### Code Runner command policy
- Blocklist entries are now matched against the normalized executable name, not a substring of the combined command and arguments.
- `tail -f` remains an explicit command-plus-argument rule.
- Interactive flags are matched as complete arguments.
- Added regression coverage proving that blocked words inside Node source text do not block the executable, while exact executable names in the deployment blocklist do.

### NVIDIA SLA telemetry
- Removed generated seven-day uptime, latency, request-count and error-rate values.
- `getSLAHistory()` returns an empty list when no provider telemetry exists.
- The dashboard displays an explicit no-measured-telemetry state and uses em dashes rather than fabricated zeroes for uptime and latency.

### Research and lab scores
- EvoLab now records a run as `not-evaluated` and returns a null score until an evaluator is actually connected.
- Ideator no longer ranks debate/brainstorm/critique using random values; it reports `not-evaluated`.
- AI Scientist no longer assigns a random paper score. Its output labels the experiment as a proposal that was not executed and stores a null score.
- LiteLLM no longer echoes part of the prompt as if it were a model response; it fails explicitly until an upstream client and endpoint are configured.
- Updated affected contracts and the EvoLab integration test.

## Explicitly not solved by this change

- Code Runner still has **no operating-system security sandbox**. Loopback binding, a bearer token, command policy and a restricted working directory do not isolate Node from the host user's filesystem or network permissions. Do not run untrusted code through it.
- Docker execution was not tested.
- Full UI tests, TypeScript, lint, build and the complete CI matrix must pass on the pull request before merge.
- The broader RivalLabs inventory, all `rivals*` directories, static NVIDIA compliance/region/cost defaults, and navigation architecture remain separate audit items. No folders or navigation sections were deleted or moved.

## Validation status

- Regression tests were added for exact command-name matching and for the disabled execution endpoint; they have not yet been executed in this environment.
- Pull request CI is the required validation gate.
- No deployment was performed.
