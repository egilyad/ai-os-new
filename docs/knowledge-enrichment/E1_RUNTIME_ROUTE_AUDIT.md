# E1 runtime route audit

## Source inspection, not live verification

- `src/kernel/services/embedding-service.ts`: `embed` filters candidates by exact
  `opts.providerId` when supplied; without it, it tries registered providers in
  order, including after errors. A pinned ID limits this service's selection,
  not necessarily the behavior inside a provider.
- `src/kernel/contracts/embedding.ts`: providers expose id, isAvailable and
  embed; result includes provider. Availability is not proof of zero cost.
- `src/kernel/services/llm-client-service.ts`: chat selects explicit provider
  and model or defaults. Key resolution occurs inside chat; do not invoke it
  merely to inspect configuration.
- `src/kernel/services/provider-adapter-registry.ts` and
  `src/llm/registry/adapter-factory.ts`: separate fallback composites can be
  created. Supported providers are not configured providers; a provider ID
  alone is not a billing guarantee.

## Safe inspection boundary

No live runtime was accessed by this audit. Do not dump IndexedDB, localStorage,
service instances, adapter objects, key services, environment variables or
request headers. Do not invoke health checks, model listing, embedding or chat
as a configuration-only check. These may perform network requests.

A future read-only runtime export should use an explicit allowlist of fields:
role, provider ID, model ID, enabled flag, configured flag (boolean only),
and configured fallback provider/model IDs. Never serialize whole objects.
The configured flag must be obtained through a documented boolean-only
interface, if one exists; otherwise report unknown. Do not read a key to
derive it. A model ID or configured flag does not establish free-tier status.

The existing offline `runtime_preflight.py` accepts manually supplied metadata
only. It does not inspect the running application. No verified public runtime
export path has yet been established by this audit. Do not use guessed globals
or private fields as a substitute.

## Pilot execution requirements

1. Obtain actual runtime role configuration through a verified read-only
   interface, or manually inspect non-secret settings. Record unknowns.
2. Verify the exact provider/model and account tier separately; no automatic
   inference of zero cost from provider name. If billing status is unknown,
   block live execution.
3. For embeddings pass an explicit providerId and inspect the selected
   provider's internal routing before use. Hash embeddings do not satisfy P3.
4. For LLM calls pin provider and model, and verify the actual adapter chain
   has no unapproved fallback. A pinned outer provider is insufficient if
   the adapter itself is composite. Fail closed on errors.
5. Require an explicit allowlist of approved zero-cost routes for all
   downstream calls, including retries and key rotation. No paid fallback.
   Verify this with offline mocks before any separately authorized live run.

## Status

P1/P2/P3 remain unverified in the running OS. P2 independence and P3 real
embeddings remain open. No live requests made. No production code changed.
E1 remains in progress; E2 is NO-GO.
