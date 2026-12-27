# Self-Evolving Agent Projects — first-pass source verification

**Date:** 2026-12-27  
**Origin:** selected research leads from the Meta AI WhatsApp export, already captured in Knowledge Inbox.  
**Method:** GitHub repository metadata and upstream README inspection. This is not a source-code audit or benchmark reproduction.

## Evidence labels

- **[R]** GitHub repository metadata observed 2026-12-27.
- **[D]** README or linked paper description.
- **[I]** preliminary assessment for SuperAgents OS.

## Executive summary

The four items represent different maturity and risk levels:

- **ACE** is the closest fit for controlled improvement of agent context/playbooks through Generator → Reflector → Curator and incremental updates.
- **Reflexion** is a useful research pattern for verbal feedback and episodic reflection, but its public repository is an older research implementation with explicit API-key setup.
- **Voyager** is a clear skill-library research reference, but the repository's last push is 2024-04-03 and it is built around Minecraft, Python and GPT-4.
- **Darwin Gödel Machine (DGM)** is a research system for empirical self-modification of code, with Docker/Python/API-key requirements and a much higher operational risk than the context/skill improvements appropriate for OS.

The SuperAgents OS direction remains: improve knowledge, memory, prompts and skills under evaluation and approval; do not let agents autonomously mutate production source code.

## Project checks

### ACE — Agentic Context Engineering

- **[R]** `ace-agent/ace`; Apache-2.0; default branch `main`; not archived; last push observed 2026-08-24.
- **[D]** README and linked paper describe evolving contexts as playbooks. The architecture has three roles: Generator proposes context updates, Reflector analyses execution feedback, and Curator consolidates incremental deltas. The stated aim is to preserve detailed knowledge while refining it over time.
- **[I]** Highest near-term relevance. Map Generator/Reflector/Curator to the existing task → evidence → review → accepted knowledge flow. Keep proposed deltas separate from canonical instructions; require evidence, diff preview, tests/evaluation and explicit promotion. Do not adopt paper benchmark claims without reproducing them.
- **Sources:** https://github.com/ace-agent/ace · https://arxiv.org/abs/2510.04618

### Reflexion — Language Agents with Verbal Reinforcement Learning

- **[R]** `noahshinn/reflexion`; MIT; default branch `main`; not archived; last push observed 2025-01-14.
- **[D]** README identifies it as the NeurIPS 2023 research code and links the original paper. The visible reasoning experiment setup uses notebooks, Python dependencies and an `OPENAI_API_KEY`; the repository includes reasoning/task demonstrations.
- **[I]** Treat as a research pattern rather than a ready-to-integrate service. The transferable idea is to store a concise, attributable lesson after a failed or incomplete attempt and expose it to a later attempt. The lesson must be tied to execution evidence and must not be accepted merely because the model generated it.
- **Sources:** https://github.com/noahshinn/reflexion · https://arxiv.org/abs/2303.11366

### Voyager — Open-Ended Embodied Agent

- **[R]** `MineDojo/Voyager`; MIT; default branch `main`; not archived; last push observed 2024-04-03.
- **[D]** README describes a Minecraft agent with an automatic curriculum, an ever-growing executable skill library, and iterative prompting using environment feedback, execution errors and self-verification. The published setup requires Python 3.9+, Node.js 16.13+ and GPT-4 API access.
- **[I]** The portable idea is a composable, searchable skill library with execution-based validation and re-use. Do not treat the Minecraft benchmark or environment-specific code as directly applicable to desktop agents. The repository is comparatively stale; inspect dependencies and reproducibility before further investment.
- **Sources:** https://github.com/MineDojo/Voyager · https://arxiv.org/abs/2305.16291

### Darwin Gödel Machine

- **[R]** `jennyzzt/dgm`; Apache-2.0; default branch `main`; not archived; last push observed 2025-08-13.
- **[D]** README describes a system that iteratively modifies its own code and empirically validates changes with coding benchmarks. Setup instructions require Python environment, Docker and external model API credentials.
- **[I]** Research-only reference for search over candidate modifications and empirical evaluation. It is not a suitable autonomous production mechanism for SuperAgents OS. Any experiment must be isolated, reproducible, resource-limited and unable to write to the production repository. The OS should first evolve assets (memory, playbooks, skills and policies), not its own runtime code.
- **Sources:** https://github.com/jennyzzt/dgm · https://arxiv.org/abs/2505.22954

## Mapping to existing SuperAgents OS surfaces

| Research mechanism | Existing OS surface to inspect | Safe candidate workflow |
|---|---|---|
| Generator proposes a context delta (ACE) | Work Queue, Knowledge Inbox, Knowledge Vault | Create a proposal linked to task and source; never overwrite canonical content |
| Reflector derives a lesson from feedback (ACE/Reflexion) | Agent Reports, Agent Review, evidence links | Generate lesson with source trace and confidence; keep unverified |
| Curator merges and deduplicates deltas (ACE) | Knowledge Vault relations and document status | Preview diff, preserve history, require explicit acceptance |
| Executable skill library (Voyager) | Agent Registry, skill catalog, task acceptance criteria | Versioned skill with tests, provenance, compatibility and rollback |
| Empirical code mutation (DGM) | CI, isolated test environment, review gate | Research-only sandbox; no direct production write permission |

## Decisions

1. No dependency or service is being added to SuperAgents OS.
2. ACE deserves the next deep source-code audit because its context-curation loop maps directly to the existing Dev Hub workflow.
3. Voyager is retained as a skill-library reference, with its age and environment-specific setup visible.
4. Reflexion is retained as a learning-loop reference, not a production dependency.
5. DGM remains research-only. Autonomous production code mutation is explicitly out of scope.
6. Existing CrossMem and Self-Evolving Ecosystems reports remain complementary sources; this note does not replace their source-level findings.

## Next pass

Deep-audit ACE's data structures, delta merge behavior, evaluation hooks and dependency footprint. Then design a small OS-native experiment using existing Inbox → Review → Vault flow, without new backend services.
