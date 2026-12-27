# Pass56 — Workspace-by-Workspace Navigation Blueprint

**Date:** 2026-12-28  
**Repository:** `egilyad/ai-os-new` · **Branch:** `main`  
**Status:** proposed navigation blueprint; not implemented

## 1. Scope and invariant

This pass translates the frozen Pass47 manifest into six workspace-level navigation blueprints. It preserves all 281 canonical feature IDs, all 28 tabs, and the existing grouping of 58 techniques. It does not create routes, change ownership, remove or merge features, or modify runtime code.

| Workspace | Tabs | Features | Existing primary route reference |
|---|---:|---:|---|
| Workspace | 6 | 32 | `/` |
| Cognitive Lab | 6 | 131 | `/synthesis` |
| Agents | 4 | 24 | `/agents` |
| Knowledge | 3 | 18 | `/knowledge` |
| Engineering | 4 | 32 | `/project-os` |
| Administration | 5 | 44 | `/keys` |
| **Total** | **28** | **281** | — |

## 2. Global navigation contract

- Top level: six peer workspaces.
- Second level: only the active workspace's tabs.
- Third level: only the selected tab's features.
- The URL/router is authoritative. Active workspace, tab, feature, and breadcrumbs come from resolved route metadata.
- Feature links use the exact canonical paths in the manifest; IDs are never converted into URLs.
- Workspace landing paths below are existing primary-route references, not new routes.
- A tab's `landingCandidate` in the JSON is a mechanical candidate from manifest order, not an approved destination.
- Global utilities (palette, approvals/notifications, assistant, Quick Access) remain outside the six workspaces.
- Dynamic plugins, passport detail pages, redirects, nested routes, and legacy routes retain their separate compatibility treatment.

## 3. Workspace

Повседневная рабочая среда: обзор, ассистент, работа, выполнение задач, коммуникации и live-инструменты.

- **Inventory:** 6 tabs · 32 canonical features
- **Primary route reference:** `/` (`dashboard`) — existing route, not a new destination.

### Обзор — `home` (1)

`dashboard` (`/`)

### Ассистент — `assistant` (1)

`assistant` (`/assistant`)

### Работа — `work` (9)

`director` (`/director`) · `projects` (`/projects`) · `bookmarks` (`/bookmarks`) · `scratchpad` (`/scratchpad`) · `live` (`/live`) · `tools` (`/tools`) · `editors` (`/editors`) · `aquarium` (`/aquarium`) · `files` (`/files`)

### Задачи и процессы — `execution` (10)

`scheduler` (`/scheduler`) · `planner` (`/planner`) · `sop` (`/sop`) · `run-queue` (`/run-queue`) · `issues` (`/issues`) · `runs` (`/runs`) · `agent-tasks` (`/agent-tasks`) · `workflows` (`/workflows`) · `batch` (`/batch`) · `tasks` (`/tasks`)

### Коммуникации — `communication` (9)

`forum` (`/forum`) · `room` (`/room`) · `channels` (`/channels`) · `group-chat` (`/group-chat`) · `chat` (`/chat`) · `chat-sessions` (`/chat-sessions`) · `session-hub` (`/session-hub`) · `team-collaboration` (`/team-collaboration`) · `community-hub` (`/community-hub`)

### Live и голос — `voice-live` (2)

`gemini-live` (`/gemini-live`) · `voice-input` (`/voice-input`)

## 4. Cognitive Lab

Лаборатория когнитивных процессов: дебаты, рассуждение, исследования, стратегии, техники и конструктор.

- **Inventory:** 6 tabs · 131 canonical features
- **Primary route reference:** `/synthesis` (`synthesis`) — existing route, not a new destination.

### Дебаты и синтез — `debate-studio` (17)

`synthesis` (`/synthesis`) · `dyad` (`/dyad`) · `debate` (`/debate`) · `debate-live` (`/debate-live`) · `debate-workspace` (`/debate-workspace`) · `debate-replay` (`/debate-replay`) · `debate-tournament` (`/debate-tournament`) · `audience` (`/audience`) · `argument-graph` (`/argument-graph`) · `strategy-builder` (`/strategy-builder`) · `debate-analysis` (`/debate-analysis`) · `debate-history` (`/debate-history`) · `debates-manager` (`/debates-manager`) · `topics` (`/topics`) · `debate-templates` (`/debate-templates`) · `debate-quality` (`/debate-quality`) · `quality-impact` (`/quality-impact`)

### Рассуждение и эпистемика — `reasoning` (30)

`experimental` (`/experimental`) · `steelman` (`/steelman`) · `bayesian-judge` (`/bayesian-judge`) · `blind-eval` (`/blind-eval`) · `credibility` (`/credibility`) · `calibration` (`/calibration`) · `consistency` (`/consistency`) · `frame-tracker` (`/frame-tracker`) · `stance-drift` (`/stance-drift`) · `insight-bus` (`/insight-bus`) · `entanglement` (`/entanglement`) · `anchoring` (`/anchoring`) · `belief-mining` (`/belief-mining`) · `expert-witness` (`/expert-witness`) · `rhetoric` (`/rhetoric`) · `bias-profiler` (`/bias-profiler`) · `incentive-detector` (`/incentive-detector`) · `stakeholder` (`/stakeholder`) · `persona-mixer` (`/persona-mixer`) · `bop-tracker` (`/bop-tracker`) · `got-deliberation` (`/got-deliberation`) · `shadow-opponent` (`/shadow-opponent`) · `adversarial-source` (`/adversarial-source`) · `vuln-targeting` (`/vuln-targeting`) · `justification` (`/justification`) · `logical-form` (`/logical-form`) · `what-if` (`/what-if`) · `counterfactual` (`/counterfactual`) · `simulation` (`/simulation`) · `gov-stress-test` (`/gov-stress-test`)

### Исследования и открытия — `research` (21)

`knowledge-generator` (`/knowledge-generator`) · `research-gemini` (`/research-gemini`) · `stochastic-search` (`/stochastic-search`) · `stochastic-exclusion-search` (`/stochastic-exclusion-search`) · `role-stochastic-search` (`/role-stochastic-search`) · `research-engine` (`/research-engine`) · `component-enriched-knowledge` (`/component-enriched-knowledge`) · `topic-research` (`/topic-research`) · `concept-blender` (`/concept-blender`) · `research-cockpit` (`/research-cockpit`) · `debate-system-research` (`/debate-system-research`) · `research-reports` (`/research-reports`) · `research-advanced` (`/research-advanced`) · `hypothesis-gen` (`/hypothesis-gen`) · `rival-labs` (`/rival-labs`) · `rivals-catalog` (`/rivals-catalog`) · `eval-datasets` (`/eval-datasets`) · `routing-experiments` (`/routing-experiments`) · `playground` (`/playground`) · `ab-testing` (`/ab-testing`) · `prompt-audit` (`/prompt-audit`)

### Стратегия и прогнозирование — `strategy` (4)

`outcome-forecaster` (`/outcome-forecaster`) · `minimax-planner` (`/minimax-planner`) · `similarity` (`/similarity`) · `drift-detector` (`/drift-detector`)

### Библиотека техник — `techniques` (58)

`cross-examination` (`/cross-examination`) · `delta-focusing` (`/delta-focusing`) · `vulnerability-targeting` (`/vulnerability-targeting`) · `agreement-anchoring` (`/agreement-anchoring`) · `graph-minimax` (`/graph-minimax`) · `burden-of-proof` (`/burden-of-proof`) · `consistency-check` (`/consistency-check`) · `credibility-scoring` (`/credibility-scoring`) · `causal-graph` (`/causal-graph`) · `pre-publish-critic` (`/pre-publish-critic`) · `fact-checking` (`/fact-checking`) · `epistemic-calibration` (`/epistemic-calibration`) · `socratic-pivot` (`/socratic-pivot`) · `concession-engine` (`/concession-engine`) · `bayesian-judges` (`/bayesian-judges`) · `dpo-sampler` (`/dpo-sampler`) · `critic` (`/critic`) · `pivot` (`/pivot`) · `concession` (`/concession`) · `triangulation` (`/triangulation`) · `empathy` (`/empathy`) · `heat` (`/heat`) · `sentinel` (`/sentinel`) · `redundancy` (`/redundancy`) · `replay` (`/replay`) · `enthymeme` (`/enthymeme`) · `multi-hop` (`/multi-hop`) · `bias-exploit` (`/bias-exploit`) · `interrupt` (`/interrupt`) · `frame` (`/frame`) · `rhetorical-device` (`/rhetorical-device`) · `narrative-arc` (`/narrative-arc`) · `abstraction-ladder` (`/abstraction-ladder`) · `role-reversal` (`/role-reversal`) · `fog-of-war` (`/fog-of-war`) · `evidence-revelation` (`/evidence-revelation`) · `humor` (`/humor`) · `status-dynamics` (`/status-dynamics`) · `style-matching` (`/style-matching`) · `dynamic-persona` (`/dynamic-persona`) · `strategist` (`/strategist`) · `whisper-channels` (`/whisper-channels`) · `alliance` (`/alliance`) · `prediction-market` (`/prediction-market`) · `rtom` (`/rtom`) · `strategy-fingerprint` (`/strategy-fingerprint`) · `objection-anticipation` (`/objection-anticipation`) · `evidence-triangulation` (`/evidence-triangulation`) · `hegelian-synthesis` (`/hegelian-synthesis`) · `uncertainty-propagation` (`/uncertainty-propagation`) · `rhetoric-safety` (`/rhetoric-safety`) · `blind-evaluation` (`/blind-evaluation`) · `bidding-time` (`/bidding-time`) · `adaptive-order` (`/adaptive-order`) · `executable-evidence` (`/executable-evidence`) · `hidden-incentives` (`/hidden-incentives`) · `semantic-blending` (`/semantic-blending`) · `judge-deliberation` (`/judge-deliberation`)

### Конструктор — `builder` (1)

`builder` (`/builder`)

## 5. Agents

Каталог, идентичность, runtime, команды и экосистема агентов.

- **Inventory:** 4 tabs · 24 canonical features
- **Primary route reference:** `/agents` (`agents`) — existing route, not a new destination.

### Каталог и идентичность — `directory` (6)

`agents` (`/agents`) · `roles` (`/roles`) · `agent-comparison` (`/agent-comparison`) · `agent-protocol` (`/agent-protocol`) · `persona-picker` (`/persona-picker`) · `skills` (`/skills`)

### Работа агентов — `runtime` (6)

`autonomy` (`/autonomy`) · `presence` (`/presence`) · `agent-journal` (`/agent-journal`) · `assistant-admin` (`/assistant-admin`) · `mission` (`/mission`) · `meta-agent` (`/meta-agent`)

### Команды и флот — `teams` (9)

`roles-consortia` (`/roles-consortia`) · `fleet` (`/fleet`) · `fleet-crews` (`/fleet-crews`) · `fleet-councils` (`/fleet-councils`) · `fleet-graphs` (`/fleet-graphs`) · `fleet-persona` (`/fleet-persona`) · `fleet-interop` (`/fleet-interop`) · `fleet-frontier` (`/fleet-frontier`) · `companies` (`/companies`)

### Экосистема — `ecosystem` (3)

`agent-marketplace` (`/agent-marketplace`) · `persona-marketplace` (`/persona-marketplace`) · `leaderboard` (`/leaderboard`)

## 6. Knowledge

База знаний, графы и память.

- **Inventory:** 3 tabs · 18 canonical features
- **Primary route reference:** `/knowledge` (`knowledge`) — existing route, not a new destination.

### База знаний — `library` (6)

`knowledge` (`/knowledge`) · `wiki` (`/wiki`) · `wiki-brain` (`/wiki-brain`) · `knowledge-gap-discovery` (`/knowledge-gap-discovery`) · `provenance` (`/provenance`) · `tutorials` (`/tutorials`)

### Графы знаний — `graphs` (7)

`ai-graph-builder` (`/ai-graph-builder`) · `topic-graph` (`/topic-graph`) · `nav-graph` (`/nav-graph`) · `graph-studio` (`/graph-studio`) · `universal-graph` (`/universal-graph`) · `crystals` (`/crystals`) · `junctions` (`/junctions`)

### Память — `memory` (5)

`memory-center` (`/memory-center`) · `memory` (`/memory`) · `memory-palace` (`/memory-palace`) · `federated-memory` (`/federated-memory`) · `memory-export-import` (`/memory-export-import`)

## 7. Engineering

Архитектура проекта, наблюдаемость, надёжность, платформа и расширения.

- **Inventory:** 4 tabs · 32 canonical features
- **Primary route reference:** `/project-os` (`project-os`) — existing route, not a new destination.

### Архитектура и проект — `architecture` (8)

`project-os` (`/project-os`) · `dependency-map` (`/dependency-map`) · `architecture-map` (`/architecture-map`) · `service-registry` (`/service-registry`) · `topology-templates` (`/topology-templates`) · `arch-review` (`/arch-review`) · `contribution-graph` (`/contribution-graph`) · `component-registry` (`/component-registry`)

### Наблюдаемость — `observability` (17)

`graph-workbench` (`/graph-workbench`) · `defect-map` (`/defect-map`) · `logs` (`/logs`) · `debugger` (`/debugger`) · `router-trace` (`/router-trace`) · `health` (`/health`) · `system-health` (`/system-health`) · `docs-health` (`/docs-health`) · `pressure` (`/pressure`) · `runtime-pressure` (`/runtime-pressure`) · `diagnostics` (`/diagnostics`) · `state-inspector` (`/state-inspector`) · `performance-profiler` (`/performance-profiler`) · `shadow` (`/shadow`) · `causal-debugger` (`/causal-debugger`) · `obs-gaps` (`/obs-gaps`) · `custom-metrics` (`/custom-metrics`)

### Надёжность и SRE — `reliability` (3)

`lenses` (`/lenses`) · `exceptions` (`/exceptions`) · `sre` (`/sre`)

### Платформа и расширения — `platform` (4)

`cache` (`/cache`) · `plugin-sdk` (`/plugin-sdk`) · `adapters` (`/adapters`) · `portability` (`/portability`)

## 8. Administration

Провайдеры, модели, использование, интеграции, безопасность, настройки и данные.

- **Inventory:** 5 tabs · 44 canonical features
- **Primary route reference:** `/keys` (`keys`) — existing route, not a new destination.

### Провайдеры и модели — `providers` (15)

`keys` (`/keys`) · `google-studio` (`/google-studio`) · `google-cache` (`/google-cache`) · `pools` (`/pools`) · `groups` (`/groups`) · `key-notes` (`/key-notes`) · `rotations` (`/rotations`) · `smart-routing` (`/smart-routing`) · `routing` (`/routing`) · `provider-dashboard` (`/provider-dashboard`) · `model-explorer` (`/model-explorer`) · `provider-marketplace` (`/provider-marketplace`) · `groq-speed` (`/groq-speed`) · `nvidia-enterprise` (`/nvidia-enterprise`) · `openrouter` (`/openrouter`)

### Использование и расходы — `usage` (8)

`analytics` (`/analytics`) · `pricing` (`/pricing`) · `budget` (`/budget`) · `cost-analytics` (`/cost-analytics`) · `cost-optimization` (`/cost-optimization`) · `budget-alerts` (`/budget-alerts`) · `costs` (`/costs`) · `key-usage-analytics` (`/key-usage-analytics`)

### Интеграции и плагины — `integrations` (7)

`template-sharing` (`/template-sharing`) · `session-bindings` (`/session-bindings`) · `connectors` (`/connectors`) · `mcp` (`/mcp`) · `webhooks` (`/webhooks`) · `plugins` (`/plugins`) · `plugin-marketplace` (`/plugin-marketplace`)

### Безопасность и управление — `security` (8)

`guardians` (`/guardians`) · `policies` (`/policies`) · `policy-editor` (`/policy-editor`) · `audit` (`/audit`) · `governance` (`/governance`) · `guardrails` (`/guardrails`) · `security` (`/security`) · `approvals` (`/approvals`)

### Настройки и данные — `settings` (6)

`settings` (`/settings`) · `history` (`/history`) · `export-import` (`/export-import`) · `time-machine` (`/time-machine`) · `prompts` (`/prompts`) · `prompt-versions` (`/prompt-versions`)

## 9. Special cases and boundaries

- **Technique Library:** 58 generated techniques stay grouped in Cognitive Lab → Библиотека техник. Do not flatten them into top-level workspace navigation.
- **Component Registry:** remains within Engineering → Архитектура и проект as a catalogue/passport entry; passport detail routes do not increase the 281-feature count.
- **Plugins:** dynamic contributions remain outside the 281 static baseline. Placement metadata may be used when declared; otherwise use a neutral Extensions grouping, without inventing static ownership.
- **Search Center:** `/search` remains unapproved and is not added by this blueprint.
- **Workbench and domain sessions:** navigation UI state remains separate from chat, debate, project, task, and agent-execution domain sessions.

## 10. Decisions intentionally left open

- Approve or revise each workspace landing behavior.
- Choose explicit tab landing destinations or grouping-only tabs; candidates in this file are not decisions.
- Decide whether each workspace overview is an existing screen, a navigation grouping surface, or a future design-only proposal.
- Approve final ordering and naming only after reviewing all 281 feature entries.
- Approve implementation separately; this pass changes documentation only.

## 11. Acceptance checks

- [x] Six workspaces represented.
- [x] All 28 tab assignments retained.
- [x] All 281 canonical feature IDs carried forward exactly once.
- [x] 58 techniques remain grouped in Technique Library.
- [x] Existing primary route references recorded without creating new routes.
- [x] Tab landing candidates explicitly marked unapproved.
- [ ] Workspace/tab landing behavior approved.
- [ ] Visual and interaction choices approved for implementation.

## 12. Verification and non-goals

Pass47 JSON was fetched from `main` and used as the authoritative manifest input for this pass. The generated inventory reconciles to 6 workspaces, 28 tabs, and 281 feature entries with zero duplicate feature IDs.

**Source code unchanged.** Tests, build, CI, and browser E2E were not run. This is a documentation-only proposal. No implementation or persistence behavior is approved by this document.