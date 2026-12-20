"""Small dependency-free statistical helpers for E1 pilot reports."""
from __future__ import annotations

from math import sqrt
from typing import Iterable, Sequence


def precision_recall(
    true_positive: int,
    false_positive: int,
    false_negative: int,
) -> dict[str, float]:
    precision_denominator = true_positive + false_positive
    recall_denominator = true_positive + false_negative
    return {
        "precision": true_positive / precision_denominator if precision_denominator else 0.0,
        "recall": true_positive / recall_denominator if recall_denominator else 0.0,
    }


def wilson_interval(successes: int, trials: int, z: float = 1.96) -> tuple[float, float]:
    if trials <= 0:
        raise ValueError("trials must be greater than zero")
    if successes < 0 or successes > trials:
        raise ValueError("successes must be between zero and trials")
    proportion = successes / trials
    z2 = z * z
    denominator = 1 + z2 / trials
    center = (proportion + z2 / (2 * trials)) / denominator
    margin = z * sqrt((proportion * (1 - proportion) / trials) + (z2 / (4 * trials * trials))) / denominator
    return max(0.0, center - margin), min(1.0, center + margin)


def jaccard_similarity(left: Iterable[str], right: Iterable[str]) -> float:
    a, b = set(left), set(right)
    union = a | b
    return len(a & b) / len(union) if union else 1.0


def paired_differences(pairs: Sequence[tuple[float, float]]) -> list[float]:
    """Return left-minus-right differences for paired observations."""
    return [left - right for left, right in pairs]


def trap_confidence_guard(covered_aspects: int, known_missing_directions: int, proposed_level: str) -> bool:
    """True only when a trap corpus is not incorrectly labelled complete/high."""
    if covered_aspects < 1 or known_missing_directions < 1:
        raise ValueError("trap fixture must contain covered and missing directions")
    return proposed_level.lower() != "high"
