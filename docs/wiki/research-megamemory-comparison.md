<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# MegaMemory — Сравнение с SuperAgents OS

> Раздел: **Исследования и технологии** · Статус: documented · Теги: исследования, megamemory, memory, knowledge-graph, superagents-os

Источники: `docs/research/sources/MEGAMEMORY_COMPARISON.md`

# MegaMemory — Сравнение с SuperAgents OS

**База:** MegaMemory v1.6.2 @ `e0bb3c2` (44 файла, ~3 000 строк ядра) vs ai-os-new v4.5.0 (memory-стек ~4 294 строки + Wiki-Brain ~3 679 строк + Mегаполис памяти: episodic/semantic/procedural/social/spatial/emotional/working + MCP-слои). Маркировка: **[V]** проверено в коде обеих; **[V-M]** только в MegaMemory; **[V-S]** только в SuperAgents OS.

## 1. Главная матрица (ТЗ §11)

| Возможность | MegaMemory | SuperAgents OS | Разрыв (Gap) | Возможность (Opportunity) |
|---|---|---|---|---|
| **Персистентная память** | per-project SQLite-файл `.megamemory/knowledge.db`; цикл «understand→work→update»; диск-персистентность между сессиями [V-M] | Dexie/IndexedDB (браузер, 131 таблица main + WikiBrainDB v3 + Dexie-memory-store); MemoryEngine store/upsert/prune; sql.js доступен [V-S] | МегаMemory — файл в git; OS — браузерная БД (без git-семантики веток) | Не переносить хранение; паттерн «БД=артефакт проекта» интересен только для экспорта/бэкапа Wiki-Brain |
| **Семантический retrieval** | brute-force косинус по всем узлам (O(N)); ответ содержит children+edges+parent+similarity за 1 вызов [V-M] | MemoryEngine.search (auto/semantic/fulltext) + WikiSearchAdapter (BM25+cosine гибрид) + Orama [V-S] | OS не возвращает граф-окрестность в одном ответе поиска | **Перенести формат ответа understand** в wiki.search/read: children+relations+родитель за один вызов (Low) |
| **BM25** | ❌ НЕТ — только векторы + точный ID [V-M] | Orama BM25 + собственный токенизатор en/ru [V-S] | — | Ничего брать не нужно |
| **Embeddings** | локальный ONNX MiniLM-384, квантованный, офлайн после первого скачивания; эмбеддинг = «{kind}: {name} — {summary}» [V-M] | EmbeddingsService (провайдерный, IEmbeddingPort) + hash-fallback в MemoryEngine [V-S] | У MegaMemory нулевая зависимость от провайдера; у OS — гибче | Идея «детерминированный офлайн-фолбэк-модель» уже покрыта hash-фолбэком OS; формат «kind+name+summary» для эмбеддинга KnowledgeUnit — микрозаимствование |
| **Знн. граф** | 6 kinds, 5 направленных relations, parent-дерево, UNIQUE-рёбра; окрестность 1-го порядка; без транзитивных запросов [V-M] | KnowledgeUnit + WikiKnowledgeRelation: 18 relation-типов, weight, validFrom/To; WikiGraphService + Louvain-кластеризация; TWikiLink [V-S] | Граф OS строго богаче | Не переносить. Slug-ID с префиксом родителя (`auth/jwt`) — годный паттерн для читаемых ID |
| **Обновление памяти** | update_concept: безусловная перезапись полей; эмбеддинг перегенерится; противоречие = тихий lost-update [V-M] | MemoryEngine.updateMemory; wiki-edit; contradiction-detector (rule-based) как отдельный слой [V-S] | Ни у кого нет версионирования контента перезаписи | WikiContradictionDetector OS + resolve-механика (ниже) — консистентная связка |
| **Разрешение конфликтов** | ✅ **merge-движок БД**: `::left/::right` + merge_group + needs_merge; AI-resolve с обязательным reason и верификацией против кода; `--keep both` [V-M] | ❌ НЕТ: federated-memory синхронизирует, но конфликт контента не детектирует/не разрешает; contradiction-detector только помечает [V-S] | **Главный разрыв в пользу MegaMemory** | **Перенести паттерн целиком (адаптировав к Dexie/EventBus)** — ROADMAP Phase 2 |
| **Провенанс** | created_by_task (строка), file_refs (строки путей), source_branch (метка merge) [V-M] | MemoryEntry: agentId, source, importance, tokenCount, sessionId; Wiki-Brain frontmatter.sources[] (sha256); KnowledgeUnit.evidence[] [V-S] | OS богаче в general; MegaMemory — только file-level | Ничего не брать, кроме дисциплины «обязательный reason на destructive-операции» |
| **История версий** | ❌ контентной истории нет (updated_at только); ЕСТЬ timeline-аудит всех вызовов + time-travel-просмотр графа [V-M] | TWikiLogEntry (op/ts); reviewState; версий текста страниц нет [V-S] | Паритет по слабости (контентная история отсутствует у обеих) | **Timeline + superseded-lineage** при resolve: оригиналы не удалять (даже MegaMemory их hard-deletes — улучшим) |
| **Мультиагентный доступ** | механически безопасен (WAL+retry+IMMEDIATE+атомарные транзакции, тестировано процессами), но lost-update-семантика и без владельцев [V-M] | by-design: ownerAgentId, EventBus, permission tool:mcp, HITL, ITransaction [V-S] | OS семантически безопаснее | Из MegaMemory — только железные concurrency-практики для sql.js-кода OS |
| **MCP** | 9 инструментов, stdio; поведенческие tool-descriptions; MEGAMEMORY_ERROR-формат [V-M] | wiki.* 4 инструмента + memory.* 6 инструментов (search/store/recall/delete/stats/associated) через registerLocalServer [V-S] | У OS суммарно больше; у MegaMemory — дисциплинарный контракт в описаниях | Перенести «query-before-work, update-after-work» в tool-descriptions и AGENTS.md OS |
| **Local-first** | Да, радикально: 0 серверов, модель офлайн, файл в проекте [V-M] | Да: IndexedDB в браузере, sql.js, без бэкенда [V-S] | Паритет по принципу | — |
| **Визуализация графа** | web-эксплорер: d3-force+Canvas, kinds-цвета, SSE-live, timeline-scrubber [V-M] | @xyflow/react-панели OS, Mermaid, собственные граф-компоненты [V-S] | — | Идея time-travel-просмотра графа по аудит-логу — уникальная, но отложенная (Phase 4) |
| **Извлечение из диалогов** | ❌ НЕТ (только ручные концепты агента) [V-M] | MessageIndexService, conversation→source паттерны, wiki-ingest [V-S] | — | Ничего не брать |
| **Синтез знаний** | ❌ НЕТ (только resolve_conflict как локальный синтез) [V-M] | Synthesis-модуль, debate, research-engine, gemini-research [V-S] | — | MegaMemory-«resolve» — готовый промпт-контракт для синтез-агента OS |
| **Оценка качества памяти** | ❌ НЕТ: ни importance, ни confidence, ни lint [V-M] | memory-quality-gate, wiki-lint (8 правил), decay-service (importance×exp(-λ·age)) [V-S] | — | Ничего не брать |

## 2. Сводные вердикты по категориям ТЗ

### 2.1. Verified в MegaMemory (полный список проверенного)

9 MCP-инструментов со zod-схемами; локальные квантованные эмбеддинги MiniLM-384 с офлайн-операцией; brute-force косинус O(N); soft-delete с reason; slug-ID с родительским префиксом; schema v4 с UNI QUE-рёбрами; WAL+busy_timeout+retry(3, backoff 50·2^n)+BEGIN IMMEDIATE+вложенные транзакции; атомарные multi-statement записи; многопроцессные concurrency-тесты + integrity_check + stress-скрипты; двухпроходный merge-движок с идемпотентностью и pre-existing-конфликтами; конфликт-как-данные (::left/::right+merge_group+needs_merge+source_branch); AI-resolution с обязательным reason и перегенерацией эмбеддинга; `--keep left|right|both`; timeline-аудит всех вызовов (is_write/is_error/affected_ids) + time-travel-эндпоинт графа; web-эксплорер (d3-force, SSE, поиск); инсталлятор 4 целей с JSONC-парсингом и managed-file-маркерами; протоколы /bootstrap-memory и /save-memory; MEGAMEMORY_ERROR-формат; SIGINT/SIGTERM-close.

### 2.2. Отсутствует в MegaMemory (все проверены как отсутствующие)

BM25/лексический поиск; ANN-индекс; транзитивный обход графа; семантическая дедупликация; автоматическое извлечение/консолидация; importance/confidence/decay; версионирование контента; провенанс уровня агента/источника; права/permissions; auth; различение «своё/общее»; 3-way merge (без общего предка); конфликт на основе смысла (только точный ID); восстановление из soft-delete; ротация аудита; мобильный/web-UI (кроме эксплорера); интернационализация.

### 2.3. Повторно используемые идеи (приоритизировано)

| # | Идея | Источник | Ценность для OS | Усилия |
|---|---|---|---|---|
| 1 | Конфликт-как-данные + AI-resolution с reason | merge.ts, tools.ts:347 | Фундамент мультиагентного примирения выводов | Medium (~1 нед.) |
| 2 | Контракт «query-before-work, update-after-work» в tool-descriptions + /save-memory-протокол | index.ts, commands/ | Дисциплина агентов OpenCode над wiki.* | Low (1–2 дня) |
| 3 | Граф-окрестность в одном ответе поиска | tools.ts:buildNodeWithContext | Меньше round-trips для агентов | Low (1–2 дня) |
| 4 | `--keep both` → легитимные конкурирующие варианты | merge-cli.ts:244 | «Несогласие — тоже знание» в дебатах OS | входит в #1 |
| 5 | Retry+BEGIN IMMEDIATE+Atomics.wait-backoff | db.ts:178-227 | Надёжность sql.js-кода OS | Low (2 дня) |
| 6 | Timeline-аудит вызовов с is_write/affected_ids + time-travel | timeline.ts, web.ts | Наблюдаемость эволюции знаний | Medium (отлож.) |
| 7 | Slug-ID с префиксом родителя | tools.ts:42 | Читаемые стабильные ID Wiki-Brain | Low (1 день) |
| 8 | Managed-file-маркеры для безопасного overwrite конфигов | install.ts:53 | Безопасность будущих инсталляторов OS | Low |

## 3. Ответ на вопрос ТЗ §6: нужен ли гибрид BM25+вектор+граф?

Да, и SuperAgents OS — ближе к нему, чем MegaMemory. У MegaMemory только 1 из 3 компонентов (вектор; граф-контекст — в ответе, но не в ранжировании). У OS есть BM25 (Orama) и векторы (EmbeddingsService), но связка с графом в retrieval отсутствует. Предложение (детали в ROADMAP Phase 1): wiki.search гибридизируется по схеме «Orama-BM25 ∪ cosine → fusion → расширение результата 1-hop-окрестностью из knowledgeRelations (decoration, не ranking)» — это дешёвый суперсет того, что делает understand MegaMemory, без ущерба производительности (окрестность только для top-K≤10).

## 4. Special research: за пределами coding-агентов (ТЗ §13)

MegaMemory спроектирован под один сценарий: агент, работающий над кодовой базой (file_refs = пути к файлам, bootstrap = `git ls-files`, kinds = module/component). Оценка пригодности ядра архитектуры (концепт-граф + understand/update-цикл + конфликт-механика) для семи типов агентов из ТЗ — что работает сразу, что требует изменений:

| Тип агента | Пригодность ядра | Что мешает в текущем виде | Необходимые изменения |
|---|---|---|---|
| **Research agents** | ⚠️ средняя: цикл «изучи → запиши выводы» переносится; kind=`decision`/`pattern` естественно описывают выводы | file_refs только про код; нет дат источников, confidence, цитат; merge только по ID — независимые исследователи создадут разные ID и конфликт не возникнет | провенанс-источники вместо путей (URL/документ/диалог + дата), семантическая детекция коллизий (emb-similarity + contradiction), взвешивание по свежести/доказательности |
| **Business intelligence agents** | ❌ слабая: BI живёт метриками/таблицами/временными рядами, а модель — текстовые summary | нет числовых фактов, единиц, периодичности; kinds не выражают «KPI/отчёт/период» | типизированные факты (значение+период+источник), отношения «метрика-в-разрезе»; фактически нужен другой домен-слой поверх графа |
| **Personal knowledge agents** | ✅ хорошая: поле `why` первого класса — лучший элемент модели для личных знаний («зачем я это решил»); soft-delete с reason — гигиена личной базы | кириллица выпадает из slug-ID; нет важности/забывания — личная база растёт без гейт | транслитерация ID, importance/decay (в OS это уже есть), ingestion из диалогов |
| **Educational agents** | ✅ хорошая: parent-иерархия = учебные планы; kinds ≈ учебные объекты; summary/why = объяснение+мотивация; bootstrap-подход переносится на учебники | нет прогресс-отслеживания, «понял/не понял», повторения (spaced repetition) | kind-расширение (exercise/learning-goal), поля усвоения; консолидация «пройденного» |
| **Multi-agent debate systems** | ✅ **лучшая посадка**: паттерн «конфликт-как-данные» + `--keep both` = формализация несогласия; `resolve_conflict` с обязательным reason = готовый контракт модератора-синтезатора | в коде нет мультиагентности (см. MCP_ANALYSIS §4): без владельцев, реального времени, онлайн-детекции | перенести паттерн в среду с провенансом агентов (OS: ownerAgentId/EventBus) — что и предлагается в ROADMAP Phase 2 |
| **Autonomous project managers** | ⚠️ средняя: `decision`+`created_by_task` = трассировка решений задач; dependencies-рёбра — для декомпозиции | нет времени/дедлайнов, статусов, ответственности; граф статичен | темпоральные поля (validFrom/validTo — уже есть в KnowledgeRelation OS), статусная машина задач |
| **General-purpose cognitive entities** | ⚠️ каркас годен, начинка отсутствует: у «когнитивной сущности» должны быть consolidate/forget/приоритезация — в MegaMemory их нет | см. §2.2 (полный список отсутствий) | это фактически «добавить всё, что уже есть в SuperAgents OS» (decay, quality-gate, importance) — MegaMemory тут ученик, не образец |

**Что нужно изменить для перехода от project-code-knowledge к general persistent memory (сводка):**
1. **Обобщить провенанс**: `file_refs` (строки путей) → типизированные ссылки на источники (документ/URL/диалог/сеанс + sha + дата) — фундаментально, т.к. весь merge/resolution опирается на «проверь против источника», а для не-кодовых миров источник ≠ файл.
2. **Расширить kinds/relations** из закрытых enum'ов в расширяемый словарь (в OS KnowledgeUnit-enum уже шире) — иначе каждая доменная область форкает схему.
3. **Добавить измерение времени**: даты источников, актуальность, superseded-история (у OS: validFrom/validTo, decay).
4. **Семантическая коллизия**: ID-совпадение → смысловое сопоставление при записи (в OS: contradiction-detector + embeddings).
5. **Пространства знаний**: одна БД на CWD → projects/topics/agents-пространства (у OS: projectId, ownerAgentId).
6. **Ингест-каналы**: ручная запись концептов → автоматическое извлечение из диалогов/документов (в OS: wiki-ingest, MessageIndex).

**Вывод §13:** ядро-паттерны MegaMemory (цикл дисциплины, конфликт-модель, slug-ID) **обобщаются хорошо** — они доменно-нейтральны; а вот конкретная модель данных (6 kinds/5 relations/file_refs/git-bootstrap) — прочно привязана к коду. Для SuperAgents OS это означает: переносить паттерны в общем виде (что и делает ROADMAP), не перенося доменных привязок. По 7 типам агентов: сильнейшие посадки — дебаты (keep-both+resolve) и личные/образовательные знания (why-поле, иерархия); слабейшие — BI и «чистое» когнитивное ядро, где у MegaMemory просто нет механизмов.

## 5. Прямые ответы «кто лучше»

- **Как persistent memory для coding-агента вне ОС:** MegaMemory — хороший компактный инструмент (4 зависимости, 15 минут установки, честная работа с git-ветками). Для одиночного разработчика с OpenCode — разумный выбор.
- **Для SuperAgents OS:** MegaMemory — подмножество её возможностей по всем фронтам, кроме merge-паттерна. Ни один из его компонентов не выдерживает сравнения по мощности с аналогом OS (граф, поиск, память, MCP, оценка качества). Его сила — в двух вещах, которых у OS нет: (1) механика примирения дивергентных знаний, (2) поведенческая дисциплина агентов. Их и переносим; остальное — не дублируем.

---

## Связанные материалы

- [MegaMemory: серия анализа памяти](./research-hub-megamemory.md)
- [Память, second brain и графы знаний](./research-hub-memory-systems.md)
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md)

[← Все материалы](./README.md)
