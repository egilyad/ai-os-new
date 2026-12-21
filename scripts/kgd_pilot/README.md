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
- `tests/` — offline tests for fixtures, safe fetch, runtime preflight, redacted config projection and pricing-evidence uncertainty.

## Run offline tests

From the repository root:

```powershell
python -m compileall -q scripts/kgd_pilot
python -m unittest discover -s scripts/kgd_pilot/tests -v
```

Latest verified result: **33 tests passed** in GitHub Actions run [50850576648](https://github.com/egilyad/ai-os-new/actions/runs/50850576648) (commit `fcc92d6`). The run compiled pilot scripts and executed the full offline test directory.

No API keys, network access, model calls or paid services are used by this offline test stage. The safe-fetch tests use mocked network behavior; no live fetch smoke test is implied.

## Ground-truth source documents

1. NVIDIA cuVS, *What is a Vector Database?* — production database responsibilities, durability, failure handling, replication, sharding, scaling, compaction and operations: https://docs.nvidia.com/cuvs/getting-started/introduction/vector-database
2. DigitalOcean, *Vector Search* — embedding workflow, dimensions, chunking, metadata, distance metrics, ANN/ENN and hybrid search: https://docs.digitalocean.com/products/vector-databases/concepts/vector-search-concepts/
3. MongoDB, *Run Vector Search ANN and ENN Queries* — ANN/ENN trade-offs, recall/latency and pre-/post-filter semantics: https://www.mongodb.com/docs/vector-search/query/aggregation-stages/vector-search-stage/
4. Qdrant, *Backup Clusters* — backup scheduling, retention, restore targets, snapshots and disaster recovery: https://qdrant.tech/documentation/cloud/backups/

These sources provide a bounded reference tree, not a universal or vendor-neutral standard. Their criteria and provenance are explicit so reviewers can challenge or extend them.

## Important limitations

- The corpora are synthetic traps, not 100 independently collected publications. They validate the pilot harness and the coverage/completeness invariant only.
- Passing offline tests does not establish LLM gap precision, recall, EK closure rate or External Discovery value.
- The vector-database reference tree is a pilot ground-truth candidate. Each criterion still requires expert review before it is used as a scored gold set.
- Live experiments remain blocked until the zero-cost LLM, independent judge, real-embedding and search/fetch preflight gates in `docs/knowledge-enrichment/E1_PREFLIGHT.md` are resolved.
- The config projection and role manifest are manual-input tools only. Neither reads the running OS, verifies credentials, proves zero-cost routing or establishes provider availability.
- Do not print or commit API keys. Do not use paid fallbacks.


## Pricing evidence boundary

`pricing_evidence.py` is an offline policy fixture derived from the E1 pricing audit. It rejects generic fallbacks, prefix-only matches, user overrides, missing per-model timestamps, stale records and unapproved sources. Even a fresh exact catalogue entry is classified only as an estimate; a displayed zero price never proves zero billed cost. The helper accepts metadata only, performs no network or account inspection, and always returns `zero_cost_verified: false` and `E1_accepted: false`.
