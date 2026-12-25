import unittest
from scripts.kgd_pilot.config_projection import project


class ProjectionTests(unittest.TestCase):
    def test_empty(self):
        r = project({})
        self.assertIsNone(r["enabled"])
        self.assertFalse(r["provider_present"])
        self.assertFalse(r["live_verified"])
        self.assertFalse(r["E1_accepted"])

    def test_redaction(self):
        import json
        r = project({"enabled": True, "provider": "example", "model": "example",
                     "dimensions": 768, "baseUrl": "https://secret.invalid",
                     "apiKey": "secret-value"})
        self.assertTrue(r["dimensions_valid"])
        self.assertTrue(r["provider_present"])
        self.assertNotIn("secret", json.dumps(r))
        self.assertNotIn("example", json.dumps(r))
        self.assertFalse(r["zero_cost_verified"])

    def test_invalid_types(self):
        r = project({"enabled": "true", "dimensions": True, "model": 123})
        self.assertIsNone(r["enabled"])
        self.assertFalse(r["dimensions_valid"])
        self.assertFalse(r["model_present"])
        with self.assertRaises(ValueError):
            project([])
