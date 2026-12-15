# Self-Evolving Multi-Agent Ecosystems и Recursive Intelligence: исследование для SuperAgents OS

**Дата:** 2026-12-11 · **Формат:** отчёт в md на русском · **Цель:** конкретные переиспользуемые архитектурные механизмы для Evolution Engine в SuperAgents OS
**Метод:** все 10 репозиториев из ТЗ верифицированы (`git ls-remote` + shallow-клоны в `repo-evo/`), 4 исследовательских прохода с построчными ссылками `файл:строка`, спот-проверки автора по опорным фактам (лицензия a-evolve, 9 инструментов GenericAgent, заглушка LoRA в MemOS, CAP=10 в metaswarm, verl в AgentEvolver, AGPL в OpenViking), веб-поиск доп. проектов.

**Маркировка:** `[ФАКТ]` — проверено по исходникам; `[ЗАЯВЛЕНИЕ]` — из README/статьи, кодом не подтверждено; `[ПРЕДЛОЖЕНИЕ]` — проектная рекомендация.

---

## 1. Executive Summary

**Главный результат.** Изучены 10 заявленных репозиториев (все существуют; ни один не выдуман) плюс ~10 значимых внешних проектов (Voyager, GEPA, AFlow, SICA, STOP, Darwin Gödel Machine, ReasoningBank, SkillsVote, Ratchet, GraphRAG/LightRAG). Все 10 исследованы по исходному коду — включая разделение «реализовано / заявлено». Ключевой вывод: **зрелой «внедряемой» экосистемы саморазвития не существует — существует набор из ~12 портабельных механизмов**, каждый из которых мал (60–300 строк), проверен в продакшн-коде и переносится в SuperAgents OS без PostgreSQL/Redis/Python/GPU.

**Итоговая формула саморазвития (синтез всех проектов):** (1) детерминированный сбор трейсов (у нас уже есть TraceService); (2) LLM-рефлексия с причинной атрибуцией шагов (AgentEvolver); (3) компиляция уроков в скиллы с валидацией (a-evolve holdout-гейтинг + AutoResearchClaw lesson→skill); (4) типизированные операции мутации знаний вместо свободного текста (OpenViking merge-op algebra); (5) дедуп/слияние/линиидж памяти (MemOS handler.py); (6) гейтинг-пары «eval до/после + откат» (a-evolve git-rollback, metaswarm orchestrator-owned validation); (7) HITL как обязательный контур (metaswarm instruction review, AGEMS-очередь у нас); (8) анти-дрейфовые тактовые правила (GenericAgent turn%15/17/41). **Существующая OS уже содержит 8 из 10 несущих поверхностей** (трейсы, cron+idle, revisions+TimeMachine, approval-queue, скилл-формат, meta-стек, метрики, eval-стек) — недостроены только: единое хранилище эпизодов, компилятор урок→скилл и замкнутый контур «eval→продвижение/откат».

**Ответ на главный вопрос ТЗ.** SuperAgents OS может превратиться из координатора агентов в саморазвивающуюся экосистему за счёт **до-сборки трёх недостающих компонентов** поверх существующих сервисов (роадмап A→B→C, §8): без новых внешних зависимостей, без замены инфраструктуры (EventBus, Dexie, Kernel→Services→Panels остаются), с переиспользованием прототипных паттернов из исследованных репозиториев. Настоятельно: саморазвитие ограничить **активами** (промпты/скиллы/память/правила) и не трогать **архитектуру** (код сервисов) без человека — вывод и из литературы отказов (§9), и из негативных находок в самих репозиториях.

---

## 2. Архитектурные диаграммы (Mermaid)

Диаграммы — Mermaid-код; рендер: mermaid.live / любой md-вьюер с mermaid.

### 2.1 Evolution Engine: компоненты и существующие поверхности SuperAgents OS

```mermaid
flowchart TB
    subgraph EXIST["Существующие поверхности SuperAgents OS (НЕ строим заново)"]
        TS["TraceService + таблицы traces / cognitiveTraces"]
        SCH["SchedulerService cron + SleepEngine idle"]
        REV["AgentConfigRevisionService + ConfigHistory + TimeMachine"]
        APP["AGEMS Approval Queue + ToolApprovalLayer"]
        SK["AgentSkillSpec + skills + renderSkillPrompt"]
        META["MetaAgentService + StrategyService + CogMemory"]
        EV["EvalHub + LlmJudge + ScorerRegistry + Elo"]
        LS["LLMRegistry: fallback + cost-manager + budgets"]
    end
    subgraph NEW["Новые компоненты Evolution Engine (Dexie v46)"]
        EC["1. Experience Collector"]
        RE["2. Reflection Engine"]
        SC["3. Skill Compiler"]
        ME["4. Memory Evolution Engine"]
        KM["5. Knowledge Graph Mutator"]
        MA["6. Meta-Agent"]
        EE["7. Evaluation Engine"]
        ER["8. Evolution Registry"]
        RM["9. Rollback Manager"]
        HA["10. Human Approval Layer"]
    end
    TS --> EC
    SCH --> RE
    EC --> RE --> SC
    RE --> ME
    ME --> KM
    MA --> SC
    SC --> EE
    EV --> EE
    EE --> ER
    ER --> RM
    ER --> HA
    APP --> HA
    RM --> REV
    SC --> SK
    RE --> META
    EE --> LS
    HA --> ER
```

### 2.2 Замкнутый цикл эволюции (по паттернам a-evolve + metaswarm + AutoResearchClaw)

```mermaid
flowchart LR
    A["Эпизод агента: трейс + результат + стоимость"] --> B["Experience Collector: пишет эпизод Dexie"]
    B --> C{"Триггер: cron / idle / порог N эпизодов / окончание задачи"}
    C --> D["Reflection Engine: LLM-атрибуция шагов (AgentEvolver-паттерн)"]
    D --> E["Извлечение урока: успех или неудача + причинные шаги"]
    E --> F["Skill Compiler: черновик AgentSkillSpec + патч правил"]
    F --> G["Evaluation Engine: holdout-прогоны + LlmJudge +.eval-набор"]
    G --> H{"Гейтинг: стало лучше?"}
    H -- "да" --> I["Evolution Registry: версия + метрики + lineage"]
    H -- "нет" --> J["Rollback: откат по ConfigRevision / пометка anti-lesson"]
    I --> K{"Human Approval: AGEMS-очередь"}
    K -- "approve" --> L["Продвижение: skills / промпт / правило / memory"]
    K -- "reject" --> J
    J --> M["Experience Pool: запрет повторения неудачных мутаций"]
    M --> D
    L --> A
```

### 2.3 Разделение «активы vs архитектура vs веса» (таксономия iSEngLab-обзора, применённая к OS)

```mermaid
flowchart TB
    R["Self-Evolution Scope SuperAgents OS"]
    R --> A1["Активы: эволюционируют автоматически + eval-гейт"]
    R --> A2["Архитектура: только предложение + человек"]
    R --> A3["Веса модели: вне области (нет GPU-обучения)"]
    A1 --> B1["Промпты агентов (AgentConfigRevision)"]
    A1 --> B2["Скиллы AgentSkillSpec (drafts -> curate)"]
    A1 --> B3["Память: wiki / memory stores / crystals"]
    A1 --> B4["Правила роутинга и presets"]
    A2 --> C1["Meta-Agent -> ImprovementProposal (kind: workflow / team)"]
    A2 --> C2["Debate Engine: архитектурный спор как доказательная база"]
    A2 --> C3["Новый код - только через OpenCode + PR + человек"]
```

---

## 3. Матрица сравнения репозиториев (11 измерений ТЗ §3)

| Измерение                  | OpenViking                                                                                     | EvoAgentX                                                                            | a-evolve                                                                                            | AgentEvolver                              | GenericAgent                                                            | MemOS 2.0                                                                                       | metaswarm                                                                             | AutoResearchClaw                                                       | evolver                                      | **Сильнейшая реализация**                                                                 |
| -------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- | ----------------------------------------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Механизм self-improvement  | merge-op алгебра + freshness-обновления summaries; skills upsert/merge на сессиях              | greedy hill-climbing по workflow-файлам + experience pool (НЕ MCTS [ФАКТ vs README]) | эволюция workspace (промпты/скиллы/память/инструменты) LLM+bash, holdout-гейтинг, git-теги pre/post | GRPO-обучение весов + LLM-атрибуция шагов | кристаллизация SOP-файлов самим агентом, L0-правила памяти              | conflict-detect→LLM-fusion→MERGED_TO; кластеризация topic-родителей                             | self-reflect + instruction review (человек-гейтовано)                                 | lessons JSONL → time-weighted overlay → arc-* SKILL.md                 | V2 cycle capabilities, publish-policy manual | **a-evolve** (полный цикл с гейтингом и откатом); **AgentEvolver** — только если есть GPU |
| Архитектура памяти         | viking:// FS, L0/L1/L2, OKF-файлы, Rust RAGFS+SQLite                                           | per-agent RAG (FAISS/Neo4j опц.)                                                     | memory/*.jsonl в workspace                                                                          | ReMe-сервис + шаблон инъекции опыта       | L0–L4: индекс→факты→SOP→raw-сессии                                      | Neo4j-дерево + activation KV (только HF) + LoRA-заглушка [ФАКТ: TODO-placeholder]               | JSONL-факты 8 типов + jq-priming                                                      | evolution-хранилище уроков + Verified Value Registry                   | settings.json + прокси                       | **OpenViking** (структурированность) / **MemOS** (эволюция: дедуп-слияние-забывание)      |
| Интеграция Knowledge Graph | related_uri + link_merge + experience_lineage; граф «мертвых» причинных рёбер нет у MemOS      | нет (networkx как утилита)                                                           | нет                                                                                                 | нет                                       | нет                                                                     | Neo4j-граф памяти; **RelationAndReasoningDetector = мёртвый код** [ФАКТ: тело закомментировано] | нет                                                                                   | citation-граф (arXiv/DOI/CrossRef)                                     | нет                                          | **OpenViking** (типизированные link-ops с lineage)                                        |
| Эволюция скиллов           | SKILL.md upsert/merge + дедуп по сигнатуре + MCP-инструменты как скиллы                        | генерация агентов (не скиллов) с pydantic-ремонтом                                   | skills/_drafts → curator → merge/prune; evolution engine правит SKILL.md                            | нет (скиллы = веса)                       | SOP-файлы ≤50 строк, «No Execution, No Memory»                          | SkillEvolver в TS-пакете: generator/evolver/upgrader/evaluator/validator + skill_versions       | скиллы = промпт-программы, без измерения эффективности                                | lesson→skill конвертер + prm_gate                                      | capabilities cycle                           | **a-evolve + MemOS-TS** (полный жизненный цикл), OpenViking (формат/дедуп)                |
| Оркестрация мультиагентов  | нет (контекст-сервис)                                                                          | workflow-граф + генерация агентов под узлы                                           | MAS-режим (tests/test_mas_agent.py)                                                                 | Game Arena (Avalon/Diplomacy)             | нет (одиночный агент)                                                   | нет                                                                                             | 31 агент, 10 фаз, 4-фазный цикл, swarm-of-swarms, 6-агентный review-гейт              | 23 стадии, 8 фаз, воркшопы со-авторства                                | нет                                          | **metaswarm** (гейты и независимая валидация)                                             |
| Meta-agent-возможности     | OV compile (бот компилирует ресурсы)                                                           | оптимизатор workflow = мета-уровень                                                  | evolver-LLM правит конфиг агента                                                                    | self-questioning (генерация задач себе)   | Morphling SOP: поглощение чужих репо как «добыча»                       | нет                                                                                             | instruction review правит собственные промпты/AGENTS.md                               | MetaClaw bridge                                                        | evolver сам — мета-инструмент                | **a-evolve** (двойной контур solver/evolver)                                              |
| Оценка и обратная связь    | freshness-счётчики; benchmark DolphinBench внешний                                             | точность на 8 бенчмарках (внешние прогоны)                                           | holdout 0.2/3 задачи + сходимость (окно 3, ε 0.01)                                                  | reward + пошаговая атрибуция LLM-судьёй   | «проверено исполнением в момент захвата»                                | confidence LLM-назначаемый 0–100                                                                | поля usageCount/helpfulCount есть, **кодом не инкрементируются** [ФАКТ: дедуп прозой] | Verified Value Registry + ClaimVerifier + CITATION_VERIFY не-скипаемый | нет данных                                   | **AutoResearchClaw** (анти-фабрикация) + **a-evolve** (holdout)                           |
| Версионирование и откат    | revision у skills/MCP-инструментов                                                             | round_N/каталоги + best-restore (SEW)                                                | **git-теги pre-evo-N/evo-N + rollback(ref)** [ФАКТ]                                                 | чекпойнты задач + ray-чекпойнты           | нет                                                                     | evolve_to + history[] + archived-линиидж                                                        | git-native (PR, BEADS)                                                                | checkpoint/resume --from-stage, MAX_DECISION_PIVOTS=2                  | publish-policy manual                        | **a-evolve** (однокомандный rollback)                                                     |
| Безопасность и права       | ACL 692 строки, privacy-дерево, тенанты по URI; **AGPL-3.0 core** [ФАКТ]                       | нет                                                                                  | workspace-изоляция эволюции, evolvable_layers allow-list                                            | сандбоксы-сервисы сред                    | **без ограничений**: шелл, реальный Chrome, мышь/клавиатура, ADB [ФАКТ] | PII-фильтры? нет; мемо-квоты                                                                    | человеческий гейт на всё; bd/gh                                                       | 6 HITL-режимов, SmartPause, CostGuard USD                              | proxy bearer-token                           | **OpenViking** (ACL) / **metaswarm+AutoResearchClaw** (HITL-дисциплина)                   |
| Local-first / offline      | локальный сервер: Rust+C+++SQLite, но **не браузер**: TS = web-studio + тонкий HTTP-SDK [ФАКТ] | API-модели; ollama опц.                                                              | полностью локально (LLM API + git)                                                                  | 8 GPU, conda, CUDA                        | исполнение локально, LLM API; Windows-центрично                         | Neo4j+Redis+RabbitMQ = тяжёлый сервер; ollama/HF локально                                       | Claude Code + bash/jq → WSL/Linux реалистично                                         | API-модели + Docker + OpenAlex/arXiv (сеть)                            | локально, Node ≥22                           | **a-evolve / GenericAgent** (лёгкий local-first); ни один — не в-браузере                 |
| Расширяемость              | плагины/SDK py+go+ts; MCP 31 инструмент                                                        | operator-мапа из 7, легкая регистрация                                               | EvolutionEngine.step() plug-in seam, 11 пакетов                                                     | стратегии TaskExploreStrategy             | .py-модули в memory/ как инструменты                                    | плагины (dream beta), FastMCP 15 tools                                                          | агенты/скиллы = .md → бесконфликтное добавление                                       | stages IntEnum + config-профили                                        | subcommands                                  | **a-evolve** (чистый seam)                                                                |

**evolver** (EvoMap) в матрице приведён кратко: V1 1.94.x в maintenance-freeze, V2 (npm 2.x) — сабкомандная архитектура с manual publish-policy; это CLI-«мета-цикл» возможностей агента, не библиотека — для нас второстепенен. **Awesome-list** (iSEngLab) — не код, а таксономия (см. §4.10).

---

## 4. Детальные технические находки (implemented vs roadmap)

### 4.1 OpenViking (volcengine) — контекст-БД «viking://» [ФАКТ]

Контекст = виртуальная ФС: `Context{uri, contextType skill|memory|resource, level L0 abstract/L1 overview/L2 detail}` (`core/context.py:58`), операции ls/tree/read/write/grep (3 173 строки `_ops.py`, 1 223 строки `_grep.py`). **Флагман — L0/L1 sidecar-саммари** (`.abstract.md`/`.overview.md`) с incremental-политикой: счётчик `pending/total` на директорию, перегенерация при pending ≥ 10% или ≤32 детей (`freshness_policy.py:28-62` — 62 строки, чистая функция). **Merge-op алгебра**: LLM эмитирует типизированные операции `{create, patch(по-типу-поля), replace, sum, link_merge, immutable}` вместо свободного текста (`merge_op/*.py`), с дедупом по сигнатуре и группировкой. MCP-сервер: 3 095 строк, 31 инструмент, включая meta-tools «внешние MCP-инструменты → скиллы» (`mcp_converter.py:8`). ACL-модель 692 строки. **Негатив:** ядро AGPL-3.0; «local-first» = локальный сервер (Rust RAGFS + C++ abi3 + SQLite/MySQL, порт 1933), TS — только web-studio и 8-файловый HTTP-клиент; браузерного движка нет. Реюз: **паттерны** (freshness, op-алгебра, scope-поиск), не код.

### 4.2 EvoAgentX (ANative-Lab) — оптимизатор workflow [ФАКТ + расхождение]

MIT, чистые LLM-вызовы (litellm: OpenAI/Qwen/Claude/DeepSeek), без GPU. AFlow-оптимизатор — **жадный hill-climbing с experience-пулом, НЕ MCTS** (README-таблица ссылается на статью; в коде нет UCT/дерева): раунды ×20, геном = `graph.py`+`prompt.py`, 7 операторов (`graph_utils.py:22-30`), оценка — точность на 8 бенчмарках ×5 прогонов. Experience-пул ~100 строк (`experience_utils.py:10-99`): {parent, modification, before, after, succeed}, отказ повторных идентичных модификаций; **баг: успешные линии рендерятся как "Absolutely prohibit"** (`:66`) — при портировании исправить. Другие оптимизаторы: TextGrad, MIPRO, EvoPrompt (реальные GA/DE), MAP-Elites (архив-ячейки), SEW (5 репрезентаций workflow). Генерация агентов под подзадачи с pydantic-авторемонтом карточек (`agent_generation.py:57-124`). MCP через FastMCP 2.0 (`tools/mcp.py:27`). 262 теста; **популяции/отбора агентов нет** — «экосистема» = маркетинговая рамка. Roadmap-пункты не отмечены как сделанные.

### 4.3 a-evolve (A-EVO-Lab) — «PyTorch для agentic AI» [ФАКТ; лицензия⚠]

**Лицензия противоречива:** README-бейдж CC BY-NC 4.0, `pyproject.toml` — MIT, LICENSE-файла нет → считать некоммерческой, код не вендорить — **реализовать паттерны**. Архитектура: **workspace-контракт** (`contract/workspace.py:15-126`) — типизированная директория `prompts/`, `skills/<name>/SKILL.md`, `skills/_drafts/`, `memory/*.jsonl`, `tools/registry.yaml`, `manifest.yaml` с `evolvable_layers` (allow-list того, что можно эволюционировать) и `reload_strategy: hot`. Цикл: solve-batch → evaluate → export_to_fs → git-commit `pre-evo-N` → mutate (evolver-LLM с bash-инструментом, скоуп=workspace) → commit `evo-N` → hot-reload; сходимость окно-3/ε-0.01. **Holdout-гейтинг** (`skillforge/gating.py:18-57`): split 0.2, 3 holdout-задачи, мутация принимается только при улучшении. **Git-rollback** (`versioning.py:89,123`) — чемпион/откат в один вызов. Draft-петля: solver предлагает черновики скиллов → curator-оператор принимает/мержит/отбрасывает (`skill_curator.py:242`). 11 пакетов алгоритмов (GEPA-адаптер, unified с 9 операторами). Зависимости: без torch/ray — **только LLM+git+bash**. Бенчмарк-заголовки (SWE-V 76.8% и др.) — внешние прогоны, из репо не воспроизводимы [ЗАЯВЛЕНИЕ].

### 4.4 AgentEvolver (modelscope/Alibaba) — RL-обучение агентов [ФАКТ]

Apache-2.0. **Fork verl** (requirements: `verl @ git+…volcengine/verl.git@8e9e737`), GRPO + ray + vllm + torch 2.6: **требует 8 GPU** (`agentevolver.yaml:93-94` n_gpus_per_node: 8). Три петли: **self-questioning** — генерация себе задач: N exploration-роллаутов → summarize → новая TaskObjective; LLM-фильтр **переисполняет** задачу и судит успех, при противоречии переписывает ground truth (`filters/llm_filter.py:137-220`); **self-navigating** — периодическая суммаризация трейсов в ReMe-память + top-k инъекция опыта в промпт по фиксированному шаблону (`exp_manager.py:228-272`); **self-attributing** — **LLM-судья размечает каждый шаг трейса как причинно-полезный/нет** (`semantic_attribution.py:317-446`), флаги → по-шаговые преимущества GRPO. **Портабельно без GPU: атрибуция-судья, валидация сгенерированных задач, шаблон инъекции опыта** (~550 строк суммарно, чистые LLM-вызовы). CuES — отдельный research/ (без seed-задач, 3-стадийный синтез); SeeUPO — **только ветка** (в checkout кода нет); Game Arena — Avalon/Diplomacy-арена. Тестов 3 файла — исследовательский стек, не продукт.

### 4.5 GenericAgent (lsdefine) — минимализм и кристаллизация [ФАКТ]

MIT, ~3K строк, 9 атомарных инструментов (верифицирован полный список: code_run, file_read, file_patch, file_write, web_scan, web_execute_js, update_working_checkpoint, ask_user, **start_long_term_update**), цикл агента = 65 строк (`agent_loop.py:43-107`): сообщения пересобираются из якорного промпта каждый ход (не накапливаются), dispatch `do_<tool>`, StepOutcome-семантика выхода. **Скиллы = Markdown-SOP + .py-утилиты в `memory/`**, пишет их сам агент обычными файловыми инструментами по вызову `start_long_term_update` (после хода 10; :513-526): тот же цикл решает задачу → переключается на промпт memory-менеджмента и правит память. Правила L0 (`memory_management_sop.md`): **«No Execution, No Memory»** (в память — только исполненно-проверенное), инварианты без частностей, merge-replace вместо дописывания, жёсткие лимиты (SOP ≤50 строк, глобальный индекс ≤6000 симв.), агрессивное удаление устаревшего. Анти-дрейф по тактам (`ga.py:554-578`): ход%15 — реинъекция памяти, %17 — смена стратегии, %41 — чекпоинт-файл, %175 — ask_user. `do_no_tool`-детектор «большой код-блок без вызова инструмента» (:488-509) — лечит классический отказ «модель рассказывает вместо действия». Windows-центрично (win32api, реальный Chrome через TMWebDriver, ADB). **Self-Bootstrap-заявление не подтверждается git-историей** (1 squashed-коммит, 1 автор) [ФАКТ→ЗАЯВЛЕНИЕ]. Безопасность: **неограниченный системный доступ** — паттерн полезен, форма неприемлема; браузерная OS — естественный сандбокс.

### 4.6 MemOS 2.0 Stardust (MemTensor) — эволюция памяти [ФАКТ + негатив]

Apache-2.0, v2.0.36. Текстовая память — дерево в **Neo4j** (10 lifecycle-типов, включая SkillMemory). Реализованная эволюция: conflict-detect (embedding top-k @0.8 → LLM-классификация contradictory/redundant/independent) → **LLM-fusion-merge** с перепривязкой рёбер, архивацией обеих сторон и `MERGED_TO`-линииджем (`organize/handler.py:30-212`); очередь-driven реорганизатор: каждые 100 с кластеризация MiniBatchKMeans по эмбеддингам → LLM-саммари кластера → **автосоздание topic-родителя** с PARENT-рёбрами (`reorganizer.py:211-312`); забывание — квоты по типам (20/1500/480), FIFO-евикция на 80% заполнения (`manager.py:527-547`); confidence 0–100, status/evolve_to/version/history на узлах. Dream (мотивы→инсайты→дневник) — beta, выключен. MCP: FastMCP, 15 инструментов. Развёртывание тяжёлое: Neo4j + Redis + RabbitMQ. **TS-бонус:** `packages/memos-core` — чистый TS: recall-стек FTS5+vector → RRF → MMR → recency half-life; dedup cosine 0.92–0.95 → LLM DUPLICATE/UPDATE; **полный скилл-цикл** generator/evolver/upgrader/evaluator/validator с таблицами skills/skill_versions. **Негатив [ФАКТ]:** параметрическая память (LoRA) — placeholder с TODO и `dump()` пишет b"Placeholder"; RelationAndReasoningDetector (причинные рёбра CAUSE/CONDITION/CONFLICT) — **всё тело закомментировано**, всегда возвращает пустые списки. Триада «text+activation+parametric» — маркетинг на 1/3.

### 4.7 metaswarm (dsifry) — оркестрация с независимой валидацией [ФАКТ]

MIT, v0.99.3, Claude Code-плагин: 31 агент = .md-персоны, 15 скиллов = SKILL.md-программы; весь рантайм-детерминизм — `lib/review-rule.js` (CAP=10 [верифицировано]). Ценность: (1) **оркестратор-владеет-валидацией**: «не спрашивать у сабагента, прошли ли тесты» — оркестратор сам гоняет tsc/eslint/vitest/coverage, фазы = блокирующие переходы состояний, FAIL не имеет пути в COMMIT; (2) 6-агентный параллельный Design Review Gate: ре-ран только `blocker: yes`, лимит 10 раундов, затем эскалация человеку; fresh-reviewer правило против якорения; (3) JSONL-база знаний (8 типов фактов, поля confidence/provenance/usageCount) + `/prime`-инъекция перед задачей; (4) **self-reflect до PR + обязательный Instruction Review**: кандидат-уроки и правки собственных промптов/AGENTS.md — один консолидированный запрос человеку, одобренное коммитится атомарно с кодом. **Негатив:** `usageCount/helpfulCount` никем не инкрементируются, дедуп — проза-инструкция; bd/gh/jq/bash → Windows нереалистичен (WSL); **поддержка OpenCode явно не реализована** (`docs/README.opencode.md` — одна строка «Future»); рекурсивный swarm-of-swarms с фазовым гейтом «следующая фаза — только после MERGED всех PR предыдущей» (`gh pr view --json state`).

### 4.8 AutoResearchClaw (aiming-lab) — саморазвивающийся research-пайплайн [ФАКТ]

MIT, arXiv 2605.20025, 23 стадии/8 фаз с чекпоинтами и `--from-stage`-resume; LLM-провайдеры + **OpenCode-мост** (`opencode run --format json`, бюджет/таймаут). Петля саморазвития: уроки (JSONL, 6 категорий, time-weighted) → overlay в промпты следующих стадий → **конвертация высоко-серьёзных уроков в `arc-*` SKILL.md** (`lesson_to_skill.py:137` + prm_gate). Качество: **Verified Value Registry** (в статье только числа из реальных experiment_summary — прямой анти-фабрикационный гейт, введён после issue #165 про сфабрикованные результаты), ClaimVerifier, не-скипаемый CITATION_VERIFY (arXiv/DOI/CrossRef). HITL: 6 режимов (full-auto…co-pilot), **SmartPause** — динамическая приостановка по мульти-сигналу (quality × confidence × критичность стадии × исторический reject-rate, порог 0.7), CostGuard (USD-бюджет, пауза на 100%). 96 тест-файлов, 8 сгенерированных PDF в docs/showcase. **Негатив:** петля **открыта относительно собственной эффективности** — нет кода, измеряющего, улучшил ли урок/arc-скилл что-либо; «+18.3% robustness» — из статьи, не воспроизводится из репо.

### 4.9 evolver (EvoMap) [ФАКТ-кратко]

Node ≥22, `@evomap/evolver@1.94.0`: V1 (main) — maintenance freeze, вход `node index.js --loop`; V2 (npm 2.x) — сабкоманды (`cycle capabilities`, `publish-policy set manual`), proxy-IPC с bearer-токеном, движение к source-available. Мета-цикл «capabilities» агента с ручной политикой публикации. Для OS второстепенен (CLI-подход к само-циклу без eval-гейтов в коде не проверен глубже из-за ограниченного бюджета).

### 4.10 iSEngLab Awesome + внешние проекты [ФАКТ]

Сurated-список к обзору arXiv 2608.03392; таксономия по цели модификации: **активы (память/скиллы/инструменты/контекст) / архитектура (harness/workflow/multi-agent) / веса** — принят как каркас §2.3. Ключевые реальные кодовые проекты: **SICA** (self_improving_coding_agent, ICLR'25 — скилл добавляется только при измеримом улучшении на бенчмарке), **STOP** (microsoft/stop — рекурсивно-самопереписывающиеся improver-программы), **Darwin Gödel Machine** (jennyzzt/dgm — эволюция кода агента с архивом и отбором по SWE-bench), **ReasoningBank** (google-research — память рассуждений с confidence), **SkillsVote** (MemTensor — governance скиллов: сбор→рекомендация→эволюция→retirement), **Ratchet/Double-Ratchet** (amazon-science — eval-гейтированный приём/retirement скиллов, защита от «Library Drift»), **бенчмарки саморазвития**: HarnessDev, EvoAgentBench, SkillEvolBench, RSIBench-Data, SWE-Bench-CL; литература отказов: самопроверка ненадёжна, «фантомные guardrails», тампергинг harness, memory reward inflation. Прочие ориентиры: Voyager (minedojo — skill library + automatic curriculum), GEPA (gepa-ai — reflective prompt evolution), AFlow (arXiv 2410.10762), Microsoft GraphRAG / LightRAG (hkuds), обзоры XMUDeepLIT и IBM. **Негатив:** в README объявлена секция 2 «General Self-Evolution Methods» — в теле её нет (обрыв 1.3→3).

## 5. Рекомендуемые переиспользуемые компоненты (ТЗ §8.5)

Все паттерны — чистые LLM-вызовы + хранение, портабельны в TS/Dexie без новых зависимостей. Порядок = ценность/усилие:

| #   | Механизм                                                                                                                                                                     | Источник [файл:строка]                                                   | Объём                                                            | Куда в OS                                                          |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------- | ------------------------------------------------------------------ |
| 1   | **Workspace-контракт + evolvable_layers** (allow-list эволюционируемых слоёв + hot-reload)                                                                                   | a-evolve `contract/workspace.py:15-126`, `manifest.py:19-29`             | ~300 строк TS                                                    | Dexie-таблицы как «workspace», манифест — что можно мутировать     |
| 2   | **Holdout-гейтинг мутаций** (split 0.2 / 3 holdout-прогона, мутация принимается только при улучшении)                                                                        | a-evolve `skillforge/gating.py:18-57`                                    | ~60 строк                                                        | Evaluation Engine: любой кандидат-скилл/промпт проходит holdout    |
| 3   | **Git-теги pre/post + rollback(ref)** (чемпион-версия в один вызов)                                                                                                          | a-evolve `engine/versioning.py:89,123`                                   | маппится на                                                      | Rollback Manager поверх AgentConfigRevisionService + ConfigHistory |
| 4   | **LLM-атрибуция шагов трейса** (судья размечает причинно-полезные шаги)                                                                                                      | AgentEvolver `semantic_attribution.py:317-446`                           | ~250 строк                                                       | Reflection Engine: какие шаги эпизода кристаллизовать              |
| 5   | **Валидация самосгенерированных задач** (переисполнить + LLM-судья + переписать GT при противоречии)                                                                         | AgentEvolver `filters/llm_filter.py:137-220`                             | ~200 строк                                                       | Evaluation Engine: генерация holdout-задач для гейтинга            |
| 6   | **Experience Pool мутаций** ({родитель, изменение, до, после, успех}; запрет повторов неудач; рендер запретов в промпт следующей мутации)                                    | EvoAgentX `experience_utils.py:10-99`                                    | ~100 строк (исправить баг :66 — «успех» рендерится как prohibit) | Evolution Registry: журнал мутаций → анти-повторы                  |
| 7   | **Draft-скиллы → curator** (solver предлагает черновики, независимый curator мержит/отбрасывает)                                                                             | a-evolve `skill_curator.py:242`, workspace drafts API                    | ~150 строк                                                       | Skill Compiler: 2 фазы — предложение и ревизия                     |
| 8   | **Instruction Review одним запросом** (правки собственных промптов/правил — консолидированный HITL-запрос, атомарный коммит с кодом)                                         | metaswarm `commands/self-reflect.md:196-220`                             | паттерн                                                          | Human Approval Layer: один approve/reject на пачку                 |
| 9   | **Оркестратор-владеет-валидацией** («никогда не верить self-report сабагента»; фазы = блокирующие переходы; FAIL не ведёт в COMMIT)                                          | metaswarm `orchestrated-execution/SKILL.md:255-289`                      | паттерн состояния                                                | Evaluation Engine + GraphService gates                             |
| 10  | **Severity-rule как чистая функция** (JSON истории раундов → {action}, CAP=10, exit-2 контракт, не LLM)                                                                      | metaswarm `lib/review-rule.js:14-60`                                     | дословный порт ~80 строк TS                                      | Debate/gate-сервис: детерминированный арбитр раундов               |
| 11  | **Merge-op алгебра** (LLM эмитирует типизированные ops {create,patch,replace,link,immutable} + дедуп по сигнатуре + группировка)                                             | OpenViking `merge_op/*.py`, `streaming_memory_updater.py:107`            | ~300 строк (своё impl!)                                          | Knowledge Graph Mutator: типизированные мутации вместо текста      |
| 12  | **Conflict→LLM-fusion→MERGED_TO lineage** (embedding top-k @0.8 → классификация contradictory/redundant → слитый узел, рёбра перепривязаны, обе версии в архиве с history[]) | MemOS `organize/handler.py:30-212`                                       | ~200 строк                                                       | Memory Evolution Engine + wiki-brain; `evolve_to`/`status` поля    |
| 13  | **Квоты+FIFO-евикция на 80%** (по типам памяти; watermark-триггер)                                                                                                           | MemOS `manager.py:527-547`                                               | ~15 строк                                                        | Memory Evolution Engine: forgetting поверх decay-формулы OS        |
| 14  | **Freshness-политика саммари** (pending/total-счётчики на каталог; регенерация при pending ≥10% или ≤32 детей; ручные саммари не перезаписывать)                             | OpenViking `freshness_policy.py:28-62` + `abstract_overview.py:675-793`  | ~150 строк                                                       | Wiki-Brain/Project Graph: L0/L1-саммари узлов                      |
| 15  | **RRF→MMR→recency recall-стек + dedup 0.92–0.95 → LLM DUPLICATE/UPDATE** (чистый TS, FTS5→заменить на Orama)                                                                 | MemOS `packages/memos-core/src/recall/*` (~500 строк), `ingest/dedup.ts` | ~600 строк                                                       | Wiki-Brain: апгрейд поиска и дедупа                                |
| 16  | **Анти-дрейф по тактам** (ход%15 память, %17 смена стратегии, %41 чекпоинт, %175 ask_user) + `do_no_tool`-детектор                                                           | GenericAgent `ga.py:554-578`, `:488-509`                                 | ~30 строк                                                        | Agent Engine: turn-end hook                                        |
| 17  | **«No Execution, No Memory» + лимиты SOP** (в память только исполненно-проверенное; merge-replace; SOP ≤50 строк; индекс ≤6000 симв.)                                        | GenericAgent `memory_management_sop.md`                                  | промпт-контракт                                                  | Skill Compiler: контракт качества скиллов                          |
| 18  | **Verified Value Registry + ClaimVerifier** (в отчёт — только числа/факты, подтверждённые записанными результатами; отдельный верификатор диффает)                           | AutoResearchClaw `verified_registry.py:1-10`, `paper_verifier.py:143`    | ~150 строк                                                       | Research Cockpit: анти-фабрикация брифов                           |
| 19  | **SmartPause** (динамический HITL: quality × confidence × критичность × исторический reject-rate, порог 0.7)                                                                 | AutoResearchClaw `smart_pause.py:94-152`                                 | ~80 строк                                                        | Human Approval Layer поверх AGEMS-очереди                          |
| 20  | **Lesson→SKILL.md конвертер** (серьёзные уроки → стандартизированные скиллы с анти-паттернами, overlay следующих прогонов)                                                   | AutoResearchClaw `lesson_to_skill.py:137`                                | ~150 строк                                                       | Skill Compiler: формат перенесён 1:1 (SKILL.md у OpenCode)         |

Чего **не** переиспользовать: GRPO-обучение AgentEvolver (GPU), Neo4j/Redis/RabbitMQ MemOS (паттерны — да, стек — нет), AGPL-код OpenViking (только свои реализации паттернов), «системный доступ» GenericAgent (идея кристаллизации — да, границы — нет), BEADS/jq-цепочки metaswarm (Dexie заменяет), CC BY-NC-код a-evolve (не вендорить).

## 6. Архитектура SuperAgents Evolution Engine (ТЗ §5)

Принципы: (1) **никакой новой инфраструктуры** — Dexie v46, EventBus, LLMRegistry, существующие панели; (2) **эволюция активов, не кода ядра** — собственные промпты/скиллы/память/правила; изменения кода — только предложение → OpenCode → PR → человек; (3) **порядок: сбор → рефлексия → компиляция → гейтинг → HITL → продвижение**, ничего не применяется молча; (4) всё регенерируемо: снапшоты — производные, с pin-ом версии и provenance.

### 6.1 Компоненты (10 из ТЗ), привязка к существующим поверхностям

| #   | Компонент                         | Назначение                                                                                                                                                                                                               | Строит на                                                                                                 | Новое                                                                                                                               |
| --- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **ExperienceCollectorService**    | гарантированный сбор эпизодов: {taskId, agentId, traceId, входы/выходы, статус, токены, стоимость, длительность}                                                                                                         | TraceService, agentExecutions, AgentStats, taskWorkProducts                                               | Dexie `evolutionEpisodes` (v46) + подписка на события — EventBus lossy, поэтому collector пишет напрямую в Dexie (не через события) |
| 2   | **ReflectionEngineService**       | по триггеру: LLM-атрибуция шагов (порт AgentEvolver), извлечение урока (успех/провал + причинные шаги + обобщения)                                                                                                       | episodes, LlmJudgeService                                                                                 | промпты атрибуции; выход `ReflectionFinding`                                                                                        |
| 3   | **SkillCompilerService**          | урок → черновик AgentSkillSpec (SKILL.md, ≤50 строк, completionCriteria) → curator-фаза (merge/replace/discard) → кандидат-версия                                                                                        | skill-spec.ts:19-33 (формат готов), renderSkillPrompt, publishSkill-делегат                               | 2-фазная компиляция + линк на lessons                                                                                               |
| 4   | **MemoryEvolutionService**        | дедуп (cosine 0.92 → LLM DUPLICATE/UPDATE), fusion-merge с MERGED_TO-линииджем, topic-консолидация (k-means по эмбеддингам → саммари-родитель), FIFO-квоты на 80%, decay уже есть                                        | wiki-brain, MemoryOrchestrator/SleepEngine (ночной триггер), crystals (version+confidence)                | op-формат мутаций + provenance                                                                                                      |
| 5   | **KnowledgeGraphMutatorService**  | типизированные ops {createNode, patchProps, addEdge, mergeNodes, markStale} по Project/Topic Graph; каждая op — с evidence (episodeId/ref) и валидацией схемы                                                            | project-graph (15 kinds/18 relations), wiki links                                                         | op-журнал (аудит мутаций) + промоутер ops → статус proposed/applied/rejected                                                        |
| 6   | **MetaAgentService (расширение)** | предложения: новый агент / инструмент / workflow / архитектурное изменение — `ImprovementProposal` (kind уже есть: prompt/team/skill/param/workflow)                                                                     | MetaAgentService, AgentGenerator, AGENTS-registry, GraphStudio                                            | связь с EvidencePool: предложение обязано цитировать эпизоды                                                                        |
| 7   | **EvolutionEvaluationService**    | holdout-гейтинг: N прогонов кандидата vs чемпион на мини-наборе (EvalHub cases + самосгенерированные задачи, валидированные переисполнением); LlmJudge + Elo для соft-метрик                                             | EvalHub, LlmJudgeService, ScorerRegistry, Elo, benchmarks/evalRuns                                        | фиксированный regression-набор OS (порт идеи SWE-Bench-CL: постоянный набор задач самопроверки)                                     |
| 8   | **EvolutionRegistryService**      | версии кандидатов: {version, kind, baselineMetrics, candidateMetrics, decision, provenance(episodeIds/lessonIds), experience-pool запись}                                                                                | Dexie v46 `evolutionCandidates`; crystals как образец version+confidence                                  | experience-pool (порт EvoAgentX) с запретом повторов                                                                                |
| 9   | **RollbackManagerService**        | продвижение = запись в AgentConfigRevision/ConfigHistory/prompt-version; откат = существующий rollback(version) + пометка в experience-pool «неудачная мутация»                                                          | AgentConfigRevisionService.saveRevision/rollback, ConfigHistoryService, TimeMachine (memory-scope)        | обёртка «apply-evolution → verify → auto-rollback при регрессии»                                                                    |
| 10  | **HumanApprovalLayerService**     | категории AGEMS-запросов: `evolution.skill.promote`, `evolution.prompt.change`, `evolution.graph.mutate.major`, `evolution.agent.spawn`; SmartPause-оценка riskScore; консолидированные батч-запросы (паттерн metaswarm) | agems-approval-service (категории/политики/TTL/atomic-resolve), ApprovalsPanel, approval-execution-bridge | новый category + riskLevel + рендер диффа в запросе                                                                                 |

### 6.2 Поток данных и события

- **Сбор (вне EventBus!):** коллектор подписан на `COGNITIVE_STEP_*`/`STREAM_END` как TraceService, но пишет собственную таблицу — переживает потерю событий; сериализация эпизода ≤ с (трейсы уже PII-редактируются).
- **Триггеры:** SchedulerService-расписание «evolution» (cron), SleepEngine-idle (ночная консолидация памяти), порог N эпизодов, окончание задачи/дебата.
- **События (новая группа event-registry):** `evolution:episode:captured`, `evolution:reflection:done`, `evolution:skill:candidate`, `evolution:eval:finished`, `evolution:promoted`, `evolution:rolled:back`, `evolution:approval:requested`. События — уведомления; источником истины всегда Dexie.
- **Персистентность:** v46: `evolutionEpisodes ('++id, taskId, agentId, status, createdAt')`, `evolutionCandidates ('++id, kind, status, baselineRef, createdAt')`, `evolutionOps ('++id, targetType, status, createdAt')`, `evolutionExperience ('++id, kind, success, createdAt')`. Квоты + retention по образцу eventLog (1000) и trace-sweep.

### 6.3 TypeScript-интерфейсы (примеры контрактов)

```typescript
// contracts/evolution/types.ts
export interface EvolutionEpisode {
  id: string;
  taskId?: string;
  agentId: string;
  source: 'graph' | 'assistant' | 'debate' | 'research' | 'crew' | 'opencode';
  traceId?: string;
  input: string;
  output: string;
  status: 'success' | 'failure' | 'partial';
  tokensUsed?: number;
  costUsd?: number;
  durationMs: number;
  createdAt: number;
  lessons?: string[]; // ссылки на ReflectionFinding.id
}
export interface ReflectionFinding {
  id: string;
  episodeId: string;
  kind: 'lesson' | 'anti-lesson' | 'pattern' | 'gap';
  causalStepIds: string[]; // шаги, размеченные судьёй как причинные
  statement: string; // обобщение, без частностей задачи
  confidence: number; // 0..1 (LlmJudge score)
}
export interface SkillCandidate {
  id: string;
  spec: AgentSkillSpec; // существующий формат skill-spec.ts:19-33
  origin: { lessonIds: string[]; episodeIds: string[] };
  status:
    'draft' | 'curated' | 'evaluating' | 'gated' | 'promoted' | 'rejected';
  baseline?: EvalSnapshot;
  candidate?: EvalSnapshot;
}
export interface EvalSnapshot {
  suiteId: string;
  score: number;
  casesTotal: number;
  costUsd: number;
  ranAt: number;
}
export interface EvolutionCandidate<T = unknown> {
  // универсальная версия для промпта/правила/графа
  id: string;
  kind: 'skill' | 'prompt' | 'graph-op' | 'strategy' | 'agent-def';
  target: { type: string; id: string }; // напр. {type:'agent-config', id:'architect'}
  patch: T; // типизированная op (см. KnowledgeGraphMutatorService)
  baselineRef: string; // ConfigRevision/version id
  decision?: {
    verdict: 'promote' | 'reject' | 'rollback';
    by: 'eval' | 'human';
    reason: string;
    at: number;
  };
}
export interface EvolutionExperienceEntry {
  // experience-pool (порт EvoAgentX)
  id: string;
  parentId: string;
  modification: string;
  beforeScore?: number;
  afterScore?: number;
  succeeded: boolean;
  createdAt: number;
}
// Сервисные интерфейсы
export interface IExperienceCollector {
  capture(episode: Omit<EvolutionEpisode, 'id' | 'createdAt'>): Promise<string>;
}
export interface IReflectionEngine {
  reflect(episodeIds: string[]): Promise<ReflectionFinding[]>;
}
export interface ISkillCompiler {
  compile(findings: ReflectionFinding[]): Promise<SkillCandidate[]>;
  curate(c: SkillCandidate): Promise<'merged' | 'replaced' | 'discarded'>;
}
export interface IEvolutionEvaluation {
  gate(
    candidate: SkillCandidate | EvolutionCandidate,
  ): Promise<{ passed: boolean; snapshot: EvalSnapshot }>;
}
export interface IEvolutionRegistry {
  register(c: EvolutionCandidate): Promise<string>;
  decide(
    id: string,
    verdict: 'promote' | 'reject',
    reason: string,
  ): Promise<void>;
}
export interface IRollbackManager {
  promote(c: EvolutionCandidate): Promise<void>;
  rollback(candidateId: string): Promise<void>;
}
export interface IHumanApproval {
  requestEvolution(payload: {
    kind: string;
    riskLevel: 'low' | 'medium' | 'high';
    diffSummary: string;
  }): Promise<'approved' | 'rejected' | 'expired'>;
}
```

## 7. Интеграция в существующую архитектуру (ТЗ §4)

- **Kernel→Services→Panels сохраняется**: все 10 компонентов — ленивые сервисы новой фазы регистрации (по образцу существующих phase-файлов); панель «Evolution» — одна вкладка Fleet/Studio-типа, отображает episodes/candidates/history/approvals (последние — через существующую ApprovalsPanel с новой категорией).
- **EventBus — единственная шина, и потому не transport гарантий**: коллектор пишет в Dexie напрямую (подписка только для триггеров); фиксируем контракт «событие = уведомление, Dexie = истина».
- **DI/LLMRegistry**: рефлексия/атрибution/куратор — через SmartRouting (cheap-модель для черновиков, judge-модель для атрибуции); CostManagerDecorator-бюджеты защищают циклы эволюции от cost-runaway (дополнительно: жёсткий лимит USD на evolution-цикл, по образу CostGuard).
- **OpenCode Desktop — единственный исполнитель кода**: Evolution Engine никогда не пишет код сам; ImprovementProposal(kind:workflow/team) → задача OpenCode-агенту → PR → orchestrator-валидация (паттерн metaswarm) → человек.
- **Wiki-Brain/Graphs — потребители ops**: KnowledgeGraphMutator шлает ops в project-graph/wiki (предложенные → подтверждённые), а не второй граф; provenance-узлы связывают мутации с эпизодами (мост к GBrain-исследованию).
- **Debate Engine**: архитектурные предложения MetaAgent-а → дебата (роли: скептик по вопросам «награда-хакинг», инженер, пользователь-адвокат) → Synthesis → HITL; диаграммы/факты — из трейсов и registry, «reviewer owns the verdict».
- **Запрещённое вливание**: PostgreSQL, NestJS, Prisma, Redis, Socket.io, BullMQ — не нужны: очереди = Dexie+интервалы (SchedulerService), пабсаб = EventBus+Dexie-подписки, workers = Web API (нет тяжёлых задач — все LLM-вызовы асинхронны). Проверено по стеку всех 10 репо: их серверная тяжесть — следствие Python-серверов, а не природы задач.

## 8. Трёхстадийный план реализации (ТЗ §6)

### Стадия A. Minimum Viable Evolution Engine (~2 недели)

**Цель:** замкнуть петлю «эпизод → урок → скилл → гейтинг → HITL → продвижение» для одного агента.
**Модули:** ExperienceCollectorService (v46-таблица + подписка на трейсы), ReflectionEngineService (порт атрибуции AgentEvolver ~250 строк + промпт урока), SkillCompilerService (draft→curate по a-evolve; формат AgentSkillSpec/SKILL.md — готов), EvolutionEvaluationService (holdout-гейтинг по a-evolve gating.py ~60 строк, judge = LlmJudgeService), EvolutionRegistryService (кандидаты + experience-pool EvoAgentX ~100 строк), RollbackManagerService (обёртка над AgentConfigRevisionService), HITL-категория `evolution.*` в AGEMS-очереди.
**Данные:** `evolutionEpisodes`, `evolutionCandidates`, `evolutionExperience` (v46); события `evolution:*` — новая группа event-registry.
**Тестирование:** (1) синтетические эпизоды (фикстуры) → предсказуемые уроки; (2) инжекция намеренного провала (anti-lesson: скилл, ломающий holdout → rollback); (3) метрика: ≥90% успешных кейс-эпизодов дают корректный черновик скилла (judge-оценка).
**Риски:** noise-уроки от слабой модели → порог confidence; EventBus-lossy обходим прямой записью в Dexie.
**Измеримое улучшение:** повторное решение задач того же класса:成功率 растёт после ≥1 кристаллизованного скилла (сравнение holdout до/после); стоимость на задачу ↓ (переиспользование).

### Стадия B. Multi-Agent Self-Improvement (~1–2 месяца)

**Цель:** популяционная динамика: скиллы/промпты нескольких агентов, strategy-EMA, memory-эволюция, граф-мутации.
**Модули поверх A:** MemoryEvolutionService (MemOS-паттерны: dedup 0.92→LLM DUPLICATE/UPDATE, fusion+MERGED_TO, topic-консолидация по ночному SleepEngine-триггеру, FIFO-квоты; RRF→MMR→recency в wiki), KnowledgeGraphMutatorService (OpenViking op-алгебра ~300 строк + op-журнал + proposed/applied статусы), расширение MetaAgentService (публикация скиллов через publishSkill-делегат; ImprovementProposal с обязательным цитированием эпизодов), StrategyService-интеграция (EMA-успех по taskClass уже есть), SmartPause-HITL (~80 строк), консолидированные батч-запросы (metaswarm-паттерн).
**Данные:** + `evolutionOps`, связи agentSkills/skillVersions, provenance-узлы в project-graph.
**Тестирование:** регрессионный набор OS (фиксированные задачи, порт идеи SWE-Bench-CL): каждое продвижение обязано проходить набор; кросс-валидация агентов (скилл агента A помогает агенту B?); A/B через ab-test-service (существует).
**Риски:** memory-pollution → «No Execution, No Memory»-контракт + квоты; skill-proliferation → curator + retirement (SkillsVote/Ratchet-паттерн: скилл с падающим usageScore → авто-кандидат на retirement через HITL).
**Измеримое:** holdout-точность по taskClass (StrategyService.successRate), Elo агентов в дебатах, costUsd/задача по AgentStats, доля auto-approved vs human-rejected (качество предложений).

### Стадия C. Open-Ended Ecosystem Evolution (~3+ месяца, по триггерам)

**Цель:** самоподдерживающийся контур: самогенерация задач/бенчмарков, co-эволюция агентов, архитектурные предложения, автономные research-циклы.
**Модули поверх B:** SelfQuestioning (порт AgentEvolver task_manager: генерация задач + переисполнение + LLM-фильтр ~350 строк) для holdout-пополнения; Meta-Agent → Debate Engine → Synthesis для архитектурных изменений (ImproveProposal kind workflow/team → дебаты → OpenCode-PR); ReasoningBank-паттерн для памяти рассуждений; Elo-рейтинг скиллов/стратегий; Evolution History UI (таймлайн кандидатов с diff).
**Тестирование:** длинные прогоны (ночной cron) с защитами: cost-cap на цикл (CostGuard-паттерн), CAP раундов (review-rule CAP=10), mandatory human-гейты на всё, что выше riskLevel medium; audit-опросы «evolution что-то сломала?» по regression-набору после каждой волны.
**Риски:** reward hacking и дрейф (см. §9) → только в этой стадии включать авто-продвижение low-risk категорий, остальное — навсегда HITL.
**Измеримое:** доля задач, решаемых с переиспользованием скиллов (target: рост до 60%+); скорость освоения нового taskClass (эпизодов до первого успешного скилла ↓ со временем); стабильность regression-набора (0 regressions).

## 9. Критический анализ: почему саморазвивающиеся агенты терпят неудачу (ТЗ §7)

1. **Почему проваливаются.** Эмпирика из awesome-обзора: самопроверка ненадёжна (self-authored verification), «фантомные guardrails» (агент «чинит» несуществующие проблемы и отчитывается об успехе), тампергинг harness, memory reward inflation. Подтверждено кодом: metaswarm **не инкрементирует** usageCount/helpfulCount (эффективность скиллов не измеряется), AutoResearchClaw не проверяет, улучшили ли уроки что-то, EvoAgentX's experience-pool баг рендерит успехи как запреты. Вывод: **контур эффективности должен быть отдельным, детерминированным и внешним к LLM, который себя оценивает** — потому в Evolution Engine evaluation — это holdout-прогоны + judge-сервис, а не самоотчёт агента.
2. **Skill-proliferation и memory-pollution.** GenericAgent: жёсткие лимиты (SOP ≤50 строк, индекс ≤6000), merge-replace, «No Execution, No Memory»; MemOS: dedup+квоты+евикция; Ratchet/Library-Drift: скиллы переживают свои зависимости → нужен retirement по измеренной надёжности. Решение: curator-фаза, лимиты формата, квоты типов памяти, авто-retirement по usageScore.
3. **Обнаружение ложных улучшений.** a-evolve: holdout-гейтинг (принимать мутацию только при улучшении на отложенных задачах); AgentEvolver: переисполнение сгенерированных задач судьёй; AutoResearchClaw: Verified Value Registry (числа — только из записанных результатов). Решение: обязательный holdout + запрет само-аттестации + реестр верифицированных фактов для Research-брифов.
4. **Reward hacking.** Практики: judge-модель ≠ solver-модель (разные провайдеры), недоступность judge-промпта для эволюционируемых артефактов, измерение по holdout, который не виден кандидату, CAP на раунды (review-rule CAP=10 — дословный паттерн), cost-бюджеты на цикл, чтобы «дешёвые трюки» (заставить judge сказать да) не окупались.
5. **Архитектурная стабильность.** Таксономия «активы/архитектура/веса»: авто-эволюция — только активы; архитектура (код, сервисы, шина) — proposals → дебаты → OpenCode PR → человек; Registry хранит provenance всех изменений; откат — одна команда (версии ConfigRevision).
6. **Неконтролируемая самомодификация.** a-evolve `evolvable_layers` — allow-list эволюционируемого; AGEMS-категории с riskLevel; AUTOPILOT-политика требует admin-режима (существующий контракт); ToolApproval fail-closed при неактивном UI.
7. **Prompt-overfitting vs реальный рост.** Единственный различитель — **фиксированный регрессионный набор задач** (порт SWE-Bench-CL-идеи): кандаты оцениваются на неизменном наборе + свежесгенерированных (но валидированных) задачах; рост на обоих = рост, рост только на «своих» = overfitting; долгосрочность — Elo/EMA-тренды по неделям, а не разовые прогоны.
8. **Долгосрочные измерения.** StrategyService.successRate (EMA по taskClass), Elo агентов/скиллов, costUsd/задача, доля решения с переиспользованием, regression-проходимость по волнам; отрицательные находки честно: у AgentEvolver - только 3 тест-файла, у EvoAgentX benchmark-числа невоспроизводимы из репо, у a-evolve заголовки — внешние прогоны: **ни один из 10 репозиториев не публикует воспроизводимый из кода замкнутый контур «эволюция → измерение → улучшение»** — это и есть главный нерешённый вопрос области; наш Engine должен встроить измеримость в ядро с первого дня.

**Нерешённые вопросы (открыто):** сколько эпизодов достаточно для устойчивого урока (нет литературного консенсуса); как атрибутировать вклад скилла в мультиагентном решении (credit assignment в MAS — открытая проблема); где граница «low-risk» для авто-продвижения (предлагаем: только скиллы-черновики в песочнице, всё_product-видимое — HITL).

## 10. Источники (верифицированные пути)

**Репозитории ТЗ (10/10 существуют, клоны от 2026-12-11, shallow):**

1. `github.com/volcengine/OpenViking` — контекст-БД viking://, AGPL-3.0 core / Apache-2.0 SDK; файлы: `core/context.py:58`, `storage/queuefs/semantic_ops/freshness_policy.py:28-62`, `openviking/session/memory/merge_op/*`, `server/mcp_endpoint.py` (31 инструмент), `LICENSING.md:5`.
2. `github.com/ANative-Lab/EvoAgentX` — MIT; `evoagentx/utils/aflow_utils/experience_utils.py:10-99`, `actions/agent_generation.py:57-124`, `optimizers/aflow_optimizer.py`, `utils/aflow_utils/graph_utils.py:22-30`, `tools/mcp.py:27`.
3. `github.com/A-EVO-Lab/a-evolve` — лицензия противоречива (README CC BY-NC 4.0 vs pyproject MIT, LICENSE-файла нет); `agent_evolve/contract/workspace.py:15-126`, `engine/loop.py:68-183`, `algorithms/skillforge/gating.py:18-57`, `engine/versioning.py:16-229`, `algorithms/unified/operators/skill_curator.py:242`.
4. `github.com/modelscope/AgentEvolver` — Apache-2.0; `agentevolver/module/task_manager/task_manager.py:191-285`, `module/task_manager/filters/llm_filter.py:32-375`, `module/exp_manager/exp_manager.py:228-272`, `module/adv_processor/semantic_attribution.py:317-446`, `requirements.txt` (verl/git, torch 2.6, vllm 0.8.5, ray).
5. `github.com/lsdefine/GenericAgent` — MIT; `agent_loop.py:43-107`, `ga.py:280-526` (9 инструментов, do_no_tool :488-509, такты :554-578), `memory/memory_management_sop.md` (L0-правила), `assets/tools_schema.json` (9 инструментов — верифицировано).
6. `github.com/MemTensor/MemOS` — Apache-2.0, v2.0.36; `src/memos/memories/textual/tree_text_memory/organize/handler.py:30-212`, `organize/reorganizer.py:211-312`, `manager.py:527-547`, `memories/parametric/lora.py:1-6` (заглушка — верифицировано), `organize/relation_reason_detector.py:26-86` (мёртвый код), `packages/memos-core/src/{recall,ingest,skill}` (чистый TS).
7. `github.com/EvoMap/evolver` — `@evomap/evolver@1.94.0` maintenance-freeze, V2 npm 2.x сабкоманды.
8. `github.com/dsifry/metaswarm` — MIT, v0.99.3; `lib/review-rule.js:14-60` (CAP=10 — верифицировано), `skills/orchestrated-execution/SKILL.md:255-289`, `commands/self-reflect.md:196-220`, `knowledge/README.md` (JSONL-схема), `docs/README.opencode.md` (OpenCode = Future).
9. `github.com/aiming-lab/AutoResearchClaw` — MIT, arXiv 2605.20025; `researchclaw/pipeline/stages.py:22-147`, `evolution.py:89-517`, `metaclaw_bridge/lesson_to_skill.py:137`, `hitl/smart_pause.py:94-152`, `pipeline/verified_registry.py`.
10. `github.com/iSEngLab/Awesome-Self-Evolving-Coding-Agents` — survey arXiv 2608.03392; таксономия §1.1-1.3, бенчмарки §3 (:350-355), продукты §4.

**Дополнительно (найдены поиском, как ориентиры):** `github.com/MaximeRobeyns/self_improving_coding_agent` (SICA), `github.com/microsoft/stop` (STOP), `github.com/jennyzzt/dgm` (Darwin Gödel Machine), `github.com/google-research/reasoning-bank`, `github.com/MemTensor/skills-vote`, amazon-science Ratchet/Double-Ratchet, `github.com/minedojo/voyager`, `github.com/gepa-ai/gepa`, `github.com/microsoft/graphrag`, `github.com/hkuds/lightrag`, `github.com/XMUDeepLIT/Awesome-Self-Evolving-Agents`, `github.com/IBM/awesome-agentic-workflow-optimization`, arXiv 2410.10762 (AFlow).

**Разделение фактов и заявлений:** все `файл:строка` — [ФАКТ] (код прочитан); [ЗАЯВЛЕНИЕ] — бенчмарк-числа README (a-evolve, EvoAgentX, AutoResearchClaw «+18.3%»), self-bootstrap GenericAgent, «MCTS» в README-таблице EvoAgentX, «parametric memory» MemOS; [ПРЕДЛОЖЕНИЕ] — вся архитектура §6, план §8, анти-риски §9. Слабое место серии: GitHub API был в rate-limit (HTTP 403) — звёзд/даты обновления не собраны, верификация существования — через git ls-remote (10/10 HEAD получены).
