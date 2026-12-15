# Deep Technical Research: Интеграция Claude Code + Obsidian + Telegram Knowledge Infrastructure в SuperAgents OS

**Дата:** 2026-12-10 · **Целевая система:** SuperAgents OS (`egilyad/ai-os-new`, v4.5.0) · **Язык:** русский
**Метод:** клонирование и построчная верификация исходников SuperAgents OS двумя исследовательскими агентами + первоисточники Claude Code (code.claude.com/docs) + веб-поиск по остальным компонентам. Все утверждения о SuperAgents OS снабжены ссылками `файл:строка`.

> **Важное методологическое уточнение (проверено кодом).** По ссылке из ТЗ `github.com/donikgilyad-a11y/ai-os-new-main` лежит **другой проект** — «Gridpost» v0.2.2 (клиент мультиязычной сетки соцсетей, Electron; `package.json` name=`gridpost`, всего 2 зависимости; в коде нет Kernel/Dexie/EventBus/Wiki-Brain — проверено grep). Настоящий **SuperAgents OS v4.5.0** — это **`github.com/egilyad/ai-os-new`** (на него же ссылается ADR пользователя: `opencode-wiki/decisions/0004-obsidian-integration.md` — «не затрагивая основной репозиторий `egilyad/ai-os-new`»). Исследование выполнено по настоящему репозиторию. Сама экосистема пользователя (opencode-devkit: 6 плагинов, 57 навыков; opencode-wiki) учтена как существующий «OpenCode-контур», который SuperAgents OS должна поглотить, а не дублировать.

---

## 1. Executive Summary

**Главный вывод:** SuperAgents OS v4.5.0 уже является зрелой локальной мультиагентной когнитивной ОС и закрывает **~70% функциональности связки Claude Code + Obsidian + Telegram Exporter + Git**. Заявленная в ТЗ архитектура подтверждена кодом полностью (Kernel → Services → Panels, EventBus, DI с lazy `registerFactory`, Zustand, Dexie v45, Wiki-Brain, Orama BM25, embeddingsService, LLMRegistry/28 провайдеров, Debate Engine/33 стратегии, Research Cockpit, Project/Topic Graph). Ничего заменять не нужно — нужны **точечные достройки**, а не новые подсистемы.

**Что действительно стоит интегрировать (5 элементов):**

1. **Telegram Knowledge Importer** (P0) — в SuperAgents OS уже есть TelegramService, но только для _отправки_ сообщений (`telegram-service.ts:91 bridgeMessage`); импорта экспортов Telegram нет вообще. Это главная пустота ТЗ. Пайплайн: `result.json` (Telegram Desktop) → нормализация → wiki-ингест (существующий `WikiIngestService` уже умеет LLM-извлечение сущностей/триплетов) → автоматическая обработка агентами.
2. **Форматный слой Markdown-интероперабельности по стандарту Obsidian** (P0) — vault-синхронизация уже реализована (`wiki-vault-sync.service.ts:47`, File System Access API, `showDirectoryPicker`, авто-импорт `raw/*.md` каждые 30 с), но без YAML-Properties в полном объёме, без `[[wikilink|label]]`-алиасов при экспорте и без разборщика Canvas/Bases.
3. **Git Versioning через isomorphic-git** (P1) — в системе нет **никакого** git (проверено: нет isomorphic-git/simple-git/nodegit ни в deps, ни в src). Нужен `HistoryService` для документов Dexie с git-семантикой (commit/diff/branch) без внешних инструментов.
4. **Механизмы Claude Code как паттерны, не как зависимость** (P1): хуки жизненного цикла агента (PreToolUse/PostToolUse/SessionStart — у SuperAgents OS есть `tool:execution:start/success/error`, но нет пользовательских хуков), skills с progressive disclosure (проверено: SuperAgents OS хранит skills в Dexie, листинг уже в контексте — нужен лишь формат SKILL.md-совместимости), CLAUDE.md/AGENTS.md-конвенция для знаний проекта.
5. **Claude Code как внешний исполнитель (executor-адаптер)** (P2) — через существующую инфраструктуру adapters (`server/adapters.mjs`, 588 строк, stdout-парсинг) и MCP-клиент (`mcp-service.ts:97`, JSON-RPC 2.0 over HTTP). Не встраивать Claude Code внутрь ядра.

**Что НЕ стоит интегрировать:** Obsidian как зависимость (только обмен Markdown), отдельную LLM OS, вторую систему знаний/EventBus/Kernel, PostgreSQL/Redis/Socket.io (запрещено ТЗ и не нужно — все данные локальны, IndexedDB достаточно), GitHub Desktop (GUI-клиент, не библиотека; нужен только паттерн workflow), cloud.md (**не идентифицирован** — см. §2.E).

**Ключевые риски:** (а) Telegram-экспорты содержат вложения-медиа — Dexie раздует IndexedDB, нужен опциональный File System Access для тяжёлых файлов; (б) LLM-ингест больших каналов дорог — обязательны чанкинг (уже есть `wiki-chunker.service.ts`), очередь (есть `queue`-таблица с приоритетами) и батчинг; (в) git в браузере поверх IndexedDB не даёт полноценных merge-конфликтов — ограничить «автосохранение + история + откат», честно не обещая collaborative merge.

---

## 2. Компоненты связки: технические возможности

### A. Claude Code (первоисточник: code.claude.com/docs — skills.md, hooks.md, sub-agents.md, overview)

- **Архитектура:** движок с поверхностями (CLI, IDE, Desktop, Web), CLAUDE.md-память на старте каждой сессии, AGENTS.md-fallback, auto-memory.
- **Skills:** `skills/<name>/SKILL.md` = YAML-фронтматтер + тело. Поля: `name`, `description` (драйвит авто-вызов), `when_to_use`, `allowed-tools`, `disable-model-invocation`, `user-invocable`, `context: fork` (запуск в сабагенте), `agent`, `model`, `effort`, `hooks`, `paths` (glob-активаторы), `metadata`. **Progressive disclosure:** в постоянном контексте — только `description`+`when_to_use` (листинг ~1536 симв./скилл), тело — при вызове; после компакции пере-инжект ≤5000 токенов/скилл, бюджет 25 000.
- **Hooks:** события `SessionStart/End`, `UserPromptSubmit`, `PreToolUse`, `PermissionRequest/Denied`, `PostToolUse`, `PostToolBatch`, `SubagentStart/Stop`, `PreCompact/PostCompact`, `Stop`, `WorktreeCreate/Remove`, `FileChanged` и др. Конфиг: event → matcher (regex/список) → handlers (`command|http|mcp_tool|prompt|agent`), exit-code-семантика (0/2/др.), JSON-выход `permissionDecision: allow|deny|ask`, `additionalContext` (лимит 10 000 симв./строка), `updatedInput` (перезапись tool-вызова).
- **Subagents:** Markdown+YAML (`name`, `description` обязательны; `tools`, `disallowedTools`, `model`, `permissionMode`, `maxTurns`, `memory: user|project|local`, `isolation: worktree`, `skills`-прелоад ≤32, `hooks`, `mcpServers`). Изолированный контекст, делегирование по `description`, ≥20 параллельных, вложенность ≤3, лимит описаний 15 000 токенов. Транскрипты — JSONL, 30 дней.
- **Git:** стейджинг, commit-месседжи, ветки, PR, CI-автоматизация; Git for Windows для Bash-инструмента.
- **Что можно использовать независимо:** (1) формат SKILL.md + progressive disclosure — для нашего SkillRegistry; (2) hook-контракт — для `AgentHookService`; (3) подагентный формат .md — для импорта готовых агентов (в экосистеме пользователя 57 навыков devkit — готовый контент); (4) CLAUDE.md/AGENTS.md — как источник `ProjectKnowledgeService.context` (сейчас `buildContext` уже включает документарный слой — `assistant-service.ts:150`); (5) Claude Code как внешний исполнитель — через существующие `server/adapters.mjs` или MCP.

### B. Obsidian

- **Vault** = папка Markdown; **Wikilinks** `[[slug]]`/`[[slug|label]]`; **Backlinks** — панель Linked/Unlinked mentions; **Properties** — типизированный YAML-фронтматтер (Text/List/Number/Checkbox/Date); **Bases** — табличные view поверх заметок (`.base`-файл, YAML: filters/views); **Canvas** — JSON-whiteboard (nodes+edges с координатами); **Plugin API** — `Vault`/`MetadataCache` (parsed links, tags, frontmatter)/`Workspace`; **Graph view** — force-directed; **Sync** — платный Obsidian Sync либо git/клауд-папки.
- **Уже есть в SuperAgents OS:** `[[wikilink]]`-парсинг и рендер (`wiki-edit.service.ts:16-25` regex; `WikiArticleView.tsx:83` — поддержка `[[slug|label]]`, мёртвые ссылки — muted), бэклинки по запросу (`store.dexie.ts:90 linksTo` → `wiki-query.service.ts:69 neighbors`, lint `orphan-page`), YAML-фронтматтер с типами страниц и review-стейтами (`contracts/wiki-brain/types.ts:3-36`), граф (vis-network + @xyflow, Louvain-сообщества `wiki-louvain.ts`, Adamic-Adar-сходство `wiki-graph.service.ts:18`), vault-синхронизация (`wiki-vault-sync.service.ts:47`: attach через `showDirectoryPicker`, экспорт `wiki/<slug>.md`, импорт `raw/*.md` c sha256-дедупом, авто-поллинг 30 с).
- **Отсутствует:** типизированные Properties-редакторы; разбор `.canvas` (JSON) и `.base`; unlinked-mentions (текстовые упоминания без ссылок — дешёвый способ наращивать граф); Obsidian URI-навигация.

### C. Telegram Exporter

Проверенные инструменты (по веб-поиску): Telegram Desktop «Export chat history» → `result.json` + `files/` (вложения) — де-факто стандартный исходник; конвертеры: `tm-a-t/telegram-to-markdown`, `alexlyzhov/telegram-to-markdown` (Markdown-журналы), `Retro-Zero/telegram-export-md`, `bakhtiersizhaev/telelore` (NotebookLM), `VladimirVereshchagin/telegram_exporter` (Python→SQLite), `KeL3vRa/TelegramExporter` (форензик-извлечение аккаунта). Структура экспорта: `chats.list[]` с `type` (personal_chat/group_chat/saved_messages/channel)``, сообщения: `id, type ('message'|'service')`, `date`, `from`, `from_id`, `text` (массив строк и type-объектов: `link`, `mention`, `mention_name`, `hashtag`, `bot_command`, `email`, `phone`), `reply_to_message_id`, `forwarded_from`, `photo/document` (`{type:'photo'|'file', file, width, height, thumbnail}`, mime, название), `sticker_emoji`, `inline_buttons`. **Вывод:** парсить нужно `result.json` (единственный формат, который даёт Telegram Desktop без MTProto-клиентов); MTProto (Telethon/gramjs) — только как опция, не вводим.

### D. GitHub Desktop + Obsidian Git

- **GitHub Desktop** — GUI-клиент Electron (github.com/desktop/desktop, MIT); для библиотечного заимствования непригоден (это приложение, не API). Паттерн: локальные коммиты без консоли, «история как продукт».
- **Obsidian Git** (`Vinzent03/obsidian-git`, ранее denolehov) — плагин на **isomorphic-git** (чистый JS, работает в браузере поверх IndexedDB-хранилища!): автокоммит по интервалу/событию, pull/push, дифы, история файла, branch-менеджмент поверх vault.
- **Вывод:** для SuperAgents OS нужен не GitHub Desktop, а **isomorphic-git внутри `HistoryService`** — единственный путь дать git-семантику браузерному IndexedDB-хранилищу без серверов. Существующая инфраструктура хранит версии косвенно: `crystalVersions`, `agentConfigRevisions`, `taskStatusHistory`, `eventLog` (event-sourcing), но документов Wiki/проектов это не покрывает.

### E. cloud.md — **не идентифицирован**

Поиск дал только нерелевантные совпадения: файл `cloud.md` в архивном репо microsoft/hackwithazure, gist 2008 года, «about-github-enterprise-cloud.md», docs/cloud.md в шаблонах. Единого известного проекта «cloud.md» не существует. **В соответствии с ТЗ («не делать предположений») — исключён из архитектуры.** Если имелся в виду конкретный проект, нужен URL. Прим.: единственная осмысленная интерпретация — конвенция «README для облака»/манифест облачных сервисов, но она не выдерживает проверки; не используем.

### F. Knowledge Graph / Graph RAG / Agentic RAG / LLM Wiki / Memory (современные архитектуры)

- **Graph RAG** (Microsoft, 2024; лицензия MIT) — LLM-извлечение entity+relations из чанков → граф сообществ (Leiden) → community summaries → map-reduce на global search. **У SuperAgents OS уже есть полный эквивалент:** LLM-триплеты при ингесте (`operations/ingest-analyze.operation.ts:17-27`), `KnowledgeRelation`-таксономия из 18 отношений (`types.ts:139-190`), Louvain-сообщества (`wiki-louvain.ts`), HippoRAG-стиль ассоциативной памяти (`persona/associative-context.ts:20-48`), гибридный BM25+вектор RRF k=60 (`hybrid-retrieval-service.ts:68`).
- **Agentic RAG** — retrieval как инструмент агента в цикле: уже есть (`runToolLoop`, `MAX_ROUNDS=5`, `t-search`, `wiki.*` в `buildContext`).
- **Conversation-to-Knowledge pipelines** — частично: `DebateKnowledgeSyncService` (`debate-knowledge-sync.ts:20`) автоматически извлекает claims/open questions из завершённых дебатов; чат-сообщения авто-пишутся в память (`chat-send-message.ts:177-198`, `autoStore`), но **не превращаются в wiki-страницы** — это разрыв, который закрывает импортёр Telegram (тот же пайплайн, другой источник).
- **LLM Wiki (Karpathy pattern)** — реализован: «LLM-компилируемая вики» (`wiki-ingest.service.ts:50`: analyze → generate → persist → index → search-upsert).
- **Вывод F:** SuperAgents OS не уступает современным архитектурам; заимствовать из Graph RAG нечего на уровне концепций, только конкретные улучшения (community-summaries как предвычисленные «обзоры тем» — дешёвое улучшение `TopicGraph`).

---

## 3. Актуальная архитектура SuperAgents OS (as-is, по коду)

**Стек подтверждён:** React 19 + Vite 8 + TypeScript, Zustand, Dexie v45 (`super_agents_os_v4`, ~120 таблиц), EventBus (280 уникальных событий, Zod-валидация, strict mode), DI `Container` с lazy `registerFactory` (`kernel/container.ts:59`, circular-detection, failure-cache 5с), 110+ фаз регистрации сервисов, Kernel с `SystemState` (weights/decisions/cost, EMA α=0.15, KV `super_agents_kernel_state`), RuntimeManager (`loading→ready→degraded→shutdown`).

- **LLM-слой:** 28 провайдеров в `AdapterFactory.SUPPORTED_PROVIDERS` (`llm/registry/adapter-factory.ts:66-95`: gemini, openrouter, groq, nvidia, anthropic, kimi, minimax, qwen, ollama, lmstudio…), декораторы (CircuitBreaker, Retry, Cache, Fallback, RateLimit, PriorityQueue, CostManager), `RouterService` с 9 стратегиями (`broadcast/performance/reliability/latency/auto/race/cost/free_first/content`, `router-types.ts:8`), `RaceExecutor`, semantic-правила. NB: «UCB1» в UI — маркетинговая метка для adaptive-weights + exploration-bonus (формулы UCB1 в коде нет — честная поправка к документации).
- **Ассистент:** `AssistantPanel` → `useAssistantStore.send()` → `projectAssistantService.ask()` (`assistant-service.ts:415`): `buildContext` — 4 слоя знаний (документарный ProjectKnowledge, структурный, эпизодический memory.recall, оперативный [LIVE STATE]/[DIARY]) + Wiki-Brain (`wiki.core/search/neighbors/traverse`, глубина 2) при бюджете **12 000 символов** (`:318-322`); `runToolLoop` (MAX_ROUNDS 5), `gate()` (permission→approval; «reads are free, writes ask the human»), hash-chained audit, PII-redaction, vetoGate.
- **Агенты:** `AgentDefinition` (15 встроенных в `AGENT_REGISTRY`), 20 дефолтных ролей + 32 библиотечных, `AgentService` (группы: parallel/sequential/consensus/pipeline/debate; авто-спавн maxAgents 10), `OrchestrationService` (topology, очередь **maxConcurrency 3**), `OrchestratorService` (иерархический план level-by-level), `SubAgentService.spawn`, AGEMS-таски с row-локами (`agemsTasks.lockedBy/lockedUntil`), crews/councils/A2A-федерация.
- **Debate Engine:** `DebateEngine` + 5 топологий (`linear/roundtable/judge/tree-of-thought/red-blue`), **33 встроенные стратегии** (`debate-strategy-definitions.ts:3`, round_robin, socratic, oxford_union, delphi, red_teaming, premortem…), бюджет-лимиты и pressure-уровни, байесовский судья, credibility/consistency/argument-graph, zombie-сессии 5 мин; вердикты → Dexie. **SynthesisEngineService** (`synthesis-engine-service.ts:49`): Decomposition → Perspectives → Cross-Debate → Zones (consensus+dissent) → Statement → Crystallization.
- **Wiki-Brain** (отдельная Dexie-БД `aios-wiki-brain` v3): `sources/pages/links/log/queue/issues/wikiEmbeddings/knowledgeUnits/knowledgeRelations`; LLM-ингест (analyze: entities/concepts/arguments/triplets/contradictions → generate: source-summary+entity-страницы с `[[slug]]`); staged edits с валидацией мёртвых ссылок; lint (8 правил); BM25-свой (`rag/bm25-service.ts`, k1=1.2 b=0.75) + cosine-семантика; MCP-обёртка (`wiki.search/read_page/graph_query/addKnowledgeUnit`); `WikiResearchService` (гипотеза→проверка).
- **Память:** `memories`-таблица + Web Worker c Orama (`memory.worker.ts:25-34` схема, fulltext boost content 2) + `VectorSpace` (косинус, изолированные пространства hash/provider), 7 «хранилищ» как типы, SleepEngine (микро/ночная консолидация → `consolidation_summary`), Ebbinghaus-трекинг, `searchAdvanced` с ACL.
- **Графы:** ProjectGraph (БД `aios-project-graph`, 16 видов узлов, 18 отношений, **автоматическая проекция** из событий: `WIKI_PAGE_WRITTEN`, `TASK_CREATED`, `JUNCTION_DETECTED`… — `project-graph-projection.ts:249-273`), TopicGraph (БД `aios-topic-graph`: claims/concepts/relations/evidence/conflicts/aspects; LLM-извлечение claims чанками 6000/400; SimHash-дедуп + LLM-verify; manual-рёбра переживают консолидацию; centrality/mergeCandidates/topicDossier).
- **Инструменты/MCP:** 10 встроенных (t-search, t-code через sandbox, t-web default-deny, t-mcp, workspace-файлы…), `ToolExposureService` (OpenAI-function-схемы для агентов), pipeline permission/approval; `MCPService` — JSON-RPC 2.0 over HTTP (initialize/tools list/call, SSRF-guard `isPrivateIP`, sanitize от prompt-injection), локальные in-process MCP-серверы (`memory.search/store`, wiki.*), таблица `mcpServers`, гранты `toolGrants`.
- **Бэкенд:** `server/` — Node `.mjs`: sync-server (HTTP+WS :3001, компании/wakeups/runs/approvals/budgets), browser-sidecar (Playwright :3100), code-runner-sidecar, heartbeat-loop (автономные циклы 15 с), adapters.mjs (внешние агенты), CLI (onboard/doctor/db-backup/run) + `cli/tasks-mcp-server.mjs` (stdio MCP). **Telegram:** `telegram-service.ts:33` — хранение токена в `agentMemory`, только sendMessage. **Git: отсутствует.** **Obsidian: только vault-синх через FSAA + документация dev-obsidian-vault (slash-команды OpenCode, UNVERIFIED для src/).**

```mermaid
flowchart TB
    subgraph UI["Panels (React 19, 270 компонентов)"]
        AP[AssistantPanel] --> AS[(useAssistantStore)]
        WB[WikiBrainPanel 8 табов]
        TG[TopicGraphPanel vis-network/xyflow]
        RC[ResearchCockpit]
        DA[DebateArena]
    end
    subgraph K["Kernel"]
        DI[DI Container lazy registerFactory]
        EB[EventBus 280 событий · Zod · lossy in-memory]
        SK[SystemKernel weights/decisions]
        RT[RuntimeManager]
    end
    subgraph SVCS["Services (110+ фаз)"]
        ASV[AssistantService buildContext 12k]
        DEB[DebateEngine 33 стратегии]
        SYN[SynthesisEngine]
        ORCH[OrchestratorService]
        TOOL[ToolService + MCPService]
        MEM[MemoryService + worker Orama]
        WIKI[WikiBrain ingest/lint/graph/MCP]
        PG[ProjectGraph projection]
        TGS[TopicGraphService]
    end
    subgraph DB["Dexie IndexedDB"]
        D1[(super_agents_os_v4 ~120 табл.)]
        D2[(aios-wiki-brain)]
        D3[(aios-project-graph)]
        D4[(aios-topic-graph)]
        D5[(aios-attachments)]
    end
    subgraph INFRA["Инфраструктура"]
        LLM[LLMClientService 28 провайдеров 9 стратегий]
        SRV[server/ sync+sidecars+heartbeat]
    end
    UI <--> EB <--> SVCS
    DI --> SVCS
    SVCS <--> DB
    SVCS <--> LLM
    SRV <--> EB
```

---

## 4. Сравнительная таблица

Легенда: ✅ реализовано · 🟡 частично · ❌ отсутствует · ➕ стоит взять · ⛔ избыточно (дублирует ours).

| Возможность                              | Уже есть в SuperAgents OS (файл:строка)                                                          | Что предлагает внешний инструмент                                                       | Что можно улучшить                                                                                           |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| **Markdown-хранилище с фронтматтером**   | ✅ WikiPage: zod-схема фронтматтера, rawMarkdown, sha256 (`contracts/wiki-brain/types.ts:39-46`) | Obsidian: типизированные Properties-редакторы                                           | ➕ типы Properties в схему + UI-редактор                                                                     |
| **Wikilinks + backlinks**                | ✅ парсинг/рендер/`[[slug\|label]]`, linksTo, orphan-lint                                        | Obsidian: unlinked-mentions, граф-панель                                                | ➕ unlinked-mentions при ингесте (упоминание → кандидат-ссылка)                                              |
| **Vault-синхронизация с Obsidian**       | 🟡 FSAA attach/export/import/поллинг 30с (`wiki-vault-sync.service.ts`)                          | Obsidian Local REST API MCP (devkit ADR-0004: REST+MCP `vault_read/write/patch/search`) | ➕ не нужен: FSAA уже покрывает; MCP-путь — опция для headless                                               |
| **Canvas/Bases**                         | ❌ нет разбора `.canvas`/`.base`                                                                 | Canvas JSON-whiteboard, Bases-таблицы                                                   | ➕ импорт `.canvas` → ProjectGraph-узлы (дешёво, JSON); Bases — ⛔ таблиц-рендер у нас есть (WikiBrain tabs) |
| **Экспорт Telegram → знания**            | ❌ нет; есть только send (`telegram-service.ts:91`)                                              | Telegram Desktop `result.json` + конвертеры (markdown/SQLite)                           | ➕ **Importer-пайплайн** (ядро ТЗ) — §6                                                                      |
| **LLM-ингест источника**                 | ✅ analyze→generate, entities/triplets/contradictions (`wiki-ingest.service.ts:50`)              | Graph RAG (Microsoft) — та же идея                                                      | ➕ community-summaries в TopicGraph                                                                          |
| **BM25 + embeddings hybrid**             | ✅ Orama в worker; wiki-BM25 k1=1.2/b=0.75; RRF k=60 (`hybrid-retrieval-service.ts:68`)          | стандарт индустрии                                                                      | ⛔ достаточно                                                                                                |
| **Дедупликация**                         | ✅ sha256 источников; SimHash64+Hammning+LLM-verify (`simhash-index.ts:47`)                      | —                                                                                       | ⛔                                                                                                           |
| **Граф знаний**                          | ✅ 2 графа + проекция событий + Louvain + Adamic-Adar                                            | Obsidian graph (визуализация только)                                                    | ⛔ наш сильнее                                                                                               |
| **Дебаты/синтез**                        | ✅ 33 стратегии, 5 топологий, verdicts, crystallization                                          | — (у Claude Code есть teams, но слабее)                                                 | ⛔                                                                                                           |
| **Навыки (skills)**                      | 🟡 skills в Dexie + листинг; 57 навыков devkit-пользователя вне системы                          | Claude Code SKILL.md: progressive disclosure, 1536-симв. листинг, `paths`-триггеры      | ➕ **формат SKILL.md-совместимости** + progressive disclosure; импорт готовых 57 навыков                     |
| **Хуки агента**                          | 🟡 только внутренние `tool:execution:*`                                                          | Claude Code: 30+ событий хуков, permissionDecision, updatedInput, additionalContext     | ➕ `AgentHookService` (user-defined hooks, subset событий)                                                   |
| **Подагенты**                            | ✅ SubAgentService, группы, топологии; Claude Code: 20 паралл./3 уровня/`isolation: worktree`    | ➕ `maxTurns`+авто-«частичный результат», memory-скоупы агента                          |                                                                                                              |
| **Память проекта (CLAUDE.md/AGENTS.md)** | 🟡 ProjectKnowledgeService.context (документарный слой)                                          | CLAUDE.md-иерархия, auto-memory, cross-surface                                          | ➕ чтение AGENTS.md/CLAUDE.md из воркспейса в buildContext                                                   |
| **Git versioning**                       | ❌ полностью (нет git-библиотек)                                                                 | Obsidian Git (isomorphic-git): автокоммит, история, ветки                               | ➕ **HistoryService на isomorphic-git** поверх экспорта документов                                           |
| **Автосохранение изменений**             | 🟡 Dexie-пишется всегда; версий документов нет (кроме crystalVersions)                           | GitHub Desktop: видимая история как продукт                                             | ➕ commit-snapshot при WIKI_EDIT_COMMITTED                                                                   |
| **MCP**                                  | ✅ клиент JSON-RPC HTTP + локальные серверы + гранты                                             | Claude Code: stdio/SSE-транспорты, больше серверов                                      | ➕ stdio-MCP через существующий server-sidecar (Node-мост)                                                   |
| **Claude Code как исполнитель**          | 🟡 adapters.mjs (stdout-агенты), MCP-клиент                                                      | Claude Code CLI/SDK: полный кодинг-агент с git/PR                                       | ➕ (P2) адаптер executor «claude-code» — запуск CLI через sidecar                                            |
| **Планировщик/автономия**                | ✅ heartbeat-loop, wakeups, AutonomyRunner, RunQueue                                             | —                                                                                       | ⛔                                                                                                           |
| **Наблюдаемость**                        | ✅ eventLog, cognitiveTraces, tool-journal (P1 single-writer), zombie-риппер                     | —                                                                                       | ⛔                                                                                                           |

---

## 5. Целевая архитектура интеграции

SuperAgents OS остаётся центром; новые элементы — только модули Services + таблицы Dexie + события; **не** новые Kernel/EventBus.

```mermaid
flowchart LR
    subgraph SOURCES["Источники"]
        TG["Telegram result.json<br/>+ files/ (вложения)"]
        VAULT["Obsidian vault (双向 FSAA-синх)"]
        CC["Claude Code CLI<br/>(adapter, P2)"]
        MD["AGENTS.md / CLAUDE.md<br/>воркспейса"]
    end
    subgraph IMPORT["Новые сервисы"]
        TIP["TelegramImportService<br/>(парсер result.json → TGSource)"]
        NRM["IngestNormalizer<br/>(дедуп sha256+simhash, метаданные)"]
        HKS["AgentHookService<br/>(PreToolUse/PostToolUse/…)"]
        SKI["SkillPackImporter<br/>(SKILL.md → Dexie skills)"]
        HIS["HistoryService<br/>(isomorphic-git поверх FSAA-папки)"]
    end
    subgraph CORE["Существующее ядро (не меняем)"]
        WI["WikiIngestService<br/>analyze/generate → pages+links"]
        WBQ["queue (Dexie) → runLoop"]
        TQ["TopicGraphService ingest"]
        PGX["ProjectGraphProjection"]
        MEMQ["MemoryService"]
        DEB["DebateEngine"]
        SYN["SynthesisEngine"]
        ASS["AssistantService buildContext"]
        EVB["EventBus (только он)"]
    end
    subgraph PIPE["Автоматическая обработка агентами (workflow)"]
        AG1["Agent: triage<br/>(кластеризация сообщений)"]
        AG2["Agents: аналитики<br/>(по теме, параллельно)"]
        AG3["Debate → Synthesis"]
    end
    TG --> TIP --> NRM --> WI --> WBQ
    WI --> TQ --> PGX
    WBQ --> AG1 --> AG2 --> AG3 --> SYN
    SYN -- "кристаллы/claims" --> MEMQ
    WI -- "WIKI_PAGE_WRITTEN" --> EVB --> PGX
    VAULT <-->|"exportToVault/importFromVault"| WI
    VAULT --> HIS
    MD --> ASS
    CC -->|"server/adapters.mjs / MCP"| EVB
    SKI --> ASS
    HKS -.->|"перехват tool-событий"| CORE
```

**Потоки данных и ответственность (12 процессов ТЗ):** 1–2) `TelegramImportService` парсит `result.json` (metadata: chat, id, date, from, reply_to, forward, вложения→AttachmentService `aios-attachments`), извлекает текст из type-массивов; 3) `IngestNormalizer` дедупит (sha256 + simhash-кандидаты), маппит `reply_to`→связи, `mention`→кандидаты-сущности; 4) существующий `WikiIngestService.ingest()` превращает нормализованный transcript в `source-summary` + entity-страницы (`source.kind:'telegram'`); 5) триплеты analyze → `WikiTripletService` (**существующий разрыв: у сервиса нет продакшн-вызова — wiring это чинит**, `wiki-triplet.service.ts:50`); 6) `ProjectGraphProjection` уже автоматически навешивает `knowledge`-узлы на `WIKI_PAGE_WRITTEN`; 7) поиск — готов (BM25+cosine+hybrid RRF); 8–9) `TelegramKnowledgeWorkflow` (новый, поверх AGEMS-тасок): triage-агент кластеризует, 2–5 аналитиков получают кластеры через `buildContext`, Debate+Synthesis по итогам; 10) результат — knowledge units/кристаллы + обновление TopicGraph (`ingest`, `completeness`); 11) экспорт — `exportToVault` уже пишет `wiki/<slug>.md` + frontmatter → Obsidian читает без потерь (обратная совместимость: `[[slug]]`, теги, YAML); 12) `HistoryService` коммитит пачку изменённых md в git-репо vault-папки при `wiki:edit:committed` (isomorphic-git, автор = агент, сообщение = осмысленное).

---

## 6. Варианты интеграции

### Вариант A — минимальная (2–3 недели)

Только самое ценное: **Telegram Importer** (`TelegramImportService` + нормализатор, `source.kind:'telegram'`, без агентов — ручной ингест через существующую очередь) + **SKILL.md-совместимость** (импорт 57 навыков devkit; парсинг frontmatter → существующая Dexie `skills`).

- Затрагиваемые модули: `wiki-brain/` (+1 сервис, 1 таблица расширением схемы v4 `aios-wiki-brain`), `skills`-регистрация, EventBus +3 события. Зависимости: 0 новых npm. Сложность: низкая. Риски: качество LLM-ингеста длинных чатов (митигация — чанкинг 32k из `wiki-chunker`). Поддержка: минимальная. Результат: Telegram-диалог → структурированные wiki-страницы + граф.

### Вариант B — расширенная (1.5–2 месяца)

A + **агентный workflow обработки импорта** (triage→аналитики→debate→synthesis→TopicGraph), **wiring `WikiTripletService`**, **unlinked-mentions при ингесте**, **HistoryService на isomorphic-git** (коммиты vault-папки, история документа, откат), **AGENTS.md/CLAUDE.md в buildContext**, **AgentHookService** (subset: PreToolUse/PostToolUse/SessionStart, permissionDecision).

- Затрагиваемые модули: `wiki-brain/`, `orchestrator/` (новый workflow-тип), `assistant/` (buildContext + hooks), новая фаза регистрации `phase112-knowledge-import`. Зависимости: `isomorphic-git` (~1 чистая browser-совместимая библиотека, без инфраструктуры). Сложность: средняя. Риски: git поверх FSAA-папок требует разрешений пользователя; LLM-стоимость дебатов (бюджеты уже есть — `DebateBudgetLimits`). Результат: полный цикл «экспорт→знания→дебаты→граф→версии».

### Вариант C — полноценная (3–4 месяца)

B + **Claude Code executor-адаптер** (через `server/adapters.mjs` / stdio-MCP-мост в sidecar, Claude Code как coding-исполнитель под управлением AGEMS-тасков) + **Canvas-импорт** (`.canvas` JSON → ProjectGraph) + **community-summaries** (Graph RAG-стиль предвычисленных обзоров) + **Telegram Bot-режим живого моста** (расширение существующего `TelegramService`: не только send, но и poll → авто-ингест входящих).

- Сложность: высокая. Риски: внешний процесс Claude Code (лицензия/доступ), обновления форматов Telegram-экспорта, IndexedDB-квоты при медиа (храним вложения в FSAA-папке, в Dexie — только метаданные). Результат: единая агентная инфраструктура с импортом, обработкой, графами, памятью и автономным обновлением знаний.

## 7. Техническая спецификация

### 7.1 Новые Services (все — `registerFactory` в новой фазе `phase112-knowledge-import.ts`)

```typescript
// kernel/services/knowledge-import/telegram-import-service.ts
export class TelegramImportService {
  async importFromFile(
    file: File,
  ): Promise<{ sourceId: string; pages: number; queued: number }>;
  // парсит result.json (Telegram Desktop): chats.list[] → нормализованные TgMessage[]
  // attachments → AttachmentService (aios-attachments), метаданные → source.meta
  // дедуп: sha256(чата+периода) + simhash кандидатов через существующий simhash-index
}
// kernel/services/knowledge-import/ingest-normalizer.ts
export interface TgMessage {
  id: number;
  dateUnix: number;
  from?: string;
  fromId?: string;
  text: string; // схлопнутые type-объекты
  entities: TgEntity[]; // link/mention/hashtag/bot_command → кандидаты-сущности
  replyTo?: number;
  forwardedFrom?: string;
  attachments: {
    path: string;
    mime: string;
    kind: 'photo' | 'file' | 'sticker';
  }[];
}
```

### 7.2 Dexie (расширение `aios-wiki-brain` до v4)

```
tgMessages: 'id, [sourceId+msgId], sourceId, fromId, dateUnix, replyTo'
```

### 7.3 Новые EventBus-события (в `event-registry-group-*.ts`, Zod-схемы по конвенции `event(name, zod)`)

```
telegram:import:completed   { sourceId, messages, pages, queued }
telegram:import:failed      { sourceId, reason }
history:commit:created      { repo, commitId, files, author }   // от HistoryService
skill:pack:imported         { skills: number, source }
agent:hook:triggered        { hookId, event, agentId, decision? } // observe-only
```

### 7.4 AgentHookService (подмножество паттерна Claude Code, без шелла — callbacks в контейнере)

```typescript
type HookEvent =
  'PreToolUse' | 'PostToolUse' | 'SessionStart' | 'SessionEnd' | 'Stop';
interface HookDefinition {
  id: string;
  event: HookEvent;
  matcher?: RegExp; // по имени инструмента
  timeoutMs?: number; // default 3000
  run(input: HookInput): Promise<HookOutput | void>; // in-process, не command!
}
interface HookInput {
  agentId: string;
  toolName?: string;
  toolInput?: unknown;
}
interface HookOutput {
  decision?: 'allow' | 'deny' | 'ask';
  reason?: string;
  updatedInput?: unknown;
  additionalContext?: string; /* ≤10k */
}
```

Точка встраивания: `ToolService.execute()` (`tool-executor.ts:518`) перед dispatch и `assistant-service.ts gate()`.

### 7.5 SKILL.md-импортёр

```typescript
// kernel/services/skills/skill-pack-importer.ts
export interface ParsedSkillFrontmatter {
  name: string;
  description: string;
  whenToUse?: string;
  allowedTools?: string[];
  disableModelInvocation?: boolean;
}
// SKILL.md → Dexie skills (существующая таблица) + листинг-описание в контекст
// progressive disclosure: в buildContext — только description+whenToUse (≤1536 симв.),
// тело — через существующий t-* инструмент «загрузить скилл»
```

### 7.6 HistoryService (isomorphic-git, браузер)

```typescript
export class HistoryService {
  attachRepo(dir: FileSystemDirectoryHandle): Promise<void>; // git init при отсутствии
  commit(
    files: string[],
    message: string,
    author: { name: 'SuperAgents Agent' },
  ): Promise<string>;
  log(path: string): Promise<CommitInfo[]>; // история документа
  diff(path: string, fromCommit: string): Promise<string>;
  revertFile(path: string, toCommit: string): Promise<void>;
}
```

Триггер: `EVENTS.WIKI_EDIT_COMMITTED` и/или `history:commit:requested` (дебаунс 5 мин); репо — vault-папка из `WikiVaultSyncService`, либо выделенная `superagents-history/` FSAA-папка для экспорта Dexie-снапшотов документов.

### 7.7 MCP tools (через существующий `WikiBrainMcpServer`-паттерн + `MCPService.registerLocalServer`)

```
telegram.import { file } → ImportResult
telegram.status { sourceId } → ImportStatus
history.log { path } → CommitInfo[]
skill.pack_import { dir } → { skills: number }
```

### 7.8 Точки интеграции (без новых зависимостей кроме isomorphic-git)

`wiki-ingest.service.ts:50 ingest()` — новый source.kind `telegram`; `project-graph-projection.ts` — уже слушает `WIKI_PAGE_WRITTEN`; `assistant-service.ts:150 buildContext()` — чтение AGENTS.md воркспейса + скилл-листинг; `phase112` регистрирует: telegramImportService, ingestNormalizer, historyService, agentHookService, skillPackImporter, telegramKnowledgeWorkflow.

---

## 8. Практические сценарии (проверка трассировки)

1. **Telegram-экспорт → знание:** `showOpenFilePicker(result.json)` → TelegramImportService (дедуп, метаданные, вложения→attachments) → `store.putSource(kind:'telegram')` + `enqueue` → worker-очередь → analyze/generate → страницы `source-summary`+entities с `[[slug]]` → `wiki.ingest.completed` → Projection навешивает узлы. ✅ путь полностью на существующих механизмах + 1 новый парсер.
2. **Агент находит связи с проектами:** аналитик получает кластер через buildContext (Wiki traverse глубина 2 + memory.recall + ProjectKnowledge) → `projectGraphService.findByRelation/upsertNode` — существующие API.
3. **Дебат нескольких агентов:** `DebateEngine.startSession` (round_robin/red_teaming, бюджет) → вердикт → `DebateKnowledgeSyncService` уже пишет claims в память.
4. **Результаты → Wiki-Brain и граф:** SynthesisEngine → `exportToCrystal` / `wiki.addKnowledgeUnit` (MCP) → `WIKI_PAGE_WRITTEN` → автопроекция. ✅ уже работает.
5. **Coding Agent берёт знания:** `t-search`/hybrid RAG + `[RECALLED CONTEXT]`-инъекция (chat-send-message.ts:123-175) + ассистентские wiki-соседи. ✅ уже работает.
6. **История версий:** `wiki:edit:committed` → HistoryService.commit → git-лог по файлу. Новый сервис (Вариант B).
7. **Обмен Markdown с Obsidian:** exportToVault/importFromVault + `[[wikilink]]`+YAML — ✅ уже работает; улучшение — Properties-типизация и `.canvas`→граф (Вариант C).

## 9. Критерии оценки компонентов (сводно)

| Компонент                             | Полезность                                           | Совместимость               | Дублирование             | Вердикт                                                                  |
| ------------------------------------- | ---------------------------------------------------- | --------------------------- | ------------------------ | ------------------------------------------------------------------------ |
| Telegram-экспорт → импортёр           | высокая (единственный отсутствующий вход знаний)     | полная (Dexie+queue+ingest) | нет                      | **Интегрировать (P0)**                                                   |
| SKILL.md-формат                       | высокая (57 готовых навыков, progressive disclosure) | полная                      | skills-таблица частично  | **Интегрировать (P0)**                                                   |
| Obsidian (как vault-формат)           | средняя (интероп через FSAA уже есть)                | полная                      | частично (wiki-рендер)   | **Формат-совместимость (P0/P1)**; Obsidian-приложение — ⛔ не встраивать |
| Claude Code hooks-паттерн             | средняя (грид уже имеет permission-gate)             | полная (EventBus)           | tool:execution:*         | **Интегрировать как AgentHookService (P1)**                              |
| isomorphic-git (Obsidian Git-паттерн) | высокая (версионность — пустота)                     | полная (браузер)            | eventLog ≠ git           | **Интегрировать (P1)**                                                   |
| CLAUDE.md/AGENTS.md                   | средняя                                              | полная (ProjectKnowledge)   | нет                      | **Читать в buildContext (P1)**                                           |
| Claude Code как executor              | средняя (coding-руки)                                | через adapters/MCP          | с нашими агентами — ниша | **Опционально (P2)**                                                     |
| Canvas-формат                         | низко-средняя                                        | полная (JSON→граф)          | нет                      | **P2**                                                                   |
| Bases                                 | низкая (у нас есть таблицы)                          | —                           | да                       | ⛔ Reject                                                                |
| GitHub Desktop                        | нулевая (GUI-клиент)                                 | —                           | —                        | ⛔ Reject (только паттерн UX)                                            |
| cloud.md                              | **не идентифицирован**                               | —                           | —                        | ⛔ Исключён (нет данных)                                                 |
| Отдельная LLM OS                      | —                                                    | —                           | дублирует всё            | ⛔ Reject (по ТЗ)                                                        |

## 10. Конкретные изменения в кодовой базе (чек-лист для OpenCode Desktop)

1. `src/kernel/services/knowledge-import/telegram-import-service.ts` (+парсер `tg-result-parser.ts`, ~300 стр.), `ingest-normalizer.ts` (~150).
2. `src/kernel/services/wiki-brain/wiki-brain-dexie.ts` → v4 (+`tgMessages`).
3. `src/kernel/services/wiki-brain/operations/ingest-analyze.operation.ts` — не менять (схема уже богата); wiring: `wiki-ingest.service.ts` после analyze → `wikiTripletService.addTriplets()` (чинит найденный разрыв).
4. `src/kernel/service-registration/phase112-knowledge-import.ts` (новая, по шаблону phase81).
5. `src/kernel/events/registry-groups/event-registry-group-10.ts` — 4 новых события.
6. `src/kernel/services/skills/skill-pack-importer.ts` (~120 стр.) + экспорт existing skills → SKILL.md (симметрия).
7. `src/kernel/services/history/history-service.ts` на `isomorphic-git` (~250 стр.) + `package.json` dep.
8. `src/kernel/services/agent-hooks/agent-hook-service.ts` (~180 стр.); точки: `tool-executor.ts:518`, `assistant-service.ts:329`.
9. `src/kernel/services/knowledge-import/telegram-knowledge-workflow.ts` (AGEMS-плагин: triage→analysts→debate→synthesis→topicGraph.ingest).
10. UI: таб «Telegram» в `WikiBrainPanel` (brain-ingest.tsx — добавить file-picker рядом с textarea), панель «History» (лог/диф/откат), вкладка «Hooks» в настройках.
11. Тесты по конвенции: `*.test.ts` на парсер (фикстуры result.json), нормализатор-дедуп, hook-семантику allow/deny, git-коммит-диф.
12. Документация: `docs/wiki/telegram-import.md`, `docs/wiki/history.md` + регенерация `gen:wiki-*`.

## 11. Риски и технические ограничения

- **IndexedDB-квоты** при медиа-вложениях: хранить в Dexie только метаданные, байты — в FSAA-папку (`aios-attachments` уже поддерживает b64 — не использовать для больших файлов).
- **LLM-стоимость ингеста канала (100k+ сообщений):** батчинг через очередь с приоритетами (уже есть), инкрементальный импорт по дате, сначала triage-агентом дешёвой модели (маршрутизатор уже умеет cost/free_first).
- **isomorphic-git поверх FSAA:** все операции асинхронные через `FileSystemDirectoryHandle` — обёртка `fs`-promises-совместимая (в lib есть примеры); нет push/pull в браузере без CORS-git-сервера — ограничить локальной историей (честно задокументировать; push — опция через sidecar `server/`, где Node-git доступен).
- **Формат Telegram result.json** меняется между версиями Desktop: парсер с версионирующей схемой + фикс-туры.
- **Одновременный доступ к vault** (Obsidian открыта + наш экспорт): FSAA-хэндлы это переживают, но коммиты HistoryService при открытом Obsidian Git-плагине могут конфликтовать — правило «один писатель»: наш коммитит только если git-плагин Obsidian не активен (проверка `.git/index.lock`).
- **Telegram ToS:** экспорт личных данных разрешён; живой Bot-мост (Вариант C) — только для собственных чатов, с disclosed-токеном (существующая практика `agentMemory`-пломбирования токенов уже корректна).
- **Никакой новой инфраструктуры:** PostgreSQL/Redis/Socket.io/NestJS/Prisma/BullMQ не вводятся; sidecar-паттерн (чистый Node `.mjs`) остаётся единственным серверным элементом.

## 12. Источники

- **SuperAgents OS:** клон `github.com/egilyad/ai-os-new` (v4.5.0, коммит shallow/30) — все `файл:строка` в тексте. NB: `donikgilyadov-a11y/ai-os-new-main` = Gridpost (другой продукт, проверено), упомянут в ТЗ ошибочно.
- **Экосистема пользователя:** клоны `donikgilyadov-a11y/opencode-devkit` (6 плагинов/57 навыков/brain-tools/graph-tools), `opencode-wiki` (ADR 0002 графы, ADR 0004 Obsidian: Local REST API 5.5.2 MCP через локальный прокси 127.0.0.1:27125), `opencodeevalution`.
- **Claude Code:** официальные docs `code.claude.com/docs/en/overview.md`, `skills.md`, `hooks.md`, `sub-agents.md` (получены WebFetch-ом 2026-12-10; цитаты форматов — из этих страниц).
- **Telegram Exporter:** веб-поиск 2026-12-10 — `tm-a-t/telegram-to-markdown`, `alexlyzhov/telegram-to-markdown`, `Retro-Zero/telegram-export-md`, `bakhtiersizhaev/telelore`, `VladimirVereshchagin/telegram_exporter` (Python→SQLite), `KeL3vRa/TelegramExporter`; формат result.json — Telegram Desktop «Export chat history».
- **Obsidian Git:** `github.com/Vinzent03/obsidian-git` (isomorphic-git); GitHub Desktop — `github.com/desktop/desktop` (MIT, GUI-приложение).
- **cloud.md:** поиск по GitHub/web не дал идентифицируемого проекта (только нерелевантные файлы cloud.md в чужих репо) — **исключён из плана**, требуется URL от автора ТЗ.
- **Graph RAG:** Microsoft GraphRAG (концепция entity/relation/community summaries) — сверена с реализованными `ingest-analyze` + `wiki-louvain` + `hybrid-retrieval` SuperAgents OS.

---

### Честные оговорки (что не проверено)

- `WikiTripletService` существует и протестирован, но продакшн-вызова analyze-триплетов в src не найдено (помечено UNVERIFIED subagent-ом; wiring включён в чек-лист §10.3 как исправление).
- `docs/wiki/dev-obsidian-vault.md` описывает slash-команды OpenCode вне src/ — их рантайм-поведение не верифицировано.
- «UCB1» в UI SuperAgents OS не соответствует формуле UCB1 в коде (adaptive weights + exploration bonus) — поправка в документацию, не в код.
- Формат Telegram result.json описан по общедоступным спецификациям экспорта и конвертерам; при реализации зафиксировать парсер тестами на реальном экспорте (в репо его нет).
