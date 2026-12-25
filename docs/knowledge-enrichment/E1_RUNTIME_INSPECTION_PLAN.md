# E1 runtime inspection plan

## Verified in source, not in the running OS

- `SettingsService.getSettings()` is a settings getter. Defaults in
  `src/kernel/services/settings-service.ts` include fallbackEnabled=true and
  fallbackChains containing openrouter and openai. Saved settings may differ.
- `ConfigService.getLlm()` returns LLM configuration (retry, cache, pricing,
  etc.); it is NOT an analyst/judge model selector.
- `ServicesConfigSection.memory.providerEmbeddings` is optional and contains
  enabled, provider, model, optional baseUrl and dimensions. Do not export
  baseUrl: it could contain sensitive data. Its presence is not proof of
  a working provider or a free route.
- The embedding service's provider list and the model selection for each
  role need separate inspection. No role-to-model mapping or safe global
  runtime accessor has yet been established by this audit.

## Next inspection

Find the existing dependency-injection access path and the actual role
selection code before writing an exporter. Do not assume a browser global
or inspect private fields. Only project an explicit set of non-secret
fields; never serialize settings or service instances wholesale. Do not
call getKeys, health checks, model listing, chat or embed to inspect state.

For embeddings, inspect only enabled/provider/model/dimensions from the
specific configuration section. Report missing fields as unknown. For
analyst and judge, locate their actual role configuration; do not substitute
LLM defaults. Determine fallback chains separately, including inner adapters.

No provider is approved by name alone. Free-tier eligibility and absence of
paid routing require separate verification. Unknown means block live runs.
A configured flag must remain unknown unless a documented boolean-only
interface exists. No keys, URLs, tokens or raw settings in the export.

## Status

Source audit only; no access to the user's running OS. P1/P2/P3 unverified.
No live calls, no production changes. E1 in progress; E2 NO-GO.
