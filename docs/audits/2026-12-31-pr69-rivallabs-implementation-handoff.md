# PR #69 — Rival Labs audit and implementation handoff

**Audit baseline:** `fd8ea63a025e8e61ebea42ef8703b24bf3720717`  
**PR:** [#69](https://github.com/egilyad/ai-os-new/pull/69)  
**Base:** `main` at `bdd3a118a5dc40a49f3666990743262be206221f`  
**Prepared:** 2026-12-31  
**Scope:** Rival Labs card inventory, service contracts, behavior claims, DI registration, tests, and semantic directory rename plan.

This document is a handoff specification, not a claim that every card has passed runtime integration testing. The 155-card inventory is complete; 24 concrete argument-contract mismatches and the functional findings below are confirmed from source. Cards not listed as mismatches must still pass the per-card verification gates in the implementation phase.

## 1. Executive result

- Rival Labs contains **155 cards in 17 phase groups**: G, H, I, J, K, L, M, N, P, Q, R, T, V, W, X, Y, Z.
- The cards reference **147 unique service properties** through `services-extras.ts`; all 147 names exist as lazy-service exports. This proves export-name coverage only, **not** successful runtime DI resolution.
- The directory tree contains **19 service families**: `rivals` plus `rivals2`–`rivals7`, `rivals9`–`rivals20`. There is no `rivals8` directory. Phase 39 is `phase39-debateplus.ts`; do not create a fictitious rivals8 family.
- `RIVALS_CATALOG` is a curated 12-entry subset, not a complete Rival Labs catalog.
- The UI is a generic probe surface: up to two text inputs, one Run action, generic result/error handling. It does not express per-card schemas, setup workflows, typed validation, risk classes, or confirmation requirements.
- The panel tests are shallow UI tests. They do not certify all 155 service methods. There is no `rivalLabsConfig.test.ts` in the audited tree.
- `LiteLlmService` **is registered** in `phase52-coding3.ts`; do not treat missing DI registration as a defect.

## 2. Complete 155-card inventory

| Phase | Cards | Count |
|---|---|---:|
| G | ReAct, Loader, RAG, Runtime, SWE, Aider, Modes, ScopedMem, Integrations, Character | 10 |
| H | Reasoning, SessionState, Dataset, FlowApi, DocStore, TypedAgent, CodePlan, Dialogue, BotRouter, Prototype | 10 |
| I | Copilot, Bedrock, CXF, Agentforce, Entity, Kore, Campaign, Employee, CodeAgent, Assistant, Gum | 11 |
| J | AppBuilder, IDE, PromptHub, Ontology, ACL, WorkQueue, Writer, Computer, Search, CodeExec | 10 |
| K | N8N, Make, Zapier, Temporal, Asset, Sensor, Voice, Support, Verify, Deck | 10 |
| L | Format, ArgTech | 2 |
| M | ForumPlus, Decision, Polis, Reflexion, Tree-of-Thought, SelfConsistency, SOAR, Atom, Meter, ErrorInbox | 10 |
| N | OpenClaw, DSH, Manus, Genspark | 4 |
| P | A2A-Spec, CacheRegistry, Dotprompt, Notebook, LiveBridge, Assist, VertexSearch, DeepResearch, QuotaGuard, StudioPack | 10 |
| Q | NetLogo, Mesa, Bonsai, Chainlit, Gradio, Chart, GraphViz, Malmo, Gym | 9 |
| R | Constitutional, Voyager, Smallville, AlphaCode, WorldModel, NeuroSymbolic, Swarm, ALife, Curiosity, QuantumDeep | 10 |
| T | ClaudeCode, MCP-Deep, Computer+, FilesApi, CacheControl, Project, DynamicWorkflow, Routine, AgentView | 9 |
| V | SciAgents, Sparks, AI-Scientist, LAteNT, 8-Stage, Cognitae, CogTeam, Syn, Helix, Ideator | 10 |
| W | RCK, Cognee, Metan, Concepts, SecondBrain, STORM, Blackboard, MetaCtrl, DOLORES, Episteme | 10 |
| X | Meta-KB, Research-OS, DeepResearch-2, Darwin, Qyvaria, Parliamentary, PolicyDebate, Socratic, Fishbowl, Delphi | 10 |
| Y | Pi Toolkit, Zed, Warp, GPT-Engineer, Goose, Continue, Tabby, GPT-Pilot, Void, Crush, CodeWhale | 11 |
| Z | Codex, GeminiCLI, Kilo, Interpreter, Mini-SWE, Helicone, Portkey, LiteLLM, Langfuse | 9 |
| **Total** | | **155** |

## 3. Confirmed card-to-service argument mismatches

The current card mapper allows only zero, one, or two string inputs. The following methods require a different shape or additional required arguments. Correct these with typed per-card input schemas and explicit argument mappers; do not patch by silently coercing arbitrary strings.

| Card | Service contract requirement | Current card call |
|---|---|---|
| SWE | `edit(path, oldText, newText)` | 2 strings |
| Aider | `applyEdit(path, format, payload)` | 2 strings |
| ScopedMem | `search(scope, ownerId, query, limit?)` | 2 strings |
| FlowApi | `invoke(token, inputObject?)` | 2 strings |
| Dialogue | `handleMessage(botId, sessionId, text)` | 2 strings |
| Prototype | `exportTranscript(title, lines[])` | 2 strings |
| CXF | `handleMessage(flowId, sessionId, text, params?)` | 2 strings |
| Entity | `extractList(text, values[])` | 2 strings |
| Gum | `forEach(items[], kind, refId)` | 2 strings |
| PromptHub | `render(name, varsObject?, version?)` | 2 strings |
| N8N | `run(workflowId, inputObject?)` | 2 strings |
| Make | `runScenario(structured input)` | 1 string |
| Zapier | `fire(zapId, payloadObject?)` | 2 strings |
| Temporal | `startRun(structured run definition)` | 1 string |
| Sensor | `poke(structured sensor input)` | 1 string |
| ForumPlus | `createPoll(topicId, question, options[])` | 2 strings; required options array missing |
| Meter | `gauge(name, value:number)` | 2 strings |
| Manus | `runVerified(verification object)` | 1 string |
| A2A-Spec | `submitTask(agentId, parts:A2APart[])` | 2 strings |
| Dotprompt | `render(name, varsObject?)` | 2 strings |
| Gradio | `predict(interfaceId, valuesObject)` | 2 strings |
| Chart | `spec(kind, series[])` | 2 free strings |
| GraphViz | `layout(nodes[], edgePairs[], mode)` | 2 comma-separated strings; mode missing |
| Malmo | `act(missionId, agent, move)` | 2 strings |

**Correction to the preliminary audit:** AppBuilder is not an argument mismatch. Its `scaffold(spec)` method accepts the one string supplied by its card.

## 4. Functional correctness and truthful-status findings

### High priority — fix before calling the workbench reliable

1. **Mini-SWE false pass:** fallback path can set `passed: true` without executing a real validation. Tests currently encode this behavior. A pass must require an actual successful check; otherwise return `not-evaluated` or `blocked`.
2. **Interpreter false success:** if `CodeExec.result(ticketId)` throws, the response/event can retain `ok: true`. Model explicit states: `not-configured`, `queued`, `completed`, `failed`; only completed execution may be successful.
3. **Campaign side effect:** `broadcast(campaignId)` sends through Gateway to the audience (up to 1000); the card has no separate preview/confirmation. Require an explicit review/approval boundary and display the target audience before sending.
4. **Sensor / tool result semantics:** ensure an exception from the underlying tool cannot be represented as `ok: true`. Return truthful status and preserve error detail for the UI.
5. **Delphi empty input:** zero estimates currently returns `consensus: true`. Empty input must be `not-evaluated`, not consensus.
6. **MetaKB ranking:** current scoring uses split-count logic that can award a positive score even when the search term is absent. Replace with a real token/relevance score and test no-match behavior.
7. **RAG critic unavailable:** the unavailable critic path currently behaves like a positive `SUFFICIENT` verdict. Distinguish `critic-unavailable/not-evaluated` from a positive quality verdict.

### Medium priority

- **Code Runner policy:** global blocking of `-i` also blocks legitimate `grep -i` and `sed -i`. Use command-aware validation and positive/negative tests. The current sidecar refuses all `/run` execution, so this is a latent policy defect, not evidence of currently enabled execution.
- **NVIDIA compliance:** `getCompliance()` reads a cache field that `connectNgc()` does not populate. Connect a real source or report unsupported.
- **NVIDIA region aggregation:** separate active, inactive, and unknown; do not count unknown as inactive.
- **LiteLLM contract test:** existing test expects a fake success string while the service now correctly throws when no upstream exists. Update the test to assert the unavailable/error contract and include it in an appropriate CI gate.

### Low priority / explicit test gaps

- AI Scientist and Ideator: assert honest null score and `not-evaluated` status.
- NVIDIA panel/service: cover empty state, connected/disconnected NGC, and ensure no invented metrics or costs.
- Full 155-card contract coverage: each card needs a test for mapper shape, required setup, no-setup state, result semantics, and side effects.
- Generic UI should distinguish read-only, local mutation, external side effect, and execution-capable actions.

## 5. Behavior classification: do not market placeholders as live integrations

Confirmed examples that must be labelled accurately:

- **Local records / simulated adapters:** Goose recipe playback only joins stored steps; GPT-Pilot creates a project-phase record but does not execute the phases; Pi dispatch returns formatted text rather than invoking a tool; Tabby returns prefix plus a marker rather than model inference; CodeWhale `applyPatch` records/counts text rather than applying a workspace patch; Warp `block` stores synthetic output and does not run a shell command; Codex stores a proposed diff and returns `applied:false`; Helicone stores local log records; Portkey stores local route configuration and returns a route string; Langfuse stores local traces.
- **LLM-dependent / fallback modes:** Continue, Void, Zed, Gemini CLI, Kilo, DeepResearch-2, GPT-Engineer and other adapters may use an LLM or ToolRunner when configured. Their fallback behavior must be labelled separately from successful execution. GPT-Engineer tool output does not by itself prove files were written.
- **Local stateful tools:** Research-OS, Qyvaria, Fishbowl and similar state structures perform local persistence/state changes; they are not automatically external integrations or full multi-agent simulations.
- **Template / demo behavior:** Darwin uses random string mutation and length-based fitness; Parliamentary randomizes mock parties; Policy Debate uses template pros/cons; EightStage and some cognitive demos produce staged/template-like outputs. Label these as demos until substantive algorithms/data sources are present.
- **Honest unavailable behavior:** LiteLLM explicitly throws when no upstream is configured. Preserve this honest unavailable state rather than replacing it with fabricated output.
- **Other execution boundaries:** CodeExec `submit` creates a queued local ticket; Voice `startCall` creates a local call record/event, not a real phone call; ClaudeCode `proposePlan` proposes/stores a plan and does not execute it; Computer actions require an approved ticket; MCPDeep `connectAll` performs a connection operation.

## 6. Preconditions that the card UI must expose

At minimum, implement setup guidance or a disabled/unavailable state for these cases:

- Ontology: define type and create instance before `runAction`; ToolRunner must exist.
- WorkQueue: push an item before claim.
- Asset: define/register the asset before materialize.
- N8N / Zapier / PromptHub / Dotprompt: create or publish the workflow/Zap/template and provide structured input.
- Verify: submit an answer and verify it before querying verified answers.
- Notebook: create a notebook before asking it questions.
- Bonsai: register simulation and define lesson before training.
- Gym: create environment before step.
- WorldModel: record state/action history before prediction.
- NeuroSymbolic: define predicates/axioms before meaningful query.
- Smallville: add observations/memories before reflection.
- QuantumDeep: define a non-empty QUBO before annealing.
- SOAR: seed facts/rules before cycle.
- Reflexion: may invoke tools and persist reflections; show side-effect class.
- AI Scientist: queue an idea before runNext.
- Latent: post blackboard entries before synthesis.
- Helix: add ontology terms before gap analysis.
- Syn: remember entries before sleep.
- Qyvaria: add nodes/edges before graph query.
- MetaKB: add documents before search.
- Socratic: queue questions before discussion.
- GPT-Pilot: launch creates a record only; status is a read operation.
- Void: create session before assist; current card only creates session.
- Goose: recipe creation is setup; runRecipe returns stored recipe text, not execution.
- Computer: requires approved ticket and explicit action parameters.

## 7. Side-effect and safety policy for the card surface

Every card must declare one capability class:

1. `read-only` — reads local state.
2. `local-write` — writes local state or emits internal events.
3. `external-effect` — sends a message, webhook, call, or remote action.
4. `tool-execution` — invokes ToolRunner, CodeExec, browser, shell, or an external tool.
5. `demo-only` — deterministic or random simulation/template without production backend.

For classes 3 and 4, require explicit preview, target display, and approval before execution. A generic one-click Run button is not sufficient for Campaign broadcast, Integrations trigger, Bedrock tool action, Assistant tool-enabled chat, Gum multi-run, Computer, Reflexion, or other tool-executing methods. Never infer that a method is safe merely because its name looks read-only.

## 8. Semantic rename proposal — all 19 families

The names below are proposals to replace numeric `rivals*` namespaces with domain names. Validate collisions and naming consistency before the bulk move.

| Current directory | Proposed semantic directory |
|---|---|
| `rivals` | `agent-orchestration` |
| `rivals2` | `agent-runtime` |
| `rivals3` | `reasoning-data-workflows` |
| `rivals4` | `enterprise-agent-connectors` |
| `rivals5` | `coding-workspace-tools` |
| `rivals6` | `workflow-automation-assets` |
| `rivals7` | `decision-quality-methods` |
| `rivals9` | `agent-platform-bridges` |
| `rivals10` | `research-knowledge-protocols` |
| `rivals11` | `simulation-visualization` |
| `rivals12` | `world-models-learning` |
| `rivals13` | `business-operations` |
| `rivals14` | `developer-workspace-infrastructure` |
| `rivals15` | `domain-specialist-agents` |
| `rivals16` | `cognitive-science-agents` |
| `rivals17` | `knowledge-cognition-systems` |
| `rivals18` | `research-knowledge-deliberation` |
| `rivals19` | `coding-agent-adapters` |
| `rivals20` | `developer-ai-runtime-adapters` |

Rename scope is broader than folder moves: update contract filenames/imports, service implementation imports, lazy-service exports, registration modules, tests, UI references, docs, generated indexes, aliases, and any path-based tooling. Search for both path strings and derived names. Do not mechanically rename persisted KV keys such as `goose-recipe/`, `codex/`, `langfuse/`, `portkey/`, `metakb/`, `qyvaria/`, etc. Storage keys are data contracts: preserve them or introduce an explicit backward-compatible migration with tests.

## 9. Required implementation sequence

### Phase 0 — baseline and guardrails
- Pin all work to the PR head SHA above; branch from that exact commit.
- Record current tests and CI results before changing behavior.
- Keep current public card keys and phase IDs stable during the migration.
- No unrelated UI redesign or feature expansion.

### Phase 1 — correctness and truthful status
- Fix Mini-SWE and Interpreter false-success states.
- Fix Sensor status semantics, Delphi empty-input result, MetaKB scoring, and RAG critic-unavailable state.
- Correct Code Runner policy with command-aware parsing.
- Fix NVIDIA compliance cache/unsupported state and region aggregation.
- Update LiteLLM contract tests.

### Phase 2 — typed card contracts
- Replace generic string-only `map(a,b)` with typed per-card input definitions and validators.
- Correct the 24 mismatches above.
- Provide setup/precondition hints and explicit `not-configured` / `not-ready` states.
- Add per-card contract tests for all 155 entries; no card may silently drop required arguments.
- Keep Format and ArgTech in Phase L: they are legitimate non-`rivals*` services and demonstrate that Rival Labs is a broader workbench.

### Phase 3 — action safety and honest capability labels
- Add capability metadata to each card.
- Add preview/approval for external-effect and tool-execution actions.
- Mark local simulations, template outputs, local records, and fallback paths explicitly.
- Do not claim real phone calls, shell execution, remote orchestration, patch application, or external SaaS integration unless the implementation actually performs it.

### Phase 4 — semantic namespace migration
- Move one family at a time using the mapping in section 8.
- Update imports/contracts/DI/tests/docs in the same change.
- Preserve stable service tokens and persisted KV namespaces; add compatibility adapters only where required.
- Run typecheck, lint, focused tests, stable tests, full tests, build, sidecar/security tests, and dependency/circular checks after each batch.
- Do not remove old path compatibility until all imports and tests prove the migration complete.

### Phase 5 — final acceptance
- All 155 cards have typed argument schemas and passing contract tests.
- All required preconditions are represented in UI.
- All side effects are classified and gated.
- No false `passed/ok/consensus` states remain.
- No fabricated metric or external-integration claims remain.
- All 19 old `rivals*` directory names are eliminated from source paths and imports, except explicit migration aliases/docs where intentionally retained.
- Full CI matrix passes, not merely the PR stable subset.
- Publish updated audit and migration notes.

## 10. CI / evidence limits

At the audited baseline, the available PR CI summary showed successful typecheck/lint, security audit, build, stable unit tests, Browser Sidecar, Presence, Windows Host Authority, Dependency Graph, and Circular Dependency checks. The PR workflow did **not** run the full unit-test matrix, coverage, E2E, screenshots, or deployment jobs. Therefore a green PR subset is not equivalent to full release certification.

The combined commit-status endpoint returned no legacy status entries during this handoff check; use GitHub Actions check-runs and workflow runs for current authoritative status. The PR API reported `mergeable: true` at the time of inspection, but that is not a substitute for required checks or review.

## 11. Verification checklist for the implementation owner

- [ ] Re-fetch PR head and verify it is still `fd8ea63a025e8e61ebea42ef8703b24bf3720717`; if not, rebase the audit.
- [ ] Build an executable 155-card test matrix from `RIVAL_PHASES`.
- [ ] Verify every card's target service is registered and resolvable from the actual runtime container.
- [ ] Verify every card's mapper output against the implementation signature, including optional values and enum constraints.
- [ ] Verify all setup preconditions and empty-state behavior.
- [ ] Verify side-effect approval paths and cancellation behavior.
- [ ] Verify no false success/quality states.
- [ ] Verify persisted KV compatibility and import-path migration.
- [ ] Run the complete CI matrix and record exact run IDs.
- [ ] Update this document with completed evidence and any deviations.

**Handoff status:** audit inventory and implementation plan prepared. The remaining per-card runtime/DI/behavior checks are explicit acceptance work in Phase 2 and Phase 5; do not describe the 155-card catalog as runtime-certified before those gates pass. No application source code was changed as part of this audit handoff.


## 12. Implementation progress — final correctness batch

The implementation is being stacked on the current PR #69 head, not on the earlier audit snapshot.

Additional work on branch `fix/pr69-rivallabs-final-batch`:
- Interpreter success events now require an explicit CodeExec `done:` result. Queued handoffs, rejected executor results, unavailable CodeExec and exceptions remain non-success.
- Mini-SWE no longer reports `passed: true` merely because Codex says a diff was applied; no test runner is wired into this adapter.
- RAG's SUFFICIENT matcher and MetaKB's Unicode tokenization regexes were corrected to use the intended regular-expression escapes.
- Campaign now exposes a read-only preview containing campaign ID/name/message, audience size and the maximum recipient cap before the existing confirmation gate can broadcast.
- Existing 24 typed-card mappings were strengthened with structured validation for Make modules, Temporal steps, Sensor input, Manus verification requests and A2A parts. Optional FlowAPI/Dotprompt/Zapier inputs and GraphViz default mode are preserved.
- Added focused tests for interpreter queued/rejected outcomes, Mini-SWE applied-but-unverified diffs, campaign preview, Unicode MetaKB matching, optional/structured card inputs, and confirmation/cancellation UI.
- Added a full-runtime DI test that resolves the configured method property for all 155 card proxies without invoking methods. This is a test gate, not a claimed passing result.

**Validation caveat:** GitHub has not yet produced a full CI run for this new branch. No local test run is claimed. Do not merge until the latest PR has fresh successful CI, including the full runtime/DI test and the full unit-test matrix.

The earlier stacked PR #70 was based on a superseded PR #69 head and diverged after PR #69 advanced. Its changes are being ported onto this current-base branch to avoid conflict-prone merging; do not merge PR #70.


### CI and branch consolidation update

- The first full PR #69 Type-check & Lint run at head `076c26ec` failed on one actionable error: `no-useless-assignment` in the Sensor tool exception branch. The branch now returns a locally constructed error string without assigning it to the shared `last` variable.
- The all-card runtime DI probe was moved to `src/kernel/service-registration/rivallabs-runtime-resolution.test.ts`, which is an integration test location and keeps the heavy runtime boot out of the stable test subset.
- The temporary stacked PRs #70 and #71 are closed/superseded. Their useful changes were fast-forwarded onto PR #69's branch; the active implementation is again consolidated in PR #69.
- Current PR #69 head: `638258505cb6172ff0214a0be01aa6ec786d2e6e`. Fresh GitHub checks are running. No merge or deployment has occurred.


## 13. Follow-up after green PR CI — approval and input-contract hardening

Verified PR #69 head `99fb475526c4f425e44c515ffe916e3e1ab6c864`: all seven associated GitHub Actions workflows completed successfully; PR remained open, up to date with `main`, and mergeable. This is the green result for that exact head only.

Subsequent implementation commits on the same PR branch:
- `02f40f2`: disables editable card inputs while an approval preview is pending, preventing the preview/execute time-of-check/time-of-use race.
- `2fc1420`: regression test verifies the input is locked during preview and that editing after preview invalidates the pending confirmation.
- `809c9a1` and `56646a5`: introduces a typed `RivalInputValidationError` and displays schema-validation errors inline rather than misreporting them as runtime failures.
- `8602015`: tests inline display of structured validation errors.
- `7beb093`: asserts all 155 catalog cards expose a method name and an explicit argument mapper; cards using field schemas must also expose a field mapper.

**Important:** these follow-up commits are newer than the verified green head. They require a fresh CI run. The 155-card mapper-presence test is not a claim that every signature or precondition is fully certified. Remaining Phase 2 work is per-card signature/precondition validation; Phase 3 still needs a complete capability classification. The semantic namespace migration (Phase 4) remains intentionally deferred until those contracts are stable.


### Approval-preview race and PR test wiring

Further changes after the prior green CI:
- `bddfd5a`: approval preview now validates the card's argument mapper first and, when no custom service preview exists, shows the exact method and mapped argument array rather than raw text fields.
- `dffd014`: adds tests that the mapped method arguments are displayed and invalid structured input prevents a preview or execution.
- `669c5e6`: adds the card UI regression tests and the all-card runtime method-resolution probe to the existing `test:rivallabs` script. The PR stable test command already invokes `test:rivallabs`, so these checks now run in the PR CI rather than merely existing in the repository.
- The UI locks inputs while a preview is pending, and any later edit invalidates the previous approval. Structured validation failures have a dedicated error type and are shown as validation feedback, not a generic runtime failure.

The above commits are newer than the last verified green CI result. Wait for fresh PR checks and inspect any failures before declaring this batch complete.


### Setup preconditions surfaced in the workbench

- Added optional per-card `precondition` metadata and visible “Before running” guidance.
- Initial coverage includes stateful/setup-dependent cards: Ontology, WorkQueue, Asset, N8N, Zapier, PromptHub, Dotprompt, Verify, Notebook, Bonsai, Gym, WorldModel, NeuroSymbolic, Smallville, Quantum, SOAR, AI Scientist, Latent, Helix, Syn, Qyvaria, MetaKB, Socratic, and Computer.
- Added config-level and UI-level regression tests for representative preconditions.
- These are actionable setup hints, not automatic provisioning; the workbench does not silently create upstream resources.

This precondition batch and all approval-preview hardening commits are newer than the earlier green CI. Latest head at this documentation update: `39e9a1032e2d9ddd85d3a57e8329b2908e6ca7af`; fresh checks were queued. Do not treat the older green result as validation for these changes.


### Full mapper-shape assertions for the audited mismatch set

- Added a table-driven regression test that invokes each of the 24 audited card mappers with representative valid input and asserts the exact argument array passed to the service method.
- Covered object/array JSON parsing, optional arguments, numeric conversion, newline splitting, comma splitting, enum checks, and the three-argument contracts.
- This is stronger than checking only that a mapper exists: it verifies exact argument positions and shapes for the identified mismatch set.
- Latest code commit for this batch: `c6661fab84b0903ea2c71f9da08d2abdf92facd3`. Fresh CI for the newest head is still pending; do not claim these new assertions have passed until GitHub reports success.


### Truthful behavior notes for local demos and conditional adapters

- Added per-card capability notes for known local/demo-only or conditionally configured adapters, including Goose, GPT-Pilot, Pi, Tabby, Warp, Codex, Void, Research-OS, Qyvaria, Fishbowl, Policy Debate, Parliament, Darwin, LiteLLM, GPT-Engineer, Continue, Gemini CLI, and Kilo.
- The UI surfaces these notes next to setup preconditions, so a card name cannot imply shell execution, model inference, a launched agent, or a remote platform when the implementation only stores local state, formats text, or needs an upstream provider.
- Added configuration and UI tests for representative notes.
- This is an explicit subset based on audited behavior, not a blanket capability classification of all 155 cards.
