# Complete workspace ownership map — pass 15

Date: 2026-12-27. Planning/audit only; no runtime changes.

## Coverage

- Inventory IDs classified: **281/281**.
- Static routes: 222.
- Generated techniques: 58.
- Component passport: 1.
- Dynamic plugin panels: runtime-dependent and outside this fixed inventory.
- Every inventory ID has exactly one canonical owner; cross-workspace access is via links, not duplicate ownership.

## Proposed ownership totals

- **workspace**: 32
- **cognitive-lab**: 131
- **agents**: 24
- **knowledge**: 18
- **engineering**: 32
- **administration**: 44

## Complete route list

### workspace

- **overview** (1): dashboard
- **assistant** (1): assistant
- **collaboration** (4): forum, room, channels, group-chat
- **workspace** (13): director, projects, bookmarks, scratchpad, live, gemini-live, tools, editors, team-collaboration, community-hub, voice-input, aquarium, files
- **execution** (10): scheduler, planner, sop, run-queue, issues, runs, agent-tasks, workflows, batch, tasks
- **conversations** (3): chat, chat-sessions, session-hub

### cognitive-lab

- **cognitive-lab** (53): synthesis, knowledge-generator, dyad, experimental, steelman, bayesian-judge, blind-eval, credibility, calibration, consistency, frame-tracker, stance-drift, insight-bus, entanglement, anchoring, belief-mining, expert-witness, rhetoric, bias-profiler, incentive-detector, stakeholder, persona-mixer, bop-tracker, got-deliberation, shadow-opponent, adversarial-source, vuln-targeting, justification, logical-form, what-if, counterfactual, research-gemini, stochastic-search, stochastic-exclusion-search, role-stochastic-search, research-engine, component-enriched-knowledge, topic-research, concept-blender, research-cockpit, debate-system-research, research-reports, research-advanced, hypothesis-gen, rival-labs, rivals-catalog, eval-datasets, routing-experiments, playground, ab-testing, prompt-audit, simulation, gov-stress-test
- **cognitive-building** (1): builder
- **debates** (15): debate, debate-live, debate-workspace, debate-replay, debate-tournament, audience, argument-graph, strategy-builder, debate-analysis, debate-history, debates-manager, topics, debate-templates, debate-quality, quality-impact
- **strategy** (4): outcome-forecaster, minimax-planner, similarity, drift-detector
- **techniques** (58): cross-examination, delta-focusing, vulnerability-targeting, agreement-anchoring, graph-minimax, burden-of-proof, consistency-check, credibility-scoring, causal-graph, pre-publish-critic, fact-checking, epistemic-calibration, socratic-pivot, concession-engine, bayesian-judges, dpo-sampler, critic, pivot, concession, triangulation, empathy, heat, sentinel, redundancy, replay, enthymeme, multi-hop, bias-exploit, interrupt, frame, rhetorical-device, narrative-arc, abstraction-ladder, role-reversal, fog-of-war, evidence-revelation, humor, status-dynamics, style-matching, dynamic-persona, strategist, whisper-channels, alliance, prediction-market, rtom, strategy-fingerprint, objection-anticipation, evidence-triangulation, hegelian-synthesis, uncertainty-propagation, rhetoric-safety, blind-evaluation, bidding-time, adaptive-order, executable-evidence, hidden-incentives, semantic-blending, judge-deliberation
### agents

- **agents** (23): autonomy, agents, presence, roles, roles-consortia, agent-journal, assistant-admin, agent-marketplace, agent-comparison, agent-protocol, persona-marketplace, persona-picker, skills, leaderboard, meta-agent, fleet, fleet-crews, fleet-councils, fleet-graphs, fleet-persona, fleet-interop, fleet-frontier, companies
- **execution** (1): mission

### knowledge

- **knowledge** (18): knowledge, ai-graph-builder, topic-graph, memory-center, nav-graph, graph-studio, universal-graph, crystals, junctions, memory, wiki, wiki-brain, knowledge-gap-discovery, provenance, tutorials, memory-palace, federated-memory, memory-export-import

### engineering

- **engineering** (30): project-os, lenses, exceptions, defect-map, sre, logs, debugger, router-trace, health, system-health, docs-health, pressure, runtime-pressure, dependency-map, diagnostics, state-inspector, performance-profiler, shadow, causal-debugger, obs-gaps, custom-metrics, architecture-map, service-registry, topology-templates, cache, plugin-sdk, adapters, portability, arch-review, contribution-graph
- **observability** (1): graph-workbench
- **developer-tools** (1): component-registry
### administration

- **providers** (2): keys, model-explorer
- **usage** (7): analytics, pricing, budget, cost-analytics, cost-optimization, budget-alerts, costs
- **administration** (35): google-studio, google-cache, template-sharing, pools, groups, key-notes, rotations, session-bindings, smart-routing, routing, provider-dashboard, provider-marketplace, key-usage-analytics, groq-speed, nvidia-enterprise, openrouter, connectors, mcp, webhooks, plugins, plugin-marketplace, guardians, settings, policies, policy-editor, audit, history, export-import, time-machine, governance, guardrails, security, approvals, prompts, prompt-versions

## Special decisions

- `dashboard` → Workspace / overview.
- `assistant` → Workspace / assistant.
- `graph-workbench` → Engineering / observability; it is an operational telemetry/analysis surface.
- `graph-studio`, `universal-graph`, `ai-graph-builder`, `topic-graph`, `nav-graph`, `crystals`, `junctions` → Knowledge / graphs.
- `model-explorer` → Administration / providers; Engineering may link to it but does not own it.
- `component-registry` → Engineering / developer-tools.
- `builder` → Cognitive Lab / cognitive-building; `PANEL_COMPONENTS.builder` is `CognitiveBuilder`.
- All 58 generated technique routes → Cognitive Lab / techniques; priority metadata remains intact.

## Guardrails before implementation

1. Do not delete, rename, merge, or rewrite route IDs or paths in this pass.
2. Preserve aliases, query parameters, browser history behavior, lazy boundaries, and deep links.
3. Keep experimental flags and feature gates on their existing route metadata.
4. Dynamic plugin panels need explicit owner metadata; absent metadata should place them in a visible Plugins/Unassigned area under Administration, never hide them.
5. Keep a pure ownership resolver and test exactly-one-owner, no-orphan, no-duplicate-ID, and plugin fallback invariants.
6. Dashboard special rendering and all navigation consumers (sidebar, desktop, navigation graph) must be checked before changing shell composition.
7. This map is proposed classification, not proof that every panel is currently reachable or healthy.

## Pass 16 correction

The component map in `src/route-imports.ts` shows `builder: CognitiveBuilder`; therefore `builder` is reassigned from Engineering / developer-tools to Cognitive Lab / cognitive-building. This corrects a name-based classification from pass 15.

## Next pass

Audit the proposed owners against actual component behavior and source sections. Focus first on the high-risk groups (Workspace execution, Agent operations, Knowledge graphs, Engineering observability, Administration providers/security). Resolve uncertain group boundaries and specify a reversible rollout with tests. No runtime changes are authorized by this document.
