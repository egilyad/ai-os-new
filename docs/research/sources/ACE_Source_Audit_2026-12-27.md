# ACE — source-level audit for SuperAgents OS

**Date:** 2026-12-27  
**Repository:** https://github.com/ace-agent/ace  
**Inspected branch:** `main`  
**Method:** GitHub repository tree and selected source files (`ace/core/generator.py`, `reflector.py`, `curator.py`, `ace.py`, `ace_batch.py`, `playbook_utils.py`, `bulletpoint_analyzer.py`, prompts and `pyproject.toml`). No code was executed; no benchmark was reproduced.

## Executive result

ACE is a useful reference for a feedback-driven context/playbook loop, but the public implementation is narrower than the high-level description can suggest.

**Confirmed implementation:**
1. Generator answers using the current playbook and previous reflection.
2. Reflector tags referenced playbook bullets as helpful, harmful or neutral using a reasoning trace, predicted answer and environment feedback; it can optionally receive ground truth.
3. Curator proposes operations against the current playbook.
4. The current production path applies **ADD operations only**. UPDATE, MERGE and DELETE are explicitly marked TODO in `playbook_utils.py`; the prompt and batch aggregation prompt also constrain the Curator to ADD.
5. An optional bullet-point analyzer can group similar entries and ask an LLM to merge them; it depends on sentence-transformers and FAISS and is not the same as a complete versioned playbook merge system.

**Fit:** borrow the staged feedback-and-proposal pattern, not the Python runtime or its playbook implementation. Map it to existing SuperAgents OS task evidence, Agent Reports, Agent Review and Knowledge Vault. Do not allow an agent to silently mutate canonical instructions.

## Source findings

### 1. Generator

File: `ace/core/generator.py`

- Receives a question, playbook text, optional context and previous reflection.
- Calls a configured LLM provider through `timed_llm_call`.
- Can extract playbook bullet IDs from JSON or a regular-expression format.
- It does not itself validate the truth of a generated answer; correctness is assessed by the surrounding environment/evaluation path.

### 2. Reflector

File: `ace/core/reflector.py`

- Receives question, reasoning trace, predicted answer, optional ground truth, environment feedback and bullets used.
- Has separate prompt paths with and without ground truth.
- Parses bullet tags from JSON or attempts a fallback extraction from text.
- The intended tags are helpful, harmful and neutral; the code extracts returned tags but does not independently prove that the LLM's attribution is correct.

**OS implication:** keep feedback source explicit. A model-generated reflection is a proposal, not evidence. Store the actual test result, tool output or evaluator result separately from the reflection. For production use, never leak hidden evaluation answers into the agent's learning context.

### 3. Curator and mutation limits

Files: `ace/core/curator.py`, `ace/prompts/curator.py`, `playbook_utils.py`

- Curator receives current playbook, recent reflection, question context, training step, token budget and playbook statistics.
- Its prompt asks for valid JSON operations and describes ADD as the available operation.
- `apply_curator_operations` implements ADD: it generates a stable section-prefixed bullet ID and inserts a new line in the relevant section (or OTHERS fallback).
- The function's own TODO list identifies UPDATE, MERGE, CREATE_META and DELETE as future work; they are not implemented by this operation applier.
- The Curator records a reason for each operation in logs and attempts to log a diff before applying it.
- Empty or invalid Curator responses are skipped rather than applied.

This is a material limitation: the README's high-level notion of evolving and refining context should not be interpreted as a fully implemented arbitrary edit/merge/delete engine.

### 4. Optional bullet-point analyzer

File: `ace/core/bulletpoint_analyzer.py`

- Optional component uses Sentence Transformers embeddings and FAISS for similarity grouping.
- It can ask an LLM to merge a group of similar bullets.
- It is not enabled by default in the orchestrator.
- The implementation is a separate optional path, with additional model and native-library dependencies.

### 5. Batched mode

File: `ace/ace_batch.py`

- Runs Generator/Reflector work across mini-batches.
- Multiple curator proposals can be produced from the same playbook snapshot and aggregated by a reducer.
- The aggregation prompt explicitly says only ADD is supported and directs the reducer to deduplicate overlapping proposals.
- This is a useful concurrency pattern, but it still does not supply a durable conflict-resolution or multi-version canonical store by itself.

### 6. Dependencies and runtime

File: `pyproject.toml`

- Python `>=3.10`.
- Declared dependencies include `faiss-cpu`, `openai`, `together`, `sambanova`, `python-dotenv`, `scikit-learn`, `sentence-transformers` and `tiktoken`.
- The design is provider/API-client oriented and is not a local-first TypeScript/browser component.
- Even though FAISS is CPU-based, Sentence Transformers and native packages increase installation size and compatibility surface. This is a poor fit as a direct dependency for the weak Windows desktop target.

## Mapping to SuperAgents OS

| ACE mechanism | Existing OS equivalent | Safe adaptation |
|---|---|---|
| Generator | Assigned agent / Work Queue task | Provide approved context snapshot and explicit source links |
| Reflector | Agent Report + task evidence | Create a separate reflection proposal; keep raw evidence immutable |
| Bullet tags | Agent Review criterion results | Use criterion-level pass/fail/blocked, not free-form confidence alone |
| Curator ADD proposal | Knowledge Inbox / Vault draft | Add a proposed delta linked to task, source and existing document |
| Batch reducer | Inbox duplicate checks + review queue | Deduplicate proposals before human acceptance; preserve all provenance |
| Playbook versions | Vault history / document status sidecar | Store immutable revisions and explicit supersedes/derived-from links |

## Recommended OS-native loop

1. A task completes and produces immutable evidence (test output, result URL, report or source document).
2. A Reflector-like step proposes a lesson and identifies the exact evidence supporting it.
3. A Curator-like step proposes a small ADD/UPDATE/MERGE/DEPRECATE delta against a specific Vault document revision. These operation types are a **future OS contract**, not ACE capabilities.
4. The proposal enters Knowledge Inbox with lifecycle `analyzing` and references the originating task and evidence.
5. Agent Review evaluates acceptance criteria; accepted proposals are merged into a new Vault revision, preserving the previous revision and status history.
6. Evaluation checks whether the change improves later task outcomes; rollback remains possible.

No agent should be allowed to publish directly into canonical Vault content or modify source code through this learning loop.

## Decision

- **Adopt conceptually:** evidence-linked reflection, small proposed context deltas, explicit curation and batch deduplication.
- **Do not adopt directly:** ACE's Python runtime, provider stack, FAISS/Sentence Transformers dependency set, or its plain-text playbook as the OS canonical store.
- **Do not claim:** that ACE currently implements general UPDATE/MERGE/DELETE playbook operations.
- **Next step:** design a minimal OS-native proposal contract using existing Inbox, Work Queue, Agent Reports and Agent Review. No new service or backend is required for the first experiment.

## Related research

- `Self_Evolving_Projects_First_Pass_2026-12-27.md`
- `Self_Evolving_Multi_Agent_Ecosystems_Research.md`
- `Report_CrossMem_Memory_RU.md`
