import sys
import time
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import server


SNAPSHOT_ID = "0123456789abcdef0123456789abcdef"


class FakePage:
    url = "https://example.com/"

    def is_closed(self):
        return False


class FakeElementHandle:
    def __init__(self, identity):
        self.identity = identity
        self.evaluate = AsyncMock(return_value=identity)
        self.is_enabled = AsyncMock(return_value=True)

    def as_element(self):
        return self


class SemanticReferenceTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.page = FakePage()
        self.handle = FakeElementHandle({
            "connected": True,
            "role": "button",
            "name": "Continue",
            "visible": True,
            "disabled": False,
        })
        self.url_guard_patch = patch.object(server, '_check_url', side_effect=lambda url, allowed: url)
        self.url_guard_patch.start()
        server._act_page = self.page
        server._semantic_snapshots[SNAPSHOT_ID] = {
            "page": self.page,
            "url": self.page.url,
            "createdAt": time.monotonic(),
            "refs": {
                "e1": {
                    "handle": self.handle,
                    "role": "button",
                    "name": "Continue",
                }
            },
        }

    def tearDown(self):
        self.url_guard_patch.stop()
        server._semantic_snapshots.pop(SNAPSHOT_ID, None)
        server._act_page = None

    async def test_resolve_checks_the_original_handle_not_a_new_role_name_match(self):
        result = await server.resolve_ref(server.ResolveRefRequest(
            snapshotId=SNAPSHOT_ID,
            ref="e1",
        ))

        self.assertTrue(result["valid"])
        self.assertEqual(result["role"], "button")
        self.handle.evaluate.assert_awaited_once()
        # FakePage intentionally has no get_by_role method: resolution must
        # stay bound to the original Playwright ElementHandle.
        self.assertIn(SNAPSHOT_ID, server._semantic_snapshots)

    async def test_detached_original_node_invalidates_snapshot_even_if_replacement_could_match(self):
        self.handle.identity["connected"] = False

        with self.assertRaises(server.HTTPException) as raised:
            await server.resolve_ref(server.ResolveRefRequest(
                snapshotId=SNAPSHOT_ID,
                ref="e1",
            ))

        self.assertEqual(raised.exception.status_code, 409)
        self.assertNotIn(SNAPSHOT_ID, server._semantic_snapshots)

    async def test_changed_role_or_accessible_name_invalidates_snapshot(self):
        self.handle.identity["name"] = "Delete"

        with self.assertRaises(server.HTTPException) as raised:
            await server.resolve_ref(server.ResolveRefRequest(
                snapshotId=SNAPSHOT_ID,
                ref="e1",
            ))

        self.assertEqual(raised.exception.status_code, 409)
        self.assertNotIn(SNAPSHOT_ID, server._semantic_snapshots)

    async def test_hidden_or_disabled_original_node_is_refused(self):
        self.handle.identity["visible"] = False

        with self.assertRaises(server.HTTPException) as raised:
            await server.resolve_ref(server.ResolveRefRequest(
                snapshotId=SNAPSHOT_ID,
                ref="e1",
            ))

        self.assertEqual(raised.exception.status_code, 409)
        self.assertIn(SNAPSHOT_ID, server._semantic_snapshots)


if __name__ == "__main__":
    unittest.main()
