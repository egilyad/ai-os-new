# big-AGI: attachments / documents / context management / token accounting / prompt & persona / local persistence

Repo: `/home/z/my-project/repos/big-AGI` @ `28291d7a8bca7df58bfb24a32fa5d47ccf1ddcdc` (v2.2.0 "Porcupine" + 7 commits, 2026-12-24). Read-only research; all paths relative to repo root; line numbers verified by Read or `grep -n`.
Tags: **FACT** = seen in code; **INFERENCE** = my reading of the code; **[DOC]** = only in docs; **[UNVERIFIED]** = could not confirm.

## Headline findings (surprises)

1. **There is no automatic context-window management.** No truncation, no summarization, no oldest-first pruning by tokens, no send-blocking on overflow. The whole (policy-filtered) history is sent; overflow surfaces as a vendor error. The only history-size levers are (a) *AI content block policies* (per-block-type recency budgets, default `all`), (b) user-triggered *Compact* ("Flatten"), (c) user-triggered *Cleaner* (delete-before), (d) manual branching/truncation. Evidence in (c3).
2. **"LLM enrichment" of attachments is not an LLM call** — it is a compatibility + token estimate; the only LLM step is the opt-in `image-caption` converter (a).
3. **No persona store in this build**: `PersonaModel` / `store-personas` / `createPersonaStore` do not exist; the "persona" of a chat is `DConversation.systemPurposeId` + a per-conversation *system message* rebuilt from `SystemPurposes[id].systemMessage` at every send (d). No global "custom instructions" field exists either (`grep customInstructions src` → 0 matches).
4. **Doc parts are sent as a fenced code block keyed by `ref`**; title/caption/version/meta never reach the model (b).
5. **"LiveFile patch" is a whole-file overwrite** (`applyPatch` returns the patch unchanged) and a disk change never auto-writes into a stored message (b).
6. Attachment drafts are **in-memory only**; only image bytes are persisted (base64 strings) in Dexie DB `Big-AGI` / table `largeAssets` (a, e).
7. A system-instruction clock (`{{Today}}`, `{{LocaleNow}}`) is held byte-stable across a chat's activity and rolls only after >1 h idle, to protect vendor prompt caches (d).

---

## (a) Attachment pipeline — `src/common/attachment-drafts/`

### State machine (FACT) — `attachment.pipeline.ts`
- `attachmentCreate(source): AttachmentDraft` (`:47`) returns `{ id: agiUuid('attachment-draft'), source, label: 'Loading...', ref: '', inputLoading: false, inputError: null, input: undefined, converters: [], outputsConverting: false, outputsConversionProgress: null, outputFragments: [] }` (`:48-61`).
- Stage 1 `attachmentLoadInputAsync(source, edit)` (`:70`): sets `inputLoading: true` (`:71`), switches on `source.media`:
  - `'url'` (`:77`): YouTube ID via `extractYoutubeVideoIDFromURL` (`:81`) → `youTubeGetVideoData` (`:83`) → input mime `INT_MIME_VND_AGI_YOUTUBE` (`:87-101`); else `callBrowseFetchPageOrThrow(source.url, ['text','markdown','html'], { width: 512, height: 512, quality: 98 }, true)` (`:109-111`) → `{ mimeType: INT_MIME_VND_AGI_WEBPAGE, data: { pageText, pageMarkdown, pageCleanedHtml, pageTitle }, urlImage }` (`:115-131`); else the URL's bytes as a Blob (`:134-145`).
  - `'file'` (`:158`): `fileExtension = source.refPath.split('.').pop()?.toLowerCase()` (`:163`); missing mime → `guessMimeTypeFromFilename(source.refPath)` (`:166`) → `'text/plain'` fallback (`:171`); else `heuristicMimeTypeFixup(fileMime, fileExtension)` (`:175`); input `{ mimeType, data: source.fileWithHandle, dataSize }` (`:184-190`) — the `File` itself, not read yet.
  - `'text'` (`:199`): rich text → `{ mimeType: 'text/plain', data: textPlain, altMimeType: 'text/html', altData: textHtml }` (`:206-217`).
  - `'cloud'` (`:232`): `attachmentCloudGoogleWorkspaceExportMIME` (`:239`) → `attachmentCloudFetchFile(provider, fileId, accessToken, exportMime)` (`:240`) → Blob input (`:245-251`).
  - `'ego'` (`:260`): chat-fragments input (`:264-268`).
- Stage 2 `attachmentDefineConverters(source, input, options, edit)` (`:288`), `switch (true)` over the input mime (converter ids, FACT): text → `'rich-text-table'`, `'text'` (named `'Text (Live)'` when `attachmentSourceSupportsLiveFile(source)`), `'text-markdown'`, `'text-cleaner'`, `'rich-text'`, `'rich-text-markdown'`, `'rich-text-cleaner'` (`:299-324`); image → `'image-resized-high'`, `'image-resized-low'`, `'image-original'`, `'image-to-default'`, `'image-caption'` (disabled if `!getDomainModelConfiguration('imageCaption')`), `'unhandled'`, `'image-ocr'` (checkbox) (`:329-339`); PDF → `'pdf-auto'`, `'pdf-text'`, `'pdf-images-ocr'`, `'pdf-images'`, `'pdf-text-and-images'` (`:343-348`); DOCX → `'docx-to-html'` (`:352`); XLSX → `'xlsx-to-text'` (`:357`); web page → `'url-page-text'`, `'url-page-markdown'`, `'url-page-html'`, `'url-page-null'`, `'url-page-image'` (`:362-374`); YouTube → `'youtube-transcript'`, `'youtube-transcript-simple'`, `'url-page-image'` (`:379-383`); ego → `'ego-fragments-inlined'` (`:387`); default → `'unhandled'` + `'text'` "As Text" (`:393-394`).
- Stage 3 `attachmentPerformConversion(attachment, edit, replaceOutputFragments)` (`:558`): loops only `converter.isActive` (`:582-583`), user label overrides title/ref (`:589-592`), builds fragments, then `replaceOutputFragments(attachment.id, newFragments)` (`:1095`).
- Constants (`:27-35`): `PDF_IMAGE_PAGE_SCALE = 1.5`, `PDF_IMAGE_QUALITY = 0.5`, `ENABLE_TEXT_AND_IMAGES = false` (so `pdf-auto` never adds images to text by default), `DOCPART_DEFAULT_VERSION = 1`, `IMAGE_LOW_TEXT_THRESHOLD = 80`, `PDF_LOW_TEXT_THRESHOLD = 160`, `PDF_FALLBACK_MAX_IMAGES = 32`.
- Headless path `convertFilesToDAttachmentFragments(origin, files, options)` (`:1156`): Create → Load → Define → Convert, returns fragments of successful drafts only.

### MIME / extension detection (FACT) — `attachment.mimetypes.ts`
- `GuessedMimeLookupTable` with `{ ext, dt }` and `GuessedMimeContents` ∈ plain|markdown|html|code|doc-pdf|doc-msw|doc-msxl|doc-msppt|image|audio|video|other (`:5-12`, `:14-105`); `reverseLookupMimeType` (`:141`); `guessMimeTypeFromFilename(filename)` (`:150`); `guessInputContentTypeFromMime` (`:164`); `heuristicMimeTypeFixup` (`:168`).
- Stage-2 predicates: `mimeTypeIsPlainText` (`:181`, plain|markdown|html|code), `mimeTypeIsSupportedImage` (`:227`, png/jpeg/webp/gif only), `mimeTypeIsPDF` (`:235`), `mimeTypeIsDocX` (`:240`, also matches legacy `.doc`), `mimeTypeIsXlsx` (`:245`).

### Text extraction (FACT)
- PDF: `pdfToText` then, when `avgCharsPerPage < PDF_LOW_TEXT_THRESHOLD`, `pdfToImageDataURLs` + `ocrPdfPagesWithProgress` up to `PDF_FALLBACK_MAX_IMAGES` pages, recording `outputsHeuristic = { isAuto: true, actualConverterId, explain }` (`attachment.pipeline.ts:765-843`).
- DOCX: `convertDocxToHTML` (mammoth, images throw) → doc part `DVMimeType.VndAgiCode` `text/html` (`attachment.pipeline.ts:951-960`; `file-converters/DocxToMarkdown.ts:4-22`).
- XLSX: `convertXlsxToText` → `{ text, sheetCount }`, CSV per sheet via `xlsx.utils.sheet_to_csv(sheet, { blankrows: false })`, joined as `Worksheet: ${name}\n${csv}` (`file-converters/XlsxToText.ts:5-25`); SheetJS 0.20.3 "mini" lazily loaded with SRI + 30 s timeout (`file-converters/XlsxLoader.ts:3-5`, `:27-71`).
- HTML/Markdown: `convertHtmlToMarkdown` = `DOMParser` + `cleanDocumentForMarkdown` (drops script/style/nav/aside/ads, hidden nodes, `utm_|fbclid|gclid|msclkid` params, comments) + `documentToMarkdown` (`file-converters/HtmlToMarkdown.ts:8-13`, `:24-91`).
- Images: OCR via `ocrImageWithProgress` (`attachment.pipeline.ts:723-727`).

### "LLM enrichment" (FACT: not an LLM call)
- `IAttachmentEnrichment { isCompatible, supportsTextInline, estimateTokens, estimateTotalTokens, hasImages }` and `AttachmentEnrichmentSummary { allCompatible, anyImages, anyInlinable, totalTokensApprox }` (`llm-enrichment/attachment.enrichment.ts:10-36`).
- `LLMAttachmentEnrichment.estimateTokens = (draft) => estimateTokensForFragments(this.llm, 'user', draft.outputFragments, true, ...)` (`llm-enrichment/useAttachmentDraftsEnrichment.ts:45-48`).
- The one real LLM step: converter `'image-caption'` → `imageCaptionFromImageOrThrow` with `IMAGE_CAPTIONING_SYSTEM_PROMPT` ("expert at describing images in comprehensive detail…") via `aixChatGenerateContent_DMessage_orThrow` (`src/modules/aifn/image-caption/imageCaptionFromImage.ts:13-23`, `:30`, `:47-73`).

### Image processing (FACT) — `src/common/util/imageUtils.ts`, `attachment.dblobs.ts`
- `PLATFORM_IMAGE_MIMETYPE = !Is.Browser.Safari ? 'image/webp' : 'image/jpeg'` (`imageUtils.ts:13`); `LLMImageResizeMode = 'openai-low-res' | 'openai-high-res' | 'google' | 'anthropic' | 'thumbnail-128' | 'thumbnail-256'` (`:32`); `IMAGE_DIMENSIONS` (OpenAI low 512, high 2048/min 768; Google 3072; Anthropic 1568) (`:19-27`); `imageBlobTransform` = resize → type convert → dimensions (`:132-203`); multi-pass downscale in `imageBlobResizeIfNeeded` (`:319-416`).
- `imageDataToImageAttachmentFragmentViaDBlob(inputMime, inputData, source, title, caption, convertToMimeType, resizeMode, scopeId = 'attachment-drafts')` (`attachment.dblobs.ts:14-23`) → `addDBImageAsset` (`:53-77`) → `createZyncAssetReferenceAttachmentFragment(..., { pt: 'image_ref', dataRef: createDMessageDataRefDBlob(...) })` (`:88-100`).
- **No explicit EXIF/metadata strip exists** (`grep -rniE "exif|strip.*metadata|remove.*metadata" src` → no matches). INFERENCE: canvas re-encode in `imageBlobTransform` drops EXIF as a side effect; `'image-original'` passes the Blob through unchanged (metadata kept).
- **No content-policy/moderation check on attachments** (grep `content.?policy|moderation|nsfw` hits only tests and `aiContentPolicyExclude`).

### Input policy — `llm-enrichment/useLLMImageInputPolicy.tsx` (FACT)
- `useLLMImageInputPolicy(chatLLM, attachmentDrafts)` (`:16`); `chatLLMSupportsImages = !!chatLLM?.interfaces?.includes(LLM_IF_OAI_Vision)` (`:22`); `confirmUnsupportedLLMAttachments` shows a `ConfirmationModal` ("Some attached files may not be fully compatible with the current AI model…") unless `attEnrichSummary.allCompatible` (`:28-41`); returns `{ chatLLMSupportsImages, attEnrichment, attEnrichSummary, confirmUnsupportedLLMAttachments }` (`:43-48`).

### Sources (FACT)
- `AttachmentDraftSource` union by `media`: `'url' | 'file' | 'text' | 'cloud' | 'ego'` (`attachment.types.ts:62-100`); file origins include `'camera' | 'screencapture' | 'live-feed-camera' | 'live-feed-screen' | 'file-open' | 'clipboard-read' | 'drop' | 'paste'` (`:102-109`); URL origins `'input-link' | 'clipboard-read'` + DTO (`:111`); cloud origins `` `picker-${provider}` `` (`:113`).
- Handlers (`attachment-sources/useAttachmentSourceHandlers.ts`): `useAttachHandler_CameraOpen` (`:27`), `useAttachHandler_Files` (`:57`), `useAttachHandler_PasteIntercept` (`:77`), `useAttachHandler_ScreenCapture` (`:96`), `useAttachHandler_UrlWebLinks` (`:108`).
- `useAttachmentDrafts(...)` (`useAttachmentDrafts.tsx:46`): `attachAppendFile` (`:63`), `attachAppendUrl` (`:85`, **YouTube URLs declined** `:95-99`), `attachAppendDataTransfer` (`:115`, Office-paste heuristic `:118-122`, enhancer intercept before URL `:221-228`), `attachAppendClipboardItems` (`:263`), `attachAppendCloudFile` (`:369`), `attachAppendEgoFragments` (`:389`).
- Google Drive: `GOOGLE_DRIVE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_DRIVE_CLIENT_ID || ''`, `MAX_FILE_SIZE_MB = 10`, `MAX_PICKER_FILES = 8` (`useGoogleDrivePicker.tsx:17-19`); token kept in memory only (`:46-51`). Cloud fetch is **a download into a Blob**, not a URL reference: `_fetchGoogleDriveFile` uses `https://www.googleapis.com/drive/v3/files/${id}/export?mimeType=…` / `?alt=media` (`attachment.cloud.ts:104-111`); only `'gdrive'` is implemented, `'onedrive'`/`'dropbox'` throw `NOT_IMPLEMENTED` (`:79-84`).
- Web URLs: `MAX_URLS = 5` (`useWebAttachmentModal.tsx:20`).
- "New doc": `ButtonAttachNewDoc.tsx` is only a 'Create new document' button (`:26-27`, `:41`); [UNVERIFIED] the doc-creation handler itself (outside attachment-drafts, not read).
- Enhancers: `AttachmentInputEnhancer` (`isEnabled(llm)`, `interceptText?`, `ownsPart`, `PendingChip`, …) (`attachment.enhancers.ts:19-48`); "an enhancer that intercepts text BYPASSES the attachment pipeline" (`:11-18`); first enabled enhancer wins, single-line text only (`:70-79`).

### Draft persistence (FACT)
- Store: `createAttachmentDraftsVanillaStore()` = zustand **vanilla** store + `createAttachmentDraftsStoreSlice` (`store-attachment-drafts_vanilla.ts:6-11`), living in the per-chat overlay store `PerChatOverlayStore = AttachmentsDraftsStore & ComposerOverlayStore & EphemeralsOverlayStore & VariformOverlayStore` (`src/common/chat-overlay/store-perchat_vanilla.ts:18`, `:24-35`, `useChatAttachmentsStore` `:43-44`). **No `persist` middleware → drafts are lost on reload.**
- `createAttachmentDraft` flow: `attachmentCreate` → `attachmentLoadInputAsync` → `attachmentDefineConverters` → pick active/first non-disabled → `toggleAttachmentDraftConverterAndConvert` (`store-attachment-drafts_slice.ts:67-101`); `takeAllFragments(newContextId, newScopeId)` transfers DBlob ownership (`:223-236`), used by the composer as `attachmentsTakeAllFragments('global', 'app-chat')` (`src/apps/chat/components/composer/Composer.tsx:347`).
- Binary assets: Dexie DB **`Big-AGI`**, `version(1)`, single table **`largeAssets`** (`src/modules/dblobs/dblobs.db.ts:21-29`); `DBlobDBContextId = 'global'`, `DBlobDBScopeId = 'app-chat' | 'app-draw' | 'attachment-drafts'` (`dblobs.types.ts:14-15`); asset data is a **base64 string** (`dblobs.types.ts:72-79`), thumbnail-256 cache generated on add (`dblobs.images.ts:43-70`).

---

## (b) Document attachment fragments

### Model (FACT) — `src/common/stores/chat/chat.fragments.ts`
- `DMessageAttachmentFragment = _DMessageFragmentWrapper<'attachment', DMessageDocPart | DMessageReferencePart | DMessageImageRefPart | _SentinelPart> & { title; caption; created: number; liveFileId?: LiveFileId }` (`:52-62`).
- `DMessageDocPart = { pt: 'doc', vdt: DMessageDocMimeType, data: DMessageDataInline, ref: string, l1Title: string, version?: number, meta?: DMessageDocMeta }` (`:161`); `DMessageDocMimeType = 'application/vnd.agi.code' | 'application/vnd.agi.ocr' | 'text/plain'` (`:162-173`); `DMessageDocMeta = { codeLanguage?, srcFileName?, srcFileSize?, srcOcrFrom?: 'image' | 'pdf' | 'image-caption' }` (`:174-179`).
- Creator `createDocAttachmentFragment(l1Title, caption, vdt, data, ref, version, meta?, liveFileId?)` (`:571`); `attachmentFragmentDocTitle` (`:606-609`); `attachmentFragmentDocRename` updates `title`, `l1Title`, `ref` together without bumping `version` (`:617-627`).
- **No text splitting/chunking, no `flavor` field, no per-doc "in-reference-to"** (FACT; full file read). `inReferenceTo` is message metadata: `DMessageMetadata.inReferenceTo?: DMetaReferenceItem[]` with `{ mrt: 'dmsg', mText, mRole }` (`chat.message.ts:61-79`), plus composer state `inReferenceTo` / `pendingParts` (`store-perchat-composer_slice.ts:32-40`).
- Order of user-message groups: `DEFAULT_USER_MESSAGE_FRAGMENT_ORDER = ['images', 'documents', 'text']`, `USER_MESSAGE_ATTACHMENTS_MARKER = '{{attachments}}'`; `orderedUserFragments(fragments, placement)` reorders only new user messages and can split the prompt at the marker (`chat.fragment-order.ts:9-12`, `:56-76`).
- UI: mutually exclusive button→pane selection, `SHOW_LIMIT = 49` pagination, DnD reorder (`src/apps/chat/components/message/fragments-attachment-doc/DocumentAttachmentFragments.tsx:82`, `:143-145`, `:154`, `:229-244`); the only collapse/expand is button→pane (comment `:64-67`).

### How parts are sent to the LLM (FACT)
- Client: in `aixCGR_ChatSequence_FromDMessagesOrThrow` the user `doc` part is passed through unchanged — `uMsg.parts.push(uFragment.part)` (`src/modules/aix/client/aix.client.chatGenerateRequest.ts:399-401`); system-message doc parts likewise (`:125-127`); assistant doc parts are "not implemented yet" (`:491-495`).
- Wire schema `AixWire_Parts.DocPart_schema` (`src/modules/aix/server/api/aix.wiretypes.ts:201-229`): `pt`, `vdt`, `ref`, `l1Title?`, `version?`, `data { idt: 'text', text, mimeType? }`, "meta: ignored".
- Server serialization — **all vendors get the same fenced block**:

```ts
// src/modules/aix/server/dispatch/chatGenerate/adapters/adapters.common.ts:92-102
export function approxDocPart_To_String({ ref, data }: AixParts_DocPart): string {
  …
  return '```' + (ref || '') + '\n' + data.text + '\n```\n';
}
```
  Used by `openai.chatCompletions.ts` (`aixDocPart_to_OpenAITextContent` `:1117-1124`), `gemini.generateContent.ts` (`_toApproximateGeminiDocPart` `:658-661`, used `:451`), `anthropic.messageCreate.ts` (`TextBlock(approxDocPart_To_String(part), 'system.doc')` `:105`, `'user.doc'` `:606`).
- Token estimate mirrors the wire format: `estimateTokensForFragments` wraps a doc part with `marshallWrapText(aPart.data.text, aPart.ref, 'markdown-code')` before counting (`src/common/stores/chat/chat.tokens.ts:13-20`, `:56-58`, `:127-131`).

### LiveFile (FACT)
- `LiveFile { id, fsHandle: FileSystemFileHandle, content, name, type, size, lastModified, created, isLoading, isSaving, error }` (`src/common/livefile/liveFile.types.ts:1-24`).
- Store persisted to **localStorage `agi-live-file` v1**, contents never persisted (`store-live-file.ts:42-284`, partialize `:249-259`); `MAX_PER_TEXT_FILE_SIZE = 10 * 1024 * 1024` (`:13`); `isLiveFileSupported()` excludes Android/iOS/Safari (`:302-304`); rehydrate GC drops handles that did not survive serialization (`:262-281`) → **re-pairing is required after a reload**. **No polling/watch/throttle/clock** in this store.
- Pairing: `attachmentSourceSupportsLiveFile` requires a real handle (`attachment.livefile.ts:7-9`); workspace == conversation: `workspaceForConversationIdentity(conversationId)` returns the id (`src/common/stores/workspace/workspace.types.ts:13-15`); workspace store persisted under **`agi-client-workspace`** (`store-client-workspace.ts:129`), with `importAssignmentsFromMessages` (`:105-125`).
- Sync (`livefile-sync/useLiveFileSync.tsx`): auto-reload **only on window focus** (`:320-325`); the user clicks "Replace with file" → `onSetBufferText?.(fileContent)` (`:165-170`) → `handleReplaceDocFragmentText` → `updateFragmentWithEditedText` (version+1, same `fId`, keeps `liveFileId`) → `onFragmentReplace` (`DocAttachmentFragmentPane.tsx:100-109`, `:140-147`; `chat.fragments.ts:1094-1110`) → `ConversationHandler.messageFragmentReplace` (`src/common/chat-overlay/ConversationHandler.ts:153-163`) → `editMessage`. **A disk change never auto-writes into a stored message**; already-sent messages keep their old text until a later send re-reads... they are not re-read at all (the doc text lives in the message).
- Patch flow (AI code block → file): `useLiveFilePatch` offers "Overwrite File" and a **disabled** "Patch File" ('Not yet available') (`src/modules/blocks/enhanced-code/livefile-patch/useLiveFilePatch.tsx:183-208`); `applyPatch(srcContent, patch) { // FIXME: this just overwrites, LOL  return patch; }` and `generatePatch` sets `patchContent = code` (`usePatchingWorkflow.tsx:22-26`, `:68-80`); save via `useLiveFileStore.getState().contentWriteAndReload` (`:103-117`).
- [DOC] `docs/help-feature-livefile.md` claims "Monitor changes in local files" (`:14`, `:98-101`) — in code this is only the window-focus reload.

---

## (c) CONTEXT MANAGEMENT

### (c1) Where the system prompt is assembled (FACT)
- Source of truth: `DConversation.systemPurposeId: SystemPurposeId` (`chat.conversation.ts:27`) + the table `SystemPurposes` (`src/data.ts:22-123`) whose ids are `'Catalyst' | 'Custom' | 'Designer' | 'Developer' | 'DeveloperPreview' | 'Executive' | 'Generic' | 'Scientist' | 'YouTubeTranscriber'` (`src/data.ts:3`), default `'Generic'` (`:5`); `'Custom'`'s text is `'You are an AI assistant.\nCurrent date: {{Today}}'` (`:123`) and is **mutated in place by the selector** (`PersonaSelector.tsx:188`, `:193`) — [INFERENCE] it is not persisted (module constant, not in a store).
- On every send, `_handleExecute` builds the system message: `const _inplaceEditableHistory = [...cHandler.historyWithPersonaInstruction(initialHistory)];` → `ConversationHandler.inlineUpdateAutoPromptCaching(_inplaceEditableHistory);` → `cHandler.historyReplace(_inplaceEditableHistory)` (`src/apps/chat/editors/_handleExecute.ts:34-41`); a missing purpose aborts with "Issue: no Persona selected." (`:64-67`).
- `historyWithPersonaInstruction(history)` reads `SystemPurposes[purposeId].systemMessage` and calls `historyApply_systemInstruction(history, [createTextContentFragment(purposeInstruction)], { freeze: purposeId === 'Custom', stamp: m => { m.purposeId = purposeId } })` (`ConversationHandler.ts:233-241`).
- The one function that owns the rule (`apply/history.apply.system-instruction.ts:30-82`): message 0 is the system message or there is none; a user-edited one (`updated` set) is left alone (`:47-49`); text fragments go through `promptMixer.chat.mixInstruction(fragment.part.text, chatMessages)` (`:57`) and keep the stored `fId` (`:59`); an empty instruction removes it (`:67-69`); when nothing changed, the input history and the stored object are returned with `modified: false` (`:78-79`). So **the prompt is stored inside the conversation as a `DMessage` with `role: 'system'`, and re-rendered on each send.**
- Splitting for the request: `splitSystemMessageFromHistory(chatHistory)` → `{ chatSystemInstruction, chatHistory }` (`chat.conversation.ts:139-148`), used by `runPersonaOnConversationHead` (`src/apps/chat/editors/chat-persona.ts:42`).

### (c2) DMessage[] → LLM history (FACT)
- `aixChatGenerateContent_DMessage_FromConversation(llmId, chatSystemInstruction, chatHistoryWithoutSystemMessages, aixContextName, aixContextRef, clientOptions, onStreamingUpdate)` (`src/modules/aix/client/aix.client.ts:330-458`):
```ts
// aix.client.ts:359-369
const aixChatContentGenerateRequest: AixAPIChatGenerate_Request = {
  systemMessage: await aixCGR_SystemMessage_FromDMessageOrThrow(chatSystemInstruction),
  chatSequence: await aixCGR_ChatSequence_FromDMessagesOrThrow(
    applyAIBlockPoliciesToMessages(chatHistoryWithoutSystemMessages, 'send', {
      dropEmptyMessages: true,
      excludeMessageIds: clientOptions.aiContentPolicyExcludeIds,
    }),
    _assistantImagesFor(findLLMOrThrow(llmId)),
  ),
```
- `aixCGR_SystemMessage_FromDMessageOrThrow` (`aix.client.chatGenerateRequest.ts:77-265`): text/doc parts copied; image refs dereferenced from DBlobs; an automatic "Note: There are N image(s) attached…" index is inserted (`:247-258`); `meta_cache_control` `'anthropic-ephemeral'` added on messages flagged `vnd.ant.cache.auto`/`.user` (`:261-265`).
- `aixCGR_ChatSequence_FromDMessagesOrThrow` (`:288-627`): skips messages flagged `MESSAGE_FLAG_AIX_SKIP` (`:295`); per-user-message `inReferenceTo` becomes a `_clientCreateAixMetaInReferenceToPart` part (`:432-435`); assistant images resized by recency (`assistantImageResizeMode`, `:304-307`); "a turn of errors alone is not sent" (`:620-627`). **No truncation happens in this function.**
- Anthropic auto cache breakpoints: `inlineUpdateAutoPromptCaching` sets `vnd.ant.cache.auto` on the system message and the last two user messages only when the history exceeds ~1000 tokens (`ConversationHandler.ts:52-90`).
- PromptMixer on the system instruction (FACT) — `promptMixer.chat.mixInstruction` renders with `promptMixerClock_chatInstant(messages, Date.now(), PROMPT_MIXER_CHAT_CLOCK)` (`src/modules/promptMixer/promptMixer.ts:45-69`). Variables (`promptMixer.variables.ts:35-106`): `{{Today}}` (`YYYY-MM-DD`), `{{LocaleNow}}` (e.g. `Tue, Nov 10, 2026, 02 PM PST`), `{{PreferTables}}`, `{{RenderMermaid}}`, `{{RenderPlantUML}}`, `{{RenderSVG}}`, `{{RenderHTML}}` (desktop/mobile aware), `{{RenderChartJS}}`; custom fields for `oneShot`; 3+ newlines collapsed to 2 (`promptMixer.ts:39`).
- Clock policy: `PROMPT_MIXER_CHAT_CLOCK: PromptMixerChatClockPolicy = { roll: 'after-idle', idleMs: 3_601_000 }; // an hour, and a second past it` (`promptMixer.clock.ts:22`); `promptMixerClock_chatInstant` (`:41-54`) anchors to the `created` of the first message or the first after an idle gap, else returns the anchor. Rationale: "one changed byte misses every vendor's prompt cache and, on Anthropic, drops the replayed reasoning" (`:4-7`). Example (INFERENCE from the code): chat started 09:00, messages at 09:00, 09:05, 09:40, 10:20, then a send at 10:21 → gap 09:40→10:20 is 40 min < 60 min 1 s, so the anchor stays 09:00 and `{{LocaleNow}}` still shows 09:00; a send after 11:21:01 (≥ idle since the last activity) rolls the date. [UNVERIFIED: the exact minute displayed — the implementation returns an epoch used by `Intl.DateTimeFormat`, not recomputed here.]

### (c3) Context-window overflow — precisely what is implemented (FACT)
- **No automatic truncation / summarization / oldest-first pruning by tokens.** Greps: `contextWindow|contextTokens…` only hit model catalogs and `getLLMContextTokens` (`src/common/stores/llms/llms.types.ts:113-123`, used for display); `cutHistory|historyExecution|trimHistory` → no matches; `historyTruncateTo*` exists only as a user action (regenerate: `src/apps/chat/AppChat.tsx:231` `cHandler.historyTruncateTo(lastMessage.id, -1)`; edit/delete: `ChatMessageList.tsx:239`, `:276`; implementation `store-chats.ts:236-255`).
- `src/modules/aifn/summarize/summerize.ts` (the old `summerizeToFitContextBudget`) is **entirely commented out** (102 lines, `// export async function summerizeToFitContextBudget…` `:29`).
- The send path has no token gate: `_handleSendActionUnguarded` checks conversation validity, busy drafts, attachment compatibility, draw-input — nothing about tokens (`Composer.tsx:318-365`). Overflow is only *displayed*: `TokenProgressbar` turns to the `danger` overflow color when `history + direct + responseMax ≥ limit` (`TokenProgressbar.tsx:35-44`), `tokenCountsMathAndMessage` prefixes `'⚠️ '` when `remainingTokens <= 0` (`TokenTooltip.tsx:21-25`), `TokenBadge` shows the excess when `showExcess` (`TokenBadge.tsx:55-60`).
- What *does* reduce what is sent — **AI content block policies** (`apply/history.apply.ai-block-policies.ts:79-124`), driven by `useAIPreferencesStore` (localStorage `app-ai-preferences` v2, `store-ai.ts:116-146`): block types `DAIBlockTypeId = 'aix.thinking' | 'aix.tools' | 'aix.images'` (`store-ai.ts:12`); policies `'all' | 'send-last-blocks:N' | 'send-last-msgs:N' | 'send-last-msgs-with:N' | 'none'` and store-side `'all' | 'store-last-…:N' | 'discard'` (`:31-43`); defaults are all `'all'` (`:47-55`, with the rationale that a moving window invalidates vendor reasoning reuse). Decisions (`history.apply.ai-block-policies.ts:21-29`, `:129-188`): `'all'`, `'none'`, `block-budget` (keep the last N fragments, newest first), `msg-cutoff`, `msg-set`; unknown shapes fail open (`:142`), `N = 0` drops everything (`:146`).
- Two phases: `'send'` filters all messages and may drop emptied ones (aix.client.ts:364-367); `'store'` prunes **assistant messages only** after a reply lands (`chat-persona.ts:129` `cHandler.historyApplyAIContentStorePolicies()`; `store-chats.ts:257-270`; also after a Beam, `ConversationHandler.ts:277-278`). The system instruction is never pruned (`aix.client.ts:362`).
- Manual compaction: *Flatten/Compact* (`src/modules/aifn/flatten/`): `FLATTEN_PROFILES` with 4 styles (`brief`, `deep`, `exploration`, `action`) each having `systemPrompt`/`userPrompt` (`flatten.data.ts:14-47`); `encodeConversationAsUserMessage` flattens the history to `---User---` / `---Assistant---` blocks (`FlattenerModal.tsx:69-81`); result replaces the conversation (optionally on a branch) with a single user message (`:143-155`). Triggered from the chat list (`AppChat.tsx:353`, `:592-598`).
- Cleaner (delete-before with a token-delta badge): `CleanerMessage.tsx:259` uses `TokenBadgeMemo direct={messageTokenCount} limit={props.remainingTokens}`.

### (c4) Token accounting (FACT)
- Per-message cache: `DMessage.tokenCount` ("0 = not yet calculated", `chat.message.ts:39`), conversation `tokenCount` (`chat.conversation.ts:34`); computed by `updateMessageTokenCount` → `estimateTokensForFragments(dllm, message.role, message.fragments, false, …)`, with `MESSAGE_FLAG_AIX_SKIP` messages counted as 0 (`store-chats.ts:507-549`); glue is `3 + Σ(4 + message)` (`:514-516`, `:521`) and `_glueForFragmentTokens = 4` (`chat.tokens.ts:157-163`).
- Tokenizer choice: `estimateTextTokens` uses `approximateTextTokens` when `getChatTokenCountingMethod() === 'approximate'`, else `textTokensForLLM` (tiktoken, WASM, lazy `import('tiktoken')`, `encoding_for_model(llmRef)` with `cl100k_base` fallback) and falls back to approximate when tiktoken is not loaded yet (`chat.tokens.ts:25-37`; `src/common/tokens/tokens.text.ts:8`, `:21-38`, `:55-95`). Default method: `Is.Desktop ? 'accurate' : 'approximate'` (`src/apps/chat/store-app-chat.ts:134`).
- Approximate: chars / `TOKEN_RATIOS` family (gpt 3.85, claude 3.7, claude-47 2.85, gemini 4.1, …, default 3.9) × `LANGUAGE_MULTIPLIERS` (code 1.15, chinese 1.35, json 1.1, …), with a space and a length adjustment (`src/common/tokens/tokens.approximate.ts:20-42`, `:170-222`).
- Images: `imageTokensForLLM` — OpenAI `85 + patches×170` (low 85), Anthropic `min(w*h/750, 1600)` (1600 if >1.15 MP), Google 258 (`src/common/tokens/tokens.image.ts:4-58`); assistant images are costed at a forced 512×512 (`chat.tokens.ts:62`, `:69`, `:94`).
- Not estimated: `tool_invocation`/`tool_response`, reasoning (`void` → 0, comment "does not yet estimate its provider-specific token cost") (`chat.tokens.ts:104-114`).
- UI: `TokenProgressbar` and `TokenBadge` in the composer (`Composer.tsx:930`, `:934`) with `tokenLimit = getLLMContextTokens(chatLLM) ?? 0`, `tokensResponseMax = llmParameters.llmResponseTokens ?? 0`, `tokenChatPricing = llmChatPricing_multipliedFromParams(...)` (`Composer.tsx:261-269`); composer text counted by `useTextTokenCount(composeText, chatLLM, 800, 1600)` (`:254`) plus `attEnrichSummary.totalTokensApprox` (`:255`).
- Cost estimates: `tokenCountsMathAndMessage` computes input price, optional cache-write price, max output price, min/max turn cost via `getLlmCostForTokens` + `formatModelsCost` (`TokenTooltip.tsx:12-109`); the badge shows `'> ' + formatModelsCost(costMin)` when `showCost` (`TokenBadge.tsx:47-53`).
- Reported (not estimated) usage lives in `generator.metrics` (`DMetricsChatGenerate_Md`/`Lg`, `chat.message.ts:130`, `aix.client.ts:833`); reasoning size ranking in `messageMeasureSizes` (`chat.msg.measure.ts:53-133`).

---

## (d) Prompt and persona system (FACT unless marked)

### Persona model & store
- **`PersonaModel`, `createPersonaStore`, `store-personas`, `personaActions()`, `usePersonaStore` do not exist in this build** (grep → no matches). The only persona-like store is `useSimplePersonasStore` in `src/apps/personas/store-app-personas.ts`: `SimplePersona { id; name?; systemPrompt: string; creationDate: string; pictureUrl?; inputProvenance?: SimplePersonaProvenance; inputText: string; llmLabel? }` (`:17-28`), `SimplePersonaProvenance = { type: 'youtube'; url; title?; thumbnailUrl? } | { type: 'text' }` (`:30-37`), `MAX_SAVED_PROMPTS = 100` (`:9`), persisted to localStorage **`app-app-personas` v1** (`:91-94`); comment "we shall switch to a more complex personas store in the future" (`:12-16`).
- Origins of simple personas: created by the *Persona Creator* app from text (`creator/Creator.tsx:100`, `prependSimplePersona(...)` `:131`) or from a YouTube video (`creator/FromYouTube.tsx:96`); viewed with `creator/Viewer.tsx:13`, which shows "The source was this YouTube video" / "a text snippet of N characters" (`:36-37`). **No gallery / URL import / "Dev2" origin found** [UNVERIFIED — those names do not appear in the files read; grep of `store-personas` was empty].
- How a saved persona is applied to a chat: [UNVERIFIED] the copy/apply handler in the Persona Creator drawer was not read; what is verified is that a chat's prompt is `SystemPurposes[systemPurposeId].systemMessage`, and the selector's "Custom" path takes an arbitrary text (`PersonaSelector.tsx:191-196`).

### Purposes
- `store-purposes.ts`: `PurposeStore { hiddenPurposeIDs: string[]; toggleHiddenPurposeId }`, default hidden `['Developer', 'Designer', 'YouTubeTranscriber']` (`:21`), localStorage `app-purpose` v2 (`:35-55`). **It only hides entries from the selector; it holds no prompt and controls no model parameter.** A "purpose" = an entry of `SystemPurposes` (`{ systemMessage, description, examples … }`, `src/data.ts:10`), i.e. a built-in system prompt; the id is stored per conversation and stamped on generated messages (`purposeId`, `chat.message.ts:25`).

### Persona execution
- `runPersonaOnConversationHead(assistantLlmId, conversationId)` (`src/apps/chat/editors/chat-persona.ts:30`): appends an assistant placeholder (`:46-53`), sets the abort controller (`:63`), calls `aixChatGenerateContent_DMessage_FromConversation(assistantLlmId, chatSystemInstruction, chatHistory, 'conversation', conversationId, { abortSignal, throttleParallelThreads: aixThrottleUnits(getInstantAppChatPanesCount()) }, …)` (`:66-94`), auto-title (`:120-123`), follow-ups (`:125-126`), then `historyApplyAIContentStorePolicies()` (`:129`).
- Modes dispatched in `_handleExecute` (`_handleExecute.ts:71-101`): `'generate-content'`, `'beam-content'`, `'append-user'`, `'generate-image'`, `'react-content'`.
- Slash commands (`_handleExecuteSlashCommand.ts:16`): `/clear all` → `historyClear()` (`:44-51`), `/s…`/`/a…` re-role a message to system/assistant (`:54-55`), help (`:58-60`), react (`:72-75`); registry in `../commands/commands.registry` (`:8`) [not read].

### Global "custom instructions" and merge
- **No `customInstructions` field anywhere in `src`** (grep → 0 matches). The only per-chat free-form instruction is the `Custom` purpose text edited in the selector (`PersonaSelector.tsx:185-196`, `:423-431`), and the "switch to Custom" button pre-fills it with the current purpose's prompt rendered by `promptMixer.oneShot` (`:400-403`). **There is no merge step of a global instruction with a persona prompt** — the system message is exactly one purpose's text, mixed by PromptMixer.

### Prompt templates
- PromptMixer (described in c1): registry `PromptMixerVariableDefinition { scope: 'global' | 'system'; description; replace }` (`promptMixer.variables.ts:11-18`).
- A second, simpler templating helper `processPromptTemplate(template, variables, templateName)` supporting `{{var}}` and `{{cond ? 'a' : 'b'}}` ternaries (`src/common/util/promptUtils.ts:15-19`, regex `:22`) is used by aifn features (`agiFixupCode.ts:148-149`, `autoChatFollowUps.ts:46`, `:182`, `:233`), **not** by the chat system prompt. No `promptTemplate` store exists (grep `promptTemplate|PromptTemplate` → only these call sites).

---

## (e) Conversations and persistence (FACT)

- `DConversation { id, messages, userTitle?, autoTitle?, isArchived?, _isIncognito?, userSymbol?, systemPurposeId, created, updated, tokenCount, _abortController }` (`chat.conversation.ts:10-44`); `createDConversation` (`:51-73`); `duplicateDConversation(conversation, lastMessageId, skipVoid)` for branching with `(n)` title increment (`:75-125`).
- `DMessage { id, role, fragments, pendingIncomplete?, purposeId?, metadata?, generator?, userFlags?, tokenCount, presentation?, created, updated }` (`chat.message.ts:15-49`); `DMessageUserFlag = 'aix.skip' | 'starred' | 'notify.complete' | 'vnd.ant.cache.auto' | 'vnd.ant.cache.user'` (`:97-109`).
- Store: `useChatStore` = zustand `persist` with `name: 'app-chats'`, `version: 4`, `storage: createIDBPersistStorage()` (`store-chats.ts:65-66`, `:413-423`); version history in comments: v1 2023-03-18, v2 2023-04-10 multi-chat, v3 2023-09-19 "Switch to IndexedDB", v4 2024-05-14 "Convert messages to multi-part" (`:415-421`).
- **Storage backend**: `createIDBPersistStorage` wraps `idb-keyval` `get`/`set` (`src/common/util/idbUtils.ts:9`, `:229-246`) behind a write scheduler with `IDB_MERGE_WINDOW = 321` ms and `IDB_DEADLINE = 1234` ms (`:14-15`, `:33-221`), serializing with `JSON.stringify` just before writing (`:166`); `removeItem` is a deliberate no-op ("We do NOT remove!") (`:242-244`); `idbFlushWrites()` (`:252-254`). DB/key: key = store name **`app-chats`**; the IndexedDB database name is idb-keyval's default — the commented maintenance code in the same file opens `indexedDB.open(dbName)` with `transaction('keyval')` and the example uses `'keyval-store'` (`:276-290`, `:336-339`); dependency `idb-keyval ^6.2.6` (`package.json:66`). [UNVERIFIED in node_modules — not installed in this clone; the name follows from the library default.]
- `partialize`: drops incognito conversations, empty untitled conversations (unless it is the only one), and `_abortController` (`store-chats.ts:471-485`).
- `merge`: `[...current, ...stored]` conversations, prepending an empty conversation when there are none (zero-state) (`:447-468`).
- Migration: `fromVersion < 4` → `backupIdbV3('app-chats', 'app-chats-v3')` then `V3StoreDataToHead.recreateConversations` (`:426-438`); the V3→head converter maps `text`-based messages to fragments (`chats.converters.ts:164-270`).
- Rehydration repair `onRehydrateStorage`: `V4ToHeadConverters.inMemHeadCleanDConversations` then `gcChatImageAssets(state.conversations)` (`store-chats.ts:488-499`). The cleaner (`chats.converters.ts:23-127`): re-adds `_abortController = null`, deletes `pendingIncomplete`/legacy `sender`/`typing`, removes damaged fragments (`:56-66`), deletes `liveFileId`s not in `liveFileGetAllValidIDs()` (`:68-71`), converts a dangling placeholder into an error part unless the message was client-aborted or already failed (`:73-84`), migrates legacy `image_ref` DBlob parts to zync asset references (`:86-102`), clears `notify.complete` (`:122`), dev upgrades (`type`→`vdt`, `inReplyToText`→`inReferenceTo`, `originLLM`→`generator`) (`:129-159`).
- Starred = `MESSAGE_FLAG_STARRED = 'starred'` in `userFlags` (`chat.message.ts:106`); toggled via `ConversationHandler.messageToggleUserFlag` (`ConversationHandler.ts:192-196`); list filter `filterHasStars` (`store-app-chat.ts:156-157`).
- Archived: `DConversation.isArchived` (`chat.conversation.ts:19`), `setArchived` (`store-chats.ts:405-410`).
- Folders: store in `src/common/stores/folders/store-chat-folders.ts` [symbols not read — [UNVERIFIED]]; `DataAtRestV1.RestFolderJsonV1 = { id, title, conversationIds, color? }` (`chats.converters.ts:341-346`); export format `RestAllJsonV1B { conversations, models, folders? }` (`:325-329`).
- GC: `gcChatImageAssets(conversations?)` collects DBlob ids from all messages + registered collectors (`gcRegisterAssetCollector`), **aborts when nothing is referenced** ("in case we have a state bug and we don't wipe the db"), then `gcDBImageAssets('global', 'app-chat', ids)` (`chat.gc.ts:25-31`, `:37-49`, `:57-85`); bulk delete in `gcDBAssetsByScope` (`dblobs.db.ts:127-148`). Called after message deletion/replace (`ConversationHandler.ts:137-141`, `:202-205`, `:172-177`). Draft leftovers: `gcAttachmentDBlobs()` = `gcDBAssetsByScope('global', 'attachment-drafts', null, [])` (`attachment.dblobs.ts:136-139`), called from `src/common/logic/store-logic-sherpa.ts:96`.
- DBlobs DB tables: exactly one, `largeAssets: 'id, [contextId+scopeId], assetType, [assetType+contextId+scopeId], data.mimeType, origin.ot, origin.source, createdAt, updatedAt'` (`dblobs.db.ts:26-29`).
- [DOC] `docs/help-data-ownership.md:17-23`: "Local Storage: API keys, settings…", "IndexedDB: Chat history and larger files", backend "doesn't store your data, except for the chat-sharing function".

---

## (f) Fragment model — `chat.fragments.ts` (FACT)

- `DMessageFragment = DMessageContentFragment | DMessageAttachmentFragment | DMessageVoidFragment | _SentinelFragment` (`:24-30`); wrapper `{ ft, fId, part, originId?, vendorState? }` (`:93-103`).
- Content parts (`:35-45`): `DMessageTextPart { pt: 'text', text }` (`:140`), `DMessageErrorPart { pt: 'error', error, hint? }` (`:142`), `DMessageAixIssuePart { pt: 'aix.issue', issue }` (`:149`), `DMessageImageRefPart { pt: 'image_ref', dataRef, altText?, width?, height? }` (deprecated, `:159`), `DMessageDocPart` (`:161`), `DMessageReferencePart` / `DMessageZyncAssetReferencePart { pt: 'reference', rt: 'zync', zType: 'asset', zUuid, zRefSummary?, assetType }` (`:182-213`), `DMessageToolInvocationPart` (`:223-240`), `DMessageToolResponsePart` (`:242-257`), `DMessageHostedResourcePart { pt: 'hosted_resource', muted?, resource: { via: 'anthropic' | 'gemini-file' | 'openai-container' | 'url' … } }` (`:276-294`).
- Void parts (`:68-73`): `annotations` (`:297-310`), `ma` reasoning (`:313-320`), `ph` placeholder (`:323-354`).
- Data refs: `DMessageDataInline { idt: 'text', text, mimeType? }` (`:376-377`); `DMessageDataRef = { reftype: 'url', url } | { reftype: 'dblob', dblobAssetId, mimeType, bytesSize }` (`:379-382`).
- Readers: `isContentFragment` `:388`, `isTextContentFragment` `:392`, `isAttachmentFragment` `:396`, `isVoidFragment` `:405`, `isZyncAssetReferencePart` `:422`, `isDocPart` `:434`, `isImageRefPart` `:438`, `isTextPart` `:447`, `isToolInvocationPart` `:459`, `fragmentFailureText` `:479`, `messageFailureText` `:488`, `messageFragmentsReduceText` (`chat.message.ts:397-475`).
- Creators: `createTextContentFragment` `:518`, `createErrorContentFragment` `:522`, `createAixIssueContentFragment` `:527`, `createZyncAssetReferenceContentFragment` `:531`, `create_FunctionCallInvocation_ContentFragment` `:535`, `create_FunctionCallResponse_ContentFragment` `:543`, `createHostedResourceContentFragment` `:551`, `createZyncAssetReferenceAttachmentFragment` `:567`, `createDocAttachmentFragment` `:571`, `specialContentPartToDocAttachmentFragment` `:575` (version 2), `duplicateDMessageFragments` `:657`, `createDMessageDataRefDBlob` `:893`, `updateFragmentWithEditedText` `:988-1125`.

---

## Evolution notes (git log evidence)

`git log --format='%h %ad %s' --date=short -- src/common/attachment-drafts | tail -15` (oldest first of the last 15):
```
ce381b769 2024-05-24 Attachments: rename main to AttachmentDraft, convert to (overlayed) Store Slice
193bc8bb8 2024-05-24 Attachments: fix multi-image pdf
4568a60be 2024-05-24 Attachments: image resize
6586aafed 2024-05-24 Attachments: resize modes for OpenAI, Google, Anthropic
10488854c 2024-05-24 Attachments: low/high detail modes
8be152666 2024-05-24 Attachments: improve conversions/quality
59f77a64e 2024-05-24 Attachments: open images from the menu in new tabs
79afef6bc 2024-05-24 Attachments: more rescaling pains
4ada2013d 2024-05-24 Attachments: correct rescaling
ec6bdede2 2024-05-24 Attachments: improvements
428babf85 2024-05-25 Tokens: estimate images tokens
28fc7deef 2024-05-25 MP: rename to contentRef
70f450f54 2024-05-25 Attachments: restored take and copy
4f9d55eb4 2024-05-25 Attachments: +Plain Mime
12b8f1e3e 2024-05-25 MP: refine DMessage/DMessageFragment
```
- LiveFile first commits: `5b00ddc43 2024-07-21 LiveFiles: restructure, and store Handle to Attachment fragments`, `be4015051 2024-07-21 LiveFile: AttachmentFragments` (`--reverse -- src/common/livefile`; `-S"LiveFile"` also hits `b6c6317c6 2024-07-21 LiveFiles: naming`).
- Persona first commits (`--reverse -- src/apps/personas`): `faa6d1243 2023-07-01 Add YouTube persona creation (part), incl. LLM Chain Hook`; `SimplePersona` appears with `a8e318373 2024-01-10 Persona Creator: store`.
- Context/prompt management is recent: `71d839790 2026-11-12 Chat: the system instruction is applied by one function, history in, history out`, `60b39d64c 2026-11-12 Chat: the system message is rebuilt only when it changed`, `0b2fb1c43 2026-11-24 PromptMixer: after an idle hour a regenerate or a Beam takes the new date, as a new message does. #1301` (`--reverse -- src/common/stores/chat/apply`).
- INFERENCE: the `tail -15` of the attachment-drafts log shows a two-day burst (2024-05-24/25, the multi-part refactor) because the path was created then; earlier attachment work lived under other paths and is not covered by this command.

---

## Open questions / unverified

1. Name of the IndexedDB database used by zustand persistence (idb-keyval default `keyval-store`) — not verifiable in this clone (no `node_modules`); only the key `app-chats` and the store `keyval` are evidenced by comments in `idbUtils.ts`.
2. The "new document" creation handler (what `ButtonAttachNewDoc.tsx` opens) was not read.
3. The folder store symbols (`store-chat-folders.ts`) and the `commands.registry.ts` slash-command list were not read.
4. How a *saved* SimplePersona (Persona Creator) is applied to a conversation was not traced (the drawer/apply handler).
5. [UNVERIFIED] "Dev2", gallery or URL-imported personas: nothing by those names was found; only `SimplePersona` (text / YouTube provenance) exists.
6. Exact rendered value of `{{LocaleNow}}`/`{{Today}}` for a given clock (not recomputed).
7. Vendor-side behaviour on context overflow (the error text the user sees) lives in the server adapters/parsers (`tokenStopReason: 'out-of-tokens'` is the client-side stop reason, `chat.message.ts:166`) and was not traced in depth.
8. ` PersonaSelector.tsx` lines 423-431 show the Custom textarea is bound with `defaultValue` + `onChange` mutating `SystemPurposes['Custom']` — persistence of that text across reloads is therefore not implemented to my reading (INFERENCE, not tested).
