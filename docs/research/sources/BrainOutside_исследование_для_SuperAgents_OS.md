# BrainOutside: Git-Native Personal Memory Infrastructure для мультиагентных систем

## Глубокое техническое исследование для SuperAgents OS

> **Дата:** 10 декабря 2026 г.
> **Объекты:** [hassancs91/brainoutside](https://github.com/hassancs91/brainoutside) (Django-сервер «мозга») + [hassancs91/brainoutside-template](https://github.com/hassancs91/brainoutside-template) (git-репозиторий-шаблон памяти). Сравнение: Open Notebook, GBrain, MegaMemory, Kompl, Hindsight, Mnemosyne, Mem0, llm-wiki Карпатого — против SuperAgents OS Wiki-Brain.
> **Метод:** верификация из первых рук (клонирование, построчное чтение исходников всех apps/, docs/, template); все конкуренты проверены по их GitHub-страницам; уровни доверия High/Medium/Low; верификационное приложение в конце.
> **Главный вопрос:** может ли BrainOutside стать инфраструктурой памяти и компонентом интеграции для SuperAgents OS — и каким из трёх способов (внешний сервер / общий бэкенд через MCP / выборочное заимствование механизмов)?
> **Короткий ответ:** BrainOutside — реальная, зрелая реализация (не vaporware: ~28 тыс. строк Python, 146 файлов в apps/core, 6 Docker-сервисов, тесты, CHANGELOG с честными признаниями). Его сильные механизмы — **git как единственный источник правды, материализованные снапшоты видимости, human-gated запись, superseding-цепочки, lenses** — уникальны среди всех 9 сравниваемых систем. Но это **однопользовательский персональный сервер одного «мозга»** (один клон, один owner, один brain-репозиторий), тогда как SuperAgents OS — это мультипроектная браузерная ОС с Dexie/IndexedDB и собственным Wiki-Brain. Прямая замена невозможна и не нужна: рекомендация — **вариант C (заимствование механизмов) с элементами B (MCP-доступ к внешнему brain-серверу как к одному из источников)**; конкретика — разделы 8–10.

---

## 1. Executive Summary (рус.)

**Что такое BrainOutside (проверено, High).** Это open-source (MIT) серверная надстройка над git-репозиторием с markdown-заметками: репозиторий — «мозг», сервер клонирует, индексирует и раздаёт его агентам через REST и MCP, а запись в него возможна только через очередь одобрения человеком. Автор — Hasan Aboul Hasan; история до 2026-08-18; стек: Django 5.2.14, FastMCP 2.0 (subprocess), Postgres, Redis, django-q2, claude-agent-sdk==0.2.128 (точно запинен). Docker Compose из 6 сервисов: web, mcp, worker, postgres, redis + тома brain-repo/brain-views/brain-state. Лицензия MIT; целевое развёртывание — Coolify/VPS; дев-скрипты для macOS/Linux и Windows (`dev.ps1`).

**Пять ключевых находок.**

1. **Видимость — структурная, а не фильтр** (`docs/SECURITY.md` §Visibility; `apps/brain/services/snapshots.py`). Для каждого из трёх уровней (`public` / `agents-only` / `private`) индексер материализует отдельную директорию снапшота `/data/brain-views/<tier>/`; все read-эндпоинты читают только байты из снапшота вызывающего. Публичный потребитель не «видит меньше» — запрещённые заметки физически отсутствуют в его файловой системе. Неопознанный тир читается как `public` (fail closed). Это самый строгий механизм изоляции памяти среди всех сравнённых систем.
2. **Запись всегда gated на человеке** (`apps/feeds/`): путь proposal (URL/текст/мысль) → LLM-extraction (feeder, claude-agent-sdk) → валидация правил 1–8 → диф в ops-UI → **один подписанный коммит + push** токенизированным PAT, который нигде не сохраняется в git-config. Нет пути от API-вызова к коммиту. Промпт-инъекция может повлиять на _proposal_, но не на _commit_ — SECURITY.md называет человеческий гейт главным контейнером инъекций.
3. **Разделение чтения/записи на уровне креденшелов**: read-only deploy key (ed25519) для clone/pull; отдельный write PAT (fine-grained, scoped на один репозиторий) для push; Anthropic-ключ с дневным cap (`DAILY_COST_CAP`); webhook secret. Кража read-ключа утекает мозг, кража write-ключа переписывает его — и перезаписанный мозг, по их же словам, «можно не заметить неделями».
4. **Reader-агент с жёсткой песочницей** (`apps/reader/`): context-пак собирается агентом на claude-agent-sdk с `Read` ограничен снапшотом тира, `Grep/Glob` — PreToolUse-хуком, всё остальное (`Bash, Write, WebFetch, Task…`) запрещено по имени. Промпт-контент: «identity + selected notes, VERBATIM quotes preserved character-for-character».
5. **Схема данных с эволюцией знаний**: 8 видов сущностей (identity/project/take/story/lesson/fact/catalog/lens), поле `superseded_by` задаёт направленные цепочки замещения (старая заметка → новая), `status` (current/superseded), `last_verified` + staleness-порог 45 дней (`STALE_AFTER_DAYS = 45`, `apps/brain/services/staleness.py`). Граф знаний строится из Entity + Events: рёбра topic/project/superseded/source (`apps/brain/services/graph.py`).

**Сравнение (раздел 6).** Из 9 систем только BrainOutside и GBrain имеют git-версионирование как первооснову; только BrainOutside — трёхуровневую изоляцию с материализованными снапшотами и human-gated запись. Mem0 (70.3k★, Apache-2.0) и Hindsight (69.4k★, MIT) сильнее в гибридном retrieval и бенчмарках (Mem0: LoCoMo 92.5, LongMemEval 94.4 — платформенные числа); GBrain (34.2k★) сильнее в без-keyевом локальном поиске; Kompl — в самоподдерживающемся wiki с claim-проверкой противоречий. Wiki-Brain SuperAgents OS выигрывает в интеграции с ОС (debates/synthesis/graph panels), но проигрывает в provenance-строгости и эволюции заметок.

**Рекомендация (разделы 8–10).** Не заменять Wiki-Brain (нет измеримого преимущества — см. §10.3). Вместо этого: (1) заимствовать 4 механизма в SuperAgents OS — tier-снапшоты для межагентной изоляции, superseded_by-цепочки в Wiki-Brain, approval-queue с diff для записи в wiki, lenses как named retrieval scopes; (2) подключить BrainOutside-совместимый внешний brain как MCP-источник для «персональной памяти» уровня пользователя, если появится потребность в server-side мозге; (3) НЕ тянуть Python/Django-стек в браузерную ОС — это архитектурная несовместимость (§6.3).

---

## 2. Технический разбор: что реально реализовано (код, не обещания)

### 2.1. Общая архитектура (проверено по коду)

```mermaid
flowchart TB
    subgraph Brain["brain-repo (git, шаблон brainoutside-template)"]
        ID["identity/*.md (core, beliefs, voice)"]
        KN["knowledge/{takes,stories,lessons,facts}/*.md"]
        PR["projects/*.md (карточки проектов)"]
        LN["lenses/*.md (именованные scope)"]
        CT["content-catalog/*.md"]
        RAW["raw/ (архив источников)"]
    end

    subgraph BO["BrainOutside сервер (Django 5.2, 6 контейнеров)"]
        SYNC["apps/brain: gitrepo.py<br/>clone/pull/verify_contract"]
        IDX["indexer.py: frontmatter → Entity"]
        SNAP["snapshots.py: материализация<br/>/brain-views/{public,agents-only,private}"]
        DB[("Postgres: Entity, Feed, Event, SdkOperation")]
        MINDR["apps/mind: 6 read-эндпоинтов<br/>( REST + MCP, из снапшота тира )"]
        READR["apps/reader: reader-агент<br/>( claude-agent-sdk, DAILY_COST_CAP )"]
        FEEDS["apps/feeds: approval queue<br/>( proposal → валидация 1–8 → diff → commit+push )"]
        MCPX["apps/mcp_proxy: /mcp → FastMCP<br/>loopback subprocess, Bearer auth"]
        KEYS["apps/api_keys: mcpsk_* ключи<br/](tiers: public/agents-only + operator)"]
    end

    A1["Внешние агенты (Claude Code, Cursor и т.д.)"] -- "MCP /mcp (Bearer mcpsk-...)" --> MCPX
    MCPX --> MINDR
    A2["REST-клиенты"] -- "/api/v1/*" --> MINDR
    MINDR -- "читают байты" --> SNAP
    READR -- "context-pack" --> SNAP
    FEEDS -- "propose (агент или человек)" --> BO
    Brain -- "clone/pull (read-only deploy key)" --> SYNC
    SYNC --> IDX --> DB --> SNAP
    FEEDS -- "commit+push (write PAT, один коммит)" --> Brain
    WEBH["GitHub webhook"] -- "fast-path sync" --> SYNC
```

### 2.2. Матрица «заявлено vs реализовано»

| Компонент                                                     | Заявлено (README/PLAN)            | Реализовано (проверено кодом)                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Уровень           |
| ------------------------------------------------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| `apps/mind/`                                                  | «dumb read layer — six endpoints» | 1157 строк; 7 классов Endpoint: `ping, get-index, list-notes, get-note, get-lens, get-identity, get-raw` + `assemble-context`; каждый — один класс на REST и MCP (`apps/core/registry.py`: `EndpointSpec`, `mcp_tool_name()`); тир-фильтрация `_visible_entities`; эмит `read` Event с entity_ids                                                                                                                                                                                        | **High**          |
| `apps/brain/`                                                 | «git layer + индексер»            | 2849 строк; `gitrepo.py` (lock, verify_contract, redact-креденшелов в логах), `indexer.py` (5 диалектов frontmatter, parse_frontmatter с malformed-флагом, fail-closed visibility), `snapshots.py` (tier-снапшоты, strip `(agents-only: ...)` спанов, linked-raw), `graph.py` (рёбра topic/project/superseded/source; read-counts из Events), `staleness.py` (45 дней)                                                                                                                   | **High**          |
| `apps/feeds/`                                                 | «write door's queue»              | 2718 строк; Feed-модель (pending/approving/approved/edited/rejected/failed; `approving` — транзиентный claim, делающий двойное одобрение невозможным); `intake.py`, `feeder.py` (LLM-extraction), `validator.py` (правила 1–8 как чистые функции; правило 8 — запрет цитирования private-контента, анти-эксс-фильтрация), `approval.py` (lock → sync → apply → validate → commit `feed: <source-id>` → push → reindex + rebuild snapshots), `diffview.py` (диф, не исполняемый markdown) | **High**          |
| `apps/reader/`                                                | «smart reader + chat»             | 1542 строки; `reader.py` (compose_prompt, _verify_entities: verified/rejected), `sdk_runner.py` (circuit breaker DailyCapExceeded, учёт всех 4 типов токенов, честная цена — «never a made-up dollar»), `chat.py` (12 ходов истории, 8000 символов/сообщение, replay-in-prompt без session resume)                                                                                                                                                                                       | **High**          |
| `apps/mcp_proxy/`                                             | «proxy → FastMCP subprocess»      | 975 строк; `views.py`: Bearer-аутентификация (API-key или OAuth) ДО проброса; strip Authorization при форварде; loopback-only guard сабпроцесса; cross-container trust-handshake; таймауты connect 5s/read None; lockout по префиксу ключа (10 попыток/60с)                                                                                                                                                                                                                              | **High**          |
| `apps/api_keys/`                                              | «ключи + тиры»                    | 772 строки; SHA-256 хеш (сам ключ никогда не хранится), кеш 60с с bust-подписчиками, shape-check префикса до БД, `rotate/revoke`; prefix-level lockout                                                                                                                                                                                                                                                                                                                                   | **High**          |
| `brain-template/` (в основном репо) + отдельный template-репо | «контракт мозга»                  | template-репо: `CLAUDE.md` с contract-version 1.0, `identity/{core,beliefs,voice}.md`, `knowledge/{takes,stories,lessons,facts}/`, `lenses/` (шаблон `_TEMPLATE.md` с полями lens/topics/types/visibility-ceiling/identity + пример building-in-public), `content-catalog/`, `raw/`, `eval/`, `INDEX.md`                                                                                                                                                                                 | **High**          |
| `docs/PLAN.md` (615 строк)                                    | план M0–M5                        | помечено ✅ вплоть до M3.5 (graph, rings, explorer, activity overlay, belief timeline — «DONE 2026-07-30»); M4 «prove accuracy, migrate consumers» и M5 «open-source beta» — в стадии первой публичной беты (CHANGELOG: «First public beta, in preparation»)                                                                                                                                                                                                                             | **Medium** (бета) |
| `docs/SECURITY.md` (239 строк)                                | «honest version»                  | четыре креденшела, encryption-at-rest только колонок (`FIELD_ENCRYPTION_KEY`), CSP enforced, HSTS, «What this does not protect» — честный список (компромised host, транзит через Anthropic, SDK-транскрипты JSONL, инъекция до proposal, отсутствие бэкапов по умолчанию)                                                                                                                                                                                                               | **High**          |

### 2.3. Механизмы памяти в деталях

**Схема заметки (5 диалектов frontmatter, `apps/brain/services/indexer.py`):**

```yaml
# knowledge/<type>/*.md — полный профиль:
id, type, topics, projects, source, source_url,
date (YYYY-MM), status (current|superseded),
superseded_by, visibility (public|agents-only|private)
# projects/*.md: id, kind: project, topics, visibility, last-verified
# identity/*.md: id, visibility, last-verified
# lenses/*.md: lens + promoted fields
# content-catalog/*.md: без frontmatter, title из первого H1
```

Правила резолюции видимости по умолчанию (path-default таблица): явный frontmatter побеждает; absence → identity/knowledge/projects = `agents-only`, catalogs+lenses = `public`; malformed-блок → fail closed (`_resolve_visibility`). Не-сущности (`raw/`, `eval/`, templates, `INDEX.md`, `PENDING.md`, `CLAUDE.md`, `.claude/`) никогда не индексируются; `raw/`-видимость резолвится при отдаче через линкующие заметки (`_linked_raw_paths`).

**Superseding (эволюция знаний):** `superseded_by: <entity_id>` создаёт направленное ребро в графе (`type: superseded`) и фильтр `is_current` (`status != "superseded"`). Пример из контракта шаблона: «old note → the note that replaced it». Это механизм устаревания знаний без потери истории — git хранит обе версии, граф связывает.

**Lenses (именованные retrieval scopes, `lenses/_TEMPLATE.md`):** `lens: building-in-public; topics: [build-in-public, open-source, tools, engineering-thinking]; types: all; visibility-ceiling: public; identity: [core, beliefs]`. Линза — это НЕ фильтр-цензура («lenses focus, they don't censor»): primary topics при задаче, любой topic если задача явно требует. `get-lens` отдаёт файл линзы; reader подмешивает содержимое в промпт (`_lens_content`).

**Retrieval:** без эмбеддингов и без векторного поиска — чтение через структуру: `get-index` (каталог сущностей тира) → `list-notes` (фильтры kind/topic/project/status) → `get-note` (полный markdown по entity_id). Smart-retrieval — только `assemble-context`: LLM-агент выбирает заметки под задачу (≤8000 символов task), ответ: context_pack (identity + заметки, дословные цитаты), entity_ids_used, gaps («чего не хватает»), tokens, model, duration_ms.

**Provenance:** у каждой заметки `source` + `source_url` + `date`; каждый read эмитит Event с entity_ids (`apps/events/models.py: emit(type, consumer, entity_ids, ...)`); SdkOperation пишет usage всех токенов. Активность читается в граф (`read_counts` за окно дней) — «how often it was actually served».

---

## 3. MCP-инструменты и REST: точные спецификации

### 3.1. Девять эндпоинтов (по одному классу каждый; REST и MCP генерируются из одного реестра)

Все пути к коду: `apps/mind/endpoints.py`, `apps/feeds/endpoints.py`; реестр — `apps/core/registry.py`; мост в FastMCP — `apps/core/mcp/bridge.py` (`register_all`, плоская input-схема, KEYWORD_ONLY параметры); REST-маршруты — `apps/core/urls.py` (`/api/<version>/<slug>`) + `_catalog/_openapi.json/_health`.

| #   | REST + MCP слуга            | Тир                 | Вход (проверено)                                                   | Выход                                                                                           |
| --- | --------------------------- | ------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| 1   | `ping`                      | любой               | —                                                                  | ok, tier                                                                                        |
| 2   | `get-index`                 | тир вызывающего     | —                                                                  | индекс сущностей снапшота тира                                                                  |
| 3   | `list-notes`                | тир                 | kind/topic/project/status-фильтры                                  | список NoteRow (entity_id, kind, title, description, status, date, last_verified, path, topics) |
| 4   | `get-note`                  | тир                 | entity_id                                                          | полный markdown сущности                                                                        |
| 5   | `get-lens`                  | тир                 | имя линзы                                                          | файл линзы                                                                                      |
| 6   | `get-identity`              | тир                 | —                                                                  | identity-файлы                                                                                  |
| 7   | `get-raw`                   | тир (только linked) | путь                                                               | raw-источник (только линкованные)                                                               |
| 8   | `assemble-context`          | тир                 | task (1–8000 симв.), lens (≤100)                                   | context_pack, entity_ids_used, gaps, tokens, model, duration_ms                                 |
| 9   | `propose-feed` (apps/feeds) | **agents-only+**    | source_kind, title, url (≤2000), content, notes (≤2000), source_id | feed_id, source_id, status, payload_bytes, fetch_ok; **публичный тир получает auth_denied**     |

**Read/write разделение:** инструменты 1–8 читают только из снапшота тира; №9 — единственная «дверь записи», и она НЕ пишет в мозг: создаёт Feed в очереди (status=pending), дальше — extraction → валидация → человеческое approve → commit. «There is no path from an API call to a commit» (SECURITY.md).

### 3.2. Аутентификация (проверено `apps/api_keys/auth_backend.py`, `apps/mcp_proxy/views.py`)

- API-ключи формата `mcpsk_<8>...`; хранится только SHA-256-хеш; кеш Principal 60с; shape-check префикса до обращения к БД; lockout 10 неудач/60с по префиксу.
- MCP: `/mcp/` — Bearer (API-key или OAuth); `/mcp/k/<token>/` — URL-токены (одноразовые, с `expires_at` и авто-age-out). FastMCP-сабпроцесс — loopback-only, принимает identity из stripped-заголовков через trust-handshake; Authorization форвардится как resolved principal, не как сырой токен.

### 3.3. Реальные примеры (синтаксис по коду; значения — иллюстративные)

```bash
# REST: список заметок (тир из ключа)
curl -H "Authorization: Bearer mcpsk_AbCdEf..." \
  https://brain.example.com/api/v1/list-notes?kind=take&status=current

# MCP: вызов инструмента (JSON-RPC через /mcp)
curl -X POST https://brain.example.com/mcp/ \
  -H "Authorization: Bearer mcpsk_AbCdEf..." \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call",
       "params":{"name":"assemble-context",
                 "arguments":{"task":"Draft a launch post for the brain project",
                              "lens":"building-in-public"}}}'
# → { tier: "agents-only", context_pack: "...", entity_ids_used: [...],
#     gaps: ["no pricing data"], tokens: {...}, model: "claude-...", duration_ms: ... }

# MCP: предложение источника (единственный write-путь; в commit не ведёт)
curl -X POST https://brain.example.com/mcp/ \
  -H "Authorization: Bearer mcpsk_AgentsOnly..." \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call",
       "params":{"name":"propose-feed",
                 "arguments":{"source_kind":"yt","title":"Intro to TOC",
                              "url":"https://youtube.com/watch?v=...",
                              "notes":"why this matters"}}}'
# → { feed_id: 42, status: "pending" }  // дальше — очередь одобрения человеком
```

### 3.4. Обмен памятью между агентами

Механизм — общее хранилище с изоляцией, не P2P: все агенты одного человека читают один brain-репозиторий, но каждый — через свой тир (по API-ключу). Cross-bank/cross-agent утечек нет по построению: приватные заметки существуют только в private-снапшоте; оператор видит всё через ops-UI. Агент **не может** автономно создавать/поддерживать память: propose-feed инициирует, extraction делает, но запись — только через оператора. Это осознанный дизайн-выбор автора («Nothing writes to your brain without you»).

---

## 4. Сравнение BrainOutside ↔ SuperAgents OS (функции)

Архитектура SuperAgents OS (по кодовой базе v4.5.0, исследованной в предыдущем отчёте): React 19 + Vite + TypeScript; Kernel → Services → Panels; EventBus (Zod-события); Dexie/IndexedDB; Wiki-Brain с Orama BM25 + эмбеддинги; Project Graph / Topic Graph; мультиагентные дебаты и синтез; assistant с panel.list/read/act; MCP-интеграции.

| Функция                   | SuperAgents OS (сегодня)                                       | BrainOutside                                                                        | Вердикт                                                            |
| ------------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Хранение памяти           | Dexie/IndexedDB в браузере, per-project                        | git-репозиторий markdown, клон на сервере                                           | разное назначение: браузерная ОС vs server-side brain              |
| Поиск                     | Orama: BM25 + эмбеддинги (гибрид)                              | структурный обход (index → list → get) + LLM-выбор (assemble-context); без векторов | у OS сильнее retrieval; у BO чище provenance                       |
| Версионирование           | IndexedDB-снапшоты, без git-истории                            | **git-история каждой заметки; коммиты подписаны; superseded_by-цепочки**            | **дубль отсутствует у OS — заимствовать**                          |
| Видимость/изоляция        | проекты изолированы (per-project Dexie); межагентных тиров нет | **3 тира с материализованными снапшотами; структурная изоляция**                    | **у OS нет аналога — заимствовать паттерн**                        |
| Запись в память           | wiki-генераторы (agems-скиллы) пишут свободно                  | **approval queue: proposal → правила 1–8 → diff → человек → коммит**                | **у OS нет гейта — взять паттерн (опционально)**                   |
| Граф знаний               | Project Graph + Topic Graph (визуальные панели)                | рёбра topic/project/superseded/source; read-counts; belief timeline                 | сопоставимо; BO добавляет superseded-рёбра                         |
| Персональная идентичность | роли агентов (AiArchitect и т.д.)                              | **identity-слой: core/beliefs/voice человека, загружается каждым consumer**         | **у OS нет слоя идентичности пользователя — заимствовать концепт** |
| MCP                       | есть (встроенные интеграции)                                   | есть (FastMCP, /mcp, /mcp/k/)                                                       | эквивалентно                                                       |
| Чат с памятью             | assistant (panel.act)                                          | chat.py: 12 ходов, replay-in-prompt                                                 | эквивалентно                                                       |
| Cost-контроль             | BudgetGuard (жёсткий блок)                                     | DAILY_COST_CAP + учёт 4 типов токенов                                               | эквивалентно                                                       |
| Дебаты/синтез             | **мультиагентные дебаты + синтез**                             | нет (один reader-агент)                                                             | **у BO нет — преимущество OS**                                     |
| Многопользовательность    | один браузер-профиль                                           | один оператор; публичный тир для read-only агентов                                  | сопоставимо (оба single-owner)                                     |

### 4.1. Дополняющая функциональность (что BO даёт нового)

1. **Git-версионирование памяти** — вся эволюция знаний диф-фабельна, любая заметка восстановима; в OS память живёт в IndexedDB без истории.
2. **Структурная изоляция тиров** — «секретов нет в файловой системе» сильнее любого фильтра.
3. **Human-gated запись** — контроль содержимого памяти до того, как оно станет «фактом» для всех агентов.
4. **Superseding-цепочки** — устаревание без потери; wiki-Brain сейчас только добавляет статьи.
5. **Identity-слой** (beliefs/voice) — «единый эволюционирующий мозг» получает личность пользователя.
6. **Gaps в assemble-context** — reader честно говорит, чего не хватает (управляет ростом памяти).

### 4.2. Дублируемая функциональность (обе имеют)

MCP-сервер; чат по памяти; граф знаний с panels/explorer (у BO — graph explorer с cose-layout); cost-caps; API-ключи; wiki/notes как markdown.

### 4.3. Архитектурные несовместимости

1. **Стек**: Django/Postgres/Redis/FastMCP-subprocess — серверный Python; SuperAgents OS — браузерный TypeScript на Dexie. Встраивать одно в другое нельзя; только сосуществование через MCP/REST (вариант B) или перенос концептов (C).
2. **Модель данных**: BO — single-brain, один owner, иерархия identity→knowledge; OS — multi-project, per-project базы, панельная модель. «Один мозг» против «многопроектной ОС».
3. **Retrieval-философия**: BO не верит в векторы («index first, no embeddings needed» — философия llm-wiki) — OS уже построила Orama BM25+embeddings. Конфликт мировоззрений; при заимствовании механизмов BO их надо класть поверх существующего retrieval OS, не вместо.
4. **Write-модель**: BO требует человека на каждый коммит; OS-агенты пишут wiki-статьи автономно. Гуман-гейт в ОС сломает автономность дебатов/синтеза, если применить его ко всем записям.
5. **Деплой**: BO рассчитан на VPS/Coolify (Docker Compose, тома, Postgres-backup); OS живёт в браузере. Совместное использование = внешний сервис, а не модуль.

---

## 5. Сравнение с другими проектами (все верифицированы; дата проверки 2026-12-10)

| Система                         | Звёзды/коммиты            | Лицензия                            | Модель памяти                                                                                | Provenance                                                                  | Эволюция знаний                                                               | Multi-agent доступ                                                              | Надёжность/зрелость                                                                                                 |
| ------------------------------- | ------------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| **BrainOutside**                | новое (Aug 2026)          | MIT                                 | git+markdown, single-brain, тиры                                                             | **строгий**: source/source_url, дословные цитаты, Events на каждый read     | **superseded_by-цепочки**, staleness 45д, belief timeline                     | все агенты одного owner через API-ключи-тиров                                   | бета; тесты есть; CHANGELOG честный; ~28k строк Python                                                              |
| **Mem0**                        | 70.3k★ / 2687c            | Apache-2.0 (платформа коммерческая) | add-only extraction, entity-linking; fusion BM25+semantic+entity; temporal ranking           | слабее: память без git-истории; бенчмарки — платформенные                   | ADD-only («no UPDATE/DELETE» — накапливается)                                 | SDK Python/TS, server, CLI; multi-user на платформе                             | **бенчмарки: LoCoMo 92.5, LongMemEval 94.4, BEAM-1M 64.1** (p50 ~1s); 70k★ — самый популярный                       |
| **Hindsight**                   | 69.4k★ / 4541c            | MIT (+свои модели)                  | banks; 4 типа (факты/опыт/наблюдения/mental models); consolidation с proof count; RRF+rerank | **сильный**: evidence-цитаты, proof count, пере-валидация                   | «refined rather than overwritten»; страницы-mental models авто-переписываются | MCP per bank; 60+ интеграций; multi-user banks                                  | LongMemEval SOTA (заявлено; независимое воспроизведение — Sanghani Center/WaPo со слов авторов)                     |
| **GBrain**                      | 34.2k★ / ~16.9k c         | MIT                                 | markdown↔PGLite/Postgres+pgvector; typed graph (wikilinks→рёбра); keyless локально           | **сильный**: обязательные цитаты, Gaps, метки доверия (untrusted web/email) | git-diffable, rebuildable index                                               | multi-agent (Claude Code/Codex/Cursor/ChatGPT); single-writer PGLite            | gbrain-evals: +54–72п.п. vs no-retrieval; 94.89% LongMemEval-S; честные слабости                                    |
| **Open Notebook**               | 42.7k★ / 1218c            | MIT                                 | NotebookLM-подход: notebooks→sources→notes; SurrealDB; RAG с цитатами                        | хороший: цитаты к источникам в чате                                         | версии заметок, но не git-native                                              | single-user (multi-user — «Horizon»)                                            | research-инструмент, не агентная память; 20+ LLM-провайдеров                                                        |
| **MegaMemory**                  | 948★ / 54c                | MIT                                 | per-project SQLite knowledge graph; «LLM is the indexer»; concepts не AST                    | средний: concepts без дословных цитат (в отличие от GBrain)                 | merge-движок с `::left/::right` конфликтами и resolve-CLI                     | MCP (9 tools); opencode/Claude Code/Codex                                       | молодой; 54 коммита; emb — локальный MiniLM (384d)                                                                  |
| **Kompl**                       | 100★ / 470c               | Apache-2.0 (n8n — Sustainable Use)  | self-maintaining wiki: NLP-локально → один LLM-вызов на компиляцию; SQLite+Chroma            | **сильный**: numbered claims, споры с обеими сторонами, source dates        | **rewrite-on-save** (обновляет затронутые страницы), версии ×2, repair        | MCP read-only + add_source (≤20/день, off по умолчанию); single-tenant без auth | консервативен в слиянии (лучше дубль, чем wrong merge); honest limitations                                          |
| **Mnemosyne** (rand)            | 103★ / 880c               | MIT                                 | Rust+LibSQL+sqlite-vec; гибрид «semantic 70/FTS 20/graph 10»; 5 типов памяти, CRDT-редактор  | средний                                                                     | evolution-операции (консолидация, decay, важности)                            | MCP для Claude Code; P2P (Iroh) v2.4.0                                          | 715+ тестов; 2.25ms store — очень быстро; малое сообщество                                                          |
| **llm-wiki** (Карпатый)         | gist 5000+★ (апрель 2026) | — (идея, не код)                    | 3 слоя: raw (иммутабель) / wiki (LLM-владеет) / schema; ingest 10–15 страниц за проход       | явный: raw — source of truth, никогда не пишется LLM                        | lint-противоречия, append-only log.md                                         | любой агент (это промпт-контракт)                                               | контр-точка (hallaai, FinanceBench 1914 страниц): wiki «лучше как карта, чем как ответ» — гибрид с source-retrieval |
| **Wiki-Brain (SuperAgents OS)** | приватная кодовая база    | —                                   | Dexie; Orama BM25+embeddings; статьи+debate-synthesis                                        | средний: статьи без git-истории и без дословных цитат                       | добавление без superseding; нет staleness                                     | агенты ОС через wiki-панели; MCP встроен                                        | интеграция в ОС — сильнейшая (debates, graph panels, tasks); но память эфемерна относительно git                    |

**Выводы по столбцам:**

- **Provenance + эволюция**: BrainOutside и GBrain — сильнейшие (git-native); Mem0 — слабейший по эволюции (add-only).
- **Retrieval-качество**: по бенчмаркам — Mem0/Hindsight; по честности оценки — GBrain (gbrain-evals).
- **Multi-agent**: Hindsight (banks+MCP) и GBrain — самые зрелые; BrainOutside ограничен single-owner, но даёт тиры.
- **Для «unified, evolving memory»**: ближе всего к цели — связка идей: git-версионирование BO + superseding-цепочки + identity-слой + hybrid-retrieval Mem0/Hindsight (у OS уже есть Orama) + lint-цикл llm-wiki.

---

## 6. Три архитектуры интеграции

### Вариант A: BrainOutside как внешний memory-сервер (OS-агенты → BO-API)

```mermaid
flowchart LR
    subgraph OS["SuperAgents OS (браузер)"]
        AG["Агенты (debates, synthesis)"]
        MCP["MCP-клиент OS"]
        ASSIST["Assistant (panel.act)"]
    end
    subgraph EXT["Внешний сервер (VPS/Coolify)"]
        BO["BrainOutside<br/>(Django+FastMCP, 6 контейнеров)"]
        BR["brain-repo (git)"]
    end
    AG -- "assemble-context (task+lens)" --> BO
    ASSIST -- "propose-feed (URL/текст)" --> BO
    BO -- "context_pack / notes" --> AG
    BO -- "Feed (pending) --> ops-UI --> human --> commit" --> BR
    MCP -. "REST /api/v1 + MCP /mcp, Bearer mcpsk" .-> BO
```

- **Плюсы:** нулевые изменения в ядре ОС; полный боевой путь BO (тиры, гейт, superseding) работает как есть; мозг доступен и другим клиентам (Claude Code, Cursor).
- **Минусы:** внешний сервер = эксплуатация (бэкапы, обновления, Postgres); латентность сети на каждый assemble-context (LLM-вызов); Anthropic-затраты на reader; браузерная ОС зависит от доступности VPS; credential-поверхность (4 креденшела) на пользователя.
- **Когда оправдан:** если нужна именно server-side «персональная память пользователя», разделяемая между устройствами и внешними инструментами.

### Вариант B: BrainOutside как общий memory-бэкенд через MCP (один brain на команду агентов)

Та же топология, что A, но с акцентом на протокол: OS-агенты получают MCP-инструменты `list-notes/get-note/get-lens/get-identity/assemble-context/propose-feed` наряду с внутренними скиллами; тир агента задаётся API-ключом (агенты нижнего доверия — public-ключ, доверенные — agents-only). Снапшотная изоляция BO гарантирует: агент с public-ключом физически не увидит private-заметки.

- **Плюсы:** изоляция тиров без разработки в ОС; read/write-разделение; аудит (Events) на каждый доступ; это соответствует существующим MCP-интеграциям OS (новый тип MCP-сервера, ничего не меняем в ядре).
- **Минусы:** всё ещё внешний сервер; assemble-context = LLM-вызов за пределами бюджета ОС (у BO свой DAILY_COST_CAP, но это отдельная строка расходов); debate-механика ОС не может писать в brain (только propose) — синтез дебатов останется в Dexie.
- **Когда оправдан:** если несколько автономных сущностей (не только OS) должны читать одну память с разными уровнями доверия.

### Вариант C: выборочный перенос сильнейших механизмов внутрь SuperAgents OS (рекомендуется)

```mermaid
flowchart TB
    subgraph OS2["SuperAgents OS (цель)"]
        direction TB
        WB["Wiki-Brain + Orama (остаётся)"]
        SN["NEW: tier-snapshots в Dexie<br/>(материализованные наборы по уровню доверия агента)"]
        SUP["NEW: superseded_by + staleness<br/>в схеме wiki-статей"]
        LNS["NEW: lenses как named scopes<br/>(расширение lens-engine, уже есть Phase13)"]
        APQ["NEW: approval-queue для wiki-записи<br/>(diff перед коммитом статьи; опционально по типам)"]
        IDL["NEW: identity-слой пользователя<br/>(core/beliefs/voice — в wiki, грузится каждым агентом)"]
        GAP["NEW: gaps-поле в synthesis<br/>(«чего не хватает» — двигатель роста памяти)"]
    end
    BO2["BrainOutside (источник паттернов)"] -.->|"паттерн, не код"| SN
    BO2 -.-> SUP
    BO2 -.-> LNS
    BO2 -.-> APQ
    BO2 -.-> IDL
    BO2 -.-> GAP
```

Переносим **паттерны** на TypeScript/Dexie (порт Python-кода не нужен и вреден — см. §4.3): снапшот-тиры как Dexie-таблицы с materialized-наборами entity_id; superseded_by-поле в wiki-статьях + фильтр is_current в поиске; линзы — расширение существующего LensEngineService; approval-queue — как опция для «канонических» статей (не для черновиков дебатов); identity — 3 markdown-файла в wiki, подмешиваются в промпты агентов; gaps — поле в результате синтеза, конвертируемое в задачи по сбору знаний.

- **Плюсы:** нет внешних зависимостей; работает офлайн; вписывается в EventBus/Dexie-архитектуру; Wiki-Brain сохраняет retrieval (Orama), получает недостающие provenance/evolution-механизмы.
- **Минусы:** это разработка (не готовый продукт); git-версионирование в браузере ограничено (нет push-истории — хранить версии статей таблицей Dexie, это не полный git); human-gate замедляет wiki-рост, если применить ко всему.
- **Когда оправдан:** всегда как основной путь; A/B — дополнение при появлении server-side-потребностей.

**Сводное правило выбора:** C — база (механизмы памяти); B — если появится нужда в внешнем общем мозге для нескольких устройств/агентов; A — только если пользователь OS хочет именно персональный brain-сервер с полным конвейером BO (feeder+reader+ops-UI). Ни один вариант не требует удаления Wiki-Brain.

---

## 7. Безопасность и развёртывание (проверено docs/SECURITY.md, DEPLOY.md, INSTALL.md, docker-compose.yml)

| Аспект               | Что реализовано                                                                                                                                                                                                                                                                                                                                                                                                                           | Уровень                                                                                                                          |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Изоляция видимости   | материализованные снапшоты тиров; strip `(agents-only:...)` спанов; linked-raw только для линкующих заметок; неопознанный тир → public (fail closed); traversal-guard в `files.read`                                                                                                                                                                                                                                                      | **High, проверено кодом**                                                                                                        |
| Промпт-инъекция      | содержится human-гейтом (не предотвращается): «Injected content can still shape a _proposal_ — the human gate is what stops it becoming a _commit_»; approval-UI показывает diff, не исполняемый markdown; валидатор — «backstop, not the defence» (правила: path containment, no deletions, запрет цитат из private); reader-агент: Bash/Write/WebFetch/Task запрещены по имени, Grep/Glob — PreToolUse-хуком, Read — scoped по снапшоту | **High**                                                                                                                         |
| Approval queue       | Feed-статусы pending→(extracting)→approving(транзиентный claim против двойного одобрения)→approved/edited/rejected/failed; сбой воркера в approving — восстановим; reject-race с локальным push: «the commit would not match the diff you approved»                                                                                                                                                                                       | **High**                                                                                                                         |
| Git-креденшалы       | read-only deploy key (ed25519) vs write PAT (fine-grained, только Contents: rw одного репо); PAT — env/файл/шифрованная колонка (3 варианта); tokenized URL на один push, никогда в git-config; redact-креденшелов в логах; `gitcreds.py`                                                                                                                                                                                                 | **High**                                                                                                                         |
| Шифрование           | только колонок-креденшалов (`FIELD_ENCRYPTION_KEY`, django-cryptography); отказ загружаться вместо тихой регенерации; `rotate_field_encryption_key`                                                                                                                                                                                                                                                                                       | **High** — и честно: «Nothing is encrypted at rest beyond the credential columns. Anyone with root on that host… has your brain» |
| CSP/браузер          | CSP enforced (не report-only) + тест на inline-style; nonce для инлайн-скриптов; HSTS, nosniff, Referrer-Policy, X-Frame-Options, Permissions-Policy                                                                                                                                                                                                                                                                                      | **High**                                                                                                                         |
| Бэкап/восстановление | Postgres: `pg_dump` ночная; git-мозг — сам бэкапится (это репозиторий); feeds/events/SDK-ledger/chat — PRIMARY, не восстанавливается из репо — «Encrypt them, put them somewhere else, and test the restore»; полный отказ: «There are none unless you make them»                                                                                                                                                                         | **High** (документировано; автоматических НЕТ)                                                                                   |
| Windows              | `dev.ps1` для разработки; продашен — Docker (compose), ОС-агностичен; DEPLOY-путь — Coolify; требования из docker-compose: redis maxmemory 256mb noeviction; postgres; тома brain-state на durable volume                                                                                                                                                                                                                                 | **Medium** (dev-скрипты; продашен не тестировался автором на Windows отдельно — среда Docker)                                    |
| Ресурсы              | 6 контейнеров (web/mcp/worker/postgres/redis + тома); ~5 ГБ диска (по аналогии с требованиями Kompl — у BO нет явной цифры в docs; оценка Low/Medium); Anthropic-затраты = DAILY_COST_CAP                                                                                                                                                                                                                                                 | **Low/Medium** (нет явных цифр в docs)                                                                                           |
| Лицензия             | **MIT** (brainoutside + brainoutside-template, «Copyright (c) 2026 Hasan Aboul Hasan»)                                                                                                                                                                                                                                                                                                                                                    | **High**                                                                                                                         |
| Вендор-лок           | полный: стек BO не воспроизводится без Postgres/Redis/Anthropic (reader); но данные (git-репо markdown) переносимы везде                                                                                                                                                                                                                                                                                                                  | **High**                                                                                                                         |

**Риски внедрения (сводно, детально в §9):** эксплуатационная ответственность (бэкапы обязательны и вручную); однопользовательность; Anthropic-транзит контента заметок; JSONL-транскрипты SDK в контейнере; невозможность авторизации записи агентом (by design).

---

## 8. Roadmap интеграции (конкретный, по вариантам)

**Этап 0 (1–2 дня): изучение и прототип чтения.** Клонировать оба репо; поднять docker-compose.local; создать brain из template; вызвать руками REST+MCP (примеры §3.3); замерить латентность assemble-context и расход токенов. Выход: go/no-go по вариантам.

**Этап 1 (1 неделя): вариант B минимально.** В OS-конфиг MCP добавить внешний brain-сервер (list-notes/get-note/get-lens/get-identity); тир — public-ключом для агентов нижнего доверия. Assistant-панель: «предложить источник» → propose-feed (url/notes). Выход: агенты OS читают внешний мозг; предложения попадают в ops-очередь BO.

**Этап 2 (2–3 недели): вариант C ядро.**

1. `superseded_by` + `last_verified` + `is_current`-фильтр в схеме wiki-статей OS (Dexie + миграция);
2. staleness-пометки (порог — настраиваемый, старт 45д как у BO) на панелях Wiki-Brain;
3. lenses: расширение LensEngineService (Phase13) — named scopes с topics/types/ceiling/identity, API `get-lens`-эквивалент внутри ОС;
4. identity-слой: `identity/{core,beliefs,voice}.md` в wiki; подмешивание в промпты агентов и синтеза дебатов;
5. gaps: поле в результате синтеза → автогенерация задач «собрать недостающее».

**Этап 3 (2–4 недели): вариант C — гейт записи (опционально).**
Approval-queue для канонических wiki-статей: агент/синтез готовит статью → diff-превью → approve человеком (кнопка в панели) → коммит в Dexie с записью автора/времени/источника. Не распространять на дебаты-черновики (сломает автономность). Валидатор-правила из BO (портировать 3 из 8: path containment, no deletions, запрет приватных цитат) — по желанию.

**Этап 4 (по потребности): вариант A.** Если нужна серверная память пользователя: развернуть BO на VPS (Coolify по DEPLOY.md), подключить через MCP (это этап 1, но agents-only-ключом) + ops-UI для одобрения. Отдельно: настроить бэкапы pg_dump + git-remote; DAILY_COST_CAP под бюджет.

**Не делать:** замену Wiki-Brain на внешний BO (нет измеримого преимущества retrieval — Orama уже даёт BM25+embeddings; BO не умеет дебаты/синтез); порт Python-кода BO в TypeScript (архитектурная несовместимость — §4.3); тотальный human-gate на все записи OS (остановит self-improvement-циклы).

---

## 9. Риски и ограничения (сводная таблица)

| #   | Риск/ограничение                                                                                               | Вероятность/статус                                        | Митигация                                                                                                                                                              |
| --- | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | BO — бета: «First public beta, in preparation» (CHANGELOG); M4/M5 не завершены                                 | факт                                                      | не строить критичное на внешнем BO до их tagged-релиза; вариант C не зависит от релизного цикла BO                                                                     |
| 2   | Однопользовательность BO (один owner/brain)                                                                    | by design                                                 | для команды — по инстансу на пользователя, или Hindsight (banks), или GBrain (multi-agent)                                                                             |
| 3   | Anthropic-транзит: чат/assemble/extract отправляют содержимое заметок в API                                    | задокументировано                                         | workspace-scoped ключ + spend limit (совет самого SECURITY.md); локальные модели — reader не поддерживает (claude-agent-sdk pin)                                       |
| 4   | Эксплуатация: бэкапы/Postgres/Redis/тома — ответственность владельца                                           | задокументировано («There are none unless you make them») | этап 4 только при готовности к этому; проверка восстановления, не только бэкапа                                                                                        |
| 5   | Латентность/стоимость assemble-context (LLM-вызов)                                                             | средняя                                                   | кешировать context-паки по (task,lens); DAILY_COST_CAP; для OS — вариант C не вызывает LLM на retrieval                                                                |
| 6   | Git-история в браузере неполна (вариант C): Dexie-версии ≠ git-коммиты                                         | ограничение среды                                         | таблица версий статей + экспорт markdown; полный git только во внешнем BO (A/B)                                                                                        |
| 7   | Human-gate замедляет рост памяти; агенты не могут автономно «поддерживать» память BO                           | by design                                                 | в OS применять гейт только к каноническим статьям (этап 3); дебаты пишут свободно                                                                                      |
| 8   | Инъекция в proposal (BO) / в wiki-статьи (OS-C)                                                                | содержится гейтом (BO); в OS-C нет гейта по умолчанию     | правило BO «запрет цитат из приватного» переносимо в OS; diff-обзор перед approve                                                                                      |
| 9   | Расхождение retrieval-философий (BO без векторов vs OS Orama)                                                  | конфликт мировоззрений                                    | заимствовать только provenance/evolution-механизмы; retrieval оставить Orama (гибрид сильнее структурного обхода при >100 источников — контр-точка hallaai к llm-wiki) |
| 10  | Vendor-lock: claude-agent-sdk==0.2.128 запинен точно; FastMCP 2.0; Anthropic-ключ обязателен для reader/feeder | факт                                                      | чтение (тиры 1–8) работает без Anthropic; LLM-функции (9-я, chat, feeder) — только с ключом                                                                            |
| 11  | Ранний возраст проекта: вся история Aug 2026; звёзд/сообщества нет                                             | факт                                                      | низкий bus-factor; вариант C (паттерны) устойчив к этому                                                                                                               |

---

## 10. Итоговые рекомендации (adoption)

### 10.1. Что заимствовать из BrainOutside (verified, паттерны → вариант C)

1. **Tier-снапшоты** — как Dexie-materialized-наборы для межагентной изоляции в OS.
2. **superseded_by + staleness + last_verified** — эволюция знаний в Wiki-Brain (сейчас только добавление).
3. **Lenses (named scopes)** — поверх существующего LensEngineService.
4. **Identity-слой (core/beliefs/voice)** — персональная идентичность пользователя в памяти агентов.
5. **Gaps-механизм** — честный сигнал «памяти не хватает» → задачи на сбор.
6. **Approval-queue с diff** — опционально для канонических wiki-статей.
7. **Честная модель угроз** («what this does not protect») — как шаблон документирования безопасности OS.

### 10.2. Что НЕ заимствовать

- Python/Django-стек и 6-контейнерную топологию (браузерной ОС не нужно).
- Отказ от векторов в retrieval (у OS уже гибрид Orama — сильнее при масштабе).
- Тотальный human-gate на все записи (остановит дебаты/синтез/self-improvement OS).

### 10.3. Почему НЕ заменять Wiki-Brain (требование задания: измеримое преимущество)

Замена требует демонстрации преимущества по пяти осям (§5): retrieval-качество — у OS уже гибрид BM25+embeddings, у BO структурный обход без векторов; бенчмарков у BO нет (у Mem0/Hindsight/GBrain — есть, и они про другие архитектуры); дебаты/синтез BO не умеет вовсе; интеграция с панелями ОС у BO отсутствует; офлайн-работа OS терялась бы. Измеримое преимущество BO — только в provenance/evolution, и оно переносится паттернами (вариант C) без замены. **Вывод: замена не оправдана ни по одной оси; паттерны — да.**

### 10.4. Финальная рекомендация

**Принять вариант C как стратегию (этапы 2–3, 5–7 недель разработки) с опциональным B (этап 1, 1 неделя) для чтения внешнего brain-сервера, если у пользователя появится потребность в server-side памяти. Вариант A — только по запросу конкретного пользователя OS (готовность к эксплуатации).** Дорожная карта — §8; риски — §9; измерение успеха: (а) доля wiki-статей с проверенным provenance ≥ 90%, (б) staleness-панель без статей старше порога, (в) рост памяти через gaps → задачи → статьи (замыкание цикла, к которому BO идёт через M4, а OS — через этапы 2–3).

---

## Приложение A. Верификационное приложение (все проверки воспроизводимы, 2026-12-10)

| Утверждение                                                                                                          | Проверка                                                                                                                                                                | Результат                                                                               | Уровень                                                           |
| -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| hassancs91/brainoutside существует                                                                                   | `curl` HTML; `git clone --depth 50`                                                                                                                                     | 200; склонирован; история до 2026-08-18, автор Hasan Aboul Hasan                        | High                                                              |
| brainoutside-template существует                                                                                     | `curl`; `git clone --depth 30`                                                                                                                                          | 200; 5 коммитов; «init: a brain, empty on purpose»                                      | High                                                              |
| Стек: Django 5.2.14 / FastMCP 2.0 / claude-agent-sdk==0.2.128                                                        | `requirements.txt` (строки прочитаны)                                                                                                                                   | подтверждено, включая комментарий «pinned EXACT… Bump deliberately, never with a range» | High                                                              |
| apps/core = 146 py-файлов, 19181 строка; brain 2849; feeds 2718; mind 1157; reader 1542; mcp_proxy 975; api_keys 772 | `find ... \| wc -l` по каждому app                                                                                                                                      | подтверждено (цифры в §2.2)                                                             | High                                                              |
| 9 endpoints: 7 mind-read + assemble-context + propose-feed                                                           | `grep -rn '@endpoint(slug=' apps/*/endpoints.py`                                                                                                                        | все 9 слуг найдены с точными именами                                                    | High                                                              |
| REST и MCP из одного реестра                                                                                         | `apps/core/registry.py` (`EndpointSpec`, `mcp_tool_name`), `apps/core/mcp/bridge.py` (`register_all`), `apps/core/urls.py` (`/api/<v>/<slug>`)                          | подтверждено                                                                            | High                                                              |
| Материализованные снапшоты тиров                                                                                     | `apps/brain/services/snapshots.py` («Per-tier materialized snapshots — the visibility boundary»); `apps/mind/files.py` (читает `/data/brain-views/<tier>/`)             | подтверждено; strip-спанов, linked-raw, traversal-guard                                 | High                                                              |
| Валидатор правил 1–8 + правило 8 (анти-эксс-фильтрация)                                                              | `apps/feeds/services/validator.py` («rules 1–8 as pure functions»; «must not quote content from a `private` note — an anti-exfiltration check»)                         | подтверждено                                                                            | High                                                              |
| Approval: один коммит+push, токенизированный PAT                                                                     | `apps/feeds/services/approval.py` («lock → sync → apply proposal → validate → commit `feed: <source-id>` → push»; `_tokenized_origin_url… never written to git config») | подтверждено                                                                            | High                                                              |
| DAILY_COST_CAP + 4 типа токенов                                                                                      | `apps/reader/services/sdk_runner.py` (DailyCapExceeded; «All four token columns count»; «never a made-up dollar»)                                                       | подтверждено                                                                            | High                                                              |
| Staleness 45 дней                                                                                                    | `apps/brain/services/staleness.py` (`STALE_AFTER_DAYS = 45`)                                                                                                            | подтверждено                                                                            | High                                                              |
| 8 видов сущностей + 3 тиры + superseded_by                                                                           | `apps/brain/models.py` (KINDS, VISIBILITIES, superseded_by)                                                                                                             | подтверждено                                                                            | High                                                              |
| 5 диалектов frontmatter                                                                                              | `apps/brain/services/indexer.py` (докстринг «five frontmatter dialects (grill B8)»)                                                                                     | подтверждено                                                                            | High                                                              |
| Лицензия MIT обоих репо                                                                                              | `head LICENSE` в обоих                                                                                                                                                  | подтверждено                                                                            | High                                                              |
| M0–M3.5 сделаны; M4/M5 — бета                                                                                        | `docs/PLAN.md` (✅ против M3.5 пунктов); `CHANGELOG.md` («First public beta, in preparation»)                                                                           | подтверждено                                                                            | High                                                              |
| Бэкапов нет по умолчанию                                                                                             | `docs/SECURITY.md` («There are none unless you make them») + DEPLOY.md §6 (pg_dump руками)                                                                              | подтверждено                                                                            | High                                                              |
| Windows: dev.ps1 есть; продашен через Docker                                                                         | `ls` корня; DEPLOY.md (Coolify); compose                                                                                                                                | подтверждено; отдельного Windows-продашен-теста нет                                     | Medium                                                            |
| Конкуренты существуют: open-notebook, gbrain, MegaMemory, hindsight, mnemosyne, mem0 — 200; Kompl = tuirk/Kompl      | curl-проверки + поиск                                                                                                                                                   | все 200; звёзды/коммиты из README-страниц (§5)                                          | High по существованию; Medium по цифрам звёзд (со страниц GitHub) |
| llm-wiki — gist Карпатого (апрель 2026, 5000+★), без кода                                                            | WebFetch gist                                                                                                                                                           | подтверждено; контр-точка hallaai процитирована                                         | High                                                              |
| Бенчмарки Mem0/Hindsight/GBrain                                                                                      | README-страницы проектов                                                                                                                                                | платформенные/заявленные самими авторами; воспроизведение — со слов авторов             | **Medium** — не пересчитывались нами                              |
| Латентность/ресурсы BO в проде                                                                                       | нет цифр в docs                                                                                                                                                         | не верифицировано                                                                       | **Low** — требует собственного замера (этап 0)                    |

## Приложение B. Ключевые ссылки

- **Объект исследования:** https://github.com/hassancs91/brainoutside · https://github.com/hassancs91/brainoutside-template (клоны от 2026-12-10). Ключевые файлы: `apps/mind/endpoints.py`, `apps/brain/services/{snapshots,indexer,gitrepo,graph,staleness}.py`, `apps/feeds/services/{validator,approval,intake,feeder}.py`, `apps/reader/services/{reader,sdk_runner,chat}.py`, `apps/mcp_proxy/views.py`, `apps/api_keys/auth_backend.py`, `apps/core/{registry.py,mcp/bridge.py,urls.py}`, `docs/{PLAN,SECURITY,DEPLOY,INSTALL}.md`, `docker-compose.yml`, `requirements.txt`.
- **Сравниваемые (все проверены 2026-12-10):** https://github.com/lfnovo/open-notebook · https://github.com/mem0ai/mem0 · https://github.com/garrytan/gbrain · https://github.com/0xK3vin/MegaMemory · https://github.com/hindsightai/hindsight · https://github.com/rand/mnemosyne · https://github.com/tuirk/Kompl · https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f (llm-wiki).
- **Супер-агентная ОС:** кодовая база SuperAgents OS (React 19 + TS; Wiki-Brain/Orama/Dexie/EventBus/LensEngine/AgemsMeeting/BudgetGuard) — по материалам предыдущего исследования этой же кодовой базы в текущей сессии.

---

### Разграничение фактов и предположений (сводка)

- **Факты (High, из первых рук):** §2 (весь код BO), §3 (спецификации инструментов из сигнатур), §4 (сравнение с OS по известной кодовой базе), §7 (безопасность по SECURITY/DEPLOY/compose), Приложение A.
- **Внешние данные (Medium):** звёзды/коммиты/бенчмарки конкурентов (со страниц GitHub, не пересчитывались); Windows-продашен BO.
- **Предположения (Low/нет данных):** латентность и ресурсные требования BO в проде (замер — этап 0 roadmap).
- **Предложения (не существуют в коде):** варианты A/B/C (§6), roadmap (§8), рекомендации (§10) — проектные; вариант C не является портом кода BO.
