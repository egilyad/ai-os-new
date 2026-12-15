# MegaMemory — MCP & Agent Interoperability

**База:** клон v1.6.2 @ `e0bb3c2`; `src/index.ts` (регистрация), `src/tools.ts` (хендлеры), `plugin/megamemory.ts`, `src/install.ts`, `src/web.ts`. Отвечает на ТЗ §9 (MCP-инструменты, OpenCode, конкурентность) и §10 (БД и конкурентность).

---

## 1. Реестр инструментов (все 9, verified)

Сервер: `McpServer` из `@modelcontextprotocol/sdk ^1.12.1`, **stdio-транспорт** (`StdioServerTransport`), name=`megamemory`. Zod-валидация входа, JSON-выход (`JSON.stringify(result, null, 2)`).

| #   | Инструмент         | Вход (zod)                                                                                                                                      | Читает/пишет | Возвращает                                                                                     | Ключевая деталь                                                                         |
| --- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| 1   | `understand`       | `query: string` (обяз.), `top_k: int 1–50, default 10`                                                                                          | читает       | `{matches: NodeWithContext[]}` — до 50 матчей с similarity + children + edges(in/out) + parent | семантический поиск; рекомендован «before any task»                                     |
| 2   | `get_concept`      | `id: string`                                                                                                                                    | читает       | NodeWithContext                                                                                | точный lookup (v1.6.0, PR #10); «unlike understand — exact ID matching»                 |
| 3   | `create_concept`   | `name, kind(enum6), summary` (обяз.), `why?, parent_id?, file_refs?: string[], edges?: [{to, relation(enum5), description?}], created_by_task?` | **пишет**    | `{id, message}`                                                                                | slug-ID; дубликат → ошибка «Use update_concept»; атомарно узел+рёбра; эмбеддинг автоген |
| 4   | `update_concept`   | `id` + `changes: {name?, kind?, summary?, why?, file_refs?}`                                                                                    | **пишет**    | `{message}`; «No changes applied» при пустом patch                                             | эмбеддинг перегенерится при name/summary-change; не действует на removed                |
| 5   | `link`             | `from, to, relation(enum5), description?`                                                                                                       | **пишет**    | `{message}` + edge#N                                                                           | оба конца обязаны существовать; дубль → сообщение, не ошибка                            |
| 6   | `remove_concept`   | `id, reason: string` (обяз.)                                                                                                                    | **пишет**    | `{message}`                                                                                    | soft-delete; рёбра физически удаляются; повтор → «already removed»                      |
| 7   | `list_roots`       | —                                                                                                                                               | читает       | `{roots: [{id, name, kind, summary, children[]}]}` + `hint?` при пустом графе                  | ориентация на старте сессии                                                             |
| 8   | `list_conflicts`   | —                                                                                                                                               | читает       | `{conflicts: ConflictGroup[]}`                                                                 | только merge-конфликты (needs_merge=1); полные обе версии + рёбра + removed-статусы     |
| 9   | `resolve_conflict` | `merge_group: UUID`, `resolved: {summary (обяз.), why?, file_refs?}`, `reason: string` (обяз.)                                                  | **пишет**    | `{message}`                                                                                    | транзакция: delete-копий → rename → apply → re-embed → сброс флагов                     |

**Описание-промпты** каждого инструмента — поведенческие: «Call this before starting any task», «Do NOT just pick a side — write the truth», «Call this at the start of a session». Это проверенная тактика MegaMemory: контракт использования зашит в tool-descriptions, а не только в AGENTS.md.

## 2. Ошибки

Единый формат (`formatError`, tools.ts:24-31): `{content: [{type:"text", text: "MEGAMEMORY_ERROR: <msg>"}], isError: true}` — машинно-различимый префикс, агент может ветвиться. Все ошибки ловятся per-tool; сервер не падает. Каждое выполнение логируется в timeline с is_error и result_summary = текст ошибки. Тесты: error-formatting.test.ts (8 кейсов, включая не-Error объекты).

## 3. Права и безопасность

- **Разрешений нет вообще**: ни per-tool permissions, ни auth, ни read-only-режима. Любой подключённый MCP-клиент получает полный write-доступ. Разграничение в SuperAgents OS (permission-класс `tool:mcp`, HITL-гейты, KeyVault) — MegaMemory этого не имеет и не претендует (модель доверия: «твой агент на твоей машине»).
- **Различение «моё vs общее» отсутствует**: нет полей владельца; `created_by_task` — свободная строка о задаче, не идентичность агента. Два агента в одной БД неразличимы post factum (кроме анализа timeline-params).
- **Промпт-инъекция**: неадресована (нет fence-паттернов, нет предупреждений в tool-descriptions — в отличие от Kompl). Контент summary/why вставляется в ответы as-is.
- **Сеть**: единственный сетевой контакт — первый запуск (скачивание модели с HuggingFace). Эксплорер `serve` — localhost-HTTP без auth (порт 4321, конфликт-промпт) — предназначен для человека, не для доступа агентов.
- **Файлы**: `file_refs` — строки без верификации существования путей (агент может записать несуществующий путь — не проверяется).

## 4. Конкурентный доступ и мультисессииость (ТЗ §9-10)

**Модель:** N процессов × 1 файл SQLite. Реальные гарантии (все — в коде и тестах, не предположения):

1. **WAL** → читатели не блокируют писателя (web-эксплорер может жить параллельно MCP-сессии; тест writers+reader это репит).
2. **busy_timeout=5000 + runWithRetry (3 попытки, backoff 50/100/200 мс)** на `SQLITE_BUSY`/`database is locked` — один писатель за раз, остальные ждут.
3. **BEGIN IMMEDIATE** на миграциях и всех составных операциях (получение write-лока до первой записи — срезает deadlock-окна).
4. **Атомарные multi-statement операции** (v1.6.0, коммит «make multi-statement DB writes atomic»): insertNodeAndEdges, softDeleteNode(+delete рёбер), resolveConflict — «узел наполовину с рёбрами» невозможен.
5. **Миграции под гонкой**: повторная проверка версии под acquired lock; параллельный fresh-open N процессов на пустой БД — тест-green с integrity_check=ok.

**Что НЕ решается (честно, против «WAL решает всё»):**

- **Длительные write-транзакции** → другие процессы упираются в busy_timeout: stress-test-busy.js прямо репродуцирует SQLITE_BUSY при длинных транзакциях (issue #8). Дисциплина коротких транзакций — на совести кода; гарантии «любая нагрузка» нет.
- **Потерянные обновления (lost updates) на уровне логики**: два агента читают узел, оба update_concept с разными summary → последний выигрывает молча (READ-COMMITTED-мир: нет optimistic locking/version-столбца). Для мультиагентных write-сценариев это главная дыра — SQLite-уровень цел, семантика — нет.
- **Merge конфликтов в реальном времени нет**: конфликт-механика включается только при оффлайн-merge файлов БД; два агента, пишущие в одну БД, никогда не получат `::left/::right` — только lost update.
- **Тайм-линия под конкурентностью**: аудит пишется best-effort (никогда не валит вызов) — при аврале возможны пропуски записей.

**Вывод для SuperAgents OS:** безопасное мультиагентное использование MegaMemory = несколько читателей + один писатель за окно, или оффлайн-merge. Для OS это подтверждает правильность её собственного дизайна (EventBus-сериализация, ITransaction) и подсказывает паттерн: **писатели должны идти через очередь OS, а не «все в файл напрямую»**.

## 5. OpenCode-интеграция (ТЗ §9 — подробно)

Установщик `megamemory install --target opencode` (install.ts):

1. **MCP-сервер** → `~/.config/opencode/opencode.json`: блок `local`-сервера, command=`megamemory` (глобальный bin) или `node <entry>` — с `$schema: "https://opencode.ai/config.json"`.
2. **Инструкции** → `~/.config/opencode/AGENTS.md` (глобальный): правило «list_roots на старте, understand перед задачей, create/update после».
3. **Плагин-скилл** → `~/.config/opencode/tool/megamemory.ts`: OpenCode-tool с 4 действиями (overview/query/record/merge), каждое возвращает текст-подсказку КАК вызывать MCP-инструменты (сам плагин данных не касается — это промпт-обёртка, вызывающая megamemory:*-инструменты). Ключевой принцип: «**This is required, not optional**».
4. **Команды** → `/user:bootstrap-memory`, `/user:save-memory`.

Безопасность установки: JSONC-парсинг (комментарии не ломают конфиг, v1.4.1-fix); «MegaMemory-managed file»-маркер — файлы без маркера никогда не перезаписываются (v1.6.2-fix «preserve existing user files»); failed read → никакого write.

Аналогичные цели: claudecode (`~/.claude.json` + `~/.claude/CLAUDE.md` + `commands/`), antigravity (`./mcp_config.json` в workspace), codex (`~/.codex/config.toml` через `codex mcp add` CLI + fallback, + `~/.codex/AGENTS.md`).

**Может ли MegaMemory стать общей памятью для OpenCode-агентов SuperAgents OS?** Технически — да (несколько OpenCode-инстансов = несколько stdio-процессов к одной БД; конкурентность механически безопасна, см. §4; одинаковый CWD → общая БД). Практически — **не нужно и вредно для нашей архитектуры**: (а) дублирует memory-mcp-server и Wiki-Brain OS вторым изолированным хранилищем (запрет ТЗ); (б) у OS уже есть MCP-инструменты wiki.search/read_page/graph_query/add_knowledge_unit — агент OpenCode через SuperAgents OS получает больше; (в) lost-update-семантика без ownerAgentId не выдерживает мультиагентного write; (г) концепт-модель беднее KnowledgeUnit. Правильное использование опыта MegaMemory для OpenCode — **перенести контракт дисциплины**: обязательный цикл «read-before-work, write-after-work» + поведенческие tool-descriptions + `/save-memory`-протокол в инструкцию wiki-инструментов OS (см. ROADMAP Phase 1).

## 6. Web-эксплорер и телеметрия (кратко)

`web.ts` (791 строка, node:http, без фреймворков): GET `/` (SPA из web/index.html — 2133 строки, d3-force+Canvas), `/api/graph` (узлы+рёбра+статистика), `/api/search?q=` (семантический, тот же brute-force), `/api/stats`, `/api/events` (SSE — live-обновления при изменениях), `/api/timeline/{bounds,ticks}` + `/api/graph/at?ts=` (time-travel: граф на момент времени по timeline-аудиту). Timeline-аудит (v1.3.2) — единственный «телеметрический» слой: локальный, полный, без ротации.
