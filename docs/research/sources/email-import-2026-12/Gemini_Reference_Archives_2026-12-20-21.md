# Gemini reference archives — 20–21 December 2026

**Origin:** self-sent Gmail messages with attachments `gemini-components.zip` and `gemini-research-md.zip`.  
**Handling:** indexed as source material; no files were copied into runtime source directories and no code was integrated.

## 1. Gemini Components package

The ZIP contains 39 files across eight component folders plus a README. The package README describes it as a reference implementation bundle prepared for the historical `feat/component-registry-core` / PR #57 context.

| Component | Contents described in package |
|---|---|
| Stochastic Exclusion Search | accepted-history loop, dataset port, retry policy |
| Role Stochastic Search | experiment reader, worker lease/fencing, budget tracking |
| Concept Blending | six-phase LLM pipeline, session storage, candidate comparison, export |
| Knowledge Gap Discovery | corpus/coverage/gap contracts and detection |
| Enriched Knowledge | enrichment jobs, trust dossier, provenance, syndication clustering |
| Topic Research System | question grid, wave/DAG planning, coverage matrix |
| Agent Presence System | appearance store and identity metadata |
| AI Graph Builder | source merger and rich citation locations |

The archive includes TypeScript modules, contracts, tests and per-component integration guides. These are **reference artifacts**, not proof that the code was merged or that its tests pass on the current `main`. The original ZIP remains the source attachment; the complete related specifications and research reports are separately preserved in this import folder.

## 2. Gemini research Markdown archive

The ZIP contains ten documents. Five are relevant to SuperAgents OS and are catalogued here:

- `02_GitHub_obschaya_pamyat_Android.md` — GitHub as shared memory for Android AI apps.
- `03_Razgovor_s_II_v_graf.md` — converting AI conversations into a graph.
- `04_Vstroennyj_brauzer_dlya_II.md` — embedded browser concepts for AI applications.
- `05_ChatGPT_GitHub_vs_Codex.md` — comparison of ChatGPT + GitHub integration and Codex.
- `01_Muse_Agent_i_Facebook.md` — Muse agent notes; only the agent/runtime-relevant portions belong in the OS research stream.

The remaining five documents are YouTube / promotion / See Guru materials and are deliberately excluded from the SuperAgents OS Hub scope.

## 3. Import policy

- Keep the package as a reference archive; do not copy its code into `src/` automatically.
- Before adopting any component, compare it with current `main`, the component registry, existing tests and current status records.
- Treat model names, versions, feature claims and branch/commit references in the December 2026 packages as historical claims requiring primary-source verification.
- Do not create duplicate Inbox cards for the same component: the cognitive-specs intake card links the canonical research/specification files.
