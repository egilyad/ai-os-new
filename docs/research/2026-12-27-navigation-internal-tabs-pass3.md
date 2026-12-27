# Navigation migration — internal tabs, pass 3

2026-12-27. Design proposal, not implemented. Derived from pass 2 static inventory. Tab names are proposed labels, not existing routes. Ownership and placement require review; all original IDs remain addressable. No runtime changes.

## Static entries

| Existing section | ID | Proposed owner | Proposed internal tab |
|---|---|---|---|
| dashboard | `dashboard` | Workspace | Overview |
| dashboard | `assistant` | Workspace | Assistant |
| dashboard | `keys` | Engineering | Providers |
| dashboard | `knowledge` | Cognitive Lab | Knowledge |
| dashboard | `ai-graph-builder` | Cognitive Lab | Graphs |
| dashboard | `topic-graph` | Cognitive Lab | Graphs |
| dashboard | `project-os` | Cognitive Lab | Graphs |
| dashboard | `lenses` | Cognitive Lab | Lenses |
| dashboard | `exceptions` | Engineering | Diagnostics |
| dashboard | `memory-center` | Cognitive Lab | Memory |
| dashboard | `nav-graph` | Cognitive Lab | Graphs |
| dashboard | `graph-workbench` | Cognitive Lab | Graphs |
| dashboard | `graph-studio` | Cognitive Lab | Graphs |
| dashboard | `universal-graph` | Cognitive Lab | Graphs |
| dashboard | `defect-map` | Cognitive Lab | Graphs |
| dashboard | `crystals` | Cognitive Lab | Graphs |
| dashboard | `junctions` | Cognitive Lab | Graphs |
| dashboard | `synthesis` | Cognitive Lab | Synthesis |
| dashboard | `knowledge-generator` | Cognitive Lab | Knowledge |
| dashboard | `forum` | Workspace | Collaboration |
| dashboard | `builder` | Agents | Agent builder |
| dashboard | `director` | Agents | Agent orchestration |
| dashboard | `room` | Workspace | Rooms |
| dashboard | `projects` | Workspace | Projects |
| dashboard | `channels` | Workspace | Channels |
| dashboard | `group-chat` | Workspace | Group chat |
| dashboard | `scheduler` | Workspace | Planning |
| dashboard | `planner` | Workspace | Planning |
| dashboard | `autonomy` | Agents | Agent orchestration |
| dashboard | `dyad` | Agents | Agent orchestration |
| dashboard | `sop` | Agents | Agent orchestration |
| dashboard | `run-queue` | Engineering | Runs |
| budget | `analytics` | Engineering | Costs |
| budget | `pricing` | Engineering | Costs |
| budget | `budget` | Engineering | Costs |
| budget | `cost-analytics` | Engineering | Costs |
| budget | `cost-optimization` | Engineering | Costs |
| budget | `budget-alerts` | Engineering | Costs |
| budget | `costs` | Engineering | Costs |
| chat | `chat` | Workspace | Conversations |
| chat | `chat-sessions` | Workspace | Conversations |
| chat | `session-hub` | Workspace | Conversations |
| chat | `bookmarks` | Workspace | Conversations |
| debates | `debate` | Cognitive Lab | Debates |
| debates | `debate-live` | Cognitive Lab | Debates |
| debates | `debate-workspace` | Cognitive Lab | Debates |
| debates | `debate-replay` | Cognitive Lab | Debates |
| debates | `debate-tournament` | Cognitive Lab | Debates |
| debates | `audience` | Cognitive Lab | Debates |
| debates | `argument-graph` | Cognitive Lab | Debates |
| debates | `strategy-builder` | Cognitive Lab | Debates |
| debates | `debate-analysis` | Cognitive Lab | Debates |
| debates | `debate-history` | Cognitive Lab | Debates |
| debates | `debates-manager` | Cognitive Lab | Debates |
| debates | `topics` | Cognitive Lab | Debates |
| debates | `debate-templates` | Cognitive Lab | Debates |
| debates | `debate-quality` | Cognitive Lab | Debates |
| debates | `quality-impact` | Cognitive Lab | Debates |
| debates | `experimental` | Cognitive Lab | Debates |
| debates | `scratchpad` | Cognitive Lab | Debates |
| debate-strategy | `outcome-forecaster` | Cognitive Lab | Strategy |
| debate-strategy | `minimax-planner` | Cognitive Lab | Strategy |
| debate-strategy | `similarity` | Cognitive Lab | Strategy |
| debate-strategy | `drift-detector` | Cognitive Lab | Strategy |
| techniques | `steelman` | Cognitive Lab | Technique library |
| techniques | `bayesian-judge` | Cognitive Lab | Technique library |
| techniques | `blind-eval` | Cognitive Lab | Technique library |
| techniques | `credibility` | Cognitive Lab | Technique library |
| techniques | `calibration` | Cognitive Lab | Technique library |
| techniques | `consistency` | Cognitive Lab | Technique library |
| techniques | `frame-tracker` | Cognitive Lab | Technique library |
| techniques | `stance-drift` | Cognitive Lab | Technique library |
| techniques | `insight-bus` | Cognitive Lab | Technique library |
| techniques | `entanglement` | Cognitive Lab | Technique library |
| techniques | `anchoring` | Cognitive Lab | Technique library |
| techniques | `belief-mining` | Cognitive Lab | Technique library |
| techniques | `expert-witness` | Cognitive Lab | Technique library |
| techniques | `rhetoric` | Cognitive Lab | Technique library |
| techniques | `bias-profiler` | Cognitive Lab | Technique library |
| techniques | `incentive-detector` | Cognitive Lab | Technique library |
| techniques | `stakeholder` | Cognitive Lab | Technique library |
| techniques | `persona-mixer` | Cognitive Lab | Technique library |
| techniques | `bop-tracker` | Cognitive Lab | Technique library |
| techniques | `got-deliberation` | Cognitive Lab | Technique library |
| techniques | `shadow-opponent` | Cognitive Lab | Technique library |
| techniques | `adversarial-source` | Cognitive Lab | Technique library |
| techniques | `vuln-targeting` | Cognitive Lab | Technique library |
| techniques | `justification` | Cognitive Lab | Technique library |
| techniques | `logical-form` | Cognitive Lab | Technique library |
| agents | `agents` | Agents | Agent directory |
| agents | `presence` | Agents | Presence |
| agents | `roles` | Agents | Roles |
| agents | `roles-consortia` | Agents | Roles |
| agents | `sre` | Agents | Agent directory |
| agents | `agent-journal` | Agents | Agent directory |
| agents | `assistant-admin` | Agents | Agent directory |
| agents | `mission` | Agents | Agent directory |
| agents | `live` | Agents | Agent directory |
| agents | `agent-marketplace` | Agents | Agent directory |
| agents | `agent-comparison` | Agents | Agent directory |
| agents | `agent-protocol` | Agents | Agent directory |
| agents | `persona-marketplace` | Agents | Agent directory |
| agents | `persona-picker` | Agents | Agent directory |
| agents | `skills` | Agents | Skills |
| agents | `leaderboard` | Agents | Agent directory |
| agents | `meta-agent` | Agents | Agent directory |
| diagnostics | `logs` | Engineering | Diagnostics |
| diagnostics | `debugger` | Engineering | Diagnostics |
| diagnostics | `router-trace` | Engineering | Diagnostics |
| diagnostics | `memory` | Engineering | State inspection |
| diagnostics | `health` | Engineering | Diagnostics |
| diagnostics | `system-health` | Engineering | Diagnostics |
| diagnostics | `docs-health` | Engineering | Diagnostics |
| diagnostics | `pressure` | Engineering | Diagnostics |
| diagnostics | `runtime-pressure` | Engineering | Diagnostics |
| diagnostics | `what-if` | Engineering | Diagnostics |
| diagnostics | `dependency-map` | Engineering | Diagnostics |
| diagnostics | `diagnostics` | Engineering | Diagnostics |
| diagnostics | `state-inspector` | Engineering | Diagnostics |
| diagnostics | `performance-profiler` | Engineering | Diagnostics |
| diagnostics | `shadow` | Engineering | Diagnostics |
| diagnostics | `causal-debugger` | Engineering | Diagnostics |
| diagnostics | `counterfactual` | Engineering | Diagnostics |
| diagnostics | `obs-gaps` | Engineering | Diagnostics |
| diagnostics | `custom-metrics` | Engineering | Diagnostics |
| wiki | `wiki` | Knowledge | Wiki |
| wiki | `wiki-brain` | Knowledge | Wiki |
| wiki | `knowledge-gap-discovery` | Knowledge | Knowledge gaps |
| wiki | `architecture-map` | Knowledge | Architecture |
| fleet | `fleet` | Agents | Fleet |
| fleet | `fleet-crews` | Agents | Fleet |
| fleet | `fleet-councils` | Agents | Fleet |
| fleet | `fleet-graphs` | Agents | Fleet |
| fleet | `fleet-persona` | Agents | Fleet |
| fleet | `fleet-interop` | Agents | Fleet |
| fleet | `fleet-frontier` | Agents | Fleet |
| fleet | `companies` | Agents | Fleet |
| fleet | `issues` | Agents | Fleet |
| fleet | `runs` | Agents | Fleet |
| fleet | `agent-tasks` | Agents | Fleet |
| fleet | `provenance` | Agents | Fleet |
| google | `google-studio` | Engineering | Google AI |
| google | `google-cache` | Engineering | Google AI |
| google | `gemini-live` | Engineering | Google AI |
| google | `research-gemini` | Engineering | Google AI |
| research | `stochastic-search` | Cognitive Lab | Research tools |
| research | `stochastic-exclusion-search` | Cognitive Lab | Research tools |
| research | `role-stochastic-search` | Cognitive Lab | Research tools |
| research | `research-engine` | Cognitive Lab | Research tools |
| research | `component-enriched-knowledge` | Cognitive Lab | Enriched knowledge |
| research | `topic-research` | Cognitive Lab | Research tools |
| research | `concept-blender` | Cognitive Lab | Concept blending |
| research | `research-cockpit` | Cognitive Lab | Research cockpit |
| research | `debate-system-research` | Cognitive Lab | Research reports |
| research | `research-reports` | Cognitive Lab | Research tools |
| research | `research-advanced` | Cognitive Lab | Research tools |
| research | `hypothesis-gen` | Cognitive Lab | Research tools |
| research | `rival-labs` | Cognitive Lab | Research tools |
| research | `rivals-catalog` | Cognitive Lab | Research tools |
| integrations | `workflows` | Engineering | Workflows |
| randoms | `tutorials` | Knowledge | Tutorials |
| randoms | `template-sharing` | Knowledge | Tutorials |
| ai-providers | `pools` | Engineering | Providers |
| ai-providers | `groups` | Engineering | Providers |
| ai-providers | `key-notes` | Engineering | Providers |
| ai-providers | `rotations` | Engineering | Providers |
| ai-providers | `session-bindings` | Engineering | Providers |
| ai-providers | `smart-routing` | Engineering | Providers |
| ai-providers | `routing` | Engineering | Providers |
| ai-providers | `provider-dashboard` | Engineering | Providers |
| ai-providers | `model-explorer` | Engineering | Providers |
| ai-providers | `provider-marketplace` | Engineering | Providers |
| ai-providers | `key-usage-analytics` | Engineering | Providers |
| ai-providers | `groq-speed` | Engineering | Providers |
| ai-providers | `nvidia-enterprise` | Engineering | Providers |
| ai-providers | `openrouter` | Engineering | Providers |
| system | `tools` | Engineering | System services |
| system | `connectors` | Engineering | System services |
| system | `mcp` | Engineering | System services |
| system | `service-registry` | Engineering | System services |
| system | `topology-templates` | Engineering | System services |
| system | `cache` | Engineering | System services |
| system | `webhooks` | Engineering | System services |
| system | `plugin-sdk` | Engineering | Plugins |
| system | `plugins` | Engineering | Plugins |
| system | `plugin-marketplace` | Engineering | Plugins |
| system | `guardians` | Administration | Security |
| system | `adapters` | Engineering | System services |
| system | `portability` | Engineering | System services |
| security | `settings` | Administration | Security |
| security | `policies` | Administration | Security |
| security | `policy-editor` | Administration | Security |
| security | `audit` | Administration | Security |
| security | `history` | Administration | Configuration history |
| security | `export-import` | Administration | Security |
| security | `time-machine` | Administration | Configuration history |
| security | `governance` | Administration | Security |
| security | `guardrails` | Administration | Security |
| security | `security` | Administration | Security |
| security | `approvals` | Administration | Security |
| memory | `memory-palace` | Cognitive Lab | Memory |
| memory | `federated-memory` | Cognitive Lab | Memory |
| memory | `memory-export-import` | Cognitive Lab | Memory |
| lab | `eval-datasets` | Engineering | Experiments |
| lab | `routing-experiments` | Engineering | Experiments |
| lab | `playground` | Engineering | Experiments |
| lab | `ab-testing` | Engineering | Experiments |
| lab | `arch-review` | Engineering | Experiments |
| lab | `prompt-audit` | Engineering | Experiments |
| lab | `simulation` | Engineering | Experiments |
| lab | `gov-stress-test` | Engineering | Experiments |
| other | `editors` | Workspace | Workspace tools |
| other | `prompts` | Knowledge | Prompt library |
| other | `prompt-versions` | Knowledge | Prompt library |
| other | `batch` | Engineering | Batch jobs |
| other | `team-collaboration` | Workspace | Workspace tools |
| other | `community-hub` | Workspace | Workspace tools |
| other | `voice-input` | Workspace | Assistant |
| other | `aquarium` | Workspace | Workspace tools |
| other | `contribution-graph` | Engineering | Diagnostics |
| other | `tasks` | Workspace | Tasks |
| other | `files` | Workspace | Files |

## Technique library

Source: src/components/TechniquePanels/technique-panels-bundle.tsx. Proposed: Cognitive Lab → Debates → Technique library. Individual techniques become searchable entries, not sidebar items; preserve deep links and lazy loading. Category P0/P1/P2 remains metadata, not a navigation level.

- `cross-examination`
- `delta-focusing`
- `vulnerability-targeting`
- `agreement-anchoring`
- `graph-minimax`
- `burden-of-proof`
- `consistency-check`
- `credibility-scoring`
- `causal-graph`
- `pre-publish-critic`
- `fact-checking`
- `epistemic-calibration`
- `socratic-pivot`
- `concession-engine`
- `bayesian-judges`
- `dpo-sampler`
- `critic`
- `pivot`
- `concession`
- `triangulation`
- `empathy`
- `heat`
- `sentinel`
- `redundancy`
- `replay`
- `enthymeme`
- `multi-hop`
- `bias-exploit`
- `interrupt`
- `frame`
- `rhetorical-device`
- `narrative-arc`
- `abstraction-ladder`
- `role-reversal`
- `fog-of-war`
- `evidence-revelation`
- `humor`
- `status-dynamics`
- `style-matching`
- `dynamic-persona`
- `strategist`
- `whisper-channels`
- `alliance`
- `prediction-market`
- `rtom`
- `strategy-fingerprint`
- `objection-anticipation`
- `evidence-triangulation`
- `hegelian-synthesis`
- `uncertainty-propagation`
- `rhetoric-safety`
- `blind-evaluation`
- `bidding-time`
- `adaptive-order`
- `executable-evidence`
- `hidden-incentives`
- `semantic-blending`
- `judge-deliberation`

## Remaining decisions

- Component Registry: Knowledge → Component passports; dynamic plugin panels: contextual owner or a plugin catalog in Engineering; do not invent ownership for unknown contributions.
- Review overlapping static and technique IDs (e.g. vulnerability-targeting vs vuln-targeting); do not assume equivalence.
- Verify actual paths, labels, visibility and route collisions; tab assignment alone does not establish functional equivalence.
- Decide how to expose quick actions (Assistant, active session, running jobs) without adding top-level sections.
- Before implementation, inspect sidebar, desktop, mobile, navigation graph and deep-link consumers. Test keyboard navigation and browser history.

Static inventory rows: 222. Technique navigation entries: 58. Counts are source entries, not a deduplicated route count. Plugin contributions are runtime-dependent.
