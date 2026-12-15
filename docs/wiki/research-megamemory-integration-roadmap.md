<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# MegaMemory — Integration Roadmap для SuperAgents OS

> Раздел: **Планы и спецификации исследований** · Статус: documented · Теги: исследования, megamemory, memory, knowledge-graph, superagents-os, roadmap, integration

Источники: `docs/research/sources/MEGAMEMORY_INTEGRATION_ROADMAP.md`

# MegaMemory — Integration Roadmap для SuperAgents OS

**Принятые ограничения ТЗ:** не переписывать Wiki-Brain; уважать Kernel→Services→Panels, EventBus, DI lazy-registerFactory; использовать Dexie/sql.js; не вводить PostgreSQL/Redis/NestJS/внешние БД; не создавать вторую изолированную память. Всё ниже — развитие существующих сервисов OS.

---

## 1. Три интеграционные стратегии (ТЗ §12)

### Option A — Selective adoption (перенос кода/алгоритмов)

Перенос конкретных фрагментов MegaMemory в существующие сервисы OS.

- **Benefits:** точечный, дешёвый; код MegaMemory качественный и малозависимый (merge-логика — чистые функции).
- **Limitations:** переносимое ограничено алгоритмами — инфраструктурный слой (libsql/stdio/файлы) неприменим к браузерной Dexie-архитектуре OS.
- **Complexity:** Low-Medium в зависимости от фазы (ниже).
- **Dependencies:** нулевые новые (zod уже есть).
- **Data duplication:** нет.
- **Performance:** локальные вычисления, микросекунды-миллисекунды.
- **Maintenance:** наше; копии алгоритмов маленькие, MegaMemory стабилен (последний коммит 2026-05-02 — апстрим не гонится, риск дрейфа низкий).
- **Migration risks:** минимальны (additive-таблицы Dexie).
- **Expected value:** высокая при малых усилиях — закрывает главный пробел OS (примирение знаний).

### Option B — External MCP memory subsystem (MegaMemory рядом с OS)

Запуск megamemory-процесса; OpenCode-агенты и OS подключают его как внешний MCP.

- **Benefits:** мгновенно, без портирования; изоляция.
- **Limitations (решающие):** (1) **вторая изолированная база знаний** — прямое нарушение ограничения ТЗ; (2) дублирует memory.* и wiki.* MCP-инструменты OS; (3) модель «одна БД на CWD» без проектов/агентов/владения — несовместима с мультиагентной OS; (4) lost-update-семантика без разрешения конфликтов в реальном времени; (5) без провенанса/quality-gate/decay OS знания вне Wiki-Brain выпадают из контроля качества; (6) Node-процесс рядом с браузерной OS — сломает local-first-чистоту поставки.
- **Complexity:** Medium (мост + операции), **постоянная операционная нагрузка**.
- **Data duplication:** максимальная (двойное хранение знаний).
- **Performance:** сетевой хоп на каждый retrieval.
- **Maintenance:** двойная (OS + внешний npm-пакет).
- **Migration risks:** высокие: расхождение моделей данных при эволюции.
- **Expected value:** отрицательный для OS (конкурирующая память, а не дополнение).

**Вердикт по B: ❌ отклонить.** Единственный допустимый сценарий B — временный лабораторный стенд для измерения «дисциплины» OpenCode-агентов с megamemory-контрактом вне OS (не входит в план).

### Option C — Native Wiki-Brain enhancement (адаптация идей)

Реализовать паттерны MegaMemory нативно в сервисах/данных OS.

- **Benefits:** целостность архитектуры; конфликт-механика ложится на EventBus/DI/permission-слой OS; провенанс OS (agentId, sources, importance) сразу встраивается в variant-модель.
- **Limitations:** больше усилий, чем копипаста; нужно согласовать с существующим contradiction-detector и federated-memory.
- **Complexity:** Medium-High суммарно, распределено по фазам.
- **Dependencies:** нулевые новые.
- **Data duplication:** нет.
- **Performance:** браузерные транзакции Dexie; операций немного (конфликты редки).
- **Maintenance:** наше, но в границах родного кода OS.
- **Migration risks:** низкие (additive-схемы WikiBrainDB v4+).
- **Expected value:** стратегически максимальный — закрывает «conflict detection and reconciliation» и «unified knowledge graph» из видения ТЗ.

### Рекомендация

**Primary: Option C как рамка, Option A как тактика (A ⊂ C).** Переносим алгоритмы MegaMemory как чистые модули, встраивая их в нативные структуры OS (Dexie-таблицы, EventBus-события, wiki.*-MCP). Копировать пакет целиком, запускать рядом (B) или дублировать какие-либо подсистемы — не нужно.

## 2. Пофазный план (каждая фаза: функциональность → модули OS → источники MegaMemory → данные → тесты → риски → сложность)

### Phase 1 — Контракт агента и retrieval-формат (Low; 3–4 дня)

**1.1 Поведенческий контракт wiki-инструментов (дисциплина MegaMemory)**
- **Функциональность:** tool-descriptions и AGENTS-инструкции wiki.*/memory.* OS получают контракт «read-before-work, write-after-work, removal-with-reason» (у MegaMemory — «required, not optional»); добавляется /save-memory-протокол конца сессии (5 шагов: list_roots → рефлексия → поиск пересечений → запись → верификация) как reuse-инструкция для OpenCode-агентов.
- **Модули OS:** `wiki-brain-mcp-server.ts` (descriptions), инструктивные файлы агентов OS.
- **Источники MegaMemory:** `src/index.ts` (descriptions всех 9 инструментов), `plugin/megamemory.ts` («This is required, not optional»), `commands/save-memory.md`, `commands/bootstrap-memory.md`.
- **Данные:** нет.
- **Тесты:** QC-тест инструментов на соответствие описаний.
- **Риски:** перенасыщение descriptions — держать < 2k символов (урок Kompl/MCP-клиентов).
- **Сложность:** **Low (1–2 дня)**. **Benefit:** измеримое повышение discipline агентов (главный актив MegaMemory).

**1.2 Граф-окрестность в ответе поиска (understand-формат)**
- **Функциональность:** `wiki.search` (и read_page) возвращают для каждого топ-хита: 1 уровень детей, relations in/out, родителя — один вызов вместо N follow-up.
- **Модули OS:** `wiki-search-adapter.ts` + `wiki-query.service.ts` (сборка контекста), `wiki-graph.service.ts` (окрестность).
- **Источники MegaMemory:** `src/tools.ts:buildNodeWithContext` (структура NodeWithContext).
- **Данные:** нет (чтение существующих links/relations).
- **Тесты:** unit — полнота окрестности; интеграция — агент получает контекст без повторных вызовов.
- **Риски:** рост payload при top-K>10 — ограничить декорацию топ-10.
- **Сложность:** **Low (1–2 дня)**. **Benefit:** меньше round-trips, лучшее качество ответов агентов.

### Phase 2 — Конфликт-модель примирения знаний (Medium; ~1–1.5 недели) — ГЛАВНАЯ ФАЗА

**2.1 Таблица конфликтов + variant-линия знаний (паттерн «конфликт-как-данные»)**
- **Функциональность:** при детекции расхождения (источники: contradiction-detector, синтез, дедуп-кандидаты) создаётся `knowledgeConflict`: merge_group UUID, variant-записи (unitId, agentId, sourceId, content, relation-set), status `possible`; конфликт виден в обычном retrieval (как needs_merge-узлы MegaMemory видимы в understand).
- **Модули OS:** новая Dexie-таблица WikiBrainDB v4 `knowledgeConflicts` (additive); сервис `wiki-conflict.service.ts` (kernel/services/wiki-brain/); регистрация через registerFactory (lazy); события EventBus: `wiki:conflict:detected`, `wiki:conflict:resolved`.
- **Существующие модули:** WikiContradictionDetector → становится источником кандидатов; debate-подсистема → принимает conflict-ID как предмет спора; memory-quality-gate → проверка variant'ов.
- **Источники MegaMemory:** `src/merge.ts` (структура merge-метаданных: group/needs_merge/source_branch/timestamp), `src/types.ts:ConflictVersion/ConflictGroup`, `src/tools.ts:listConflicts`.
- **Данные:** additive-схема Dexie v4; миграция не ломает wiki-vault-sync.
- **Тесты:** детекция → variant-полнота → видимость в поиске → статусные переходы.
- **Риски:** путаница с lint-issues (issues = предупреждения, conflicts = состояния знаний) — чётко развести naming'ом.
- **Сложность:** **Medium (3–4 дня)**.

**2.2 wiki.list_conflicts + wiki.resolve_conflict (MCP) — AI-assisted resolution**
- **Функциональность:** два новых инструмента wiki.*: list (группы с полными variant'ами) и resolve: `resolved: {summary, why?, evidence?}` + обязательный `resolutionReason` — контракт «не выбирай сторону — сверься с источниками и запиши истину»; результат: KnowledgeUnit kind='decision' c lineage `resolvedFrom:[variantA,variantB]`; **варианты НЕ удаляются, а помечаются superseded** (улучшение относительно hard-delete MegaMemory — сохраняем оригинальные доказательства, как требует ТЗ §8); опция `keep: both` — оба вывода остаются легитимными (паттерн --keep both) с общей меткой конкуренции.
- **Модули OS:** `wiki-brain-mcp-server.ts` (+2 инструмента через registerLocalServer); Synthesis-подсистема → исполняет resolve-протокол; HITL-гейт по permission tool:mcp.
- **Источники MegaMemory:** `src/tools.ts:resolveConflict` (транзакция: base→apply→re-embed→сброс флагов; пере-эмбеддинг результата — обязательный шаг!), `src/index.ts:resolve_conflict`-description («Do NOT just pick a side — write the truth»).
- **Данные:** статусы конфликтов; superseded-флаг на юнитах.
- **Тесты:** транзакционность resolve; lineage-сохранность; keep-both; отказ без reason.
- **Риски:** LLM-затраты на resolve — гейт через cost-manager (существующий декоратор AdapterFactory).
- **Сложность:** **Medium (2–3 дня)**. **Benefit:** замыкает сценарий ТЗ «A исследовал, B исследовал, C не согласен → синтез → консолидированный результат с сохранёнными оригиналами». Это **единственная сетевая-способность**, которой нет ни в OS, ни в Wiki-Brain сегодня.

### Phase 3 — Concurrency-гигиена и ID (Low; 3 дня)

**3.1 Retry/backoff-паттерн для sql.js/транзакций:** `runWithRetry` с экспоненциальным backoff для транзакционных записей (в браузере — аналог: очередь транзакций с retry при квоте/блокировке IndexedDB); единый helper в ядре.
- Источник: `src/db.ts:198-227` (Atomics.wait в OS заменяется на async-sleep — у нас асинхронный мир).
- Тесты: конкурентные записи через existing QC-инфраструктуру OS. **Low (1–2 дня)**.

**3.2 Slug-ID с префиксом родителя для KnowledgeUnit:** читаемые стабильные ID (`{parent}/{slug}`) как альтернатива UUID для человекочитаемой адресации в wiki.read_page/MCP-вызовах агентов (маппинг, не замена id).
- Источник: `src/tools.ts:makeId`. Тесты: коллизии, кириллица (транслитерация — отличие от MegaMemory, у него только a-z0-9). **Low (1 день)**.

### Phase 4 — Наблюдаемость (опционально, отложенно; Medium)

Timeline-аудит вызовов wiki.*/memory.* (tool, params, is_write, affectedIds) в WikiBrainDB + панель «история знаний» с time-travel-просмотром состояния графа (панель OS, а не внешний эксплорер; идея `/api/graph/at`).
- Источники: `src/timeline.ts`, `src/web.ts:/api/timeline*,/api/graph/at`. **Medium (4–5 дней)**; ценность — наблюдаемость эволюции знаний; отложено, т.к. у OS уже есть log-таблица и activity-механизмы — сначала консолидация.

## 3. Что НЕ делаем (анти-дублирование)

- Не внедряем megamemory как пакет/подпроцесс (Option B отклонён).
- Не переносим: brute-force-поиск (у OS есть Orama+векторы), MiniLM-пайплайн (есть EmbeddingsService+hash-fallback), модель Node/Edge (беднее KnowledgeUnit), web-эксплорер (есть панели OS), merge по ID (заменяем семантической детекцией конфликтов в Phase 2), libsql-слой (не нужен в браузере).
- Не трогаем: MemoryEngine, decay, quality-gate, Louvain, federated-memory — MegaMemory им не конкурирует и не улучшает.
- Не создаём: второй граф, вторую таблицу эмбеддингов, второй MCP-портал.

## 4. Соответствие фаз восьми целям видения ТЗ §2

| Видение ТЗ | Закрывается |
|---|---|
| Shared knowledge across agents | Phase 2 (variant-видимость + keep-both) |
| Individual agent memories | уже есть OS; Phase 1.1 усиливает дисциплину |
| Conflict detection & reconciliation | **Phase 2 — ядро** |
| Knowledge provenance | Phase 2.2 (lineage resolvedFrom + agentId в variant) |
| Historical knowledge evolution | Phase 2.2 (superseded, не удаление) + Phase 4 (timeline) |
| Unified knowledge graph | Phase 1.2 (окрестность) + 2.1 (конфликты в графе) |
| Conversation-derived / synthesis | Phase 2.2 (resolve = синтез-контракт) |

## 5. Порядок запуска (для OpenCode-агента)

1. **Сейчас:** Phase 1.1 + 1.2 (3–4 дня) — немедленная польза, нулевой риск.
2. **Затем:** Phase 2.1 → 2.2 (1–1.5 недели) — главная новая способность.
3. **По ходу:** Phase 3 (гигиена).
4. **Отложенно:** Phase 4 (после консолидации с log/activity-механизмами OS).

Каждая фаза additive: Dexie version(N+1), без миграции существующих данных, без изменения wiki-vault-sync формата.

---

## Связанные материалы

- [MegaMemory: серия анализа памяти](./research-hub-megamemory.md)
- [Память, second brain и графы знаний](./research-hub-memory-systems.md)
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md)

[← Все материалы](./README.md)
