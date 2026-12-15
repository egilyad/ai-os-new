# Group B — CrewAI / MetaGPT / ChatDev

Repo paths verified by direct fetch (GitHub API was rate-limited; raw.githubusercontent.com used). Note: the documented `src/crewai/...` paths are stale — CrewAI is now a UV workspace and the package lives at `lib/crewai/src/crewai/...`. ChatDev `master` is the 2.0 redesign; the legacy `chatdev/chat_chain.py` / `phase.py` / `role_playing.py` files no longer exist on any probed branch (`master`/`main`/`v1.0`) — the chain topology was replaced by a graph executor.

## CrewAI

**Summary.** A Python multi-agent framework built on two primitives: **Crews** (role-based agents running a `Process`) and **Flows** (`@start`/`@listen`/`@router` event-driven graphs over typed Pydantic state). The `Crew` class (`lib/crewai/src/crewai/crew.py`) orchestrates kickoff, training, replay, testing and checkpoint-forking; tasks carry guardrails and structured outputs.

**Distinctive features (repo evidence).**

- `Process.hierarchical` with an auto-assigned manager: `crew.py:_create_manager_agent`, `manager_llm`/`manager_agent` fields, `_inject_delegation_tools` + `BaseAgent.get_delegation_tools` (`base_agent.py:701`) — manager delegates/validates tasks across agents.
- **Flows** declarative authoring: `flow/flow.py:Flow`, `crewai.flow.dsl` (`@start`, `@listen`, `@router`, `or_`, `and_`), `crewai.flow.persistence:persist` — conditional branching + state persistence between steps.
- **Agent training from human feedback**: `crew.py:train()`, `_setup_for_training`, `_train`/`_train_iteration` attrs, `CrewTrainingHandler` import (`crew.py:154`), `trained_agents_file` field (`crew.py:342`) — collects per-agent suggestion deltas over iterations, persisted to pickle, re-applied at inference.
- **Execution replay from a task**: `crew.py:replay(task_id, inputs)`, `_validate_replay_tasks`, `TaskOutputStorageHandler` — re-runs from a stored intermediate `TaskOutput` with prior context.
- **Evaluation test harness**: `crew.py:test()` — runs the crew _n_ times and scores outputs against expectations.
- **Checkpoint fork/branch**: `crew.py:fork()`, `Crew.from_checkpoint`, `BaseAgent.fork(config, branch)` (`base_agent.py:435`) — branch a crew/agent from a checkpoint for what-if runs.
- **Per-task guardrails**: `task.py:validate_guardrail_function`, `_invoke_guardrail_function`, `_apply_guardrail_result`, `ensure_guardrails_is_list_of_callables` — output validator callable that can reject + retry a task.
- **MCP / platform / multimodal tool injection**: `_inject_mcp_tools`, `_inject_platform_tools`, `_add_multimodal_tools`, `_add_code_execution_tools` (`crew.py:1788-1827`); `BaseAgent.get_mcp_tools(mcps: list[MCPServerConfig])`.

**Gaps vs baseline.** (Excluded as already-covered: providers, debates, RAG/knowledge, consortium, EventBus ≈ Flows, React Flow pipelines, telemetry, time machine, IndexedDB, Supervisor ≈ hierarchical manager, topologies/execution modes, Zod, Mermaid, personas/roles/tasks.)

| Feature                                                                                    | Impact | Effort | Fit note                                                                                                          |
| ------------------------------------------------------------------------------------------ | ------ | ------ | ----------------------------------------------------------------------------------------------------------------- |
| Agent training from human feedback (`train()`/`CrewTrainingHandler`/`trained_agents_file`) | M      | M      | Per-agent suggestion-delta store in Dexie, applied at prompt-build; complements (not duplicates) time machine.    |
| Execution replay from a task (`replay()`/`TaskOutputStorageHandler`)                       | M      | M      | Re-run pipeline from a stored node output; needs persisted `TaskOutput` per node, distinct from read-only traces. |
| Evaluation test harness (`test()`, n-run scoring)                                          | M      | M      | Multi-run eval with assertions over agent outputs; telemetry observes but does not score.                         |
| Per-task output guardrails (`_invoke_guardrail_function`/reject+retry)                     | M      | L      | Zod validates structure; guardrail is a callable that retries with feedback — small add onto Task.                |
| Checkpoint fork/branch (`fork()`/`BaseAgent.fork`)                                         | L-M    | M      | Time machine is linear config history; branching fork of runtime state for what-if is new.                        |
| MCP tool-server client (`get_mcp_tools`/`MCPServerConfig`)                                 | M      | H      | Browser can speak Streamable-HTTP/SSE MCP (not stdio); widens external tool surface.                              |
| Async task + later join in a sequential plan (`_execute_async_tasks`)                      | L-M    | M      | Side-by-side mode covers parallel; async-then-join within a plan is a finer pattern.                              |

## MetaGPT

**Summary.** A framework whose thesis is `Code = SOP(Team)` (`metagpt/team.py:Team`). A `Team` holds `Role`s in an `Environment`; roles run an autonomous observe→think→act ReAct loop, self-plan via `PLAN_AND_ACT`, and the team runs under a dollar **investment** budget that aborts on exhaustion. Ships a full SDLC role chain (PM → Architect → PM → Engineer) producing a structured repo.

**Distinctive features (repo evidence).**

- **Team investment / hard budget cap**: `team.py:Team.invest(investment)` sets `cost_manager.max_budget`; `_check_balance()` raises `NoMoneyException` when `total_cost >= max_budget`; `Team.run(n_round)` halts. Distinct from cost-_optimized_ routing — this is a ceiling that aborts.
- **Agent self-planning (plan-and-act)**: `roles/role.py:Role._plan_and_act()`, `_act_on_task(current_task: Task) -> TaskResult`, `RoleReactMode` enum (`BY_ORDER`/`REACT`/`PLAN_AND_ACT`), `Plan`/`Task`/`TaskResult` schema classes (`schema.py:457,480,496`). An agent decomposes its goal into a `Plan` of `Task`s and executes them, tracking each `TaskResult`.
- **Per-agent ReAct loop + watch-based triggering**: `Role._observe()/_think()/_act()/_react()`, `_watch(actions)` (`role.py:284`), `is_idle` (`role.py:557`). A role reacts only when a watched action type fires; team stops when `env.is_idle`.
- **Environment as typed read/write API**: `environment/base_env.py:ExtEnv.read_from_api`/`write_thru_api`, `mark_as_readable`/`mark_as_writeable`, `Environment.publish_message`/`archive`/`is_idle`. Agents interact with the env via typed APIs, not only messages.
- **Idle-termination + archive**: `base_env.py:Environment.is_idle`, `archive(auto_archive)`; `Team.run` breaks on idle and archives history.
- **Write→run→test-verify→fix loop**: `Engineer._is_pass(summary)`, `_act_summarize`, `RunCodeContext`/`RunCodeResult` (`schema.py:811,824`) — generate, execute, check pass/fail, iterate.
- **Full SDLC role chain → structured repo**: `roles/product_manager.py`, `roles/architect.py`, `roles/project_manager.py`, `roles/engineer.py`; actions `write_prd.py`/`design_api.py`/`write_code.py`/`write_test.py`/`summarize_code.py`; `software_company.generate_repo` → `ProjectRepo`.
- **Structured UML artifacts**: `schema.py:UMLClassMeta`/`UMLClassAttribute`/`UMLClassMethod`/`UMLClassView` — architect emits UML as structured data.

**Gaps vs baseline.** (Excluded: providers, debates, RAG/memory, consortium, EventBus, React Flow, telemetry, time machine, Obsidian, IndexedDB, personas/roles/tasks/topologies, Supervisor, Zod, Mermaid.)

| Feature                                                                                      | Impact | Effort | Fit note                                                                                                                   |
| -------------------------------------------------------------------------------------------- | ------ | ------ | -------------------------------------------------------------------------------------------------------------------------- |
| Agent self-planning / plan-and-act (`_plan_and_act`/`Plan`/`TaskResult`)                     | H      | M      | Agent decomposes its own goal into a task plan + tracks results; today plans are external/orchestrated. Highest-value gap. |
| Hard cost-budget cap that aborts (`invest`/`_check_balance`/`NoMoneyException`)              | M      | L      | Cumulative-cost guard that halts the run; cheap given existing cost telemetry.                                             |
| Per-agent ReAct observe→think→act loop + watch-trigger (`_observe`/`_think`/`_act`/`_watch`) | M      | M      | Autonomous agent loop reacting to watched action types; complements (not duplicates) Supervisor.                           |
| Idle-termination detection (`env.is_idle`) + archive                                         | M      | L-M    | Stop when no agent has pending work; clean termination signal for pipelines.                                               |
| Incremental code plan-and-change (`_act_code_plan_and_change`/`CodePlanAndChangeContext`)    | M      | M-H    | Plan diffs against an existing codebase; extends our sandbox exec toward edit-existing-code.                               |
| Write→run→test-verify→fix loop (`_is_pass`/`RunCodeContext`)                                 | M      | M      | Automated code→execute→test-pass-check→fix cycle over the Web Worker sandbox.                                              |
| Environment as typed read/write API (`read_from_api`/`write_thru_api`)                       | L-M    | M      | Agents mutate shared env state via typed APIs vs. pure message-passing.                                                    |
| SDLC role-chain pipeline producing a structured repo (`generate_repo`/`ProjectRepo`)         | M      | H      | A vertical software-company pipeline; could ship as a React Flow template.                                                 |

## ChatDev

**Summary.** ChatDev 2.0 (`master`) is a **graph-based** workflow platform: YAML-defined node/edge graphs executed by `GraphExecutor` (`workflow/graph.py`) with compiled edge conditions, DAG/cycle/majority-vote strategies, per-node memory + pre/post-gen thinking stages, a human-in-the-loop prompt service, and cooperative cancellation. The v1 "virtual software company" chain (`chat_chain.py`/`phase.py`/`role_playing.py`) has been removed from `master`.

**Distinctive features (repo evidence).**

- **Graph executor with compiled edge-condition routing**: `workflow/graph.py:GraphExecutor.execute_graph`, `_prepare_edge_conditions` ("Compile registered edge condition types into callable evaluators"), `_process_edge_output`, `_get_dynamic_config_for_node`/`_execute_with_dynamic_config`; `runtime/edge/conditions.build_edge_condition_manager`; `runtime/edge/processors.build_edge_processor` — edges carry compiled condition + payload-processor functions.
- **DAG / Cycle / Majority-vote execution strategies**: `workflow/runtime` exports `DagExecutionStrategy`, `CycleExecutionStrategy`, `MajorityVoteStrategy`; `workflow/cycle_manager:CycleManager`; `GraphConfig.is_majority_voting` (`entity/graph_config.py`) — run a subgraph on a loop, or fan out and take the majority.
- **Human-in-the-loop node + pluggable prompt channels**: `utils/human_prompt:HumanPromptService`, `CliPromptChannel`, `resolve_prompt_channel`; `_ensure_human_prompt_service` + `global_state["human_prompt"]` (`graph.py:215,240`); `entity/enums.py:EventType.HUMAN_INTERACTION`. A node can request human input mid-execution.
- **Per-agent pre-gen / post-gen thinking stages**: `entity/enums.py:AgentExecFlowStage` = `PRE_GEN_THINKING`/`GEN`/`POST_GEN_THINKING`/`FINISHED`; `runtime/node/agent/thinking:ThinkingManagerBase`/`ThinkingManagerFactory`; `_build_thinking_managers` — a standardized think-before → generate → think-after wrapper per agent call.
- **Per-node memory stores**: `runtime/node/agent/memory:MemoryBase`/`MemoryFactory`/`MemoryManager`, `_build_global_memories`/`_build_agent_memories`, `SimpleMemoryConfig`/`MemoryStoreConfig` — memory scoped per node, not just per session.
- **Cooperative cancellation**: `GraphExecutor.request_cancel(reason)`, `is_cancelled`, `_raise_if_cancelled`, `WorkflowCancelledError`, `cancel_event: threading.Event` — graceful cancel with a reason propagated through the graph.
- **Schema registry + YAML validation**: `runtime/bootstrap/schema.ensure_schema_registry_populated`, `utils/schema_exporter.build_schema_response`/`SchemaResolutionError`, `check.check.load_config`, `make validate-yamls` — declarative workflow definition validated against a registry of node/edge/provider types.
- **Legacy v1 capabilities still cited in README**: human reviewer role (`--config Human`), git mode (`"git_management":"True"`), incremental dev (`--config incremental --path`), experiential co-learning / IER (experience acquisition→utilization→propagation→elimination across tasks), MacNet DAG for 1000+ agents, Puppeteer RL orchestrator (`puppeteer` branch).

**Gaps vs baseline.** (Excluded: React Flow pipelines, execution modes race/broadcast, UCB1 routing, EventBus, telemetry/traces/timeline/audits, memory worker + hybrid search, sandboxed code exec, Zod, time machine.)

| Feature                                                                                                                                           | Impact | Effort | Fit note                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------ | ------------------------------------------------------------------------------------------------------------------------ |
| Human-in-the-loop node + pluggable prompt channels (`HumanPromptService`/`HUMAN_INTERACTION`)                                                     | M      | M      | Approval/review node injected into a pipeline; prompt channel = our UI modal. Universal need.                            |
| Edge-condition routing + cycle (loop) + majority-vote strategies (`CycleExecutionStrategy`/`MajorityVoteStrategy`/`build_edge_condition_manager`) | M      | M      | Compiled per-edge conditions + loop subgraph + majority aggregation — race ≠ majority vote, and no cycle strategy today. |
| Per-agent pre-gen/post-gen thinking stages (`AgentExecFlowStage`/`ThinkingManager`)                                                               | M      | M      | Standardized think-before/after wrapper per agent call; debates are a separate mode, this is per-call staging.           |
| Cross-task experiential co-learning / IER (acquire→use→propagate→eliminate)                                                                       | M-H    | H      | A cross-session shortcut/experience store with lifecycle; memory is within-session retrieval today.                      |
| Cooperative workflow cancellation (`request_cancel`/`WorkflowCancelledError`)                                                                     | M      | L      | Graceful cancel-with-reason through the graph; worker.terminate is blunt.                                                |
| Agent-driven git VCS of artifacts (`git_management`)                                                                                              | L-M    | M      | Commit/branch generated artifacts; time machine is config history, not artifact VCS.                                     |
| RL-trained central orchestrator (Puppeteer, `puppeteer` branch)                                                                                   | M      | H      | UCB1 bandit is online selection; full RL policy is a bigger lift, research-stage.                                        |
| MacNet DAG for 1000+ agents w/ bounded context                                                                                                    | L      | H      | We don't run 1000 agents; low priority.                                                                                  |

## Top 3 gaps from Group B worth building (ranked)

1. **MetaGPT agent self-planning (plan-and-act)** — `Role._plan_and_act` / `_act_on_task` / `Plan`+`Task`+`TaskResult` schema. **Impact H / Effort M.** Today plans are authored externally and orchestrated by our topologies/Supervisor; an agent that decomposes its own goal into a tracked task plan and executes it is a genuinely new capability that leverages the existing Task/topology infra. This is the single highest-value, best-fitting gap in Group B.
2. **ChatDev human-in-the-loop node with pluggable prompt channels** — `HumanPromptService` / `CliPromptChannel` / `EventType.HUMAN_INTERACTION` injected via graph global state. **Impact M / Effort M.** A first-class approval/review node that suspends a pipeline and surfaces a prompt to the user maps cleanly onto React Flow + EventBus (suspend on an event, resume on user response). Fills a real, frequently-requested hole.
3. **MetaGPT hard cost-budget cap that aborts execution** — `Team.invest` / `cost_manager.max_budget` / `_check_balance` → `NoMoneyException`. **Impact M / Effort L.** We already track cost (cost-optimized routing, telemetry) but have no ceiling that _halts_ a run when the budget is exhausted. Cheapest build in the group (cumulative-cost guard + abort event) with high practical value for production runs.

_Runners-up considered:_ CrewAI agent-training-from-feedback (M/M), CrewAI execution replay (M/M), ChatDev majority-vote + cycle execution strategies (M/M), ChatDev experiential co-learning / IER (M-H/H — too expensive for first pass), CrewAI per-task guardrails (M/L).
