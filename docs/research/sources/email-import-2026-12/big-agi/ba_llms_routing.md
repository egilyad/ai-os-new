# big-AGI — LLM vendors, model catalog, routing (Model Domains), parameters, pricing, keys

Repo: `/home/z/my-project/repos/big-AGI` @ `28291d7a8bca7df58bfb24a32fa5d47ccf1ddcdc` ("2026-12-24 Beam: test what a queued merge takes. #1335"); app version `2.2.0` (package.json:3), own license MIT (LICENSE:1-3).
Method: read-only (Read / `grep -n` / `git log`). Paths are relative to the repo root. Legend: **FACT** = seen in code at the cited line; **INFERENCE** = my reading; **[DOC]** = only in docs; **[UNVERIFIED]** = not checked.

---

## a. Vendor definition and registry

### IModelVendor (client-side vendor descriptor)
- Interface `IModelVendor<TServiceSettings, TAccess>` — `src/modules/llms/vendors/IModelVendor.ts:15`. Fields: `id: ModelVendorId`, `name`, `displayRank` (L18; comment: `[10...]` Foundation Models, `[30...]` 3rd-party Clouds, `[40...]` Aggregators, `[50...]` Local Models), `displayGroup`, `location: 'local' | 'cloud'`, `instanceLimit?`, `hasFreeModels?`, `hasServerConfigFn?(serverConf)` L24, `hasServerConfigKey?: ServerConfFlag` L25, `csfAvailable?(setup)` L28, `csfOffReason?(setup)` L29, `initializeSetup?()` L33, `validateSetup(setup)` L35, `getTransportAccess(setup)` L37, `rateLimitChatGenerate?(llm, setup)` L39, `rpcUpdateModelsOrThrow(access)` L41-44. `ServiceSettingsBase` (L10-13) is `{ csf?: boolean, ... }`.
- FACT: the vendor object has no `Icon`/UI component any more; UI looks up `findModelVendor(llm.vId)?.id` and renders `LLMVendorIconSprite` (`src/common/components/forms/useLLMSelect.tsx:226,275`).
- `ModelVendorId` union = 24 ids — `src/modules/llms/vendors/vendors.registry.ts:31-56` (alibaba, anthropic, azure, bedrock, cerebras, cohere, deepseek, googleai, groq, lmstudio, localai, metaai, mistral, modular, moonshot, nvidianim, ollama, openai, openrouter, perplexity, sakanaai, togetherai, xai, zai).
- `MODEL_VENDOR_REGISTRY` L59-84 `as const satisfies Record<ModelVendorId, IModelVendor>`; `findAllModelVendors()` L93-97 (sorted by `displayRank`); `findModelVendor(vendorId)` L99-103; `ModelVendorOf` / `ModelVendorAccessOf` L89-90.
- `displayRank` census (grep of `*.vendor.ts`): openai 10, anthropic 12, gemini 14, bedrock 14, xai 15, deepseek 16, metaai 16, zai 17, mistral 18, sakanaai 18, perplexity 20, azure 30, groq 32, cerebras 33, cohere 33, nvidianim 33, togetherai 34, moonshot 34, alibaba 35, modular 36, openrouter 40, localai 50, lmstudio 52, ollama 54.
- `hasServerConfigKey` is set (grep) for: alibaba, anthropic, azure, bedrock, deepseek, gemini, groq, localai (`'hasLlmLocalAIHost'`), mistral, moonshot, nvidianim, ollama, openai, openrouter, perplexity, togetherai, xai.
- Example vendors: `ModelVendorOpenAI` `src/modules/llms/vendors/openai/openai.vendor.ts:20-45` (`DOpenAIServiceSettings {oaiKey, oaiOrg, oaiHost, csf?}` L10-18; `hasServerConfigKey: 'hasLlmOpenAI'` L27; `rpcUpdateModelsOrThrow: apiAsync.llmOpenAI.listModels.query({ access })` L43; `_csfOpenAIAvailable = !!(s?.oaiHost || s?.oaiKey)` L47-49). `ModelVendorLocalAI` `localai.vendor.ts:13-46` reuses `ModelVendorOpenAI.rpcUpdateModelsOrThrow` (L44). `ModelVendorLMStudio` `lmstudio.vendor.ts:12-38` (default host `http://localhost:1234` L25). `ModelVendorOllama` `ollama.vendor.ts:13-39` (`apiAsync.llmOllama.listModels.query` L37). `ModelVendorOpenRouter` `openrouter.vendor.ts:31-79` (`hasFreeModels: true` L38; `rateLimitChatGenerate` waits 5 s for free models L59-73; `requireParameters` → access `orRequireParameters` L55).
- Server-config helpers: `findServiceAccessOrThrow(serviceId)` `src/modules/llms/vendors/vendor.helpers.ts:11-27` (returns `{service, serviceSettings, transportAccess: vendor.getTransportAccess(service.setup), vendor}`); `vendorHasServerConf(vendor)` L29-32 (`hasServerConfigFn(getServerConf())` else `hasServerConf(hasServerConfigKey)`).
- `ServerConf = LegacyServerConf`, `ServerConfFlag`, `hasServerConf` — `src/common/app.serverconf.ts:12,15,21-24`.

### Service / access types
- A service is a user-visible instance of a vendor: `DModelsService` `src/common/stores/llms/llms.service.types.ts:10-27` (`id`, `label`, `vId`, `setup`, `defsV?` L22, `accessStatus?` L26); `DModelsServiceAccessStatus` L30-33 (`freeModelsOnly: 'free-tier' | 'key-limit-zero'`, `freeRequestsPerDay` — server schema `ListModelsAccessStatus_schema` `src/modules/llms/server/llm.server.types.ts:181-184`).
- "Transport access" objects carry the dialect + credentials: e.g. `openAIAccessSchema` `src/modules/llms/server/openai/openai.access.ts:108-124` with a 20-value `dialect` enum (L109-113), `clientSideFetch`, `orRequireParameters` L120, `dsProtocol` L123. Five server routers exist: `appRouterEdge` `src/server/trpc/trpc.router-edge.ts:19-31` (`llmAnthropic` L23, `llmBedrock` L24, `llmGemini` L25, `llmOllama` L26, `llmOpenAI` L27) — one OpenAI-compatible router serves many dialects.

### Adding a vendor / model family [DOC] (kb/modules/LLM-vendor-integration.md, 155 lines)
- Path 1 "Dynamic Backend (preferred)" L19-23: add `{vendor}.models.ts` (+ optional `{vendor}.wiretypes.ts`) and a hostname heuristic in `listModels.dispatch.ts`; everything rides on `dialect: 'openai'`.
- Path 2 "Registered Vendor" L55-77 with compile-gated surfaces: `vendors.registry.ts`, the `LLMVendorIcon.tsx` map + `npm run gen:icon-sprites`, the `LLMVendorSetup.tsx` map + `VENDOR_DOCS`, `llms.defs.manifest.ts`, the `openai.access.ts` dialect enum + switch, two switches in `listModels.dispatch.ts`, `chatGenerate.dispatch.ts`, `llm-registry-sync`, `env.server.ts`, …
- Code anchors confirmed for those surfaces: `LLMVendorIcon.tsx:7` ("fallback icon"); sprite generator `tools/develop/gen-icon-sprites/generate-llm-sprites.ts:3-9` (output `src/modules/llms/components/LLMVendorIconSprite.tsx`, L20; refuses inner `id=`/`url(#…)` L85; `--check` staleness L199).
- Doc inaccuracy: the kb says `llmsHostnameMatches()` lives in `openai.access.ts` (kb L136); code defines it in `src/modules/llms/shared/llm.isomorphic.ts:42-51`.

### OpenAI-compatible auto-detection (models, pricing, capabilities)
- Dispatch root `listModelsRunDispatch(access, signal?)` `src/modules/llms/server/listModels.dispatch.ts:89-102` → `convertToDescriptions` → `llmsAutoImplyInterfaces` (L93) → `llmsWireCompatCacheTag` (L94). `_listModelsCreateDispatch` L129-612 switches on `access.dialect` (L137): anthropic L139-184, bedrock L186-231, gemini L233-265, ollama L267-353, perplexity L355-360, xai L362-367, lmstudio L369-374, zai L376-395, cerebras L397-402, openrouter L404-410, OpenAI-compatible group L412-606 (`/v1/models` fetch L428; hostname heuristics chain L534-575 inside `case 'openai'`; inner dialect switch L475-604 with exhaustive `never` checks L601-610).
- Ollama: `/api/tags` + `/api/show`, `OLLAMA_BASE_MODES` L295, `num_ctx` parsing L317-329, interfaces L332-336 (FACT; names as cited).
- LocalAI `src/modules/llms/server/openai/models/localai.models.ts`: `_knownLocalAIPrice = { input: 'free', output: 'free' }` L18; `_hideLocalAIModels` substring hide-list L21-34; interfaces guessed from the model id L60-65; `contextWindow: null` L71 (so max output falls back to "unknown").
- LM Studio `lmstudio.models.ts`: native `/api/v1/models` L18-20; `capabilities {vision, trained_for_tool_use, reasoning}` in the model schema L50-59 drive interfaces L119-125; context = max of `max_context_length` and loaded context L129-132; `chatPrice: { input: 'free', output: 'free' }` L141.
- OpenAI unknown model fallback `src/modules/llms/server/openai/models/openai.models.ts`: `llmsFallbackForOpenAIModel` L1326-1333, `_llmsOpenAIModelFallback` (label `[?]`) L1337-1343, `_llmsOpenAICompatModelFallback` (context 128000 / max 8192) L1353-1359, `_isLikelyResponsesAPIModel` L1361-1366, deny lists L1370-1457, `openAIModelFilter` L1459-1464, `openAIModelToModelDescription` L1466-1477, `openAIInjectVariants` L1479-1481.
- Curated-table resolution `fromManualMapping(mappings, upstreamModelId, created, updated, fallback, disableSymlinkLooks?)` `src/modules/llms/server/models.mappings.ts:226-323`: exact → longest prefix (`'super'`, L239-242) → `fallback` (L246-247) → broken symlink falls back too (L266-272); `'super'` hits get `LLM_LABEL_UNCURATED = '[?]'` (L26) and are unhidden (L290-292); symlink labels `🔗 label -> target` L295. `KnownModel` L206-210, `KnownLink` L215-219, `llmsDefineModels` L195-197, `formatPubDate` L174-187, `llmDevValidateParameterSpecs_DEV` L136-165. `_paramIdToInterface` L39-68 derives interfaces from declared parameter ids; `llmsAutoImplyInterfaces` L74-83.
- Variants: `createVariantInjector(variantMap, defaultOrder)` `src/modules/llms/server/llm.server.variants.ts:27-58` (`_ModelVariantDefinition` L14-21, `ModelVariantMap` L9-11); client id separator `LLMS_VARIANT_SEPARATOR = '::'` `src/modules/llms/llm.client.ts:22`.
- OpenRouter: `orModelFamilyOrder` "doubles as the visibility allow-list" (`openrouter.models.ts:63-78`), `_orPricePerM` with long-context and clock tiers L163-186, `isPostRoutingPrice` L195, interfaces from `architecture.*_modalities` and `supported_parameters` L229-258, hidden rule L490-494, `_openRouterFreeModelsOnly` L533-541, `openRouterFetchListing` (asks `/v1/key` beside the list) L548-569, priced models hidden for free-only keys L589, thinking/non-thinking twins `openRouterInjectVariants` L598-624.
- Anthropic: `llmsAntCreatePlaceholderModel` `anthropic.models.ts:674-730` (0-day placeholder, `idVariant: '::placeholder'` L720, capabilities-derived `parameterSpecs` L690-714); `llmsAntFuseModelKnowledge` L737-754 (API is authoritative for context / max tokens).

---

## b. Model description record (two tiers)

1. Server tier (zod, wire): `ModelDescription_schema` `src/modules/llms/server/llm.server.types.ts:144-161` — `id`, `idVariant?`, `label`, `created?`, `updated?`, `pubDate?` (`/^\d{8}$/`), `description`, `contextWindow: int|null`, `interfaces`, `parameterSpecs?`, `maxCompletionTokens?`, `initialResponseTokensCap?`, `benchmark?`, `chatPrice?`, `hidden?`. Top-level `ModelDescriptionSchema` L9. `PricingChatGenerate_schema` L42-62, `TieredPricing_schema` L36, `ModelParameterSpec_schema` L66-142, `ListModelsResponse_schema` L187-190.
2. Client tier (persisted data-at-rest): `DLLM` `src/common/stores/llms/llms.types.ts:23-63` — factory (`label`, `created`, `updated`, `pubDate`, `description`, `hidden`), hard (`contextTokens`, `maxOutputTokens`, `interfaces`, `benchmark {cbaElo?}`, `pricing`, `parameterSpecs`, `initialParameters`), refs (`sId`, `vId`, `firstSeen`), user overrides (`userLabel`, `userHidden`, `userStarred`, `userContextTokens`, `userMaxOutputTokens`, `userPricing`, `userParameters`), clone metadata (`isUserClone` L61, `cloneSourceId` L62).
3. Bridge: `_createDLLMFromModelDescription(d, service)` `src/modules/llms/llm.client.ts:132-218` — id `${service.id}-${id[-variant]}` L149; maxOutput = half the context window L136; `llmResponseTokens` initial L139-140; `llmRef/llmResponseTokens/llmTemperature` nulled under `LLM_IF_NoTemperature` L170-177; pricing keeps `cType` stripped and `_isFree` L198-211; `applyModelParameterSpecsInitialValues` L215. Client fallback interfaces `[LLM_IF_OAI_Chat, LLM_IF_OAI_Fn]` L130, L142.
- Capability vocabulary: `DModelInterfaceV1` `llms.types.ts:229-253` (chat/function-call/vision/reasoning/prompt-caching/tools/hotfix flags such as `hotfix-no-temperature`, `hotfix-strip-images`, `hotfix-sys0-to-usr0`); `LLM_IF_*` consts L257-280; `LLMS_ALL_INTERFACES` L284-311.
- Visibility helpers: `getLLMLabel` L85, `isLLMHidden` L97 (`llm.userHidden ?? llm.hidden ?? false`), `isLLMVisible` L101, `getLLMContextTokens` L113, `getLLMMaxOutputTokens` L129, `getLLMPubDate` L141, `LLM_RECENTLY_PUBLISHED_DAYS = 45` L152, `isLLMRecentlyPublished` L158, `getNewestModelsByVendor` L184-215 (`maxNew = 5`, `maxFallback = 2` L189).

---

## c. Client side

### Store, build and refresh
- `useModelsStore` `src/common/stores/llms/store-llms.ts:78`; persist name `'app-models'` L491, version 5 L502, `migrate` L503-546, `onRehydrateStorage` L558-585.
- `setServiceLLMs` L93-187: re-applies user edits L115-125; `stampFirstSeen` L102 (first listing only; clones do not count); prunes stale `userParameters` L127-167 (implicit ids kept L135; ids no longer in the spec deleted L140-142; enum values no longer allowed deleted L147-159; comment L165: the `-1` adaptive-thinking sentinel must be skipped by range checks); user clones preserved L175-176; `llmsAssignmentsPruneStale` L183; changelog diff L185.
- Listing fetch `llmsUpdateModelsForServiceOrThrow(serviceId, changelog, signal?)` `src/modules/llms/llm.client.ts:54-128`: react-query key `llmsListServiceModelsQueryKey` L45-47; CSF preload L70-77; direct (client fetch) vs tRPC L79-85; errors go to the changelog L89; `setServiceLLMs` L102-108; `setServiceAccessStatus` L111; `stampServiceDefs(llmsDefsVersionFor(vendor.id, service.setup))` L114.
- Refresh sessions `src/modules/llms/llm.client.refresh.ts`: `REFRESH_CONCURRENCY = 4` L18; `LlmsRefreshOptions {via, at?, preStampDefs?}` L21-25; `useModelsRefreshBatchStore` L41-49; `llmsRefreshAllServices` L74-76; `llmsRefreshServices` L83-117 (one session, joins in-flight L85-86); `_runLLmRefreshSession` L119-160 (`staleTime: 0`, `preStampDefs` L133-134, `rerankLLMsByServices` L159); `useModelsRefreshSummary` L186-218.
- Changelog `src/common/stores/llms/llms.changelog.ts`: `DModelsChangelogEntry` L20, `DModelsChangelogVia = 'service' | 'all' | 'boot'` L37, `llmsChangelogIsRouter` L81 (aggregators: "a routing swing is not a model change" L77), `MODELS_CHANGELOG_REF_CAP = 32` L87, `llmsDiffServiceModels` L110 (factory fields only, ignores user clones L108/L117), `llmsChangelogIsEventless` L208, `llmsChangelogIsMeaningful` L213, `llmsChangelogPruneEntries` L243.

### Manifest / semantic-hash bucket refresh
- `LLMS_DEFS_MANIFEST` `src/modules/llms/server/llms.defs.manifest.ts:39-83` (one bucket per `ModelVendorId`; `LlmsDefsBucketId = ModelVendorId | '_shared' | '_openaiCompat'` L36; `LlmsDefsManifestEntry {files, epoch?, ignoreImports?}` L30-34); extra buckets L87-141 (`_shared` claims `models.mappings.ts`, `llm.server.variants.ts`, `llm.server.types.ts`, `listModels.dispatch.ts`, `epoch: 1` L99; `_openaiCompat` L109-139 with `ignoreImports` L130-138).
- Generator `tools/develop/gen-llms-defs/generate-llms-defs.mjs`: `SCHEME_REV = 1` L41; `fileDigest` L88-105 (TypeScript `transpileModule` with `removeComments`, LF newlines, sha256 of `${relPath}\n${normalized}`); `bucketDigest` L108-115; gates `checkExistenceAndCoverage` L129-141 (every `*.models.ts` must be claimed), `relativeValueImports` L144-163, `auditImports` L166-186; version = 12 hex of `_sha256(`${sharedDigest}\n${bucketDigest(entry)}`)` L228-232 (so `_shared` rolls every bucket); `--check` exit 2 L244-247. Wired by `package.json` `predev` (L9), `predev-debug` (L10), `prebuild` (L13).
- Output `LLMS_DEFS_VERSIONS` `src/modules/llms/server/gen/llms.defs.versions.ts:10-37` (26 keys).
- Consumer `llmsDefsVersionFor(vendorId, serviceSetup)` `src/modules/llms/llm.client.defs.ts:16-20`.
- Boot refresh `llmsRefreshStaleServicesOnBoot(remoteServices, existingServices)` `src/common/logic/llmsRefreshStaleServicesOnBoot.ts:23-83`: creates services for vendors with a server config L35-45; stale = just-created or `service.defsV !== llmsDefsVersionFor(service.vId, service.setup)` L49-55; `llmsRefreshServices(staleServiceIds, {via: 'boot', preStampDefs: true}, 'boot-refresh-stale')` L64; auto re-assign domains L67-75 (`assignDomainModelAuto('primaryChat')` if initially empty, else `assignDomainModelAutoIfStale` for primaryChat/codeApply/fastUtil).
- kb cross-check: kb/modules/LLM-defs-refresh.md names `llmsRefreshStaleServicesOnBoot`, `generate-llms-defs`, `transpileModule` (sections "Version derivation" L28, "Buckets and attribution" L47, "Boot flow" L77) — consistent with code [DOC headings, code confirmed above].

### Access checks, "labs" gating, hidden models
- Setup validity / access: `useServiceSetup(serviceId, vendor)` `src/modules/llms/vendors/useServiceSetup.ts:20-81` (`validateSetup` L44, `vendorHasServerConf` L52, drops errored listings on settings change L70-73). `useLlmServiceAccess(llmId, fallbackFirstOf)` `src/common/stores/llms/hooks/useLlmServiceAccess.ts:20-43` (LLM's own service if vendor matches, else first service of that vendor L27-34). `useModelServiceClientSideFetch` `hooks/useModelServiceClientSideFetch.ts:66-99` (`CSF_SETUP_KEY = 'csf'` L10; `csfOffReason` L84-85); `useAllServicesDCStatus` L17-29 / `_computeAllServicesDCStatus` L36-51.
- "Labs": FACT (grep, case-insensitive `labs`) there is no labs / feature-flag gating anywhere in `src/modules/llms` or `src/common/stores/llms` (only false positives in vendor names). UX Labs flags live in `src/apps/settings-modal/UxLabsSettings.tsx:37-45` and none is LLM-related. The only "gates" on models are: `hidden`/`userHidden`, service `accessStatus.freeModelsOnly`, per-parameter `hidden`, and `useUIComplexityMode() === 'extra'` for cost panels.
- Hidden / unlisted: factory `hidden` (`DLLM.hidden`), user `userHidden`, symlinks hidden by default (`models.mappings.ts:263`), `[?]` uncurated. UI: `ModelsList.tsx` (`src/modules/llms/models-modal/`) L108 `isLLMHidden`, hide/unhide button L277 → `updateLLM(llmId, { userHidden })` L315, skip unless `showHiddenModels` L332-333; `useVisibleLLMs` `src/common/stores/llms/llms.hooks.ts:38-60` feeds the picker (`useLLMSelect.tsx:172`); "free only / hide free" bulk actions `ModelsConfiguratorModal.tsx:229,236`; per-vendor hide lists (OpenRouter L490-494, LocalAI L21-34).
- Picker `useLLMSelect(llmId, setLlmId, options)` `src/common/components/forms/useLLMSelect.tsx:156-406`: option bag L131-145 (`setLlmToAuto` L140, `isLlmAuto` L141, `autoModelLabel` L142); special ids `LLM_SPECIAL_AUTO_ID = '_AUTO_'` L36 and `LLM_SPECIAL_CONFIGURE_ID = '_CONF_'` L35; `onSelectChange` L313-320 (Auto → `setLlmToAuto?.()` L317); Auto option L358-369; closed-select optimisation above 10 models L31, L210; feature chips L243-260 (free, ➕ clone, 🧠 reasoning, 🌐 web search, 🔊 audio, 🖼️ image).

---

## d. ROUTING (exhaustive)

### d1. Model Domains — what a domain is
- FACT: a domain is a named *use case* with (1) an optional user pin and (2) an automatic resolver. Ids: `DModelDomainId` `src/common/stores/llms/model.domains.types.ts:4-30` = `'primaryChat'` L9, `'codeApply'` L14, `'fastUtil'` L19, `'imageCaption'` L24, `'scratchChat'` L29.
- `ModelDomainSpec` `model.domains.registry.ts:5-20`: `requiredInterfaces?`, `autoStrategy: 'topVendorTopLlm' | 'topVendorLowestCost'` L17, `fallbackDomain?` L18, `editorialFallbackDomain?` L19. `ModelDomainsRegistry` L25-69: primaryChat = topVendorTopLlm; codeApply requires `LLM_IF_OAI_Fn`, `fallbackDomain: 'fastUtil'` L42; fastUtil = topVendorLowestCost + `LLM_IF_OAI_Fn` L50; imageCaption `fallbackDomain: 'primaryChat'` L59; scratchChat = topVendorLowestCost with `editorialFallbackDomain: 'fastUtil'` L67. `ModelDomains_MaxFallbackHops = 1` L71.
- Surprise (FACT): `ModelDomainsList` L23 = `['primaryChat','codeApply','fastUtil','imageCaption']` — `scratchChat` is in the type and registry but not in the list (so not iterated by UIs such as `ModelsConfiguratorModal`).
- Configuration record `DModelConfiguration` `src/common/stores/llms/modelconfiguration.types.ts:11-30` (`mct: 'model-parametric'`, `domainId`, `modelId: DLLMId | null` where null = "explicitly no model" L18, `modelParameters?` L29); `createDModelConfiguration` L35-42, `createDModelConfigurationPrimaryChat` L45-46. FACT: `config.modelParameters` has no reader outside this file and `store-llms-domains_slice.ts:224-227` (grep) — INFERENCE: reserved for per-domain parameter overrides, not wired to requests yet.

### d2. Auto resolution — exact functions and layers
- State/actions `createLlmsAssignmentsSlice` `src/common/stores/llms/store-llms-domains_slice.ts:37-86` (`modelAssignments` L20-24; `assignDomainModelAuto` L44 removes the pin; `assignDomainModelAutoIfStale(domainId, alsoWhenInvisible)` L54-70; `assignDomainModelId` L72-84: nullish → Auto, else `createDModelConfiguration(domainId, llmId, undefined)`). `llmsAssignmentsPruneStale` L204-219 drops a pin whose model disappeared (→ Auto).
- Resolver `_resolveModelDomain_SLOW(modelDomainId, modelAssignments, llms, hop = 0)` `src/common/stores/llms/hooks/useModelDomain.ts:42-77`: (1) valid pin → `{config, isAuto: false}` L50-59; (2) Auto: `llmsAuto_ModelIdForDomain_SLOW` with the primaryChat pin as tie-break L62; (3) fallback domain if `hop < ModelDomains_MaxFallbackHops` L68-73, result is `isAuto: true`; (4) unresolved `{config: undefined, isAuto: true}` L75. `ModelDomainResolution {config, isAuto}` L17-20.
- Memoisation: `_cachedResolutions` L81 + `llmsResolvedModelDomain` L91-105 (identity-keyed cache, recycles equal output). Hooks `getDomainModelConfiguration` L112-115, `setPrimaryChatModelId` L122-124, `useModelDomain` L133-164, `useModelDomainAutoModelLabel` L170-179; batch `useModelDomains` `hooks/useModelDomains.ts:36-38`.

Excerpt 1 — `src/common/stores/llms/store-llms-domains_slice.ts:258-282` (`llmsAuto_ModelIdForDomain_SLOW`):
```ts
const domainSpec = ModelDomainsRegistry[domainId];
universe = _allowedDomainLlmsOrUniverse(domainSpec?.requiredInterfaces, universe);          // L262  layer 1: capability filter
const editorialPick = llmsEditorial_ModelIdForDomain_SLOW([domainId, domainSpec?.editorialFallbackDomain].filter(d => !!d), universe);  // L265-268  layer 2
if (editorialPick) return editorialPick;
switch (domainSpec?.autoStrategy) {                                                          // L272  layer 3: heuristic
  case 'topVendorTopLlm': return _strategyTopQuality(_groupLlmsByVendorRankedByElo(universe));  // L274-275
  case 'topVendorLowestCost': return _strategyTopVendorLowestCost(_groupLlmsByVendorRankedByElo(universe), chatPinLlmId); // L277-278
}
return undefined;
```
- Layer 1: `_allowedDomainLlmsOrUniverse` L233-245 relaxes the `requiredInterfaces` filter when nothing matches.
- Layer 2: editorial table `EditorialDefaults` `src/common/stores/llms/model.domains.editorial.ts:71-139` (15 primaryChat picks starting `claude-opus-5-6` L75; codeApply starts `models/gemini-4-helium` L93; fastUtil starts `claude-haiku-5-5` L111; imageCaption starts `models/gemini-3.8-flash` L129; `scratchChat: []` L137). `llmsEditorial_ModelIdForDomain_SLOW(domainIds, universe)` L151-182: for each pick, exact `llmRef === modelId` (L169) wins over a relaxed match (prefix or dot/dash-insensitive, L173), hidden models skipped L163. `_EditorialPick` L35-45 binds ids to literal unions (`_assertEditorialVendorsAreValid` L48). Comment L61: "No previous-generation fallbacks: when a pick is not in the user's list, the ELO/cost heuristic takes over." Also `EditorialVideoInput` L187, `llmsEditorialVideoInputPick` L202-210.
- Layer 3: `_groupLlmsByVendorRankedByElo` L335-362 (drops hidden; cost rank from parameter-multiplied pricing L342; vendors sorted by their best ELO); `_strategyTopQuality` L289-292 (best vendor → its best model); `_strategyTopVendorLowestCost` L294-330 (within the top-ELO vendor: cheapest model that has a `cbaElo`, else cheapest, else the chat pin if it is a candidate); benchmark cost `_getLlmCostBenchmarkFromPricing` L365-369 (100k input + 10k output).
- Broader heuristics: `llmsHeuristicGetTopDiverseLlmIds(count, requireElo, fallback?)` L110-141 (one model per vendor, padded with `fallback` L136-138); `llmsHeuristicGetTopFastLlmIds(count)` L149-186; `llmsHeuristicGetStarredLlmIds` L191; `createDModelConfigurationAuto` L224-228.

### d3. Where domains are consumed (callers, grep)
- Chat: `useChatLLMDropdown` `src/apps/chat/components/layout-bar/useLLMDropdown.tsx:205-216` (`useModelDomain('primaryChat')` L209, `setChatLLMId={setPrimaryChatModelId}` L212; `handleChatLLMChange` L47-49 only sets, never unsets — so the chat dropdown has no "Auto" entry); `Composer.tsx:169`, `ChatMessageList.tsx:85` (same domain). `getChatLLMId()` `store-llms.ts:602-604` = `getDomainModelConfiguration('primaryChat')?.modelId`.
- Feature callers of `getDomainModelIdOrThrow(tryDomains, requireFunctionCallTools, requireImageInput, useCaseLabel)` `store-llms.ts:607-628`: `agiAttachmentPrompts.ts:25` (`['fastUtil','primaryChat']`), `autoTitle.ts:18` (`['fastUtil']`), `agiFixupCode.ts:137` (`['codeApply']`), `imageCaptionFromImage.ts:39` (`['imageCaption','fastUtil']`), `autoChatFollowUps.ts:141` (`['codeApply']`), `imaginePromptFromText.ts:19` (`['fastUtil']`).
- Settings UI: `FormControlDomainModel` `src/apps/settings-modal/AppChatSettingsAI.tsx:66-94` renders `codeApply` L170-171, `fastUtil` L185-186, `imageCaption` L201-202 with Auto (`setLlmToAuto: assignDomainModelAuto`, `isLlmAuto`, `autoModelLabel` L76-82). `ModelsList.tsx:250-251` shows Code/Fast chips (solid when pinned, soft when Auto); `LLMOptionsModal.tsx:433-434` toggles pin/Auto per domain (`useModelDomains` L105).

### d4. "Purpose"-scoped models and Beam
- FACT: there is no purpose→model binding. `store-purposes.ts` (`src/apps/chat/components/persona-selector/`) only stores `hiddenPurposeIDs` (default `['Developer','Designer','YouTubeTranscriber']` L21; persist `'app-purpose'` L36, version 2 L42) and contains no llm/model reference (grep). `SystemPurposeId` `src/data.ts:3`, `SystemPurposeData` L7-18 has no model field. A message records who wrote it: `DMessage.purposeId` `src/common/stores/chat/chat.message.ts:25` (marked deprecated L24) and `DMessageGenerator` `{mgt: 'aix', aix: {vId, mId}}` L114-128.
- Path correction: `src/modules/beam/beam.scatter.ts` does not exist; the file is `src/modules/beam/scatter/beam.scatter.ts` (459 lines). FACT: it does not pick models per purpose. `BRay` L27-36 (`rayLlmId`), `createBRayEmpty` L39-50, `rayScatterStart` L52-126, `setRayLlmIds(rayLlmIds)` L319-332, `importRays` L269-317, `startScatteringAll` L335-346, `_storeLastScatterConfig` L435-439.
- Ray models come from (in order) — `open()` `src/modules/beam/store-beam_vanilla.ts:76-126`: existing rays; else the persisted `lastConfig` (L116, `loadBeamConfig` L136-143); else a one-time heuristic (L120-125).

Excerpt 2 — `src/modules/beam/store-beam_vanilla.ts:120-125`:
```ts
// it no config (first-time): Heuristic: auto-pick the best models for the user, based on their ELO and variety
const autoLlmIds = llmsHeuristicGetTopDiverseLlmIds(SCATTER_RAY_DEF, true, initialChatLlmId ?? undefined);
if (autoLlmIds.length > 0) {
  setRayLlmIds(autoLlmIds);
  setCurrentGatherLlmId(autoLlmIds[0]);
}
```
- Beam config persistence `src/modules/beam/store-module-beam.tsx`: `BeamConfigSnapshot` L16-22 (`rayLlmIds`, `gatherFactoryId`, `gatherLlmId`); user `presets` L28 / `lastConfig` L29; `addPreset` L80-88; `updateLastConfig` L99-103; persist `'app-module-beam'` L136 version 1 L137; `updateBeamLastConfig` L188-190. Ray-count presets `SCATTER_RAY_PRESETS = [2, 4, 8, 16]`, `SCATTER_RAY_DEF = 2`, `SCATTER_RAY_MAX = 24` `src/modules/beam/beam.config.ts:18-21`. Beam passes the chat model in: `ConversationHandler.tsx:289-290` (`getChatLLMId()`).
- Merge behaviour that is model-aware: `getBeamGatherStripBlockTypes` L184-186 strips `aix.thinking`/`aix.tools` of other models before a Merge.

### d5. Fallback / tier / forwarder / adaptive / upgrade / clone — every grep hit
- `forwarder`, `AdaptiveModel`, `annulled`, `autoUpgrade`, `createModelClone`: FACT no match (case-insensitive, also stems `annul`, `autoupgrad`) in `src/modules/llms`, `src/common/stores/llms`, `src/modules/aix/client`. There is no model-level auto-router, forwarder, or upgrade/downgrade chain at this commit. INFERENCE: "routing" in this codebase = Model Domains + OpenRouter provider routing.
- Fallback (all senses): (1) domain fallback — `fallbackDomain` registry L18 (codeApply→fastUtil L42, imageCaption→primaryChat L59), `editorialFallbackDomain` L19/L67, hop cap L71, logic in `useModelDomain.ts:66-73`; (2) editorial: no previous-generation fallback (`model.domains.editorial.ts:61`); (3) curated-table `fallback` (`models.mappings.ts:226-272`); (4) client `_fallbackInterfaces` (`llm.client.ts:130,142`); (5) half-context max output (`llm.client.ts:136`); (6) runtime parameter fallbacks `LLMImplicitParametersRuntimeFallback` (`llms.parameters.ts:31-36`); (7) `useLlmServiceAccess` fallback-to-first-service (`useLlmServiceAccess.ts:33-34`); (8) Beam padding (`store-llms-domains_slice.ts:136-138`); (9) "newest by pubDate" fallback (`llms.types.ts:210-213`); (10) explicit no-auto-fallback notes for session handles (`aix.client.ts:264,280`).
- `serviceTier`: parameter `llmVndOaiServiceTier` registry `llms.parameters.ts:463` (`values: ['flex','fast','ultrafast']`, `enumXPrice: {flex: 0.5, fast: 2, ultrafast: 6}` L472-473; comment L464-467: a served downgrade is billed at standard rates and the parser turns the served tier into a confirmed multiplier); wire `vndOaiServiceTier` (`aix.client.ts:184`; zod enum `aix.wiretypes.ts:605`); spec ids `llm.server.types.ts:115`; UI `LLMParametersEditor.tsx:585-596` (+ options L107-112); pricing note `llms.pricing.ts:98`. Commits: `5579c9b41` 2026-09-03 (parameter), `b83e53847` 2026-09-22 (OpenRouter passthrough).
- "Adaptive": only Anthropic *adaptive thinking* — `-1` sentinel in `llmVndAntThinkingBudget` (doc `llms.parameters.ts:227-250`; client maps `-1 → 'adaptive'` `aix.client.ts:151`; UI switch `LLMParametersEditor.tsx:397-399,488-501`).
- "Downgrade": only (a) service-tier billing (`llms.parameters.ts:471`, `llms.pricing.ts:98`, UI tooltip L588) and (b) hotfix `LLM_IF_HOTFIX_Sys0ToUsr0` "downgrade system to user messages" (`llms.types.ts:310`). "Upgrade": only a NVIDIA NIM upgrade notice (`OpenAIServiceSetup.tsx:28-41`) and store migrations.
- "Routing": OpenRouter `requireParameters` "Strict provider filtering" vs "Best-effort routing" (`OpenRouterServiceSetup.tsx:140`, `openai.access.ts:119`); `llmsChangelogIsRouter` ignores provider swings in the changelog (`llms.changelog.ts:77,155`).
- Clone (user-created model variants): `createDLLMUserClone(sourceLlm, cloneLabel, cloneVariant)` `llm.client.ts:232-274`, `getDLLMCloneId` = `${sourceId}::${variant}` L280-282; store action `userCloneLLM` `store-llms.ts:56,320-339` (null if id exists L326-327); survives refresh L175, L205; `LLMOptionsClone.tsx:15-132` ("EXPERIMENTAL" L114; variant sanitised L47); only clones may edit interfaces (`LLMOptionsModal.tsx:113,457`); "Cloned from" link L96, L379-384; changelog ignores clones.

---

## e. Parameters system (exhaustive)

### e1. Registry (global definitions) — `DModelParameterRegistry` `src/common/stores/llms/llms.parameters.ts:94-618`
- ≥35 entries (grep `^  llm…: _`), `as const satisfies Record<string, _ParameterRegistryEntry>`. Entry interface L41-84: value type (`integer | float | string | boolean | enum`), `range`, `nullable`, `writeFactoryValue` (default written into `initialParameters`), `values`, `enumXPrice` (L83), `description`, `required`, `hidden`.
- Implicit (always present) `LLMImplicitParameterIds = ['llmResponseTokens','llmTemperature']` L22-25; runtime fallback `{ llmResponseTokens: 8192 }` L31-36.
- Reasoning / thinking entries: `llmVndAntEffort` L161, `llmVndGemEffort` L169 ("Thinking Level"), `llmVndOaiEffort` L177 (none…max), `llmVndMiscEffort` L185, `llmVndAntThinkingBudget` L251 (range [1024, 65536], default 16384, nullable; semantics L233: `-1` = adaptive, `null` = off; L248: any non-null value disables temperature), `llmVndGeminiThinkingBudget` L391 (range [0, 24576]), `llmVndAntInfSpeed` L208 (`enumXPrice: {fast_2x: 2, fast_6x: 6, fast: 6}` L215), `llmVndOaiServiceTier` L463, `llmRef` L98, `llmResponseTokens` L105, `llmTemperature` L115 (range [0.0, 2.0], nullable), `llmTopP` L129, `llmForceNoStream` L146, `llmVndBedrockAPI` L312.
- Other entries (destructured by the client, `aix.client.ts:89-101`): tool/search switches per vendor (Anthropic web search/fetch/skills/code sandbox, Gemini Google Search/URL context/code execution/image size/aspect ratio/agent viz, OpenAI web-search context/verbosity/image generation/code interpreter/persistent reasoning/reasoning mode, OpenRouter web tools, Perplexity search mode/date filter, xAI searches/code execution, DeepSeek search/read-url).

### e2. Per-model spec — `DModelParameterSpec` L663-686 (server schema `ModelParameterSpec_schema` `llm.server.types.ts:66-142`)
- `paramId`, `required`, `hidden`, `initialValue`, `enumValues` L679, `rangeOverride: [min, max]` L673, `enumOverlayXPrice` L685. Types: `DModelParameterValues` L624, `DModelParameterId = keyof typeof DModelParameterRegistry` L628, `DModelParameterValue` L631, `DModelParameterSpecAny` L652.
- FACT: `rangeOverride` is used by exactly one model table — `src/modules/llms/server/gemini/gemini.models.ts:294` (thinking-budget range per model) — and read only by `LLMParametersEditor.tsx:409`. The Anthropic budget slider uses the registry range (L506). Interfaces are derived from declared params: `_paramIdToInterface` `models.mappings.ts:39-68`.
- DEV validation of specs at listing time: `llmDevValidateParameterSpecs_DEV` `models.mappings.ts:136-165`; wire validation: `temperature: z.number().min(0).max(2)` `src/modules/aix/server/api/aix.wiretypes.ts:514`, `maxTokens: z.number().min(1)` L515, `reasoningEffort` enum L553, `vndAntThinkingBudget: z.number().or(z.literal('adaptive'))` L566.

### e3. Value layers (user-level vs model-level)
- `getAllModelParameterValues(initialParameters, userParameters)` L722-735 = runtime fallback → model `initialParameters` → user `userParameters` (legacy image-generation migration L730-732). `applyModelParameterSpecsInitialValues(destValues, specs, overwriteExisting = false)` L696-719 (spec `initialValue`, else registry `writeFactoryValue`). `duplicateDModelParameterValues` L691.
- Model-level user defaults are stored on the model (`DLLM.userParameters`, edited through `LLMOptionsGlobal` → `updateLLMUserParameters` / `deleteLLMUserParameter`, `LLMOptionsGlobal.tsx:19-25`). Per-request layers: `_aixResolveLLMParametersForClient(llm, clientOptions)` `src/modules/aix/client/aix.client.ts:77-80` — "model defaults, the user's (or a persona/chat replacement), per-call writes"; `AixClientOptions.llmUserParametersReplacement` L255 and `llmParamsWrite` L256 (a per-call write can never retarget `llmRef`, L79).
-FACT: user-level parameter pruning on refresh (`store-llms.ts:127-167`) keeps only ids still in the spec and enum values still allowed.

### e4. UI generation — `LLMParametersEditor` `src/modules/llms/models-modal/LLMParametersEditor.tsx:262-1141`
- FACT: the editor is hand-written per parameter, not reflected from the registry; a control renders iff `showParam(paramId)` L390-392 (`paramId in modelParamSpec && !modelParamSpec[paramId]?.hidden`). Specs are indexed by `paramId` L283-285.
- Options tables are static constants (L29-259) and filtered to the model's `enumValues` by `llmParametersFilterEffortOptions(options, spec, registryKey)` L79-93, which is type-checked for exhaustiveness (`_OptionsMissingValues` L72: a registry value missing from a table fails the build). "Default" = the `_UNSPECIFIED` sentinel L24 → `onRemoveParameter` (so "unset" really sends nothing).
- It is mounted in exactly one place: `LLMOptionsGlobal` (`LLMOptionsGlobal.tsx:32-40`; itself in `LLMOptionsModal.tsx:373`) with `parameterOmitTemperature = llm.interfaces.includes(LLM_IF_NoTemperature)` L35, `baselineParameters = llm.initialParameters` L36, `parameters = llm.userParameters` L37.

Excerpt 3 — `LLMParametersEditor.tsx:390-392` and `79-93`:
```ts
function showParam(paramId: DModelParameterId): boolean {
  return paramId in modelParamSpec && !modelParamSpec[paramId]?.hidden;
}
export function llmParametersFilterEffortOptions<K extends DModelParameterId, T extends { value: string, label: string }>(
  options: readonly T[] & ([_OptionsMissingValues<K, T>] extends [never] ? unknown : { missingRegistryValues: _OptionsMissingValues<K, T> }),
  spec: DModelParameterSpecAny | undefined,
  registryKey: K,
): T[] | null {
  if (!spec) return null;
  const registry = DModelParameterRegistry[registryKey];
  const allowedSet = new Set((spec.enumValues as readonly string[] | undefined) ?? ('values' in registry ? registry.values : []));
  const filtered = options.filter(o => o.value === _UNSPECIFIED || allowedSet.has(o.value));
```
- Temperature: slider 0..1, unlocked to 2 by the "overheat" toggle (L366-371, L378-386, `max={overheat ? 2 : 1}` L436); locked by `tempLocked` L420 (`LLM_IF_NoTemperature` unless OpenAI effort is `'none'` L417 — mirrored by `hotfixOmitTemperature` `aix.client.ts:120` — or Anthropic thinking on). Output-tokens slider 256..`maxOutputTokens` step 256 L475-482; "no context window" warning L471-472.
- Reasoning effort / thinking budgets: Anthropic adaptive-only switch L488-501 else budget slider L502-525; Anthropic Effort (xhigh/max hidden when thinking is off on adaptive-only models L539); Gemini "Thinking Level" L543-554; Gemini budget slider using `rangeOverride` L408-409, L769-803 (undefined = Auto, 0 = Off L404-405); OpenAI "Reasoning Effort" incl. the "Persistent" pseudo-option that writes `llmVndOaiPersistent: '24h'` (L58-61, L302, L560-567); "Reasoning Mode" L572-583; service tier with live price labels L304-307, L585-596; misc "Thinking" relabelled "On" on pure toggles L88-91.

Excerpt 4 — `LLMParametersEditor.tsx:304-307` (price follows the parameter):
```ts
oaiServiceTierOptions: llmParametersFilterEffortOptions(_oaiServiceTierOptions, tierSpec, 'llmVndOaiServiceTier')?.map(o => {
  const m = o.value !== _UNSPECIFIED && tierSpec && llmChatPricing_enumValueMultiplier(tierSpec, o.value);
  return !m ? o : { ...o, description: `${o.description}, ${m === 0.5 ? 'half' : `${m}x`} price` };
}) ?? null,
```

### e5. Mapping to vendor APIs
- Client → wire: `aixCreateModelFromLLMParameters(llmParameters, llmInterfaces, debugLlmId)` `aix.client.ts:82-206` → `AixAPI_Model` (output modalities L108-111; unified `reasoningEffort` = first of Ant/Gem/OpenAI/misc effort L148; vendor-prefixed fields `vndAnt*`, `vndGem*`, `vndOai*`, `vndOrt*` (via `ortWebToolsToAixModel` L193), `vndPerplexity*`, `vndXai*`; `stripUndefined` L137). Session decorations `aixDecorateModelFromGlobals` L208-242.

Excerpt 5 — `aix.client.ts:137-153` (trimmed):
```ts
return stripUndefined({
  id: llmRef,
  temperature: (hotfixOmitTemperature || llmTemperature === null) ? null : llmTemperature, // strippable
  maxTokens: llmResponseTokens ?? undefined,
  reasoningEffort: llmVndOaiPersistent ? undefined : llmVndAntEffort ?? llmVndGemEffort ?? llmVndOaiEffort ?? llmVndMiscEffort,
  ...(llmVndAntThinkingBudget !== undefined ? { vndAntThinkingBudget: llmVndAntThinkingBudget === -1 ? 'adaptive' as const : llmVndAntThinkingBudget } : {}),
  ...(llmVndOaiServiceTier ? { vndOaiServiceTier: llmVndOaiServiceTier } : {}),   // L184
});
```
- Server adapters then translate per dialect under `src/modules/aix/server/dispatch/chatGenerate/adapters/` (e.g. `openai.chatCompletions.ts:281` re-asserts "no web search with minimal reasoning effort").
- kb cross-check: kb/systems/LLM-parameters-system.md (124 lines) describes 4 layers — Registry, Model Specifications, Client Configuration, AIX Translation (headings L11, L20, L34, L54) and names `DModelParameterRegistry`, `getAllModelParameterValues` — consistent with code.

---

## f. Pricing and cost

- Shape `DPricingChatGenerate` `src/common/stores/llms/llms.pricing.ts:14-29`: `input`, `output` (tiered `$ per 1M tokens`: `number | 'free' | {upTo, price}[]`), `cache {read, write?, duration?}`, `tools {webSearch?}`, internal `_isFree`; `DModelPricing` L9; server `PricingChatGenerate_schema` `llm.server.types.ts:42-62`; V2→V3 `portModelPricingV2toV3` L199.
- Math: `getLlmCostForTokens(tierTokens, tokens, pricing)` L69-87 (first tier with `upTo === null || tierTokens <= upTo`; its price applies to all tokens; /1e6); `isLLMChatFree_cached` L43 (memoises `_isFree`).
- Parameter-multiplied pricing: `llmChatPricing_multipliedFromParams(llm, llmParameters, servedMultiplier?)` L104-110 → `_computeMultiplierFromParams` L121-140 → `llmChatPricing_enumValueMultiplier` L146-156 (spec `enumOverlayXPrice` over registry `enumXPrice`) → `_multiplyChatPricing` L159-179. A served tier reported in usage wins over the requested one (comment L98; commit `44bc7b250` 2026-11-20 "a served tier wins over the parameters").
- Actual per-request cost: `metricsComputeChatGenerateCostsMd` `src/common/stores/metrics/metrics.chatgenerate.ts:172` / `_computeCostsFromPricing` L184 (input L212, output L213, cache read/write L230-231, cache discount L245), fed by `_finalizeLlmMetricsWithCosts` `aix.client.ts:833` (L839); stored by `metricsStoreAddChatGenerate` `store-metrics.ts:20`.
- Where cost is shown: `ApproximateCosts` `src/modules/llms/vendors/ApproximateCosts.tsx:51-120` (per-service accumulated spend and cache savings; only in "extra" complexity mode, L62, L69; text "Costs are partial, local to this instance" L78-79) embedded in ~20 `*ServiceSetup.tsx` panels; pre-request estimate in the composer token tooltip `src/apps/chat/components/composer/tokens/TokenTooltip.tsx:46-47,62` and `Composer.tsx:267`; model options LLMOptionsModal.tsx:282 (multiplied pricing), 503 ("free" label); "free" chips in `ModelsList.tsx:107`, `useLLMSelect.tsx:246`, `llms.hooks.ts:70`; domain ranking L365-369; OpenRouter free-model rate limit `openrouter.vendor.ts:62`.
- kb cross-check: kb/modules/LLM-pricing-pipeline.md (99 lines; sections Price shape, Usage parsing, Cost computation, Surfaces, Persistence, Verification) mentions `enumOverlayXPrice`.

---

## g. Keys (server env vs client user), per service

- Central rule `src/modules/llms/shared/llm.isomorphic.ts`: `llmsServerKeyForHost(host, key, ...allowedHosts)` L59-61 (a deployment key is used only when the request targets the deployment's own host), `llmsIsServerHost` L64-68, `llmsHostnameMatches` L42-51 (anti-spoofing), `llmsFixupHost` L7, `llmsApiUrl` L26-32, `llmsIsNativeOpenAIHost` L94, `llmsDeepseekWire` L132-134.
- OpenAI-compatible `openAIAccess(access, modelRefId, apiPath)` `src/modules/llms/server/openai/openai.access.ts:126-545`: pattern `access.oaiKey || llmsServerKeyForHost(access.oaiHost, env.X_API_KEY, [env.X_API_HOST,] DEFAULT_X_HOST)` per dialect; the `openai` case L360-415 is "client-dominated" (client host → client credentials only L369-373; else server env L374-379; key required only on the default host L384-385); multi-key rotation `llmsRandomKeyFromMultiKey` L88-101; Azure `_azureOpenAIAccess` L560-634. Default hosts L24-43, API paths L53-70.
- Anthropic `anthropicAccess(access, apiPath, options?)` `src/modules/llms/server/anthropic/anthropic.access.ts:111`: key = `access.anthropicKey || llmsServerKeyForHost(access.anthropicHost, env.ANTHROPIC_API_KEY, env.ANTHROPIC_API_HOST || DEFAULT…)` L113.
- Gemini `geminiAccess(access, modelRefId, apiPath)` `src/modules/llms/server/gemini/gemini.access.ts:40`: server key only for Google hosts — comment L44 ("caller could point geminiHost at its own server and receive the deployment's GEMINI_API_KEY"), `let geminiKey = clientKey || (isGoogleHost ? env.GEMINI_API_KEY : '') || ''` L49.
- Bedrock `bedrockAccessAsync(...)` `src/modules/llms/server/bedrock/bedrock.access.ts:120`: region from server only L67; bearer token L68-69 or SigV4 keys L72-73 (lines inside a non-exported helper; name [UNVERIFIED]).
- Ollama `ollamaAccess(access, apiPath)` `src/modules/llms/server/ollama/ollama.access.ts:29` (host `access.ollamaHost || env.OLLAMA_API_HOST || DEFAULT_OLLAMA_HOST` L31).
- Env names live in `src/server/env.server.ts` (`*_API_KEY`/`*_API_HOST`, lines 36-113 by grep). Correction: `src/modules/llms/server/llm.server.keys.ts` does **not** exist; only the test `llm.server.keys.test.ts` exists (103 lines; `SERVER_KEYS` L28-48 maps each env key to its access function; asserts "a server key goes to the server's own host only" L60-80).
- Client side: keys are per-service `setup` fields (e.g. `oaiKey`), validated by `vendor.validateSetup` (`useServiceSetup.ts:44`); server-config presence is a boolean flag per vendor (`hasServerConfigKey`, `vendor.helpers.ts:29-32`) so the browser never learns whether a server key exists beyond that flag. Direct Connection (`csf`) lets the browser call the vendor itself (`aix.client.ts:64` loads `aix.client.direct-chatGenerate`).
- Per-vendor routers: `llmOpenAIRouter` `src/modules/llms/server/openai/openai.router.ts:29-159` (`listModels` L32-67 → `listModelsRunDispatch`), `llmAnthropicRouter` `anthropic.router.ts:34-95`, mounted in `appRouterEdge` `src/server/trpc/trpc.router-edge.ts:19-31`.

---

## h. Third-party notices and icon licences

- `src/modules/3rdparty/THIRD_PARTY_NOTICES.md` (38 lines) lists exactly **one** component: **t3-env** (`@t3-oss/t3-env`), **MIT** (L7-16), vendored at `src/modules/3rdparty/t3-env/{index,env-core,standard}.ts` (L10-12), from commits `b13d46b` / `eb37304` (L33-35), purpose: Zod4 migration (L26-29); L37-38 acknowledges the MIT obligations.
- FACT: the `src/modules/3rdparty/` directory contains many more vendored/experimental folders not listed in the notices (aix-anthropic-eviscerate, aix-failure-simulator, aix-gemini-antigravity-probe, aix-protocol-lab, alx-claude-code-eviscerate, firefox-perf, gen-devtools-workspace, gen-icon-sprites, gen-llms-defs, llm-parameter-sweep, model-fingerprint, nvidianim-catalog-sync, swc-minify-check, worktrees) — INFERENCE: these look like first-party dev tools rather than third-party code, but their provenance was not checked [UNVERIFIED].
- Icons: 27 files under `src/common/components/icons/phosphor/` carry a source comment, e.g. `PhKey.tsx:6` "Source: 'https://phosphoricons.com/'" — i.e. Phosphor Icons SVGs inlined as TSX; no licence text is present in the files I checked (grep for license/licence/copyright in `CerebrasIcon/NvidiaIcon/MetaAIIcon/MistralIcon/MoonshotIcon.tsx`, `DeviceSymbols.tsx`, `PhKey.tsx`). Vendor logos: 36 files under `src/common/components/icons/vendors/` with no licence/copyright header found by grep; generated into `LLMVendorIconSprite.tsx` by `tools/develop/gen-icon-sprites/generate-llm-sprites.ts`. Codicon-derived icons (`Codicon*.tsx`) and `src/common/components/icons/{3rdparty,big-agi}/` exist but were not opened [UNVERIFIED licences]. `public/` holds only app PNG icons plus `public/vendor/sheetjs/LICENSE` (the one bundled third-party artefact with a licence file). Phosphor's licence terms themselves are not stated in the repo [UNVERIFIED — check upstream licence].
- Project: MIT, "Copyright (c) 2023-2026 Enrico Ros" (`LICENSE:1-3`); `package.json:2-3` name `big-agi`, version `2.2.0`.

---

## Reusable ideas (my synthesis)
1. Declared-capability model records + per-model parameter specs, with UI controls gated by `paramId in spec && !hidden` and type-checked option tables.
2. Two-tier catalog: versioned server descriptions → persisted client `DLLM` with a strict "factory vs user override" split that survives refreshes (user edits re-applied, stale ones pruned).
3. Semantic-hash versioning per vendor bucket (transpile-normalised digest + import audit) so clients refresh only stale vendors on boot.
4. Use-case "domains" with pin + layered Auto resolver, bounded fallback hops, identity-keyed memo cache and an editorial table typed against literal model-id unions.
5. Price multipliers attached to enum parameter values (service tier, fast mode) with "served beats requested".
6. Host-scoped server keys (a server key never leaves to a client-chosen host) + boolean-only exposure of server config to the browser.

---

## Evolution notes (git log evidence)
- Repo: 9781 commits; 1967 touch `src/modules/llms`; first commit touching it `7a61341d1` 2023-05-13 "rename modules/models to modules/llms".
- `git log --format='%h %ad %s' --date=short -- src/modules/llms | tail -30` (oldest 30, newest→oldest of the tail): dbbc2ead6 2023-05-18 ContentReducer: port · 56e0bbeec 2023-05-18 Removed per-conversation model support · c309aa21d 2023-05-18 useChatLLM on Composer and Message list · c0474b72c 2023-05-18 Dropdown & Chips to show the 2 active models · 26bc0e98d 2023-05-18 Auto-select Chat/Fast LLM IDs · 2a6a7da24 2023-05-17 Improve appearance · 399e7ad6c 2023-05-17 Migrate ChatModelId to LLMId (needs bugfixes) · 64b82059f 2023-05-16 Nothing · 4995e9b7f 2023-05-15 Small fixes · 861213886 2023-05-15 Refactor-ception continues · 46dce05e1 2023-05-15 Minutia · 3cfffa944 2023-05-15 Seems to be working · 690bd6f5c 2023-05-15 Still in a refactoring inception · da833bbb8 2023-05-15 Begin LLM configuration - with a common and per-source part · 7d785ed3d 2023-05-15 Improve OpenAI models metadata heuristics · 674354fc7 2023-05-15 Show that there's a server-side key · 3b0ca6744 2023-05-15 trpc: migrate to Edge functions(!) · 706f5feb9 2023-05-14 trpc: use for openai/chat (non-streaming) · 5f8a8609f 2023-05-14 Show LocalAI models · abbdddf32 2023-05-13 The refactoring inception continues · a54de2626 2023-05-13 Hint at server-side config · f52df1c1b 2023-05-13 Del all sources in dev. · 22e22440c 2023-05-13 Accessible Sources Configuration · 053e485c2 2023-05-13 Cleanups · 2ef75ec94 2023-05-13 Move class · 941168e14 2023-05-13 _Config -> Setup · 50f3f0919 2023-05-13 Default Source Creation · b412236ad 2023-05-13 Simplified yet enhanced the UI · 9a7069caf 2023-05-13 fix react issue & improve list · 7a61341d1 2023-05-13 rename modules/models to modules/llms.
- Note: the very first week already had "Chat/Fast" auto-selection (`26bc0e98d`) and then removed per-conversation model support (`56e0bbeec`) — the ancestor of today's `primaryChat`/`fastUtil` domains.
- First commits (file added): `model.domains.types.ts` + `model.domains.registry.ts` → `84d843b35` 2025-02-13 "LLMs: per-domain configuration"; `hooks/useModelDomain.ts` → `3ec820f21` 2025-02-13 "LLMs: ModelsList for domains"; `DModelDomainId` first appears with `9ae9170dd` 2025-01-09 "DLLMs: ModelConfigurations"; `model.domains.editorial.ts` → `930f727b1` 2026-05-26 "LLms: editorial pick per-domain"; `llms.parameters.ts` → `6e851713b` 2024-12-23 "DLLMs: dynamic parameters system"; `llms.pricing.ts` → `e48305060` 2024-08-17 "AIX: Define ListModels' output, and use it everywhere"; `llms.defs.manifest.ts` → `9ac2f55b6` 2026-08-14 "LLM-defs: manifest, generator, first map"; `llmsRefreshStaleServicesOnBoot.ts` (current name) → `4522a5797` 2026-09-16.
- Pickaxe (`-S`, oldest commit touching `src`): `fallbackDomain` → `84d843b35` 2025-02-13; `llmsAuto_ModelIdForDomain_SLOW` and `llmsEditorial_ModelIdForDomain_SLOW` → `8ca9b899b` 2026-10-27 "LLMs: domain resolution: cached ModelDomainResolution, fallback hop always on, faster editorial picks"; `llmsDefsVersionFor` → `28b848bf7` 2026-08-14 "LLM-defs: per-service defs stamps + versions helper"; `llmChatPricing_multipliedFromParams` → `44bc7b250` 2026-11-20.
- "Auto model" in messages: `dd5cd17ad` 2026-05-20 "Models: refactor auto model selection logic for domains"; `c7bf7b025` 2026-06-19 "useModelDomain/useLLMSelect: Auto model domains". "service tier": `5579c9b41` 2026-09-03, `b83e53847` 2026-09-22. "editorial": `3b1b54b3a` 2026-05-05 "KB: +llm-editorial", `930f727b1` 2026-05-26.

---

## Open questions / unverified
- Docs opened only via headings/symbol grep: LLM-parameters-system.md, LLM-defs-refresh.md, LLM-editorial-auto-picks.md, LLM-editorial-pubdate.md, LLM-pricing-pipeline.md, LLM-changelog.md, docs/config-openrouter.md — their detailed claims are [DOC]; only the kb file LLM-vendor-integration.md was read in full.
- Server-side parameter translation beyond the client→wire step (adapters under `src/modules/aix/server/dispatch/chatGenerate/adapters/`) was not read; only `openai.chatCompletions.ts:281` was seen.
- `config.modelParameters` (per-domain parameters) has no reader that I found — whether it is planned or dead is unknown.
- `scratchChat` domain: defined but absent from `ModelDomainsList`; no consumer found beyond the registry.
- Ollama constants were cited as `OLLAMA_BASE_MODES` from an earlier read; re-check the exact identifier (may be `OLLAMA_BASE_MODELS`) [UNVERIFIED spelling].
- The name of the Bedrock helper that resolves credentials at `bedrock.access.ts:67-73` is not verified.
- Licences of Phosphor icons, Codicons, vendor logos, and the contents of `src/common/components/icons/3rdparty`, `public/sounds`, `public/audio`, `public/workers` were not checked.
- Provenance of the other `src/modules/3rdparty/*` folders is unknown.
- kb LLM-changelog.md / pricing-pipeline.md statements about "Future home box" and "Verification" sections were not compared with code.
