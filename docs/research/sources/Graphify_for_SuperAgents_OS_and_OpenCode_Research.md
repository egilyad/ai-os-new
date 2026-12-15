# Graphify как общая инфраструктура графа знаний для SuperAgents OS и OpenCode

**Технический исследовательский отчёт** · 2026-12-11 · русский · формат: md + pdf
**Метод верификации:** все системы исследованы по исходному коду (shallow-клоны от 2026-12-11): Graphify-Labs/graphify v0.9.129, egilyad/ai-os-new v4.5.0 (SuperAgents OS), sst/opencode v2.5.1 (commit 8847d617). Каждый ключевой факт снабжён ссылкой `файл:строка`. Реализованное отделено от заявленного; числа из чужих бенчмарков помечены как самооценка автора инструмента.

**Маркировка:** `[ФАКТ]` — проверено по коду; `[САМООЦЕНКА]` — цифры из BENCHMARKS.md самого Graphify (не воспроизведено нами); `[ТЕОРИЯ]` — расчётное ожидание, требующее проверки; `[ПРЕДЛОЖЕНИЕ]` — проектная рекомендация.

---

## 1. Executive Summary

**Ультимативный вопрос ТЗ:** может ли Graphify стать универсальным структурным слоем памяти для нескольких ИИ-агентов и проектов, где SuperAgents OS — когнитивная ОС, координирующая источники знаний? **Ответ: да, с оговорками.** Graphify — зрелый (v0.9.129, 270 релизов, 720 тест-файлов, Apache-2.0) офлайн-first генератор графа кода: tree-sitter AST по ~40 языкам без единого LLM-вызова (`--code-only`, $0), стабильные path-derived ID, инкрементальные обновления по manifest+кеши, и три готовых интерфейса потребления — CLI, MCP-сервер (13 инструментов) и обычный `graph.json`. Он дополняет, а не дублирует обе экосистемы: в OpenCode **нет никакого нативного структурного анализа кода** (только ripgrep; LSP-конфиг — пустышка без потребителя в ядре [ФАКТ]), а в SuperAgents OS графы оперируют задачами/решениями/вики, но **не имеют символального уровня** (функции/классы/вызовы). Дублирование — всего ~20% (дерево файлов), остальные ~80% информации для OS новы.

**Ключевые находки:**

1. **Идентификация систем (исправление ТЗ):** настоящий репозиторий SuperAgents OS — `github.com/egilyad/ai-os-new` (v4.5.0); URL из ТЗ `donikgilyad-a11y/ai-os-new-main` **не существует** (git ls-remote: MISSING), а ближайший реальный `donikgilyadov-a11y/ai-os-new-main` — другое приложение (gridpost v0.2.2, Electron, без kernel/wiki-brain). OpenCode: upstream `sst/opencode` v2.5.1, org «Anomaly» (repository-поле указывает на `anomalyco/opencode`); десктоп бандлит собственный CLI — версия установленного приложения может отличаться от checkout [ФАКТ].
2. **Graphify уже имеет первоклассную интеграцию с OpenCode**: команда `graphify opencode install` пишет секцию в AGENTS.md, плагин `.opencode/plugins/graphify.js` (хук `tool.execute.before`) и скилл `SKILL.md` (install.py:1866-1932, 216-219) — сценарий A почти «из коробки».
3. **Минимальная практическая точка интеграции для SuperAgents OS** — новый спутниковый Dexie-DB `aios-code-graph` (повторяя узаконенный паттерн `aios-wiki-brain`/`aios-project-graph`) + in-process MCP-сервер по образцу существующего `WikiBrainMcpServer` (wiki-brain-mcp-server.ts:27-101) + 4-й источник в Graph Studio. Оценка: ~500-700 строк суммарно, без PostgreSQL/Neo4j/Redis, без изменения основной схемы Dexie.
4. **Главные риски:** Graphify — file-based single-writer артефакт (один билдер, читатели read-only); ID нестабильны при переименовании файлов (path-derived, ids.py:64-228); монолитные модули в активном рефакторинге (extract.py 15 593 строки) и частые бампы cache-схемы; самобенчмарки не воспроизведены третьей стороной. Требуется пиннинг версии (`uvx --from graphifyy==0.9.129`).
5. **Мега-граф возможен без слияния систем**: пятиуровневая модель (Code/Project/Topic/Agent/System) поддерживается так: уровень A — нативно Graphify; B и D — нативно SuperAgents OS (16 видов/18 отношений + проекция событий); C — OS Topic Graph + семантические doc-узлы Graphify; E — связующий уровень на базе ProjectGraphProjection + `graphify global` (cross-repo spine). Ничего не нужно объединять в одну БД.

---

## 2. Верифицированная архитектура Graphify (PART 1)

**Репозиторий:** `github.com/Graphify-Labs/graphify`, версия **0.9.129** (pyproject.toml, релиз 2026-12-09), Python 3.11.5–3.14, PyPI-пакет **`graphifyy`** (pyproject.toml:6), лицензия **Apache-2.0** (LICENSE; LICENSE-MIT сохранён только для вкладов до релицензирования — NOTICE). Дистрибутивы: CLI `graphify` и `graphify-mcp` (pyproject.toml:147-149).

### 2.1 Что именно генерирует Graphify

Пайплайн (ARCHITECTURE.md:8): `detect() → extract() → build() → cluster() → analyze → report.generate() → export.to_*()`. **Команды сборки `graphify build` не существует** — полный прогон это `graphify extract <path>` (cli.py:4618), AST-инкрементальный — `graphify update <path>` («no LLM needed», **main**.py:917).

**Артефакты** в `graphify-out/` (переназначается env `GRAPHIFY_OUT`, paths.py:30-53; каталог в .gitignore:16):

- `graph.json` — сам граф (node-link JSON, export.py:386 `to_json`);
- `manifest.json` — per-file `{mtime, ast_hash, semantic_hash}` — база инкрементальности (detect.py:37);
- `cache/ast/v{ver}-s{schema}-g{grammar}/{sha256-контента}.json` и `cache/semantic/[p{prompt-fp}/]` (cache.py:1434-1472);
- `GRAPH_REPORT.md` (cli.py:3644), `graph.html` (cli.py:3678), `GRAPH_TREE.html`, `.graphify_labels.json` (cli.py:3427), `.graphify_analysis.json` (cli.py:3653), `cost.json` — токен-леджер прогона (cli.py:1055-1084), `transcripts/` (transcribe.py:16), экспорты wiki/obsidian.

Защита целостности: `to_json` **отказывается перезаписывать существующий граф меньшим** (silent-shrink guard, export.py:397-498); запись атомарна (export.py:658).

### 2.2 Извлечение: AST, LLM или гибрид?

**Ядро — tree-sitter AST, LLM опционален.** Диспетчер `_DISPATCH` (extract.py:12419-12538) мапит ~110 расширений на экстракторы ~40 языков: Python, JS/JSX/TS/TSX, Go, Rust, Java, C/C++/CUDA, Ruby, C#, Kotlin, Scala, PHP, Swift, Lua, Zig, Elixir, Erlang, Julia, Fortran, Vue, Svelte, Astro, Dart, OCaml, Verilog, SQL, Markdown/MDX, Bash, YAML/HCL и др. Извлечение двухпроходное: per-file AST → корпусное разрешение символов (extract.py:13136-13139; resolution.py 282KB, symbol_resolution.py 48K строк).

**Комментарии-обоснования:** `# NOTE: / # WHY: / # HACK: / # TODO: / # FIXME:` (extract.py:1992) и докстринги (extract.py:2095-2188) становятся узлами `rationale`, связанными `rationale_for` с файлом/символом (extract.py:2118-2149). **ADR/RFC-механизмы нет** — это обычный Markdown-экстрактор (extractors/markdown.py:461-560); формулировка README — опережение [ФАКТ].

**Где LLM:** только (а) семантика docs/PDF/изображений/видео (cli.py:5557+; PDF — pypdf, detect.py:600; видео — faster-whisper, transcribe.py), (б) опциональные имена сообществ — по умолчанию детерминированные имена по хабам (`label_communities_by_hub`, cluster.py:458-482 — это и есть «LLM-free Leiden labels»). Флаг `--code-only` = ноль LLM-вызовов, ноль ключей (cli.py:5015-5031). Бэкенды (llm.py:143-264): claude, kimi, **ollama** (по умолчанию `qwen2.5-coder:7b` @ localhost:11434), gemini, openai-совместимые (OPENAI_BASE_URL — llama.cpp/vLLM/LM Studio), deepseek, azure, bedrock, claude-cli; кастомные — `~/.graphify/providers.json` (llm.py:267-270). **Полностью офлайн** для кода.

### 2.3 Модель графа: узлы, рёбра, форматы

- **Узел** (validate.py:4-7; engine.py:10027-10041): обязательные `{id, label, file_type, source_file}`; `file_type ∈ {code, document, paper, image, rationale, concept}`; у кодовых — `source_location "L<строка>"`, опционально `type` (function/class/method/…), `metadata {namespace, scope_chain}`.
- **Ребро** (engine.py:10042-10056): `{source, target, relation, confidence, source_file}` + `source_location, weight, context, metadata`; `confidence ∈ {EXTRACTED, INFERRED, AMBIGUOUS}` (validate.py:5) — честная маркировка выводных рёбер.
- **23 типа отношений** (канонический список affected.py:12-35): `calls, indirect_call, imports, imports_from, dynamic_import, re_exports, inherits, extends, implements, uses, mixes_in, embeds, defines, contains, references, requires_env, rationale_for, field, method, cites, decorator, return_type` — заявленные README calls/imports/inherits/mixes_in подтверждены.
- **ID** — path-derived (не хэш): `normalize_id` (casefold→NFKC-фикспойнт, ids.py:64-114), `make_id` (:221-228), путь файла сохраняется в стеме (:231-254); коллизии — 12-hex соль через `DeclIdRegistry` (:124-218). **Стабильны между пересборками, пока не меняются пути/имена.**
- **graph.json**: node-link JSON с ключами `nodes, links, hyperedges, directed:false` (⚠️ ловушка: реальное направление — порядок `source→target`; ARCHITECTURE.md:412-418), `graph {schema_version: 1, graphify_version}`, `built_at_commit`. При записи узлы получают `community, community_name, norm_label` (export.py:509-514), рёбра — `confidence_score` (export.py:544-547). Формат версионирован, миграций пока нет (schema_version=1, export.py:202).
- **Масштаб [САМООЦЕНКА]:** ERPNext — 22 620 узлов / 48 710 рёбер / 3 758 файлов (BENCHMARKS.md:171-174); в коде упоминаются графы 367 МБ и 100k узлов (export.py:655-657, serve.py:2071-2072).

### 2.4 Инкрементальные обновления

- `detect_incremental` (detect.py:3450): быстрый путь по `{size, mtime_ns}`, медленный — по хэшу контента; manifest различает `ast_hash`/`semantic_hash` (detect.py:37); защита от stat-гонок по модели git (cache.py:247-327).
- `graphify update` переизвлекает **только изменённые файлы**; `graphify watch` — дебаунс 3.0 с (watch.py:4638), переизвлечение по manifest (watch.py:3418-3447), полная пересборка только при смене lockfile/tsconfig (watch.py:3438-3440). Watch — единственное место с блокировкой (watch.py:1079) → **модель единственного писателя**.
- Кеши: AST — имена по версии+схеме+грамматике; частые бампы схемы кеша (66 на 0.9.129, cache.py:44; 62→66 за декабрь 2026) → апгрейды переизвлекают корпус [ФАКТ-риск]. Семантический кеш намеренно без версионирования ради экономии LLM (cache.py:1436-1444).
- `graphify affected "<узел>"` — обратный обход зоны поражения (affected.py:383) по 23 отношениям с указанием мест вызовов.
- Git-хуки: `graphify hook install` ставит post-commit/checkout/merge/rewrite пересборки (hooks.py:7-14); PreToolUse-хуки для Claude Code (hooks/hooks.json:3-24).

### 2.5 Поверхность запросов: CLI, MCP, навыки

**CLI** (cli.py:2222-2444): `graphify query "q" [--seed X --context C --budget N (2000) --depth 1-6 (2) --no-tests --exclude RE --graph P]`; проекты задают дефолты через `.graphifyrc`; коды выхода 0/3(неоднозначно)/4(нет совпадений). Скоринг — триграмм-префильт + IDF, **без векторов** (serve.py:928-995); санкционированный хук для внешнего ранкера — инъекция `--seed`-узлов (serve.py:2029-2035). Точечные: `path A B` (cli.py:2765), `explain X` (:2959), `section` (:3087), `affected` (:2446), `def/callers/callees/chain/importers/tests/outline` (**main**.py:951-960), `god-nodes`, `cycles`, `diagnose multigraph`.

**MCP-сервер**: `graphify-mcp [graph_path] --transport stdio|http --port --api-key --stateless` (serve.py:4351-4409), **13 инструментов** (serve.py:3393-3595): `query_graph, affected, get_node, get_section, get_neighbors, get_community, god_nodes, graph_stats, shortest_path, import_cycles, list_prs, get_pr_impact, triage_prs`; каждый принимает `project_path` → **один сервер обслуживает много графов** (serve.py:3596-3612).

**Навыки и плагины в репо:** `skills/graphify/SKILL.md` + references; per-host тела `skill-{opencode,codex,claude}.md` как package-data (pyproject.toml:182-189; skill-opencode.md ~51KB). Инсталлятор: `graphify opencode install` → секция AGENTS.md + `.opencode/plugins/graphify.js` + `.opencode/skills/graphify/SKILL.md` (install.py:1866-1932, 216-219, 763-767). Claude/Codex-плагин-манифесты (`mcpServers.graphify` через `uvx --from graphifyy[sql,mcp]==0.9.129 graphify-mcp`), `gemini-extension.json`.

**Cross-repo:** `graphify global add/remove/list/path`, `merge-graphs g1 g2` → `~/.graphify/global-graph.json` — готовый хребет для мега-графа. **Экспорты:** html|wiki|obsidian|svg|graphml|neo4j|falkordb (Cypher).

### 2.6 Затраты [САМООЦЕНКА Graphify]

Сборка кода: **$0 LLM** (--code-only, BENCHMARKS.md:23, 180-186). LOCOMO-ингест ~$1.40 против mem0 $3.48 / supermemory $15.67 (BENCHMARKS.md:101-109). QA по ERPNext: ~140K токенов/запрос против ~20× при контекстной набивке (BENCHMARKS.md:146-150). Леджер прогона — `graphify-out/cost.json`. Хранилище vs размер репо — не опубликовано; единственная точка — ERPNext (выше). Числа не воспроизводились нами и остаются самооценкой.

### 2.7 Зрелость и негативные находки

720 тест-файлов; `test_architecture_doc.py` импортирует каждый символ из ARCHITECTURE.md (документация не дрейфует); 5 CI-workflows; 270 релизов; Windows поддержан (paths.py:95). **Негатив:** (1) монолиты в рефакторинге — cli.py 6 651 строка, extract.py 15 593, serve.py 4 421, watch.py 4 894 (extractors/MIGRATION.md признаёт незавершённость); (2) cache-churn такс при апгрейдах; (3) `directed:false` — повторяющаяся ловушка для внешних потребителей; (4) нет ADR-механики, нет векторов/BM25 в ядре (триграммы+IDF); (5) single-writer: конкурентная запись нескольких агентов не поддерживается API — только атомарная запись+shrink-guard; (6) INFERRED-precision — однодневный аудит 12 рёбер (BENCHMARKS.md:152-165); (7) LSP-функций нет, статические типы ≠ рантайм-истина (ARCHITECTURE.md:118-120, 440-441 честно об ограничениях резолюции: указатели C, template-heavy C++).

---

## 3. Анализ архитектуры SuperAgents OS (PART 2)

**Верифицированный репозиторий:** локальный checkout `repo-superagents` → `github.com/egilyad/ai-os-new`, package.json «4.5.0», 4 492 файла. Все концепции ТЗ подтверждены по коду: React-стек, `src/kernel` → `src/kernel/services` → `src/components/*Panel`, EventBus, Dexie (DEXIE_VERSION_DEFS до v45, schema-versions.ts:19), DI-фазы регистрации (143 phase-файла), AssistantPanel.tsx + assistant-service.ts, WikiBrainPanel, Research Cockpit/дебаты, Project/Topic Graph, OpenCode-мост (`scripts/opencode/*.mjs`, `.opencode/command/*.md`, `opencode.jsonc`).

### 3.1 Критическое различение: «граф как данные» vs «граф как рантайм»

- **graph.json ОС — НЕ рантайм-граф.** `docs/graph.json` — статический артефакт документации репо (генератор scripts/gen-docs-graph.mjs:1-80; 1 677 узлов / 3 040 рёбер; типы article/audit/code/panel/test; конверт `{version, generatedBy, stats, nodes, edges}`). Ни одна панель не читает его на рантайме [ФАКТ].
- **Graph Studio** — read-only vis-network вьюер (VisGraph.tsx, vis-network ^10.1.2) с тремя источниками `project | wiki | navigation` (GraphStudioPanel.tsx:99, 168-174), конфиг в localStorage. Не редактирует граф.
- **GraphService (Pregel)** — рантайм воркфлоу (супер-шаги Promise.all, HITL-пауза; graph-service.ts:342-385), артефакты в основной Dexie (`graphs, graphRuns, graphCheckpoints, graphDecisions`). **Код-граф Graphify — «граф как данные»**, Pregel-рантайм не конкурент, а возможный потребитель.
- **Project Graph** — данные: отдельная Dexie-БД `aios-project-graph` (project-graph-dexie.ts:13-20): `nodes: 'id, projectId, kind, refType, refId, createdAt'`, `edges: 'id, projectId, from, to, relation, validFrom, validTo, createdAt, [from+to]'`. **16 видов узлов** (project-types.ts:138-154), **18 отношений** (:177-195) — та же таксономия переиспользована в wiki knowledgeRelations. Дедуп upsert по projectId+kind+refType+refId (project-graph-service.ts:38-70). Event-driven проекция ProjectGraphProjection подписана на PROJECT_CREATED/TASK_CREATED/WIKI_PAGE_WRITTEN(:249)/`workspace:file:written`(:276).
- **Wiki-Brain** — отдельная Dexie-БД `aios-wiki-brain` v3 (wiki-brain-dexie.ts:29, 48-58): sources/pages/links/issues/wikiEmbeddings/knowledgeUnits/knowledgeRelations; 8 типов страниц; ингест ручной (brain-ingest.tsx:66-101), LLM-анализ (wiki-ingest.service.ts:50-143, sha256-дедуп). Поиск: BM25 (k1=1.2, b=0.75, bm25-service.ts:25) **или** косинус — без фьюжна и реранка (wiki-query.service.ts:20-63). **Orama в wiki-brain НЕТ** — только в memory.worker.ts:5-7. Эмбеддинги — OpenAI-совместимый EmbeddingClient, персистятся в wikiEmbeddings. Графовые операции: `neighbors` (кап 50), `traverse` (BFS ≤4, ≤50 узлов), Louvain-сообщества, similarity (Jaccard + Adamic-Adar).
- **Topic Graph** — третья отдельная БД `aios-topic-graph` (9 таблиц, 9 типов отношений, claims с confidence/status) — **не связана** с wiki/project (topic-graph-dexie.ts:15-17).

### 3.2 Может ли Graphify дополнить, а не дублировать?

**Дублирует (~20%):** файловое дерево (ensureFilePathTree уже строит project→dir→file по `workspace:file:written`, file-tree-projection.ts:21-68) — фильтровать при импорте; конверт `{version, stats, nodes, edges}` docs/graph.json — только конвенция.
**Добавляет (~80%):** символальные узлы AST (функции/классы с file:line) — в ОС их нет вовсе; типизированные кодовые рёбра (calls/imports/inherits) — отношение `depends_on` существует в таксономии, но никогда не наполняется из реального кода; запросы зоны поражения; honest-`confidence` рёбер мапится в `strength 0..1` (project-types.ts:207) как «AST-verified = 1.0».
**Маппинг 8 сущностей ТЗ:** (1) исходная архитектура → узлы `code`+рёбра calls/imports/contains; (2) зависимости сервисов → imports на уровне файлов/модулей; (3) панель↔сервис → graph-рёбра по импортам компонента; (4) способности агентов → уровень D (не Graphify, см. §6); (5) EventBus → как код (calls/publish/subscribe по строкам); (6) документация↔код → rationale-узлы + `cites`/`references` + «documents»-отношение ОС; (7) вики/исследования → связка wiki-page ↔ code-node через ProjectGraph (`connected_to`/`evidence_for`); (8) история реализации → `built_at_commit` + git-хуки Graphify, PR-инструменты MCP.

---

## 4. Анализ архитектуры OpenCode (PART 3)

**Идентификация:** checkout `/home/z/my-project/repo-graphify-alts/opencode` = `github.com/sst/opencode` (repository-поле → `anomalyco/opencode`, org «Anomaly»), ветка dev, **commit 8847d617** (2026-12-11), **версия 2.5.1** (packages/core/package.json:2). **Установленный десктоп бандлит собственный CLI** (OPENCODE_CHANNEL/VERSION; беты читаются `0.0.0-beta-<run>`) и может отличаться от checkout [ФАКТ — как и требовало ТЗ, не отождествляем].

**Структура:** Bun-монорепо; ядро `packages/core` (agent.ts, session.ts, skill.ts, tool.ts, permission.ts, config.ts, mcp/); TUI — TS `packages/tui` и Rust `packages/cli-rs` («does not ship yet»); CLI `packages/cli` (npm `@opencode/cli`); десктоп — **Electron** (electron-vite), спавнит бандленный CLI `serve --service`, рендер — Solid-приложение.

- **Агенты:** `Agent.Info {id, name, model?, system?, instructions, mode primary|subagent|all, permissions}` (schema/agent.ts:23-44); кастомные — `.opencode/agent/*.md` (gray-matter, config/plugin/agent.ts:21-27); встроенные `build/general/explore/plan` + скрытые compaction/title/summary. Сабагент-инструмент называется **`subagent`** (tool/plugin/subagent.ts:17), глубина вложенности по умолчанию 1.
- **Провайдеры:** каталог models.dev-формата с зеркала `models.opencode.ai` + бандленный снапшот (models-dev.ts:851); ollama-плагин (provider/ollama.ts:38-47, 127.0.0.1:11434); fallback-цепочка (model-resolver.ts:687-698).
- **Сессии:** SQLite через drizzle в `~/.local/share/opencode` (session/store.ts:1-16), миграция с v1-JSON.
- **Инструменты/права:** read/edit/write/patch/glob/grep/**shell**/subagent/skill/question/webfetch/websearch/artifact__/session__/machine_*/opencode_read_mcp_resource — инструмента с именем bash/list/tasks нет. Права: `Rule{action, resource, effect: allow|deny|ask}`, last-match-wins (permission/policy.ts:75-106), неизвестное → ask (:133-134), автономные прогоны (schedules) — deny вместо ask (:67-71).
- **Скиллы:** SKILL.md Anthropic-совместимый (name/description/metadata autoinvoke/disable-model-invocation; config/plugin/skill-file.ts:11-16); каталоги `.opencode/skills`, `.agents`, `.claude`, `~/.config/opencode/skills`; описания всех скиллов автойнъятся в системный промпт `<available_skills>` (skill/instructions.ts:18-34), тело грузится по требованию инструментом `skill` — **это и есть модель «переиспользуемый ресурс без постоянной загрузки»**; ≤10 файлов скилла перечисляются агенту.
- **MCP:** `mcp.servers.<name> {type: local, command[]} | {type: remote, url, headers, pool}`; официальный `@modelcontextprotocol/client`; инструменты неймспейсируются `<server>_<tool>` (tool/mcp.ts:28-30); таймауты 30с startup/catalog.
- **Плагины/хуки:** `.opencode/plugin/` или npm; хуки tool `execute.before/after`, session `fork/prompt/context/compaction/experimental.idle` (plugin/effect/session.ts:209-225); команды `.opencode/command/*.md` с `$ARGUMENTS` и inline `!`cmd``.
- **Понимание репо сегодня:** AGENTS.md (глобальный + проектный, CLAUDE.md как fallback, instruction-discovery.ts:43,127-129) + ripgrep-адаптер (ripgrep.ts:14-21). **Нативного структурного анализа НЕТ:** tree-sitter — только подсветка в TUI; LSP-схема — плейсхолдер без потребителя в ядре [ФАКТ]. **Это ровно та дыра, которую закрывает Graphify.**

**Как Graphify улучшает понимание больших репо:** (1) MCP-сервер даёт каждому агенту (build/plan/explore/кастомным) инструменты `graphify_query_graph/affected/shortest_path/...` без какой-либо настройки на уровне агента — инструменты реестровые, не агентские; (2) скилл graphify учит «спрашивать граф до grep»; (3) инкрементальные обновления держат граф актуальным между сессиями. Установленный десктоп получает всё то же — расширения конфигурируются на уровне сервера.

---

## 5. Сравнительная архитектурная диаграмма и общая архитектура знаний (PART 4)

### 5.1 Три системы и потоки данных

```mermaid
flowchart LR
    SRC["Исходный репозиторий (OpenCode / SuperAgents OS / любые проекты)"] --> GF["Graphify: graphify extract / update / watch — tree-sitter AST, --code-only, $0 LLM"]
    GF --> ART["graphify-out/graph.json + manifest.json + cache/"]
    ART --> MCP["graphify-mcp (stdio или http): 13 инструментов query_graph, affected, get_neighbors, shortest_path, get_pr_impact"]
    ART --> CLI["CLI: query / path / explain / affected / god-nodes"]
    MCP --> OC["OpenCode: любой агент (build, plan, explore, кастомные) — инструменты реестровые, ноль настройки на агента"]
    CLI --> OC
    ART --> IMP["Импортёр SuperAgents OS: graph.json → aios-code-graph (новая спутниковая Dexie-БД)"]
    IMP --> OSG["Project Graph / Wiki-Brain / Graph Studio (4-й источник codegraph)"]
    OSG --> ASSIST["AssistantPanel + assistant-service: контекстный слой B «структурный»"]
    OC -. "OpenCode-мост: scripts/opencode, .opencode/command" .-> OSG
```

### 5.2 Пятиуровневая модель мега-графа (A–E)

```mermaid
flowchart TB
    E["E. System Graph — связующий уровень (ProjectGraphProjection ОС + graphify global merge-graphs)"]
    A["A. Code Graph — СИМВОЛЫ, ФАЙЛЫ, ЗАВИСИМОСТИ — нативно Graphify (23 типа рёбер)"]
    B["B. Project Graph — ЗАДАЧИ, РЕШЕНИЯ, ЭТАПЫ, ДОКУМЕНТАЦИЯ — нативно SuperAgents OS (16 видов, 18 отношений)"]
    C["C. Topic Graph — КОНЦЕПЦИИ, ИССЛЕДОВАНИЯ — ОС Topic Graph + семантические doc-узлы Graphify"]
    D["D. Agent Graph — АГЕНТЫ, СКИЛЛЫ, ИНСТРУМЕНТЫ — ОС (агенты как узлы) + mcp_ingest Graphify (.mcp.json → узлы, requires_env)"]
    E --> A
    E --> B
    E --> C
    E --> D
```

**Какие слои Graphify реально поддерживает:** **A — полностью** (ядро продукта); **B — частично** (rationale-узлы, PR-инструменты `list_prs/get_pr_impact/triage_prs`, `built_at_commit`; задачи/этапы — нет, это территория ОС); **C — частично** (семантические узлы docs/papers через LLM-бэкенд; полноценный research-граф — Topic Graph ОС); **D — минимально** (`mcp_ingest.py:1-52` разбирает `.mcp.json`: серверы/команды/env-имена в граф, значения не читает; агентов/скиллов — нет); **E — не поддерживает**, это надстройка: у ОС есть паттерн (ProjectGraphProjection), у Graphify — хребет (`graphify global`, `merge-graphs`). **Вывод: мега-граф строится поверх двух систем без слияния репозиториев и без общей БД** — через стабильные ID (path-derived на уровне A, `projectId+kind+refType+refId` на уровне B) и таблицу соответствия (mapping) в System Graph.

## 6. Модель данных графа (примеры интерфейсов)

**Импортёр Graphify → SuperAgents OS (TypeScript, целевые контракты):**

```typescript
// Спутниковая Dexie-БД aios-code-graph (паттерн aios-wiki-brain, БЕЗ правки основной схемы)
export interface CodeGraphNode {
  id: string; // = graphify node.id (path-derived, стабилен между пересборками)
  projectId: string; // маппинг на ProjectGraph.projectId
  kind: 'symbol' | 'file' | 'community' | 'doc' | 'rationale';
  label: string;
  filePath: string;
  sourceLocation?: string; // "L<line>"
  fileType: 'code' | 'document' | 'paper' | 'image' | 'rationale' | 'concept';
  symbolType?: string; // function/class/method/module/...
  community?: string;
  communityName?: string;
  metadata?: Record<string, unknown>;
  graphifyVersion: string;
  builtAtCommit?: string;
}
export interface CodeGraphEdge {
  id: string;
  from: string;
  to: string;
  relation: string; // 23 типа: calls/imports/inherits/contains/...
  confidence: 'EXTRACTED' | 'INFERRED' | 'AMBIGUOUS';
  sourceFile: string;
  sourceLocation?: string;
  weight?: number;
}
// Схема: nodes 'id, projectId, kind, filePath, *imports, createdAt'
//        edges 'id, projectId, from, to, relation, createdAt, [from+to], [to+from]'
// Импорт: bulkPut в одной транзакции; clearProject(projectId) перед resync;
// фильтр: НЕ импортировать файловые каталоги (дублирует ensureFilePathTree ОС).
```

**Мост в существующие таблицы ОС (Project Graph):** символ-узел → `{kind: 'codebase', refType: 'graphify-symbol', refId: node.id, payload: {...}}` с рёбрами `depends_on` (из imports/calls) и `connected_to`; `confidence EXTRACTED → strength 1.0`, `INFERRED → 0.6` (strength 0..1, project-types.ts:207).

**OpenCode (настройка, без кода):**

```jsonc
// opencode.json — доступ всем агентам сразу, инструменты реестровые
{
  "mcp": {
    "servers": {
      "graphify": {
        "type": "local",
        "command": [
          "uvx",
          "--from",
          "graphifyy[sql,mcp]==0.9.129",
          "graphify-mcp",
          "--transport",
          "stdio",
        ],
      },
    },
  },
  "permissions": [
    { "action": "graphify_*", "resource": "*", "effect": "allow" },
  ],
}
```

**Событийные контракты ОС:** `codegraph:imported {projectId, nodeCount, edgeCount, graphifyVersion}` → ProjectGraphProjection слушает и создает/обновляет `codebase`-узлы; `codegraph:stale {projectId}` при падении `graphify watch`.

## 7. Возможности интеграции и минимальная точка (PART 5)

| Поверхность ОС                     | file:line                                                                                                                               | Интеграция                                                                                                                                                            | Размер         |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| **MCPService.registerLocalServer** | mcp-service.ts:499-507; образец phase72-memory-mcp.ts:23-37; шаблон wiki-brain-mcp-server.ts:27-101 (уже экспортирует wiki.graph_query) | in-process сервер `code.search/code.neighbors/code.paths` над aios-code-graph; ассистент получает инструменты через существующий t-mcp (:669-681) с гейтом `tool:mcp` | ~150-200 строк |
| **Спутниковая Dexie-БД**           | паттерн wiki-brain-dexie.ts:14-17, project-graph-dexie.ts:3-8                                                                           | `aios-code-graph` — не трогает DEXIE_VERSION_DEFS основной БД; bulkPut + clearProject-resync; 50k узлов ≈ 10-20 МБ (квоты IndexedDB достаточны)                       | ~100-150       |
| **AssistantActionRegistry**        | assistant-action-registry.ts:40-63 (группа research)                                                                                    | действие `code.graph` — первый графовый источник контекста ассистента (сегодня только wiki+panels)                                                                    | ~80-120        |
| **GraphStudioPanel source**        | GraphStudioPanel.tsx:99, 134-174                                                                                                        | 4-й источник `'codegraph'` в существующий vis-network-вьюер                                                                                                           | ~40-80         |
| **code-runner-sidecar**            | server/code-runner-sidecar.mjs:15-101, allowlist :35                                                                                    | запуск `graphify extract` из приложения = запись `python` в ALLOWED (сегодня только node); альтернатива — OpenCode-агент запускает сборку                             | ~10-30         |

**Wiki-Brain:** без дублирования — BM25/эмбеддинги ОС остаются для концептуального поиска, Graphify для структурного; санкционированный хук Graphify — инъекция seed-узлов (`--seed`, serve.py:2029-2035): BM25 ОС может скармливать семена в `graphify query` [ПРЕДЛОЖЕНИЕ]. **Orama** — только в memory.worker, не трогаем. **LLMRegistry** не нужен Graphify (code-only). **EventBus** — только уведомления `codegraph:*`; истина в Dexie. **Замена работающей инфраструктуры не требуется** — вся интеграция аддитивная и обратимая.

**Минимальная практическая точка:** OpenCode-сцена A вообще без кода ОС (ниже). Для ОС — тройка `aios-code-graph` + MCP-сервер + GraphStudio-источник: суммарно ~500-700 строк, ноль внешних зависимостей, ноль миграций.

## 8. Сравнение open-source альтернатив (PART 7)

| Проект                                  | Что делает                                                                                | Хранилище                                     | Отношение к Graphify                                                                                |
| --------------------------------------- | ----------------------------------------------------------------------------------------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| **Graphify** v0.9.129                   | AST-граф ~40 языков + docs/PDF/video, 23 рёбра, инкрементальность, CLI+MCP+скиллы, Leiden | graph.json (файл), экспорты neo4j/graphml     | —                                                                                                   |
| **CodeGraphContext (CGC)**              | граф files/symbols/calls/imports/inheritance, CLI+MCP+HTTP-gateway+вьюер                  | SQLite                                        | Конкурент-двойник; у Graphify шире языки/артефакты, у CGC — SQL-запросы                             |
| **GitNexus** (abhigyanpatwari)          | код+история+execution flows через MCP; пишет AGENTS.md/CLAUDE.md                          | (в репо)                                      | Дополняет историей git; Graphify сильнее в AST-типизации                                            |
| **GBrain** (garrytan)                   | общая процитированная память агентов поверх Markdown; MCP/CLI; локально PGLite            | PGLite                                        | Ортогонален: память решений, не структура кода; хорошо стыкуется с Wiki-Brain ОС                    |
| **MegaMemory** (0xK3vin)                | MCP-сервер памяти концептов/архитектуры/решений между сессиями                            | per-project SQLite `.megamemory/knowledge.db` | Ортогонален (концептуальная память)                                                                 |
| **aider repo-map**                      | tree-sitter map репо в промпт (не персистентный граф)                                     | — в промпт                                    | Идея та же; Graphify — персистентная версия с запросами                                             |
| **Memgraph / GraphRAG (MS) / LightRAG** | графовые СУБД / RAG-над-графом                                                            | СУБД / векторные                              | НЕ рекомендованы: замена инфраструктуры (сторонний сервер/Neo4j) без нужды; паттерны уже усвоены ОС |

**Дополнение, а не конкуренция:** CGC/GitNexus — альтернативы той же ниши (выбрать одну); GBrain/MegaMemory — ниша Wiki-Brain; Memgraph/GraphRAG — инфраструктурная замена, отвергнута (ТЗ: не заменять работающее). **Переиспользуемое прямо сейчас:** MCP-сервер Graphify, инсталлятор opencode, git-хуки, `merge-graphs`.

## 9. Дизайн бенчмарков (PART 6)

**Измеренное (рекордированное) — у нас сегодня НЕТ собственных прогонов; всё ниже — план, а единственные опубликованные числа — самооценка Graphify ($0 сборка, ~140K токенов/запрос на ERPNext, LOCOMO $1.40; BENCHMARKS.md).** Протокол (воспроизводимый):

1. **База:** 2 репозитория — SuperAgents OS (4.5k файлов) и opencode (16.6k файлов); каждая задача ×2 режима (без графа: AGENTS.md+ripgrep; с графом: MCP Graphify) ×3 повтора, фиксированная модель/сeed.
2. **Задачи** (8): «где валидируются права в tool-executor?», «какой сервис пишет eventLog?», «что сломается при смене сигнатуры X?» (affected), «найди циклические импорты», «объясни архитектуру модуля Y» (explain), «путь данных от AssistantPanel до Dexie» (path).
3. **Метрики:** токены на ответ (из usage API/TraceService ОС), латентность p50/p95 запроса, precision/recall по эталонным file:line (размеченных вручную заранее), число ложных архитектурных утверждений (LLM-судья по чек-листу), латентность инкрементального обновления после правки 1/10/100 файлов, оверхед хранилища (граф vs размер репо), дрейф точности после 5 серий правок (граф не обновлён vs обновлён).
4. **Ожидания [ТЕОРИЯ]:** снижение токенов на структурные вопросы в разы (по аналогии с самооценкой ×20 Graphify), recall affected выше grep; проверять, не принимать.

## 10. Роадмап (PART 8) — три сценария

**A. Минимальный эксперимент (Graphify ↔ OpenCode, локальный репозиторий)** — сложность: **низкая**, 0-2 дня.
Шаги: (1) `uvx --from graphifyy==0.9.129 graphify extract <repo> --code-only`; (2) `graphify opencode install` (AGENTS.md-секция + плагин + скилл); (3) MCP-вписывание в opencode.json (см. §6); (4) правило permissions allow; (5) `graphify hook install` для авто-обновлений; (6) smoke-тест: `graphify query "permissions"` + вопрос агенту. Затрагиваемые файлы: `opencode.json`, `.opencode/plugins/graphify.js`, `.opencode/skills/graphify/SKILL.md`, `AGENTS.md`, `.git/hooks/*`. Новых сервисов нет. Безопасность: graphify — только чтение кода; MCP-инструменты read-only; python в allowlist не нужен (uvx-сандбокс). Риски: пиннинг версии (частые релизы), таймаут MCP-startup 30с при больших графах. Тесты: 3 вопроса×3 повтора, сравнить токены с/без.

**B. Средняя интеграция (Graphify → SuperAgents OS + Wiki-Brain)** — сложность: **средняя**, 1-2 недели.
Шаги: (1) спутниковая Dexie-БД `aios-code-graph` (schema выше); (2) импортёр graph.json → bulkPut с фильтром файловых каталогов (~250 строк; образец — project-opencodeinfo-seed.ts:107-215); (3) локальный MCP-сервер по шаблону WikiBrainMcpServer (инструменты code.search/neighbors/paths; ~180 строк + phase-файл ~35); (4) действие ассистента `code.graph` (~100); (5) 4-й источник GraphStudio (~60); (6) запуск сборки через OpenCode-агента (команда уже есть в `.opencode/command/`) или code-runner-sidecar c добавлением python; (7) событие `codegraph:imported` → ProjectGraphProjection создаёт `codebase`-узлы с provenance. Затрагиваемое: новый каталог `src/kernel/services/code-graph/`, один phase-файл регистрации, GraphStudioPanel.tsx, assistant-actions.ts. Безопасность: импорт read-only; гейт `tool:mcp`; provenance в payload (graphifyVersion/builtAtCommit). Совместимость: ID path-derived — при переименованиях файлов менять семантику узлов (resync всего проекта); не поднимать основную DEXIE_VERSION. Тесты: идемпотентность импорта ×2, дедуп refId, юнит-маппинг 23 рёбер→18 отношений ОС, e2e «вопрос ассистенту → код-граф».

**C. Продвинутая архитектура (мега-граф A–E, много-проектность)** — сложность: **высокая**, 3+ месяца, по триггерам.
Шаги: (1) System Graph — таблица соответствий graphify-id ↔ projectId/refId (уровень E); (2) `graphify global` + merge-graphs как хребет cross-repo; (3) мост C: семантические doc-узлы → Topic Graph (claims с confidence); (4) мост D: `mcp_ingest` → Agent Graph ОС; (5) ассистентский ретривер с фьюжном: BM25/wiki (концепты) → seeds → graphify query (структура) [ПРЕДЛОЖЕНИЕ — требует A/B]; (6) монитор дрейфа: `graphify watch` + `built_at_commit` vs фактический HEAD; (7) бенчмарки §9 в CI-режиме. Данные: mapping-таблица, provenance-узлы. Безопасность: merge-graphs только read; санкционирование новых источников через CapabilityTrustService. Риски: рассинхронизация пяти слоёв, взрывной рост графа (квоты IndexedDB), семантика INFERRED-рёбер. Тесты: концы-в-концы через все слои, ретеншн-политики, нагрузка 100k узлов.

## 11. Технические риски и ограничения

1. **Single-writer graph.json**: несколько агентов могут читать одновременно, но пишет один процесс; для ОС — единственный билдер (sidecar/OpenCode-агент), консьюмеры read-only [ФАКТ].
2. **ID нестабильны при переименовании путей** (path-derived, ids.py:64-228) → resync проекта вместо точечных патчей; менять перед рефакторингами.
3. **Монолит в рефакторинге** + cache-schema churn (66-я версия кеша) → пиннинг `graphifyy==0.9.129` во всех манифестах.
4. **directed:false-ловушка** в graph.json — парсить только порядок source→target (ARCHITECTURE.md:412-418).
5. **INFERRED-рёбра** — статические типы, не рантайм; хранить confidence и не продавать как истину; динамический JS ограничен (ARCHITECTURE.md:440-441).
6. **Самобенчмарки** Graphify не воспроизведены третьей стороной — наш §9 обязательный первый шаг.
7. **Десктоп OpenCode ≠ upstream-checkout** — перед интеграцией снять `opencode --version` с установленного приложения.
8. **Квоты IndexedDB** в ОС не мониторятся (navigator.storage.estimate нигде не вызывается) — добавить оценку перед импортом больших графов.
9. **LLM-зависимые фичи** (docs-семантика, имена сообществ) деградируют без ключей — для ОС стартуем с --code-only.
10. **Несовпадение таксономий** 23 рёбер Graphify → 18 отношений ОС — маппинг-таблица с явным fallback `connected_to`.

## 12. Рекомендованные следующие эксперименты

1. **E1 (день):** сценарий A на checkout opencode: 8 задач §9 ×2 режима; фиксируем токены/латентность/precision. Решение о B — по данным.
2. **E2 (день):** `graphify extract repo-superagents --code-only` + `graphify affected` на реальном рефакторинге: сверить зону поражения с фактической компиляцией/тестами.
3. **E3 (2 дня):** прототип импортёра в `aios-code-graph` + GraphStudio-источник (без MCP) — визуальная оценка графа 4.5k файлов в браузере, замер IndexedDB-квоты.
4. **E4 (после E1-E3):** in-process MCP-сервер + A/B ретривера ассистента (wiki-only vs wiki+code-graph).
5. **E5 (опционально):** cross-repo `graphify global add` обоих репо + merge-graphs — жизнеспособность уровня E.

## 13. Источники и точные ссылки

**Проверенные репозитории (клоны от 2026-12-11):**

- Graphify: `https://github.com/Graphify-Labs/graphify` — v0.9.129, Apache-2.0, PyPI `graphifyy`. Ключевые файлы: `graphify/cli.py:4618` (extract), `graphify/__main__.py:808,917` (CLI/update), `graphify/export.py:386-638` (to_json, shrink-guard :397), `graphify/extract.py:12419-12538` (_DISPATCH), `graphify/extract.py:1992-2188` (rationale), `graphify/ids.py:64-254` (ID), `graphify/detect.py:37,3450` (manifest/инкрементальность), `graphify/cache.py:1434-1472` (кеши), `graphify/watch.py:3418-3447,4638` (watch), `graphify/affected.py:12-35,383` (relations/blast-radius), `graphify/serve.py:3393-3612,4351` (MCP, 13 инструментов), `graphify/llm.py:143-270` (бэкенды, ollama), `graphify/install.py:186-219,763-767,1866-1932` (opencode install), `graphify/mcp_ingest.py:1-52`, `BENCHMARKS.md`, `ARCHITECTURE.md:8,412-418`.
- SuperAgents OS: `https://github.com/egilyad/ai-os-new` — v4.5.0. Файлы: `src/kernel/services/dexie/schema-versions.ts:19` (v45), `src/kernel/services/project-graph/project-graph-dexie.ts:13-20`, `src/kernel/types/project-types.ts:138-211` (16/18), `src/kernel/services/project-graph/project-graph-projection.ts:14-317`, `src/kernel/services/wiki-brain/wiki-brain-dexie.ts:29,48-58`, `wiki-query.service.ts:20-104`, `wiki-graph.service.ts:15-120`, `bm25-service.ts:25`, `wiki-brain-mcp-server.ts:27-101`, `src/kernel/services/mcp-service.ts:97-550,499-507`, `src/components/GraphStudioPanel/GraphStudioPanel.tsx:99,168-174`, `src/components/Assistant/AssistantPanel.tsx`, `src/kernel/services/tool-executor.ts:669-681` (t-mcp), `server/code-runner-sidecar.mjs:15-101`, `src/kernel/services/project-opencodeinfo-seed.ts:107-215`, `scripts/gen-docs-graph.mjs:1-80` (docs/graph.json). **Negative finding:** URL из ТЗ `donikgilyad-a11y/ai-os-new-main` не существует (git ls-remote MISSING); `donikgilyadov-a11y/ai-os-new-main` существует, но это gridpost v0.2.2 — иное приложение.
- OpenCode: `https://github.com/sst/opencode` — v2.5.1, commit 8847d617 (2026-12-11), repository-поле `anomalyco/opencode`. Файлы: `packages/schema/src/agent.ts:23-60`, `packages/core/src/config/plugin/agent.ts:21-27`, `packages/core/src/tool/plugin/subagent.ts:17,96`, `packages/core/src/plugin/provider/ollama.ts:38-47`, `packages/core/src/session/store.ts:1-16`, `packages/schema/src/permission.ts:56-67`, `packages/core/src/permission/policy.ts:75-134`, `packages/core/src/config/plugin/skill-file.ts:11-16`, `packages/core/src/skill/instructions.ts:18-34`, `packages/core/src/mcp/client.ts:4-34`, `packages/core/src/tool/mcp.ts:28-30`, `packages/core/src/ripgrep.ts:14-21`, `packages/core/src/config/discovery.ts:100-130`, `packages/desktop/src/main/service/service-options.ts:26-31`, `packages/cli-rs/README.md:1-5` («does not ship yet»). **Negative finding:** нативного код-графа/LSP нет — tree-sitter только в TUI-подсветке, LSP-конфиг без потребителя в ядре.
- Альтернативы: `https://github.com/codegraphcontext/codegraphcontext` (CGC), `https://github.com/abhigyanpatwari/GitNexus`, `https://github.com/garrytan/gbrain`, `https://github.com/0xK3vin/MegaMemory` (все склонированы и идентифицированы по README/LICENSE); aider repo-map, Memgraph, GraphRAG/LightRAG — по веб-источникам.

**Разграничение фактов:** всё с `файл:строка` — [ФАКТ] (код прочитан в этой сессии); $0/140K-токены/LOCOMO — [САМООЦЕНКА] из BENCHMARKS.md Graphify; ожидания по снижению токенов — [ТЕОРИЯ]; архитектура §5-7 и роадмап — [ПРЕДЛОЖЕНИЕ]. Источник численных данных о звёздах отсутствует: GitHub API был в rate-limit (HTTP 403), проверка существования — git ls-remote. Исходный код не модифицировался (соблюдено правило ТЗ).
