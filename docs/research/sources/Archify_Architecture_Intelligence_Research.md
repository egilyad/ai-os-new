# Deep Technical Research: Archify — Architecture Intelligence Layer для SuperAgents OS

**Дата:** 2026-12-10 · **Объект исследования:** Archify (`tt-a1i/archify`) · **Целевая система интеграции:** SuperAgents OS (`egilyad/ai-os-new`, v4.5.0) · **Язык:** русский
**Метод:** клон обоих репозиториев + два исследовательских агента (построчная верификация `файл:строка`) + **первичная проверка ключевых фактов автором** (SKILL.md-workflow, схемы IR, COMMAND_USAGE всех CLI-команд, golden-детерминизм, зависимости, vendor-размеры, offline-шаблон, размеры артефактов, delta-команды) + чтение ROADMAP/REVIEWING/CHANGELOG/benchmarks.

> **Уточнение по репозиторию (как в предыдущих отчётах серии):** ссылка из ТЗ `donikgilyad-a11y/ai-os-new-main` ведёт на посторонний проект; настоящий SuperAgents OS — `github.com/egilyad/ai-os-new` (v4.5.0), все выводы о нашей системе подтверждены его кодом. Профиль окружения — из его `OPENCODE_PROFILE.md` (Windows 10, AMD E-350 2×1.6 ГГц, 11.6 ГБ RAM, OpenCode Desktop 1.19.4). Archify — «однофамилец»-риск: это НЕ Product Hunt-расширение Archify (команда сама ведёт журнал disambiguation, `journal/geo-2026-11/`).

**Маркировка:** `[ФАКТ]` — проверено по исходникам (`файл:строка`); `[ПРЕДПОЛОЖЕНИЕ]` — обоснованный вывод; `[ПРЕДЛОЖЕНИЕ]` — проектная рекомендация; `[UNVERIFIED]` — не подтверждено кодом/доком.

---

## 1. Executive Summary

**Archify идентифицирован точно:** `github.com/tt-a1i/archify`, **v3.3.5 (2026-12-06), Apache-2.0**, Node ≥18, pnpm-монорепо. Это **не библиотека и не сервис, а Skill для AI-агентов + zero-dependency Node-CLI**: агент (Claude Code / Codex / Cursor / **OpenCode** — все официально поддерживаются) сам пишет типизированный JSON IR, а детерминированный CLI валидирует, рендерит и доставляет **самодостаточный офлайн-HTML** (~0.84–2.67 МБ, ноль CDN-ссылок в шаблоне — проверено grep'ом). Runtime-зависимостей у пакета **ноль** (`archify/package.json` — только devDeps ajv+simple-icons; валидаторы ajv прегенерированы и закоммичены). Рендеринг **байтово-детерминирован** (`test/golden.mjs:2-3` — «fresh renders must match the checked-in example HTML»; CHANGELOG: «Byte-identical Architecture routing… zero byte differences»).

**Разделение труда — главный урок Archify:** LLM отвечает только за _смысловое_ (выбор типа диаграммы, названия компонентов, группировка, чтение кода, починка JSON по диагностикам); **всё остальное — детерминированный код**: 10 типов диаграмм (architecture/workflow/sequence/dataflow/lifecycle/erd/class/tree/timeline/waterfall), схемы с `additionalProperties:false`, layout/routing/label-solver (кастом, без dagre/graphviz/d3), гейты качества с machine-readable repair-receipts, верификация цитат через `git cat-file` против запинненного SHA, Before/Delta/After-сравнение архитектур (`compareArchitecture`, `delta/architecture-delta.mjs:254`), анализ кодовой базы (модуль `@archify/code-analysis`: TypeScript Compiler API 5.9.3 в vendor 9.9 МБ, Pyright-в-Node, java-parser, Go/Rust/C++), детерминированные правила (importCycle/hub/concentration/internalLeak/boundary/complexity/duplicate), PR-walkthroughs, Explainer-страницы, 1080p Story-видео (WebCodecs VP9/Opus через CDP, сеть блокируется). Ни один вызов LLM в коде Archify нет — проверено.

**SuperAgents OS: что уже есть [ФАКТ] и чего не хватает.** Рендеринг графов у нас решён (vis-network + React Flow + Mermaid в чате: `VisGraph.tsx:2`, `@xyflow/react 12.10.2`, `mermaid 12.2.0`), и есть точный прототип нужной панели — `ArchitectureMapPanel` (85 строк: живой граф DI-контейнера через `architectureGraphService.build(container)`, клик → `/services`) + `DependencyMapPanel` (impact-BFS). Но: **анализа кодовой базы не существует вообще** (нет import-graph, TS Compiler API не используется, `meriyah` — только для sandbox; FSAA-ридер `WorkspaceService` ограничен depth 4 / 1000 файлов / grep-substring / только чтение), **нет git/diff/worktree-инфраструктуры**, нет типизированных диаграмм (только свободные графы), нет архитектурных правил (madge/depcruise — только build-time над собственным исходником), EventBus lossy — зеркала ненадёжны.

**Ответ на главный вопрос ТЗ:** да, архитектурная визуализация превращается в полноценную интеллектуальную подсистему — но по модели Archify: **смысл генерирует агент, структуру — детерминированный код, доказательства — верифицируемые ссылки на исходники**. Реализация: не портить рендеры Archify в браузер (`[UNVERIFIED]`, fs/child_process/git), а использовать **три существующих поверхности**: (1) OpenCode-агент исполняет Archify Skill (машина пользователя — Windows-совместимость у Archify первоклассная: CI `windows-latest`, `path.win32`-профили); (2) Node-sidecar (наш `server/sync-server.mjs` уже Node ≥22 — добавить `/api/archify/*`-роуты); (3) браузер получает готовый HTML в iframe (`?embed=1`, `#focus`, `#route=a~b` — Viewer-API без postMessage) и хранит IR-снапшоты (2.4–7.5 КБ JSON) + HTML-артефакты в `aios-attachments`.

**Рекомендация (MVP = Вариант A⁺ → B):** за неделю — установить Skill для OpenCode, прогнать 3 эксперимента на `repo-superagents` (карта архитектуры, boundary-правила Kernel→Services→Panels, diff двух коммитов), хранить артефакты в attachments и показывать в новой панели Architecture Studio. Затем 3 недели — детерминированный `ArchitectureModelService` (сборка IR из DI-контейнера + project graph + module graph от code-analysis), снапшоты в Dexie v46, Diff-контур и Validation-правила; автоматический pre-merge-гейт для Orca-worktrees и архитектурные Debate — фазы 5–6. **Принцип: снапшоты архитектуры — производные артефакты (регенерируемые, пиннинг git SHA), а не второй граф знаний; интерактивное live-исследование остаётся на vis-network, Archify — слой публикации и доказательства.**

---

## 2. Архитектура Archify (по исходникам, [ФАКТ])

### 2.1 Идентификация, стек, форма поставки

| Атрибут               | Значение                                                                                                                                                                                           | Доказательство                       |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Репозиторий / версия  | `tt-a1i/archify`, 3.3.5 (2026-12-06)                                                                                                                                                               | `README.md` badge, `CHANGELOG.md:5`  |
| Лицензия              | Apache-2.0 (+ MIT для части модулей, `LICENSE-MIT`, `NOTICE`)                                                                                                                                      | корень                               |
| Форма                 | pnpm-монорепо; поставляется как **Skill** (устанавливается `npx -y skills@latest add https://archify.si --skill archify --skill archify-pr --agent opencode …`) + Node-CLI `bin/archify.mjs`       | `llms.txt:14-35`                     |
| Два скилла            | `archify` (диаграммы/анализ/эксплейнеры/story) и `archify-pr` (PR-walkthrough)                                                                                                                     | `llms.txt:20`, `archify-pr/SKILL.md` |
| Рантайм               | Node **≥18** (`engines`), ESM, **ноль runtime-зависимостей**, только `node:`-builtin — нет нативных модулей                                                                                        | `archify/package.json:3-39`          |
| Поддерживаемые агенты | Claude Code, Codex, Cursor, **OpenCode**, Copilot, Devin (switcher-иды в `llms.txt:9`) + интеграции `integrations/deepseek-harness` (filesystem Skill provider) и `hermes-agent`                   | `llms.txt`, `integrations/`          |
| Windows               | Первоклассная поддержка: CI `windows-latest`, `path.win32`/PATHEXT/chrome.exe-пробы (`bin/visual-check-browser.mjs:13-96`), 5 профилей Windows-тестов (`scripts/run-windows-path-tests.mjs:14-15`) | `CONTRIBUTING.md:242-244`            |
| Темп разработки       | 30 релизов с 2026-07-03 (~2/неделю), 716-строчный CHANGELOG, 331 тест-файлов, golden-гарантии                                                                                                      | `CHANGELOG.md:5-517`, `test/`        |
| Отвергнуто в ROADMAP  | собственный auto-layout-движок общего назначения, hosted-сервис, телеметрия                                                                                                                        | `ROADMAP.md`                         |

### 2.2 Workflow скилла: агент — автор, CLI — валидатор и доставщик

`archify/SKILL.md` предписывает агенту жёсткий протокол ([ФАКТ], `SKILL.md:37-54`):

1. **Type router** выбирает 1 из 10 типов по вопросу (`SKILL.md:62-77`): architecture (компоненты/сервисы/границы), workflow (процессы/CI/рунбуки), sequence (API-цепочки/async-трейсы), dataflow (пайплайны/lineage), lifecycle (стейт-машины), erd, class, tree (single-parent-декомпозиции), timeline (инциденты с source-лanes), waterfall (span'ы запроса/прогона).
2. Агент читает схему типа + пример + `references/authoring-defaults.md` и **сам пишет полный `candidate.json`** («напрямую, без предварительного doctor/стартовой валидации», `SKILL.md:42-43`); для architecture — `"layout": {"mode": "auto"}` (координаты отдаёт рендерер).
3. Одна команда — **`finalize`**: `node bin/archify.mjs finalize <type> <candidate.json> <output.html> --quality showcase --json`; для репозиторных диаграмм — `--repo-root`. Гейты: `validate → deliver → check → browser-check` (`bin/cli/finalize-command.mjs:172`).
4. **«Non-zero exit is never success»** (`SKILL.md:54`): агент читает compact stdout / `evidence.summaryReceipt`, правит JSON по типизированным диагр. (аннотированным ближайшим `id`/`label`), повторяет finalize. Лимит починки: «если проблема пережила 2 целенаправленных ремонта — изучи measured geometry и доложи конкретный пробел» (`references/delivery-contract.md:22`).
5. После успешного architecture-finalize с `codeAnalysisOffer` скилл **один раз за репозиторий** предлагает Architecture Diagnosis (`finalize.mjs:974`).

`archify-pr/SKILL.md`: PR-walkthrough — пинит three-dot-диапазон от `git merge-base` (baseSha/headSha), строит `pr-pack` merged-superset-диаграмм с метками `change: added|modified|removed|unchanged` + один хоп контекста, заливает HTML в GitHub `user-attachments` через `gh` CLI и постит Markdown-обзор; **материальность-гейт** и запрет вердиктов: «never write SAFE, LOW RISK… Report counts, names and diagrams; the reviewer owns the verdict» (`archify-pr/SKILL.md:98`).

### 2.3 Typed JSON IR — ядро обмена

15 схем в `archify/schemas/` (10 диаграммных — `architecture/workflow/sequence/dataflow/lifecycle/erd/class/tree/timeline/waterfall.schema.json` — + `common.schema.json` + explainer + pr-pack + story-choreography). Жёсткость: **`additionalProperties: false` везде** — неизвестное поле ломает валидацию (`schemas/README.md:26-27`, `architecture.schema.json:6`, проверено). Обязательное: `schema_version`, `diagram_type`, `meta.title`; architecture: `components` (+optional `boundaries`, `connections`, `cards`); workflow-диаграммы (`lanes/nodes/edges`) — единственный тип с двумя версиями схемы. Версии: `schema_version` — константа **1** у 9 типов, workflow — **1|2** (enum), lifecycle — **3**; миграций всего одна (`migrations/workflow-v2.mjs`, команда `archify migrate workflow`). Политика совместимости: «файл, валидный сегодня, остаётся валидным всю линейку 2.x; ломающие изменения = новая версия» (`schemas/README.md:160-171`).

Ключевые общие `$defs` (`common.schema.json`): `id`-паттерн `^[a-zA-Z][a-zA-Z0-9_-]*$`; `componentType` enum `frontend|backend|database|cloud|security|messagebus|external`; `changeStatus` added/modified/removed/unchanged; **`sourceReferences`** — 1–3 записи `{path ≤240 симв., line, end_line, label}`; `repository` `{url, provider, link_mode, revision (40-hex SHA), base_revision}`; `drilldowns/href/parentHref` — same-directory `*.html`-кросс-навигация; `portableOutputPath` с защитой Windows-резервированных имён (CON/PRN/AUX/NUL/COM1-9…). Узел architecture: `id,type,label,explanation ≤1200,change,emphasis,sublabel,tag,icon,brand,drilldowns,href,sources,row,col,pos,size`; связь: `from,to,label,variant,route (auto|straight|orthogonal-h|orthogonal-v),via,…`; границы: `kind: region|security-group, wraps[]`. Локали: бандлы `en, zh-CN, zh-TW, es, ko, ar, ru, th` (`locales/manifest.json:2-11`) — **русский Viewer-каталог есть из коробки**. Workflow v2 добавляет `semanticChecks` (allowedRoots/requiredEdges/requiredPaths) — «геометрия-нейтральные» семантические проверки до layout (`schemas/README.md:151-158`).

Валидация: ajv draft 2020-12 standalone-codegen прегенерирован в закоммиченный `renderers/shared/generated-validators.mjs` — **в рантайме не нужен ни ajv, ни сеть** (`schemas/README.md:213-222`); каждая ошибка аннотируется ближайшим `id`/`label` узла для починки агентом (`validator.mjs:4-15`).

**IR как формат обмена:** документирован в `schemas/README.md` + delta-receipt объявляет каноническую форму («comparatorVersion 1 / canonicalVersion 1», identity = стабильные `components[].id`/`connections[].id`, `delta/architecture-delta.mjs:306-348`) — т.е. **IR + стабильные ID и есть контракт обмена**.

### 2.4 Детерминированный рендеринг и артефакты

- Конвейер (`renderers/shared/cli.mjs:35-80`): read JSON → validate `meta.output` → `validateSchema` → локаль → кросс-коллекционные проверки → optional repository-evidence → наложить `assets/template.html` → SVG-строка → атомарная публикация `writeDiagram` (+SHA-256 receipt, директорные локи).
- Layout — **полностью кастомный** (~831 строк `automatic-placement.mjs` с directed-columns/island-BFS, 1463 строки `routing.mjs`, `geometry.mjs` 2122 строки); dagre/elk/d3/graphviz отсутствуют (grep-проверено). Композиционные проверки выдают machine-readable repair-edits («deterministic one-turn convergence», `CHANGELOG.md:26`); `inspect architecture` сериализует вычисленную раскладку (`archify-architecture-layout-v1`) для измеримой починки.
- **Байтовая детерминированность** гарантируется тестами: golden («renderers are deterministic, so fresh renders must match the checked-in example HTML», `test/golden.mjs:1-3`) + `scripts/replay-corpus.mjs` (сравнение HTML/SVG-хэшей, exit-кодов, диагностик между ревизиями Archify).
- Артефакт: **один самодостаточный офлайн-HTML**; шаблон 888 103 байта, Viewer-JS инлайн, шрифты base64-WOFF2 с запинненными sha256; **0 упоминаний CDN/unpkg/jsdelivr/googleapis** (проверено grep). Даже story-видео **блокирует сеть** в headless Chrome (`Network.setBlockedURLs ['http://*','https://*',…]`, `story/cli.mjs:496+`). Единственная сеть: опциональный update-check GET (`ARCHIFY_UPDATE_CHECK_DISABLED=1`, `--no-update-notice`) и явный `brands capture`.
- Размеры [ФАКТ, `ls examples/`]: рендеры 840 КБ – 983 КБ; delta-пруф `checkout-platform-delta.html` — **2 673 305 байт**; IR-входы — 2.4–7.5 КБ. Экспорты: SVG — чистый Node (`export-svg`, без браузера); PNG/WebP/JPG/Share-Card — **кнопки Viewer'а** в готовом HTML (`serializeSvg(scale)`); WebM/MP4 — story-конвейер (1080p@60, VP9/Opus, контейнеры собираются in-page).

### 2.5 Модуль code-analysis (Architecture Diagnosis)

Отдельный пакет `@archify/code-analysis@0.1.0-dev.1` (MIT, `modules/code-analysis/`). Конвейер (`ARCHITECTURE.md:34-56`): **extract facts → build module graph → evaluate rules → build overlay** (`lib/analysis.mjs`: `extractFacts:73, buildGraph:90, evaluateGraph:104, validateFacts:132`).

- **Языки [ФАКТ]:** JS/TS/JSX/TSX — настоящий **TypeScript Compiler API 5.9.3, забандлен в `vendor/typescript.cjs` (9 938 268 байт)**, «follows project configs and references without executing code from the analyzed checkout»; Python — трансплант Pyright-парсера в Node (tokenizer+parser ~7k строк, без Python-интерпретатора); Java — `java-parser` без JDK; Go — source-profile с хелпером Go 1.18+; Rust — бандленный хелпер (**единственный путь с first-run fetch зависимостей**); C/C++ — только по compilation database. Call-модели задокументированы консервативно (`js-ts-lexical-v1..v6`: namespace-импорты и динамическая диспетчеризация не резолвятся).
- **Что НЕ анализируется [ФАКТ]:** JSON, Markdown, Mermaid — include-лист только `js,mjs,cjs,ts,mts,cts,jsx,tsx,py,java,go,rs` (`config/defaults.json:3-9`). Mermaid-диаграммы конвертируются агентом вручную: SKILL прямо требует «читать Mermaid для топологии и авторить свежий Archify JSON, без механической конвертации» (`SKILL.md:81-89`).
- Скан: glob include/exclude, ALWAYS_SKIP `.git`/`node_modules`, роли test/generated исключаются; probe-гейт анализа ограничен 8192 файлами (`extract/shared/files.mjs:31-50`); снапшотинг источников захарднён (no-follow opens, код никогда не исполняется).
- Выходы (ajv-валидированы): `raw-facts.json` (**43 МБ на самом Archify**, `benchmarks/code-analysis-whole-repo-investigation-20261109/README.md:37`), `module-graph.json` (28 КБ), `findings.json` (832 КБ), `review.json`, `overview.json`, самодостаточный `repo.analysis.html`-воркбенч с **Atlas radial star map** (canvas-2D: модули по кругу, хорды файловых зависимостей, спайки сложности, `overlay/client/atlas.js:63-188`) и опциональным 3D (three.js, WebGL-гейт).
- **Правила — все детерминированные** (`evaluate/rules/index.mjs:15`): `importCycle`, `cycle` (SCC), `hub`, `concentration`, `internalLeak`, `boundary` (**opt-in: слоёв-глобы + allow/disallow объявляются в конфиге — «the constraint comes from the config, never from the architecture diagram»**, `boundary.mjs:1-28`), `complexity/function`, `duplicate` (через внешний jscpd, off по умолчанию). Плюс `drift <git-repo> --base <sha> --head <sha> --ir` — **архитектурный дрейф между git-коммитами**, `task --finding` — генерация AI-задачи из находки с верификацией evidence, `verify-change`/`verify-drift` — чек-риситы.
- Экономика качества: benchmarks `repair-rounds` (детерминированный injection дефектов, rounds-to-pass, «no human or model judgment»), `diagram-quality` (content F1/layout/speed, harness не зовёт модели), `ordinary-model-floor` (gate для не-frontier моделей).

### 2.6 Delta: Before / Delta / After

`archify compare architecture <base.json> <head.json> [output.html] --json` → `compareArchitecture` (`delta/architecture-delta.mjs:254`): канонизация (рекурсивная key-sorted сериализация — переформатирование/порядок не меняют semantic hash), требование ≥1 общего component-id (иначе fail-closed `delta/no-shared-component-id`), совпадение repository-идентичности, классификация `added/changed/removed/moved/evidenceChanged/rerouted/geometryChanged`, proof-level `revision-pinned` (обе стороны верифицированы git SHA) vs `authored`. Выход: machine-receipt **и** детерминированный HTML **Before / Delta / After** (базовый SVG → delta-SVG из обоих → head-SVG + легенда изменений + Exact-ID Review Navigator; удалённые узлы — «призраки» с MOVE FROM-фантомами). Честные границы: «Authored Architecture IR only; no runtime impact, causality, risk, or mergeability is inferred» (`architecture-delta.mjs:344-347`). Тесты: 5 файлов `test/architecture-delta*.test.mjs`.

### 2.7 Explainer, Story, источники и трассировка

- **Explainer** (`explainer/`): одностраничный ответ «вывод → панели по вопросам» из ограниченного Markdown-диалекта `candidate.archify.md` (`@sequence/@workflow/@architecture/@tree/@timeline/@erd/@steps/@code/@diff/@metric`, mermaid-fences рендерятся vendored Pele-чартами), 4 стиля `clean|editorial|product|swiss`, ≤4 нативных диаграммы на страницу, статический верификатор + browser-check, панельная починка `patch explainer`.
- **Source references & verification [ФАКТ]:** узлы несут `sources` (1–3 `{path, line, end_line, label}`); `renderers/shared/repository-evidence.mjs` проверяет цитаты **реальным `git --no-replace-objects cat-file`** против запинненного SHA (env `GIT_NO_LAZY_FETCH=1; GIT_ALLOW_PROTOCOL=''` — без транспорта; `MAX_SOURCE_BYTES=16MB`). «Source-backed» диаграммы — это не маркетинг: каждая цитата file:line сверяется с блобом ревизии.
- **Upstream/Downstream tracing:** в Viewer'е — детерминированное транзитивное замыкание authored-связей с раунд-трипом `#focus=<id>&reach=upstream|downstream` («explicitly authored reachability — not blast radius», `CHANGELOG.md:397`) и Route Probe `#route=<source>~<target>` (fewest-hop). В code-analysis — `question-calls`, `question-incoming`, `change-question --base-root`, `pull-request-impact` (`ARCHITECTURE.md:25-31`).
- **Story** (`story/`): (1) attachment-путь — `story draft` извлекает source-map реальных ID, агент авторит `brief.json` (сцены привязаны к узлам), `attach` запекает плеер+саундтрек в HTML, экспорт WebM VP9/Opus 1080p@60 in-Viewer; (2) choreography — `story validate|svg|stage|video` по `story-choreography.schema.json`; видео пишется **WebCodecs-VideoEncoder в headless Chrome**, контейнеры Matroska/MP4 собираются вручную in-page, sha256 в receipt.

### 2.8 Качество инженерии

337 файлов тестов (331 `*.test.mjs`, node:test), ~30 real-Chrome browser-гейтов, golden + corpus replay + visual-check («evidence tool… leaves human review pending», `REVIEWING.md:40`), adversarial-filesystem-дисциплина доставки (локи, symlink-атаки, stale-PID). CHANGELOG-дисциплина: каждый entry называет гейты, байты и не-цели. `llms.txt`/`llms-full.txt` — agent-facing индекс (как у GBrain). Вывод: это индустриально дисциплинированный проект; его заявления подтверждены кодом и тестами, а не только README.

## 3. Сравнение Archify и Graph Engine (ТЗ §3 — ключевой раздел)

### 3.0 Сначала терминологическая поправка [ФАКТ]

В SuperAgents OS **нет сервиса «Graph Engine»**. Слово `graphEngine` в UI — это переключатель рендерера TopicGraphPanel (`TopicGraphPanel.tsx:49`: `'flow'|'vis'|'radial'|'tree'|'matrix'`), а под капотом три разные вещи: (а) `GraphService` — **LangGraph-подобный workflow-рантайм** (Pregel-суперстепы, `graph-service.ts:58`, 663 строки — оркестрация агентов, не визуализация); (б) data-сервисы `viz/architecture-graph.service.ts` (57 строк: живой DI-граф, 7 доменов по regex) и `memory-graph.service.ts`; (в) рендеринг — vis-network/React Flow/кастомный SVG. Сравнивать Archify корректно с совокупностью (б)+(в) + Project/Topic Graph из предыдущих исследований.

### 3.1 Сравнение по измерениям ТЗ

| Измерение | Archify [файл:строка] | SuperAgents OS [файл:строка] | Вывод |
|---|---|---|---|---|
| Модель узлов/связей | **Типизированный JSON IR**: 10 схем, `additionalProperties:false`, enum componentType/variant/changeStatus; стабильные ID — контракт (`schemas/`, `delta:306-348`) | Свободные `{nodes,edges}` c `kind`/`relation`-строками (project-graph 15 kinds/18 relations) + vis-node-объекты на рендере | Archify строже и переносимее; у нас семантика богаче в доменах |
| Типизация сущностей | Ограничена 7 componentType + variant + change-статусы; имена/группировка — авторские | Project Graph: 15 node kinds, 18 edge relations + temporal validFrom/To + confidence; Topic Graph: concepts/claims/evidence | **Сильнее у нас** в доменной семантике; Archify — в wire-строгости |
| Направленные зависимости | `connections from→to` + `route`, детерминированное транзитивное замыкание в Viewer (`#focus&reach=up/down`) | `edges from→to` в project-graph; impact-BFS есть только в `DependencyMapPanel.calculateImpact:11-26` (DI-зависимости) | Archify даёт готовую reachability-семантику |
| Вложенные компоненты | `boundaries {kind: region|security-group, wraps[]}`; tree-тип для иерархий | subgraph-node в project-graph + file-tree-projection (`file-tree-projection.ts:21`) | Паритет по модели, у Archify — визуальная дисциплина границ |
| Группировка модулей | Авторская (LLM) + детерминированный layout: directed columns, island-BFS (`automatic-placement.mjs`) | BFS-кластеры GraphStudioPanel (`computeComponents:30-58`), Louvain в wiki-graph | Разные цели: Archify — читаемость публикации, мы — исследование |
| Трассировка путей | Route Probe fewest-hop `#route=a~b` + authored reachability (`CHANGELOG.md:449,397`) | `traverse` wiki (BFS≤4) + DI-impact-BFS | У Archify — интерактив в артефакте; у нас — API-трассировка |
| Визуальное представление | Публикационный уровень: showcase-профили, свет/тьма, легенды изменений, repair-гейты, байтовая воспроизводимость | Живые force-графы vis-network (physics-тюнинг в GraphStudioPanel) + radial/tree/matrix | **Не конкуренты, а комплементы** (см. 3.2) |
| Фильтрация | Viewer: focus/views/drilldowns, `#focus`, URL-стейт | GraphStudioPanel: query-фильтр, hide orphans, proximity; TopicGraph caps (slice 0-20/0-60) | Паритет; у нас нет URL-deep-links |
| Навигация | `drilldowns/href/parentHref` — кросс-страничная навигация между HTML; `?from=` back-links | Клик-навигация панелей (ArchitectureMapPanel → `/services`); router-based | Archify даёт паттерн для «диаграмма→код» |
| Обновление диаграмм | Перегенерация по IR; delta-сравнение снапшотов; corpus-replay между версиями | Перестройка из данных в рантайме (projection); снапшотов нет | **Archify сильнее в versioning артефактов** |
| Проверка достоверности | `sources` 1–3 на узел + **git cat-file-верификация против SHA** (`repository-evidence.mjs`) | sha256 у wiki-источников; provenanceNodes/Edges для синтезов; у DI-графа — тождественно истинно (живой контейнер) | Archify решает проблему «диаграмма врёт о коде» — у нас её закрывать нечем |

### 3.2 Ответы на пять вопросов ТЗ

1. **Чего Archify лишает нас по сравнению с «Graph Engine»:** типизированные переносимые диаграммы с байтовым детерминизмом; source-верификация узлов (file:line против git SHA); Before/Delta/After с машинным receipt; публикационное качество (explainer/story/PR-walkthrough); код-анализ (import-graph, циклы, boundary-правила) — **всего этого в OS нет вообще**.
2. **Что сильнее у нас:** рантайм-графы живых данных (DI-контейнер, memory, debate-аргументы, трейсы CognitiveSteps — `DecisionGraph.tsx`); интерактивное исследование без генерации артефакта; доменная типизация project-graph (temporal, confidence, evidence); 5 движков рендера на выбор; EventBus-проекции.
3. **JSON IR Archify как формат обмена — да, но только как транспорт публикации.** IR — strict, versioned, документированный, с канонической формой и стабильными ID; идеален как **экспорт-контракт** из наших моделей (ArchitectureModel → IR → HTML/SVG). Как внутренняя модель знаний его брать не надо: он плоский (нет temporal/confidence/evidence), авторский (значения полей пишет LLM), 7 componentType беднее наших 15+18 таксономий. **Не второй граф знаний.**
4. **Адаптер между Graph Engine и Archify — да, тонкий и односторонний.** `ArchifyIRAdapter: ProjectGraph|DI-Graph|ModuleGraph → architecture|dataflow|tree|sequence IR`. Прямая (наши → IR) тривиальна; обратная (IR → наши) не нужна — артефакт читается человеком/агентом, а данные живут в наших сервисах. Маппинг kinds: service→backend, panel→frontend, dexie-таблица→database, EventBus→messagebus, mcp→external.
5. **Эксклюзивно внутри OS остаются:** живые рантайм-графы (DI, трейсы, память), семантическая модель (project-graph, knowledgeUnits), все решающие LLM-функции (выбор абстракции, naming, группировка, repair-цикл), хранение снапшотов/истории, интеграция с Debate/Research — т.е. **весь интеллект; Archify — детерминированный периферийный конвейер публикации и верификации**.

### 3.3 Архитектурный принцип интеграции

**Разделение по модели Archify:** смысл (что рисовать, как назвать, как сгруппировать) — LLM-агенты OS; механика (валидация, layout, delta, верификация цитат) — детерминированный код; артефакт — офлайн-HTML + IR-JSON + receipt. Это точно совпадает с нашим Kernel→Services→Panels: LLM-слои уже есть (Agent Engine, Debate, Research), детерминированный слой — новый сервис + Node-sidecar.

## 4. Code-to-Architecture Pipeline (ТЗ §4)

### 4.1 У Archify: 12 этапов из ТЗ, детерминизм vs LLM

| Этап ТЗ                        | В Archify [файл:строка]                                                                                                                                  | Детерминированно?                                            |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| 1. Repository Scanning         | glob include/exclude, ALWAYS_SKIP .git/node_modules, роли test/generated, cap 8192 файлов (`files.mjs:6,31-50`)                                          | **Да**                                                       |
| 2. File Discovery              | adapter-select по числу файлов, `extract/adapter-ambiguous` при неоднозначности (`extract/index.mjs:16-46`)                                              | **Да**                                                       |
| 3. AST Analysis                | TS Compiler API 5.9.3 (vendor 9.9 МБ), Pyright-in-Node, java-parser, Go/Rust/C++ хелперы                                                                 | **Да** (лексические call-модели v1..v6, честные ограничения) |
| 4. Import/Export Analysis      | извлечение фактов в `raw-facts.json` (43 МБ на Archify), никогда не исполняет анализируемый код                                                          | **Да**                                                       |
| 5. Dependency Extraction       | свёртка в `module-graph.json` (28 КБ, `buildGraph:90`)                                                                                                   | **Да**                                                       |
| 6. Component Identification    | **НЕТ** — компоненты называет и группирует LLM-автор; code-analysis даёт лишь `architecture-brief.mjs` «bounded hotspot orientation… порядок ≠ важность» | **LLM**                                                      |
| 7. Relationship Mapping        | module-graph → IR-connections через `resolveMapping` (`code-analysis/lib/diagram-mapping.mjs:11`) + авторские связи                                      | Гибрид                                                       |
| 8. Architecture Classification | boundary-правила из **конфига** («constraint comes from the config, never from the architecture diagram», `boundary.mjs:1-28`)                           | **Да** (правила), LLM не участвует                           |
| 9. Intermediate Representation | Archify JSON IR (схемы v1/2/3)                                                                                                                           | **Да**                                                       |
| 10. Validation                 | ajv-standalone + кросс-коллекции + композиционные repair-receipts                                                                                        | **Да**                                                       |
| 11. Diagram Generation         | 11 рендереров, custom layout/routing, байтово-детерминировано                                                                                            | **Да**                                                       |
| 12. Source Verification        | git cat-file против pinned SHA, `GIT_NO_LAZY_FETCH=1`                                                                                                    | **Да**                                                       |

Итого: **11 из 12 этапов детерминированы; единственный LLM-этап — Component Identification (наименование и группировка)** — и Archify намеренно оставляет его агенту. Это и есть формула для нас.

### 4.2 Анализ TypeScript/TSX/JS/JSON/Markdown/Mermaid (прямая проверка ТЗ)

[ФАКТ] TS/TSX/JS/JSX — полный AST-анализ (компилятор в vendor); Python/Java/Go/Rust/C++ — тоже есть, но **JSON, Markdown и Mermaid НЕ входят в include-лист** (`config/defaults.json:3-9` — только `js,mjs,cjs,ts,mts,cts,jsx,tsx,py,java,go,rs`): JSON-файлы как источники архитектурных фактов не сканируются; Mermaid-диаграммы не конвертируются автоматически — скилл предписывает агенту читать Mermaid для топологии и авторить свежий Archify-IR (`SKILL.md:81-89`). Для SuperAgents OS это значит: (а) TS-код репозитория — полнокровный анализ (наш случай); (б) Markdown-доки (наш WikiBrain export) и Mermaid — через LLM-агента как «читателя», с последующей верификацией цитат по файлам; (в) `opencode.jsonc`-конфиги — только глазами агента.

### 4.3 Наш Code-to-Architecture Pipeline [ПРЕДЛОЖЕНИЕ]

Гибрид из трёх источников, без дублирования code-analysis:

```
Фаза A (детерминированная, браузер):   Фаза B (LLM, агент OS):        Фаза C (детерминированная, sidecar/CLI):
DI-контейнер ──┐                       выбрать абстракцию,            validate IR (ajv)
project-graph ─┼→ ArchitectureModel ──→ назвать компоненты,     ──→   layout+render (Archify)
EventBus-registry ─┐                   сгруппировать,                 verify sources (git cat-file)
workspace-files ───┘                   провести связи                 delta / drift
module-graph (от Archify code-analysis, по запросу)
```

- Фаза A — новый `ArchitectureModelService` (§10): собирает нормализованную модель из уже существующих детерминированных источников OS (реестры сервисов 143 фаз-файлов, EVENTS 280 имён, Dexie-схема v45, route-registry 234 элемента, project graph) — всё без единого LLM.
- Фаза B — роль `architect` (LLMRegistry, любой провайдер): превращает model → IR-candidate; протокол ремонта из SKILL (2 попытки → measured geometry).
- Фаза C — исполнение Archify: либо локально агентом через OpenCode Skill (машина пользователя), либо через Node-sidecar `/api/archify/render` (наш `server/sync-server.mjs` уже Node-середина, ≥22). `import-graph` для большого кода — `code-analysis prepare/serve` (43 МБ raw-facts на слабом железе — см. §11: только по требованию, с `--scope`).

## 5. Архитектурная модель SuperAgents OS (ТЗ §2: что покажем)

[ФАКТ-инвентарь для диаграмм] Карта OS собирается сегодня без анализа кода вообще:

| Уровень ТЗ         | Источник в OS                                                                                                                               | Тип Archify               |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| A. System Overview | DI-контейнер (`getServices()`, `getDependencies()`) + `architectureGraphService.build` (7 доменов) + route-registry (234)                   | architecture              |
| B. Module View     | 143 phase-файла регистрации; domain-классификация services                                                                                  | architecture + boundaries |
| C. Component View  | card-поля IR: explanation≤1200, drilldowns → панель компонента                                                                              | architecture (zoom)       |
| D. Code View       | FSAA-ридер `workspace-service.ts` (depth 4/1000 файлов) + file-tree-projection; file:line-цитаты агента                                     | tree + sources            |
| E. Dependency View | `dependencyMapPanel.calculateImpact` (BFS) + EventBus-списки подписчиков (subscribeAll-инструмент EventsTimeline) + module-graph по запросу | dataflow/sequence         |

Agent Engine ↔ AssistantPanel: assistant-контекст собирается из wiki+memory (`assistant-service.ts:160-324`), инструменты — `tool-executor.ts` (t-search 620, t-code 647, t-mcp 666) → sequence-диаграмма «Assistant → tool-executor → t-mcp → MCPService → memory://». EventBus-взаимодействия: 280 событий, 9 групп-файлов registry → dataflow-диаграмма «сервис → событие → подписчики» (детерминированно из `subscribeAll`). DB: Dexie v45 (главная) + 4 отдельных БД (wiki/project/topic/attachments) — erd-диаграмма из schema-versions.ts. MCP: opencode.jsonc (playwright/aios-tasks/desk-mcp/github) + внутренние memory://-серверы. Критические компоненты (для «архитектурных рисков»): tool-executor (989 строк, единый if/else-switch), schema-versions.ts (2948 строк — точка концентрации), EventBus (lossy-контракт B-02/B-03), 4 несвязанных хранилища.

## 6. Architecture Intelligence Layer (ТЗ §5)

Единый слой = связка «модель → диаграммы → правила → диффы», распределённая по уровням A–E:

- **A. System Overview** — автоматически регенерируемая карта (DI+routes+events) при каждом запуске/старте dev-сессии; хранится как снапшот с git SHA (если репозиторий OS доступен через FSAA) или версией сборки.
- **B. Module View** — дерево 143 фаз → домены; boundaries-границы Kernel→Services→Panels объявляются **конфигом правил** (по образцу Archify: «constraint comes from the config», `boundary.mjs`).
- **C. Component View** — карточка: explanation, входы/выходы (DI-deps + события), связанные панели, ссылка на исходник через FSAA.
- **D. Code View** — файл/класс/функция: file:line-цитаты; Монако-редактор уже в дереве (`monaco-editor 0.52.2`).
- **E. Dependency View** — направленные зависимости + impact-BFS (расширение `DependencyMapPanel`-паттерна на module-graph).
- Плюс **F. Validation View** — нарушения границ и циклы (§7) — у Archify такого «view» нет, это наш синтез: правила code-analysis + визуализация GraphStudio.

[ПРЕДЛОЖЕНИЕ] Слоты доверия: диаграмма уровня A/D — детерминированный факт; уровня B/C — LLM-интерпретация с верифицируемыми source-цитатами; каждая публикуемая диаграмма несёт receipt (как Archify: sha256, gates, quality_profile).

## 7. Architecture Diff: обнаружение архитектурных изменений и Before / Delta / After (ТЗ §6)

### 7.1 Что даёт Archify [ФАКТ]

Три готовых механизма: (1) **`compare architecture base.json head.json`** — канонизация → паринг по стабильным ID → классификация added/changed/removed/moved/rerouted/geometryChanged + Before/Delta/After-HTML с Exact-ID Review Navigator и receipt (`architecture-delta.mjs:254,344-348`); честное ограничение: «no runtime impact, causality, risk, or mergeability is inferred»; (2) **`code-analysis drift --base <sha> --head <sha> --ir`** — архитектурный дрейф между git-коммитами с overlay на IR; (3) **`pr-pack`** — authored merged-superset с change-метками (archify-pr). Верификация: delta proof-level `revision-pinned`, когда обе стороны верифицированы против SHA.

### 7.2 Наша реальность [ФАКТ]

Git-инфраструктуры в OS нет (кроме CLI `doctor` и запрещающих правил в opencode.jsonc:30-32), worktree-кода нет, файловых диффов нет (только RouterDiffView провайдер-роутинга). Ближайшие примитивы: change-history ProjectWorkspaceService (99 записей, undo), TimeMachine (50 снапшотов состояния OS, не кода), `taskWorkProducts` (метаданные артефактов задачи), eventLog (event-sourcing, 280 имён). Diff придётся строить на **снапшотах ArchitectureModel** (наш IR), а не на git — с привязкой к git SHA, когда репозиторий доступен через FSAA/OpenCode.

### 7.3 Механизм Before / Delta / After для SuperAgents OS [ПРЕДЛОЖЕНИЕ]

```
Снапшот IR × N:  archSnapshots (Dexie v46): {id, kind, gitSha?, createdAt, irJson, receipt, trigger}
Триггеры: task-start / task-complete / merge-candidate / ручной / ночной cron
Сравнение:       ArchitectureDiffService — алгоритм Archify (canonical→pair by id→classify)
                 делегируется `archify compare` (sidecar) или портируется canonical-функция (150 строк)
Витрина:         DeltaView панели: Before|Delta|After (iframe), список изменений с кликом→код
Хранилище:       IR 2.4–7.5 КБ + HTML 0.84–2.67 МБ (в attachments / Blob-таблицу, не в главный Dexie)
Гейты:           findings → Validation → debate-материал (§9)
```

### 7.4 Автоматические проверки (ТЗ: 6 типов нарушений) — факты vs риски

| Проверка                                             | Механизм                                                                                                                                                                                                                                       | Статус                |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| Нарушение Kernel→Services→Panels                     | boundary-правило из конфига: глоббы слоёв + disallow (`boundary.mjs`) на module-graph, полученном от code-analysis; для внутренней архитектуры OS — те же правила на DI-реестрах (services не импортируют components, kernel не знает панелей) | **Факт-детектируемо** |
| Циклические зависимости                              | `importCycle`/`cycle` (SCC, `evaluate/rules/index.mjs:15`)                                                                                                                                                                                     | **Факт-детектируемо** |
| Дублирующие сервисы                                  | `duplicate`-правило (jscpd, off по умолч.) + наш эвристик: одинаковые имени-паттерны в 143 фазах; semantic-дубль — LLM-гипотеза                                                                                                                | факт / **риск**       |
| Второй EventBus                                      | конфиг-правило «в системе ровно один сервис с интерфейсом шины» (singleton-check по DI-реестру); IR: два узла messagebus, связанных с одними панелями                                                                                          | **Факт-детектируемо** |
| Архитектурное дублирование (параллельная подсистема) | delta: кластер added-узлов без связей к существующим + boundary-находки; чувство «второго графа знаний» — детерминированно как «изолированный остров added»                                                                                    | факт / **риск**       |
| Неожиданные межмодульные зависимости                 | `internalLeak` + `concentration` + новые cross-boundary-рёбра в delta (rerouted/added connections, пересекающие границы)                                                                                                                       | **Факт-детектируемо** |

**Разделение (по требованию ТЗ):** факт = детерминированная находка правила (SCC, boundary, singleton, изолированный остров) с evidence (file:line / ID-пары); потенциальный риск = LLM-суждение поверх диффа (дублирование по смыслу, дрейф абстракции) — маркируется как гипотеза, уходит в Debate (§9), не в гейты. Принцип Archify переносим дословно: «the reviewer owns the verdict» — автоматика предъявляет доказательства, вердикт за человеком/спором.

## 8. Интеграция с Orca и параллельными агентами (ТЗ §7)

Сценарий из ТЗ, привязанный к нашей предыдущей Orca-памяти (worktrees-паттерн для параллельных coding-агентов) и реальным механизмам OS:

1. **N coding-агентов в worktrees** (OpenCode-агенты, каждый в `../wt-agent-k/`): OpenCode пишет код; OS знает только через задачи (aios-tasks MCP) — файлового моста нет [ФАКТ].
2. **Изменения приходят в OS:** (а) лёгкий путь — агент по завершении задачи прикладывает `archSnapshots`-триггер: sidecar-запуск `code-analysis drift --base main --head worktree-HEAD` на локальном клоне (Node-sidecar, git доступен); (б) путь без git — агент прикрепляет IR-candidate как taskWorkProduct (архитектурная панорама его изменений).
3. **Анализатор строит модели:** ArchitectureModelService мержит worktree-IR в веточную модель (`branchModel`), включая module-graph от code-analysis (`--scope` на затронутые пути).
4. **Archify визуализирует:** `compare architecture base=head → Before/Delta/After-HTML`.
5. **Сравнение worktrees ↔ main:** наша надстройка над `compare`: N-way — попарно main↔wt-1…N + кросс-конфликты wt-i↔wt-j (общие изменённые компоненты = пересечение ID).
6. **Проверка зависимостей и границ:** правила §7.4 прогоняются на merged-модели каждого worktree; findings — вход в merge-чек-лист.
7. **Результат интеграционному агенту:** merge-пакет = receipt + findings + delta-HTML + список «факт/риск»; интеграционный агент (или человек) владеет вердиктом.

**Archify как pre-merge-гейт — да [ПРЕДЛОЖЕНИЕ]:** это не замена тестов, а «архитектурная цена изменений» — детерминированный diff-пруф + правила. `pr-pack`-механика Archify (merged-superset + one-hop контекста + change-метки) почти буквально наш use-case: «что изменит агент в общей архитектуре до merge».

## 9. Интеграция с Debate Engine (ТЗ §8)

Сценарий ТЗ (A — структура, B — зависимости, C — нарушения, D — рефакторинг) реализуется существующими механизмами OS + Archify-артефакты как **доказательная база**:

- **Роли A/B/C получают на вход один и тот же пакет:** ArchitectureModel + findings (code-analysis) + delta-HTML + module-graph. Пакет собирается детерминированно — роли спорят об интерпретации, не о фактах.
- **DebateEngine:** новая стратегия `builtin.architecture_review` в `debate-strategy-definitions.ts` (регистрация — добавление определения, `debate-strategy-definitions.ts:143-1111` — шаблон); метод `question/brief`-запуск уже есть (`research-brief-launcher`).
- **Доказательная сила диаграмм:** (1) каждый аргумент роли цитирует IR-ID (component/connection) — ссылки интерпретируемы детерминированно; (2) Archify-верификация sources (file:line против SHA) применяется к цитатам ролей о коде; (3) DebateKnowledgeSyncService (существующий) переносит итоговые claims в память — теперь с provenance=`archify:<receipt>`; (4) выводы визуализируются обратным ходом: Synthesis-вердикт → Explainer-страница (панели = аргументы, диаграммы = Before/After) или Story-видео для «разговора с командой».
- **Synthesis формирует решение:** SynthesisEngineService.synthesize с debateStrategy=architecture_review; exportToCrystal — консенсус-зона как crystal с originId=debate, а изменение IR (proposed architecture) — как supersede-факт в памяти (мост к GBrain-исследованию: «Never DELETE», provenance-цепочка).
- **Визуализация исходной и предлагаемой архитектуры:** это literally `compare architecture current.json proposed.json` — Before/Delta/After-артефакт прикрепляется к debate-сессии (вложение уже поддерживается панелью), а `#focus&reach=upstream/downstream` в артефакте позволяет каждой роли интерактивно проверять транзитивные эффекты предложений роли D.

## 10. Предлагаемые Services и Panels (ТЗ §9)

Kernel→Services→Panels; реестрация — новая фаза `phase112-architecture-intelligence.ts` (ленивый factory по образцу phase72/81); события — новая группа в event-registry (паттерн `event('architecture:...', z.object)` в group-файлах, 9 групп — добавить 10-ю или в группу 5 к graph:*). Никаких новых демонов: sidecar-роуты в существующем `server/sync-server.mjs`.

| Компонент                            | Назначение                                                                                                     | API / TS-интерфейс (сокращённо)                                        | DB                                                                | EventBus                                                   |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------- | ---------------------------------------------------------- |
| **ArchitectureAnalyzerService**      | сбор детерминированных фактов: DI+events+schema+routes+project-graph (+ module-graph по запросу через sidecar) | `analyze(scope?: {projectId?, paths?}): ArchitectureModel`             | —                                                                 | `architecture:analyzed`                                    |
| **ArchitectureModelService**         | единая нормализованная модель (наш внутренний формат) → экспорт в Archify IR                                   | `build(): ArchModel`, `toArchifyIR(model, type): unknown`              | —                                                                 | —                                                          |
| **ArchifyIRAdapter**                 | наш kind/relation → Archify componentType/variant; сборка candidate.json                                       | `adapt(model): ArchitectureIR`                                         | —                                                                 | —                                                          |
| **ArchitectureVisualizationService** | вызов sidecar `/api/archify/render                                                                             | compare                                                                | export-svg` (или инструктаж агента на Skill); хранение артефактов | `render(ir): {htmlPath, receipt}`, `compare(base, head)`   | attachments (Blob) | `architecture:rendered` |
| **ArchitectureDiffService**          | снапшоты + Before/Delta/After + N-way для worktrees                                                            | `snapshot(trigger, gitSha?)`, `diff(a, b)`, `mergeConflicts(models[])` | `archSnapshots ('++id, kind, createdAt, gitSha')` v46             | `architecture:snapshot:created`, `architecture:diff:ready` |
| **DependencyAnalyzerService**        | обёртка над module-graph (drift-scope) + impact-BFS (обобщение DependencyMapPanel)                             | `impact(nodeId, direction)`                                            | —                                                                 | —                                                          |
| **ArchitectureValidationService**    | правила границ/циклов/single-EventBus из конфига (по образцу boundary.mjs)                                     | `validate(model, rules): Finding[]`                                    | `archFindings ('++id, rule, severity, snapshotId')` v46           | `architecture:violation:found`                             |
| **ArchitectureHistoryService**       | таймлайн снапшотов, дрейф, «известно-на-дату»                                                                  | `timeline(projectId?), drift(from, to)`                                | archSnapshots                                                     | `architecture:history:updated`                             |
| **Architecture Studio Panel**        | UI-обёртка (§11)                                                                                               | React-панель                                                           | —                                                                 | —                                                          |

Интеграции с существующим: **Agent Engine** — инструменты `t-arch` (render/compare/validate) в tool-executor (паттерн t-code: append в tools + branch в execute, `tool-executor.ts:239,647`); **OpenCode** — Skill уже поддерживает opencode (`llms.txt:9`), плюс sidecar-роуты; **GraphStudioPanel** — переключатель источника «Archify-снапшот» (у панели уже мульти-источник project|navigation|documents); **Research Cockpit** — Architecture-анализ как тип research-сессии; **Debate** — §9. Точки Graph Engine (визуальные данные): ArchitectureModelService опционально проецирует снапшот в project-graph-узлы (`refType: 'arch-snapshot'`) — без третьего графа: тот же project-graph, новый refType.

## 11. TypeScript-интерфейсы и Architecture Studio (ТЗ п.11; визуализация — ТЗ §10)

### 11.1 TypeScript-интерфейсы ядра интеграции (компоненты §10)

```typescript
// src/kernel/contracts/architecture/types.ts
export const ARCHIFY_IR_SCHEMA_VERSION = 1; // Archify architecture.schema.json, schema_version = const 1

// — Нормализованная модель архитектуры OS (внутренний формат; собирается детерминированно) —
export type ArchNodeKind =
  | 'service'
  | 'panel'
  | 'store'
  | 'event'
  | 'route'
  | 'graph'
  | 'mcp'
  | 'external';
export interface ArchNode {
  id: string; // стабильный ID = Archify id-паттерн ^[a-zA-Z][a-zA-Z0-9_-]*$
  kind: ArchNodeKind;
  label: string; // человекочитаемо (из DI-реестра / route-registry)
  domain: string; // classification по architecture-graph.service.ts (memory|debate|economics|tools|agents|llm|core)
  path?: string; // путь к файлу/папке (для Code View и drilldowns)
  meta?: Record<string, string | number | boolean>;
}
export interface ArchEdge {
  id: string;
  from: string;
  to: string;
  relation:
    | 'depends_on'
    | 'emits'
    | 'listens'
    | 'registers'
    | 'reads'
    | 'writes'
    | 'mounts';
  evidence?: { path: string; line?: number }; // детерминированная ссылка (фаза-файл, schema-строка)
}
export interface ArchitectureModel {
  version: 1;
  capturedAt: string;
  sourceRevision?: string; // git SHA, если репо доступно (FSAA/OpenCode)
  osBuild: string; // версия SuperAgents OS
  nodes: ArchNode[];
  edges: ArchEdge[];
  layers: { kernel: string[]; services: string[]; panels: string[] }; // для boundary-правил
  stats: {
    services: number;
    panels: number;
    events: number;
    tables: number;
    routes: number;
  };
}

// — Маппинг в Archify IR (componentType enum: frontend|backend|database|cloud|security|messagebus|external) —
export interface ArchifyIRAdapter {
  toArchitectureIR(
    model: ArchitectureModel,
    opts?: { qualityProfile?: 'standard' | 'showcase' },
  ): unknown;
  toDataflowIR(
    eventFlows: { event: string; emitters: string[]; listeners: string[] }[],
  ): unknown;
  toTreeIR(layerTree: FileNode[]): unknown;
}

// — Сервисы (регистрация: phase112-architecture-intelligence.ts; паттерн phase72/81) —
export interface IArchitectureAnalyzer {
  analyze(scope?: {
    projectId?: string;
    paths?: string[];
  }): Promise<ArchitectureModel>; // DI+events+schema+routes, 0 LLM
}
export interface IArchitectureModelService {
  build(): Promise<ArchitectureModel>;
  toArchify(
    model: ArchitectureModel,
    type: 'architecture' | 'dataflow' | 'tree' | 'sequence',
  ): Promise<unknown>;
}
export interface IArchitectureVisualizationService {
  render(
    ir: unknown,
    opts?: { quality?: 'standard' | 'showcase' },
  ): Promise<{ htmlPath: string; receipt: ArchifyReceipt }>;
  compare(
    baseSnapshotId: string,
    headSnapshotId: string,
  ): Promise<{ deltaHtmlPath: string; receipt: ArchifyDeltaReceipt }>;
}
export interface ArchifyReceipt {
  ok: boolean;
  gates: string[];
  quality: string;
  sha256: string;
  sourcesVerified?: boolean;
}
export interface ArchifyDeltaReceipt {
  ok: boolean;
  proof: 'revision-pinned' | 'authored';
  summary: {
    added: number;
    changed: number;
    removed: number;
    moved: number;
    rerouted: number;
  };
  changes: {
    id: string;
    kind:
      | 'added'
      | 'changed'
      | 'removed'
      | 'moved'
      | 'rerouted'
      | 'evidenceChanged';
  }[];
}
export interface IArchitectureDiffService {
  snapshot(
    trigger:
      'task-start' | 'task-complete' | 'manual' | 'nightly' | 'pre-merge',
    gitSha?: string,
  ): Promise<{ snapshotId: string }>;
  diff(baseId: string, headId: string): Promise<ArchifyDeltaReceipt>;
  mergeConflicts(
    models: ArchitectureModel[],
  ): Promise<{ sharedIds: string[]; riskyPairs: [string, string][] }>; // Orca N-way
}
export interface IArchitectureValidationService {
  validate(model: ArchitectureModel, rules: ArchRule[]): Promise<ArchFinding[]>;
}
export interface ArchRule {
  // по образцу code-analysis boundary.mjs: «constraint comes from the config»
  id: string;
  kind: 'boundary' | 'no-cycle' | 'singleton' | 'island';
  layerGlobs?: { layer: 'kernel' | 'services' | 'panels'; include: string[] };
  disallow?: string[]; // например ['services->components', 'kernel->components']
  interface?: string; // для singleton: 'EventBus'
  severity: 'error' | 'warning' | 'info';
}
export interface ArchFinding {
  id: string;
  ruleId: string;
  severity: 'error' | 'warning' | 'info';
  kind: 'violation' | 'risk'; // ФАКТ vs ПОТЕНЦИАЛЬНЫЙ РИСК (разделение ТЗ §6)
  evidence: { path: string; line?: number; nodeIds: string[] }[];
  snapshotId?: string;
}
export interface IArchitectureHistoryService {
  timeline(projectId?: string): Promise<ArchSnapshot[]>;
  drift(fromId: string, toId: string): Promise<ArchFinding[]>; // делегируется code-analysis drift при наличии git
}
export interface ArchSnapshot {
  id: string;
  kind: string;
  gitSha?: string;
  createdAt: string;
  irBytes: number;
  receipt: ArchifyReceipt;
}

// — Dexie v46 (schema-versions.ts, конвенция: полное дублирование stores + добавление в конец) —
//   archSnapshots:  '++id, kind, createdAt, gitSha'
//   archFindings:   '++id, ruleId, severity, snapshotId, createdAt'
//   (HTML-артефакты 0.84–2.67 МБ — в отдельную БД aios-attachments, НЕ в main Dexie)

// — EventBus (новая группа event-registry; паттерн event('architecture:…', z.object)) —
//   architecture:analyzed        { modelStats }
//   architecture:snapshot:created { snapshotId, trigger, gitSha? }
//   architecture:diff:ready     { baseId, headId, receipt }
//   architecture:rendered        { htmlPath, receipt }
//   architecture:violation:found { finding }   // + outbox-паттерн (EventBus lossy, B-02/B-03)

// — Инструмент агентов (tool-executor.ts: append в tools + branch в execute, паттерн t-code:647) —
export interface TArchTool {
  id: 't-arch';
  ops: {
    op: 'render' | 'compare' | 'validate' | 'snapshot';
    payload: Record<string, unknown>;
  };
}
```

### 11.2 Концепция Architecture Studio

[ПРЕДЛОЖЕНИЕ] Концепция: **не отдельное приложение, а один новый Panel** (`/architecture-studio`) + iframe-компонент + вкладки-представления, реализованные по образцу существующих панелей. Роутинг — через route-registry (234 элемента, `route-registry.tsx:44`); панель — `React.lazy` в `route-imports.tsx` (216 импортов — добавить 217-й).

| Представление                    | Механика                                                                                                                                                                               | Живой-UI или HTML-артефакт?    |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| **System Map**                   | vis-network на ArchitectureModel (расширение ArchitectureMapPanel: те же 85 строк паттерна) + boundaries-группы                                                                        | Живой UI (интерактив, фильтры) |
| **Module Explorer**              | дерево 143 фаз → домены (FileTreeSection-паттерн) + счётчики сервисов                                                                                                                  | Живой UI                       |
| **Dependency Explorer**          | impact-BFS поверх module-graph (обобщение DependencyMapPanel.calculateImpact)                                                                                                          | Живой UI                       |
| **Data Flow**                    | EventBus-потоки: событие → подписчики (детерминированно из subscribeAll) — vis-network directed                                                                                        | Живой UI                       |
| **Agent Workflow**               | sequence-диаграмма инструментного вызова (t-code/t-mcp → Sandbox/MCP) — Archify IR → HTML                                                                                              | **HTML-артефакт** (iframe)     |
| **Architecture Diff**            | Before/Delta/After от `compare` — iframe + список изменений                                                                                                                            | **HTML-артефакт**              |
| **Code-to-Component Navigation** | `drilldowns/href` в артефакте открывают `?from=`-навигацию; в OS — маршрут `/architecture-studio/component/:id` с Монако-просмотром файла (monaco уже в дереве) и file:line-подсветкой | Гибрид                         |
| **Architecture History**         | таймлайн archSnapshots (EventsTimeline-паттерн) + drift-кнопка                                                                                                                         | Живой UI                       |

**Разделение (по требованию ТЗ):** живой UI (vis-network/React Flow) — для исследования рантайм-данных, где нужен фильтр/фокус без генерации; HTML-артефакты Archify — для **публикации и доказательства** (пруф-цитаты, байтовая воспроизводимость, share-ссылка, delta-легенды, story-видео). Критерий: если артефакт должен пережить сессию, быть отправленным или верифицируемым — это Archify; если это живая отладка — vis-network. Если бы можно было добавить только одно — это iframe-компонент ArchifyViewer (`?embed=1` + `#focus/#route` deep-links, глобальный `Archify` JS API в готовом HTML; postMessage-API нет — iframe + URL-параметры + внутренние JS-хэндлеры, `[UNVERIFIED]` для кейсов вне этих поверхностей).

**Технические заметки:** HTML ~1 МБ/артефакт → хранить в `aios-attachments` (отдельная Dexie-БД — уже существующий паттерн `attachment-dexie.ts:10-16`), не в main Dexie; iframe с `sandbox`-атрибутом + `srcdoc`/Blob-URL; тема — свет/тьма через `?theme=`.

## 12. Совместимость и три варианта интеграции (ТЗ §11–12)

### 12.1 Техническая совместимость (ТЗ §11)

| Требование                     | Archify [файл:строка]                                                                                                                                                                                                                                          | Вердикт                                                      |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Node.js                        | ≥18 (пакеты), root pnpm 12; наш sidecar `server/sync-server.mjs` — Node ≥22                                                                                                                                                                                    | ✅ совместимо                                                |
| TypeScript                     | рендеры — plain ESM .mjs; code-analysis — TS-компилятор 5.9.3 в vendor                                                                                                                                                                                         | ✅                                                           |
| **Windows 10**                 | первоклассно: CI windows-latest, `path.win32`/PATHEXT/chrome.exe/Edge-пробы (`visual-check-browser.mjs:13-96`), 5 профилей path-тестов (`run-windows-path-tests.mjs:14-15`), Windows-reserved-имена в схемах                                                   | ✅                                                           |
| **OpenCode Desktop 1.19.4**    | opencode — официальный switcher-id (`llms.txt:9`); скилл устанавливается через `npx skills add … --agent opencode`; альтернатива — ручной вызов `node bin/archify.mjs` из агента через Bash                                                                    | ✅                                                           |
| **PowerShell 5.1**             | документирован в CONTRIBUTING (`CONTRIBUTING.md:273-281`); сам CLI не требует bash-семантики (команды — `node …`), скрипты репо — .mjs                                                                                                                         | ✅ (вызов через `node`, не bash-обёртки)                     |
| Слабое железо (E-350, 11.6 ГБ) | рендер диаграммы — чистая JS-строковая сборка (секунды, отмечен +27–28% speedup на dense-графах); browser-check/video требуют Chrome (тяжело — опционально); **code-analysis на полном репо: 264 TS-файла → минуты, raw-facts 43 МБ** — на E-350 кратно дольше | 🟡 рендер ✅, code-analysis только по требованию + `--scope` |
| Зависимости                    | **ноль runtime-зависимостей**, только `node:`-builtin, нет нативных модулей; ajv-валидаторы прегенерированы                                                                                                                                                    | ✅ идеально                                                  |
| Локальная генерация            | всё офлайн; единственная сеть — опциональный update-check GET (`ARCHIFY_UPDATE_CHECK_DISABLED=1`) и явный `brands capture`; story даже блокирует сеть в Chrome                                                                                                 | ✅                                                           |
| Сетевой доступ при установке   | один раз: `npx skills add https://archify.si` (или `--copy` из клона); далее — офлайн                                                                                                                                                                          | ✅                                                           |
| Размер артефактов              | HTML 840 КБ–2.67 МБ; IR 2.4–7.5 КБ; SVG-экспорт лёгкий                                                                                                                                                                                                         | 🟡 приемлемо, хранить в attachments                          |
| Большие репозитории            | cap 8192 файлов в offer-probe; реальные бенчи: httpx — ~2 мин ориентации на «обычном» железе; зафиксирован принцип «report measured latency rather than fixed speed promise» (`USAGE.md:127`)                                                                  | 🟡 на E-350 — scoped-запуски                                 |

### 12.2 Разделение Skill / CLI / Service

- **Через Skill (агент OpenCode):** все 10 типов диаграмм, explainer, story, PR-walkthrough, code-analysis + diagnosis — полный протокол SKILL.md (валидация→ремонт→receipt). Максимальное качество, минимальная интеграция: 0 строк кода в OS.
- **Через CLI (sidecar-роуты):** `render/compare/export-svg/drift/task` — для автоматических пайплайнов OS (cron, pre-merge) без агента в контуре.
- **Через Service (браузер):** только детерминированная сборка ArchitectureModel + хранение + iframe-отображение. **Портить рендеры в браузер нельзя** (`node:fs/child_process/git`; `[UNVERIFIED]` бандлинг чистой layout-части — оценка: трудоемко, не для MVP).

### 12.3 Три варианта интеграции (ТЗ §12)

| Критерий               | **A — Minimal** (Skill + iframe + attachments)  | **B — Architecture Studio** (A + модель + снапшоты + diff + validation)                          | **C — Architecture Intelligence** (B + pre-merge-гейты + debate-контур + auto-диагностика) |
| ---------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| Сложность              | ~3–5 дней                                       | ~3–4 недели                                                                                      | ~2–3 месяца                                                                                |
| Новые модули           | iframe-компонент, вкладка в существующей панели | + 4 сервиса (§10), панель Studio, Dexie v46 (2 таблицы), sidecar-роуты, t-arch-инструмент        | + validation-конфиг, debate-стратегия, worktree-bridge, cron-цикл                          |
| Изменения существующих | route-registry (+1), attachments (Blob)         | + tool-executor, event-registry (группа), GraphStudio (источник), TaskDetailModal (вкладка diff) | + Research Cockpit (тип сессии), DebateKnowledgeSync, AGEMS-гейты                          |
| Зависимости            | Node на машине (есть), Archify Skill (npx)      | те же + git для drift                                                                            | те же + политика границ в конфиге                                                          |
| Стоимость поддержки    | ~0 (Skill обновляется сам, версии pin)          | низкая (наши сервисы тонкие; Archify-интерфейс стабилен 2.x-контрактом)                          | средняя (правила, дебаты, cron)                                                            |
| Риски                  | почти нет                                       | полная модель DI на старте — прогрев; IndexedDB-рост (квоты)                                     | LLM-зависимость абстракций; ложные срабатывания границ; E-350-latency code-analysis        |
| Производительность     | рендер секунды; iframe 1 МБ                     | снапшот <1 с (в памяти), diff делегирован                                                        | code-analysis — только scoped/cron                                                         |
| Практическая польза    | красивые верифицируемые диаграммы «по запросу»  | + самопознание: карта OS, история, диффы, правила                                                | + контроль развития: гейты для Orca-агентов, архитектурные дебаты, Self-Aware Layer        |

**Рекомендация: A → B немедленно, C — по триггерам** (после 2+ параллельных coding-агентов на worktrees и первого реального pre-merge-кейса; debate-контур — после накопления 10+ снапшотов). Вариант B закрывает 9 из 10 экспериментов ТЗ §13 (кроме №7 — автоматический post-agent diff — это уже C).

## 13. Практические эксперименты (ТЗ п.13) — на реальной кодовой базе SuperAgents OS

| #   | Эксперимент                   | Команда/путь                                                                                                                | Ожидаемый результат                                 | Критерий успеха                                                                  |
| --- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------- |
| 1   | Карта всей архитектуры        | Skill: architecture-diagram от агента на репо (auto-layout, showcase)                                                       | читаемая карта OS ≤60 компонентов                   | receipt без repairs>2; человек находит любой сервис ≤30 с                        |
| 2   | Kernel→Services→Panels        | boundary-конфиг: 3 слоя-глоба + disallow cross-imports; `code-analysis check --fail-on warning`                             | находки boundary = 0 в main                         | 0 ошибок границ; findings пуст                                                   |
| 3   | Зависимости Wiki-Brain        | IR от агента: wiki-brain services + Dexie-БД + vault + LLMRegistry                                                          | диаграмма с 12–15 узлами, sources на каждый сервис  | каждая цитата file:line проходит git-верификацию (receipt green)                 |
| 4   | AssistantPanel ↔ Agent Engine | sequence-диаграмма: assistant → tool-executor → t-code → sandbox.worker                                                     | цепочка с реальными именами инструментов и лимитами | трасса совпадает с кодом (t-search 620/t-code 647/t-mcp 666)                     |
| 5   | EventBus                      | dataflow-IR из subscribeAll-дампа: 280 событий → топ-подписчики                                                             | карта «кто кого слушает»                            | детерминированно воспроизводимо из дампа (скрипт)                                |
| 6   | Diff двух коммитов            | `archify compare architecture base.json head.json` на IR двух соседних релизов OS (или `code-analysis drift --base --head`) | Before/Delta/After с receipt                        | классификация изменений совпадает с CHANGELOG                                    |
| 7   | Post-agent изменения          | (уровень C): триггер task-complete → drift worktree↔main                                                                    | findings ≤ N, delta-HTML                            | 0 пропущенных boundary-нарушений (на инжектированном тесте)                      |
| 8   | Циклические зависимости       | `code-analysis check` → importCycle/cycle                                                                                   | список SCC в src/kernel                             | madge (уже в репо как check:circular-kernel) даёт тот же набор — кросс-валидация |
| 9   | Доков↔кода соответствие       | сравнение диаграммы из DocumentationPanel с IR от кода; расхождения — в debate                                              | список расхождений                                  | ≥80% пунктов README-архитектуры подтверждены кодом                               |
| 10  | Диаграмма→код навигация       | `drilldowns` в IR: каждый узел → файл в Монако                                                                              | интерактивная карта                                 | клик по любому компоненту открывает файл:line                                    |

Все эксперименты выполняются на машине пользователя (Windows 10) через OpenCode Skill; №5–6 — также через sidecar. Критерии №1–№8 детерминированы, №9 — с LLM-судьёй debate.

## 14. Ограничения и риски (ТЗ п.14)

1. **Порт в браузер невозможен для code-analysis** (git-сабпроцессы, TS-компилятор, child_process) и нецелесообразен для рендеров (fs-обёртки) — только Node-поверхности. Митигация: sidecar уже Node ≥22.
2. **E-350 + 43 МБ raw-facts**: полный code-analysis тяжёл; mitigate `--scope`, кэш module-graph по SHA, cron-ночь.
3. **LLM-зависимость абстракции**: Archify намеренно отдаёт naming/группировку модели — слабая модель даст плохую карту (Archify сам держит `ordinary-model-floor`-бенч). Митигация: наши LLMRegistry-фолбэки + repair-протокол (2 попытки).
4. **Артефакты 1–2.67 МБ × N снапшотов**: рост IndexedDB. Митигация: attachments-БД + retention (храним IR всегда, HTML — по политике, регенерация детерминирована!).
5. **Delta — про IR, не про код**: «no runtime impact, causality, risk, or mergeability is inferred» — не путать архитектурный дифф с semantic-merge-конфликтами.
6. **EventBus lossy** (контракт B-02/B-03) — триггеры снапшотов нельзя вешать на события без outbox-паттерна (вывод GBrain-исследования применим дословно).
7. **Однофамильцы**: npm/маркетплейс-«Archify» — чужие; установка только `skills add https://archify.si` или из клона; pin версии скилла в проекте.
8. **Совместимость IR**: контракт 2.x стабилен, но `schema_version`-миграций мало (только workflow v2) — при смене major перепроверить; pin receipt'ы.

## 15. План реализации и рекомендации по MVP (ТЗ п.12+15)

**MVP = Вариант A + каркас B (≈1 неделя):**

1. Установить `archify` + `archify-pr` скиллы для OpenCode (`npx -y skills@latest add https://archify.si --skill archify --skill archify-pr --agent opencode --global --copy --yes`, затем `node <path>/bin/archify.mjs doctor`).
2. Прогнать эксперименты №1–№4 на репо SuperAgents OS; артефакты → `aios-attachments`; iframe-компонент ArchifyViewer + вкладка в существующей панели (route-registry +1).
3. Положить `ArchitectureModelService.build()` (детерминированный сбор DI+events+schema+routes — ~300 строк, без LLM) и `toArchifyIR` — фундамент B.
4. Определить `boundary`-конфиг Kernel→Services→Panels и прогнать №2/№8.

**Затем (3–4 недели, Вариант B):** `archSnapshots` (Dexie v46) + DiffService + ValidationService + панель Architecture Studio (уровни A–E) + sidecar-роуты `/api/archify/*` + инструмент `t-arch`. **Триггеры для C:** ≥2 параллельных coding-агентов на worktrees (Orca-сценарий §8) → pre-merge-гейт; ≥10 снапшотов → debate-стратегия architecture_review (§9).

**Главный принцип ТЗ выполнен:** Self-Aware Architecture Layer = **детерминированная модель (факты OS) + LLM-абстракция (агенты OS) + Archify-детерминизм (валидация/рендер/delta/верификация цитат) + Debate/Synthesis (интерпретация)**. OS не просто рисует диаграммы — она знает состав своих сервисов/событий/таблиц/маршрутов из собственных реестров, проверяет правила, диффирует состояния и предъявляет агентам доказательства с file:line-цитатами.

## 16. Ссылки на исходный код и документацию (ТЗ п.16)

- **Archify:** клон `github.com/tt-a1i/archify` @ v3.3.5 (2026-12-10) — все `файл:строка`; лично проверены: `archify/SKILL.md:37-77` (workflow + Type router), `schemas/architecture.schema.json` + `schemas/README.md`, `bin/cli/runtime.mjs:15-57` (полный COMMAND_USAGE: finalize/compare/drift/story/pr/code-analysis), `test/golden.mjs:1-5` (байтовый детерминизм), `archify/package.json` (ноль runtime-deps, Node ≥18), vendor 9.9 МБ TS, `assets/template.html` (0 CDN), `examples/` (840 КБ–2.67 МБ), `delta/architecture-delta.mjs:254`, CHANGELOG/ROADMAP/REVIEWING/benchmarks.
- **SuperAgents OS:** клон `github.com/egilyad/ai-os-new` @ v4.5.0 — все `файл:строка`: package.json (react 19.2.5/vite 8.1.6/TS 6.0.2/vis-network/@xyflow/mermaid 12.2.0/monaco), `ArchitectureMapPanel.tsx:10`, `DependencyMapPanel.tsx:7`, `VisGraph.tsx:2`, `workspace-service.ts:22-28`, `tool-executor.ts:239-683`, `route-registry.tsx`, `schema-versions.ts` (DEXIE_VERSION 45), event-registry (280 событий), `server/sync-server.mjs`, `opencode.jsonc`, `debate-strategy-definitions.ts`, `research-engine-service.ts:103`, `synthesis-engine.ts:24`.
- **Родственные исследования серии:** Orca/worktrees (параллельные агенты, pre-merge), GBrain (provenance/trust, outbox против lossy-EventBus, supersede) — их выводы переиспользованы в §7.3, 8, 9.
- **Осторожность с однофамильцами:** «Archify» на Product Hunt — браузерное расширение (команда Archify ведёт журнал disambiguation `journal/geo-2026-11/`); исследование основано исключительно на клоне `tt-a1i/archify`.

**Разделение фактов/предположений/предложений (по требованию ТЗ):** `[ФАКТ]` — всё с `файл:строка` обеих систем (включая личные проверки: SKILL-workflow, схемы, COMMAND_USAGE, детерминизм, размеры, offline); `[ПРЕДПОЛОЖЕНИЕ]` — оценки производительности на E-350 (экстраполяция бенчмарков), переносимость viewer-iframe; `[ПРЕДЛОЖЕНИЕ]` — все компоненты §10, сценарии §7–9, варианты §13, план §16; `[UNVERIFIED]` — браузерный бандлинг layout-ядра Archify, postMessage-API (отсутствует — подтверждено grep'ом, но iframe-интеграция вне `?embed/#focus/#route/Archify-JS` не тестировалась).
