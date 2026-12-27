# Deep Research: Big-AGI — архитектура и когнитивные компоненты

> **Целевой репозиторий:** [`enricoros/big-AGI`](https://github.com/enricoros/big-AGI) (ветка `main`, open-source сборка)  
> **Исследованное состояние:** `2026-12-24` · последний видимый коммит на `main`: `0458ba3` (`v2.1.4: Resilient Rodent`, последний релиз на GitHub Releases — [`v2.1.3` / `0fb2a4f`](https://github.com/enricoros/big-AGI/releases) от 27.10.2026)  
> **Сравниваемый проект:** [`egilyad/ai-os-new`](https://github.com/egilyad/ai-os-new) — SuperAgents OS (ветка `feat/component-registry-core`, PR #57)  
> **Режим задачи:** только исследование (код и репозитории не изменялись)

---

## Содержание и методология верификации

Все утверждения в отчёте строго разделены по уровню подтверждения:

- **[ФАКТ]** — подтверждено документацией репозитория (`CLAUDE.md`), релизами (`Releases`), официальной документацией (`big-agi.com/docs/*`) или разбором реальных файлов в GitHub Issues/коммитах.
- **[ПРЕДЛОЖЕНИЕ В ISSUE]** — обсуждаемый патч или открытый issue в Big-AGI, который **не** подтверждён как вмёрженный в `main`.
- **[НЕ ВЕРИФИЦИРОВАНО]** — путь к файлу или точные TypeScript-определения не были проиндексированы в открытом поиске (политика доступа заблокировала прямой fetch неиндексированных raw-файлов GitHub).
- **[АРХИТЕКТУРНОЕ ПРЕДЛОЖЕНИЕ]** — наша адаптация под local-first архитектуру SuperAgents OS.

> **Важно о статусе аудита SuperAgents OS:** в текущей сессии прямой доступ к `github.com/egilyad/ai-os-new` и `raw.githubusercontent.com/egilyad/ai-os-new` был недоступен (0 проиндексированных страниц в поиске и отказ политики на прямой fetch). Поэтому колонка **SuperAgents OS** в сравнении опирается исключительно на: (а) зафиксированный в прошлых аудитах срез ветки `feat/component-registry-core` (коммиты `29e476a`, `dd1a0f2` от 20–24.12.2026) и (б) архитектуру, указанную в вашем запросе. Модули, которые не удалось проверить построчно, помечены как **«Требует проверки в репо»**, а не как «отсутствуют».

---

## 1. Паспорт проекта, лицензия и условия повторного использования

| Параметр | Значение | Статус / Источник |
|---|---|---|
| Репозиторий | [`enricoros/big-AGI`](https://github.com/enricoros/big-AGI) | [ФАКТ] Public, `main` |
| Масштаб | `9 677` коммитов, `7.2k` звёзд, `1.6k` форков, `45` веток, `42` тега | [ФАКТ] [repo root](https://github.com/enricoros/big-AGI) |
| Актуальная версия | `2.1.4: Resilient Rodent` (последний тег Release: `v2.1.3` / `0fb2a4f` от 27.10.2026) | [ФАКТ] [Releases](https://github.com/enricoros/big-AGI/releases) |
| Последний видимый коммит | `0458ba3` (`Chat: readable model names for the open-weight families (Qwen, Kimi, …`) | [ФАКТ] [repo root](https://github.com/enricoros/big-AGI) |
| Лицензия | **MIT License** (`2023–2026 · Enrico Ros × Token Fabrics`) | [ФАКТ] бейдж и README; полный текст файла `LICENSE` не прочитан |
| Стек frontend | **React 18**, **Next.js `15.5.28`** (гибридный роутинг: Pages Router для UI + App Router только для `/app/api/`), **@mui/joy**, Emotion, `@mui/icons-material` | [ФАКТ] [`CLAUDE.md`](https://github.com/enricoros/big-AGI/blob/main/CLAUDE.md), `next-env.d.ts` |
| Состояние и валидация | **Zustand** (`useShallow` + vanilla-сторы `*_vanilla`), **tRPC**, **TanStack React Query**, **Zod** (в v2.0.5 отмечен строгий Zod 4) | [ФАКТ] [`CLAUDE.md`](https://github.com/enricoros/big-AGI/blob/main/CLAUDE.md), [Releases](https://github.com/enricoros/big-AGI/releases) |
| Хранение данных | **IndexedDB** (`createIDBPersistStorage()` → `keyval-store` / `keyval` / `app-chats`), **Dexie** (`src/modules/dblobs/` для бинарных блобов), `localStorage` (legacy глобальные сторы) | [ФАКТ] [`CLAUDE.md`](https://github.com/enricoros/big-AGI/blob/main/CLAUDE.md) |
| Runtime | **Edge Runtime** для AI (`trpc.router-edge.ts`), **Node.js** для операций с данными (`trpc.router-cloud.ts`), **Node 24.22.1** в Docker / Node 26 в `.nvmrc` | [ФАКТ] [`CLAUDE.md`](https://github.com/enricoros/big-AGI/blob/main/CLAUDE.md), [Releases](https://github.com/enricoros/big-AGI/releases) |
| Приватная ветка | Авторизация, ZYNC sync, Cloud Fabric, Stripe, multi-tenant и admin-страницы вынесены в приватную ветку `dev` (ребейзится поверх `main`) | [ФАКТ] [`CLAUDE.md`](https://github.com/enricoros/big-AGI/blob/main/CLAUDE.md) |

### Юридические условия повторного использования (MIT)

- Ветка `main` распространяется под **MIT License** (`2023–2026 · Enrico Ros × Token Fabrics`), что совместимо с MIT-лицензией SuperAgents OS (`egilyad/ai-os-new`).
- При прямом копировании или существенной адаптации фрагментов кода необходимо **сохранить уведомление об авторских правах (copyright notice) и текст лицензии MIT**.
- Архитектурные идеи, протокольные паттерны и интерфейсы можно переосмысливать и реализовывать самостоятельно без ограничений.
- Описанные в docs/releases функции из приватной ветки `dev` (Cloud Fabric, ZYNC sync, auth) в open-source `main` отсутствуют и не подлежат копированию.

---

## 2. Полное исследование архитектуры Big-AGI

### 2.1. Топология репозитория и разделение frontend / backend

По [`CLAUDE.md`](https://github.com/enricoros/big-AGI/blob/main/CLAUDE.md) проект организован по чёткой слоистой схеме:

- `/app/api/` — App Router, **только** тонкие API-эндпоинты (проксируются в `/src/server/`).
- `/pages/` — Pages Router, тонкие страницы, монтирующие `/src/apps/`.
- `/src/apps/` — самодостаточные приложения/разделы (`App*.tsx`).
- `/src/modules/` — переиспользуемая бизнес-логика (`aix/`, `beam/`, `blocks/`, `llms/`, `dblobs/`, `trade/`, `aifn/`, `google/`, `speex`).
- `/src/common/` — общая инфраструктура (`util/`, `stores/chat/`, `chat-overlay/`, `layout/optima/`, `providers/single-tab/`).
- `/src/server/` — tRPC-бэкенд (`trpc/trpc.router-edge.ts`, `trpc/trpc.router-cloud.ts`, `trpc/trpc.server.ts`).
- `/kb/` — внутренняя база знаний (`kb/KB.md`, `kb/vision-inlined.md`, `kb/modules/AIX.md`).
- `/tools/` — скрипты (`tools/jobs/llm-registry-sync`, `llm-listing-checker`, `csf-cors-checker`, `tools/eslint/swc-miscompile.mjs`, `tools/develop/swc-minify-check`).

**Ключевой архитектурный приём — двойной путь исполнения (Edge tRPC + CSF):**
- На `main` нет middleware авторизации: все процедуры `trpc.server.ts` сводятся к голому `t.procedure`.
- Два tRPC-роутера разделены по runtime:
  - `src/server/trpc/trpc.router-edge.ts` — Edge Runtime (AIX-стриминг, роутеры вендоров LLM, Speex TTS, внешние сервисы).
  - `src/server/trpc/trpc.router-cloud.ts` — Node.js Runtime (операции с данными).
- **Client-Side Fetch (CSF):** подсистемы AIX, LLM и Speex умеют пересобирать тот же серверный код со стабами в клиентский бандл, чтобы браузер ходил к провайдерам **напрямую**, если CORS позволяет. Для SuperAgents OS (где вообще нет рантайм-сервера) это главный донор принципа *«один протокольный слой — прямой браузерный вызов без бэкенда»*.

### 2.2. Управление состоянием и защита от конфликтов вкладок

- Все данные живут в памяти в **Zustand**.
- Глобальные сторы используют `localStorage` (новый код рекомендовано туда **не** класть).
- **Per-instance сторы** — это **vanilla Zustand** с суффиксом `_vanilla` (например, `BeamStore`, `PerChatOverlayStore`, черновики вложений). Они не привязаны к дереву React и могут жить на уровне конкретного диалога (`ConversationHandler`).
- Селекторы нескольких полей оборачиваются в `useShallow` (`zustand/react/shallow`).
- **Single-Tab Enforcement** (`src/common/providers/single-tab/`): в `v2.1.0` переписан на **Web Locks API** (issue `#802`, стратегия *demote-by-wipe*). При открытии второй вкладки появляется экран «Transfer Here», что защищает IndexedDB от гонок записи.

### 2.3. Архитектура хранения и локальной памяти

- **Чаты:** IndexedDB через `createIDBPersistStorage()` → база `keyval-store` → store `keyval` → ключ `app-chats`.
- **Бинарные объекты (картинки, аудио, вложения):** отдельная база **Dexie** в `src/modules/dblobs/`.
- **Схема и миграции:** версионируемые миграции Zustand `persist`, контроль сохраняемых срезов через `partialize` / `merge`, авторемонт данных при rehydration.
- **Экспорт / бэкап (`src/modules/trade/`):** `ExportChats.tsx`, `ImportChats.tsx`, `BackupRestore.tsx` (схема `vnd.agi.flash-backup`), `TradeModal.tsx`, вызываются из `src/apps/chat/components/layout-drawer/ChatDrawer.tsx:481-494` ([`#1096`](https://github.com/enricoros/big-AGI/issues/1096)). Импорт показывает дифф по статусам `new`, `to update`, `to merge`, `to decide`, `kept/same` ([docs/account-backup](https://big-agi.com/docs/account-backup)). В `v2.1.2` добавлен экспорт чата в формат возобновляемой сессии Claude Code (zip).

> **Примечание о когнитивной памяти:** в `main` **нет** локального RAG/BM25, векторного поиска, графа знаний или затухания памяти (Ebbinghaus/sleep). В отличие от SuperAgents OS, Big-AGI хранит только историю чатов, вложения, персоны и пресеты.

### 2.4. История эволюции (по релизной ленте 2025–2026)

- **`v2.0.0` (27.10.2025):** Beam 2 (мультимодальный, program-based, follow-ups, Search & Max, Beam Teams), интеграция с локальной файловой системой.
- **`v2.0.1` (24.11.2025):** поиск в Beam, генерация изображений для персон, автосохранение транскриптов звонков.
- **`v2.0.2` (01.12.2025):** релиз **Speex** (мультивендорный TTS).
- **`v2.0.3` (02.02.2026):** авто-OCR для PDF, интеграция Google Drive в браузере, xAI Responses (X post search + code execution).
- **`v2.0.4` (24.03.2026):** AWS Bedrock, вложения в любое сообщение, lossless images, `pause_turn` для Anthropic.
- **`v2.0.5` (12.05.2026):** Anthropic Containers & Skills, Gemini Deep Research SSE (пауза/отмена/возобновление), зашифрованный reasoning (xAI, OpenAI Responses), авто-заголовок чатов Beam, `TimeAgo`, строгий Zod 4.
- **`v2.1.0` (21.08.2026):** **AIX Protocol Lab**, single-tab на Web Locks, per-vendor **model-defs manifest** (обновление моделей без ролла AIX), OpenRouter Image API, OpenAI container files, Live-SVG, живая статистика токенов, мультивендорный STT.
- **`v2.1.2` (24.10.2026):** Next `15.5.28`, **Render Tree** (адаптивный стриминг Markdown, HTML-блоки, Chart.js), сессия редактирования сообщения (переупорядочивание блоков), маркер `{{attachments}}`, единый чип hosted files, **фикс утечки `GEMINI_API_KEY` через эхо AI Inspector**, уважение `Retry-After` в бюджет ретраев, ожидание завершения лучей в Beam merge.
- **`v2.1.3` (27.10.2026):** **единый статус исхода ответа** (`completed`, `out of tokens`, `failed`, `stopped`) в Chat/Beam/Call, переключение роли сообщения User ↔ Assistant, честные ошибки image captioning.
- **`v2.1.4` (`Resilient Rodent`, коммит `0458ba3`):** свежие правки читаемости имён open-weight моделей и стабильности.

---

## 3. Детальный разбор ключевых механизмов

### 3.1. Beam (`src/modules/beam/`) — параллельное мышление Scatter / Gather

**[ФАКТ] Структура и файлы:**
- `src/modules/beam/store-module-beam.tsx` — персистентный стор модуля (`BeamConfigSnapshot`) ([`#1094`](https://github.com/enricoros/big-AGI/issues/1094)).
- `src/modules/beam/store-beam_vanilla.ts` — per-conversation vanilla Zustand стор (срез `scatter`: выбор LLM и редактирование фрагментов на уровне луча) ([`#1094`](https://github.com/enricoros/big-AGI/issues/1094)).
- `src/modules/beam/scatter/beam.scatter.ts` — интерфейс `BRay`, функции `rayScatterStart()` (дёргает `aixChatGenerateContent_DMessage_FromConversation()`) и `startScatteringAll()` ([`#1094`](https://github.com/enricoros/big-AGI/issues/1094), [`#1136`](https://github.com/enricoros/big-AGI/issues/1136)).
- `src/modules/beam/scatter/BeamRay.tsx` — UI карточки одного луча.
- `src/modules/beam/scatter/BeamScatterPane.tsx` — управление Start/Stop (строки 155–179, [`#1136`](https://github.com/enricoros/big-AGI/issues/1136)).
- `src/modules/beam/gather/beam.gather.ts` — выполнение слияний (pre-defined merges стартуют автоматически на строках 291–292; `toggleFusionGathering()` переключает стадии `'idle' | 'stopped' | 'error'`).
- `src/modules/beam/gather/BeamGatherPane.tsx` — UI панели слияния.
- Компоненты: `BeamScatterInput`, `ContentPartPlaceholder`.

**[ФАКТ] Четыре режима Gather / Fusion** (подтверждено [docs/multi-model-fusion](https://big-agi.com/docs/multi-model-fusion), работают полностью на клиенте без серверного движка):
Каждый merge-запрос формирует **4 группы сообщений в строгом порядке**:
1. `system` — системный промпт выбранного режима;
2. `user/asst` — полная история диалога;
3. `assistant` — ответ каждого луча отдельным сообщением в порядке карточек;
4. `user` — инструкция слияния.

| Режим | Кнопка | Запросов | Механика |
|---|---|---|---|
| **Fuse** | `Add Fusion` | 1 | Единый синтезированный ответ, стримится в карточку |
| **Guided** | `Add Checklist` | 2 (3 стадии UI) | **1/3** генерация 3–9 чекбоксов (`- [ ] **Name**: desc`) с упором на расхождения → **2/3** пауза *human-in-the-loop* (выбор пунктов) → **3/3** синтез с учётом **и выбранных, и отклонённых** пунктов |
| **Compare** | `Add Breakdown` | 1 | Таблица оценок `1–100` по 2–6 критериям (выбирает модель), ≤1 предложение на ответ, победитель в конце, **без** слияния |
| **Custom** | `Add Custom` | 1 (ждёт `Start Merge`) | Редактируемые `User` и `System Instruction`; переменные `{{N}}`, `{{PrevStepOutput}}`, `{{Today}}`, `{{LocaleNow}}` |

**Особенности качества и устойчивости (v2.0.5–v2.1.3):**
- Требуется `2+` непустых ответа и модель слияния (независимая от моделей лучей).
- Пустые и error-only ответы **исключаются** из входа merge (`#1212`, `#1216`, `#1196`).
- При запуске во время стриминга лучей предлагается выбор `Merge now` / `Waiting for all...`.
- **Ротационное возмущение промптов (`Chat Reinforcement Instructions`):** в AI Persona задаются несколько пар префиксов/суффиксов, которые **независимо ротируются между лучами** — реализовано по итогам комментария от 01.06.2026 в [`#1094`](https://github.com/enricoros/big-AGI/issues/1094).

**[ПРЕДЛОЖЕНИЕ В ISSUE]:**
- В [`#1094`](https://github.com/enricoros/big-AGI/issues/1094) (open, `parked`) предлагалось добавить `inputHistoryOverride?: DMessage[]` в `BRay` для произвольного переопределения истории каждого луча (реализована только ротация префиксов/суффиксов).
- В [`#1136`](https://github.com/enricoros/big-AGI/issues/1136) (open, `In Progress`) предлагается экшен `startAllFusions` в `beam.gather.ts` и общая кнопка `Start Merges / Stop`.

### 3.2. AIX (`src/modules/aix/`) — унификация LLM и стриминга

**[ФАКТ] Конвейер выполнения (end-to-end):**
1. Клиент: `aixChatGenerateContent_DMessage_FromConversation()` (`src/modules/aix/client/aix.client.ts:190`)
2. Проверка/обёртка: `aixChatGenerateContent_DMessage_orThrow()` (`aix.client.ts:456`)
3. Вендорский лимитер: `llmVendor.rateLimitChatGenerate?.(llm, llmServiceSettings)` (`aix.client.ts:498`)
4. Низкоуровневый вызов: `_aixChatGenerateContent_LL()` (`aix.client.ts:620`)
5. Ветвление транспорта:
   - **CSF:** `clientSideChatGenerate()` (`aix.client.ts:714`)
   - **tRPC Edge:** `apiStream.aix.chatGenerateContent.mutate()` (`aix.client.ts:727`)
6. Серверная диспетчеризация: `executeChatGenerateWithRetry()` (`chatGenerate.retrier.ts:44`) → `executeChatGenerate()` (`chatGenerate.executor.ts:26`) → `fetchResponseOrTRPCThrow()` (`trpc.router.fetchers.ts:29`, с коллбэком `onHeaders`)
7. Парсинг в единый поток частиц: `AixWire_Particles` → `ContentReassembler` (`src/modules/aix/client/ContentReassembler.ts`) → `DMessage` (`DMessageFragment[]`).

**Подтверждённые файлы и типы:**
- `src/modules/aix/server/api/aix.wiretypes.ts` — `AixWire_Particles`, `AixWire_Tooling.Tool_schema`, `GCTokenStopReason` (включает `ok-pause_continue`), поля моделей (`vndOaiVerbosity`, `vndOrtVerbosity`, `vndOaiDisableReasoningSummary`).
- `src/modules/aix/client/aix.client.retry.ts` — `AixStreamRetry.delayedStep()` (backoff + jitter с учётом `AbortSignal`).
- `src/modules/aix/server/dispatch/chatGenerate/adapters/`:
  - `openai.chatCompletions.ts` (OpenAI + OpenRouter диалекты, `strictToolInvocations`, `modalities` / `image_config`)
  - `openai.responsesCreate.ts` (OpenAI Responses API)
- `src/modules/aix/server/dispatch/chatGenerate/parsers/`:
  - `anthropic.parser.ts` (`pause_turn` → `ok-pause_continue`, container IDs, thinking-блоки, игнор восстановленных server-side ошибок — коммит `4c329a8`)
  - `openai.parser.ts` (раздельный парсинг `reasoning_content` и `tool_calls`, OpenRouter base64 images через `pt.appendImageInline()`)
  - `openai.responses.parser.ts` (Responses API + нативный image generation)
  - `gemini.parser.ts` (стриминг, `PROHIBITED_CONTENT` и т.д.)
- `src/modules/aix/server/dispatch/wiretypes/`: `anthropic.wiretypes.ts` (`StopReason_schema`), `openai.wiretypes.ts`.

**Обработка ошибок, ретраи и reasoning:**
- В `v2.1.2`: ретраи уважают `Retry-After` в пределах бюджета, поддерживаются in-band ретраи для OpenRouter и OpenAI Responses, а также denylist 429 по upstream-коду (`#1210`).
- **Reasoning / Thinking унифицирован across providers:** Anthropic adaptive thinking + учёт токенов, OpenAI Responses разделение фазы `commentary` vs `final` + encrypted reasoning, DeepSeek `reasoning_content`/`reasoning_effort`, Gemini 4 уровня thinking, xAI encrypted reasoning + summaries, OpenRouter on/off/default (`#1138`).
- **[ПРЕДЛОЖЕНИЕ В ISSUE]:** [`#979`](https://github.com/enricoros/big-AGI/issues/979) (`READY-APPLY`, не вмёржен в `main`) предлагает `src/modules/aix/client/aix.client.rateGate.ts` (`withGating<T>()`, `aixRateGate_flushGate()`, `estimateInputTokens()`) и неявные параметры `llmRateLimitRPM`/`llmRateLimitTPM`.

### 3.3. AI Inspector и AIX Protocol Lab (наблюдаемость)

- **[ФАКТ]** **AI Inspector** (`Ctrl+Shift+A`) показывает буквально **исходящий JSON-пейлоад запроса** и маршрут транспорта (`Direct Connection` vs `Edge Server`) ([privacy-data-flow](https://big-agi.com/docs/privacy-data-flow), [#968](https://www.google.com/search?q=https%3A%2F%2Fgithub.com%2Fenricoros%2Fbig-AGI%2Fissues%2F968)). В `v2.1.2` исправлен важный баг безопасности: ранее эхо-ответ AI Inspector мог раскрывать серверный `GEMINI_API_KEY`.
- **[ФАКТ]** **AIX Protocol Lab** (добавлен в `v2.1.0`, расширен в `v2.1.2`): *«protocol microscope and differential tester for the decode layer»* — включает инспекторы протоколов Anthropic и Claude Code, проверку целостности цепочек (chain fidelity), `model fingerprint harness` и изолированные инструменты хранения/диагностики ([Releases](https://github.com/enricoros/big-AGI/releases)).
- **[НЕ ВЕРИФИЦИРОВАНО]:** точные пути файлов/компонентов AI Inspector и Protocol Lab в открытом поисковом индексе не нашлись.

### 3.4. Реестр LLM и маршрутизация запросов

- `src/common/stores/llms/llms.parameters.ts` — **Parameter Registry** (реестр всех параметров моделей с типизацией и флагами поддержки).
- `src/common/stores/llms/llms.service.types.ts` — интерфейс `DModelsService<TServiceSettings>`.
- `src/modules/llms/server/llm.server.types.ts` — серверные enum/схемы параметров.
- `src/modules/llms/server/openai/models/openrouter.models.ts` — авто-детекция возможностей (`output_modalities.includes('image')` → `LLM_IF_Outputs_Image`).
- `src/modules/llms/server/openai/models/openai.models.ts`, `deepseek.models.ts` (`LLM_IF_OAI_Fn`).
- `src/modules/llms/vendors/openrouter/openrouter.vendor.ts` — реализация `IModelVendor` включая `rateLimitChatGenerate` (через timestamp `nextGenerationTs`).
- `src/modules/llms/vendors/bedrock/bedrock.vendor.ts` & `src/modules/llms/server/bedrock/` (`bedrock.access.ts`, `bedrock.router.ts`) — AWS Bedrock (`v2.0.4`, `#965`).
- `src/modules/llms/models-modal/LLMParametersEditor.tsx` — UI-редактор только поддерживаемых конкретной моделью параметров.
- `store-llms-domains_slice.ts` — `LlmsAssignmentsSlice` в сторе `app-models` ([`#952`](https://github.com/enricoros/big-AGI/issues/952)).
- **Manfiest моделей (`v2.1.0`):** per-vendor `model-defs` manifest с выборочным обновлением при старте (новые модели добавляются без пересборки ядра AIX).
- **25+ вендоров:** Anthropic, AWS Bedrock, Azure, Google Gemini, Meta AI (Muse), OpenAI, Alibaba, Cerebras, Cohere, DeepSeek, Groq, Mistral, Modular, Moonshot, Nous Research, NVIDIA NIM, OpenRouter, Perplexity, Sakana AI, Together AI, xAI, Z.ai, LocalAI, Ollama, LM Studio, custom OpenAI-compatible.

### 3.5. Персоны и управление промптами

- Точка входа в рантайме: `runPersonaOnConversationHead()` из `_handleExecute()` (`src/apps/chat/editors/`) ([`CLAUDE.md`](https://github.com/enricoros/big-AGI/blob/main/CLAUDE.md)).
- UI-приложение: `src/apps/personas/` (`store-app-personas.ts`, [`#950`](https://github.com/enricoros/big-AGI/issues/950)).
- Персона хранит: системные инструкции, расширенные директивы чата, **Chat Reinforcement Instructions** (ротируемые пары префикс/суффикс для Beam), **Custom Merges** (попадают кнопками перед 4 встроенными режимами Beam), привязанный голос и сгенерированный аватар.
- Переменные шаблонов: `{{Today}}`, `{{LocaleNow}}`, `{{N}}`, `{{PrevStepOutput}}` и маркер `{{attachments}}` (`v2.1.2`, `#1234`, `#1242`) для точного позиционирования вложений в промпте.
- **Prompt Caching:** ephemeral cache breakpoints (Anthropic-style, `#623`), автокэширование с hosted tools и раздельный учёт стоимости записи в кэш (`v2.1.2`).

### 3.6. Контекстные вложения, фрагменты и блоки (`src/modules/blocks/`)

- Модель сообщения: `DMessage` → массив типизированных фрагментов `DMessageFragment[]` (единый исход `completed | out of tokens | failed | stopped` с `v2.1.3`).
- Черновики вложений: per-instance vanilla Zustand (`_vanilla`).
- **100% браузерная конвертация документов** ([privacy-data-flow](https://big-agi.com/docs/privacy-data-flow)): PDF text, PDF-to-images, PDF auto-OCR (`v2.0.3`), DOCX, HTML → Markdown.
- Интеграции: прямой Google Drive в браузере (`v2.0.3`), локальный FileSystem с diff и сохранением обратно (`v2.0.0`), унифицированные hosted files (Anthropic/OpenAI/Gemini, `v2.1.2`).
- **Подсистема рендера блоков (`src/modules/blocks/`):**
  - `blocks.textparser.ts` → `parseBlocksFromText(text: string): RenderBlockInputs` ([`#963`](https://github.com/enricoros/big-AGI/issues/963))
  - `blocks.types.ts` → discriminated union `RenderBlockInputs` (`bkt`: `'code-bk' | 'md-bk' | 'dang-html-bk'`)
  - `image/RenderImageURL` → `heuristicAllMarkdownImageReferences()`
  - `danger-html/RenderDangerousHtml` → `heuristicIsBlockPureHTML()`
  - `markdown/CustomMarkdownRenderer.tsx`
- **Учёт токенов:** локальный `tiktoken` в браузере (устойчив к сбою предзагрузки с `v2.1.0`), живой счётчик токенов **во время** стриминга (`#1125`), оценка цены диалога и ручные оверрайды context window / max output / price.

### 3.7. Артефакты и генерация контента

- **Render Tree (`v2.1.2`):** адаптивный стриминг Markdown (`#1086`), HTML-блоки в конце сообщения (`#596`), Mermaid, Chart.js, task lists, Live-SVG (`v2.1.0`), превью ```` ```md ```` (`#1126`), однодолларовый inline LaTeX (`#795`), троттлинг подсветки кода, мемоизированные чипы reasoning.
- **Серверные песочницы/контейнеры:** Anthropic Containers (1h persistent files, bash, Skills), OpenAI container files (автоматический fallback к function calls при истечении контейнера).
- **Инлайн-редактирование:** Shift + double-click по блоку контента, переупорядочивание блоков в сессии редактирования (`v2.1.2`).
- **T2I:** OpenAI (`gpt-image-1/1.5/2`, `GPT Image 2.5`), Azure, Gemini (`Nano Banana` линейка с редактированием), Meta AI (`Muse Image`), OpenRouter Image API, LocalAI.

### 3.8. Инструменты, Function Calling и MCP

- **[ФАКТ] В `main` уже есть:**
  - Вендор-независимая схема `AixWire_Tooling.Tool_schema`.
  - Фрагменты `DMessageToolInvocationPart` и `DMessageToolResponsePart` (`src/common/stores/chat/chat.fragments.ts:196-231`).
  - UI-компонент `src/apps/chat/components/message/fragments-content/BlockPartToolInvocation.tsx`.
  - Встроенное исполнение кода у провайдеров (Gemini code execution, Anthropic Containers, xAI).
- **[ПРЕДЛОЖЕНИЕ В ISSUE] MCP (`#892`, OPEN, НЕ в `main`):**
  - В [`#892`](https://github.com/enricoros/big-AGI/issues/892) объединены `#574` (user-defined FC), `#447` (SQL tool) и `#306` (MemGPT/Letta).
  - Из-за stateless **Edge Runtime** сам `@enricoros` (18.02 и 25.08.2026) зафиксировал направление: **Streamable HTTP first** (прямой браузерный `fetch()` + POST SSE, опциональный прокси для CORS); `stdio` отложен до desktop-сборки.
  - В отдельной ветке `claude/issue-892-20260219-0725` лежит черновик `kb/PRD-MCP-Support.md` (коммит `d73a537`) — на `main` не вмёржен.

### 3.9. Голосовые интерфейсы (`Speex`, `ASRx`, `src/apps/call/`)

- **STT (`ASRx`):** на Open (`main`) микрофон в композере всегда использует браузерный Web Speech API (`src/common/components/speechrecognition/useSpeechRecognition.ts`, `WebSpeechApiEngine.ts`, [`#858`](https://github.com/enricoros/big-agi/issues/858)). В v2.1.0 добавлен мультивендорный фреймворк транскрибации (Deepgram, OpenAI `gpt-transcribe`, Gemini 3.5 Transcribe).
- **TTS (`Speex`, `v2.0.2`):** Edge tRPC + CSF. **6 движков с приоритетным fallback и авто-определением по LLM-ключам:** Browser Web Speech, ElevenLabs, Gemini TTS, Inworld (стриминг), LocalAI (Kokoro/Bark/Piper), OpenAI TTS (`gpt-4o-mini-tts`, `tts-1`, `tts-1-hd`).
  - Режимы `Speak Chats`: `No`, `Start`, `AI Brief` (краткий пересказ голосом персоны), `Full`.
  - **`Speak Cost Guard`:** защитный лимит по умолчанию `4096` символов (~3 мин).
- **Calls (`src/apps/call/`):** пошаговый цикл `STT → LLM → TTS` (не WebRTC realtime), предполётная проверка 3 условий (`Ready, Set, Call`), голосовые команды `"Stop."` / `"Goodbye."`, настраиваемая пауза конца реплики (`1s / 2s / 5s / 15s`, `#1188`), **barge-in** (речь пользователя прерывает озвучку), автосохранение транскриптов.

---

## 4. Нестандартные архитектурные и когнитивные решения

1. **Принцип `Agreement = confidence, divergence = signal` в Beam:** N независимых «слепых» лучей → человек видит совпадения и расхождения вместо ложной уверенности одной модели.
2. **Guided Merge (3-фазный Human-in-the-Loop синтез):** перед слиянием модель сама извлекает ортогональные критерии и точки конфликта в виде чеклиста; **человек** отмечает нужные пункты; финальный синтез получает **и выбранные, и отклонённые** критерии.
3. **Ротационное возмущение промптов (`Chat Reinforcement Instructions`):** автоматическая ротация пар prefix/suffix между параллельными лучами в Beam для искусственного разнообразия ракурсов без ручного редактирования каждого запроса.
4. **Compare Mode (слепой скоринг `1–100`):** оценка ответов без слияния с выбором критериев самой моделью-судьёй — встроенный паттерн самооценки и критики.
5. **Разделение `commentary` vs `final` в reasoning-трассах** + унификация зашифрованных reasoning-блоков across vendors.
6. **Маркер позиции вложений `{{attachments}}` + ephemeral cache breakpoints** — точный контроль структуры контекста и стоимости кэширования.
7. **AI Inspector (`Ctrl+Shift+A`) + AIX Protocol Lab** — редкая для чат-клиентов прозрачность уровня *«сырой JSON + транспорт + differential decode tester»*.
8. **Мультиоконный Unicast / Multicast** через `ConversationHandler` + `Optima` layout (один ввод рассылается сразу в несколько независимых панелей чата).
9. **Единый исход ответа (`completed | out of tokens | failed | stopped`)** как сквозной доменный контракт для Chat, Beam и Call.
10. **Web Locks Single-Tab + `Transfer Here`** — изящная local-first защита IndexedDB от коррупции при работе из нескольких вкладок.

---

## 5. Сравнение с SuperAgents OS (`egilyad/ai-os-new`)

> Сравнение основано на верифицированном состоянии Big-AGI (`main`, `0458ba3`) и зафиксированных прошлых аудитах SuperAgents OS (`feat/component-registry-core`, коммиты `29e476a`, `dd1a0f2`).

| Компонент Big-AGI | Реализация в Big-AGI | Аналог в SuperAgents OS | Что можно заимствовать | Приоритет |
|---|---|---|---|---|
| **Унифицированный LLM-слой (AIX)** | `src/modules/aix/` (`AixWire_Particles`, `ContentReassembler`, CSF, Edge tRPC, retry `Retry-After`) | `LLMRegistry`, `src/llm/*` (в т.ч. `gemini-adapter.ts`, устаревший `@google/generative-ai@^0.24.1`) | Контракт частиц `AixWire_Particles`, единый `outcome` (`completed/out_of_tokens/failed/stopped`), `Retry-After` budget, разделение `commentary`/`final` | **P0** |
| **Реестр параметров LLM** | `llms.parameters.ts`, `LLMParametersEditor.tsx`, per-vendor `model-defs` manifest | `models-catalog.ts`, `provider-default-models.ts` (аудит выявил расхождение дефолтов) | Декларативный manifest моделей + автогенерация UI только валидных параметров | **P1** |
| **Beam (Scatter / Gather / Guided / Compare)** | `src/modules/beam/` (vanilla Zustand, 4 режима, Guided HITL чеклист, ротация префиксов) | `debate-runtime` (~85% готовности, 32 роли, 33 стратегии / 75 техник по описанию автора) | **Guided Checklist Merge** (3 стадии с паузой на выбор критериев) и **исключение пустых/error лучей** перед синтезом | **P1** |
| **Персоны / роли и переменные** | `src/apps/personas/`, `runPersonaOnConversationHead()`, `{{Today}}`, `{{attachments}}`, Custom Merges | `src/data/role-library.ts` (32 встроенные роли), `AssistantPanel` | Шаблонные переменные промптов + маркер `{{attachments}}` + привязка Custom Merge пресетов к ролям | **P2** |
| **Render Tree / блоки артефактов** | `src/modules/blocks/` (`RenderBlockInputs`, Live-SVG, Mermaid, Chart.js, adaptive markdown) | Панели React / UI (конкретный парсер блоков требует проверки в репо) | Discriminated union `bkt` + троттлинг подсветки при стриминге + Live-SVG превью | **P2** |
| **AI Inspector & AIX Protocol Lab** | `Ctrl+Shift+A` (литеральный JSON-пейлоад + маршрут) и differential decode tester | Audit log (`audit.recent`), `PresencePanel` (16-state SVG) — *сырого protocol lab нет по аудиту* | **Local Request Inspector** с маскированием ключей и differential-тестером парсеров | **P1** |
| **Вложения и локальная конвертация** | `_vanilla` drafts, браузерный PDF/DOCX/OCR/HTML→MD, `tiktoken`, Local FileSystem diff | Orama BM25 + Transformers.js RAG, Dexie (конвертер OCR/FileSystem требует проверки) | Локальный `tiktoken` со стриминг-счётчиком + FileSystem API diff-and-save | **P2** |
| **Single-Tab Guard (Web Locks)** | `src/common/providers/single-tab/` (`Transfer Here`) | *Требует проверки в репо* (Dexie используется активно) | Готовый паттерн защиты Dexie/IndexedDB от конкурентной записи в 2+ вкладках | **P1** |
| **Speex TTS + Speak Cost Guard** | Edge tRPC + CSF, 6 движков с приоритетным fallback, лимит `4096` символов | `gemini-live-service.ts`, `GeminiLivePanel.tsx` (требует проверки TTS-движков) | Реестр TTS с приоритетным fallback + `Speak Cost Guard` + режим `AI Brief` | **P3** |
| **MCP клиент** | В `main` **отсутствует** (только Issue `#892`, Streamable HTTP first) | `tool-runner + MCP client` (~60% готовности по прошлому аудиту) | Схема фаз + человеческое одобрение (HITL) — у SuperAgents OS здесь уже преимущество | — |
| **Локальная память / Wiki / RAG** | В `main` **отсутствует** (только история чатов и бэкап `trade/`) | `memory-engine` (BM25+vector RRF, Ebbinghaus, sleep, PPR) + `Wiki-brain` (Dexie + Louvain) | Заимствовать нечего — **преимущество SuperAgents OS** (из Big-AGI стоит взять только формат диффа импорта из `trade/`) | — |
| **Дифф-импорт и бэкап** | `src/modules/trade/` (`vnd.agi.flash-backup`, статусы `new/update/merge/decide/same`) | *Требует проверки в репо* | Детерминированный импорт с 5-статусным диффом и экспортом сессии | **P2** |
| **Per-vendor rate limiter (issue `#979`)** | Открытый issue (`aix.client.rateGate.ts`, `RPM/TPM` sliding gate) | *Требует проверки в репо* | Локальный клиентский гейт `withGating<T>()` + оценка токенов до отправки | **P1** |

### Группировка находок по категориям

- **Уже реализовано у нас (и сильнее, чем в Big-AGI):** когнитивная память (`memory-engine` + Wiki-brain + Louvain), EventBus + DI + Component Registry (7 паспортов), 32 встроенные роли, MCP-клиент, 16-state Agent Presence.
- **Реализовано частично:** LLM-адаптеры и единый стриминг-контракт (нужна миграция с `@google/generative-ai`), реестр моделей и дефолтов, дебатный рантайм (есть стратегии, но нет Guided Checklist Merge и ротации префиксов из коробки), наблюдаемость (есть `audit.recent`, но нет сырого wire-level инспектора).
- **Отсутствует (по текущему срезу аудита — проверить в коде перед задачей):** `Single-Tab Web Locks guard`, `Speak Cost Guard`, `Local Protocol Lab / Raw Request Inspector`, `FileSystem API diff-and-save`.
- **Принципиально новая идея:** **Guided Checklist Merge** (3-шаговое слияние с HITL-фильтром ортогональных критериев), **AIX Protocol Lab** (дифференциальный тестер парсеров), **Chat Reinforcement rotation** (авто-возмущение параллельных веток), **единый `ReplyOutcome`**.
- **Интересное исследовательское направление:** **Live-SVG + Render Tree** с троттлингом потокового рендера, **Multicast** через независимые панели, **клиентский `RateGate` (RPM/TPM)**.

---

## 6. Кандидаты для Component Registry (SuperAgents OS)

Все кандидаты спроектированы под **local-first архитектуру** (без обязательного бэкенда и без платных API).

| # | Название | Назначение | Источник / Файлы Big-AGI | Архитектура в SuperAgents OS | Зависимости | Сложность | Польза | Приоритет |
|---|---|---|---|---|---|---|---|---|
| 1 | **Protocol Inspector & Redactor** | Просмотр сырого исходящего JSON, заголовков, маршрута и диффа ответов парсеров с авто-маскированием ключей | AI Inspector + AIX Protocol Lab (`v2.1.0–2.1.2`; точные `.tsx` не проиндексированы) | Kernel-интерцептор в `LLMRegistry` → `EventBus` → read-only `InspectorPanel` (`KeyStateStore` redaction) | Существующие `EventBus`, `LLMRegistry`, `KeyStateStore` | Низкая | Высокая (отладка багов вроде двойного `/v1beta/`) | **P0** |
| 2 | **Guided Synthesis (Checklist Merge)** | 3-фазный HITL-синтез после дебатов/нескольких моделей: извлечение критериев → выбор человеком → финал с учётом отклонённых | `src/modules/beam/gather/beam.gather.ts`, `BeamGatherPane.tsx`, [multi-model-fusion](https://big-agi.com/docs/multi-model-fusion) | Новая стратегия внутри `debate-runtime` + опциональный шаг паузы в UI через `EventBus` | `debate-runtime`, Zustand, LLM адаптер | Средняя | Очень высокая (метапознание и контроль человека) | **P1** |
| 3 | **Unified Stream & Retry Core (`ReplyOutcome`)** | Единый контракт исхода ответа (`completed / out_of_tokens / failed / stopped`), `Retry-After` с бюджетом и `commentary/final` | `src/modules/aix/client/aix.client.retry.ts`, `ContentReassembler.ts`, `aix.wiretypes.ts` | Обновление слоя `src/llm/*` под `LLMRegistry` (особенно при переезде на `@google/genai`) | `@google/genai`, `LLMRegistry` | Средняя | Очень высокая (надёжность стриминга) | **P0** |
| 4 | **Client RateGate (RPM/TPM)** | Локальное троттл-окно перед отправкой параллельных запросов (дебаты, поиск, Beam) | Issue [`#979`](https://github.com/enricoros/big-AGI/issues/979) (предложение `aix.client.rateGate.ts`) | Сервис в `Kernel` перед вызовом адаптера (`withGating<T>()` + AbortSignal) | Нет внешних (локальный токен-эстиматор) | Низкая | Высокая (спасает от 429 при 5+ агентах) | **P1** |
| 5 | **Single-Tab Lock Guard** | Защита Dexie/IndexedDB от одновременной записи из двух вкладок браузера (`Transfer Here`) | `src/common/providers/single-tab/` (Web Locks API, `v2.1.0`) | React Provider / Kernel boot guard до открытия транзакций Dexie | Браузерный `navigator.locks` (fallback `BroadcastChannel`) | Низкая | Высокая (целостность Wiki-brain и памяти) | **P1** |
| 6 | **Rotational Framing Perturbation** | Автоматическая ротация пар prefix/suffix между параллельными лучами/агентами в дебатах | AI Persona Chat Reinforcement Instructions ([`#1094`](https://github.com/enricoros/big-AGI/issues/1094)) | Опциональное расширение профиля роли / стратегии в `debate-runtime` | `role-library.ts`, `debate-runtime` | Низкая | Средняя (снижает группомыслие моделей) | **P2** |
| 7 | **Diff-Aware Workspace Backup** | Экспорт/импорт всей ОС (чаты, Wiki, паспорта, настройки) с 5-статусным диффом (`new/update/merge/decide/same`) | `src/modules/trade/` (`BackupRestore.tsx`, `ExportChats.tsx`, `ImportChats.tsx`) | Сервис поверх Dexie с предпросмотром конфликтов в панели настроек | Dexie, Zod | Средняя | Высокая (безопасность local-first данных) | **P2** |
| 8 | **Progressive Render Tree & Live-SVG** | Дискриминированный парсер блоков (`code-bk`, `md-bk`, `dang-html-bk`, `svg`) с троттлингом подсветки во время стрима | `src/modules/blocks/blocks.textparser.ts`, `blocks.types.ts`, `CustomMarkdownRenderer.tsx` | Переиспользуемый UI-компонент ответа для Chat / Debate / Assistant | `DOMPurify` (учитывать актуальный security audit PR #57!) | Средняя | Средняя (плавный UI без лагов) | **P2** |

---

## 7. Итог исследования

### 7.1. Краткая архитектурная карта Big-AGI

Big-AGI — это **local-first браузерное рабочее место** на React 18 / Next.js 15.5.28 с жёсткой изоляцией слоёв: UI-приложения (`src/apps/*`) не ходят к провайдерам напрямую, а общаются через `ConversationHandler` → **AIX** (унифицированный протокол частиц `AixWire_Particles` с двумя транспортами: прямой браузерный **CSF** или Edge tRPC) → вендорские адаптеры/парсеры. Долговременные данные живут в IndexedDB (`app-chats`) и Dexie (`dblobs`), эфемерное состояние диалогов и Beam — в **vanilla Zustand** (`_vanilla`), а конкурентность вкладок закрывает **Web Locks**.

### 7.2. Десять наиболее интересных находок

1. **Двойной транспорт CSF + Edge tRPC** (пересборка одного серверного модуля для браузера).
2. **Beam Guided Checklist Merge** (3-фазный HITL-синтез с передачей и выбранных, и отклонённых критериев).
3. **Ротация префиксов/суффиксов между лучами** (`Chat Reinforcement Instructions`).
4. **Единый `ReplyOutcome`** (`completed | out of tokens | failed | stopped`) для всех экранов.
5. **AIX Protocol Lab** (дифференциальный тестер слоя декодирования и fingerprint-харнесс).
6. **Per-vendor `model-defs` manifest** (обновление каталога моделей без правок в AIX).
7. **Web Locks Single-Tab Guard** (`Transfer Here`).
8. **Учёт `Retry-After` в бюджете ретраев** + denylist upstream-кодов 429.
9. **Маркер `{{attachments}}` + ephemeral cache breakpoints** для точного контроля контекста и стоимости.
10. **Баг безопасности с эхо-ответом AI Inspector (`GEMINI_API_KEY`)** — прямое напоминание обязательно редактировать секреты в любом локальном инспекторе логов.

### 7.3. Пять идей с наибольшей пользой для SuperAgents OS

1. **Protocol Inspector с авто-редакцией ключей** (моментально ускорит отладку LLM-адаптеров и поймает баги вроде `/v1beta/v1beta/`).
2. **Guided Checklist Merge в `debate-runtime`** (превращает дебаты в управляемое человеком метапознание).
3. **Unified `ReplyOutcome` + `Retry-After` budget** (убирает хрупкую обработку частичных/оборванных стримов).
4. **Client RateGate (`RPM/TPM`)** (обязателен при параллельных ролях и дебатах в браузере).
5. **Single-Tab Web Locks Guard** (защищает Dexie-базу Wiki-brain и `memory-engine`).

### 7.4. Адаптация без нарушения архитектуры SuperAgents OS

Чтобы не ломать паттерн `Kernel → Services → Panels`, `DI`, `EventBus` и `Dexie`:
- **Не переносить** Next.js tRPC-роутеры и `@mui/joy` — оставить свой `Vite + React 19 + CSS tokens` стек.
- **Сделать `Protocol Inspector` пассивным подписчиком** `EventBus` (событие `llm:request` / `llm:response` с редакцией секретов до эмита).
- **Оформить `RateGate` и `Single-Tab Guard`** как независимые Kernel-сервисы в DI, без новых таблиц в Dexie.
- **Встроить `Guided Checklist Merge`** как одну из стратегий внутри существующего `debate-runtime` (по аналогии с паспортом `Component Registry`).
- **Обязательно обновить `DOMPurify`** перед внедрением любых HTML/Live-SVG блоков (`dang-html-bk`).

### 7.5. Компоненты, заслуживающие отдельного глубокого разбора (при прямом чтении кода)

1. `src/modules/aix/client/ContentReassembler.ts` и `src/modules/aix/server/api/aix.wiretypes.ts` — точная схема частиц стриминга.
2. `src/modules/beam/gather/beam.gather.ts` — точные промпты Fuse / Guided / Compare и машина состояний чеклиста.
3. `src/common/providers/single-tab/` — реализация Web Locks `Transfer Here`.
4. `src/modules/trade/BackupRestore.tsx` — алгоритм 5-статусного диффа импорта.
5. `src/modules/blocks/blocks.textparser.ts` — актуальная реализация стримингового парсера блоков.

### 7.6. Mermaid-диаграммы ключевых процессов

#### Диаграмма 1: Архитектура Big-AGI (CSF vs Edge tRPC)

```mermaid
flowchart LR
    UI["React UI / AppChat / Beam / Call"] --> CH["ConversationHandler + vanilla Zustand"]
    CH --> AIX["AIX Client (aix.client.ts)"]
    AIX --> RL["rateLimitChatGenerate"]
    RL -->|"CORS OK (CSF)"| PROV["LLM Vendors (Direct Browser Fetch)"]
    RL -->|"No CORS / Proxy"| TRPC["Edge tRPC (trpc.router-edge.ts)"]
    TRPC --> EXEC["executeChatGenerateWithRetry"]
    EXEC --> PROV
    PROV --> PARSER["Provider Parser -> AixWire_Particles"]
    PARSER --> REASM["ContentReassembler -> DMessageFragment[]"]
    REASM --> IDB["IndexedDB (app-chats) + Dexie (dblobs)"]
```

#### Диаграмма 2: Поток Beam 2 Scatter / Guided Checklist / Gather

```mermaid
flowchart TB
    Q["User Prompt + Persona"] --> ROT["Chat Reinforcement Rotation (prefix/suffix)"]
    ROT --> S1["Ray 1 (Model A)"]
    ROT --> S2["Ray 2 (Model B)"]
    ROT --> S3["Ray N (Model C)"]
    S1 --> FLT["Filter: exclude empty / error-only"]
    S2 --> FLT
    S3 --> FLT
    FLT -->|"Fuse"| M1["1-call Synthesis Stream"]
    FLT -->|"Compare"| M2["Blind Rubric 1-100 Table"]
    FLT -->|"Guided 1/3"| G1["Generate 3-9 Orthogonal Checkboxes"]
    G1 -->|"Guided 2/3 HITL"| G2["Human Selects / Deselects Criteria"]
    G2 -->|"Guided 3/3"| G3["Merge with Selected + Unselected Items"]
```

#### Диаграмма 3: Встраивание кандидатов в SuperAgents OS (`Kernel → Services → Panels`)

```mermaid
flowchart TB
    subgraph Kernel["Kernel / DI"]
        LOCK["SingleTabLockGuard (Web Locks)"]
        GATE["ClientRateGate (RPM/TPM)"]
        REDACT["SecretRedactor"]
    end
    subgraph Services["Services"]
        REG["LLMRegistry + Retry/ReplyOutcome"]
        DEB["debate-runtime + GuidedMergeStrategy"]
        MEM["memory-engine / Wiki-brain (Dexie + Orama)"]
    end
    subgraph Bus["Typed EventBus"]
        EV["llm:request / llm:chunk / debate:pause / debate:outcome"]
    end
    subgraph Panels["Panels"]
        INSP["Protocol Inspector Panel"]
        PRES["PresencePanel (16-state SVG)"]
        CHATP["Chat / Debate / Render Tree"]
    end

    LOCK --> MEM
    GATE --> REG
    REG --> REDACT --> EV
    DEB --> REG
    DEB --> EV
    EV --> INSP
    EV --> PRES
    EV --> CHATP
```

### 7.7. Полный список верифицированных компонентов Big-AGI

#### `src/modules/` (подтверждённые модули)
1. `src/modules/aix/` — унифицированный AI-стриминг (клиент, ретраер, адаптеры, парсеры, `ContentReassembler`).
2. `src/modules/beam/` — параллельный scatter/gather reasoning (`store-module-beam.tsx`, `store-beam_vanilla.ts`, `beam.scatter.ts`, `beam.gather.ts`, `BeamRay.tsx`, `BeamScatterPane.tsx`, `BeamGatherPane.tsx`).
3. `src/modules/blocks/` — парсинг и рендер блоков (`blocks.textparser.ts`, `blocks.types.ts`, `CustomMarkdownRenderer.tsx`, `RenderImageURL`, `RenderDangerousHtml`).
4. `src/modules/llms/` — абстракция вендоров, листинги моделей, `LLMParametersEditor.tsx`, `vendors/openrouter/`, `vendors/bedrock/`.
5. `src/modules/dblobs/` — Dexie-база для бинарных объектов.
6. `src/modules/trade/` — экспорт, импорт и дифф-бэкап (`ExportChats.tsx`, `ImportChats.tsx`, `BackupRestore.tsx`, `TradeModal.tsx`).
7. `src/modules/aifn/` — legacy ReAct-агент (`src/modules/aifn/react/react.ts`).
8. `src/modules/google/` — настройки ключей Google CSE (`store-module-google`).
9. `speex` *(подтверждён как модуль, точный путь директории не верифицирован)* — мультивендорный TTS (6 движков, CSF).

#### `src/apps/` (подтверждённые приложения)
1. `src/apps/chat/` — основной чат (`AppChat.tsx`, `editors/`, `store-app-chat`, `ChatDrawer.tsx`, `BlockPartToolInvocation.tsx`, `components/composer/`).
2. `src/apps/call/` — голосовой цикл Call (STT → LLM → TTS).
3. `src/apps/personas/` — персоны и пресеты (`store-app-personas.ts`).
4. `src/apps/news/` — лента обновлений (`news.data.tsx`).
5. `src/apps/settings-modal/` — модальное окно настроек.

#### `src/common/`, `src/server/`, `tools/` (подтверждённая инфраструктура)
1. `src/common/stores/llms/llms.parameters.ts`, `llms.service.types.ts`, `store-llms-domains_slice.ts`.
2. `src/common/stores/chat/chat.fragments.ts` (`DMessageToolInvocationPart`, `DMessageToolResponsePart`).
3. `src/common/layout/optima/` — адаптивный layout (`Drawer / Toolbar / Panel`).
4. `src/common/providers/single-tab/` — Web Locks Single-Tab guard.
5. `src/common/components/speechrecognition/` — `useSpeechRecognition.ts`, `WebSpeechApiEngine.ts`.
6. `src/server/trpc/trpc.router-edge.ts`, `trpc.router-cloud.ts`, `trpc.server.ts`.
7. `tools/jobs/` — `llm-registry-sync`, `llm-listing-checker`, `csf-cors-checker`.
8. `AI Inspector` и `AIX Protocol Lab` — подтверждены в README/Releases (точные пути не проиндексированы).

---

## Приложение: Пробелы верификации (Gaps)

Для честного продолжения работы перед возможной реализацией следует вручную проверить следующие файлы (в этой сессии они были недоступны для прямого чтения):

- Полный текст `LICENSE` и точные semver-диапазоны в `package.json` Big-AGI.
- Исходные файлы `beam.gather.ts` (промпты Fuse/Guided/Compare) и `blocks.textparser.ts` (актуальная версия на `main`).
- Точные пути и код **AI Inspector** и **AIX Protocol Lab**.
- Построчный аудит `egilyad/ai-os-new` (ветка `feat/component-registry-core`): текущая реализация `src/llm/*`, парсера блоков ответа, `Single-Tab` защиты и механизма экспорт/импорт.
