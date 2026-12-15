# Archify × SuperAgents OS — глубокое техническое исследование и архитектурная интеграция

> **Дата:** 10 декабря 2026 г.
> **Объекты:** [tt-a1i/archify](https://github.com/tt-a1i/archify) (v3.3.5, Apache-2.0) и [egilyad/ai-os-new](https://github.com/egilyad/ai-os-new) (SuperAgents OS v4.5.0, ваш репозиторий).
> **Метод:** клонирование обоих репозиториев, построчное чтение исходников, запуск Archify **на реальной кодовой базе SuperAgents OS** (code-analysis, compare, drift, render, export-svg), проверка детерминизма байт-в-байт.
> **Главный вопрос:** можно ли превратить архитектурную визуализацию в полноценную интеллектуальную подсистему SuperAgents OS — Self-Aware Architecture Layer, который понимает реальный код, показывает зависимости, обнаруживает архитектурные изменения и помогает агентам ориентироваться в кодовой базе?
> **Короткий ответ: да, и это дешевле, чем кажется.** Archify уже сегодня анализирует SuperAgents OS из коробки (эксперимент №1 ниже) и уже используется в проекте (docs/diagrams/superagents-architecture.html сгенерирован archify 3.2.0). Ключевой дефицит — не визуализация, а **связка «реальный код → модель → панель»**, которую предлагаем закрыть набором из 4 новых сервисов (раздел 10).

---

## 1. Executive Summary

**Что такое Archify.** Зрелый CLI-инструмент и OpenCode/Claude Code Skill (200K+ установок, 446 коммитов основного автора, релизы каждые несколько дней, декабрь 2026 — v3.3.5). Apache-2.0 — код можно свободно встраивать. Три слоя: (1) **рендерер типизированных JSON → детерминированные standalone HTML/SVG** для 11 типов диаграмм (architecture, workflow, sequence, dataflow, lifecycle, erd, class, tree, timeline, waterfall + explainer); (2) **модуль code-analysis** — статический анализ реальных репозиториев на 8 языках (TS/JS, Python, Java, Go, Rust, C, C++), правила циклов/связности/хабов/границ, findings с severity и доказательствами; (3) **подсистемы доставки** — compare (Before/Delta/After), PR-walkthrough, story/video, explainer-страницы.

**Что уже есть в SuperAgents OS (факты, не предположения).** В репозитории уже живут: `ArchitectureMapPanel` + `architecture-graph.service.ts` (граф DI-контейнера «как есть»), `DependencyMapPanel` (impact-анализ), `ArchitectureReviewService` (циклы, дубликаты, крупные файлы — по 40 файлам regex-ом), `DEPENDENCY_MAP.md` (ручная карта, 17 сервисов из 885), archify-диаграмма `docs/diagrams/superagents-architecture.html` (v3.2.0, статичная), mermaid в чате. Масштаб: **885 сервисов, 362 контракта, 848 панелей, 582 события** (scripts/opencode/stats.mjs) при 180K строк TS. Существующие механизмы — точечные и не связаны: граф DI не знает про import-циклы, DEPENDENCY_MAP.md отстал от кода (17 из 885 сервисов), archify-диаграмма статична и не имеет JSON-исходника в репозитории.

**Результаты практических экспериментов (раздел 13):**

- **№1 code-analysis из коробки:** 2901 TS-файлов за 30 сек, 777 находок; найден реальный import-цикл `src/i18n → src/kernel → src/shared → src/i18n` (error), цикл `src → src/components → src` и hotspot `buildDebateSystemContent` — cyclomatic complexity **308** в функции 1365 строк (warning). Всё это недоступно текущим механизмам ОС.
- **№2 детерминизм:** два рендера одной диаграммы байт-в-байт идентичны (SHA256 совпадает) — можно кэшировать и интегрировать в CI.
- **№3 compare:** semantic diff двух architecture.json (base/head) с классификацией added/changed/removed/moved/rerouted + change-marks (ghost-узлы удалённых компонентов).
- **№4 drift между коммитами:** механика работает (3698→3709 файлов), но 72 ребра из DEPENDENCY_MAP получили `inconclusive` — честный отказ Archify утверждать дрейф без верифицируемого ребра. Урок: ребра должны описывать **module imports**, а не DI-инъекции, и компоненты должны маппиться на реальные каталоги.

**Рекомендация (раздел 15).** Вариант **B — Integrated Architecture Studio** как целевой, реализуемый поэтапно: P0 — пайплайн «code → module-graph → architecture.json» + перерождение ArchitectureMapPanel; P1 — Architecture Diff (compare/drift) и навигация диаграмма↔код; P2 — Architecture Intelligence (boundary-правила Kernel→Services→Panels, интеграция с Debate Engine и параллельными агентами). Archify встраивается **как генератор артефактов** (CLI/Skill из OpenCode), модель данных остаётся в SuperAgents OS — второй граф знаний не создаётся.

---

## 2. Архитектура Archify (по исходному коду)

### 2.1. Пакетная структура (pnpm-workspace, Node ≥18)

```
archify-repository/
├── archify/                    # основной пакет (bin: archify, ~30 команд)
│   ├── bin/                    # CLI: archify.mjs, cli/{finalize,compare,delivery…}.mjs,
│   │                           #   export-svg, visual-check (974 строки!)
│   ├── renderers/              # 11 рендереров + shared/ (40 модулей: geometry, route-quality,
│   │                           #   svg-bake, desktop-readability, repository-evidence…)
│   ├── schemas/                # 14 JSON-Schema (ajv): architecture, erd, pr-pack, common…
│   ├── delta/                  # architecture-delta.mjs (1353 строки): canonical → compare → delta-SVG
│   ├── pr/                     # PR-walkthrough: build/attach/preflight (GitHub/GitLab)
│   ├── story/                  # story-режим: анимация, stage, video (WebM/MP4 1080p)
│   ├── explainer/              # одностраничные «объяснители» с panel-patch
│   ├── modules/code-analysis/  # ОТДЕЛЬНЫЙ пакет: static analysis, 8 языков
│   ├── examples/               # 39 проверенных примеров (включая checkout-platform base/head для diff)
│   └── SKILL.md                # ~300 строк инструкций для AI-агентов (OpenCode/Claude/Codex)
├── viewer/                     # отдельный Viewer-runtime (search, focus, drilldown, share-cards)
├── integrations/, tools/, benchmarks/, journal/ — вспомогательное
```

### 2.2. Typed JSON IR — ядро всего

Диаграмма — это JSON, валидируемый ajv-схемой (`archify/schemas/architecture.schema.json`):

```jsonc
{
  "schema_version": 1,
  "diagram_type": "architecture",
  "meta": {
    "title": "…", "quality_profile": "standard|showcase",
    "repository": { "url": "https://github.com/…", "revision": "<40-hex>", "provider": "github" }
  },
  "layout": { "mode": "auto" },           // авто-раскладка ИЛИ ручные pos [x,y]
  "components": [                          // узлы
    { "id": "api", "type": "backend|cloud|database|external|messagebus|security",
      "label": "API", "sublabel": "v2", "icon": "…", "brand": "…",
      "sources": [{ "path": "src/api/server.ts", "line": 42, "label": "impl" }],  // ≤3, реальные пути
      "row"/"col" | "pos"+"size",           // grid ИЛИ free
      "explanation": "1–1200 символов",     // Semantic Passport в интерактиве
      "drilldowns": ["module.html"] }       // навигация overview→module→detail
  ],
  "connections": [                          // направленные рёбра
    { "id": "users-to-cdn", "from": "users", "to": "cdn", "label": "HTTPS",
      "variant": "emphasis|security", "fromSide"/"toSide": "left|right|…",
      "route": "auto|straight|orthogonal-h", "via": [[x,y]], "change": "added|modified|removed" }
  ],
  "boundaries": [ { "kind": "region|security-group", "label": "AWS us-west-2", "wraps": ["api","db"] } ],
  "cards": [ { "dot": "cyan", "title": "Edge", "items": ["…"] } ]
}
```

`change`-метки (`common.schema.json#/$defs/changeStatus`: added/modified/removed/unchanged) — это и есть Before/Delta/After: удалённые узлы остаются «призраками» на авторской позиции, изменённые получают бейдж `~`, добавленные `+`; при наличии меток включается **change review mode** — всё приглушается, кроме изменённых узлов и их 1-хоп соседей (`renderers/shared/change-marks.mjs:26-55`).

### 2.3. Детерминированный рендер

`render` → `validate` (ajv + semantic-валидаторы) → размещение (`renderers/architecture/`: automatic-placement, junction-placement, straight-chain, frame-lane — 12K строк) → маршрутизация с минимизацией пересечений (routing.mjs, route-crossings, `resolvedCrossovers` — метрика качества) → проверка читабельности (desktop-readability) → единый standalone HTML (~950 КБ, inline CSS/SVG/JS, ноль внешних запросов). Экспорты: SVG (`export-svg`, темы light/dark), PNG/WebP/JPG (через Chrome/CDP), WebM/MP4 (story video), печать в PDF.

**Детерминизм — ключевой инвариант проекта:** CHANGELOG ведёт учёт «byte-identical» изменений; corpus-replay (`scripts/replay-corpus.mjs`) сравнивает хэши рендеров между версиями; в v3.3.5 ускорение рендера на 27–28% описано как «zero byte differences». Подтверждено нашим экспериментом №2.

### 2.4. Code Analysis — статический анализатор (modules/code-analysis)

Пайплайн из 4 стадий (`ARCHITECTURE.md`, `lib/analysis.mjs`):

1. **Extract** (`extract/<lang>/`): адаптер по `--language`; TS/JS — TypeScript Compiler API (adapterRevision 30, `typescript@5.9.3`); Python — трансплантированный Pyright-парсер в Node; Java — java-parser CST; Go/Rust/C/C++ — source-only профили. Данные: файлы, импорты, символы, неразрешённые зависимости (`raw-facts.json` + схема).
2. **Graphs** (`graphs/module.mjs`): группировка файлов в модули (конфиг / границы пакетов / глубина каталогов), агрегация зависимостей, метрики fanIn/fanOut/instability/loc (`module-graph.schema.json`).
3. **Evaluate** (`evaluate/rules/`): `coupling/import-cycle`, `coupling/cycle` (SCC на модулях), `coupling/hub`, `coupling/concentration`, `coupling/internal-leak`, `architecture/boundary` (заявленные границы), `complexity/function` (цикломатическая), `redundancy/duplicate-block|jscpd`. Findings: severity error/warning/info + subjects + evidence (path:line).
4. **Overlay** (`overlay/`): маппинг авторских компонентов на модули кода (по `sources` или `--map`), инжект находок в поставленную диаграмму, Atlas (интерактивная карта репозитория).

Качественные решения: всё **статично и детерминированно** («No target code executes»); каждое утверждение несёт доказательство `path:line`; `check --json` отдаёт `investigation.leads` — приоритизированные зацепки для агента; baseline + сравнение запусков + `--new-only` для CI-гейтинга; `task --finding` генерирует AI-задачу с проверкой evidence против рабочего дерева (`verify-change`), `--question --entry` — source-ориентацию для анализа функции.

### 2.5. Compare / Drift — архитектурное сравнение

- `archify compare architecture base.json head.json` → receipt-JSON + delta-HTML из трёх панелей (base | delta | head). `compareArchitecture()` (delta/architecture-delta.mjs:254): канонизация (сортировка ключей по codepoint), стабильный индекс по `components[].id` (обязателен; connections — тоже), `compareEntities` по полям → классификация: components added/changed/evidenceChanged/removed/**moved** (изменился pos), connections added/changed/removed/**rerouted**; sha256 raw/semantic для обеих сторон; **proofLevel: `revision-pinned`** только если оба `meta.repository.revision` — полные 40-hex SHA и оба файла верифицированы, иначе `authored`. Guard: `delta/no-shared-component-id` (нет общих ID → отказ), `delta/repository-mismatch` (разные репозитории → отказ).
- `code-analysis drift <repo> --base <sha> --head <sha> --ir arch.json`: анализ обоих коммитов одним адаптером, сведение рёбер к заявленным компонентам; summary: newUndeclared / newDeclared / previouslyObserved / notObservedAtHead / inconclusive; выход — `architecture-drift.{json,html}` с diff-панелями и Markdown-handoff. Ключевой guard: рёбра без доказательств или с неоднозначным владением получают `inconclusive`, а не ложный «дрейф» — подтверждено экспериментом №4.

### 2.6. PR-walkthrough / Story / Explainer

- `pr preflight/validate/build/attach` (archify-pr Skill): three-dot diff, merged-superset с change-марками, авто-attach к GitHub PR / GitLab MR.
- `story draft/attach/svg/stage/video`: хореография компонентов над диаграммой, WebM/MP4 1080p.
- Explainer: одностраничный ответ «вывод сначала» с панелями, диаграммами, нумерованными источниками; строгая offline-проверка (запрещены external CSS/URL; шрифты — data:URL).

### 2.7. SKILL.md — агентный контракт

Skill (~300 строк, v3.3) для OpenCode/Claude Code/Codex/Cursor: маршрутизация артефактов; `.archify/<type>-<slug>-<ts>/` папки на запрос; `finalize` как единственный вход (validate → deliver → strict check → real-browser check, останавливается на первом непрошедшем гейте, с лимитом репараций); режимы explainer offer/on-demand/proactive/always-on; code-analysis «prepare — создаёт workbench и выходит»; «No repository is required»; для README — статичный SVG по умолчанию. Отдельный `references/repository-authoring.md` — правила трассировки исходников (evidence на первом драфте, pinned-commit источники).

### 2.8. Что заявлено в README и чем это подтверждается в коде

| Заявление                   | Подтверждение в коде                                                              |
| --------------------------- | --------------------------------------------------------------------------------- |
| 10/11 типов диаграмм        | schemas/ — 11 схем, включая explainer и pr-pack                                   |
| Interactive HTML            | viewer/, drilldowns, Semantic Passport                                            |
| Typed JSON IR               | 14 ajv-схем + semantic-валидаторы (arch/unknown-endpoint и т.д.)                  |
| Deterministic rendering     | replay-corpus, «byte-identical» в CHANGELOG, наш эксперимент №2                   |
| Source references           | repository-evidence.mjs: пути проверяются по git-revision (file-missing — ошибка) |
| Architecture Diagnosis      | code-analysis: 7 правил + investigation.leads                                     |
| Before/Delta/After          | delta/change-marks (ghosts), compare receipt, drift                               |
| PR walkthroughs             | pr/ (build/attach/preflight), manifest-схема                                      |
| Story video                 | story/: WebM/MP4, fps 30/60                                                       |
| PNG/SVG/HTML/WebM           | export-svg, visual-check (CDP-скриншоты), story video                             |
| Upstream/downstream tracing | module-graph fanIn/fanOut; Atlas; question-calls                                  |

---

## 3. Сравнение Archify и Graph Engine SuperAgents OS

### 3.1. Что есть в SuperAgents OS сегодня (файлы-факты)

| Механизм                          | Файлы                                                                                                     | Что делает                                                                                                                                                | Ограничения                                                                                                                                             |
| --------------------------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **DI-граф (аналог Graph Engine)** | `src/kernel/services/viz/architecture-graph.service.ts` (57 строк), `contracts/viz/architecture-graph.ts` | Строит nodes/edges из живого контейнера: `getServices()` + `getDependencies()`; классификация узлов — 7 regex-правил (DOMAIN_RULES); degree = число рёбер | Безнаправленный (дубли рёбер схлопываются), нет типов связей (все `dependency`), вес всегда 1                                                           |
| **ArchitectureMapPanel**          | `src/components/ArchitectureMapPanel.tsx` (85 строк)                                                      | Рисует DI-граф через `KnowledgeGraphView` (vis-network)                                                                                                   | Только runtime-контейнер; кодовые import-ы невидимы                                                                                                     |
| **DependencyMapPanel**            | `src/components/DependencyMapPanel.tsx` (122 строки)                                                      | Выбор узла → расчёт impacted (обратные зависимости)                                                                                                       | Тот же источник; нет истории, нет diff                                                                                                                  |
| **ArchitectureReviewService**     | `src/kernel/services/architecture-review-service.ts` (319 строк)                                          | Циклы (DFS по regex-импортам), near-duplicates (размер файлов ±15%), крупные файлы/каталоги/глубина; parseDebtReport из DEBT.md                           | **DEFAULT_DEP_SCAN_FILES=40** — сканирует только 40 крупнейших файлов regex-ом `/from '…'/`; разрешение импортов наивное (endsWith), без tsconfig-paths |
| **DEPENDENCY_MAP.md**             | 224 строки, v4.5.0                                                                                        | Ручная карта DI-инъекций                                                                                                                                  | **17 сервисов из 885** (~2%); уже отстал (см. ниже)                                                                                                     |
| **Project/Topic Graph**           | `project-graph/`, `topic-graph/` (Dexie)                                                                  | Универсальный ER-граф проекта и тематический граф знаний                                                                                                  | Не про кодовую архитектуру: сущности, топики                                                                                                            |
| **Wiki-Brain**                    | `wiki-brain/` (3.7K строк)                                                                                | Статьи, связанные панели/маршруты/тесты (`gen-wiki-connections.mjs`)                                                                                      | Связи статья↔панель↔тест — генерируются из manifest, не из кода                                                                                         |
| **CBM MCP** (внешний)             | AGENTS.md                                                                                                 | codebase-memory-mcp: 38K узлов, 175K рёбер, search_graph/trace_path/get_architecture/detect_changes                                                       | Внешний бинарник вне репозитория; не встроен в UI/EventBus                                                                                              |
| **archify-диаграмма**             | `docs/diagrams/superagents-architecture.html` (14 907 строк, archify 3.2.0)                               | Статичная диаграмма общей архитектуры                                                                                                                     | **JSON-исходник не сохранён в репозитории** → невозможно сравнить/обновить                                                                              |
| **Mermaid в чате**                | `ChatPanel/MermaidDiagram.tsx`                                                                            | Рендер mermaid-блоков ответов ассистента                                                                                                                  | Не типизирован, не верифицирован, не связан с кодом                                                                                                     |

**Проверка актуальности DEPENDENCY_MAP.md:** в файле 17 сервисов; реальных сервисов — 885 (`scripts/opencode/stats.mjs`), в `src/kernel/services/` — 364 TS-файла и 94 поддиректории. Пример расхождения: `DEPENDENCY_MAP.md` описывает `KeyService → {IEventBus, ISecurityService, IPricingService, IDatabaseService}`, но не знает о 94 сервисных группах (agems-*, assistant, topic-graph, wiki-brain и т.д.), появившихся после v4.5.0. **Вывод: текущая документационная модель архитектуры покрывает ~2% системы и не проверяется автоматически.**

### 3.2. Ответы на пять вопросов раздела 3 задания

**1. Какие возможности Archify отсутствуют в Graph Engine?**

- Типизация узлов **и рёбер** (у нас все рёбра `kind:'dependency'`, weight 1; у Archify — label/variant/fromSide/route/via/change);
- Направленность и семантика связей (upstream/downstream, `import` vs `declared` vs `observed`);
- **Source evidence**: каждый узел/ребро несёт `path:line` в пиннед-коммите — у нас узлы не знают, откуда они;
- **Semantic diff архитектуры** (added/changed/removed/moved/rerouted + ghost-режим) — у нас нет ничего похожего;
- **Проверка достоверности против кода**: repository-evidence (file-missing на пиннед-ревизии), drift с inconclusive-состояниями — наш ArchitectureReviewService не верифицирует заявленное;
- Детерминированная раскладка с минимизацией пересечений (12K строк placement/routing) против vis-network физики;
- Типизированные schema-валидаторы (ajv) для модели диаграммы — у нас модель даже не сериализуется;
- Измеримое качество (resolvedCrossovers, desktopReadabilityIssues) и реплей-корпус между версиями;
- Экспорт в standalone-артефакты (HTML/SVG/WebM) для wiki/PR/обсуждений.

**2. Какие возможности Graph Engine сильнее?**

- **Живой контейнер как источник**: `getDependencies()` берётся из реального DI в рантайме — точнее любого статического анализа для инъекций (Archify этого про наш код не знает вовсе);
- Встраивание в UI/EventBus/Wiki-Brain/дебаты — интерактивность первого класса (клик → `/services`, impact-анализ);
- Персистентность (Dexie) и полнографовые операции Project/Topic Graph (multi-hop traversal в `project-graph-service.ts`);
- Локализация и тёмная тема из коробки.

**3. Можно ли использовать JSON IR Archify как формат обмена?**
Да, и это рекомендуемый путь: IR — это JSON-Schema-валидированный, сериализуемый, детерминированно рендеримый формат с provenance (`meta.repository.revision`). Схемы Apache-2.0, стабильны (corpus-replay гарантирует byte-identical между минорными версиями). Для SuperAgents OS IR становится **каноническим экспортом** Architecture Model Service (раздел 10): одна модель — рендер archify-панелью, wiki-статья, PR-аттач, debate-артефакт.

**4. Нужен ли адаптер между Graph Engine и Archify?**
Нужен, и он — сердце интеграции: **ArchitectureIRAdapter** (раздел 10.3). Направления: (а) runtime DI → IR (компоненты = сервисы, рёбра = инъекции, sources = реальные пути регистрации); (б) module-graph Archify → IR; (в) IR → KnowledgeGraphView (существующая панель) и IR → archify render (CLI). Это один сервис ~300 строк, не второй граф: узлы/рёбра хранятся в Dexie с TTL-пересчётом, Graph Engine остаётся владельцем интерактива.

**5. Какие функции оставить исключительно внутри SuperAgents OS?**

- Владение моделью и хранение (Dexie) — никогда не наружу;
- Интерактив в панелях (клики, impact, навигация в код) — vis-network живёт в ОС;
- EventBus-события архитектуры (`architecture:updated`, `architecture:violation`);
- Boundary-правила SuperAgents OS (Kernel→Services→Panels из `.superagents/ARCHITECTURE.md`) — как config для Archify `architecture/boundary`, но владельцем правила остаёмся мы;
- Debate Engine и Research Cockpit — потребители, не часть Archify.

---

## 4. Code-to-Architecture Pipeline

### 4.1. Пайплайн Archify (реализовано) vs предлагаемый для SuperAgents OS

| №   | Стадия                      | В Archify                                                                                                  | Детерминированно?         | В SuperAgents OS (предложение)                                                                        |
| --- | --------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------- |
| 1   | Repository scanning         | code-analysis `--repo-root` + git pinning (base/head SHA)                                                  | да                        | `ArchitectureAnalyzerService.scan(repoPath, revision)` — тот же адаптер TS                            |
| 2   | File discovery              | glob по exclude-паттернам (node_modules, dist, *.d.ts, тесты — `excludedByRole`)                           | да                        | тот же подход + `src/tests` роли из нашего layout                                                     |
| 3   | AST analysis                | TS Compiler API (adapterRevision 30), Python — Pyright в Node                                              | да                        | TS-only на P0 (наш стек)                                                                              |
| 4   | Import/export               | import-коллектор + module resolution с bounded-snapshot (exact in-root, blocked, unsupported)              | да                        | —                                                                                                     |
| 5   | Dependency extraction       | edges module-graph: fanIn/fanOut/instability                                                               | да                        | —                                                                                                     |
| 6   | Component identification    | группировка файлов в модули (конфиг/пакеты/глубина) + маппинг на авторские компоненты по `sources`/`--map` | да (с ambiguity-выходами) | группировка = каталоги `src/kernel/services/<group>/` + явный map для сквозных (instances, contracts) |
| 7   | Relationship mapping        | edges между компонентами с evidence `path:line`                                                            | да                        | —                                                                                                     |
| 8   | Architecture classification | DOMAIN-границы: `architecture/boundary` rule                                                               | да                        | правила из `.superagents/ARCHITECTURE.md` (Kernel/Services/LLM/UI)                                    |
| 9   | Intermediate representation | raw-facts.json + module-graph.json (schema) + architecture.json (IR)                                       | да                        | ArchitectureModelService хранит все три                                                               |
| 10  | Validation                  | ajv + semantic (unknown-endpoint, file-missing, edge-through-node)                                         | да                        | `ArchitectureValidationService` (раздел 10)                                                           |
| 11  | Diagram generation          | render → placement/routing → HTML/SVG                                                                      | да                        | вызов archify CLI (P0) / Service-обёртка (P1)                                                         |
| 12  | Source verification         | repository-evidence на пиннед-ревизии; drift inconclusive                                                  | да                        | обязательный для всех артефактов                                                                      |

**Где LLM:** НИГДЕ в конвейере анализа. LLM (агент OpenCode) нужен только на краях: выбрать тип диаграммы (`guide`), назвать компоненты, решить, что показывать (authoring), интерпретировать findings (debate). Это принципиально: **анализ — детерминирован, авторство — агентное, интерпретация — дебатная.**

### 4.2. Поддержка типов файлов (проверено кодом)

- **TypeScript/TSX/JavaScript**: полноценно — TS Compiler API, `--language ts`; проверено на ai-os-new (2901 файлов, 0 parseErrors).
- **JSON**: не анализируется как код; в ai-os-new 4 .py-файла попали в otherLanguages; JSON-конфиги (route-registry) — вне module-graph.
- **Markdown**: только как evidence/документация (DEPENDENCY_MAP.md как источник запрещён drift'ом — experiment №4 показал inconclusive) и wiki-страницы.
- **Mermaid**: вход для авторинга (`SKILL.md`: flowchart→workflow/architecture, sequenceDiagram→sequence, stateDiagram→lifecycle, erDiagram→erd, classDiagram→class) — топология читается, стиль отбрасывается, авторится свежий Archify JSON.

Для SuperAgents OS (TS-стек) это покрывает 100% потребностей P0/P1; JSON-маршруты (`route-registry-content.ts`) предлагается включить через явный map в P2.

---

## 5. Архитектурная модель SuperAgents OS (факты)

**Реальные масштабы** (`node scripts/opencode/stats.mjs`, выполнено): **885 сервисов · 362 контракта (`src/kernel/contracts/`) · 848 панелей · 582 события** (registry-groups: 276 уникальных имён событий проверено grep'ом; stats считает с схемами) · 180K строк TS · 756 тестов. Bootstrap: `src/kernel/bootstrap.ts` — фазы System → Kernel → Database → Topology → Services; регистрация — 143 файла `service-registration/phase*.ts`; `instances.ts` — 126 lazyService. Слои: `.superagents/ARCHITECTURE.md` — UI (React/Zustand) → Service (логика) → Kernel (ядро, без React) → Infrastructure (LLM-адаптеры, Workers, Dexie); «Every cross-layer interaction goes through a contract interface (I*)». EventBus: `src/kernel/events/event-bus.ts` — Zod-валидация payload, dead-letter, observability; события вроде `chat:veto`, `agent:journal:added`. Debate-runtime: ~40 файлов (bayesian-judge, causal-graph-builder, claim-graph…). Research: `research-engine-service.ts` + ResearchCockpit.tsx (847 строк). Assistant: `assistant-action-registry.ts` — декларативные действия с trust-ledger (discovered→verified) — готовая точка для архитектурных действий. OpenCode-интеграция: `opencode.jsonc` (MCP: playwright, aios-tasks, github), `cli/tasks-mcp-server.mjs`, AGENTS.md с командами /context /checkpoint /wiki; CBM MCP-сервер (внешний, 38K узлов).

**Наблюдаемая проблема:** DEPENDENCY_MAP.md (17 сервисов) и docs/diagrams (одна статичная archify-диаграмма) — это «фотографии прошлого»; живой DI-граф (`architecture-graph.service.ts`) видит только инъекции и не знает import-циклов (эксперимент №1 нашёл цикл i18n↔kernel↔shared, который невидим для текущих механизмов); ArchitectureReviewService сканирует 40 файлов regex-ом. **Разрыв между реальностью кода и моделью архитектуры — главный дефицит, который закрывает настоящее исследование.**

---

## 6. Architecture Intelligence Layer (предложение)

Пять уровней наблюдаемости (A–E из задания), каждый — проекция одной и той же модели:

| Уровень                | Что показывает                                            | Источник                                                           | Реализация                                                                      |
| ---------------------- | --------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| **A. System Overview** | вся ОС: Kernel, Events, Services-группы, LLM, Workers, UI | module-graph верхнего уровня (группы `src/kernel/services/*`) + DI | archify architecture (layout auto) + существующая ArchitectureMapPanel из IR    |
| **B. Module View**     | подсистема (debate-runtime, key-management…)              | module-graph в пределах группы                                     | drilldown-навигация (`drilldowns: ["…-debate.html"]`) — родной механизм Archify |
| **C. Component View**  | сервис: инъекции, импорты, события, тесты                 | DI + raw-facts + event-registry                                    | узел с sources + Semantic Passport                                              |
| **D. Code View**       | файл/функция                                              | raw-facts (path:line)                                              | Atlas-режим code-analysis / Monaco по клику                                     |
| **E. Dependency View** | направленные связи, циклы, хабы                           | module-graph edges + findings                                      | DependencyMapPanel из IR + findings-оверлей                                     |

Критические компоненты и точки риска — через findings (hub, cycle, concentration) и `architecture/boundary` по правилам слоёв. Потоки EventBus — отдельная sequence/dataflow-диаграмма из event-registry (типы payload уже Zod-схемированы — готовый источник).

---

## 7. Architecture Diff: Before / Delta / After (раздел 6 задания)

### 7.1. Два механизма Archify и когда какой использовать

| Механизм               | Вход             | Сравнивает                                     | Доказательство                                      | Наш случай                                                       |
| ---------------------- | ---------------- | ---------------------------------------------- | --------------------------------------------------- | ---------------------------------------------------------------- |
| `compare architecture` | 2 авторских IR   | заявленную модель (компоненты/рёбра/позиции)   | sha256 raw/semantic, proofLevel revision-pinned     | Два состояния **модели** (например, «спроектировано» vs «стало») |
| `code-analysis drift`  | 2 коммита + 1 IR | **реальный код** против заявленных компонентов | рёбра с path:line, inconclusive при неоднозначности | Изменения кода между коммитами (после работы coding-агента)      |

### 7.2. Предлагаемый механизм для SuperAgents OS

`ArchitectureDiffService` (раздел 10): `diff(base: ModelSnapshot, head: ModelSnapshot)` → нормализованный DiffReport (добавленные/удалённые/изменённые сервисы и рёбра, moved, rerouted) — та же структура, что `compareArchitecture()`, но над нашими снимками Dexie. Визуализация: (а) quick-режим — change-метки на live-панели (у нас уже есть render-слой: достаточно передать `change` в узлы KnowledgeGraphView); (б) archify `compare` → delta-HTML для wiki/PR.

### 7.3. Автовыявление архитектурных проблем (по вашим примерам)

| Проверка                               | Механизм                                                                                                                                             | Фактическое нарушение / риск                                                                                                                                                                      |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Нарушение Kernel → Services → Panels   | `architecture/boundary` с конфигом слоёв из `.superagents/ARCHITECTURE.md` (UI не импортирует ядро напрямую — только contracts; ядро не знает React) | **Факт** — детектируется по import-путям: `src/i18n/useTranslation.ts:2` импортирует `../kernel/instances` (UI→kernel напрямую, в обход контракта) — уже найдено экспериментом №1 как часть цикла |
| Циклические зависимости                | `coupling/import-cycle` (файлы) и `coupling/cycle` (модули, SCC)                                                                                     | **Факт**: i18n→kernel→shared→i18n (error-уровень) — модульный цикл; import-cycle уточнит, есть ли файловый                                                                                        |
| Дублирующие сервисы                    | `redundancy/duplicate-block                                                                                                                          | jscpd` + наш near-duplicate по размеру                                                                                                                                                            | **Риск** — близнецы по коду; jscpd-режим даёт факты |
| Второй EventBus                        | boundary-правило: «EventBus реализуется только в src/kernel/events/event-bus.ts» + `coupling/internal-leak`                                          | **Факт**, если появится класс с эмит-интерфейсом вне ядра; сейчас не нарушено (проверка grep: один event-bus.ts)                                                                                  |
| Архитектурное дублирование             | concentration + duplicate-block                                                                                                                      | **Риск**                                                                                                                                                                                          |
| Неожиданные зависимости между модулями | drift `newUndeclared` (компонент импортирует то, чего нет в IR) + `undeclaredEdges` в check                                                          | **Факт** с path:line                                                                                                                                                                              |

Разделение факт/риск: факты — всё с доказательством `path:line` на пиннед-ревизии (findings error/warning, drift-состояния кроме inconclusive); риски — inconclusive-состояния, concentration/hub (пороговые метрики), всё, что требует интерпретации (и тут включается Debate Engine).

---

## 8. Интеграция с параллельными coding-агентами (Orca / Git Worktrees)

Заявление проверено по коду: в ai-os-new НЕТ ни worktree-инфраструктуры, ни упоминаний Orca (grep по src/docs/AGENTS.md — только `ConnectorsPanel/ConnectorCard.tsx` случайно содержит слово). Поэтому ниже — **проектный сценарий**, а не описание существующего.

**Предлагаемый контур (P2):**

1. N coding-агентов работают в worktrees `../wt-<task>` (Orca-модель: изоляция веток, merge через интеграционного агента);
2. Каждый worktree коммитит; SuperAgents OS получает событие (webhook/MCP `aios-tasks`) → `ArchitectureAnalyzerService.scan(worktree, HEAD-sha)` — drift base=main head=worktree;
3. `ArchitectureDiffService` строит Delta для каждого worktree;
4. `archify compare` рендерит delta-HTML per worktree (доказательная база для интегратора);
5. Cross-worktree конфликт-чек: пересечение изменённых модулей (по module-graph) → `architecture:risk` событие;
6. Boundary-проверка каждого worktree (раздел 7.3) **до** merge — это и есть «предварительная архитектурная проверка»: gate `--new-only --fail-on error` в CI-стиле;
7. Агент интеграции получает DiffReport + findings + delta-HTML; Debate Engine может оспорить (раздел 9).

Возможность использовать Archify как pre-merge gate — **да, механика уже готова** (`code-analysis check` с baseline и `--fail-on`, `drift` с `--from-report`), нужна только обвязка оркестрации. Это предложение (P2), т.к. в текущем репозитории параллельных агентов нет.

---

## 9. Интеграция с Debate Engine (сценарий P2)

Диаграммы как доказательная база архитектурных дебатов:

- **Agent A (структура кода)**: получает `investigation.architecture` (module hotspots, strongest cross-module edges) из `check --json` — кодовая структура как факт;
- **Agent B (зависимости)**: module-graph + findings (циклы/хабы) с path:line — каждый аргумент привязан к коду;
- **Agent C (нарушения)**: boundary-findings + drift — «что сломано и когда появилось»;
- **Agent D (рефакторинг)**: предлагает целевую архитектуру — **авторствует IR head-состояния** (через OpenCode + archify authoring);
- **Debate Engine** (`debate-runtime/` уже есть: claim-graph, bayesian-judge): сопоставляет; Synthesis формирует решение;
- **Archify визуализирует**: `compare architecture` base=текущий IR, head=предлагаемый IR → delta-диаграмма — аргумент D становится **проверяемым артефактом** (ghost-узлы удалённого, `+` добавленного), а не текстом. Debate-панель уже умеет графы (`debate-argument-graph-service.ts`) — delta-HTML встраивается как evidence-карточка.

Ключевая ценность: переход от «мнений агентов» к «аргументам, привязанным к path:line, и вариантам, визуализированным с change-марками». Реализация — P2, потому что требует сначала P0/P1 (модель и diff).

---

## 10. Предлагаемые Services и Panels (+ TypeScript interfaces, DB, EventBus)

Общий принцип: **одна модель, много проекций; второй граф не создаём** — Archify получает модель на экспорт, SuperAgents OS владеет ею.

### 10.1. ArchitectureAnalyzerService (P0)

```ts
// src/kernel/contracts/architecture-intelligence.ts (новый)
export interface ScanRequest {
  repoRoot: string;
  revision?: string /* 40-hex; default HEAD */;
  scope?: string;
}
export interface ScanResult {
  revision: string;
  files: number;
  parseErrors: number;
  modules: ModuleGraph; // из Archify module-graph schema (совместимо 1:1)
  findings: ArchFinding2[]; // coupling/architecture/complexity, severity+evidence
}
export interface IArchitectureAnalyzerService {
  scan(req: ScanRequest): Promise<ScanResult>;
}
```

- **Реализация**: обёртка над archify `code-analysis check --json --out` (CLI spawn) — ноль дублирования анализатора; в P2 при необходимости — инлайн-импорт `modules/code-analysis` (Apache-2.0 разрешает).
- **DB**: Dexie `arch_snapshots {id, revision, createdAt, rawFactsRef, moduleGraph, findingsDigest}`.
- **EventBus**: `architecture:scan:started|completed|failed` (payload: revision, counts).
- **Точки**: вызывается из ArchitectureMapPanel (кнопка «Пересканировать»), из Checkpoint-команды OpenCode, из CI.

### 10.2. ArchitectureModelService (P0) — единая нормализованная модель

```ts
export interface ArchNode {
  id: string;
  kind:
    'kernel' | 'service' | 'group' | 'llm' | 'ui' | 'store' | 'worker' | 'db';
  label: string;
  modulePath: string;
  sources: { path: string; line?: number }[];
  change?: 'added' | 'modified' | 'removed' | 'unchanged';
}
export interface ArchEdge {
  id: string;
  from: string;
  to: string;
  kind: 'di' | 'import' | 'event' | 'db';
  evidence?: { path: string; line: number };
  change?: ChangeStatus;
  weight?: number;
}
export interface ArchitectureModel {
  version: number;
  revision: string;
  nodes: ArchNode[];
  edges: ArchEdge[];
  generatedAt: number;
}
export interface IArchitectureModelService {
  build(revision?: string): Promise<ArchitectureModel>; // DI-граф (runtime) + module-graph (код) + события
  snapshot(revision: string): Promise<ArchSnapshotId>; // сохранить в Dexie
  latest(): Promise<ArchitectureModel | null>;
}
```

- Слияние трёх источников: (а) живой контейнер (инъекции, как сейчас в architecture-graph.service.ts); (б) module-graph из 10.1 (import-рёбра); (в) event-registry (kind:'event'). DB: Dexie `arch_snapshots`, `arch_models`. EventBus: `architecture:model:updated`.

### 10.3. ArchitectureIRAdapter (P0) — мост в Archify

```ts
export interface IArchitectureIRAdapter {
  toArchifyIR(
    model: ArchitectureModel,
    opts?: { view?: 'system' | 'module'; groupId?: string },
  ): ArchifyArchitectureIR;
  fromArchifyIR(ir: ArchifyArchitectureIR): Partial<ArchitectureModel>; // для импорта чужих диаграмм
}
```

- `toArchifyIR`: группы → components (type по kind), рёбра → connections (label по kind), `layout:{mode:'auto'}`, `meta.repository.revision` — пиннед SHA, sources — реальные пути (урок эксперимента №4: **пути должны быть файлами/каталогами кода**, не .md).
- Вызов рендера: `archify render architecture ir.json out.html --repo-root` (P0, CLI) → путь отдаётся панелям/wiki.

### 10.4. ArchitectureDiffService (P1)

```ts
export interface DiffReport {
  base: { revision: string; modelDigest: string };
  head: { revision: string; modelDigest: string };
  nodes: {
    added: string[];
    removed: string[];
    changed: { id: string; fields: string[] }[];
  };
  edges: { added: string[]; removed: string[]; rerouted: string[] };
  proofLevel: 'revision-pinned' | 'authored';
}
export interface IArchitectureDiffService {
  diff(baseRev: string, headRev: string): Promise<DiffReport>;
  render(report: DiffReport): Promise<string /* delta-html */>;
}
```

- Внутри — тот же алгоритм, что `compareArchitecture()` (канонизация + стабильные ID + полевые группы); рендер quick-режима — change-метки в существующий KnowledgeGraphView (у модели уже есть `change`), полный — `archify compare`.

### 10.5. ArchitectureValidationService (P1)

```ts
export interface BoundaryRule {
  id: string;
  fromPattern: string /* glob */;
  toPattern: string;
  allow: boolean;
  rationale: string;
}
export interface Violation {
  ruleId: string;
  edge: ArchEdge;
  evidence: { path: string; line: number };
  severity: 'error' | 'warning';
}
export interface IArchitectureValidationService {
  validate(model: ArchitectureModel, rules?: BoundaryRule[]): Violation[];
  defaultRules(): BoundaryRule[]; // из .superagents/ARCHITECTURE.md: kernel без React; UI только через contracts; один event-bus
}
```

- Питается конфигом, редактируемым в панели; findings Archify (`architecture/boundary`) приходят из 10.1 — этот сервис проверяет OUR-специфику (второй EventBus, дубли, слои).
- EventBus: `architecture:violation {ruleId, edge, evidence}` → AlertsPanel/BudgetPanel-стиль уведомлений.

### 10.6. ArchitectureHistory (P1)

- Dexie `arch_snapshots` уже из 10.2; Timeline-панель: snapshot на каждый checkpoint (интеграция с `/checkpoint` OpenCode-командой — уже пишет `docs/sessions/*.md`, добавить `arch.snapshot`).
- Команда «показать, что изменилось с прошлой недели» → DiffService + timeline-диаграмма Archify (тип `timeline` с source lanes).

### 10.7. Architecture Studio Panel (P1) — единственная новая панель

Существующие панели остаются; новая `ArchitectureStudioPanel` (маршрут `/architecture-studio`) — tabs: System Map (IR→archify render iframe/Light DOM), Module Explorer (drilldowns), Dependency Explorer (существующий DependencyMapPanel-режим из модели), Architecture Diff (quick + delta-HTML), History (timeline). Code View — существующий Monaco/`ModuleInfo`. **Отдельное приложение не создаём** — всё в панелях и экспортируемых HTML для wiki/PR (раздел 11 задания: «в ОС — интерактив, наружу — артефакты»).

Все сервисы регистрируются через существующий паттерн `registerFactory` (container.ts:59) + фаза bootstrap; события — в `event-registry-groups/` новой группой (Zod-схемы payload — по образцу group-1).

---

## 11. Варианты интеграции (раздел 12 задания)

| Критерий               | **A. Minimal**                                                        | **B. Integrated Studio**                                                              | **C. Intelligence**                                                                   |
| ---------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Суть                   | Archify как внешний генератор диаграмм (агент OpenCode + Skill)       | Модель в ОС, diff, навигация диаграмма↔код, панель Studio                             | + boundary-правила, drift по коммитам, Orca-worktrees, Debate-доказательства, история |
| Новые модули           | 0 (Skill + scripts)                                                   | 4 сервиса + 1 панель (~1500 строк TS)                                                 | +2 сервиса + сценарии (ещё ~1000 строк)                                               |
| Изменения существующих | 0                                                                     | ArchitectureMapPanel/DependencyMapPanel читают модель; DEPENDENCY_MAP.md генерируется | + checkpoint, AGENTS.md, CI-gate                                                      |
| Зависимости            | archify CLI (Node ≥18; уже в окружении Node 24)                       | те же                                                                                 | те же                                                                                 |
| Сложность              | низкая (1 день)                                                       | средняя (2–3 недели)                                                                  | высокая (+2–4 недели поверх B)                                                        |
| Стоимость поддержки    | минимальная (Skill обновляется сам)                                   | низкая: пересчёт по событию; артефакты кэшируются (детерминизм)                       | средняя: правила и сценарии живут с кодом                                             |
| Риски                  | диаграммы не связаны с кодом (статика, как сегодняшняя docs/diagrams) | drift inconclusive при плохом маппинге (урок №4); нужен контроль map                  | ложные срабатывания boundary → нужен режим warning-first                              |
| Производительность     | seconds/диаграмма                                                     | scan 30 c на 2901 файлов (замерено); кэш по revision                                  | + drift×N worktrees — по 30 c на коммит                                               |
| Практическая польза    | красивые артефакты для wiki/PR                                        | **живая** карта, находки (циклы/хабы), diff                                           | self-aware: слоёные правила, pre-merge gate, дебаты с доказательствами                |
| Вердикт                | быстро, но не решает главную боль                                     | **рекомендуется как цель P0→P1**                                                      | после B, по мере роста параллельных агентов                                           |

**Не выбран вариант «замена Graph Engine на Archify-рендер внутри ОС»: 200-строчный рендерер не заменит живой vis-network в панелях; правильное разделение — интерактив в ОС, детерминированные артефакты снаружи (позиция раздела 3.5).**

---

## 12. Техническая совместимость (раздел 11 задания)

| Требование                         | Факт                                                                                                                                                                                                                                       | Комментарий                                                                                |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| Node.js                            | Archify: engines ≥18; в OPENCODE_PROFILE — Node v24.20.0                                                                                                                                                                                   | ✅                                                                                         |
| TypeScript                         | адаптер typescript@5.9.3 (замер в experiment №1), IR-схемы ajv                                                                                                                                                                             | ✅                                                                                         |
| Windows 10 / PowerShell 5.1        | Archify — чистый ESM-Node без нативных модулей (esbuild только в dev-сборке); CLI-вызовы через node — POSIX-совместимые пути внутри; наш ai-os-new уже живёт на Windows (opencode.jsonc с C:\ путями)                                      | ✅ — в обвязке использовать path.cross-platform и spawn без shell:true                     |
| OpenCode Desktop 1.19.4            | Archify официально работает с OpenCode (README badge + SKILL.md); наш AGENTS.md уже подключает MCP-серверы                                                                                                                                 | ✅ Skill: `archify` + `archify-pr`; CLI: через scripts/; Service: spawn из kernel — P1     |
| Старое железо (AMD E-350, 11.6 GB) | scan — 30 c CPU-bound (замерено на 2 ядрах песочницы — сравнимо); рендер — секунды; **тяжелый typecheck и так вынесен в CI** — archify не добавляет новых тяжёлых локальных шагов; визуальные browser-check требуют Chrome — оставить в CI | ✅ с оговоркой: локально — по кнопке/событию, не на каждый чих; кэш артефактов по revision |
| Сетевой доступ                     | рендер и анализ полностью офлайн (Explainer строго офлайн; fonts data:URL)                                                                                                                                                                 | ✅                                                                                         |
| Размер артефактов                  | standalone HTML ~950 КБ (замер), SVG 184 КБ, delta-HTML 2.7 МБ                                                                                                                                                                             | приемлемо для wiki/PR; для панелей — lazy iframe                                           |
| Большие репозитории                | 2901 файл / 30 c / 0 parseErrors (замер); corpus-replay 176 входов                                                                                                                                                                         | ✅                                                                                         |

Через OpenCode Skills доступно всё (SKILL.md — полный контракт); CLI — то же самое без агента (для Service-обвязки); отдельный Service нужен только для live-кнопок в UI (P1).

---

## 13. Практические эксперименты (раздел 13 задания) — выполненные и предлагаемые

### 13.1. Выполнено в этом исследовании (все команды реальны, артефакты приложены)

| #   | Эксперимент                                   | Команда                                                                                  | Результат                                                                                                                                                                      | Критерий успеха                                                                                                  | Статус                    |
| --- | --------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- | ------------------------- |
| 1   | Анализ всей кодовой базы                      | `code-analysis prepare . --language ts`                                                  | 2901 файлов, 30 c, 777 findings; **leads**: цикл i18n→kernel→shared (error), цикл src→components→src, `buildDebateSystemContent` CC=308/1365 строк (warning)                   | находки соответствуют коду (проверено: debate-llm-prompt-context.ts:41 — реальная функция, 1405-строчный файл)   | ✅                        |
| 2   | Детерминизм рендера                           | render ×2 + sha256                                                                       | байт-идентичны (SHA f81e636…)                                                                                                                                                  | хэши совпали                                                                                                     | ✅                        |
| 3   | Semantic diff моделей                         | `compare architecture base.json head.json` (checkout-platform)                           | summary: comp +1/±1/−1/moved 1; conn +1/±2/−1/rerouted 1; delta-HTML 2.7 МБ                                                                                                    | классификация совпала с ручным diff JSON                                                                         | ✅                        |
| 4   | Drift между коммитами SuperAgents OS          | `code-analysis drift --base 94efaab --head 1e96f3d --ir` (5 коммитов, veto+replay-фиксы) | status ok; 3698→3709 файлов; все 72 ребра → inconclusive (unverified-edge-evidence, ambiguous-ownership)                                                                       | механика работает; диагностический урок: рёбра из DI-карты (не import-граф) + sources на .md — не верифицируются | ✅ (познавательный отказ) |
| 5   | Диаграмма ядра из реального DEPENDENCY_MAP.md | parse → IR (24 сервиса, 53→17 рёбер) → render                                            | superagents-kernel-di.html (974 КБ) + .svg (184 КБ); schema-валидация пройдена после 6 итераций (schema_version, sources{path,line,label}, unknown-endpoint, pos, layout.mode) | диаграмма соответствует 17 сервисам DEPENDENCY_MAP                                                               | ✅                        |

**Артефакты экспериментов** (в `download/`): `superagents-kernel-ir.json` (исходник IR), `superagents-kernel-di.html` (interactive), `superagents-kernel-di.svg` (статичный), `superagents-drift-report.json` (drift-отчёт).

### 13.2. Предлагаемые эксперименты для интеграции (критерии успеха)

1. **Карта всей архитектуры из живого кода**: `ArchitectureModelService.build()` → узлов ≥ 30 групп services + kernel + llm + stores + workers; ребра di+import; сравнить с DEPENDENCY_MAP.md (ожидание: карта покажет >90% узлов, которых нет в .md). Успех: расхождение .md vs модель ≤ 5% по известным узлам.
2. **Kernel → Services → Panels**: boundary-правила из `.superagents/ARCHITECTURE.md`; ожидание — violations в i18n (уже известен цикл); успех: 0 false-positives на выборке 20 рёбер (проверка вручную).
3. **Зависимости Wiki-Brain**: module-graph группы `wiki-brain/` (31 файл); успех: все 15 файлов wiki-brain* в одном модуле, рёбра к dal/llm объяснимы.
4. **AssistantPanel ↔ Agent Engine**: dataflow/sequence IR из event-registry (chat:_, agent:_); успех: панель воспроизводит реальную цепочку событий (сверка с кодом executor'а).
5. **EventBus-диаграмма**: 276 событий → groups по префиксу; успех: легенда <15 групп, читаемость на 1366×768 (desktop-readability 0 issues).
6. **Diff двух коммитов** — повторение эксперимента №4 после исправления рёбер на import-граф; успех: newUndeclared по veto-коммитам объясним (5 коммитов меняли chat-модуль).
7. **Изменения после coding-агента**: worktree-сценарий раздела 8; успех: gate ловит намеренное нарушение границы (контрольный негатив).
8. **Циклические зависимости**: полный import-cycle по 2901 файлам (не 40 regex'ом); успех: ≥ 1 реальный файловый цикл найден или подтверждено отсутствие.
9. **Документация vs код**: DEPENDENCY_MAP.md против модели; успех: отчёт расхождений с конкретными path:line.
10. **Диаграмма → исходный файл**: drilldowns + sources; успех: клик по узлу открывает Monaco на строке (существующий ModuleInfo).

---

## 14. Ограничения и риски

1. **Inconclusive-дрейф при слабом маппинге** (эксперимент №4): ребра должны быть import-рёбрами с evidence; компоненты — реальные каталоги/файлы. Лечение: явный `--map`, рёбра только из raw-facts.
2. **Ложные срабатывания boundary**: warning-first, ручное подтверждение правил, baseline (Archify сам требует re-review при смене политики).
3. **Диаграммы не есть архитектура**: Archify рендерит заявленное; «runtime impact, causality, risk, mergeability is inferred — НЕТ» (limitations в receipt). Все выводы о поведении — только через наши events/debates.
4. **Размер standalone-HTML** (~1 МБ): для панелей — lazy-iframe + кэш по digest; для wiki — ок.
5. **Зависимость от внешнего инструмента**: Archify жив (ежедневные релизы), Apache-2.0, но пиннать версию в репозитории ОС (vendored copy или npm-dep с lock) и проверять corpus-replay при апгрейдах.
6. **Windows/PowerShell**: обвязка на cross-platform spawn; всё уже проверено на Windows-профиле проекта.
7. **Производительность на E-350**: только по требованию; кэш; тяжёлое — CI.
8. **Не создавать второй граф знаний**: модель одна, Archify — рендерер/анализатор на экспорт; CBM MCP остаётся внешним ускорителем grep, но не источником истины.
9. **Существующая статичная диаграмма** (archify 3.2.0 в docs/diagrams) не имеет исходника — заменить генерацией из модели (P0) и JSON-исходник коммитить.

---

## 15. Рекомендации по MVP (план реализации)

**Цель P0 (1 неделя):** живая модель из кода + честная диаграмма.

1. `ArchitectureAnalyzerService` — spawn `archify code-analysis check --json` (обёртка ~150 строк);
2. `ArchitectureModelService.build()` — merge DI + module-graph + events (существующий architecture-graph.service расширяется, не переписывается);
3. `ArchitectureIRAdapter` + генерация `docs/diagrams/architecture.json` (исходник!) + render в CI/по кнопке; удалить/заменить устаревший HTML; DEPENDENCY_MAP.md — генерировать из модели (генератор по образцу gen-wiki-depmap.mjs);
4. Панель: ArchitectureMapPanel переключается источник «живой DI → полная модель».
   Эксперименты №1 (группы), №9 (doc vs code) — критерии приёмки.

**Цель P1 (ещё 2 недели):** Studio + Diff. 5. `ArchitectureDiffService` + change-метки в существующем рендере + `archify compare` для wiki/PR (эксперименты №3, №6); 6. `ArchitectureValidationService` + boundary-конфиг-панель + `architecture:violation` в Alerts (эксперимент №2); 7. `ArchitectureStudioPanel` (tabs по разделу 10.7), snapshots в `/checkpoint` (эксперимент №7); 8. DEPENDENCY_MAP.md — полностью генерируемый (устранить 2%-покрытие).

**P2 (по мере надобности):** drift-гейт для worktrees (раздел 8), Debate-доказательства (раздел 9), JSON-маршруты в map, explainer-режим для архитектурных отчётов.

**Reject:** встраивание рендерера Archify в рантайм-бандл ОС (тонны SVG-кода в браузере не нужны — интерактив уже есть); замена Graph Engine; хранение модели вне Dexie; анализ Python/Java/Go (не наш стек); Story-video для рутинных задач (оставить как опцию для демо).

---

## 16. Ссылки

**Archify** (v3.3.5, Apache-2.0): https://github.com/tt-a1i/archify — ключевые пути: `archify/SKILL.md`; `archify/schemas/architecture.schema.json`, `common.schema.json`; `archify/renderers/architecture/` (placement/routing); `archify/delta/architecture-delta.mjs` (compareArchitecture:254, change-marks); `archify/modules/code-analysis/` (README, ARCHITECTURE.md, docs/USAGE.md, docs/LANGUAGE-REFERENCE.md); `archify/bin/archify.mjs` (CLI, ~30 команд); CHANGELOG.md (детерминизм, corpus-replay). Документация: https://archify.si (guide, gallery).

**SuperAgents OS** (v4.5.0): https://github.com/egilyad/ai-os-new — `src/kernel/services/viz/architecture-graph.service.ts` + `contracts/viz/architecture-graph.ts`; `src/components/ArchitectureMapPanel.tsx`; `src/components/DependencyMapPanel.tsx`; `src/kernel/services/architecture-review-service.ts` + `contracts/architecture-review.ts`; `src/kernel/DEPENDENCY_MAP.md`; `docs/diagrams/superagents-architecture.html` (archify 3.2.0, статичный); `.superagents/ARCHITECTURE.md`; `src/kernel/events/event-bus.ts`, `event-registry.ts` + `registry-groups/` (276 событий); `scripts/opencode/stats.mjs` (885/362/848/582); `scripts/gen-reality-map.mjs`, `gen-docs-graph.mjs`, `gen-wiki-depmap.mjs`, `gen-wiki-connections.mjs`; `OPENCODE_PROFILE.md` (Windows 10, OpenCode 1.19.4, E-350); `AGENTS.md` (CBM MCP, команды); `opencode.jsonc`.

**Приложенные артефакты** (в `download/`): `superagents-kernel-ir.json`, `superagents-kernel-di.html`, `superagents-kernel-di.svg`, `superagents-drift-report.json`.

---

### Отличие фактов от предположений (сводка)

- **Факты** (проверены кодом/запуском): всё в разделах 2, 3.1, 4.2, 5, 13.1; числа (885/362/848/582, 276 событий, 17/885 в DEPENDENCY_MAP, замеры времени/размеров/SHA).
- **Предположения** (помечены): производительность на целевой машине E-350 (перенос с 2-ядерной песочницы); поведение drift на других парах коммитов.
- **Архитектурные предложения** (не существует в коде): разделы 6, 7.2, 8, 9, 10 (все интерфейсы), 11–варианты, 15; помечены как предложения/план.

_Отчёт пригоден для реализации через OpenCode Desktop: разделы 10 (интерфейсы) и 15 (порядок работ) написаны как задания для coding-агента; артефакты раздела 13.1 — эталоны для приёмки._
