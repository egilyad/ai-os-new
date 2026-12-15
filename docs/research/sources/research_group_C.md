# Group C — LangGraph / OpenAI Swarm / Agency Swarm

Researched against the SuperAgents OS baseline (local-first TS/React/Dexie, EventBus 581 types, React Flow pipelines, consortium/teams, UCB1/race/broadcast routing, RAG+BM25, debates, telemetry, config time machine, multi-provider plugin LLMs). Every claim below is backed by a real file fetched from the repo (raw.githubusercontent.com). Note: the repos have moved — `swarm/core.py` is flat (not `swarm/core/swarm.py`), LangGraph's `pregel/__init__.py` now re-exports `Pregel`/`NodeBuilder` from `langgraph.pregel.main`, and Agency Swarm v2.0.0-beta uses a `src/` layout and is built on the OpenAI Agents SDK (`openai-agents==0.22.3`).

## LangGraph

### Summary

LangGraph is a low-level, Pregel/BSP-inspired orchestration framework for **stateful, long-running, durable** agents (`libs/langgraph/langgraph/pregel/main.py: Pregel`, docstring "Plan, Execution, and Update phases per step"). A `StateGraph` is a builder that must be `.compile()`-d into a `CompiledStateGraph` (a `Pregel` subclass) before it can run. Execution state is materialised as typed **channels** with reducers, snapshotted by a **checkpointer**, and controllable via `Command`/`Send`/`interrupt`.

### Distinctive features (with repo evidence)

1. **Pregel superstep engine** — `pregel/main.py: Pregel` with class attrs `nodes`, `channels`, `step_timeout`, `retry_policy`, `cache_policy`, `checkpointer`, `store`; channels include `LastValue`, `Topic` (PubSub, dedup/accumulate), `Context`, `BinaryOperatorAggregate` (docstring). Bulk-Synchronous-Parallel plan→execute→update loop per step.
2. **StateGraph builder with join barriers** — `graph/state.py: StateGraph.add_edge(start_key: str | list[str], end_key)`; when `start_key` is a list the edge lands in `waiting_edges`, so the end node waits for **all** starts — declarative fan-in/barrier joins.
3. **Conditional + programmatic routing** — `StateGraph.add_conditional_edges(source, path, path_map)` plus `Command(goto=Send|Sequence, update=, resume=, graph=)` (`types.py: Command`) and `Send(node, arg, timeout)` for map-reduce fan-out from inside a node.
4. **Typed state channels with reducers** — `graph/state.py: _get_channels`, `_is_field_binop` resolves `Annotated[T, reducer]` annotations into `BinaryOperatorAggregate` channels; state merges are declarative per-field, not ad-hoc.
5. **Durable checkpointing + resume** — `Pregel.checkpointer`, `_resolve_checkpointer`, `_migrate_checkpoint`, `get_state`, `bulk_update_state`; README: agents "persist through failures and … resuming from exactly where they left off."
6. **Execution-state time travel** — `Pregel.get_state_history(config, filter, before, limit)` iterates past `StateSnapshot`s; `bulk_update_state` rewrites/forks from any past snapshot. `StateSnapshot` (`types.py`) carries `values, next, config, metadata, created_at, parent_config, tasks, interrupts`.
7. **Human-in-the-loop interrupts** — `compile(interrupt_before=, interrupt_after=)` (`state.py`); `Interrupt(value, id, response_schema)` and `Command(resume=)` (`types.py`) pause at a node and resume with a **typed** human payload.
8. **Per-node policies** — `add_node(retry_policy=, cache_policy=, error_handler=, timeout=, destinations=, defer=)` (`state.py`); `RetryPolicy(initial_interval, backoff_factor, max_interval, max_attempts, jitter, retry_on)`, `CachePolicy(key_func, ttl)`, `TimeoutPolicy(run_timeout, idle_timeout, refresh_on)`, `TracePolicy(process_inputs, process_outputs)` (`types.py`).
9. **Subgraph namespacing** — `Pregel.get_subgraphs(namespace, recurse)` + `_subgraph_for_namespace` for nested, independently-checkpointed subgraphs.

### Gaps vs baseline

| Feature                                                                                                       | Impact | Effort | Fit note                                                                                                        |
| ------------------------------------------------------------------------------------------------------------- | ------ | ------ | --------------------------------------------------------------------------------------------------------------- |
| Durable execution checkpoint + resume-from-failure (`Pregel.checkpointer`, `_migrate_checkpoint`)             | H      | M      | Dexie stores per-superstep snapshots; we have config time-machine but NOT mid-run resume after tab close/crash. |
| HITL interrupts with typed resume (`interrupt_before/after`, `Command(resume=)`, `Interrupt.response_schema`) | H      | M      | Supervisor command-step trace ≠ declarative pause-with-schema; maps onto React Flow nodes + Zod resume schema.  |
| Execution-state time travel (`get_state_history`, `bulk_update_state`)                                        | M      | M      | Our time machine is config history; this forks from any past _runtime_ state.                                   |
| Typed state channels + reducers (`BinaryOperatorAggregate`, `Topic`, `LastValue`)                             | M      | M      | EventBus is events, not declarative per-field merge semantics for concurrent agent outputs.                     |
| Programmatic fan-out `Send(node, arg)` + `Command(goto=)`                                                     | M      | M      | Our routing is strategy-level (UCB1/race); this is per-node map-reduce dispatch.                                |
| Per-node `CachePolicy(key_func, ttl)`                                                                         | M      | L      | Easy Dexie cache keyed by serialised node inputs; deterministic re-runs.                                        |
| Per-node `RetryPolicy` (backoff+jitter+`retry_on`)                                                            | M      | L      | We health-check providers but don't retry individual node actions with backoff.                                 |
| `TimeoutPolicy(run_timeout, idle_timeout)`                                                                    | L      | L      | Web Workers already terminateable; minor.                                                                       |
| Subgraph namespacing w/ independent checkpoints                                                               | L      | M      | Consortia exist but not as namespaced, independently-checkpointed nested graphs.                                |

## OpenAI Swarm

### Summary

Swarm is a deliberately tiny **educational** framework (README: "experimental", superseded by the OpenAI Agents SDK). Two primitives — `Agent` and **handoff** — driven by a single client loop `Swarm.run` (`swarm/core.py`) over the Chat Completions API, with no state between calls.

### Distinctive features (with repo evidence)

1. **Handoff-by-returning-an-Agent** — `swarm/types.py: Result(value, agent, context_variables)`; a tool returns `Result(agent=other)` or just `other` to transfer control; `Swarm.run` reassigns `active_agent = partial_response.agent` (`core.py`).
2. **Context variables, auto-injected** — `Agent`/`Result` carry `context_variables: dict`; `Swarm.run` does `context_variables.update(...)` each turn and functions declaring a `context_variables` parameter get it auto-populated (`core.py: handle_tool_calls`).
3. **Callable instructions** — `Agent.instructions: Union[str, Callable[[], str]]` (`types.py`); system prompt regenerated per turn, can read context variables.
4. **`function_to_json` auto-schema** — `swarm/util.py: function_to_json(func)` maps Python type hints→JSON types (`str→"string"`, `int→"integer"`…), `__doc__`→`description`, params without defaults→`required`.
5. **Agent-switch streaming markers** — `run_and_stream` (`core.py`) emits `{"delim":"start"}`/`{"delim":"end"}` and `{"response": Response}` alongside Chat Completions deltas.
6. **Per-agent `parallel_tool_calls` and `tool_choice`** — `Agent` fields (`types.py`).

### Gaps vs baseline

| Feature                                                     | Impact | Effort | Fit note                                                                                                            |
| ----------------------------------------------------------- | ------ | ------ | ------------------------------------------------------------------------------------------------------------------- |
| Context-variables auto-injection into tool signatures       | M      | L      | A shared mutable dict auto-bound to any tool fn declaring it — lighter than EventBus for cross-agent scratch state. |
| Callable instructions (`Callable[[], str]` reading context) | L      | L      | Personas exist but aren't dynamic per-turn prompt generators.                                                       |
| `Result(value, agent, context)` triple-return               | L      | L      | Syntactic sugar; supervisor trace already covers handoff.                                                           |

Swarm's `function_to_json`, streaming markers, `parallel_tool_calls`, and handoffs are **already covered** by our Zod 4 validation, provider streaming, and supervisor/routing — not listed as gaps. Honest verdict: Swarm has very little we don't already have; it is the weakest source of new ideas in Group C.

## Agency Swarm

### Summary

Agency Swarm v2.0.0-beta (`pyproject.toml`) is an ** organisational / role-based** multi-agent framework built on the OpenAI Agents SDK. An `Agency` is a directed graph of role-playing `Agent`s (CEO, VA, Developer…) wired by `communication_flows` using the `>` operator, where each agent can auto-ingest OpenAPI specs and MCP servers as tools.

### Distinctive features (with repo evidence)

1. **Directional `>`/`<` communication flows** — `src/agency_swarm/agent/core.py: Agent.__gt__(other) -> AgentFlow` / `__lt__`; `Agency(*entry_point_agents, communication_flows=[ceo > dev, ...])` (`agency/core.py`); only declared flows get a scoped `send_message` tool via `register_subagent` (`agent/core.py`).
2. **OpenAPI → tools** — `Agent(_parse_schemas)` reads `schemas_folder` + `api_headers` + `api_params` and calls `parse_schemas(self)` to auto-generate tools from OpenAPI specs (`agent/core.py`); README: `ToolFactory.from_openapi_schema()`.
3. **MCP tool servers** — `Agency(shared_mcp_servers=[...])` + `Agent.ensure_mcp_tools()` (`agency/core.py`, `agent/core.py`); deps `mcp>=2`, `fastmcp>=4` (`pyproject.toml`).
4. **State persistence callbacks** — `Agency(load_threads_callback, save_threads_callback)` (`agency/core.py`); pluggable thread store.
5. **Realtime voice agency** — `Agency.to_realtime(agent) -> RealtimeAgency`, `randomize_agent_voices`, `voice_random_seed` (`agency/core.py`); `enable_realtime` in `run_fastapi`.
6. **ag-ui-protocol + FastAPI server** — `run_fastapi(host, port, enable_agui=, enable_realtime=, oauth_user_id_dependency=)` (`agency/core.py`); dep `ag-ui-protocol>=0.1.18` (`pyproject.toml`).
7. **Per-agent file vault + vector store** — `Agent(files_folder)` with "vector store auto-detection", `upload_file(path, include_in_vector_store=True)` (`agent/core.py`).
8. **Shared manifesto + conversation starters** — `shared_instructions` / `agency_manifesto.md`, `conversation_starters`, `quick_replies`, `warm_conversation_starters_cache` (`agency/core.py`, `agent/core.py`).
9. **Visualization** — `get_agency_graph(include_tools)`, `visualize(output_file=".html")` (`agency/core.py`).

### Gaps vs baseline

| Feature                                                                          | Impact | Effort | Fit note                                                                                                         |
| -------------------------------------------------------------------------------- | ------ | ------ | ---------------------------------------------------------------------------------------------------------------- |
| OpenAPI spec → agent tools (`_parse_schemas`, `ToolFactory.from_openapi_schema`) | H      | M      | Point at any REST API, get callable validated tools; we have provider plugins but no spec-driven tool synthesis. |
| MCP tool server consumption (`shared_mcp_servers`, `ensure_mcp_tools`)           | H      | M      | MCP is the emerging standard tool protocol; big capability unlock for browser agents.                            |
| Directional permissioned flows (`>` → `AgentFlow`, scoped `send_message`)        | M      | M      | Consortia/topologies exist but lack declarative who-may-talk-to-whom + auto-scoped messaging tools.              |
| Realtime multi-agent voice (`to_realtime`, `RealtimeAgency`)                     | M      | H      | TTS skill exists, but not realtime turn-taking across multiple voiced agents.                                    |
| ag-ui-protocol standardised agent UI (`enable_agui`)                             | M      | M      | Interop with any ag-ui client; our 846 panels are bespoke.                                                       |
| Per-agent file vault w/ vector store auto-detect                                 | L      | M      | RAG exists globally but not as a per-agent scoped file vault.                                                    |
| Conversation-starters cache warming                                              | L      | L      | Nice UX touch, trivial.                                                                                          |

## Top 3 gaps from Group C worth building (ranked)

1. **LangGraph durable execution checkpoint + resume-from-failure** (`Pregel.checkpointer`, `_migrate_checkpoint`, `get_state`, `bulk_update_state` — `pregel/main.py`). Highest impact: today a tab close / crash kills a running consortium. A Dexie-backed `Checkpointer` snapshotting state at each superstep (channel values + current node + task queue) lets us resume any interrupted workflow exactly where it stopped. Our "time machine" is config history, not runtime resume — this is genuinely different and directly addresses local-first durability. Effort M: the hard part is serialising worker/agent state into channel snapshots; the store is already Dexie.

2. **LangGraph HITL interrupts with typed resume** (`compile(interrupt_before/after)`, `Command(resume=)`, `Interrupt(value, id, response_schema)` — `state.py`/`types.py`). Today the supervisor emits a command-step trace but cannot declaratively pause a pipeline at a node and demand a validated human input before continuing. Adding interrupt nodes to React Flow that yield a Zod-typed resume schema, block the worker, and re-inject the human payload via `Command(resume=)` gives safe human oversight of long/risky agentic steps. Effort M: naturally layered on the existing React Flow + Zod + worker pipeline.

3. **Agency Swarm OpenAPI-spec → agent tools** (`Agent._parse_schemas` / `parse_schemas` reading `schemas_folder` + `api_headers`/`api_params`, `ToolFactory.from_openapi_schema` — `agent/core.py`). Multiplies what our agents can _do_: paste any REST API's OpenAPI/JSON spec, get a set of typed, Zod-validated, callable browser tools (fetch-based). Pairs naturally with our existing provider plugin pattern. Effort M: parse the spec with a JS OpenAPI parser, emit one tool per operation, wrap in our tool registry. (Close runner-up: **MCP tool server consumption** — same capability class, slightly higher effort because it needs an MCP client in-browser.)
