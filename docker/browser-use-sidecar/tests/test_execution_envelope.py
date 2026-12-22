import sys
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
    def test_accepts_valid_envelope_and_returns_verified_identity(self):
        verifier = ExecutionEnvelopeVerifier(SECRET)
        result = verifier.verify_and_consume(
            make_envelope(),
            expected_capability="browser.navigate",
            expected_operation_id="f" * 32,
            payload=PAYLOAD,
            now_ms=1_010_000,
        )
        self.assertEqual(result["agentId"], "agent-1")
        self.assertEqual(result["operationId"], "f" * 32)
        self.assertEqual(result["sessionGeneration"], 1)
        self.assertEqual(result["argsDigest"], payload_digest(PAYLOAD))

    def test_rejects_replay_of_consumed_grant(self):
        verifier = ExecutionEnvelopeVerifier(SECRET)
        envelope = make_envelope()
        verifier.verify_and_consume(
            envelope,
            expected_capability="browser.navigate",
                expected_operation_id="f" * 32,
            payload=PAYLOAD,
            now_ms=1_010_000,
        )
        with self.assertRaisesRegex(EnvelopeError, "already been consumed"):
            verifier.verify_and_consume(
                envelope,
                expected_capability="browser.navigate",
                expected_operation_id="f" * 32,
                payload=PAYLOAD,
                now_ms=1_010_001,
            )

    def test_rejects_operation_id_substitution(self):
        verifier = ExecutionEnvelopeVerifier(SECRET)
        with self.assertRaisesRegex(EnvelopeError, "operation id"):
            verifier.verify_and_consume(
                make_envelope(),
                expected_capability="browser.navigate",
                expected_operation_id="0" * 32,
                payload=PAYLOAD,
                now_ms=1_010_000,
            )

    def test_rejects_payload_or_capability_substitution(self):
        verifier = ExecutionEnvelopeVerifier(SECRET)
        with self.assertRaisesRegex(EnvelopeError, "payload"):
            verifier.verify_and_consume(
                make_envelope(),
                expected_capability="browser.navigate",
                expected_operation_id="f" * 32,
                payload={**PAYLOAD, "url": "https://other.example/"},
                now_ms=1_010_000,
            )
        with self.assertRaisesRegex(EnvelopeError, "capability"):
            verifier.verify_and_consume(
                make_envelope(),
                expected_capability="browser.raw.act",
                expected_operation_id="f" * 32,
                payload=PAYLOAD,
                now_ms=1_010_000,
            )

    def test_rejects_expired_and_overlong_envelopes(self):
        verifier = ExecutionEnvelopeVerifier(SECRET)
        with self.assertRaisesRegex(EnvelopeError, "expired"):
            verifier.verify_and_consume(
                make_envelope(expires_at=1_005_000),
                expected_capability="browser.navigate",
                expected_operation_id="f" * 32,
                payload=PAYLOAD,
                now_ms=1_010_000,
            )
        with self.assertRaisesRegex(EnvelopeError, "lifetime"):
            verifier.verify_and_consume(
                make_envelope(expires_at=1_100_000),
                expected_capability="browser.navigate",
                expected_operation_id="f" * 32,
                payload=PAYLOAD,
                now_ms=1_010_000,
            )

    def test_rejects_stale_session_generation(self):
        verifier = ExecutionEnvelopeVerifier(SECRET)
        verifier.verify_and_consume(
            make_envelope(grant_id="c" * 32, generation=3),
            expected_capability="browser.navigate",
                expected_operation_id="f" * 32,
            payload=PAYLOAD,
            now_ms=1_010_000,
        )
        with self.assertRaisesRegex(EnvelopeError, "generation is stale"):
            verifier.verify_and_consume(
                make_envelope(grant_id="d" * 32, generation=2),
                expected_capability="browser.navigate",
                expected_operation_id="f" * 32,
                payload=PAYLOAD,
                now_ms=1_010_001,
            )

    def test_rejects_invalid_signature_and_unconfigured_authority(self):
        verifier = ExecutionEnvelopeVerifier(SECRET)
        envelope = make_envelope()
        envelope["agentId"] = "forged-agent"
        with self.assertRaisesRegex(EnvelopeError, "signature"):
            verifier.verify_and_consume(
                envelope,
                expected_capability="browser.navigate",
                expected_operation_id="f" * 32,
                payload=PAYLOAD,
                now_ms=1_010_000,
            )
        with self.assertRaisesRegex(EnvelopeError, "not configured"):
            ExecutionEnvelopeVerifier("").verify_and_consume(
                make_envelope(grant_id="e" * 32),
                expected_capability="browser.navigate",
                expected_operation_id="f" * 32,
                payload=PAYLOAD,
                now_ms=1_010_000,
            )


if __name__ == "__main__":
    unittest.main()
