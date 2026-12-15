# MegaMemory — Architecture Analysis

**База:** клон [0xK3vin/MegaMemory](https://github.com/0xK3vin/MegaMemory) `main` @ `e0bb3c2` (2026-05-02), v1.6.2. Все пути — от корня репозитория. 44 файла, 7 395 строк (TS/HTML/MD).

---

## 1. Структура репозитория

```
MegaMemory/
├── package.json              # v1.6.2; ESM ("type": "module"); bin: megamemory → dist/index.js
├── CHANGELOG.md              # единственная запись: 1.0.0 (при 15 git-тегах — CHANGELOG ведётся нестрого)
├── README.md                 # 253 строки; заявленное «9 tools» (факт: 9 в коде v1.6.2 ✓)
├── src/
│   ├── index.ts        542   # CLI-роутер + регистрация 9 MCP-инструментов (zod-схемы в строках)
│   ├── tools.ts        410   # 9 хендлеров + makeId + buildNodeWithContext + formatError
│   ├── db.ts           917   # KnowledgeDB: libsql, схема v4, миграции, транзакции, retry, CRUD
│   ├── embeddings.ts   122   # MiniLM-ONNX, cosine, findTopK
│   ├── merge.ts        551   # MergeEngine: 2 прохода, ::left/::right, ремап рёбер
│   ├── merge-cli.ts    296   # CLI: merge/conflicts/resolve (--keep left|right|both)
│   ├── types.ts        221   # Node/Edge/ConflictGroup/MergeResult + input/output типы
│   ├── install.ts      724   # инсталлятор opencode/claudecode/antigravity/codex
│   ├── web.ts          791   # HTTP-эксплорер: /api/graph, /api/search, /api/events (SSE), /api/timeline*
│   ├── cli-utils.ts    203   # цвета (picocolors), промпты, validatePort
│   ├── stats.ts        170   # аналитика: kinds, глубина, avg tokens, payload list_roots
│   ├── timeline.ts      36   # createTimelineLogger: аудит всех вызовов
│   └── __tests__/     3399   # 12 файлов, 154 теста (vitest)
├── plugin/megamemory.ts 147  # плагин OpenCode: skill-описание + 4 действия (overview/query/record/merge)
├── commands/                  # /user:bootstrap-memory (48 стр.), /user:save-memory (84 стр.)
├── web/index.html      2133   # d3-force + Canvas, поиск, timeline-scrubber
├── scripts/                   # stress-test.js, stress-test-busy.js, check-roots-size.sh
├── .github/workflows/publish.yml  # npm publish по release, npm test как гейт
└── assets/                    # SVG-диаграммы архитектуры
```

**Зависимости (всего 4 runtime):** `@modelcontextprotocol/sdk ^1.12.1`, `@xenova/transformers ^2.17.2` (ONNX-эмбеддинги), `libsql ^0.5.22` (SQLite без нативной компиляции — сознательная замена better-sqlite3 в v1.0.1 ради «zero-compilation installs»), `zod ^3.24.2`, `picocolors`. Dev: vitest 4, tsx, typescript 5.7. Node ≥18.

## 2. Топология: один процесс, одна БД, stdio

```
OpenCode / Claude Code / Antigravity / Codex
        │ spawn stdio (без аргументов)
        ▼
megamemory (McpServer) ──► KnowledgeDB ──► .megamemory/knowledge.db (SQLite/libsql, WAL)
        │                        │
        │  lazy: pipeline("feature-extraction") — ONNX-модель ~23 МБ (кэш HF, первый запуск)
        ▼                        ▼
   timeline-таблица         web-эксплорер (opt-in, megamemory serve :4321) — отдельный процесс,
                            читает ту же БД; SSE /api/events для live-обновлений
```

- **MCP-сервер и CLI — один бинарник** (`src/index.ts`: switch по `process.argv[2]`; без аргументов → MCP-режим, `MEGAMEMORY_DB_PATH` или CWD-путь).
- **Эксплорер — второй процесс к той же БД** (WAL позволяет читателю жить параллельно писателю; это же доказывают concurrency-тесты).
- Никакого сервера-демона: каждый MCP-клиент порождает свой процесс; синхронизация — исключительно через SQLite-локи.

## 3. Хранение: SQLite через libsql

**Схема v4** (`src/db.ts`, `SCHEMA_VERSION=4`, `user_version`-прагма):

| Таблица         | Поля (ключевые)                                                                                                                                                                                                                                                                  | Комментарий                                                                                                            |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `nodes`         | id TEXT PK, name, kind, summary, why, file_refs (JSON), parent_id (FK nodes ON DELETE SET NULL), created_by_task, created_at/updated_at (datetime('now')), removed_at/removed_reason (soft-delete), **embedding BLOB**, merge_group, needs_merge, source_branch, merge_timestamp | 11 индексов: parent, kind, removed_at, merge_group, needs_merge                                                        |
| `edges`         | id INTEGER PK AUTO, from_id/to_id FK nodes **ON DELETE CASCADE**, relation, description, created_at, merge_group, needs_merge, source_branch, merge_timestamp                                                                                                                    | индексы from/to/relation/merge_group/needs_merge; **v4: UNIQUE(from_id,to_id,relation)** + очистка дублей при миграции |
| `timeline` (v3) | seq AUTO, timestamp, tool, params (JSON), result_summary, is_write, is_error, affected_ids (JSON)                                                                                                                                                                                | полный аудит вызовов                                                                                                   |

**Надёжность и конкурентность (проверено тестами):**

- WAL + `foreign_keys=ON` + `busy_timeout=5000` + `synchronous=NORMAL` (`db.ts:23-26`).
- `migrate()`: `BEGIN IMMEDIATE` → повторная проверка версии (гонка двух процессов, мигрирующих одновременно, безопасна) → ROLLBACK при ошибке (`db.ts:40-70`).
- `runInTransaction`: `_txDepth` для вложенности; реальная транзакция `BEGIN IMMEDIATE … COMMIT/ROLLBACK` обёрнута в `runWithRetry` (3 попытки, backoff 50·2^n мс через `Atomics.wait` — честный sleep в синхронном коде) на `SQLITE_BUSY`/`database is locked` (`db.ts:178-227`).
- `db.concurrency.test.ts` (320 строк): **worker-процессы** (`db-worker.ts`, fork с общим временем старта) — (а) одновременный fresh-open + миграция общей БД; (б) N писателей + читатель 60 итераций; в конце `PRAGMA integrity_check` = ok. Добавлено в v1.6.1 («test(db): add multi-process concurrency coverage», 2026-05-02) после issue #8 (stress-репродукция SQLITE_BUSY в `scripts/stress-test*.js`).
- Атомарность multi-statement операций: `insertNodeAndEdges`, `softDeleteNode` (soft-delete + физический DELETE рёбер в одной транзакции, `db.ts:361-379`), `resolveConflict` (в tools.ts: runInTransaction: hard-delete копий → rename → update → сброс флагов).
- Graceful shutdown: SIGINT/SIGTERM → `db.close()` (`index.ts:180-196`).

**Ограничения хранения:** одна БД = один проект; путь от CWD (запуск из другой директории = другая память); embedding хранится как BLOB Float32 (384×4 = 1536 байт/узел); жёсткой квоты нет.

## 4. Data flow: цикл «understand → work → update»

1. **Старт сессии:** `list_roots` (`db.getRootNodes` — nodes с parent_id IS NULL и removed_at IS NULL + дети по имени) → ориентация + hint при пустом графе («Run /user:bootstrap-memory»).
2. **Перед задачей:** `understand {query, top_k≤50}` → `embed(query)` → `getAllActiveNodesWithEmbeddings()` → brute-force `findTopK` → для каждого топ-матча `buildNodeWithContext` (children 1 уровень, исходящие+входящие рёбра, родитель, similarity) — **один ответ = граф-соседство**, агент не делает follow-up запросов. Альтернатива — `get_concept {id}` точный lookup.
3. **После задачи:** `create_concept` (slug-ID `makeId`, генерация эмбеддинга `"{kind}: {name} — {summary}"`, вставка узла+рёбер атомарно) / `update_concept` (patch полей; эмбеддинг перегенерируется при изменении name/summary; update игнорирует removed-узлы) / `link` (UNIQUE-тройка; повтор — сообщение, не ошибка) / `remove_concept` (soft-delete с обязательной reason; рёбра физически удаляются).
4. **Merge-цикл (после git-дивергенции):** CLI `megamemory merge a.db b.db --into out.db` → конфликты в данных → агент через `list_conflicts` видит группы → `resolve_conflict {merge_group, resolved{summary,why,file_refs}, reason}` → базовый узел переименовывается в чистый ID, копии hard-delete, флаги сбрасываются. Человек может вместо этого `--keep left|right|both`.
5. **Аудит:** каждый вызов инструмента пишется в `timeline` (is_write/is_error/affected_ids); web-эксплорер позволяет «проиграть» историю (`/api/graph/at` — состояние графа на timestamp) — уникальная для проектов такого класса функция time-travel-просмотра.

## 5. Компоненты: назначение, интерфейсы, ограничения

| Компонент                    | Публичный интерфейс                                                                                                                                                                                                                                                                                                                                                                                                     | Вход/выход                                                                                                    | Обработка ошибок                                                                                              | Ограничения                                                                                                  |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `KnowledgeDB` (db.ts)        | CRUD: insertNode(+AndEdges), getNode(IncludingRemoved), updateNode, softDeleteNode, insertEdge, deleteEdge; граф: getChildren, getOutgoing/IncomingEdges, getParent, getRootNodes; поиск: getAllActiveNodesWithEmbeddings; merge: getConflictNodes/Edges, getNodesByMergeGroup, clearNode/EdgeMergeFlags, renameNodeId, hardDeleteNode, insertNodeRaw/insertEdgeRaw; timeline: insertTimelineEntry, getTimeline*; stats | NodeRow/EdgeRow (raw SQLite-типы)                                                                             | retry на BUSY; транзакции ROLLBACK                                                                            | одна БД на процесс; renameNodeId — ручной SQL (v4 UNIQUE-индекс на edges защищает от дублей)                 |
| `MergeEngine` (merge.ts)     | `merge(leftPath, rightPath, outputPath, {leftLabel, rightLabel}) → MergeResult {clean, conceptConflicts, edgeConflicts, removedClean, mergeGroups[]}`                                                                                                                                                                                                                                                                   | две БД → третья                                                                                               | исключения наверх (CLI печатает)                                                                              | только ID-совпадение; без семантики; обе стороны читаются целиком в память                                   |
| `embeddings` (embeddings.ts) | `embed(text)→Buffer`, `embeddingText(name,kind,summary)→str`, `cosineSimilarity(a,b)`, `findTopK(q,candidates,k)`, `initializeEmbeddings()`, `EMBEDDING_DIM=384`                                                                                                                                                                                                                                                        | текст → 1536-байт BLOB                                                                                        | пустой текст → throw; проверка размерности                                                                    | brute-force; модель — синглтон; кириллица → MultiQA-модель MiniLM поддерживает, но качество не тестировалось |
| `tools` (tools.ts)           | 9 хендлеров (understand…resolve_conflict)                                                                                                                                                                                                                                                                                                                                                                               | zod-валидированные input-типы → JSON-выходы                                                                   | `formatError`: `MEGAMEMORY_ERROR: <msg>`, isError:true — агенту легко парсить                                 | duplicate-ID → ошибка «Use update_concept»; несуществующий parent → ошибка                                   |
| `timeline` (timeline.ts)     | `log(entry)`                                                                                                                                                                                                                                                                                                                                                                                                            | все вызовы MCP                                                                                                | try/catch — аудит никогда не валит инструмент                                                                 | нет cleanup/ротации                                                                                          |
| `web` (web.ts)               | GET /, /api/graph, /api/search, /api/stats, /api/events (SSE), /api/timeline/{bounds,ticks}, /api/graph/at                                                                                                                                                                                                                                                                                                              | JSON                                                                                                          | 404 fallback                                                                                                  | без авторизации — локальный инструмент                                                                       |
| `install` (install.ts)       | `runInstall(args)`; цели opencode/claudecode/antigravity/codex                                                                                                                                                                                                                                                                                                                                                          | правка opencode.json / ~/.claude.json / mcp_config.json / config.toml + AGENTS.md/CLAUDE.md + plugin/commands | JSONC-парсинг (комментарии не ломают); «MegaMemory-managed file»-маркер — чужие файлы не трогает (v1.6.2 fix) | глобальные конфиги пользователя                                                                              |
| `plugin/megamemory.ts`       | tool({action: overview\|query\|record\|merge, ...})                                                                                                                                                                                                                                                                                                                                                                     | инструкции-хинты, сам MCP вызывает агент                                                                      | —                                                                                                             | это не код памяти, а промпт-надстройка                                                                       |

**Паттерны, достойные переиспользования (verified):**

1. **Конфликт как данные**: `::left/::right`-варианты + merge_group + needs_merge в самой таблице — конфликт видим любой сессией/агентом, resolution — отдельная транзакция.
2. **Retry с `Atomics.wait`-backoff** для синхронного SQLite-кода — переносится в любой sync-код OS (sql.js).
3. **`MEGAMEMORY_ERROR:`-префикс** — машинно-различимый канал ошибок MCP для агентов.
4. **Slug-ID с префиксом родителя** (`auth/jwt-validation`) — стабильные, человекочитаемые, иерархичные ID без отдельного counter.
5. **Timeline с is_write/affected_ids + time-travel-просмотр** — дешёвый полный аудит.
6. **Managed-file-маркеры** для безопасного overwrite чужих конфигов при установке.

## 6. Тестирование и CI

12 файлов, 154 теста: db.test.ts (35: CRUD, миграции, soft-delete, rename), merge.test.ts (32: чистые merge, конфликт concept/edge/removal, идемпотентность, pre-existing, resolution + чистка рёбер, ремап), timeline.test.ts (21), embeddings.test.ts (17: пустой текст, размерности, Buffer), db.concurrency (3, реальные процессы), conflicts/get-concept/install/id-generation/error-formatting. CI: publish.yml — npm test как обязательный гейт перед `npm publish --provenance`. Coverage-v8 подключён. Практически нет интеграционных тестов MCP-протокола (unit-уровень хендлеров + один smoke в установке).

## 7. Зрелость и история (git, 15 тегов)

2026-02-05 v1.0.0 → v1.0.1 (libsql вместо better-sqlite3) → v1.1.x (web-эксплорер, semantic search в нём) → v1.2.0 (/save-memory) → v1.2.1 (merge tooling + AI resolution) → v1.3.x (timeline + stats + d3-force-визуализация вместо Cytoscape; PR #2/#4 от mikaelj: размерности эмбеддингов, JSONC) → v1.4.1 (JSONC-парсинг, «prompt wording from suggestive to mandatory») → v1.5.0 (SQLite concurrency safety для multi-process MCP, v1.6.0: Codex-цель + атомарность multi-statement writes) → **v1.6.2 (2026-05-02)**: multi-process тесты, empty parent_id, сохранение пользовательских файлов при install. Кривая развития — это история «один автор сделал ядро за неделю (февраль), затем три месяца полировал надёжность и UX» — характерный профиль качественного инструмента-одноцелевика.
