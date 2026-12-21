import hashlib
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

    def __init__(self):
        self.main_frame = object()
        self.route = AsyncMock()
        self.unroute = AsyncMock()
        self.wait_for_load_state = AsyncMock()
        self.screenshot = AsyncMock(return_value=b"fake-image")

    def is_closed(self):
        return False


class FakeElementHandle:
    def __init__(self, identity, attributes=None):
        self.identity = identity
        self.attributes = attributes or {}
        self.evaluate = AsyncMock(return_value=identity)
        self.is_enabled = AsyncMock(return_value=True)
        self.click = AsyncMock()
        self.fill = AsyncMock()
        self.input_value = AsyncMock(return_value='')
        self.dispose = AsyncMock()

    async def get_attribute(self, name):
        return self.attributes.get(name)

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
            "origin": "https://example.com",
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



class SemanticClickTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.page = FakePage()
        self.handle = FakeElementHandle(
            {
                "connected": True,
                "role": "link",
                "name": "Documentation",
                "visible": True,
                "disabled": False,
                "password": False,
            },
            {
                "href": "/docs",
                "target": None,
                "download": None,
            },
        )
        self.url_guard_patch = patch.object(server, '_check_url', side_effect=lambda url, allowed: url)
        self.url_guard_patch.start()
        self.shot_patch = patch.object(server, '_compact_shot', return_value="fake-shot")
        self.shot_patch.start()
        server._act_page = self.page
        server._semantic_snapshots[SNAPSHOT_ID] = {
            "page": self.page,
            "url": self.page.url,
            "origin": "https://example.com",
            "createdAt": time.monotonic(),
            "refs": {
                "e1": {
                    "handle": self.handle,
                    "role": "link",
                    "name": "Documentation",
                    "href": "/docs",
                    "hrefPreview": "https://example.com/docs",
                }
            },
        }

    def tearDown(self):
        self.shot_patch.stop()
        self.url_guard_patch.stop()
        server._semantic_snapshots.pop(SNAPSHOT_ID, None)
        server._act_page = None

    def request(self, **overrides):
        values = {
            "snapshotId": SNAPSHOT_ID,
            "ref": "e1",
            "expectedRole": "link",
            "expectedName": "Documentation",
            "expectedOrigin": "https://example.com",
            "expectedHrefPreview": "https://example.com/docs",
        }
        values.update(overrides)
        return server.SemanticClickRequest(**values)

    async def test_click_activates_exact_same_origin_link_once(self):
        result = await server.click_semantic(self.request())

        self.assertTrue(result["ok"])
        self.assertIn("same-origin link", result["output"])
        self.handle.click.assert_awaited_once()
        self.page.route.assert_awaited_once()
        self.page.unroute.assert_awaited_once()
        self.assertNotIn(SNAPSHOT_ID, server._semantic_snapshots)

    async def test_click_refuses_non_link_elements(self):
        self.handle.identity["role"] = "button"

        with self.assertRaises(server.HTTPException) as raised:
            await server.click_semantic(self.request())

        self.assertEqual(raised.exception.status_code, 409)
        self.handle.click.assert_not_awaited()

    async def test_click_refuses_cross_origin_links(self):
        self.handle.attributes["href"] = "https://other.example/path"
        server._semantic_snapshots[SNAPSHOT_ID]["refs"]["e1"]["href"] = "https://other.example/path"
        server._semantic_snapshots[SNAPSHOT_ID]["refs"]["e1"]["hrefPreview"] = "https://other.example/path"
        request = self.request(
            expectedOrigin="https://example.com",
            expectedHrefPreview="https://other.example/path",
        )

        with self.assertRaises(server.HTTPException) as raised:
            await server.click_semantic(request)

        self.assertEqual(raised.exception.status_code, 403)
        self.handle.click.assert_not_awaited()

    async def test_click_refuses_popup_and_download_links(self):
        self.handle.attributes["target"] = "_blank"

        with self.assertRaises(server.HTTPException) as raised:
            await server.click_semantic(self.request())

        self.assertEqual(raised.exception.status_code, 403)
        self.handle.click.assert_not_awaited()

    async def test_click_refuses_href_change_after_snapshot(self):
        self.handle.attributes["href"] = "/other"

        with self.assertRaises(server.HTTPException) as raised:
            await server.click_semantic(self.request())

        self.assertEqual(raised.exception.status_code, 409)
        self.handle.click.assert_not_awaited()

    async def test_restricted_navigation_and_link_targets_are_detected(self):
        self.assertTrue(server._is_restricted_browser_target("https://example.com/logout"))
        self.assertTrue(server._is_restricted_browser_target("https://example.com/pay?intent=checkout"))
        self.assertTrue(server._is_restricted_browser_target("https://example.com/удалить"))
        self.assertFalse(server._is_restricted_browser_target("https://example.com/docs"))

    async def test_link_preview_hides_query_and_fragment(self):
        preview = server._semantic_link_preview(
            "https://example.com/start",
            "/docs?session=secret#section",
            None,
        )
        self.assertEqual(preview, "https://example.com/docs")

    async def test_click_requires_approved_role_and_name_to_match_snapshot(self):
        with self.assertRaises(server.HTTPException) as raised:
            await server.click_semantic(self.request(expectedName="Different link"))

        self.assertEqual(raised.exception.status_code, 409)
        self.handle.click.assert_not_awaited()


class SemanticFillTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.page = FakePage()
        self.identity = {
            "connected": True,
            "role": "textbox",
            "name": "Search",
            "visible": True,
            "disabled": False,
            "password": False,
            "sensitive": False,
            "readOnly": False,
            "inputKind": "text",
        }
        self.handle = FakeElementHandle(self.identity, {"type": "text", "name": "q"})
        self.handle.evaluate = AsyncMock(side_effect=[self.identity, True])
        self.url_guard_patch = patch.object(server, '_check_url', side_effect=lambda url, allowed: url)
        self.url_guard_patch.start()
        self.shot_patch = patch.object(server, '_compact_shot', return_value="fake-shot")
        self.shot_patch.start()
        server._act_page = self.page
        server._semantic_snapshots[SNAPSHOT_ID] = {
            "page": self.page,
            "url": self.page.url,
            "origin": "https://example.com",
            "createdAt": time.monotonic(),
            "refs": {
                "e2": {
                    "handle": self.handle,
                    "role": "textbox",
                    "name": "Search",
                    "inputKind": "text",
                    "valueDigest": hashlib.sha256(b"").hexdigest(),
                }
            },
        }

    def tearDown(self):
        self.shot_patch.stop()
        self.url_guard_patch.stop()
        server._semantic_snapshots.pop(SNAPSHOT_ID, None)
        server._act_page = None

    def request(self, **overrides):
        values = {
            "snapshotId": SNAPSHOT_ID,
            "ref": "e2",
            "expectedRole": "textbox",
            "expectedName": "Search",
            "expectedOrigin": "https://example.com",
            "expectedInputKind": "text",
            "value": "multi agent systems",
        }
        values.update(overrides)
        return server.SemanticFillRequest(**values)

    async def test_fill_changes_exact_original_field_without_submitting_form(self):
        result = await server.fill_semantic(self.request())

        self.assertTrue(result["ok"])
        self.assertIn("form was not submitted", result["output"])
        self.handle.fill.assert_awaited_once_with("multi agent systems", timeout=server.NAV_TIMEOUT_MS)
        self.assertNotIn("multi agent systems", str(result))
        self.assertNotIn(SNAPSHOT_ID, server._semantic_snapshots)

    async def test_fill_refuses_sensitive_fields(self):
        self.identity["sensitive"] = True

        with self.assertRaises(server.HTTPException) as raised:
            await server.fill_semantic(self.request())

        self.assertEqual(raised.exception.status_code, 403)
        self.handle.fill.assert_not_awaited()

    async def test_fill_refuses_readonly_fields(self):
        self.identity["readOnly"] = True

        with self.assertRaises(server.HTTPException) as raised:
            await server.fill_semantic(self.request())

        self.assertEqual(raised.exception.status_code, 403)
        self.handle.fill.assert_not_awaited()

    async def test_fill_refuses_field_value_changed_after_snapshot(self):
        self.handle.input_value = AsyncMock(return_value="changed after snapshot")

        with self.assertRaises(server.HTTPException) as raised:
            await server.fill_semantic(self.request())

        self.assertEqual(raised.exception.status_code, 409)
        self.handle.fill.assert_not_awaited()

    async def test_fill_refuses_changed_field_type(self):
        self.identity["inputKind"] = "email"

        with self.assertRaises(server.HTTPException) as raised:
            await server.fill_semantic(self.request())

        self.assertEqual(raised.exception.status_code, 409)
        self.handle.fill.assert_not_awaited()

    async def test_fill_refuses_mismatched_origin_or_role(self):
        with self.assertRaises(server.HTTPException) as raised:
            await server.fill_semantic(self.request(expectedOrigin="https://other.example"))

        self.assertEqual(raised.exception.status_code, 409)
        self.handle.fill.assert_not_awaited()




class SemanticFillTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.page = FakePage()
        self.identity = {
            "connected": True,
            "role": "textbox",
            "name": "Search",
            "visible": True,
            "disabled": False,
            "password": False,
            "sensitive": False,
            "readOnly": False,
            "inputKind": "text",
        }
        self.handle = FakeElementHandle(self.identity, {"type": "text", "name": "q"})
        self.handle.evaluate = AsyncMock(side_effect=[self.identity, True])
        self.url_guard_patch = patch.object(server, '_check_url', side_effect=lambda url, allowed: url)
        self.url_guard_patch.start()
        self.shot_patch = patch.object(server, '_compact_shot', return_value="fake-shot")
        self.shot_patch.start()
        server._act_page = self.page
        server._semantic_snapshots[SNAPSHOT_ID] = {
            "page": self.page,
            "url": self.page.url,
            "origin": "https://example.com",
            "createdAt": time.monotonic(),
            "refs": {
                "e2": {
                    "handle": self.handle,
                    "role": "textbox",
                    "name": "Search",
                    "inputKind": "text",
                }
            },
        }

    def tearDown(self):
        self.shot_patch.stop()
        self.url_guard_patch.stop()
        server._semantic_snapshots.pop(SNAPSHOT_ID, None)
        server._act_page = None

    def request(self, **overrides):
        values = {
            "snapshotId": SNAPSHOT_ID,
            "ref": "e2",
            "expectedRole": "textbox",
            "expectedName": "Search",
            "expectedOrigin": "https://example.com",
            "expectedInputKind": "text",
            "value": "multi agent systems",
        }
        values.update(overrides)
        return server.SemanticFillRequest(**values)

    async def test_fill_changes_exact_original_field_without_submitting_form(self):
        result = await server.fill_semantic(self.request())

        self.assertTrue(result["ok"])
        self.assertIn("form was not submitted", result["output"])
        self.handle.fill.assert_awaited_once_with("multi agent systems", timeout=server.NAV_TIMEOUT_MS)
        self.assertNotIn("multi agent systems", str(result))
        self.assertNotIn(SNAPSHOT_ID, server._semantic_snapshots)

    async def test_fill_refuses_sensitive_fields(self):
        self.identity["sensitive"] = True

        with self.assertRaises(server.HTTPException) as raised:
            await server.fill_semantic(self.request())

        self.assertEqual(raised.exception.status_code, 403)
        self.handle.fill.assert_not_awaited()

    async def test_fill_refuses_readonly_fields(self):
        self.identity["readOnly"] = True

        with self.assertRaises(server.HTTPException) as raised:
            await server.fill_semantic(self.request())

        self.assertEqual(raised.exception.status_code, 403)
        self.handle.fill.assert_not_awaited()

    async def test_fill_refuses_changed_field_type(self):
        self.identity["inputKind"] = "email"

        with self.assertRaises(server.HTTPException) as raised:
            await server.fill_semantic(self.request())

        self.assertEqual(raised.exception.status_code, 409)
        self.handle.fill.assert_not_awaited()

    async def test_fill_refuses_mismatched_origin_or_role(self):
        with self.assertRaises(server.HTTPException) as raised:
            await server.fill_semantic(self.request(expectedOrigin="https://other.example"))

        self.assertEqual(raised.exception.status_code, 409)
        self.handle.fill.assert_not_awaited()




if __name__ == "__main__":
    unittest.main()
