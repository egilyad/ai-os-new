<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# KOMPL — Feature Matrix: Kompl vs существующий Wiki-Brain SuperAgents OS

> Раздел: **Исследования и технологии** · Статус: documented · Теги: исследования, kompl, knowledge-graph, superagents-os

Источники: `docs/research/sources/KOMPL_FEATURE_MATRIX.md`

# KOMPL — Feature Matrix: Kompl vs существующий Wiki-Brain SuperAgents OS

**Сравнение фактических реализаций** (клон Kompl main@0b7ee84 от 2026-12-02, v0.4.0; клон ai-os-new v4.5.0, коммит 1e96f3d от 2025-11-25... примечание: актуальный HEAD на момент исследования). Маркировка: **[V]** — проверено в коде обеих систем; **[V-K]** — проверено только в Kompl; **[V-S]** — проверено только в SuperAgents OS; **[U]** — не проверено/не применимо.

Колонка «Возможность интеграции» оценивает переносимость в SuperAgents OS без нарушения её архитектуры (Kernel→Services→Panels, EventBus, DI lazy, Dexie/IndexedDB, local-first, без тяжёлой инфраструктуры).

## 1. Главная матрица

| Возможность | Kompl | Существующий Wiki-Brain | Преимущество | Возможность интеграции |
|---|---|---|---|---|
| **Markdown-менеджмент знаний** | Страницы .md.gz в SQLite-каталоге + YAML frontmatter, wikilinks `...`, TOC, экранирование HTML **[V-K]** | TWikiPage: rawMarkdown + frontmatter (slug/type/sources/aliases/tags/language/reviewState/graphIn/Out/projectId/ownerAgentId), Dexie-таблица pages **[V-S]** | Паритет по хранению; Wiki-Brain богаче метаданными (проекты, агенты, язык, review-стейт), Kompl — по файловой физике (gzip, outbox) | Не дублировать; перенести только outbox-надёжность записи (Phase 2 roadmap) |
| **Дедупликация источников** | `content_hash` (sha256) на sources; urlKey-канонизация URL; повторная компиляция того же хэша исключена **[V-K]** | `ingest` проверяет `store.getSourceBySha256(source.sha256)` до создания страниц **[V-S]** | Паритет | Уже есть — не трогать |
| **BM25-поиск** | SQLite FTS5 (`pages_fts`), `fts-query.ts` строит AND/OR/pairs-запросы **[V-K]** | Bm25Service (rag/bm25-service) + собственный токенизатор с en+ru stop-words **[V-S]** | Kompl: зрелый FTS5-синтаксис; Wiki-Brain: двуязычие | Низкая ценность переноса; FTS5 нет в браузерном IndexedDB |
| **Векторный поиск (embeddings)** | all-MiniLM-L6-v2 (локально, офлайн, в Docker-образе), Chroma cosine, 256-wordpiece чанки **[V-K]** | EmbeddingsService + TWikiEmbedding в Dexie, IEmbeddingPort (провайдерный абстракт) **[V-S]** | Kompl: детерминированная локальность; Wiki-Brain: свобода провайдера | Уже есть — не трогать |
| **Гибридный поиск** | **RRF-фьюжн** (k=60): FTS5-кандидаты (пул 100) + векторы (пул 300 при фильтрах), floor косинуса 0.30 (замерён на реальной вики: шум «zzqxplorbnk» = 0.10–0.28, реальные топики ≥0.31), относительный порог 0.6 от лучшего, вес частичного ключевого совпадения 0.5, деградация на «keyword-only» при таймауте векторов 1.5 с **[V-K]** | WikiSearchAdapter: BM25 + cosine вручную (косинус-функция в файле), без RRF-констант и порогов шумоподавления **[V-S]** | **Kompl**: инженеризованная фьюжн-формула с измеренными порогами | **Высокая, Low-усилия**: `hybrid-search.ts` — чистый TS без зависимостей; переносить формулу поверх Bm25Service+EmbeddingsService (Phase 1) |
| **Зннний граф** | Рёбра = `relationship_mentions` (типизированные, wiki-wide, с quote/quote_verified) + `page_links` (UNIQUE-тройка) + недостающие страницы (missing-pages: упомянута — но нет страницы) **[V-K]** | TWikiLink (wikilink/mention/citation) на страницах + TWikiKnowledgeRelation юнит-уровня (7 типов: extends, evidence_for, evidence_against, responds_to, duplicates, cites, assigned_to, produces) **[V-S]** | **Kompl**: рёбра с цитатами-доказательствами и ранжирование «достоин страницы»; **Wiki-Brain**: семантика юнит-уровня глубже | Граф-модель Kompl переносима в Wiki-Graph (см. KNOWLEDGE_GRAPH_ANALYSIS); цитаты на рёбрах — Phase 2-3 |
| **Автоизвлечение знаний** | Спланированный конвейер: локальный NLP → 1 LLM-вызов (entities/concepts/claims/relations/contradictions/summary) → досье → драфты **[V-K]** | Ingest: source → страницы через LLM-пайплайн сервисов OS (LLMRegistry), KnowledgeUnit-сервис **[V-S]** | Kompl: конвейер с NLP-приправой промпта (дешевле и точнее); Wiki-Brain: интегрирован в DI/EventBus | Идея «NLP-досье в промпт» переносима в Research Engine OS без Python (Phase 3) |
| **Автообновление знаний (self-update)** | **Ядро продукта**: новый источник → TF-IDF ранжирование затронутых страниц → triage-подтверждение → LLM **переписывает** существующие страницы, вплетая вклад с цитатами; «compile at save time, not question time» **[V-K]** | Нет аналога: страницы создаются, но не переписываются при новых знаниях; wiki-edit — ручная правка **[V-S]** | **Kompl, решительно** — это и есть «autonomous knowledge maintenance» | **Архитектурная идея №1** для Wiki-Brain (Phase 2-3 roadmap): triage-выбор + rewrite-шаг поверх существующих KnowledgeUnit/Page-сервисов |
| **MCP-интеграция** | Полноценный сервер 2.0.0: 8 инструментов, zod-схемы, инструкции агенту, гейты add_source **[V-K]** | WikiBrainMcpServer in-process: 4 инструмента (search/read_page/graph_query/add_knowledge_unit) через registerLocalServer **[V-S]** | Kompl: богаче контракт; Wiki-Brain: нативная интеграция в ядро | Идеи контракта (инструкции, лимиты) — Phase 1-2; НЕ тащить stdio-сервер |
| **Совместная работа агентов** | Один внешний агент-клиент (Claude/Codex/Cursor/...); лимиты общие на инстанс; конкурентных записей из нескольких агентов нет (один compile-сеанс одновременно; `getRunningCompileSession`-гейт) **[V-K]** | Мультиагентная по дизайну: ownerAgentId на страницах, EventBus, permission-класс tool:mcp, HITL-гейты OS **[V-S]** | **Wiki-Brain/SuperAgents OS** | Kompl как внешний сервис НЕ подходит для мультиагентного ядра; идеи provenance — да |
| **Провенанс** | `[n]`-цитаты → нумерованные источники с адресом и датой; provenance-таблица (источник→страница, contribution_type); quote_verified на рёбрах; план-prompt знает used_source_ids — коммит кредитует только реально посланные в промпт источники **[V-K]** | frontmatter.sources[] (sourceId+sha256+ranges), KnowledgeUnit.evidence[] **[V-S]** | **Kompl**: прослеживаемость до предложения и даже до «что реально было в промпте» | Усилить Wiki-Brain: ranges→цитаты-предложения, contribution_type (Phase 2) |
| **Разрешение конфликтов** | `disagreements` (found_by: page_text/triage/claim_check/wiki_check; kind: disputed/changed/contradiction/scope/opinion; status possible→confirmed/dismissed; **owner_verdict** — только человек) + `claim_verdicts` (судится один раз навсегда, pair_key-дедуп) + даты источников отделяют outdated от disputed **[V-K]** | WikiContradictionDetector: rule-based (маркеры отрицания en+ru, ≥2 общих терма, confidence 0.55–0.85), находки не персистятся отдельной сущностью **[V-S]** | **Kompl, решающе**: LLM-суд + персистентные вердикты + человек-арбитр | **Алгоритм №2 для переноса** (Phase 2): таблица вердиктов поверх Dexie + judge-промпт через AdapterFactory |
| **Обход графа (traversal)** | getRelationsAmong (relations между набором страниц), graph-path (маршруты), graph-betweenness (мосты), graph-bridges, кластеры + bridge-страницы в wiki_status **[V-K]** | wiki-graph.service: similarity/communities (Louvain в wiki-louvain.ts), query-сервис **[V-S]** | Паритет по алгоритмам; Kompl практичнее в «мостики между кластерами» для UX | Заимствовать междуness/bridges для Topic Graph (Phase 3, Low) |
| **Персистентность** | SQLite (server-side, single-writer WAL) + файлы .md.gz + Chroma + бэкапы .kompl.zip (без LLM при восстановлении) **[V-K]** | Dexie/IndexedDB (браузер, 131 таблица main + WikiBrainDB отдельно v3) + vault-sync; sql.js доступен по стеку OS **[V-S]** | Разные миры: Kompl — сервер, OS — браузер. WikiBrainDB держит изоляцию версий от main-схемы — правильно | Ничего не переносить из SQL; паттерн outbox — да |
| **Расширяемость** | Жёстко смонтированный стек (Next.js роуты, FastAPI-роутеры); модель-реестр с зеркалом TS/Python; коннекторы перечислены в коде **[V-K]** | DI-контейнер, контракты/интерфейсы, registerFactory, AdapterFactory 29+ провайдеров — расширение первого класса **[V-S]** | **Wiki-Brain/SuperAgents OS** | Переносить алгоритмы как чистые функции в OS-сервисы |
| **Версионирование и история** | previous_content_path (N-1 версия), restore-previous, diff по секциям (page-history: sections_added/removed/changed), draft_rules-маркер («по каким правилам писалась страница» → предложение обновления при смене правил), repair-история **[V-K]** | log-таблица (op/ts), reviewState; версий текста нет **[V-S]** | **Kompl** | Phase 3: previousVersion в WikiBrainDB + sections-diff |
| **Качество/поддержание (quality)** | Wiki health: lint-pass, page-upgrade (переписать по новым правилам), Repair wiki (план+стоимость+бэкап, шаги сохраняются, возобновляемо), zombie-cleanup, decay отсутствует **[V-K]** | wiki-lint (dead-wikilink, orphan, missing-frontmatter, circular-link, duplicate-entity, stale-source, missing-evidence-citation, low-cohesion-cluster) + **wiki-decay** (важность×exp(-λ·возраст)) **[V-S]** | Взаимодополняющие: у Kompl — саморемонт и миграция правил, у OS — гигиена и забывание | Слить: repair-подход Kompl + decay OS (Phase 3) |
| **Безопасность/права** | Single-user, host-allowlist, CSRF-защита, SSRF-blocklist, анти-инъекция `<wiki-data>`, агентные лимиты (5/call, 20/day, $-cap) **[V-K]** | KeyVault (fail-closed), permission-класс tool:mcp, HITL-гейты «writes ask the human first», RBAC-роли OS **[V-S]** | Каждый в своей весовой; для OS ценны именно cost-cap и per-day агенты | Phase 1-2: константы лимитов + гейты в существующий permission-слой |
| **Стоимость LLM** | Централизованная экономика: RPM-лимитеры, token-caps, DAILY_USD_CAP, оценка repair до запуска, retry-потолки **[V-K]** | Cost-manager декоратор AdapterFactory **[V-S]** | Kompl гранулярнее на уровне «шага пайплайна» | Дополнить cost-manager гейтами шагов (Low) |
| **Языковая база** | Англо-центричный NLP (spaCy, эвристики имён); UI-строки английские **[V-K]** | Stop-words en+ru в поиске и детекторе, language: en/ru/mixed во frontmatter **[V-S]** | **Wiki-Brain** для двуязычия | Учитывать при переносе резолвера (Phase 3: русские морф-правила) |

## 2. Сводные вердикты

### 2.1. Verified capabilities (полный список проверенного функционала Kompl)

Все ниже — прочитано в исходниках, не из README:
ingest 6 коннекторов; конвертация 10+ форматов; fetch с Firecrawl-fallback и YouTube-transcript; staged-ингест с идемпотентными retry; spaCy/YAKE/RAKE/KeyBERT/TextRank + TF-IDF-роутер; LLM-extract (6 типов артефактов); 3-слойный каскад entity resolution (aliases → rules → embeddings → LLM с бюджетом пар); triage-выбор затронутых страниц (TF-IDF + claims-evidence); детерминированное планирование страниц (entity/concept/comparison/overview/source-summary); wiki-wide mention-индексы (compounding); LLM-драфт с бюджетом источников и отчётом cut_sources; label-merge категорий; трёхфазный outbox-коммит; boot-reconciler; claim-check с pair_key-дедупликацией судов и датами; disagreements с owner_verdict; FTS5; RRF-гибридный поиск с измеренными порогами; локальные офлайн-эмбеддинги; typed relations с quote_verified; missing-pages (гэпы); граф-кластеры + bridge-страницы; recent_changes с diff секций; previous-version + restore; page-upgrade по draft_rules; Repair wiki (план/оценка/резюм); zipped-бэкапы без ключей; restore без LLM; 8 MCP-инструментов с инструкциями и гейтами; агентные лимиты и $-caps; CSRF+rebinding-защита; SSRF-blocklist; экранирование HTML; a11y-тесты контраста; 30-стадийный integration-гейт.

### 2.2. Missing capabilities (чего в Kompl НЕТ — важно для решения)

- Мультипользовательность/права (осознанно single-tenant).
- Понятие «проект», «агент-владелец», «тема» как first-class сущности — вся вики одна плоская.
- Забывание/decay важности.
- Двуязычный NLP-конвейер (русский корпус пойдёт через LLM, но эвристики резолвера молчат).
- Разделение длинных источников на части (обрезка ~50K/200K).
- Мобильный/адаптивный UI.
- Внутренний чат (осознанно: «Kompl has no built-in chat» — вопросы задаёт внешний агент).
- Конкурентные мультиагентные записи (один compile-сеанс).

### 2.3. Integration opportunities (приоритизировано; детально — в [KOMPL — Integration Roadmap для SuperAgents OS](./research-kompl-integration-roadmap.md))

| Приоритет | Что | Усилия | Новая способность для SuperAgents OS |
|---|---|---|---|
| 1 | RRF-гибридный поиск (формула hybrid-search.ts) | Low (1–2 дня) | Качество retrieval агентов сегодня |
| 2 | Claim-verdicts + суд противоречий по датам | Medium (~1 нед.) | Персистентные машинные вердикты споров |
| 3 | Каскад entity resolution (rules→embeddings→LLM) | Medium-High (~2 нед.) | Слияние дублей сущностей — гигиена унифицированного графа |
| 4 | Агентные лимиты (per-call/day, $-cap, гейт off-default) | Low (1–2 дня) | Контролируемая автономия агентов |
| 5 | Outbox+reconciler-надёжность записи страниц | Medium (3–4 дня) | Crash-safe персистентность Wiki-Brain |
| 6 | Triage+rewrite (self-update) | High (2–3 нед.) | Автономное поддержание знаний — стратегическая цель |
| 7 | previous-version + diff секций + draft_rules | Medium | Наблюдаемость эволюции знаний |
| 8 | Missing-pages (гэп-детектор) | Low (2 дня) | «Что стоит дополнительно исследовать» |

### 2.4. Что НЕ переносим (дублирование или конфликт)

F5/BM25-токенизатор, Dexie-схемы, MCP read-инструменты (у OS свои), LLM-провайдеры, n8n-оркестрация, UI, бэкап-механика (у OS своя), FTS5 (нет в браузере), Next.js-роутинг.

## 3. Прямой ответ на вопрос «лучше ли Kompl нашей системы?»

**Kompl не лучше и не хуже SuperAgents OS Wiki-Brain — они ортогональны.** Kompl — лучшая в своём классе реализация **конвейера компиляции знаний из внешних источников в связанную доказательную вики**; Wiki-Brain — интегрированная **мультиагентная память ядра ОС** с проектами, правами и двуязычием. Ни один из них не заменяет другой. Максимальная ценность — перенести в Wiki-Brain 5–8 инженерных механизмов Kompl (п. 2.3), сохранив архитектуру SuperAgents OS полностью.

---

## Связанные материалы

- [KOMPL: серия анализа базы знаний](./research-hub-kompl.md)
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md)

[← Все материалы](./README.md)
