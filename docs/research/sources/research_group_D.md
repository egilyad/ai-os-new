# Group D — Swarms / Magentic-One / AgentVerse

Research based on real repo source fetched 2026-11-22. Baseline = SuperAgents OS (local-first TS/React/Dexie, EventBus, DI, Web Workers, multi-strategy routing, providers, consortia, debates, RAG, React Flow pipelines, Supervisor trace, telemetry, time machine, Obsidian, 846 UI panels).

## Swarms

**Summary:** Swarms (kyegomez/swarms) ships `swarms/structs/` — 71 orchestration files exposing ~12 named swarm topologies behind a unified `SwarmRouter`. It is server/interop-heavy (MCP, A2A, X402, marketplace) and built for Python+OpenAI backends, not browser execution.

**Distinctive features (repo evidence):**

- `swarms/structs/agent_registry.py: AgentRegistry` — thread-safe agent library; dual store of live `Agent` objects + `AgentConfigSchema` Pydantic snapshots (uuid/name/desc/time_added/config); `query(condition)` predicate filter; `agents_to_json()` export; `add_many` via `ThreadPoolExecutor`.
- `swarms/structs/heavy_swarm.py: HeavySwarm.run()` — fixed 5-phase research topology: parallel Research/Analysis/Alternatives/Verification workers (`ContextThreadPoolExecutor`) + Synthesis agent; carries prior-loop results as context across `max_loops`; variants default(5)/medium(4)/heavy(16).
- `swarms/structs/mcp_deployer.py: MCPDeployer` + `a2a_server.py: A2AServer` / `a2a_client.py: A2AClient` — expose any agent/swarm AS an MCP server (auth + agent card + `SendMessage`) or A2A 1.0 endpoint; consume remote MCP/A2A agents.
- `swarms/structs/auto_swarm_builder.py: AutoSwarmBuilder` — generate agents + prompts + workflow from a natural-language description.
- `swarms/structs/groupchat.py: GroupChat` — bidding-based conversational turn-taking (`threshold`, `RESPOND_TOOL`): agents self-score relevance, highest bidder above threshold speaks.
- `swarms/structs/tree_swarm.py: ForestSwarm` — route tasks to expertise sub-trees of agents.
- `swarms/structs/agent.py: Agent(max_loops="auto")` — agent self-decides task completion (self-terminating loop).

**Gaps vs baseline:**

| Feature                                                                                    | Impact | Effort | Fit note                                                                               |
| ------------------------------------------------------------------------------------------ | ------ | ------ | -------------------------------------------------------------------------------------- |
| MCPDeployer / A2A expose-as-server interop                                                 | H      | H      | Conflicts with local-first no-server; needs a relay/worker to expose agents externally |
| AutoSwarmBuilder (NL → agents+prompts+topology)                                            | M      | M      | Perfect fit: LLM emits pipeline JSON loaded into existing React Flow constructor       |
| HeavySwarm 5-phase research preset (Research/Analysis/Alternatives/Verification/Synthesis) | M      | M      | Ship as a named React Flow pipeline template + parallel worker fan-out                 |
| GroupChat bidding turn-taking                                                              | M      | M      | New routing strategy in our router enum (alongside UCB1/race/broadcast)                |
| AgentRegistry predicate query + config-snapshot JSON export                                | M      | L      | Trivial in Dexie; thin layer over existing personas                                    |
| ForestSwarm expertise-tree routing                                                         | M      | M      | Router extension: route to sub-team by expertise embedding                             |
| `max_loops="auto"` self-termination                                                        | L      | L      | Add a self-termination heuristic to the Supervisor loop                                |

## Magentic-One

**Summary:** Magentic-One lives in AutoGen as `autogen_ext/teams/magentic_one.py` (`MagenticOne` subclassing `MagenticOneGroupChat`). It is a fixed 4-agent team (WebSurfer/FileSurfer/Coder/ComputerTerminal) driven by an orchestrator that keeps an explicit Task Ledger + per-step Progress Ledger and replans when stalled.

**Distinctive features (repo evidence):**

- `magentic_one.py: MagenticOne.__init__` instantiates `MultimodalWebSurfer("WebSurfer")`, `FileSurfer("FileSurfer")`, `MagenticOneCoderAgent("Coder")`, `CodeExecutionAgent("ComputerTerminal")`, optional `UserProxyAgent("User")` (HIL via `input_func`); `_validate_client_capabilities` checks function_calling + json_output + vision.
- Per the `MagenticOne` docstring (same file), the inherited `MagenticOneGroupChat` orchestrator maintains a **Task Ledger** ("needed facts and educated guesses") and a per-step **Progress Ledger** for self-reflection; when progress stalls for enough steps it updates the Task Ledger and creates a new plan; includes a fact-check loop.

**Gaps vs baseline:**

| Feature                                                            | Impact | Effort | Fit note                                                                                        |
| ------------------------------------------------------------------ | ------ | ------ | ----------------------------------------------------------------------------------------------- |
| MultimodalWebSurfer — vision-driven Chromium browser-control agent | H      | H      | High value but heavy local-first; could reuse in-browser context via CDP/Playwright in a worker |
| FileSurfer — autonomous local-file navigation agent                | M      | M      | Wraps File System Access API / Obsidian vault as an agent; extends existing vault integration   |
| Task Ledger + Progress Ledger w/ stall-detection auto-replan       | M-H    | M      | Natural upgrade of Supervisor command-step trace into a structured ledger + replan trigger      |
| Human-in-the-loop UserProxyAgent w/ `input_func` pause/resume      | M      | L      | Easy given 846 UI panels: render a prompt, await resume                                         |
| Dedicated fact-check verification sub-loop                         | L-M    | M      | Partially covered by debates/quality techniques; marginal add                                   |

## AgentVerse

**Summary:** AgentVerse (openbmb/AgentVerse — moved from the original MetaAgents-Group/AgentVerse org, now 404; ICLR 2024) is a config-driven framework with two modes: task-solving and simulation. Its signature idea is decomposing the environment into five swappable rule components.

**Distinctive features (repo evidence):**

- `agentverse/agentverse.py: AgentVerse` — orchestrator holding `List[BaseAgent]` + one `BaseEnvironment`; `from_task()` YAML factory; `run()` loops `environment.step()` until `is_done()`; `next()` returns one step's message.
- `agentverse/environments/base.py: BaseEnvironment` — `rule: BaseRule` field, abstract `step()`/`reset()`, `is_done()` turn counter, `report_metrics()` sums `agent.get_spend()`.
- README rule config (`environment.rule`): five pluggable components — **Describer** (per-turn per-agent env description), **Order** (`random`/`sequential`/`concurrent`), **Selector** (filters invalid responses), **Updater** (controls which agents' memories receive which responses), **Visibility** (which agents each agent can see, maintained as env changes).
- Simulation tasks in `agentverse/tasks/`: `prisoner_dilemma` (game-theoretic payoff), `nlp_classroom` (raise-hand turn-taking), `nlp_classroom_group`, `pokemon` (H5 game), `sde_team` (writer/tester/reviewer), `dba` (chief DBA + memory/CPU domain experts).
- `agentverse/tasks/__init__.py` — `@output_parser_registry.register(...)` decorator-based self-registration of parsers/agents/environments.

**Gaps vs baseline:**

| Feature                                                                             | Impact | Effort | Fit note                                                                  |
| ----------------------------------------------------------------------------------- | ------ | ------ | ------------------------------------------------------------------------- |
| 5-component environment rule pipeline (Describer/Order/Selector/Updater/Visibility) | M-H    | M      | Clean layer over consortia+EventBus+memory; subsumes the next two rows    |
| Visibility / information graph per agent (partial-info multi-agent)                 | M      | M      | Add per-agent visible-set to consortium message routing                   |
| Selective memory sharing Updater (not broadcast-all)                                | M      | M      | Extends memory worker with per-agent message routing rules                |
| Game-theoretic / classroom simulation environments as first-class                   | L-M    | M      | Niche; a consortia "simulation mode" preset (payoff matrices, raise-hand) |
| Order modes `random` + per-turn Describer dynamic context                           | L      | L      | Mild router + prompt-injection-per-turn additions                         |

## Top 3 gaps from Group D worth building (ranked)

1. **AgentVerse 5-component environment rule pipeline (Describer / Order / Selector / Updater / Visibility).** Impact M-H, Effort M. Highest leverage: one clean abstraction layered on our existing consortium + EventBus + memory worker that simultaneously delivers a visibility graph, selective memory sharing, response validity filtering, and dynamic per-turn context — all currently missing as unified primitives. Pure TS/Dexie, no architectural tension with local-first.

2. **Magentic-One Task Ledger + Progress Ledger with stall-detection auto-replan.** Impact M-H, Effort M. A structured upgrade of our Supervisor command-step trace: an explicit plan-state ledger (needed facts + guesses + per-step progress reflection) that auto-triggers a replan when the team stalls for N steps. Fits the local-first model perfectly; reuses Supervisor + EventBus.

3. **Swarms AutoSwarmBuilder (natural-language description → full swarm).** Impact M, Effort M. Biggest UX win for the least architectural cost: an LLM call that emits agents+prompts+topology as pipeline JSON, loaded straight into our existing React Flow visual constructor + deployment. Reuses providers, Zod validation, and the constructor we already have.

_Near-miss (high impact, high effort, architectural tension):_ Magentic-One's `MultimodalWebSurfer` — a vision-driven Chromium browser-control agent — is the highest-impact single gap in Group D, but it is Effort H and conflicts with the local-first/no-server constraint; feasible only by reusing the app's own browser context via CDP in a worker.

---

### Notes on sourcing

- Swarms README + `swarms/structs/` directory listing (71 files) + `heavy_swarm.py` + `agent_registry.py` fetched from `raw.githubusercontent.com/kyegomez/swarms/master/`.
- Magentic-One fetched from `raw.githubusercontent.com/microsoft/autogen/main/python/packages/autogen-ext/src/autogen_ext/teams/magentic_one.py` (single file, not the `magentic_one/` directory the task expected — AutoGen collapsed it). The orchestrator ledger/fact-check details come from the `MagenticOne` class docstring in that file (the `MagenticOneGroupChat` base lives in the `autogen_agentchat` package).
- AgentVerse: the original `MetaAgents-Group/AgentVerse` org is gone (404 on repo + README on both `master` and `main`). The repo was transferred to **openbmb/AgentVerse**; README + `agentverse/agentverse.py` + `agentverse/environments/base.py` fetched from `raw.githubusercontent.com/openbmb/AgentVerse/main/`. GitHub REST API was rate-limited (0/60) so directory listings came from README + cross-references rather than the contents API.
