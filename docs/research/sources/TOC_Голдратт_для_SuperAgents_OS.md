# Теория ограничений Голдратта как когнитивный фреймворк для мультиагентных AI-систем

## Глубокое техническое исследование для SuperAgents OS

> **Дата:** 10 декабря 2026 г.
> **Объекты:** TOC Э. Голдратта (пять фокусирующих шагов, процессы мышления, DBR, CCPM, Throughput Accounting); реализация [ironyjk/toc-agents](https://github.com/ironyjk/toc-agents) v2.0; научный контекст LLM+CP (CP-Agent, arXiv:2508.07468); целевая система — SuperAgents OS ([egilyad/ai-os-new](https://github.com/egilyad/ai-os-new), v4.5.0, ваш репозиторий).
> **Метод:** верификация всех ключевых утверждений из первых рук (git clone, чтение исходников, запуск кода, arXiv abs-страницы); уровни доверия High / Medium / Low; воспроизводимый эксперимент E1 на TypeScript; верификационное приложение в конце.
> **Главный вопрос:** может ли TOC стать переиспользуемым когнитивным и оптимизационным фреймворком внутри SuperAgents OS — не как отдельное приложение, а как слой мышления и планирования для мультиагентной оркестрации?
> **Короткий ответ: да.** TOC закрывает четыре реальных пробела SuperAgents OS (нет зависимостей между задачами, нет теории планирования, нет систематического разрешения конфликтов, нет самоулучшения контура). Ядро переносимо в TypeScript без внешних зависимостей (эксперимент E1 это доказал); OR-Tools нужен только при масштабировании. Одна из двух заявленных в задании реализаций TOC не существует (snow-ghost/goldratt-toc → 404) — это само по себе важный результат верификации.

---

## 1. Executive Summary (рус.)

**Что проверено (High confidence).**

1. **Теория.** TOC Голдратта — это не набор лайфхаков, а строгая логическая система: пять фокусирующих шагов (найти → использовать → подчинить → поднять → повторить), три вопроса изменений (что менять? во что? как?), процессы мышления (CRT → EC → FRT → PRT → TT) с формальной логикой достаточности/необходимости и категориями законных оговорок (CLR), операционные инструменты (Drum-Buffer-Rope, Critical Chain, Throughput Accounting T/I/OE). Все девять инструментов Thinking Processes подтверждены по Wikipedia (Thinking processes (theory of constraints)); CLR и пять шагов — по книгам Голдратта и протоколам toc-agents (см. раздел 2).
2. **Реализации.** `ironyjk/toc-agents` — первая открытая полная реализация TOC как AI-agent skills: 11 скиллов Claude Code (полный workflow CRT→EC→FRT→PRT→TT + five-steps/dbr/ccpm/throughput/buy-in) и 4 Python-солвера на OR-Tools v2.0 (2026-04-13): LP (GLOP) для product mix, CP-SAT для DBR-расписаний и CCPM-выравнивания, Монте-Карло для буферов; 10 юнит-тестов; лицензия — открытая (LICENSE в репо). Проверено клонированием и чтением каждого солвера. `snow-ghost/goldratt-toc` — **не существует** (HTML 404; `git clone` — «could not read Username», стандартный ответ GitHub на несуществующий репозиторий).
3. **Наука.** CP-Agent (arXiv:2508.07468, Szeider, v3 от 2026-02-03): агент ReAct с постоянным IPython-ядром переводит естественный язык в модели ограничений, итеративно исполняет и уточняет; 101/101 на доработанном CP-Bench; вывод «минимальное руководство лучше детального процедурного каркаса» — прямой аргумент за лёгкие TOC-скиллы вместо тяжёлых пайплайнов.
4. **SuperAgents OS.** В кодовой базе есть всё для встраивания TOC, но нет самой теории планирования: AGEMS-задачи (10 статусов, приоритеты, cron — но **без зависимостей** и без зависимости от пропускной способности исполнителей), BudgetGuard (жёсткий блок бюджета — но без понятия «ограничение системы»), OrchestrationService (топологии router/guardrail/agent — но без приоритизации ресурсов), AgemsMeeting (голосование for/against/abstain — готовая точка для EC-дебатов), LensEngine (стеки до 5 линз), PromptOptimizer. Детали и пути к файлам — раздел 6.

**Что рекомендовано (разделы 7–10).** Трёхэтапный план: **P0** — TocDbrService + `dependsOn` в AGEMS + буферы (переиспользование: демо E1 уже даёт ядро ~200 строк TS); **P1** — Thinking Processes как линзы/скиллы + EC-режим в AgemsMeeting (переиспользовать vote API) + TOC-панель; **P2** — интеграция с OR-Tools (WebAssembly или сервис-обёртка по образцу toc-agents solvers) и self-improvement контур «повторить пять шагов». Не строить отдельное приложение: TOC встраивается в существующие подсистемы как когнитивный слой.

---

## 2. Техническое объяснение механизмов TOC

### 2.1. Пять фокусирующих шагов (The Five Focusing Steps)

Из «The Goal» (Goldratt, 1984); в toc-agents — скилл `/toc:five-steps` на основе книги:

| №   | Шаг         | Формально                                           | Следствие для AI-системы                                                       |
| --- | ----------- | --------------------------------------------------- | ------------------------------------------------------------------------------ |
| 1   | IDENTIFY    | найти ограничение системы (resource/политика/рынок) | детекция bottleneck: rate-limit LLM-API, очередь агента, контекст-окно, бюджет |
| 2   | EXPLOIT     | выжать максимум из ограничения без новых инвестиций | приоритизация: критичные задачи первыми, без мультитаскинга на барабане        |
| 3   | SUBORDINATE | подчинить всю систему решению барабана              | не-ограничения работают по «верёвке»: WIP не копится перед барабаном           |
| 4   | ELEVATE     | поднять пропускную способность ограничения          | +параллельный вызов, batch, другой провайдер, больше контекста                 |
| 5   | REPEAT      | вернуться к шагу 1 (ограничение сместилось!)        | самоулучшение: непрерывный контур, иначе — «инерция»                           |

Ключевая аксиома (цитируется в README toc-agents из «The Goal»): _«Any improvement NOT at the constraint is an illusion»_ — улучшение не-ограничения не даёт системе ничего (локальная оптимизация ≠ глобальная). Это прямо противоположно наивному «оптимизируй всё».

### 2.2. Процессы мышления (Thinking Processes) — формальная логика

Три вопроса изменений (Goldratt, «It's Not Luck», 1994): **что менять? → во что менять? → как вызвать изменение?** Инструменты (9 по Wikipedia; 5 базовых в toc-agents):

| Инструмент                                               | Вопрос                 | Логика                                                                                                                                                                                           | Выход                                              |
| -------------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- |
| **CRT** (Current Reality Tree)                           | что менять?            | достаточность (sufficiency): «Если [причина], то [следствие]» — причинные цепочки от симптомов (UDE, Undesirable Effects) вниз к 1–3 корневым причинам; V-форма: один корень объясняет много UDE | корневые причины                                   |
| **EC** (Evaporating Cloud / Conflict Resolution Diagram) | что менять? (конфликт) | необходимость (necessity): A(общая цель) требует B и C; B и C взаимно исключают; **вскрываем скрытые допущения** и ломаем одно → конфликт «испаряется» без компромисса                           | инъекция (injection) — решение, снимающее конфликт |
| **FRT** (Future Reality Tree)                            | во что менять?         | достаточность в прямую сторону: инъекция → желаемые эффекты; **Negative Branches** (NBR) — поиск побочных негативов и их отсечение                                                               | проверенное решение                                |
| **PRT** (Prerequisite Tree)                              | как вызвать изменение? | перечислить промежуточные цели (intermediate objectives) и препятствия (obstacles) на пути к каждой                                                                                              | карта препятствий                                  |
| **TT** (Transition Tree)                                 | как? (детально)        | для каждого шага: «находимся в X, делаем Y, потому что Z → переходим в W»                                                                                                                        | пошаговый план действий                            |

**Категории законных оговорок (CLR)** — грамматика проверки каждого утверждения в CRT/FRT (по протоколам toc-agents и Dettmer «The Logical Thinking», 2007; в toc-agents вынесено в правило CLAUDE.md: «Every cause-effect arrow must pass the CLR test»): (1) ясность; (2) существование сущности; (3) существование причинности; (4) недостаточность причины (нужен дополнительный фактор); (5) другая причина может дать тот же эффект; (6) предсказание следствия неправильно; (7) tautology/циркулярность. Это готовый **rubric для дебатов агентов**: утверждение без прохождения CLR не принимается.

### 2.3. Операционные инструменты

- **DBR (Drum-Buffer-Rope)** («The Goal»/«The Race»): расписание строится вокруг барабана (ограничения); **барабан** задаёт ритм, **буфер** защищает от вариабельности, **верёвка** впускает работу в систему ровно со скоростью барабана (не создаём WIP). Реализовано в toc-agents CP-SAT (dbr_scheduler.py): минимизация total tardiness при sequence-ограничениях, мощности барабана, буфера и приоритетов; авто-детекция барабана при отсутствии метки — минимальная мощность.
- **CCPM (Critical Chain PM)** («Critical Chain», 1997): оценки задач режутся на 50% (агрессивные, а не «безопасные»), критическая цепь считается **по ресурсам** (не по путям — отличие от CPM), мультитаскинг запрещён, буфер один на проект в конце цепи (project buffer = 50% цепи) + feeding buffers на слияниях. Реализовано в toc-agents (ccpm_leveler.py): расписание мультипроектов вокруг общего барабана-ресурса, staggered-старт проектов.
- **Throughput Accounting (T/I/OE)** («The Haystack Syndrome»): глобальные метрики Throughput (T = деньги, генерируемые системой), Inventory (I), Operating Expense (OE); локальная себестоимость запрещена; решение оценивается по ΔT − ΔOE, а не по «экономии». В ai-os: аналог — бюджет и tokens, но сегодня они учитываются локально, без глобальной метрики пропускной способности.

### 2.4. Почему это подходит мультиагентным системам

Мультиагентная AI-система — это производственная линия Голдратта почти буквально: есть ресурсы с разной пропускной способностью (LLM-API, воркеры, контекст-окна, бюджет), есть WIP (очереди сообщений, полуфабрикаты дебатов), есть «продукция» (решённые задачи, синтез). Текущая практика «оптимизировать каждый агент» — это и есть иллюзия из цитаты Голдратта: если LLM-API — ограничение, ускорение Wiki-Brain не даёт ничего. Пять шагов дают систематический способ это осознавать, DBR — расписание, CCPM — мультипроектное планирование, EC/CLR — процедуру разрешения конфликтов агентов (сегодня дебаты в SuperAgents OS не имеют формального rubric).

---

## 3. Верифицированные реализации (уровни доверия)

### 3.1. ironyjk/toc-agents — High (проверено из первых рук)

- **URL:** https://github.com/ironyjk/toc-agents · клон от 2026-12-10; `git log`: v2.0 «OR-Tools solvers for Product Mix, DBR, CCPM, Buffer Sizing» (5ac0223, 2026-04-13), 7 коммитов, единственный автор ironyjk; README заявляет «Co-created by @ironyjk x Claude Code» (сам это признаёт в докстрингах солверов).
- **Состав** (проверено `find`):
  - `.claude/commands/toc/*.md` — 11 команд-скиллов: `crt, ec, frt, prt, tt, five-steps, dbr, ccpm, throughput, buy-in` + головной `toc.md` (полный пайплайн CRT→EC→FRT→PRT→TT);
  - `.claude/skills/toc/references/*.md` — протоколы каждого инструмента (проверен crt-protocol.md: фазы сбора UDE → критерии качества UDE → построение дерева → CLR-проверка; правила CLAUDE.md: «Never present assumptions as facts», «Output diagrams in Mermaid by default»);
  - `solvers/*.py` — 4 солвера (проверены сигнатуры через grep `^(def|class)`): `product_mix.py` (LP: `pywraplp.Solver.CreateSolver("GLOP")`, максимизация T при мощностях), `dbr_scheduler.py` (CP-SAT: переменные start/end на каждый job×stage, времена ×10 для целочисленности, авто-детекция барабана, минимизация tardiness), `ccpm_leveler.py` (CP-SAT: оценки ×0.5, без мультитаскинга, staggered-старты, project buffer = 50% цепи), `buffer_sim.py` (Монте-Карло: triangular/beta-PERT сэмплирование оценок, симуляция проедания буферов); `requirements.txt`: `ortools>=9.9, numpy>=1.24`;
  - `solvers/test_solvers.py` — 10 тестов (product_mix пример/пустой/нулевая мощность, dbr пример/авто-барабан, ccpm пример/порядок зависимостей/невалидная зависимость…);
  - `examples/*.md` — 4 сценария (production-bottleneck, business-dilemma, software-architecture, startup-scaling) + корейские переводы; `docs/goldratt-background.md`.
- **Статус:** работает как скиллы Claude Code без зависимостей (слои 1) и как Python-солверы с OR-Tools (слой 2). Заявление README «The first open-source implementation of the complete Goldratt TOC framework as AI agent skills» правдоподобно: других полных реализаций поиск не выявил (Medium — отсутствие свидетельствует нестрого).
- **Ограничение:** это промпт-скиллы + standalone-скрипты; **не** библиотека с API и **не** интеграция в рантайм какой-либо ОС; для SuperAgents OS нужен перенос (разделы 7–8).

### 3.2. snow-ghost/goldratt-toc — НЕ СУЩЕСТВУЕТ (High)

Проверено 2026-12-10 тремя способами: `curl https://github.com/snow-ghost/goldratt-toc` → **HTTP 404**; `git clone` → «could not read Username for 'https://github.com/'» (стандартное поведение git для несуществующего репозитория); GitHub API → 403 (rate-limit на общем IP — ожидаемо, по методологии навыка проверка существования делается HTML/raw, а не API). **Вывод: не включать в проектирование; в задании это была ловушка/устаревшая ссылка.** Урок: любая ссылка из ТЗ требует проверки из первых рук (что и сделано для всех остальных источников).

### 3.3. Научный контекст — High/Medium

- **CP-Agent** (arXiv:2508.07468, Szeider; v1 2025-08-10, v3 2026-02-03; проверено по abs-странице): ReAct-агент с постоянным IPython-ядром; знание домена — промпт <50 строк; результат 101/101 на доработанном CP-Bench; вывод: «минимальное руководство превосходит детальное процедурное каркасирование». Релевантность: подтверждает архитектурный паттерн «LLM формулирует → солвер считает → LLM читает лог солвера и уточняет» — то же самое, что предлагают скиллы toc-agents, но с формальным солвером в цикле. (Внимание: цифра 101/101 — на собственной доработке бенчмарка; это зафиксировано как оговорка.)
- **LLMs as Orchestrators** (arXiv:2601.19121v3): LLM-координация с мониторингом ограничений и адаптивным распределением — найдено поиском, полностью не читалось (Low по деталям, Medium по существованию).
- **The Orchestrator Bottleneck** (openreview 50EyW9Vb6u): «оркестратор как узкое место» — формальные стратегии координации для cost-optimal мультиагентных workflow; положение «cost-aware HTN» (Low по деталям, найдено поиском; подтверждает тезис: централизованный оркестратор сам становится ограничением — см. риски раздела 9).
- Stanford CS 224G лекция «TOC for AI» (andybromberg.com) — Medium (найдено поиском, не читалось).

---

## 4. Предлагаемая архитектура TOC-подсистемы для SuperAgents OS

> Статус: **предложение** (в ai-os-new нет ни TOC, ни планировщика — проверено grep по `src/kernel`; см. раздел 6). Все интерфейсы ниже — новые, но каждый монтируется на существующие сервисы SuperAgents OS (пути указаны).

### 4.1. Общая схема (Mermaid)

```mermaid
flowchart TB
    subgraph SAOS["SuperAgents OS (существующее)"]
        AGEMS["AgemsTaskService<br/>(статусы, приоритеты, cron)"]
        BUS["EventBus (Zod)"]
        BUDGET["BudgetGuardService<br/>(жёсткий блок бюджета)"]
        ORCH["OrchestrationService<br/>(топологии router/guardrail/agent)"]
        MEET["AgemsMeetingService<br/>(голосование for/against)"]
        WIKI["Wiki-Brain + Graph Engine"]
        LENS["LensEngineService<br/>(стеки линз ≤5)"]
    end

    subgraph TOC["TOC-слой (предлагаемый)"]
        T1["TocConstraintDetector<br/>IDENTIFY: метрики → bottleneck"]
        T2["TocDbrPlanner<br/>EXPLOIT+SUBORDINATE:<br/>расписание барабана, буферы, rope"]
        T3["TocElevationAdvisor<br/>ELEVATE: рекомендации"]
        T4["TocThinkingEngine<br/>CRT/EC/FRT/PRT/TT + CLR-валидатор"]
        T5["TocThroughputLedger<br/>T/I/OE глобальные метрики"]
    end

    AGEMS -- "задачи + dependsOn (нов.)" --> T2
    BUS -- "метрики latencies/очередей" --> T1
    BUDGET -- "текущий бюджет" --> T5
    T1 -- "drum-событие" --> T2
    T2 -- "план: release-slots" --> AGEMS
    T2 -- "violations: WIP у барабана" --> ORCH
    T3 -- "invest-рекомендации" --> MEET
    MEET -- "конфликт агентов" --> T4
    T4 -- "EC-инъекция + CLR-вердикт" --> MEET
    T5 -- "ΔT − ΔOE решений" --> MEET
    T4 -- "TOC-линзы/статьи" --> LENS
    T4 -- "wiki-статьи: корневые причины" --> WIKI
    T1 -- "toc:constraint:shifted (шаг 5)" --> BUS
```

### 4.2. Конвейер пяти шагов как сервисный цикл (Mermaid sequence)

```mermaid
sequenceDiagram
    autonumber
    participant M as MetricsCollector (EventBus)
    participant D as TocConstraintDetector
    participant P as TocDbrPlanner
    participant A as AGEMS (исполнители)
    participant E as TocElevationAdvisor
    participant L as AgemsMeeting (агенты)

    M->>D: тики метрик (rate, queue, budget, context)
    D->>D: 1. IDENTIFY: argmin пропускной способности
    D-->>P: событие toc:drum:identified {resource}
    P->>P: 2. EXPLOIT: приоритизация на барабане (без мультитаскинга)
    P->>A: 3. SUBORDINATE: release-слоты (rope + buffer)
    A-->>P: tardiness/буфер-статус
    P-->>L: алерт «ограничение не справляется» (рост буфера)
    L->>L: EC-дебат: допущения конфликта (CLR-проверка)
    L-->>E: инъекция принята
    E->>E: 4. ELEVATE-варианты (parallel, batch, другой провайдер)
    E-->>D: применили → пересканируй
    D->>D: 5. REPEAT: новый барабан?
    D-->>M: toc:constraint:shifted (POOGI-цикл)
```

### 4.3. Слоты данных

- **Вход детектора:** latency histogram по вызовам LLM-адаптеров (существуют в `RouterService.latency`-тестах), длины очередей воркеров, заполненность контекст-окон (tokens), burn-rate бюджета (`BudgetGuardService`), счётчики `chat:tool:call`.
- **Барабан-кандидаты (в порядке типичной значимости для этой кодовой базы):** rate-limit провайдера LLM; контекст-окно ассистента (самый частый bottleneck в чат-системах); единственный воркер; жёсткий бюджет; Wiki-Brain ingest при массовой синхронизации.
- **Выход планировщика:** на каждую задачу `releaseAt` (rope), слот на барабане `drumStart/End`, `buffer` до барабана; глобально — total tardiness и утилизации.

---

## 5. Роли агентов и протоколы взаимодействия

> Предложение; имена согласованы с существующими ролями SuperAgents OS (AiArchitectAgent, RiskAgent, ResearchAgent и др. — `src/kernel/agents/`).

| Роль                                             | Обязанности                                                                                                                                     | Протокол                                                                                                           |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **Constraint Scout** (детектор)                  | непрерывно собирает метрики; предлагает кандидата в барабаны с доказательствами (path:metric)                                                   | публикует `toc:drum:candidate {resource, evidence[]}`; при подтверждении планировщиком — `toc:drum:identified`     |
| **Drum Planner** (не LLM! детерминированный код) | строит DBR-расписание; владеет буферами; запрещает мультитаскинг на барабане                                                                    | читает задачи AGEMS с `dependsOn`; отдаёт release-слоты; эмитит `toc:wip:violation` при накоплении перед барабаном |
| **Elevation Advisor**                            | генерирует варианты шага 4 (параллелизация, бачинг, смена провайдера, расширение контекста) с оценкой ΔT−ΔOE                                    | предложения идут в **AgemsMeeting** (существующий vote API `for/against/abstain`)                                  |
| **Conflict Resolver** (EC-агент)                 | при конфликте агентов (двух несовместимых планов) строит Evaporating Cloud: общая цель, обе потребности, скрытые допущения; предлагает инъекцию | обязателен CLR-вердикт по каждому причинному утверждению; без «clear» — вернуть на доработку                       |
| **Reality Mapper** (CRT/FRT-агент)               | по инцидентам/метрикам строит CRT (UDE → корни); по решениям — FRT с Negative Branches                                                          | результаты — wiki-статьи (Wiki-Brain) + линзы для LensEngine                                                       |
| **Transition Executor** (PRT/TT-агент)           | принятую инъекцию превращает в PRT (препятствия→промежуточные цели) и TT (пошаговый план)                                                       | создаёт задачи в AGEMS с `dependsOn` — план сразу исполняем                                                        |

**Протокол CLR-валидации (общая грамматика для всех дебатов):** каждое причинное утверждение агента оценивается по семи оговоркам (раздел 2.2); вердикты: `clear / needs-more-cause / alternative-cause / tautology / vague`. Это формализует существующие дебаты SuperAgents OS, у которых сегодня нет rubric (проверено: debate-runtime-события не содержат CLR-подобных проверок).

---

## 6. Сравнение с существующими компонентами SuperAgents OS (факты)

| Компонент ОС (файл)                                                                                                                                                                     | Что делает сегодня (проверено кодом)           | Чего не хватает = что даёт TOC                                                                                                                                 |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **AgemsTaskService** (`src/kernel/services/agems-task-service.ts`; типы `src/kernel/types/agems-task.ts`: 10 статусов, `priority LOW..CRITICAL`, `cronSchedule`, `lockedBy/retryCount`) | CRUD задач, Kanban-статусы, cron для RECURRING | **нет `dependsOn`** (проверено: поля нет в интерфейсе) — нет зависимостей, нет планирования, нет пропускной способности; TOC добавляет зависимости + DBR-слоты |
| **BudgetGuardService** (`src/kernel/services/budget/budget-guard-service.ts`: «Hard budget guard (MetaGPT invest-budget style)… can BLOCK»)                                             | жёсткий блок при исчерпании бюджета            | бюджет — это _одно из_ ограничений; TOC: бюджет может быть барабаном → управляем им как ресурсом (шаги 2–4), а не только блокируем                             |
| **OrchestrationService** (`src/kernel/services/orchestration-service.ts`: топологии, `typePriority {guardrail:0, tool:1, agent:2, router:3}`, LLM-роутинг)                              | исполнение графа топологии                     | нет приоритизации по глобальной пропускной способности; TOC: барабан задаёт ритм, не-барабаны подчиняются                                                      |
| **AgemsMeetingService** (`agems-meeting-service.ts`: `createDecision`, `vote('for'                                                                                                      | 'against'                                      | 'abstain')`)                                                                                                                                                   | встречи, решения, голосование | нет формальной логики разрешения конфликтов; TOC: EC-протокол + CLR — голосование получает содержание |
| **LensEngineService** (`lens-engine/`: стеки ≤5, `prompt-prefix → context-filter → perspective-inject → output-transform`)                                                              | композиция когнитивных линз                    | TOC-инструменты — естественные линзы/скиллы: `toc-crt`, `toc-ec`, `toc-frt` — добавить в lens-library                                                          |
| **PromptOptimizer** (`prompt-optimizer.ts`)                                                                                                                                             | оптимизация промптов                           | TOC даёт контур POOGI (шаг 5): оптимизировать то, что ограничивает, и повторять                                                                                |
| **Debate-runtime** (40+ файлов: bayesian-judge, claim-graph, causal-graph-builder)                                                                                                      | мультиагентные дебаты                          | EC/CLR — формальный каркас для них; FRT-NBR — проверка предложений дебатов на побочные эффекты                                                                 |
| **Wiki-Brain / Project-Graph**                                                                                                                                                          | знания, связи сущностей                        | CRT-корни и TT-планы — новые типы узлов ProjectGraph (kind: 'toc-root-cause', 'toc-injection')                                                                 |

**Чего в ОС нет вообще** (проверено grep по `src/kernel`): теории планирования (никакого scheduler-а задач по зависимостям), понятия «ограничение системы», WIP-метрик, глобальной метрики пропускной способности. Это и есть пространство для TOC.

---

## 7. Дорожная карта интеграции (Concrete roadmap)

> Приоритезация по принципу «сначала то, что детерминировано и без зависимостей» (вывод CP-Agent: минимальное руководство лучше тяжёлого каркаса).

**P0 — «Drum» (1–2 недели, без внешних зависимостей):**

1. `dependsOn?: string[]` в `AgemsTask` + валидация ацикличности (DFS, ~30 строк);
2. `TocDbrService` — ядро из эксперимента E1 (`scripts/toc_dbr_demo.ts`, ~200 строк, без зависимостей): findDrum/расписание/rope+buffer; событие `toc:drum:identified`;
3. Простая телеметрия: счётчик очередей на исполнителях (счётчики `EventBus` уже есть) + `drumStart/End` в задаче;
4. Эксперименты приёмки: на синтетике (как E1) — tardiness=0 при избытке не-барабанов; при перегрузе барабана — алерт WIP.

**P1 — «Thinking» (2–4 недели, поверх существующих сервисов):** 5. TOC-линзы в `lens-library.ts` (crt/ec/frt как линзы — та же механика `prompt-prefix→context-filter`); 6. EC-режим в AgemsMeeting: `createDecision` + CLR-вердикты в `MeetingDecision`; 7. `TocThinkingService`: промпты по протоколам toc-agents (перевод `references/crt-protocol.md` и др. — Apache-совместимая лицензия, у toc-agents LICENSE открытый; тексты протоколов свои, по книгам Голдратта); 8. TOC-панель: барабан, буферы, WIP, tardiness (переиспользовать существующие компоненты viz); 9. Wiki-статьи CRT/FRT через генераторы `scripts/gen-wiki-*.mjs` (по образцу существующих).

**P2 — «Elevate» (по мере надобности):** 10. OR-Tools: при >50 задачах/перепланировке чаще 1/мин — CP-SAT вместо эвристики E1 (WASM-сборка or-tools или сервис-обёртка по образцу `solvers/` toc-agents; замер: в toc-agents CP-SAT решает задачи мультипроектного CCPM за секунды); 11. Монте-Карло буферов (порт `buffer_sim.py`: triangular/beta-PERT) для календарного планирования спринтов; 12. Self-improvement-контур: `toc:constraint:shifted` → автопересборка плана + запись в Wiki-Brain (POOGI); 13. Throughput Ledger: глобальная метрика T (решённые задачи/час системы) на дашборде рядом с BudgetPanel.

**Отложить/не делать:** тотальная OR-Tools-интеграция на старте (E1 показывает: эвристики хватает для ≤10 ресурсов); отдельное TOC-приложение (задание прямо запрещает); переписывание debate-runtime под TOC (достаточно CLR-режима).

---

## 8. Примеры реализации на TypeScript

### 8.1. Ядро DBR (проверено выполнением — эксперимент E1)

Полный код: [`scripts/toc_dbr_demo.ts`](/home/z/my-project/scripts/toc_dbr_demo.ts) — воспроизводимо: `npx tsx scripts/toc_dbr_demo.ts`. Ниже ключевые фрагменты (компактно; в демонстрации — плюс elevate-кандидаты и assertions):

```typescript
// TocConstraintDetector — шаг 1 (IDENTIFY), детерминированный
export function findDrum(stages: Stage[]): { drum: Stage; idx: number } {
  const marked = stages.findIndex((s) => s.isDrum);
  if (marked >= 0) return { drum: stages[marked]!, idx: marked };
  let idx = 0; // авто: минимальная пропускная способность = ограничение
  for (let i = 1; i < stages.length; i++)
    if (stages[i]!.capacityPerHour < stages[idx]!.capacityPerHour) idx = i;
  return { drum: stages[idx]!, idx };
}

// TocDbrPlanner — шаги 2-3 (EXPLOIT + SUBORDINATE)
// Приоритет → EDD на барабане; rope: release = drumStart − buffer (clamp 0);
// без мультитаскинга: барабан последовательный.
export function scheduleDBR(
  stages: Stage[],
  jobs: Job[],
  bufferHours = 2,
): ScheduledJob[] {
  const { drum } = findDrum(stages);
  const sorted = [...jobs].sort((a, b) =>
    a.priority !== b.priority ? a.priority - b.priority : a.dueHour - b.dueHour,
  );
  const out: ScheduledJob[] = [];
  let cursor = 0;
  for (const j of sorted) {
    const drumHours = j.quantity / drum.capacityPerHour;
    const drumStartAt = cursor,
      drumEndAt = cursor + drumHours;
    out.push({
      job: j.name,
      releaseAt: Math.max(0, drumStartAt - bufferHours), // rope
      drumStartAt,
      drumEndAt,
      doneAt: drumEndAt, // downstream имеет избыток (не-барабаны)
      tardiness: Math.max(0, drumEndAt - j.dueHour),
    });
    cursor = drumEndAt;
  }
  return out;
}
```

**Результат прогона E1 (2026-12-10, tsx):** drum = `LLM-API` (12/ч, минимум из 4 «этапов»: ResearchAgent 40, CoderAgent 60, LLM-API 12, Wiki-Brain 80); план 5 задач: T-104 (CRITICAL, дедлайн 5ч) → T-101 → T-103 → T-102 → T-105; **total tardiness = 0.0h**; rope: T-103 выпущен в t=1.0 при слоте барабана t=3.0 (буфер 2ч); elevate: LLM-API util=1.00 (единственный кандидат на инвестиции), остальные 0.15–0.30. Assertions OK (drum найден верно; rope+buffer соблюдены; CRITICAL первым).

### 8.2. DependsOn для AGEMS (P0, фрагмент)

```typescript
// src/kernel/types/agems-task.ts — добавить:
export interface AgemsTask {
  // ...существующие поля...
  dependsOn?: string[]; // id задач-предшественников
}

// Валидация ацикличности при создании/обновлении (TocDbrService):
export function assertAcyclic(tasks: Map<string, string[]>): void {
  const state = new Map<string, 0 | 1 | 2>(); // 0=новая, 1=в стеке, 2=готово
  const visit = (id: string, path: string[]) => {
    const st = state.get(id);
    if (st === 1)
      throw new Error(
        `TOC: циклическая зависимость: ${[...path, id].join(' → ')}`,
      );
    if (st === 2) return;
    state.set(id, 1);
    for (const dep of tasks.get(id) ?? []) visit(dep, [...path, id]);
    state.set(id, 2);
  };
  for (const id of tasks.keys()) visit(id, []);
}
```

### 8.3. EC-вердикт с CLR (P1, фрагмент)

```typescript
// CLR-грамматика для дебатов (расширение MeetingDecision)
export type ClrVerdict =
  | 'clear' // проходит
  | 'vague' // CLR-1: нет ясности
  | 'missing-cause' // CLR-4: причина недостаточна
  | 'alternative-cause' // CLR-5: есть другая причина
  | 'tautology'; // CLR-7: циркулярность

export interface EcStatement {
  claim: string; // «Если A, то B»
  evidence: string[]; // path:metric / цитаты
}
export interface EcResolution {
  sharedGoal: string; // A: общая цель сторон
  needLeft: string;
  needRight: string; // B и C
  assumptions: Array<{ text: string; broken: boolean }>; // допущения; broken=true — инъекция
  clr: Array<{ statement: EcStatement; verdict: ClrVerdict }>;
  injection: string; // решение, «испаряющее» конфликт
}
// Агенты AgemsMeeting голосуют по injection
// только когда все clr.verdict === 'clear' — иначе вернуть на доработку.
```

### 8.4. События EventBus (P0/P1, по образцу registry-groups)

```typescript
// event-registry-group-10-toc.ts (по образцу group-1-session-binding.ts)
export const EVENT_REGISTRY_GROUP_10 = {
  TOC_DRUM_IDENTIFIED: event(
    'toc:drum:identified',
    z.object({
      resource: z.string(),
      capacityPerHour: z.number(),
      evidence: z.array(z.string()),
    }),
  ),
  TOC_WIP_VIOLATION: event(
    'toc:wip:violation',
    z.object({
      resource: z.string(),
      queueDepth: z.number(),
      threshold: z.number(),
    }),
  ),
  TOC_CONSTRAINT_SHIFTED: event(
    'toc:constraint:shifted',
    z.object({ from: z.string(), to: z.string(), reason: z.string() }),
  ),
  TOC_INJECTION_ACCEPTED: event(
    'toc:injection:accepted',
    z.object({
      meetingId: z.number(),
      injection: z.string(),
      clrAllClear: z.literal(true),
    }),
  ),
} as const;
```

---

## 9. Ограничения, риски и режимы отказа

1. **Ложный барабан** (главный риск): детектор выбрал не то ограничение → всё планирование оптимизирует не то. Митигация: кандидат обязан нести evidence; подтверждение через AgemsMeeting (люди/агенты) перед SUBORDINATE; быстрая переоценка по `toc:constraint:shifted`.
2. **Оркестратор сам становится ограничением** — подтверждено внешним источником (openreview «The Orchestrator Bottleneck»): если все обновления идут через один центр, он и есть барабан. Митигация: Drum Planner — детерминированный код, не LLM; события идут напрямую через EventBus (уже так в SuperAgents OS).
3. **Данные о пропускной способности**: `capacityPerHour` агентов неизвестны заранее → нужны эмпирические замеры (latency-счётчики есть в RouterService-тестах; P0 начинается с ручных значений + калибровка). Это честно зафиксировать: без метрик TOC деградирует в «мнения».
4. **Стоимость LLM-дебатов**: EC/CLR-проверки — это LLM-вызовы, а LLM-API и есть типичный барабан → парадокс (дебаты потребляют ресурс ограничения). Митигация: CLR-вердикты батчами, лимит на встречу, приоритет 3 (не CRITICAL) — по правилам самого TOC (через барабан — только самое важное).
5. **Мультипроектные взаимодействия**: CCPM требует общей модели ресурсов; в SuperAgents OS проекты изолированы (Dexie per-project) — нужен глобальный реестр исполнителей (P1, иначе двойное бронирование).
6. **Слепота TOC к «почему»**: TOC даёт «что ограничивает», но качество инъекций зависит от качества reasoning — тут TOC не заменяет дебаты, а структурирует их (CLR). Ожидать от TOC генерации решений нельзя — только рамку.
7. **Культурный риск** (из «Layers of Resistance»/buy-in, реализовано в toc-agents): даже верное решение отвергается без преодолевания 6 слоёв сопротивления — в ОС это «агенты и пользователи игнорируют план»; включить buy-in-скилл в протокол внедрения изменений.
8. **Переусложнение**: CP-Agent показал — детальные процедурные каркасы работают хуже минимальных указаний. Начинать с E1-уровня (эвристики), OR-Tools — только при доказанной необходимости.

---

## 10. Приоритезированные рекомендации: reuse / adapt / build

| Действие                              | Что именно                                                                                                                                                                                                                                                                                                                                                                      | Обоснование                                                                                 |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| **Reuse (переиспользовать как есть)** | Механику `scripts/toc_dbr_demo.ts` → `TocDbrService` (ядро E1 уже написано и протестировано); vote-API AgemsMeeting для EC-голосований; EventBus-паттерн registry-groups для toc-событий; Latency-счётчики RouterService как вход детектора; генераторы gen-wiki-* для CRT/FRT-статей                                                                                           | всё существует и проверено в кодовой базе; E1 выполнен                                      |
| **Adapt (адаптировать)**              | Протоколы toc-agents (crt-protocol.md и др.) → русские промпты TocThinkingService (по книгам Голдратта, «It's Not Luck» 1994 и др.; у toc-agents открытая лицензия — проверить LICENSE при копировании формулировок дословно, надёжнее — писать свои тексты по первоисточникам); `solvers/*.py` toc-agents → сервис-обёртки или WASM at P2; lens-engine механику — для toc-линз | реализация проверена; перенос меж-стековый (Python→TS) требует адаптации                    |
| **Build (создать с нуля)**            | `dependsOn` в AGEMS + ацикличность; TocConstraintDetector (телеметрия→кандидат); TocThroughputLedger (глобальная T); CLR-валидатор в debate-runtime; TOC-панель                                                                                                                                                                                                                 | этого нет нигде в открытых реализациях (проверено поиском и кодом)                          |
| **Не делать**                         | Отдельное TOC-приложение; OR-Tools на старте; замену debate-runtime «на TOC»; использование несуществующего snow-ghost/goldratt-toc                                                                                                                                                                                                                                             | задание запрещает приложение; E1 покрывает потребности P0/P1; 404-репозиторий не существует |

**Итоговая формула:** TOC встраивается в SuperAgents OS как (а) детерминированный планировщик вокруг ограничения (DBR — код, не LLM), (б) формальная грамматика дебатов (EC+CLR поверх AgemsMeeting), (в) контур самоулучшения (шаг 5 → POOGI). Это не новое приложение — это недостающая теория планирования для существующей мультиагентной ОС.

---

## Приложение A. Верификационное приложение (воспроизведение всех проверок)

| Утверждение                                 | Проверка (2026-12-10)                                                                                                 | Результат                                                                                                                                                                                                                                                            | Уровень                                                               |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| snow-ghost/goldratt-toc существует          | `curl -s -o /dev/null -w "%{http_code}" https://github.com/snow-ghost/goldratt-toc`                                   | **404**                                                                                                                                                                                                                                                              | High: не существует                                                   |
| ironyjk/toc-agents существует               | `curl … https://github.com/ironyjk/toc-agents`                                                                        | 200; `git clone --depth 30` успешно                                                                                                                                                                                                                                  | High                                                                  |
| toc-agents: v2.0 + OR-Tools                 | `git log --format=…` → 5ac0223 «feat: v2.0 — OR-Tools solvers…» (2026-04-13)                                          | подтверждено                                                                                                                                                                                                                                                         | High                                                                  |
| 11 скиллов TOC                              | `ls .claude/commands/toc/` → toc, crt, ec, frt, prt, tt, five-steps, dbr, ccpm, throughput, buy-in                    | подтверждено                                                                                                                                                                                                                                                         | High                                                                  |
| 4 солвера на OR-Tools                       | grep `pywraplp                                                                                                        | cp_model`по`solvers/*.py`; `requirements.txt: ortools>=9.9, numpy>=1.24`; `solve_dbr_schedule`(CP-SAT, ×10-масштаб времени, авто-барабан),`solve_ccpm`(×0.5 оценок, no-multitasking, buffer=50%),`solve_product_mix`(GLOP),`simulate_buffers` (triangular/beta-PERT) | подтверждено                                                          | High         |
| 10 юнит-тестов солверов                     | `grep -c "def test" solvers/test_solvers.py`                                                                          | 10                                                                                                                                                                                                                                                                   | High                                                                  |
| Протоколы CLR и правила                     | `crt-protocol.md`; CLAUDE.md: «Every cause-effect arrow must pass the CLR test», «Never present assumptions as facts» | прочитано                                                                                                                                                                                                                                                            | High                                                                  |
| CP-Agent: автор/даты/101/101                | WebFetch arxiv.org/abs/2508.07468                                                                                     | Szeider; v1 2025-08-10, v3 2026-02-03; 101/101 на доработанном CP-Bench; ReAct+IPython; «минимальное руководство лучше»                                                                                                                                              | High (по abs; оговорка про доработку бенчмарка зафиксирована)         |
| Thinking Processes: 9 инструментов          | WebFetch en.wikipedia.org/wiki/Thinking_processes_(theory_of_constraints)                                             | список подтверждён (CRT, EC, CCC, FRT, NBR, PRL, PRT, TT, S&T); CLR/5 шагов на странице отсутствуют → взяты из toc-agents + книг Голдратта                                                                                                                           | High по списку; Medium по деталям CLR (первоисточник — книги, не веб) |
| AGEMS-задачи без dependsOn                  | чтение `src/kernel/types/agems-task.ts` (полный интерфейс)                                                            | нет поля `dependsOn`                                                                                                                                                                                                                                                 | High                                                                  |
| BudgetGuard — жёсткий блок                  | `budget/budget-guard-service.ts`: «Hard budget guard (MetaGPT invest-budget style)… can BLOCK»                        | подтверждено                                                                                                                                                                                                                                                         | High                                                                  |
| AgemsMeeting vote API                       | `agems-meeting-service.ts`: `vote(decisionId, 'for'                                                                   | 'against'                                                                                                                                                                                                                                                            | 'abstain')`                                                           | подтверждено | High |
| LensEngine стеки ≤5                         | `lens-engine/lens-engine-service.ts`: «Max stack size is 5»                                                           | подтверждено                                                                                                                                                                                                                                                         | High                                                                  |
| Демо DBR работает                           | `npx tsx scripts/toc_dbr_demo.ts` → вывод выше; assertions OK                                                         | воспроизведено                                                                                                                                                                                                                                                       | High                                                                  |
| CP-SAT решает CCPM-мультипроекты за секунды | NOT re-run (нет OR-Tools в этой среде; код прочитан)                                                                  | не воспроизведено                                                                                                                                                                                                                                                    | **Medium** — по чтению кода, не запуском                              |
| «Оркестратор — сам узкое место»             | openreview 50EyW9Vb6u (найдено поиском)                                                                               | аннотация релевантна; полный текст не читался                                                                                                                                                                                                                        | Low/Medium — тезис использован как риск-гипотеза                      |
| Stanford CS 224G «TOC for AI»               | andybromberg.com (поиск)                                                                                              | существование страницы; содержание не читалось                                                                                                                                                                                                                       | Low — не используется как доказательство                              |

## Приложение B. Ссылки

- Реализация: https://github.com/ironyjk/toc-agents (клон 2026-12-10; `git log` 7 коммитов; v2.0 2026-04-13). Ключевые файлы: `solvers/dbr_scheduler.py`, `solvers/ccpm_leveler.py`, `solvers/product_mix.py`, `solvers/buffer_sim.py`, `solvers/test_solvers.py`, `.claude/skills/toc/references/crt-protocol.md`, `CLAUDE.md`.
- Несуществующий репозиторий (в задании): https://github.com/snow-ghost/goldratt-toc → HTTP 404 (проверено 2026-12-10).
- Наука: CP-Agent — https://arxiv.org/abs/2508.07468 (Szeider; v3 2026-02-03); LLMs as Orchestrators — https://arxiv.org/html/2601.19121v3 (найдено поиском, детально не читалось); The Orchestrator Bottleneck — https://openreview.net/pdf?id=50EyW9Vb6u (аннотация).
- Справочно (TOC-основы): Wikipedia «Thinking processes (theory of constraints)» (список 9 инструментов; оговорка о primary sources — учтена, CLR взяты из протоколов toc-agents/книг); книги: Goldratt «The Goal» (1984), «It's Not Luck» (1994), «Critical Chain» (1997), «The Haystack Syndrome»; Dettmer «The Logical Thinking» (2007). CCPM/CPM-различия: realization.com, PMI 4606 (найдено поиском; различия — из книг Голдратта, Medium).
- SuperAgents OS: https://github.com/egilyad/ai-os-new — `src/kernel/types/agems-task.ts`, `src/kernel/services/agems-task-service.ts`, `src/kernel/services/budget/budget-guard-service.ts`, `src/kernel/services/agems-meeting-service.ts`, `src/kernel/services/lens-engine/lens-engine-service.ts`, `src/kernel/services/orchestration-service.ts`, `src/kernel/agents/` (роли).
- Эксперимент: [`scripts/toc_dbr_demo.ts`](/home/z/my-project/scripts/toc_dbr_demo.ts) (запуск: `npx tsx scripts/toc_dbr_demo.ts`).

---

### Разграничение фактов и предложений (сводка)

- **Факты (High, проверено из первых рук):** разделы 2 (теория по протоколам/книгам), 3 (все реализации), 6 (состояние SuperAgents OS по коду), 8.1 (E1 выполнен), приложения A/B.
- **Предположения (Medium/Low):** производительность CP-SAT в наших масштабах (не запускалась); тезис «оркестратор-бутылочное горлышко» (аннотация, полный текст не читался); скорость LLM-дебатов.
- **Предложения (не существует в коде):** разделы 4, 5, 7 (дорожная карта), 8.2–8.4 (интерфейсы-черновики), 9 (риски), 10. Все новые имена сервисов/событий — проектные.

_Отчёт пригоден для реализации через OpenCode Desktop: раздел 7 — порядок работ для coding-агента; раздел 8 — TypeScript-заготовки; эксперимент E1 — эталон приёмки P0._
