# E1 embedding inspection

## Source findings

- `src/kernel/service-registration/phase75-provider-embeddings.ts` constructs
  `embeddingService` from `CONFIG.services.memory.providerEmbeddings`.
- `src/kernel/services/memory/provider-embedding-service.ts` exposes
  `describe()`: model and dimensions only, or an empty object when disabled.
- Its `isAvailable()` calls `resolveApiKey` when enabled and configured.
  The registered resolver selects from the key pool. Do not use it for
  key-free diagnostics. `embed()` also resolves a key and performs a request.
- The provider configuration includes enabled, provider, model, dimensions
  and optional baseUrl. The latter must not be exported.
- `src/kernel/services/llm-client-service.ts` resolves a key inside chat;
  chat is not a configuration inspection method.

## Candidate inspection boundary

The source-level CONFIG object is a candidate for reading only the four
allowlisted embedding fields in an already initialized application. This is
not yet a verified user-facing runtime export. Check initialization and the
actual configuration source before relying on it. Do not expose CONFIG or
the container globally, serialize whole objects, or call key services.
The DI container may instantiate lazy services on lookup; avoid resolving
services merely to inspect configuration.

For analyst/judge, the role-to-model mapping and effective routing remain
unresolved. Do not substitute a default model for a role assignment.

## Gate

No runtime data collected. A configured embedding model is not proof of
free usage, availability, or an approved endpoint. P1/P2/P3 remain open;
E2 remains NO-GO. No network calls or production changes.
