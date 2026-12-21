# KGD + EK — E1 Pilot Preflight

**Date:** 2026-12-21  
**Branch:** `feat/component-registry-core`  
**Specification:** KGD/EK pack v1.1, `KGD_EK_EXECUTION_PLAN.md` §3 and `KGD_EK_COVERAGE_AND_COMPLETENESS.md` §9  
**Gate:** E0 accepted; E1 preparation started. No production implementation is authorized by this preflight.

## E1 Runtime Capture update

The browser-side source audit found an existing read-only UI at `src/components/RuntimeConfigInspection.tsx`. No production changes were made. Its current export exposes effective embedding configuration, saved fallback metadata and router policy metadata, but marks Analyst and Judge `NOT_VERIFIED`. The source audit found no stable public runtime API for active Analyst/Judge assignments and no documented boolean-only credential-presence API.

A strict offline sanitizer is implemented at `scripts/kgd_pilot/runtime_capture.py`. It accepts the exact existing panel JSON, rejects unknown fields and unsafe URL/secret values, and projects only allowlisted metadata. It never reads browser storage, vault/key-store values, credentials or network resources. It can optionally bind independently audited pricing metadata to the exact provider/model; a zero catalogue price is reported as `zero-unverified`, never as proof of zero billed cost. See `docs/knowledge-enrichment/E1_RUNTIME_CAPTURE.md`.

Current honest interpretation:
- P1 Analyst zero-cost route: **unknown** — no active Analyst binding or billing attestation is exposed.
- P2 independent Judge: **unknown** — no active Judge binding is exposed. The independent comparison helper blocks identical provider/model IDs and labels distinct IDs only as identifiers, not proof of independent model families.
- P3 real embeddings: **unverified** only when enabled provider/model/dimensions are present; disabled is blocked; missing configuration is unknown. No embedding request was made.
- P4 search and P5 fetch reachability: **unknown** in this snapshot.
- No gate is promoted to verified by configuration metadata alone.

The capture parser is offline and does not alter `src/`, DI, KGD or production runtime. The capture UI's own source currently reads effective embedding config and routing metadata only; it does not read credential values or call provider APIs.

## Verified common post-capture baseline

Both focused suites passed on the same commit `12975f2efb876200a5d0144b43a2271d53e27b77`:

- E1 offline suite: **48 tests passed**, run [50852626612](https://github.com/egilyad/ai-os-new/actions/runs/50852626612).
- KGD focused suite: **34 tests passed**, run [50852626857](https://github.com/egilyad/ai-os-new/actions/runs/50852626857).

The earlier pre-capture baseline was 33 E1 / 34 KGD tests on `fcc92d6`. This is a focused validation result, not a full-repository TypeScript/build claim.

## E1 scope and acceptance

E1 is an experimental gate, not a coding phase for `src/`. All pilot artifacts belong under `scripts/kgd_pilot/`; they must not become production implementation by copy/paste.

Cost constraint: use only already available free-tier or local resources. Do not make paid API calls, enable paid search, or assume an estimated USD budget is approved. If a free configuration cannot support an experiment, record the limitation and use the documented degraded/reduced pilot path.

The E1 specification requires:
- paired baseline comparison (KGD pipeline vs one-shot);
- manual quality sample of approximately 120 basic gap checks and 40 discovery checks when feasible;
- two trap corpora and a reference tree for a domain with independently sourced ground truth;
- mandatory confusion experiment proving high corpus coverage cannot by itself produce high discovery confidence;
- recorded model/provider/prompt versions, costs, randomization and reproducible outputs.

If full manual labelling is not feasible, use the documented reduced pilot with explicit degradation; the confusion experiment remains mandatory.

## Runtime gates

| Gate | Required evidence | Current status |
|---|---|---|
| P1 — zero-cost LLM | Configured free-tier/local Analyst route, exact model, no paid fallback and billing/route evidence | Unknown; runtime capture does not expose Analyst binding |
| P2 — independent Judge | Separately configured, comparable no-cost Judge route with model independence evidence | Unknown; runtime capture does not expose Judge binding |
| P3 — real embeddings | Real no-cost embedding model responds and output dimensions are verified | Unverified config only; no live embedding call |
| P4 — search | At least one no-key search adapter returns usable source URLs | Code path exists; live reachability unknown |
| P5 — fetch | Bounded public-page fetch succeeds and provenance is retained | Helper implemented/tested; live reachability unknown |
| P6 — ground truth | Reference tree with about 20 subcriteria from at least three independent sources | 21 criteria / 21 questions drafted from four sources; expert review pending |
| P7 — labelling | Feasibility decision for ~120 basic and ~40 discovery checks | Not yet decided |

Do not run live paid requests to satisfy any gate. Do not log, export or commit credentials.

## Evidence limitations

- Offline fixtures validate harness invariants, not LLM quality, EK closure rate or external discovery.
- The reference tree is a bounded candidate gold set; expert review is still required.
- Search adapter code and the bounded fetch helper do not prove live reachability.
- A provider/model default is not an active Analyst/Judge role assignment.
- A zero catalogue price does not establish zero billed cost or exclude paid fallback.
- Hash embeddings are not a substitute for real semantic embeddings.
- No E1 acceptance or E2 GO decision is implied.

## Post-hardening CI checkpoint

The runtime capture hardening baseline at `f12617aff689c76eac706233dd9f8641ad2606dc` passed the E1 offline suite (51 tests, [run 50853430436](https://github.com/egilyad/ai-os-new/actions/runs/50853430436)) and the KGD focused workflow ([run 50853430540](https://github.com/egilyad/ai-os-new/actions/runs/50853430540), completed successfully). This is focused CI evidence only, not a runtime or full-build acceptance.

Next gate: obtain a sanitized local runtime inspection export using `E1_RUNTIME_CAPTURE.md`. Do not infer Analyst/Judge bindings or billing from defaults. Until evidence is available, P1–P5 retain the limitations above and E1 remains pending; no production EK integration or E2 GO is authorized.


## Confusion experiment implementation checkpoint

A deterministic offline runner now evaluates both synthetic trap corpora at low, medium and high proposed confidence:

- Runner: `scripts/kgd_pilot/confusion_experiment.py`
- Tests: `scripts/kgd_pilot/tests/test_confusion_experiment.py`
- Reproduction: `python -m scripts.kgd_pilot.confusion_experiment`
- The fixtures deliberately show 100% coverage of supplied records while retaining six and ten known missing directions respectively. The fixture-only discovery ratio is 4/(4+6) = 40% and 6/(6+10) = 37.5%.
- The guard rejects high confidence for these trap fixtures; invalid confidence labels and inconsistent/overlapping fixture truth are rejected.
- Evidence class: synthetic/offline only. This is a harness invariant, not a real-world discovery recall estimate or an LLM quality result.

The added runner and tests are committed on this branch (latest experiment/docs checkpoint: `e6394d2`). CI for these latest commits has not yet been confirmed. Do not count the new tests as passed until a workflow run completes successfully.
