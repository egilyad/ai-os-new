# SES + Role Stochastic Search — repository integration audit (R0)

**Project:** SuperAgents OS  
**Branch audited:** `feat/component-registry-core`  
**Audited HEAD:** `e5410d83e064ed619f484ba35dcbbd58428f7f9f`  
**Date:** 2026-12-20  
**Scope:** repository-grounded integration audit for the original SES and Role Stochastic Search engineering specifications. No implementation code was added by this audit.

## 1. Executive result

Both specifications are valuable and detailed, but several integration assumptions are not accurate for the current repository.

- The actual provider boundary is `ILLMClientService` (`llmClientService` in DI), not an `LLMRegistry` API.
- The existing Stochastic Search implementation is real and reusable in parts, but its run loop is fixed to a repeated user question and its analysis pipeline reads Stochastic Search-specific Dexie tables directly. Neither SES nor Role Stochastic Search can safely reuse it by simply calling `runResearch()` or passing a different run table.
- RoleService is the canonical editable role source for the Roles panel, but the inspected normal agent execution path does **not** automatically inject `RoleService.getRole(roleId).systemPrompt` into the agent's system prompt. A per-run, read-only RoleApplier is therefore required; mutating topology/agent configuration is not acceptable.
- Dexie schema definitions currently end at v45 and append the Stochastic Search stores as v46. New SES/RSS tables must use the next schema migration (currently v47 if no intervening change), not an independently guessed version or a second Dexie instance.

**R0 outcome:** GO for bounded integration design. Follow-up implementation has delivered RoleService readiness, immutable role snapshot/prompt helpers, deterministic slot planning and the shared RPM/TPM capacity gate. SES/RSS R1 generation still requires a generic message-execution seam, generic analysis dataset port, persistence/resume/drift orchestration and end-to-end tests.

## 2. Evidence inventory

The following files were read from the audited branch. Blob SHAs identify the exact source revisions inspected.

| Area | Repository path | Blob SHA | Verified finding |
|---|---|---|---|
| Existing SS runner | `src/kernel/services/stochastic-search/stochastic-search-service.ts` | `25f34f30a12432e3ec10265c988db0982d888622` | Fixed-question run loop, ILLMClientService, concurrency 1–10, per-instance RPM/TPM limiter, AbortController, resume/stop, immutable saved answer/hash |
| SS public contracts | `src/kernel/contracts/stochastic-search.ts` | `26835a3a27cbde9e78afb0628beb21f9af610feb` | Run record stores prompt and answer; storage update contract does not expose prompt mutation |
| SS run storage | `src/kernel/services/stochastic-search/stochastic-search-storage.ts` | `2ffc4b900d239164b4169667d551c7ea1f306748` | Existing Dexie-backed repository; answer and answerHash cannot be overwritten |
| SS analysis | `src/kernel/services/stochastic-search/stochastic-analysis-service.ts` | `ce6286539860fbaa2b0d8e080eaa3a846928290a` | Analysis loads Stochastic Search rows directly; embeddings, similarity, merge, contradictions, clustering and synthesis are tied to researchId/analysisVersion |
| SS analysis storage | `src/kernel/services/stochastic-search/stochastic-analysis-storage.ts` | `5f37b8d8e3413ad73e17c0db205c318da7bbd646` | Reads/writes existing stochastic analysis tables by researchId + analysisVersion |
| Finding extraction | `src/kernel/services/stochastic-search/finding-extractor.ts` | `5ebd3ad5309ba3775f5b908ec369e8d8185bc031` | Extractor accepts a run-shaped input and provider/model, but persists/labels findings with Stochastic Search identifiers |
| Provider contract | `src/kernel/contracts/provider-adapter.ts` | `49f83d494a0f5ea3cec3f252473d46695419a13d` | `ILLMClientService.chat(messages, options)` accepts provider/model, signal, temperature, topP, maxTokens, cacheScope and returns content/usage metadata |
| Embedding contract | `src/kernel/contracts/parity.ts` | `a2aacfdb63a001cd9d4b9f0382b180a00f92f853` | `IEmbeddingPort.embed(texts)` and optional `describe()` |
| SS DI | `src/kernel/service-registration/phase112-stochastic-search.ts` | `9491063e8eb9fc2810120cdcd6a695f9d9a1724e` | Registers `stochasticSearchService` with llmClientService/EventBus and analysis service with embeddingService |
| LLM DI | `src/kernel/service-registration/phase5-routing-llm.ts` | `31b46290c9c05d26ca3df544fe18d93e259fb4bc` | Registers `llmClientService`; resolves provider keys through KeyService/ProviderAdapterRegistry |
| Role source | `src/kernel/services/role-service.ts` | `99f81776065872791e9e50b357a8fbcb4f5cf75e` | RoleService loads/persists Role records; getRole/getAllRoles; role has systemPrompt/baseTemperature; assignments sync from topology roleId |
| Role model | `src/kernel/types/role-types.ts` | `970f31518bec5246ea0ce1ecc2c6ae24e1009b94` | Role includes id/name/description/systemPrompt/baseTemperature/permissions/capabilities/metadata |
| Role versioning | `src/kernel/services/role-version-service.ts` | `fef2bbcadf2c7d487a4513a153c1e9d29ac4ad7f` | Keeps up to 50 snapshots per role in local storage; getLatest/getVersion; updateRole records changes |
| Role DI | `src/kernel/service-registration/phase4-agents-roles.ts` | `a8d87dcb3847a56b8f40d9ceef5b51dfd82d073e` | Registers RoleService and RoleVersionService; calls RoleService.init() fire-and-forget |
| Agent resolution | `src/kernel/services/agent-service.ts` | `60913ed77057bf033a527235bcc3fe66f696408d` | resolveAgent builds systemPrompt from topology config systemPrompt/prompt plus skills; it does not resolve RoleService.systemPrompt |
| Normal conversation execution | `src/kernel/services/conversation-execution-engine.ts` | `245f5db4a3720a5a8e00b30dbfaf573b91774b8a` | Uses resolved agent.systemPrompt as the system message, then topic/history/objective as user content |
| Agent runtime alternative | `src/kernel/services/agent-runtime/agent-runtime.ts` | `dfff2d9476501636ae5e13c61f91c10014142cfc` | buildSystemPrompt uses cfg.role/persona/memory; it does not query RoleService |
| Dexie schema | `src/kernel/services/dexie-schema.ts` | `ad2dd2fad43b18413b02722dd662472d0720be44` | SuperAgentsDB is the shared database and declares stochastic tables |
| Dexie versions | `src/kernel/services/dexie/schema-versions.ts` | `d52fd6012aaa721394f738413a94d76d9a6ec62b` | Definitions 5–45, followed by a dynamic append of v46 for Stochastic Search tables |

## 3. SES integration findings

### 3.1 What can be reused

- Provider calls: use `ILLMClientService.chat()` through the existing `llmClientService` DI registration. Pass an explicit provider/model snapshot, generation settings, AbortSignal and unique `cacheScope`.
- Embeddings: use the existing `IEmbeddingPort` (`embed(texts)`, optional `describe()`) through `embeddingService`.
- EventBus and lazy DI registration patterns.
- Existing append-only answer/hash invariant as a design rule.
- Existing Dexie database instance and schema-version chain.
- Existing analysis algorithms as the target for extraction into reusable dataset-driven operations.

### 3.2 What cannot be reused unchanged

The existing `StochasticSearchService.runResearch()` sends the same `research.question` as the only user message for every run. It has no system-instruction or per-run prompt parameter. Its run loop creates independent workers and permits concurrency 1–10; SES requires a sequential feedback loop in which run k+1 depends on accepted results from run k. Setting concurrency to 1 does not add the missing accepted-history prompt construction or novelty gate.

At the original R0 audit point, the rate limiter was private to each `StochasticSearchService` instance. The follow-up extraction in §3.4 now centralizes RPM/TPM reservations in a shared `ProviderCapacityGate`. The specification's references to a reusable p-queue/p-retry/StochasticRunner are still not present in the inspected implementation.

The existing `StochasticSearchAnalysisService` loads `stochasticResearches`, `stochasticRuns`, and related analysis records directly. Its analysis storage is keyed by `researchId` and `analysisVersion`. It is not yet a generic analysis service over arbitrary component-owned run tables. Writing SES/RSS rows into Stochastic Search tables merely to satisfy this coupling would blur component ownership and is not recommended.

### 3.3 Recommended minimal shared seam

Create a small, explicit run-execution boundary rather than duplicating or rewriting the whole SS service:

- `IStochasticRunExecutor`: accepts a fully constructed message array, frozen provider/model/generation settings, signal, cache scope and rate-limit reservation; returns the provider response and timing/usage metadata.
- Extract the current provider/model RPM/TPM reservation logic into one shared `ProviderCapacityGate` registered as a singleton. SS, SES and RSS use it; each component retains its own orchestration semantics (SS parallel workers, SES sequential accepted-history loop, RSS slot schedule).
- Do not silently introduce p-retry if the existing service does not implement it. Retry taxonomy/backoff should be a separately tested shared policy; until then distinguish provider errors from novelty/duplicate rejections.
- Keep SES accepted-history and run records in SES-owned tables. The SES prompt builder consumes only persisted accepted entries.
- Add a generic analysis dataset seam before sharing SS's analysis pipeline: e.g. an `IStochasticAnalysisDataset` port for listing source runs/findings and persisting versioned analysis output. Refactor analysis algorithms behind that port, or expose pure functions that accept normalized run/finding arrays. SES/RSS adapters then map their own records without writing fake Stochastic Search records.
- SES runtime novelty gate remains its own answer-level gate. Reuse `IEmbeddingPort` and cosine utilities where appropriate; do not confuse answer-level novelty with the later finding-level analysis pipeline.

This is a bounded refactor: no second provider registry, no second Dexie instance, no second embedding provider, and no duplicate copies of the existing analysis algorithms.

### 3.4 Follow-up implementation: shared ProviderCapacityGate

Added `src/kernel/services/stochastic-search/provider-capacity-gate.ts` and focused tests. `StochasticSearchService` now delegates RPM/TPM reservations to this class rather than owning a private rate-window map. Phase 112 registers one lazy `providerCapacityGate` singleton and injects it into the existing SS service. This preserves the existing sliding 60-second RPM/TPM reservation behavior, provider/model isolation, minimum configured caps, and AbortSignal cancellation while making the same capacity boundary injectable into SES and Role Stochastic Search. The SS service no longer clears the shared gate when it is destroyed; reservations naturally age out of the 60-second window.

The focused tests cover shared RPM reservations, TPM reservations, over-limit rejection, abort while waiting, and provider/model isolation. The test is included in `test:stable` and `test:coverage`; execution remains unverified.

Added `src/kernel/services/stochastic-search/stochastic-run-executor.ts` and focused tests. Phase 112 registers a singleton executor built from `ILLMClientService` + the shared capacity gate; `StochasticSearchService` now routes its provider calls through this executor. The executor accepts arbitrary message arrays, explicit provider/model, estimated tokens, RPM/TPM, AbortSignal and generation/cache options, then returns the provider response or throws provider errors. This is the dynamic-message seam required by SES/RSS without imposing SS prompt semantics. Its tests are included in the stable/coverage suites but remain unexecuted.

**Remaining shared seam:** the generic analysis dataset port is still not implemented. Each component retains its own orchestration, persistence, retry policy and cancellation lifecycle.

### 3.5 Follow-up implementation: analysis source metadata reader

Added:

- `src/kernel/contracts/stochastic-analysis-source.ts`
- `src/kernel/services/stochastic-search/dexie-analysis-source-reader.ts`
- `src/kernel/services/stochastic-search/dexie-analysis-source-reader.test.ts`

`StochasticSearchAnalysisService` now receives an `IStochasticAnalysisSourceReader` and no longer directly reads `stochasticResearches` in its synthesis, deduplication and contradiction paths. The default `DexieStochasticAnalysisSourceReader` projects the existing SS record into the minimal analysis context `{ id, provider, model }`. A future Role Experiment reader can provide the same context from its own `RoleExperiment` store without inserting a synthetic Stochastic Search research row.

**Important boundary:** this extracts only the analysis source metadata read. The current analysis/finding storage contracts and records are still SS-shaped and backed by the existing SS analysis tables. Reusing the complete pipeline with component-owned Role/SES datasets still requires a dataset/finding storage adapter or a normalized analysis storage port. This step must not be represented as complete generic analysis reuse.

The adapter test is included in `test:stable` and `test:coverage`; execution remains unverified.

## 4. Role Stochastic Search integration findings

### 4.1 Canonical role source

- `RoleService` is registered as `roleService` and is the existing editable role source.
- `RoleService.getRole(roleId)` returns a Role with `systemPrompt`, `baseTemperature`, capabilities, permissions and metadata.
- `RoleService.getAllRoles()` returns a new array, but role objects are not deep-cloned. The experiment must copy the fields it needs into an immutable snapshot; it must never mutate the returned role object.
- `RoleService.getRoleForNode(nodeId)` reads the topology-derived assignment map. This is assignment metadata, not proof that the role's systemPrompt is being injected into model execution.

### 4.2 The execution bridge is not currently automatic

The inspected path is:

1. `RoleService` loads role records and syncs roleId assignments from `SYSTEM_TOPOLOGY_MOUNTED`.
2. `AgentService.resolveAgent(agentId)` reads `systemPrompt` or `prompt` from the topology node config and appends resolved skill prompts.
3. `ChatExecutionEngine` sends `agent.systemPrompt` as a system message.
4. The inspected `AgentService.resolveAgent` and `ChatExecutionEngine` do not call `RoleService.getRole(roleId)` or merge `Role.systemPrompt`.

The separate `AgentRuntime.buildSystemPrompt(cfg)` uses cfg.role/persona/memory and also does not read RoleService. Therefore, do not describe current role assignment as a verified system-prompt bridge.

### 4.3 Recommended RoleApplier contract

For the Role Stochastic Search experiment, build a per-slot prompt without mutating the topology or global agent:

- Resolve the selected agent once from `AgentService.resolveAgent(agentId)`; freeze agentId, name, base system prompt, provider and model. Require an explicit provider/model for a controlled experiment rather than relying on `auto/default`.
- Resolve each selected role through `RoleService.getRole(roleId)`; copy roleId/name/systemPrompt/metadata.version/baseTemperature into a frozen snapshot. Require non-empty systemPrompt for a role slot.
- Compute SHA-256 of the exact copied role instruction and save it as the primary drift detector. `metadata.version` is optional. `RoleVersionService.getLatest()` may provide a historical record ID, but it is not a guaranteed semantic version and may be absent for a role that has not been updated since creation.
- Compose the run's system context from the frozen agent base prompt/skills plus the selected role instruction in a clearly separated, per-run section; send the original query unchanged as user content. Save the exact messages/promptSent used.
- Keep generation settings fixed across all slots. Do not automatically apply `Role.baseTemperature` per slot because that would change a second experimental variable; preserve the chosen experiment temperature.
- Treat the role as a cognitive instruction for this experiment, not as an authorization grant. Do not copy role permissions/capabilities into the agent or expand tool access. v1 should be text-only unless a separate tool-execution/security design is explicitly approved.
- Keep the normal Roles panel and the agent's topology config unchanged.

### 4.4 Readiness and versioning

- **Addressed in follow-up implementation:** `RoleService.init()` now shares an in-flight promise, exposes `whenReady()`, marks `_initialized` only after `load()` completes, cleans up listeners on failure/destroy, and uses a generation guard so stale initialization cannot mark a destroyed service ready. Lifecycle tests cover concurrent callers and retry after load failure. The tests are included in `test:stable` and `test:coverage`; execution remains unverified.
- `RoleService.addRole()` does not record an initial RoleVersion snapshot; `updateRole()` records a snapshot. Therefore the experiment must always freeze instruction text + SHA-256 itself. Historical version metadata is supplementary only.
- `RoleVersionService` stores snapshots in the configured local-storage adapter and caps history at 50 per role. Do not use its generated ID as an ordered version number.
- Role deletion or prompt changes after experiment start must not change existing slots: continue from the frozen snapshot or pause according to the spec's explicit drift policy.

### 4.5 Follow-up implementation: RoleSnapshotBuilder and RoleApplier

Added after the R0 audit:

- `src/kernel/services/role-stochastic-search/role-snapshot-builder.ts`
- `src/kernel/services/role-stochastic-search/role-snapshot-builder.test.ts`

The builder waits for `RoleService.whenReady()`, resolves the selected agent through the existing `IAgentResolver`, resolves a non-baseline role through `RoleService.getRole()` (baseline slots use the agent prompt only), requires non-empty role instructions for role slots and an explicit provider/model (from the frozen experiment target or the agent's pinned target), and copies the exact agent/role prompt inputs into a frozen slot snapshot. It records the exact role prompt SHA-256, optional metadata version/base temperature, and capture time. It does not mutate the Role record or topology.

The applier produces a frozen system/user message pair for a single run. It preserves the user query unchanged and labels a selected role instruction as an experiment-only perspective, explicitly not a permissions/tool grant. A baseline slot (`roleId: null`) uses only the agent's own system prompt and is rejected if that prompt is empty. No role permissions/capabilities are copied into the request.

The snapshot contract tests cover readiness ordering, frozen snapshot values/hash, missing role/prompt, missing explicit provider/model, exact query pass-through, and immutable message output. Both lifecycle and snapshot tests are included in `test:stable` and `test:coverage`.

**Boundary:** this is a pure contract/helper layer, not yet wired to a Role Stochastic Search runner, persistence, resume/drift orchestration, analysis pipeline, or UI. The pure slot planner is described in §4.6. The tests have been authored but not executed in this environment; no passing result is claimed.

### 4.6 Follow-up implementation: RoleSchedulePlanner

Added:

- `src/kernel/services/role-stochastic-search/role-schedule-planner.ts`
- `src/kernel/services/role-stochastic-search/role-schedule-planner.test.ts`

The planner validates 2–12 unique role IDs, N=1–200, k≤N, sequential repeat vectors, and an integer seed for `random_seeded`. It materializes a frozen slot array, supports `round_robin`, `balanced_interleaved`, `sequential`, and deterministic seeded random assignment, and appends an optional baseline slot after the role slots. Resume integrity uses a deterministic FNV-1a 32-bit fingerprint plus full serialized snapshot comparison; this is an accidental-drift checksum, not a cryptographic security boundary.

**Specification ambiguity recorded:** the supplied spec defines `round_robin` as `roleIds[i mod k]` and `balanced_interleaved` as quotas q/q+1 with the same role order interleaved. Under that definition both produce the same sequence, including non-divisible N. The implementation preserves that literal rule rather than inventing a distinct balancing algorithm. A future spec revision can define a different ordering if intended.

Tests cover the N=10/k=4 3/3/2/2 example, baseline append, sequential quotas, seeded reproducibility, invalid configuration, snapshot freezing and config drift. The test is included in `test:stable` and `test:coverage`; execution remains unverified.

### 4.7 Follow-up implementation: experiment contracts and preflight validation

Added `src/kernel/contracts/role-stochastic-search.ts` with the v1 domain types for immutable experiment configuration, schedule snapshot, role instruction snapshots, role drift decisions, experiment lifecycle, run records and attempt records. Schedule types were moved into the contracts layer so services depend on contracts rather than contracts importing service modules.

`validateRoleExperimentConfig()` validates the selected agent/provider/model, query length (≤4000), role count/uniqueness (2–12), N (1–200), k≤N, schedule-specific repeat/seed requirements, generation bounds, concurrency (1–10), RPM/TPM and token budget. `freezeRoleExperimentConfig()` clones and freezes the role IDs, optional repeat vector and nested generation/runner/budget settings.

Tests cover a valid frozen config, sequential/seed validation, invalid agent/model/query/role/generation fields, and invalid runner/budget limits. Included in `test:stable` and `test:coverage`; execution remains unverified.


## 5. Dexie and event integration

- Shared database: `SuperAgentsDB('super_agents_os_v4')`; all Dexie definitions are centralized in `DEXIE_VERSION_DEFS`.
- Stochastic Search tables are added by a dynamic v46 schema definition appended after v45. At the audited HEAD, the next schema migration for new tables is v47 if no later commit has advanced the schema.
- Add component-owned tables and corresponding `SuperAgentsDB` Table declarations in the existing database. Do not create `SESStore extends Dexie` as a second database despite the illustrative code in the SES spec.
- Existing SS emits `EVENTS.STOCHASTIC_SEARCH_UPDATED` with `{ researchId, stage? }`; Phase 112 registers the two SS services. New SES and RSS event names should remain component-scoped and must be added to the canonical event registry; do not reuse SS events with incompatible payloads.
- Keep component DI registrations in new additive phases and preserve the existing lazy `registerFactory`/lifecycle conventions.

## 6. Corrections to apply to the source specifications before R1

### SES

1. Replace `LLMRegistry` references with `ILLMClientService` / `llmClientService`.
2. Replace assumptions about an existing reusable `StochasticRunner`, p-queue and p-retry with the actual SS implementation: fixed-question worker loop, concurrency 1–10, shared `ProviderCapacityGate` (extracted after R0), AbortController, resume/stop. A generic dynamic-message executor and retry policy remain separate design work.
3. Replace the proposed `SESStore extends Dexie` with repositories over the existing `getDexieDb()` and next central schema migration.
4. Make generic analysis reuse an explicit prerequisite; the current analysis service is not storage-agnostic.
5. Keep SES's sequential accepted-history loop separate from SS's independent repeated-question worker loop.

### Role Stochastic Search

1. Replace `LLMRegistry` references with `ILLMClientService` / `llmClientService`.
2. Replace the assumed RoleApplier behavior with the verified per-run bridge described in §4.3. No automatic RoleService → AgentService system-prompt injection was found in the inspected path.
3. Add a RoleService readiness promise before R1; do not rely on the current fire-and-forget init.
4. Treat RoleVersionService IDs as optional history references; rolePromptHash is authoritative.
5. Add explicit text-only/no-tool-execution and frozen generation-parameter boundaries for the first experimental version.

## 7. Implementation gates and next steps

| Order | Work item | Exit evidence |
|---:|---|---|
| 1 | Add `RoleService.whenReady()` (or make `init()` share its in-flight promise) and unit tests | Concurrent callers await the same role load; failure state is explicit; role list is not read prematurely |
| 2 | Add pure `RoleSnapshotBuilder` + `RoleApplier` contracts/tests | Exact role prompt, hash, metadata and agent base prompt are frozen; topology/role objects remain unchanged |
| 3 | Define shared `ProviderCapacityGate` / request executor seam | SS existing tests pass unchanged; cancellation and RPM/TPM behavior verified; SES/RSS can send dynamic messages |
| 4 | Define generic analysis dataset port | SS analysis tests pass through the port; SES/RSS adapters can provide their own run records without fake SS rows |
| 5 | Implement SES E1 core | N=5 scripted end-to-end; accepted-only exclusions, concurrency=1, novelty gate and crash-resume tests |
| 6 | Implement RSS R1 generation | k=2 roles × r≥2 slots; frozen prompt hashes, drift handling, independent attempts and resume tests |
| 7 | Add SES/RSS component-owned Dexie stores in central schema migration | Migration chain validation and storage round-trip tests pass |

**Follow-up implementation:** RoleService readiness fix, lifecycle tests, and the pure RoleSnapshotBuilder/RoleApplier contract were added after the R0 audit. See `src/kernel/services/role-service.ts`, `src/kernel/services/role-service.lifecycle.test.ts`, and `src/kernel/services/role-stochastic-search/`. These tests have not yet been executed in this environment. RSS execution runner, persistence, resume/drift orchestration, analysis pipeline and UI, plus SES runner implementation, have not started. The pure schedule planner is implemented. PR #57 remains Draft; no merge was performed.

### Crash recovery: explicit, fenced (2026-12-20)

- Each claim has a unique claimToken. Completion must match the current claim.
- listRecoveryCandidates lists running slots; it does not establish worker death.
- recoverAbandonedRun requires the expected claim token and an explicit caller decision that the worker is abandoned. It atomically records a failed attempt with unknown provider outcome and marks the slot failed.
- A stale completion cannot overwrite a recovered or newly claimed run. Legacy running records without a token can be explicitly recovered with undefined.
- No automatic provider retry. A failed slot may be explicitly executed again; this can incur another provider charge. Recovery cannot determine whether the original provider request completed.
- Remaining: durable worker ownership/leases, cross-tab coordination, stop/resume orchestration, budget accounting and UI. Recovery is a store/runner primitive, not a complete automatic crash recovery system.
- Unit tests added/updated; not executed in this environment. Verify TypeScript and Vitest in CI before treating as validated.

### Explicit resume and retry (2026-12-20)

- resumeExperiment accepts stopped experiments only, rejects unresolved running claims, and executes planned slots only.
- resumeStoppedExperiment uses a transactional status gate (stopped -> created); it does not modify run records.
- retryFailedRun explicitly retries a failed slot with its frozen prompt. Stopped experiments must first be resumed; cancelled slots are not retried.
- Existing AbortSignal stops scheduling and signals in-flight calls. This is not a durable cross-tab stop command.
- Tests added for resume gate, unresolved claims, preservation of successful results and explicit retry. Not yet executed here.
- Remaining: durable stop coordination, global experiment ownership, concurrent resume/execute races, budget accounting, UI and integration tests. The status gate alone is not a distributed lock.

## Durable stop drain (follow-up)

- Stop intent is persisted before further claims; claim and stop transactions serialize on the experiment table.
- An active claim may finish after stop. The last terminal completion or explicit abandoned-claim recovery settles stopping to stopped when no running claims remain.
- Resume checks for running claims inside the transaction. Recovery requires explicit confirmation that the worker is abandoned; it does not retry the provider.
- Remote requests are not forcibly aborted by a stop from another tab. A local AbortController can interrupt local requests; provider outcome may remain unknown.
- Tests added for draining multiple claims and recovery. Tests have not been executed in this session.


### Durable stop queue observation (2026-12-20)

- The RSS runner now re-reads the persisted experiment lifecycle state before taking each next slot from its local queue.
- When another tab changes the experiment to stopping/stopped, the scheduler exits before inspecting or claiming further planned slots. Already claimed/in-flight calls are allowed to settle; the durable store claim gate remains the final authority.
- The runner test now covers a four-slot experiment where the first provider call requests a durable stop: exactly one slot is inspected/executed, three remain planned, and the experiment settles to stopped.
- This is queue-drain behavior, not a cross-tab AbortController: it does not forcibly cancel an in-flight provider request. Tests and TypeScript checks remain unexecuted in this environment.


### Concurrent launch and resume safety tests (2026-12-20)

- Added a two-runner test against the same experiment/store: concurrent batch launches must not invoke the provider more than once for any slot. The per-slot transactional claim remains the duplicate-call boundary; two schedulers may share the queue, but cannot own the same run.
- Added a concurrent-resume test: the stopped -> created transition is a compare-and-set in the store, so only one resume caller may pass the gate.
- These tests exercise runner behavior with the in-memory contract test double. They do not replace a Dexie multi-tab integration test, and they do not establish a global scheduler lease or enforce one scheduler per experiment.
- TypeScript and Vitest were not executed in this environment; CI validation remains required.


### Real IndexedDB multi-connection store integration tests (2026-12-20)

- Added `src/kernel/services/role-stochastic-search/role-experiment-store.integration.test.ts` and included it in `test:stable`.
- The suite uses the repository's `fake-indexeddb/auto` setup and the real `SuperAgentsDB` schema. It opens two distinct `SuperAgentsDB` instances against the same database name and routes competing store operations through separate connections.
- It checks competing claim calls, competing stopped-experiment resume calls, and durable stop intent blocking a later claim across those connections.
- This exercises IndexedDB transaction serialization across independent Dexie connections in the test runtime. It is stronger than two Store objects sharing one Dexie instance, but it is **not** a browser multi-tab test or a separate-process test.
- TypeScript/Vitest have still not been run in this environment. Treat the suite as authored, not passed; CI execution remains the validation gate.


### Stale-worker fencing verification (2026-12-20)

- Tightened claim ownership: a new claim requires a non-empty token, and completion now requires both the persisted owner token and the completing attempt token to be non-empty and exactly equal. Missing-token records cannot complete through the equality of two undefined values.
- Added an independent-connection IndexedDB scenario: worker A claims, explicit recovery records its unknown outcome and clears ownership, worker B reclaims with a different token, and A's late completion is rejected. B's completion is then committed.
- The test asserts that the stale answer and attempt are not persisted and that the current owner's answer remains authoritative.
- Added a negative test for a running record with no owner token.
- These tests are authored but not executed here; TypeScript/Vitest and CI remain required validation.
