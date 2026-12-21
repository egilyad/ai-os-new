"""Offline confusion experiment for E1. Synthetic fixtures, not model-quality evidence."""
from __future__ import annotations

import json

from scripts.kgd_pilot.stats import trap_confidence_guard
from scripts.kgd_pilot.trap_corpora import (
    build_multi_agent_trap_corpus,
    build_vector_database_trap_corpus,
)


def evaluate(corpus: dict, proposed_level: str) -> dict:
    """Measure coverage against fixture truth, independently of confidence."""
    if proposed_level not in ("low", "medium", "high"):
        raise ValueError("unknown confidence level")
    covered = {item["id"] for item in corpus["covered_aspects"]}
    observed = {record["aspect_id"] for record in corpus["records"]}
    missing = {item["id"] for item in corpus["known_missing_directions"]}
    if not covered or not missing or observed != covered or covered & missing:
        raise ValueError("invalid trap: expected disjoint covered and missing aspects")
    accepted = trap_confidence_guard(len(covered), len(missing), proposed_level)
    return {
        "corpus_id": corpus["corpus_id"],
        "record_count": len(corpus["records"]),
        "covered_count": len(covered),
        "known_missing_count": len(missing),
        "corpus_coverage": len(observed & covered) / len(covered),
        "fixture_discovery_coverage": len(covered) / len(covered | missing),
        "proposed_level": proposed_level,
        "guard_accepts": accepted,
        "evidence": "synthetic-offline-only",
    }


def main() -> None:
    results = [
        evaluate(builder(), level)
        for builder in (build_multi_agent_trap_corpus, build_vector_database_trap_corpus)
        for level in ("high", "medium", "low")
    ]
    print(json.dumps(results, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
