# Group E — Generative Agents / SWE-agent / OWL

Researcher's note: source files were fetched directly from `raw.githubusercontent.com` and read in full. Real paths cited. The SWE-agent 1.0 package lives at `sweagent/` (not `src/sweagent/` as some blog posts claim); the GA package lives at `reverie/backend_server/persona/` with submodules `memory_structures/` and `cognitive_modules/`; OWL's society logic lives in `owl/utils/enhanced_role_playing.py` and `examples/run.py`.

---

## Generative Agents (Stanford, joonspk-research)

### Summary

A Python/Django sandbox simulating 3–25 "personas" on a tile map (Smallville). The distinctive contribution is not the game UI but a **cognitive loop** (`persona/persona.py: Persona.move`) of perceive → retrieve → plan → reflect → execute, backed by a **memory stream** where every record carries an LLM-rated salience score, an expiration, and an embedding, and where the agent periodically **reflects** to synthesize new higher-level memories.

### Distinctive features (repo evidence)

- **Per-node salience + provenance** — `associative_memory.py: ConceptNode` stores `poignancy` (LLM-rated 1–10), `expiration`, `embedding_key`, `keywords`, `filling` (evidence refs). Node types: event/thought/chat.
- **3-factor weighted retrieval** — `cognitive_modules/retrieve.py: new_retrieve` scores `recency_w*recency*0.5 + relevance_w*relevance*3 + importance_w*importance*2`; `extract_recency` uses `scratch.recency_decay ** i`; relevance = cosine over embeddings.
- **Salience-triggered reflection** — `cognitive_modules/reflect.py`: `reflection_trigger` fires when accumulated poignancy crosses a threshold; `run_reflect` → `generate_focal_points` → `generate_insights_and_evidence` (insights linked to evidence node IDs) → new thought nodes.
- **Hierarchical time planning** — `cognitive_modules/plan.py`: `generate_first_daily_plan` → `generate_hourly_schedule` → `generate_task_decomp` (hour→minute); `generate_action_sector/arena/game_object` resolves to a tile.
- **Autonomous inter-agent dialogue** — `cognitive_modules/converse.py`: `generate_decide_to_talk`/`generate_decide_to_react` choose whether to initiate; `generate_inner_thought` (whisper) + `generate_next_line` drive chat.
- **Keyword reinforcement** — `AssociativeMemory.kw_strength_event/thought` track keyword frequency strength. **Spatial world model** — `spatial_memory.py: MemoryTree` (world→sector→arena→object).

### Gaps vs baseline (only what we DO NOT have)

| Feature                                                                                                    | Impact | Effort | Fit note                                                                                   |
| ---------------------------------------------------------------------------------------------------------- | ------ | ------ | ------------------------------------------------------------------------------------------ |
| LLM-rated per-chunk **poignancy** + recency×importance×relevance weighted blend (augmenting BM25+semantic) | H      | M      | Adds `poignancy` field + decay-weighted scorer to memory worker/Orama index                |
| **Salience-triggered reflection loop** (accumulate → focal points → insights w/ evidence backrefs)         | H      | M      | New cognitive pass on memory worker; emits synthesized memory nodes                        |
| **Hierarchical day→hour→minute plan decomposition**                                                        | M      | M      | Planning module anchoring tasks to wall-clock; fits task model                             |
| **Autonomous decide_to_talk / decide_to_react + inner-thought whispers**                                   | M      | M      | Self-initiated dialogue inside consortia (we have broadcast/race, not self-initiated chat) |
| Keyword strength reinforcement over time                                                                   | L      | L      | Small addition to memory indexing                                                          |

---

## SWE-agent (princeton-nlp)

### Summary

An **Agent-Computer Interface (ACI)** for turning an LM into a software engineer. The whole agent is "governed by a single YAML" (`config/default.yaml`); the real value is the ACI contract — templated observation handling, a tool-command safety policy, pluggable output parsers, self-review retry loops, and trajectory demonstrations — all of which are LM-agnostic and runtime-light.

### Distinctive features (repo evidence)

- **Templated observation truncation with elision** — `sweagent/agent/agents.py: TemplateConfig.next_step_truncated_observation_template`: when tool output exceeds `max_observation_length`, it is clipped and a `<NOTE>` tells the agent how many chars were elided and to use `head/tail/grep` instead of pagers.
- **Command blocklist / regex-allow policy** — `sweagent/tools/tools.py: ToolFilterConfig`: `blocklist` (`vim`, `emacs`, `nano`, `nohup`, `tail -f`, `make`…), `blocklist_standalone` (`python`, `bash`, `su`…), `block_unless_regex` (`radare2` only with `-c`).
- **Reviewer score-gated retry loops** — `sweagent/agent/reviewer.py`: `ScoreRetryLoop`, `ChooserRetryLoop`, `RetryLoopConfig`, `ReviewSubmission` — a reviewer scores a submission and the agent retries with feedback.
- **Action sampling** — `sweagent/agent/action_sampler.py: AbstractActionSampler`/`ActionSamplerConfig`: sample N candidate tool-calls, select one. **Trajectory demonstrations** — `TemplateConfig.demonstrations` + `demonstration_template` + `put_demos_in_history`: inject recorded few-shot runs.
- **Pluggable thought/action parsers** — `sweagent/tools/parsing.py`: `FunctionCallingParser`, `JsonParser`, `ActionOnlyParser`, `ThoughtActionParser`. **History processors** — `sweagent/agent/history_processors.py`: pluggable pipeline (`cache_control`, `last_n_messages`) rewriting trajectory before each call.
- **Patch/diff + review-on-submit** — `utils/patch_formatter.py: PatchFormatter`, `SUBMIT_REVIEW_MESSAGES`, `submit_command` produce a diff and review checklist at submission.

### Gaps vs baseline (only what we DO NOT have)

| Feature                                                                                                | Impact | Effort | Fit note                                                                              |
| ------------------------------------------------------------------------------------------------------ | ------ | ------ | ------------------------------------------------------------------------------------- |
| **Observation-truncation-with-elision contract** (clip overflow + NOTE telling agent to redirect/grep) | H      | L      | Pure templating over our Web-Worker tool results; immediate context-window safety win |
| **Command blocklist / regex-allow policy layer** for sandboxed tools                                   | H      | L      | Policy gate over existing sandboxed code-execution worker                             |
| **Reviewer score-gated retry loop** (ScoreRetryLoop/ChooserRetryLoop)                                  | H      | M      | Generic retry wrapper over agent/consortium output; composes with existing debates    |
| Pluggable thought/action parsers (function-calling / JSON / thought+action)                            | M      | L      | Parser interface on model output → structured action                                  |
| Action sampling at tool-call level (sample N, select)                                                  | M      | M      | Reuses race infra at the action granularity                                           |
| Trajectory demonstration injection (few-shot runs in prompt)                                           | M      | M      | Store + replay curated runs; orthogonal to RAG                                        |
| History processors pipeline (cache_control, last_n_messages)                                           | M      | L      | Trajectory pre-processing before each LM call                                         |

---

## OWL (camel-ai)

### Summary

A CAMEL-based multi-agent framework optimized for the **GAIA benchmark** (69.09, #1 open-source). Its society pattern is a **dual user/assistant role-playing** loop (`OwlRolePlaying`) plus a **workforce** of specialized single-toolkit workers, with heavy reliance on **MCP** as a universal tool protocol and a stack of document/browser/image toolkits.

### Distinctive features (repo evidence)

- **Dual user/assistant role-playing** — `owl/utils/enhanced_role_playing.py: OwlRolePlaying(RolePlaying)` runs `step()`/`astep()`; the **user agent emits task instructions**, the **assistant agent executes**, turn by turn. `OwlGAIARolePlaying` (line 394) is the GAIA-specialized subclass.
- **Task-type → model-class auto-routing** — `_judge_if_reasoning_task(question)` (line 162) detects reasoning/coding tasks and routes to a reasoning model (O3-MINI); `_construct_gaia_sys_msgs` builds benchmark-specific system messages.
- **Society entry contract** — `construct_society(question) → (answer, chat_history, token_count)`; `run_society` / `arun_society` orchestrate and return token usage alongside the answer.
- **Specialized per-worker toolkit subsets** — `examples/run.py: construct_workforce` + `Workforce.add_single_agent_worker`: a search agent gets `SearchToolkit`+`BrowserToolkit`; a document agent gets `DocumentProcessingToolkit`+`ImageAnalysisToolkit`; a code agent gets `CodeExecutionToolkit`+`ExcelToolkit`.
- **MCP as universal tool protocol** — `MCPToolkit` + `@executeautomation/playwright-mcp-server`, `@wonderwhy-er/desktop-commander`, SSE for remote MCP services (README + `examples/run_mcp_sse.py`).
- **Document→Markdown extraction** — `DocumentProcessingToolkit.extract_document_content`: Word/Excel/PDF/PPT → text/Markdown.
- **Headless browser automation as a tool** — `BrowserToolkit` (Playwright: scroll, click, input, download, navigate) exposed as agent tools.
- **VLM as a tool** — `ImageAnalysisToolkit.ask_question_about_image` lets an agent ask a VLM questions about an image.
- **Optimized Workforce Learning** — fine-tuned checkpoints on HuggingFace + GAIA eval harness (`run_gaia_workforce_claude.py`). (Training-side; not applicable to a browser app.)

### Gaps vs baseline (only what we DO NOT have)

| Feature                                                               | Impact | Effort | Fit note                                                                                              |
| --------------------------------------------------------------------- | ------ | ------ | ----------------------------------------------------------------------------------------------------- |
| **Task-type → model-class auto-routing** (reasoning vs default model) | H      | M      | Classifier picks model class; extends our multi-strategy routing with a model-class dimension         |
| **Dual user/assistant instruction-execution turn protocol**           | M      | M      | Bidirectional 2-agent loop where one issues instructions, one executes — distinct from broadcast/race |
| **Per-worker specialized toolkit subsets** (workforce assembly)       | M      | M      | Assign a distinct tool subset per consortium member instead of all-tools-everywhere                   |
| **MCP universal tool protocol** (with SSE remote)                     | H      | H      | Big but future-proof: implement MCP client in browser; standardizes external tool access              |
| **Document→Markdown extraction toolkit** (docx/xlsx/pdf/pptx)         | M      | M      | mammoth + xlsx + pdf.js in a worker; complements Obsidian vault                                       |
| **VLM-as-a-tool** (ask_question_about_image)                          | M      | L      | Expose a VLM call to agents as a callable tool                                                        |
| Headless browser automation as an agent tool (Playwright)             | M      | H      | Playwright can't run inside a browser tab; would need a remote service                                |

---

## Top 3 gaps from Group E worth building (ranked)

**1. Reviewer score-gated retry loop (SWE-agent `ScoreRetryLoop` / `ChooserRetryLoop`).** Impact H, Effort M. We have debates (3 positions, 33 strategies) and a supervisor with command-step trace, but no automated "reviewer scores the submission; if below threshold, retry with feedback" loop. This is a generic, composable wrapper over any agent or consortium run: run → review → score → conditional retry. It directly raises output quality with self-correction, needs no new infra (sits on top of the existing agent model + EventBus), and is the single highest leverage/effort ratio in the group.

**2. Per-memory poignancy + recency×importance×relevance weighted retrieval (Generative Agents `new_retrieve`, `ConceptNode.poignancy`).** Impact H, Effort M. Our memory is hybrid BM25 + semantic (Orama + Transformers.js). GA's model adds three things our index lacks: an LLM-rated **per-chunk salience** (`poignancy`), an **exponential recency decay**, and a **tunable weighted blend** (default `[0.5, 3, 2]`). Implemented as extra fields on memory records plus a scorer in the memory worker, this makes recall surface what is both recent and genuinely important rather than only lexically/semantically close — a measurable RAG-quality upgrade that reuses our existing embedding pipeline.

**3. ACI observation-truncation-with-elision + command blocklist policy (SWE-agent `TemplateConfig.next_step_truncated_observation_template`, `ToolFilterConfig`).** Impact H, Effort L. Two cheap, high-value safety/context features for our Web-Worker sandboxed code execution: (a) when a tool's stdout exceeds a cap, clip it and append a NOTE telling the agent how many chars were elided and to redirect/grep instead of dumping; (b) a blocklist + `block_unless_regex` policy (`vim`, `emacs`, `tail -f`, interactive pagers, bare `bash`/`su`) that blocks unsafe/interactive commands before they reach the sandbox. Both are pure templating/policy layers over what we already run — near-zero new infrastructure, immediate payoff for long-running agent sessions that today blow the context window or hang on interactive commands.

_Runner-up:_ OWL's **task-type → model-class auto-routing** (`_judge_if_reasoning_task`) — Impact H, Effort M — a small classifier picking a reasoning vs default model per task, adding a model-class dimension to our routing. Build alongside #1 if routing work is scheduled.
