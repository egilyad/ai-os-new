# MegaMemory — Technical Facts

**Метод:** каждый факт верифицирован чтением исходников клона [0xK3vin/MegaMemory](https://github.com/0xK3vin/MegaMemory) `main` @ `e0bb3c2` (2026-05-02). Формат: факт → файл:строка. В конце — ограничения и непроверённые допущения.

---

## 1. Идентификация и метаданные

| Факт                        | Значение                                                                                                                 | Источник              |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------ | --------------------- |
| Версия                      | **1.6.2** (package.json, тег v1.6.2)                                                                                     | package.json:4        |
| npm-пакет                   | `megamemory`, ESM, bin: megamemory → dist/index.js                                                                       | package.json          |
| Лицензия                    | MIT                                                                                                                      | LICENSE, package.json |
| Автор                       | 0xK3vin (все версии); внешний контрибьютор mikaelj (PR #2, #4, #10: эмбеддинг-фиксы, get_concept)                        | git log               |
| История                     | 54 коммита, 2026-02-05 (первый) → 2026-05-02 (v1.6.2); 15 тегов: v1.0.0…v1.6.2                                           | git log, git tag      |
| Активность после 2026-05-02 | не наблюдается в окне клона (depth-50)                                                                                   | git log               |
| Размер                      | 44 файла (без .git), 7 395 строк TS/HTML/MD; ядро src/ ≈ 4 200 строк, из них тесты 3 399                                 | find, wc              |
| Node                        | ≥18 (engines)                                                                                                            | package.json          |
| Зависимости runtime         | ровно 4: @modelcontextprotocol/sdk ^1.12.1, @xenova/transformers ^2.17.2, libsql ^0.5.22, zod ^3.24.2, picocolors ^1.1.1 | package.json:33-37    |
| CI                          | .github/workflows/publish.yml: npm ci → **npm test** → build → `npm publish --provenance` (по release)                   | publish.yml           |

## 2. Ключевые версии истории (git log)

| Дата          | Версия/коммит | Что                                                                                                       |
| ------------- | ------------- | --------------------------------------------------------------------------------------------------------- |
| 2026-02-05    | v1.0.0        | первый коммит: MCP-сервер + web-эксплорер                                                                 |
| 2026-02-06    | v1.0.1        | **better-sqlite3 → libsql** (zero-compilation installs); /save-memory; merge tooling + AI resolution flow |
| 2026-02-08/09 | v1.1.x        | PR #2 (эмбеддинг-размерности), PR #4 (errors display); semantic search в эксплорере; init→install         |
| 2026-02-10    | v1.3.x-line   | Cytoscape → **d3-force+Canvas**; SSE live; timeline                                                       |
| 2026-02-11    | v1.3.2/3.3    | timeline + stats + список roots-оптимизация                                                               |
| 2026-02-12    | —             | fix: ArrayBuffer→Buffer для libsql (PR #5); merge round-trip тест                                         |
| 2026-03-02    | v1.4.1        | JSONC-парсинг конфигов; промпт «from suggestive to **mandatory**»                                         |
| 2026-03-03    | v1.5.0        | **SQLite concurrency safety for multi-process MCP access**                                                |
| 2026-03-15    | v1.6.0        | **Codex-цель**; атомарность multi-statement записей                                                       |
| 2026-03-17    | —             | feat(mcp): **get_concept** (PR #10)                                                                       |
| 2026-05-02    | v1.6.1/1.6.2  | multi-process concurrency тесты; empty parent_id fix; «preserve existing user files» при install          |

## 3. Схема данных (src/db.ts, SCHEMA_VERSION=4)

```
nodes: id TEXT PK, name, kind, summary, why, file_refs(JSON-строка), parent_id FK→nodes
       ON DELETE SET NULL, created_by_task, created_at/updated_at datetime('now'),
       removed_at/removed_reason (soft-delete), embedding BLOB(Float32×384),
       merge_group TEXT, needs_merge INT 0/1, source_branch TEXT, merge_timestamp TEXT
edges: id INTEGER PK AUTO, from_id/to_id FK→nodes ON DELETE CASCADE, relation, description,
       created_at + те же 4 merge-поля; v4: UNIQUE(from_id,to_id,relation) + чистка дублей
timeline (v3): seq AUTO, timestamp, tool, params(JSON), result_summary,
               is_write INT, is_error INT, affected_ids(JSON)
Индексов: 11 (nodes) + 5 (edges) + 4 (timeline)
```

- Прагмы: `journal_mode=WAL`, `foreign_keys=ON`, `busy_timeout=5000`, `synchronous=NORMAL` (db.ts:23-26).
- Миграции: `user_version`-прагма, `BEGIN IMMEDIATE` + повторная проверка версии (гонка безопасна) (db.ts:40-70).
- `runInTransaction`: вложенность через `_txDepth`; `runWithRetry(fn, 3)`: SQLITE_BUSY/«database is locked» → backoff `50·2^attempt` мс через `Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,ms)` (db.ts:178-227).
- Атомарные multi-statement: insertNodeAndEdges, softDeleteNode (soft-delete + DELETE рёбер), resolveConflict.
- Восстановления из soft-delete НЕ СУЩЕСТВУЕТ (инструментов/методов нет).
- renameNodeId — используется только в merge/resolve; FK перепривязывается вручную.

## 4. Эмбеддинги (src/embeddings.ts)

- Модель: `Xenova/all-MiniLM-L6-v2` (строка 3), `quantized:true`, **EMBEDDING_DIM=384**; pooling mean + normalize; ленивый синглтон через `pipeline("feature-extraction")`.
- `embed(text)` → Buffer Float32 (1536 байт); пустой текст → throw «Cannot embed empty text»; жёсткая проверка длины буфера (v1.3.x фикс PR #2).
- `embeddingText(name, kind, summary)` = `"{kind}: {name} — {summary}"` (строки 66-73) — why и file_refs НЕ входят в эмбеддинг.
- `cosineSimilarity(a,b)`: ручной dot+norms по Float32Array; mismatch → throw.
- `findTopK`: filter (embedding≠null) → map → sort desc → slice. **Никакого ANN-индекса; O(N) на запрос**; кандидаты — ВСЕ активные узлы (`getAllActiveNodesWithEmbeddings`).
- Первый запуск: скачивание ~23 МБ модели (HF-кэш), далее офлайн.

## 5. MCP (src/index.ts, src/tools.ts)

- `McpServer` + `StdioServerTransport`; name="megamemory"; zod-схемы инлайн.
- 9 инструментов: understand (query, top_k 1–50 def 10), get_concept (id), create_concept (name, kind enum(6), summary, why?, parent_id? (""=omitted, v1.6.2-fix), file_refs?, edges? [{to, relation enum(5), description?}], created_by_task?), update_concept (id, changes {name?,kind?,summary?,why?,file_refs?}), link (from,to,relation,description?), remove_concept (id, reason), list_roots (), list_conflicts (), resolve_conflict (merge_group, resolved {summary, why?, file_refs?}, reason).
- Поведенческие описания: «Call this before starting any task», «Call this at the start of a session», **«Do NOT just pick a side — write the truth»** (index.ts:498).
- Ошибки: `formatError` → `MEGAMEMORY_ERROR: <msg>`, isError:true (tools.ts:24-31).
- Каждый вызов → timeline-запись (is_write/is_error/affected_ids); timeline никогда не валит вызов (timeline.ts try/catch).
- Graceful: SIGINT/SIGTERM → db.close() (index.ts:180-196).
- Прав/permissions/auth: НЕТ. Различения агентов: НЕТ (только created_by_task-строка).

## 6. Merge (src/merge.ts, 551 строка; merge-cli.ts)

- `MergeEngine.merge(left, right, into, {leftLabel?, rightLabel?}) → {clean, conceptConflicts, edgeConflicts, removedClean, mergeGroups[]}`.
- Суффиксы: `::left`/`::right` (константы строк 11-12); canonical = ID без суффикса (`stripMergeSuffix`).
- Идентичность узлов: `nodesAreIdentical` = name+kind+summary+why+parent_id+file_refs(JSON)+removed-статус (строки 56-77); timestamps/embedding/merge-поля игнорируются.
- Рёбра: ключ `from|to|relation|description`; идентичность наборов — множество ключей; v4-UNIQUE защищает от дублей.
- Pass 1 узлы: pre-existing-конфликты переносятся как есть; односторонние → clean; идентичные → дедуп (left-копия); конфликтные → оба варианта с `::left/::right`, merge_group=UUID, needs_merge=1, source_branch=label.
- Pass 2 рёбра: deferred-вставка с ремапом `idRemapping["{originSide}:{to_id}"]` — ребро каждой стороны указывает на вариант **своей** стороны.
- Идемпотентность повторного merge и перенос pre-existing — протестированы (merge.test.ts:478, 507).
- CLI resolve: `--keep left|right|both`; both → новые ID `"{original}-{source_branch}"` (merge-cli.ts:244-257).
- AI-resolve (tools.ts:347-407): base = первый не-removed вариант; транзакция: hard-delete копий → rename base→original → apply resolved → re-embed → clearNode/EdgeMergeFlags. Причина `reason` обязательна.
- **Merge НЕ является семантическим**: только точный ID; embeddings не участвуют; 3-way (общий предок) нет.

## 7. Конкурентность (проверено)

- Тесты процессов: db.concurrency.test.ts (320 строк) — worker-fork: (а) N процессов fresh-open одной пустой БД (миграция под гонкой), (б) N писателей + читатель (60 итераций); в обоих — `PRAGMA integrity_check` = ok, точные счётчики nodes/edges.
- Stress-скрипты: stress-test.js (репродукция issue #8: SQLITE_BUSY, неатомарные deletes, orphaned edges), stress-test-busy.js (длинные транзакции против busy_timeout) — оставлены как ручные скрипты, не в vitest.
- Известные ограничениеи (по коду): lost updates при конкурентном updateConcept (нет version-столбца/optimistic-lock); конфликт-механика НЕ работает online (только оффлайн-merge файлов).

## 8. Тестирование (12 файлов, 154 теста, 3 399 строк)

| Файл                          | Тестов | Что                                                                                                                                                        |
| ----------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| db.test.ts (804)              | 35     | CRUD, миграции v1→v4, soft-delete, rename, FK-каскады                                                                                                      |
| merge.test.ts (769)           | 32     | все merge-сценарии: clean/concept/edge/removal-конфликты, идемпотентность, pre-existing, resolution (keep left/right/both), чистка рёбер, ремап, смешанные |
| timeline.test.ts (494)        | 21     | аудит, bounds/ticks, graph-at                                                                                                                              |
| db.concurrency.test.ts (320)  | 3      | реальные worker-процессы + integrity_check                                                                                                                 |
| conflicts.test.ts (214)       | 5      | list/resolve поверх БД                                                                                                                                     |
| get-concept.test.ts (220)     | 11     | lookup + контекст                                                                                                                                          |
| embeddings.test.ts (135)      | 17     | пустой текст, размерности, Buffer, top-K                                                                                                                   |
| install.test.ts (220)         | 6      | конфиг-цели, JSONC, managed-маркеры                                                                                                                        |
| id-generation.test.ts (56)    | 12     | makeId                                                                                                                                                     |
| error-formatting.test.ts (73) | 8      | formatError                                                                                                                                                |
| create-concept.test.ts (94)   | 4      | валидации                                                                                                                                                  |

- CI-гейт: npm test обязателен перед publish (publish.yml).

## 9. Прочие компоненты

- **web.ts** (791): node:http; эндпоинты GET /, /api/graph, /api/search, /api/stats, /api/events (SSE), /api/timeline/bounds, /api/timeline/ticks, /api/timeline, /api/graph/at (time-travel); порт 4321 default, конфликт → интерактивный выбор.
- **install.ts** (724): цели opencode (opencode.json + AGENTS.md + tool/megamemory.ts + /user-команды), claudecode (~/.claude.json + CLAUDE.md + commands/), antigravity (./mcp_config.json workspace), codex (`codex mcp add` CLI + fallback config.toml + AGENTS.md); JSONC-парсинг; managed-маркер «MegaMemory-managed file. Safe for megamemory install to update.» — чужие файлы не трогаются.
- **plugin/megamemory.ts** (147): OpenCode-tool: 4 действия (overview/query/record/merge) — возвращает текст-инструкции вызова MCP-инструментов (сам данных не пишет); «required, not optional».
- **stats.ts** (170): kinds-breakdown, глубина, средние токены, оценка payload list_roots (check-roots-size.sh — гейт размера).
- **CHANGELOG.md**: единственная запись «1.0.0» при 15 релизах — CHANGELOG не ведётся (история — только в git).

## 10. Известные ограничения (сводка; все — verified отсутствия)

1. Поиск: brute-force O(N), без BM25/ANN; README-заявление «<10k nodes» соответствует архитектуре.
2. Merge: только по точному ID; семантическая дедупликация отсутствует; 3-way нет.
3. Модель: 6 kinds / 5 relations — закрытые enums; расширение = fork.
4. Память: нет importance/confidence/decay/консолидации/автоматического извлечения; противоречивое update — тихая перезапись (история контента не сохраняется).
5. Soft-delete без восстановления; рёбра при soft-delete удаляются физически.
6. Мультиагентность: без владельцев/прав; lost updates возможны; конфликт-механика только оффлайн.
7. Промпт-инъекция не адресована (нет fence-паттернов в описаниях/ответах).
8. Целевые клиенты — 4 (OpenCode, Claude Code, Antigravity, Codex); UI — desktop-web только.
9. Имена/slug — только `[a-z0-9-]`: кириллица выпадает из ID (для OS это ограничение паттерна makeId — нужен транслит).
10. Один проект = одна БД (CWD); пространство проектов/тем отсутствует.

## 11. Непроверенные допущения (честно)

1. **Производительность runtime** (латентность understand при 10k узлов, длительность merge на больших БД) — не измерялась; в репо бенчмарков нет; никаких цифр в отчётах — наших — нет.
2. **Качество эмбеддингов на русском тексте** (MiniLM многоязычен ограниченно) — не тестировалось в репо; для OS это отдельная проверка.
3. **npm-download-статистика** — не снималась (не нужна решению).
4. **Пост-2026-05-02 активность** — окно клона depth-50; возможно, есть более новые коммиты вне окна (все выводы — для e0bb3c2).
5. **Поведение OpenCode с плагином** — код плагина прочитан; фактическое поведение скилл-обёртки в OpenCode runtime не гонялось.
6. **SQLite-«монster»-сценарии** (сотни процессов) — вне stress-тестов репо; заявляем только проверенное: 4+ процесса green.

## 12. Файл ↔ роль (навигация для OpenCode-агента)

| Файл                        | Роль                                                                                    |
| --------------------------- | --------------------------------------------------------------------------------------- |
| src/index.ts                | CLI-роутер + регистрация 9 MCP-инструментов (zod-схемы, descriptions, timeline-обёртки) |
| src/tools.ts                | хендлеры + makeId + buildNodeWithContext + formatError                                  |
| src/db.ts                   | KnowledgeDB: схема v4, WAL, retry, транзакции, весь CRUD/граф/конфликты                 |
| src/merge.ts                | MergeEngine: два прохода, суффиксы, ремап                                               |
| src/merge-cli.ts            | merge/conflicts/resolve CLI                                                             |
| src/embeddings.ts           | MiniLM-ONNX, cosine, findTopK                                                           |
| src/types.ts                | Node/Edge/Conflict/MergeResult + input/output                                           |
| src/timeline.ts             | createTimelineLogger (аудит)                                                            |
| src/web.ts + web/index.html | эксплорер + time-travel                                                                 |
| src/install.ts              | 4 цели установки, JSONC, managed-маркеры                                                |
| plugin/megamemory.ts        | OpenCode-скилл (промпт-обёртка)                                                         |
| commands/*.md               | /bootstrap-memory, /save-memory протоколы                                               |
| scripts/stress-test*.js     | ручные стресс-репродукции                                                               |
