import unittest

from scripts.kgd_pilot.runtime_capture import sanitize_runtime_inspection


def report(**overrides):
    value = {
        "schemaVersion": 1,
        "capturedAt": "2026-12-21T12:00:00.000Z",
        "runtime": {"ready": True, "phase": "ready"},
        "embeddings": {
            "source": "EFFECTIVE_IN_MEMORY_CONFIG",
            "enabled": True,
            "provider": "gemini",
            "model": "embedding-model-v1",
            "dimensions": 768,
            "status": "CONFIGURED",
        },
        "fallback": {
            "source": "SAVED_SETTINGS",
            "enabled": True,
            "chains": {"default": [{"provider": "gemini", "model": "chat-model-v1"}]},
            "modelDowngradeChains": {"chat-model-v1": ["fallback-model-v1"]},
        },
        "routing": {
            "source": "ROUTER_POLICY_SNAPSHOT",
            "activeProfile": "balanced",
            "weightProfiles": ["balanced"],
            "note": "Policy metadata only; not an execution trace.",
        },
        "roles": {
            "analyst": {"status": "NOT_VERIFIED", "reason": "No active role binding."},
            "judge": {"status": "NOT_VERIFIED", "reason": "No independent role binding."},
        },
        "safety": {
            "secretsIncluded": False,
            "networkRequestsMade": False,
            "providerCallsMade": False,
            "credentialResolutionAttempted": False,
        },
    }
    value.update(overrides)
    return value


class RuntimeCaptureTests(unittest.TestCase):
    def test_projects_only_known_fields_and_keeps_role_assignments_unknown(self):
        result = sanitize_runtime_inspection(report())
        self.assertEqual(result["embeddings"]["provider"], "gemini")
        self.assertEqual(result["embeddings"]["modelId"], "embedding-model-v1")
        self.assertEqual(result["embeddings"]["dimensions"], 768)
        self.assertEqual(result["analyst"]["hasCredential"], "unknown")
        self.assertEqual(result["judge"]["provider"], None)
        self.assertEqual(result["gates"], {"P1": "unknown", "P2": "unknown", "P3": "unverified"})
        self.assertFalse(result["safety"]["liveVerified"])

    def test_empty_or_unready_report_does_not_claim_p3(self):
        source = report()
        source["runtime"] = {"ready": False, "phase": "loading"}
        source["embeddings"] = {
            "source": "UNAVAILABLE", "enabled": None, "provider": None,
            "model": None, "dimensions": None, "status": "UNAVAILABLE",
        }
        result = sanitize_runtime_inspection(source)
        self.assertFalse(result["runtimeReady"])
        self.assertEqual(result["gates"]["P3"], "unknown")

    def test_disabled_embeddings_are_blocked(self):
        source = report()
        source["embeddings"]["enabled"] = False
        result = sanitize_runtime_inspection(source)
        self.assertEqual(result["gates"]["P3"], "blocked")

    def test_rejects_unknown_canary_secret_fields_without_echoing_them(self):
        source = report()
        source["embeddings"]["apiKey"] = "CANARY_SECRET_DO_NOT_LEAK"
        with self.assertRaisesRegex(ValueError, "Invalid embeddings"):
            sanitize_runtime_inspection(source)

    def test_rejects_secret_canary_inside_allowlisted_identifier(self):
        source = report()
        source["embeddings"]["model"] = "sk-CANARYSECRET123456789"
        with self.assertRaises(ValueError):
            sanitize_runtime_inspection(source)

    def test_rejects_url_query_or_credentials(self):
        source = report()
        source["fallback"]["chains"]["default"][0]["provider"] = "https://x.test/?token=CANARY"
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

    def test_rejects_malformed_dimensions(self):
        source = report()
        source["embeddings"]["dimensions"] = True
        with self.assertRaises(ValueError):
            sanitize_runtime_inspection(source)

    def test_same_analyst_judge_route_is_never_independent(self):
        # Current source inspection exposes no role mapping; the parser must
        # not infer one from defaults, fallback chains or routing profiles.
        result = sanitize_runtime_inspection(report())
        self.assertIsNone(result["judgeIndependence"]["sameProviderAsAnalyst"])
        self.assertEqual(result["gates"]["P2"], "unknown")

    def test_catalogue_zero_price_is_never_zero_cost_verification(self):
        # Runtime capture never imports prices from provider config. A zero
        # catalogue price is still only an estimate in pricing_evidence.py.
        from scripts.kgd_pilot.pricing_evidence import assess_pricing_evidence
        from datetime import datetime, timezone
        evidence = {
            "provider": "gemini", "model": "embedding-model-v1",
            "source": "models.dev", "source_revision": "fixture",
            "retrieved_at": "2026-12-21T11:00:00Z",
            "exact_model_match": True, "prefix_match": False,
            "user_override": False, "input_price_per_million": 0,
            "output_price_per_million": 0,
        }
        result = assess_pricing_evidence(
            evidence, now=datetime(2026, 12, 21, 12, 0, tzinfo=timezone.utc)
        )
        self.assertTrue(result["estimated_zero_price"])
        self.assertFalse(result["zero_cost_verified"])


if __name__ == "__main__":
    unittest.main()
