import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from execution_envelope import (
    EnvelopeError,
    ExecutionEnvelopeVerifier,
    payload_digest,
    sign_envelope,
)

SECRET = "test-execution-authority-key-32-bytes-minimum"
PAYLOAD = {
    "action": "goto",
    "url": "https://example.com/",
    "allowedDomains": ["example.com"],
}


def make_envelope(
    *,
    grant_id="a" * 32,
    capability="browser.navigate",
    operation_id="f" * 32,
    payload=PAYLOAD,
    generation=1,
    issued_at=1_000_000,
    expires_at=1_030_000,
):
    envelope = {
        "version": 1,
        "grantId": grant_id,
        "operationId": operation_id,
        "capability": capability,
        "argsDigest": payload_digest(payload),
        "agentId": "agent-1",
        "runId": "run-1",
        "invocationId": "invoke-1",
        "sessionId": "b" * 32,
        "sessionGeneration": generation,
        "issuedAt": issued_at,
        "expiresAt": expires_at,
        "proof": "",
    }
    envelope["proof"] = sign_envelope(envelope, SECRET)
    return envelope


class ExecutionEnvelopeTests(unittest.TestCase):
    def test_cross_language_hmac_golden_vector(self):
        secret = bytes(range(32)).hex()
        payload = {
            "action": "goto",
            "url": "https://example.com/",
            "allowedDomains": ["example.com"],
        }
        envelope = {
            "version": 1,
            "grantId": "a" * 32,
            "operationId": "f" * 32,
            "capability": "browser.navigate",
            "argsDigest": payload_digest(payload),
            "agentId": "agent-1",
            "runId": "run-1",
            "invocationId": "invoke-1",
            "sessionId": "b" * 32,
            "sessionGeneration": 1,
            "issuedAt": 1_000_000,
            "expiresAt": 1_030_000,
            "proof": "",
        }
        self.assertEqual(
            envelope["argsDigest"],
            "532e472fc17f859abc71bba297bf79db9a468f8c997f3cc8e52928802a4735cb",
        )
        self.assertEqual(
            sign_envelope(envelope, secret),
            "a04a743c39595a2182659337dcef459a15141e1220f9c83117b4d2f154e2ec40",
        )
        envelope["proof"] = sign_envelope(envelope, secret)
        verified = ExecutionEnvelopeVerifier(secret, self.db_path).verify_and_consume(
            envelope,
            expected_capability="browser.navigate",
            expected_operation_id="f" * 32,
            payload=payload,
            now_ms=1_010_000,
        )
        self.assertEqual(verified["operationId"], "f" * 32)

    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.db_path = str(Path(self.temp_dir.name) / "replay.sqlite3")

    def tearDown(self):
        self.temp_dir.cleanup()

    def verifier(self):
        return ExecutionEnvelopeVerifier(SECRET, self.db_path)

    def verify(self, verifier, envelope, *, operation_id="f" * 32,
               payload=PAYLOAD, now_ms=1_010_000):
        return verifier.verify_and_consume(
            envelope,
            expected_capability="browser.navigate",
            expected_operation_id=operation_id,
            payload=payload,
            now_ms=now_ms,
        )

    def test_accepts_valid_envelope_and_returns_verified_identity(self):
        result = self.verify(self.verifier(), make_envelope())
        self.assertEqual(result["agentId"], "agent-1")
        self.assertEqual(result["operationId"], "f" * 32)
        self.assertEqual(result["sessionGeneration"], 1)
        self.assertEqual(result["argsDigest"], payload_digest(PAYLOAD))

    def test_rejects_replay_even_after_verifier_restart(self):
        envelope = make_envelope()
        self.verify(self.verifier(), envelope)
        restarted_verifier = self.verifier()
        with self.assertRaisesRegex(EnvelopeError, "already been consumed"):
            self.verify(restarted_verifier, envelope, now_ms=1_010_001)

    def test_concurrent_consumption_has_exactly_one_winner(self):
        envelope = make_envelope()
        verifiers = [self.verifier(), self.verifier()]

        def attempt(verifier):
            try:
                self.verify(verifier, envelope)
                return "accepted"
            except EnvelopeError:
                return "rejected"

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(attempt, verifiers))
        self.assertEqual(results.count("accepted"), 1)
        self.assertEqual(results.count("rejected"), 1)

    def test_rejects_stale_generation_after_verifier_restart(self):
        self.verify(
            self.verifier(),
            make_envelope(grant_id="c" * 32, generation=3),
        )
        restarted_verifier = self.verifier()
        with self.assertRaisesRegex(EnvelopeError, "generation is stale"):
            self.verify(
                restarted_verifier,
                make_envelope(grant_id="d" * 32, generation=2),
                now_ms=1_010_001,
            )

    def test_rejects_operation_id_substitution(self):
        with self.assertRaisesRegex(EnvelopeError, "operation id"):
            self.verify(self.verifier(), make_envelope(), operation_id="0" * 32)

    def test_rejects_payload_or_capability_substitution(self):
        with self.assertRaisesRegex(EnvelopeError, "payload"):
            self.verify(
                self.verifier(), make_envelope(),
                payload={**PAYLOAD, "url": "https://other.example/"},
            )
        with self.assertRaisesRegex(EnvelopeError, "capability"):
            self.verifier().verify_and_consume(
                make_envelope(),
                expected_capability="browser.raw.act",
                expected_operation_id="f" * 32,
                payload=PAYLOAD,
                now_ms=1_010_000,
            )

    def test_rejects_expired_and_overlong_envelopes(self):
        with self.assertRaisesRegex(EnvelopeError, "expired"):
            self.verify(
                self.verifier(), make_envelope(expires_at=1_005_000)
            )
        with self.assertRaisesRegex(EnvelopeError, "lifetime"):
            self.verify(
                self.verifier(), make_envelope(expires_at=1_100_000)
            )

    def test_rejects_invalid_signature(self):
        envelope = make_envelope()
        envelope["agentId"] = "forged-agent"
        with self.assertRaisesRegex(EnvelopeError, "signature"):
            self.verify(self.verifier(), envelope)

    def test_fails_closed_without_durable_replay_store(self):
        with self.assertRaisesRegex(EnvelopeError, "replay store is not configured"):
            ExecutionEnvelopeVerifier(SECRET).verify_and_consume(
                make_envelope(),
                expected_capability="browser.navigate",
                expected_operation_id="f" * 32,
                payload=PAYLOAD,
                now_ms=1_010_000,
            )

    def test_fails_closed_when_replay_store_cannot_be_opened(self):
        invalid_path = str(Path(self.temp_dir.name) / "is-a-file" / "replay.sqlite3")
        Path(self.temp_dir.name, "is-a-file").write_text("not a directory")
        with self.assertRaisesRegex(EnvelopeError, "replay store is unavailable"):
            ExecutionEnvelopeVerifier(SECRET, invalid_path).verify_and_consume(
                make_envelope(),
                expected_capability="browser.navigate",
                expected_operation_id="f" * 32,
                payload=PAYLOAD,
                now_ms=1_010_000,
            )

    def test_rejects_unconfigured_signing_authority(self):
        with self.assertRaisesRegex(EnvelopeError, "authority is not configured"):
            ExecutionEnvelopeVerifier("", self.db_path).verify_and_consume(
                make_envelope(),
                expected_capability="browser.navigate",
                expected_operation_id="f" * 32,
                payload=PAYLOAD,
                now_ms=1_010_000,
            )


if __name__ == "__main__":
    unittest.main()
