import sys
import unittest
import os
from unittest.mock import patch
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


    def test_legacy_autonomous_execute_is_disabled_unless_explicitly_enabled(self):
        with patch.dict(os.environ, {"BROWSER_USE_LEGACY_EXECUTE_ENABLED": ""}):
            self.assertFalse(server._legacy_execute_enabled())
        with patch.dict(os.environ, {"BROWSER_USE_LEGACY_EXECUTE_ENABLED": "1"}):
            self.assertTrue(server._legacy_execute_enabled())
        with patch.dict(os.environ, {"BROWSER_USE_LEGACY_EXECUTE_ENABLED": "true"}):
            self.assertTrue(server._legacy_execute_enabled())

    def test_legacy_execute_route_fails_closed_by_default(self):
        async def invoke():
            with patch.dict(os.environ, {"BROWSER_USE_LEGACY_EXECUTE_ENABLED": ""}):
                with self.assertRaises(server.HTTPException) as raised:
                    await server.execute(server.ExecuteRequest(task="open https://example.com"))
                self.assertEqual(raised.exception.status_code, 410)
        import asyncio
        asyncio.run(invoke())


if __name__ == "__main__":
    unittest.main()
