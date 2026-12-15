# Group A — AutoGen / CAMEL / AgentScope

Compared against the SuperAgents OS baseline (local-first TS/React/Dexie, EventBus + DI, UCB1/broadcast/race/cost routing, consortium + supervisor, React Flow pipelines, sandboxed workers, RAG debates, telemetry/time machine, Obsidian integration, plugin providers). Evidence is from real repo files fetched from `raw.githubusercontent.com` (paths cited as `repo path: symbol`). Items already in the baseline (providers, debates, RAG, consortium, EventBus, React Flow, telemetry, time machine, Obsidian, IndexedDB, Zod) are excluded.

---

## AutoGen

**Summary.** Microsoft's AutoGen is a Python multi-agent framework split into `autogen-core` (runtime, model context, message routing via topic/rpc) and `autogen-agentchat` (high-level `Team`/`Agent` API). Its distinctive value is in _team orchestration patterns_: several first-class `BaseGroupChatManager` subclasses (Magentic-One, Selector, Swarm, DiGraph) with a composable termination-condition algebra, plus team-as-agent nesting and per-source message filtering.

### Distinctive features (with repo evidence)

- **Magentic-One ledger orchestrator** — `python/packages/autogen-agentchat/src/autogen_agentchat/teams/_group_chat/_magentic_one/_magentic_one_orchestrator.py: MagenticOneOrchestrator`. Maintains `_task / _facts / _plan / _n_rounds / _n_stalls`, runs a separate progress ledger, and re-plans facts+plan on stalls (`max_stalls`, `_max_json_retries`), with dedicated prompts `ORCHESTRATOR_TASK_LEDGER_FACTS_UPDATE_PROMPT`, `ORCHESTRATOR_TASK_LEDGER_PLAN_UPDATE_PROMPT`, `ORCHESTRATOR_PROGRESS_LEDGER_PROMPT`.
- **LLM-based speaker selection** — `teams/_group_chat/_selector_group_chat.py: SelectorGroupChatManager.select_speaker` (l.152) uses a `ChatCompletionClient` + pluggable `selector_func` + `candidate_func` + `allow_repeated_speaker` + `max_selector_attempts` to pick the next speaker from message content.
- **Handoff-token control transfer (Swarm)** — `teams/_group_chat/_swarm_group_chat.py: SwarmGroupChatManager.select_speaker` (l.82) routes purely on the latest `HandoffMessage.target`; agents emit handoffs to pass control.
- **SocietyOfMindAgent (team-as-agent nesting)** — `agents/_society_of_mind_agent.py: SocietyOfMindAgent` wraps an inner `Team`, runs it, then summarizes via `response_prompt` into a single response, resetting the inner team each turn.
- **MessageFilterAgent (per-source context slicing)** — `agents/_message_filter_agent.py: MessageFilterAgent` + `PerSourceFilter(source, position="first"|"last", count)` + `MessageFilterConfig` trims the message history each wrapped agent sees by source.
- **Composable termination conditions** — `conditions/_terminations.py` exports `MaxMessageTermination`, `TextMentionTermination`, `StopMessageTermination`, `TokenUsageTermination`, `HandoffTermination`, `TimeoutTermination`, `ExternalTermination`, `SourceMatchTermination`, `TextMessageTermination`, `FunctionCallTermination`, `FunctionalTermination`, combinable with AND/OR.
- **CodeExecutorAgent with approval gate** — `agents/_code_executor_agent.py` exposes `ApprovalFuncType`/`ApprovalRequest`/`ApprovalResponse` so each execution is gated by a human/callback approval. _(DiGraph team routing in `teams/_group_chat/_graph/` is omitted — it overlaps with the baseline's React Flow pipelines.)_

### Gaps vs baseline

| Feature                                          | Impact | Effort | Fit note                                                                                                   |
| ------------------------------------------------ | ------ | ------ | ---------------------------------------------------------------------------------------------------------- |
| Magentic-One fact/plan ledger with stall re-plan | H      | M      | Prompt-driven state machine layered on existing supervisor trace; mostly prompts + a small FSM in TS.      |
| LLM-content speaker selection (Selector)         | H      | L–M    | Adds a model-driven next-speaker pick beside UCB1-bandit; selector/candidate funcs map to TS callbacks.    |
| Handoff-token control transfer                   | M      | M      | `HandoffMessage.target` routing; complements consortium topologies with agent-initiated control passing.   |
| SocietyOfMindAgent (recursive team-as-agent)     | M      | M      | Wrap a consortium so it presents as one agent to an outer consortium; needs inner-team summarization step. |
| MessageFilterAgent per-source slicing            | M      | L      | Declarative per-source message window in Dexie; good for inter-agent context isolation in large teams.     |
| Composable termination-condition algebra         | H      | L      | Pure TS composable predicates (max-msg/token/timeout/handoff/text-mention) with AND/OR; cheap, high value. |
| Code-execution approval gate                     | M      | L      | Approval callback before each sandboxed worker run; small wrapper over existing sandbox.                   |

---

## CAMEL

**Summary.** CAMEL-AI's `camel` package is a large research-oriented framework. Its distinctive contributions are the `RolePlaying` two-agent inception-prompting society, the `Workforce` task-decomposition society with a persistent `WorkflowMemoryManager` that reuses prior decompositions, knowledge-graph/role-assignment/task agents, and an enormous toolkit catalog (~90 integrations).

### Distinctive features (with repo evidence)

- **RolePlaying inception society** — `camel/societies/role_playing.py: RolePlaying` (l.43) runs an AI-user ↔ AI-assistant pair with `assistant_role_name`/`user_role_name` and an optional `critic_role_name` (CriticAgent or Human); prelude uses `TaskSpecifyAgent` and `TaskPlannerAgent` to specify and plan the task before inception prompting.
- **Workforce + WorkflowMemoryManager** — `camel/societies/workforce/workforce.py: Workforce` (6314 lines) decomposes tasks across `SingleAgentWorker`/`RolePlayingWorker` (see `workforce/single_agent_worker.py`, `role_playing_worker.py`); `camel/societies/workforce/workflow_memory_manager.py: WorkflowMemoryManager` (1746 lines) persists prior decompositions (`WorkflowConfig`, `WorkflowMetadata`) and retrieves them via `WorkflowSelectionMethod` (`AGENT_SELECTED`, `ROLE_NAME_MATCH`, `MOST_RECENT`, `ALL_AVAILABLE`).
- **WorkforceMetrics** — `camel/societies/workforce/workforce_metrics.py: WorkforceMetrics` ABC with `reset_task_data`, `dump_to_json`, `get_ascii_tree_representation`, `get_kpis` for per-task workforce KPIs + tree view.
- **KnowledgeGraphAgent (Graph RAG)** — `camel/agents/knowledge_graph_agent.py: KnowledgeGraphAgent` extracts `Node`/`Relationship` into `GraphElement` (via `camel.storages.graph_storages`) for Graph RAG.
- **RoleAssignmentAgent (auto-staffing)** — `camel/agents/role_assignment_agent.py: RoleAssignmentAgent` generates a role set from a task prompt.
- **Task/Critic/MultiHop agents** — `camel/agents/task_agent.py` (`TaskPlannerAgent`, `TaskSpecifyAgent`), `critic_agent.py: CriticAgent`, `multi_hop_generator_agent.py`.
- **~90 ready-made toolkits** — `camel/toolkits/` spans dev (github, terminal, code_execution), comms (slack, gmail, dingtalk, lark, whatsapp, wechat, reddit, twitter, linkedin), productivity (notion, google_calendar/drive/maps/scholar, ms_outlook), research (arxiv, semantic_scholar, pubmed, wolfram_alpha, openbb finance, earth_science), infra (stripe, zapier, bohrium compute, mcp_toolkit, playwright_mcp_toolkit), and media (image/video/audio analysis, pptx, excel).
- **Synthetic data generation** — `camel/datagen/` with `cot_datagen`, `self_instruct/`, `source2synth`, `self_improving_cot` (README l.178–196).

### Gaps vs baseline

| Feature                                                              | Impact | Effort     | Fit note                                                                                                                   |
| -------------------------------------------------------------------- | ------ | ---------- | -------------------------------------------------------------------------------------------------------------------------- |
| WorkflowMemoryManager (reusable decomposition memory)                | H      | H          | Persist+retrieve prior task-decomposition trees by similarity in Dexie; extends Obsidian checkpoints with workflow reuse.  |
| KnowledgeGraphAgent / Graph RAG                                      | H      | H          | Extract Node/Relationship from chunks; browser graph store is heavy — a lightweight adjacency-list in Dexie is feasible.   |
| RoleAssignmentAgent (auto-staffing from task)                        | M      | L          | One prompt that emits a role-set for a consortium; small TS agent over existing personas.                                  |
| RolePlaying inception pattern (AI-user/AI-assistant + critic)        | M      | L–M        | Two-agent inception prompting with task-specify/plan prelude; distinct from 3-position debates.                            |
| WorkforceMetrics (per-task KPIs + tree view)                         | L–M    | L          | KPI dump + ASCII/React tree over the existing telemetry dashboard.                                                         |
| Synthetic data generation pipelines (CoT/self-instruct/source2synth) | M      | M          | Generate SFT-style datasets locally; fits a worker pipeline writing to Dexie.                                              |
| Toolkit catalog breadth                                              | M      | H per tool | Only CORS-friendly subset (arxiv, scholar, search, weather, wolfram) works client-side; OAuth tools don't fit local-first. |

---

## AgentScope

**Summary.** ModelScope's AgentScope v2 is a Python agent framework whose standout design is a **composable middleware layer with 7 lifecycle hooks** wrapping the agent loop, a **permission engine** with per-tool matchers and modes, **steering/budget/model-router middleware**, an **A2A protocol adapter**, per-provider **message formatters**, and a **realtime WebRTC voice agent**.

### Distinctive features (with repo evidence)

- **Composable middleware (7 hooks)** — `src/agentscope/middleware/_base.py: MiddlewareBase` defines onion hooks (`on_reply`, `on_reasoning`, `on_check_permission`, `on_acting`, `on_model_call`, `on_compress_context` — before/after) plus transformer hook `on_system_prompt`; `middleware/__init__.py` ships `RAGMiddleware`, `ReplyBudgetControlMiddleware`, `ModelRouterMiddleware`, `SteeringMiddleware`, `AgenticMemoryMiddleware`, `TracingMiddleware`, `TTSMiddleware`, etc.
- **SteeringMiddleware (in-flight steering)** — `middleware/_steering.py: SteeringMiddleware` + `_steering_queue.py` (`SteeringInput`, `SteeringSource`, `SteeringQueue`, `SteeringReceipt`, `SteeringAcknowledgementUncertainError`) injects `HintBlock`s at reasoning boundaries to steer an active reply without interrupting model/tool calls.
- **ReplyBudgetControlMiddleware** — `middleware/_budget.py: ReplyBudgetControlMiddleware` enforces a per-reply token budget, injects a wrap-up `<system-reminder>` hint when exhausted, forces final response or a specific structured-output tool via `ToolChoice`, and retires its own hints (`_retire_budget_hints`, `_BUDGET_HINT_SOURCE`) on the next reply.
- **ModelRouterMiddleware** — `middleware/_model_router.py: ModelRouterMiddleware` + `ChatModelCandidate(name, model, description)` uses a `ClassifierModelBase` to pick the model per reply from input semantics.
- **PermissionEngine** — `src/agentscope/permission/_engine.py: PermissionEngine` with `PermissionRule`, `PermissionDecision`, `PermissionBehavior`, `PermissionMode` (e.g. `ACCEPT_EDITS`, bypass) and tool-specific `ToolBase.match_rule` (Bash substring/wildcard, Write/Read/Edit glob, generic).
- **A2A agent (federation)** — `src/agentscope/agent/_a2a_agent.py` uses `a2a.client.Client` + `AgentCard` to stream parts from a remote A2A-protocol agent as a local agent.
- **Per-provider Formatter layer** — `src/agentscope/formatter/` ships per-provider adapters (`_anthropic`, `_dashscope`, `_deepseek`, `_gemini`, `_minimax`, `_moonshot`, `_ollama`, `_openai`, `_openai_response`, `_volcengine`, `_xai`) over `_formatter_base.py`.
- **TeamPipeline (leader delegates via external tool)** — `pipeline/_team_pipeline.py: TeamPipeline` + `TeamMember(agent, description)` + `_TeamAssign(ToolBase)` external tool the leader calls to assign tasks the pipeline executes.
- **RealtimeAgent (WebRTC voice, shared session history)** — `agent/_realtime/` + `asr/` + README (2026-09/10 entries): realtime voice over WebRTC sharing the same session history as text (DashScope/OpenAI/Gemini/xAI realtime APIs).

### Gaps vs baseline

| Feature                                                                | Impact | Effort | Fit note                                                                                                                                     |
| ---------------------------------------------------------------------- | ------ | ------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Composable middleware lifecycle (7 hooks)                              | H      | M      | Orthogonal to EventBus: a per-agent interceptor chain around the reply/reason/act/call seams; unblocks steering/budget/router as middleware. |
| SteeringMiddleware (mid-reply steering)                                | H      | M–H    | Inject HintBlocks at streaming-reply boundaries; needs hooking into the model-call boundary in TS.                                           |
| PermissionEngine (rules + modes + per-tool matchers)                   | H      | M      | Declarative permission rules with ACCEPT_EDITS/bypass modes and glob/wildcard matching; complements Zod + sandbox with HITL gating.          |
| ReplyBudgetControlMiddleware (per-reply hard budget, graceful wrap-up) | M      | L–M    | Token-budget enforcement that forces a final answer; cheap on top of provider usage counters.                                                |
| ModelRouterMiddleware (classifier per-reply model pick)                | M      | L      | Lightweight classifier (rule-based or small local model) chooses among provider candidates per reply.                                        |
| A2A protocol agent adapter                                             | M      | M      | TS A2A client to federate with external agent services; value depends on remote A2A servers existing.                                        |
| Per-provider Formatter layer                                           | M      | M      | Refactor provider message-normalization into a `FormatterBase` per provider; clean separation over inline provider plugins.                  |
| RealtimeAgent (WebRTC voice)                                           | M      | H      | WebRTC + realtime APIs in browser; only if voice is in scope.                                                                                |
| TeamPipeline (delegation-as-tool)                                      | M      | L–M    | Leader calls a `_TeamAssign` tool to delegate; overlaps with supervisor/consortium but the tool-based delegation is a clean pattern.         |

---

## Top 3 gaps from Group A worth building (ranked, with reasoning)

1. **AgentScope composable middleware lifecycle (7 hooks)** — `middleware/_base.py: MiddlewareBase`. **Impact H, Effort M.** Highest leverage in the group and architecturally _orthogonal_ to the baseline's EventBus (EventBus broadcasts events; middleware composes around the call stack at the reply/reason/act/model-call/permission/compress/prompt seams). Building `MiddlewareBase` + hook points in TS once immediately unlocks four other gaps from this group — steering, budget, model-router, tracing — as drop-in middleware rather than bespoke features. The single highest-multiplier investment.

2. **CAMEL WorkflowMemoryManager (reusable task-decomposition memory)** — `camel/societies/workforce/workflow_memory_manager.py: WorkflowMemoryManager` with `WorkflowSelectionMethod` (`AGENT_SELECTED`/`ROLE_NAME_MATCH`/`MOST_RECENT`/`ALL_AVAILABLE`) over `WorkflowConfig`/`WorkflowMetadata`. **Impact H, Effort H.** Most novel capability vs the baseline: Obsidian `/checkpoint` persists _configs_, but WorkflowMemoryManager persists _task-decomposition trees_ and retrieves them by task/role similarity so a consortium reuses a proven decomposition for a similar new task. Heavy to build (similarity retrieval + reuse logic over a Dexie store of decomposition trees), but fills a gap nothing in the baseline covers.

3. **AutoGen Magentic-One ledger orchestrator** — `teams/_group_chat/_magentic_one/_magentic_one_orchestrator.py: MagenticOneOrchestrator` with `_facts`/`_plan`/`_n_stalls` and stall-triggered re-planning. **Impact H, Effort M.** A concrete, well-scoped upgrade to the existing supervisor: a structured single-orchestrator keeping an explicit fact + plan ledger, detecting stalls, and re-planning facts and plan mid-run. Mostly prompt engineering + a small FSM in TS layered on the supervisor's command-step trace; high payoff for long, complex consortium tasks.

_Honorable mention (cheap, high value):_ AutoGen's composable termination-condition algebra (`conditions/_terminations.py`) — **Impact H, Effort L** — pure-TS combinable predicates (`MaxMessage`/`TokenUsage`/`Timeout`/`Handoff`/`TextMention` with AND/OR) the baseline genuinely lacks; trivial to build, immediately useful. Excluded from the top 3 only because it is incremental rather than architecturally novel.
