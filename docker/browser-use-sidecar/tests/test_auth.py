import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import server


class SidecarBearerAuthTests(unittest.TestCase):
    def test_unconfigured_token_preserves_local_development_mode(self):
        self.assertTrue(server._valid_bearer_token(None, ""))

    def test_configured_token_requires_exact_bearer_header(self):
        self.assertTrue(server._valid_bearer_token("Bearer test-secret", "test-secret"))
        self.assertFalse(server._valid_bearer_token(None, "test-secret"))
        self.assertFalse(server._valid_bearer_token("test-secret", "test-secret"))
        self.assertFalse(server._valid_bearer_token("Bearer wrong", "test-secret"))


if __name__ == "__main__":
    unittest.main()
