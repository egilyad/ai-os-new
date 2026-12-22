import sys
import asyncio
import time
import uuid
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import server


class ConnectedRequest:
    def __init__(self):
        self.headers = {"x-browser-operation-id": uuid.uuid4().hex}

    async def is_disconnected(self):
        return False


SNAPSHOT_ID = "0123456789abcdef0123456789abcdef"


class FakeTextLocator:
    def __init__(self, text="", texts=None):
        self.text = text
        self.texts = texts or []

    async def inner_text(self, timeout=None):
        return self.text

    async def all_inner_texts(self):
        return self.texts


class FakePage:
    url = "https://example.com/"

    def __init__(self):
        self.main_frame = object()
        self.route = AsyncMock()
        self.unroute = AsyncMock()
        self.wait_for_load_state = AsyncMock()
        self.screenshot = AsyncMock(return_value=b"fake-image")
        self.body_locator = FakeTextLocator()
        self.editable_locator = FakeTextLocator(texts=[])

    def locator(self, selector):
        return self.body_locator if selector == "body" else self.editable_locator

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


class BrowserOperationLedgerTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        server._browser_operations.clear()

    def tearDown(self):
        server._browser_operations.clear()

    async def test_missing_operation_id_is_rejected_before_dispatch(self):
        request = ConnectedRequest()
        request.headers = {}
        execute = AsyncMock()

        with self.assertRaises(server.HTTPException) as raised:
            await server._run_browser_operation(request, execute)

        self.assertEqual(raised.exception.status_code, 428)
        execute.assert_not_awaited()

    async def test_status_and_duplicate_do_not_reexecute(self):
        request = ConnectedRequest()
        operation_id = "a" * 32
        request.headers = {"x-browser-operation-id": operation_id}
        execute = AsyncMock(return_value={"ok": True})
        self.assertEqual((await server.browser_operation_status(operation_id))["status"], "unknown")
        self.assertTrue((await server._run_browser_operation(request, execute))["ok"])
        self.assertEqual((await server.browser_operation_status(operation_id))["status"], "completed")
        with self.assertRaises(server.HTTPException) as raised:
            await server._run_browser_operation(request, execute)
        self.assertEqual(raised.exception.status_code, 409)
        execute.assert_awaited_once()

    async def test_failure_after_dispatch_is_uncertain(self):
        request = ConnectedRequest()
        operation_id = "b" * 32
        request.headers = {"x-browser-operation-id": operation_id}
        with self.assertRaises(RuntimeError):
            await server._run_browser_operation(request, AsyncMock(side_effect=RuntimeError("failed")))
        self.assertEqual((await server.browser_operation_status(operation_id))["status"], "uncertain")

    async def test_disconnect_before_dispatch_is_not_started(self):
        request = ConnectedRequest()
        operation_id = "c" * 32
        request.headers = {"x-browser-operation-id": operation_id}
        request.is_disconnected = AsyncMock(return_value=True)
        execute = AsyncMock()
        with self.assertRaises(server.HTTPException):
            await server._run_browser_operation(request, execute)
        self.assertEqual((await server.browser_operation_status(operation_id))["status"], "not_started")
        execute.assert_not_awaited()

    async def test_concurrent_duplicate_operation_id_never_dispatches_twice(self):
        request = ConnectedRequest()
        operation_id = "d" * 32
        request.headers = {"x-browser-operation-id": operation_id}
        started = asyncio.Event()
        finish = asyncio.Event()
        async def execute_operation():
            started.set()
            await finish.wait()
            return {"ok": True}

        execute = AsyncMock(side_effect=execute_operation)
        first = asyncio.create_task(server._run_browser_operation(request, execute))
        await started.wait()
        with self.assertRaises(server.HTTPException) as raised:
            await server._run_browser_operation(request, AsyncMock())
        self.assertEqual(raised.exception.status_code, 409)
        finish.set()
        self.assertTrue((await first)["ok"])
        execute.assert_awaited_once()
        self.assertEqual((await server.browser_operation_status(operation_id))["status"], "completed")

    async def test_full_ledger_refuses_new_operation_before_dispatch(self):
        server._browser_operations.update({
            f"{index:032x}": "completed"
            for index in range(server._BROWSER_OPERATION_LIMIT)
        })
        request = ConnectedRequest()
        operation_id = "f" * 32
        request.headers = {"x-browser-operation-id": operation_id}
        execute = AsyncMock()

        with self.assertRaises(server.HTTPException) as raised:
            await server._run_browser_operation(request, execute)

        self.assertEqual(raised.exception.status_code, 503)
        self.assertNotIn(operation_id, server._browser_operations)
        execute.assert_not_awaited()

    async def test_sidecar_restart_makes_previous_operation_status_unknown(self):
        request = ConnectedRequest()
        operation_id = "e" * 32
        request.headers = {"x-browser-operation-id": operation_id}
        await server._run_browser_operation(request, AsyncMock(return_value={"ok": True}))
        self.assertEqual((await server.browser_operation_status(operation_id))["status"], "completed")

        # A process restart loses this intentionally in-memory ledger.
        server._browser_operations.clear()
        self.assertEqual((await server.browser_operation_status(operation_id))["status"], "unknown")


class BrowserDisconnectTests(unittest.IsolatedAsyncioTestCase):
    async def test_disconnected_request_does_not_dispatch_after_lock(self):
        request = AsyncMock()
        request.headers = {"x-browser-operation-id": uuid.uuid4().hex}
        request.is_disconnected = AsyncMock(return_value=True)
        with patch.object(server, "_click_semantic_locked", new_callable=AsyncMock) as dispatch:
            with self.assertRaises(server.HTTPException) as raised:
                await server.click_semantic(object(), request)
            self.assertEqual(raised.exception.status_code, 499)
            dispatch.assert_not_awaited()

    async def test_disconnected_fill_and_navigation_do_not_dispatch(self):
        request = AsyncMock()
        request.headers = {"x-browser-operation-id": uuid.uuid4().hex}
        request.is_disconnected = AsyncMock(return_value=True)
        for route, inner in [(server.fill_semantic, "_fill_semantic_locked"), (server.act, "_act_locked")]:
            request.headers = {"x-browser-operation-id": uuid.uuid4().hex}
            with patch.object(server, inner, new_callable=AsyncMock) as dispatch:
                with self.assertRaises(server.HTTPException) as raised:
                    await route(object(), request)
                self.assertEqual(raised.exception.status_code, 499)
                dispatch.assert_not_awaited()


    async def test_disconnect_while_queued_is_checked_after_lock(self):
        request = AsyncMock()
        request.headers = {"x-browser-operation-id": uuid.uuid4().hex}
        request.is_disconnected = AsyncMock(return_value=False)
        await server._act_session_lock.acquire()
        try:
            with patch.object(server, "_act_locked", new_callable=AsyncMock) as dispatch:
                task = asyncio.create_task(server.act(object(), request))
                await asyncio.sleep(0)
                request.is_disconnected.assert_not_awaited()
                request.is_disconnected.return_value = True
                server._act_session_lock.release()
                with self.assertRaises(server.HTTPException) as raised:
                    await task
                self.assertEqual(raised.exception.status_code, 499)
                dispatch.assert_not_awaited()
        finally:
            if server._act_session_lock.locked():
                server._act_session_lock.release()


class SemanticPageReadTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.page = FakePage()
        self.page.url = "https://example.com/private/path?token=secret"
        self.page.body_locator.text = "Visible article\nEditable draft\nMore visible text"
        self.page.editable_locator.texts = ["Editable draft"]
        server._act_page = self.page
        self.url_guard_patch = patch.object(server, "_check_url", side_effect=lambda url, allowed: url)
        self.url_guard_patch.start()

    def tearDown(self):
        self.url_guard_patch.stop()
        server._act_page = None

    async def test_read_returns_bounded_visible_text_and_redacts_editable_regions(self):
        result = await server._read_page_locked(server.PageReadRequest(maxChars=1000))

        self.assertEqual(result["urlOrigin"], "https://example.com")
        self.assertIn("Visible article", result["text"])
        self.assertIn("[editable content omitted]", result["text"])
        self.assertNotIn("Editable draft", result["text"])
        self.assertNotIn("/private/path", str(result))
        self.assertFalse(result["truncated"])

    async def test_read_caps_text_and_marks_truncation(self):
        self.page.body_locator.text = "x" * 1500
        result = await server._read_page_locked(server.PageReadRequest(maxChars=1000))

        self.assertEqual(len(result["text"]), 1000)
        self.assertTrue(result["truncated"])

    async def test_read_requires_an_active_page(self):
        server._act_page = None
        with self.assertRaises(server.HTTPException) as raised:
            await server._read_page_locked(server.PageReadRequest())
        self.assertEqual(raised.exception.status_code, 409)


    async def test_read_rejects_navigation_during_extraction(self):
        async def navigate_during_read(timeout=None):
            self.page.url = "https://other.example/"
            return "text from the previous page"

        self.page.body_locator.inner_text = AsyncMock(side_effect=navigate_during_read)
        with self.assertRaises(server.HTTPException) as raised:
            await server._read_page_locked(server.PageReadRequest())
        self.assertEqual(raised.exception.status_code, 409)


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
        result = await server.click_semantic(self.request(), ConnectedRequest())

        self.assertTrue(result["ok"])
        self.assertIn("same-origin link", result["output"])
        self.handle.click.assert_awaited_once()
        self.page.route.assert_awaited_once()
        self.page.unroute.assert_awaited_once()
        self.assertNotIn(SNAPSHOT_ID, server._semantic_snapshots)

    async def test_click_request_guard_blocks_private_subresources(self):
        await server.click_semantic(self.request(), ConnectedRequest())
        guard = self.page.route.await_args.args[1]

        class Route:
            def __init__(self, url):
                self.request = type("Request", (), {
                    "url": url,
                    "frame": None,
                    "is_navigation_request": lambda self: False,
                })()
                self.aborted = False
                self.continued = False

            async def abort(self):
                self.aborted = True

            async def continue_(self):
                self.continued = True

        route = Route("http://127.0.0.1/private")

        def check_url(url, allowed):
            if "127.0.0.1" in url:
                raise server.HTTPException(status_code=422, detail="blocked")
            return url

        with patch.object(server, "_check_url", side_effect=check_url):
            await guard(route)

        self.assertTrue(route.aborted)
        self.assertFalse(route.continued)

    async def test_click_refuses_non_link_elements(self):
        self.handle.identity["role"] = "button"

        with self.assertRaises(server.HTTPException) as raised:
            await server.click_semantic(self.request(), ConnectedRequest())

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
            await server.click_semantic(request, ConnectedRequest())

        self.assertEqual(raised.exception.status_code, 403)
        self.handle.click.assert_not_awaited()

    async def test_click_refuses_popup_and_download_links(self):
        self.handle.attributes["target"] = "_blank"

        with self.assertRaises(server.HTTPException) as raised:
            await server.click_semantic(self.request(), ConnectedRequest())

        self.assertEqual(raised.exception.status_code, 403)
        self.handle.click.assert_not_awaited()

    async def test_click_refuses_href_change_after_snapshot(self):
        self.handle.attributes["href"] = "/other"

        with self.assertRaises(server.HTTPException) as raised:
            await server.click_semantic(self.request(), ConnectedRequest())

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
            await server.click_semantic(self.request(expectedName="Different link"), ConnectedRequest())

        self.assertEqual(raised.exception.status_code, 409)
        self.handle.click.assert_not_awaited()


class SemanticFillClassificationTests(unittest.TestCase):
    def test_only_non_sensitive_native_text_controls_are_fillable(self):
        base = {
            "inputKind": "text",
            "readOnly": False,
            "disabled": False,
            "password": False,
            "sensitive": False,
        }
        self.assertTrue(server._is_fillable_semantic_identity(base))
        for field in ("password", "sensitive", "readOnly", "disabled"):
            candidate = dict(base)
            candidate[field] = True
            self.assertFalse(server._is_fillable_semantic_identity(candidate))
        for kind in ("number", "date", "file", None):
            candidate = dict(base, inputKind=kind)
            self.assertFalse(server._is_fillable_semantic_identity(candidate))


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
                    "valueDigest": server._semantic_value_digest(""),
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
        result = await server.fill_semantic(self.request(), ConnectedRequest())

        self.assertTrue(result["ok"])
        self.assertIn("form was not submitted", result["output"])
        self.handle.fill.assert_awaited_once_with("multi agent systems", timeout=server.NAV_TIMEOUT_MS)
        self.assertNotIn("multi agent systems", str(result))
        self.assertNotIn(SNAPSHOT_ID, server._semantic_snapshots)

    async def test_fill_refuses_sensitive_fields(self):
        self.identity["sensitive"] = True

        with self.assertRaises(server.HTTPException) as raised:
            await server.fill_semantic(self.request(), ConnectedRequest())

        self.assertEqual(raised.exception.status_code, 403)
        self.handle.fill.assert_not_awaited()

    async def test_fill_refuses_readonly_fields(self):
        self.identity["readOnly"] = True

        with self.assertRaises(server.HTTPException) as raised:
            await server.fill_semantic(self.request(), ConnectedRequest())

        self.assertEqual(raised.exception.status_code, 403)
        self.handle.fill.assert_not_awaited()

    async def test_fill_refuses_field_value_changed_after_snapshot(self):
        self.handle.input_value = AsyncMock(return_value="changed after snapshot")

        with self.assertRaises(server.HTTPException) as raised:
            await server.fill_semantic(self.request(), ConnectedRequest())

        self.assertEqual(raised.exception.status_code, 409)
        self.handle.fill.assert_not_awaited()

    async def test_fill_refuses_changed_field_type(self):
        self.identity["inputKind"] = "email"

        with self.assertRaises(server.HTTPException) as raised:
            await server.fill_semantic(self.request(), ConnectedRequest())

        self.assertEqual(raised.exception.status_code, 409)
        self.handle.fill.assert_not_awaited()

    async def test_fill_refuses_mismatched_origin_or_role(self):
        with self.assertRaises(server.HTTPException) as raised:
            await server.fill_semantic(self.request(expectedOrigin="https://other.example"), ConnectedRequest())

        self.assertEqual(raised.exception.status_code, 409)
        self.handle.fill.assert_not_awaited()






class PersistentRequestGuardTests(unittest.IsolatedAsyncioTestCase):
    async def test_persistent_guard_blocks_private_requests_and_allows_public(self):
        class Route:
            def __init__(self, url):
                self.request = type("Request", (), {"url": url})()
                self.aborted = False
                self.continued = False

            async def abort(self):
                self.aborted = True

            async def continue_(self):
                self.continued = True

        def check_url(url, allowed):
            if "169.254.169.254" in url:
                raise server.HTTPException(status_code=422, detail="metadata blocked")
            return url

        with patch.object(server, "_check_url", side_effect=check_url):
            private = Route("http://169.254.169.254/latest/meta-data")
            await server._guard_browser_request(private, None)
            public = Route("https://example.com/resource")
            await server._guard_browser_request(public, None)

        self.assertTrue(private.aborted)
        self.assertFalse(private.continued)
        self.assertTrue(public.continued)


class ActNavigationGuardTests(unittest.IsolatedAsyncioTestCase):
    async def test_goto_guards_redirect_and_subresource_requests(self):
        page = FakePage()
        page.goto = AsyncMock(return_value=type("Response", (), {"status": 200})())
        page.unroute = AsyncMock()

        def check_url(url, allowed):
            if "127.0.0.1" in url or "10.0.0.1" in url:
                raise server.HTTPException(status_code=422, detail="internal address blocked")
            return url

        class Route:
            def __init__(self, url):
                self.request = type("Request", (), {"url": url})()
                self.aborted = False
                self.continued = False

            async def abort(self):
                self.aborted = True

            async def continue_(self):
                self.continued = True

        with (
            patch.object(server, "_ensure_act_page", new=AsyncMock(return_value=page)),
            patch.object(server, "_check_url", side_effect=check_url),
            patch.object(server, "_compact_shot", return_value="fake-shot"),
        ):
            result = await server._act_locked(
                server.ActRequest(action="goto", url="https://example.com/start")
            )
            self.assertIn("goto https://example.com/start", result["output"])
            page.route.assert_awaited_once()
            page.unroute.assert_awaited_once()
            guard = page.route.await_args.args[1]

            blocked_redirect = Route("http://127.0.0.1/private")
            await guard(blocked_redirect)
            self.assertTrue(blocked_redirect.aborted)
            self.assertFalse(blocked_redirect.continued)

            blocked_subresource = Route("http://10.0.0.1/metadata")
            await guard(blocked_subresource)
            self.assertTrue(blocked_subresource.aborted)

            public_request = Route("https://cdn.example.com/app.js")
            await guard(public_request)
            self.assertTrue(public_request.continued)

    async def test_goto_rechecks_final_url_after_navigation(self):
        page = FakePage()
        async def redirected_to_private(url, **kwargs):
            page.url = "http://127.0.0.1/private"
            return type("Response", (), {"status": 302})()
        page.goto = AsyncMock(side_effect=redirected_to_private)

        def check_url(url, allowed):
            if "127.0.0.1" in url:
                raise server.HTTPException(status_code=422, detail="internal address blocked")
            return url

        with (
            patch.object(server, "_ensure_act_page", new=AsyncMock(return_value=page)),
            patch.object(server, "_check_url", side_effect=check_url),
            patch.object(server, "_compact_shot", return_value="fake-shot"),
        ):
            with self.assertRaises(server.HTTPException):
                await server._act_locked(
                    server.ActRequest(action="goto", url="https://example.com/start")
                )

        page.route.assert_awaited_once()
        page.unroute.assert_awaited_once()


if __name__ == "__main__":
    unittest.main()
