import unittest
from scripts.kgd_pilot.runtime_preflight import evaluate


class PreflightTests(unittest.TestCase):
    def test_empty_is_not_ready(self):
        r = evaluate({})
        self.assertFalse(r["P1_declared"])
        self.assertFalse(r["live_verified"])
        self.assertFalse(r["E1_accepted"])

    def test_same_model_not_independent(self):
        a = dict(provider="gemini", model="test", configured=True, zero_cost=True)
        self.assertFalse(evaluate({"analyst": a, "judge": a})["P2_distinct_declared"])

    def test_distinct_is_only_declaration(self):
        a = dict(provider="gemini", model="a", configured=True, zero_cost=True)
        j = dict(a, model="b")
        r = evaluate({"analyst": a, "judge": j})
        self.assertTrue(r["P2_distinct_declared"])
        self.assertFalse(r["live_verified"])

    def test_embeddings_require_enabled(self):
        e = dict(provider="test", model="test", configured=True, zero_cost=True)
        self.assertFalse(evaluate({"embeddings": e})["P3_config_declared"])
        self.assertTrue(evaluate({"embeddings": dict(e, enabled=True)})["P3_config_declared"])

    def test_reject_unknown_fields(self):
        with self.assertRaises(ValueError):
            evaluate({"analyst": {"api_key": "not-a-real-key"}})
        with self.assertRaises(ValueError):
            evaluate({"analyst": {"configured": "true"}})
