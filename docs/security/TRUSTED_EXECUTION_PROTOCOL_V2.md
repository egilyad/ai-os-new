# Trusted Execution Protocol v2 — Protocol Foundation

Status: Phase A implementation slice. This document describes contracts and
canonicalization only; it does not claim that any production executor is gated.

## Scope

Phase A establishes shared TypeScript/Python protocol primitives:

- RFC 8785 JSON Canonicalization Scheme (JCS).
- SHA-256 digests over canonical UTF-8 bytes.
- Shared golden vectors.
- Transport-neutral caller, capability, request, grant, approval, event and
  result contracts.

The existing Browser Execution Envelope v1 and its serializer remain unchanged.
No Browser, MCP, Plugin, Computer Use or production dispatch path is modified.

## Canonicalization and digests

For any JSON value:

    canonicalBytes = UTF8(JCS(value))
    digest = lowercaseHex(SHA256(canonicalBytes))

Payload digest and approval binding digest are distinct values and must be
computed over their respective complete objects. Missing fields are not
equivalent to fields containing null.

JCS input must be valid JSON data. Reject undefined, NaN, infinities, unsafe
integer values, cycles, sparse arrays, accessors, unsupported object types and
malformed Unicode. Do not silently coerce or omit values.

## Grant v2 signing representation

The Grant contract carries an explicit protocol identifier, version, algorithm,
key identifier, audience, exact capability/resource/operation binding, caller
and session binding, timestamps, nonce and signature.

The signing adapter must define a domain-separated canonical representation
of every field except signature. The exact signing prefix and encoding are
reserved for the Grant Authority implementation phase; they must not be
independently guessed by individual executors.

Ed25519 is the target for independently verifiable executors. HMAC-SHA256 is
retained only as a compatibility algorithm for the existing local prototype.
Phase A defines the algorithm field but does not issue or verify production
grants.

## Compatibility

- Browser Execution Envelope v1 is not silently upgraded or reinterpreted.
- The v2 contracts are additive.
- Existing v1 golden vectors remain authoritative for v1.
- New v2 digest calculations use the JCS module and shared vectors.

## Verification

TypeScript and Python tests consume the same
src/kernel/utils/jcs-golden-vectors.json file. The vectors cover object key
ordering (including integer-like keys), UTF-16 key ordering, ECMAScript number
serialization and JSON string escaping.

Python dependency: rfc8785>=0.1.4,<1 in the Sidecar requirements.

## Explicit non-goals

- No DI registration.
- No production Grant issuer or verifier.
- No changes to approval lifecycle or trusted identity.
- No wiring into Sidecar HTTP mutation routes.
- No MCP, Plugin, Browser or Computer Use migration.
