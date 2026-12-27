# Navigation migration — static ID inventory, pass 2

Date: 2026-12-27. Proposal only; no runtime changes. Based on literal IDs in the three main registry files. This is not a complete resolved route list: generated technique entries, plugin panels and component passport section require separate inspection. Paths, labels, collisions and actual visibility remain to be verified. IDs are not necessarily URLs.

## Candidate ownership

| Current section | Static ID | Proposed top-level owner |
|---|---|---|
| dashboard | `dashboard` | Workspace |
| dashboard | `assistant` | Workspace |
| dashboard | `keys` | Engineering |
| dashboard | `knowledge` | Cognitive Lab |
| dashboard | `ai-graph-builder` | Cognitive Lab |
| dashboard | `topic-graph` | Cognitive Lab |
| dashboard | `project-os` | Cognitive Lab |
| dashboard | `lenses` | Cognitive Lab |
| dashboard | `exceptions` | Engineering |
| dashboard | `memory-center` | Cognitive Lab |
| dashboard | `nav-graph` | Cognitive Lab |
| dashboard | `graph-workbench` | Cognitive Lab |
| dashboard | `graph-studio` | Cognitive Lab |
| dashboard | `universal-graph` | Cognitive Lab |
| dashboard | `defect-map` | Cognitive Lab |
| dashboard | `crystals` | Cognitive Lab |
| dashboard | `junctions` | Cognitive Lab |
| dashboard | `synthesis` | Cognitive Lab |
| dashboard | `knowledge-generator` | Cognitive Lab |
| dashboard | `forum` | Workspace |
| dashboard | `builder` | Agents |
| dashboard | `director` | Agents |
| dashboard | `room` | Workspace |
| dashboard | `projects` | Workspace |
| dashboard | `channels` | Workspace |
| dashboard | `group-chat` | Workspace |
| dashboard | `scheduler` | Workspace |
| dashboard | `planner` | Workspace |
| dashboard | `autonomy` | Agents |
| dashboard | `dyad` | Agents |
| dashboard | `sop` | Agents |
| dashboard | `run-queue` | Engineering |
| budget | `analytics` | Engineering |
| budget | `pricing` | Engineering |
| budget | `budget` | Engineering |
| budget | `cost-analytics` | Engineering |
| budget | `cost-optimization` | Engineering |
| budget | `budget-alerts` | Engineering |
| budget | `costs` | Engineering |
| chat | `chat` | Workspace |
| chat | `chat-sessions` | Workspace |
| chat | `session-hub` | Workspace |
| chat | `bookmarks` | Workspace |
| debates | `debate` | Cognitive Lab |
| debates | `debate-live` | Cognitive Lab |
| debates | `debate-workspace` | Cognitive Lab |
| debates | `debate-replay` | Cognitive Lab |
| debates | `debate-tournament` | Cognitive Lab |
| debates | `audience` | Cognitive Lab |
| debates | `argument-graph` | Cognitive Lab |
| debates | `strategy-builder` | Cognitive Lab |
| debates | `debate-analysis` | Cognitive Lab |
| debates | `debate-history` | Cognitive Lab |
| debates | `debates-manager` | Cognitive Lab |
| debates | `topics` | Cognitive Lab |
| debates | `debate-templates` | Cognitive Lab |
| debates | `debate-quality` | Cognitive Lab |
| debates | `quality-impact` | Cognitive Lab |
| debates | `experimental` | Cognitive Lab |
| debates | `scratchpad` | Cognitive Lab |
| debate-strategy | `outcome-forecaster` | Cognitive Lab |
| debate-strategy | `minimax-planner` | Cognitive Lab |
| debate-strategy | `similarity` | Cognitive Lab |
| debate-strategy | `drift-detector` | Cognitive Lab |
| techniques | `steelman` | Cognitive Lab |
| techniques | `bayesian-judge` | Cognitive Lab |
| techniques | `blind-eval` | Cognitive Lab |
| techniques | `credibility` | Cognitive Lab |
| techniques | `calibration` | Cognitive Lab |
| techniques | `consistency` | Cognitive Lab |
| techniques | `frame-tracker` | Cognitive Lab |
| techniques | `stance-drift` | Cognitive Lab |
| techniques | `insight-bus` | Cognitive Lab |
| techniques | `entanglement` | Cognitive Lab |
| techniques | `anchoring` | Cognitive Lab |
| techniques | `belief-mining` | Cognitive Lab |
| techniques | `expert-witness` | Cognitive Lab |
| techniques | `rhetoric` | Cognitive Lab |
| techniques | `bias-profiler` | Cognitive Lab |
| techniques | `incentive-detector` | Cognitive Lab |
| techniques | `stakeholder` | Cognitive Lab |
| techniques | `persona-mixer` | Cognitive Lab |
| techniques | `bop-tracker` | Cognitive Lab |
| techniques | `got-deliberation` | Cognitive Lab |
| techniques | `shadow-opponent` | Cognitive Lab |
| techniques | `adversarial-source` | Cognitive Lab |
| techniques | `vuln-targeting` | Cognitive Lab |
| techniques | `justification` | Cognitive Lab |
| techniques | `logical-form` | Cognitive Lab |
| agents | `agents` | Agents |
| agents | `presence` | Agents |
| agents | `roles` | Agents |
| agents | `roles-consortia` | Agents |
| agents | `sre` | Agents |
| agents | `agent-journal` | Agents |
| agents | `assistant-admin` | Agents |
| agents | `mission` | Agents |
| agents | `live` | Agents |
| agents | `agent-marketplace` | Agents |
| agents | `agent-comparison` | Agents |
| agents | `agent-protocol` | Agents |
| agents | `persona-marketplace` | Agents |
| agents | `persona-picker` | Agents |
| agents | `skills` | Agents |
| agents | `leaderboard` | Agents |
| agents | `meta-agent` | Agents |
| diagnostics | `logs` | Engineering |
| diagnostics | `debugger` | Engineering |
| diagnostics | `router-trace` | Engineering |
| diagnostics | `memory` | Engineering |
| diagnostics | `health` | Engineering |
| diagnostics | `system-health` | Engineering |
| diagnostics | `docs-health` | Engineering |
| diagnostics | `pressure` | Engineering |
| diagnostics | `runtime-pressure` | Engineering |
| diagnostics | `what-if` | Engineering |
| diagnostics | `dependency-map` | Engineering |
| diagnostics | `diagnostics` | Engineering |
| diagnostics | `state-inspector` | Engineering |
| diagnostics | `performance-profiler` | Engineering |
| diagnostics | `shadow` | Engineering |
| diagnostics | `causal-debugger` | Engineering |
| diagnostics | `counterfactual` | Engineering |
| diagnostics | `obs-gaps` | Engineering |
| diagnostics | `custom-metrics` | Engineering |
| wiki | `wiki` | Knowledge |
| wiki | `wiki-brain` | Knowledge |
| wiki | `knowledge-gap-discovery` | Knowledge |
| wiki | `architecture-map` | Knowledge |
| fleet | `fleet` | Agents |
| fleet | `fleet-crews` | Agents |
| fleet | `fleet-councils` | Agents |
| fleet | `fleet-graphs` | Agents |
| fleet | `fleet-persona` | Agents |
| fleet | `fleet-interop` | Agents |
| fleet | `fleet-frontier` | Agents |
| fleet | `companies` | Agents |
| fleet | `issues` | Agents |
| fleet | `runs` | Agents |
| fleet | `agent-tasks` | Agents |
| fleet | `provenance` | Agents |
| google | `google-studio` | Engineering |
| google | `google-cache` | Engineering |
| google | `gemini-live` | Engineering |
| google | `research-gemini` | Engineering |
| research | `stochastic-search` | Cognitive Lab |
| research | `stochastic-exclusion-search` | Cognitive Lab |
| research | `role-stochastic-search` | Cognitive Lab |
| research | `research-engine` | Cognitive Lab |
| research | `component-enriched-knowledge` | Cognitive Lab |
| research | `topic-research` | Cognitive Lab |
| research | `concept-blender` | Cognitive Lab |
| research | `research-cockpit` | Cognitive Lab |
| research | `debate-system-research` | Cognitive Lab |
| research | `research-reports` | Cognitive Lab |
| research | `research-advanced` | Cognitive Lab |
| research | `hypothesis-gen` | Cognitive Lab |
| research | `rival-labs` | Cognitive Lab |
| research | `rivals-catalog` | Cognitive Lab |
| integrations | `workflows` | Engineering |
| randoms | `tutorials` | Knowledge |
| randoms | `template-sharing` | Knowledge |
| ai-providers | `pools` | Engineering |
| ai-providers | `groups` | Engineering |
| ai-providers | `key-notes` | Engineering |
| ai-providers | `rotations` | Engineering |
| ai-providers | `session-bindings` | Engineering |
| ai-providers | `smart-routing` | Engineering |
| ai-providers | `routing` | Engineering |
| ai-providers | `provider-dashboard` | Engineering |
| ai-providers | `model-explorer` | Engineering |
| ai-providers | `provider-marketplace` | Engineering |
| ai-providers | `key-usage-analytics` | Engineering |
| ai-providers | `groq-speed` | Engineering |
| ai-providers | `nvidia-enterprise` | Engineering |
| ai-providers | `openrouter` | Engineering |
| system | `tools` | Engineering |
| system | `connectors` | Engineering |
| system | `mcp` | Engineering |
| system | `service-registry` | Engineering |
| system | `topology-templates` | Engineering |
| system | `cache` | Engineering |
| system | `webhooks` | Engineering |
| system | `plugin-sdk` | Engineering |
| system | `plugins` | Engineering |
| system | `plugin-marketplace` | Engineering |
| system | `guardians` | Administration |
| system | `adapters` | Engineering |
| system | `portability` | Engineering |
| security | `settings` | Administration |
| security | `policies` | Administration |
| security | `policy-editor` | Administration |
| security | `audit` | Administration |
| security | `history` | Administration |
| security | `export-import` | Administration |
| security | `time-machine` | Administration |
| security | `governance` | Administration |
| security | `guardrails` | Administration |
| security | `security` | Administration |
| security | `approvals` | Administration |
| memory | `memory-palace` | Cognitive Lab |
| memory | `federated-memory` | Cognitive Lab |
| memory | `memory-export-import` | Cognitive Lab |
| lab | `eval-datasets` | Engineering |
| lab | `routing-experiments` | Engineering |
| lab | `playground` | Engineering |
| lab | `ab-testing` | Engineering |
| lab | `arch-review` | Engineering |
| lab | `prompt-audit` | Engineering |
| lab | `simulation` | Engineering |
| lab | `gov-stress-test` | Engineering |
| other | `editors` | Workspace |
| other | `prompts` | Knowledge |
| other | `prompt-versions` | Knowledge |
| other | `batch` | Engineering |
| other | `team-collaboration` | Workspace |
| other | `community-hub` | Workspace |
| other | `voice-input` | Workspace |
| other | `aquarium` | Workspace |
| other | `contribution-graph` | Engineering |
| other | `tasks` | Workspace |
| other | `files` | Workspace |

## Decisions still required

- Assign a concrete inner tab and visibility to each entry; preserve deep links.
- Review ambiguous ownership: knowledge, graph builder, prompts, memory, provider integrations, security guardians and research tools.
- Inspect TECHNIQUE_NAV_ITEMS, plugin contributions and component registry separately.
- Verify route paths and duplicate filtering in getNavigationSections before implementation.
- Six sections are proposed; no migration or UI validation has been performed.

Static ID rows: 222. This count excludes dynamic entries and separately declared component passport section.
