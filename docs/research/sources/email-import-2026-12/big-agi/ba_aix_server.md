# big-AGI AIX, SERVER side: research notes

Repo `/home/z/my-project/repos/big-AGI`, pinned at `28291d7a8` (2026-12-24, "Beam: test what a queued merge takes. #1335"). Read-only study; nothing inside the repo was modified, no code was run.

Legend: FACT = seen in code. [DOC] = seen only in `kb/` documentation. [UNVERIFIED] = could not confirm. INF = my inference, not stated by the code.
Path shorthands (all relative to the repo root): `api/` = `src/modules/aix/server/api/`; `cg/` = `src/modules/aix/server/dispatch/chatGenerate/`; `dg/` = `src/modules/aix/server/dispatch/`; `wt/` = `src/modules/aix/server/dispatch/wiretypes/`; `trpc/` = `src/server/trpc/`; `shared/` = `src/modules/aix/shared/`; `kb/` = `kb/modules/`.

## 0. Shape in one paragraph (FACT)

A chat generation is one tRPC streaming mutation (router) that builds one dispatch for exactly one vendor access + one model, then runs three nested loops: continuation (Anthropic `pause_turn` only) over operation retry (parser-driven, via a typed signal) over connect retry (HTTP status driven). The dispatch returns an HTTP body which a demuxer (fast-SSE for every dialect, or AWS EventStream binary re-encoded to SSE for Bedrock) cuts into events; a per-vendor parser translates each event into small "particles" through `IParticleTransmitter`; `ChatGenerateTransmitter` queues them and the generator yields them over tRPC as superjson.

## a. Router, security, resilience

- Procedures: exactly three, in `aixRouter` (api/aix.router.ts:31-95): `chatGenerateContent` (37-56, streaming), `upstreamReattachContent` (62-80, streaming), `upstreamDeleteContent` (86-93, non-streaming). Mounted as `aix: aixRouter` in `trpc/trpc.router-edge.ts` [line not recorded].
- Streaming form: tRPC v11 `edgeProcedure.input(...).mutation(async function* ({ input, ctx }) {...})` (aix.router.ts:46-56, excerpt X1). `edgeProcedure = t.procedure` (trpc/trpc.server.ts:109); its comment (100-108) says the AIX endpoints are "Open for now, as these are pass-through with service keys inside the request usually". So there is no server-side auth on these procedures. FACT.
- Request input (router usage at aix.router.ts:47-50): `input.access`, `input.model`, `input.chatGenerate`, `input.streaming`, `input.context.{name,ref}`, `input.connectionOptions?.enableResumability`. Zod shape: `Request_schema` (api/aix.wiretypes.ts:726-731) = `AixAPI_Access` (44) + `AixAPI_Model` (46) + `AixAPIChatGenerate_Request` (49) + `UpstreamHandle_schema` (639-649) + `ContextChatGenerate_schema` (653-682) + `ConnectionOptionsChatGenerate_schema` (691-718). There is no `op` field and no `models` array: one request = one access + one model (FACT, signature of `createChatGenerateDispatch` at cg/chatGenerate.dispatch.ts:109).
- Inside `AixAPIChatGenerate_Request`: system instruction = `SystemInstruction_schema` (338), history = `chatSequence` of `AixMessages_ChatMessage` (`ModelMessage_schema` 362, `UserMessage_schema` 349, `ChatMessage_schema` 375), tools = `Tool_schema` (460) + `ToolsPolicy_schema` (483; forced named tool disabled 2026-07-17, comment 474-482), per-call parameters live on the model (`Model_schema` 506-627: `reasoningEffort` 553, vendor `vnd*` fields 562-625).
- Watchdog: `_armSlowRequestWatchdog` (aix.router.ts:25-28), comment 14-24 about Vercel killing the function at 300 s. Context from `createTRPCFetchContext` (trpc/trpc.server.ts:29-38) gives `hostName` and `reqSignal: req.signal` ("enables cancelling upstream requests when the downstream request is aborted"), passed as the abort signal (aix.router.ts:52).
- Error formatter (trpc/trpc.server.ts:51-72): strips `stack`, adds `aixFCategory`, `aixFHttpStatus`, `aixFNetError` when the error is a `TRPCFetcherError` (excerpt lines 56-61), plus a treeified zod error. Transformer = superjson with a shallow-clone deserialize workaround (trpc/trpc.transformer.ts:28-37, 47-50).
- `api/aix.security.ts` (22 lines): comment 3-8 lists what is dev-only ("dispatch Headers: hide sensitive data such as keys", "Performance profiling", "onComment on SSE streams"); `AIX_SECURITY_ONLY_IN_DEV_BUILDS = process.env.NODE_ENV === 'development'` (line 9); `AIX_INSPECTOR_ALLOWED_CONTEXTS` (15-22).
- `api/aix.resilience.ts` (22 lines): `aixResilientUnknownValue` (8-22) with `DO_THROW` (13): an unknown upstream enum value throws in development and is logged in production (used e.g. by the Bedrock parser, cg/parsers/bedrock-converse.parser.ts:56-60, 143-145).

## b. Wire types (api/aix.wiretypes.ts, 923 lines)

Exports 27-49: `OpenAPI_Schema`, `AixAPI_Access` (44), `AixAPI_Model` (46), `AixAPI_ResumeHandle` (47), `AixAPIChatGenerate_Request` (49), and the namespaces `AixWire_Vendors`, `AixWire_Parts`, `AixWire_Content`, `AixWire_Tooling`, `AixWire_API`, `AixWire_Particles`. There is no symbol named `AixWire_Access` (FACT): the access descriptor is `AixWire_API.Access_schema` (496-502), a discriminated union on `dialect`, with **no headers and no proxy field** (FACT; also none in the vendor access schemas: `openAIAccessSchema` src/modules/llms/server/openai/openai.access.ts:108-124, `anthropicAccessSchema` …/anthropic/anthropic.access.ts:103-109, `geminiAccessSchema` …/gemini/gemini.access.ts:31-37, `bedrockAccessSchema` …/bedrock/bedrock.access.ts:36-44, `ollamaAccessSchema` …/ollama/ollama.access.ts:22-26). The `Model_schema` (506-627) is the "AIX API model descriptor".

- Vendor continuity state: `AixWire_Vendors` (102); comment 104-111 says RSP vendors keep their own `_vnd` state and notes "OpenAI 404s … Meta 400s" on differences; `RSP_VENDORS = ['metaai','openai','sakanaai','xai']` (112), `isRspVendor` (114), `_RspVndState_schema` (119-129), `VndState_schema` (137-148, holds `gemini.thoughtSignature`). Seen in code: `part._vnd?.gemini?.thoughtSignature` (cg/adapters/gemini.generateContent.ts:544), per-vendor `reasoningItem` with `messagePhase` (cg/parsers/openai.responses.parser.ts:592-598), `model.vndAntContainerId`, `model.vndGeminiEnvironmentId` (cg/adapters/gemini.interactionsCreate.ts:139), `_vnd.xai.reasoningItem` (cg/adapters/xai.responsesCreate.ts:346-356).
- ALL content part kinds, `AixWire_Parts` (153): `text` (`TextPart_schema` 166), `inline_audio` (171), `inline_image` (187), `doc` (`DocPart_schema` 201), `media_url` (236), `tool_invocation` (264; payload `_FunctionCallInvocation_schema` 249 or `_CodeExecutionInvocation_schema` 257), `tool_response` (292; `_FunctionCallResponse_schema` 275, `_CodeExecutionResponse_schema` 286), `ma` = model aux / reasoning text (`ModelAuxPart_schema` 308; field `aText`, seen at cg/adapters/deepseek.messageCreate.ts:130), `meta_cache_control` (318), `meta_in_reference_to` (323). The `pt` literals for all of these appear in the Bedrock adapter switches (cg/adapters/bedrock.converse.ts:23-43, 113-147, 162-233).
- ALL particle kinds, `AixWire_Particles` (757). Content particles: `ChatGenerateOp` (760) = `TextParticleOp` (867) | `PartParticleOp` (870-921) | heartbeat (871) | control ops. `PartParticleOp` discriminants: `tr_` (872) text, `trs` (873), `trr_` (874) reasoning text, `fci` (879) function-call invocation start (complete args, `'json_object'`), `_fci` (880) args append (`'incr_str'`), `cei` (881) code-execution invocation, `cer` (882) code-execution response, `ia` (883), `ii` (884) inline image, `iv` (885) inline video, `vp` (891) operation state (`mot`: search-web | gen-image | code-exec; comment 886-890 notes it "shall be 'mos' but … 'vp'"), `urlc` (892) URL citation, `vnt` (900-905) void notice, `hres` (906-911) hosted resource, `svs` (912-920) set-vendor-state.
- Control particles, `ChatControlOp` (768-779): `cg:'end'`, `'aix-issue'`, `'aix-info'`, `'aix-retry-reset'`, `'set-metrics'`, `'set-model'`, `'set-provider-infra'`, `'set-upstream-handle'`, `'_debugDispatchRequest'`, `'_debugProfiler'`.
- Stop reasons: `CGEndReason` (781-786), `GCTokenStopReason` (791-801), `GCStopClass` (803), `GCStopReasonRow` (806), `GC_STOP_REASONS` (809-820, excerpt X10), `gcStopReasonRow` (823); metrics `CGSelectMetrics` (838-863).
- "Deltas or complete" accumulator (FACT): parsers translate a vendor unit 1:1 ("Rule: parsers translate each vendor unit 1:1, presentation is a render concern", cg/parsers/IParticleTransmitter.ts:23). Streaming parsers append deltas (`pt.appendText(delta.text)` cg/parsers/bedrock-converse.parser.ts:64; `pt.appendFunctionCallInvocationArgs(id, delta.toolUse.input)` :68), non-streaming parsers send whole objects (`startFunctionCallInvocation(id, name, 'json_object', input)` :150-155). `ChatGenerateTransmitter.appendText` (cg/ChatGenerateTransmitter.ts:266-275) ends the part in the making, stores `currentText` and queues a particle "immediately for now" (excerpt X9b). Whether `tr_` carries a delta or the accumulated text was not re-verified [UNVERIFIED].
- Why particles (type comments, FACT): aix.wiretypes.ts:749-756 "This is the protocol for both the control objects sent by the tRPC streaming procedures, and the thePartTransmitter/PartReassembler. VITAL: when transmitting anything that's 'undefined', leave it out of the object rather than setting it as 'undefined' as 'superjson' will mess it up and tRPC decoding will be broken". `IParticleTransmitter` doc (cg/parsers/IParticleTransmitter.ts:28): "An issue that ends the read is two calls, in this order: addDialectIssue(...), then setDialectEnded('issue-dialect')"; (31-32) an issue is "sent at once as an `aix-issue` particle, at its place in the stream. The read goes on…". Design notes at aix.wiretypes.ts:19-23 exist [text not recorded, UNVERIFIED].
- `api/aix.wiretypes.openrouter.ts` (52 lines): `OrtWebSearchTool_schema` (29-38), `OrtWebFetchTool_schema` (40-44), `OrtMaxToolCalls_schema` (47).

## c. Dispatch, executor, operation retry, continuation, heartbeats

- Composition (FACT, comment cg/chatGenerate.continuation.ts:134-139, excerpt X2): `executeChatGenerateWithContinuation` → `executeChatGenerateWithOperationRetry` → `executeChatGenerateDispatch` → `fetchWithAbortableConnectionRetry`; companions wrap the dispatch.
- Dialect choice, `createChatGenerateDispatch` (cg/chatGenerate.dispatch.ts:109-387): `anthropic` (113-137); `bedrock` with `converse` (143-156), `invoke-anthropic` (159-186), `mantle` (189-200), `mantle-responses` (204-216), default throws (224); `gemini` `interactions-agent` (231-255, `connectNoRetry: true` 247, usage-backfill companion) else `aixToGeminiGenerateContent` + `createGeminiGenerateContentResponseParser` (258-268); `ollama` (277-289); default (291-384): DeepSeek Messages when `llmsDeepseekWire(access.dsProtocol, access.oaiHost) === 'messages'` (317-326), Responses API when `isResponsesAPI = !!model.vndOaiResponsesAPI || RESPONSES_ONLY_DIALECTS.has(dialect)` (329; list at 42-46) → `aixToOpenAIResponses` or `aixToXAIResponses` (343-344) with the parser tagged `openAIDialectToRspVendor(dialect)`, else Chat Completions `aixToOpenAIChatCompletions` (364-384). Also `createChatGenerateResumeDispatch` (395-461) and `executeChatGenerateDelete` (490-547).
- One call per model; **no multi-model fan-out and no "shards"/"session" concept on the server** (FACT): a grep for `shard|fan-out|multi-model|sessionAffinity` over `src/modules/aix/server` hits only the `sessionAffinityId` plumbing (dispatch.ts:109, 364; cg/adapters/openai.chatCompletions.ts:35, 349-350) and one comment mentioning Beam's "multi-model runs" (cg/adapters/adapters.common.ts:107). Multi-model merging (Beam) is a client concern.
- `sessionAffinityId` (= `input.context.ref`) is used only by the OpenRouter dialect: `payload.session_id = 'bagi-' + aixFnv1aHex(sessionAffinityId)`, a sticky provider-affinity id to keep prompt-cache hits (openai.chatCompletions.ts:345-350, excerpt X12).
- Executor `executeChatGenerateDispatch` (cg/chatGenerate.executor.ts:97-204): companions `onStart` (132-138), `_connectToDispatch` (141), inner stream (146-172: `onReadEnd` 156, profiler 162-166, `flushParticles` 170), particle mappers (174-192), `onEnd` in reverse order (194-203). `_connectToDispatch` (214-298) emits a retry particle `rScope:'srv-dispatch', rClearStrategy:'none'` (246-252, excerpt X9a: "clear nothing, because no content has been streamed while trying to connect"), handles a drain race (257-271), abort → `'done-dispatch-aborted'` (274-279), and `demoteToLog = [401,402,403,404,429,503]` (287). `_consumeDispatchUnified` (304-358: 'read-full','parse-full', `'done-dialect'` 332-334, `'done-dispatch-closed'` 336), `_consumeDispatchStream` (364-385), `_pumpDispatchStream` (388-522; measures 'read','decode','demux','parse'; literal `[DONE]` → `'done-dialect'` 479-481; final without end → `'done-dispatch-closed'` 511-518). Failure classifiers: `_readFailureIssue` (40-48), `_connectFailureIssue` (57-70), `_parseFailureIssue` (80-86), `_isDispatchAbort` (73-77).
- Types: `ChatGenerateDispatch` (dispatch.ts:49-63), `ChatGenerateParseContext` (72-76, `hasRetriesForHttpStatus` at 75), `ChatGenerateParseFunction` (78-84, optional `onReadEnd`), `ChatGenerateDispatchCompanion` (95-101, comment 86-94: `onStart` before connect, every yielded particle through `onParticle`, `onEnd` in `finally`).
- Operation retry (cg/chatGenerate.operation-retry.ts, 130 lines): `AIX_DISABLE_OPERATION_RETRY = false` (14); `OperationRetrySignal` (24-38); `executeChatGenerateWithOperationRetry` (51-130). How many: `maxAttemptsFor = upstreamRetryProfile(causeHttp, causeConn).maxAttempts` (58), i.e. network 3, transient 4, overloaded 6, rateLimited 6 (trpc/trpc.fetchers.retrier.ts:31-83). Which errors: only those a parser raises as `OperationRetrySignal` after asking `hasRetriesForHttpStatus` — exactly five throw sites (grep FACT): Anthropic terminal `error` event with type `rate_limit_error`→429, `api_error`→500, `overloaded_error`→529 (cg/parsers/anthropic.parser.ts:504-519; inherited by DeepSeek, whose parser wraps Anthropic's, cg/parsers/deepseek.messages.parser.ts:83); OpenAI Chat Completions in-band errors via `_transmitOrRetryUpstreamError` (cg/parsers/openai.parser.ts:868-875; retry status restricted to 429|502|500|529 or mapped by `openAITransientErrorToHttpStatus`); OpenAI Responses `response.failed` (cg/parsers/openai.responses.parser.ts:495), mid-stream `error` event (934) and the non-streaming parser (1479). Bedrock, Gemini and Interactions never throw it (no site in those files). Backoff: the retry profile's `upstreamRetryBackoffMs` (trpc.fetchers.retrier.ts:101-108), waited via `heartbeatsWhileAwaiting(delayOrAbort(delayMs, abortSignal))` (operation-retry.ts:121). What is re-sent: the whole dispatch, "a new HTTP request, a new connect loop, a new parser instance" (cg/parsers/openai.error-severity.ts:43), with a fresh connect budget each time (44-47). The client is told by `{ cg: 'aix-retry-reset', rScope: 'srv-op', rClearStrategy: 'since-checkpoint', phase: 'waiting' }` (116): "clear the attempt's content (prior continuation turns stay)" (115).
- "Nothing streamed yet" gates: Chat Completions passes the retry context only when nothing was streamed (`_forwardOpenRouterDataError(chunkData, pt, hasStreamedOutput ? undefined : context)`, openai.parser.ts:94-95); the Responses parser keeps a pending error when text already streamed (openai.responses.parser.ts:923-928) and salvages a `failed` response whose message completed (#1149, 483-488).
- Continuation (cg/chatGenerate.continuation.ts, 251 lines): `MAX_CONTINUATION_TURNS = 100` (12); `DispatchContinuationSignal` (25-37), comment 22 "Stage 1 (current): body mutation - Anthropic pause_turn."; `executeChatGenerateWithContinuation` (141-251). The only trigger is Anthropic `stop_reason === 'pause_turn'`, thrown at `message_stop` in both Anthropic parsers (anthropic.parser.ts:472-480 excerpt X7; 684-686), continuation built by `_createAnthropicPauseTurnContinuation` (1303-1352; notice kind `'vnd.ant.pause_turn'` 1311). On continuation the creator is chained and only the body is mutated (223-232, excerpt X3; "the same request, sent on: what it leaves out was told on the first turn" 230); history drops 176-193; `'continuation-limit'` at the cap (211-216); checkpoint particle `{cg:'aix-info', ait:'flow-cont'}` (246), divider 239-243; metrics summed by `_sumContinuationMetrics` (45-57).
- There is **no out-of-tokens continuation**: Gemini `MAX_TOKENS`/`CONTINUATION` end with `'out-of-tokens'` and "we do not resume with continuationToken, so the output is cut" (cg/parsers/gemini.parser.ts:426-430, excerpt X13). Partial-output preservation across a continuation turn happens because the earlier turn's particles were already yielded and the retry-reset clears only "since-checkpoint" (INF from operation-retry.ts:116 and continuation.ts:246).
- Heartbeats (dg/heartbeatsWhileAwaiting.ts, 57 lines): `DEFAULT_TIMEOUT_MS = 10_000` (2); `heartbeatsWhileAwaiting` (16-57) yields a one-character heartbeat particle (48) while awaiting a promise, "Maintains connection liveliness during long-running operations" (doc 5-15). Used by the operation retrier during backoff (operation-retry.ts:121) and the executor's connect loop (executor.ts:252 "breaks the heartbeat loop").
- Debug: `_createDebugConfig` (cg/chatGenerate.debug.ts:12-26).

## d. Transmitter

- Interface `IParticleTransmitter` (cg/parsers/IParticleTransmitter.ts:24-134), plus `ParticleServerLogLevel` (4), `ParticleCGDialectEndReason` (6), `ParticleDialectIssue` (15-18), `ParticleCGControlOp` (21). Methods used by parsers (names seen at call sites): `appendText`, `appendReasoningText`, `appendAutoText_weak`, `endMessagePart`, `startFunctionCallInvocation`, `appendFunctionCallInvocationArgs`, `addCodeExecutionInvocation`, `addCodeExecutionResponse`, `appendUrlCitation`, `appendVoidNotice`, `appendHostedResource` (openai.responses.parser.ts:1585-1595), `sendOperationState`, `sendCGControl`, `sendSetVendorState`, `setModelName`, `setProviderInfraLabel`, `setUpstreamHandle`, `updateMetrics`, `setTokenStopReason`, `addDialectIssue`, `setDialectEnded`, `setDispatchEnded`, `addIssue`, `setReasoningSignature`, `addReasoningRedactedData` (bedrock-converse.parser.ts:73-74). The full method-by-method line split inside 24-134 was not recorded [UNVERIFIED].
- Implementation `class ChatGenerateTransmitter implements IParticleTransmitter` (cg/ChatGenerateTransmitter.ts:57; rules comment 42-56). `emitParticles` (108-147), `flushParticles` (149-153), `setDispatchEnded` (197-207), `setDialectEnded` (218-224), `addDialectIssue` (227-234), `setTokenStopReason` (236-249), `endMessagePart` (253-263), `appendText` (266-275), `appendReasoningText` (278-291), `appendAutoText_weak` (319-365), `appendVoidNotice` (439), `addIssue` (450-468), `_queueEndIssues` (474-493), `startFunctionCallInvocation` (502-524), `appendFunctionCallInvocationArgs` (527-544), `addCodeExecutionInvocation` (547), `addCodeExecutionResponse` (559), `appendUrlCitation` (572-584), `sendCGControl` (588-592), `sendOperationState` (595-610), `sendSetVendorState` (616-619), `setModelName` (622-630), `setProviderInfraLabel` (633-638), `setUpstreamHandle` (641-662), `updateMetrics` (665-677). Thinking tag hot-fix: `LLM_HOTFIX_TRANSFORM_THINKING = true` (38), `_THINK_OPEN` / `_THINK_CLOSE` literals (39).
- Pacing/batching: none implemented (FACT). Text is sent "immediately for now" (273), the constructor carries a TODO about throttling on a particle basis (~86) [UNVERIFIED exact line], and the queue is flushed by the executor at read end (executor.ts:170). This contradicts kb/AIX.md:128-131 ("Generate and throttle … Send accumulated AixWire_PartParticles") [DOC vs FACT].
- Emission over tRPC: the executor pulls `chatGenerateTx.flushParticles()` / `emitParticles()` and yields them from the async generator that tRPC serializes (aix.router.ts:52). Operation-state particles go straight to the queue without ending the part in the making (594-605). Abort: the executor calls `setDispatchEnded('done-dispatch-aborted')` then flushes (executor.ts:274-279).
- Issue handling (FACT, excerpt X9c): if `aixIssueFails(issue)` the transmitter sets `failedQueued` and a `cg-issue` token stop reason unless a stop reason of class `error` is already set (ChatGenerateTransmitter.ts:460-464).
- How parsers call it: one parser function per dialect with the signature `(pt, eventData, eventName?, context?)` (dispatch.ts:78-84), e.g. cg/parsers/bedrock-converse.parser.ts:26, cg/parsers/deepseek.messages.parser.ts:86.

## e. Demuxers (dg/)

- `dg/stream.demuxers.ts` (117): `StreamBodyTransform` (7), `applyBodyTransformer` (9-16), `StreamDemuxerFormat` (24: `'fast-sse' | 'json-nl'`), `createStreamDemuxer` (31-40), `DemuxedEvent` (43-48), `StreamDemuxer` (50-61), `_createJsonNlDemuxer` (70-117). Comment 21-22: fast-sse is "our own parser, optimized for performance", json-nl "is used by Ollama".
- Usage (grep FACT): every streaming dialect sets `demuxerFormat: 'fast-sse'` (dispatch.ts:130, 153, 184, 198, 214, 249, 266, 286, 324, 351, 381; resume dispatch 415, 427); Ollama's `'json-nl'` is commented out (dispatch.ts:285) so **`json-nl` is defined but unused**; Bedrock `converse` and `invoke-anthropic` additionally set `bodyTransform: 'aws-eventstream-binary'` (dispatch.ts:152, 183), re-encoded to SSE text so "the downstream fast-sse demuxer and Anthropic parser work unchanged" (dg/stream.demuxer.aws-eventstream.ts:5, 19, 161). `dg/stream.demuxer.sse.ts` (44 lines, `eventsource-parser` variant) is fully commented out; `dg/stream.demuxer.fastsse.ts` (325 lines): `createFastEventSourceDemuxer` (23-235), `_extractJsonEventsFromSSE` (242-325); `dg/stream.demuxer.aws-eventstream.ts` (287): `_parseFrame` (53-113), `createEventStreamToSSETransform` (163-287).

## f. Per dialect

### Anthropic (`anthropic`, and DeepSeek's Anthropic-compatible wire)
- Request `aixToAnthropicMessageCreate(dialect, model, chatGenerate, streaming, hostedFeatures)` (cg/adapters/anthropic.messageCreate.ts:89-489): system 95-131; thinking 258-291; `_stripThinkingBeforeCurrentTurn` 298-299 (comment 295-297: strip earlier turns' thinking to avoid a documented 400 after a prefix change); hosted tools 339-410; container 412-443; `safeParse` 482-488. Helpers 493-770. Companion `createAnthropicFileInlineCompanion` (cg/parsers/anthropic.companion-fileInline.ts:95-181).
- Parser `createAnthropicMessageParser` (cg/parsers/anthropic.parser.ts:90-535): `message_start` 116-153; `content_block_start` 156-283 (`mcp_tool_use`/`mcp_tool_result` throw "not yet implemented", 262-266, 653-657); `content_block_delta` 286-389 (citations kept on the accumulated block because a `pause_turn` continuation echoes it, 359); `content_block_stop` 392-421; `message_delta` 424-469; `message_stop` 472-482; `error` 485-527 (excerpt X6). Continuity: thinking blocks with signatures are replayed; `_createAnthropicPauseTurnContinuation` 1303-1352; `_sendInputTransforms` 794-829; `_fromAnthropicStopReason` 1431-1466 (`pause_turn` 1450).
- DeepSeek Messages: `aixToDeepseekMessageCreate` (cg/adapters/deepseek.messageCreate.ts:63-108) calls the Anthropic adapter with `disableAllHostedTools` (52, 76) and rebuilds the body key by key (type `DeepseekMessagesRequest` 21-33); effort map `_EFFORT` (47-49: minimal/low→low, medium/high/xhigh→high, max→max) sent as `output_config: { effort }` (104); thinking off when `reasoningEffort === 'none'` or a forced tool call (80-81, 99-102); `_takeReasoning` (118-148) removes reasoning and inline audio; `_returnReasoningOnToolTurns` (157-165) puts the step's reasoning back as an unsigned `ThinkingBlock(text, '')` before each assistant turn with tool calls (vendor 400 otherwise, doc 150-156); web tools `deepseek_web_search`, `deepseek_read_url`, standard `web_search_20250305` (39-42, 60, 168-173); client tools drop `type: 'custom'` (a 422, comment 35). Parser `createDeepseekMessagesParser` (cg/parsers/deepseek.messages.parser.ts:82-109) wraps Anthropic's with `_PLUGIN` (20-23: `dropThinkingSignatures: true`, `onServerToolUse: _showWebTool`); `_showWebTool` (31-52) surfaces web tools as `sendOperationState('search-web', …)`; stall detection after 8 keep-alive pings in a row (78-79, 94-97); a failed generation is "still an HTTP 200: the body is the error" (89-91); `_endWith` (113-116) logs `srv-log` and ends `'issue-dialect'`, "Not retried" (99-100).

### Gemini
- `generateContent`: `aixToGeminiGenerateContent` (cg/adapters/gemini.generateContent.ts:31-322): system instruction 43-74, payload with `store: false` (103), `thinkingConfig` 117-139 ("Cannot use both thinkingLevel and thinkingBudget (400 error)", 125), TTS audio 159-183 (single-turn only, comment 171 "Multiturn chat is not enabled"), image output 185-191. Hosted tools in the request: `codeExecution: {}` 200-211; `computerUse` 213-228 (FACT: line 221 maps both environment values to `'ENVIRONMENT_BROWSER'`); `googleSearch` 230-245; `urlContext` 247-259; wiped when the model has no tool-context circulation (comment 266-269, 274-288, notice not wired 279-285); `includeServerSideToolInvocations: true` 306. Continuity: `GEMINI_BYPASS_THOUGHT_SIGNATURE` (14), `MODELS_REQUIRING_THOUGHT_SIGNATURE` (15-20), replay 539-555 (excerpt X14). Anti-wedge `_pairInteriorFunctionCalls` (339-375, doc 327-338). `_toGeminiContents` 377-561, `_toGeminiTools` 563-626, `_toGeminiToolConfig` 628-643.
- Parser `createGeminiGenerateContentResponseParser` (cg/parsers/gemini.parser.ts:43-512): in-band Google error 65-71; `blockReason` 155-162; text / `thought` 192-207; `inlineData` image/audio/other 210-253 (audio → `geminiAudioToPlayable`, cg/parsers/gemini.audioutils.ts:22-27); `functionCall` 256-274; `executableCode` 277-283; `codeExecutionResult` 286-307; `toolCall` 310-335 (`sendOperationState` 333); grounding → `appendUrlCitation` 374-392; `urlContextMetadata` 395-405; `svs` thoughtSignature 359; finish reasons 408-508 (`STOP` → 'ok' + `'done-dialect'` 415-424; `MAX_TOKENS`/`CONTINUATION` → 'out-of-tokens' 426-431). `_geminiInBandErrorIssue` 528-557; `_geminiServerToolConfigs` 594-646.
- `interactions` (managed agents: Deep Research, Antigravity, Omni): `aixToGeminiInteractionsCreate` (cg/adapters/gemini.interactionsCreate.ts:47-148), environment `model.vndGeminiEnvironmentId || 'remote'` (139). Parser `createGeminiInteractionsParserSSE` (cg/parsers/gemini.interactions.parser.ts:64-375; upstream handle 139-195, env id `svs` 147-157, `step.delta` kinds 273-352) and `...ParserNS` (390-531). No `OperationRetrySignal` in this parser (FACT). Companion `createGeminiInteractionsUsageBackfillCompanion` (cg/parsers/gemini.interactions.companion-usageBackfill.ts:40-87): live completion omits usage, so it GETs it once (71-76).

### OpenAI Chat Completions (`openai` + all default dialects)
- `aixToOpenAIChatCompletions(openAIDialect, model, _chatGenerate, streaming, sessionAffinityId?)` (cg/adapters/openai.chatCompletions.ts:35-486): anti-wedge `_fixPairInteriorToolCalls` (556-610, doc 540-555); `stream_options: { include_usage: true }` 132; `reasoning_effort` 199-210; `thinking` for deepseek/moonshot/zai 218-222; `web_search_options` 282-294; OpenRouter `plugins` / `openrouter:web_search` / `openrouter:web_fetch` / `max_tool_calls` 305-342; sticky session 345-350; Moonshot `$web_search` 355-361; Perplexity 364-382; OpenRouter unified `reasoning` 385-456. `_toOpenAIMessages` 692-971 (reasoning echo 694-703), `_toOpenAITools` 1025-1056, `_toOpenAIToolChoice` 1058-1073, `aixOpenAICallId` 1136-1138.
- Parser `createOpenAIChatCompletionsChunkParser(ortFetchCountable)` (cg/parsers/openai.parser.ts:39-468): in-band error 94-95 (retry only if nothing streamed); `json.error` 139-144 (FIXME 140-141: no retry on this path); usage 158-163; Perplexity `search_results` 192-213; delta handling 228-465 (`reasoning_content` 247-254, tool calls 334-372, annotations 375-388, audio 391-430, OpenRouter images 433-445, finish 448-463); NS parser 473-689; `_fromOpenAIFinishReason` 692-723; `_transmitOrRetryUpstreamError` 868-875 (excerpt X15). Companion `createPerplexityUsageCompanion` (cg/parsers/perplexity.companion-usage.ts:5-14).

### OpenAI Responses, xAI
- `aixToOpenAIResponses(openAIDialect, model, _chatGenerate, streaming, enableResumability)` (cg/adapters/openai.responsesCreate.ts:86-387): per-dialect quirks table `_RSP_DIALECT_QUIRKS` (55-67, "Add a row here, not another `isDialectX` flag", 24); `store: enableResumability ?? false` (163); `include: ['reasoning.encrypted_content']` 237-241; reasoning 201-223 (`context: 'all_turns'` 221-222; persistent-reasoning deadline via `experimental: { persistent: { deadline } }` 204, excerpt X16). Hosted tools sent: `web_search` (263-302: `_preview` for `-deep-research` 282, bare 283-284, full with `external_web_access: true` 285-293), `image_generation` (305-334), `code_interpreter` with `container: { type: 'auto' }` (337-361), a clock tool for persistent reasoning (365-369). **Not sent: file_search, MCP, computer_use, "multi-agent"** (grep FACT: `file_search`/`mcp` only as commented-out schema and parser placeholders, e.g. src/modules/llms/server/openai/openai.wiretypes.ts:1260, 1352-1354, 2105-2113; cg/parsers/openai.responses.parser.ts:670-671 "not implemented", 1602 "not surfaced yet"; "multi-agent" only as a model id comment, cg/adapters/xai.responsesCreate.ts:101). Input building `_toOpenAIResponsesRequestInput` 396-741 (reasoning replay needs both id and `encryptedContent`, 693-695; code interpreter outputs attached 534-548).
- Parser `createOpenAIResponsesEventParser(rspVendor)` (cg/parsers/openai.responses.parser.ts:363-991) over `class ResponseParserStateMachine` (109-352: `validateSequenceNumber` 145-169, `validateExpectedEventType` 171-178, pending error 330-339): `response.created` 405-442 (`set-upstream-handle` only when stored, 429-430); `response.completed` 449-468; `response.failed` 470-501 (excerpt X8; salvage 483-488); `response.incomplete` 503-527; `output_item.added` 532-552; `output_item.done` 554-679 (reasoning handle `svs` 589-602, `web_search_call` 619-622, `image_generation_call` 624-643, `code_interpreter_call` 645-648, `custom_tool_call` 650-653); `error` 898-943; `keepalive` 945-948; `parse.onReadEnd` 982-988 (#1288 kept error + `'dispatch-cutoff'` notice). Surfacing: `_forwardTextAnnotation` 1572-1606 (`container_file_citation` → hosted resource `'vnd.oai.container_file'`), `_forwardDoneWebSearchCallItem` 1673-1717 (search / open_page / find_in_page), `_forwardDoneCodeInterpreterCallItem` 1740-1801 (`svs` `'openai-container'`, 20-minute expiry 1746-1751), `_forwardReasoningDeadlineItem` 1724-1730 (vendor `'openai-persistent'`), `_forwardDoneCustomToolCallItem` 1811-1824. Wishlist comment 27-30 (excerpt X17): hosted tool calls "are NOT round-tripped as structured fragments … NOTE: code_interpreter_call IS now round-tripped".
- xAI: `aixToXAIResponses` (cg/adapters/xai.responsesCreate.ts:35-129; no `instructions` field, system sent as a message item 169-178; `AIX_XAI_ADD_ENCRYPTED_REASONING = true` 11); tools `_buildXAITools` 395-471 (`code_interpreter` 433-436, `web_search` 439-443, `x_search` 446-468 with `allowed_x_handles`, `from_date`). Citations leak filter `XAIDefectiveCitationsFilter` (cg/parsers/xai.transform-citationsLeak.ts:43-73).

### Bedrock Converse
- `aixToBedrockConverse(model, _chatGenerate)` (cg/adapters/bedrock.converse.ts:13-100): no streaming flag, no reasoning effort, no hosted tools. System parts 19-48 (image in system throws 35; cache control skipped 37-39); messages by generator `_generateConverseContentBlocks` 103-239; inferenceConfig 74-80; `_toConverseTools` 242-269 (function_call only, code_execution skipped 262-265); `_toConverseToolChoice` 271-281. Model-side history: reasoning `ma` not sent back ("Converse takes `reasoningContent` blocks, not wired", 198-200); code cells flattened to text 152-159, 189-191; tool results carry an `[ERROR]` prefix and `status: 'error'` 202-215.
- Parser `createBedrockConverseStreamParser` (cg/parsers/bedrock-converse.parser.ts:21-123, doc 8-20): events `messageStart`, `contentBlockStart`, `contentBlockDelta`, `contentBlockStop`, `messageStop`, `metadata`, `error`; unknown delta kinds are skipped resiliently (56-60); `metadata` is the last event and ends the dialect (96-108, excerpt X18); exception frames 110-115 → `_fromConverseException` (228-256; the demuxer's own `transform_error` becomes `'dispatch-parse'` 238-239). `_fromConverseStopReason` (186-203: end_turn/stop_sequence → ok, tool_use → ok-tool_invocations, max_tokens → out-of-tokens, guardrail_intervened/content_filtered → filter-content). NS parser 131-183.

## g. Errors and outcomes

- `DAixIssue` (shared/aix.issues.ts:67-79, excerpt X19): `code` (`DAixIssueCode` 27-53, shaped `/^[\w.:-]{1,64}$/` at 106-109), `effect` failed|lost|notice (`DAixIssueEffect` 61-64), `text`, `detail`, `causeCode`, `httpStatus` ("Never a vendor's in-band code, never one we mapped for retries", 73), `retryAfterMs`, `offline`, `runtime: 'client' | 'relay'`, `atMs`. Code families (27-53): `aix-*` (prepare, load, media, unknown), `relay-*` (connect, http, html, rejected, read, cutoff), then `dispatch-*` (header at 39-40; the full dispatch list 40-53 was not recorded [UNVERIFIED]) and model/vendor codes (`model-filter` used at bedrock-converse.parser.ts:209, `service-tool` at openai.responses.parser.ts:1662, `continuation-limit`, `no-end` named at 72). `AIX_ISSUE_TEXT_MAX = 2000` (87), secret scrubbing `_SECRETS` 90-95, `aixIssue` 116-132, `aixIssueFails` 138, `aixIssueIsWellFormed` 156, `aixIssueLayer` 163.
- Policy (shared/aix.issues.policy.ts, 283): `AixIssuePolicy` 13-26, `AixIssuePresentation` 28-44, rows `_ROWS` 49-72, `aixIssuePolicy` 135-143 (recovery from the row; replay `'text'` only for a failed issue, "A notice is not: the response stood"), `aixIssueReplayText` 149-154, `aixIssuePresentation` 158-180, `_advice` 224-274.
- Severity (cg/parsers/openai.error-severity.ts, 96): user-side lists `_userSideHttpCodes` 12, `_userSideErrorCodes` 13-17, `_userSideErrorTypes` 18; `openAIUpstreamErrorLogLevel` 25-31; `openAITransientErrorToHttpStatus` 89-96 (`rate_limit_exceeded` → 429, `server_is_overloaded`/`service_unavailable_error` → 529, `server_error` → 500, `resource_unavailable` → 429). Log-level demotion in the executor: `demoteToLog = [401,402,403,404,429,503]` (executor.ts:285-289).
- Connect retry (trpc/trpc.fetchers.retrier.ts, 341): `RETRY_AFTER_BUDGET_MS = 120_000` (11), `RetryProfile` 22-29, `RETRY_PROFILES` 31-83 (excerpt X11), `upstreamRetryProfile` 91-96, `upstreamRetryBackoffMs` 101-108, `_429_RETRY_DENYLIST` 115-130, `_selectRetryProfile_fromTRPCFetcherError` 152-201, `fetchWithAbortableConnectionRetry` 236-342 (honours `noRetry`). `TRPCFetcherError` (trpc/trpc.router.fetchers.ts:81-123), category type 183-187, `_fetchFromTRPC` 195-447.
- Broken transport (FACT in code unless marked): retry loops never overlap ("the two never retry the same failure", error-severity.ts:46-47, excerpt X5); retryable connect statuses are 429 (minus a denylist), 502, 503, 529 (44-46); Chat Completions doc "Not retried: 503 … 408 … 4xx" (openai.parser.ts:852-867); a body that ends with no end event → `'done-dispatch-closed'` (executor.ts:511-518); a read-end with a kept error adds a `'dispatch-cutoff'` notice (openai.responses.parser.ts:982-988). [DOC] kb/AIX-transport-errors.md:16 maps these to `dispatch-cutoff`, `dispatch-aborted`, `model-unfinished` "All in `aix-issue` particles" at the end (code counterpart `_queueEndIssues`, ChatGenerateTransmitter.ts:474-493; the literal codes were not re-read [UNVERIFIED]); kb/AIX-transport-errors.md:63 "Provider closes the body with no end event and no finish reason → `dispatch-cutoff`".
- Stop-reason mapping: `GC_STOP_REASONS` (aix.wiretypes.ts:809-820: ok, ok-tool_invocations, out-of-tokens = truncated, cg-issue, filter-content, filter-recitation, filter-refusal). Per dialect: Anthropic `_fromAnthropicStopReason` (anthropic.parser.ts:1431-1466); Gemini finish table (gemini.parser.ts:455-476; `STOP` → 'ok', 415-424; `MAX_TOKENS`/`CONTINUATION` → 'out-of-tokens' with `'issue-dialect'` 426-431, matching [DOC] kb/AIX-outcome.md:60); Chat Completions `_fromOpenAIFinishReason` (openai.parser.ts:692-723; `RECITATION` → filter-recitation 732-743); Bedrock `_fromConverseStopReason` (186-203). [DOC] kb/AIX-outcome.md:20 describes the client-side `messageTerminalOutcome` fallback (not in my scope).

## h. PerformanceProfiler (dg/PerformanceProfiler.ts, 162)

Measures wall-clock durations per named operation with `measureStart(name)` / `measureEnd(name)` (111-123), stored in `measurements` (108) and returned by `getResultsData` (133-161); uses `_getPerformanceAPI` (68-76), which always selects the hand-written `_EdgePerformanceFallback` (23-62) rather than `performance.mark` (FACT from the earlier read); results are logged via `performanceProfilerLog` (79-99) and sent as the `_debugProfiler` control particle (aix.wiretypes.ts:768-779). Named operations measured: 'read','decode','demux','parse' in `_pumpDispatchStream` (executor.ts:388-522) plus executor timings (162-166). Profiling is allowed only in development builds (api/aix.security.ts:6, 9).

## Reusable mechanisms (INF: my synthesis of the above)

1. Three loops with disjoint retry conditions: connect retry keyed on HTTP status before any body, operation retry keyed on in-band/terminal events raised by parsers as a typed signal, continuation keyed on a vendor stop reason. Each attempt gets a full lower-level budget.
2. Parsers get a capability (`hasRetriesForHttpStatus`) instead of a retry count, so the last attempt reports the error instead of throwing.
3. Typed control-flow signals (`OperationRetrySignal`, `DispatchContinuationSignal`) unwinding through async generators, with a chained creator that mutates only the request body for a continuation.
4. One particle protocol for both content and control (issues, retry-reset with scope and clear strategy, vendor state, metrics), with the rule that `undefined` fields are omitted for superjson.
5. Companion objects (`onStart` / `onParticle` / `onEnd`) for cross-cutting vendor behaviors (file inlining, container keep-alive, usage backfill).
6. Vendor-private continuity state (`_vnd`) carried inside content parts so reasoning handles survive stateless round trips.
7. "Anti-wedge" history repair at request-build time in every adapter (orphan tool calls paired with placeholder results, `AIX_MISSING_TOOL_RESULT_TEXT = '[result omitted]'`, cg/adapters/adapters.common.ts:23).
8. Heartbeat particles during waits and a demuxer layer that re-encodes binary streams to SSE so one parser serves several transports.

## i. Evolution notes (git log evidence)

- HEAD: `28291d7a8 2026-12-24 Beam: test what a queued merge takes. #1335`. 1290 commits touch `src/modules/aix`.
- Oldest 40 commits on the path (`git log -- src/modules/aix | tail -40`): from `f8b9df7bf 2024-06-26 AIX: function calling types` to `cc7242dfd 2024-07-10 AIX: Aix Client: lightweight types`. Milestones in that window: `8411a7358 2024-07-01 AIX: test router and client`, `3b9a21bbf 2024-07-02 AIX: remove tRPC router: not ready - will hand-roll it`, `92b913be9 2024-07-06 AIX: use backend fetchers`, `4043a6098 2024-07-06 Aix: handle abort signals on both server and client`, `eb7a32ed1 2024-07-03 AIX: redo the Upstream engine`, `06aadc543 2024-07-03 AIX: redo all uplink parsers`, `cf903ab6c 2024-07-09 AIX: Restructure`, `415c4e2ec 2024-07-09 OpenAI Wire: full migration`. The true first commit of the path is older than or equal to 2024-06-26 [UNVERIFIED: only the oldest 40 were listed].
- File births (`--diff-filter=A`): `api/aix.wiretypes.ts` → `9c8469709 2024-07-19 AIX: Api: move away from Intake`; `cg/chatGenerate.dispatch.ts` → `a9eccf281 2024-07-14 AIX: dispatch: improve chatGenerate structure`; `cg/ChatGenerateTransmitter.ts` → `85a832007 2024-07-20 AIX: GCTransmitter high-level logic, and remove IntakeHandler`; heartbeats → `feafad0d7 2025-03-16 AIX: yield … while awaiting`; fast-SSE demuxer → `ff65382e0 2025-03-17 AIX: 146x faster SSE Demuxer - hand-rolled optimized`; `cg/chatGenerate.executor.ts` → `cb46d3d53 2025-10-24 AIX: extract the CG executor`; AWS EventStream demuxer → `7a250f084 2026-02-24 AIX: Bedrock: chat generate. #965, #170, #980`; operation retry → `fe93a66d3 2026-03-23 AIX: CG Exeuctor: rename to operation retry signal`; continuation → `5f71cbed4 2026-03-23 AIX: CG Exeuctor: Continuation framework for Anthropic. #1010, #1005`.
- Newest on the path: `e0db06be9 2026-12-16`, `5a3a592e4 2026-12-16`, `7346e5407 2026-12-16` (OpenAI Responses order checks and relay responses), `84310f2b6 2026-12-21 AIX: send Kimi K3 and Baseten Beam their reasoning back`, `742f69f04 2026-12-21 AIX: Perplexity: count the reasoning tokens it leaves out of the output`.
- "Roll AIX": 67 commits carry the phrase, from `069421f47 2025-01-20 Roll AIX for reasoning & temperature changes` through `65cfa7da5 2026-08-06` / `69e0c853f 2026-08-13 Roll AIX`. The subjects carry no explanation and I did not open their diffs. INF: "roll" denotes a routine refresh of the AIX wire or the Direct Connection bundle shipped to browsers (the only descriptive one pairs it with "reasoning & temperature changes"); confirm with `git show --stat 69e0c853f`.
- Sequence read from the dates: July 2024 birth and restructure; March 2025 heartbeats and the fast-SSE demuxer; October 2025 executor extraction; February 2026 Bedrock and the EventStream transform; March 2026 operation retry and the continuation framework; December 2026 Responses hardening.

## Upstream spec files (existence only, wt/_upstream/)

`anthropic.messages.create.spec.md`, `gemini.deep-research.guide.md`, `gemini.interactions.breaking-changes.md`, `gemini.interactions.guide.md`, `gemini.interactions.spec.md`, `openai.responses.create.spec.md`, `sync.sh`. `wt/wiretypes.resilience.ts` (26 lines) defines `wireKnownShapeError` (12-16), the error map for forward-compatible unions (`z.union([known, looseUnknown])`, doc 4-11), and `_issuesOfTheMatchedType` (19-26). Vendor namespaces seen at import sites: `AnthropicWire_API_Message_Create`, `AnthropicWire_Blocks` (deepseek.messageCreate.ts:4), `BedrockConverseWire_API`, `BedrockConverseWire_Blocks` (bedrock files). The names of the other top-level namespaces in `anthropic/gemini/gemini.interactions/openai/xai.wiretypes.ts` were not captured [UNVERIFIED].

## Code excerpts (verbatim, at most 12 lines each)

X1 `api/aix.router.ts:46-56`
```
    .mutation(async function* ({ input, ctx }) => {
      const _clearWatchdog = _armSlowRequestWatchdog(`model=${input.model.id} dialect=${input.access.dialect} context=${input.context.name}/${input.context.ref}`);
      try {
        const _d = _createDebugConfig(input.access, input.connectionOptions, input.context.name);
        const dispatchCreator = () => createChatGenerateDispatch(input.access, input.model, input.chatGenerate, input.streaming, input.context.ref, !!input.connectionOptions?.enableResumability);

        yield* executeChatGenerateWithContinuation(dispatchCreator, ctx.reqSignal, _d);
      } finally {
        _clearWatchdog();
      }
    }),
```
X2 `cg/chatGenerate.continuation.ts:134-139`
```
 * Composition:
 *  executeChatGenerateWithContinuation (catches DispatchContinuationSignal, mutates body, re-dispatches)
 *    -> executeChatGenerateWithOperationRetry (catches OperationRetrySignal, retries same dispatch)
 *      -> executeChatGenerateDispatch (single dispatch: connect, consume, yield particles)
 *         | companions: onStart before connect, every yielded particle through onParticle (e.g. Anthropic file inline, OpenAI sandbox keep-alive), onEnd in finally
 *        -> fetchWithAbortableConnectionRetry (retries HTTP connection)
 */
```
X3 `cg/chatGenerate.continuation.ts:223-232` (blank line 225 dropped)
```
      const previousCreator = currentCreator;
      const { continuation } = error;
      currentCreator = async () => {
        const dispatch = await previousCreator();
        if ('body' in dispatch.request)
          dispatch.request.body = continuation.mutateBody(dispatch.request.body as Record<string, unknown>);
        delete dispatch.notices; // the same request, sent on: what it leaves out was told on the first turn
        return dispatch;
      };
```
X4 `cg/chatGenerate.operation-retry.ts:57-60` and `115-122`
```
  let attemptNumber = 1;
  const maxAttemptsFor = (causeHttp?: number, causeConn?: string) => AIX_DISABLE_OPERATION_RETRY ? 1 : upstreamRetryProfile(causeHttp, causeConn).maxAttempts;
  const parseContext: ChatGenerateParseContext = {
    hasRetriesForHttpStatus: (causeHttp, causeConn) => attemptNumber < maxAttemptsFor(causeHttp, causeConn),
  };
      // 1. the attempt failed and the wait begins: clear the attempt's content (prior continuation turns stay), show the wait
      yield { cg: 'aix-retry-reset', rScope: 'srv-op', rClearStrategy: 'since-checkpoint', ...retryAttempt, phase: 'waiting' };
      // If aborted during delay, let next attempt detect it and create proper terminating particle
      // (throwing here would bypass executor's particle-based messaging contract)
      // Heartbeats keep the intake stream alive through the longer waits.
      const waited = yield* heartbeatsWhileAwaiting(delayOrAbort(delayMs, abortSignal));
      if (waited === 'aborted') continue;
```
X5 `cg/parsers/openai.error-severity.ts:37-48`
```
 * Where this sits. Three loops wrap a chat generation (chatGenerate.continuation.ts draws the composition):
 *  - above: executeChatGenerateWithContinuation - not a retry: it appends a fresh dispatch when a provider pauses a turn.
 *  - here:  executeChatGenerateWithOperationRetry - the operation retrier this function feeds. The parser throws
 *           OperationRetrySignal with the status returned here; the retrier yields an 'aix-retry-reset' particle
 *           (rScope 'srv-op', rClearStrategy 'since-checkpoint': the client drops this attempt's fragments and shows
 *           "<label> - retrying in Ns - n/N"), waits out the backoff while heartbeating, then calls the dispatch creator
 *           again and re-runs from zero: a new HTTP request, a new connect loop, a new parser instance.
 *  - below: fetchWithAbortableConnectionRetry (trpc.fetchers.retrier.ts) - the connect retrier, inside every operation
 *           attempt: connection failures and HTTP 429 (less a billing/quota denylist), 502, 503, 529, all before a byte of
 *           body is parsed. A parser only runs on a 200, so an error reaches here exactly when the connect retrier could
 *           not see it: the two never retry the same failure, and each operation attempt gets a full connect budget of its own.
```
X6 `cg/parsers/anthropic.parser.ts:504-515`
```
        const errorTypeToHttpStatus: Record<string, number> = {
          'rate_limit_error': 429,
          'api_error': 500,
          'overloaded_error': 529,
        };
        const isRetryableError = error.type in errorTypeToHttpStatus;
        // Throw retryable error to instruct the correct ancestor to restart (only if retries available for this class)
        if (isRetryableError) {
          if (context?.hasRetriesForHttpStatus(errorTypeToHttpStatus[error.type])) {
            console.log(`[Aix.Anthropic] Can retry error '${errorText}'`);
            // request a retry by unwinding to the retrier
```
X7 `cg/parsers/anthropic.parser.ts:472, 476-480`
```
      case 'message_stop':
        // Continuation: when pause_turn, throw to trigger re-dispatch with accumulated content
        if (responseMessage.stop_reason === 'pause_turn')
          throw new DispatchContinuationSignal(
            _createAnthropicPauseTurnContinuation(responseMessage.content, responseMessage.container?.id, lastUsage),
          );
```
X8 `cg/parsers/openai.responses.parser.ts:490-495`
```
        // Genuine failure: retry if transient (the kept mid-stream 'error' lands here when the message didn't complete), else surface the error
        // the retry gate and the log level read { code, message } only: 'type' is a fact of the issue, not a retry trigger
        const failedClass = { code: failedError?.code, message: failedError?.message };
        const failedRetryHttpStatus = openAITransientErrorToHttpStatus(failedClass);
        if (failedRetryHttpStatus && context?.hasRetriesForHttpStatus(failedRetryHttpStatus, failedError?.code ?? undefined))
          throw new OperationRetrySignal(`${safeErrorString(failedError?.code) || 'Error'}: ${safeErrorString(failedError?.message) || 'unknown.'}`, { causeHttp: failedRetryHttpStatus, causeConn: failedError?.code ?? undefined });
```
X9 `cg/chatGenerate.executor.ts:246-252` (a), `cg/ChatGenerateTransmitter.ts:266-275` (b), `cg/ChatGenerateTransmitter.ts:460-466` (c)
```
    const onRetryAttempt = (attempt: RetryAttempt) => {
      // -> retry-server-dispatch
      chatGenerateTx.sendCGControl({
        cg: 'aix-retry-reset', rScope: 'srv-dispatch', rClearStrategy: 'none', // clear nothing, because no content has been streamed while trying to connect
        ...attempt, // reason, attempt (2..) of maxAttempts: same notation as the operation retrier
      });
      singnaldrain.resolve('▼'); // -> breaks the heartbeat loop
    };
```
```
  appendText(textChunk: string) {
    // if there was another Part in the making, queue it
    if (this.currentPart)
      this.endMessagePart();
    this.currentText = {
      t: textChunk,
    };
    // [throttle] send it immediately for now
    this._queueParticleS();
  }
```
```
    if (aixIssueFails(issue)) {
      this.failedQueued = true;
      if (AixWire_Particles.gcStopReasonRow(this.tokenStopReason ?? '')?.class !== 'error')
        this.tokenStopReason = 'cg-issue';
    }
```
X10 `api/aix.wiretypes.ts:809-820`
```
  const GC_STOP_REASONS = {
    'ok':                  { class: 'ok', stored: undefined },
    'ok-tool_invocations': { class: 'ok', stored: undefined },
    'out-of-tokens':       { class: 'truncated', stored: 'out-of-tokens' },
    'cg-issue':            { class: 'error', stored: 'issue' },
    // emitted by: OpenAI content_filter, Gemini SAFETY/BLOCKLIST/PROHIBITED_CONTENT/SPII/IMAGE_*, Bedrock content filter
    'filter-content':      { class: 'error', stored: 'filter', message: 'Response blocked by the provider\'s content filter.' },
    // emitted by: Gemini RECITATION/IMAGE_RECITATION (note: can be FP-prone on benign content like code/quotes)
    'filter-recitation':   { class: 'error', stored: 'filter', message: 'Response blocked - potential copyrighted/recited content.' },
    // emitted by: Anthropic stop_reason=refusal, Gemini LANGUAGE (unsupported)
    'filter-refusal':      { class: 'error', stored: 'filter', message: 'Response refused by the provider\'s safety classifier.' },
  } as const satisfies Record<GCTokenStopReason, GCStopReasonRow>;
```
X11 `trpc/trpc.fetchers.retrier.ts:31-39`
```
const RETRY_PROFILES = {
  // network/DNS failures (never connected) -> fast retry
  network: {
    label: 'Connection issue',
    baseDelayMs: 500,
    maxDelayMs: 8000,
    jitterFactor: 0.25,
    maxAttempts: 3,      // 3 attempts total: immediate, then retry at ~0.5s, ~1s
  },
```
X12 `cg/adapters/openai.chatCompletions.ts:349-350`
```
  if (openAIDialect === 'openrouter' && orSendStickyClientSessionId && sessionAffinityId)
    payload.session_id = 'bagi-' + aixFnv1aHex(sessionAffinityId);
```
X13 `cg/parsers/gemini.parser.ts:426-430`
```
          case 'MAX_TOKENS':
          case 'CONTINUATION': // Per-request token limit reached before the end; we do not resume with continuationToken, so the output is cut
            pt.setTokenStopReason('out-of-tokens');
            // no issue: the out-of-tokens stop reason says it
            pt.setDialectEnded('issue-dialect'); // Gemini: max tokens reached
            break;
```
X14 `cg/adapters/gemini.generateContent.ts:543-548`
```
        // apply thoughtSignature to the last part if applicable
        if ('_vnd' in part && part._vnd?.gemini?.thoughtSignature) {
          tsTarget.thoughtSignature = part._vnd.gemini.thoughtSignature;
        }
        // if not applied yet, and required for this part type, apply bypass dummy and warn
        else if (partRequiresSignature) {
```
X15 `cg/parsers/openai.parser.ts:870-874`
```
  const retryHttpStatus: 429 | 500 | 502 | 529 | undefined = status === 429 ? 429 : status === 502 ? 502 : openAITransientErrorToHttpStatus(error);
  const retryUpstreamCode = typeof error.code === 'string' ? error.code : undefined;
  if (retryHttpStatus && retryContext?.hasRetriesForHttpStatus(retryHttpStatus, retryUpstreamCode))
    throw new OperationRetrySignal(safeErrorString(error) || 'unknown.', { causeHttp: retryHttpStatus, causeConn: retryUpstreamCode });
  pt.addDialectIssue(_inBandErrorFacts(error), openAIUpstreamErrorLogLevel(error));
```
X16 `cg/adapters/openai.responsesCreate.ts:203-212`
```
  if (reasoningEffort || persistentDeadline) {
    payload.reasoning = persistentDeadline ? { experimental: { persistent: { deadline: persistentDeadline } } } : { effort: reasoningEffort };
    // include detailed reasoning summaries, unless the user has asked to bypass the OpenAI Org verification (via the forceNoStream flag)
    const specialExclusions = [
      'o1-pro', // found manually: unsupported parameter: 'reasoning.summary' is not supported with the 'o1-pro-2025-03-19' model
    ].some(_id => model.id === _id || model.id.startsWith(_id + '-'));
    if (reasoningEffort !== 'none' && !model.forceNoStream && !specialExclusions)
      payload.reasoning.summary = 'detailed';
```
X17 `cg/parsers/openai.responses.parser.ts:27-30`
```
 * Wishlist marker: hosted tool calls (web_search_call, image_generation_call, ...) are rendered via ephemeral
 * OperationState/inline-asset paths and are NOT round-tripped as structured fragments (breaks stateless multi-turn
 * with reasoning models). NOTE: code_interpreter_call IS now round-tripped (see openai.responsesCreate.ts).
 * See PRD.FUTURE-atol.md "Wishlist: Hosted tool invocations as first-class fragments".
```
X18 `cg/parsers/bedrock-converse.parser.ts:96-108`
```
      case 'metadata': {
        const { usage, metrics } = BedrockConverseWire_API.event_Metadata_schema.parse(parsed);
        pt.updateMetrics({
          // inputTokens excludes the cache classes (additive, like Anthropic)
          TIn: usage.inputTokens,
          ...(usage.cacheReadInputTokens && { TCacheRead: usage.cacheReadInputTokens }),
          ...(usage.cacheWriteInputTokens && { TCacheWrite: usage.cacheWriteInputTokens }),
          TOut: usage.outputTokens,
          ...(metrics?.latencyMs ? { dtInner: metrics.latencyMs } : {}),
          dtAll: Date.now() - parserCreationTimestamp,
        });
        return pt.setDialectEnded('done-dialect'); // the last event of a Converse stream
```
X19 `shared/aix.issues.ts:67-73`
```
export type DAixIssue = {
  code: DAixIssueCode;
  effect: DAixIssueEffect;
  text: string;                     // one plain sentence, no markup, no label, no service name. Ours, or the vendor's message for the service codes
  detail?: string;                  // the failing side's own words, bounded: the vendor's message, an engine text, a tRPC text. Never our framing or advice
  causeCode?: string;               // the failing side's own machine code, kept only when code-shaped: a vendor error code or type, a finish reason, a system error name, a tRPC code. Read only together with `code`: each layer has its own vocabulary, ours included ('no-end', 'continuation-limit')
  httpStatus?: number;              // an HTTP status that was on the wire (dispatch-http, relay-http). Never a vendor's in-band code, never one we mapped for retries
```

## Open questions / unverified

- Meaning of "Roll AIX" commits (67 of them): subjects are bare; diffs not inspected. INF only.
- Exact first commit of `src/modules/aix` (only the oldest 40 were listed; earliest seen 2024-06-26).
- Whether the `tr_` text particle carries a delta or the accumulated text; the per-method line numbers inside `IParticleTransmitter` (24-134); the exact line of the transmitter's throttling TODO (around 86); the literal end-issue codes `dispatch-cutoff` / `dispatch-aborted` / `model-unfinished` in `ChatGenerateTransmitter._queueEndIssues` (474-493) were taken from kb and not re-read; the design-note text at aix.wiretypes.ts:19-23; the `dispatch-*` part of `DAixIssueCode` (lines 40-53) in full.
- Top-level namespace names in the vendor wiretype files other than Anthropic/Bedrock (a grep for `export … Wire…` returned nothing, so they are declared in another form).
- `dg/heartbeatsWhileAwaiting.ts` and `dg/PerformanceProfiler.ts` were located by file name; their directory is assumed to be `src/modules/aix/server/dispatch/` (where the demuxers are confirmed).
- `openAIDialectToRspVendor`, `RESPONSES_ONLY_DIALECTS` contents, the OpenAI dialect list (20 dialects), the xAI/DeepSeek tests, `chatGenerate.replay.test` and all `_upstream/` specs were not read beyond what is cited.
- kb docs only spot-checked by grep (kb/AIX.md:72-75, 90, 97, 128-131; kb/AIX-transport-errors.md:3, 7, 12-16, 28, 53-63, 104; kb/AIX-outcome.md:20, 60, 71; kb/AIX-callers-analysis.md:28-30, 54, 66-71). Not opened: kb/AIX-ingestion.md, kb/AIX-anthropic-code-execution.md, kb/AIX-streaming-updates.md, kb/aix/AIX-TODO-*.md.
- One discrepancy found: kb/AIX.md:128-131 describes throttled, accumulated particle sending; the code sends immediately (ChatGenerateTransmitter.ts:273).
- Possible defects seen in code (FACT, significance is INF): Gemini computer-use environment always `'ENVIRONMENT_BROWSER'` (cg/adapters/gemini.generateContent.ts:221); Chat Completions `json.error` path has no retry (openai.parser.ts:139-144); Anthropic MCP blocks not implemented (anthropic.parser.ts:262-266).
