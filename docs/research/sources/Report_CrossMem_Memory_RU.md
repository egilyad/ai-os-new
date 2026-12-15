# CrossMem и AntiGravity Features: глубокое техническое исследование и архитектура универсальной кросс-агентной памяти

**Дата:** 13 декабря 2026 · **Формат:** MD + PDF · **Язык:** русский (идентификаторы кода — в оригинале)
**Базовый проект:** [egilyad/ai-os-new](https://github.com/egilyad/ai-os-new/) (SuperAgents OS v4.5.0) — интеграция памяти проектируется для него.
**Объекты:** [WiseYaroslav28/crossmem](https://github.com/WiseYaroslav28/crossmem) (v1.12.2) · [WiseYaroslav28/antigravity-features-v2](https://github.com/WiseYaroslav28/antigravity-features-v2) (v5.7.2). Оба склонированы и разобраны по исходному коду в этой сессии (версии — из package.json, не из README).

---

## 1. Executive Summary

**CrossMem v1.12.2** — это зрелая, неожиданно серьёзная локальная система памяти для кодинг-агентов: 60 058 строк Node.js (ESM, только 2 зависимости — `@modelcontextprotocol/sdk` и `zod`), единая SQLite-база `~/.crossmem/memory.db` с двумя FTS5-индексами, опциональными ONNX-векторами и полностью самописным слоем аналитики. Заявления «zero cloud sync, zero telemetry» **подтверждены кодом**: во всём `src/` нет ни одного внешнего HTTP-URL, кроме `github.com`/`raw.githubusercontent.com` (обновления и инсталлятор) и BYOK-провайдеров (Gemini/Ollama), которые включаются только по ключу пользователя. CI гоняет тесты на 3 ОС (ubuntu/macos/windows) × Node 22/24; 12 тест-файлов; инсталляторы bash+PowerShell.

Ключевой инженерный вывод: **«три уровня памяти» Chronicle — это не три хранилища, а три формата выдачи одной записи**. В схеме `chronicle_topics` есть поля `layer2_summary` (2-5 предложений) и `layer3_json` (полная карточка: goal, rationale, canonFacts, optionBranches, knownDefects, nextSteps, sycophancyFlip); «третий слой» — сами сообщения `messages`+`messages_fts` (L0). Retrieval-контур выдаёт их тремя планами: P1 (заголовки активных тем), P2 (блоки layer2), P3 (архив/полные карточки) — с political `epistemic_status`, `superseded_by`, `confidence`, ревизиями `chronicle_revisions` и автоохлаждением `autoCoolStaleCards` по turn-окну. Дедуп — материальный хэш `buildCardMaterialHash` + жаккарово сходство `jaccardSimilarity` для конфликтов веток. Это реальная, продуманная модель памяти — не маркетинг.

**AntiGravity Features v5.7.2** — отдельный проект с другой архитектурной ролью: инъекция UI в Google AntiGravity 2.0 через **CDP (Chrome DevTools Protocol, порт 9222)** — `Runtime.evaluate` в окна приложения, патчинг `app.asar` (`asar_patcher`/`auto_patcher.cjs`, 119 КБ), 12-языковая локализация (`localization_injected.js`, 4,5 МБ!), закладки, HUD, автообновление с GitHub с V8-валидацией синтаксиса до применения. Его MCP-сервер даёт 9 инструментов, из которых собственно «фичи» AGF — 5 (статус, автообновление, бэкап, патч, gemini-решения), а остальные 4 (search/related/read/decide) — **делегируют CrossMem** через `crossmem_bridge.js` (88 КБ): оба проекта читают одну и ту же `~/.crossmem/memory.db`.

**Для SuperAgents OS** рекомендован **вариант B → C поэтапно**: CrossMem подключается как внешний MCP-сервис немедленно (фаза 1), затем его модель Chronicle переносится в собственный `memory-orchestrator` ОС (SQLite+WAL за пределами браузера, FTS5-совместимый слой, three-plane retrieval, redactor, pre-turn radar), а распределённая фаза 5 добавляет gateway с provenance. Подробности — разделы 9-11. Из аналогов ближе всех по духу `mcp-memory-service` (SQLite+FTS, локальные ONNX) и Hindsight (retain/recall/reflect), но ни один не имеет ни 5-IDE парсеров, ни Chronicle-модели карточек с эпистемикой, ни инъекции контекста через хуки IDE.

## 2. Методология и уровни уверенности

Каждый репозиторий склонирован (`git clone --depth 1`) и разобран по исходному коду: схема БД (`src/db.js`), алгоритмы (`src/chronicle.js` — 3 397 строк, `src/search.js`, `src/vectors.js`, `src/compact.js`), MCP-слой (`src/mcp_server.js`, 1 889 строк), инсталляторы, CI, SECURITY.md. Аналоги памяти верифицированы отдельным исследовательским процессом по живым данным GitHub (releases.atom, commits atom, LICENSE) на 13.12.2026. Пометки: **[HIGH]** — прочитано в коде этой сессии; **[MED]** — из README/документации репо; **[оценка]** — авторский вывод. Сравнение «заявлено vs реализовано» даётся по каждому механизму отдельно.

## 3. Repository Forensics (задание 1)

**CrossMem v1.12.2** (MIT, Node ≥22.5, `"type": "module"`, автор Yaroslav Wise; последний коммит 13.12.2026 — сегодня; 154 файла, 16 МБ). История релизов: публичные релизы v1.8 → v1.12.2, README хранит анноты всех минорных версий (v1.10 — «built from community feedback», v1.11 — Setup Wizard + `fs.watch`, v1.12 — 5-IDE parity + самодиагностика; v1.12.2 — фикс Codex React-fiber conversationId). CI: `.github/workflows/ci.yml` — матрица 3 ОС × Node 22/24, `node --test test/*.test.js`, 12 тест-файлов (chronicle-парсер Kiro, паритет IDE v1.83, i18n v1.12, knowledge-mirror v1.10, opencode settings DB…). Точек входа три: `bin/crossmem.js` (CLI: index/status/ui/wizard), `src/index.js` (библиотека) и `src/core_daemon.js` (единый daemon на `127.0.0.1:39229` — WebUI, MCP-app, health, watchdog). Жизненный цикл: install (bash/ps1) → CLI/MCP-подъём → daemon с boot-lock (`tryAcquireBootLock`), watchdog `setInterval`, авто-выключение при простое → хуки IDE вызывают pipeline при событиях.

**AntiGravity Features v5.7.2** (MIT, 170 файлов, 79 МБ; SECURITY.md поддерживает только последний 5.x; last-commit активный). Стек: Node + `chrome-remote-interface` (CDP), тяжёлые `index.js` (269 КБ), `localization_injected.js` (4,5 МБ — все переводы UI AntiGravity), `auto_patcher.cjs` (119 КБ — пересборка asar), `crossmem_bridge.js` (88 КБ — мост к CrossMem), `byok_decisions.js` (пул Gemini-ключей, RPD/RPM/TPM-трекинг), `memory_vectors.js`/`memory_graph.js` (дублируют векторный/графовый слои crossmem для своего поиска). Точки входа: `index.js` (MCP-сервер stdio), `launcher.js`, `install_on_new_pc.bat`, `launch_silent.vbs`. Тестов нет — CI не обнаружен [HIGH]; качество обеспечивается V8-проверкой синтаксиса перед патчем и бэкапами (`backup_manager.js`).

**Граница ответственности** (задание 7, кратко — детально в разделе 8): CrossMem — ядро памяти (БД, поиск, Chronicle, хуки); AGF — UI-слой AntiGravity (локализация, закладки, HUD, ширина чата, quota-индикатор) + оркестратор установки/обновления себя и CrossMem. «Умный поиск» и «память проекта» в AGF — это CrossMem под капотом.

## 4. Карта исходного кода (Deliverable 4: таблица ключевых компонентов)

| Компонент       | Файл (строки)                                                                           | Ключевые функции/факты [HIGH]                                                                                                                                                                                                                                                                                 |
| --------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Схема БД        | `src/db.js` (461)                                                                       | 14 таблиц: `projects`, `sessions`, `messages`+`messages_fts`(FTS5), `session_signals`, `chronicle_topics`+`chronicle_fts`(FTS5)+`chronicle_links`+`chronicle_revisions`, `ephemeral_radar_state`, `media_index`, `bookmarks`, `settings`; триггеры AI/AD/AU синхронизируют FTS; миграции по `schema_meta`     |
| Chronicle       | `src/chronicle.js` (3 397)                                                              | `saveChronicleCard`, `buildCardMaterialHash`, `applyFactOperations`, `normalizeOptionBranches`, `normalizeKnownDefects`, `autoCloseParentDefects`, `buildLocalPreTurnRadar`, `classifyCardsIntoPlanes`, `buildChronicleShowcase`, `autoCoolStaleCards`, `mergeBranchToProject`, `filterRowsByChroniclePolicy` |
| Поиск           | `src/search.js` (631)                                                                   | `bm25(messages_fts, 1.0, 2.2, 0.8)`, нормализация `mag/(mag+2.5)`, recency-decay (fresh 1.18 → 180d+ 0.90), project-boost ×1.15, graph-boost, minScore-отсечение                                                                                                                                              |
| Векторы         | `src/vectors.js` (979)                                                                  | `VECTOR_PROFILES`: e5-small (384d, 130 МБ, minCosine 0.79) и embeddinggemma-300m (768d, 210 МБ, q4); ONNX через transformers.js, lock-файл индекса, ollama (bge-m3)/gemini как альтернативы                                                                                                                   |
| MCP             | `src/mcp_server.js` (1 889)                                                             | `server.tool`: `memory_search`, `memory_read_turns`, + регистрация `crossmem` (app), App State/Settings/Smart Compact (internal, app-only); хост-детект `detectMcpHostSource`                                                                                                                                 |
| Компакт         | `src/compact.js` (2 150)                                                                | `extractCheckpointCore` (12 000 знаков), `analyzeActiveWindowTranscript`, `buildActiveWindowSkeleton`, LLM-тезисы `COMPACT_THESIS_SYSTEM`                                                                                                                                                                     |
| Радар           | `chronicle.js:1979`                                                                     | `buildLocalPreTurnRadar`: токенизация RU+EN со стоп-словами, FTS5-буст топ-10 токенов, детект отрицаний («не трогай X»), мягкий tie-breaker по хвосту прошлого ответа, возрождение только по запросу                                                                                                          |
| Redactor        | `src/redactor.js` (78)                                                                  | 13 правил: PRIVATE_KEY, GOOGLE_API_KEY (AIza…), ANTHROPIC (sk-ant…), OPENAI (sk-…), GITHUB_TOKEN, SLACK, AWS AKIA/ASIA, JWT (eyJ…), STRIPE, TELEGRAM, BEARER, URL-креды, ENV_SECRET; base64≥600 → `[BASE64_BLOB:…c]`; data-URI → маркер размера                                                               |
| Парсеры         | `src/parsers/` (2 293)                                                                  | `codex.js` (660; JSONL+hooks.json), `antigravity.js` (611; transcript.jsonl + conversation_summaries.db), `opencode.js` (485; plugin+settings-DB), `claude.js` (242; JSONL+session_id с префиксом — PR#1), `kiro.js` (222; sessions + workflow-step субагенты)                                                |
| Синк            | `src/history_sync.js` (1 178), `src/importer.js` (348)                                  | инкрементальный реиндекс, кэш-файлы, `fs.watch` на .md/Obsidian (v1.11+)                                                                                                                                                                                                                                      |
| Знания          | `src/knowledge.js` (984)                                                                | индексация локальных .md (Obsidian/Jekyll/Hugo), FTS5 «sub-5ms» для радара; `mirrorChronicleToMarkdown` → `cards/*.md` + `_kb-index.md` с `[[wikilinks]]`                                                                                                                                                     |
| Установка хуков | `src/setup.js` (2 310)                                                                  | Codex `$CODEX_HOME/hooks.json` (trust-hash байтово стабилен), Claude `.claude.json` UserPromptSubmit/Stop, OpenCode-плагин, Kiro hook, AntiGravity `~/.gemini/config/hooks.json` (`crossmem-radar`); injectMode `on_demand`/`every_turn`                                                                      |
| Daemon          | `src/core_daemon.js` (1 349)                                                            | порт 39229 (loopback), boot-lock, watchdog 60с, self-healing cleanup, health-telemetry (локальный json)                                                                                                                                                                                                       |
| Апдейтер        | `src/updater.js` (574)                                                                  | только `github.com/WiseYaroslav28/crossmem` releases; проверка main+beta; НЕТ авто-исполнения скачанного без валидации [HIGH]                                                                                                                                                                                 |
| UI              | `src/unified_ui.js` (7 487), `ui_i18n.js` (8 569), `webui.js` (1 692), `hud.js` (1 289) | 12 локалей 100% coverage; native-панель в IDE; HUD                                                                                                                                                                                                                                                            |
| AGF MCP         | `antigravity…/index.js` (269 КБ)                                                        | 9 tools: `get_features_status`, `set_auto_update`, `check_github_updates`, `force_backup_sync`, `apply_update_patch`, `search_conversations`, `get_related_conversations`, `read_conversation_turns`, `gemini_decide` (+`gemini_decision_status`)                                                             |
| AGF инъекция    | `auto_patcher.cjs` (119 КБ), `localization_injected.js` (4,5 МБ), `build.cjs`           | CDP `Runtime.evaluate` по всем окнам (порт 9222), пересборка app.asar, V8 syntax-проверка патча, hot-reload локализации                                                                                                                                                                                       |

Рисунок 1 — карта системы: `mermaid_crossmem/cm1_stack.png`.

## 5. Архитектура CrossMem (задание 2)

![Стек CrossMem](mermaid_crossmem/cm1_stack.png)

_Рисунок 1: пять парсеров IDE питают единую SQLite; MCP-server и daemon обслуживают агентов; redactor стоит до записи; Obsidian-mirror выгружает карточки наружу._

**SQLite-схема.** Ядро — `~/.crossmem/memory.db`: `projects(project_key…)` ← `sessions(source, session_uid, file_path, last_activity_at)` ← `messages(session_uid, turn_index, role)`; полнотекстовый `messages_fts` — FTS5 поверх content=messages — покрывает роль и текст; `session_signals` хранит извлечённые сигналы (signal_type/signal_key); `chronicle_topics` — карточки (детально ниже); `chronicle_links` — рёбра (relations: interacts/supersedes/blocks и др. из `LINK_RELATIONS`); `chronicle_revisions` — история версий карточки; `ephemeral_radar_state` — состояние последнего радара на сессию; `media_index` — L0-суммари изображений/PDF/аудио; `bookmarks` — закладки сообщений; `settings` — scope-based настройки. FTS5-токенизатор `unicode61 remove_diacritics 2` — многоязычная [HIGH].

**Гибридный retrieval.** `searchMemoryEnhanced` (search.js): FTS5 BM25 с весами (1.0, 2.2, 0.8) → нормализация сигмоидой `mag/(mag+2.5)` → покрытие терминов ×(0.45+0.55·coverage) → мягкое затухание свежести (halfLife; никогда не «хоронит» старый канон: 180d+ даёт 0.90, не 0) → буст своего проекта ×1.15 → Relation Graph boost → minScore-фильтр. Режимы деградации: `fts5_exact` → `fts5_and` → `fts5_and_or`. Опционально — семантика: локальные ONNX-векторы (transformers.js, профили e5-small/gemma-300m с калиброванными порогами cosine), либо ollama (bge-m3), либо gemini-embedding-001; далее RRF-слияние и rerank через BYOK Gemini (`rerankSearchHitsWithGemini`). Заявка «<50ms» правдоподобна для FTS-пути [оценка]: после первичной индексации поиск — это один SQL-запрос к FTS5 без сети; измеренное время печатаётся в выдаче («fast search elapsed ms»).

**MCP-сервер.** stdio-транспорт; инструменты: `memory_search` (богатая схема аргументов: sources/scope/workspace/sessionUid/role/since/includeChronicle/includeMedia/minScore/limit/syncFirst), `memory_read_turns` (чтение ходов сниппетами), плюс регистрация app-инструментов `crossmem` (открыть дашборд: вкладки wizard/chat-settings), `crossmem_app_state`, `crossmem_app_settings` (never echoes raw secrets), Smart Compact — с пометкой app-only visibility. Хост-детект подстраивает политику под вызывающий IDE [HIGH].

**HTTP API и Web UI.** Единый daemon `127.0.0.1:39229`: WebUI (search/chronicle/media/wizard/diagnostics/wrapped), MCP-app endpoint, health/heartbeat; loopback-only [HIGH].

**События и watchers.** Хуки IDE (Codex hooks.json, Claude UserPromptSubmit/Stop, OpenCode-плагин, Kiro, AntiGravity crossmem-radar) → pipeline (`executeMemoryPipeline`) → парсеры → redactor → SQLite; `fs.watch` на knowledge-папках; фоновый инкрементальный синк (`scheduleBackgroundSync` / `runIncrementalSyncNow`) — поэтому `syncFirst:false` не блокирует поиск.

**Obsidian/Markdown.** Двунаправленно: (а) knowledge-папки (Obsidian/Jekyll/Hugo/ticket) индексируются в отдельный FTS («sub-5ms») и подключаются к радару; (б) `crossmem kb mirror --target .crossmem-kb --auto on` выгружает Chronicle в `cards/*.md` + `_kb-index.md` с `[[wikilinks]]`, не трогая рукописные .md [HIGH].

## 6. Chronicle: три уровня памяти (задание 3)

![Поток Chronicle](mermaid_crossmem/cm2_chronicle.png)

_Рисунок 2: жизненный цикл карточки — от хука IDE через LLM-экстракцию и дедуп к трём планам выдачи и радару._

**Что такое «три уровня» на самом деле.** Схема хранит карточку целиком в `chronicle_topics`; «слои» — это проекции: **L0** — исходные сообщения (`messages`/`messages_fts`): полная история, не сжимается; **L2** — `layer2_summary`: сжатая суть (2-5 предложений) для среднего плана контекста; **L3** — `layer3_json`: структурированная карточка `{goal, rationale, canonFacts[], optionBranches[], knownDefects[], nextSteps[], sycophancyFlip}`. Выдача — «три плана» (`classifyCardsIntoPlanes`): P1 — активные заголовки (L1-строки `formatL1Line`), P2 — блоки layer2, P3 — архив [HIGH]. Максимальные лимиты: 400 знаков на факт, 220 на lineage, 4 латеральных ссылки, 5 pros / 3 cons — жёсткая гигиена контекста.

**Извлечение.** Хук Stop/UserPromptSubmit запускает Chronicle-extract через LLM (BYOK Gemini, любой OpenAI-совместимый, или локальный Ollama; выбор — «Pick Your Balance of Cost, Privacy & Quality»); вывод парсится `sanitizePromptTags` (защита от инъекции тегов SYSTEM_MESSAGE/USER_REQUEST из чат-текста), факты — `normalizeCanonFacts`/`applyFactOperations` с fact-слотами и шагами.

**Выбор важных событий.** TRANSIENT_FACT_RE отфильтровывает временные статусы («на согласовании», «pending decision», «tbd» — RU+EN); `scoreMiddleTurnSignal` (в compact.js) взвешивает середину транскрипта; решение повышает вес карточки, пустой чат-шум — нет.

**Дедупликация.** `buildCardMaterialHash` — хэш материала карточки (g/l2/r/f/b/d/ns/sf-поля): идентичный материал не создаёт новую тему, а инкрементирует версию; `saveRevision` пишет дифф в `chronicle_revisions`. Для веток — `jaccardSimilarity` токенов заголовков (порог в `previewBranchMerge`/`mergeBranchToProject`).

**Противоречия и актуальность.** `epistemic_status` (unverified/… из `EPISTEMIC_STATUSES`) и `superseded_by`/`interrupted_by`-ссылки: новое решение **не удаляет** старое, а помечает превзойдённым — история сохраняется в ревизиях; `sycophancyFlip` фиксирует смену позиции агента; `normalizeOptionBranches` ведёт ветки решений (включая rejected — «зачем мы отвергли вариант X»); `autoCloseParentDefects` закрывает родительские дефекты, когда дочерний шаг их лечит.

**Обновление/удаление и гигиена.** `version`+`updated_at`, политика `filterRowsByChroniclePolicy` (isolation: strictWorkspace, linked-группы, NDA-2-tier, session-scoped scope_session_uid), `touchTopicIndirectly` (окно 100 ходов), `autoCoolStaleCards` — остывание неактивных тем по turn-окну; pinned-карточки не остывают. Удаления как такового нет — есть состояния (`CLOSED_STATES`) и архив P3: «память не теряется, а охлаждается».

**Привязка к проектам/сессиям.** `project_key` (workspace-путь через project_key.js) на каждую карточку; `last_session_uid`/`last_source`; сессии ребейсятся `reassignSessionProject`; ветки проектов сливаются `mergeBranchToProject` с миграционным брифом `compileProjectMigrationBrief`.

## 7. Context Engineering (задание 4): реализовано vs заявлено

| Механизм           | Статус     | Как реализован [HIGH]                                                                                                                                                               |
| ------------------ | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Context X-Ray      | реализован | HUD/topbar: живой % контекста Codex (чтение React-fiber conversationId), quota-окна (quota.js: минуты→%, 5h/weekly), «0 OpenAI calls» — читает локальную телеметрию Codex           |
| Smart Compact      | реализован | compact.js: `extractCheckpointCore` ≤12k знаков + `analyzeActiveWindowTranscript` + скелет медиа + LLM-тезисы (COMPACT_THESIS_SYSTEM); сохранённый % печатается (`computeSavedPct`) |
| Pre-Turn Radar     | реализован | `buildLocalPreTurnRadar`: локальный BM25-буст по токенам запроса, отрицания, лимит 600 карточек, `ephemeral_radar_state` на сессию; LLM не используется — 0 токенов                 |
| Memory Retrieval   | реализован | см. раздел 5 (гибрид + политика изоляции)                                                                                                                                           |
| Secret redaction   | реализован | 13 regex-правил до записи/экспорта/BYOK; data-URI → маркер размера [HIGH]                                                                                                           |
| Media pointers     | реализован | media_index/media_indexer: L0-суммари картинок/PDF/аудио; base64-блобы не индексируются                                                                                             |
| Token reduction    | реализован | три плана P1/P2/P3 + чар-бюджеты PRESET_CHAR_BUDGETS + лимиты фактов/lineage                                                                                                        |
| Сохранение решений | реализован | kind=decision/fact/handoff/exploration + rejected branches + sycad-flip                                                                                                             |

_Маркетинговое против реального:_ «sub-50ms» — только FTS-путь на проиндексированной базе и без syncFirst [оценка]; «3-layer» может звучать как три хранилища — на деле три проекции одной записи (разобрано выше); «Zero telemetry» — верно для сети, но health-telemetry.json пишется локально (и это честно названо). Названия функций и лимитов — прямые ссылки на код.

## 8. Интеграции (задание 5) и AntiGravity Features (задание 7)

**Как подключается каждая среда** [HIGH — из setup.js/config.js]:

- **OpenCode Desktop/CLI**: парсер storage-БД (485 строк) + собственный plugin-hook (не MCP-конфиг!) + `opencode_launcher.js`; MCP для Desktop-агентов — через конфиг OpenCode.
- **Codex Desktop/CLI**: парсер `~/.codex` JSONL + `$CODEX_HOME/hooks.json` (trust-hash байтово стабилен между патчами) + MCP-конфиг + `codex_launcher.js`/topbar-runtime (React-fiber conversationId); поддержка субагентов.
- **Claude Code/Desktop**: парсер `~/.claude/projects/*.jsonl` + MCP в `.claude.json` + хуки UserPromptSubmit/Stop (фикс session_id из PR#1); статус Community-Verified (Beta).
- **Google AntiGravity**: парсер `~/.gemini/antigravity/brain/<uuid>/…/transcript.jsonl` + conversation_summaries.db + официальный хук `~/.gemini/config/hooks.json` (`crossmem-radar`, v2.0) + AGF-инъекция UI.
- **Kiro IDE**: парсер `~/.kiro/sessions` (workflow-step = субагенты) + hook-файл; паритет закреплён тестом `ide_parity_contract.test.js`.

Форматы истории: JSONL (Codex/Claude/AntiGravity), SQLite-БД (OpenCode, Kiro), protobuf+db (AGF читает .db AntiGravity read-only). Read: все; Write: CrossMem пишет только в свою БД + конфиги/хуки при явном сетапе; **агентам доступна запись памяти только через MCP `crossmem_app_settings`/Chronicle-экстракцию — не в файлы IDE** [HIGH].

**Насколько легко добавить новую среду без изменения ядра** — главный вопрос задания. Ответ: **парсер — изолированный модуль** `src/parsers/<ide>.js` с экспортом `indexAllSources`-контракта + строка в IDE_META/конфиг + регистрация в `parsers/index.js`; MCP-сторона не меняется вовсе. Это подтверждено 5-ю парсерами одинаковой формы (242-660 строк) и тестами паритета [HIGH]. Ограничение: если у среды нет локальных файлов истории/хуков — нужна интеграция иного рода (API-запись), чего CrossMem пока не предлагает.

**AntiGravity Features: что свое, что чужое.** Свое [HIGH]: 12-языковая локализация (OS Auto-Detection; localization_injected 4,5 МБ), UI-инъекция CDP (порт 9222; перечисляет окна через `CDP.List`, `Runtime.evaluate` в каждое), чат-закладки с лейблами, ширина чата, markdown-экспорт, quota/HUD-индикаторы, бэкапы окна/агентов (backup_manager), автообновление с GitHub (проверка main/beta, V8-валидация, hot-reload CDP), `gemini_decide` — батч-решения до 1000 вопросов одним нулевым output-токен проходом (BYOK-пул ключей с RPD/RPM/TPM-failover) — уникальная функция. Чужое: `search_conversations`/`get_related_conversations`/`read_conversation_turns`/Chronicle/Smart Compact — делегированы CrossMem через crossmem_bridge (одна БД). **Универсальные решения для других IDE**: CDP-инъекция и asar-патчинг применимы к любому Electron-приложению (VS Code-форки, Windsurf и т.п.); локализация-движок — словарь+инъекция версионных строк; «Zero-CDP»-режим — патч app.asar. Непереносимы: quota-парсинг привязан к телеметрии Codex; conversationId React-fiber — к DOM AntiGravity/Codex.

## 9. Security & Privacy Audit (задание 6)

Проверено кодом, без доверия заявлениям [HIGH, если не указано иное]:

1. **Local-first/сеть**: во всём `src/` нет внешних URL, кроме github.com/raw.githubusercontent.com (обновления/инсталлер) и опциональных BYOK-endpoint'ов (Gemini/OpenAI-compat/Ollama — включаются только при наличии ключа/URL). WebUI/daemon — строго `127.0.0.1` (39229). AGF: HTTP-серверы loopback-only, Origin/CSRF-валидация (SECURITY.md), кrossmem_bridge обращается к локальному daemon.
2. **Телеметрия**: сетевой отправки нет; «telemetry» в коде — локальные health-снапшоты (`health-telemetry.json`) и чтение локальной телеметрии Codex для quota. Diagnostics-репорты — «double-redacted, zero API keys, zero chat text, zero local paths» → GitHub Issues через аккаунт пользователя [MED-README, механизм редукции виден в коде].
3. **Ключи**: BYOK-ключи хранятся локально (settings_store; AGF — 0600-права), никогда не логируются и не выводятся инструментами («never echoes raw secrets» — проверено в mcp_server.js) [HIGH].
4. **Secret redaction**: 13 правил до записи/экспорта/BYOK — PrivateKey, AIza, sk-ant, sk-, gh_, xox, AKIA/ASIA, JWT, Stripe, Telegram, Bearer, URL-creds, ENV_SECRET; плюс data-URI/base64-коллапс [HIGH].
5. **Файловая система**: чтение историй IDE — только чтение; CrossMem пишет в `~/.crossmem/`; патч asar у AGF — модификация приложения (см. п. 8) — единственное вторжение в чужие файлы, с бэкапом и V8-валидацией.
6. **SQLite**: файл в домашнем каталоге; шифрования нет — защита = права ОС (что честно; для угроз-модели «другой процесс пользователя» — слабое место [оценка]); WAL/lock-файлы для параллельного доступа; ONNX-индекс под lock (`acquireOnnxIndexLock`).
7. **Изоляция процессов**: boot-lock демона, watchdog, автошатдаун при простое; MCP-сервер — отдельный stdio-процесс на IDE.
8. **MCP-атакующая поверхность**: `memory_search` принимает текст запроса — промпт-инъекция через найденный контент возможна на стороне агента, но CrossMem сам не исполняет найденное; `sanitizePromptTags` вырезает фейковые теги SYSTEM_MESSAGE/USER_REQUEST/CONTEXT_SUMMARY из чат-текста при экстракции — прямая анти-инъекция [HIGH].
9. **Инсталляторы**: `install.sh`/`install.ps1` — скачивание только с github.com/WiseYaroslav28 (releases/latest → asset, fallback tarball main), `curl | bash`-паттерн — стандартный, но код не подписан: доверие = доверие репозиторию; в скриптах нет пост-установочных внешних вызовов.
10. **Автообновления**: CrossMem — явные проверки (main/beta) без автозапуска чужого кода [HIGH]; AGF — `set_auto_update` включает фоновую загрузку+установку локализации с GitHub с V8-валидацией и hot-reload — **автономное обновление исполняемых патчей включено по умолчанию?** — по умолчанию включено auto-update локализации [MED], это нормальный supply-chain риск: компрометация репо = выполнение кода на машинах пользователей (митигируется бэкапами asar и V8-проверкой, но не подписью).
11. **Backup/recovery**: AGF — backup_manager (окно/агенты); CrossMem — ревизии карточек + mirror .md; инкрементальные кэши; авто-репар в Diagnostics [MED].

**Вердикт по приватности**: заявление «local-first» подтверждено кодом для CrossMem; для AGF — верно с оговоркой: система патчит app.asar и держит CDP-порт 9222 открытым для локальной отладки AntiGravity — любой локальный процесс может подключиться к CDP (стандартный риск devtools-порта) [оценка/HIGH-факт наличия CDP].

## 10. Сравнение с аналогами (задание 8, Deliverable 5)

Все данные аналогов верифицированы по живым источникам 13.12.2026 (releases.atom, commits-фиды, LICENSE, PyPI/npm).

| Система                                              | Версия/пуш     | Лицензия                                                                                                           | Хранилище/retrieval                                     | Multi-agent/проекты                                                               | Ключевой компромисс                                               |
| ---------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| **CrossMem 1.12.2**                                  | 13.12.2026     | MIT                                                                                                                | SQLite+FTS5×2, ONNX/ollama векторы, RRF+rerank, 3 плана | 5 IDE-хостов, project_key+sessions; изоляция политикой                            | Монолит одного автора; без облака; LLM нужен для Chronicle (BYOK) |
| Mem0 v2.2.1 (08.12.2026)                             | Apache-2.0     | векторные сторы (Qdrant…), ADD-only extraction                                                                     | user_id/agent_id/run_id через API                       | Консолидация переложена на retrieval: старые факты не удаляются (риск накопления) |
| Letta v0.16.8 → letta-code 0.34.98                   | Apache-2.0     | Postgres+pgvector/SQLite; core blocks + archival                                                                   | shared blocks между агентами                            | V1-сервер в archive-ветке; для Windows: SQLite/pip; сервер тяжелее                |
| Graphiti core 0.32.1 (v1.0.0rc1)                     | Apache-2.0     | темпоральный граф фактов (Neo4j/FalkorDB/Neptune/Relate), provenance-episodes                                      | group_id                                                | Богатейшая модель фактов, но ingestion — LLM на каждую вставку (дорого/медленно)  |
| Zep CE v1.0.2                                        | Apache-2.0     | (сервер прекращён 02.04.2025, SaaS-only)                                                                           | (нет)                                                   | **Discontinued**: в качестве self-host не рассматривать                           |
| OpenMemory (mem0ai) v0.0.1                           | MIT            | **Продукт заменён**: теперь CLI переноса сессий Claude/Codex/OpenCode; старый MCP-сервер в archive-снапшоте        | (нет)                                                   | Не система памяти; для памяти mem0 рекомендует свой self-hosted server            |
| Hindsight v1.3.2 (10.12.2026; тег v2.0.0 без релиза) | MIT            | Postgres (embedded .pg0/внешний) + Oracle; banks; retain/recall/reflect; observations-консолидация; встроенный MCP | банк на агента/проект (изоляция, но обмен затруднён)    | Самый близкий «философски»; тяжелее в деплое, консолидация асинхронная            |
| MCP server-memory (npm 2.2.3)                        | MIT→Apache-2.0 | knowledge graph в локальном JSON                                                                                   | общий файл                                              | Reference-implementation: без поиска/эмбеддингов/LLM                              |
| doobidoo/mcp-memory-service v13.3.0                  | Apache-2.0     | SQLite+FTS + ONNX-эмбеддинги, REST+MCP+OAuth, X-Agent-ID, SSE, автоконсолидация                                    | пер-агентная фильтрация                                 | Архитектурно ближайший сосед CrossMem; без IDE-парсеров и хуков                   |
| LangMem 0.0.30 (PyPI 10.2025)                        | MIT            | SDK поверх LangGraph BaseStore                                                                                     | LangGraph-платформа                                     | Библиотека-клей: хранилище — ваше; релизная активность низкая                     |

**Архитектурный вывод.** Спектр: Mem0/Hindsight оптимизируют extraction+retrieval для диалоговых агентов (факты/убеждения, облако или self-host-сервер); Graphiti — целостность и темпоральность фактов любой ценой (LLM-граф); MCP-серверы — примитив общего файла; Letta — агент как объект с core-блоками. **CrossMem занимает пустовавшую нишу: память кодинг-агентов на одной машине**, где сессии уже лежат в файлах IDE — он их индексирует, не требуя изменения агентов, и добавляет сжатую проектную память с политиками изоляции. Уникальные активы: 5 парсеров + хуки 5 сред, Chronicle-карточки с эпистемикой и ревизиями, pre-turn radar с 0 LLM-токенов, redactor-дисциплина, mirror в Obsidian. Слабости: нет distributed-режима, нет шифрования БД, автор-одиночка, LLM-зависимость Chronicle.

## 11. Интеграция в SuperAgents OS (задание 9): варианты A / B / C

![Варианты A/B/C](mermaid_crossmem/cm4_abc.png)

Текущие точки OS [HIGH]: `kernel/services/memory-engine.ts` (MemoryService implements IMemoryEngine), `memory-orchestrator.ts`, `memory-mcp-server.ts` (built-in MCP в mcpService), `session-memory-service.ts`, `embedding-service.ts`, `services/memory/` (episodic, emotional, palace, quality-gate, prune-scheduler), Memory Center / Wiki-Brain (Orama BM25) — всё поверх Dexie/IndexedDB; bootstrap Tier 5-6.

**A. CrossMem как внешний Memory Service.** CrossMem-процесс крутится рядом; OS-агенты получают `memory_search`/`memory_read_turns` через mcpService (внешний stdio-MCP). Плюсы: нулевые изменения ядра; готовая изоляция проектов; CrossMem параллельно обслуживает IDE-агенты пользователя (Codex/Claude/OpenCode) — ОС видит их память. Минусы: две памяти (Dexie + SQLite) без синхронизации; Chronicle-запись из OS невозможна (только via hooks IDE); Chrome/IndexedDB не видит файловую БД. Сложность: низкая (конфиг MCP). Зависимости: Node 22+, CrossMem-процесс. Риски: расхождение контекстов; лимит браузерного файла БД. Совместимость: стек не меняется. Масштаб: до «машина+её IDE».

**B. CrossMem через MCP в агентную инфраструктуру.** OS регистрирует CrossMem как fleet-инструмент: Assistant/агенты вызывают memory_search в прехуке чата; Chronicle-экстракция идёт через CrossMem-хук (simulated: OS отправляет транскрипт в CrossMem через его app-settings API/MCP). Плюсы: двусторонний поток; единая модель карточек для OS-агентов и IDE-агентов; политика scope в аргументах. Минусы: двойная схема памяти (карточки OS в Dexie vs карточки CrossMem в SQLite) нуждается в маппере; Chronicle-LLM расход поверх LLMRegistry. Сложность: средняя. Зависимости: + контракт `crossmem_card` в типах OS. Риски: рассинхронизация политик изоляции. Совместимость: хорошая (MCP уже в kernel). Масштаб: одна машина, много агентов. **Рекомендуемая стартовая точка.**

**C. Собственный Shared Memory Layer (заимствование архитектуры).** Портировать в OS ядро CrossMem-идей: SQLite (Tauri-sidecar или Node-сервис ОС) с FTS5 + таблицы `chronicle_*` (layer2_summary/layer3_json/superseded_by/revisions), three-plane retrieval, redactor-модуль, radar на токенах, mirror в Wiki-Brain. Плюсы: единая память; Dexie остаётся кэшем UI; полный контроль; отсутствие внешнего процесса. Минусы: дублирование 3-4K строк логики; поддержка ложится на OS; потеря 5-IDE парсеров (или оставить CrossMem для них рядом — гибрид). Сложность: высокая. Риски: баги миграций; расползание схем. Совместимость: требует изменения kernel/services (Tier 5-6). Масштаб: распределённый (фаза 5 — gateway + provenance).

## 12. Универсальная кросс-агентная память (задание 10)

Проекция для OS (на базе лучших решений CrossMem + результаты сравнения):

- **Shared Memory Gateway**: единственный писатель/читатель между средами (MCP+HTTP loopback; в OS — memory-orchestrator). Агенты не трогают файлы друг друга.
- **Agent Identity**: `agent_id` (среда+роль) на каждой записи + `X-Agent-ID`-подобная фильтрация (как mcp-memory-service): агент A видит чужие записи по opt-in, свои — всегда.
- **Project-scoped memory**: `project_key` от workspace-пути (project_key.js CrossMem) — первичный скоуп; linked-группы проектов — по ребру «linked».
- **Session / Episodic**: session_uid + turn_index (сообщения не редактируются, только индексируются); эпизоды = сессии (в OS уже есть episodic-memory — вять как источник L0).
- **Semantic**: карточки layer2/layer3 + векторы (embeddingService OS ⇄ ONNX-профили CrossMem).
- **Procedural**: kind=decision/fact/handoff + knownDefects/nextSteps — «как мы работаем» отдельно от «что случилось» (у OS — workflow-distiller).
- **Knowledge Graph**: chronicle_links (interacts/supersedes/blocks) + Wiki-Brain-граф OS — рёбра между карточками и заметками; provenance: source_anchors_json (точные якоря в исходных сессиях).
- **Lifecycle**: version++ при материальном изменении; ревизии; autoCool по окну ходов; pinned — вечно; «удаление» = P3+закрытие (ничего не теряем).
- **Consolidation**: фоновый дистиллятор (как sleeptime Letta / observations Hindsight): слияние дублей по material-hash, кристаллизация фактов из эпизодов.
- **Conflict Resolution**: superseded_by + epistemic_status + confidence + sycophancyFlip — новая информация не перезаписывает старую, а сменяет с сохранением истории.
- **Versioning/Provenance**: chronicle_revisions + source_anchors — ответ «почему мы решили X» проверяем до цитаты.
- **Permissions**: filterRowsByChroniclePolicy-аналог: strictWorkspace, linked, NDA-tier, session-scoped; в OS добавить role-based (агент-командир пишет, рядовой читает).
- **Retrieval Policies**: three planes P1/P2/P3 + char-бюджеты (PRESET_CHAR_BUDGETS) — контекст-инженерия как настройка, а не магия.

Агенты сохраняют независимость: их приватный рабочий контекст (сессия) остаётся в их среде; общим делается только кристаллизованное (карточки/факты/решения) через gateway с политиками. Это и есть «обмениваться знаниями, не сливаясь в один контекст».

## 13. Implementation Roadmap (задание 11, Deliverable 8)

![Дорожная карта](mermaid_crossmem/cm5_roadmap.png)

- **Фаза 1 — минимальная интеграция (1-2 недели)**. Модули: `mcpService` + внешний crossmem-MCP; Assistant-прехук вызывает `memory_search` при старте хода (аналог pre-turn radar). Интерфейсы: конфиг MCP-сервера в настройках ОС; ответ — markdown-сниппеты. Зависимости: Node 22, CrossMem 1.12.2. Критерии готовности: `memory_search` отвечает <100ms на запросе из Assistant; secret-маскирование видно в выдаче; в настройках — переключатель изоляции (project/all).
- **Фаза 2 — общая память (2-4 недели)**. Модули: расширение `memory-mcp-server` ОС двусторонним мостом: `crossmem_chronicle_get/put` + маппинг карточек в типы ОС (`CrossmemCard` в types); agent_id в каждом вызове. Критерии: карточка, созданная агентом ОС, видна в CrossMem WebUI и наоборот; дедуп material-hash срабатывает на повторной записи.
- **Фаза 3 — мост в Wiki-Brain и граф (3-5 недель)**. Модули: cron/hook синхронизация `chronicle_topics` → Wiki-Brain-страницы (kind=decision → wiki-страница «Решения»), рёбра chronicle_links → в NavGraph; FTS5-поиск CrossMem объединён с Orama-BM25 в unified-результаты Memory Center. Критерии: поиск из Memory Center возвращает хиты обеих систем с провенансом; Obsidian-mirror `.crossmem-kb` подключается как knowledge-папка.
- **Фаза 4 — автоконсолидация (4-6 недель)**. Модули: `memory-prune-scheduler` + `autoCool`-аналог поверх Dexie-карточек; фоновый distiller (LLM через LLMRegistry, дешёвая модель) сжимает эпизоды → карточки с epistemic_status; quality-gate пропускает карточки с confidence ≥ порога. Критерии: рост БД контролируем (нет бесконечного накопления); «почему мы решили X» отвечает ревизией.
- **Фаза 5 — распределённая память (6+ недель)**. Модули: Memory Gateway как отдельный сервис (loopback HTTP + auth-token), несколько машин/сред пишут через gateway; provenance-поля обязательны; conflict-resolution через superseded_by-протокол (last-writer-wins запрещён). Критерии: две инсталляции ОС на разных машинах делят карточки одного проекта; полные тексты не покидают машину-источник (ходят только карточки).

## 14. Deliverable 9. Что переиспользовать из CrossMem/AGF (по ценности)

1. **Модель Chronicle-карточки** (layer2/layer3, epistemic_status, superseded_by, revisions, knownDefects, optionBranches) — ядро долгосрочной памяти любого агента; портруется независимо от кода.
2. **Pre-Turn Radar** — локальный, 0-токенный подбор контекста по токенам запроса с отрицаниями; идеален для прехуков ОС.
3. **Redactor (13 правил)** — копировать как есть в любую запись памяти/экспорт.
4. **Политика изоляции** (strictWorkspace/linked/NDA/session) — модель разрешений памяти.
5. **Двух-F TS5 + материал-хэш дедуп + autoCool** — гигиена роста БД.
6. **Двусторонний Obsidian-mirror** — человеческий интерфейс к агентной памяти (в ОС — Wiki-Brain уже есть, но mirror-паттерн полезен).
7. **Парсер-контракт IDE** (изолированный модуль + индекс-цепочка) — если ОС будет читать чужие транскрипты.
8. **Из AGF: gemini_decide-паттерн** (батч-решения одним проходом с пулом ключей и RPD/RPM-трекингом) — для дешёвых массовых классификаций в конвейерах ОС.

## 15. Deliverable 10. Что реализовать самостоятельно в ОС

1. **Распределённый Gateway с auth** — у CrossMem нет; критично для фазы 5.
2. **Шифрование БД покоя** (SQLCipher-класс) — CrossMem полагается на права ОС.
3. **Ролевые разрешения памяти** (кто из агентов может писать в общий слой) — в CrossMem политики читателя, не писателя.
4. **Мультиязычная морфология для русского** — unicode61 не стеммит русские словоформы (FTS5 porter — только EN): для RU-проектов нужен кастомный токенизатор/синонимы.
5. **Консолидация «observations»-типа** (асинхронные убеждения, как Hindsight) — CrossMem кристаллизует события, но не выводит обобщения.
6. **Подпись обновлений** (у AGF авто-патчи без подписи) — если ОС возьмёт автообновление патчей.
7. **Мониторинг качества памяти** (eval-набор «нашла ли память релевантное?») — ни у CrossMem, ни у аналогов нет evals качества retrieval [оценка].

## 16. Deliverable 11. Неизвестные и неподтверждённые утверждения

1. «<50ms» — не измерено нами на наших данных; в коде нет бенчмарка; правдоподобно для FTS-пути, ложно при `syncFirst:true` [оценка].
2. Число пользователей/успеха AntiGravity-инъекции после обновлений самого AntiGravity — unknowable из кода; asar-патч хрупок к мажорным обновлениям Electron-приложения [оценка].
3. Security-границы `crossmem_bridge.js` (88 КБ, AGF→CrossMem) — прочитаны выборочно; формального аудита моста нет.
4. Codex hooks trust-hash: заявлена байтовая стабильность при патчах — не проверено на живом Codex.
5. «Zero vendor lock» — верно технически, но БД-схема не задокументирована как API: миграция на другую систему = ручной разбор SQLite.
6. Windows-реакция `fs.watch` на сетевых дисках/OneDrive — не тестировалось в этом исследовании.
7. Поведение Chronicle-LLM на неанглийских языках (RU) — промпты EN, метрики качества RU-экстракции неизвестны.
8. AGF auto-update по умолчанию: ожидание «on» из README не подтверждено дефолтом в коде [MED].
9. Совместимость `@modelcontextprotocol/sdk ^1.12.0` с будущими host-версиями (мажорные ломающие изменения MCP) — вне нашего контроля.
10. Почему автор держит два репо с перекрывающимся кодом (memory_vectors в AGF дублирует vectors.js CrossMem) — архитектурная причина неизвестна; риск расползания реализаций [оценка].

_Отчёт подготовлен 13.12.2026. Диаграммы (PNG + .mmd) — `download/mermaid_crossmem/`. Все утверждения уровня [HIGH] проверены чтением исходного кода склонированных репозиториев в этой сессии; [MED]/[оценка] помечены в тексте._
