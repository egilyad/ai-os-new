import unittest
from datetime import datetime, timezone, timedelta

from scripts.kgd_pilot.pricing_evidence import assess_pricing_evidence


NOW = datetime(2026, 12, 21, 12, 0, tzinfo=timezone.utc)


def record(**overrides):
    value = {
        "provider": "example-provider",
        "model": "exact-model-v1",
        "source": "models.dev",
        "source_revision": "catalog-sha-123",
        "retrieved_at": "2026-12-20T12:00:00Z",
        "exact_model_match": True,
        "prefix_match": False,
        "user_override": False,
        "input_price_per_million": 0.0,
        "output_price_per_million": 0.0,
    }
    value.update(overrides)
    return value


class PricingEvidenceTests(unittest.TestCase):
    def test_fresh_exact_catalog_record_is_only_an_estimate(self):
        result = assess_pricing_evidence(record(), now=NOW)
        self.assertEqual(result["assessment"], "exact_catalog_estimate")
        self.assertTrue(result["estimated_zero_price"])
        self.assertFalse(result["zero_cost_verified"])
        self.assertFalse(result["billing_attestation_available"])

    def test_generic_fallback_is_unknown(self):
        result = assess_pricing_evidence(record(source="generic_fallback"), now=NOW)
        self.assertEqual(result["assessment"], "unknown")
        self.assertIn("source_not_approved_catalog", result["reasons"])

    def test_prefix_match_is_unknown(self):
        result = assess_pricing_evidence(
            record(exact_model_match=False, prefix_match=True), now=NOW)
        self.assertIn("exact_model_match_not_confirmed", result["reasons"])
        self.assertIn("prefix_match_not_acceptable", result["reasons"])

    def test_user_override_is_unknown(self):
        result = assess_pricing_evidence(record(user_override=True), now=NOW)
        self.assertIn("user_override_present_or_unknown", result["reasons"])

    def test_stale_or_missing_per_model_timestamp_is_unknown(self):
        stale = (NOW - timedelta(days=31)).isoformat()
        self.assertIn("catalog_record_stale",
                      assess_pricing_evidence(record(retrieved_at=stale), now=NOW)["reasons"])
        self.assertIn("per_model_retrieval_time_missing_or_invalid",
                      assess_pricing_evidence(record(retrieved_at=None), now=NOW)["reasons"])

    def test_catalogue_zero_price_never_proves_zero_billing_cost(self):
        result = assess_pricing_evidence(record(), now=NOW)
        self.assertTrue(result["estimated_zero_price"])
        self.assertFalse(result["zero_cost_verified"])

    def test_invalid_prices_and_future_timestamps_fail_closed(self):
        result = assess_pricing_evidence(
            record(input_price_per_million=True,
                   retrieved_at="2026-12-22T12:00:00Z"), now=NOW)
        self.assertIn("exact_price_values_missing_or_invalid", result["reasons"])
        self.assertIn("retrieval_time_is_in_the_future", result["reasons"])
        self.assertEqual(result["assessment"], "unknown")

    def test_malformed_source_type_fails_closed(self):
        result = assess_pricing_evidence(record(source=[]), now=NOW)
        self.assertEqual(result["assessment"], "unknown")
        self.assertIn("source_not_approved_catalog", result["reasons"])

    def test_rejects_unexpected_fields_without_echoing_them(self):
        with self.assertRaises(ValueError):
            assess_pricing_evidence(record(api_key="must-not-be-accepted"), now=NOW)

    def test_rejects_naive_clock(self):
        with self.assertRaises(ValueError):
            assess_pricing_evidence(record(), now=datetime(2026, 12, 21))


if __name__ == "__main__":
    unittest.main()
