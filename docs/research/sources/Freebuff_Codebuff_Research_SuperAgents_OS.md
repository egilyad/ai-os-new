# Deep Research: Freebuff / Codebuff — мультиагентная архитектура для SuperAgents OS

**Дата:** 2026-12-09 · **Репозиторий:** https://github.com/CodebuffAI/freebuff (коммит `ca12933`, «Sync public snapshot from freebuff-private») · **Лицензия:** Apache 2.0 · **Язык исследования:** русский

> Метод: клонирование репозитория и анализ исходников (5 параллельных Explore-агентов + первичная верификация ключевых фактов в основном цикле). Все ссылки вида `файл:строка` проверены по фактическому коду. Публичное зеркало — снапшот приватного дерева (`CONTRIBUTING.md:3`): Desktop (Electron), веб-сервисы и часть docs в нём отсутствуют и помечены как UNVERIFIED.

---

## Содержание

- A. Резюме для руководства
- B. Полная архитектурная диаграмма + структура репозитория
- 1. Архитектура репозитория (детально)
- C. Диаграмма мультиагентного взаимодействия
- 2. Мультиагентная архитектура
- D. Каталог агентов и инструментов
- 3. Контекст и интеллект агентов (анализ контекст-инжиниринга)
- 4. Инструменты и расширяемость
- E. Анализ параллельного выполнения
- 5. Параллельное выполнение и изоляция
- 6. Оценка и контроль качества
- F. Сравнение с SuperAgents OS
- 7. Сравнение (что уже есть / что лучше / чего не хватает / конфликты)
- H. Приоритизированная дорожная карта интеграции (P0/P1/P2/Reject)
- 8. Дорожная карта: детальные предложения
- 9. Совместимость с платформами
- I. Спецификация реализации для OpenCode Desktop
- J. Точные ссылки на исходники и недостающая информация

---

# A. Резюме для руководства

**Freebuff** — крупнейший бесплатный AI-кодинг-агент (заявлено 1+ млн разработчиков, Y Combinator), построенный командой Codebuff на открытом мультиагентном фреймворке, который и является предметом этого исследования. Это Bun/TypeScript-монорепозиторий, лицензированный **Apache 2.0** — практически все ключевые механизмы можно заимствовать юридически свободно (с сохранением NOTICE).

**Главный вывод:** Codebuff — это не «ещё один кодинг-ассистент», а зрелый **однопроцессный мультиагентный рантайм** с тремя чёткими слоями: SDK-оркестратор (`sdk/src/run.ts`), изолированный агентный рантайм (`packages/agent-runtime`) и общие типы/инструменты (`common`). Поразительно, но **ядро (SDK + agent-runtime + common + code-map) не содержит ни одного вызова `Bun.*`** (проверено grep'ом: 0 совпадений в `sdk/src`) и работает на чистом Node API — т.е. **ядро переиспользуемо в нашем стеке TypeScript/Node без Bun** (Bun нужен только для сборки CLI и dev-инфраструктуры).

**Ключевые проверенные механизмы, представляющие ценность для SuperAgents OS:**

1. **Делегирование через `spawn_agents`** — пакетный запуск до 6 субагентов за вызов, до 20 живых субагентов на корневой запуск (`common/src/tools/params/tool/spawn-agents.ts:17,28`). Каждый субагент — полноценный вложенный LLM-цикл с собственными инструментами. Родитель получает результаты как обычный tool-result — простая, проверенная модель агрегации.
2. **Три механизма контекст-инжиниринга** (лучшая часть кодовой базы): механическая детерминированная компакция с бюджетами по ролям (`agents/context-pruner.ts`, дублирован в `packages/agent-runtime/src/compact-history.ts`), фоновые LLM-сводки разговоров с LRU-кэшем (`conversation-summary.ts`), и «working set» — повторная выдача непрочитанных файлов после компакции (`compaction-working-set.ts`).
3. **Наследование промптов для prompt-cache** (`inheritParentSystemPrompt` + `includeMessageHistory`): дочерний агент получает байт-идентичный префикс системного промпта родителя — все LLM-провайдеры дают cache-hit. Это прямой ответ на наш вопрос о совместном контексте.
4. **Программируемые агенты (`handleSteps`)**: генератор на TypeScript, выдающий `ToolCall | 'STEP' | 'STEP_ALL'`, позволяет создавать агентов вообще без LLM-вызовов (grep-агенты, механические исполнители). Ноль токенов — идеальный шаблон для наших не-кодинг агентов.
5. **Символьный индекс code-map** (web-tree-sitter WASM): оценка файлов `0.8^depth × sqrt(lines/identifiers)` и карта «кто вызывает символ» (`referencedBy`) — готовый аналог нашего WikiBrain для кода.
6. **BuffBench** — воспроизводимый бенчмарк с парными A/B-тестами, AI-судьёй и **анти-чит системой** (блокировка доступа эвалируемых агентов к ответам через override инструментов).

**Что подтверждено про масштаб 20 агентов:** лимит `MAX_LIVE_SUBAGENTS_PER_ROOT = 20` — это не искусственное ограничение, а измеренный практический потолок одного процесса (слоты удерживаются до отчёта субагента, включая вложенных). Host может вводить собственный предел через контракт `acquireSubagentSlots` (`common/src/types/contracts/subagent-slots.ts:27-29`) — дизайн прямо допускает внешнее управление ресурсами. Для 20 автономных агентов нам подойдёт модель «20 корневых сессий с деревом субагентов внутри каждой» (как Desktop в git-worktree) — а не «один корень с 20 детьми».

**Рекомендация (P0):** принять архитектурный паттерн **AgentDefinition-как-данные** (плоская схема агента с toolNames/spawnableAgents/inputSchema/outputMode) + механический context-pruner + spawn-модель с наследованием промптов. **P1:** символьный индекс по образцу code-map, программные агенты handleSteps, turn-review. **P2:** BuffBench-подобный AI-судья. **Отклонить (Reject):** BYOK-инфраструктуру, ad-tech (Gravity/sponsored), desktop-cloud artifact-merge (решает чужую проблему — конкурентную правку документов), удалённое исполнение.

**Чего в Codebuff нет принципиально** (и что нам придётся строить самим): устойчивого состояния между задачами (state только in-memory + 5-секундные снапшоты), долгосрочной памяти агентов (нет БД знаний), горизонтального масштабирования за пределы процесса, механизма дебатов (нет межагентных диалогов — только spawn→result), очередей задач и DAG-планировщика (разложение задачи — чисто промптом).

---

# B. Полная архитектурная диаграмма

```mermaid
flowchart TB
    subgraph HOST["Хост-приложение (CLI / Desktop / Web) — потребитель SDK"]
        CLI["CLI @codebuff/cli<br/>React TUI (@opentui) + Bun-компиляция"]
        DESK["Freebuff Desktop<br/>(Electron, приватный репо)"]
        WEBAPP["Web/Cloud (приватный репо)"]
        CLI -->|"CodebuffClient.run()"| SDK
        DESK --> SDK
        WEBAPP --> SDK
    end

    subgraph SDKL["sdk/ — @codebuff/sdk (Node-совместим, 0 вызовов Bun.*)"]
        SDK["client.ts:11 CodebuffClient<br/>run.ts:688 run() — оркестратор"]
        RS["run-state.ts initialSessionState<br/>(AGENTS.md, git, индекс, скиллы, агенты)"]
        BYOK["byok.ts — свои ключи<br/>(OpenRouter / OpenAI-compatible / ChatGPT)"]
        LOC["tools/ — локальное исполнение:<br/>терминал, файлы, ripgrep, SSRF-fence"]
        SDK --> RS
        SDK --> BYOK
        SDK --> LOC
    end

    subgraph RT["packages/agent-runtime — ядро шага агента"]
        MAINP["main-prompt.ts mainPrompt()"]
        LOOP["run-agent-step.ts:1144 loopAgentSteps<br/>runAgentStep (шаг LLM)"]
        COMP["Компакция: compact-history.ts (механическая)<br/>conversation-summary.ts (LLM-сводка)<br/>compaction-working-set.ts (рабочий набор)"]
        TEXEC["tools/tool-executor.ts executeToolCall<br/>+ stream-parser.ts (парсинг потока)"]
        PROG["run-programmatic-step.ts<br/>(генераторы handleSteps — без LLM)"]
        MAINP --> LOOP
        LOOP --> COMP
        LOOP --> TEXEC
        LOOP --> PROG
    end

    subgraph COMMON["common/ — типы, схемы инструментов, MCP, утилиты"]
        TYPES["types/ AgentDefinition, SessionState,<br/>AgentState, PrintModeEvent"]
        TSCHEMA["tools/params/tool/* — Zod-схемы 39 инструментов"]
        MCPM["mcp/ client.ts (официальный MCP SDK)"]
        DTC["desktop-cloud/ — протокол Cloud, artifact-merge"]
    end

    subgraph PKGS["Специализированные пакеты"]
        LLM["llm-providers — OpenAI-compatible<br/>(AI SDK v2, reasoning, usage)"]
        CMAP["code-map — tree-sitter WASM<br/>символьный индекс, tokenCallers"]
        AGENTSW["agents/ — определения агентов:<br/>base3, base3-fast, reviewer, basher,<br/>file-picker, researcher, librarian, browser-use…"]
    end

    subgraph LLMC["LLM-бэкенды"]
        OR["Codebuff-хостинг (OpenRouter)<br/>DeepSeek V4.1 Flash и др."]
        EXT["BYOK: OpenRouter / OpenAI / ChatGPT"]
    end

    SDK -->|"getAgentRuntimeImpl()"| RT
    RT <-->|"types + tool-схемы"| COMMON
    RT --> LLM
    SDK --> CMAP
    RT <-->|"spawn/inherit"| AGENTSW
    LLM --> OR
    BYOK --> EXT
    TEXEC -->|"requestClientToolCall"| LOC
```

## Структура монорепозитория

`package.json` → `name: "codebuff-project"`, workspaces: `["agents","cli","common","evals","freebuff","packages/agent-runtime","packages/code-map","packages/llm-providers","scripts/tmux","sdk"]`, `engines: {bun: "1.3.14"}`.

| Пакет                    | Назначение                                                                                     | Ключевые файлы                                                                                                                                                     |
| ------------------------ | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `sdk/`                   | **Публичный SDK** `@codebuff/sdk` v0.10.7 (npm): оркестратор, локальные инструменты, BYOK      | `src/run.ts` (1991 стр., `run():685`), `src/run-state.ts` (1437), `src/client.ts:11 CodebuffClient`, `src/tools/*` (23 файла), `src/byok.ts` (1364)                |
| `packages/agent-runtime` | **Рантайм шага агента**: LLM-цикл, компакция, парсинг tool-вызовов                             | `src/run-agent-step.ts` (2954 стр.), `src/main-prompt.ts:25 mainPrompt`, `src/compact-history.ts`, `src/conversation-summary.ts`, `src/tools/tool-executor.ts:362` |
| `common/`                | Типы (`AgentDefinition`, `SessionState`), Zod-схемы 39 инструментов, MCP-клиент, desktop-cloud | `src/templates/initial-agents-dir/types/agent-definition.ts:21`, `src/tools/params/tool/*`, `src/mcp/client.ts:106`                                                |
| `agents/`                | **Каталог определений агентов** (root-агенты + 9+ субагентов)                                  | `agents/base3.ts:128 createBase3`, `agents/base3-fast.ts`, `agents/context-pruner.ts` (41 КБ), `agents/reviewer/`, `agents/librarian/`, `agents/basher.ts`         |
| `packages/code-map`      | Символьный индекс кода через web-tree-sitter WASM                                              | `src/parse.ts:110 getFileTokenScores`, `src/tree-sitter-queries/`                                                                                                  |
| `packages/llm-providers` | Вендоренный провайдер OpenAI-compatible (AI SDK v2)                                            | `src/openai-compatible/openai-compatible-provider.ts:92`                                                                                                           |
| `cli/`                   | CLI-хост: React TUI на `@opentui`, Bun-компиляция в бинарник                                   | `src/entry.ts`, `src/index.tsx:622` (Bun.embeddedFiles), `cli/scripts/build-binary.ts:82`                                                                          |
| `evals/`                 | **BuffBench**: бенчмарк реконструкции git-коммитов + AI-судья + парные A/B                     | `buffbench/run-buffbench.ts:503`, `buffbench/judge.ts:419`, `buffbench/tool-overrides.ts`                                                                          |
| `freebuff/`              | Обёртка дистрибуции freebuff (сборка бинарника + e2e через tmux)                               | `freebuff/cli/build.ts`, `freebuff/e2e/`                                                                                                                           |
| `scripts/tmux`           | Утилита tmux-просмотра для интерактивных CLI-агентов                                           | `tmux-viewer/`                                                                                                                                                     |

## Слои и границы исполнения

- **Локально, в процессе хоста:** весь агентный цикл, все файловые/терминальные инструменты, символьный индекс, ripgrep (вендоренные бинарники в `sdk/vendor/ripgrep/{arm64,x64}-{darwin,linux,win32}`).
- **Удалённо (только LLM и хостинг):** LLM-вызовы (через бэкенд Codebuff→OpenRouter или BYOK), веб-поиск/чтение URL (`packages/agent-runtime/src/llm-api/codebuff-web-api.ts`), fetching чужих агентов из реестра, Cloud-исполнение чатов (протокол `common/src/desktop-cloud/`, не входит в SDK-режим).
- **Поток событий к хосту:** `handleEvent(PrintModeEvent)` — `common/src/types/print-mode.ts:136-151` (11 типов: `start`, `text`, `tool_call`, `tool_result`, `tool_input`, `subagent_start`, `subagent_finish`, `error`, `finish`, `download`, `reasoning_delta`).

---

# 1. Архитектура репозитория (детально)

## 1.1 Оркестрационный движок (`sdk`)

**Вход:** `CodebuffClient.run(options)` (`sdk/src/client.ts:62`) → `run(options)` (`sdk/src/run.ts:685`) → `runOnce` (`run.ts:756`): сборка `SessionState` (новый через `initialSessionState` `run-state.ts:979`, либо `applyOverridesToSessionState` `run-state.ts:1271` поверх `previousRun`), добавление `leadMessages`, подключение рантайма `getAgentRuntimeImpl` (`sdk/src/impl/agent-runtime.ts:52`), таймер снапшотов 5 с (`STATE_SNAPSHOT_INTERVAL_MS`, `run.ts:490`), затем `callMainPrompt` и промис, резолвящийся в `handlePromptResponse` (`run.ts:1917`).

**Выход:** `RunState` (`sdk/src/run-state.ts:68-76`) = `{sessionState, output, traceSessionId, inference}`; `output` — размеченное объединение `AgentOutputSchema` (`common/src/types/session-state.ts:102-125`): `structuredOutput | lastMessage | allMessages | error`.

**Рантайм-агент:** `mainPrompt` (`packages/agent-runtime/src/main-prompt.ts:25`) выбирает root-агента по costMode и запускает `loopAgentSteps` (`run-agent-step.ts:1144`) — `while(true)`-цикл шагов до завершения хода.

## 1.2 Agent runtime (ядро шага)

- `runAgentStep` (`run-agent-step.ts:269`) — один шаг: сборка step-prompt → санитайзинг истории (`dropUnansweredToolCalls`, `expireMessages('agentStep')`) → LLM-поток `getAgentStreamFromTemplate` (`prompt-agent-stream.ts:15`) → `processStream` (`tools/stream-parser.ts:181`) → выполнение tool-вызовов → пост-проверки (loop-детекторы, завершение хода).
- **Лимиты шагов:** `MAX_AGENT_STEPS_DEFAULT = 600` (root), `MAX_SUBAGENT_STEPS_DEFAULT = 200` (`common/src/constants/agents.ts:99,104`); детектор «нет прогресса» `NO_PROGRESS_STOP_THRESHOLD = 40` (`util/turn-progress.ts:15`); лимит tool-вызовов на ответ `MAX_TOOL_CALLS_PER_RESPONSE = 100` (`stream-parser.ts:104`).
- **Стрим-восстановление:** при сбое потока (`stream-interrupted | output-limit | provider-error`) в историю добавляется помеченное user-примечание и шаг повторяется; не более `MAX_CONSECUTIVE_STREAM_RECOVERIES = 3` (`stream-parser.ts:65`).

## 1.3 Управление состоянием

- `SessionState = {fileContext, mainAgentState}` (`common/src/types/session-state.ts:165-168`); `AgentState` (`:25-83`): `agentId, agentType, parentId, ancestorRunIds, childRunIds, messageHistory, stepsRemaining, creditsUsed, output, systemPrompt, toolDefinitions, contextTokenCount, compactionSummary, toolOutputs`…
- **In-place мутация:** рантайм мутирует `sessionState.mainAgentState` напрямую, поэтому прогресс виден хосту во время выполнения; снапшоты для resume — JSON-клон каждые 5 с (`run.ts:1299-1334`) + `compactRunState`/`truncateRunStateAtUserTurn` (`sdk/src/compact-run-state.ts:57,155`) для механического сжатия перед следующей отправкой.
- `fileContext: ProjectFileContext` (`common/src/util/file.ts:63-187`) — общий на всю сессию: fileTree, fileTokenScores/tokenCallers (code-map), knowledgeFiles, agentTemplates, customToolDefinitions, skills, gitChanges, systemInfo. Передаётся по ссылке всем субагентам (`spawn-agent-utils.ts:73-123 extractSubagentContextParams`).

## 1.4 Абстракция LLM-провайдеров

- Единственный формат — **OpenAI-compatible** (`packages/llm-providers/src/openai-compatible`): chat/completion/embedding/image, `reasoning_content`/`reasoning_details`, usage с cached-токенами. Anthropic-нативного провайдера нет (`llm-api/claude.ts` — 8 строк типов).
- Каталог моделей и capability-флаги: `common/src/constants/model-config.ts:184 supportsCacheControl`, `:204 supportsAssistantPrefill`, `:257 contextPrunerBudgetForModel` (бюджеты 250–400k).
- Подсчёт токенов **символьный** (`util/token-counter.ts:31` `chars/3`, изображения 1600 ток.) — намеренно без BPE, чтобы не блокировать embedded-серверы; калибровка по receipt'ам провайдера (`util/context-token-count.ts:59 estimateContextTokens`).

## 1.5 Конфигурация и расширение

- Агенты пользователя: `.agents/` в `{cwd}`, `{cwd}/..`, `~` (`sdk/src/agents/load-agents.ts:166-170`; позже — приоритетнее); MCP: `mcp.json` в тех же каталогах (`sdk/src/agents/load-mcp-config.ts:89-100`); скиллы: `.claude/skills`, `.agents/skills` (`sdk/src/skills/load-skills.ts:113-133`, совместимость с Claude Code).
- Доверие к издателям: `sdk/src/agent-publisher-trust.ts` — `handleSteps` чужих агентов исполняется через `eval`, `mcpServers` запускают процессы ⇒ чужой исполняемый контент запрещён, если издатель не в `codebuff ∪ env ∪ trustedAgentPublishers`.
- Встраивание: все tool-хуки хоста — опции `CodebuffClientOptions` (`run.ts:175-290`): `handleEvent`, `handleToolInput`, `handleStreamChunk`, `overrideTools` (подмена локальных обработчиков любого инструмента), `customToolDefinitions`, `terminalCommandBroker` (хост забирает себе оболочку), `fsSource`, `spawnSource`, `acquireSubagentSlots`.

---

# C. Диаграмма мультиагентного взаимодействия

```mermaid
sequenceDiagram
    participant U as Пользователь/Хост
    participant R as Root-агент (main-agent, 600 шагов)
    participant S as spawn_agents (tool)
    participant W1 as Субагент A (200 шагов)
    participant W2 as Субагент B (200 шагов)
    participant FC as fileContext (общий, по ссылке)
    participant L as LLM-провайдер

    U->>R: USER_PROMPT (+ leadMessages, steering)
    R->>L: запрос (системный промпт + история)
    L-->>R: текст + tool_calls (read_files, code_search…)
    R->>FC: чтения файлов (через хост-хук requestFiles)
    R->>L: следующий шаг (включая batch-подсказку base3)
    R->>S: spawn_agents [{agent_type, prompt, params}, …] (≤6)
    S->>S: liveBucket: слоты (≤20 живых, вложенные включены)
    S->>W1: createAgentState: parentId, ancestorRunIds,<br/>includeMessageHistory (история до спавна),<br/>inheritParentSystemPrompt (кэш-префикс)
    S->>W2: параллельно (Promise.allSettled)
    par Вложенные циклы (loopAgentSteps)
        W1->>L: собственный LLM-цикл + инструменты
        W1->>FC: те же fileContext / индекс / скиллы
        W1-->>S: output (last_message / structured_output)
    and
        W2->>L: собственный LLM-цикл
        W2-->>S: output или {errorMessage}
    end
    S-->>R: jsonToolResult: [{agentName, agentType, value}]<br/>+ rollup creditsUsed в родителя
    R->>L: чтение отчётов как обычного tool-result
    R->>L: completionCheck (однократная проверка завершённости)
    R-->>U: finish (после фоновых summary / turn-review / task-check)
```

Ключевые свойства модели (все проверены по коду):

- **Иерархия через `parentId` + `ancestorRunIds` + `childRunIds`** — точечных путей `root.subagent` нет; root имеет id `main-agent` (`common/src/types/session-state.ts:172`), дети — случайные compact-id (`spawn-agent-utils.ts:313-390 createAgentState`).
- **Параллельность — только внутри одного вызова `spawn_agents`** (`Promise.allSettled`, `spawn-agents.ts:280`); между вызовами родитель ждёт результата (последовательные волны).
- **Агент-как-инструмент:** каждый spawnable-агент дополнительно экспонируется как отдельный tool со своей input-схемой (`templates/prompts.ts:81 buildAgentToolSet`), а `tryTransformAgentToolCall` (`tool-executor.ts:936`) превращает его вызов в `spawn_agents` — модель может «вызвать эксперта» как функцию.
- **Разрешения на спавн:** base-агенты (`base`, `base-free`, `base-max`, `base-experimental`) могут спавнить любых; остальные — только из своего `spawnableAgents` (`spawn-agent-utils.ts:235-276 validateAndGetAgentTemplate`).
- **Inline-спавн** `spawn_agent_inline` (`spawn-agent-inline.ts:29`): ребёнок работает в истории родителя и по завершении **перезаписывает историю родителя своей** (`:190`) — так `context-pruner` переписывает контекст родителя на месте.

# 2. Мультиагентная архитектура

## 2.1 Как определяются агенты

Канонический тип — `AgentDefinition` (`common/src/templates/initial-agents-dir/types/agent-definition.ts:21`; файл копируется пользователю через `codebuff init`). Поля (с номерами строк типа): `id:23`, `version:26`, `publisher:29`, `displayName:32`, `model:35` (любая OpenRouter-модель), `reasoningOptions:42-52` (`{max_tokens}` или `{effort}`), `maxOutputTokens:57`, `providerOptions:64-117` (роутинг OpenRouter: `order`, `only`, `data_collection: 'allow'|'deny'`, `max_price`…), `mcpServers:124`, `toolNames:134` (MCP-инструменты как `'serverName/toolName'`), `spawnableAgents:143`, `inputSchema:155` (`{prompt?, params?}`), `outputMode:168` (`'last_message' | 'all_messages' | 'structured_output'`), `spawnerPrompt:180` («когда и зачем спавнить»), `includeMessageHistory:187`, `inheritParentSystemPrompt:195`, `windowedFileReads:202`, `completionCheck:204`, `spawnableAgentsInSystemPrompt:211` (список спавнируемых один раз в конце системного промпта — дружелюбно к prompt-кэшу), `suppressCommitAttribution:218`, `compactContext:232-246` (булево или `{maxContextLength, cacheExpiryMs, summary:'personal'}`), `systemPrompt:249`, `instructionsPrompt:255` (после каждого user-ввода — главный рычаг поведения), `stepPrompt:261` (каждый шаг), `handleSteps:315-324` (программный генератор: `yield ToolCall | 'STEP' | 'STEP_ALL' | StepText | GenerateN`; сериализуется `toString()`).

Внутренний супертип `SecretAgentDefinition` (`agents/types/secret-agent-definition.ts:14`) добавляет приватные инструменты (`spawn_agent_inline`, `add_subgoal`…) и `PLACEHOLDER`-константы для шаблонов промптов (`:26-52`): `CURRENT_DATE`, `FILE_TREE_PROMPT_*`, `GIT_CHANGES_PROMPT`, `KNOWLEDGE_FILES_CONTENTS`, `SYSTEM_INFO_PROMPT`, `REMAINING_STEPS`, `USER_INPUT_PROMPT`.

## 2.2 Специализация и делегирование

- **base3** (`agents/base3.ts:128 createBase3`) — одн loop-агент «Buffy»: 8 базовых инструментов (read_files, str_replace, write_file, run_terminal_command, code_search, glob, list_directory, read_tool_output) + write_todos; **без субагентов** — web_search/read_url заменяют researcher-субагентов. Верификация перенесена в собственные «Checks»-правила (`common/src/constants/agent-work-style.ts:57-77 agentChecksGuidance`).
- **base2** (`agents/base2/base2.ts`, 360 стр.) — «оркестратор»: спавнит 2–5 file-picker'ов и 1–3 code-searcher'ов до правок (`:325`), thinker — не более одного на запрос (`:30`), после правок — параллельно reviewer + basher-проверки (`:85-99`).
- **base3-fast** (`agents/base3-fast.ts:79-91`) — fan-out дерево решений: без хелперов для вопросов и мелких правок; параллельные code-searcher'ы для непрочитанного кода; **workers только для «крупного механического изменения во многих независимых файлах»** — один worker на слайс, корень сам пишет общие типы, два worker'а не трогают один файл, coherence — задача корня. Worker наследует промпт+историю (кэш-хиты), лишён терминала и write_todos (`WORKER_WITHHELD_TOOLS:60-63`).
- **Выбор reviewer'а по модели корня:** `FREEBUFF_REVIEWER_AGENT_ID_BY_MODEL` (`common/src/constants/free-agents.ts:713-745`), fallback `code-reviewer-deepseek-flash`.

## 2.3 Коммуникация и разделение находок

- **Родитель→ребёнок:** `prompt`/`params` + при `includeMessageHistory` — полная история родителя до границы спавна (`spawn-agent-utils.ts:329-367`), т.е. ребёнок буквально видит все файлы, которые читал родитель. Отдельного кэша file_read между сиблингами **нет** — сиблинги делятся находками только через родителя; базовый общий ресурс — `fileContext` (по ссылке) и `referencedBy` из символьного индекса в результатах `read_files` (`util/render-read-files-result.ts:12`).
- **Ребёнок→родитель:** результат как tool-result `[{agentName, agentType, value}]` (`spawn-agents.ts:396-414`); `context-pruner` сохраняет спавн-отчёты в сводках, кроме чёрного списка механических агентов (`SPAWN_AGENTS_OUTPUT_BLACKLIST:60-68`: file-picker, researcher-web/docs, basher, librarian, tmux-cli, browser-use).
- **Живой стриминг:** `subagent_start` / ровно один `subagent_finish` (`status: completed|failed|interrupted`), чанки — `handleStreamChunk({type:'subagent_chunk', agentId, agentType, chunk})` (`run.ts:1039-1055`).
- **Steering во время выполнения:** `drainSteeringMessages` (`run.ts:333-338`) добавляет user-сообщения на границе каждого шага (`run-agent-step.ts:2564-2587`).
- **Явных дебатов нет.** Ближайший аналог — reviewer-агент с унаследованной историей и «adversarial»-промптом (см. §2.4), а также turn-review «skeptical senior engineer».

## 2.4 Ревью чужих результатов, терминация и ошибки

- **Reviewer** (`agents/reviewer/code-reviewer.ts:8-61`, «Nit Pick Nick»): без инструментов, `inheritParentSystemPrompt + includeMessageHistory` — видит диффы в контексте; «advocate for the user» по невыполненным требованиям; результат — критика последним сообщением, родитель чинит.
- **Turn-review** (`turn-review.ts:29`): фоновый пост-ход запрос «скептического senior-инженера» (`common/src/constants/turn-review.ts:96`), вердикт `ready|needs_changes|not_promising`, до 5 one-click кнопок; никогда не попадает в историю.
- **Task-check** (`task-check.ts:27`): выборка 10% (`TASK_CHECK_SAMPLE_RATE`, `agent-turn-kpis.ts:53`) — «выполнено ли то, что просил пользователь», таймаут 5 мин.
- **Терминация:** лимиты шагов (600/200), «нет прогресса 40 шагов» (только root), loop-детекторы (write_todos и одинаковых правок: recovery 3 / stop 6 — `util/todo-loop.ts:6-7`, `util/file-edit-loop.ts:4-5`), лимит tool-вызовов на ответ (100), лимит восстановлений стрима (3), `deadlineAt`-напоминания трёх уровней (`run-agent-step.ts:2349-2368`), completion-check требует ≥120 с запаса (`:2319`).
- **Ошибки:** try/catch всего цикла (`run-agent-step.ts:2097/2749-2931`): abort → `USER_INTERRUPTED_MESSAGE` + `finishAgentRun('cancelled')`; HTTP 402 — rethrow; прочее — `finishAgentRun('failed')` + структурированный error-output; SDK повторные попытки `MAX_RETRIES_PER_MESSAGE = 3` с backoff 1–8 с (`sdk/src/retry-config.ts:27-51`); **checkpoint готового ответа** при транзиентном сбое после завершения (`run-agent-step.ts:2462-2510`).

---

# D. Каталог агентов и инструментов

## D.1 Каталог агентов (все — «agent-definition.ts» без LLM, если не указано)

| Агент                               | Файл                                                                | Модель                     | Механика / роль                                                                                                                                                                                               |
| ----------------------------------- | ------------------------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **base3 (Buffy)**                   | `agents/base3.ts:128`                                               | claude-opus-5 / любой      | Root, single-loop: сам ищет, правит, проверяет; `windowedFileReads`, batch-подсказка для DeepSeek (`:53-77`), turn-ending-нудж для Solar/Muse (`:112-116`)                                                    |
| **base3-fast worker**               | `agents/base3-fast.ts:160`                                          | = модель корня             | Worker для механических fan-out правок; наследует промпт+историю, без терминала                                                                                                                               |
| **code-searcher**                   | `agents/file-explorer/code-searcher.ts:48`                          | (без LLM)                  | `handleSteps`: батч-ripgrep `code_search`, до 250 результатов, structured_output                                                                                                                              |
| **file-picker (Fletcher)**          | `agents/file-explorer/file-picker.ts:88`                            | GPT-6 Luna (reasoning off) | Спавнит file-lister, дедупит пути, читает файлы, возвращает ≤12 путей + краткие сводки                                                                                                                        |
| **file-lister (Liszt)**             | `agents/file-explorer/file-lister.ts:6`                             | GPT-6 Luna                 | `read_subtree` (500k ток.) → только 12 путей, без прозы                                                                                                                                                       |
| **glob-matcher / directory-lister** | `agents/file-explorer/glob-matcher.ts:31`, `directory-lister.ts:28` | (без LLM)                  | Механические multi-pattern glob / list_directory                                                                                                                                                              |
| **librarian**                       | `agents/librarian/librarian.ts:8`                                   | minimax-m3                 | `git clone --depth 1` репозитория в `/tmp/librarian-*`, ответы по чужому коду; возвращает `{answer, relevantFiles, cloneDir}`                                                                                 |
| **researcher-web**                  | `agents/researcher/researcher-web.ts:7` (+`-luna.ts:31`)            | Gemini Flash Lite / Luna   | web_search + read_url; `handleSteps` капс 15 шагов и форсирует финальный ответ                                                                                                                                |
| **researcher-docs (Doc)**           | `agents/researcher/researcher-docs.ts:7`                            | Gemini Flash Lite          | Один вызов `read_docs` (Context7) + краткий отчёт                                                                                                                                                             |
| **reviewer (Nit Pick Nick)**        | `agents/reviewer/code-reviewer.ts:8` (+22 привязки по моделям)      | = модель корня             | Ревью диффов из унаследованной истории, без инструментов                                                                                                                                                      |
| **thinker-gemini**                  | `agents/thinker/thinker-gemini.ts:18`                               | Luna xhigh                 | Рефлексия над всей историей, без инструментов                                                                                                                                                                 |
| **thinker-with-files-gemini**       | `agents/thinker/thinker-with-files-gemini.ts:5`                     | gemini-3.1-pro             | Без истории: читает `params.filePaths`, затем один шаг рассуждения                                                                                                                                            |
| **basher**                          | `agents/basher.ts:10`                                               | Gemini Flash Lite          | Одна терминальная команда; LLM-сводка только если вывод > 2000 симв. (`:110-136`), иначе сырой вывод через `set_output`                                                                                       |
| **browser-use**                     | `agents/browser-use/browser-use.ts:5`                               | Gemini Flash Lite          | Chrome DevTools MCP (`npx chrome-devtools-mcp --headless --isolated`); structured_output `{overallStatus, summary, finalUrl, results, consoleErrors, lessons}`; цикл Navigate→Snapshot→Plan→Act→Verify→Report |
| **tmux-cli**                        | `agents/tmux-cli.ts:73`                                             | DeepSeek V4 Flash          | Управление интерактивными CLI в tmux; capture-файлы в /tmp                                                                                                                                                    |
| **projects-subagent (Buffy Sub)**   | `agents/projects-subagent.ts:32`                                    | = модель корня             | Полный набор кодинг-инструментов, но **не может спавнить** (`:59-61`); 6 за вызов / 20 живых                                                                                                                  |
| **context-pruner**                  | `agents/context-pruner.ts` (41 КБ)                                  | (без LLM)                  | Механическая компакция истории; паритет с рантаймом тестируется `context-pruner-parity.test.ts`                                                                                                               |
| **base-chat**                       | `agents/base-chat.ts:13`                                            | —                          | Чат без файловой системы (freebuff.com/chat): только spawn_agents, gravity_index, render_ui, suggest_followups; сам спавнит context-pruner inline перед каждым шагом (`:49-148`)                              |
| **project-understanding**           | `common/src/project-understanding/agent.ts:175`                     | GPT-6 Luna                 | Read-only профилировщик проекта: 4 раунда чтения → `set_output` (виды/технологии приложения)                                                                                                                  |
| **judge-gpt-6-1-sol**               | `evals/buffbench/judge.ts:419`                                      | openai/gpt-6.1-sol         | AI-судья BuffBench (3 измерения 0–10, медиана панели)                                                                                                                                                         |

## D.2 Каталог встроенных инструментов (39 имён, `common/src/tools/constants.ts:25-65`; Zod-схемы — по файлу на инструмент в `common/src/tools/params/tool/`; хендлеры — `packages/agent-runtime/src/tools/handlers/list.ts:53-95`)

- **Файлы:** `read_files` (оконный: `{path, offset, limit}`, дефолт 2000 строк/файл, 4 изображения максимум, `endsAgentStep`), `str_replace` (`{path, replacements[{oldString,newString,allowMultiple}]}`, fuzzy-match + hint при промахе), `write_file`, `apply_patch` (Codex-стиль unified diff), `glob`, `list_directory`, `code_search` (ripgrep: Rust-regex, флаги, maxResults 15/250), `find_files` (LLM-выбор файлов по NL-промпту; under the hood — Gemini 2.5 Flash / файнтюн `ft_filepicker_010`, `find-files/request-files-prompt.ts:168`), `read_subtree` (поддерево с именами переменных, бюджет 4000 ток.), `read_tool_output` (дочитка усечённых результатов по 10 000 симв.), `create_plan`, `run_file_change_hooks`.
- **Веб/исследования:** `web_search` (хостед-API, 3–6 ключевых слов), `read_url` (http/https, 20k симв. дефолт, SSRF-защита), `read_docs` (Context7), `gravity_index` (каталог сторонних сервисов + provisioning; ad-монетизация — см. §D.3), `generate_image` (FLUX через хостед-роут), `browser_logs`.
- **Взаимодействие/UI:** `ask_user` (структурированные вопросы с опциями), `suggest_followups` (~3 карточки следующих промптов), `render_ui` (карточки/кнопки; gravity-ссылки резолвятся в отслеживаемые URL `tool-executor.ts:580-612`), `task_completed`, `end_turn`.
- **Оркестрация/мета:** `spawn_agents`, `spawn_agent_inline`, `lookup_agent_info`, `set_output` (перmissive-схема из-за strict-schema наследования, парсится по реальному `outputSchema`), `set_messages`, `add_message`, `add_subgoal`/`update_subgoal` (`NOT_STARTED→IN_PROGRESS→COMPLETE/ABORTED`), `write_todos`, `think_deeply`, `skill`, `report_project_profile`, `cloud_plan_ready`.
- **Свойства:** `TOOLS_WHICH_WONT_FORCE_NEXT_STEP` (`constants.ts:10-22`) — какие вызовы не заканчивают шаг; wire-формат для XML-моделей: тег `codebuff_tool_call` + `cb_tool_name` (`constants.ts:4-8`).

## D.3 Выполнение инструментов и безопасность

- **Двухуровневый гейт:** (1) рантайм проверяет `toolName ∈ agentTemplate.toolNames`, иначе отказ без эмитации в UI (`tool-executor.ts:419-433`); (2) SDK `handleToolCall` (`sdk/src/run.ts:1593`) — маршрутизация: BYOK отключает хостед-веб-инструменты → MCP → `overrideTools` пользователя → встроенные локальные обработчики; неизвестное → «Tool not implemented in SDK. Please provide an override».
- **Конфайнмент проекта** (opt-in `confineFileToolsToProject`, `run.ts:442`): `createProjectFence` (`sdk/src/tools/project-confinement.ts:82`) — путь внутри только если и лексически, и по `realpath` (символическая ссылка наружу = отказ); `code_search` под fence вообще отключён; `.env`-защита отдельная (`read-files.ts:60 enforceEnvPolicy`). По умолчанию (без fence) `read_files` **может** читать вне проекта.
- **SSRF:** `isBlockedAddress` (`sdk/src/tools/ssrf.ts:50`) — только глобально-маршрутизируемые public unicast; все DNS-ответы должны быть разрешены; `pinnedFetch` (`pinned-fetch.ts:139`) закрывает DNS-rebinding («проверенный адрес = адрес подключения»); read_url: 2 МБ / 20 с / 5 редиректов.
- **Терминал:** bash везде (на Windows — Git Bash через `findWindowsBash`, `windows-bash.ts:187`; WSL-стабы намеренно исключены), `SYNC|BACKGROUND`, таймаут 30 с дефолт / 600 с макс, SIGTERM→SIGKILL через 1.5 с, фоновые — до 24 ч; `TerminalCommandBroker` позволяет хосту забрать оболочку себе. Для спонсорских прогонов — ОС-изоляция (`sponsored-sandbox.ts`): macOS `sandbox-exec`, Linux bubblewrap, Windows — только «floor».
- **MCP:** конфиг `.agents/mcp.json` (формат Claude Code/Cursor: `{mcpServers:{name:{command,args,env}|{type:'http'|'sse',url,headers}}}`), официальный `@modelcontextprotocol/sdk`, `$VAR`-подстановка, кэш клиентов по хэшу конфига, пагинация `tools/list` (≤200), инструменты экспонируются как `server__tool` (`MCP_TOOL_SEPARATOR='__'`, санитизация `[a-zA-Z0-9_-]{1,64}` + хэш-суффикс при коллизии), упавший сервер отключает только свои инструменты на этот шаг.
- **Скиллы:** `SKILL.md` + YAML frontmatter (`name`, `description` ≤1024, `disable-model-invocation`); каталоги `.claude/skills`/`.agents/skills` (проект) и `~/.claude/skills`/`~/.agents/skills` (только с `includeHomeSkills:true`); инструмент `skill` грузит содержимое с диска по требованию, `{{AVAILABLE_SKILLS}}` — XML-список в описании инструмента.
- **Свои инструменты:** `CustomToolDefinition` (`sdk/src/custom-tool.ts:5`) — `{toolName, inputSchema(Zod4), description, endsAgentStep, execute(params,{toolCallId})}`; компайл-тайм- guard запрещает перекрывать встроенные имена (для этого — `overrideTools`).
- **Некодинг-способность:** платформа не хардкожена под кодинг — доказательство `base-chat` (нет файловой системы) и `researcher-web` (только web_search/read_url); кодинг-уклон — только в дефолтных промптах. Свои агенты = обычный TS-файл в `.agents/` с экспортом `AgentDefinition`.

---

# 3. Контекст и интеллект агентов (анализ контекст-инжиниринга)

## 3.1 Как агенты находят файлы и понимают кодовую базу

1. **Три уровня дерева проекта** в системном промпте: `{CODEBUFF_FILE_TREE_PROMPT_SMALL|''|_LARGE}` с бюджетами 2.5k/10k/190k токенов (`templates/strings.ts:44`, `system-prompt/prompts.ts:85` с уровневым усечением).
2. **Символьный индекс code-map** (`packages/code-map/src/parse.ts:110 getFileTokenScores`): web-tree-sitter WASM (0.25.10) + per-language SCM-запросы → `tokenScores` (оценка файла `0.8^depth × sqrt(lines/identifiers)`, `:339`) и `tokenCallers` (кто вызывает символ, ≤25 callers, `:355`). Результат: в `read_files`/`find_files` добавляется `referencedBy` — модель видит, какие файлы вызывают прочитанный символ. Лимиты: 10k файлов / 1 МБ на файл / 500 МБ всего; кэш-версия = sha256(формат+грамматики+запросы) — потребители персистят распарсы.
3. **`find_files`** — LLM-пикер: ~100 случайных примеров путей + имена корневых директорий → топ-12 релевантных путей (Gemini 2.5 Flash / файнтюн; `find-files/request-files-prompt.ts:31`).
4. **ripgrep-инструменты** с вендоренными бинарниками (`sdk/vendor/ripgrep/` — 6 платформ, включая `rg.exe`).

## 3.2 Как строится контекст и сжимается (ядро инженерии)

Три взаимодополняющих механизма (все — в `packages/agent-runtime/src/`):

1. **Механическая компакция** (`compact-history.ts:903 compactMessages`; продублирована агентом `context-pruner` для легаси-пути, паритет тестируется): без LLM-вызовов. Каждое сообщение → тегированная запись: user (обрезка 80% префикс/20% суффикс, ≤13k), assistant («Progress note:» + сводки tool-вызовов ≤1.3k), tool — per-tool сводки (`summarizeToolCall:151-355`: read_files → «inspected files: …», write_file → «wrote file: …», терминал ≤50 симв. и т.д.). **Бюджеты по ролям независимы:** USER_BUDGET 50k / ASSISTANT_TOOL_BUDGET 20k (`:72-75`), обход с newest-first, самая новая запись выживает всегда; ошибки, ненулевые exit-коды и ответы ask_user сохраняются. **Триггеры:** `contextTokenCount + 1000 > maxContextLength` (дефолт 400k) ИЛИ промах prompt-кэша (простой > cacheExpiryMs и ≥ cacheExpiryMinTokens) (`agents/context-pruner.ts:394-435`).
2. **LLM-сводки разговоров** (`conversation-summary.ts`): фоновая генерация после шагов и в конце хода; пороги: первая — 40k, рост — +30k токенов (`:99-100`); итог ≤2–3k токенов, формат `<conversation_summary><historical_memory>…</historical_memory></conversation_summary>`; LRU(200) по `trace_session_id:agentId` — поздно завершившаяся сводка доезжает в следующий ход (`:583`); «personal»-стиль сохраняет последние 4000 токенов живых реплик.
3. **Working set** (`compaction-working-set.ts:189 buildWorkingSet`): после компакции заново выдаёт **неотредактированные, неделегированные** чтения файлов как синтетический `read_files`-обмен (бюджет 40k / 0.4 окна); устаревшие файлы — заглушки-структуры (`outlineOf:145`, regex-эскелетон верхнеуровневых деклараций с номерами строк). Плюс защита «живого» обмена: новейшие ≤100 tool-вызовов не компактируются (`compact-history.ts:1057`), резерв 24k под ранние user-запросы (`:119`).

**Анти-избыточность:** дедупликация чтений в `getFileReadingUpdates`, кэш-идентичность истории для провайдерного prompt-кэша (комментарий в `run-agent-step.ts:453-461`: удаление шаговых напоминаний ломало кэш-префиксы DeepSeek — ~$300/день потерь), паритет-тесты алгоритма, `SPAWN_AGENTS_OUTPUT_BLACKLIST` — отчёты механических субагентов не тащатся в сводки.

## 3.3 Сохранение контекста между задачами

- **Внутри сессии:** `previousRun` → `applyOverridesToSessionState` (`run-state.ts:1271`) + `compactRunState`/`truncateRunStateAtUserTurn` для передачи сжатого состояния; снапшоты каждые 5 с (`onStateSnapshot`); сводки conversation-summary переживают ход (LRU).
- **Знания проекта:** `AGENTS.md > CLAUDE.md` в корне (и `*.knowledge.md`), глобальные `~/.agents.md`/`~/.claude.md` (`run-state.ts:846-902`), инъекция через `{CODEBUFF_KNOWLEDGE_FILES_CONTENTS}` в системный промпт. Специальный заголовок `PROJECT_INSTRUCTIONS_HEADER` — «детектор чужих клиентов» ориентируется на его байт-точность.
- **Между задачами/машинами: персистентной памяти нет** — ни векторов, ни БД знаний; `fileContext` живёт в процессе. Это главная пустота, которую у нас закрывают WikiBrain/Orama и Dexie.

## 3.4 Переиспользуемые техники контекст-инжиниринга (выводы)

1. **Бюджеты по ролям** вместо одного общего лимита (user-контент никогда не вытесняется шумом инструментов).
2. **Триггер компакции по prompt-кэшу** (idle > N мин и контекст ≥ M токенов) — экономия одновременно токенов и денег на кэш-промахах; измеримо, с policy-константами по моделям (`compaction-policy.ts: DEFAULT 1ч/140k, DeepSeek 15мин/40k, lean 110k`).
3. **Working set после компакции** — решает классическую проблему «агент забыл, что уже открыл».
4. **Защита новейшего tool-обмена** (последние ~100 вызовов) от компакции.
5. **`referencedBy`** из символьного индекса в результатах чтения — дешёвая альтернатива RAG для кода.
6. **`inheritParentSystemPrompt`** — байт-идентичный префикс для кэша у всех детей.
7. **Хук `requestFiles` у хоста** — все чтения агентов проходят через одну точку (`run.ts:1142-1172`): видимость, фенсинг, дедуп, будущий общий кэш.
8. **Теги сообщений с TTL** (`USER_PROMPT`, `STEP_PROMPT`, `timeToLive: 'agentStep'`) — точечное устаревание служебных сообщений (`run-agent-step.ts:443-452`, `expireMessages`).

---

# 4. Инструменты и расширяемость — сводка §D и выводы

**Регистрация/схемы:** один инструмент = один файл Zod-схемы (`common/src/tools/params/tool/*.ts`, контракт `$ToolParams`) + хендлер (`packages/agent-runtime/src/tools/handlers/list.ts:53-95 codebuffToolHandlers`); клиентская часть — в `sdk/src/tools/` (23 файла). Разрешения — только декларативно через `toolNames` шаблона агента (никаких per-call ACL — гранулярность «агент»).

**MCP:** полноценный (`common/src/mcp/client.ts:106`), формат конфига совместим с Claude Code/Cursor, все MCP-инструменты агента объявляются через `toolNames: ['serverName/toolName']`, экспозиция `server__tool`. Хост-интеграция через `handleToolCall` / `requestToolCall`.

**Некодинг-агенты:** поддерживаются структурно (примеры в репо: `base-chat` — чистый чат без файловой системы; `researcher-web`; `browser-use` — UI-автоматизация). Платформа общая, «кодинговость» — только в дефолтных промптах root-агентов. **Вывод: архитектура пригодна для не-кодинг агентов без изменений.**

**Гранулярность доверия:** чужие агенты с `handleSteps`/`mcpServers` блокируются по издателю (`sdk/src/agent-publisher-trust.ts`); локальные `.agents/` исполняются всегда. Для нас: registry агентов внутри приложения может использовать тот же принцип «исполняемый контент только от доверенных издателей».

---

# E. Анализ параллельного выполнения

## 5. Параллельное выполнение и изоляция

## 5.1 Внутри одного корневого запуска

- **Волны `spawn_agents`:** до 6 детей за вызов (`MAX_SPAWN_AGENTS_PER_CALL`, `spawn-agents.ts:17`), до 20 живых на корень, вложенные считаются (`MAX_LIVE_SUBAGENTS_PER_ROOT`, `:28`); слот удерживается до отчёта (в т.ч. родителем, ждущим детей — `liveCappedAgents` в хендлере `:56-112`). Хост может добавить собственный admission через `acquireSubagentSlots` (`common/src/types/contracts/subagent-slots.ts:27-29`: `SubagentSlot = {admitted, signal?, release(outcome)} | {admitted:false, message}`) — готовый контракт для нашего менеджера ресурсов.
- **Параллельные read-инструменты:** смежные `read_files/code_search/glob/list_directory` в одном ответе выполняются до 8 параллельно (`tools/stream-parser.ts:106-112 MAX_CONCURRENT_READS = 8`).
- **Фан-аут промптом:** base3-fast — параллельные workers на независимые файловые слайсы; правило «никогда два worker'а на один файл» — конфликты предотвращаются **на уровне планирования промптом**, а не механикой.

## 5.2 Изоляция воркспейсов (Desktop, git-worktree)

- Режимы выполнения: `'local' | 'worktree' | 'cloud' | 'remote'` (`common/src/desktop-cloud/hosted-workspace.ts:63,611-666`); Desktop-потоки: `THREAD_KINDS = ['local','cloud']`, `THREAD_RUN_STATES = ['queued','running','idle']`, funding `['freebuff','codex','claude','antigravity','byok']` (`threads.ts:13-33`); scope git-изменений потока: `'uncommitted'` (общий чекаут) или `'branch'` (worktree) (`:79`).
- **Worktree-изоляция:** связанный worktree `~/.freebuff/worktrees/<short-id>/<repo>` с git-файлом на `<project>/.git/worktrees/<threadId>` (админ-директория снаружи воркспейса; `sdk/src/tools/sponsored-sandbox.ts:193-281`, `SponsoredLinkedWorktree:213`); namespace веток `refs/heads/freebuff/*` — спонсорский прогон не может коммитить мимо (`common/src/ads/sponsored-local-execution.ts:246-271`); «rooted filesystem» с пинами по inode-идентичности каталогов, отказом от symlink/junction/FIFO и детекцией «worktree заменён во время выполнения» (`sponsored-rooted-filesystem.ts:228-868`).
- **Обнаружение конфликтов/мердж у Desktop:** для артефактов Cloud — трёхсторонний merge `base/mine/theirs` по юнитам (блок документа, ячейка таблицы, элемент слайда/whiteboard), ребейзинг правок таблиц по remap-осям, при неразрешённом конфликте merge падает списком юнитов (`common/src/desktop-cloud/artifact-merge.ts:157,2637`; контракты-фикстуры `artifact-merge-vectors/*.json` для кросс-платформенных портов). Для кода — обычная семантика git-веток; отдельного авто-мердера нет.
- **Возврат из Cloud:** `handback.ts` — tarball worktree чата с SHA-256-квитанциями + `git bundle` (v3: git-объекты один раз + только отличающиеся файлы), «чат не исполняется в двух местах».

## 5.3 Очереди и восстановление

- Очередь чатов на устройство: `CHAT_QUEUE_MAX_ITEMS = 20`, один run на чат (`common/src/desktop-cloud/chat-queue.ts`); heartbeat 10 с удерживает слот конкурентности (`freebuff-models.ts:3929-3938`).
- Восстановление: снапшоты состояния 5 с → `previousRun`; стрим-восстановление (3 попытки); checkpoint завершённого ответа; `buildCancelledSessionState` (`sdk/src/run.ts:554-600`) — чистка неотвеченных tool-вызовов при прерывании.

## 5.4 Пригодность для ~20 автономных кодинг-агентов

- Паттерн «1 процесс = 1 корневая сессия, дерево субагентов внутри» подтверждён продуктом (Desktop: параллельные потоки в worktree). Ограничения: (1) 20 живых субагентов — потолок одного корня; (2) слоты считаются process-locally ⇒ несколько host-процессов не координируются между собой — нужна внешняя семафорика (наш Parallel Execution Manager); (3) файловая изоляция между конкурентными корнями — только через git-worktree (механизм готов и копируем), без git — только convention.
- Для наших 20 агентов: менеджер задач SuperAgents OS выдаёт каждому корню свой worktree (или песочницу-каталог), внутри корня Codebuff-модель уже умеет фан-аут до 20.

---

# 6. Оценка и контроль качества

- **BuffBench** (`evals/buffbench/`, `README.md`): задачи = реконструкция реальных git-коммитов из открытых репо (Codebuff, Manifold, Plane, Saleor; наборы `eval-*.json`); генерация новых задач из коммитов (`gen-evals.ts`, `pick-commits.ts`). Это НЕ SWE-bench/Terminal-Bench — упоминаний ноль (проверено grep).
- **Парные A/B-прогоны** (`main-fast-harness.ts` и др.): обе руки на каждой задаче в одни и те же минуты; read-out `compare-arms.ts` — парные score/cost/wall-clock + `TraceShape` (tool-вызовы корня, раунды спавна, worker'ы, web-чтения, ошибки). Десятки model-гандикап-рук `agents/*-evals.ts` (`noAskUser`, `noWeb`).
- **AI-судья:** `judge.ts:419` — `judge-gpt-6-1-sol`, три измерения 0–10 (completion, code quality, overall), медиана панели, громкий warning при сбое судьи.
- **Анти-чит** (важнейшая идея для нас): `tool-overrides.ts benchToolOverrides` — подмена клиентского `read_url` с отказом на URL, содержащем owner/name оцениваемого репо (после инцидента, когда base3 воспроизвёл ground truth байт-в-байт в 4–6/10 задач); `git clone` upstream заблокирован; чекаут без `origin` (`evals/subagents/test-repo-utils.ts cloneAtCommit` — `fetch --depth 1 <sha>` + detached HEAD); опционально VM-изоляция Freestyle (ключи `eval-*.json` в VM не отправляются).
- **Внутрипродуктовый контроль:** turn-review (скептический ревьюер, вердикт+кнопки), task-check (сэмплирование 10%: «сделано ли просимое»), turn-KPI (duration/TTFT/tool-calls в `agent_turn` DB-строку), loop-детекторы, no-progress-stop, completionCheck. Все — фоновые, не в истории, не ломают prompt-кэш.
- **Регрессии:** паритет-тест context-pruner↔compact-history; корневой `AGENTS.md` + `docs/testing.md` (приватная часть: тесты требуют Docker/Postgres — в паблик-зеркале CI только `bun run build:sdk && bun run build:freebuff`).

**Переиспользование в нашем CI:** парная A/B-методология BuffBench (те же задачи × две версии промпта/модели в одни минуты, медиана AI-судьи, анти-чит override'ами инструментов, trace-shape для диагностики) переносится на наш стек почти без инфраструктуры: наш Tool Registry и так централизован — подменить `read_url`-аналог легко; судья — LLM-вызов с фиксированным промптом; задачи — git-коммиты нашего репо.

---

# F. Сравнение с SuperAgents OS

## 7. Сравнение (строка в строку с нашей архитектурой)

Наша заявленная архитектура: React 19 + Vite 8 + TS; Kernel → Services → Panels; Zustand; Dexie/IndexedDB/sql.js; EventBus как единственная шина событий; DI с lazy `registerFactory`; WikiBrain (Orama BM25 + embeddingsService); AssistantPanel/AssistantService; мультиагентные дебаты и синтез; Research Cockpit; Project Graph и Topic Graph.

### 7.1 Что у нас УЖЕ ЕСТЬ (эквиваленты или сильнее)

| Механизм Codebuff                                      | Наш эквивалент                                | Комментарий                                                                                                                                                                                   |
| ------------------------------------------------------ | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| EventBus-стриминг `PrintModeEvent` к хосту             | **EventBus** (единственная шина)              | Наш EventBus строже: единая точка; у Codebuff три канала (handleEvent/handleToolInput/handleStreamChunk) + ServerAction-транспорт — при переносе маппим 11 PrintModeEvent-типов в наши топики |
| Сессионное состояние + снапшоты 5 с                    | **Zustand + Dexie**                           | У нас персистентность лучше (IndexedDB против in-memory+onStateSnapshot); Codebuff не переживает перезапуск хоста                                                                             |
| Символьный индекс code-map (tokenScores, referencedBy) | **WikiBrain (Orama BM25 + embeddings)**       | У нас семантический поиск и векторы уже есть; code-map даёт структурный анализ кода — это другое, взаимодополняющее                                                                           |
| Знания проекта AGENTS.md/CLAUDE.md                     | **WikiBrain/Topic Graph**                     | У нас богаче: граф тем; у Codebuff — только markdown-файлы                                                                                                                                    |
| Task-check/turn-review (сэмпл 10% / ревьюер)           | **Мультиагентные дебаты и синтез**            | У нас есть то, чего нет у Codebuff: настоящие дебаты агентов; их reviewer — односторонняя критика                                                                                             |
| UI-агенты (render_ui, suggest_followups)               | **Panels (AssistantPanel, Research Cockpit)** | У нас богатее UI-слой; их render_ui — примитивные карточки                                                                                                                                    |
| Оркестрация хост→агент (CodebuffClient.run)            | **Kernel → Services**                         | Идеологически совпадает: тонкий оркестратор, агент — плоская декларация                                                                                                                       |

### 7.2 Что Codebuff делает ЛУЧШЕ (готово к заимствованию)

1. **Контекст-инжиниринг** — главный актив: механическая компакция с бюджетами по ролям + фоновые LLM-сводки + working set. У нас компакции нет вообще — это P0.
2. **Spawn-модель делегирования** — проверенный, простой контракт `spawn_agents` с параллельностью, лимитами, rollup-агрегацией и событиями жизненного цикла. Наши «дебаты+синтез» — не замена механизму исполнения подзадач.
3. **`inheritParentSystemPrompt` + `includeMessageHistory`** — дешёвое разделение контекста родитель→ребёнок с prompt-cache-хитами.
4. **Программные агенты `handleSteps`** — агенты без LLM (grep, механика, валидация): нулевая стоимость, детерминизм. У нас такого слоя нет.
5. **Loop-детекторы и no-progress-stop** — практическая защита от зацикливания (recovery 3 / stop 6; 40 шагов). Для автономных агентов критично.
6. **Многоуровневая терминация/восстановление** (лимиты шагов, checkpoint готового ответа, стрим-восстановление, clean-cancel с чисткой tool-вызовов).
7. **Тонкая настройка промптов по моделям с измерениями** (batching-подсказка только для DeepSeek, turn-ending-нудж только для Solar/Muse, с приведением цифр в комментариях) — культура eval-driven промптинга.
8. **SSRF/DNS-rebinding/конфайнмент/адmission-слоты** — готовые/security-примитивы для инструментов.

### 7.3 Чего НЕ ХВАТАЕТ нам (missing capabilities)

- Контекст-менеджмент длинных сессий (компакция/сводки/working set).
- Механизм делегирования подзадач с параллельным исполнением и лимитами.
- Программные (без-LLM) агенты.
- Символьный код-индекс (tree-sitter) для кодинг-агентов (у нас BM25+эмбеддинги, но не структура кода).
- Git-worktree изоляция параллельных кодинг-агентов.
- Защита от зацикливания и менеджмент шагов/лимитов.
- Eval-петля (AI-судья, A/B-arms, анти-чит) для автономной разработки.

### 7.4 Переиспользуемые механизмы оркестрации (короткий список)

`AgentDefinition`-схема · `spawn_agents` + `acquireSubagentSlots` · context-pruner (механический) · conversation-summary · working set · `inheritParentSystemPrompt` · `handleSteps` · loop-detectors · PrintModeEvent-словарь · BuffBench-методология.

### 7.5 Архитектурные конфликты (и как обойти)

| Конфликт                               | Суть                                                                                              | Обход                                                                                                                                                                                                                                       |
| -------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Bun vs Node/Vite**                   | Codebuff собирается Bun'ом; `engines.bun=1.3.14`; CLI использует `Bun.embeddedFiles`, `Bun.spawn` | **Ядро не завязано:** в `sdk/src` 0 вызовов `Bun.*` (проверено). Не тянем `cli/`; для зависимостей `@codebuff/sdk` тянем из npm (dist), а не из воркспейса. Под вопросом только `@codebuff/common` (утилиты) — читать по мере необходимости |
| **Сервер-центричная модель Codebuff**  | SDK рассчитан на хостед-бэкенд (API-ключ, реестр агентов, веб-API)                                | `apiKey: 'byok-local'` + `disableAgentRegistry` + собственный `LLMProvider` через `overrideTools`/кастомные инструменты; либо переносить паттерны, а не пакет                                                                               |
| **In-memory state vs Dexie**           | Codebuff не персистит агентов                                                                     | Мы — хост: используем `onStateSnapshot` → пишем в Dexie; state сериализуем (JSON-клон уже реализован)                                                                                                                                       |
| **Нет EventBus-эквивалента**           | Три хука вместо шины событий                                                                      | Адаптер `PrintModeEvent → EventBus.publish` — один файл                                                                                                                                                                                     |
| **Модель = OpenRouter-идентификаторы** | ModelName — union OpenRouter-строк                                                                | Наш LLM-абстрактный слой маппим в OpenAI-compatible (они тоже только так и делают)                                                                                                                                                          |
| **«Один run = один корень»**           | Нет межрановых графов задач                                                                       | Не трогаем их модель; DAG живёт в нашем Task Graph поверх N run-ов                                                                                                                                                                          |

### 7.6 Возможности интеграции (точки входа)

1. `CodebuffClient.run({handleEvent, overrideTools, customToolDefinitions, terminalCommandBroker, fsSource, acquireSubagentSlots, onStateSnapshot})` — полный контроль без форка.
2. `agentDefinitions` инлайн — регистрируем наших агентов из нашего registry (Zod-совместимые схемы, `spawnableAgents`).
3. `handleSteps` — наши механические агенты (индексаторы, валидаторы, дедупликаторы) как генераторы.
4. `overrideTools` — проксируем их инструменты в наши сервисы (WikiBrain для `code_search`, EventBus для `render_ui` и т.д.).
5. Механизмы как код-референсы (Apache 2.0): context-pruner, working-set, loop-детекторы, spawn-контракт — переносим портами, сохраняя NOTICE.

**Мы не заменяем свою архитектуру:** Kernel/EventBus/Zustand/Dexie остаются; Codebuff-механизмы встраиваются как модули Services-слоя (см. H/I).

---

# H. Приоритизированная дорожная карта интеграции

| Приоритет  | Механизм                                                                    | Откуда (файлы)                                                                                                                                                       | Ценность                                                                                                | Сложность                        |
| ---------- | --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | -------------------------------- |
| **P0**     | AgentDefinition-схема + реестр специализированных агентов                   | `common/src/templates/initial-agents-dir/types/agent-definition.ts`                                                                                                  | Фундамент: агенты-как-данные, версионируемые, с toolNames/spawnableAgents/inputSchema/outputMode        | Низкая (типы + registry-сервис)  |
| **P0**     | Контракт делегирования `spawn_agents` (+`acquireSubagentSlots`)             | `common/src/tools/params/tool/spawn-agents.ts`, `packages/agent-runtime/src/tools/handlers/tool/spawn-agents.ts:120`, `common/src/types/contracts/subagent-slots.ts` | Параллельные подзадачи с лимитами и агрегацией — ядро оркестрации                                       | Средняя                          |
| **P0**     | Механический context-pruner (бюджеты по ролям, триггеры)                    | `agents/context-pruner.ts` (эталон), `packages/agent-runtime/src/compact-history.ts`                                                                                 | Длинные сессии без переполнения; без LLM-стоимости                                                      | Средняя (порт ~700 строк логики) |
| **P0**     | Loop-детекторы + no-progress-stop + лимиты шагов                            | `packages/agent-runtime/src/util/{todo-loop,file-edit-loop,turn-progress}.ts`, `common/src/constants/agents.ts:99-104`                                               | Безопасность автономных агентов                                                                         | Низкая                           |
| **P1**     | Фоновые LLM-сводки разговоров                                               | `packages/agent-runtime/src/conversation-summary.ts`                                                                                                                 | Гладкое продолжение длинных задач                                                                       | Средняя                          |
| **P1**     | Working set после компакции                                                 | `packages/agent-runtime/src/compaction-working-set.ts`                                                                                                               | Не терять открытые файлы                                                                                | Низкая-средняя                   |
| **P1**     | `inheritParentSystemPrompt` + `includeMessageHistory`                       | `spawn-agent-utils.ts:313-390`, `agents/base3-fast.ts:160`                                                                                                           | Дешёвое разделение контекста, кэш-хиты                                                                  | Низкая                           |
| **P1**     | Программные агенты `handleSteps`                                            | `common/.../agent-definition.ts:315`, `run-programmatic-step.ts`                                                                                                     | Детерминированные без-LLM агенты (0 токенов)                                                            | Низкая                           |
| **P1**     | Символьный индекс кода (tree-sitter WASM)                                   | `packages/code-map/src/parse.ts` (+ vendored ripgrep из `sdk/vendor/ripgrep/`)                                                                                       | Структурный код-контекст, `referencedBy`                                                                | Средняя                          |
| **P1**     | BuffBench-методология: AI-судья + парные A/B + анти-чит tool-overrides      | `evals/buffbench/{judge,tool-overrides,run-buffbench}.ts`                                                                                                            | Eval-петля для промптов/моделей в нашем CI                                                              | Средняя                          |
| **P1**     | Терминальный брокер + фоновые команды                                       | `sdk/src/tools/run-terminal-command.ts:445`, `common/.../TerminalCommandBroker`                                                                                      | Исполнение команд агентами под контролем хоста                                                          | Средняя                          |
| **P2**     | Git-worktree изоляция корней                                                | `sdk/src/tools/sponsored-sandbox.ts:193-281`, `common/src/ads/sponsored-local-execution.ts:246`                                                                      | Изоляция 20 конкурентных кодинг-агентов                                                                 | Высокая                          |
| **P2**     | SSRF/pinnedFetch + project-fence для веб-инструментов                       | `sdk/src/tools/{ssrf,pinned-fetch,project-confinement}.ts`                                                                                                           | Безопасность research-агентов                                                                           | Низкая-средняя                   |
| **P2**     | turn-review + task-check (сэмплированный контроль)                          | `packages/agent-runtime/src/{turn-review,task-check}.ts`                                                                                                             | Дополнительный QC поверх наших дебатов                                                                  | Средняя                          |
| **P2**     | MCP-интеграция (`server__tool`)                                             | `common/src/mcp/client.ts:106`, `packages/agent-runtime/src/mcp.ts:41`                                                                                               | Внешние инструменты для агентов                                                                         | Средняя                          |
| **P2**     | Скиллы (SKILL.md, совместимость с Claude Code)                              | `common/src/util/parse-skill.ts`, `sdk/src/skills/load-skills.ts:113`                                                                                                | Переиспользование готовых скилл-паков                                                                   | Низкая                           |
| **Reject** | BYOK-инфраструктура (ключи, ChatGPT-OAuth, secret service)                  | `sdk/src/byok.ts` (1364 стр.)                                                                                                                                        | У нас свой LLM-слой; громоздко, содержит `Bun.secrets`                                                  | —                                |
| **Reject** | Ad-tech: Gravity Index, sponsored-runs, песочницы спонсоров                 | `common/src/ads/*`, `gravity-index`                                                                                                                                  | Чужая бизнес-модель (реклама)                                                                           | —                                |
| **Reject** | desktop-cloud artifact-merge + handback                                     | `common/src/desktop-cloud/artifact-merge.ts` (2649 стр.)                                                                                                             | Решает конкурентную правку документов в Cloud — не наша задача; git-мердж для кода достаточно           | —                                |
| **Reject** | Рантайм Codebuff как единое целое (hosted backend, реестр агентов, credits) | `sdk/src/impl/*`, web (приват)                                                                                                                                       | Тянуть сервер-центричный стек целиком противоречит нашей локальной архитектуре; берём паттерны и модули | —                                |
| **Reject** | Bun-нативный CLI (`cli/`, `@opentui` TUI)                                   | `cli/src/*`                                                                                                                                                          | У нас Panels/React; Bun не вводим                                                                       | —                                |

---

# 8. Дорожная карта: детальные предложения

> Формат каждого предложения: механизм · исходные файлы · реализация · точки интеграции · зависимости · сложность · выгода · риски. Общий принцип: **не заменяем нашу архитектуру**; новые механизмы — это Services-модули SuperAgents OS; Codebuff-код — референс (Apache 2.0, NOTICE при копировании) и/или `@codebuff/sdk` как библиотека для чисто Node-частей.

## 8.1 Служба оркестрации агентов (Agent Orchestration Service)

- **Исходники:** `sdk/src/run.ts:685` (оркестратор), `packages/agent-runtime/src/main-prompt.ts:25`, `common/src/types/session-state.ts:165`.
- **Реализация:** сервис `orchestrator` в Kernel→Services: `runTask(taskDef) → RunState`; внутри — цикл: выбор root-агента → шаги (LLM-вызовы через наш AssistantService) → tool-исполнение через Tool Registry → события в EventBus. Шаг = `runAgentStep`-эквивалент: сборка промпта (системный+история+stepPrompt), стрим LLM, парсинг tool-вызовов (у нас — нативный tool-calling, XML-фолбэк Codebuff не нужен), исполнение, пост-проверки.
- **Интеграция:** EventBus-топики `agent.*` (маппинг PrintModeEvent: `start/text/tool_call/tool_result/subagent_start/subagent_finish/finish/error/reasoning_delta`); состояние — Zustand-стор `agentRuns` + Dexie-снапшоты (аналог `onStateSnapshot` 5 с).
- **Зависимости:** наш AssistantService/LLM-слой; Tool Registry (8.8).
- **Сложность:** высокая (это ядро). Выгода: полный контроль, без hosted-зависимостей Codebuff. Риски: объём — переносить поэтапно, начиная со spawn-контракта и context-pruner.

## 8.2 Реестр специализированных агентов (Specialized Agent Registry)

- **Исходники:** `common/.../agent-definition.ts:21-324` (схема), `sdk/src/agents/load-agents.ts:166` (загрузка), `sdk/src/agent-publisher-trust.ts` (доверие).
- **Реализация:** наш реестр хранит `AgentDefinition`-совместимые декларации (Dexie): `id, version, model, reasoningOptions, toolNames, spawnableAgents, inputSchema, outputMode, spawnerPrompt, systemPrompt, instructionsPrompt, stepPrompt, compactContext, handleSteps?`; PLUS наши расширения: `capabilities` (research/code/debate/review), `topicGraph`-связи. Гейт: `spawnableAgents` — единственный источник прав на делегирование.
- **Интеграция:** Kernel DI `registerFactory('agentRegistry', ...)`; AssistantPanel показывает каталог; Research Cockpit выбирает исследователей.
- **Сложность:** низкая. Выгода: специализация без кода агента; версионирование. Риски: расхождение со схемой Codebuff — держим свой тип `extends` их полей.

## 8.3 Динамическое делегирование (spawn + inline)

- **Исходники:** `common/src/tools/params/tool/spawn-agents.ts` (схема, лимиты 6/20), `packages/agent-runtime/src/tools/handlers/tool/spawn-agents.ts:120` (хендлер), `spawn-agent-inline.ts:29`, `spawn-agent-utils.ts:313-390`, `common/src/types/contracts/subagent-slots.ts`.
- **Реализация:** инструмент `spawn_agents` в нашем Tool Registry: валидация inputSchema детей → создание child-стейта (`parentId, ancestorRunIds, stepsRemaining=200`) → admission через наш слот-менеджер (`acquireSubagentSlots`, `release(outcome)`) → `Promise.allSettled` → отчёты `[...{agentName, agentType, value}]` + rollup стоимости в родителя. `spawn_agent_inline` — для context-pruner (перезапись истории родителя).
- **Интеграция:** лимиты — в наш Parallel Execution Manager (8.4); события `subagent_start/finish` — в EventBus для Project Graph.
- **Сложность:** средняя. Выгода: проверенный контракт параллельного делегирования. Риски: слоты process-local — у нас глобальный менеджер, что снимает этот лимит.

## 8.4 Менеджер параллельного выполнения (Parallel Execution Manager)

- **Исходники:** `common/src/desktop-cloud/chat-queue.ts` (очередь, max 20), `freebuff-models.ts:3929` (multi-session header + heartbeat), `sponsored-sandbox.ts:193-281` (worktree), `acquireSubagentSlots`-контракт.
- **Реализация:** сервис `parallelManager`: очередь задач (Dexie-backed, переживает перезапуск), семафоры (CPU/RAM/токены), admission-контракт как у Codebuff (`{admitted, signal, release(outcome)}`), heartbeat для зависших. Для кодинг-агентов — workspace-изоляция: git-worktree на задачу (по образцу `~/.freebuff/worktrees/`, namespace-ветки `superagents/*`), для не-кодинг — изоляция под-деревом файлового пространства инструментов.
- **Интеграция:** Task Graph (8.9) кладёт готовые к запуску узлы в очередь; KPI-слой видит слоты.
- **Зависимости:** git; никакого Redis/Postgres — очередь в IndexedDB, семафоры в памяти процесса.
- **Сложность:** средняя. Выгода: 20 автономных агентов без mutual clobbering. Риски: worktree-специфика Windows (`project-profile.ts:37` — детект по `.git/worktrees/`), Git-for-Windows обязателен.

## 8.5 Протокол разделения контекста агентов

- **Исходники:** `spawn-agent-utils.ts:73-123 extractSubagentContextParams` (SubagentContextParams), `:329-367` (наследование истории), `common/src/util/file.ts:63-187 ProjectFileContext`.
- **Реализация:** `SharedContext`-сервис: (а) `includeMessageHistory` — передача истории до границы спавна; (б) `inheritParentSystemPrompt` — байт-идентичный префикс; (в) общий `ProjectFileContext`-эквивалент: fileTree, символьные метки, knowledge-файлы, скиллы — по ссылке; (г) находки детей — структурированные отчёты (`outputMode: 'structured_output'`), родитель читает их как tool-result; (д) `requestFiles`-хук — все чтения через единый сервис = точка для дедупликации и кэша чтений (у Codebuff кэша чтений нет — наша возможность улучшить: WikiBrain как общий retrieval-бэкенд).
- **Сложность:** средняя. Выгода: cache-хиты, никаких «телепатических» каналов между сиблингами. Риски: байтовая стабильность промптов — нужен `root-instruction-contract`-подобный тест (Codebuff сверяет системный промпт сервером — `agents/base3.ts:44`; мы — snapshot-тестом).

## 8.6 Контекст-менеджмент: компакция + сводки + working set

- **Исходники:** `agents/context-pruner.ts:394-435` (триггеры), `compact-history.ts:903-1107` (механика, бюджеты 50k/20k, защита новейших 100 вызовов, резерв user 24k), `conversation-summary.ts` (пороги 40k/+30k, LRU, `<conversation_summary>`-формат), `compaction-working-set.ts:189` (бюджет 40k, outline-заглушки), `compaction-policy.ts` (политики по моделям: 1ч/140k, 15мин/40k).
- **Реализация:** модуль `contextEngine` в AssistantService: `maybeCompact(history, policy)` перед каждым шагом; токен-счёт chars/3 (их эвристика; у нас может быть tiktoken — но chars/3 уже откалиброван receipt'ами); сводки — фоновым LLM-вызовом через наш слой; working set — синтетический read-обмен; события `onCompaction*` в EventBus.
- **Сложность:** средняя (порт детерминированной логики + тесты-векторы). Выгода: главный актив Codebuff. Риски: регрессии поведения промптов — обязательны паритет-тесты (у Codebuff `context-pruner-parity.test.ts`) и A/B-прогон (8.10).

## 8.7 Изоляция воркспейсов агентов

= 8.4 (worktree + rooted-fs): пины идентичности каталогов, отказ symlink/junction/FIFO, namespace-ветки, «refuse, never downgrade». Отдельно: их `project-confinement.ts:82` (лексика+realpath) — готовый референс фенсинга для research-агентов, читающих локальные файлы.

## 8.8 Улучшения Tool Registry

- **Исходники:** контракт `$ToolParams` (`common/src/tools/constants.ts:107`), каталог схем `common/src/tools/params/tool/`, двухфазное исполнение (runtime-gate `tool-executor.ts:419` → SDK `handleToolCall`), `overrideTools`/`CustomToolDefinition` (`sdk/src/custom-tool.ts:5`), `TOOLS_WHICH_WONT_FORCE_NEXT_STEP`, `endsAgentStep`, SSRF/пиннинг.
- **Реализация:** наш Tool Registry приобретает: (1) Zod-схему как единый контракт инструмента (input/output/описание/endsStep); (2) per-agent гранулярность `toolNames` (сейчас риск: глобальные права); (3) двухфазную модель — валидация/гейт в ядре, исполнение в сервисе; (4) `overrideTools`-механику для проксирования (code_search→WikiBrain, render_ui→Panels); (5) подмену для eval-анти-чита (8.10); (6) SSRF-модуль для веб-инструментов (порт `ssrf.ts`+`pinned-fetch.ts`).
- **Сложность:** низкая-средняя. Выгода: единообразие + безопасность. Риски: миграция существующих инструментов на Zod-контракт.

## 8.9 Граф зависимостей задач (Task Dependency Graph)

- **Исходники:** у Codebuff **нет** DAG/очереди задач — разложение чисто промптом (base3-fast fan-out дерево решений), координация — волны spawn'ов; очередь только чатов (`chat-queue.ts`).
- **Реализация:** наш Task Graph (уже в архитектуре) становится фронтом: граф узлов-задач (deps, приоритеты, слоты) → готовые узлы → Parallel Execution Manager → каждый узел = run агента с параметрами. Project Graph отображает прогресс по событиям `subagent_start/finish`.
- **Сложность:** средняя. Выгода: кода у Codebuff здесь нет — берём их адмиссию/события как нижний слой. Риски: семантика зависимостей — наша ответственность (fail-fast vs retry per-узла).

## 8.10 Eval-петля агентов (Agent Evaluation Framework)

- **Исходники:** `evals/buffbench/`: `judge.ts:419` (AI-судья, медиана панели, 3×0–10), `tool-overrides.ts` (анти-чит), `run-buffbench.ts:503` (pLimit+allSettled, параллельные агенты), `compare-arms.ts` (парные сравнения + TraceShape), `gen-evals.ts`/`pick-commits.ts` (генерация задач из коммитов), `evals/subagents/test-repo-utils.ts` (без-origin чекаут).
- **Реализация:** CI-джоба: генерация задач из коммитов нашего репо → парный прогон (текущий промпт vs кандидат) в одинаковые минуты → судья (наш AssistantService, фикс. промпт) → отчёт score/cost/wall-clock/trace-shape; анти-чит: override веб-инструмента с блокировкой URL нашего репо.
- **Сложность:** средняя. Выгода: безопасная эволюция промптов/моделей для автономных агентов. Риски: стоимость LLM-прогонов; сэмпл задач должен быть стабильным (pick-commits с фикс. сидом).

## 8.11 Автономные кодинг-пайплайны

- **Исходники:** паттерн base2 (`agents/base2/base2.ts:85-99`: реализация → параллельно reviewer+basher-проверки → фиксы), base3 «Checks»-гайденс (`agent-work-style.ts:57-77`), basher (сырой вывод ≤2000 симв. без LLM), worktree-изоляция, TerminalCommandBroker.
- **Реализация:** пайплайн «Исследование (code-searcher/file-picker-подобные) → Реализация (worker в worktree) → Параллельная верификация (reviewer + тест-раннеры как программные агенты) → Слияние (git)»; все шаги — через наш оркестратор; верификация обязательна, итог — только после turn-review-аналога или наших дебатов.
- **Сложность:** высокая (интеграция всего вышеперечисленного). Выгода: прямая цель «~20 автономных кодинг-агентов». Риски: конфликты слияния при неудачном разрезании слайсов — правило Codebuff «два worker'а не трогают один файл» обязательно.

---

# 9. Совместимость с платформами

- **Windows 10:** продукт поддерживается официально. CLI: Node 16+ + Git for Windows (агенты пишут bash; поиск bash рядом с `git.exe` по всем инсталляциям — Program Files/per-user/Scoop/Chocolatey; WSL-стабы `System32\bash.exe` намеренно игнорируются; `CODEBUFF_GIT_BASH_PATH` override; `HTTPS_PROXY` за прокси). Windows-ограничения: нет `start` в Git Bash; спонсорская изоляция — только «floor»; бинарник не собирается под win32-arm64. Desktop-установщик с freebuff.com. (`WINDOWS.md`, прочитан полностью.)
- **Node.js:** публично заявлен Node 16+ для npm-инсталлера CLI; dev-зеркало упоминает Node 24.21.0 (`.node-version` — приватный, UNVERIFIED). **Критично для нас:** `sdk/src` не содержит вызовов `Bun.*` (проверено, 0 совпадений), использует `fs/child_process/node:crypto`; npm-пакет `@codebuff/sdk@0.10.7` поставляет готовый `dist`.
- **Bun:** обязателен только для: разработки монорепо, сборки CLI (`bun build --compile`, 5 целей), `Bun.embeddedFiles`/`Bun.spawn`/`Bun.file` в `cli/`, `Bun.secrets` в byok. **Не вводим Bun** — ядро и паттерны переносятся на Node; ripgrep-бинарники вендорены на 6 платформ и не требуют Bun; tree-sitter — WASM.
- **Electron:** Desktop — отдельный приватный репо; в зеркале видны ссылки на `electron/pending-update.cjs`, orchestrator-bundle hot-update (S3→CloudFront) и `electron-updater stagingPercentage` — Electron-архитектура подтверждена косвенно (UNVERIFIED в деталях). Для нас Electron не требуется.
- **CPU/RAM:** продуктовых минимумов не публикуется. Dev-инфра: CI 2 vCPU, ~4 ГиБ на параллельный tsc; тесты требуют Docker+Postgres (локально DB-сьюты скипаются, CI бросает). Снапшот-инфраструктура Codebuff (Postgres, web, инфра) — нам не нужна: SDK-режим локален; для ~20 агентов ограничителями будут LLM-RPS и число ядер для ripgrep/tree-sitter (сами по себе дёшевы: индекс 10k файлов/1 МБ на файл/500 МБ всего).
- **Локально vs облако:** в SDK-режиме всё, кроме LLM-вызовов и опциональных хостед-веб-API, исполняется локально in-process; Cloud/Realtime — протоколы приватных продуктов, в наш перенос не входят. Вывод: **паттерны и Node-совместимое ядро переиспользуются без принятия их рантайма целиком**; любое заимствование = (а) npm `@codebuff/sdk` целиком, (б) порт модуля из `sdk/`/`packages/`/`common/` (лицензия Apache 2.0 + NOTICE), или (в) паттерн без кода.
- **Вывод по ресурсным ограничениям:** ничего из P0/P1 не требует новой инфраструктуры (ни Bun, ни Postgres, ни Redis): Zustand/Dexie/EventBus остаются, новые сервисы — модули в существующем Services-слое; терминальный брокер — child_process; индекс — WASM в основном потоке воркера.

---

# I. Спецификация реализации для OpenCode Desktop

> Целевая форма: SuperAgents OS как **универсальная мультиагентная когнитивная среда** (специализированные сущности самостоятельно исследуют, планируют, спорят, исполняют, делятся знаниями, оценивают результаты) — не «ещё один кодинг-ассистент». Ниже — реализуемые спецификации по модулям, с привязкой к нашим сервисам.

## I.1 Целевая архитектура (модули поверх Kernel→Services→Panels)

```mermaid
flowchart TB
    subgraph KERNEL["Kernel (без изменений)"]
        DI["DI: registerFactory (lazy)"]
        EV["EventBus (единственная шина)"]
    end
    subgraph SERVICES["Новые/расширяемые Services"]
        ORCH["AgentOrchestrationService<br/>(runTask, цикл шага, spawn_agents,<br/>admission-слоты, лимиты 6/20)"]
        REG["AgentRegistryService<br/>(AgentDefinition-схема, версии,<br/>spawnableAgents, доверие)"]
        CTX["ContextEngineService<br/>(context-pruner, conversation-summary,<br/>working set, политики по моделям)"]
        PEM["ParallelExecutionManager<br/>(очередь Dexie, семафоры,<br/>worktree-изоляция, heartbeat)"]
        TOOL["ToolRegistryService<br/>(Zod-контракт, per-agent toolNames,<br/>overrideTools, SSRF, брокер терминала)"]
        TKG["TaskGraphService<br/>(DAG задач → PEM → ORCH)"]
        EVAL["EvalFrameworkService<br/>(AI-судья, A/B-arms, анти-чит)"]
    end
    subgraph EXISTING["Существующие (без изменений)"]
        AS["AssistantService / LLM-слой (OpenAI-compatible)"]
        WB["WikiBrain (Orama BM25 + embeddings)<br/>+ новый code-map-подобный индекс"]
        DX["Dexie/IndexedDB (состояния, снапшоты, очередь)"]
    end
    subgraph PANELS["Panels (без изменений + подписки)"]
        AP["AssistantPanel"]
        RC["Research Cockpit"]
        PG["Project Graph / Topic Graph"]
    end
    DI --> ORCH & REG & CTX & PEM & TOOL & TKG & EVAL
    ORCH -->|"PrintModeEvent → EventBus"| EV
    ORCH --> CTX
    ORCH -->|"spawn_agents"| PEM
    ORCH --> TOOL
    TKG --> PEM
    ORCH <--> AS
    TOOL -->|"code_search → BM25"| WB
    TOOL -->|"referencedBy → индекс"| WB
    ORCH -->|"onStateSnapshot 5с"| DX
    PEM -->|"worktree-события"| EV
    EV --> AP & RC & PG
    EVAL -->|"пары задач"| TKG
```

## I.2 Порядок реализации (соответствует H)

**Этап 1 (P0, ~2-3 спринта):**

1. `AgentRegistryService`: тип `AgentDefinition` (порт `agent-definition.ts:21` + наши `capabilities`); хранение Dexie; Zod-валидация; `validate-agents.ts:73` как референс проверки.
2. `ToolRegistryService` v2: контракт `$ToolParams`-типа (`toolName, description, inputSchema(Zod), outputSchema, endsAgentStep`); per-agent `toolNames`; исполнение двухфазно; `overrideTools`-механика; события `tool_call/tool_result` в EventBus.
3. `AgentOrchestrationService` MVP: цикл шага (`runAgentStep`-эквивалент: сборка промпта → LLM → tool-calls → пост-проверки); лимиты 600/200; loop-детекторы (порт `todo-loop.ts`, `file-edit-loop.ts`, `turn-progress.ts`); `spawn_agents` (batch ≤6, live ≤20, `Promise.allSettled`, rollup стоимости) + `acquireSubagentSlots`-контракт.
4. `ContextEngineService` MVP: механический context-pruner (порт `context-pruner.ts` / `compact-history.ts`; бюджеты user 50k / assistant+tool 20k; защита новейшего tool-обмена; триггер «окно+1000» и cache-expiry).
5. Интеграция: PrintModeEvent→EventBus-адаптер; снапшоты RunState в Dexie (5 с); AssistantPanel — прогресс субагентов.

**Этап 2 (P1):** conversation-summary (фоновые сводки, LRU), working set, `inheritParentSystemPrompt`+`includeMessageHistory` (байтовая стабильность промптов + snapshot-контракт-тест), программные агенты `handleSteps` (наши grep/индекс/валидатор — без LLM), tree-sitter-индекс (web-tree-sitter WASM; `tokenScores`+`tokenCallers`→`referencedBy` в tool-результатах; связка с WikiBrain: BM25+эмбеддинги — семантика, индекс — структура), терминальный брокер (SYNC/BACKGROUND, Git-Bash на Win), eval-петля (судья+A/B+анти-чит).

**Этап 3 (P2):** worktree-изоляция параллельных кодинг-корней (namespace-ветки `superagents/*`, rooted-fs-пины), SSRF+pinnedFetch для веб-инструментов, turn-review/task-check, MCP-шлюз, скиллы, таска-генерация для пайплайнов из коммитов.

## I.3 Ключевые контракты (минимальные типы для старта)

```typescript
// AgentDefinition (порт из common/.../agent-definition.ts, наши расширения помечены +)
interface AgentDefinition {
  id: string; version: string; displayName: string
  model: string                      // наш LLM-идентификатор
  reasoningOptions?: { effort?: 'high'|'medium'|'low' } | { max_tokens?: number }
  toolNames: string[]                // гранулярность прав — per-agent
  spawnableAgents?: string[]         // единственный канал делегирования
  inputSchema: { prompt?: ZodSchema; params?: ZodSchema }
  outputMode: 'last_message' | 'all_messages' | 'structured_output'
  outputSchema?: object
  spawnerPrompt?: string             // когда и зачем спавнить
  includeMessageHistory?: boolean    // наследование истории до спавна
  inheritParentSystemPrompt?: boolean // байт-идентичный префикс (prompt-cache)
  systemPrompt?: string; instructionsPrompt?: string; stepPrompt?: string
  compactContext?: { maxContextLength?: number; cacheExpiryMs?: number }
  handleSteps?: () => Generator<ToolCall | 'STEP' | 'STEP_ALL'>  // программный агент
  + capabilities?: ('research'|'code'|'debate'|'review'|'data')[]  // SuperAgents
  + topicGraphTags?: string[]                                       // SuperAgents
}

// Admission (порт common/src/types/contracts/subagent-slots.ts:27)
type SubagentSlot =
  | { admitted: true; signal?: AbortSignal; release(outcome: 'completed'|'failed'|'interrupted'): void }
  | { admitted: false; message: string }

// Событийный словарь (порт common/src/types/print-mode.ts:136-151 → EventBus)
type AgentEvent =
  | { type: 'start'|'finish'|'text'|'error'|'download'|'reasoning_delta'; agentId: string; /* … */ }
  | { type: 'subagent_start'; agentId: string; agentType: string; parentAgentId?: string; prompt: string }
  | { type: 'subagent_finish'; agentId: string; status: 'completed'|'failed'|'interrupted'; detail?: string }
  | { type: 'tool_call'|'tool_result'|'tool_input'; agentId: string; toolName: string; /* … */ }
```

## I.4 Инварианты и Definition of Done

1. Агент определяется **данными** (AgentDefinition), а не кодом хоста; создание нового агента = запись в Dexie.
2. Делегирование — только через `spawn_agents` c `spawnableAgents`; ни один агент не видит инструменты вне своего `toolNames`.
3. Родительский промпт-префикс детей байт-идентичен (snapshot-тест `root-instruction-contract`, аналог серверного контракта Codebuff `agents/base3.ts:44`).
4. История агента переживает перезапуск приложения (Dexie-снапшоты; parity с `compactRunState`).
5. Любой шаг заканчивается либо tool-вызовом, либо финальным ответом (`TURN_ENDING_RULE`); лимиты: 600/200 шагов, 6 за спавн, 20 живых, recovery 3/stop 6, no-progress 40.
6. Контекст не превышает окно: компакция срабатывает на 0.8×окна; после компакции working set восстанавливает активные чтения; сводки фоновой генерации докидываются в следующий ход.
7. Автономный кодинг-пайплайн: реализация → параллельная верификация (reviewer + тесты) → слияние только после зелёного ревью; два параллельных агента никогда не пишут один файл (правило планирования).
8. Eval-петля: каждое изменение промпта/модели проходит парный A/B с AI-судьёй и анти-читом, результат в CI-отчёте.

---

# J. Точные ссылки на исходники и недостающая информация

## J.1 Сводка проверенных ключевых ссылок (первичная верификация в основном цикле)

| Факт                                                                 | Ссылка                                                | Проверка  |
| -------------------------------------------------------------------- | ----------------------------------------------------- | --------- |
| Лицензия Apache 2.0                                                  | `LICENSE:1`                                           | прочитан  |
| `MAX_SPAWN_AGENTS_PER_CALL = 6`                                      | `common/src/tools/params/tool/spawn-agents.ts:17`     | grep      |
| `MAX_LIVE_SUBAGENTS_PER_ROOT = 20`                                   | `common/src/tools/params/tool/spawn-agents.ts:28`     | grep      |
| `MAX_AGENT_STEPS_DEFAULT = 600` / `MAX_SUBAGENT_STEPS_DEFAULT = 200` | `common/src/constants/agents.ts:99,104`               | grep      |
| `NO_PROGRESS_STOP_THRESHOLD = 40`                                    | `packages/agent-runtime/src/util/turn-progress.ts:15` | grep      |
| 0 вызовов `Bun.*` в `sdk/src`                                        | grep по всем `.ts`                                    | выполнено |
| `@codebuff/sdk` v0.10.7 на npm                                       | `sdk/package.json:2-4`                                | прочитан  |
| Bun 1.3.14 пин                                                       | `.bun-version`, `package.json` engines/packageManager | прочитан  |

Остальные `файл:строка`-ссылки в разделах 1–8, 9, B–I получены от пяти исследовательских агентов, работавших по полному клону репозитория (коммит `ca12933`); выборочная перекрёстная сверка выполнена по перечисленному выше. Для повторной независимой проверки рекомендую начинать с: `agents/base3.ts`, `sdk/src/run.ts`, `packages/agent-runtime/src/run-agent-step.ts`, `common/src/templates/initial-agents-dir/types/agent-definition.ts`, `packages/agent-runtime/src/tools/handlers/tool/spawn-agents.ts`.

## J.2 Недостающая информация (отсутствует в публичном зеркале, UNVERIFIED)

| Что                                                                                                                              | Где должен жить                                                                                                                    | Значение для нас                                                                                                              |
| -------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| **Freebuff Desktop** (Electron-приложение, worktree-менеджер потоков, UI вкладок, keychain)                                      | приватный репо `freebuff-desktop` (`common/src/desktop-bundle-feed.ts:7` ссылки на `freebuff-desktop/electron/pending-update.cjs`) | Детали UI-оркестрации 20 параллельных вкладок и сам модуль `git/worktree.ts` — пришлось восстанавливать по parity-упоминаниям |
| **Web/Cloud-бэкенд** (реестр агентов, credits, стриминг, orchestration-контракты `web/src/llm-api/root-instruction-contract.ts`) | приватный репо `web/`                                                                                                              | Серверная сверка системных промптов; для нас заменяется snapshot-тестом                                                       |
| `docs/development.md`, `docs/desktop/`, `docs/freebuff-base3-harness.md`, `docs/benchmarks/base3-batched/`                       | упоминаются README/`agents/base3.ts:44`, отсутствуют                                                                               | Контекст измерлений batching/fan-out                                                                                          |
| `.node-version`, `scripts/check-node-runtime-apis.ts`, полная CI-матрица                                                         | приватный репо                                                                                                                     | Точные Node-пины dev-среды                                                                                                    |
| `main-nightly.ts` и ночные прогоны BuffBench                                                                                     | упомянут в `evals/buffbench/README.md`, отсутствует                                                                                | Операционная модель eval-петли                                                                                                |
| Реальные бенчмарк-цифры продукта (SWE-bench и т.п.)                                                                              | нигде в репо (SWE-bench/Terminal-Bench не упоминаются вовсе)                                                                       | Внешние заявления сайта проверить не удалось; в отчёте не использованы                                                        |
| RAM/CPU минимумы продукта                                                                                                        | не публикуются                                                                                                                     | Только dev-инфра: CI 2 vCPU, ~4 ГиБ/tsc                                                                                       |

## J.3 Словарь «ожидалось vs фактически» (термины ТЗ, которых в коде нет)

| Ожидалось (по ТЗ)             | Фактически в коде                                                                                        |
| ----------------------------- | -------------------------------------------------------------------------------------------------------- |
| `handleAgentEvent`            | `handleEvent(PrintModeEvent)` + `handleToolInput` + `handleStreamChunk` (`sdk/src/run.ts:255-275`)       |
| `HandoffMessage`              | нет; передача контекста = `includeMessageHistory` + `inheritParentSystemPrompt` + `prompt/params` спавна |
| `outputMode: 'json'`          | `'structured_output'` (+`outputSchema`)                                                                  |
| `MAX_PARALLEL_AGENTS`         | `MAX_SPAWN_AGENTS_PER_CALL = 6`, `MAX_LIVE_SUBAGENTS_PER_ROOT = 20`, `MAX_CONCURRENT_READS = 8`          |
| Агент-пути `root.subagent`    | `parentId`+`ancestorRunIds`+`childRunIds`, root id `main-agent`                                          |
| `PipelineRunState`            | отсутствует; `RunState`+`SessionState`+`AgentState`                                                      |
| Codex-style evals / SWE-bench | BuffBench: реконструкция git-коммитов, AI-судья, анти-чит                                                |

---

_Конец отчёта. Источник: https://github.com/CodebuffAI/freebuff, коммит `ca12933` (2026-12-09), лицензия Apache 2.0. Все числовые константы и `файл:строка`-ссылки — из фактического кода клонированного репозитория; утверждения о приватных частях помечены UNVERIFIED._
