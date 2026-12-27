# big-AGI: tools / function calling, chat execution modes, slash commands, actiles, aifn utilities, hosted vendor tools, agentic loops

Repo: `/home/z/my-project/repos/big-AGI` pinned at `28291d7a8bca7df58bfb24a32fa5d47ccf1ddcdc` (HEAD subject "Beam: test what a queued merge takes. #1335", 2026-12-24; nearest tag v2.2.0 "Porcupine" = `b8cd3305e`, 2026-12-22). Read-only research: Read + `rg -n` + `git log` only. All paths are relative to the repo root; every `path:line` was verified by Read or `rg -n`.

Legend: FACT = seen in code. INFERENCE = my reading of the code. [DOC] = only from documentation, not confirmed in code. [UNVERIFIED] = not confirmed.

---

## 0. Headline finding: the tool names in the brief do not exist at this commit

- FACT (absence by `rg` over non-test `src/`): no hits for `execTool`, `ToolName`, `ToolDescription`, `FCTool`, `FCName`, `functionCallResultOrError`, `data-tool`, `ToolCallF`, `ToolResponseF`, `ContentF`, `createToolCall`, `ToolCallFragment`, `ContinuationController`, `onChatManualExecution`. `tool_choice` appears only in server wiretypes (`src/modules/aix/server/dispatch/wiretypes/anthropic.wiretypes.ts:1119`, `src/modules/aix/server/dispatch/wiretypes/xai.wiretypes.ts:115`); `t2i:` survives only as a tRPC router mount (`src/server/trpc/trpc.router-edge.ts:29`).
- What exists instead (FACT): (1) a fragment data model carrying `tool_invocation` / `tool_response` parts (`src/common/stores/chat/chat.fragments.ts:223-257`); (2) a vendor-neutral wire protocol of "particles" (`src/modules/aix/server/api/aix.wiretypes.ts:757-921`); (3) server adapters that add HOSTED vendor tools from `AixWire_API.Model_schema` `vnd*` flags (`aix.wiretypes.ts:506-627`); (4) a client particle-to-fragment reassembler (`src/modules/aix/client/ContentReassembler.ts`); (5) client-side "one forced function call" used only by utility features via `aixFunctionCallTool` + `aixRequireSingleFunctionCallInvocation` (`src/modules/aix/client/aix.client.fromSimpleFunction.ts:30`, `:64`).
- FACT: there is no tool registry, no generic tool dispatcher and no loop that returns a client tool result to the model. The chat path (`runPersonaOnConversationHead`, `src/apps/chat/editors/chat-persona.ts:66-72`) sends no `tools`. The text API even throws if the model answers with a tool invocation (`src/modules/aix/client/aix.client.ts:644-645`).
- INFERENCE: the architecture is "tools are the vendor's business; the client renders results and only parses a few forced calls for its own features". Agentic behaviour is delegated to hosted tools plus one server-side continuation loop (section h).

---

## (a) Tool framework

### a.1 Fragment data model — `src/common/stores/chat/chat.fragments.ts` (1142 lines)

- `DMessageFragment` is a union `{ft, fId, part, originId?, vendorState?}` with `ft` in `content | attachment | void` (24-30); a `_SentinelFragment` closes the union. Content fragment union 35-45 = `DMessageTextPart | DMessageReferencePart | DMessageImageRefPart | DMessageToolInvocationPart | DMessageToolResponsePart | DMessageHostedResourcePart | DMessageErrorPart | DMessageAixIssuePart | _SentinelPart`.
- `DMessageToolInvocationPart` (223-240): `{pt:'tool_invocation', id, invocation: {type:'function_call', name, args, _description?, _args_schema?} | {type:'code_execution', language, code, author}}`.
- `DMessageToolResponsePart` (242-257): `{pt:'tool_response', id, error: boolean|string, response: {type:'function_call', name, result} | {type:'code_execution', result, executor}, environment}`; `DMessageToolEnvironment = 'upstream'|'server'|'client'` (258); `DMessageToolCodeExecutor = 'gemini_auto_inline'|'code_interpreter'` (259). FACT: this `environment` field is the only "tool kind" classification; there is no tool name enum.
- `DMessageHostedResourcePart` (276-294): `via: 'anthropic'{fileId,containerId?} | 'gemini-file'{fileName,mimeType,isVideo?} | 'openai-container'{fileId,containerId,filename?} | 'url'{url, mediaKind:'video', mimeType?}`; `muted` lowers it to text.
- Void fragments: web citations `DVoidWebCitation` (297-310); reasoning `ma` (313-320); placeholders (323-364) with `pType: 'chat-gen-follow-up'|'notice'`, `pNoticeKind: 'input-transform'|'hres-discarded'|'flow-cont'|'no-stop-reason'|'late-issue'`, `aixControl` (retry / `{ctl:'ac-info', ait:'flow-cont'}`); `DVoidPlaceholderMOp` (344-354) with `mot: 'search-web'|'gen-image'|'code-exec'` (the operation log chip).
- `vendorState` (110-130): `gemini.thoughtSignature`, `metaai/openai/sakanaai/xai.reasoningItem`, `.phase`.
- Guards (388-473): `isContentFragment` 388, `isToolInvocationPart` 459, `isToolResponsePart` 463, `isToolResponseFunctionCallPart` 467, `isHostedResourcePart` 471.
- Creators (518-562): `createTextContentFragment` 518, `createErrorContentFragment` 522, `createAixIssueContentFragment` 527, `create_FunctionCallInvocation_ContentFragment(id, name, args)` 535-537, `create_CodeExecutionInvocation_ContentFragment` 539-541, `create_FunctionCallResponse_ContentFragment` 543-545, `create_CodeExecutionResponse_ContentFragment` 547-549, `createHostedResourceContentFragment` 551-553, `hostedResourceMutedText` 556-558 (`[${resource.mediaKind} omitted: ${resource.url}]`), `_createContentFragment` 560-562 (`fId: agiId('chat-dfragment')`).
- Mutators: `duplicateDMessageFragments` 657-659; `reorderFragmentsInSlots` 936-942; `fragmentDropReasoningContinuity` 973-982; `updateFragmentWithEditedText` 988-1125 (edits tool args / code 1024-1042 and tool result / error 1044-1075 — FACT: the user can edit a stored tool call or result in place).

### a.2 Wire types — `src/modules/aix/server/api/aix.wiretypes.ts` (923 lines)

- Request: `Request_schema` (726-731) = `{ systemMessage, chatSequence, tools?, toolsPolicy? }`. `AixTools_ToolDefinition` / `AixTools_FunctionCallDefinition` / `AixTools_ToolsPolicy` (40-42).
- `AixWire_Tooling` (382-490): `_FunctionCallDeclaration_schema` 386-417 (name regex `/^[a-zA-Z0-9_-]{1,64}$/` 390, `description` 398, `input_schema{properties,required}` 404-408, `allowed_callers`/`input_examples` 415-416); `_FunctionCallTool_schema` 419-423; `_CodeExecutionTool_schema` 427-434 (`variant: 'gemini_auto_inline'|'code_interpreter'`); `Tool_schema` 460-463; `ToolsPolicy_schema` 483-488 (`'auto' | 'any'`; forced `'function_call'` DISABLED 2026-07-17, comment 474-482).
- Messages: `ChatMessage_schema` role is `user | model` only (375-378) — there is NO `tool` role; tool parts live inside the model message (`ModelMessage_schema` 362-373 lists `ToolInvocationPart`, `ToolResponsePart`, `ModelAux`, `MetaCache`). `ToolInvocationPart_schema` 264-271, `ToolResponsePart_schema` 292-301.
- Particles (`AixWire_Particles` 757-921): part ops `'fci'` 879 (`{p:'fci', id, name, i_args?}`), `'_fci'` 880, `'cei'` 881, `'cer'` 882, `'vp'` 891, `'urlc'` 892, `'vnt'` 900-905, `'hres'` 906-911, `'svs'` 912-918; control ops (`ChatControlOp` 768-779) `'end'` 770, `'aix-issue'` 771, `'aix-info' ait:'flow-cont'` 772 ("important: establishes a checkpoint"), `'aix-retry-reset'` 773 with `rClearStrategy: 'none'|'since-checkpoint'|'all'`. `CGEndReason` 781-786; `GCTokenStopReason` 791-801 (`'ok-tool_invocations'` 794); `GCSelectMetrics` 838-863 (`nWebSearch`, `nWebFetch`, `nCodeExec` 848-850).
- `ContextChatGenerate_schema.name` enum (653-682): non-streaming `'chat-ai-summarize'`, `'chat-ai-title'`, `'chat-attachment-prompts'`, `'chat-followup-diagram'`, `'chat-followup-htmlui'`, `'chat-react-turn'`, `'draw-expand-prompt'`, `'fixup-code'`; streaming `'ai-diagram'`, `'ai-flattener'`, `'aifn-image-caption'`, `'beam-gather'`, `'beam-scatter'`, `'call'`, `'conversation'`, `'persona-extract'`, `'_DEV_'`. FACT: these context names are the complete inventory of "auxiliary LLM call types".

### a.3 The only client tool-declaration helper — `src/modules/aix/client/aix.client.fromSimpleFunction.ts` (118 lines)

- `AixClientFunctionCallToolDefinition = {name, description, inputSchema: z.ZodObject}` (14-23). `aixFunctionCallTool(functionCall)` (30-60) converts Zod to JSON Schema (`z.toJSONSchema(..., {io:'input', target:'draft-2020-12', reused:'inline', cycles:'throw', unrepresentable:'throw'})`) and returns `{type:'function_call', function_call:{name, description, input_schema:{properties, required}}}`.
- `aixRequireSingleFunctionCallInvocation(fragments, expectedFunctionName, allowThinkPart, debugLabel)` (64-118): filters content fragments (78), skips leading text (80), errors `'AIX: Missing function invocation.'` (91), `'AIX: Expected a function call.'` (99), `'AIX: Invalid function arguments.'` (116); `JSON.parse(invocation.args)` (111).

### a.4 Inventory of every client-declared tool (exhaustive `rg` for `aixFunctionCallTool|aixRequireSingleFunctionCallInvocation` in non-test `src/`)

| Tool name (function name) | Defined at | Sent at | Policy | Output handling |
| --- | --- | --- | --- | --- |
| `draw_plantuml_diagram` | `src/modules/aifn/auto-chat-follow-ups/autoChatFollowUps.ts:71` (zod 73-78: `rating_short_reason`, `rating_number`, `type?`, `code?`) | same file `:188` | `'any'` (forced) | `:195` parse, `:196` zod, PlantUML validation 200-204, `marshallWrapText` 207-208, `messageFragmentReplace` 210 / delete 215 / error fragment 217 |
| `generate_web_ui` | same file `:110` (zod 112-118) | same file `:239` | `'any'` | 222-269 |
| `provide_corrected_chartjs_code` | `src/modules/aifn/agicodefixup/agiFixupCode.ts:57` | same file `:151-157` | `'auto'` (policy is `think-then-invoke` 158) | `:176-177`, `corrected_code` |
| `provide_corrected_mermaid_code` | same file `:80` | same | `'auto'` (81) | + `unmarkdown` (85, 183-193) |
| `provide_corrected_plantuml_code` | same file `:116` | same | `'auto'` (117) | + `unmarkdown` (121) |
| `propose_user_actions_for_attachments` | `src/modules/aifn/agiattachmentprompts/agiAttachmentPrompts.ts:62` | same file `:60-66` | `'any'` (67) | `:79-92` |
| capability probe tools | `src/apps/llm-capabilities/probes/probe.scenarios.ts:48-73`, `probe.types.ts:52-53` | `src/apps/llm-capabilities/probes/probe.runner.ts:93-94`, `:162-163` | — | not read [UNVERIFIED] |

- Plumbing: `src/modules/aix/client/aix.client.ts:267-268` (`tools?: AixTools_ToolDefinition[]` with comment "Client-side tools (e.g., persona memory update)", `toolsPolicy`), `:370-371` (spread into the request).
- INFERENCE: each utility owns exactly one tool and parses the call itself — structured output via forced function call is the pattern, not a tool framework.

Excerpt 1 — request build, `src/modules/aix/client/aix.client.ts:359-372` (policy applied at send time, then tools):
```ts
const aixChatContentGenerateRequest: AixAPIChatGenerate_Request = {
  systemMessage: await aixCGR_SystemMessage_FromDMessageOrThrow(chatSystemInstruction),
  chatSequence: await aixCGR_ChatSequence_FromDMessagesOrThrow(
    applyAIBlockPoliciesToMessages(chatHistoryWithoutSystemMessages, 'send', {
      dropEmptyMessages: true, excludeMessageIds: clientOptions.aiContentPolicyExcludeIds }),
    _assistantImagesFor(findLLMOrThrow(llmId))),
  ...(clientOptions.tools?.length ? { tools: clientOptions.tools } : undefined),
  ...(clientOptions.toolsPolicy ? { toolsPolicy: clientOptions.toolsPolicy } : undefined),
};
```

Excerpt 2 — `agiFixupCode`, `src/modules/aifn/agicodefixup/agiFixupCode.ts:158-164` (forced-named policy is dead; adapters steer with a hint instead):
```ts
  toolsPolicy:
    // 'invoke' used to force the named tool, DISABLED 2026-07-17 (see ToolsPolicy_schema): with our single tool, 'any' is equivalent.
    // 'any' 400s as well on the vendors that reject named forcing (Fable/Mythos 5, thinking Kimi): their adapters send 'auto' + a steering hint
    // config.functionPolicy === 'invoke' ? { type: 'function_call', function_call: { name: config.functionName } }
    config.functionPolicy === 'invoke' ? { type: 'any' }
      : config.functionPolicy === 'think-then-invoke' ? { type: 'auto' } : undefined,
};
```

### a.5 How tool calls become fragments — `src/modules/aix/client/ContentReassembler.ts` (1380 lines)

- Particle switch (452-507): `'fci'` → `onStartFunctionCallInvocation` 467-468; `'_fci'` → `onAppendFunctionCallInvocationArgs` 470-471; `'cei'` → `onAddCodeExecutionInvocation` 473-474; `'cer'` → `onAddCodeExecutionResponse` 476-477; `'vp'` → `onSetOperationState` 488-489; `'urlc'` → `onAddUrlCitation` 491-492; `'hres'` → `onAppendHostedResource` 494-495; `'vnt'` → `onAddVoidNotice` 497-498; `'svs'` → `onSetVendorState` 500-501.
- `onStartFunctionCallInvocation` (656-668): sets `this.S._textFragmentIndex = null` (closes the open text), builds `create_FunctionCallInvocation_ContentFragment(fci.id, fci.name, fci.i_args || '')`, pushes it. `onAppendFunctionCallInvocationArgs` (670-685) appends to the last fragment, throws `'function-call arguments arrived with no function call open'` (684). Code execution 687-695; hosted resource push 861-881; notice 917; citation 963; op log 1004-1017; `onCGEnd` 1190-1198; `_storedStopReason` 1206-1246; `onAixInfo` 1249-1255; `onAixRetryReset` 1257-1304.
- Control switch (511-568): `'aix-info'` with `ait === 'flow-cont'` breaks text accumulation (535) and `this.checkpointState = structuredClone(this.S)` (537); `'aix-retry-reset'` with `'since-checkpoint'` restores `Object.assign(this.S, structuredClone(this.checkpointState ?? this.initialState))` (1265-1271).
- FACT: tool call and response are TWO fragments (two `tool_*` parts) that share an `id`; nothing at reassembly time pairs them.

### a.6 Abort / timeout
- `abortSignal: AbortSignal | 'NON_ABORTABLE'` (`src/modules/aix/client/aix.client.ts:246`); `throttleParallelThreads` paces streaming updates (247); main streaming loop `while (true)` (1122), paced updates `onPacedContentUpdate` (1126); `'NON_ABORTABLE'` branch (753); text API: `if (abortSignal.aborted) throw new DOMException('Stopped.', 'AbortError')` (582-583, docs 487-491 "User aborts are thrown as AbortError"); outcome `'aborted'` = user cancelled (973); `if (abortSignal.aborted && !reassembler.hasWireEnd)` (1205); `aixClassifyStreamingError(error, {aborted, path: 'csf'|'trpc'})` (1220); terminal branches (1242, 1251).
- FACT: the only "timeout" string in `aix.client.ts` is the comment at 1160 ("AIX Reattach from Upstream Handle - [CSF] - bypasses edge runtime, no 5-min timeout"); no client inactivity timeout was found there. Server-side connection/timeouts live in dispatch and were not read [UNVERIFIED].
- Chat-level abort: `AbortController` + `setAbortController(..., 'chat-persona')` (`src/apps/chat/editors/chat-persona.ts:62-63`), `clearAbortController` 115-118; `messageWasInterruptedAtStart` → `messagesDelete` 102-106 (a reply aborted before any content is removed). Composer Stop button → `abortConversationTemp` (`src/apps/chat/components/composer/Composer.tsx:501-503`).

### a.7 Render — how tool calls are shown
- `src/apps/chat/components/message/render-tree/cmRenderTree.build.ts`: `'tool_invocation'` 167-190 (`response = claimed?.byId.get(part.id)` 173; `CMToolCall {id, invocation, response}` 180; run kind `'tool-calls'` 181-189), `'tool_response'` 192-204, `hosted_resource` 214-216, `_claimToolResponses` 255-276 (first invocation with that id claims the response; duplicate → `CMRT_DUPLICATE_CALL_ID_RESPONSE`), `_toolName` 279-282. Types `cmRenderTree.types.ts:21,128`; nodes `CMRenderTreeNodes.tsx:564,575,581`.
- `src/apps/chat/components/message/fragments-content/BlockPartToolInvocation.tsx:86-212` (details: Name/Args/ID or Language/Author/Code/ID 113-132); `BlockPartToolInvocation.utils.ts`: `KNOWN_TOOL_TRANSLATIONS` 15-29 (`computer`, `computer_20241022`, `bash`, `bash_20241022`, `text_editor`, `text_editor_20241022`, `code_execution`, `google_search_retrieval`), `humanReadableFunctionName` 37-54, `functionNameAppearance` 59-71 (upstream → 'Hosted', server → 'Server', client → 'Client'). `BlockPartToolResponse.tsx:19-169` (details 46-65, border by environment 69-79). `BlockPartHostedResource.tsx` (657 lines; lines 1-150 read): `AnthropicFileChip` 79+ uses `apiQuery.llmAnthropic.fileApiGetMetadata` (97) / `fileApiDownload` (103).

---

## (b) Rebuilding `DMessage[]` into wire history (`aixCGR_*`)

- Request assembly: `aixChatGenerateContent_DMessage_FromConversation` (`src/modules/aix/client/aix.client.ts:330-458`); callers: `src/apps/chat/editors/chat-persona.ts:66`, `src/modules/beam/gather/instructions/GatherInstruction.tsx:104`, `src/modules/beam/scatter/beam.scatter.ts:88`, `src/apps/call/Telephone.tsx:330`.
- `src/modules/aix/client/aix.client.chatGenerateRequest.ts` (915 lines): `AixChatGenerate_TextMessages` 36-39; `aixCGR_FromSimpleText` 41-53; `aixCGR_SystemMessage_FromDMessageOrThrow` 77-268 (text/doc copied; image → inline image 148; image index text 247-258; Anthropic cache flag 261-265); `AixCGR_AssistantImages = 'plain' | 'gemini-latest-signed'` 286 (doc 271-285); `aixCGR_ChatSequence_FromDMessagesOrThrow(messageSequenceWithoutSystem, assistantImages)` 288-649.
- User branch (321-441): text 333-338; images 353-356, 389-396; doc 399-401; hosted `url` resource → `media_url` or muted text 403-415; `tool_invocation`/`tool_response` in a USER message are skipped with a warning 418-423; `inReferenceTo` meta 433-435.
- Assistant branch (443-627): `text` and `tool_invocation` pushed as-is with vendor state (464-469); `ma` reasoning replayed only with a reasoning handle (471-489); `error` → `[ERROR] …` text (497-501); `aix.issue` → `aixIssueReplayText` (503-511); `tool_response` validated then pushed (579-597); hosted resource emits nothing (599-609); error-only turns dropped (620-627); returns `cgr.chatSequence` (642-648).

Excerpt 3 — `src/modules/aix/client/aix.client.chatGenerateRequest.ts:579-583`:
```ts
case 'tool_response':
  if (isToolResponseFunctionCallPart(aPart)) {
    let resultObject: any;
    try { resultObject = JSON.parse(aPart.response.result); }
    catch (error: any) { throw new Error('[AIX validation] expecting `tool_response` to be parseable'); }
```
(and further errors: "expecting `tool_response` to be a JSON object" 591-592, "for Gemini … not an array" 593-594 — lines 584-597).

- FACT: the client does not re-pair or re-order tool parts; they are pushed in stored fragment order inside the single `model` message and paired only by `id`. Vendor-specific ordering (Anthropic tool_result grouping, Gemini functionResponse) must happen in the server adapters, which were not read for this [UNVERIFIED].
- Image converters 654-721 (wire-compat mime gate 713-718); `_withoutGeminiPictureSignature` 736-741; client hotfixes `clientHotFixGenerateRequest_ApplyAll` 759-797: `_StripCacheHints` 801, `_StripImages` 818, `_ConvertWebP` 846, `_StripSys0` 877, `_Sys0ToUsr0` 893.
- Send-time policies are applied right before `aixCGR_ChatSequence_*` (Excerpt 1); per-message opt-out `'aix.skip'` = `MESSAGE_FLAG_AIX_SKIP` (`src/common/stores/chat/chat.message.ts:97-103`: "mark this message as skipped during generation (won't be sent to the LLM)"); other flags `'starred'`, `'notify.complete'`, `'vnd.ant.cache.auto'`, `'vnd.ant.cache.user'` (105-109).
- `src/common/stores/chat/chat.fragment-order.ts` (101 lines): `UserMessageFragmentGroup = 'images'|'documents'|'text'` (7); `DEFAULT_USER_MESSAGE_FRAGMENT_ORDER` (9); `USER_MESSAGE_ATTACHMENTS_MARKER = '{{attachments}}'` (12); `normalizeUserFragmentGroupsOrder` 16-23; `userFragmentGroup` 26-41; `UserMessageFragmentPlacement {order?, splitAtMarker?}` 44-49; `orderedUserFragments(fragments, placement)` 56-79. FACT: ordering applies only when composing a NEW user message (`Composer.tsx:360`); the stored order is sent as is. `findFirstUserPromptFragment` 90-92 / `findLastUserPromptFragment` 94-96 (unstamped text only 99-101).
- `src/common/stores/chat/chat.message.ts` (475 lines): `DMessage` 15-49; `DMessageMetadata` 61-71 (`inReferenceTo`); `DMessageGenerator` 114+ with cross-turn container/session continuity `upstreamContainer` 133-146 (`uct: 'vnd.ant.container'|'vnd.oai.container'|'vnd.gemini.interactions'`); `createDMessageTextContent` 188-190; `createDMessagePlaceholderIncomplete` 192-197; `createDMessageFromFragments` 199-221; `duplicateDMessage` 226-251; `messageWasInterruptedAtStart` 302-304; `messageFragmentsReduceText` 397.
- Container reuse across turns: `_findRecentUpstreamContainer` (`src/modules/aix/client/aix.client.ts:285-296`, newest-first, 15 s expiry buffer), `_oaiContainersInUse` / Hold / Release 304-314; consumed by adapters (`src/modules/aix/server/dispatch/chatGenerate/adapters/openai.responsesCreate.ts:120` `sessionContainerId`, `:353` commented container line).

---

## (c) Execution pipeline

- Modes: `ChatExecuteMode = 'append-user' | 'beam-content' | 'generate-content' | 'generate-image' | 'react-content'` (`src/apps/chat/execute-mode/execute-mode.types.ts:5-11`). Items (`src/apps/chat/execute-mode/execute-mode.items.ts:23-62`): `generate-content` label 'Chat' (24-30), `beam-content` 'Beam' / 'Ctrl + Enter' / `hideOnDesktop` (31-39), `append-user` 'Add' / 'Alt + Enter' (40-47), `generate-image` 'Draw' / `requiresTTI` (48-55), `react-content` 'Reason + Act' (56-61). Hook `useChatExecuteMode.tsx` 17-56 (default `'generate-content'` 20; `chatExecuteModeCanAttach` 8-14). `ExecuteModeMenu.tsx` (72 lines) not read.
- `src/apps/chat/editors/_handleExecute.ts:20-107` `_handleExecute(chatExecuteMode, conversationId, executeCallerNameDebug)`: `historyViewHeadOrThrow` 28; `historyWithPersonaInstruction` 34; `inlineUpdateAutoPromptCaching` 37; `historyReplace` 41; `'err-no-chatllm'` / `'err-no-chatmode'` 45-46; last message + `findFirstUserPromptFragment` 50-53; slash command 57-60; `'err-no-persona'` 64-67; switch 70-106: `generate-content` → `runPersonaOnConversationHead` (71-72); `beam-content` → `cHandler.beamInvoke(updatedInputHistory, [], null)` (74-77); `append-user` → `true` (79-80); `generate-image` → `textToDrawCommand` then `runImageGenerationUpdatingState` (82-94); `react-content` → `` `/react ${reactPrompt}` `` + `runReActUpdatingState` (96-101); default `false` (103-105).
- `src/apps/chat/editors/_handleExecuteSlashCommand.ts`: `RET_NO_CMD = 'no-cmd'` 13; function 16-81: `extractChatCommand(...)[0]` 23; `'cmd-ass-t2i'` → `runImageGenerationUpdatingState` 34-42; `'cmd-chat-alter'`: `/clear all` → `historyClear` 46-51, `/assistant`,`/system` → `messageEdit` role + strip command 54-56; `'cmd-help'` 58-60; `'cmd-mode-react'` 72-75; default 'This command is not supported' 77-79.
- Commands registry (`src/apps/chat/commands/`): `commands.registry.ts` (`CommandsProviderId` 9; providers 16-21; `findAllChatCommands` 23-28; `helpPrettyChatCommands` 30-34; `extractChatCommand` 36-84, regex `/^\/\S+/` 44, `isErrorNoArgs` 55-61); `ICommandsProvider.ts` (`ChatCommand` 5-12; `ICommandsProvider {id, rank, getCommands}` 15-24; `executeCommand` commented out 23 — execution is the caller's `switch`). Providers: `CommandsDraw.tsx` (`textToDrawCommand` 5-7 → `` `/draw ${text}` ``; `'cmd-ass-t2i'` rank 10, `/draw` alt `/imagine`,`/img`, args `['prompt']` 9-21); `CommandsHelp.tsx` (`'cmd-help'` rank 99, `/help` alt `/?` 3-13); `CommandsReact.tsx` (`'cmd-mode-react'` rank 15, `/react` 5-16); `CommandsAlter.tsx` (`'cmd-chat-alter'` rank 25: `/assistant` `/a`, `/system` `/s`, `/clear` `['all']` 5-26); `commands.dmessage.ts` is empty (0 lines).
- Actile framework (`src/apps/chat/components/composer/actile/`): `ActileProvider.tsx` (`ActileProvider {key: 'pcmd'|'pstrmsg'|'pattlbl', label, fastCheckTriggerText, fetchItems, onItemSelect}` 3-16; `ActileProviderItems = Promise<{searchPrefix, items}>` 18; `ActileItem` 20-27); `useActileManager.tsx:7-130` (label `startsWith` filter 19; `actileInterceptTextChange` 47-77; `actileInterceptKeydown` 79-110: Escape/ArrowLeft close 85-88, Up/Down cycle 89-93, Enter/ArrowRight/Tab select 94-97, Backspace close 97-98, typing extends search 99-102, trigger `value + key` when closed 107-108); `ActilePopup.tsx:9-114` (bold prefix 68-69, 'No matching command' 45-51). Providers: `providerCommands.tsx:6-35` (key `'pcmd'`, 'Chat Commands', trigger literal `'/'` 18, items = `findAllChatCommands()` 23), `providerAttachmentLabels.tsx:9-36` (key `'pattlbl'`, trigger `'@'` or endsWith `' @'` 21), `providerStarredMessage.tsx:13-52` (`providerStarredMessages`, key `'pstrmsg'` 15, scans all conversations for `MESSAGE_FLAG_STARRED` 29-43).
- Composer wiring (`src/apps/chat/components/composer/Composer.tsx`): `_handleSendActionUnguarded` 318-365 (text 342; hosted pending parts 346; attachments 347-348; `orderedUserFragments(fragments, getUserMessageFragmentPlacement())` 360; `onAction(targetConversationId, _chatExecuteMode, sortedUserFragments, metadata)` 361); `handleSendAction` 367-372; send click 474-486; beam click 488-499; stop 501-503; call 508-510; imagine 514-518; `onActileCommandPaste` 523-539; `onActileEmbedMessage` 541-554 (`duplicateDMessageFragments(..., true)` → `attachAppendEgoFragments` 546-551); providers + `useActileManager` 557-564 (`disableActile = chatExecuteMode === 'generate-image'` 563); keydown 574-609 (Alt+Enter `'append-user'` 586-590; Ctrl+Enter `'beam-content'` 593-597; Enter send 600-606).
- `src/apps/chat/AppChat.tsx:170-213`: `handleExecuteAndOutcome` 170-183 (maps `'err-no-chatllm'`, `'err-t2i-unconfigured'`, `'err-no-persona'`, `'err-no-conversation'`, `'err-no-last-message'` to snackbars/settings); `handleComposerAction` 185-213 (multicast when `willMulticast` 188-190; `createDMessageFromFragments('user', duplicateDMessageFragments(fragments, true))` 203; `messageAppend` 206; `void handleExecuteAndOutcome(...)` 209).
- Chat run: `src/apps/chat/editors/chat-persona.ts:30-133` `runPersonaOnConversationHead`: `splitSystemMessageFromHistory` 42; placeholder 46-53; `getChatAutoAI` flags 56; `PersonaChatMessageSpeak` 59; `aixChatGenerateContent_DMessage_FromConversation(..., 'conversation', conversationId, { abortSignal, throttleParallelThreads: aixThrottleUnits(getInstantAppChatPanesCount()) }, cb)` 66-94 (cb → `cHandler.messageEdit(assistantMessageId, {...}, messageComplete, false)` 86); failed final edit 98-99; notify 109-112; `autoConversationTitle` fire/forget 120-123; `autoChatFollowUps` fire/forget if not aborted 125-126; `cHandler.historyApplyAIContentStorePolicies()` 129.
- `src/common/chat-overlay/ConversationHandler.ts` (331 lines): `inlineUpdateAutoPromptCaching` 83-90; `setAbortController` / `clearAbortController` 92-98; `messageAppendAssistantText` 115-119; placeholder 121-127; `messageAppend`/`messageEdit` 129-135; `messagesDelete` 137-141; `messageFragmentAppend/Delete/Replace` 145-163; `messageFragmentsReplace` 166-178; `historyClear/Replace/TruncateTo` 198-214; `historyViewHeadOrThrow` 216-221; `historyApplyAIContentStorePolicies` 228-230; `historyWithPersonaInstruction` 233-241 (`historyApply_systemInstruction(history, [createTextContentFragment(purposeInstruction)], {freeze: purposeId === 'Custom', stamp})`); `beamInvoke` 259-291; `createEphemeralHandler(title, initialText)` 296-318 → `{updateText, updateState, markAsDone}`.
- `src/apps/chat/store-app-chat.ts` (337 lines): store 108-230 (`version: 3` 205-206; `autoSpeak: 'off'` 113; `autoSuggestAttachmentPrompts/Diagrams/HTMLUI/Questions` false 116-126; `autoTitleChat: true` 128; `autoVndAntBreakpoints: true` 131; `userMessageFragmentOrder` 138; `userMessageAttachmentsMarker` 141); `useChatAutoAI` 233-250; `getChatAutoAI` 252-260; `getUserMessageFragmentPlacement` 269-272.

---

## (d) aifn utilities

### d.1 `useLLMChain` — `src/modules/aifn/useLLMChain.ts` (268 lines)
- `LLMChainStep {name, setSystem?, addUserChainInput?, addModelPrevOutput?, addUserText?}` (18-24). `useLLMChain(steps, llmId, chainInput, aixContextName, aixContextRef, onSuccess?)` (30-193) returns `{isFinished, isTransforming, chainOutputText, chainProgress, chainStepName, chainStepInterimChars, chainIntermediates, chainErrorMessage, userCancelChain, restartChain}` (179-192). Restart on input change + abort on unmount 82-85.
- Mechanism (FACT): ONE running text-only history is carried across steps (not independent calls). Each step: system = `nextStep.setSystem || chain.lastSystemInstruction || ''` (111); history = copy of `chain.lastChatHistory` (112) + chain input as user (113) + previous step output as model (114-115) + static user text (116); call `aixChatGenerateText_Simple(llmId, stepSystemInstruction, stepChatHistory, ctx, {abortSignal: stepAbortController.signal}, setChainStepInterimText)` (145-153). `_updateChainState_pure` 157, 251-268 (sticky `lastSystemInstruction`/`lastChatHistory` 263-264; `outputText` only on the last step 266); `_initChainState` 217-249 (`safeInputLength = floor((contextTokens - maxOutputTokens)*2)` 223-225 → `ellipsizeMiddle(..., '\n...\n')` 113).
- Sole consumer: `src/apps/personas/creator/Creator.tsx` `createChain` 48-67 (3 steps), `useLLMChain(..., 'persona-extract', chainId, savePersona)` 145-152.

Excerpt 4 — `src/modules/aifn/useLLMChain.ts:111-115`:
```ts
const stepSystemInstruction = nextStep.setSystem || chain.lastSystemInstruction || '';
const stepChatHistory: AixChatGenerate_TextMessages = [...chain.lastChatHistory];
if (nextStep.addUserChainInput) stepChatHistory.push({ role: 'user', text: !chain.safeInputLength ? chain.chainInputText : ellipsizeMiddle(chain.chainInputText, chain.safeInputLength, '\n...\n') });
if (nextStep.addModelPrevOutput && nextStepIdx > 0) stepChatHistory.push({ role: 'model', text: ...previous step output });
if (nextStep.addUserText) stepChatHistory.push({ role: 'user', text: nextStep.addUserText });
```
(line 114 shows the abridged `...previous step output` in this excerpt; the real expression spans 114-115.)

### d.2 Small helpers
- `useStreamChatText.ts:13-86`: `startStreaming(llmId, systemInstructionText, messages, ctxName, ctxRef)` 22-54 over `aixChatGenerateText_Simple` 33-41; `stopStreaming` 56-59. Consumer: `FlattenerModal.tsx:102`.
- `aifnUtilityText.ts:18-34`: picks the utility LLM or the last chat aix model not in `_refusedLlmIds` (11); retries on refusal (`AixIssueThrow` `'dispatch-http'` with `recovery === 'user'` or `causeCode === '1113'`) 28-32. Consumer `autoTitle.ts:48`.
- `autotitle/autoTitle.ts:13-86` `autoConversationTitle(conversationId, forceReplace)`: domain `['fastUtil']` 18; skip when titled 26; last 5 non-system messages, first line, ≤100 chars 36-42; system 'You are an AI conversation titles assistant who specializes in creating expressive yet few-words chat titles.' (48-59), `'chat-ai-title'`, `{ llmResponseHint: 'short' }`; parse 62-66; `setAutoTitle` 70.
- `imagine/imaginePromptFromText.ts:16-43` `imaginePromptFromTextOrThrow(messageText, contextRef)`: domain `['fastUtil']` 19; truncate to 1000 chars at a word boundary 22-30; system prompt `simpleImagineSystemPrompt` 6-11 ('As an AI image generation prompt writer… Provide output a single image generation prompt and nothing else.'); `aixChatGenerateText_Simple(llmId, …, 'Write a minimum of 20-30 words prompt and up to the size of the input, based on the INPUT below.\n\nINPUT:\n' + messageText, 'draw-expand-prompt', contextRef, { llmResponseHint: 'short' })` 36-42. FACT: no abort signal is passed.
- `image-caption/imageCaptionFromImage.ts:30-88` `imageCaptionFromImageOrThrow(imageBlob, imageMimeType, contextRef, abortSignal, onProgress?)`: domain `getDomainModelIdOrThrow(['imageCaption', 'fastUtil'], false, true, 'aifn-image-caption')` 39 (vision required); base64 43; request = system `IMAGE_CAPTIONING_SYSTEM_PROMPT` (13-23) + user `[text 'Describe this image in comprehensive detail.' (54), inline_image (55)]`; `aixChatGenerateContent_DMessage_orThrow(llmId, visionRequest, aixCreateChatGenerateContext('aifn-image-caption', contextRef), true /*streaming*/, { abortSignal }, progress 40→90 68-72)` 62-73; a failed generation is not stored as the caption (76-77); `messageFragmentsReduceText` 83; 'Vision model returned empty caption' 84-85.
- `agicodefixup/agiFixupCode.ts:130-199` `agiFixupCode(issueType, codeToFix, errorString, abortSignal)`: `CodeFixes` 26-124 = `'chartjs-issue'` 29-62, `'mermaid-issue'` 65-86, `'plantuml-issue'` 90-122 (each: `systemMessage` telling the model to "Respond first with a very brief analysis … and then call the `{{functionName}}` function", `userInstructionTemplate` with `{{codeToFix}}` / `{{errorMessageSection}}` 50-56); domain `['codeApply']` 137; `aixCGR_FromSimpleText` 147-150; call `aixChatGenerateContent_DMessage_orThrow(llmId, aixRequest, aixCreateChatGenerateContext('fixup-code', '_DEV_'), false, { abortSignal, llmParamsWrite: { llmTemperature: 0 } })` 167-173; `aixRequireSingleFunctionCallInvocation(fragments, config.functionName, config.functionPolicy === 'think-then-invoke', issueType)` 176 (leading analysis text is tolerated); `outputSchema.parse` 177; `unmarkdown` processor 181-195. Hook `useAgiFixupCode.tsx:14-33` (react-query key `['aifn-agi-fix-code', codeFixType, codeToFix, errorString]` 19, staleTime 10 min 23).
- `agiattachmentprompts/agiAttachmentPrompts.ts:12-93`: `docs_count` 17; `requireVision` 22-24; domain `getDomainModelIdOrThrow(['fastUtil', 'primaryChat'], true, requireVision, 'guess-attachments-prompts')` 25; zod schema 29-42 (`attachments_analysis[{name,type,summary}]`, `relationships`, `top_orthogonal_user_actions`, `most_valuable_action?`); chat sequence of THREE user messages: instruction 49-52, the attachments themselves 53-55, closing instruction 56-58; `toolsPolicy: { type: 'any' }` 67; context `'chat-attachment-prompts', attachmentFragments[0].fId` 73; 'AIX: Missing output' 82-83; most valuable action first 86-90; returns top 3 92. Hook `useAgiAttachmentPrompts.tsx:25-75` (`fragments = attachmentDrafts.flatMap(draft => draft.outputFragments)` 32; needs ≥ 2 34; react-query key `['aifn-prompts-attachments', ...fIds]` 39, staleTime 10 min 45; `alreadyRan` 58-63).

### d.3 `autoChatFollowUps` — `src/modules/aifn/auto-chat-follow-ups/autoChatFollowUps.ts` (271 lines)
- `DumbToolTBD` 38-42; `_getSystemMessage` 45-47 (`processPromptTemplate` with `{personaSystemPrompt, functionName}`); `diagramsTool` 52-80 (`name: 'draw_plantuml_diagram'` 71); `uiTool` 86-120 (`name: 'generate_web_ui'` 110).
- `autoChatFollowUps(conversationId, assistantMessageId, suggestDiagrams, suggestHTMLUI, suggestQuestions)` 131-271: needs ≥ 2 messages 136; model domain `['codeApply']` 141; returns when `assistantMessageIndex < 2` 148; roles check 155; FACT: follow-up Questions is a TODO no-op (166-168); diagram only if the assistant text lacks `'@startuml','@startmindmap','```plantuml','```mermaid'` (171); placeholder 'Auto-Diagram …' 174-175; `chatSequence = [userMessage, assistantMessage, synthetic user reminder]` 179-183; forced call `tools: [aixFunctionCallTool(diagramsTool.fun)], toolsPolicy: {type:'any'}` 186-192; parse 195-196; result replaces the placeholder fragment (207-217); HTML UI path 222-269.
- Trigger: fire/forget after each chat reply (`src/apps/chat/editors/chat-persona.ts:125-126`), flags `autoSuggestDiagrams`/`autoSuggestHTMLUI` (default false, `src/apps/chat/store-app-chat.ts:116-126`).

### d.4 Context compression: dead summarize vs live Flatten
- FACT: `src/modules/aifn/summarize/summerize.ts` (101 lines) and `src/modules/aifn/summarize/ContentReducer.tsx` (167 lines) are entirely commented out (`summerizeToFitContextBudget`, `cleanUpContent`, `recursiveSummerize`, `ContentReducer`). The `'chat-ai-summarize'` name still exists in the enum (`aix.wiretypes.ts:653-682`) but has no live caller. Git: "AiFn: disabled summarize" `de6b6012b` 2025-02-12.
- Flatten ("Compact") — `src/modules/aifn/flatten/flatten.data.ts`: `FlattenStyleType = 'brief'|'deep'|'exploration'|'action'` 1; `FLATTEN_PROFILES` 14-47 (Brief / Detailed / Open-ended / Actionable, each `systemPrompt` + `userPrompt`), `systemPromptSuffix` 12.
- `src/modules/aifn/flatten/FlattenerModal.tsx` (229 lines): model `useModelDomain('primaryChat')` 97; `encodeConversationAsUserMessage(userPrompt, messages)` 69-81 (skips `system`; `---User---` / `---Assistant---`; `\n` → `\n\n`); `handlePerformFlattening` 105-133 calls `startStreaming(llm.id, flattenProfile.systemPrompt, [{role:'user', text: encodeConversationAsUserMessage(...)}], 'ai-flattener', messages[0].id)` 125-131; the text streams into an editable `InlineTextarea` 212; title 'Compact' 163; buttons 'Replace Chat' (confirmation 202-204, 222-226) and 'Branch' 205-207.
- EXACT replacement (`handleReplaceConversation`, 143-155): optionally branches to a new conversation (`props.onConversationBranch(props.conversationId, null, false)`), then `ncHandler.historyClear()` and `ncHandler.messageAppend(createDMessageTextContent('user', flattenedText))`. FACT: the WHOLE history — including the stored system message — is cleared and replaced by ONE user message containing the summary; nothing of the original turns survives in that conversation (the persona system prompt is re-applied at the next send by `historyWithPersonaInstruction`).

Excerpt 5 — `src/modules/aifn/flatten/FlattenerModal.tsx:143-155` (abridged):
```ts
const handleReplaceConversation = (branch: boolean) => {
  ...
  if (branch) newConversationId = props.onConversationBranch(props.conversationId, null, false);
  if (newConversationId) {
    const ncHandler = ConversationsManager.getHandler(newConversationId);
    const newRootMessage = createDMessageTextContent('user', flattenedText);// [new chat] user:former chat summary
    ncHandler.historyClear();
    ncHandler.messageAppend(newRootMessage);
  }
  props.onClose();
};
```

### d.5 Diagrams — `src/modules/aifn/digrams/`
- `diagrams.data.ts`: `DiagramType = 'auto' | 'mind'` 6; `DiagramLanguage = 'mermaid' | 'plantuml'` 7; `plantumlDiagramPrompt` 41-54; `mermaidDiagramPrompt` 56-64; `bigDiagramPrompt(diagramType, diagramLanguage, chatSystemPrompt, subject, customInstruction)` 69-85 → system + 3 messages `[user: chatSystemPrompt, model: subject, user: instruction + 'Please think step by step, then generate valid diagram code…' (67, 82)]`.
- `DiagramsModal.tsx`: defaults 'mind' 61 and 'mermaid' 62; model `useModelDomain('primaryChat')` 70; `handleGenerateNew` 83-130 → `aixChatGenerateText_Simple` 112; `handleAppendMessageAndClose` 163; language switch 178. FACT: plain streaming text call, not a function call; opened lazily from `AppChat.tsx:583-590` via `handleTextDiagram` (`AppChat.tsx:256`).
- FACT: no "…more" collapse mechanism was found for long messages (grep for `…more` only hit a comment at `src/modules/aix/server/dispatch/chatGenerate/adapters/adapters.common.ts:99`).

### d.6 ReAct + image generation
- `src/modules/aifn/react/react.ts` (219 lines): "porting of implementation from Simon Willison's python-react-pattern" (1-3); `reActPrompt(enableBrowse)` 15-61; `actionRe = /^Action: (\w+): (.*)$/` 64; `State` 74-81; `class Agent` 83-173: `reAct(question, llmId, maxTurns = 5, enableBrowse = false, appendLog, showState)` 90-110; `initialize` 112-124 (`promptMixer.oneShot(reActPrompt(enableBrowse))`); `llmChat` 138-145 (`aixChatGenerateText_Simple(llmId, S.instruction, S.messages, 'chat-react-turn', this.contextRef, {abortSignal})`); `step` 147-172 (sets `S.nextPrompt = `Observation: ${S.lastObservation}`` 163 when an action ran, else `S.result = result` 170); actions `wikipedia` 178-185, `search` 187-195 (`callApiSearchGoogle(query, 10)`), `browse` 197-208 (`callBrowseFetchPageOrThrow`); `calculate` disabled 210-213; `knownActions` 215-220.
- `src/apps/chat/editors/react-tangent.ts:15-66` `runReActUpdatingState`: placeholder generator `'react-' + llmId` 22-26; `enableReactTool` from `useBrowseStore` 27; `createEphemeralHandler('Reason+Act', 'Initializing ReAct..')` 34; log truncated at 300 chars 36-40; `agent.reAct(question, assistantLlmId, 5, enableBrowse, logToEphemeral, showStateInEphemeral)` 46-47; ephemeral deleted after `EPHEMERAL_DELETION_DELAY = 5 * 1000` (9).
- `src/apps/chat/editors/image-generate.ts:18-95` `runImageGenerationUpdatingState`: `getActiveTextToImageProviderOrThrow` 27 → `'err-t2i-unconfigured'` 30; `" xN"` / `" [N]"` repeat 34-37; `t2iGenerateImageContentFragments(t2iProvider, imageText, aixInlineImageParts, repeat, 'app-chat', { t2iContextName: 'chat-draw-command' })` 79. `editors/browse-load.ts` (42 lines) is fully commented out. `editors/persona/PersonaChatMessageSpeak.ts:12-63` speaks the first line while streaming (35-41) and the full text at completion (44-48).

---

## (e) Hosted / vendor tools

### e.1 Mechanism: model flags set by the client, tools added by the server adapter
- Flags on `AixWire_API.Model_schema` (`src/modules/aix/server/api/aix.wiretypes.ts:506-627`): Anthropic `vndAntCodeSandbox` 562 ('auto'), `vndAntContainerId` 563, `vndAntSkills` 565, `vndAntToolSearch` 567, `vndAntTransformInlineFiles` 568, `vndAntWebDynamic` 569, `vndAntWebFetch` 570 ('auto'), `vndAntWebFetchMaxUses` 571, `vndAntWebSearch` 572 ('auto'), `vndAntWebSearchMaxUses` 573; DeepSeek `vndDeepseekReadUrl` / `vndDeepseekWebSearch` 579-580; Gemini `vndGeminiAPI` 583, `vndGeminiCodeExecution` 586 ('auto'), `vndGeminiComputerUse` 587 ('browser'), `vndGeminiEnvironmentId` 588, `vndGeminiGoogleSearch` 589 ('unfiltered'|'1d'|'1w'|'1m'|'6m'|'1y'), `vndGeminiUrlContext` 593 ('auto'); OpenAI `vndOaiCodeInterpreter` 599 ('off'|'auto'), `vndOaiContainerId` 600, `vndOaiWebSearchContext` 609; OpenRouter `vndOrtWebSearch` 612, `vndOrtWebFetch` 613, `vndOrtMaxToolCalls` 614; Perplexity `vndPerplexityDateFilter` 617, `vndPerplexitySearchMode` 618 ('default'|'academic'); xAI `vndXaiCodeExecution` 621, `vndXaiWebSearch` 623, `vndXaiXSearch` 624, `vndXaiXSearchHandles` 625. Also `strictJsonOutput` 523-527, `strictToolInvocations` 533.

### e.2 Flag-to-request mapping (FACT from `rg -n`; all files under `src/modules/aix/server/dispatch/chatGenerate/`)
- Anthropic `adapters/anthropic.messageCreate.ts`: `:71 model.vndAntCodeSandbox === 'auto' ||` and `:72 !!model.vndAntSkills ||` gate the code-execution / container tool (comment 72: "Skills execute inside the code execution container"); `:77 enableSkills: !!model.vndAntSkills`; `:79 enableToolAdvanced20251120: !!model.vndAntToolSearch || programmaticToolCalling`; `:325 if (model.vndAntWebFetch === 'auto')`; `:345 if (model.vndAntWebSearch === 'auto')` → `:347 type: model.vndAntWebDynamic ? 'web_search_20260318' : 'web_search_20250305'`, `:349 max_uses: model.vndAntWebSearchMaxUses`; `:49` dynamic-tools line commented; `:74` container not re-enabled (comment cites issue 1087). File download companion: `chatGenerate.dispatch.ts:132-134` (`companions: !model.vndAntTransformInlineFiles ? undefined : [createAnthropicFileInlineCompanion(`). Comment `anthropic.messageCreate.ts:526` speaks of "an agentic loop (and pause_turn continuation extends that same trailing message".
- Gemini `adapters/gemini.generateContent.ts`: `:200 if (model.vndGeminiCodeExecution === 'auto')`; `:214 computerUseEnv = model.vndGeminiComputerUse || (model.id.includes('-computer-use') ? 'browser' : undefined)`; `:231 if (model.vndGeminiGoogleSearch)` → `:237 googleSearch: _buildGoogleSearchConfig(...)` (`_buildGoogleSearchConfig` 663); `:248 if (model.vndGeminiUrlContext === 'auto' && !isFamilyNanoBanana)`; `adapters/gemini.interactionsCreate.ts:139 environment: model.vndGeminiEnvironmentId || 'remote'`; `chatGenerate.dispatch.ts:231 if (model.vndGeminiAPI === 'interactions-agent')`.
- OpenAI chat completions `adapters/openai.chatCompletions.ts`: `:283 if ((model.vndOaiWebSearchContext || model.userGeolocation) && !skipWebSearchDueToMinimalReasoning && !skipWebSearchDueToCustomTools)` → `:286 payload.web_search_options.search_context_size = model.vndOaiWebSearchContext`; OpenRouter block `:306 const ortSearch = model.vndOrtWebSearch;` … `:326 if (model.vndOrtWebFetch)` (`engine` 330, `max_uses` 331, `max_content_tokens` 332), `:338-339 payload.max_tool_calls = model.vndOrtMaxToolCalls`; Perplexity `:373-374 payload.search_mode = model.vndPerplexitySearchMode`.
- OpenAI Responses `adapters/openai.responsesCreate.ts`: `:263 const requestWebSearchTool = !!model.vndOaiWebSearchContext || !!model.userGeolocation`; `:287 search_context_size: model.vndOaiWebSearchContext ?? undefined`; `:337 const requestCodeInterpreterTool = model.vndOaiCodeInterpreter === 'auto'`; `:120 sessionContainerId = openAIDialect === 'openai' ? model.vndOaiContainerId : undefined`; `:353` container line commented out.
- xAI `adapters/xai.responsesCreate.ts`: `:117 if (model.vndXaiCodeExecution === 'auto')`; `:430-452` (`vndXaiCodeExecution` 433, `vndXaiWebSearch` 439, `vndXaiXSearch` 446, `vndXaiXSearchHandles` 451-452).
- DeepSeek `adapters/deepseek.messageCreate.ts`: `:85 standardSearch = model.vndAntWebSearch === 'auto' || (model.vndDeepseekWebSearch === 'auto' && clientTools.length > 0)`; `:170 if (model.vndDeepseekWebSearch === 'auto') tools.push({ type: 'deepseek_web_search', name: 'deepseek_web_search' })`; `:171 deepseek_read_url`; comment 66 "Anthropic-only ones reach every dialect (vndAntContainerId comes from the chat history, whatever the model)".
- `vndPerplexityDateFilter`: no reference found by grep in the adapters directory [UNVERIFIED where it is applied].

### e.3 OpenRouter — `src/modules/llms/vendors/openrouter/openrouter.webtools.ts`
- Doc 11-18; schemas imported (line 4) from `src/modules/aix/server/api/aix.wiretypes.openrouter.ts`: `OrtMaxToolCalls_schema, OrtWebFetchEngine, OrtWebFetchTool_schema, OrtWebSearchEngine, OrtWebSearchMode, OrtWebSearchTool_schema`. Per-model parameters `llmVndOrtWebSearch`, `llmVndOrtWebFetch` (engine switches, undefined = off) and `llmVndOrtWebToolsAdvanced` (JSON; codec `ortWebToolsAdvancedParse` 38-46, `ortWebToolsAdvancedMerge` 49-61). `_SEARCH_ENGINE_INFO` 104+ ('auto': 'Native where available, else Exa' 105). UI `src/modules/llms/models-modal/OpenRouterWebToolsConfig.tsx` (exists, not read).

Excerpt 6 — `openrouter.webtools.ts:83-93` (legacy `web` plugin for endpoints without tool support):
```ts
  if (!search && !fetch) return {};

  if (!llmInterfaces.includes(LLM_IF_OAI_Fn))
    return search ? { vndOrtWebSearch: { via: 'plugin' } } : {};

  const advanced = ortWebToolsAdvancedParse(advancedJson);
  return {
    ...(search && { vndOrtWebSearch: { engine: search, ...advanced?.search } }),
    ...(fetch && { vndOrtWebFetch: { engine: fetch, ...advanced?.fetch } }),
    ...(advanced?.maxToolCalls !== undefined && { vndOrtMaxToolCalls: advanced.maxToolCalls }),
  };
```

### e.4 Search / browse / YouTube / Google Drive (app features, not model tools in the chat path)
- Google search router `src/modules/google/search.router.ts:19 googleSearchRouter`; used by the ReAct `search` action (`src/modules/aifn/react/react.ts:187-195`).
- Browse: `src/modules/browse/browse.router.ts:4` imports `puppeteer-core`; `:29 pageTransformSchema = z.enum(['html','text','markdown'])`; `:78 browseRouter`; `:162 browser = await puppeteer.connect({`; `:285-288` `result.content.markdown = documentToMarkdown(createDocument(cleanedHtml))` (from `./browse.markdown`, line 13); client `src/modules/browse/browse.client.ts:15 callBrowseFetchPageOrThrow`; `src/modules/browse/store-module-browsing.tsx:8 BrowsePageTransform = 'html' | 'text' | 'markdown'`; settings copy `src/modules/browse/BrowseSettings.tsx:57` ('Converts to text' / 'Converts to markdown' / 'Preserves HTML (heavy)'); `src/modules/browse/browse.endpoint.ts:1` (`ConnectionTransport` from puppeteer-core). Router procedure names, timeouts and worker pool not read [UNVERIFIED]. [DOC] `docs/config-feature-browse.md:21` lists "BrightData Scraping Browser | Yes | Proprietary | Cloud" as a provider option.
- YouTube: `src/modules/youtube/youtube.server.ts:36 downloadYouTubeVideoData(videoId, fetchTextFn)`; `src/modules/youtube/youtube.router.ts:18 youtubeRouter`. INFERENCE: used by the attachment pipeline (`src/common/attachment-drafts/attachment.pipeline.ts`), not by the model.
- Google Drive: there is no `src/modules/gdrive` directory; the picker is `src/common/attachment-drafts/attachment-sources/ButtonAttachGoogleDrive.tsx` + `useGoogleDrivePicker.tsx` (existence only, not read).

### e.5 How results are shown (FACT, mechanisms in a.5 / a.7)
- Tool call + response parts render as collapsible blocks labelled Hosted / Server / Client (`BlockPartToolInvocation.utils.ts:59-71`); web citations arrive as `urlc` and become `DVoidWebCitation` annotations; hosted files become `DMessageHostedResourcePart` chips (Anthropic chip reads `apiQuery.llmAnthropic.fileApiGetMetadata` / `fileApiDownload`, `BlockPartHostedResource.tsx:97, 103`); operation chips `mot` 'search-web' | 'gen-image' | 'code-exec' (`chat.fragments.ts:344-354`); usage counters `nWebSearch` / `nWebFetch` / `nCodeExec` (`aix.wiretypes.ts:848-850`); an absent resource degrades to text `[video omitted: <url>]` (`chat.fragments.ts:556-558`).
- Retention policy UI `src/apps/settings-modal/BlockTypePoliciesTable.tsx:51-55` (Anthropic generated files: Link / Embed / Embed & Delete / Discard), `:61-63` (Gemini redirect links: As-Is / Resolve). Skills UI `src/modules/llms/models-modal/AnthropicSkillsConfig.tsx` (exists, not read). `docs/config-openrouter.md`: a grep for plugin / engine names returned nothing, so no [DOC] claim is made from it.

---

## (f) Safety: `history.apply.ai-block-policies.ts` and `history.apply.system-instruction.ts`
- FACT: neither file does content moderation. (1) is a per-block-type token/retention budget over the history; (2) is a deterministic setter of the chat's system message.
- `src/common/stores/chat/apply/history.apply.ai-block-policies.ts` (233 lines, fully read): `DBlockPolicyPhase = 'send' | 'store'` 9. Scope doc 11-19: 'send' shapes ALL messages of the request; 'store' prunes ASSISTANT content only ("User-attached fragments are user data; silently deleting them from history would be data loss"); `aiContentPolicyExclude` = message IDs passed through and not counted; "System instructions: never policy-managed (authored content)".
- Block types: `getAIContentBlockTypeForFragment` 32-43 → `'aix.images'` (33-34), `'aix.thinking'` (36-37), `'aix.tools'` for `tool_invocation` or `tool_response` parts (39-40). FACT: tool calls and tool results are a budgetable block type, like images and reasoning.
- `applyAIBlockPoliciesToMessages(messages, phase, options)` 79-124: `assistantOnly = phase === 'store'` 89; `getMappedAIContentPolicies(phase, …)` 91-92; reverse iteration so a block budget spends on the newest fragments first 98-99; non-assistant messages pass in store phase 102-106; excluded IDs pass 108-112; `_applyDecisionsToFragments` 114; `dropEmptyMessages` 117-120; reversed back 123.
- Decisions (`BlockDecision` 24-29: `'all' | 'none' | 'block-budget'{remaining} | 'msg-cutoff'{cutoffMsgIdx} | 'msg-set'{allowedMsgIdxs}`), `_decisionForBlockId` 129-188: `'all'` 137; `'none'` / `'discard'` 138; regex `/^(?:send|store)-last-(blocks|msgs|msgs-with):(\d+)$/` 141; unknown shape → fail open `'all'` 142; `N <= 0` → `'none'` 146; `'blocks'` 149-150; `'msgs'` 152-168; `'msgs-with'` 170-186. `__shouldKeepFragment` 216-233 (budget decremented 224-227).
- `applyAIBlockStripToFragments(fragments, {dropBlockTypes, dropReasoningContinuity})` 52-69: single pass used at context boundaries (Beam gather, re-beam transfer-back, multi-fusion accept) where "the originating model's reasoning context is no longer coherent" (doc 46-51).
- UI: `src/apps/settings-modal/BlockTypePoliciesTable.tsx` `_sendOptions` 30-35 ('all', 'send-last-msgs-with:5/3/1', 'none'), `_storeOptions` 38-43 ('all', 'store-last-msgs-with:5/3/1', 'discard'); `useAIContentPolicy('aix.images')` 190, `setBlockPolicy('aix.images', {show | send | store})` 196-198; `'aix.thinking'` 206.
- Call sites: send phase inside the request build (Excerpt 1, `aix.client.ts:363-364`); store phase after each reply (`ConversationHandler.historyApplyAIContentStorePolicies` 228-230, called at `chat-persona.ts:129`).

Excerpt 7 — `src/common/stores/chat/apply/history.apply.ai-block-policies.ts:137-146`:
```ts
  if (policyValue === 'all') return { kind: 'all' };
  if (policyValue === 'none' || policyValue === 'discard') return { kind: 'none' };

  // parse policy value; accepts: (send|store)-last-(blocks|msgs|msgs-with):N
  const match = /^(?:send|store)-last-(blocks|msgs|msgs-with):(\d+)$/.exec(policyValue);
  if (!match) return { kind: 'all' }; // unknown shape - fail open

  const policyMode = match[1] as 'blocks' | 'msgs' | 'msgs-with';
  const policyN = parseInt(match[2], 10);
  if (policyN <= 0) return { kind: 'none' }; // 0 == drop everything
```

- `src/common/stores/chat/apply/history.apply.system-instruction.ts` (82 lines, fully read) `historyApply_systemInstruction(inputHistory, instruction, options)` 30-82: "history in, history out. It stores nothing, the caller does" (1-2); the system message is message 0 or there is none 47; a user-edited one (`updated` set) is left alone 48-49; text fragments are mixed with the chat's clock `promptMixer.chat.mixInstruction(fragment.part.text, chatMessages)` 57 and keep the id of the text they replace 59; attachments go through `options.mapAttachment` 61; an empty instruction removes the system message 67-69; `stamp` 73; `freeze` → `updated = Date.now()` 74-75; deep-equal → `modified: false` 78-79; otherwise `[systemMessage, ...chatMessages]` 81. Caller: `ConversationHandler.historyWithPersonaInstruction` 233-241 (`freeze: purposeId === 'Custom'`).

---

## (g) `AppChat.tsx` toolbar / actile / panel actions
- `src/apps/chat/AppChat.tsx:369-389` delete: `chat-delete-confirmation` overlay 371-377, `useChatStore.getState().deleteConversations` 380, `gcChatImageAssets` 388. Intent effect 395-405; `handleOpenChatLlmOptions` 410-414; `handleMoveFocus` 416-453 (walks `[role=chat-message]` / `[role=beam-card]`).
- `useGlobalShortcuts('AppChat', …)` 455-471: Ctrl+Shift+O model options 458; Ctrl+Shift+N new chat 460; Ctrl+Shift+D delete 461; Ctrl+[ / Ctrl+] history back / forward 462-463; Ctrl+Up / Ctrl+Down change active message 465-466 (Ctrl+Shift+Up / Down whole list 467-468); Ctrl+Shift+S live SVG mode 470. Comment 456: "focused conversation: content-gated entries are in ChatShortcuts" (`src/apps/chat/components/ChatShortcuts.tsx`, not read).
- `ChatShortcutsMemo` 477-486 (reset, save, import, beam last, regenerate last); `OptimaToolbarIn` + `ChatToolbarMemo` 489-496; `OptimaDrawerIn` + `ChatDrawerMemo` 497-511 (activate, branch, new, delete, export dialog, import dialog); `OptimaPanelIn` + `ChatPanelMemo` 512-524 (`onConversationClear` 519, `onConversationFlatten` 520); `LiveSvgAnimator` 526-527; `PanelGroup id='app-chat-panels'` 529-558 with `ChatPaneMemo` props 536-555 (`onConversationExecuteHistory` 551, `onTextDiagram` 553, `onTextImagine` 554); `ComposerDock` + `ComposerMemo` 562-580 (`onAction={handleComposerAction}` 571, `onConversationBeamEdit` 572, `setIsMulticast` 575); lazies `DiagramsModalLazy` 583-590, `FlattenerModalLazy` 593-601 (`onConversationBranch={handleConversationBranchAndFocus}` 597), `TradeModalLazy` 604-612.
- Earlier handlers (140-369): `handleFocusedConversationRegenerateHead` 219-235 (Ctrl+Shift+Z), `handleMessageBeamLastInFocusedPane` 237-254 (Ctrl+Shift+B), `handleTextDiagram` 256, `handleImagineFromText` 258-273, new chat 277-302, import / export / save 304-331, branch 334-351, flatten 353, reset 355-366.
- FACT: `ChatToolbar`, `ChatDrawer`, `ChatPanel` were not read; the execute-mode selector, Beam, Call and Imagine buttons are in the Composer (`src/apps/chat/components/composer/Composer.tsx:474-518`, keydown 574-609).

---

## (h) Agentic loops
- Loop 1 — server-side continuation for hosted tools: `src/modules/aix/server/dispatch/chatGenerate/chatGenerate.continuation.ts` (252 lines, fully read). `MAX_CONTINUATION_TURNS = 100` 12 ("this is the outer loop count, on top of the default inner loop count of each operation (i.e. 10 for Anthropic, for a total of 100 steps)"); `class DispatchContinuationSignal extends Error` 25-37 with `continuation {reason, notice?: {kind:'vnd.ant.pause_turn', text, detail?}, mutateBody(body)}`; "Stage 1 (current): body mutation - Anthropic pause_turn. Future stages: replaceDispatch (OpenAI background/resumable), waitStrategy, etc." 22-23; `executeChatGenerateWithContinuation(dispatchCreatorFn, abortSignal, _d)` 141-251.
- Layering (doc 122-140): continuation → operation retry (`chatGenerate.operation-retry.ts:51 executeChatGenerateWithOperationRetry`, `:24 class OperationRetrySignal`, `:14 AIX_DISABLE_OPERATION_RETRY = false`) → single dispatch (`companions` hooks: Anthropic file inline, OpenAI sandbox keep-alive) → `fetchWithAbortableConnectionRetry`. Comment 129-132: "Structurally similar to a client-side tool loop: when the model doesn't finish (pause_turn instead of end_turn), accumulated content is sent back and the model continues."
- Per turn (FACT): metrics are summed across turns (`_ADDITIVE_METRICS` 42, `_sumContinuationMetrics` 45-57, comment 149-152 explains the re-read cached tokens); repeated 'thinking-dropped' notices on a continuation are suppressed or upgraded to a warning (176-193, issue #1304); a divider `vnt flow-cont` is yielded (239-243) then `{ cg: 'aix-info', ait: 'flow-cont', text: 'Continuing (n/N)...' }` (246), which makes the client snapshot state (`ContentReassembler.ts:532-546`); limit → `'continuation-limit'` 211-215; other errors → `_wrapperFailure` 202-209; `withChatGenerateCompletionStats` 93-106 is an optional stats tap.

Excerpt 8 — `chatGenerate.continuation.ts:223-231` (each turn's creator wraps the previous one and applies its body mutation):
```ts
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

- Trigger: Anthropic parser throws on `stop_reason === 'pause_turn'` (`src/modules/aix/server/dispatch/chatGenerate/parsers/anthropic.parser.ts:477-480`, non-stream 684-685); `_createAnthropicPauseTurnContinuation` 1303-1352 (string `input` → parsed JSON 1320-1329; extends the trailing assistant message or appends 1331-1342; reuses `container` 1348).
- Call sites: `src/modules/aix/server/api/aix.router.ts:52`, `:76` (`yield* executeChatGenerateWithContinuation(dispatchCreator, ctx.reqSignal, _d)`); Direct Connection runs the same code on the client: `src/modules/aix/client/aix.client.direct-chatGenerate.ts:19` ("Client-side chat generation - uses server's executeChatGenerateWithContinuation directly"), `:40`, `:44` (reattach), `:59`.
- Loop 2 — client-side text-protocol ReAct (`src/modules/aifn/react/react.ts:90-110`): up to `maxTurns = 5`; `step` 147-172 sends the running `S.messages`, regex-parses `Action: <tool>: <input>` (64), runs one of `knownActions` 215-220 (wikipedia, search, browse; `calculate` disabled 210-213) and appends `Observation: …` as the next prompt (163) until no action is parsed (170). Tools are hard-coded; results only go to an ephemeral log message (`src/apps/chat/editors/react-tangent.ts:34-47`), never stored as tool fragments.

Excerpt 9 — `src/modules/aifn/react/react.ts:97-101`:
```ts
while (i < maxTurns && S.result === undefined) {
  i++;
  appendLog(`\n## Turn ${i}`);
  await this.step(S, llmId, appendLog);
  showState(S);
}
```

- FACT: there is no client function-call loop that feeds a tool result back to the model (`_llToL2Simple` throws on `tool_invocation`, `aix.client.ts:644-645`).
- INFERENCE: v2.2.0 has exactly two loops — a transparent per-vendor continuation on the server (Anthropic today, designed to grow) and a legacy toy ReAct loop. Multi-step work otherwise happens entirely inside the vendor's hosted tools.

---

## Evolution notes (git log evidence)
- Tags: `28291d7a8` 2026-12-24 HEAD "Beam: test what a queued merge takes. #1335"; `b8cd3305e` 2026-12-22 tag v2.2.0 "Porcupine"; `9d0615ffb` 2026-12-14 v2.1.4; `0fb2a4fc4` 2026-10-27 v2.1.3; `5a5d1b997` 2026-10-25 v2.1.2; `a2e1fd162` 2026-08-27 v2.1.1.
- `src/modules/aifn` born 2023-05-18 ("Relocate some files" `2f736d097`, "Move Content reducer" `b58eecdbe`): the recursive summarizer is among the oldest code and is now dead.
- Actile born 2023-12-29 "Action Tiles framework - for commands and attachments" `76778c5ab`.
- AIX client function-call helper 2024-07-25 "AIX: Client function call tool definition helpers" `4b7cb28d3`; "Agi Code Fixup Framework" `e7bd6f674` 2024-09-25; ContentReassembler 2024-08-21 "AIX: large Client API improvement. Add DMessageGenerator (Aix)" `2958b2a96`.
- `auto-chat-follow-ups` first touched by "Remove FuncLLM." `ad703f948` 2024-10-01 — INFERENCE (from the subject only): an older in-chat function-calling mechanism ("FuncLLM") was removed then.
- Flatten: "AIX: port FlattenerModal (useStreamChatText)" `4c259eb9e` 2024-12-10; "AiFn: disabled summarize" `de6b6012b` 2025-02-12; "Compact: rename from compress/minify" `12c6b6f59` 2025-06-13.
- Continuation: "AIX: CG Exeuctor: Continuation framework for Anthropic. #1010, #1005" `5f71cbed4` 2026-03-23 (+ "Continuation ephemeral notice" `19263f849`); refined by `3ea94d2da` 2026-10-31 (dispatch companions), `751b13cc7` 2026-11-24 (#1304), `c433b190f` 2026-11-25, `859df76d0` 2026-11-26.
- Tool-choice policy: "AIX: deprecate forced-named tool_choice (keep auto/any)" `135e6c85c` 2026-07-17; "AIX: tool_choice: Mistral, thinking Kimi and Meta AI forced calls go out as auto with the steering hint" `8ae6f6198` 2026-11-09; "AIX: titles and image prompts declare an 8K output budget" `a7042d253` 2026-11-10 (matches `_SHORT_RESPONSE_MAX_TOKENS = 8192`, `aix.client.ts:468`).
- aifn lately: "Image Captioning with a dedicated (configurable) model. Fixes #862" `ffd76dc58` 2025-11-05; "Rendering: Align diagram controls, repair, and PNG export" `eb7a723fe` 2026-10-15; "Attachments: A failed image caption is reported as an error…" `807cf12a1` 2026-10-25; "AIFN: ReAct: return a no-results observation for empty Wikipedia searches" `7a455905f` 2026-11-11; PromptMixer moves `e85c05ed7`, `0f73bf8d5`, `70ad6e8c3`, `475710aab` 2026-11-10/12; "Chat: the aix.issue part…" `0350cb14c` 2026-11-25; "AIFn: auto-title: after a key, credit or region refusal, title with the chat's model" `71cc39b8f` 2026-12-16.
- ContentReassembler's recent churn is hosted-tool / reasoning work: `e426d52a2` 2026-12-04, `178a46f51` 2026-12-05, `22c30b3e1` 2026-12-08, `15a14076f` and `363ca3171` 2026-12-09, `1e5f419c5` 2026-12-11.
- CAVEAT [UNVERIFIED]: `git log -S'<symbol>'` (pickaxe) returned no commits even for the control symbol `aixFunctionCallTool`, which certainly exists — the method is unreliable in this clone (cause not investigated). The dates of the pre-AIX `execTool`-era framework cannot be given from git here; only its absence from the tree is FACT.

## Open questions / unverified
1. How the server adapters turn `tool_invocation` / `tool_response` parts into vendor payloads (Anthropic `tool_use` / `tool_result` ordering, Gemini `functionResponse`, OpenAI Responses items) — not read; wire-side pairing presumably happens there.
2. Exact upstream payload shape for the OpenRouter plugin vs server tools (`openai.chatCompletions.ts:306-339`) and where `vndPerplexityDateFilter` is applied.
3. Not read (existence only): capability probes (`src/apps/llm-capabilities/probes/*`), `ExecuteModeMenu.tsx`, `ChatShortcuts.tsx`, `ChatToolbar` / `ChatDrawer` / `ChatPanel`, `OpenRouterWebToolsConfig.tsx`, `AnthropicSkillsConfig.tsx`, `chat.message.outcome.ts`, `attachment.pipeline.ts`, `attachment.cloud.ts`.
4. Browse router procedure names, timeouts and worker pool; YouTube transcription path (assumed to be attachment-time).
5. The "…more" collapse of long messages mentioned in the brief was not found anywhere in `src/`.
6. "Follow-up Questions" in `autoChatFollowUps` is a TODO no-op (166-168) although the store flag `autoSuggestQuestions` exists (`store-app-chat.ts:116-126`).
7. Server-side timeouts (connect, inactivity) — not read.
8. `kb/modules/AIX-anthropic-code-execution.md` and `docs/config-openrouter.md` were not read beyond one grep; no [DOC] claims are made from them.
9. Pickaxe dating unreliable (see caveat above).
