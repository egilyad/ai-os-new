"""Offline E1 manifest check. User-supplied attestations, not runtime verification."""
import argparse
import json


def evaluate(data):
    # Never echo arbitrary input or accept credentials.
    allowed = {"analyst", "judge", "embeddings"}
    fields = {"provider", "model", "configured", "zero_cost", "enabled"}
    if not isinstance(data, dict) or set(data) - allowed:
        raise ValueError("Invalid manifest fields")
    for item in data.values():
        if not isinstance(item, dict) or set(item) - fields:
            raise ValueError("Invalid role fields")
        for k, v in item.items():
            if k in {"configured", "zero_cost", "enabled"}:
                if type(v) is not bool:
                    raise ValueError("Expected boolean")
            elif not isinstance(v, str) or not v.strip():
                raise ValueError("Expected nonempty identifier")
    def ready(role):
        r = data.get(role, {})
        return bool(r.get("provider") and r.get("model")
                    and r.get("configured") is True and r.get("zero_cost") is True)
    a, j, e = (data.get(k, {}) for k in ("analyst", "judge", "embeddings"))
    distinct = (a.get("provider", "").lower(), a.get("model", "").lower()) != (
        j.get("provider", "").lower(), j.get("model", "").lower())
    return {
        "P1_declared": ready("analyst"),
        "P2_distinct_declared": ready("analyst") and ready("judge") and distinct,
        "P3_config_declared": ready("embeddings") and e.get("enabled") is True,
        "live_verified": False,
        "E1_accepted": False,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", help="JSON containing only non-secret role metadata")
    args = parser.parse_args()
    try:
        with open(args.manifest, encoding="utf-8") as f:
            result = evaluate(json.load(f))
    except (ValueError, OSError, TypeError):
        parser.exit(2, "Invalid or unreadable manifest; no data printed.\n")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
