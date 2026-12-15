# MegaMemory — Knowledge Graph & Merge Engine

**База:** клон v1.6.2 @ `e0bb3c2`; `src/merge.ts` (551 строка), `src/merge-cli.ts` (296), `src/db.ts` (917), `src/tools.ts` (410), `src/__tests__/merge.test.ts` (769 строк, 32 теста), `src/__tests__/conflicts.test.ts` (214). Отвечает на ТЗ §7 (граф) и §8 (merge — приоритетная область), включая сценарий мультиагентного примирения.

---

## 1. Структура графа (ТЗ §7)

### 1.1. Узлы и типы

- **6 kinds:** `feature, module, pattern, config, decision, component` (`types.ts:20-26`). Закрытый enum (zod `z.enum` в index.ts:181-183). Пользовательские типы невозможны.
- **Иерархия:** единственная — `parent_id` (дерево); «Max 3 levels» — промпт-предписание плагина, не механизм (глубина не проверяется кодом).
- **ID:** slug от имени с префиксом родителя: `makeId("JWT Validation", "auth-module") = "auth-module/jwt-validation"` (`tools.ts:42-52`). Стабильность ID зависит от стабильности имени: переименование концепта меняет... нет, updateNode НЕ пересчитывает ID — ID неизменяем; renameNodeId существует только внутри merge/resolve.

### 1.2. Рёбра

- **5 relations:** `connects_to, depends_on, implements, calls, configured_by` — закрытый enum, с толкованием в плагине («depends_on — A requires B to function» и т.д.).
- Хранение: `edges(from_id, to_id, relation, description?, ...)`; **UNIQUE(from_id, to_id, relation)** с миграции v4 (дубли, созданные до v4, вычищаются миграцией `DELETE ... GROUP BY`). Описание на ребре — опциональная строка «почему».
- Вход/выход различаются: `getOutgoingEdges/getIncomingEdges` — с JOIN на имена (`to_name/from_name`).
- Симметрии нет (все 5 — направленные; connects_to семантически симметрично, но хранится направленно).

### 1.3. Запросы и целостность

- **Запросы:** точечные — дети (1 уровень), рёбра in/out, родитель, корни. **Транзитивного обхода НЕТ** (нет рекурсивных CTE, нет пути между узлами, нет кластеризации — проверено grep по db.ts: только перечисленные выборки). Графовые запросы исчерпываются окрестностью 1-го порядка.
- **Визуализация:** web/index.html (d3-force + Canvas, 2133 строки): цвет по kind, размер по степени, dashed = parent-child, solid = relations; поиск с highlight/dim; клик → карточка узла. Это read-only просмотр.
- **Дедупликация узлов:** нет (кроме ID-коллизии при create). **Дедупликация рёбер:** UNIQUE-тройка (v4).
- **Целостность:** FK `ON DELETE CASCADE` на рёбрах + soft-delete узлов с физическим удалением рёбер; `hardDeleteNode` (merge) удаляет узел и его рёбра; renameNodeId вручную перепривязывает FK. Тесты integrity_check после конкурентных сценариев.
- **Миграции:** v1 (базовая схема+индексы) → v2 (merge-колонки) → v3 (timeline) → v4 (UNIQUE рёбер + очистка) — `user_version`-прагма, идемпотентно под BEGIN IMMEDIATE.

### 1.4. Пригодность концепт-графа для нужд SuperAgents OS (оценка ТЗ §7)

| Цель                      | Пригодность                   | Комментарий                                                                                                          |
| ------------------------- | ----------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| 1. Project Graph          | ⚠️ ограниченно                | kinds/relations беднее: у OS 18 relation-типов (evidence_for, cites, created_from...) против 5; нет весов/валидности |
| 2. Topic Graph            | ⚠️ слабо                      | нет транзитивного обхода/кластеризации (у OS есть Louvain)                                                           |
| 3. Agent memory           | ⚠️ частично                   | модель плоская: нет ownerAgentId/importance (у OS MemoryEntry богаче)                                                |
| 4. Conversation knowledge | ❌ нет                        | нет ingestion-пути из диалогов                                                                                       |
| 5. Multi-agent research   | ⚠️ только через merge-паттерн | сам граф не мультиагентный                                                                                           |
| 6. Unified graph          | ❌ нет                        | модель MonoMemory — одна БД на проект, ни пространств, ни линий знаний                                               |

**Вывод §7:** концепт-граф MegaMemory — утилитарный минимальный подграф того, что уже есть в SuperAgents OS (KnowledgeUnit OS имеет kind/relations/weight/validFrom/validTo). Переносить модель данных не нужно ни в каком виде; полезен **паттерн slug-ID с префиксом родителя** для читаемых ID Wiki-Brain и паттерн «окрестность в одном ответе».

## 2. Merge Engine (ТЗ §8 — приоритет)

### 2.1. Контекст и назначение

БД коммитится в git → ветки дивергируют → SQLite-файлы не мержатся git'ом → нужен инструмент. Merge MegaMemory — **структурное слияние файловых БД по ID**, не семантика. Публичный интерфейс:

```ts
MergeEngine.merge(leftPath, rightPath, outputPath, {leftLabel?, rightLabel?})
  → MergeResult { clean, conceptConflicts, edgeConflicts, removedClean, mergeGroups[] }
```

CLI: `megamemory merge a.db b.db --into out.db [--left-label main --right-label feat-x]`. По умолчанию **пишет в новый файл** (`--into`; без флага — перезапись file1, см. merge-cli.ts:49).

### 2.2. Алгоритм (точный, по merge.ts)

**Pass 0 — подготовка:** все узлы/рёбра обеих БД читаются целиком; строятся: `nodeMap` по ID, `variantsByCanonical` (ID минус merge-суффиксы — поддержка повторного merge поверх неразрешённых), `edgeMap` по from_id; множество `allIds` канонических ID.

**Pass 1 — узлы**, для каждого канонического ID:

1. **Pre-existing конфликты** (needs_merge=1 + суффикс из прошлого merge): все варианты переносятся как есть; конфликты остаются конфликтом; рёбра всех вариантов деферятся с их суффиксами.
2. **Только в одной стороне** → вставка как есть (clean; removed-узел → removedClean).
3. **В обеих, контент идентичен** (`nodesAreIdentical`: name+kind+summary+why+parent_id+file_refs(JSON)+removed-статус; timestamps/embedding/merge-поля игнорируются) → одна копия (left), счётчик clean.
4. **В обеих, контент различается** → **конфликт**: `merge_group=randomUUID()`, обе версии вставляются с ID `"{id}::left"` и `"{id}::right"`, needs_merge=1, source_branch=label, merge_timestamp; рёбра обеих версий деферятся с from_id=суффикс; если наборы рёбер различаются (`edgeSetsAreIdentical` по ключу `from|to|relation|description`) → edgeConflicts++ и рёбра помечаются тем же merge_group.

**Pass 2 — рёбра:** для неконфликтных узлов — union рёбер обеих сторон с дедупликацией по контентному ключу (deferEdgesClean); затем все deferred-рёбра вставляются с **ремапом to_id**: `idRemapping["{side}:{to_id}"]` → суффиксированный вариант **той же стороны происхождения ребра** (`_originSide` — критично: ребро из left-узла указывает на left-вариант конфликтного таргета, из right — на right-вариант). Это сохраняет граф консистентным: ни одно ребро не теряется, ни одно не указывает в никуда.

**Идемпотентность:** merge тех же файлов дважды → тот же результат (тест merge.test.ts:478); неразрешённые конфликты переживут следующий merge (тест :507).

### 2.3. Формат конфликта (как хранится)

Конфликт — это не отдельная таблица, а **состояние самих узлов/рёбер**: `id="X::left"/"X::right"`, `merge_group=UUID`, `needs_merge=1`, `source_branch="main"/"feat-x"`, `merge_timestamp`. Значит:

- конфликт виден **любому** агенту/процессу, открывшему БД (в т.ч. через `understand` — варианты участвуют в поиске!);
- `list_conflicts` (`tools.ts:300-345`) просто группирует getConflictNodes по merge_group и отдаёт `ConflictVersion`-массив: id, original_id (без суффикса), source_branch, name/kind/summary/why/file_refs/edges/removed_at/removed_reason — полные обе стороны;
- после resolve флаги сбрасываются, ID возвращается к каноническому.

### 2.4. Разрешение конфликтов

**CLI (человек):** `megamemory resolve <uuid> --keep left|right|both` (merge-cli.ts:206-270): left/right — winner переименован в original ID, loser hard-delete, рёбра loser'а каскадно удаляются, флаги сброшены; **both** — обеим версиям новые ID `"{original}-{source_branch}"` (например `auth-mod-main`, `auth-mod-feat`), остаются как отдельные концепты — «конкурирующие выводы» легитимно сосуществуют.

**AI-assisted (агент через MCP):** `resolve_conflict {merge_group, resolved: {summary, why?, file_refs?}, reason}` (`tools.ts:347-407`):

1. Взять все узлы группы; **base = первый active (не removed)** — для removal-конфликтов разрешённый концепт остаётся активным;
2. В одной транзакции: hard-delete всех вариантов кроме base → rename base → original ID → применить `resolved`-контент → **перегенерировать эмбеддинг** от нового summary → сбросить needs_merge узла и рёбер группы.
3. `reason` — обязательная строка верификации (zod), возвращается в сообщении.

Контракт для агента (index.ts:497-498): _«Read both conflict versions, verify against the current codebase, then provide the accurate resolved summary. Do NOT just pick a side — write the truth»_; плагин дублирует: «Read the actual source files referenced in file_refs to determine what the code ACTUALLY does now». То есть **разрешение = синтез нового знания с верификацией против источника**, а не выбор стороны. Это лучший паттерн проекта.

### 2.5. Что merge НЕ делает (строго по ТЗ — «не путать merge БД и семантическое слияние»)

- ❌ Не распознаёт «одну сущность под разными ID» (Agent A создал `auth-module`, Agent B — `authorization`): это clean-merge двух независимых узлов; конфликтов нет, дубли плодятся.
- ❌ Не использует embeddings/семантику ни на одном шаге.
- ❌ Не знает про агентов/авторство: кто писал вариант — неважно (только branch-метка).
- ❌ Не разрешает конфликт автоматически — только помечает.
- ❌ Не мержит parent_id-иерархии интеллектуально (различие parent_id — тоже конфликт контента).
- ❌ Не 3-way: нет общего предка (common ancestor) — сравнение только left↔right; «что поменяли с развилки» неизвестно (в отличие от git-семантики). Отсюда сценарий «одна сторона переименовала, другая обновила summary» всегда даёт конфликт, хотя git-merge понял бы оба намерения.

**Проверено тестами:** концепт-конфликты (331), removal-конфликты (387: removed vs active — конфликт; both-removed — clean), edge-конфликты (446), ремап рёбер чистого узла на конфликтный таргет (689), смешанные сценарии (730), round-trip эмбеддингов (243).

## 3. Пригодность к мультиагентному примирению знаний (ТЗ §8 — главный сценарий)

**Сценарий ТЗ:** Agent A исследует технологию; B независимо исследует ту же; C приходит к альтернативному выводу; синтез-агент сравнивает; система сохраняет оригинальные доказательства и создаёт консолидированный результат.

**Может ли текущий merge MegaMemory это поддержать? Прямо — нет.** Три фатальных пробела для этого сценария: (1) конфликты детектируются только по **точному ID** — независимо работающие агенты сгенерируют разные ID/имена → система молча оставит три несвязанных узла; (2) нет провенанса уровня «агент/источник/доказательство» — только branch-строка; (3) нет взвешивания/уверенности/оценки доказательств. Но **скелет архитектуры (форматы хранения + цикл разрешения) — прямо переносимый и ценный.**

### 3.1. Обобщённая архитектура примирения на базе паттернов MegaMemory (предложение, не существующее в проекте)

Сохранить из MegaMemory:

1. **Конфликт-как-данные**: variant-записи с lineage-полями (`merge_group`-UUID, `source`-метка, `needs_merge`) в основной таблице — конфликт виден всем агентам через обычный retrieval.
2. **Цикл**: detect → expose (`list_conflicts`) → resolve с обязательным `resolved`-контентом + `reason` → консолидированный узел с чистым ID + перегенерация эмбеддинга.
3. **`--keep both`-семантика**: конкурирующие выводы остаются в графе как легитимные варианты, а не «проигравший удалён».

Добавить (в SuperAgents OS, поверх Wiki-Brain — её механизмы уже есть):

1. **Детекция по смыслу, а не по ID:** кандидаты пар — через существующие WikiContradictionDetector (rule-based) + embeddings similarity (EmbeddingsService) + дедуп-правила lint `duplicate-entity`; конфликт поднимается, когда семантическая близость высока, а контент расходится.
2. **Провенанс первого класса:** в variant — `agentId` (у OS уже есть в MemoryEntry), `sourceId/sha256` (Wiki-Brain sources), цитаты-выдержки (отсутствует и в OS — заимствовать идею quote/quote_verified из Kompl).
3. **Взвешивание:** confidence = f(дата источника, число подтверждающих юнитов, owner-вердикт) — у OS есть importance и decay — соединить.
4. **Синтез-агент (шаг resolve):** `resolve_conflict`-контракт MegaMemory («проверь против источника, напиши истинный summary, обоснуй») — идеальный промпт для Synthesis-модуля OS; результат — KnowledgeUnit kind='decision' со ссылкой на обе исходные версии.
5. **История:** resolved-узел хранит lineage (`resolvedFrom: [unitA, unitB]`), оригиналы помечаются superseded, но не удаляются (в отличие от hard-delete MegaMemory) — «сохранить оригинальные доказательства» из ТЗ.
6. **Human/агент-review:** owner_verdict-гейт поверх (HITL SuperAgents OS).

Детали внедрения в архитектуру OS (Dexie-таблица, EventBus-события, DI) — в [MEGAMEMORY_INTEGRATION_ROADMAP.md](MEGAMEMORY_INTEGRATION_ROADMAP.md), Phase 2.
