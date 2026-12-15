<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# MegaMemory — Executive Summary

> Раздел: **Исследования и технологии** · Статус: documented · Теги: исследования, megamemory, memory, knowledge-graph, superagents-os

Источники: `docs/research/sources/MEGAMEMORY_EXECUTIVE_SUMMARY.md`

# MegaMemory — Executive Summary

**Дата исследования:** 9 декабря 2026 г.
**Объект:** [0xK3vin/MegaMemory](https://github.com/0xK3vin/MegaMemory), **v1.6.2** (npm `megamemory`), клон `main` @ `e0bb3c2` (2026-05-02)
**Целевая система:** SuperAgents OS (egilyad/ai-os-new v4.5.0)
**Метод:** полный форензик всех 44 файлов репозитория (7 395 строк TS/HTML/MD, включая 12 тест-файлов на 3 399 строк), история 54 коммитов + 15 тегов с 2026-02-05, сравнение с исходниками SuperAgents OS (memory-стек ~4 294 строки, Wiki-Brain ~3 679 строк). Каждое утверждение снабжено файловой ссылкой в [MegaMemory — Technical Facts](./research-megamemory-technical-facts.md).

---

## 1. Что такое MegaMemory (факты, не README)

MegaMemory — MCP-сервер (Node ≥18, stdio) для **coding-агентов** (OpenCode, Claude Code, Antigravity, Codex): персистентный per-project граф концептов в SQLite (`.megamemory/knowledge.db`). Философия: **«LLM — это индексатор»** — никакого AST-парсинга; агент читает код, сам формулирует концепты своими словами и записывает их после задач, а перед задачами — семантически запрашивает. Цикл из README и подтверждён в коде: `list_roots (старт сессии) → understand (перед задачей) → create_concept/update_concept (после задачи)`.

Масштаб: 44 файла, ядро ~3 000 строк TS. Один автор (0xK3vin) + внешние контрибьюторы (mikaelj: get_concept, исправления embeddings). История: 2026-02-05 (первый коммит) → 2026-05-02 (v1.6.2), далее — тишина в видимом окне (7 месяцев без коммитов на дату исследования; project выглядит завершённым/неактивным, но стабильным).

## 2. Главные находки

### 2.1. Пять проверенных сильных сторон

1. **Двухпроходный merge-движок файловых БД** (`src/merge.ts`, 551 строка): слияние двух SQLite-баз по точному совпадению ID; одинаковые узлы дедуплицируются, конфликтные получают суффиксы `::left`/`::right` под общим `merge_group`-UUID, `needs_merge=1`, `source_branch`-меткой; рёбра конфликтных узлов перепривязываются к суффиксированным вариантам (pass 2 с `_originSide`-ремапом); идемпотентный повторный merge; pre-existing конфликты переносятся. Разрешение: CLI `--keep left|right|both` или **AI-assisted** через MCP `resolve_conflict` — агент обязан написать новый `resolved.summary` и `reason` верификации («Do NOT just pick a side — write the truth», `src/index.ts:498`), а не выбирать сторону.
2. **Честная multiprocessing-конкурентность** (`src/db.ts:178-227` + `src/__tests__/db.concurrency.test.ts`): WAL, `busy_timeout=5000`, `BEGIN IMMEDIATE` + re-check в миграциях, retry с экспоненциальным backoff (50·2^n мс через `Atomics.wait`) на `SQLITE_BUSY`/`database is locked`, вложенные транзакции через `_txDepth`, атомарность «узел+рёбра» в `insertNodeAndEdges`/`softDeleteNode`. Проверено реальными worker-процессами (`db-worker.ts`) + `integrity_check` + stress-скрипты под issue #8 (`scripts/stress-test*.js`).
3. **Минималистичная, но дисциплинированная модель данных** (`src/types.ts`): узел = name/kind/summary/why/file_refs/parent_id/created_by_task + soft-delete (removed_at/removed_reason) + merge-метаданные; 6 kinds, 5 relations; ID = читаемый slug с префиксом родителя (`makeId`: `auth-module/jwt-validation`) — ID одновременно и путь, и человекочитаемая адресация.
4. **Локальные офлайн-эмбеддинги** (`src/embeddings.ts`): Xenova/all-MiniLM-L6-v2 (ONNX, quantized, 384 dims, ~23 МБ, скачивание один раз), brute-force косинус по Float32-Buffer'ам прямо из BLOB-ов SQLite; текст эмбеддинга `"{kind}: {name} — {summary}"` — конкатенация, а не чанки.
5. **Timeline-аудит каждого вызова инструмента** (`src/timeline.ts` + таблица `timeline`, миграция v3): tool/params/result_summary/is_write/is_error/affected_ids — с scrubber-проигрыванием в web-эксплорере (`web.ts:/api/timeline*`, `/api/graph/at` — состояние графа на момент времени!). Логирование никогда не ломает вызов (try/catch).

### 2.2. Пять проверенных ограничений (важно для решения)

1. **Merge — это merge БД, не семантическое слияние памяти.** Конфликт определяется только точным совпадением ID + несовпадением полей (`nodesAreIdentical`, `merge.ts:56-77`); «одна сущность под разными ID/именами» конфликтом не считается и сольётся как два независимых узла. Никакой семантики, embeddings в merge не участвуют. Это осознанная граница инструмента для git-branch-дивергенции, НЕ механизм примирения независимых агентов.
2. **Brute-force поиск — O(N) на каждый запрос.** Все активные узлы с эмбеддингами грузятся из SQLite в память (`getAllActiveNodesWithEmbeddings`) и сравниваются в JS-цикле. README честно: «fast enough for graphs with <10k nodes». Векторного индекса нет вообще.
3. **Модель агента — singleton per CWD.** БД = `process.cwd()/.megamemory/knowledge.db`; нет пространства «агентов», «проектов» или «владения» — кто угодно с доступом к файлу пишет всё; нет ни авторизации, ни различения «моё/общее» (только `created_by_task`-строка). Мультиагентность = несколько процессов к одной БД (решено на уровне SQLite, см. п. 2), но не на уровне модели знаний.
4. **Нет стратегий памяти: важности, confidence, устаревания, консолидации, забывания.** Единственный механизм гигиены — soft-delete с причиной; устаревшую информацию агент обязан заметить сам (команда `save-memory` ему это предписывает, но автоматической проверки нет). Противоречивая `update_concept` просто перезапишет summary — конфликтов вне merge-сценария не возникает (в отличие от Kompl c его claim-verdicts).
5. **Размер и зрелость:** 7 месяцев без релизов; README-схема «9 tools» vs CHANGELOG «6 tools» — мелкие документационные расхождения; web-эксплорер (2 133 строка HTML) — единственный UI; закладки на «Timeline» и статистика (`stats.ts` с анализом payload list_roots) — приятные, но не стратегические.

## 2.3. Соотношение с SuperAgents OS — главное открытие

**SuperAgents OS уже обладает всем, что MegaMemory реализует, кроме merge-движка.** В ai-os-new v4.5.0 проверено: memory-engine (~1 000 строк: store/upsert/searchAdvanced/prune/clear, importance + векторы + relations в MemoryEntry), полный memory-стек (episodic/semantic/procedural/emotional/social/spatial/working, quality-gate, prune-scheduler, summarizer), собственный memory-mcp-server (memory.search/store/recall/delete/stats/associated), Wiki-Brain (3679 строк: KnowledgeUnit, 18 типов отношений, contradiction-detector, decay, lint, Louvain), federated-memory-service (синхронизация узлов!), EmbeddingsService, Orama BM25. MegaMemory при всём этом — **меньше по объёму, чем один memory-engine OS**, и не добавляет ни одного типа функциональности, которого в OS нет, — за единственным исключением ниже.

**Единственный непараллельный актив MegaMemory — merge-архитектура**, а именно: (а) формат хранения конфликта в самих данных (`::left/::right` + merge_group + needs_merge + source_branch) — конфликт «живёт» в графе и виден всем агентам через `list_conflicts`; (б) AI-assisted resolution с обязательным `reason` верификации; (в) двухпроходный edge-ремап при переименовании конфликтных ID; (г) `--keep both` → обе версии остаются как отдельные концепты с уникальными ID. Это паттерны, которых в OS нет нигде (federated-memory синхронизирует узлы, но не решает конфликты контента).

## 2.4. Итоговая рекомендация

**MegaMemory не стоит внедрять как внешний сервис (Option B) и не стоит переносить его код целиком. Реальная ценность — два элемента: (1) merge-паттерн для примирения дивергентных знаний, адаптированный под Dexie/EventBus (Option C, выборочно); (2) дисциплина «query-before-work, update-after-work» как контракт для OpenCode-агентов поверх существующего wiki-инструментария OS.**

- **Option A (перенос кода):** ограниченно — код качественный, но переносить нечего: embeddings дублируют EmbeddingsService, brute-force поиск слабее Orama+векторов OS, SQLite-слой неприменим к браузерной Dexie-архитектуре. Переносимы только алгоритмы merge (чистые функции `nodesAreIdentical`/`edgeKey`/ремап — ~200 строк логики).
- **Option B (внешний MCP):** нет. Дублирует и memory-mcp-server, и Wiki-Brain OS; порождает вторую изолированную базу знаний (прямое нарушение ограничения ТЗ); однопроектная CWD-модель; без прав и владения. Исключение — теоретический «стенд для OpenCode вне OS», но и там ядро OS предоставляет аналогичные MCP-инструменты.
- **Option C (эталон + паттерны):** да. Три переноса: (1) **ConflictGroup-модель** в Wiki-Brain KnowledgeUnit (variant-записи с lineage: `merge_group`, `source_branch`, `needs_merge`, разрешение с обязательным `resolution_reason`) — фундамент мультиагентного примирения выводов (сценарий «A исследовал, B исследовал, C не согласен» из ТЗ §8); (2) **двухпроходный edge-ремап** — общая логика для любых переименований/слияний сущностей в едином графе; (3) **understand-контракт** (граф-контекст в ответе: children+edges+incoming+parent за один вызов) как формат ответа wiki.search/read для OpenCode.

**Что реализовать первым (для OpenCode):** `wiki.list_conflicts` + `wiki.resolve_conflict` MCP-инструменты поверх новой Dexie-таблицы `knowledgeConflicts` (Low-Medium, ~1 неделя) — это единственная способность, которой реально нет ни в OS, ни у её агентов, и она напрямую закрывает сценарий мультиагентного примирения выводов.

**Ожидаемая практическая ценность:** OS получает машинный цикл «дивергенция → видимый конфликт в графе → AI-разрешение с верификацией → унифицированный граф», что и есть недостающий мост между «агенты исследуют независимо» и «единый граф знаний» из долгосрочного видения ТЗ.

**Ограничения исследования:** runtime-поведение (скорость поиска/merge) не измерялось — бенчмарков в ТЗ запрещено выдумывать, в репо их тоже нет; активность после 2026-05-02 не видна (окно клона); npm-download-метрики не снимались; выводы о «7 месяцах тишины» верны для окна depth-50.

Полные детали: [MegaMemory — Knowledge Graph & Merge Engine](./research-megamemory-graph-and-merge.md) (merge-движок), [MegaMemory — Сравнение с SuperAgents OS](./research-megamemory-comparison.md) (матрица), [MegaMemory — Integration Roadmap для SuperAgents OS](./research-megamemory-integration-roadmap.md) (план).

---

## Связанные материалы

- [MegaMemory: серия анализа памяти](./research-hub-megamemory.md)
- [Память, second brain и графы знаний](./research-hub-memory-systems.md)
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md)

[← Все материалы](./README.md)
