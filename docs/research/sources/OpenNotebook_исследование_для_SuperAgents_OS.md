# Open Notebook как компонент инфраструктуры знаний для SuperAgents OS

## Глубокое техническое исследование

> **Дата:** 10 декабря 2026 г.
> **Объект:** [lfnovo/open-notebook](https://github.com/lfnovo/open-notebook) (v1.16.0, 2026-11-29; активные коммиты 2026-12-08). Клон от 2026-12-10, `--depth 50`.
> **Метод:** верификация из первых рук — построчное чтение исходников (миграции SurrealDB, все 23 api-роутера, graphs, домен), проверка MCP-пакета, внешних конкурентов (AnythingLLM, Khoj, Dify — по GitHub; Mem0, MegaMemory — верифицированы ранее в этой же сессии); уровни доверия High/Medium/Low; разграничение «факт / предположение» в Приложении.
> **Главный вопрос:** может ли Open Notebook служить переиспользуемым компонентом инфраструктуры знаний, исследовательской подсистемой или интеграционным слоем внутри SuperAgents OS (React 19 + Vite + TS; Kernel → Services → Panels; EventBus; Dexie/IndexedDB; Wiki-Brain с Orama BM25+embeddings; дебаты/синтез; assistant panel.list/read/act; MCP-интеграции)?
> **Короткий ответ:** Open Notebook — зрелый, активно развиваемый (коммиты за последние 2 дня до проверки), MIT-лицензированный **серверный research-инструмент** (self-hosted NotebookLM): SurrealDB + FastAPI + Next.js 16/React 19, полный CRUD по REST (111 эндпоинтов) и MCP (30+ инструментов), гибридный поиск (векторный + текстовый) на уровне функций БД, конвейер инжеста на LangGraph/content-core с 20+ провайдерами через esperanto. Он **не система персональной памяти и не git-native мозг** — это ноутбучная RAG-платформа с цитированием. Для SuperAgents OS ценны не его данные (SurrealDB-вендор-лок), а **механизмы**: многоэтапный `ask`-стратегист (до 5 параллельных поисков с инструкциями), трансформации (LLM-генерация контента из источников), дедупликация с SSRF-защитой, генерация подкастов, provider-абстракция. Рекомендация: **Интегрировать выборочно (B+C)** — как внешний research-сабмодуль через MCP/REST для тяжёлого инжеста (PDF/YouTube/аудио), плюс заимствование 5 механизмов в Wiki-Brain; **не** переносить SurrealDB/Next.js-стек и **не** дублировать поиск (Orama уже даёт BM25+векторы). Подробности — разделы 5–8.

---

## 1. Executive Summary

**Что такое Open Notebook (проверено, High).** Open-source (MIT, © 2024 Luis Novo) «open source реализация NotebookLM»: само-хостируемый исследовательский инструмент — ноутбуки → источники → заметки → чат с цитатами. Стек: Python (FastAPI, pydantic v2, LangChain/LangGraph 1.x) + Next.js 16.4.5/React 19.3.1 фронтенд; БД — **SurrealDB 2** (документно-графовая, SCHEMAFULL-таблицы + RELATION-таблицы); извлечение контента — content-core (docling/simple/YouTube); 20+ LLM-провайдеров и 11+ эмбеддеров через абстракцию **esperanto**; генерация подкастов (TTS, профили спикеров, до 4 голосов). Деплой: Docker Compose (2 сервиса: surrealdb + приложение), Windows native (community-doc: uv, Node 22.12+, SurrealDB 2.x, ffmpeg). 179 Python-файлов + 117 TS; 29 миграций SurrealQL с up/down; тесты (pytest, vitest); i18n — 13 языков, включая русский.

**Пять ключевых находок.**

1. **Полный программный доступ — главный актив.** REST API: **111 эндпоинтов** в 23 роутерах (посчитано по `@router.*` — Приложение A), полный CRUD ноутбуков/источников/заметок/инсайтов, поиск (`/api/search`, `/api/search/ask`, `/api/search/ask/simple`), чат (сессии, стриминг, SSE), команды (jobs), модели, креденшалы, подкасты. MCP — отдельный пакет [`open-notebook-mcp`](https://pypi.org/project/open-notebook-mcp/) (PyPI 200, Epochal-dev): 30+ инструментов в 7 группах (notebooks/sources/notes/chat/search/models/settings) с полным циклом create→read→update→delete. **Внешний агент может автономно добавлять, запрашивать, изменять и организовывать research** — проверено по коду и докам.
2. **Гибридный поиск живёт в базе данных.** `fn::vector_search` (cosine over `source_embedding`, `source_insight`, `note` + union с `math::max(similarity)` и GROUP BY) и `fn::text_search` (полно-текстовые индексы), оба с опциональным фильтром `notebook_ids` (миграция 26) — SurreQL-функции, а не код приложения. Дедупликация — REST `/sources/check-duplicates` (по url/title/content/filename, «Never blocks», Cancel vs Proceed-anyway).
3. **Инжест — рабочий процесс LangGraph с ретраями.** `process_source_command` (max_attempts 15, exponential_jitter 1–120с — обход transaction conflicts SurrealDB v2), `_usable_engine` (docling/simple/auto), YouTube-обработка с отдельными классами ошибок (NoTranscriptFound, ExternalServiceError). Чанкинг: токеновый, default 400 (env `OPEN_NOTEBOOK_CHUNK_SIZE`, min 5, потолок 8192), эмбеддинг батчами с настраиваемым размером и EMBEDDING_MAX_RETRIES.
4. **`ask`-стратегист — ближайший аналог мульти-агентного исследования OS.** `open_notebook/graphs/ask.py`: LLM генерирует `Strategy{reasoning, searches[≤5]}` — каждый `Search{term, instructions}` исполняется параллельно, ответы агрегируются (`operator.add`), финальный синтез. `notebook_ids` скоупит каждый поиск. Это plan-and-execute retrieval — концептуально то, что OS делает дебатами, но внутри одного приложения.
5. **Ограничения, критичные для SuperAgents OS.** Single-user по дизайну (multi-user — только «Horizon»-направление, без дат); **нет графа знаний/онтологий** — только `refers_to` RELATION (chat_session→notebook) и record-ссылки; SurrealDB-вендор-лок (13 таблиц в 29 миграциях, вся бизнес-логика поверх SurreaQL — перенос на Dexie/IndexedDB означает переписывание слоя данных целиком); auth — опциональный общий **пароль** (PasswordAuthMiddleware, Bearer), без пользователей/ролей/ACL; порты публикуются на все интерфейсы по умолчанию.

**Сравнение (раздел 4).** Из 8 систем: NotebookLM — проприетарный эталон (без self-host, без API); Obsidian — локальные markdown-заметки (без LLM-RAG из коробки); AnythingLLM (69.1k★, MIT) — чат-центричный RAG с workspace-изоляцией, не KB; Khoj (38.4k★, **AGPL-3.0** — вирусная для встраивания) — personal AI second brain; Dify (163k★, кастом-лицензия на базе Apache с условиями) — LLMOps-платформа, не память; Mem0/MegaMemory — верифицированы в предыдущем исследовании. Wiki-Brain SuperAgents OS выигрывает в интеграции с ОС (дебаты/синтез/панели/EventBus) и офлайне; проигрывает в тяжёлом инжесте мультимодальных источников (PDF/аудио/YouTube) и в podcast-генерации.

**Рекомендация (разделы 5–8).** **Интегрировать выборочно.** Вариант B: Open Notebook как внешний research-сабмодуль через MCP (тяжёлый инжест: PDF/YouTube/аудио → источники с цитатами; `ask`-стратегист для research-задач) при сохранении Wiki-Brain как основной памяти. Вариант C: заимствовать 5 механизмов — ask-стратегию (fan-out ≤5 поисков с инструкциями) в дебаты, трансформации (LLM-генерация артефактов из источников), дедуп с подтверждением, чанкинг-конфиг (env-настройка размера), provider-абстракцию типа esperanto для LLMRegistry. **Не** импортировать: SurrealDB-слой, Next.js-фронтенд, повторение BM25+векторов (Orama уже есть), общую пароль-auth. Дорожная карта — раздел 7; риски — раздел 8.

---

## 2. Архитектура (проверено по коду)

### 2.1. Компонентные границы

```mermaid
flowchart TB
    subgraph ON["Open Notebook (docker-compose: 2 сервиса)"]
        subgraph BE["Python backend (api/)"]
            FA["FastAPI: 111 endpoints, 23 роутера<br/>(auth: PasswordAuthMiddleware, Bearer)"]
            CMD["commands/: process_source,<br/>run_transformation, embeddings, podcasts<br/>(retry 15, exponential_jitter)"]
            GR["graphs/ (LangGraph):<br/>source (инжест), chat, ask,<br/>source_chat, transformation"]
        end
        subgraph DOM["open_notebook/ (домен + утилиты)"]
            DM["domain/: Notebook, Source, Note,<br/>SourceInsight, SourceEmbedding,<br/>ChatSession, Asset, Transformation"]
            AI["ai/: esperanto-абстракция<br/>(20+ LLM, 11+ эмбеддеров, TTS/STT)"]
            UT["utils/: chunking (400 ток.),<br/>embeddings (батчи+retry),<br/>url_validation (SSRF), encryption"]
            POD["podcasts/: EpisodeProfile,<br/>SpeakerProfile, TTS-пайплайн"]
        end
        DB[("SurrealDB 2 (surrealdb:v2)<br/>13 таблиц, 29 миграций<br/>fn::vector_search / fn::text_search")]
        FE["frontend/ Next.js 16 + React 19<br/>(vitest, i18n 13 языков)"]
        MCP["open-notebook-mcp (PyPI, отдельный пакет)<br/>30+ tools: notebooks/sources/notes/<br/>chat/search/models/settings"]
    end
    EXT["Внешние агенты (Claude Desktop,<br/>VS Code, SuperAgents OS)"] -- "MCP (uvx, password env)" --> MCP
    MCP -- "REST http://localhost:5055" --> FA
    MCP -- "REST" --> FA
    FA <--> DB
    GR <--> DB
    CMD <--> DB
    FA --> FE
```

Границы проверены по: `docker-compose.yml` (2 сервиса: `surrealdb:v2`, `lfnovo/open_notebook:v1-latest`), `api/main.py` (include_router×5 + middleware: PasswordAuthMiddleware → auth → oversized-body-guard), `pyproject.toml` (esperanto>=2.28.0,<3; langchain>=1.3.9,<2; langgraph>=1.2.14,<2).

### 2.2. Схема данных (миграции 1–29, `open_notebook/database/migrations/*.surrealql`)

| Таблица                                                                       | Тип        | Ключевые поля (миграция)                                                                         |
| ----------------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------ |
| `source`                                                                      | SCHEMAFULL | title, topics, full_text, created/updated (1)                                                    |
| `source_embedding`                                                            | SCHEMAFULL | `record<source>`, order, content, `embedding array<float>` (1) — чанки с векторами               |
| `source_insight`                                                              | SCHEMAFULL | `record<source>`, insight_type, content, embedding (1)                                           |
| `note`                                                                        | SCHEMAFULL | title, summary, `note_type option<"human"\|"ai">` (1, 2)                                         |
| `notebook`                                                                    | SCHEMAFULL | ноутбук — контейнер источников/заметок                                                           |
| `chat_session`                                                                | SCHEMALESS | сессии чата                                                                                      |
| `refers_to`                                                                   | RELATION   | **единственная** RELATION-таблица: `FROM chat_session TO notebook` (3)                           |
| `reference`                                                                   | —          | связь notebook↔source (используется в `get_sources`: `in from reference where out=$notebook_id`) |
| `transformation`                                                              | SCHEMAFULL | name, prompt, transformation_type (domen `Transformation`, default_prompts)                      |
| `credential`                                                                  | SCHEMAFULL | провайдерские ключи, шифрование (`utils/encryption.py`)                                          |
| `artifact`, `episode`, `episode_profile`, `speaker_profile`, `podcast_config` | mixed      | подкасты: профили эпизодов/спикеров, сегменты                                                    |

**Функции БД (миграция 3 → 26):** `fn::vector_search($query, $match_count, $sources, $show_notes, $min_similarity, $notebook_ids)` — три под-выборки (source_embedding, source_insight, note) по `vector::similarity::cosine >= $min_similarity`, UNION, `GROUP BY id` с `math::max(similarity)`, `ORDER BY similarity DESC`; `fn::text_search($query_text, ...)` — полнотекстовые индексы (коммит 2026-12-08 «let text search use its full-text indexes again»).

### 2.3. Пайплайн инжеста (`graphs/source.py` + `commands/source_commands.py`)

1. Создание source через REST (`POST /api/sources`: link/file/text; SSRF-проверка `utils/url_validation.py`); опционально `check-duplicates` перед созданием.
2. `process_source_command` (команда с retry: max_attempts **15** — «Handle deep queues (workaround for SurrealDB v2 transaction conflicts)», stop_on: ValueError/ConfigurationError/ContextLengthExceeded…): extraction через **content-core** (`ContentCoreConfig`, engine: auto/docling/simple, `youtube_preferred_languages`), с типизацией ошибок (NoTranscriptFound, NetworkError, UnsupportedTypeException…).
3. `trigger_transformations` — fan-out `Send` по каждому transformation (LangGraph).
4. Чанкинг (`utils/chunking.py`: токеновый, default **400**, min 5, env-потолок 8192) → эмбеддинг батчами (`utils/embeddings.py`: batch size по провайдеру, EMBEDDING_MAX_RETRIES) → `source_embedding`-ряды.
5. Placeholder-title fix (`_replace_placeholder_title`): одно условное UPDATE вместо load-and-save — «cannot overwrite a title the user set meanwhile».
6. Инсайты (`source_insight`) — генерируются трансформациями; `POST /api/insights/{id}/save-as-note` — конвертация в заметку.

**Retrieval:** `ask`-граф (`graphs/ask.py`): entry-LLM производит `Strategy{reasoning, searches[≤5]}` (PydanticOutputParser, `provision_langchain_model`); каждый `Search{term, instructions}` → поиск (вектор/текст); ответы накапливаются `operator.add`; финальный синтез. `notebook_ids` — скоуп («every search the strategy fans out runs only against sources/notes linked to these notebooks», #574, #87).

---

## 3. Управление знаниями: как представлены знания

- **Sources** — первичный материал (link/file/text/YouTube/PDF/аудио через content-core + ffmpeg): `source{title, topics, full_text}`; чанки — `source_embedding` (порядок, контент, вектор); производные — `source_insight{insight_type, content, embedding}` (например, саммари).
- **Notes** — заметки человека и AI (`note_type: "human" | "ai"`); AI-заметки создаются из инсайтов (`save-as-note`) и чат-сессий; цитаты — маркеры в тексте (коммит 2026-12-08: «render citation markers in notes as clickable links»).
- **Citations** — в чате: context из выбранных источников (`context_builder.py`), ответы с отсылками к source-чанкам; `source_chat` строит контекст с проверкой `_source_content_is_available`.
- **Transformations** — именованные LLM-операции над source (промпт + тип в таблице `transformation`; дефолтные промпты в `prompts/`: ask/chat/pattern/podcast/source_chat/transformation) — «Content Transformations» из README: обобщение/извлечение/синтез.
- **Дедупликация** — `find_duplicate_sources(type, url, title, content, filename)`; REST-ответ со списком совпадений (title, filename, dates, excerpt), клиенту — Cancel vs Proceed-anyway; «Never blocks».
- **Ограничения графов/онтологий (важно для OS):** знаний-графа **нет** — только плоские record-ссылки (`source_embedding.source`, `reference`) и одна RELATION (`refers_to: chat_session→notebook`). Нет typed edges, нет backlinks, нет superseding/версий заметок, нет тиров видимости. Топики — плоский `array<string>` на source. Гибридный поиск — сильный; **знаниевые связи — слабые** (прямое следствие: Wiki-Brain с Project/Topic Graph — здесь сильнее).

---

## 4. Сравнение (все внешние системы верифицированы 2026-12-10; Mem0/MegaMemory — из предыдущего исследования этой сессии)

| Система                             | Звёзды                            | Лицензия                         | Что это                                                                  | Инжест                                                                           | Retrieval                                                  | API/MCP                                                 | Граф знаний                     | Мульти-агентность                                                              | Вердикт для OS                                                                                                     |
| ----------------------------------- | --------------------------------- | -------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| **Open Notebook**                   | 42.7k★                            | **MIT**                          | self-hosted research-ноутбук (NotebookLM-альтернатива)                   | **сильнейший в классе**: PDF/аудио/YouTube/файлы (content-core, docling, ffmpeg) | гибрид (векторы+FT) в SurreaQL; ask-стратегист ≤5 поисков  | **REST 111 + MCP 30+ tools, полный CRUD**               | нет (record-ссылки, 1 RELATION) | агенты через API/MCP (автономно CRUD); collaboration — через общую БД, без ACL | **кандидат B+C**                                                                                                   |
| Google NotebookLM                   | —                                 | проприетарно                     | облачный research-ассистент по источникам                                | загрузка в Google-аккаунт                                                        | закрытый (Grounding)                                       | **нет публичного API/MCP**                              | нет                             | нет                                                                            | не встраивается; эталон UX                                                                                         |
| Obsidian                            | ~50k★ (коммерч., бесплатен лично) | проприетарно (лично)             | локальные markdown-заметки + плагины                                     | ручной; Web Clipper; LLM — плагинами сообщества                                  | плагины (dataview, omnisearch); без эмбеддингов из коробки | плагины; нет офиц. API/MCP                              | **wikilinks — сильный граф**    | нет встроенной                                                                 | не компонент: модель данных (markdown+links) уже превосходит Wiki-Brain в OS не полностью; интересен как UX-эталон |
| **AnythingLLM**                     | 69.1k★                            | MIT                              | приватный чат-RAG (workspace = изоляция)                                 | PDF/TXT/DOCX → collector                                                         | LanceDB (default) + 8 вектор-БД; BM25 нет                  | REST API (частичный); MCP заявлен                       | нет (документы = контекст чата) | встроенные агенты@Flow, no-code builder; multi-user (Docker, роли)             | не KB: чат-центричен; память — побочный workspace-контекст                                                         |
| **Khoj**                            | 38.4k★                            | **AGPL-3.0** ⚠️                  | personal AI «second brain» (web+docs)                                    | md/pdf/org/word/notion, image; семантический поиск                               | семантический (детали закрыты на странице)                 | клиенты (Obsidian/Emacs/Desktop/WhatsApp); API частично | нет данных                      | агенты (persona+tools), автоматизации, newsletters                             | **AGPL-вирусность**: встраивание кода в OS обязывает открыть код ОС — несовместимо с компонентным заимствованием   |
| **Dify**                            | 163k★                             | кастом (Apache 2.0 + условия) ⚠️ | LLMOps-платформа сборки приложений                                       | PDF/PPT RAG-пайплайн (datasets)                                                  | RAG-пайплайн с rerank                                      | REST+MCP (BaaS «все функции через API»)                 | нет (datasets, не KB)           | визуальные workflow + автономные агенты (sandbox)                              | не память: не подходит по классу; лицензия с условиями — проверять перед любым использованием                      |
| **Mem0** (из прошлого отчёта)       | 70.3k★                            | Apache-2.0                       | память для агентов (add-only, entity-linking)                            | диалоги (retain)                                                                 | fusion: семантика+BM25+entity, temporal                    | SDK py/ts, server, MCP                                  | entities cross-linked           | multi-user (платформа)                                                         | лучший чистый memory-слой, но не research/KB                                                                       |
| **MegaMemory** (из прошлого отчёта) | 948★                              | MIT                              | per-project SQLite knowledge graph (концепты от LLM)                     | код (LLM-индексер)                                                               | локальные эмбеддинги MiniLM + cosine                       | MCP 9 tools (CRUD концептов, merge)                     | **есть** (typed relations)      | опencode/Claude Code/Codex                                                     | ниша: project-codebase память; конфликтов с OS нет                                                                 |
| **Wiki-Brain (SuperAgents OS)**     | приватная база                    | —                                | в-ОС память: статьи+debate-synthesis, Orama BM25+embeddings, LLMRegistry | текст (в-ОС); тяжёлые медиа — слабо                                              | BM25+векторы в браузере (Orama)                            | внутри-ОС (panel.list/read/act) + MCP                   | **Project Graph + Topic Graph** | **мульти-агентные дебаты + синтез + оркестрация** (сильнейшая)                 | база; см. §5–6                                                                                                     |

**Ключевой вывод по сравнению:** Open Notebook — **лучший в классе «тяжёлый инжест мультимодальных источников + программный доступ»**; Wiki-Brain — лучший в классе «знаниевый граф + мульти-агентный синтез внутри ОС». Они **не дублируют**, а дополняют друг друга: ON поставляет и обрабатывает источники, OS синтезирует и организует знания. Дублирование только в поиске (BM25+векторы есть у обоих) — заимствовать ON-поиск не нужно.

---

## 5. Три архитектуры интеграции

### A. Open Notebook как внешний research-сабмодуль (сервер)

```mermaid
flowchart LR
    subgraph OS["SuperAgents OS (браузер)"]
        ORCH["Оркестрация: дебаты, synthesis,<br/>assistant panel.act"]
        WB["Wiki-Brain (Orama BM25+embeddings)<br/>— основная память ОС"]
        MCPCLI["MCP-клиент OS"]
    end
    subgraph ONS["Open Notebook (VPS/localhost, docker)"]
        ONAPI["REST 111 + open-notebook-mcp<br/>(пароль-аутентификация)"]
        ING["Инжест: content-core<br/>(PDF/YouTube/аудио/файлы)"]
        ASK["ask-стратегист (≤5 поисков)"]
        SDB[("SurrealDB")]
    end
    MCPCLI -- "1: add source (url/file)" --> ONAPI
    ONAPI --> ING --> SDB
    ORCH -- "2: research question (notebook scope)" --> ASK
    ASK -- "3: ответ с цитатами" --> ORCH
    ORCH -- "4: запись синтеза в Wiki-Brain" --> WB
```

- **Что получает OS:** тяжёлый инжест (PDF/аудио/YouTube — чего в браузере нет/слабо), готовый research-конвейер `ask`, подкасты. Wiki-Brain остаётся основной памятью; ON — «библиотека с лабораторией».
- **Цена:** второй сервис в эксплуатации (Docker, SurrealDB-том, бэкапы — см. §8), общий пароль без ACL (нужно изолировать сетево), зависимость OS-задач от доступности ON-сервера.
- **Оправдан, когда:** нужны источники, которые браузер не может обработать сам (большые PDF, аудио, YouTube-транскрипты), и/или пользователь уже ведёт research в ON.

### B. Интеграция через MCP/REST как «навык» агентов OS (рекомендуется)

Та же топология, но интеграция — на уровне инструментов: в MCP-конфиг OS добавляется `open-notebook` (uvx, `OPEN_NOTEBOOK_URL/PASSWORD`); ассистент и дебат-агенты получают инструменты: `add_source`, `list_sources`, `vector_search`, `text_search`, `create_note`, `create_chat_session`, `send_chat_message`, `ask` (по REST `/api/search/ask`). Скоуп — через `notebook_ids`: каждый проект OS отображается в notebook ON (1:1, по slug), изоляция на уровне фильтра поиска.

- **Плюсы:** минимальные изменения в ядре OS (одна строка в конфиге MCP + типизация инструментов); используется существующий паттерн OS «MCP-интеграции»; ON остаётся заменяемым (стандартный MCP-клиент).
- **Минусы:** те же эксплуатационные издержки сервера; цитаты ON придётся нормализовать в формат Wiki-Brain; latency сеть+LLM на `ask`.
- **Оправдан, когда:** у агентов OS должны появиться «руки» к внешнему research-хранилищу без переноса данных в Dexie.

### C. Заимствование компонентов и идей без импорта приложения (рекомендуется параллельно)

```mermaid
flowchart TB
    subgraph OS2["SuperAgents OS (цель)"]
        DEB["Дебаты/синтез (есть)"]
        WBS["Wiki-Brain schema (Dexie)"]
        LLMR["LLMRegistry (есть)"]
        SEARCH["Поиск Orama (есть)"]
    end
    subgraph IDEAS["Заимствуем из ON (паттерны, не код)"]
        I1["ask-стратегист: план ≤5 поисков<br/>с instructions на каждый"]
        I2["Трансформации: именованные LLM-операции<br/>над источниками (тип+промпт в таблице)"]
        I3["Дедуп с подтверждением:<br/>совпадения + excerpt + Cancel/Proceed"]
        I4["Токеновый чанкинг (env-конфиг)<br/>+ батчевый эмбеддинг с retry"]
        I5["Типизация ошибок инжеста<br/>(NoTranscript/Network/Unsupported)"]
    end
    I1 -- "расширение планировщика дебатов" --> DEB
    I2 -- "как генераторы Wiki-статей из источников" --> WBS
    I3 -- "при добавлении источников в Wiki-Brain" --> WBS
    I4 -- "поверх Orama-индексации" --> SEARCH
    I5 -- "в инжест-панель ОС" --> OS2
    I1 -- "провайдер-нейтральность (как esperanto)" --> LLMR
```

Переносим **паттерны** на TypeScript/Dexie (порт Python не нужен и вреден: SurreaQL-слой непереносим — см. §8.3). Конкретика: (1) ask-стратегия — в планировщик мульти-агентных дебатов OS (уже есть Phase-структуры; добавить `Search{term, instructions}`-объекты и fan-out); (2) трансформации — таблица `Transformation{name, type, prompt}` в Dexie + применение к источникам Wiki-Brain (LLM-генерация секций статей с цитатами); (3) дедуп — при импорте источников в Wiki-Brain: `find_duplicates(url/title/content)` + UI-подтверждение; (4) чанкинг — env-настраиваемый токеновый размер в существующую индексацию Orama; (5) esperanto-паттерн — провайдер-нейтральные адаптеры уже частично есть в LLMRegistry; дополнить TTS/STT-профили как в ON.

- **Плюсы:** ноль новых зависимостей; офлайн; усиливает существующие сильные стороны OS.
- **Минусы:** это разработка (не готовый продукт); теряем готовый heavy-инжест ON (его в C не получить — это единственное, что требует A/B).

### Правило выбора

C — всегда (механизмы). B — при появлении реальной потребности в тяжёлых мультимодальных источниках или research-ноутбуке у пользователя; A — по запросу (готовность эксплуатировать сервер). Замена Wiki-Brain на ON — **не рассматривается**: у ON нет графа знаний, дебатов, оркестрации, офлайна, а перенос данных = SurrealDB→Dexie-миграция без измеримой выгоды (наоборот: потеря Project/Topic Graph).

---

## 6. Техническая осуществимость

| Аспект                         | Факт (проверено)                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Уровень                                                     |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Лицензия                       | **MIT** (© 2024 Luis Novo) — свободное переиспользование, включая коммерческое; MCP-пакет — отдельный (PyPI, Epochal-dev)                                                                                                                                                                                                                                                                                                                                                          | High                                                        |
| Компонентное переиспользование | чистое по слоям: REST-контракты (OpenAPI-генерация из FastAPI), MCP-протокол, паттерны (ask/transformations); **грязное** по данным: домен завязан на SurreaQL (`ObjectModel._get_class_by_table_name`, repo_query с f-string-конкатенацией SurreaQL)                                                                                                                                                                                                                              | High                                                        |
| Зависимости                    | Python 3.11.5+/3.12 (3.13 не поддерживается); uv; Node 22.12+; SurrealDB 2.x (пин `surrealdb:v2`); ffmpeg; esperanto>=2.28; langchain/langgraph 1.x; content-core; docling (optional, runtime_capabilities)                                                                                                                                                                                                                                                                        | High                                                        |
| Ресурсы                        | docker-compose без лимитов памяти/CPU (проверено: `image:` без `mem/cpus`); CPU ≥2 ядра, RAM ≥4 GiB — из аналогичных compose-проектов (Dify), для ON официальных цифр в репо нет                                                                                                                                                                                                                                                                                                   | Medium (нет официальных цифр; требуются собственные замеры) |
| Windows                        | Docker — основной путь; **native без Docker/WSL** — community-doc `docs/1-INSTALLATION/windows-native.md`: winget (Git, uv, Node 22.12+, ffmpeg), scoop/winget SurrealDB 2.x; «Python 3.13+ is not supported yet»; encryption-ключ `secrets.token_hex(32)`                                                                                                                                                                                                                         | High (документировано; community-поддержка)                 |
| Безопасность                   | опциональный общий **пароль** (PasswordAuthMiddleware; Bearer); без пользователей/ролей; `/api/auth/status` и `/api/config` исключены из auth; oversized-body-guard; SSRF-защита URL (`url_validation.py`) — «never normalize or echo a URL that points at internal/metadata addresses»; шифрование ключей провайдеров (`encryption.py`, `migrate-encryption`); CSP и i18n-аудит в `SECURITY_REVIEW.md`; порты публикуются на все интерфейсы по умолчанию (из README-исследования) | High                                                        |
| Данные и владение              | всё локально (self-hosted); SurrealDB-том + файлы подкастов; экспорт — REST (download endpoint)                                                                                                                                                                                                                                                                                                                                                                                    | High                                                        |
| Поддержка/зрелость             | v1.16.0 (2026-11-29); коммиты 2026-12-08 (6 дней до проверки); 13 языков; тесты pytest/vitest; CHANGELOG с release-аудитом; большой список контрибьюторов (dependabot, feature-PR от сообщества)                                                                                                                                                                                                                                                                                   | High                                                        |
| Риски архитектуры              | SurrealDB 2 как единственная БД (transaction conflicts — обходится retry 15); vendor-лок 29 миграций SurreaQL; single-user; RELATION-модель бедна (1 таблица-отношение)                                                                                                                                                                                                                                                                                                            | High                                                        |

---

## 7. Дорожная карта интеграции

**Этап 0 (2–3 дня): верификация ценности.** Поднять ON (docker-compose, пароль, локальная сеть); создать notebook=«OS Research»; добавить 3–5 реальных источников проекта (PDF/YouTube/аудио); замерить: время инжеста, качество чанков (400 ток.), латентность `ask`, расход эмбеддинг-токенов. Выход: go/no-go для B.

**Этап 1 (1 неделя): вариант B минимально.** MCP-конфиг OS: `open-notebook` (uvx). Инструменты для ассистента: `add_source`, `list_sources`, `search`, `create_note`; маппинг проектов OS ↔ notebooks ON (по slug, 1:1); в панель Wiki-Brain — действие «импорт источника из ON» (REST download + чанки в Orama). Выход: агенты OS могут складывать research в ON и забирать цитаты.

**Этап 2 (2–3 недели): вариант C — механизмы.**

1. ask-стратегист в планировщик дебатов OS (`Search{term, instructions}`, fan-out ≤5, агрегация `answers`, синтез) — поверх существующих Phase;
2. таблица `Transformation{name, type, prompt}` в Dexie + UI-редактор; применение к источникам Wiki-Brain → генерация секций статей с цитатами (расширение существующих wiki-генераторов);
3. дедуп-проверка при добавлении источников в Wiki-Brain (совпадения + excerpt, Cancel/Proceed);
4. чанкинг-конфиг (токеновый размер как настройка) в индексацию Orama.

**Этап 3 (1–2 недели): вариант C — глубже.** Паттерн esperanto: аудит LLMRegistry на провайдер-нейтральность (TTS/STT-профили, как в ON: speaker_profiles/episode_profiles); типизация ошибок инжеста в панель источников ОС (NoTranscript/Network/Unsupported → понятные действия пользователю).

**Этап 4 (по потребности): A.** Выделенный ON-инстанс (VPS) для тяжёлых источников; подкасты как выходной формат синтеза OS (TTS-профили ON; `POST /api/podcasts/generate`); бэкап SurrealDB-тома (snapshots) + ключ шифрования вне контейнера.

**Не делать:** импорт SurrealDB/доменного слоя (переписывание, §8.3); дублирование поиска (Orama уже есть); перенос auth-модели ON (общий пароль) в ОС; замену Wiki-Brain (нет измеримого преимущества — §4, §5).

---

## 8. Риски и ограничения

| #   | Риск                                                                                                 | Статус                                           | Митигация                                                                                                                                                    |
| --- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | **Single-user, нет ACL**: любой агент с паролем — полный доступ ко всем ноутбукам                    | by design                                        | сетевая изоляция (localhost/VPN), пароль длинный; в B — скоуп только через notebook_ids (мягкий, не жёсткий); для команды — не использовать ON до multi-user |
| 2   | SurrealDB-вендор-лок: 29 миграций SurreaQL, домен поверх SurreaQL (`repo_query` f-strings)           | архитектурный факт                               | не переносить слой данных (C-паттерны вместо кода); при B — ON остаётся чёрным ящиком с REST-контрактом                                                      |
| 3   | Transaction conflicts SurrealDB v2 в инжесте                                                         | документировано в коде (retry 15, jitter 1–120с) | мониторить jobs (`/api/commands/jobs`); не увеличивать параллелизм инжеста                                                                                   |
| 4   | Порты на все интерфейсы без auth по умолчанию                                                        | факт (README-исследование)                       | `OPEN_NOTEBOOK_PASSWORD` сразу; привязка портов к 127.0.0.1 в compose                                                                                        |
| 5   | Эксплуатационная нагрузка: 2-й сервис, SurrealDB-том, ffmpeg, бэкапы                                 | следствие A/B                                    | этап 0-замеры; snapshot-тома; exclude из OS-офлайн-сценариев                                                                                                 |
| 6   | Расхождение моделей данных: цитаты ON ≠ формат статей Wiki-Brain                                     | интеграционный                                   | на этапе 1 — нормализация в адаптере (REST→Dexie)                                                                                                            |
| 7   | Latency/стоимость `ask` (LLM-стратегия + синтез)                                                     | средняя                                          | кеш по (question, notebook_ids); для OS-дебатов — C-вариант локально                                                                                         |
| 8   | Дублирование поиска ON vs Orama                                                                      | осознанный отказ                                 | не подключать ON-поиск к OS-поиску; только heavy-инжест и ask                                                                                                |
| 9   | Стабильность API: v1.x, активная разработка (коммиты ежедневно)                                      | наблюдение                                       | пиновать версию образа (v1.16.0), не latest; читать CHANGELOG при апгрейде                                                                                   |
| 10  | 3.13+ Python не поддерживается; Node 22.12+; SurrealDB строго 2.x                                    | документировано                                  | следовать `docs/1-INSTALLATION/windows-native.md`/docker-compose; не апгрейдить мажоры вслепую                                                               |
| 11  | Подкасты: ffmpeg + TTS-затраты                                                                       | опционально                                      | включать только при потребности (этап 4)                                                                                                                     |
| 12  | AGPL/кастомные лицензии соседей (Khoj — AGPL: встраивание кода обязывает открыть ОС; Dify — условия) | факт                                             | никогда не копировать код Khoj/Dify; только ON (MIT) и открытые паттерны                                                                                     |

---

## 9. Стратегическая оценка и финальная рекомендация

**Open Notebook делает лучше текущего Wiki-Brain:**

1. **Тяжёлый мультимодальный инжест** — PDF (docling), аудио/видео (ffmpeg), YouTube (content-core, транскрипты, языковые преференсы), файлы — в браузерной ОС это слабо или невозможно.
2. **Программный research-доступ** — 111 REST + 30+ MCP инструментов с полным CRUD; у Wiki-Brain доступа «извне» нет (он — внутренняя память ОС).
3. **ask-стратегист** — план-и-исполнение (≤5 поисков с инструкциями) как готовый паттерн research-цикла.
4. **Трансформации** — именованные LLM-операции над источниками (промпт+тип, таблица, дефолтные промпты) — у OS генераторы зашиты в wiki-скиллы, не как данные.
5. **Дедупликация с UX** (совпадения+excerpt+Cancel/Proceed) — у OS нет.
6. **Подкаст-генерация** (профили спикеров/эпизодов, сегменты, TTS) — у OS отсутствует.

**SuperAgents OS уже делает лучше:**

1. **Знаниевый граф** — Project Graph + Topic Graph с рёбрами; у ON — плоские record-ссылки и 1 RELATION (проверено §3).
2. **Мульти-агентность** — дебаты, синтез, оркестрация, assistant panel.list/read/act; ON — один стратегист-LLM.
3. **Оффлайн и приватность** — всё в браузере/Dexie; ON требует сервер и сеть.
4. **Гибридный поиск в ОС** — Orama BM25+embeddings уже интегрирован с панелями; дублировать поиск ON не нужно.
5. **LLMRegistry + MCP-клиент** — у OS уже есть каркас для B-варианта.

**Что переиспользовать:** B-интеграцию (MCP, heavy-инжест, ask) + C-паттерны (ask-стратегия в дебаты, трансформации как данные, дедуп-UX, чанкинг-конфиг, типизация ошибок, esperanto-нейтральность).

**Что НЕ импортировать:** SurrealDB-слой (29 миграций, vendor-лок), Next.js-фронтенд, пароль-auth, поиск (дубль), podcasts (до реальной потребности), RELATION-модель (беднее Dexie-схемы OS).

**Измеримая ценность интеграции (B):** если у пользователей OS есть research-сценарии с PDF/аудио/YouTube — выигрыш в покрытии источников (с 0 до 3 новых типов носителей) и в автоматизации (агенты сами добавляют/ищут/цитируют). Без таких сценариев интеграция — «ещё один инструмент» (что против цели задания). Поэтому: этап 0 — проверка спроса, B — только при подтверждении; C — независимо (усиливает ОС без зависимостей).

### Финальная рекомендация: **Интегрировать выборочно (B + C)**

Не Adopt (замена не даёт выгоды и ломает граф/офлайн), не Study-only (механизмы переносимы сейчас), не Reject (MIT, активный проект, лучшие в классе инжест+API). Порядок: этап 0 (замеры ценности) → C (2–3 недели, всегда) → B (1 неделя, при подтверждённой потребности в heavy-инжесте) → A (по запросу). Замена Wiki-Brain — исключена (§5, §8, §9: нет измеримого преимущества ни по одной оси, потеря Project/Topic Graph и офлайна).

---

## Приложение A. Верификационная таблица (все проверки воспроизводимы, 2026-12-10)

| Утверждение                                                                                                                                                 | Проверка                                                                                                                                                                   | Результат                                                                                                                                                                                                                                  | Уровень                                                                                   |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| Репозиторий существует, активен                                                                                                                             | `git clone --depth 50`; `git log`                                                                                                                                          | 200; последний коммит 2026-12-08 (#1652, #1650, #1641, #1639); v1.16.0 (2026-11-29)                                                                                                                                                        | High                                                                                      |
| Стек: FastAPI + SurrealDB + Next.js 16/React 19                                                                                                             | `pyproject.toml`; `docker-compose.yml`; `frontend/package.json`                                                                                                            | fastapi>=0.104, langchain>=1.3.9, langgraph>=1.2.14, esperanto>=2.28; surrealdb:v2; next ^16.4.5, react ^19.3.1                                                                                                                            | High                                                                                      |
| 179 py + 117 ts файлов                                                                                                                                      | `find` (без node_modules/.next)                                                                                                                                            | подтверждено                                                                                                                                                                                                                               | High                                                                                      |
| 13 таблиц, 29 миграций                                                                                                                                      | `grep DEFINE TABLE migrations/*.surrealql \| sort -u`; `ls`                                                                                                                | source, source_embedding, source_insight, note, notebook, chat_session, refers_to, reference, transformation, credential, artifact, episode, episode_profile, speaker_profile, podcast_config (13 SCHEMAFULL-таблиц + relation/schemaless) | High                                                                                      |
| `fn::vector_search` / `fn::text_search` в БД                                                                                                                | миграция 3 (определение), 24–26, 29 (эволюция с notebook_ids)                                                                                                              | подтверждено; cosine + union + math::max + GROUP BY                                                                                                                                                                                        | High                                                                                      |
| REST: 111 эндпоинтов, 23 роутера                                                                                                                            | `grep @router.*` по `api/routers/*.py`                                                                                                                                     | 1+1+8+4+1+14+1+2+6+3+1+13+9+5+7+1+3+2+6+12+6+8 = 111; роутеры в `api/main.py:462-466`                                                                                                                                                      | High                                                                                      |
| MCP: отдельный пакет                                                                                                                                        | `docs/5-CONFIGURATION/mcp-integration.md`; PyPI                                                                                                                            | `uvx open-notebook-mcp` (PyPI 200, Epochal-dev/open-notebook-mcp); 30+ tools в 7 группах с полным CRUD                                                                                                                                     | High                                                                                      |
| Инжест: content-core + retry 15                                                                                                                             | `commands/source_commands.py` (@command, max_attempts 15, exponential_jitter, stop_on), `graphs/source.py` (ContentCoreConfig, engine auto/docling/simple, YouTube-ошибки) | подтверждено                                                                                                                                                                                                                               | High                                                                                      |
| Чанкинг 400 токенов (env)                                                                                                                                   | `utils/chunking.py` (OPEN_NOTEBOOK_CHUNK_SIZE, min 5, потолок 8192)                                                                                                        | подтверждено                                                                                                                                                                                                                               | High                                                                                      |
| ask-стратегист ≤5 поисков                                                                                                                                   | `graphs/ask.py` (Strategy{reasoning, searches}, Search{term, instructions}, notebook_ids #574 #87)                                                                         | подтверждено                                                                                                                                                                                                                               | High                                                                                      |
| Дедуп + SSRF                                                                                                                                                | `api/routers/sources.py:461-483` (check-duplicates, find_duplicate_sources, validate_url «internal/metadata addresses»)                                                    | подтверждено                                                                                                                                                                                                                               | High                                                                                      |
| Auth: общий пароль, без ролей                                                                                                                               | `api/main.py:303-318` (PasswordAuthMiddleware, исключения /api/auth/status, /api/config); routers/auth.py                                                                  | подтверждено; multi-user в README — «Horizon» без дат                                                                                                                                                                                      | High                                                                                      |
| Подкасты                                                                                                                                                    | `open_notebook/podcasts/` (EpisodeProfile, SpeakerProfile, сегменты), REST podcasts (7 эндпоинтов, generate/retry/audio)                                                   | подтверждено                                                                                                                                                                                                                               | High                                                                                      |
| Windows native                                                                                                                                              | `docs/1-INSTALLATION/windows-native.md` (uv, Node 22.12+, SurrealDB 2.x, ffmpeg; 3.13+ не поддерживается; community-поддержка)                                             | подтверждено                                                                                                                                                                                                                               | High                                                                                      |
| LICENSE MIT                                                                                                                                                 | `head LICENSE`                                                                                                                                                             | «MIT License, Copyright (c) 2024 Luis Novo»                                                                                                                                                                                                | High                                                                                      |
| Конкуренты: AnythingLLM 69.1k★ MIT (workspace-RAG, LanceDB+8 вектор-БД, без KB-графа); Khoj 38.4k★ **AGPL**; Dify 163k★ кастом-лицензия (не память, LLMOps) | GitHub-страницы (WebFetch)                                                                                                                                                 | подтверждено                                                                                                                                                                                                                               | High по существованию/лицензиям; Medium по деталям (архитектурные утверждения со страниц) |
| Ресурсы в проде                                                                                                                                             | в репо нет лимитов mem/cpu и официальных цифр                                                                                                                              | не верифицировано                                                                                                                                                                                                                          | **Low** — требуется этап 0 (замеры)                                                       |
| Качество цитирования/точность ask                                                                                                                           | не тестировалось в этом исследовании                                                                                                                                       | предположение                                                                                                                                                                                                                              | **Low/Medium** — этап 0                                                                   |

## Приложение B. Ключевые пути в репозитории (для проверки)

- **Домен:** `open_notebook/domain/notebook.py` (Notebook:36, SourceEmbedding:340, SourceInsight:359, Source:450, Note:755, ChatSession:822; `note_type: human|ai`:758), `domain/base.py` (ObjectModel, SurreaQL-репозиторий), `domain/transformation.py`.
- **БД:** `open_notebook/database/migrations/1..29.surrealql` (schema; 3 — fn::vector_search; 26 — notebook_ids в поиске), `database/async_migrate.py`.
- **API:** `api/main.py` (роутеры 462–466, auth 303–318), `api/routers/` — 23 файла (sources.py — 12 эндпоинтов, check-duplicates:461; credentials.py — 14; models.py — 13), `api/auth.py`.
- **Инжест/research:** `commands/source_commands.py` (process_source_command, retry:57), `open_notebook/graphs/source.py` (content-core, engine, YouTube), `graphs/ask.py` (Strategy:47), `graphs/chat.py`, `graphs/source_chat.py`.
- **Утилиты:** `utils/chunking.py` (400 ток.), `utils/embedding.py` (батчи), `utils/url_validation.py` (SSRF), `utils/encryption.py`, `utils/runtime_capabilities.py` (docling).
- **AI:** `open_notebook/ai/` (key_provider, model_discovery, connection_tester, provision), `pyproject.toml` (esperanto>=2.28).
- **Подкасты:** `open_notebook/podcasts/` (models: EpisodeProfile:39, SpeakerProfile), `commands/podcast_commands.py`, `api/routers/podcasts.py`.
- **Деплой:** `docker-compose.yml` (surrealdb:v2 + lfnovo/open_notebook:v1-latest), `docs/1-INSTALLATION/windows-native.md`, `docs/5-CONFIGURATION/mcp-integration.md`, `prompts/` (ask/chat/pattern/podcast/source_chat/transformation), `frontend/package.json`.
- **Внешнее:** MCP-пакет — https://pypi.org/project/open-notebook-mcp/ (Epochal-dev/open-notebook-mcp).

### Разграничение фактов и предположений (сводка)

- **Факты (High, из первых рук):** §2–3 (весь код ON), §6 (осуществимость по файлам репо), Приложение A; сравнение §4 — по GitHub-страницам с указанием уровня.
- **Внешние утверждения (Medium):** детали архитектуры конкурентов (со их README), «Horizon multi-user» (без дат).
- **Предположения (Low, требуют этапа 0):** потребление ресурсов ON в проде; качество цитирования ask; реальная латентность инжеста.
- **Проектные предложения (не существуют):** варианты A/B/C (§5), дорожная карта (§7), рекомендация (§9) — это дизайн-решения на основе фактов, не заявки на существующую функциональность.
