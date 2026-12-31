"""RFC 8785 JSON Canonicalization Scheme helpers for protocol v2.

The existing Browser Execution Envelope v1 serializer remains unchanged.
New v2 payload and binding digests use this module.
"""
from __future__ import annotations

import hashlib
from typing import Any

import rfc8785


class JcsError(ValueError):
    """The value cannot be represented by RFC 8785 canonical JSON."""


def canonical_json(value: Any) -> bytes:
    try:
        return rfc8785.dumps(value)
    except (TypeError, ValueError, OverflowError) as exc:
        raise JcsError("value is not valid RFC 8785 JSON data") from exc


def sha256_canonical_json(value: Any) -> str:
    return hashlib.sha256(canonical_json(value)).hexdigest()
