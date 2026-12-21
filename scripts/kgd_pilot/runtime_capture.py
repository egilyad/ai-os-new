"""Sanitize the existing browser RuntimeConfigInspection JSON for EK E1.

This is an offline parser. It never opens a browser, reads storage, resolves
credentials, calls providers, or performs network I/O.
"""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path
from typing import Any

from scripts.kgd_pilot.pricing_evidence import assess_pricing_evidence


_PRICING_FIELDS = {
    "provider", "model", "source", "source_revision", "retrieved_at",
    "exact_model_match", "prefix_match", "user_override",
    "input_price_per_million", "output_price_per_million",
}
_PRICE_KEYS = {"analyst", "judge", "embeddings"}
_SECRET_KEY = re.compile(
    r"(api.?key|secret|token|password|credential|authorization|cookie|header|vault)",
    re.IGNORECASE,
)
_SECRET_VALUE = re.compile(
    r"(?:bearer\\s+|sk-[A-Za-z0-9_-]{12,}|AIza[A-Za-z0-9_-]{20,}|"
    r"-----BEGIN [A-Z ]*PRIVATE KEY-----)",
    re.IGNORECASE,
)
_URL = re.compile(r"(?:https?://|wss?://|\\?|#)", re.IGNORECASE)
_IDENTIFIER = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:/@+-]{0,159}$")

_REPORT_KEYS = {
    "schemaVersion", "capturedAt", "runtime", "embeddings", "fallback",
    "routing", "roles", "safety",
}


def _keys(value: Any, allowed: set[str], label: str) -> dict:
    if not isinstance(value, dict) or set(value) - allowed:
        raise ValueError(f"Invalid {label} object or fields")
    return value


def _identifier(value: Any, *, optional: bool = True) -> str | None:
    if value is None and optional:
        return None
    if not isinstance(value, str) or not _IDENTIFIER.fullmatch(value):
        raise ValueError("Invalid identifier")
    if _SECRET_VALUE.search(value) or _URL.search(value):
        raise ValueError("Sensitive value or URL is not permitted")
    return value


def _bool_or_unknown(value: Any) -> bool | str:
    if type(value) is bool:
        return value
    if value == "unknown":
        return "unknown"
    raise ValueError("Expected boolean or unknown")


def _pricing_status(record: Any, provider: str | None, model: str | None) -> str:
    if record is None:
        return "unknown"
    evidence = _keys(record, _PRICING_FIELDS, "pricing evidence")
    if evidence.get("provider") != provider or evidence.get("model") != model:
        return "unknown"
    try:
        result = assess_pricing_evidence(evidence)
    except (TypeError, ValueError):
        return "unknown"
    reasons = result["reasons"]
    if "catalog_record_stale" in reasons or "retrieval_time_is_in_the_future" in reasons:
        return "stale"
    if "prefix_match_not_acceptable" in reasons:
        return "prefix-rejected"
    if result["assessment"] != "exact_catalog_estimate":
        return "unknown"
    if result["estimated_zero_price"]:
        return "zero-unverified"
    return "exact"


def _status_p1(analyst: dict) -> str:
    if not analyst["provider"] or not analyst["modelId"]:
        return "unknown"
    if analyst["pricingStatus"] in {"stale", "prefix-rejected", "exact", "zero-unverified"}:
        return "blocked"
    return "unverified"


def _status_p2(analyst: dict, judge: dict, independence: dict) -> str:
    if not all((analyst["provider"], analyst["modelId"], judge["provider"], judge["modelId"])):
        return "unknown"
    if independence["sameProviderAsAnalyst"] or independence["sameModelAsAnalyst"]:
        return "blocked"
    return "unverified"


def _status_p3(embeddings: dict) -> str:
    if embeddings["enabled"] is False:
        return "blocked"
    if not embeddings["provider"] or not embeddings["modelId"] or not embeddings["dimensions"]:
        return "unknown"
    return "unverified"


def sanitize_runtime_inspection(
    report: dict, pricing_evidence: dict | None = None
) -> dict:
    """Project only safe fields from RuntimeConfigInspection's JSON report."""
    _keys(report, _REPORT_KEYS, "runtime inspection")
    if report.get("schemaVersion") != 1:
        raise ValueError("Unsupported runtime inspection schema")

    runtime = _keys(report.get("runtime"), {"ready", "phase"}, "runtime")
    if type(runtime.get("ready")) is not bool:
        raise ValueError("Invalid runtime readiness")
    _identifier(runtime.get("phase"), optional=False)
    captured_at = report.get("capturedAt")
    if not isinstance(captured_at, str) or len(captured_at) > 64 or _SECRET_VALUE.search(captured_at):
        raise ValueError("Invalid capture timestamp")

    emb = _keys(
        report.get("embeddings"),
        {"source", "enabled", "provider", "model", "dimensions", "status"},
        "embeddings",
    )
    enabled = emb.get("enabled")
    if enabled is not None and type(enabled) is not bool:
        raise ValueError("Invalid embeddings enabled flag")
    provider = _identifier(emb.get("provider"))
    model = _identifier(emb.get("model"))
    dimensions = emb.get("dimensions")
    if dimensions is not None and (type(dimensions) is not int or dimensions <= 0):
        raise ValueError("Invalid embedding dimensions")

    fallback = _keys(
        report.get("fallback"),
        {"source", "enabled", "chains", "modelDowngradeChains"},
        "fallback",
    )
    if fallback.get("enabled") is not None and type(fallback.get("enabled")) is not bool:
        raise ValueError("Invalid fallback flag")
    chains = fallback.get("chains")
    if not isinstance(chains, dict):
        raise ValueError("Invalid fallback chains")
    for chain in chains.values():
        if not isinstance(chain, list):
            raise ValueError("Invalid fallback chain")
        for item in chain:
            entry = _keys(item, {"provider", "model"}, "fallback entry")
            _identifier(entry.get("provider"), optional=False)
            _identifier(entry.get("model"))
    downgrade = fallback.get("modelDowngradeChains")
    if not isinstance(downgrade, dict):
        raise ValueError("Invalid model downgrade chains")
    for model_id, chain in downgrade.items():
        _identifier(model_id, optional=False)
        if not isinstance(chain, list):
            raise ValueError("Invalid model downgrade chain")
        for item in chain:
            _identifier(item, optional=False)

    routing = _keys(
        report.get("routing"),
        {"source", "activeProfile", "weightProfiles", "note"},
        "routing",
    )
    _identifier(routing.get("activeProfile"))
    if not isinstance(routing.get("weightProfiles"), list):
        raise ValueError("Invalid routing profiles")
    for profile in routing["weightProfiles"]:
        _identifier(profile, optional=False)
    _identifier(routing.get("note"), optional=False)

    roles = _keys(report.get("roles"), {"analyst", "judge"}, "roles")
    for role in ("analyst", "judge"):
        item = _keys(roles.get(role), {"status", "reason"}, role)
        _identifier(item.get("status"), optional=False)
        _identifier(item.get("reason"), optional=False)

    safety = _keys(
        report.get("safety"),
        {"secretsIncluded", "networkRequestsMade", "providerCallsMade", "credentialResolutionAttempted"},
        "safety",
    )
    if safety != {
        "secretsIncluded": False,
        "networkRequestsMade": False,
        "providerCallsMade": False,
        "credentialResolutionAttempted": False,
    }:
        raise ValueError("Runtime inspection safety assertions are not satisfied")

    prices = _keys(pricing_evidence or {}, _PRICE_KEYS, "pricing evidence map")
    if prices:
        raise ValueError("Pricing evidence must be keyed by role")
    # Role assignments are deliberately unknown: the current app inspection
    # does not expose an Analyst/Judge model binding.
    analyst = {
        "provider": None, "modelId": None, "configSource": "unknown",
        "endpointCategory": "unknown", "hasCredential": "unknown",
        "pricingStatus": "unknown",
    }
    judge = dict(analyst)
    embeddings = {
        "backend": "external_api" if enabled is True else "unknown",
        "enabled": enabled,
        "provider": provider,
        "modelId": model,
        "dimensions": dimensions,
        "endpointCategory": "unknown",
        "hasCredential": "unknown",
        "pricingStatus": "unknown",
    }
    independence = {
        "sameProviderAsAnalyst": None,
        "sameModelAsAnalyst": None,
        "assessment": "unknown",
    }
    return {
        "schemaVersion": 1,
        "capturedAt": captured_at,
        "source": "existing_RuntimeConfigInspection",
        "runtimeReady": runtime["ready"],
        "analyst": analyst,
        "judge": judge,
        "judgeIndependence": independence,
        "embeddings": embeddings,
        "searchAvailability": "unknown",
        "fetchAvailability": "unknown",
        "gates": {
            "P1": _status_p1(analyst),
            "P2": _status_p2(analyst, judge, independence),
            "P3": _status_p3(embeddings),
        },
        "safety": {
            "secretsIncluded": False,
            "credentialValuesRead": False,
            "networkRequestsMade": False,
            "providerCallsMade": False,
            "liveVerified": False,
            "E1Accepted": False,
        },
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("report", help="JSON copied from RuntimeConfigInspection")
    args = parser.parse_args()
    try:
        report = json.loads(Path(args.report).read_text(encoding="utf-8"))
        result = sanitize_runtime_inspection(report)
    except (OSError, json.JSONDecodeError, TypeError, ValueError):
        parser.exit(2, "Invalid or unsafe runtime report; no data printed.\n")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
