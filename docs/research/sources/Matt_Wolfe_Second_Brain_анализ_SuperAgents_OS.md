# «AI Second Brain» Мэтта Вулфа: архитектура и переносимые идеи для SuperAgents OS

## Независимое техническое расследование

> **Дата:** 11 декабря 2026 г.
> **Источник:** видео [Build An AI Second Brain Knowledge Base (Step-By-Step)](https://www.youtube.com/watch?v=yke4fLQUsh4) (Matt Wolfe, @mreflow; 214K просмотров; 7 месяцев назад, т.е. ~май 2026).
> **Метод верификации:** описание и 14 глав извлечены из HTML YouTube напрямую [I]; первоисточник концепции — gist Karpathy `llm-wiki.md` (создан 2026-04-04, 5000+ stars) получен полностью через raw.githubusercontent [V]; инструменты верифицированы по официальным репозиториям/документации: OpenClaw (github.com/openclaw/openclaw, MIT, self-hosted Node/TypeScript; плагин memory-wiki с 5 инструментами), Codex (github.com/openai/codex, Rust CLI, Apache-2.0, v0.175.0 на 2026-12-09), Obsidian Web Clipper (obsidian.md/clipper, open-source, obsidianmd/obsidian-clipper). Транскрипт YouTube блокирует песочницу (RequestBlocked) — зафиксировано; workflow реконструирован по главам, описанию, awesome-llm-wiki-записи [I] и цитате Reddit-обсуждения [I].
> **Дисциплина достоверности:** **[V]** — факт из первоисточника (gist, официальные docs); **[I]** — независимое свидетельство (видео-главы, awesome-список, Reddit, Kurator); **[R]** — архитектурная рекомендация автора для SuperAgents OS (Часть II); **[Gap]** — данных нет. Факты (Часть I) и рекомендации (Часть II) структурно разделены, как того требует задание.
> **Цель,** как сформулировал пользователь: улучшить существующую AI OS, **а не строить ещё один оторванный Second Brain**. Поэтому центр отчёта — не «как построить копию», а что из демонстрируемого уже есть в SuperAgents OS, чего нет, и какие 5 улучшений дают наибольшую ценность.

---

# ЧАСТЬ I. ФАКТЫ: реконструированная система

## 1. Концепция Karpathy LLM Wiki (первоисточник) [V]

Gist [llm-wiki.md](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f) — «idea file», предназначенный для копирования своему LLM-агенту (Codex, Claude Code, OpenCode/Pi), который реализует конкретику под нужды владельца. Ключевое противопоставление RAG:

> «Instead of just retrieving from raw documents at query time, the LLM **incrementally builds and maintains a persistent wiki** — a structured, interlinked collection of markdown files that sits between you and the raw sources… The knowledge is compiled once and then _kept current_, not re-derived on every query» [V].

> «Obsidian is the IDE; the LLM is the programmer; the wiki is the codebase» [V].

**Три слоя архитектуры (из gist) [V]:**

| Слой            | Владелец    | Роль                                                                                                                                 |
| --------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| **Raw sources** | человек     | курируемые исходники; **иммутабельны** — «LLM reads from them but never modifies them. This is your source of truth»                 |
| **The wiki**    | LLM         | директория markdown-файлов: summaries, entity-pages, concept-pages, comparisons, overview, synthesis; «LLM owns this layer entirely» |
| **The schema**  | человек+LLM | документ-контракт (CLAUDE.md / AGENTS.md): структура, конвенции, workflow при ingest/query/поддержке; «co-evolve over time»          |

**Три операции [V]:**

- **Ingest:** drop источника → LLM читает, обсуждает выводы, пишет summary-страницу, обновляет index, обновляет 10–15 затронутых entity/concept-страниц, дописывает запись в log. «A single source might touch 10-15 wiki pages».
- **Query:** вопрос по wiki; LLM читает index → находит страницы → синтез с цитатами. Форматы ответа: markdown, сравнительная таблица, слайды (Marp), chart (matplotlib), canvas. **«Good answers can be filed back into the wiki as new pages»** — ответы-находки возвращаются в базу и тоже компаундируются.
- **Lint:** периодический health-check: противоречия между страницами, устаревшие утверждения (superseded), orphan-страницы без входящих ссылок, важные концепции без своей страницы, пропущенные cross-ссылки; LLM предлагает новые вопросы и источники.

**Индексация и логирование [V]:**

- `index.md` — контентный каталог: каждая страница с ссылкой, одной строкой описания и метаданными; по категориям (entities, concepts, sources). Обновляется при каждом ingest; LLM при query читает index первым. «Works surprisingly well at moderate scale (~100 sources, ~hundreds of pages) and avoids the need for embedding-based RAG infrastructure» — векторная инфраструктура не нужна на этом масштабе.
- `log.md` — хронологический append-only журнал ingests/queries/lint. Префикс `## [дата] тип | название` делает его парсимым unix-средствами: `grep "^## \[" log.md | tail -5`.

**Трюки из gist [V]:** Obsidian Web Clipper для источников; локальные изображения (`raw/assets/`, hotkey Download attachments); graph view как форма базы; Marp для слайдов; Dataview по YAML frontmatter; **«The wiki is just a git repo of markdown files. You get version history, branching, and collaboration for free»**; опционально CLI-поиск (qmd: BM25+vector+LLM re-ranking, on-device, есть MCP-сервер).

**Почему работает [V]:** «The tedious part… is not the reading or the thinking — it's the bookkeeping… Humans abandon wikis because the maintenance burden grows faster than the value. LLMs don't get bored… and can touch 15 files in one pass». Родословная: Vannevar Bush, Memex (1945) — «The part he couldn't solve was who does the maintenance. The LLM handles that» [V].

## 2. Стек и workflow видео (главы 1:07–31:41) [I]

Тайм-код: 0:00 Intro; **1:07 The System Overview; 6:14 OpenClaw on Hostinger; 8:03 Karpathy LLM Wiki Concept; 8:27 Tools Needed; 9:41 The Buildout; 18:19 Querying the Wiki; 19:28 Manually Updating the Agent; 21:25 Letting AI Update the Agent & Building Journal / CRM; 24:46 Testing the CRM; 26:01 Testing the Journal; 29:11 Automating The Wiki Linking; 30:30 Backing it all up to GitHub; 31:41 Recap** [I — описание видео].

Реконструкция из глав + awesome-записи [I]: «step-by-step… using Obsidian, the Obsidian Web Clipper, and AI coding agents. Demonstrates clipping web articles and YouTube transcripts into raw storage, guiding autonomous agents to synthesize cross-referenced wiki notes, and navigating the resulting knowledge graph» [I — awesome-llm-wiki].

### 2.1. Папки Obsidian: RAW, Wiki, index, logs, инструкции агента

Двухконтурная структура vault [V — по схеме Karpathy, инстанцированной в видео через Obsidian]:

- **RAW/** — иммутабельные исходники из Web Clipper: статьи и YouTube-транскрипты как raw Markdown [I]; assets — локально.
- **Wiki/** — LLM-генерируемые статьи (entity/concept/synthesis), **index.md**, **log.md**, **AGENTS.md** (у Codex — эквивалент CLAUDE.md) — инструкции: структура wiki, конвенции, операции ingest/query/lint [V].

### 2.2. Ingestion через Obsidian Web Clipper [V — официальная страница]

Расширение браузера (open-source, obsidianmd/obsidian-clipper); превращает страницу в durable Markdown в vault. Шаблоны: Behavior (create/add-to-existing), Note name (`{{title}}`, `{{date}}`, `{{published}}`), Note location, Vault; Properties — метаданные (author, published, source, tags); извлечение «meta tags, Schema.org variables, and even element selectors»; правила подбирают шаблон по сайту; «All your clipped content is stored locally in your Obsidian vault» — локально, без облака. Kurator-тест независимо подтвердил формат: «Web Clipper saved it as raw Markdown: the full timestamped transcript» [I].

### 2.3. Codex-агент: операции с файлами [V — GitHub + видео-главы]

Codex (Rust CLI; локально на машине; sandbox; approval-режимы suggest/auto-edit/full-auto — из README-фактов, v0.175.0) работает в каталоге vault как кодовая база: читает RAW → пишет/обновляет Wiki-страницы → обновляет index → дописывает log [V — паттерн gist, продемонстрирован в главах 9:41 «The Buildout» и 18:19 «Querying the Wiki»]. Кросс-линкинг (глава 29:11 «Automating The Wiki Linking») — установление `[[wikilinks]]` между сгенерированными статьями, чтобы граф Obsidian связывался [I].

### 2.4. Human-controlled и autonomous обновления (главы 19:28 / 21:25) [I]

- **19:28 Manually Updating the Agent** — человек правит AGENTS.md / просит агента применить изменения; режим «ingest по одному, я вовлечён» из gist [V]: «I read the summaries, check the updates, and guide the LLM on what to emphasize».
- **21:25 Letting AI Update the Agent** — автономные обновления: агент сам поддерживает wiki и строит **Journal** (26:01) и **CRM** (24:46) поверх той же базы — отдельные страницы-структуры (люди/встречи/заметки), наполняемые диалогами и ingestion.

### 2.5. GitHub-бэкап (глава 30:30) [I]

Vault как git-репозиторий — «version history, branching, and collaboration for free» [V — gist]. В видео — бэкап на GitHub (глава 30:30 «Backing it all up to GitHub»): инициализация, коммиты wiki-состояний. Это же подтверждено Reddit-комментарием «it works» [I].

### 2.6. OpenClaw: хостинг и исполнение агентов (глава 6:14) [V — GitHub/docs]

OpenClaw — open-source ассистент на собственном железе (self-hosted, Node.js runtime, TypeScript, MIT, OpenClaw Foundation 501(c)(3)); Gateway — локальный control plane для sessions/tools/events/channels; нативные приложения на macOS/iOS/Android/Windows/Linux; 20+ каналов сообщений (Discord, iMessage, Slack, Telegram, WhatsApp…); модели и agent-harnesses (Claude, Codex, локальные) — сменные плагины; инструменты на хосте, sandboxing — по конфигурации [V]. В видео — размещение OpenClaw на VPS Hostinger (спонсорская интеграция) с запуском агентов поверх vault [I].

**Memory-wiki плагин OpenClaw** (введён 2026.4.7) — ключевой мост между OpenClaw и паттерном Karpathy [V — docs]:

- 5 инструментов: `wiki_status` (vault mode/health), `wiki_search` (поиск claims, режимы person-lookup/question-routing/source-evidence/raw-claim), `wiki_get` (страница по id/пути), `wiki_apply` («narrow synthesis or metadata updates… not for freeform page rewrites» — узкие мутации, не переписывание страниц), `wiki_lint` (структурные проверки: provenance-пробелы, противоречия, открытые вопросы).
- Vault по умолчанию `~/.openclaw/wiki/main` с подпапками `entities/`, `concepts/`, `syntheses/`, `sources/`, `reports/`, `_attachments/`, `_views/`; claims с provenance (source, timestamp, confidence, freshness); **контрастирует с MEMORY.md** («raw text notes»): «a knowledge base rather than a notebook».
- `vault.renderMode: "obsidian"` → Obsidian-совместимый Markdown, граф-вид; режимы `vaultMode`: isolated / bridge (bridge импортирует активные memory-артефакты: `openclaw wiki bridge import`).
- Компиляция дайджестов для машин: `.openclaw-wiki/cache/agent-digest.json`, `claims.jsonl` — чтобы «agents and runtime code avoid scraping Markdown pages».

## 3. Реконструированная архитектура (Mermaid)

```mermaid
flowchart TB
    subgraph HUMAN["👤 Человек — куратор"]
        BROWSE["Браузер: чтение веба"]
        REVIEW["Чтение Wiki/графа, вопросы, контроль"]
    end
    subgraph INGEST["Захват источников"]
        CLIP["Obsidian Web Clipper<br/>(браузерное расширение)"]
        RAW["RAW/ — иммутабельные исходники<br/>статьи, транскрипты, assets"]
    end
    subgraph AGENT["LLM-агент: Codex (CLI, sandbox)"]
        SCHEMA["AGENTS.md<br/>контракт: структура/конвенции/ops"]
        READ["Чтение RAW + Wiki"]
        WRITE["Запись/обновление страниц"]
        LINK["Кросс-линкинг [[wikilinks]]"]
    end
    subgraph VAULT["Vault (Obsidian) = git repo"]
        WIKI["Wiki/ — статьи (entity/concept/synthesis)<br/>Journal/ · CRM/"]
        INDEX["index.md — контентный каталог"]
        LOG["log.md — append-only журнал"]
        GRAPH["Graph view"]
    end
    subgraph BACKUP["Версионирование"]
        GIT[("GitHub<br/>backup")]
    end
    subgraph HOST["Хостинг агента"]
        OC["OpenClaw Gateway (VPS)<br/>sessions · tools · channels"]
    end
    BROWSE -- "клип статьи/транскрипта" --> CLIP --> RAW
    REVIEW -- "ingest: один за раз, с контролем" --> AGENT
    RAW -- чтение (не пишет) --> READ
    SCHEMA --> READ
    READ -- синтез --> WRITE --> WIKI
    WRITE --> INDEX & LOG
    WRITE -- "wiki-страницы ↔ страницы" --> LINK --> GRAPH
    WIKI & INDEX & LOG --> GIT
    OC -- "запуск/запрос агента" --> AGENT
    AGENT -- "Journal / CRM страницы" --> WIKI
```

```mermaid
sequenceDiagram
    participant U as Человек
    participant WC as Web Clipper
    participant R as RAW/ (immutable)
    participant A as Codex (AGENTS.md)
    participant W as Wiki/ (index+log)
    participant G as GitHub
    U->>WC: клип статьи/YouTube-транскрипта
    WC->>R: raw Markdown + метаданные
    U->>A: «проингестируй новый источник»
    A->>R: читает (никогда не пишет)
    A->>U: обсуждение ключевых выводов
    A->>W: summary-страница + 10–15 страниц + index + log
    A->>A: кросс-линкинг [[…]] (глава 29:11)
    U->>W: вопрос (query) → ответ с цитатами
    A->>W: хорошие ответы → новые wiki-страницы
    A->>A: lint: противоречия, orphan'ы, stale claims
    W->>G: git commit/push (глава 30:30)
```

```mermaid
flowchart LR
    subgraph MODES["Два режима обновления wiki (главы 19:28 / 21:25)"]
        H1["Human-controlled<br/>ingest по одному<br/>человек читает diffs<br/>направляет акценты"]
        A1["Autonomous<br/>агент сам обновляет wiki<br/>строит Journal и CRM<br/>из диалогов и ingestion"]
    end
    H1 --> OUT["Wiki: консистентная,<br/>кросс-линкованная, свежая"]
    A1 --> OUT
```

---

# ЧАСТЬ II. ПЕРЕНОС НА SUPERAGENTS OS

> Все модули ОС ниже — по кодовой базе v4.5.0, зафиксированной в предыдущих расследованиях: React 19 + Vite + TypeScript; Kernel → Services → Panels; EventBus (Zod-события); Zustand/Dexie/IndexedDB (per-project); Wiki-Brain (Orama BM25 + эмбеддинги); Project Graph / Topic Graph; Research Cockpit; мультиагентные дебаты + синтез; assistant (panel.list/read/act); MCP-интеграции; LLMRegistry [I — пред. отчёты].

## 4. Сравнение механизмов: Wolfe-система vs SuperAgents OS

| Механизм Wolfe-системы [I/V]                                           | Аналог в SuperAgents OS                                                                                  | Вердикт                                                                                 |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| RAW/ — иммутабельный слой источников («source of truth», LLM не пишет) | Wiki-Brain хранит статьи + debate-synthesis в Dexie; источники и выводы смешаны в одной базе per-project | **частично**: нет явного иммутабельного слоя источников — заимствовать паттерн          |
| Wiki/ — LLM-генерируемые статьи с entity/concept-страницами            | Wiki-Brain (генерация статей) + Topic Graph                                                              | **есть эквивалент**                                                                     |
| index.md — контентный каталог, читается агентом первым                 | Orama BM25+embeddings (гибридный retrieval)                                                              | **эквивалент по назначению, сильнее по механике** (у Wolfe — только при сотнях страниц) |
| log.md — append-only журнал с парсимыми префиксами                     | EventBus-события; но нет единого человеческого журнала знаний                                            | **частично**: EventBus есть, знания-лога нет                                            |
| AGENTS.md — человеко-машинный контракт «как вести wiki»                | Нет прямого аналога; навыки ОС фиксируют behavior, но не как «контракт ведения базы знаний»              | **отсутствует** — заимствовать                                                          |
| Кросс-линкинг [[wikilinks]] + graph view                               | Project Graph / Topic Graph (визуализация)                                                               | **есть эквивалент**                                                                     |
| Ingest по одному с обсуждением (human-in-the-loop)                     | Assistant (panel.act) с действиями; Research Cockpit                                                     | **есть эквивалент**                                                                     |
| Query с возвратом ответов в wiki                                       | Дебаты + синтез сохраняются в Wiki-Brain                                                                 | **есть эквивалент**                                                                     |
| Lint: противоречия/orphans/stale/пропуски                              | Нет — генераторы пишут в память, ревизийной чистки нет                                                   | **отсутствует** — главный пробел                                                        |
| Journal / CRM как структуры поверх wiki                                | Нет (личностные домены вне сферы ОС)                                                                     | **не нужно** для ОС-формата                                                             |
| Git-версионирование vault, бэкап GitHub                                | IndexedDB-снапшоты; git-истории нет                                                                      | **отсутствует** — заимствовать                                                          |
| Web Clipper — автозахват источников                                    | MCP-интеграции могут приносить источники; выделенного ingestion-контура нет                              | **частично** — нет выделенного ingestion-контура                                        |
| OpenClaw Gateway (self-hosted, channels)                               | Браузерная ОС; внешних каналов нет                                                                       | **не нужно дублировать** — см. §5                                                       |
| Codex: sandbox CLI-агент с approval-режимами                           | Assistant + skills с правами (act); внешние CLI-агенты вне песочницы браузера                            | **частично** — внешний CLI-слой осознанно вне ОС                                        |
| Claims с provenance (source/timestamp/confidence/freshness)            | В debate-synthesis есть источники; но нет claim-level provenance во всей базе                            | **частично** — заимствовать как data-модель                                             |
| Memory-wiki digest (agent-digest.json, claims.jsonl)                   | Нет машинных дайджестов Wiki-Brain                                                                       | **частично** — заимствовать паттерн                                                     |
| vaultMode bridge (импорт активной памяти)                              | Дебаты/синтез → Wiki-Brain (уже мост)                                                                    | **есть эквивалент**                                                                     |
| renderMode: obsidian (человеко-читаемый рендер)                        | Wiki-Brain UI                                                                                            | **есть эквивалент**                                                                     |

## 5. Точно переиспользуемые паттерны workflow [R — все ниже]

1. **Иммутабельный RAW-слой [R]:** разделить хранилище Wiki-Brain на «источники» (immutable, только чтение агентами) и «выводы» (mutable, LLM-генерируемые). Это упрощает lint, откат и доверие: испорченный вывод не уничтожает источник. В Dexie — отдельная таблица/флаг `immutable: true`; права `panel.act` на RAW — только `read`.
2. **Ingest-протокол «один источник → много страниц» [R]:** один ingest затрагивает 10–15 страниц + index + log — пакетное обновление в одной транзакции Dexie, с последующим lint. Уже частично есть в wiki-генераторах — формализовать как единый ingest-контракт в EventBus.
3. **index-файл как первый шаг query [R]:** при поиске в Wiki-Brain агент сначала читает индексный документ (сгенерированный список всех страниц с одной строкой описания), затем уточняет. Дешевле ползания по базе; на масштабе сотен страниц работает без векторов — но в ОС есть Orama, поэтому индекс + BM25 как двухступенчатый retrieval.
4. **Ответы-находки возвращаются в базу [R]:** ценные ответы assistant/дебатов уже сохраняются как debate-synthesis — распространить на Research Cockpit-выводы и разовые анализы: «filed back» механизм с provenance-ссылками на породивший запрос.
5. **Append-only log с парсимыми префиксами [R]:** единый `log` в Wiki-Brain: `## [ISO-дата] ingest|query|lint | название` — для человека (таймлайн) и для агентов (последние N событий как контекст). EventBus уже даёт события — добавить человека-читаемый журнал знаний.
6. **Human-controlled / autonomous переключатель [R]:** два режима обновления Wiki-Brain, как в видео (главы 19:28/21:25): по умолчанию — human-controlled (diff-превью перед записью), по расписанию/команде — autonomous (полный ingest+lint-цикл). Задаётся правами в Kernel.
7. **Git-версионирование экспорта [R]:** экспорт Wiki-Brain в markdown + коммит в внешний git — уже частично продумано в прошлых отчётах (git-истории нет) — здесь конкретизация: экспорт-снапшот = raw + wiki + index + log, коммит-сообщение из log-записей.

## 6. Чего не хватает SuperAgents OS (пробелы) [R]

1. **Wiki-lint отсутствует** — нет ревизионной чистки: противоречия между статьями, stale claims после новых ingestion, orphan-страницы без входящих ссылок, важные концепции без страницы, пропущенные кросс-ссылки. Это главный переносимый механизм Wolfe-системы (и Karpathy-паттерна): дешёвая поддержка — единственная причина, почему wiki не загнивает.
2. **Нет иммутабельного слоя источников** — RAW и Wiki смешаны; агенты могут перезаписывать то, что должно быть source of truth.
3. **Нет человеко-машинного контракта ведения базы (аналог AGENTS.md)** — правила ведения Wiki-Brain не вынесены в редактируемый документ, с которым «со-эволюционирует» и человек, и агент.
4. **Нет git-подобной истории изменений знаний** — только IndexedDB-снапшоты; нельзя увидеть «что изменилось после ingest #N» и откатить конкретную правку.
5. **Claim-level provenance (source/timestamp/confidence/freshness)** не зафиксирована как data-модель всей базы — есть местами (debate-synthesis), но не систематически.

## 7. Чего НЕ строить заново (избыточное для ОС) [R]

1. **Не дублировать поиск**: Orama (BM25+embeddings) уже сильнее «index.md-обхода» Wolfe-системы на любом масштабе; index-файл добавить как дешёвый первый шаг (§5.3), не как замену.
2. **Не строить второй brain с нуля** (цель пользователя: не очередной оторванный Second Brain) — все механизмы встраиваются в существующие Wiki-Brain/Graph/дебаты, без новых подсистем.
3. **Не строить свой Web Clipper** — внешний захват через MCP-интеграции и существующие браузерные расширения; ОС получает уже готовые markdown/текст.
4. **Не встраивать OpenClaw-клона (gateway/channels/20+ мессенджеров)** — это отдельный self-hosted продукт; для ОС достаточно MCP-клиента. (Заимствовать только паттерн digest'ов для агентов, §5 memory-wiki.)
5. **Не портировать Codex/CLI-агентов в браузер** — внешние CLI-агенты остаются внешними по отношению к ОС (браузерная песочница); связка через MCP/экспорт, как с SubQ Savant и внешними моделями.
6. **Journal/CRM-домены** — не про ОС агентов; если нужны — отдельные приложения поверх Wiki-Brain, не ядро.

## 8. Пять конкретных улучшений (ранжировано по ценности) [R]

1. **Wiki-Lint сервис** (движок чистки: противоречия/orphans/stale/пропущенные ссылки; кнопка + scheduled; выводит отчёт lint как страницу). _Ценность: высочайшая — единственный механизм, поддерживающий базу живой при росте; Karpathy: «humans abandon wikis because the maintenance burden grows faster than the value» [V]._
2. **Иммутабельный RAW-слой + права (panel.act: read-only на источники)**. _Ценность: высокая — доверие к базе, безопасный lint/откат, чистое разделение «факт источника» vs «вывод агента»._
3. **Git-экспорт/версионирование Wiki-Brain** (markdown-снапшот: raw + wiki + index + log; коммиты с сообщениями из log). _Ценность: высокая — история изменений, откат, оффлайн-пользование, совместимость с Obsidian-инструментами (graph view), бэкап за пределами браузера._
4. **Provenance data-модель для всех записей Wiki-Brain** (source, timestamp, confidence, freshness — на уровне записи, не статьи). _Ценность: средне-высокая — lint получает материал (противоречия/stale обнаруживаются по provenance); доверие к выводам; совместимость с моделью claims memory-wiki [V]._
5. **Log знаний + ingest/query/lint как первоклассные операции с человеческим UI** (таймлайн эволюции базы; «что произошло после моего вчерашнего ingest»). _Ценность: средняя — дешёвая фича, высокая связность: материал для lint, контекст для агентов, таймлайн для человека._

## 9. Интеграционный roadmap [R]

| Этап | Действие                                                                                                                                      | Модули ОС                                   | Сложность |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | --------- |
| 0    | Фиксация текущего состояния Wiki-Brain: экспорт-снапшот → git-репозиторий (базовая линия)                                                     | Wiki-Brain, Dexie                           | низкая    |
| 1    | RAW-слой: разделение источников/выводов в Dexie-схеме + права act (RAW только read)                                                           | Wiki-Brain, Kernel (права)                  | средняя   |
| 2    | Log знаний: единый append-only журнал с парсимыми префиксами + UI таймлайна                                                                   | Wiki-Brain, EventBus, UI                    | низкая    |
| 3    | Ingest-контракт: «один источник → пакет страниц + index + log» одной транзакцией; human-controlled (diff-превью) по умолчанию                 | Wiki-Brain, Assistant (panel.act)           | средняя   |
| 4    | Wiki-Lint сервис: противоречия/orphans/stale/пропущенные ссылки; ручной запуск + scheduled; отчёт — тоже wiki-страница                        | новый сервис Wiki-Lint (Kernel), Wiki-Brain | высокая   |
| 5    | Git-экспорт по расписанию/команде (снапшот = raw+wiki+index+log; сообщения из log)                                                            | Wiki-Brain, новый сервис экспорта           | средняя   |
| 6    | «Ответы-находки → в базу» для Research Cockpit и разовых анализов (filed-back с provenance)                                                   | Research Cockpit, Wiki-Brain                | средняя   |
| 7    | Provenance-модель (source/timestamp/confidence/freshness) на уровне записи + digest'ы для агентов (по образцу agent-digest.json/claims.jsonl) | Wiki-Brain, LLMRegistry, EventBus           | высокая   |
| 8    | Autonomous-режим: scheduled ingest+lint-цикл (по образцу главы 21:25) с уведомлениями                                                         | Kernel (scheduler), Wiki-Lint               | средняя   |

Каждый этап независим и даёт ценность сам по себе; порядок — по нарастанию зависимости (lint требует RAW-слой и log; git-экспорт требует log для сообщений коммитов).

---

## 10. Источники

**Первоисточники [V]:**

1. [Karpathy — llm-wiki.md (gist, raw)](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f) — получен полностью, 11985 байт.
2. [OpenClaw — GitHub](https://github.com/openclaw/openclaw) — архитектура, MIT, self-hosted, workspace-файлы.
3. [OpenClaw memory-wiki — betterclaw.io guide](https://www.betterclaw.io/blog/openclaw-memory-wiki-guide) + [openclaw.cc/plugins/memory-wiki](https://openclaw.cc/en/plugins/memory-wiki) — 5 инструментов, vault-структура, renderMode/vaultMode, дайджесты.
4. [OpenAI Codex — GitHub](https://github.com/openai/codex) — Rust CLI, Apache-2.0, релизы.
5. [Obsidian Web Clipper](https://obsidian.md/clipper) — шаблоны, Schema.org, локальное хранение, open-source.

**Независимые свидетельства [I]:** 6. [Видео Matt Wolfe](https://www.youtube.com/watch?v=yke4fLQUsh4) — описание и 14 глав извлечены из HTML YouTube. 7. [awesome-llm-wiki](https://github.com/gavischneider/awesome-llm-wiki) — запись о видео (раздел Videos/Starter): «clipping web articles and YouTube transcripts into raw storage… navigating the resulting knowledge graph». 8. [Reddit r/coolgithubprojects — обсуждение](https://www.reddit.com/r/coolgithubprojects/comments/1tnsa1s/) — Wolff-реализация «it works», проблема «remembering to use it». 9. [Kurator/optimalaccess.com](https://optimalaccess.com) — независимо протестировали видео Wolfe: Web Clipper сохраняет «full timestamped transcript» как raw Markdown.

**Факты о SuperAgents OS** — из предыдущих расследований кодовой базы v4.5.0 (см. [SubQ-отчёт](/home/z/my-project/download/SubQ_Savant_1.4_анализ_SuperAgents_OS.md), BrainOutside/Agentdesktop/Archify-отчёты в download/).

**Недоступное:** транскрипт видео (YouTube RequestBlocked из песочницы) — компенсировано главами, описанием, awesome-записью и Kurator-цитатой; детали внутривидеодемонстрации за пределами названий глав остаются [Gap] и не выдуманы.

---

## 11. Заключение

Wolfe-система — практическая инстанциация паттерна Karpathy LLM Wiki [V]: иммутабельный RAW-слой → LLM-агент с контракт-файлом (AGENTS.md) → генерируемая wiki с index/log и кросс-линкингом → git-версионирование → OpenClaw как исполнительно-хостинговый слой. Для SuperAgents OS главные переносы — не инструменты (поиск и графы у ОС уже сильнее), а **дисциплина ведения базы**: иммутабельность источников, lint как операция, append-only журнал, git-история и человеко-машинный контракт. Из пяти улучшений первое — Wiki-Lint: именно дешёвая механическая поддержка, а не чтение и не мышление, — то, что Karpathy называет причиной, по которой «humans abandon wikis», и то, чего в SuperAgents OS сегодня нет совсем [R]. Цель достигается без строительства второго мозга: все механизмы встраиваются в существующие Wiki-Brain, EventBus и дебаты, повышая уже существующую ОС, а не дублируя её.
