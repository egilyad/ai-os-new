<div align="center">

# 🧠 SuperAgents OS

### An operating system for distributed intelligence

**Model debates, agent crews, memory and cognitive pipelines — locally in your browser, no server. All data stays on your machine.**

[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vitejs.dev)
[![CI](https://github.com/egilyad/ai-os-new/actions/workflows/ci.yml/badge.svg)](https://github.com/egilyad/ai-os-new/actions/workflows/ci.yml)
[![GitHub stars](https://img.shields.io/github/stars/egilyad/ai-os-new?style=flat&logo=github)](https://github.com/egilyad/ai-os-new/stargazers)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Version](https://img.shields.io/badge/version-4.5.0-blue)](CHANGELOG.md)

[Русский](./README.md) · **English**

[🌐 Website](https://egilyad.github.io/ai-os-new/website/) · [🎬 Film](https://youtu.be/qyVvJ7oiVHc) · [📚 Wiki](./docs/wiki/README.md) · [⚡ Quick Start](#-quick-start) · [🏗 Architecture](#-architecture) · [🤝 Contributing](#-contributing) · [📖 Citation](#-citation)

</div>

> ⭐ **If you find SuperAgents OS interesting, please star the repository.** It helps the project grow and find new contributors.

<details>
<summary><b>📑 Table of Contents</b></summary>

- [Design Principles](#-design-principles)
- [Why SuperAgents OS](#-why-superagents-os)
- [What Can You Build](#-what-can-you-build)
- [Features](#-features)
- [Quick Start](#-quick-start)
- [Providers](#-providers)
- [Architecture](#-architecture)
- [Tech Stack](#-tech-stack)
- [Documentation & Wiki](#-documentation--wiki)
- [Security — Honestly](#-security--honestly)
- [Scripts](#-scripts)
- [Contributing](#-contributing)
- [Citation](#-citation)
- [License](#-license)

</details>

---

## 🎨 Design Principles

- 🔒 **Local-first** — there is no system server: everything runs in the browser, data and keys live in IndexedDB on your machine. Requests go only to the LLM providers you choose, directly.
- ⚡ **Event-driven** — all communication flows through a typed EventBus: panels and services are decoupled, the kernel never imports UI, services depend on contracts, not on each other.
- 🗣 **Debate-driven** — models don't just answer, they argue and check each other: fact-checking, a repetition gate and source triangulation in every round.
- 🔭 **Observable** — every agent action is visible: execution trail, traces, budgets, health panels and a time machine.

## 💡 Why SuperAgents OS

A regular chatbot is one dialogue with one model in someone else's cloud: a single answer, no verification, memory that dies with the session. SuperAgents OS is an operating system: multiple providers, agent crews with roles, debates, memory and full observability in one local application.

| | 💬 Chatbot | 🧠 SuperAgents OS |
|---|---|---|
| Models | one | Gemini, OpenRouter, Groq, NVIDIA, Anthropic, OpenAI-compatible and custom |
| Answer verification | none | pro/con/neutral debates, fact-checking, source triangulation |
| Memory | until the chat ends | hybrid BM25 + semantic, debate RAG, survives reloads |
| Routing | fixed model | UCB1 bandit, race, broadcast, cost-optimized, budgets |
| Observability | black box | execution trail, traces, DLQ, time machine |
| Data | provider cloud | local, IndexedDB, no system server |

## 🚀 What Can You Build

1. **🔬 A research arena** — pit models against each other on a contested question: 33 strategies in the catalog, 75 quality techniques, live web research every round with cited sources.
2. **👥 An agent crew** — 15 built-in agents plus your own personas with roles, policies and topologies: crews, councils, consortia.
3. **🧩 A cognitive pipeline** — a visual React Flow builder: nodes, parallel branches, one-click topology deployment.
4. **📊 A provider benchmark** — race and broadcast modes, side-by-side answers, budgets and per-call cost analytics.

## ✨ Features

| Area | What's inside |
|---|---|
| 🗣 **Debates** | 3 positions (pro/con/neutral), 33 strategies and 75 techniques in the catalog*, fact-checking, repetition gate, triangulation, human-in-the-loop, quality metrics |
| 👥 **Agents** | 15 built-in + custom personas, roles, policies, topologies, crews and councils, access modes |
| 🧠 **Memory & RAG** | 7 memory types, BM25 (Orama) + semantic (Transformers.js), RRF fusion, debate RAG |
| 🔀 **Routing** | UCB1, race, broadcast, fallback chains, circuit breaker, key pools, budgets |
| 🧩 **Builder** | visual cognitive pipelines on React Flow with deployment |
| 🛠 **Tools & MCP** | 10 default tools, MCP client plus a built-in memory MCP server, computer-use loop with human approval |
| 🔭 **Observability** | execution trail, traces, timeline, health, DLQ, audits, time machine |
| 📚 **Documentation** | a 482-article wiki inside the app plus a markdown mirror in the repo, kept in sync by CI |

> \* Honestly: most of the 33 strategies are a declarative catalog. Today's executable core is 3 formats (socratic, argument_tree, constrained) and 5 topologies (roundtable, linear, judge, tree-of-thought, red-blue). See the [debates wiki](./docs/wiki/debates.md).

## ⚡ Quick Start

**Prerequisites:** Node.js ≥ 22, npm ≥ 9, a modern browser.

```bash
git clone https://github.com/egilyad/ai-os-new
cd ai-os-new
npm install

# dev server + proxy + typecheck together
npm run dev:shared
```

Open `http://localhost:5173`. Or separately: `npm run dev` and `npm run proxy` in a second terminal.

**First steps:**

1. Add a provider key — **Providers → Installed → Add Key** (start with OpenRouter).
2. Wait for the green health status — the connection check runs automatically.
3. Open **Chat** and send a message.
4. Create agents in **Roles**, then register capabilities.
5. Build a pipeline in the **Builder** and deploy it.

## 🔌 Providers

| Provider | Streaming | Health check | Model discovery |
|---|---|---|---|
| **Gemini** | ✅ native SSE | ✅ | ✅ |
| **OpenRouter** | ✅ | ✅ | ✅ |
| **Groq** | ✅ | ✅ | partial |
| **NVIDIA NIM** | ✅ | ✅ | ✅ |
| **Anthropic** | ✅ SSE + vision + computer-use | ✅ | — |
| **OpenAI-compatible** | ✅ | ✅ | partial |
| **Cloudflare / Cerebras / Azure** | ✅ | ✅ | partial |
| **Custom** | depends | depends | — |

Every call passes a decorator chain: `logging → cache → cost → queue → circuit breaker → retry → rate-limit → adapter`.

## 🏗 Architecture

Three layers, like a real OS: **panels** are the desktop, the **kernel** is the event bus, DI container and contracts, **infrastructure** is provider adapters, workers and IndexedDB. Hundreds of services and panels live inside.

```mermaid
flowchart TD
    User["👤 User"] --> UI["🖥 Panels (React UI)"]
    UI --> Bus["⚡ EventBus (typed events)"]
    Bus --> Svc["🧩 Kernel services (DI + contracts)"]
    Svc --> LLM["🔌 LLM providers"]
    Svc --> Tools["🛠 Tools & MCP"]
    Svc --> DB["💾 IndexedDB (Dexie)"]
    Svc --> Mem["🧠 Memory: BM25 + semantic"]
```

```
src/
├── kernel/          # kernel: DI, contracts, services, events, state
├── components/      # UI panels by navigation section
├── llm/             # provider adapters + decorators
├── stores/          # UI state
├── i18n/            # localization (en, ru)
└── routes.tsx       # routes by section

docs/wiki/           # markdown wiki mirror (482 articles)
```

More: [architecture](./docs/wiki/architecture.md), [project layout](./docs/wiki/dev-layout.md), [System Manifest](./docs/SYSTEM_MANIFEST.md).

## 🧰 Tech Stack

| Category | Technology |
|---|---|
| Language | TypeScript 6.x |
| UI | React 19.x |
| Build | Vite 8.x |
| Database | Dexie.js (IndexedDB) |
| State | React hooks + typed EventBus |
| Workflows | React Flow (@xyflow/react 12.x) |
| Search | Orama (BM25) + Transformers.js |
| Workers | Web Workers (memory, sandbox) |
| Validation | Zod 4.x |
| Diagrams | Mermaid 12.x |
| Testing | Vitest + React Testing Library |

## 📚 Documentation & Wiki

Full documentation lives in [docs/wiki](./docs/wiki/README.md) — the same material as the in-app Wiki panel, readable straight on GitHub. Also: [🌐 project website](https://egilyad.github.io/ai-os-new/website/), [🎬 promo film](https://youtu.be/qyVvJ7oiVHc), [Google Sites](https://sites.google.com/view/superagents-os), [DeepWiki (EN)](https://deepwiki.com/egilyad/ai-os-new).

### Essentials

| Document | About |
|---|---|
| [What is SuperAgents OS](./docs/wiki/what-is.md) | Philosophy, how it differs from a chatbot |
| [Capabilities](./docs/wiki/capabilities.md) | Feature overview |
| [Architecture](./docs/wiki/architecture.md) | Layers, patterns, data flow |
| [Idea path](./docs/wiki/idea-path.md) | How to run an idea through the whole system |
| [Using the panels](./docs/wiki/panels-guide.md) | Navigation and a typical scenario |
| [Execution trail](./docs/wiki/execution-trail.md) | Observability of agent steps |

### Domains

| Document | About |
|---|---|
| [Debates](./docs/wiki/debates.md) | Formats, strategies, quality metrics |
| [Agents](./docs/wiki/agents.md) | Roles, personas, topologies, consortia |
| [Memory](./docs/wiki/memory.md) | BM25 + semantics, debate RAG |
| [Providers](./docs/wiki/providers.md) | Keys, router, health, budgets |
| [Diagnostics](./docs/wiki/diagnostics.md) | Logs, traces, health, audits |

### For developers

[Overview](./docs/wiki/dev-overview.md) · [Layout](./docs/wiki/dev-layout.md) · [Boot & DI](./docs/wiki/dev-boot.md) · [Events](./docs/wiki/dev-events.md) · [Services](./docs/wiki/dev-services.md) · [Components](./docs/wiki/dev-components.md) · [Routing](./docs/wiki/dev-routing.md) · [Stores](./docs/wiki/dev-stores.md) · [i18n](./docs/wiki/dev-i18n.md) · [Testing](./docs/wiki/dev-testing.md) · [CI](./docs/wiki/dev-ci.md) · [Generators](./docs/wiki/dev-generators.md) · [Conventions](./docs/wiki/dev-conventions.md) · [Glossary](./docs/wiki/dev-glossary.md) · [Cookbook](./docs/wiki/dev-cookbook.md) · [Scripts](./docs/wiki/dev-scripts.md)



**Component Registry — source specifications:** [Agent Presence](./docs/wiki/component-spec-agent-presence.md) · [Concept Blending](./docs/wiki/component-spec-concept-blending.md) · [KGD + EK](./docs/wiki/component-spec-kgd-ek.md) · [Role Stochastic Search](./docs/wiki/component-spec-role-stochastic-search.md) · [Stochastic Exclusion Search](./docs/wiki/component-spec-ses.md) · [Topic Research System](./docs/wiki/component-spec-topic-research-system.md)

In-depth subsystem articles, per-panel guides, development history and auto-catalogs are in the [wiki index](./docs/wiki/README.md). Machine-readable indexes: [manifest.json](./docs/manifest.json), [graph.json](./docs/graph.json), [inventory.json](./docs/inventory.json). The wiki mirror is generated by `npm run gen:wiki-docs`; CI verifies it is not stale.

## 🔐 Security — Honestly

- Until you create a passphrase vault, API keys are stored in IndexedDB **in plaintext** — any code in this browser profile can read them. After vault creation, keys are encrypted at rest (PBKDF2 + AES-GCM, fail-closed). For regular use, **create the vault**.
- This is a single-user, single-machine tool (like keys in a `.env` file): no RBAC, **do not use it on shared machines**.
- Sandbox code execution is enabled only in DEV or with `VITE_SANDBOX_ENABLED=true`; computer-use actions require human approval by policy.
- LLM provider spend is on you: watch the budgets in the providers panel.

## 🧾 Scripts

| Script | Description |
|---|---|
| `npm run dev` | development server (HMR) |
| `npm run dev:shared` | Vite + proxy + typecheck together |
| `npm run build` | typecheck + production build |
| `npm run preview` | preview the production build |
| `npm run test` | all tests (Vitest) |
| `npm run test:stable` | stable subset (stores, hooks, kernel, llm, tools) |
| `npm run test:e2e` | e2e (Playwright) |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript without emit |
| `npm run gen:wiki-docs` | regenerate the markdown wiki mirror |
| `npm run gen:readme-maps` | regenerate the README catalogs from code |
| `npm run docs:health` | documentation health check |
| `npm run proxy` | CORS proxy for tools |

## 🤝 Contributing

1. Fork and branch (`git checkout -b feat/your-feature`).
2. Follow the code style and patterns, add tests.
3. `npx tsc -b --noEmit` clean, `npm run lint` clean.
4. Open a Pull Request.

Guides: [conventions](./docs/wiki/dev-conventions.md), [cookbook](./docs/wiki/dev-cookbook.md), [AGENTS.md](./AGENTS.md).

## 📖 Citation

If you use SuperAgents OS in research or a project, please cite:

```bibtex
@software{superagents_os_2026,
  title  = {SuperAgents OS: A Browser-Based Cognitive Operating System for Distributed Intelligence},
  author = {Gilyadov, Evgeny},
  year   = {2026},
  url    = {https://github.com/egilyad/ai-os-new},
  note   = {Version 4.5.0, MIT License}
}
```

## 📄 License

[MIT](LICENSE) © 2026 SuperAgents OS

---

<div align="center">

**Built with 🧠 for those who orchestrate intelligence instead of just chatting with it.**

[⭐ Star the repo](https://github.com/egilyad/ai-os-new) · [🌐 Website](https://egilyad.github.io/ai-os-new/website/) · [📚 Wiki](./docs/wiki/README.md)

</div>

---

## 📋 Generated catalogs from code

> The blocks below are generated from sources by `npm run gen:readme-maps` — do not hand-edit.

<!-- README-MAPS:STRATEGIES:BEGIN -->

_Generated from code on 2026-11-17 by `node scripts/gen-readme-maps.mjs` — do not hand-edit, re-run the script._

<details>
<summary><b>All 33 built-in debate strategies (from code)</b></summary>

| Strategy                             | ID                                    | What it does                                                                         |
| ------------------------------------ | ------------------------------------- | ------------------------------------------------------------------------------------ |
| **Round Robin**                      | `builtin.round_robin`                 | Classic sequential round-robin where each agent speaks once per round                |
| **Socratic Method**                  | `builtin.socratic`                    | Question-driven inquiry that probes assumptions through iterative questioning        |
| **Argument Tree**                    | `builtin.argument_tree`               | Tree-structured argumentation with challenges and refinements                        |
| **Constrained Debate**               | `builtin.constrained`                 | Debate with specific constraints on argument structure and evidence requirements     |
| **Moderated Debate**                 | `builtin.moderated`                   | Debate with a neutral moderator controlling flow and enforcing rules                 |
| **Free-for-All**                     | `builtin.free_for_all`                | Multiple agents debate simultaneously without turn ordering                          |
| **Jury Trial**                       | `builtin.jury_trial`                  | Adversarial format with prosecution, defense, witnesses, and jury                    |
| **Brainstorming**                    | `builtin.brainstorming`               | Free-form idea generation without critique, followed by clustering                   |
| **Delphi Method**                    | `builtin.delphi`                      | Iterative anonymous consensus-building with controlled feedback                      |
| **Debate-athon**                     | `builtin.debate_athon`                | Extended marathon format with multiple rounds, breaks, and endurance scoring         |
| **Meta-Debate**                      | `builtin.meta_debate`                 | Debate about the debate itself — rules, framing, methodology                         |
| **Post-Mortem / Autopsy**            | `builtin.autopsy`                     | Retrospective analysis of a past event, decision, or failure                         |
| **Simulated Negotiation**            | `builtin.simulated_negotiation`       | Role-play negotiation between parties with competing interests                       |
| **Premortem**                        | `builtin.premortem`                   | Assume a project has failed and work backwards to identify what went wrong           |
| **Red Teaming**                      | `builtin.red_teaming`                 | Adversarial testing where one team attacks and another defends                       |
| **Rhetorical Triangle**              | `builtin.rhetorical_triangle`         | Analyze arguments through ethos, pathos, and logos lenses                            |
| **Evidence-Based Policy Debate**     | `builtin.evidence_based_policy`       | Policy debate requiring cited evidence for each claim                                |
| **Principle-Based Negotiation**      | `builtin.principle_based_negotiation` | Harvard-style principled negotiation focusing on interests not positions             |
| **Uncertainty Quantification**       | `builtin.uncertainty_quantification`  | Systematically identify and quantify uncertainties in arguments                      |
| **Multi-Criteria Decision Analysis** | `builtin.multi_criteria`              | Evaluate options against multiple weighted criteria                                  |
| **Stakeholder Mapping**              | `builtin.stakeholder_mapping`         | Identify and analyze stakeholders, their interests, and influence                    |
| **Cross-Examination**                | `builtin.cross_examination`           | Intense back-and-forth questioning between two parties                               |
| **Trial by Argument**                | `builtin.trial`                       | Full trial format with opening, evidence, witnesses, closing, and verdict            |
| **Parliamentary Debate**             | `builtin.parliamentary`               | Formal debate with government and opposition teams following parliamentary procedure |
| **Oxford Union Debate**              | `builtin.oxford_union`                | Traditional Oxford Union format with proposition, opposition, and floor votes        |
| **Lincoln-Douglas Debate**           | `builtin.lincoln_douglas`             | Values-based one-on-one debate with structured case construction                     |
| **Spontaneous Argumentation**        | `builtin.spontaneous_argumentation`   | Impromptu arguments with minimal preparation, testing quick thinking                 |
| **Asynchronous Marathon**            | `builtin.asynchronous_marathon`       | Extended multi-day debate where agents respond at their own pace                     |
| **Flash Debate**                     | `builtin.flash_debate`                | Ultra-fast debate with very short response times and limited characters              |
| **Collaborative Consensus**          | `builtin.collaborative_consensus`     | Non-adversarial format focused on finding common ground and shared understanding     |
| **Scenario Testing**                 | `builtin.scenario_testing`            | Test assumptions by exploring multiple hypothetical scenarios                        |
| **Hypothesis Testing**               | `builtin.hypothesis_testing`          | Scientific method approach: hypothesis, test, evidence evaluation, conclusion        |
| **Contest Mode**                     | `builtin.contest_mode`                | Competitive format with judges scoring each round, winner declared at end            |

</details>
<!-- README-MAPS:STRATEGIES:END -->

<!-- README-MAPS:TECHNIQUES:BEGIN -->

_Generated from code on 2026-11-17 by `node scripts/gen-readme-maps.mjs` — do not hand-edit, re-run the script._

<details>
<summary><b>All 75 debate quality techniques (from code)</b></summary>

**P0** (18)

- **Cross-Examination** (`cross-examination`) — Directly question opponent claims, demand missing evidence
- **Delta-Focusing** (`delta-focusing`) — Highlight only points of disagreement, skip consensus
- **Shadow Opponent** (`shadow-opponent`) — Anticipate and pre-rebut unspoken counter-arguments
- **Adversarial Source** (`adversarial-source`) — Verify factual claims against source URLs, flag fabrications
- **Vulnerability Targeting** (`vulnerability-targeting`) — Identify and attack weakest claims in opponent argument graph
- **Agreement Anchoring** (`agreement-anchoring`) — Start from shared premises, then reveal logical inconsistencies
- **Belief Mining** (`belief-mining`) — Detect contradictions between stated positions and earlier claims
- **Graph Minimax** (`graph-minimax`) — Plan argument moves several steps ahead using argument graph
- **Meta-Agent** (`meta-agent`) — Tactical directives: when to attack, defend, pivot, or concede
- **Steelman** (`steelman`) — Strengthen opponent position before refuting — steelman fallacies
- **Burden of Proof** (`burden-of-proof`) — Track which claims remain unsupported; demand evidence
- **Entanglement** (`entanglement`) — Force opponent to defend two incompatible positions simultaneously
- **Consistency Check** (`consistency-check`) — Detect self-contradictions across rounds
- **Credibility Scoring** (`credibility-scoring`) — Track source reliability of each participant
- **Causal Loop Mapping** (`causal-graph`) — Force systems thinking: detect feedback loops and second-order effects
- **Objection Anticipation Slot** (`objection-anticipation`) — Dedicate a thinking slot to pre-rebut unspoken counter-arguments
- **Evidence Triangulation Requirement** (`evidence-triangulation`) — Require cross-referencing claims against multiple independent sources
- **Executable Evidence** (`executable-evidence`) — Write executable code (Python/JS) to numerically verify factual claims

**P1** (33)

- **Pre-Publish Critic** (`pre-publish-critic`) — Internal critic evaluates argument before release
- **Fact-Checking** (`fact-checking`) — Verify factual claims in real-time against knowledge base
- **Epistemic Calibration** (`epistemic-calibration`) — Enforce confidence calibration: penalize over/under-confidence
- **Socratic Pivot** (`socratic-pivot`) — Switch from arguing to questioning when opponent is inconsistent
- **Concession Engine** (`concession-engine`) — Monitor concession opportunities based on argument strength shift
- **Bayesian Judges** (`bayesian-judges`) — Reward acknowledging uncertainty and limitations
- **Stance Drift** (`stance-drift`) — Detect when agent silently changes position across rounds
- **Persona Mixer** (`persona-mixer`) — Blend multiple persona archetypes for richer argumentation
- **DPO Sampler** (`dpo-sampler`) — Sample argument styles from high-win-rate past debates
- **Self-Critic** (`critic`) — Pre-validate own argument before submission
- **Pivot Strategy** (`pivot`) — Change argument direction when current approach is failing
- **Strategic Concession** (`concession`) — Concede minor points to gain credibility on major ones
- **Counterfactual Analysis** (`counterfactual`) — Explore "what if" scenarios to test opponent logic
- **Synthesis Engine** (`synthesis`) — Combine best arguments from both sides into coherent whole
- **Triangulation** (`triangulation`) — Cross-reference claims against multiple independent sources
- **Empathy Mirroring** (`empathy`) — Acknowledge opponent perspective before refuting
- **Heat Detection** (`heat`) — Detect emotional escalation, adjust tone accordingly
- **Argument Sentinel** (`sentinel`) — Monitor for abandoned claims and re-introduce them
- **Redundancy Detector** (`redundancy`) — Penalize repeating same evidence or reasoning
- **Insight Bus** (`insight-bus`) — Broadcast cross-argument patterns to all agents
- **Replay Selector** (`replay`) — Re-engage with strongest unresolved points from earlier rounds
- **Enthymeme Attack** (`enthymeme`) — Target hidden premises in opponent arguments
- **Multi-Hop Reasoning** (`multi-hop`) — Require multi-step justification for complex claims
- **Bias Exploitation** (`bias-exploit`) — Identify and exploit opponent cognitive biases
- **Clarification Interrupt** (`interrupt`) — Send targeted clarification requests to ambiguous claims
- **Stakeholder Mapper** (`stakeholder`) — Map which groups are affected by each position
- **Frame Tracker** (`frame`) — Track how each side frames the issue, reframe strategically
- **Expert Witness** (`expert-witness`) — Cite relevant domain experts and their credibility scores
- **Hegelian Dialectical Synthesis** (`hegelian-synthesis`) — Push agents to synthesize thesis + antithesis into coherent resolution
- **Uncertainty Propagation** (`uncertainty-propagation`) — Explicitly propagate confidence levels through multi-step reasoning chains
- **Hidden Incentives Mining** (`hidden-incentives`) — Generate 3 reasoning branches, synthesize strongest into public argument
- **Semantic Concept Blending** (`semantic-blending`) — When deadlocked, invent new frameworks combining opposing concepts
- **Outcome Forecaster** (`outcome-forecaster`) —

**P2** (24)

- **Rhetorical Device** (`rhetorical-device`) — Inject rhetorical devices (anaphora, tricolon, chiasmus)
- **Hidden Scratchpad** (`scratchpad`) — Internal deliberation before public response
- **Narrative Arc** (`narrative-arc`) — Structure arguments as story arcs (hero journey, mystery, etc.)
- **Abstraction Ladder** (`abstraction-ladder`) — Switch between concrete evidence and abstract principles
- **Role-Reversal** (`role-reversal`) — Occasionally argue from opponent perspective
- **Fog of War** (`fog-of-war`) — Limit information available to each agent
- **Evidence Revelation** (`evidence-revelation`) — Stage evidence release by round
- **Humor Injection** (`humor`) — Inject wit, irony, or analogy where appropriate
- **Status Dynamics** (`status-dynamics`) — Assign social status levels that affect persuasiveness
- **Style Matching** (`style-matching`) — Mirror opponent communication style
- **Dynamic Persona** (`dynamic-persona`) — Topic-matched persona variant selection
- **Strategist** (`strategist`) — Adaptive strategic directives (flank, fortify, probe, etc.)
- **Whisper Channels** (`whisper-channels`) — Private coordination signals between allied agents
- **Audience Sentiment** (`audience`) — Simulate audience reactions to each argument
- **Dynamic Alliance** (`alliance`) — Form and leverage coalitions between agents
- **Prediction Market** (`prediction-market`) — Agents predict debate trajectory, reputation on the line
- **Theory of Mind** (`rtom`) — Model other agents beliefs about the debate state
- **Strategy Fingerprinting** (`strategy-fingerprint`) — Detect and counter opponent debate strategies
- **Rhetoric Safety Layer** (`rhetoric-safety`) — Monitor for ad hominem, inflammatory language, and rhetorical manipulation
- **Blind Evaluation** (`blind-evaluation`) — Judge arguments without knowing which agent made them
- **Bidding for Speaking Time** (`bidding-time`) — Agents bid for speaking time — concise, high-impact arguments win the floor
- **Adaptive Speaking Order** (`adaptive-order`) — Shuffle speaking order dynamically based on argument patterns
- **Judge Deliberation** (`judge-deliberation`) —
- **Best-of-N Selection** (`best-of-n`) —

</details>
<!-- README-MAPS:TECHNIQUES:END -->

<!-- README-MAPS:PANELS:BEGIN -->

_Generated from code on 2026-11-17 by `node scripts/gen-readme-maps.mjs` — do not hand-edit, re-run the script._

<details>
<summary><b>All 272 statically-wired nav panels by section (from code)</b></summary>

**DASHBOARD** (`dashboard`, 31)

- Overview (`dashboard`)
- Assistant (`assistant`)
- Providers (`keys`)
- Knowledge (`knowledge`)
- Topic Graph (`topic-graph`)
- Project OS Explorer (`project-os`)
- Cognitive Lenses (`lenses`)
- Exceptions (veto) (`exceptions`)
- Memory Center (`memory-center`)
- Navigation Graph (`nav-graph`)
- Graph Workbench (`graph-workbench`)
- Graph Studio (`graph-studio`)
- Universal Graph (`universal-graph`)
- Defect Map (`defect-map`)
- Crystal Vault (`crystals`)
- Junction Engine (`junctions`)
- Synthesis Engine (`synthesis`)
- Knowledge Generator (`knowledge-generator`)
- Agent Forum (`forum`)
- Workflows (`builder`)
- Conversation Director (`director`)
- Agent Rooms (`room`)
- Projects (`projects`)
- Channels (`channels`)
- Group Chat (`group-chat`)
- Scheduler (`scheduler`)
- Planner (`planner`)
- Autonomy (`autonomy`)
- Dyad (`dyad`)
- SOP (`sop`)
- Run Queue (`run-queue`)

**BUDGET AI** (`budget`, 7)

- Analytics (`analytics`)
- Economics (`pricing`)
- Budget (`budget`)
- Cost Analytics (`cost-analytics`)
- Cost Optimization (`cost-optimization`)
- Budget Alerts (`budget-alerts`)
- Company Costs (`costs`)

**CHAT** (`chat`, 4)

- Chat (`chat`)
- Chat Sessions (`chat-sessions`)
- Session Hub (`session-hub`)
- Bookmarks (`bookmarks`)

**DEBATES** (`debates`, 17)

- Debate Arena (`debate`)
- Debate Live (`debate-live`)
- Debate Rooms (`debate-workspace`)
- Debate Replay (`debate-replay`)
- Tournament (`debate-tournament`)
- Audience (`audience`)
- Argument Graph (`argument-graph`)
- Strategy Builder (`strategy-builder`)
- Debate Analysis (`debate-analysis`)
- Debate History (`debate-history`)
- Debates Manager (`debates-manager`)
- Topics (`topics`)
- Debate Templates (`debate-templates`)
- Debate Quality (`debate-quality`)
- Quality Impact (`quality-impact`)
- Experimental (`experimental`)
- Scratchpad (`scratchpad`)

**DEBATE STRATEGY & ANALYSIS** (`debate-strategy`, 4)

- Outcome Forecaster (`outcome-forecaster`)
- Minimax Planner (`minimax-planner`)
- Similarity (`similarity`)
- Drift Detector (`drift-detector`)

**TECHNIQUES** (`techniques`, 84)

- Steelman (`steelman`)
- Bayesian Judge (`bayesian-judge`)
- Blind Eval (`blind-eval`)
- Credibility (`credibility`)
- Calibration (`calibration`)
- Consistency (`consistency`)
- Frame Tracker (`frame-tracker`)
- Stance Drift (`stance-drift`)
- Insight Bus (`insight-bus`)
- Entanglement (`entanglement`)
- Anchoring (`anchoring`)
- Concept Blender (`concept-blender`)
- Belief Mining (`belief-mining`)
- Expert Witness (`expert-witness`)
- Rhetoric (`rhetoric`)
- Bias Profiler (`bias-profiler`)
- Incentive Detector (`incentive-detector`)
- Stakeholder (`stakeholder`)
- Persona Mixer (`persona-mixer`)
- BoP Tracker (`bop-tracker`)
- GoT Deliberation (`got-deliberation`)
- Shadow Opponent (`shadow-opponent`)
- Adversarial Source (`adversarial-source`)
- Vuln Targeting (`vuln-targeting`)
- Justification (`justification`)
- Logical Form (`logical-form`)
- Cross Examination (`cross-examination`)
- Delta Focusing (`delta-focusing`)
- Vulnerability Targeting (`vulnerability-targeting`)
- Agreement Anchoring (`agreement-anchoring`)
- Graph Minimax (`graph-minimax`)
- Burden Of Proof (`burden-of-proof`)
- Consistency Check (`consistency-check`)
- Credibility Scoring (`credibility-scoring`)
- Causal Graph (`causal-graph`)
- Pre Publish Critic (`pre-publish-critic`)
- Fact Checking (`fact-checking`)
- Epistemic Calibration (`epistemic-calibration`)
- Socratic Pivot (`socratic-pivot`)
- Concession Engine (`concession-engine`)
- Bayesian Judges (`bayesian-judges`)
- Dpo Sampler (`dpo-sampler`)
- Critic (`critic`)
- Pivot (`pivot`)
- Concession (`concession`)
- Triangulation (`triangulation`)
- Empathy (`empathy`)
- Heat (`heat`)
- Sentinel (`sentinel`)
- Redundancy (`redundancy`)
- Replay (`replay`)
- Enthymeme (`enthymeme`)
- Multi Hop (`multi-hop`)
- Bias Exploit (`bias-exploit`)
- Interrupt (`interrupt`)
- Frame (`frame`)
- Rhetorical Device (`rhetorical-device`)
- Narrative Arc (`narrative-arc`)
- Abstraction Ladder (`abstraction-ladder`)
- Role Reversal (`role-reversal`)
- Fog Of War (`fog-of-war`)
- Evidence Revelation (`evidence-revelation`)
- Humor (`humor`)
- Status Dynamics (`status-dynamics`)
- Style Matching (`style-matching`)
- Dynamic Persona (`dynamic-persona`)
- Strategist (`strategist`)
- Whisper Channels (`whisper-channels`)
- Alliance (`alliance`)
- Prediction Market (`prediction-market`)
- Rtom (`rtom`)
- Strategy Fingerprint (`strategy-fingerprint`)
- Objection Anticipation (`objection-anticipation`)
- Evidence Triangulation (`evidence-triangulation`)
- Hegelian Synthesis (`hegelian-synthesis`)
- Uncertainty Propagation (`uncertainty-propagation`)
- Rhetoric Safety (`rhetoric-safety`)
- Blind Evaluation (`blind-evaluation`)
- Bidding Time (`bidding-time`)
- Adaptive Order (`adaptive-order`)
- Executable Evidence (`executable-evidence`)
- Hidden Incentives (`hidden-incentives`)
- Semantic Blending (`semantic-blending`)
- Judge Deliberation (`judge-deliberation`)

**AGENTS** (`agents`, 16)

- Agents (`agents`)
- Roles (`roles`)
- Roles & Consortia (`roles-consortia`)
- SRE Agent (`sre`)
- Agent Journal (`agent-journal`)
- Assistant Admin (`assistant-admin`)
- Mission Control (`mission`)
- Live Workspace (`live`)
- Agent Marketplace (`agent-marketplace`)
- Agent Comparison (`agent-comparison`)
- Agent Protocol (`agent-protocol`)
- Persona Marketplace (`persona-marketplace`)
- Persona Library (`persona-picker`)
- Skills (`skills`)
- Leaderboard (`leaderboard`)
- Meta Agent (`meta-agent`)

**DIAGNOSTICS** (`diagnostics`, 19)

- Activity Log (`logs`)
- Traces (`debugger`)
- Router Trace (`router-trace`)
- Memory (`memory`)
- Provider Health (`health`)
- System Status (`system-health`)
- Docs Health (`docs-health`)
- Pressure Map (`pressure`)
- Runtime Pressure (`runtime-pressure`)
- What-If (`what-if`)
- Dependency Graph (`dependency-map`)
- Diagnostics (`diagnostics`)
- State Inspector (`state-inspector`)
- Profiler (`performance-profiler`)
- Shadow Compare (`shadow`)
- Causal Debugger (`causal-debugger`)
- Counterfactual (`counterfactual`)
- Observability Gaps Scanner (`obs-gaps`)
- Custom Metrics (`custom-metrics`)

**WIKI** (`wiki`, 3)

- Wiki (`wiki`)
- Wiki Brain (`wiki-brain`)
- Architecture Map (`architecture-map`)

**FLEET** (`fleet`, 12)

- Fleet Console (`fleet`)
- Fleet — Crews (`fleet-crews`)
- Fleet — Councils (`fleet-councils`)
- Fleet — Graphs (`fleet-graphs`)
- Fleet — Persona (`fleet-persona`)
- Fleet — Interop (`fleet-interop`)
- Fleet — Frontier (`fleet-frontier`)
- Companies (`companies`)
- Issues (`issues`)
- Heartbeat Runs (`runs`)
- Agent Tasks (`agent-tasks`)
- Provenance Graph (`provenance`)

**GOOGLE AI** (`google`, 4)

- Google Studio (`google-studio`)
- Google Cache (`google-cache`)
- Gemini Live (`gemini-live`)
- Research: Gemini AI (`research-gemini`)

**RESEARCH** (`research`, 8)

- Research Engine (`research-engine`)
- Research Cockpit (`research-cockpit`)
- Debate System Research (`debate-system-research`)
- Research Reports (`research-reports`)
- Research: Advanced (`research-advanced`)
- Hypothesis Generator (`hypothesis-gen`)
- Rival Labs (`rival-labs`)
- Rivals Projects (`rivals-catalog`)

**INTEGRATIONS** (`integrations`, 1)

- Workflows (`workflows`)

**RANDOMS** (`randoms`, 2)

- Tutorials (`tutorials`)
- Template Sharing (`template-sharing`)

**AI PROVIDERS & KEYS** (`ai-providers`, 14)

- Key Pools (`pools`)
- Key Groups (`groups`)
- Key Notes (`key-notes`)
- Rotations (`rotations`)
- Session Bindings (`session-bindings`)
- Smart Routing 🧭 (`smart-routing`)
- Routing AI (`routing`)
- Provider Dashboard (`provider-dashboard`)
- Model Explorer (`model-explorer`)
- Provider Marketplace (`provider-marketplace`)
- Key Usage Analytics (`key-usage-analytics`)
- Groq Speed ⚡ (`groq-speed`)
- NVIDIA Enterprise 🏢 (`nvidia-enterprise`)
- OpenRouter ◈ (`openrouter`)

**SYSTEM SERVICES** (`system`, 13)

- Tools (`tools`)
- Connectors (`connectors`)
- MCP Servers (`mcp`)
- Service Registry (`service-registry`)
- Topology Templates (`topology-templates`)
- Cache (`cache`)
- Webhooks (`webhooks`)
- Plugin SDK (`plugin-sdk`)
- Plugin SDK (`plugins`)
- Plugin SDK (`plugin-marketplace`)
- Bridge-Keepers (`guardians`)
- Agent Adapters (`adapters`)
- Portability (`portability`)

**SECURITY & RULES** (`security`, 11)

- Settings (`settings`)
- Policies (`policies`)
- Policy Rules Engine (`policy-editor`)
- Audit Log (`audit`)
- Config History (`history`)
- Export / Import (`export-import`)
- Time Machine (`time-machine`)
- Governance / RBAC (`governance`)
- Guardrails (`guardrails`)
- Security Scan (`security`)
- Approvals (`approvals`)

**SYSTEM MEMORY** (`memory`, 3)

- Memory Palace (`memory-palace`)
- Federated Memory (`federated-memory`)
- Memory Export/Import (`memory-export-import`)

**LAB** (`lab`, 8)

- Eval Datasets (`eval-datasets`)
- Model Routing Experiments (`routing-experiments`)
- Model Playground (`playground`)
- A/B Testing (`ab-testing`)
- Architecture Review (`arch-review`)
- Prompt & Strategy Audit (`prompt-audit`)
- Simulation Lab (`simulation`)
- Governance Stress-Test (`gov-stress-test`)

**OTHER** (`other`, 11)

- Editors (`editors`)
- Prompt Library (`prompts`)
- Prompt Versions (`prompt-versions`)
- Batch Processing (`batch`)
- Team Collaboration (`team-collaboration`)
- Community Hub (`community-hub`)
- Voice & Multimodal (`voice-input`)
- Aquarium (`aquarium`)
- Contribution Graph (`contribution-graph`)
- Tasks (`tasks`)
- Files (`files`)

> Technique panels under Debate Techniques are generated at build time
> by `node scripts/gen-technique-panels.mjs` from the quality-technique catalog.

</details>
<!-- README-MAPS:PANELS:END -->

