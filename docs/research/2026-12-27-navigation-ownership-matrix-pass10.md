# Navigation ownership matrix — pass 10

Proposed ownership, 2026-12-27. Planning only. Route IDs below are existing registry IDs, not new URLs. Source: src/route-registry-core.ts, src/route-registry-content.ts, src/route-registry-system.ts. Dynamic technique bundle and plugins require separate inventory. No runtime changes.

## Workspace
- Overview: dashboard
- Assistant: assistant
- Conversations: chat, chat-sessions, session-hub, group-chat, channels, room, live
- Projects: projects, director
- Work queue: tasks, planner, scheduler, run-queue, sop, workflows, batch, issues, runs, agent-tasks, mission
- Tools: tools, editors, files, bookmarks, scratchpad
- Collaboration: team-collaboration, community-hub, forum
- Voice: voice-input, gemini-live
- Approvals: approvals (also Administration; canonical security owner)
- Investigate overlap: chat-sessions vs session-hub; room vs channels; mission vs live; tasks vs planner vs run-queue.

## Cognitive Lab
- Debates: debate, debate-live, debate-workspace, debate-replay, debate-tournament, audience, argument-graph, strategy-builder, debate-analysis, debate-history, debates-manager, topics, debate-templates, debate-quality, quality-impact, experimental
- Strategy: outcome-forecaster, minimax-planner, similarity, drift-detector
- Techniques: steelman, bayesian-judge, blind-eval, credibility, calibration, consistency, frame-tracker, stance-drift, insight-bus, entanglement, anchoring, belief-mining, expert-witness, rhetoric, bias-profiler, incentive-detector, stakeholder, persona-mixer, bop-tracker, got-deliberation, shadow-opponent, adversarial-source, vuln-targeting, justification, logical-form
- Research: stochastic-search, stochastic-exclusion-search, role-stochastic-search, research-engine, component-enriched-knowledge, topic-research, concept-blender, research-cockpit, debate-system-research, research-reports, research-advanced, hypothesis-gen, rival-labs, rivals-catalog, research-gemini
- Experiments: eval-datasets, routing-experiments, playground, ab-testing, prompt-audit, simulation, gov-stress-test, what-if, counterfactual, dyad
- Synthesis: synthesis, knowledge-generator (Knowledge receives outputs; Lab owns generation).
- Investigate whether individual techniques should be selectable inside a shared technique library rather than individual tabs. Preserve deep links.

## Agents
- Directory: agents, presence, agent-comparison, agent-marketplace
- Roles: roles, roles-consortia, persona-marketplace, persona-picker, skills, meta-agent
- Teams: fleet, fleet-crews, fleet-councils, fleet-persona, fleet-interop, fleet-frontier, companies, agent-protocol
- Agent operations: agent-journal, leaderboard, autonomy, assistant-admin, sre
- Agent graph: fleet-graphs (validate ownership against graph tools)
- Cross-links: Workspace for running tasks; Engineering for SRE diagnostics; Knowledge for provenance.
- Investigate persona vs role, marketplace vs picker, agent journal vs audit. Do not merge identities.

## Knowledge
- Library: knowledge, wiki, wiki-brain, knowledge-gap-discovery
- Memory: memory, memory-center, memory-palace, federated-memory, memory-export-import
- Graphs: ai-graph-builder, topic-graph, graph-workbench, graph-studio, universal-graph, nav-graph, junctions, crystals
- Provenance: provenance
- Learning: tutorials
- Investigate graph workbench vs studio vs universal graph; memory vs memory center; graph builder is a tool, not the graph itself.

## Engineering
- Architecture: project-os, architecture-map, dependency-map, service-registry, topology-templates, arch-review
- Runtime: diagnostics, health, system-health, docs-health, state-inspector, performance-profiler, pressure, runtime-pressure, custom-metrics
- Observability: logs, debugger, router-trace, obs-gaps, shadow, causal-debugger
- Quality: defect-map, exceptions, lenses, model-explorer, health-sla
- Developer tools: plugin-sdk, builder, adapters, portability, cache, contribution-graph
- Investigate health variants, pressure variants, debugger vs causal debugger. Preserve experimental status. Architecture tools may link to Knowledge graphs.

## Administration
- Settings: settings, history, time-machine, export-import
- Security: policies, policy-editor, audit, governance, guardrails, security, approvals, guardians
- Providers: keys, pools, groups, key-notes, rotations, session-bindings, smart-routing, routing, provider-dashboard, model-explorer, provider-marketplace, key-usage-analytics, groq-speed, nvidia-enterprise, openrouter, google-studio, google-cache
- Integrations: connectors, mcp, plugins, plugin-marketplace, webhooks, template-sharing
- Usage: analytics, pricing, budget, cost-analytics, cost-optimization, budget-alerts, costs
- Prompts: prompts, prompt-versions
- Investigate model-explorer owner (provisionally Administration if model selection; Engineering if inspection). Budget features are optional; do not remove or impose budget reservation.
- Approvals canonical owner Administration; contextual entry Workspace. Model-explorer listed twice intentionally pending inspection, not two owners.

## Remaining reconciliation
This is a proposed classification, not a verified exhaustive migration. Registry entries may be generated by bundles or imported elsewhere. Check actual route-to-component wiring, dynamic plugin routes, hidden routes and aliases before implementation. Resolve all ambiguous ownership, verify coverage with a machine-readable inventory and compare route IDs against the original registries. Preserve IDs, query params, lazy loading, experimental labels and deep links. No removal or functional merge is authorized by this map.
Next: build route/component ownership matrix and identify orphan routes and duplicates; then propose staged implementation and tests.
