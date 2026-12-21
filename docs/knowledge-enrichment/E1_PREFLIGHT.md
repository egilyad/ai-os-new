# KGD + EK — E1 Pilot Preflight

**Date:** 2026-12-20  
**Branch:** `feat/component-registry-core`  
**Specification:** KGD/EK pack v1.1, `KGD_EK_EXECUTION_PLAN.md` §3 and `KGD_EK_COVERAGE_AND_COMPLETENESS.md` §9  
**Gate:** E0 accepted; E1 preparation started. No production implementation is authorized by this preflight.

## 1. Decision and scope

E1 is an experimental gate, not a coding phase for `src/`. All pilot artifacts belong under `scripts/kgd_pilot/`; they must not become production implementation by copy/paste.

**Cost constraint for this workstream:** use only already available free-tier or local resources. Do not make paid API calls, enable paid search, or assume the specification's estimated USD budget is approved. If a free configuration cannot support a required experiment, record the limitation and use the documented degraded/reduced pilot path rather than silently incurring cost.

The E1 specification requires:
- a paired baseline comparison (KGD pipeline vs one-shot);
- a manual quality sample of approximately 120 basic gap checks and 40 discovery checks when feasible;
- two trap corpora and a reference tree for a domain with independently sourced ground truth;
- a mandatory confusion experiment proving that high corpus coverage cannot by itself produce high discovery confidence;
- recorded model/provider/prompt versions, costs, randomization and reproducible outputs.

If full manual labelling is not feasible, the plan permits a reduced pilot with explicit degradation, but the confusion experiment remains mandatory.

## 2. Verified integration facts from repository audit

### LLM

- The canonical call surface is `ILLMClientService.chat()` in `src/kernel/services/llm-client-service.ts`.
- Provider and model can be selected per call through `ILLMClientChatOptions.provider/model`; AbortSignal is supported.
- `AdapterFactory` lists Gemini, OpenRouter, NVIDIA, Groq, OpenAI, Together, Fireworks, DeepSeek, Mistral, Cohere, Azure, Hugging Face, Cerebras, Cloudflare, Perplexity, Blackbox, Scaleway, CometAPI, GitHub, Ollama, LM Studio, Kimi, MiniMax, Qwen, Anthropic, Gemini Computer and Mercury.
- The repository does not establish which provider keys or model IDs are configured in the user's local OS instance. No key values were inspected or copied.
- Two distinct, comparable model configurations for analyst/judge are not guaranteed. AU-Q23 remains a runtime preflight requirement. If only one no-cost model is available, the pilot must label judge=analyst as a degraded condition and must not claim independent adversarial validation.

### Embeddings

- Real provider embeddings are available through `ProviderEmbeddingService`, registered in Phase 75 and enabled only through `CONFIG.services.memory.providerEmbeddings.enabled`.
- Availability requires enabled configuration, provider, model and a resolvable provider key.
- The OpenAI-compatible endpoint map includes OpenAI, OpenRouter, NVIDIA, Together, DeepInfra, SiliconFlow, Gemini, Ollama and LM Studio.
- Offline hash embeddings are explicitly unsuitable as a production semantic signal. If real no-cost embeddings are unavailable, semantic-threshold calibration is blocked/degraded; lexical-only results must not be reported as semantic validation.

### Search and fetch

- `SourceAdapterRegistry` enables DuckDuckGo, Wikipedia, arXiv, PubMed, OpenAlex, Crossref, DBLP, Semantic Scholar, GitHub and Stack Overflow by default.
- Several of these adapters are no-key adapters. DuckDuckGo currently uses its Instant Answer API; it is not a general ranked web-search API.
- `ISourceAdapter` currently exposes `search()`; a shared `fetch()` contract was not found in E0.
- E1 may use an isolated, bounded pilot fetch helper (public URLs only, size/time limits, no execution of page instructions) outside `src/`. This does not authorize a production EK fetch abstraction.
- Search adapter availability and actual live reachability still require runtime checks.

## 3. Hard preflight gates before live model experiments

| Gate | Required evidence | Current status |
|---|---|---|
| P1 — zero-cost LLM | At least one configured free-tier/local provider and an explicit model ID; no paid fallback | Not yet verified in the local OS runtime |
| P2 — independent judge | A second comparable no-cost model/provider, or an explicit degraded single-model decision | Not yet verified; AU-Q23 |
| P3 — real embeddings | ProviderEmbeddingService enabled and a real no-cost embedding model responds | Not yet verified; no hash-vector substitution |
| P4 — search | At least one no-key search adapter returns usable source URLs for pilot queries | Code path exists; live reachability not verified |
| P5 — fetch | Bounded public-page fetch succeeds for at least one selected source; provenance and extracted text retained | Pilot-only helper required; shared contract absent |
| P6 — ground truth | Reference tree with about 20 subcriteria from at least three independent sources; 15–25 control questions | Drafted: 21 criteria and 21 questions; expert review pending |
| P7 — labelling | Feasibility decision for ~120 basic and ~40 discovery checks | Not yet decided |

Do not run live paid requests to satisfy any gate. Do not log, export or commit credentials.

## 4. First deterministic artifacts

The first implementation slice can be built without touching `src/` or making network/API calls:

1. `trap_corpora.py`: construct the multi-agent-systems trap corpus (four well-covered aspects plus at least four intentionally absent directions) and a synthetic/reference-tree trap.
2. `reference_trees.py`: represent the ground-truth domain tree and control questions as versioned fixtures, retaining source provenance.
3. `labeling_template.csv`: explicit labels for real / phantom / presentation-only gaps and relevant / irrelevant / already-covered discovery directions.
4. `stats.py`: deterministic precision/recall, Wilson intervals, paired differences, Jaccard map stability and ablation summaries.
5. Unit tests for trap invariants and metric calculations.

The fixture tests must prove the invariant that high Coverage cannot promote Discovery Confidence. They do not, by themselves, prove that an LLM pipeline detects the gaps correctly.

## 5. E1 acceptance remains unchanged

Do not declare E1 accepted or start E2 until the required results are recorded:
- H1 precision/recall and confidence interval (or a clearly documented compromise);
- H0 comparison with one-shot;
- H2 gap closure and cost per closed gap;
- calibrated thresholds;
- 100% trap runs remain below `high` discovery confidence;
- A+B trap blindness and C/E ablation results;
- H5/H6/H7 recorded, including negative outcomes;
- reproducibility artifacts and a written Go/No-Go decision.

## 6. Offline fixture implementation and verification

The first deterministic slice is implemented outside `src/`:

- `scripts/kgd_pilot/trap_corpora.py`: 100 synthetic multi-agent records across four covered aspects, with six intentionally absent directions; plus a vector-database trap with six covered aspects and ten omitted directions.
- `scripts/kgd_pilot/reference_trees.py`: 21 reference criteria and 21 control questions, with explicit provenance to four vendor documentation sources (NVIDIA, DigitalOcean, MongoDB and Qdrant).
- `scripts/kgd_pilot/stats.py`: precision/recall, Wilson interval, paired differences, Jaccard similarity and the trap-confidence guard.
- `scripts/kgd_pilot/safe_fetch.py`: pilot-only HTTPS fetcher with public-IP DNS validation, IP-pinned TLS connection, revalidated redirects, no credentials/cookies/proxy, text-only responses, 2 MiB default cap and 15-second timeout.
- `scripts/kgd_pilot/labeling_template.csv`: label schema; the example row is illustrative and must not be counted.
- `scripts/kgd_pilot/tests/test_pilot_fixtures.py` and `test_safe_fetch.py`: fourteen deterministic tests.
- `.github/workflows/kgd-ek-pilot.yml`: isolated Python 3.11 workflow; no dependencies, API calls or secrets.

**CI run #1** (`50672428573`) passed the first fixture slice (8/8 tests). **CI run #2** (`50672533531`) passed after adding the bounded fetch helper. **CI run #3** (`50672673165`) passed after adding line-level source evidence validation to the reference tree:
- Python compile: PASS.
- Offline tests: **14/14 PASS**.
- Coverage includes URL validation, private-IP rejection, redirect revalidation, HTML script stripping, response-size/content-type limits, statistical helpers and reference-tree provenance/line locators.

This verifies the fixture shape and statistical helper behavior only. The 100 multi-agent records are synthetic notes, not 100 independently collected publications. The vector-database reference tree is a bounded candidate gold set; expert review is still required before scoring live KGD outputs.

## 7. Remaining runtime gates

| Gate | Current status |
|---|---|
| P1 — no-cost LLM configuration | Not verified in local runtime |
| P2 — independent no-cost judge | Not verified; degraded same-model mode must be explicit |
| P3 — real provider embeddings | Not verified in local runtime |
| P4 — live no-key search | Adapter code exists; live reachability not verified |
| P5 — bounded page fetch | Helper implemented and unit-tested; live network reachability still unverified |
| P6 — reference tree | 21 criteria / 21 questions drafted from four sources; expert review pending |
| P7 — manual labelling feasibility | Not yet decided |

## 8. Offline role manifest preflight

`scripts/kgd_pilot/runtime_preflight.py` evaluates a manually supplied, non-secret JSON manifest for analyst, judge and embeddings. It does not inspect browser storage, contact providers, or verify actual runtime configuration. Its results are declarations only, not gate acceptance.

Example (replace placeholders with non-secret identifiers; never include keys):

```json
{
  "analyst": {"provider": "gemini", "model": "MODEL_ID", "configured": true, "zero_cost": true},
  "judge": {"configured": false, "zero_cost": false},
  "embeddings": {"configured": false, "enabled": false, "zero_cost": false}
}
```

Run `python scripts/kgd_pilot/runtime_preflight.py manifest.json` from the repository root. Only set flags when confirmed. The script rejects unknown fields and never prints manifest values. Distinct provider/model identifiers do not prove judge independence; aliases and actual model identity require verification. No automatic paid fallback is authorized.

Gemini's adapter lists models via a network request; its model validator warns about unknown names but does not guarantee model availability. The local OS uses browser-backed storage and runtime configuration, so a standalone Python script cannot infer its active settings. Live checks require separate authorization and a verified no-cost configuration. EmbeddingService can fall back across registered providers unless a provider ID is explicitly selected; any future live pilot must constrain this path.

Next: verify the actual local analyst/judge/embedding configuration without exposing secrets, then decide on bounded free-only live checks. P6 expert review and P7 labelling decision remain pending. E2 remains NO-GO.

## 9. Status update — 2026-12-21

The offline preflight tooling has advanced since the original fixture-stage notes above:

- `runtime_preflight.py` and its tests provide a manual, non-secret analyst/judge/embedding manifest check. This is declaration validation only; it does not inspect the running OS or prove provider availability, independence, pricing or routing.
- `config_projection.py` and its tests provide a redacted projection of a manually supplied embedding-config object. It does not read runtime settings, resolve credentials or contact a provider.
- The pilot README records the current offline suite: **22 tests passed** in GitHub Actions run [50712721803](https://github.com/egilyad/ai-os-new/actions/runs/50712721803), commit `3b226fd`. The subsequent README-only update passed run [50713162507](https://github.com/egilyad/ai-os-new/actions/runs/50713162507).
- The latest CI run verifies compilation and the offline pilot test job. It does not verify any live model, embedding, search or fetch gate.

**Current gate decision:** P1–P5 remain unverified in the actual running OS environment; P6 expert review and P7 labelling-feasibility decision remain pending. The manual manifest/projection helpers do not change those statuses. No live or paid requests have been made as part of this offline work. E1 is not accepted; E2 remains **NO-GO**.

Next bounded action: obtain a non-secret, read-only description of the currently selected Gemini analyst/model and any configured rotation/fallback identifiers from the OS runtime, without resolving keys or making provider calls. If that cannot be established safely from existing read-only configuration surfaces, record the gate as unknown rather than infer it from adapter support or settings defaults.

## 10. Runtime configuration surface audit — 2026-12-21

A bounded source inspection was performed at the current PR head. This is a source-code audit only; it does not inspect the user's running browser-backed OS instance.

### Confirmed read surfaces and limits

- `SettingsService.getSettings()` returns a shallow copy of `SystemSettings`. Its schema includes `fallbackChains` and `modelDowngradeChains`, but these are stored preferences, not proof of the route selected for a particular request. Do not serialize the complete settings object as a diagnostic export; use an explicit field allowlist and copy only selected scalar/array values.
- The provider-embedding registration in `phase75-provider-embeddings.ts` reads `CONFIG.services.memory.providerEmbeddings` through a local `getConfig()` closure. Descriptive fields are `enabled`, `provider`, `model`, `baseUrl` (if present), and `dimensions`. The registration's key resolver calls `KeyService.selectWithBurst/selectFromPool`; E1 inspection must not call that resolver, `ProviderEmbeddingService.isAvailable()`, `embed()`, or any method that resolves a credential.
- Checked-in config defaults set provider embeddings to `enabled: false`, with a Gemini provider/model default. This is only a default. Config overlays are applied to the in-memory `CONFIG` object by `ConfigService`; defaults cannot establish the current local value.
- `RoleService.getAllRoles()` exposes role definitions. A role name such as Research Analyst does not establish a separately configured Judge, independent model, or execution assignment. No independent analyst/judge runtime binding was established by this inspection.
- `RouterService.getRawConfig()` exposes a routing-policy snapshot and active profile/weight profiles. It does not, by itself, prove which provider/model will be used for a particular LLM call or whether a paid fallback can be reached. Router settings, fallback chains, key pools and actual call traces are distinct evidence categories.
- `ConfigService.getServices()` and `getLlm()` return merged configuration sections, but are not execution traces. The embedding registration specifically reads the `CONFIG` registry; a diagnostic must inspect the same effective runtime surface rather than assume a separate getter is equivalent.

### Safe inspection contract

A future in-app diagnostic may expose only explicitly allowlisted, non-secret fields: configured provider/model identifiers, enabled flags, configured fallback provider/model identifiers, active routing profile identifiers, and boolean presence indicators where necessary. It must not read or emit key values, key IDs, key-pool contents, tokens, headers, secret-bearing config fields, or raw service objects. It must not invoke provider adapters, model validation/listing, health checks, key selection/resolution, embeddings, or network requests. It must label defaults, persisted settings, effective config and observed execution as separate evidence types.

### E1 decision

No existing verified mechanism was found that lets the remote GitHub inspection session read the actual local runtime's effective settings. The source surfaces above are candidates for a deliberately implemented in-app read-only projection, not proof that such a projection currently exists. No production accessor or UI was added in this audit. Until a local runtime report is captured through a trusted, read-only path, P1–P3 remain **UNKNOWN / NOT VERIFIED**; P2 independence and paid-fallback exclusion remain unproven. E1 is not accepted and E2 remains **NO-GO**.


## 11. Existing in-app access path audit — 2026-12-21

A second, narrower source inspection checked the application entry points, runtime singleton, service barrels and existing diagnostics.

### What exists

- `src/kernel/runtime.ts` exports the live `runtime` singleton. `RuntimeManager` exposes `getContainer()`, `getService(name)`, `getServices()`, `getStatus()` and `isReady()`. The singleton is constructed around `defaultContainer` and `SystemBootstrap`.
- `src/kernel/bootstrap.ts` exposes `SystemBootstrap.resolve(name)` as an instance method. It is not itself a browser global.
- `src/kernel/instances/infra.ts` re-exports `CONFIG`; `src/kernel/instances/services-core.ts` exports lazy references including `settingsService`, `routerService` and `configService`. The ordinary `src/kernel/instances.ts` barrel re-exports these groups.
- `CONFIG` is a read-only proxy over the mutable in-memory `rawConfig` registry. The embedding registration reads its effective provider-embedding section from this exact registry.
- `settingsService.getSettings()` is reachable through the existing lazy service reference and returns saved settings. `routerService.getRawConfig()` returns routing policy/profile information.
- The existing `DiagnosticService` and `DiagnosticPanel` report health/issues/history; inspection found no LLM/embedding configuration projection there.
- Bootstrap globals found in the inspected code are temporary phase/key-count markers and are reset after startup. They are not a supported runtime configuration interface. Searches for `window.getContainer`, `globalThis.getContainer` and `window.CONFIG` found no matching source references.

### Interpretation

The previous conclusion needs one refinement: a code-level in-app read path does exist. A module running inside the application can import the runtime singleton and existing configuration/service references. This is different from a remote GitHub inspection session or browser-console global: no supported global export of the runtime/container/config registry was found.

The broad `runtime.getContainer()` method must not be treated as a safe diagnostic API. It exposes the whole service container and can lead callers to arbitrary services. A future read-only report should instead use a narrow allowlist and read only already-initialized surfaces:
- effective embedding settings from `CONFIG.services.memory.providerEmbeddings`;
- saved fallback preferences from `settingsService.getSettings()`, with explicit field selection;
- routing policy/profile metadata from `routerService.getRawConfig()`, without claiming this is a per-request execution trace;
- role definitions only as role metadata, not evidence of independent model assignment.

No diagnostic should call `getService()` or container `get()` for arbitrary names, resolve credentials, enumerate key pools, invoke availability/health/model-list checks, run embeddings, or make network requests. It must avoid dumping the full `CONFIG`, full settings object, raw container, or service instances.

### E1 status and next safe step

This source audit establishes a plausible implementation path for an in-app, development-only, allowlisted report, but it does not produce a snapshot from the user's running local application. No runtime accessor, UI, global hook or production behavior was added. P1–P3 remain **UNKNOWN / NOT VERIFIED**, P2 independence and paid-fallback exclusion remain unproven, E1 is not accepted, and E2 remains **NO-GO**.

The next implementation decision is limited to whether to add a development-only diagnostic surface that renders/copies the allowlisted report locally. It must be explicitly gated to development builds and must never expose the container or secret-bearing values. Until that decision is made and the report is captured from the running local OS, no live pilot is authorized.


## 12. Development-only runtime inspection implementation — 2026-12-21

A narrow diagnostic was added to the existing Diagnostics panel:

- `src/components/RuntimeConfigInspection.tsx` collects an allowlisted report and displays/copies JSON.
- The panel uses a DEV-gated dynamic import under `import.meta.env.DEV`; the inspection module is not loaded by the production panel.
- Embeddings reads only `CONFIG.services.memory.providerEmbeddings` fields: enabled, provider, model and dimensions. Endpoint/base URL is intentionally omitted.
- Fallback reads only the saved `fallbackEnabled`, provider/model pairs in `fallbackChains`, and model names in `modelDowngradeChains`.
- Router reads only active profile and weight-profile names from `getRawConfig()`.
- Analyst and Judge are explicitly reported as `NOT_VERIFIED`; role definitions are not treated as active model assignments.
- The report includes explicit safety flags and does not serialize raw settings, raw config, router objects, container/service instances, credentials, or endpoint URLs.
- The collector returns unavailable fields when runtime is not ready. Service reads are attempted only after `runtime.isReady()`.

A focused test file, `src/components/RuntimeConfigInspection.test.tsx`, checks the allowlist, disabled/unavailable distinction, and that secret-like input fields do not appear in the report.

### Scope and limitations

This is a development-only local inspection surface, not a production runtime API and not proof of provider execution. The fallback chains are saved settings; the router profile is policy metadata; neither establishes the route taken by an individual request. The report does not prove that paid fallback is impossible, nor does it establish independent Analyst/Judge model assignments. It performs no explicit provider, health, availability, model-catalog, embedding, or credential-resolution calls.

E1 remains **PENDING LOCAL CAPTURE** until this branch is run in the user's local development build and the generated JSON is reviewed. E2 remains **NO-GO** until the required independent-role and fallback-exclusion evidence is established.

## 13. Runtime routing and fallback source audit — 2026-12-21

A focused source inspection was performed at PR head `6271de4b`. This is a source-code audit only; it does not establish the user's effective local settings or observe a live request.

### Confirmed provider-level restrictions

- `src/kernel/utils/provider-default-models.ts` declares `GEMINI_FREE_TIER_ONLY = true` and `FREE_TIER_ROUTING_PROVIDERS = ['gemini', 'groq']`.
- `ProviderRouter.selectProviderByComplexity()` selects Gemini and the central chat model as its default primary route.
- `RouterFallbackResolver.resolveWithFallback()` constructs its candidate provider chain from the two-provider free-tier allowlist, filters candidates against that allowlist again, and only then checks budget/key eligibility. Its fallback candidate provider set therefore excludes other provider IDs at this code path.
- This is useful source-level evidence of a provider allowlist, but not proof of zero-cost use. Provider names do not establish the account's billing tier, quotas, model pricing, or whether a particular key belongs to an eligible free-tier project.

### Remaining routing caveats

- `ProviderRouter.trySelectProvider()` checks configured semantic route rules before falling back to `selectProviderByComplexity()`. A configured custom rule can therefore select a provider/model other than the default Gemini route. The default route alone is not proof that every primary request is pinned to the approved route.
- The fallback resolver constrains provider IDs, but the inspected path does not itself establish that every model ID selected downstream is free-tier eligible. Model downgrade chains and adapter-level composites must be inspected separately; a provider allowlist is not a model allowlist.
- Saved fallback settings and router policy snapshots remain declarations/policy metadata. They are not observed per-request provider/model execution traces.
- Role definitions in `RoleService` are not sufficient evidence of a runtime Analyst/Judge assignment. This audit did not establish an independent Judge provider/model binding or execution trace.

### E1 interpretation

Source evidence now supports a narrower statement: the fallback resolver has a hard-coded provider-level allowlist of Gemini and Groq, and the default complexity route selects Gemini. It does **not** yet prove that all primary routes, model downgrades, adapter-level retries, embeddings, or the user's effective local configuration are restricted to verified zero-cost routes.

P1–P3 remain **UNKNOWN / NOT VERIFIED** in the running OS. P2 independence remains unproven. Paid-fallback exclusion is **partially supported at the provider fallback-resolver layer only**, not accepted end-to-end. No provider calls, health checks, key resolution, or network requests were made. E1 remains **PENDING LOCAL CAPTURE**; E2 remains **NO-GO**.

## 14. LLM adapter and embeddings fallback boundary audit — 2026-12-21

Focused source inspection at PR head `77807043`. This remains a source audit, not a live execution trace.

### LLM client path

- `src/kernel/services/llm-client-service.ts`: `LLMClientService.chat()` selects the explicit `options.provider` or configured default, obtains that provider's adapter through `registry.getAdapter(provider)`, resolves that provider's key, and calls the selected adapter. This method does not itself construct or invoke a cross-provider fallback composite.
- `src/kernel/services/provider-adapter-registry.ts`: `getAdapter(provider)` creates/caches a normal adapter for that provider. A separate method, `getOrCreateWithFallback(primary, fallback, keyResolver?)`, constructs a composite through `AdapterFactory.createWithFallback()`.
- `src/llm/registry/adapter-factory.ts`: normal adapter construction can wrap a provider with same-adapter decorators such as Retry, Circuit Breaker, Rate Limit, Cache, and logging. The cross-provider `FallbackDecorator` is constructed only by the explicit `createWithFallback()` path.
- `src/llm/decorators/fallback-decorator.ts`: when used, this composite retries the primary adapter and may invoke a different fallback provider after non-fatal errors. With a key resolver configured, it resolves a key for the fallback provider and fails closed if none is available. Without a resolver, legacy pass-through key behavior remains. Therefore, the composite's actual wiring and key-resolver state matter; its existence is not proof of safe routing.

### Embeddings path

- `src/kernel/services/embedding-service.ts`: when `providerId` is supplied, candidates are filtered to the matching provider ID; without it, the service iterates registered providers and continues after unavailability/errors. The explicit provider ID constrains this service's candidate list but does not prove the selected provider's own implementation is free-tier or free of internal routing.
- `src/kernel/services/memory/provider-embedding-service.ts`: `isAvailable()` resolves an API key, and `embed()` resolves a key and performs an embedding request. Neither is safe to invoke for a no-network, no-credential E1 inspection. Its `describe()` method is configuration description only.

### Interpretation and unresolved evidence

The code contains distinct mechanisms that must not be conflated:
1. ProviderRouter candidate selection and its provider-level fallback resolver.
2. Same-provider retry/decorator behavior in the normal LLM adapter chain.
3. An optional cross-provider fallback composite, constructed through a separate explicit registry/factory method.
4. EmbeddingService's registered-provider iteration, with optional explicit provider pinning.

This audit confirms the behavior of these individual components but does not establish all call sites that may construct fallback composites, the actual local DI wiring, the runtime provider/model selected for a particular request, or the user's current effective settings. A pinned embedding provider ID also does not prove the provider's account tier or billing status.

P1–P3 remain **UNKNOWN / NOT VERIFIED** in the running OS. P2 independent Analyst/Judge execution remains unproven. End-to-end paid-fallback exclusion remains unproven. No provider calls, health checks, credential resolution, embedding requests, or network requests were made. E1 remains **PENDING LOCAL CAPTURE**; E2 remains **NO-GO**.


## 15. Analyst/Judge execution binding and role-runtime audit — 2026-12-21

Source inspection at PR head `f5a062c78b611457ef7d5afc0bb7e59ef6f98cee`. This is a repository-source audit only; it does not observe the user's local runtime or any live request.

### Judge service: real-LLM path is not an independent binding

- `src/kernel/services/eval/llm-judge-service.ts` documents itself as a static gap-closure stub and states that the real LLM judge remains `BLOCKED-RUNTIME` until evaluated on real benchmarks.
- `LlmJudgeService` accepts an optional generic `ILLMClientService`. If present, `judge()` calls `llm.chat()` without an explicit provider/model selection in the call. If the LLM path fails or is absent, it falls back to the token-F1/heuristic stub and returns `via: 'stub'`.
- `src/kernel/service-registration/phase61-eval-scorers.ts` wires the Judge to the same container `llmClientService` used elsewhere when that service exists. It does not register a dedicated Judge adapter, provider, model, key pool, or routing policy.
- Therefore, the presence of an LLM-backed branch is not evidence of a separately assigned Judge model. The service itself also permits a stub result, so a caller must inspect the returned `via` value rather than treating every result as an LLM judgment.

### AgentRuntime: declared per-agent provider preferences are not enforced by the inspected LLM factory

- `src/kernel/contracts/agent-runtime.ts` allows `AgentRuntimeConfig.providers.primary/fallback`.
- `src/kernel/services/agent-runtime/agent-runtime-llm.ts` exports `createAgentCallLlm()`. The factory selects the first key whose status is not `inactive`, derives provider/model from that key and defaults, and calls that provider's adapter. Its callback signature receives messages/tools, not the per-run `AgentRuntimeConfig`; this implementation does not enforce `cfg.providers.primary/fallback` or create a per-agent provider/model binding.
- `AgentRuntime.run()` receives a config object, but the inspected LLM callback is injected separately. The exact production call-site/wiring that supplies this callback was not established in this bounded audit. Do not infer that the declared `providers` field reaches the provider-selection function.

### RoleTeamService: role labels do not imply distinct model execution

- `src/kernel/services/role-team-service.ts` creates role outputs from role IDs and prompts, but `pickProviderAndKey()` selects a random active key from the shared key list for each LLM call.
- The model is selected from a provider-default map; the role ID is not an input to provider/key/model selection. The returned `RoleOutput` records role ID, output and timing, but not the selected provider/model.
- This path can therefore run multiple named roles through the same shared pool, with provider/model choice unrelated to the role's identity. It is not evidence of an Analyst/Judge split.

### Debate provider resolver: free-first does not mean free-only end-to-end

- `src/kernel/services/debate-runtime/debate-query-engine.ts` (the `DebateProviderResolver`) gives Gemini-first handling to selected explicit/cached preferences, but later candidate selection uses router-ranked providers and finally a brute-force search over all active keys.
- The final brute-force stage does not apply the Gemini/Groq free-tier allowlist. Thus this debate-specific path can select an active key outside that allowlist when earlier candidates are exhausted. This is a concrete source-level counterexample to treating the provider allowlist in the separate `RouterFallbackResolver` as a repository-wide paid-fallback prohibition.
- This finding concerns the debate resolver path; it does not by itself establish which path the user's current KGD/EK Analyst execution uses.

### Evidence matrix and decision

| Requirement | Source-level finding | Status |
|---|---|---|
| Analyst has an explicit runtime provider/model binding | No such binding established by this audit; generic AgentRuntime factory does not consume per-run provider preferences | UNKNOWN |
| Judge has a dedicated provider/model and key boundary | Phase 61 wires the generic LLM client; no dedicated Judge binding found | NOT VERIFIED |
| Judge is guaranteed to use an LLM rather than a stub | The service explicitly falls back to a heuristic stub and returns `via: 'stub'` | NOT GUARANTEED |
| Role identity determines provider/model | RoleTeamService selects a random active shared key; role ID is not part of selection | NOT ESTABLISHED |
| All relevant fallback paths exclude paid providers | Debate resolver has an all-active-key last-resort path outside the free-tier allowlist | NOT PROVEN |
| Per-execution provider/model provenance is available | The inspected AgentExecution record stores an optional provider field, but the inspected AgentRuntime and RoleTeam outputs do not establish a complete provider/model trace | NOT VERIFIED |

No keys were resolved, no provider adapters or health checks were invoked, and no network/provider calls were made. No production code was changed.

P1–P3 remain **UNKNOWN / NOT VERIFIED** in the running OS. P2 (independent Analyst/Judge execution) remains unproven. End-to-end paid-fallback exclusion is **not established** and the debate resolver audit identifies a path that must be included in any future restriction/verification. E1 remains **PENDING LOCAL CAPTURE**; E2 remains **NO-GO**.

Next source-audit target: trace the concrete KGD/EK execution entry point to its injected LLM callback and identify whether its selected provider/model is recorded on the same execution record. The local allowlisted JSON capture is still required before E1 can be accepted.


## 16. KGD/EK pilot execution boundary audit — 2026-12-21

Source inspection at PR head `934aa599effdaa21d2d78a83f8d774e138dd0929`. This audit distinguishes the offline E1 pilot, the KGD/EK service skeleton, and the application's general agent/research runtimes.

### Offline pilot is intentionally not an Analyst/Judge runtime

- `scripts/kgd_pilot/README.md` explicitly defines the directory as an offline fixture stage outside `src/`; its scripts validate hypotheses and are not production code.
- `runtime_preflight.py` accepts a manually supplied, non-secret manifest for analyst, judge and embeddings. Its result always sets `live_verified: false` and `E1_accepted: false`; distinct provider/model strings are only distinct declarations, not evidence of independent runtime execution.
- The README explicitly says that offline tests use no API keys, network, model calls or paid services, and that passing them does not establish LLM gap precision/recall, EK closure or External Discovery value.
- Consequently, there is no live Analyst or Judge execution in this pilot stage to trace. A local manifest can record user-attested configuration, but cannot substitute for runtime evidence.

### KGD service skeleton is deterministic and provider-independent

- `src/kernel/services/kgd/coverage-map-builder.ts` builds coverage cells from supplied claims and deterministic thresholds.
- `src/kernel/services/kgd/gap-detector.ts` maps missing/thin/contradictory coverage cells to deterministic gap records and suggested queries.
- The inspected KGD contracts carry claim/source/confidence and coverage metadata; these functions do not call an LLM, select a provider/model, resolve credentials, or execute a Judge.

### EK service is port-driven retrieval, not an LLM agent

- `src/kernel/services/ek/enrichment-service.ts` first asks an approval port to approve a query, then calls a source-search/fetch port and optional trust dossier port. It validates HTTPS/origin boundaries and records provenance.
- `ResearchAdapterEkSourcePort` bridges existing research source adapters to search/fetch. It does not select an LLM provider/model or instantiate an Analyst/Judge.
- The inspected service registration tree contains the Research Engine registration, but no dedicated KGD/EK registration phase was found in this bounded path audit. Do not infer that these KGD/EK classes are already wired into a live autonomous agent pipeline.

### General Research Engine is a separate path

- `phase9-research-engine.ts` registers `ResearchEngineService` with an event bus and source-adapter registry. Its inspected constructor has no LLM client, Analyst role, Judge role, or model-routing dependency.
- Its epistemic loop searches configured source adapters, extracts claims and synthesizes from those results. That is a separate deterministic research path, not proof of the KGD/EK pilot's intended LLM Analyst/Judge execution.

### Updated interpretation

The current repository contains (1) an offline KGD/EK experiment harness, (2) deterministic KGD algorithms, (3) a port-based EK retrieval service, and (4) a separate source-adapter Research Engine. The inspected code does not yet establish a single end-to-end KGD/EK pipeline that invokes a configured Analyst, independently invokes a Judge, pins both to verified models/providers, and records per-execution provenance.

This narrows the next implementation/research question: identify the intended integration boundary for the future Analyst/Judge experiment rather than treating the existing KGD/EK service skeleton or general Research Engine as that runtime.

No provider calls, credential resolution, model checks, or network requests were made. No production code was changed. E1 remains **PENDING LOCAL CAPTURE**; E2 remains **NO-GO**.


## 17. KGD-to-EK integration boundary audit — 2026-12-21

Source inspection at PR head `a1ae4155ac90c17da414a8b9f254ef87d44faf48`. This is a repository-source audit only; no runtime execution, provider calls, credential resolution, or network requests were performed.

### Confirmed KGD boundary

- `src/kernel/contracts/kgd.ts` defines corpus, extracted-claim, coverage-map and gap-record data contracts.
- `src/kernel/services/kgd/coverage-map-builder.ts` builds deterministic coverage cells from caller-supplied topic IDs, dimensions, claims and thresholds.
- `src/kernel/services/kgd/gap-detector.ts` deterministically converts non-covered cells into gap records and suggested queries.
- These KGD functions have no LLM client, EK port, approval port, provider/model selection, credential resolver, or Judge dependency. They do not extract claims from source material; they consume already-extracted claims.

### Confirmed EK boundary

- `src/kernel/contracts/ek.ts` defines source-search/fetch, query-approval and optional trust-dossier ports, plus enrichment material and provenance contracts.
- `src/kernel/services/ek/enrichment-service.ts` accepts a caller-supplied `corpusId`, `gapId`, query and category. It asks the approval port first, then searches/fetches bounded results, validates HTTPS and same-origin fetch results, optionally obtains a trust dossier, and returns clustered materials with provenance.
- EK does not call KGD's gap detector, persist a corpus update, extract claims, rebuild a coverage map, or invoke an Analyst/Judge. The `gapId` is an input supplied by the caller, not a generated KGD execution result within this service.
- `ResearchAdapterEkSourcePort` is a retrieval bridge to existing research source adapters. It does not add LLM orchestration or model selection.

### Registration and orchestration boundary

- The current registration tree contains `phase9-research-engine.ts`, which registers `ResearchEngineService` and `GeminiAugmentedResearchService`. The inspected ResearchEngine constructor receives an event bus and source-adapter registry, not a KGD/EK service, Analyst, Judge or generic LLM execution dependency.
- The repository tree at this head contains the KGD and EK service modules and tests, but no dedicated KGD/EK registration phase. This is a bounded tree/registration inspection; it does not rule out an uninspected external caller or future dynamic wiring.
- The existing general Research Engine is therefore not a proven orchestration host for the KGD/EK flow. Its source-adapter research loop must not be conflated with the proposed Analyst → EK → claim extraction → KGD recomputation → independent Judge experiment.

### Minimal integration contract implied by the audit (proposal, not implemented)

A future orchestration boundary should explicitly model the stages and their evidence rather than hide them in a single service call:

1. Accept a versioned corpus snapshot and a declared topic/dimension schema.
2. Run deterministic KGD coverage/gap detection and persist or retain the exact input/output snapshot identifiers.
3. Invoke an Analyst through an injected execution port whose request and result carry explicit provider/model identifiers, prompt/version identifiers, execution ID, and a no-cost policy decision. The execution record must distinguish configured, selected and actually observed provider/model values.
4. Send only approved gap queries through EK; preserve source URLs, fetch provenance, trust evidence and syndicated-cluster identity.
5. Convert returned materials into source-grounded claims through a separately specified extraction stage, retaining source/material/claim links and uncertainty.
6. Rebuild KGD coverage against a new immutable snapshot and calculate which gaps were actually closed, partially closed, contradicted or unchanged.
7. Invoke Judge through a separate execution port with an explicit independence policy. Record whether it used a real LLM or a stub, and fail the independence gate if the model/provider identity is not demonstrably distinct under the experiment's policy.
8. Emit a complete per-stage execution trace and reproducibility manifest; do not infer runtime routing from role labels, config declarations or service registration alone.

This is an architectural boundary proposal only. No production implementation is authorized by this audit. In particular, do not add a broad new orchestration service until the intended ownership, storage lifecycle, cancellation semantics, approval boundary and reuse of existing execution infrastructure have been reviewed.

### Decision

The repository currently provides deterministic KGD primitives and a port-driven EK retrieval service, but no established end-to-end KGD→EK→claim extraction→KGD recomputation→independent Judge orchestration. The next implementation decision is to choose the narrowest integration owner and execution-port contract, not to wire Analyst/Judge into the general Research Engine by assumption.

E1 remains **PENDING LOCAL CAPTURE**. P1–P3 remain **UNKNOWN / NOT VERIFIED** in the running OS; E2 remains **NO-GO**. No production code was changed.


## 18. Existing orchestration-host suitability audit — 2026-12-21

Source inspection at PR head `48d2851d59235a812a1a7e1e8fa4b14822c270db`. This is a design-boundary assessment, not an implementation authorization.

### Existing reusable seam

- `src/kernel/contracts/orchestrator.ts` defines a typed `MissionExecutor` callback and `MissionArtifact` outputs with metadata. The callback receives the mission node plus dependency outputs/artifacts; it is deliberately executor-agnostic.
- `src/kernel/services/orchestrator/orchestrator-service.ts` executes a dependency DAG, supports bounded concurrency, cancellation checks, node retry/cache policies, typed artifacts, mission ledger updates and optional run-history persistence. The service itself does not need to know which agent or LLM provider executes a node.
- This executor-injection seam is a plausible host for a future KGD/EK experiment graph. It could sequence deterministic KGD, Analyst, approved EK retrieval, claim extraction, KGD recomputation and Judge as explicit nodes without turning ResearchEngineService into a catch-all.

### Missing evidence/contract for safe use

- `AgentRuntimeConfig.providers.primary/fallback` is declarative, while the inspected `AgentRuntimeDeps.callLlm` callback receives messages/tools only. The current `createAgentCallLlm()` implementation selects the first active key from a shared key list; it does not consume per-run provider preferences. Therefore, using AgentRuntime as-is does not provide a reliable provider/model pin for an Analyst or Judge node.
- `MissionArtifact.meta` can carry provenance, but the current `RunHistoryStep` schema stores only node ID, input, output and timestamp. The orchestrator does not automatically record actual provider/model, prompt version, model response identity, LLM-vs-stub mode, or per-stage cost.
- `AgentExecution` has optional provider/model fields, but the generic `AgentExecutionService` only persists values supplied by its caller. This does not prove that the current AgentRuntime/orchestrator path populates those fields from the adapter that actually executed the request.
- The current orchestrator's cancellation flag is mission-wide and cooperative; EK approval and source-fetch cancellation must still be propagated through the executor's AbortSignal boundary if this host is selected.

### Bounded recommendation

Prefer evaluating `OrchestratorService + MissionExecutor` as the experiment workflow host, while keeping KGD and EK as domain services and keeping provider selection/provenance inside an explicit LLM execution port. Do not implement a new parallel workflow engine. Before wiring, define a narrow execution-port contract that:

- accepts a role/stage, prompt version, explicit provider/model allowlist and cost policy;
- returns output plus observed provider/model, execution ID, token/cost metadata and a real-LLM/stub discriminator;
- fails closed when the selected provider/model is outside the approved policy, rather than silently choosing another active key;
- allows Analyst and Judge to use separately configured execution policies and records the evidence required to determine whether they are independent;
- propagates cancellation and emits a stage trace linked to the mission/run ID.

This recommendation is provisional. The next step is to inspect the orchestrator registration and existing LLM adapter call surfaces to determine whether the narrow execution port can be introduced as a small adapter over existing services, without altering unrelated agent-runtime behavior.

No production code was changed. E1 remains **PENDING LOCAL CAPTURE**; E2 remains **NO-GO**.


## 19. Explicit LLM execution-port feasibility audit — 2026-12-21

Source inspection at PR head `dffdf33ebac822bf8116f87566d1e233dcd2c17b`. No LLM call, key resolution, health check or network request was performed.

### Existing explicit-provider call surface

- `ILLMClientService.chat(messages, options)` already accepts `provider`, `model` and `signal` in `src/kernel/contracts/provider-adapter.ts`.
- `LLMClientService.chat()` in `src/kernel/services/llm-client-service.ts` chooses the explicitly supplied provider before the configured default, obtains that provider's adapter through `IAdapterRegistry.getAdapter(provider)`, uses the explicitly supplied model before the configured default, resolves a key for that provider, and calls that adapter. The inspected normal `getAdapter(provider)` path is distinct from the registry's separately named `getOrCreateWithFallback(primary, fallback)` composite path. This is a viable narrow adapter seam for explicit provider/model requests; it is not evidence of end-to-end free-tier enforcement or provider-side model confirmation.
- The phase-5 registration resolves keys from the requested provider's own key pool using `selectWithBurst(pool) ?? selectFromPool(pool)`. The special `gemini-computer` alias maps to the Gemini key pool. This is provider-pool selection, not a cross-provider fallback in the inspected LLMClientService call path. The selected key ID/account and billing tier are not exposed by the public LLM client response.
- `AdapterResponse` exposes content, token/latency and related response metadata, but the public `ILLMClientService.chat()` response does not carry an execution ID, resolved key identity, adapter ID, explicit provider/model provenance, or authoritative provider-reported model identity. Therefore a wrapper can record the requested provider/model and successful adapter boundary, but must not label those values as provider-confirmed actual execution metadata without additional instrumentation.

### Existing orchestrator registration is not pinned

- `phase87-orchestrator.ts` injects the shared `llmClientService` into `OrchestratorService` as a minimal `chat(messages)` callback and calls `llm.sendMessage(messages)` without provider/model options. The mission planner therefore uses the shared default LLM configuration; it is not a stage-specific Analyst/Judge execution binding.
- The executor callback remains the appropriate place to run explicitly configured stage work. The orchestrator's planner LLM should be treated as a separate concern and must not silently become the Analyst or Judge.

### Minimal port design now supported by source evidence

A small domain-level port can be built over the existing LLM client, without changing AgentRuntime or creating another LLM client:

- Request: `executionId`, `missionId`, `stage` (Analyst/Judge/claim extraction), `promptVersion`, messages, explicit provider and model, allowed-provider/model policy, cancellation signal and declared cost ceiling/policy.
- Preflight: validate provider/model against the stage policy before touching the key resolver; reject missing/ambiguous provider or model; never fall back to the default provider or another provider.
- Dispatch: call `llmClientService.chat(messages, { provider, model, signal, cacheScope: { sessionId: missionId, role: stage } })`. Do not use the AgentRuntime `createAgentCallLlm()` path for this experiment because its current callback does not receive per-run provider/model configuration.
- Result: return output, requested provider/model, response token/latency metadata, execution/mission/stage IDs, prompt version, and a clear `mode: 'llm'` marker. If a stage uses a stub, it must return `mode: 'stub'` and must fail any gate requiring real LLM execution.
- Provenance: separately record `requestedProvider`, `adapterId` (obtained from a matching adapter-registry lookup or explicit instrumentation), and `requestedModel`. Treat provider-reported model, selected key/account, actual billing tier and actual cost as unknown unless the underlying adapter/accounting layer explicitly returns them. Do not fabricate them from config.
- Independence: compare the Analyst and Judge execution records against a declared policy (for example, distinct provider/model and optionally distinct account/key boundary). A different role name or prompt is insufficient. The policy must state whether distinct models on one provider/account qualify.
- Cost: an allowlist of Gemini/Groq provider IDs is not a price guarantee. The gate must require an explicit approved model list and cost policy, and should fail closed when pricing/billing evidence is unavailable for the experiment's required guarantee.

### Remaining design issue before implementation

The orchestrator currently invokes its executor with mission context but no per-node `AbortSignal`; its cancellation flag is checked between attempts/nodes and cannot forcibly abort an in-flight LLM request or EK fetch. If this host is selected, a narrowly scoped cancellation propagation change or an executor-owned signal bridge is required and must be covered by tests. Also, `RunHistoryStep` has no structured execution metadata field, so per-stage provenance should be preserved in typed `MissionArtifact.meta` and/or a dedicated execution record rather than silently dropped by current history serialization.

### Decision

The existing `ILLMClientService.chat()` is sufficient as the transport seam for a first pinned execution-port implementation, provided the port supplies explicit provider/model policy and records requested-vs-confirmed metadata honestly. The general OrchestratorService can remain the DAG host. Do not wire the existing generic planner callback, AgentRuntime's shared-key factory, or the heuristic Judge stub into the experiment as proof of independent execution.

This audit authorizes design of a narrow execution-port contract only; no production code was changed. E1 remains **PENDING LOCAL CAPTURE**; E2 remains **NO-GO**.


## 20. Pinned LLM execution-port contract — 2026-12-21

The first isolated contract slice has been added under `src/kernel/contracts/llm-execution-port.ts`, with focused tests in `src/kernel/contracts/llm-execution-port.test.ts`. This is a contract/pure-policy layer only; it is not registered, does not invoke an LLM, and does not resolve credentials.

### Contract capabilities

- Every request requires explicit execution ID, mission ID, stage, prompt version, provider and model. There are no default-provider/default-model fields and no fallback-provider field.
- `validateLlmExecutionRequest()` checks required identifiers, cancellation, exact provider/model allowlists, pricing identity, verified pricing evidence, and an optional estimated-cost ceiling. A policy requiring verified pricing or a cost ceiling fails closed on unknown pricing or missing/invalid estimates.
- `ILlmExecutionPort` defines the future adapter boundary over the existing LLM client; its implementation contract requires policy validation before credential resolution/network activity and forbids silent default/cross-provider substitution.
- Provenance distinguishes requested provider/model from provider-reported identity. Adapter ID is local registry evidence, not provider attestation. Account-boundary metadata is opaque and must never contain key material.
- `evaluateLlmExecutionIndependence()` only accepts distinct provider/model as proven when those identities are actually reported; requested values alone return an UNKNOWN result. If policy requires separate account boundaries, missing identifiers also fail closed.

### Important implementation boundary

The current `ILLMClientService.chat()` response does not guarantee provider-reported provider/model, selected account identity or authoritative billing data. Consequently, a first adapter built only on that response must mark identity as `requested-only`; it cannot pass an independence policy requiring provider/model attestation. Likewise, a pricing assessment must come from a trusted pricing source; the pure validator checks its shape and request identity but cannot authenticate the source. No fake evidence or synthetic account identity may be introduced to make a gate pass.

### Tests and status

The focused test file covers allowlist rejection, model rejection, unknown/mismatched pricing, cost ceilings, cancellation, missing pricing evidence, provider/model independence evidence and account-boundary requirements. These tests have been added to the PR but have not been run locally in this workflow. No GitHub Actions run was returned for the latest head at the time of this note.

No production service, DI registration, AgentRuntime or OrchestratorService was changed. This is the first contract slice only. Next step: review the contract against repository lint/type conventions, then implement a small adapter only after identifying trusted pricing and observed execution-identity sources. E1 remains **PENDING LOCAL CAPTURE**; E2 remains **NO-GO**.


## 21. Pricing and usage evidence audit — 2026-12-21

Source audit performed at PR head `6ca18143e3fbff4cdedb2694eafa36b0e633a3d7`. This is repository-source evidence only; no local runtime settings, provider requests, billing accounts or live usage records were accessed.

### PricingService findings

Files inspected: `src/kernel/contracts/pricing.ts`, `src/kernel/services/pricing-service.ts`, `src/kernel/services/pricing-service.test.ts`, `src/llm/catalog/catalog-lookup.ts`, and generated `src/llm/catalog/models-catalog.ts`.

- The generated catalog declares models.dev (MIT) as its source. It contains per-1M-token prices, but the generated artifact inspected here does not expose a per-model retrieval timestamp, validity interval, provider account, billing tier, or a cryptographic/source revision attestation usable by an execution gate.
- PricingService combines a hand-written fallback table and the generated catalog. It then may overlay a cached pricing snapshot and user overrides. The selected price is not accompanied by source/provenance metadata.
- Unknown model IDs silently resolve to a generic `{ input: 0.15, output: 0.6 }` price after a warning. Prefix matching can also select a price for a model whose exact ID is not in the catalog. This is suitable only as a best-effort estimate; it must never be treated as verified pricing for a hard cost guarantee.
- `syncFromOpenRouter()` fetches OpenRouter's public model catalogue and converts per-token prices to per-1M units. `lastFetch` records a global sync timestamp, not an independently versioned per-model price record, and the code does not retain the provider's actual billed route or account tier. Public catalogue prices are not proof that a given account/request was billed at that rate.
- `getPricingForModel()`, `getAllPrices()`, `calculateCost()` and `predictCost()` return numeric values without indicating whether they came from exact catalog match, prefix match, static fallback, cached data, live sync or user override. `predictCost()` treats several local-looking model prefixes as zero cost; this is a prediction, not evidence that the request actually ran locally.

### UsageTracker findings

Files inspected: `src/kernel/contracts/pricing.ts`, `src/kernel/services/usage-tracker.ts`, and `src/kernel/services/usage-tracker.test.ts`.

- UsageTracker persists caller-supplied `provider`, `model`, `tokens` and `cost` plus a local timestamp. It does not independently observe provider execution or calculate/verify billing.
- Records do not include execution ID, mission ID, stage/role, request ID, adapter identity, account boundary, provider-reported model, input/output token split, pricing source, or cost evidence reference.
- The tracker retains a bounded rolling list (default 10,000 records) and debounces persistence; quota checks operate over the retained records in a rolling 30-day window. This is application analytics/quota support, not a durable authoritative billing ledger.
- Its aggregate API cannot establish that Analyst and Judge used separate provider accounts or that a request had zero monetary cost.

### InvocationCostTracker findings

Files inspected: `src/kernel/services/invocation/invocation-cost-tracker.ts` and `src/kernel/service-registration/phase22-cost-tracker.ts`.

- It observes `STREAM_END` events carrying `invocationId` and `model`, then estimates cost through ICostCalculator and accumulates it by invocation ID.
- If input/output token counts are missing, it imputes a 30%/70% split from total tokens. It does not independently confirm provider, model, actual token billing, or account.
- It is a useful attribution/UX bridge, but not a source of provider-attested execution provenance or verified price.

### LLM response/dispatch boundary

Files inspected: `src/kernel/contracts/provider-adapter.ts`, `src/kernel/services/provider-adapter-registry.ts`, and `src/kernel/services/llm-client-service.ts`.

- LLMClientService dispatches to the explicitly selected adapter and model when supplied, then resolves the provider's API key and calls the adapter. The returned public response has content, tokens, latency and other response metadata, but the inspected public contract does not guarantee provider-reported provider/model identity, selected account identity, billing tier or authoritative cost.
- ProviderAdapterRegistry can construct a primary+fallback composite through a separate method. The ordinary `getAdapter(provider)` path returns the provider-specific adapter. Any execution port must keep using the ordinary pinned adapter path and must not call the composite factory.
- No provider request, health check, model-list call or credential resolution was made during this audit.

### Decision for Pinned LLM Execution Port

1. Existing PricingService is **not** a trusted pricing attestation source. Its numeric estimates may inform UI and approximate budget analytics, but must not satisfy `requireVerifiedPricing` or a hard zero-cost guarantee.
2. Existing UsageTracker and InvocationCostTracker are **not** authoritative execution provenance sources. They cannot prove provider/model/account identity or independent Analyst/Judge execution.
3. The current LLMClientService public response cannot prove the actual billed model/account. An adapter over it must emit `identityEvidence: 'requested-only'` and cannot satisfy a policy requiring provider-reported identity.
4. The first safe adapter may enforce explicit provider/model allowlists before invoking LLMClientService, prohibit fallback, and record requested configuration plus local adapter identity. It must fail closed when the requested policy requires verified price, zero cost or independently attested identity that the current runtime cannot provide.
5. A future evidence layer needs explicit per-execution metadata and source semantics: exact requested route; observed adapter; provider-reported route/model if exposed by provider response; selected account-boundary identifier without secret material; usage token fields; pricing source/version/time; and clear separation of estimates from provider invoice/billing evidence. Do not retrofit these fields by guessing from current aggregate counters.

### Status

No production code changed in this audit step. E1 remains **PENDING LOCAL CAPTURE**; E2 remains **NO-GO**. The next implementation slice should be a source-aware, fail-closed pricing assessment API (or a dedicated pricing-evidence contract) that reports `unknown` for generic fallback, prefix-only, stale/unversioned or user-overridden values unless a separately approved evidence policy explicitly accepts them. Do not mark any current catalog entry as guaranteed free solely because its price is zero.


## 22. Offline pricing-evidence policy fixture — 2026-12-21

Added `scripts/kgd_pilot/pricing_evidence.py` and its offline unit tests. This is deliberately a pilot-only pure function; it does not modify PricingService, invoke providers, read account settings, or claim to know actual billed cost.

The assessment fails closed for generic fallback prices, prefix-only model matches, user overrides, missing/invalid per-model retrieval timestamps, stale records, unapproved catalogue sources and invalid prices. A fresh exact catalogue entry is reported only as an `exact_catalog_estimate`. Even when both displayed prices are zero, `zero_cost_verified` remains false because catalogue metadata is not billing evidence. Unknown input fields are rejected so credentials or URLs cannot be accidentally echoed into output.

The focused tests cover exact estimates, generic fallback, prefix match, user override, stale/missing/future timestamps, invalid prices, zero-price semantics and unexpected fields. CI run [50850576648](https://github.com/egilyad/ai-os-new/actions/runs/50850576648) passed: Python compilation succeeded and all **33 offline tests passed**. This helper does not close P1/P2/P3 or E1 acceptance; E1 remains **PENDING LOCAL CAPTURE** and E2 remains **NO-GO**.
