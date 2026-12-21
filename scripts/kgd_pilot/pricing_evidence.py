"""Fail-closed, offline pricing-evidence assessment for the E1 pilot.

This evaluates supplied metadata only. It does not fetch catalogues, inspect
accounts, or prove what a request was billed.
"""
from __future__ import annotations

from datetime import datetime, timezone
from math import isfinite


_ALLOWED_FIELDS = {
    "provider", "model", "source", "source_revision", "retrieved_at",
    "exact_model_match", "prefix_match", "user_override",
    "input_price_per_million", "output_price_per_million",
}
_CATALOG_SOURCES = {"models.dev", "openrouter_catalog"}


def _aware_datetime(value: str) -> datetime | None:
    if not isinstance(value, str) or not value.strip():
        return None
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    if parsed.tzinfo is None or parsed.utcoffset() is None:
        return None
    return parsed.astimezone(timezone.utc)


def _valid_price(value) -> bool:
    return type(value) in (int, float) and isfinite(value) and value >= 0


def assess_pricing_evidence(record: dict, *, now: datetime | None = None,
                            max_age_days: int = 30) -> dict:
    """Return estimate quality without ever claiming zero-cost verification."""
    if not isinstance(record, dict) or set(record) - _ALLOWED_FIELDS:
        raise ValueError("Invalid pricing evidence fields")
    if type(max_age_days) is not int or max_age_days < 0:
        raise ValueError("max_age_days must be a nonnegative integer")

    reasons = []
    provider = record.get("provider")
    model = record.get("model")
    source = record.get("source")
    revision = record.get("source_revision")
    if not isinstance(provider, str) or not provider.strip():
        reasons.append("provider_unknown")
    if not isinstance(model, str) or not model.strip():
        reasons.append("model_unknown")
    if not isinstance(source, str) or source not in _CATALOG_SOURCES:
        reasons.append("source_not_approved_catalog")
    if not isinstance(revision, str) or not revision.strip():
        reasons.append("source_revision_missing")

    exact = record.get("exact_model_match")
    prefix = record.get("prefix_match")
    override = record.get("user_override")
    if type(exact) is not bool or not exact:
        reasons.append("exact_model_match_not_confirmed")
    if type(prefix) is not bool or prefix:
        reasons.append("prefix_match_not_acceptable")
    if type(override) is not bool or override:
        reasons.append("user_override_present_or_unknown")

    retrieved = _aware_datetime(record.get("retrieved_at"))
    current = now or datetime.now(timezone.utc)
    if not isinstance(current, datetime) or current.tzinfo is None or current.utcoffset() is None:
        raise ValueError("now must be timezone-aware")
    if retrieved is None:
        reasons.append("per_model_retrieval_time_missing_or_invalid")
    else:
        age_seconds = (current.astimezone(timezone.utc) - retrieved).total_seconds()
        if age_seconds < 0:
            reasons.append("retrieval_time_is_in_the_future")
        elif age_seconds > max_age_days * 86400:
            reasons.append("catalog_record_stale")

    input_price = record.get("input_price_per_million")
    output_price = record.get("output_price_per_million")
    if not _valid_price(input_price) or not _valid_price(output_price):
        reasons.append("exact_price_values_missing_or_invalid")

    usable = not reasons
    estimated_zero = bool(
        _valid_price(input_price) and _valid_price(output_price)
        and input_price == 0 and output_price == 0
    )
    return {
        "assessment": "exact_catalog_estimate" if usable else "unknown",
        "estimated_zero_price": estimated_zero,
        "zero_cost_verified": False,
        "billing_attestation_available": False,
        "reasons": reasons,
        "live_verified": False,
        "E1_accepted": False,
    }
