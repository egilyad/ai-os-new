"""Bounded, unauthenticated HTTPS fetcher for the E1 pilot only.

Security properties:
- HTTPS on the default port only; no credentials, cookies, auth headers or proxy.
- DNS answers are checked and the connection is pinned to a globally routable IP.
- Redirects are followed manually and revalidated.
- GET only; bounded response size and timeout; no JavaScript or page instructions execute.
- Text/HTML only. This is not a production OS fetch adapter.
"""
from __future__ import annotations

import http.client
import ipaddress
import socket
import ssl
from html.parser import HTMLParser
from typing import Callable
from urllib.parse import urljoin, urlsplit


MAX_URL_LENGTH = 2048
DEFAULT_MAX_BYTES = 2 * 1024 * 1024
DEFAULT_TIMEOUT_SECONDS = 15
DEFAULT_MAX_REDIRECTS = 3
_ALLOWED_CONTENT_TYPES = {"text/html", "text/plain", "application/xhtml+xml"}
_REDIRECT_STATUSES = {301, 302, 303, 307, 308}


class _PinnedHTTPSConnection(http.client.HTTPSConnection):
    def __init__(self, host: str, ip: str, timeout: float):
        super().__init__(host=host, port=443, timeout=timeout, context=ssl.create_default_context())
        self._pinned_ip = ip

    def connect(self) -> None:
        raw_socket = socket.create_connection((self._pinned_ip, self.port), self.timeout)
        self.sock = self._context.wrap_socket(raw_socket, server_hostname=self.host)


def _resolve_public_ip(host: str, resolver: Callable = socket.getaddrinfo) -> str:
    try:
        literal = ipaddress.ip_address(host)
        if not literal.is_global:
            raise ValueError("URL host resolves to a non-public IP address")
        return str(literal)
    except ValueError as error:
        if "non-public" in str(error):
            raise
    try:
        records = resolver(host, 443, type=socket.SOCK_STREAM)
    except OSError as error:
        raise ValueError(f"Could not resolve public host: {host}") from error
    addresses = []
    for record in records:
        address = record[4][0]
        ip = ipaddress.ip_address(address.split("%", 1)[0])
        if not ip.is_global:
            raise ValueError("URL host resolves to a non-public IP address")
        addresses.append(str(ip))
    if not addresses:
        raise ValueError(f"No address records for host: {host}")
    return addresses[0]


def validate_public_https_url(url: str, resolver: Callable = socket.getaddrinfo) -> tuple[str, str, str]:
    if not isinstance(url, str) or not url or len(url) > MAX_URL_LENGTH:
        raise ValueError("URL is empty or exceeds the maximum length")
    parsed = urlsplit(url.strip())
    if parsed.scheme.lower() != "https":
        raise ValueError("Only HTTPS URLs are allowed")
    if not parsed.hostname or parsed.username or parsed.password:
        raise ValueError("URL must contain a public host and no embedded credentials")
    try:
        port = parsed.port
    except ValueError as error:
        raise ValueError("Invalid URL port") from error
    if port not in (None, 443):
        raise ValueError("Only the default HTTPS port is allowed")
    host = parsed.hostname.encode("idna").decode("ascii").lower().rstrip(".")
    ip = _resolve_public_ip(host, resolver)
    path = parsed.path or "/"
    if parsed.query:
        path += "?" + parsed.query
    return host, ip, path


class _VisibleTextParser(HTMLParser):
    _BLOCK_TAGS = {"address", "article", "br", "div", "h1", "h2", "h3", "h4", "li", "p", "section", "tr"}
    _IGNORED_TAGS = {"script", "style", "noscript", "template", "svg"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []
        self._ignored_depth = 0

    def handle_starttag(self, tag: str, attrs) -> None:
        if tag in self._IGNORED_TAGS:
            self._ignored_depth += 1
        elif not self._ignored_depth and tag in self._BLOCK_TAGS:
            self.parts.append("\n")

    def handle_endtag(self, tag: str) -> None:
        if tag in self._IGNORED_TAGS and self._ignored_depth:
            self._ignored_depth -= 1
        elif not self._ignored_depth and tag in self._BLOCK_TAGS:
            self.parts.append("\n")

    def handle_data(self, data: str) -> None:
        if not self._ignored_depth:
            self.parts.append(data)

    def text(self) -> str:
        return " ".join(" ".join(self.parts).split())


def _decode_text(body: bytes, content_type: str) -> str:
    charset = "utf-8"
    for item in content_type.split(";")[1:]:
        key, separator, value = item.strip().partition("=")
        if separator and key.lower() == "charset":
            charset = value.strip().strip('"') or "utf-8"
            break
    try:
        return body.decode(charset, errors="replace")
    except LookupError:
        return body.decode("utf-8", errors="replace")


def _extract_text(body: bytes, content_type: str) -> str:
    decoded = _decode_text(body, content_type)
    media_type = content_type.split(";", 1)[0].strip().lower()
    if media_type == "text/plain":
        return " ".join(decoded.split())
    parser = _VisibleTextParser()
    parser.feed(decoded)
    parser.close()
    return parser.text()


def fetch_public_page(
    url: str,
    *,
    max_bytes: int = DEFAULT_MAX_BYTES,
    timeout: float = DEFAULT_TIMEOUT_SECONDS,
    max_redirects: int = DEFAULT_MAX_REDIRECTS,
    resolver: Callable = socket.getaddrinfo,
    connection_factory: Callable | None = None,
) -> dict[str, str | int]:
    """Fetch one public text/HTML page and return a bounded text snapshot."""
    if max_bytes < 1 or timeout <= 0 or max_redirects < 0:
        raise ValueError("Invalid fetch limits")
    current_url = url
    factory = connection_factory or (lambda host, ip, limit: _PinnedHTTPSConnection(host, ip, limit))

    for redirect_count in range(max_redirects + 1):
        host, ip, path = validate_public_https_url(current_url, resolver)
        connection = factory(host, ip, timeout)
        try:
            connection.request("GET", path, headers={
                "Host": host,
                "User-Agent": "SuperAgents-KGD-E1-Pilot/1.0",
                "Accept": "text/html, text/plain, application/xhtml+xml",
                "Accept-Encoding": "identity",
                "Connection": "close",
            })
            response = connection.getresponse()
            status = int(response.status)
            if status in _REDIRECT_STATUSES:
                location = response.getheader("Location")
                response.read(1024)
                if not location or redirect_count >= max_redirects:
                    raise ValueError("Redirect limit reached or Location header missing")
                current_url = urljoin(current_url, location)
                continue
            if status < 200 or status >= 300:
                raise ValueError(f"Page fetch returned HTTP {status}")
            content_type = response.getheader("Content-Type") or ""
            media_type = content_type.split(";", 1)[0].strip().lower()
            if media_type not in _ALLOWED_CONTENT_TYPES:
                raise ValueError(f"Unsupported content type: {media_type or 'missing'}")
            encoding = (response.getheader("Content-Encoding") or "identity").lower()
            if encoding not in ("", "identity"):
                raise ValueError("Compressed responses are not accepted by the pilot fetcher")
            content_length = response.getheader("Content-Length")
            if content_length:
                try:
                    if int(content_length) > max_bytes:
                        raise ValueError("Page exceeds the maximum response size")
                except ValueError as error:
                    if "maximum response size" in str(error):
                        raise
                    raise ValueError("Invalid Content-Length header") from error
            body = response.read(max_bytes + 1)
            if len(body) > max_bytes:
                raise ValueError("Page exceeds the maximum response size")
            text = _extract_text(body, content_type)
            if not text:
                raise ValueError("Page contains no extractable text")
            return {
                "url": current_url,
                "host": host,
                "status": status,
                "content_type": media_type,
                "text": text[:200_000],
            }
        finally:
            connection.close()
    raise ValueError("Redirect limit reached")
