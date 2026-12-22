"""Signed, one-use Browser Execution Envelope verification for the Sidecar.

The shared HMAC key is an execution-authority secret, not the ordinary
BROWSER_USE_TOKEN. Keep it in the local secret store / process environment.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import re
import threading
import time
from typing import Any

_ENVELOPE_FIELDS = {
    "version",
    "grantId",
    "operationId",
    "capability",
    "argsDigest",
    "agentId",
    "runId",
    "invocationId",
    "sessionId",
    "sessionGeneration",
    "issuedAt",
    "expiresAt",
    "proof",
}
_HEX_64 = re.compile(r"^[a-f0-9]{64}$")
_HEX_32 = re.compile(r"^[a-f0-9]{32}$")
_MAX_TTL_MS = 60_000
_CLOCK_SKEW_MS = 5_000
_REPLAY_LIMIT = 10_000


class EnvelopeError(ValueError):
    """An execution envelope is invalid, expired, stale, or already consumed."""


def canonical_json(value: Any) -> bytes:
    """Canonical JSON shared with the TypeScript authority implementation."""
    try:
        return json.dumps(
            value,
            ensure_ascii=False,
            sort_keys=True,
            separators=(",", ":"),
            allow_nan=False,
        ).encode("utf-8")
    except (TypeError, ValueError) as exc:
        raise EnvelopeError("execution payload is not canonical JSON") from exc


def payload_digest(payload: Any) -> str:
    return hashlib.sha256(canonical_json(payload)).hexdigest()


def envelope_signing_bytes(envelope: dict[str, Any]) -> bytes:
    unsigned = {key: value for key, value in envelope.items() if key != "proof"}
    return canonical_json(unsigned)


def sign_envelope(envelope: dict[str, Any], secret: str) -> str:
    """Helper for authority-side tests and protocol parity checks."""
    if len(secret.encode("utf-8")) < 32:
        raise EnvelopeError("execution signing key must contain at least 32 bytes")
    return hmac.new(
        secret.encode("utf-8"),
        envelope_signing_bytes(envelope),
        hashlib.sha256,
    ).hexdigest()


class ExecutionEnvelopeVerifier:
    """Verifies signatures, exact payload binding, TTL, generation and one-use IDs."""

    def __init__(self, secret: str | None = None) -> None:
        self._secret = secret
        self._lock = threading.Lock()
        self._consumed: dict[str, int] = {}
        self._session_generations: dict[str, int] = {}

    def _get_secret(self) -> str:
        secret = self._secret if self._secret is not None else os.environ.get(
            "BROWSER_EXECUTION_HMAC_KEY", ""
        )
        if len(secret.encode("utf-8")) < 32:
            raise EnvelopeError("execution envelope authority is not configured")
        return secret

    def verify_and_consume(
        self,
        envelope: Any,
        *,
        expected_capability: str,
        expected_operation_id: str,
        payload: Any,
        now_ms: int | None = None,
    ) -> dict[str, Any]:
        if not isinstance(envelope, dict) or set(envelope) != _ENVELOPE_FIELDS:
            raise EnvelopeError("execution envelope shape is invalid")

        if envelope.get("version") != 1:
            raise EnvelopeError("unsupported execution envelope version")

        string_fields = (
            "grantId", "operationId", "capability", "argsDigest", "agentId",
            "runId", "invocationId", "sessionId", "proof",
        )
        if any(not isinstance(envelope.get(key), str) or not envelope[key] for key in string_fields):
            raise EnvelopeError("execution envelope identity is incomplete")
        if not _HEX_32.fullmatch(envelope["grantId"]):
            raise EnvelopeError("execution grant id is invalid")
        if not _HEX_32.fullmatch(envelope["operationId"]):
            raise EnvelopeError("execution operation id is invalid")
        if not _HEX_64.fullmatch(envelope["argsDigest"]):
            raise EnvelopeError("execution argument digest is invalid")
        if not _HEX_64.fullmatch(envelope["proof"]):
            raise EnvelopeError("execution envelope proof is invalid")
        if not isinstance(envelope.get("sessionGeneration"), int) or isinstance(envelope["sessionGeneration"], bool) or envelope["sessionGeneration"] < 1:
            raise EnvelopeError("execution session generation is invalid")
        for key in ("issuedAt", "expiresAt"):
            if not isinstance(envelope.get(key), int) or isinstance(envelope[key], bool):
                raise EnvelopeError("execution envelope timestamp is invalid")

        if envelope["capability"] != expected_capability:
            raise EnvelopeError("execution capability does not match endpoint")
        if not isinstance(expected_operation_id, str) or not hmac.compare_digest(
            envelope["operationId"], expected_operation_id
        ):
            raise EnvelopeError("execution operation id does not match request")
        digest = payload_digest(payload)
        if not hmac.compare_digest(envelope["argsDigest"], digest):
            raise EnvelopeError("execution payload does not match approved binding")

        secret = self._get_secret()
        expected_proof = sign_envelope(envelope, secret)
        if not hmac.compare_digest(envelope["proof"], expected_proof):
            raise EnvelopeError("execution envelope signature is invalid")

        now = int(time.time() * 1000) if now_ms is None else now_ms
        issued_at = envelope["issuedAt"]
        expires_at = envelope["expiresAt"]
        if issued_at > now + _CLOCK_SKEW_MS:
            raise EnvelopeError("execution envelope is not yet valid")
        if expires_at <= now or expires_at <= issued_at or expires_at - issued_at > _MAX_TTL_MS:
            raise EnvelopeError("execution envelope has expired or has an invalid lifetime")

        grant_id = envelope["grantId"]
        session_id = envelope["sessionId"]
        generation = envelope["sessionGeneration"]

        with self._lock:
            # Expired replay records can be discarded; live grant IDs remain one-use.
            for key, expiry in list(self._consumed.items()):
                if expiry <= now:
                    self._consumed.pop(key, None)
            if grant_id in self._consumed:
                raise EnvelopeError("execution grant has already been consumed")
            if len(self._consumed) >= _REPLAY_LIMIT:
                raise EnvelopeError("execution replay guard is at capacity")

            current_generation = self._session_generations.get(session_id, 0)
            if generation < current_generation:
                raise EnvelopeError("execution session generation is stale")
            self._session_generations[session_id] = generation
            self._consumed[grant_id] = expires_at

        return {
            "grantId": grant_id,
            "operationId": envelope["operationId"],
            "capability": expected_capability,
            "agentId": envelope["agentId"],
            "runId": envelope["runId"],
            "invocationId": envelope["invocationId"],
            "sessionId": session_id,
            "sessionGeneration": generation,
            "argsDigest": digest,
        }
