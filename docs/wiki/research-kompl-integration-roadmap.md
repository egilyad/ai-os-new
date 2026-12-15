<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# KOMPL — Integration Roadmap для SuperAgents OS

> Раздел: **Планы и спецификации исследований** · Статус: documented · Теги: исследования, kompl, knowledge-graph, superagents-os, roadmap, integration

Источники: `docs/research/sources/KOMPL_INTEGRATION_ROADMAP.md`

# KOMPL — Integration Roadmap для SuperAgents OS

**Принятые ограничения ТЗ:** не переписывать существующую архитектуру (Kernel→Services→Panels, EventBus, DI lazy-registerFactory, Dexie/IndexedDB); не вводить PostgreSQL/Redis/NestJS и прочую тяжёлую инфраструктуру; local-first; приоритет — повторное использование; не создавать конкурирующую вторую базу знаний. Всё ниже — плоскости улучшения Wiki-Brain/графов внутри SuperAgents OS.

---

## 1. Три интеграционных сценария

### Option A — Selective adoption (перенос алгоритмов/паттернов)

Переносим конкретные механизмы Kompl как чистые TS-модули в `src/kernel/services/wiki-brain/` (+ Phase-регистрация в DI, события в EventBus), поверх существующих контрактов.

- **Техническая сложность:** низкая–средняя (см. таблицу фаз). Алгоритмы Kompl — чистые функции без зависимостей (проверено: `hybrid-search.ts` не импортирует БД, `resolve-ranking.ts` — константы+функции, claim-verdicts — схема+промпт).
- **Выгоды:** точечное закрытие пробелов Wiki-Brain без нового рантайма; всё под контролем прав/лимитов SuperAgents OS.
- **Риски:** расхождение с апстримом Kompl при эволюции его алгоритмов (у нас — копия, не зависимость); англоцентричность эвристик (лечится в Phase 3).
- **Зависимости:** ни новых (zod уже есть; LLM-шаги идут через AdapterFactory; embeddings уже есть).
- **Производительность:** всё локально, в браузере; RRF-фьюжн — микросекунды; LLM-шаги — единицы вызовов на compile с жёсткими бюджетами.
- **Совместимость:** идеальная — это и есть стиль SuperAgents OS.
- **Бремя поддержки:** наше; но код мал и самодокументирован.
- **Оценка усилий:** см. фазы; суммарно 5–7 недель на всё, 2 дня на первую выгоду.

### Option B — External subsystem (Kompl как внешний сервис через MCP)

Kompl-стек (Docker: Next.js+nlp+n8n) запускается рядом с SuperAgents OS; WikiBrainMcpService SuperAgents OS подключает его как внешний MCP/REST-источник.

- **Техническая сложность:** средняя на стыке (у SuperAgents OS уже есть MCPService с registerLocalServer и паттерн внешних серверов с URL — но Kompl — это stdio-процесс + Docker, нужны сайдкар-механики как у `server/browser-sidecar.mjs`), высокая — операционно (Docker на машине пользователя, 5 ГБ диск, ключи DeepSeek/Gemini/Firecrawl).
- **Выгоды:** мгновенно получаем полный compile-конвейер Kompl без портирования; изоляция ошибок.
- **Риски:** (1) **конкурирующая вторая база знаний** — прямое нарушение ограничения ТЗ; (2) однопользовательский Kompl без auth — только изолированный loopback-контур; (3) рассинхронизация моделей данных (страницы Kompl не знают projectId/ownerAgentId SuperAgents OS); (4) n8n-SUL-лицензия на хостинг; (5) двойные LLM-затраты (compile Kompl + ответы OS); (6) браузерная OS не может управлять Docker без сайдкара.
- **Зависимости:** Docker, API-ключи, stdio-мост — тяжёлые для local-first.
- **Производительность:** отдельный процесс, собственный SQLite — хорошая, но сетевой хоп на каждый запрос.
- **Совместимость:** событийная — слабая (события жизни Kompl не в EventBus OS; только опрос через wiki_status/recent_changes).
- **Бремя поддержки:** двойное (наш апгрейд OS + kompl update + миграции схемы Kompl v31+).
- **Оценка усилий:** 1–2 недели на мост + постоянная операционная нагрузка.

**Вердикт по Option B:** ❌ для production-архитектуры. ✅ только как **лабораторный стенд** (опционально, ~2–3 дня): поднять Kompl на dev-машине, прогнать одинаковый корпус через Kompl-compile и через Wiki-Brain, сравнить качество страниц/связей/противоречий — данные помогут калибровать наши judge/triage-промпты в Phase 2–3. В продуктовую сборку SuperAgents OS не входит.

### Option C — Architectural inspiration (эталон, без импорта кода)

Wiki-Brain развивается по образцу Kompl: compile-конвейер как сервис OS, страницы переписываются при новых знаниях, рёбра с цитатами, вердикты споров, repair-цикл.

- **Сложность:** средняя–высокая распределена по фазам (см. §2); никакой разовой переписалки.
- **Выгоды:** стратегическая — Wiki-Brain становится **самоподдерживаемой** системой знаний (цель ТЗ №6: autonomous knowledge maintenance); формально — те же результаты, что Option A, плюс целостная концепция.
- **Риски:** сложность rewrite-логики (конфликты «страницу переписали, пока драфт ждал» — Kompl решает page-rewrite-токенами, берём готовое решение); LLM-затраты на rewrite (лечится бюджетами/gейтами из Phase 1).
- **Совместимость/зависимости:** нет новых.
- **Усилия:** Phase 2–3 из §2 суммарно ~4–5 недель.

**Вердикт: рекомендованная стратегия — C как рамка + A как тактика** (A ⊂ C: фазы §2 — это и есть «вдохновение, воплощённое переносимыми алгоритмами»). Option B — только опциональный лабораторный стенд до/во время Phase 2.

## 2. Пофазный план (Option A+C)

Каждая фаза: функциональность → модули SuperAgents OS → исходники Kompl → интерфейсы → миграции → тесты → риски → сложность.

### Phase 1 — Retrieval и агентная экономика (Low; 3–4 дня суммарно)

**1.1 RRF-гибридный поиск**
- **Функциональность:** гибрид BM25+embeddings через Reciprocal Rank Fusion с шумоподавлением; деградация при медленных эмбеддингах.
- **Модули OS:** `services/wiki-brain/wiki-search-adapter.ts` (расширить); `services/rag/bm25-service.ts` (как есть); EmbeddingsService (как есть).
- **Исходники Kompl:** `app/src/lib/hybrid-search.ts` (RRF_K=60, CANDIDATE_POOL=100, FILTERED_VECTOR_POOL=300, VECTOR_TIMEOUT_MS=1500, MIN_QUERY_SIMILARITY=0.3, RELATIVE_SIMILARITY=0.6, LOOSE_KEYWORD_WEIGHT=0.5); `fts-query.ts` (topicTerms для research-упаковки).
- **Интерфейсы:** внутренний `hybridSearch(query, {limit, pageType?, category?}): SearchHit[]` в IWikiSearchAdapter.
- **Миграции:** нет.
- **Тесты:** юнит на порогах (шум-запрос не попадает; реальный топик попадает); сравнение до/после по корпусу OS.
- **Риски:** пороги Kompl замерены на его корпусе — прогнать калибровку на корпусе Wiki-Brain (само значение 0.3 может сдвинуться).
- **Сложность:** Low (1–2 дня).

**1.2 Агентные лимиты и контракт WikiBrainMcpServer**
- **Функциональность:** (а) константы лимитов для любых write-инструментов вики (per-call/day, off-by-default switch в настройках KV); (б) SERVER_INSTRUCTIONS для `wiki.*`-инструментов («называй страницы, сохраняй цитаты, не заполняй гэпы общими знаниями»); (в) fence-обёртка `<wiki-data>` данных, отдаваемых агентам.
- **Модули OS:** `services/wiki-brain/wiki-brain-mcp-server.ts`; permission-слой `tool:mcp`; KV-настройки.
- **Исходники Kompl:** `mcp-server/src/server.ts` (SERVER_INSTRUCTIONS), `fence.ts`, `app/src/lib/agent-sources-limits.ts` (5/call, 20/day), `agent-sources.ts` (гейты: enabled-флаг, running-гейт, лимиты).
- **Миграции:** нет (KV-настройка).
- **Тесты:** гейты (off → 403-подобный отказ; superday-lim).
- **Риски:** минимальны.
- **Сложность:** Low (1–2 дня).

### Phase 2 — Вердикты противоречий + провенанс рёбер (Medium; ~1.5–2 недели)

**2.1 Claim-verdicts**
- **Функциональность:** пары юнитов-claims из разных источников/страниц судятся один раз; вердикты `disputed/outdated/scope/opinion/none` персистятся; disputed/outdated поднимаются в человеко-гейт (status: possible→confirmed/dismissed; owner_verdict — только HITL). Даты источников дают `newer`.
- **Модули OS:** новая Dexie-таблица в WikiBrainDB v4: `claimVerdicts: 'pairKey, verdict, judgedAt'`; сервис `wiki-claim-verdicts.service.ts` в services/wiki-brain/; judge-промпт через LLMRegistry/AdapterFactory; события EventBus `wiki:claim:judged`, `wiki:claim:finding`.
- **Существующие модули:** WikiContradictionDetector остаётся как дешёвый pre-filter (кандидаты для суда); Debate-подсистема — арбитр для затяжных споров (не заменяется).
- **Исходники Kompl:** `app/src/lib/claim-check/{candidates,judge,verdicts,record-finding,run}.ts` (pair_key = hash(source+claim × 2), MAX_EXAMPLES, FINDING_KIND-мэппинг), `claim-check/judge.ts` промпт, `source-dates.ts` (7 каналов дат).
- **Интерфейсы:** `IWikiClaimVerdictService { judge(pairs), getVerdicts(pageId), pendingConfirmations() }`; в MCP-сервере вики — чтение споров.
- **Миграции:** WikiBrainDB version(4) + stores claimVerdicts (additive, бэкап-совместимо).
- **Тесты:** дедуп судов (одна пара — один вердикт); outdated vs disputed по датам; лимит бюджета судов.
- **Риски:** LLM-стоимость судов → бюджет пар/за прогон +只用 для юнитов с confidence детектора ≥0.55; русскоязычные claims — промпт двуязычный (у OS уже есть ru-паттерны).
- **Сложность:** Medium.

**2.2 Цитаты на рёбрах (evidence-carrying edges)**
- **Функциональность:** KnowledgeRelation получает `quote?` и `quoteVerified`; новые рёбра, создаваемые Research-пайплайном/агентами, обязаны нести цитату-предложение; quoteVerified=true только если предложение найдено в хранимом тексте источника (локальная проверка, без LLM).
- **Модули OS:** `contracts/wiki-brain/types.ts` (расширение WikiKnowledgeRelationSchema — additive optional), `services/wiki-brain/wiki-triplet.service.ts` (генерация), новый чистый `quote-check.ts` (порог нормализованного совпадения).
- **Исходники Kompl:** `migrate.py::_ensure_relation_quotes` (семантика полей), `nlp-service/services/quote_check.py`, `relation-rows.ts` (RELATION_DESCRIPTION_MAX_CHARS=300, RELATION_QUOTE_MAX_CHARS=500, симметрия/canonical порядок пар).
- **Миграции:** optional-поля — Dexie переживает без миграции (null у старых рёбер); lint-правило «edge без цитаты» — предупреждение, не ошибка.
- **Тесты:** верификация цитат (найдено/не найдено); симметричная дедупликация A-vs-B/B-vs-A.
- **Риски:** конвейеры-генераторы рёбер нужно допилить на выдачу quote — трасса через Research Engine (33 адаптера уже хранят тексты — там цитаты доступны).
- **Сложность:** Medium.

### Phase 3 — Self-update: resolution + triage-rewrite (High; ~3–4 недели)

**3.1 Каскад entity resolution**
- **Функциональность:** перед записью новой сущности/страницы — каскад: stored aliases → правила имён (скелет, плюрализм, аббревиатуры, инициалы, версии с name-guard) → embeddings ближайших → LLM-дисамбигуация capped-бюджета. Продукт — merge-кандидаты и алиасы, а не автослияние: слияние — HITL-подтверждаемое (степень автонастраивается).
- **Модули OS:** `services/wiki-brain/wiki-entity-resolution.service.ts` (+ `name-guard.ts`, `resolve-ranking.ts` — прямые порты); aliases-таблица WikiBrainDB v5; события `wiki:entity:merge-proposed`.
- **Исходники Kompl:** `nlp-service/routers/resolution.py` (Layer-1 правила; _UnionFind с anti-chain guard), `resolution_rules.py`, `resolution_spelling.py`, `resolve-ranking.ts` (MAX_DISAMBIGUATE_PAIRS=600, per-source 10, MIN 120), `name-guard.ts`, `alias-shapes.ts`.
- **Портирование:** Python → TypeScript: правила имён — прямые функции (~400 строк); rapidfuzz → собственный Levenshtein/Jaro-Winkler (в OS уже есть алгоритмы в research-algorithms) или js-libs; spaCy-NER не переносим — кандидаты уже есть в KnowledgeUnit-ах и entity-страницах.
- **Миграции:** aliases-таблица additive.
- **Тесты:** паритетные фикс-кейсы Kompl (`acronym_pair_cases.json`, тест-наборы resolution) — перенести и прогнать.
- **Риски:** англоцентричные правила — добавить русские (морф-окончания, «аббревиатуры ГОСТ»), иначе слой правил молчит на ru; поведение Union-Find требует внимательного портирования anti-chain.
- **Сложность:** Medium-High.

**3.2 Triage + rewrite (self-update страниц)**
- **Функциональность:** при поступлении новых источников/юнитов: TF-IDF-ранжирование затронутых страниц → triage-LLM подтверждает (клаims про субъект с quote) → LLM **переписывает** страницу (draft_rules-маркер, изменение сохраняет previousVersion, diff секций) → HITL-гейт approve (или авто при low-risk diff).
- **Модули OS:** новый `wiki-triage.service.ts` + `wiki-rewrite.service.ts` в services/wiki-brain/; расширение WikiIngestService (сегодня: создаёт страницы) — добавляется режим update; WikiEditService — человеко-правки; WikiLint — «pages under old draft_rules» как новый lint-класс; previousVersion в WikiPage (types.ts — optional-поле) + diff-by-sections.
- **Исходники Kompl:** `triage-evidence.ts` (MAX_TRIAGE_CLAIMS=12, 400/3000 chars, evidence: claims|source_text), `triage-rechecks`, `page-rewrite.ts` (токен «страницу переписали, пока драфт ждал» — конфликт-гейт 409-семантики), `draft-rules.ts`/`writing-rules.ts`, `page-history.ts` (sections diff), `approve-plan.ts` (outbox-коммит), `draft_budget.py` (бюджет источников промпта + cut-отчёт).
- **Миграции:** WikiPage.previousVersion optional; draftRules optional — additive.
- **Тесты:** idемпотентный retry; stale-draft отказ; diff-корректность.
- **Риски:** самое дорогое по усилиям и LLM-затратам; обязательно гейты стоимости (из Phase 1.2) и гейт «один rewrite-сеанс» (аналог getRunningCompileSession); поведение переписывания на двуязычных страницах — начать с ru+ru, en+en.
- **Сложность:** High.

**3.3 Гэпы (missing pages) + repair-lite**
- **Функциональность:** (а) «сущность с упоминаниями и рёбрами, но без страницы» → node `gap` в Project Graph + кандидат-задача ResearchAgent; (б) «Repair lite»: lint-сводка «страницы по старым правилам / подозрение дубликатов / рёбра без цитат» + постраничный перепрогон.
- **Модули OS:** `wiki-lint.service.ts` (новые правила), ProjectGraphService (node kind `gap`), ResearchAgent — кандидат-задачи.
- **Исходники Kompl:** `missing-pages.ts`, `missing-page-rules.ts`, `wiki-repair/{plan,estimate,run}.ts` (план+стоимость до запуска — берём идею, не весь автоматизм).
- **Сложность:** Low-Medium (3–4 дня).

## 3. Приоритетная очередь и «что в первую очередь»

| Порядок | Фаза | Почему |
|---|---|---|
| Сейчас | 1.1 RRF-поиск | 2 дня → немедленное качество retrieval всех агентов |
| Сейчас | 1.2 Лимиты+контракт | 1–2 дня → безопасность автономии до того, как агенты начнут писать |
| Далее | 2.1 Claim-verdicts | машина споров — фундамент синтеза и дебатов |
| Далее | 2.2 Цитаты рёбер | проверяемость графа |
| Потом | 3.1 Resolution | гигиена унификации графа |
| Потом | 3.2 Triage+rewrite | стратегическая цель self-maintenance |
| По ходу | 3.3 Гэпы+repair-lite | дёшево, усиливает всё остальное |

## 4. Связь с восемью пунктами §8 ТЗ

1. **Wiki-Brain:** RRF-поиск, вердикты, resolution, rewrite, версионирование — фазы 1–3.
2. **Project Graph:** цитатные рёбра evidence_for/cites (2.2), node `gap` (3.3), betweenness/bridges (опционально, Low).
3. **Topic Graph:** симметричные отношения + canonical-пары (2.2); кластеры-мосты (3.3).
4. **Единый граф:** модель «mentions → edges-with-quotes → pages» как канон (анализ §5 KNOWLEDGE_GRAPH_ANALYSIS).
5. **Память агентов:** лимитная экономика write-инструментов (1.2); ownerAgentId уже есть в OS — Kompl-паттерн provenance (client-метка) дополняет.
6. **Мультиагентные research/synthesis:** claim-verdicts как вход дебатов; гэп-задачи ResearchAgent (2.1, 3.3).
7. **Извлечение знаний из диалогов:** заметка/решение → source (add_source-паттерн: текст как источник с последующим compile — переносится в «conversation→source»-адаптер OS).
8. **Контроль качества знаний:** owner_verdict/HITL-гейты (2.1), lint новых правил (3.2–3.3).
9. **Автономное поддержание:** triage+rewrite+repair-lite (3.2–3.3) — прямое попадание в цель.

## 5. Миграция и совместимость (сводка)

- Все изменения данных — **additive optional** (Zod optional-поля, новые Dexie-таблицы через `version(N+1)` WikiBrainDB — паттерн уже используется, главная схема не затрагивается).
- Ни одна фаза не ломает существующий wiki-vault-sync (файлы Markdown не меняют формат; новые поля — optional).
- Ни одна фаза не требует новых рантаймов/сервисов/библиотек, кроме, возможно, одной крошечной js-строки для fuzzy (или собственная реализация Levenshtein в research-algorithms — уже есть).
- LLM-шаги — через существующий AdapterFactory (+cost-manager декораторы), никогда напрямую.

## 6. Чего НЕ делаем (по ТЗ и по результату сравнения)

- Не встраиваем Kompl как сервис/контейнер в поставку SuperAgents OS (кроме опционального лабораторного стенда).
- Не переносим: n8n, Next.js-роуты, FTS5-токенизатор, Chroma, бэкап-механику, UI, CLI, LLM-провайдеров.
- Не заменяем: Bm25Service, EmbeddingsService, WikiContradictionDetector (становится pre-filter), Debate-подсистему, vault-sync.
- Не пишем своего « второго мозга»: каждая новая способность усиливает Wiki-Brain и графы, а не создаёт параллельное хранилище.

---

## Связанные материалы

- [KOMPL: серия анализа базы знаний](./research-hub-kompl.md)
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md)

[← Все материалы](./README.md)
