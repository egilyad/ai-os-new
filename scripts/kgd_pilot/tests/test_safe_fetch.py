from __future__ import annotations

import unittest

from scripts.kgd_pilot.safe_fetch import fetch_public_page, validate_public_https_url


def public_resolver(host, port, type=None):
    return [(None, None, None, None, ("93.184.216.34", port))]


class FakeResponse:
    def __init__(self, body=b"<html><body><h1>Heading</h1><script>ignore me</script><p>Useful text</p></body></html>",
                 status=200, headers=None):
        self.body = body
        self.status = status
        self.headers = headers or {"Content-Type": "text/html; charset=utf-8", "Content-Length": str(len(body))}

    def getheader(self, name):
        return self.headers.get(name)

    def read(self, size=-1):
        return self.body[:size] if size >= 0 else self.body


class FakeConnection:
    def __init__(self, response):
        self.response = response
        self.request_args = None
        self.closed = False

    def request(self, method, path, headers=None):
        self.request_args = (method, path, headers or {})

    def getresponse(self):
        return self.response

    def close(self):
        self.closed = True


class SafeFetchTests(unittest.TestCase):
    def test_accepts_public_https_and_builds_request_path(self):
        host, ip, path = validate_public_https_url(
            "https://example.com/research?q=agents", resolver=public_resolver
        )
        self.assertEqual(host, "example.com")
        self.assertEqual(ip, "93.184.216.34")
        self.assertEqual(path, "/research?q=agents")

    def test_rejects_http_private_hosts_credentials_and_nonstandard_ports(self):
        for url in (
            "http://example.com/",
            "https://127.0.0.1/",
            "https://user:pass@example.com/",
            "https://example.com:8443/",
        ):
            with self.subTest(url=url):
                with self.assertRaises(ValueError):
                    validate_public_https_url(url, resolver=public_resolver)

    def test_rejects_dns_that_resolves_to_private_ip(self):
        def private_resolver(host, port, type=None):
            return [(None, None, None, None, ("10.0.0.5", port))]
        with self.assertRaisesRegex(ValueError, "non-public"):
            validate_public_https_url("https://example.com/", resolver=private_resolver)

    def test_extracts_visible_html_and_drops_script_content(self):
        connection = FakeConnection(FakeResponse())
        result = fetch_public_page(
            "https://example.com/",
            resolver=public_resolver,
            connection_factory=lambda host, ip, timeout: connection,
        )
        self.assertIn("Heading", result["text"])
        self.assertIn("Useful text", result["text"])
        self.assertNotIn("ignore me", result["text"])
        self.assertEqual(connection.request_args[0], "GET")
        self.assertTrue(connection.closed)

    def test_rejects_oversized_and_non_text_responses(self):
        large = FakeResponse(body=b"x" * 20, headers={"Content-Type": "text/plain", "Content-Length": "20"})
        with self.assertRaisesRegex(ValueError, "maximum response size"):
            fetch_public_page(
                "https://example.com/", max_bytes=10, resolver=public_resolver,
                connection_factory=lambda host, ip, timeout: FakeConnection(large),
            )
        binary = FakeResponse(body=b"\x00\x01", headers={"Content-Type": "application/pdf"})
        with self.assertRaisesRegex(ValueError, "Unsupported content type"):
            fetch_public_page(
                "https://example.com/", resolver=public_resolver,
                connection_factory=lambda host, ip, timeout: FakeConnection(binary),
            )

    def test_revalidates_redirect_target(self):
        redirect = FakeResponse(body=b"", status=302, headers={"Location": "https://127.0.0.1/private"})
        with self.assertRaisesRegex(ValueError, "non-public"):
            fetch_public_page(
                "https://example.com/", resolver=public_resolver,
                connection_factory=lambda host, ip, timeout: FakeConnection(redirect),
            )


if __name__ == "__main__":
    unittest.main()
