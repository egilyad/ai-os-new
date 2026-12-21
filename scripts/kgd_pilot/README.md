# KGD/EK E1 Pilot — offline fixture stage

This directory is reserved for the E1 experiment. It is intentionally outside `src/`: pilot scripts validate hypotheses and are not production code.

## Current contents

- `trap_corpora.py` — deterministic synthetic traps: 100 records across four well-covered multi-agent aspects, plus a six-aspect vector-database corpus with ten intentionally omitted directions.
- `reference_trees.py` — a 21-criterion vector-database reference tree and 21 control questions, grounded in four separate vendor documentation sources; every criterion records exact source IDs and line ranges.
- `labeling_template.csv` — schema for manual real/phantom/presentation-only and discovery-direction labels. The single example row is illustrative and must not be counted.
- `stats.py` — dependency-free precision/recall, Wilson interval, paired difference, Jaccard and trap-guard helpers.
- `safe_fetch.py` — pilot-only public HTTPS text fetch with DNS/IP validation, pinned connection, manual redirect validation, size/time limits and no script execution.
- `runtime_preflight.py` — validates a manually supplied non-secret role manifest; declarations only, never live verification.
- `pricing_evidence.py` — classifies manually supplied pricing metadata as an exact catalogue estimate or unknown; it never verifies actual billing or zero cost.
- `config_projection.py` — emits a redacted summary from a manually supplied embedding-config object; it does not access runtime settings.
- `runtime_capture.py` — strict offline sanitizer for the existing browser RuntimeConfigInspection JSON; does not access browser storage or credentials.
- `tests/` — offline tests for fixtures, safe fetch, runtime preflight, redacted config projection, pricing uncertainty and runtime-capture secret rejection.

## Run offline tests

From the repository root:

```powershell
python -m compileall -q scripts/kgd_pilot
python -m unittest discover -s scripts/kgd_pilot/tests -v
```

Post-capture common baseline: **48 E1 tests passed** in run [50852626612](https://github.com/egilyad/ai-os-new/actions/runs/50852626612) and **34 KGD focused tests passed** in run [50852626857](https://github.com/egilyad/ai-os-new/actions/runs/50852626857), both on commit `12975f2efb876200a5d0144b43a2271d53e27b77`. The older pre-capture baseline was 33 E1 / 34 KGD tests on `fcc92d6`.

No API keys, network access, model calls or paid services are used by the offline test stage. Safe-fetch tests use mocked network behavior; no live fetch smoke test is implied.

## E1 confusion experiment

Run the deterministic synthetic confusion experiment from the repository root:

```powershell
python -m scripts.kgd_pilot.confusion_experiment
```

It evaluates both trap corpora at low/medium/high proposed confidence. The fixture intentionally has 100% coverage of the supplied corpus while retaining known missing directions (6/10 for the two fixtures). The reported fixture discovery ratio is covered aspects divided by covered plus known-missing aspects; it is a property of the synthetic fixture, not a measured real-world discovery score. High confidence must be rejected by the trap guard. These checks do not invoke an LLM and do not demonstrate real research quality.

## E1 Runtime Capture

See [E1_RUNTIME_CAPTURE.md](../../docs/knowledge-enrichment/E1_RUNTIME_CAPTURE.md). The existing app-side inspection exposes effective embedding configuration and routing/fallback metadata, but explicitly leaves Analyst/Judge unverified. The parser preserves unknown state. It does not infer role assignments from defaults or read a key to test credential presence.

## Ground-truth source documents

1. NVIDIA cuVS, *What is a Vector Database?*: https://docs.nvidia.com/cuvs/getting-started/introduction/vector-database
2. DigitalOcean, *Vector Search*: https://docs.digitalocean.com/products/vector-databases/concepts/vector-search-concepts/
3. MongoDB, *Run Vector Search ANN and ENN Queries*: https://www.mongodb.com/docs/vector-search/query/aggregation-stages/vector-search-stage/
4. Qdrant, *Backup Clusters*: https://qdrant.tech/documentation/cloud/backups/

These sources provide a bounded reference tree, not a universal standard. Their criteria and provenance are explicit so reviewers can challenge or extend them.

## Important limitations

- The corpora are synthetic traps, not 100 independently collected publications.
- Offline tests validate harness invariants, not LLM gap precision, recall, EK closure rate or External Discovery value.
- The reference tree is a bounded candidate gold set; expert review is still required.
- Live experiments remain blocked until zero-cost LLM, independent judge, real-embedding and search/fetch preflight gates are resolved.
- Config projection, role manifest and runtime capture do not verify credentials, zero-cost routing or provider availability.
- Do not print or commit API keys. Do not use paid fallbacks.

## Pricing evidence boundary

`pricing_evidence.py` rejects generic fallbacks, prefix-only matches, user overrides, missing per-model timestamps, stale records and unapproved sources. Even a fresh exact catalogue entry is only an estimate; a displayed zero price never proves zero billed cost. The helper performs no network or account inspection and always returns `zero_cost_verified: false` and `E1_accepted: false`.
