# Six-workspace information architecture — pass 21

Date: 2026-12-27. Proposed screen and tab organization; audit/planning only. No runtime files changed.

## Validation result

<badge color="success">281 / 281 feature IDs assigned exactly once</badge>

- Six workspaces.
- 28 workspace tabs.
- All 281 canonical feature IDs from pass 20 are assigned exactly once.
- No missing IDs and no duplicate ownership.
- The 58 generated techniques stay together in a searchable/filterable Technique Library; they are not promoted to 58 sidebar entries.

Machine-readable layout: `docs/research/2026-12-27-navigation-six-workspace-layout-pass21.json`.

## Proposed structure

### 1. Workspace — 32 features

Home: `dashboard`.

| Tab | Contents |
|---|---|
| Overview | Dashboard |
| Assistant | Main assistant |
| Work | Director, projects, bookmarks, scratchpad, live workspace, tools, editors, files, aquarium |
| Tasks & Processes | Scheduler, planner, SOP, run queue, issues, runs, agent tasks, workflows, batch, tasks |
| Communication | Forum, room, channels, group chat, chat, chat sessions, session hub, team collaboration, community hub |
| Live & Voice | Gemini Live, voice input |

Purpose: the user's operational center. It owns tasks, projects, sessions and execution records. Agent identities remain in Agents; research artifacts remain in Knowledge.

### 2. Cognitive Lab — 131 features

Home: `synthesis`.

| Tab | Contents |
|---|---|
| Debate Studio | Debate lifecycle, arena/live, replay, tournament, audience, argument graph, strategy builder, analysis, history, topics, templates, quality |
| Reasoning & Epistemics | Steelman, Bayesian judge, blind evaluation, credibility, calibration, consistency, belief mining, bias/incentive analysis, what-if and counterfactual tools |
| Research & Discovery | Research engines, stochastic search, concept blending, topic research, research cockpit, reports, hypotheses, rival labs, evaluation datasets, playground |
| Strategy & Forecasting | Outcome forecaster, minimax planner, similarity, drift detector |
| Technique Library | All 58 generated techniques, with existing IDs and priority metadata |
| Builder | Cognitive Builder |

Purpose: create, test, compare and improve cognitive processes. Research results are stored in Knowledge; agents used in experiments remain owned by Agents.

### 3. Agents — 24 features

Home: `agents`.

| Tab | Contents |
|---|---|
| Directory & Identity | Agents, roles, persona picker, comparison, skills, protocol |
| Agent Runtime | Autonomy, presence, mission, journal, assistant administration, meta-agent |
| Teams & Fleet | Role consortia, fleet, crews, councils, graphs, persona, interoperability, frontier, companies |
| Ecosystem | Agent marketplace, persona marketplace, leaderboard |

Purpose: identity, capabilities, runtime and coordination of agents. Tasks and run history stay in Workspace.

### 4. Knowledge — 18 features

Home: `knowledge`.

| Tab | Contents |
|---|---|
| Knowledge Library | Knowledge base, Wiki, Wiki Brain, tutorials, knowledge-gap discovery, provenance |
| Knowledge Graphs | AI Graph Builder, topic graph, navigation graph, graph studio, universal graph, crystals, junctions |
| Memory | Memory center, memory, memory palace, federated memory, memory export/import |

Purpose: durable knowledge objects, graphs, documents and memory. Other workspaces link to these objects rather than creating duplicate copies.

### 5. Engineering — 32 features

Home: `project-os`.

| Tab | Contents |
|---|---|
| Architecture & Project | Project OS, architecture map, dependency map, architecture review, contribution graph, service registry, topology templates, component registry |
| Observability | Graph Workbench, logs, debugger, router trace, health, system health, docs health, pressure, diagnostics, state inspector, profiler, causal debugger, metrics and defect map |
| Reliability & SRE | SRE, lenses, exceptions |
| Platform & Extensions | Cache, plugin SDK, adapters, portability |

Purpose: inspect, develop and maintain the OS. Provider credentials and provider configuration stay in Administration.

### 6. Administration — 44 features

Home: `keys`.

| Tab | Contents |
|---|---|
| Providers & Models | Keys, model explorer, Google tools, pools, groups, key notes, rotations, routing, provider dashboards and provider catalogs |
| Usage & Costs | Analytics, pricing, budget, cost analytics/optimization, alerts and key usage |
| Integrations & Plugins | Connectors, MCP, webhooks, plugins, marketplace, template sharing, session bindings |
| Security & Governance | Guardians, policies, policy editor, audit, governance, guardrails, security, approvals |
| Settings & Data | Settings, history, export/import, time machine, prompts and prompt versions |

Purpose: configure providers, integrations, security, usage and global behavior.

## Cross-workspace object ownership

Cross-links must not create duplicate owners:

| Shared object | Canonical owner | Typical links |
|---|---|---|
| Agent identity and role | Agents | Workspace, Cognitive Lab, Knowledge |
| Task and run record | Workspace | Agents, Cognitive Lab, Engineering |
| Document/research artifact | Knowledge | Workspace, Cognitive Lab, Agents, Engineering |
| Knowledge graph | Knowledge | Cognitive Lab, Engineering |
| Provider/model configuration | Administration | Workspace, Cognitive Lab, Agents, Engineering |
| Runtime event/trace | Engineering | Workspace, Agents, Cognitive Lab, Administration |
| Policy and approval | Administration | Agents, Workspace, Engineering |

## Navigation behavior

- Desktop: six persistent workspace destinations; each opens a workspace home and local tab rail.
- Mobile: same six destinations through a compact switcher; tabs can scroll or overflow without creating another navigation level.
- Each feature opens at its existing canonical URL; preserve browser history and deep links.
- Breadcrumbs express workspace → tab → feature.
- Global search spans all six spaces and labels each result with its canonical owner.
- Cross-workspace links open the canonical feature in its owner context.
- Experimental, MOCK, local-only and provider-pending features remain discoverable with truthful status labels.

## Reversible rollout

1. Build a read-only shell prototype from the JSON layout; do not change routes.
2. Add ownership/tab metadata to the registry without changing feature IDs.
3. Test exact 281/281 coverage, one owner/tab per feature, six home destinations and no duplicate IDs.
4. Test primary routes, dashboard special rendering, passports, aliases, redirects, legacy routes and plugin routes.
5. Run the new shell beside the old navigation behind a reversible feature flag.
6. Compare every old entry and key user journey; resolve omissions before switching defaults.
7. Only after explicit approval, migrate the default navigation. Keep compatibility routes.

## Decisions still open

- Whether Workspace needs separate Communication and Community tabs.
- Whether Cognitive Lab needs a dedicated Evaluation tab.
- Whether Administration should split Usage from Billing.
- Plugin owner/tab metadata and visible fallback. Missing metadata must go to Administration → Integrations / Unassigned, never silently disappear.

These are refinement questions, not blockers for a first read-only prototype. This document is a proposed IA, not authorization to implement it.
