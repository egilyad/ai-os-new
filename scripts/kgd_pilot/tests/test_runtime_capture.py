import unittest
import json
import subprocess
import sys
import tempfile
from pathlib import Path
from datetime import datetime, timezone

from scripts.kgd_pilot.runtime_capture import (
    assess_judge_independence,
    sanitize_runtime_inspection,
)
from scripts.kgd_pilot.pricing_evidence import assess_pricing_evidence


def report(**overrides):
    value = {
        "schemaVersion": 1,
        "capturedAt": "2026-12-21T12:00:00.000Z",
        "runtime": {"ready": True, "phase": "ready"},
        "embeddings": {
            "source": "EFFECTIVE_IN_MEMORY_CONFIG", "enabled": True,
            "provider": "gemini", "model": "embedding-model-v1",
            "dimensions": 768, "status": "CONFIGURED",
        },
        "fallback": {
            "source": "SAVED_SETTINGS", "enabled": True,
            "chains": {"default": [{"provider": "gemini", "model": "chat-model-v1"}]},
            "modelDowngradeChains": {"chat-model-v1": ["fallback-model-v1"]},
        },
        "routing": {
            "source": "ROUTER_POLICY_SNAPSHOT", "activeProfile": "balanced",
            "weightProfiles": ["balanced"], "note": "Policy metadata only; not an execution trace.",
        },
        "roles": {
            "analyst": {"status": "NOT_VERIFIED", "reason": "No active role binding."},
            "judge": {"status": "NOT_VERIFIED", "reason": "No independent role binding."},
        },
        "safety": {
            "secretsIncluded": False, "networkRequestsMade": False,
            "providerCallsMade": False, "credentialResolutionAttempted": False,
        },
    }
    value.update(overrides)
    return value


def price_record(**overrides):
    value = {
        "provider": "gemini", "model": "embedding-model-v1",
        "source": "models.dev", "source_revision": "catalog-rev-1",
        "retrieved_at": "2026-12-21T11:00:00Z",
        "exact_model_match": True, "prefix_match": False, "user_override": False,
        "input_price_per_million": 0, "output_price_per_million": 0,
    }
    value.update(overrides)
    return value


class RuntimeCaptureTests(unittest.TestCase):
    def test_allowlist_projection_keeps_unavailable_roles_unknown(self):
        result = sanitize_runtime_inspection(report())
        self.assertEqual(result["embeddings"]["provider"], "gemini")
        self.assertEqual(result["embeddings"]["modelId"], "embedding-model-v1")
        self.assertEqual(result["embeddings"]["dimensions"], 768)
        self.assertEqual(result["analyst"]["hasCredential"], "unknown")
        self.assertIsNone(result["judge"]["provider"])
        self.assertEqual(result["gates"], {"P1": "unknown", "P2": "unknown", "P3": "unverified"})
        self.assertFalse(result["safety"]["liveVerified"])

    def test_empty_or_unready_runtime_does_not_claim_p3(self):
        source = report()
        source["runtime"] = {"ready": False, "phase": "loading"}
        source["embeddings"] = {
            "source": "UNAVAILABLE", "enabled": None, "provider": None,
            "model": None, "dimensions": None, "status": "UNAVAILABLE",
        }
        result = sanitize_runtime_inspection(source)
        self.assertFalse(result["runtimeReady"])
        self.assertEqual(result["gates"]["P3"], "unknown")

    def test_unready_runtime_cannot_claim_configured_embeddings(self):
        source = report()
        source["runtime"]["ready"] = False
        result = sanitize_runtime_inspection(source)
        self.assertEqual(result["gates"]["P3"], "unknown")

    def test_invalid_timestamp_rejected(self):
        source = report(capturedAt="not-a-timestamp")
        with self.assertRaises(ValueError):
            sanitize_runtime_inspection(source)

    def test_direct_cli_from_repository_root(self):
        root = Path(__file__).resolve().parents[3]
        with tempfile.TemporaryDirectory() as tmp:
            snapshot = Path(tmp) / "snapshot.json"
            snapshot.write_text(json.dumps(report()), encoding="utf-8")
            run = subprocess.run([sys.executable, "scripts/kgd_pilot/runtime_capture.py", str(snapshot)], cwd=root, capture_output=True, text=True)
            self.assertEqual(run.returncode, 0, run.stderr)
            self.assertEqual(json.loads(run.stdout)["gates"]["P3"], "unverified")

    def test_disabled_embeddings_are_blocked(self):
        source = report()
        source["embeddings"]["enabled"] = False
        self.assertEqual(sanitize_runtime_inspection(source)["gates"]["P3"], "blocked")

    def test_rejects_canary_secret_fields_without_echoing_them(self):
        source = report()
        source["embeddings"]["apiKey"] = "CANARY_SECRET_DO_NOT_LEAK"
        with self.assertRaises(ValueError) as caught:
            sanitize_runtime_inspection(source)
        self.assertNotIn("CANARY_SECRET_DO_NOT_LEAK", str(caught.exception))

    def test_rejects_canary_token_inside_allowlisted_identifier(self):
        source = report()
        source["embeddings"]["model"] = "sk-CANARYSECRET123456789"
        with self.assertRaises(ValueError):
            sanitize_runtime_inspection(source)

    def test_rejects_url_query_or_credentials(self):
        source = report()
        source["fallback"]["chains"]["default"][0]["provider"] = "https://x.test/?token=CANARY"
        with self.assertRaises(ValueError):
            sanitize_runtime_inspection(source)

    def test_rejects_sensitive_dynamic_map_keys(self):
        source = report()
        source["fallback"]["chains"]["apiKey"] = []
        with self.assertRaises(ValueError):
            sanitize_runtime_inspection(source)

    def test_rejects_unknown_top_level_fields(self):
        source = report()
        source["vaultDump"] = "CANARY_SECRET_DO_NOT_LEAK"
        with self.assertRaises(ValueError):
            sanitize_runtime_inspection(source)

    def test_rejects_false_safety_attestation(self):
        source = report()
        source["safety"]["credentialResolutionAttempted"] = True
        with self.assertRaises(ValueError):
            sanitize_runtime_inspection(source)

    def test_rejects_invalid_dimensions(self):
        source = report()
        source["embeddings"]["dimensions"] = True
        with self.assertRaises(ValueError):
            sanitize_runtime_inspection(source)

    def test_analyst_judge_same_route_is_blocked(self):
        route = {"provider": "Gemini", "modelId": "model-v1"}
        result = assess_judge_independence(route, dict(route))
        self.assertTrue(result["sameProviderAsAnalyst"])
        self.assertTrue(result["sameModelAsAnalyst"])
        self.assertEqual(result["assessment"], "same-route")

    def test_different_route_identifiers_do_not_prove_independence(self):
        result = assess_judge_independence(
            {"provider": "gemini", "modelId": "model-a"},
            {"provider": "openai", "modelId": "model-b"},
        )
        self.assertFalse(result["sameProviderAsAnalyst"])
        self.assertFalse(result["sameModelAsAnalyst"])
        self.assertEqual(result["assessment"], "distinct-identifiers-only")

    def test_zero_catalogue_price_maps_to_zero_unverified(self):
        checked = assess_pricing_evidence(
            price_record(),
            now=datetime(2026, 12, 21, 12, 0, tzinfo=timezone.utc),
        )
        self.assertTrue(checked["estimated_zero_price"])
        self.assertFalse(checked["zero_cost_verified"])
        self.assertEqual(checked["assessment"], "exact_catalog_estimate")

    def test_price_evidence_is_bound_to_exact_provider_and_model(self):
        result = sanitize_runtime_inspection(
            report(), {"embeddings": price_record(model="different-model")}
        )
        self.assertEqual(result["embeddings"]["pricingStatus"], "unknown")

    def test_zero_catalogue_price_never_marks_gate_verified(self):
        result = sanitize_runtime_inspection(
            report(), {"embeddings": price_record()}
        )
        self.assertEqual(result["embeddings"]["pricingStatus"], "zero-unverified")
        self.assertEqual(result["gates"]["P3"], "unverified")
        self.assertFalse(result["safety"]["E1Accepted"])


if __name__ == "__main__":
    unittest.main()
