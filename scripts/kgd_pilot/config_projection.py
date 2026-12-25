"""Offline projection of supplied embedding config; never reads runtime or keys."""
import argparse
import json


def project(config):
    if not isinstance(config, dict):
        raise ValueError("Expected config object")
    # Read only named fields. Never serialize source values, URLs or credentials.
    def present(value):
        return isinstance(value, str) and bool(value.strip())

    enabled = config.get("enabled")
    dimensions = config.get("dimensions")
    return {
        "enabled": enabled if type(enabled) is bool else None,
        "provider_present": present(config.get("provider")),
        "model_present": present(config.get("model")),
        "dimensions_valid": type(dimensions) is int and dimensions > 0,
        "live_verified": False,
        "zero_cost_verified": False,
        "E1_accepted": False,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("config", help="JSON object with embedding config")
    args = parser.parse_args()
    try:
        with open(args.config, encoding="utf-8") as f:
            result = project(json.load(f))
    except (ValueError, OSError, TypeError):
        parser.exit(2, "Invalid or unreadable config; no data printed.\n")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
