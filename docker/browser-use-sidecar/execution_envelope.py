"""Signed, one-use Browser Execution Envelope verification for the Sidecar.

The HMAC key and SQLite replay journal are authority-side secrets/state. Neither
may be exposed to browser JavaScript or the ordinary sidecar bearer token.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import re
import sqlite3
import time
from pathlib import Path
from typing import Any

_ENVELOPE_FIELDS = {
    "version", "grantId", "operationId", "capability", "argsDigest",
    "agentId", "runId", "invocationId", "sessionId", "sessionGeneration",
    "issuedAt", "expiresAt", "proof",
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
            value, ensure_ascii=False, sort_keys=True,
            separators=(",", ":"), allow_nan=False,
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
        secret.encode("utf-8"), envelope_signing_bytes(envelope), hashlib.sha256
    ).hexdigest()


class ExecutionEnvelopeVerifier:
    """Verifies envelopes and durably consumes grants/session generations in SQLite."""

    def __init__(self, secret: str | None = None, replay_db_path: str | None = None) -> None:
        self._secret = secret
        self._replay_db_path = replay_db_path or os.environ.get(
            "BROWSER_EXECUTION_REPLAY_DB", ""
        )

    def _get_secret(self) -> str:
        secret = self._secret if self._secret is not None else os.environ.get(
            "BROWSER_EXECUTION_HMAC_KEY", ""
        )
        if len(secret.encode("utf-8")) < 32:
            raise EnvelopeError("execution envelope authority is not configured")
        return secret

    def _connect_replay_db(self) -> sqlite3.Connection:
        if not self._replay_db_path:
            raise EnvelopeError("durable execution replay store is not configured")
        db_path = Path(self._replay_db_path).expanduser().resolve()
        try:
            db_path.parent.mkdir(parents=True, exist_ok=True)
            connection = sqlite3.connect(str(db_path), timeout=5.0, isolation_level=None)
            connection.execute("PRAGMA busy_timeout = 5000")
            connection.execute("PRAGMA journal_mode = WAL")
            connection.execute("PRAGMA synchronous = FULL")
            connection.execute("""
                CREATE TABLE IF NOT EXISTS consumed_grants (
                    grant_id TEXT PRIMARY KEY,
                    expires_at INTEGER NOT NULL
                )
            """)
            connection.execute("""
                CREATE TABLE IF NOT EXISTS session_generations (
                    session_id TEXT PRIMARY KEY,
                    generation INTEGER NOT NULL
                )
            """)
            return connection
        except (OSError, sqlite3.Error) as exc:
            raise EnvelopeError("durable execution replay store is unavailable") from exc

    def _consume_durably(self, grant_id: str, expires_at: int, session_id: str,
                         generation: int, now: int) -> None:
        connection = self._connect_replay_db()
        try:
            connection.execute("BEGIN IMMEDIATE")
            connection.execute("DELETE FROM consumed_grants WHERE expires_at <= ?", (now,))
            count = connection.execute(
                "SELECT COUNT(*) FROM consumed_grants"
            ).fetchone()[0]
            if count >= _REPLAY_LIMIT:
                raise EnvelopeError("execution replay guard is at capacity")

            existing = connection.execute(
                "SELECT expires_at FROM consumed_grants WHERE grant_id = ?",
                (grant_id,),
            ).fetchone()
            if existing is not None:
                raise EnvelopeError("execution grant has already been consumed")

            current = connection.execute(
                "SELECT generation FROM session_generations WHERE session_id = ?",
                (session_id,),
            ).fetchone()
            if current is not None and generation < current[0]:
                raise EnvelopeError("execution session generation is stale")

            connection.execute(
                "INSERT INTO consumed_grants(grant_id, expires_at) VALUES (?, ?)",
                (grant_id, expires_at),
            )
            connection.execute("""
                INSERT INTO session_generations(session_id, generation) VALUES (?, ?)
                ON CONFLICT(session_id) DO UPDATE SET generation =
                    MAX(session_generations.generation, excluded.generation)
            """, (session_id, generation))
            connection.execute("COMMIT")
        except EnvelopeError:
            try:
                connection.execute("ROLLBACK")
            except sqlite3.Error:
                pass
            raise
        except sqlite3.Error as exc:
            try:
                connection.execute("ROLLBACK")
            except sqlite3.Error:
                pass
            raise EnvelopeError("durable execution replay store transaction failed") from exc
        finally:
            connection.close()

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
        if any(not isinstance(envelope.get(key), str) or not envelope[key]
               for key in string_fields):
            raise EnvelopeError("execution envelope identity is incomplete")
        if not _HEX_32.fullmatch(envelope["grantId"]):
            raise EnvelopeError("execution grant id is invalid")
        if not _HEX_32.fullmatch(envelope["operationId"]):
            raise EnvelopeError("execution operation id is invalid")
        if not _HEX_64.fullmatch(envelope["argsDigest"]):
            raise EnvelopeError("execution argument digest is invalid")
        if not _HEX_64.fullmatch(envelope["proof"]):
            raise EnvelopeError("execution envelope proof is invalid")
        if (not isinstance(envelope.get("sessionGeneration"), int)
                or isinstance(envelope["sessionGeneration"], bool)
                or envelope["sessionGeneration"] < 1):
            raise EnvelopeError("execution session generation is invalid")
        for key in ("issuedAt", "expiresAt"):
            if not isinstance(envelope.get(key), int) or isinstance(envelope[key], bool):
                raise EnvelopeError("execution envelope timestamp is invalid")

        if envelope["capability"] != expected_capability:
            raise EnvelopeError("execution capability does not match endpoint")
        if (not isinstance(expected_operation_id, str)
                or not hmac.compare_digest(envelope["operationId"], expected_operation_id)):
            raise EnvelopeError("execution operation id does not match request")
        digest = payload_digest(payload)
        if not hmac.compare_digest(envelope["argsDigest"], digest):
            raise EnvelopeError("execution payload does not match approved binding")

        expected_proof = sign_envelope(envelope, self._get_secret())
        if not hmac.compare_digest(envelope["proof"], expected_proof):
            raise EnvelopeError("execution envelope signature is invalid")

        now = int(time.time() * 1000) if now_ms is None else now_ms
        issued_at, expires_at = envelope["issuedAt"], envelope["expiresAt"]
        if issued_at > now + _CLOCK_SKEW_MS:
            raise EnvelopeError("execution envelope is not yet valid")
        if expires_at <= now or expires_at <= issued_at or expires_at - issued_at > _MAX_TTL_MS:
            raise EnvelopeError("execution envelope has expired or has an invalid lifetime")

        self._consume_durably(
            envelope["grantId"], expires_at, envelope["sessionId"],
            envelope["sessionGeneration"], now,
        )
        return {
            "grantId": envelope["grantId"],
            "operationId": envelope["operationId"],
            "capability": expected_capability,
            "agentId": envelope["agentId"],
            "runId": envelope["runId"],
            "invocationId": envelope["invocationId"],
            "sessionId": envelope["sessionId"],
            "sessionGeneration": envelope["sessionGeneration"],
            "argsDigest": digest,
        }
