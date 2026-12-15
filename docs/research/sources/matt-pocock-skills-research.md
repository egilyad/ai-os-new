# Matt Pocock Skills — Agentic Engineering System: глубокое техническое исследование

**Дата:** 2026-12-14
**Объект:** репозиторий `mattpocock/skills` (Agentic Engineering System) + применимость к SuperAgents OS и OpenCode Desktop.
**Роль исследователя:** независимая команда архитекторов AI-систем, knowledge management, агентных систем и developer tooling.
**Главный критерий:** не «ещё один набор промптов», а воспроизводимая инженерная система, в которой агенты понимают требования, сохраняют знания, планируют работу, реализуют задачи, проверяют результат и совершенствуют собственную среду разработки.

> Обозначения достоверности:
>
> - **[FACT]** — проверено первично (клон репозитория, чтение файлов, официальные docs) на 2026-12-14.
> - **[SUB]** — факт из параллельных исследовательских субагентов (проверены по GitHub-страницам, но мной напрямую не переоткрыты).
> - **[HYP]** — гипотеза, требующая проверки в исходном коде SuperAgents OS.
> - **[PROP]** — собственная рекомендация.

---

## 1. Executive Summary

**Что это за проект.** `mattpocock/skills` — коллекция из **40 Skills** (19 engineering + 8 productivity promoted, 10 in-progress, 4 misc; deprecated пуст) для AI-агентов, созданная Мэттом Пококом (Total TypeScript, AI Hero). Текущая версия плагина **1.3.2** [FACT, CHANGELOG.md]. Репозиторий существует с 2026-08, 183 коммита в глубине клонированной истории, последний коммит 2026-12-13. Философия из README [FACT]: «small, easy to adapt, and composable. They work with any model», и прямая позиция против process-owning фреймворков — «Approaches like GSD, BMAD, and Spec-Kit try to help by owning the process. But while doing so, they take away your control and make bugs in the process hard to resolve».

**Ключевой архитектурный факт.** Каждый Skill — это **папка с `SKILL.md`** (YAML frontmatter: `name`, `description`, `disable-model-invocation`) + опциональные файлы поддержки (шаблоны, форматы, скрипты, `agents/openai.yaml` для Codex-политики). Skills бывают **user-invoked** (только по команде `/skill`, `disable-model-invocation: true`) и **model-invoked** (агент вызывает сам по описанию). Между Skills существуют **явные вызовы** (`Call the Skill tool with "grilling"`), образующие направленный граф зависимостей [FACT]. Уровень совместимости: плагин для Claude Code, Codex, GitHub Copilot, Gemini CLI, и **`npx skills@latest add mattpocock/skills -a opencode`** — включая наш агент [FACT, README]. `skills-lock.json` записывает исходный коммит.

**Wayfinder** — центральный механизм управления сложностью [FACT]: планирование работы, превышающей одну сессию, через **«карту» (единый issue с меткой `wayfinder:map`)** на issue-трекере, чьи **decision tickets** (child issues с метками `wayfinder:research/prototype/grilling/task`) разрешаются по одному за сессию, с блокировками через native blocking edges, фронтиром (open + unblocked + unclaimed) и «fog of war» (Not yet specified). Это зрелая, tracker-native реализация того, что мы в SuperAgents OS делаем через Projects/AGEMS Tasks/Debates разрозненно.

**Retro — механизм самоулучшения** [FACT]: после сессии агент анализирует собственные ошибки по 7 категориям (Navigation, Automated checks, Coding standards, Global AGENTS.md, Tool economy, No-ops, Information access) и предлагает изменения в **среде** (steering files, линтеры, guardrails), а не в себе. Это редкий в индустрии паттерн «retro как постоянный механизм улучшения всей системы разработки».

**Сравнение с альтернативами [SUB].** Ландшафт: BMAD-METHOD v7.2.1 (~56.7k stars), GitHub Spec Kit v1.5.0 (~156k), OpenSpec 2.4.1 (~77.1k), Superpowers (~337.6k), GSD → open-gsd/gsd-core (~12.2k, после двух архиваций), Task Master (~28.6k), Backlog.md (~7.7k), Ruflo/claude-flow (~84.3k), Ponytail (~212.9k), Caveman (~126.7k). Главный вывод субагента: **всё движется к формату `skills/*/SKILL.md` + AGENTS.md как переносимому субстрату**; фреймворки дифференцируются сверху (артефакты, гейты, tooling). Pocock Skills занимают нишу **лёгкой, компонуемой дисциплины**: «process-owning» (BMAD/Spec Kit/GSD) забирают контроль; Pocock отдаёт его.

**Вердикт для SuperAgents OS [PROP].** Методология переносима почти целиком и **не требует переписывания архитектуры**. SuperAgents OS уже имеет все «тяжёлые» подсистемы (Assistant, Wiki-Brain, AGEMS, EventBus, Research Cockpit, Graph Architecture); не хватает **методологического слоя** — дисциплины requirements → knowledge → planning → implementation → QA → retro. Наполнение: (a) 8–12 Skills Покоока в OpenCode уже сегодня (файловая копия `skills/` в `.opencode/skills/` или установка через `npx skills add -a opencode`), (b) их адаптация под 11 conventions проекта (`AGENTS.md`, `GLOSSARY.md`→wiki, ADR в `docs/adr/`, tickets в AGEMS или `.scratch/`), (c) Wayfinder-подобный Task Graph поверх существующих AGEMS Tasks + Projects, (d) Retro-обвязка вокруг существующего Debate System. Первая волна (P0) — вообще **без кода ядра**: только `.opencode/` конфигурация и документация.

---

## 2. Исследование оригинального проекта [FACT, если не отмечено иное]

### 2.1 Структура репозитория (клон, commit dc4eb4d, 2026-12-13)

```
mattpocock/skills/
├── AGENTS.md              # правила для агентов, работающих над репозиторием
├── GLOSSARY.md            # самосправедливая терминология проекта
├── SCOPE.md               # бар приема issues (Observed failure + Fits the philosophy)
├── CHANGELOG.md           # история (текущая 1.3.2)
├── CONTRIBUTING.md
├── .agents/               # ADR репозитория (2), install-block, invocation-правила, writing-docs
├── .changeset/            # 45+ changesets — механизм релизов
├── .out-of-scope/         # 10 записей отвергнутых концепций — «база знаний отказов»
├── .claude-plugin/        # plugin.json + marketplace.json (релизит ровно promoted set)
├── docs/                  # docs-страницы: docs/engineering/*.md + docs/productivity/*.md (зеркало skills/)
├── skills/
│   ├── engineering/       # 19 promoted
│   ├── productivity/      # 8 promoted
│   ├── in-progress/       # 10 beta (chief-of-staff, loop-me, perfect-docs, software-factory, writing-*, ...)
│   ├── misc/              # 4 (git-guardrails, migrate-to-shoehorn, scaffold-exercises, setup-pre-commit)
│   └── deprecated/        # пусто (README only)
├── scripts/               # check-frontmatter.mjs, link-skills.sh, list-skills.sh, sync-plugin-version.mjs
└── package.json           # workspace для релизов changesets
```

Управление версиями: changesets → CHANGELOG; plugin.json содержит массив `skills` (Claude Code плагин «ships exactly the promoted set»); каждый Skill в promoted buckets обязан иметь: запись в README, запись в plugin.json, docs-страницу `docs/<bucket>/<skill>.md` с четырьмя секциями (What it does / When to reach for it / Common questions / It's working if) [FACT, AGENTS.md репозитория].

### 2.2 Полный каталог Skills (актуальное состояние, 2026-12-13) [FACT]

**Engineering (19):**

| #   | Skill                         | Invocation | Краткое назначение (по SKILL.md description)                                          |
| --- | ----------------------------- | ---------- | ------------------------------------------------------------------------------------- |
| 1   | ask-matt                      | user       | Роутер по user-invoked skills; main flow idea→ship + 3 on-ramps                       |
| 2   | grill-with-docs               | user       | Grilling-интервью + создание GLOSSARY.md и ADR по ходу                                |
| 3   | triage                        | user       | State machine triage-ролей для issues и внешних PR                                    |
| 4   | improve-codebase-architecture | user       | Скан на deepening opportunities → HTML-отчёт → grilling по выбранному                 |
| 5   | setup-matt-pocock-skills      | user       | One-time настройка repo: issue tracker, triage labels, domain docs                    |
| 6   | to-spec                       | user       | Текущая беседа → spec (без интервью) → issue tracker                                  |
| 7   | to-tickets                    | user       | План/spec/беседа → tracer-bullet tickets с blocking edges                             |
| 8   | implement                     | user       | Реализация по spec/tickets через /tdd на seams + /code-review                         |
| 9   | implement-spec                | user       | Весь spec на одной integration branch; task graph; параллельные implementer subagents |
| 10  | wayfinder                     | user       | Planning крупной работы: map + decision tickets + frontier + fog of war               |
| 11  | retro                         | user       | Ретроспектива сессии: предложения по среде (steering, checks, standards)              |
| 12  | prototype                     | model      | Throwaway-прототип: LOGIC-ветка или UI-ветка                                          |
| 13  | diagnosing-bugs               | model      | 6-фазная дисциплина диагностики; Phase 1 = feedback loop                              |
| 14  | research                      | model      | Background-агент: исследование по первоисточникам → MD-файл с цитатами                |
| 15  | tdd                           | model      | Red-green-refactor; вертикальные срезы; seams; anti-patterns                          |
| 16  | domain-modeling               | model      | Построение/заточка domain model: GLOSSARY.md + ADR инлайн                             |
| 17  | codebase-design               | model      | Словарь deep modules: module/interface/depth/seam/adapter/leverage/locality           |
| 18  | code-review                   | model      | Двухосевое ревью (Standards + Spec) в параллельных субагентах                         |
| 19  | pr                            | model      | Шаблон PR body: Summary (визуал) + Evidence + Merge Danger                            |
| 20  | wizard                        | model      | Bash-мастер для шагов, которые может выполнить только человек                         |

_(нумерация: 20 строк — wizard в README отнесён к model-invoked; итого promoted engineering = 20 в README, из них один `pr` с credits из humanlayer/show-me)_

**Productivity (8):** grill-me (user), grilling (model), handoff (user), teach (user), to-questionnaire (user), wait-what (user), writing-for-agents (model), + README.
**In-progress (10):** chief-of-staff, claude-handoff, loop-me, perfect-docs (7 вспом. файлов!), setup-ts-deep-modules (с dependency-cruiser), software-factory (5 вспом. файлов), writing-beats, writing-fragments, writing-shape.
**Misc (4):** git-guardrails-claude-code (со скриптом block-dangerous-git.sh), migrate-to-shoehorn, scaffold-exercises, setup-pre-commit.

Итого уникальных Skill-папок с SKILL.md: **19 + 8 + 10 + 4 = 41**, promoted = 27–28 (в README engineering «User-invoked» 11 + «Model-invoked» 9; productivity 7 в двух группах). Число «27» из видео соответствует моменту релиза; актуальный promoted набор больше, видео устарело — доверяйте репозиторию [FACT].

### 2.3 Механика вызова и зависимости [FACT]

- User-invoked: `disable-model-invocation: true` + `policy.allow_implicit_invocation: false` (Codex, `agents/openai.yaml`). Достижим только человек; их работа — оркестрация.
- Model-invoked: доступны агенту автоматически по `description`; держат переиспользуемую дисциплину.
- «A user-invoked skill may invoke model-invoked skills, but never another user-invoked one» [README Reference, FACT].
- Типовые цепочки вызовов (выдержки из SKILL.md):

```
grill-me          → grilling
grill-with-docs   → grilling + domain-modeling
implement          → tdd (на pre-agreed seams) → code-review → commit
implement-spec     → (exploration subagent) → tdd × N implementers → merger subagents → code-review
triage             → grilling + domain-modeling (если нужно flesh out)
to-spec            → (использует glossary vocabulary, уважает ADR)
tdd                → codebase-design (когда форма interface под вопросом)
improve-codebase-architecture → codebase-design → grilling + domain-modeling
retro              → writing-for-agents (style guide to steering files)
wayfinder          → grilling + domain-modeling; research tickets → research (в parallel subagents)
diagnosing-bugs    → hitl-loop.template.sh (HITL last resort)
```

- **Fresh context window**: «Every skill that dispatches a subagent says to start it with a fresh context window. Some harnesses (Codex, for one) fork the parent conversation by default, and a fork inherits the parent's context, which is what the subagent was meant to escape» [AGENTS.md репо, FACT]. Это критично и для OpenCode.
- Ответы subagents в `implement-spec` подаются через **context pointers** (на spec/tickets/research/коммиты), а не дублирование.

### 2.4 Установка и обновление [FACT, README]

| Агент                         | Способ                                                                                             | Обновление                                |
| ----------------------------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| Claude Code                   | `claude plugin install mattpocock-skills@claude-plugins-official`                                  | само                                      |
| Codex                         | `codex plugin marketplace add mattpocock/skills` + `plugin add`                                    | при старте                                |
| GitHub Copilot                | `copilot plugin marketplace add` + settings.json extraKnownMarketplaces                            | ежедневно (VS Code)                       |
| Gemini CLI                    | `gemini skills install ... --path skills/engineering` × 2                                          | вручную (re-run)                          |
| **OpenCode (и любые другие)** | **`npx skills@latest add mattpocock/skills -a opencode`** (также cursor, devin, windsurf, amp, pi) | `npx skills@latest update` + re-run `add` |
| Пин версии                    | `npx skills@1.10.1 add <url>/tree/<SHA>/skills/engineering/domain-modeling --copy`                 | `skills-lock.json` фиксирует коммит       |

Для OpenCode: «When the installer asks which skills to take, include `setup-matt-pocock-skills`» [FACT]. После установки — один раз на репозиторий запускается `/setup-matt-pocock-skills`, который конфигурирует: issue tracker (GitHub/GitLab/local `.scratch/`), triage-метки, размещение domain-документов.

### 2.5 История изменений (выборка из CHANGELOG 1.3.x) [FACT]

- 1.3.2: `ask-matt` читает SKILL.md перед рекомендацией; `code-review` ищет standards-файлы и передаёт CODING_STANDARDS.md субагенту; `diagnosing-bugs` Phase 5 diff'ит forced mutation против pristine copy; `chief-of-staff` хранит память в LLM-wiki (index.md + страница на тему, ingest/query/lint), «every claim dated, every claim about code cites the commit».
- Свежие коммиты (git log): `setup-matt-pocock-skills` не переименовывает agent-context CONTEXT.md (dc4eb4d); wayfinder: «resolved decisions under the Decisions so far heading» (8497ce4); AGENTS.md становится инструкционным файлом вместо symlink CLAUDE.md (26fa27a); `tdd`: mock drift anti-pattern (5bcbaba); `domain-modeling`: «commit an ADR with the code it explains» (acb2bcf); grilling: «done means every fact looked up» (1fffdf0); «stop asking questions while sub-agents explore» (72188b2); handoff датирует документ и предупреждает о возможной устарелости (4536c43); implement-spec делегирует всю hands-on работу, включая debugging (f72828b); wayfinder позволяет prototype skill определять prototype tickets (e007eb3).

История показывает зрелость: правки точечные, каждое изменение — реакция на реальный сбой (бар из SCOPE.md).

---

## 3. Полный анализ инженерной методологии

Формат по каждому механизму: **Как работает → Входы → Результаты → Файлы → Использует → Ограничения → Что переиспользовать независимо.** Все цитаты — из соответствующих SKILL.md [FACT].

### 3.1 grill-me / grilling (интервьюирование)

- **Как работает:** агент интервьюирует пользователя «relentlessly until you reach a shared understanding». Моделирует план как **design tree**; работает по **раундам**: frontier = «every decision whose prerequisites are already settled». Весь frontier спрашивается одним раундом; каждый вопрос сформулирован так, что «yes» принимает рекомендованный ответ (`➡️` рекомендация). «Finding facts is your job, never the user's» — факты ищут subagents с fresh context, решения остаются за человеком. Сессия завершена, когда frontier пуст: «every branch of the design tree visited, every fact looked up, nothing left silently assumed».
- **Входы:** план/идея/решение пользователя; триггерные фразы 'grill'.
- **Результаты:** общее понимание; подтверждённые ответы на каждый вопрос; (в grill-with-docs) обновлённые GLOSSARY.md и ADR.
- **Файлы:** напрямую ничего; grill-with-docs пишет GLOSSARY.md/ADR инлайн.
- **Использует:** subagent-вызовы для поиска фактов; в связке grill-with-docs → domain-modeling.
- **Ограничения:** HITL-навык — не работает AFK; «grilling agent that answers its own questions has broken this» (wayfinder).
- **Переиспользование:** паттерн «frontier вопросов по design tree + рекомендация к каждому вопросу» переносим в любой интервью-скилл; применим в Assistant SuperAgents OS для requirements elicitation без кода.

### 3.2 grill-with-docs

- **Как:** то же интервью + «creates docs (ADR's and glossary) as we go» — вся суть: «Call the Skill tool twice, for "grilling" and "domain-modeling"». Создаёт **paper trail**: GLOSSARY.md получает разрешённые термины немедленно, «Don't batch these up».
- **Входы:** рабочий план + существующий GLOSSARY/ADR.
- **Результаты:** заточенный план; термины в GLOSSARY.md; при необходимости ADR (по трём условиям: hard to reverse + surprising without context + real trade-off).
- **Файлы:** `GLOSSARY.md`, `docs/adr/NNNN-*.md`.
- **Использует:** grilling + domain-modeling.
- **Ограничения:** требует working directory (иначе /grill-me).
- **Переиспользование:** связка «интервью → мгновенная фиксация терминологии» — идеальный кандидат для Assistant в SuperAgents OS: диалог с пользователем обновляет wiki-терминологию проекта.

### 3.3 domain-modeling

- **Как:** активная дисциплина построения domain model: «challenging terms, inventing edge-case scenarios, and writing the glossary and decisions down the moment they crystallise». Конфликты с glossary ловятся сразу («Your glossary defines 'cancellation' as X, but you seem to mean Y»); сценарии-стресс-тесты; cross-reference с кодом («Your code cancels entire Orders, but you just said partial cancellation is possible»).
- **Входы:** терминология пользователя; GLOSSARY.md; код.
- **Результаты:** канонические термины; ADR для load-bearing решений; обновлённый glossary.
- **Файлы:** GLOSSARY.md (формат GLOSSARY-FORMAT.md: термин / определение / _Avoid_); ADR-FORMAT.md; при нескольких bounded contexts — GLOSSARY-MAP.md и per-context деревья.
- **Использует:** вызывается почти всеми user-invoked скиллами.
- **Ограничения:** «GLOSSARY.md should be totally devoid of implementation details»; создание файлов **ленивое** (lazily).
- **Переиспользование:** формат GLOSSARY (термин/определение/Avoid) и ленивые ADR — прямым текстом в docs/wiki SuperAgents OS; GLOSSARY-MAP для bounded contexts Kernel/Services/Panels.

### 3.4 GLOSSARY.md (артефакт)

- **Как:** единственный источник канонической терминологии; «Conversations among developers and expressions of the code are all derived from the same domain model» (Eric Evans, цитируется в README). Эффект в README: «BEFORE: "There's a problem when a lesson inside a section..." → AFTER: "There's a problem with the materialization cascade"» — сжатие языка на порядки экономит токены.
- **Входы:** термины домена.
- **Результаты:** ubiquitous language для людей и агентов; «Variables, functions and files are named consistently»; «the agent also spends fewer tokens on thinking».
- **Ограничения:** «devoid of implementation details», не spec, не scratchpad.
- **Переиспользование:** [PROP] для SuperAgents OS — это ровно та роль, которую сейчас играет `docs/entity-model.json` + wiki, но GLOSSARY-формат компактнее; завести GLOSSARY.md в корне ai-os-new и связать с Wiki-Brain.

### 3.5 ADR (артефакт внутри domain-modeling)

- **Как:** ADR предлагается «sparingly», только при выполнении трёх условий (см. 3.3). ADR-commits: «commit an ADR with the code it explains» [git acb2bcf, FACT].
- **Входы:** решение с реальными альтернативами.
- **Результаты:** `docs/adr/NNNN-*.md`, версионированные с кодом.
- **Ограничения:** ephemeral причины пропускаются.
- **Переиспользование:** [PROP] в SuperAgents OS каталога ADR не существует (DeepWiki: «Внешние библиотеки» и «Архитектурные решения (ADR)» — «некоторые каталоги ещё не созданы»); `docs/adr/` стоит завести немедленно — это чисто документационное изменение.

### 3.6 to-spec

- **Как:** «no interview, just synthesis of what you've already discussed». Синтезирует текущую беседу в spec по шаблону (Problem Statement / Solution / User Stories — «extremely extensive» / Implementation Decisions / Testing Decisions / Out of Scope / Further Notes), публикует в issue tracker с меткой `ready-for-agent`.
- **Входы:** текущая беседа; понимание кодовой базы; glossary; ADR.
- **Ключевой шаг 2:** «Sketch out the seams at which you're going to test the feature... Use the highest seam possible. The fewer seams across the codebase, the better - the ideal number is one». Сверка seams с пользователем до публикации.
- **Файлы:** spec-issue в трекере; избегает файловых путей и сниппетов («may end up being outdated very quickly») — исключение: прототипные сниппеты, кодирующие решение точнее прозы.
- **Использует:** glossary vocabulary, ADR.
- **Ограничения:** не интервьюирует (для этого есть grilling).
- **Переиспользование:** шаблон spec — готовый формат для `docs/sessions/`-спецификаций SuperAgents OS и AGEMS Tasks; критерий «минимум seams» переносим в Test Policy проекта.

### 3.7 to-tickets

- **Как:** разбивает план/spec/беседу на **tracer-bullet tickets** — вертикальные срезы, каждый режет «a narrow but COMPLETE path through every layer (schema, API, UI, tests)», каждый «sized to fit in a single fresh context window», каждый declares **blocking edges**. Широкие рефакторинги — исключение: **expand–contract** (сначала добавить новую форму рядом, мигрировать call sites батчами, удалить старую в конце).
- **Входы:** spec/план/беседа; опционально issue reference.
- **Результаты:** пронумерованные tickets; «Blocked by»-списки; для локального трекера — `.scratch/<feature>/issues/NN-slug.md` (один файл на ticket, никогда единый файл); для GitHub — native blocking links + sub-issues.
- **Файлы:** tickets в трекере/`.scratch/`.
- **Использует:** glossary; prefactoring-поиск («Make the change easy, then make the easy change»).
- **Ограничения:** не модифицирует parent issue.
- **Переиспользование:** [PROP] вертикальные tracer-bullet tickets + blocking edges — это ровно то, чего не хватает AGEMS Tasks для связи с реализацией; формат `.scratch/` совместим с локальным режимом issue tracker из `/setup-matt-pocock-skills`.

### 3.8 wayfinder (см. §4 полный разбор)

Planning-скилл: map + decision tickets + frontier + fog of war; «never resolve more than one ticket per session, with the exception of research tickets»; research tickets разрешаются parallel subagents «with a fresh context window... in parallel, capturing its findings on a throwaway `research/<name>` branch with a context pointer from the ticket. Push the branch but open no PR: it is never merged».

### 3.9 implement

- **Как:** реализует работу из spec/tickets; вызывает `/tdd` «where possible, at pre-agreed seams»; регулярный typecheck и одиночные тесты, полный suite в конце; коммит; затем `/code-review`; «Commit any fixes on top».
- **Входы:** spec/ticket reference (fetch + state its title before starting; при неоднозначности — спросить).
- **Использует:** tdd, code-review.
- **Ограничения:** не оркеструет параллелизм (для этого implement-spec).
- **Переиспользование:** связка tdd+review+commit на ticket — минимальный исполняемый цикл для OpenCode в ai-os-new.

### 3.10 implement-spec

- **Как:** весь spec на одной **integration branch**; tickets читаются как **task graph** («not a list of steps»); frontier готовых tickets обрабатывается **implementer subagents**, каждый в **своём worktree на своей ветке**, «run in the background where possible for maximum concurrency»; каждый confirm worktree основан на integration branch; merger subagents вливают результат; по завершении — один code-review; исправления — «in a single fresh implementer subagent»; PR-body переписывается, review-отчёты комментируются на PR; в конце worktrees чистятся.
- **Входы:** spec + tickets (task graph).
- **Результаты:** integration branch + PR/закрытые tickets.
- **Использует:** exploration subagent (опционально, сохраняет заметки вне репо для будущих subagents), tdd × N, code-review.
- **Ограничения:** требует дисциплины worktree-гигиены; тяжёл для слабого железа при большом фронтире.
- **Переиспользование:** [PROP] ядро Parallel Implementation Engine для SuperAgents OS — но исполнение через OpenCode Desktop, а не через браузерную ОС.

### 3.11 prototype

- **Как:** throwaway-код, отвечающий на вопрос. Ветвление по вопросу: «Does this logic / state model feel right?» → LOGIC.md; «What should this look like?» → UI.md. Две ветки дают разные артефакты («getting this wrong wastes the whole prototype»).
- **Входы:** design-вопрос.
- **Результаты:** одиночный shareable HTML (logic) или несколько радикально разных UI-вариаций, переключаемых с одного route (UI).
- **Переиспользование:** прототипная дисциплина для Debate System (гипотезы) и Research Cockpit (проверка подходов).

### 3.12 handoff

- **Как:** компактирует текущую беседу в handoff-документ для другого агента; сохраняет в temp dir ОС (не workspace!); документ **датирован**: «tell the next agent that every claim was true then but may have moved on: check any state (branches, PRs, issues) before acting on it»; секция «suggested skills»; редакция секретов; без дублирования уже захваченных артефактов — ссылки по path/URL.
- **Переиспользование:** [PROP] формат зеркала `docs/sessions/` в SuperAgents OS уже похож; handoff добавляет dated-claim семантику — стоит перенести в `/checkpoint`.

### 3.13 research

- **Как:** background-агент: «Investigate the question against primary sources... Follow every claim back to the source that owns it»; результат — единый MD-файл с цитатами источников, сохранённый по конвенции репо.
- **Переиспользование:** это ровно Research Cockpit SuperAgents OS; дисциплина «primary sources only + citations» переносима в wiki-research-панель.

### 3.14 TDD

- **Как:** red→green; «Refactoring is not part of the loop. It belongs to the review stage»; **seams**: «Test only at pre-agreed seams. Before writing any test, write down the seams under test and confirm them with the user»; vertical slices (не horizontal: «Bulk tests verify imagined behavior»); anti-patterns: implementation-coupled, tautological («Expected values must come from an independent source of truth»), mock drift («a boundary mock returns... something the real dependency never would» — свежий коммит 5bcbaba), horizontal slicing. mocking.md и tests.md — приложения.
- **Входы:** фича/баг; согласованные seams.
- **Результаты:** тесты через публичные интерфейсы; «A good test reads like a specification».
- **Переиспользование:** тест-политика для всех Agent-панелей SuperAgents OS; критерий tautological — прямо в чек-лист code-review.

### 3.15 code-review

- **Как:** двухосевое ревью diff с fixed point: **Standards** (coding standards репо + Fowler smell baseline из 12 запашков: Mysterious Name, Duplicated Code, Feature Envy, Data Clumps, Primitive Obsession, Repeated Switches, Shotgun Surgery, Divergent Change, Speculative Generality, Message Chains, Middle Man, Refused Bequest) и **Spec** (соответствие исходному issue/spec). Оси в **параллельных субагентах** «so they don't pollute each other's context»; отчёты агрегируются без reranking; «The repo overrides» — задокументированный стандарт подавляет baseline-запашок; «Skip anything tooling already enforces».
- **Входы:** fixed point (commit/branch/tag); spec source (issue refs в коммитах → path → docs/specs/.scratch → спросить).
- **Результаты:** два отчёта side-by-side + однострочный summary по осям.
- **Переиспользование:** [PROP] двухосевое ревью — готовый шаблон для Automated QA в SuperAgents OS (см. §7.G); в ai-os-new роль Standards сыграют CODING_STANDARDS-эквиваленты из AGENTS.md.

### 3.16 diagnosing-bugs

- **Как:** «Phase 1: Build a feedback loop. This is the skill. Everything else is mechanical»; 10 способов построить loop (failing test → curl → CLI → headless browser → replay → throwaway harness → fuzz → bisect → differential → HITL bash); «Be aggressive. Be creative. Refuse to give up»; редакция секретов («Build loops against env vars»); git bisect для регрессий; Phase 5 diff'ит mutation против pristine.
- **Переиспользование:** диагностическая дисциплина для дебатов (гипотеза → петля → подтверждение) и для SRE-агентов SuperAgents OS.

### 3.17 improve-codebase-architecture

- **Как:** скан на **deepening opportunities** (Ousterhout: «The best modules are deep»); «Scope before you scan: YAGNI» — вес на недавно менявшиеся зоны; deletion test («would deleting it concentrate complexity?»); HTML-отчёт (Tailwind+Mermaid CDN, before/after визуализации, badge Strong/Worth exploring/Speculative) во temp dir; затем grilling по выбранному кандидату; ADR-оффер при reject с load-bearing причиной.
- **Переиспользование:** [PROP] периодический прогон по ai-os-new (README рекомендует «once every few days»); в SuperAgents OS — кандидат в «архитектурные дебаты»: кандидаты подаются как позиции Debate System.

### 3.18 retro

- **Как:** (полный разбор в §8) предложения по **среде** после сессии, 7 категорий, «most severe first»; «An un-linted repo is a standing missed opportunity, not a neutral default»; механические нарушения → deterministic check (pre-commit hook/CI), «Default to building the check over writing the rule»; judgement calls → CODING_STANDARDS.md.
- **Переиспользование:** [PROP] двигатель самоулучшения всей нашей системы (§8).

### 3.19 triage

- **Как:** state machine: unlabeled → needs-triage → {needs-info | ready-for-agent | ready-for-human | wontfix}; категории bug/enhancement; каждый триаж-комментарий начинается дисклеймером «This was generated by AI during triage»; проверка claims (reproduce); grilling при необходимости; `.out-of-scope/`-KB для отказов; agent brief при ready-for-agent.
- **Переиспользование:** [PROP] AGEMS Tasks уже имеет статусы; triage-механика добавляет: дисклеймер AI, needs-info петлю, out-of-scope KB. Переносим в AGEMS в виде документированной state machine.

### 3.20 writing-for-agents

- **Как:** референс написания документов для агентов (skills, AGENTS.md, pointer-docs); **context pointer** — «a reference held in the agent's context that names some out-of-context material and encodes the condition for reaching it»; «the pointer's wording, not its target, decides when the agent reaches the material»; два бюджета — context load (всегда-загруженное) и cognitive load (человек как индекс); front-load, one trigger per branch, cut identity.
- **Переиспользование:** правила для нашего AGENTS.md и wiki: каждый документ, который агент должен читать, получает чёткий pointer с триггерами.

### 3.21 wizard

- **Как:** генерирует интерактивный bash-скрипт для шагов, которые «only they can perform» (provisioning, secrets, third-party dashboards, миграции); template.sh: stage-by-stage, confirm-gates, cross-platform URL opening (WSL), hidden secret entry, idempotent .env upserts, gh secret/variable writes; «never hand-edit» библиотеку выше маркера STAGES; эфемерный по умолчанию.
- **Переиспользование:** [PROP] для Windows 10 / PowerShell 5.1 — wizard придётся портировать на PowerShell или запускать через Git-Bash; шаблонная архитектура (stages + helpers) переносима.

### 3.22 teach

- **Как:** многосессионное обучение в workspace: MISSION.md (зачем учим), reference/_.html, RESOURCES.md, learning-records/_.md (0001-...), lessons/*.html, NOTES.md; «zone of proximal development» из learning-records.
- **Переиспользование:** формат learning-records — прямой аналог ADR для обучения; [PROP] использовать для онбординга новых агентов на проект (learning-records = что агент уже знает о кодовой базе).

### 3.23 to-questionnaire / wait-what

- **to-questionnaire:** превращает решение, которое пользователь не может принять один, в анкету для другого человека; «Grill the send, not the subject»; вопросы на **gap** между знаниями получателя и нуждами пользователя. — **Переиспользование:** сбор требований от внешних экспертов (debate-режим SuperAgents OS).
- **wait-what:** стоп-команда: «re-pitch it» на ASD-STE100 + ubiquitous language. — **Переиспользование:** дисциплина простого языка для Assistant-ответов.

### 3.24 in-progress навыки, заслуживающие внимания [FACT]

- **chief-of-staff**: «keeps its memory in an LLM wiki (index.md + одна страница на тему, maintained through ingest, query and lint)... every claim dated, every claim about code cites the commit» [CHANGELOG 1.3.2] — это прототип **Engineering Knowledge Graph** в миниатюре.
- **loop-me**: grilling → workflow specs через несколько сессий, stateful workspace — кандидат на «Requirements Intelligence Layer».
- **software-factory**: EXAMPLE-TASKS/GIT-HOSTS/OBSERVABILITY/RUNNERS/TICKET-TRACKERS — конфигурируемая фабрика окружения; прямой конкурент нашему набору `gen:*` скриптов.
- **perfect-docs** (7 файлов): docs как first-class артефакт — зеркало нашей wiki-генерации.
- **setup-ts-deep-modules** с dependency-cruiser: автоматический чек архитектурных границ — кандидат в CI ai-os-new.

---

## 4. Wayfinder и управление сложными проектами

### 4.1 Механика [FACT, SKILL.md wayfinder]

**«Plan, don't do»**: «each ticket resolves a decision, and the map is done when the way is clear, with nothing left to decide before someone goes and does the thing».

**Map** — единый issue с меткой `wayfinder:map`: Destination / Notes / Decisions so far (индекс: одна строка на закрытый ticket) / Not yet specified (fog) / Out of scope. «The map is an index, not a store» — решение живёт ровно в одном месте (ticket), карта только gist+link. Загружается целиком один раз за сессию; открытые tickets **не** перечисляются на карте — они находятся запросом frontier.

**Decision ticket** — child issue; тело = вопрос («the decision or investigation this ticket resolves»), размером на одну 100K-сессию; метка `wayfinder:<type>` ∈ {research, prototype, grilling, task}; «wayfinder: labels are the only labels a map and its tickets carry, never a triage label». Claim: сессия **захватывает** ticket присвоением (assignee) **до** работы — «an open, unassigned ticket is unclaimed»; параллельные сессии пропускают занятые.

**Blocking**: native dependency relationship трекера («essential: it renders the frontier visually in the tracker's own UI»); fallback — конвенция в теле, только для трекеров без native blocking. **Frontier** = open + unblocked + unclaimed.

**Fog of war**: «The map is deliberately incomplete: don't chart what you can't yet see». Тест «fog или ticket?»: «whether you can state the question precisely now, not whether you can answer it now». Разрешение ticket «graduates» туман: «clearing each graduated patch from Not yet specified so it lives only as its new ticket».

**Ticket Types**: HITL (grilling/prototype/task с человеком) vs AFK (research/task агентом). «Research (AFK): ... Resolved by a subagent that calls the Skill tool with "research"» — параллельные research-subagents: «spin up a subagent with a fresh context window... capturing its findings on a throwaway research/<name> branch with a context pointer from the ticket. Push the branch but open no PR: it is never merged». Прототип-tickets: «Links the prototype as an asset». Task-type: «the one type that does rather than decides» — разблокирует решение (сервис-аккаунт, доступ, перенос данных); ответ записывает сделанное и факты, «later tickets depend on».

**Invocation. Chart the map** (6 шагов): 1) назвать Destination (grilling + domain-modeling); 2) frontier breadth-first; если тумана нет — карта не нужна; 3) создать map; 4) создать tickets + второй проход — wire blocking edges («issues need ids before they can reference each other»; placeholder `#<n>` опасен — автолink на чужой issue); 5) research-subagents параллельно; 6) стоп: «charting is one session's work; it hand-resolves nothing». **Work through the map**: загрузить map low-res → выбрать/заявить ticket → resolve по типу → записать resolution-comment + close + context pointer в Decisions so far → добавить новые tickets/graduate fog/править invalidated; «expect other sessions to be editing the tracker concurrently».

**Refer by name**: «In everything the human reads, refer to it by that name, never by a bare id» — стена `#42` нечитаема; id/URL ездят внутри имени.

### 4.2 Сравнение с другими системами планирования [SUB]

| Система                | Планирование                                                     | Зависимости                                                                                                                                 | Неопределённость                                           | Контекст между сессиями                     | Параллелизм                            |
| ---------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------- | -------------------------------------- |
| **Wayfinder (Pocock)** | map + decision tickets на трекере                                | native blocking edges; frontier                                                                                                             | fog of war; Not yet specified                              | map как long-lived issue; research branches | research-параллельно; ≤1 ticket/сессия |
| **BMAD v7**            | docs/plan/*.md (5 фазовых планов)                                | fractal ticket tree                                                                                                                         | clarify-фаза                                               | `_bmad/` артефакты                          | worktree/polyrepo aware                |
| **Spec Kit**           | constitution → specify → plan → tasks                            | «[P] can run in parallel» в tasks-template; Phase 2 Blocking Prerequisites; «generate dependency graph showing user story completion order» | assessment extension (intake/research/define/shape/decide) | per-feature dirs `.specify/`                | «run in parallel» помечены в tasks     |
| **GSD**                | .planning/: ROADMAP/STATE; фазы Discuss→Plan→Execute→Verify→Ship | wave-based: «Plans with no dependencies → Wave 1 (parallel)»                                                                                | fresh-context executors против context rot                 | STATE.md «memory across sessions»           | волны параллельных executors           |
| **OpenSpec**           | changes/<slug>: proposal/specs/design/tasks                      | — (лёгкий)                                                                                                                                  | explore-команда                                            | archive живых спек                          | Stores (v2.4) для параллельных агентов |
| **Superpowers**        | writing-plans → executing-plans                                  | —                                                                                                                                           | brainstorming skill                                        | plans как файлы                             | dispatching-parallel-agents            |

Вердикт: Wayfinder — **самая tracker-native** реализация; его уникальные черты: (1) решения-vs-исполнение как явная дихотомия («produce decisions, not deliverables»), (2) fog-of-war как первоклассный артефакт, (3) «one session — one ticket», (4) research-ветки, которые никогда не мерджатся. GSD сильнее в контекст-инжиниринге (fresh 200K executors); Spec Kit сильнее в шаблонах.

---

## 5. Параллельная разработка

### 5.1 Git Worktree [FACT git-docs + SUB]

«Worktrees: sharing everything except per-worktree files such as HEAD, index» — полный чекаут на каждый worktree при общем .git. `--no-checkout` + sparse-checkout уменьшают след. Kill factor: git-ignored зависимости (node_modules): «node_modules in there would mean a full copy per worktree» [Claude Code docs]. Средства: `worktree.symlinkDirectories`, install-команда в CLAUDE.md; Pane: «Each Pane gets a block of ten ports» для изоляции портов; ccpm: «agents sharing a worktree share one database unless each writer gets its own (separate guide covers this with Neon branching)».

### 5.2 Subagent Orchestration [FACT + SUB]

OpenCode [opencode.ai/docs/agents]: custom agents — Markdown в `~/.config/opencode/agents/<name>.md` (global) или `.opencode/agents/` (project) или `agents`-entries в `opencode.jsonc`; frontmatter: `mode: subagent` («Runs only in a child session through the subagent tool») / `primary` / `all`; built-ins: `build` (primary), `plan` (primary, no edits), `general` (subagent), `explore` (subagent). «Subagents run with fresh context in their own child sessions», «always run in the background: the parent receives a report when the child goes idle». Слово «parallel» в доках OpenCode не используется — **фоновая конкурентность**, не заявленный параллелизм [SUB, п.9 negativa]. Claude Code: «By default, at least 20 subagents can run at once in a session» (`CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS`), «up to three layers below the main conversation».

### 5.3 Parallel Implementation / Integration Branch / Conflicts [SUB]

Реализации: claude-squad (tmux+worktrees TUI, AGPL), ccpm (8.5k★, worktree на epic + file-scope изоляция внутри), claude_code_agent_farm (925★, **без** worktree — lock-based координация в общей папке, 20–50 агентов), vibe-tree, agentbox, Pane (730★, ports blocks), icode-workbench, moai-adk («lanes», write-scope check перед каждой записью; «the session that wrote a change never reviews it»), pr-cockpit (read-only review worktrees; «Git operations serialized»), Forge (auto rebase + fast-forward, gh pr create), swarmstorm (peer-to-peer lock negotiation). Mainstream-паттерн: **изоляция (worktree/branch + write-scope) → human-gated merge**; автоматический rebase — только Forge (44★).

### 5.4 Task Dependency Scheduling [SUB]

GSD: «REQ-EXEC-01: analyze plan dependencies and group into execution waves; REQ-EXEC-02: spawn independent plans in parallel within each wave; REQ-EXEC-03: fresh context window (200K) per executor; File conflicts force sequential execution within same wave». ccpm: `depends_on, parallel, conflicts_with` в task-файлах. multi-agent-shogun: `blockedBy` + Karo auto-unblock. pi-dynamic-workflows: «fan out up to 16 concurrent», journaled resume «replay completed agents after interruption». Spec Kit tasks-template: «[P]: Can run in parallel (different files, no dependencies)».

### 5.5 Test Isolation [SUB]

Pane: блок портов на worktree + `.env`-копия; ccpm: DB-per-writer (Neon branching); swarmstorm: «QA agents kept apart from the builders»; localhost-only серверы; Claude Code: `.worktreeinclude` (копии, не линки) для малых файлов.

### 5.6 Ограничения слабого железа [SUB + PROP]

Проверенные цифры: «Each agent uses ~500MB RAM. Allocate 500MB RAM per agent. Start small (5-10 agents)»; «Use SSDs for better file I/O». Выводы для 8–16 ГБ: 2–4 CLI-сессии максимум; 8–16 при 16 ГБ; предпочитать subagent fan-out внутри одного процесса; N worktree = N чекаутов на диске. На Windows 10: избегать tmux-стеков (claude-squad, agent-farm, shogun) без WSL2; нативно: Claude Code, OpenCode, Ruflo, Spec Kit, Pane, moai-adk, vibe-tree, pr-cockpit.

---

## 6. Альтернативные системы: сравнение

Полные данные — из субагента [SUB]; все звёздности/даты — снапшот 2026-12-14.

### 6.1 Сводная таблица

| Проект                         | Stars                  | Активность | Лицензия             | Концепция                                                                                                         | Ключевые артефакты                                                                                                | Совместимость                                                        | Пересечение с Pocock                                                     |
| ------------------------------ | ---------------------- | ---------- | -------------------- | ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| **BMAD-METHOD v7.2.1**         | ~56.7k                 | 2026-12-07 | MIT (trademark)      | Agile-метод, масштабируемый от bmad-build до fractal ticket tree; EARS/ASD-STE100 спецификации                    | docs/plan/*.md, `_bmad/custom/`, rules.toml                                                                       | Claude Code, Codex, Cursor, Copilot, Qwen, Antigravity (+skills CLI) | Процесс-владелец; Pocock — анти-тезис                                    |
| **GitHub Spec Kit v1.5.0**     | ~156k                  | 2026-12-09 | MIT                  | SDD-тулкит: constitution/specify/plan/tasks/implement/**converge** («repeat until convergence reports Converged») | templates/*-template.md, `.specify/bugs                                                                           | assessments/` + decision.md (go/needs-clarification/kill)            | 44 интеграции (вкл. **OpenCode**, zcode)                                 | Шаблоны ≈ to-spec; converge уникален |
| **OpenSpec 2.4.1**             | ~77.1k                 | 2026-12-14 | MIT                  | Лёгкий spec-слой: propose→apply→archive; brownfield                                                               | openspec/changes/<slug>/{proposal,specs,design,tasks}.md; config.yaml; **Stores** (beta) для параллельных агентов | 30+ tools; Codex, «Codex 5.5 и Opus 4.7»                             | to-spec/to-tickets ≈≈; нет review/retro                                  |
| **Superpowers** (obra)         | ~337.6k                | 2026-12-12 | MIT                  | Skills+methodology; SessionStart-hook инжектит using-superpowers в каждую сессию                                  | 15 skills (brainstorming, TDD, systematic-debugging, using-git-worktrees, subagent-driven-development...)         | 16 harnesses (вкл. OpenCode)                                         | **Ближайший философский двойник**; перекрытие: tdd/code-review/implement |
| **GSD → open-gsd/gsd-core**    | 12.2k (архив 64k+7.7k) | 2026-12-14 | MIT                  | «Git. Ship. Done»: Discuss→Plan→Execute→Verify→Ship против context rot                                            | .planning/: PROJECT/REQUIREMENTS/ROADMAP/**STATE.md** («memory across sessions»); wave-parallel                   | Claude Code, **OpenCode**, Codex, Cursor, Kilo                       | Фазовая петля ≈ main flow Pocock; STATE.md ≈ handoff                     |
| **Task Master** (eyaltoledano) | ~28.6k                 | active     | MIT + Commons Clause | PRD → dependency graph задач; MCP; 36 tools (core 7)                                                              | .taskmaster/docs/prd.txt                                                                                          | Cursor/Windsurf/VS Code/Claude Code                                  | DAG-планирование ≈ to-tickets; нет методологии                           |
| **Backlog.md** (MrLesk)        | ~7.7k                  | 2026-12-14 | MIT                  | Markdown-канбан; «review the spec, review the plan, review the code»; «one task = one context window = one PR»    | backlog/*.md + frontmatter; backlog.config.yml; AGENTS.md-managed workflow block                                  | любые CLI-агенты                                                     | Трекер ≈ wayfinder map; три review-чекпойнта                             |
| **Ruflo (claude-flow)**        | ~84.3k                 | 2026-12-14 | MIT                  | «Agent meta-harness»: swarm (queen, Raft/Byzantine/Gossip), AgentDB HNSW, federation mTLS                         | ruflo-knowledge-graph; agentdb.rvf                                                                                | Claude Code, Codex, Grok, Antigravity, **PowerShell native**         | Оркестрация-максимум; методология-минимум                                |
| **Ponytail**                   | ~212.9k                | 2026-10    | MIT                  | Один SKILL.md: «The best code is the code you never wrote»; fresh reviewer каждый раунд; никогда не мерджит сам   | skills/ponytail/SKILL.md                                                                                          | командные CLI (вкл. OpenCode) + instruction-only                     | Комплемент: анти-переинжиниринг к дисциплине Pocock                      |
| **Caveman v5.1.0**             | ~126.7k                | 2026-11    | Apache-2.0           | Token-экономика: Say less/Read less (trim-2)/Blocks/Waste/Browse                                                  | ~/.caveman/caveman.yaml; 8 blocks; AGENTS.md-правила                                                              | 30+ (вкл. OpenCode)                                                  | Ортогонален: инфраструктура токенов                                      |
| **Agent OS v3**                | 5.7k                   | 2026-10-07 | MIT                  | v3 ушёл от lifecycle: inject-standards/plan-product/shape-spec                                                    | standards profiles, index.yml, config.yml                                                                         | «alongside Claude Code, Cursor, Antigravity»                         | Standards-инъекция ≈ наш gen:skill-from-docs                             |

### 6.2 Дубликаты и комплементы [PROP]

- **Дублируют друг друга:** BMAD ↔ Spec Kit ↔ GSD ↔ OpenSpec (spec-фазы); Superpowers ↔ Pocock (tdd/code-review/implement/планирование); Task Master ↔ to-tickets (DAG). В экосистеме SuperAgents OS эти пересечения закрывает **один** выбранный набор, не три.
- **Комплементы (стоит сочетать):** Ponytail (минимализм кода) + Caveman (токен-экономика) поверх любого из них; Backlog.md как трекер для wayfinder-карт; moai-adk/Pane для worktree-параллелизма на Windows.
- **Формат-победитель:** «всё сходится к `skills/*/SKILL.md` + AGENTS.md как переносимому субстрату... фреймворки дифференцируются сверху» [SUB]. Выбор Pocock Skills в SuperAgents OS — это выбор **формата**, а не фреймворка.

---

## 7. Применение к SuperAgents OS: 8 компонентов (A–H)

Контекст [FACT]: Kernel → Services → Panels; 326 контрактов, 810 сервисов, 569 event-entries, 830 панелей; EventBus-first; Dexie/IndexedDB; Orama BM25 + Transformers.js (Wiki-Brain); `docs/wiki` 366 материалов / 13 секций; `docs/sessions/`; gen:*-скрипты; AGEMS Tasks (aios-tasks MCP, 8 инструментов — [HYP: в AGENTS.md не найдено, проверить]); DeepWiki-страницы Assistant-internals/Wiki-Brain/AGEMS были за security checkpoint [HYP].

Правило: **не переписывать существующую архитектуру**; каждый компонент = тонкий слой поверх существующих Services/Panels.

### A. Requirements Intelligence Layer (grilling/gLOSSARY/ADR)

- **Аналоги:** Assistant Chat + grilling-подобные промпты отсутствуют; wiki-entity-model [FACT]; Debates.
- **Недостаёт:** дисциплины интервью (frontier-раунды), формата GLOSSARY, ленивых ADR, `/to-questionnaire` для внешних экспертов.
- **Переиспользование:** переносимы как markdown-скиллы в OpenCode (установка через `npx skills add -a opencode`); в SuperAgents OS — как новый режим Assistant (HITL-дебаты).
- **Точки интеграции:** Assistant Panel; wiki-генерация (GLOSSARY.md в docs/, `gen:wiki-*` подхватит); ADR → `docs/adr/` + gen:docs-graph.
- **Services/Panels:** Assistant Service, Chat Panel, Wiki panels; Kernel не трогаем.
- **Риск дублирования:** с Debate System — снизить: grilling = HITL-режим дебатов, не отдельная панель.
- **Изменения [PROP]:** (1) скопировать grilling/grill-me/grill-with-docs/domain-modeling в `.opencode/skills/`; (2) GLOSSARY.md в корне ai-os-new; (3) `docs/adr/` + линия в gen:docs-graph; (4) опционально: режим «Requirements Interview» в Assistant.

### B. Engineering Knowledge Graph (GLOSSARY + ADR + CBM)

- **Аналоги:** `docs/graph.json` [FACT] (nodes: articles/panels/code/tests; edges: related/source/test/documents); Codebase Memory MCP (38K узлов, 175K рёбер) [FACT]; `gen:wiki-connections`; chief-of-staff LLM-wiki [FACT CHANGELOG] как образец.
- **Недостаёт:** связки «решение → код → коммит» (у chief-of-staff: «every claim about code cites the commit it was true at»); ADR-узлов в графе.
- **Переиспользование:** GLOSSARY.md связывается с Wiki-Brain (Orama BM25) как новый источник; ADR — новый тип узлов `docs/graph.json` через существующий gen:docs-graph (добавить тип — изменение скрипта, не ядра).
- **Точки:** Wiki-Brain indexing; gen:docs-graph; gen:wiki-connections; CBM MCP (уже в OpenCode).
- **Риски:** дублирование с Knowledge Graph панелью — новые узлы только через существующий генератор, не отдельный стор.
- **Изменения [PROP]:** расширить `gen:docs-graph` типом `adr` + рёбрами `decides`; в `gen:wiki-manifest` добавить GLOSSARY.md; опционально chief-of-staff-стиль LLM-wiki в SuperAgents OS (index.md + страница/тема + ingest/query/lint через Memory Subsystem).

### C. Specification Engine (to-spec + шаблон)

- **Аналоги:** `docs/sessions/`-шаблоны [FACT]; wiki-checks (`gen:wiki-checks`).
- **Недостаёт:** стандартизированного spec-формата (Problem/Solution/User Stories/Implementation Decisions/Testing Decisions/Out of Scope); критерия seams.
- **Переиспользование:** шаблон to-spec — в `docs/sessions/specs/` или AGEMS; «fewest seams» правило — в Test Policy.
- **Точки:** AGEMS Tasks (spec как атрибут задачи); wiki (spec-статьи); CI `gen:wiki-checks`.
- **Риски:** дублирование docs/wiki — спека публикуется как issue/AGEMS-запись, wiki-версия только для завершённых фич.
- **Изменения [PROP]:** скопировать to-spec/to-tickets в `.opencode/skills/`; spec-шаблон в `docs/sessions/specs/TEMPLATE.md`; `ready-for-agent` метка мапится на статус AGEMS.

### D. Task Graph / Wayfinder (планирование)

- **Аналоги:** AGEMS Tasks (статусы, исполнители, автоматизация) [HYP по REST/MCP-деталим]; Projects; `docs/sessions/` как журнал.
- **Недостаёт:** blocking edges между задачами; frontier-вычисления; fog-of-war; «одна сессия — один ticket»; research-ветки.
- **Переиспользование:** wayfinder поверх AGEMS: map = специальный Projects-объект или issue с меткой; tickets = AGEMS Tasks с `depends_on` (ccpm-паттерн [SUB]); `.scratch/`-режим для локальных проектов.
- **Точки:** AGEMS Tasks (добавить blocking edges как поле); Projects (map как артефакт); EventBus (`task.claimed`, `task.blocked_by.resolved`).
- **Риски:** AGEMS уже имеет статусы — не заменять их wayfinder-ролями, а добавить блокировки.
- **Изменения [PROP]:** (1) wayfinder-скилл в `.opencode/skills/`; (2) [HYP] расширение схемы AGEMS Tasks полем `blocked_by[]` (один контракт + миграция Dexie — вот где впервые нужен код ядра); (3) `docs/agents/issue-tracker.md`-эквивалент в ai-os-new.

### E. Agent Execution Orchestrator (implement + implement-spec)

- **Аналоги:** OpenCode уже есть в проекте [FACT]: /context, /checkpoint, /sessions, /wiki; CBM; Playwright MCP; «продолжать»-конвенция.
- **Недостаёт:** implement-дисциплины (tdd на seams + code-review в конце); integration-branch паттерна.
- **Переиспользование:** implement/implement-spec/tdd/code-review/pr — копируются в `.opencode/skills/` как есть; `scripts/opencode/` уже содержит аналоги (session-index, context-build, checkpoint).
- **Точки:** OpenCode Desktop (основной исполнитель); AGEMS (статусы задач); EventBus (события завершения).
- **Риски:** слабое железо — implement-spec параллелит worktrees; на 8–16 ГБ ограничить фронт 2–3 (см. §5.6).
- **Изменения [PROP]:** скиллы в `.opencode/`; AGENTS.md-строка про fresh-context subagents (уже есть в mp-skills AGENTS.md — перенести).

### F. Parallel Implementation Engine (worktrees + subagents)

- **Аналоги:** в SuperAgents OS нет; OpenCode имеет subagents [FACT].
- **Недостаёт:** worktree-координации; write-scope; port-block; DB-per-writer.
- **Переиспользование:** НЕ переносить в браузер: параллелизм — прерогатива OpenCode Desktop; SuperAgents OS только отображает (панель Graph/Workflows на React Flow).
- **Точки:** OpenCode plugin (subagents); опционально Pane/moai-adk на Windows [SUB].
- **Риски:** дисковое N-кратное размножение; лимит 2–3 на слабом железе.
- **Изменения [PROP]:** не строить свой engine; в ai-os-new добавить `.opencode/agents/implementer.md` (subagent) + `.opencode/agents/merger.md`; использовать существующие React Flow панели для визуализации планов.

### G. Automated Quality Assurance (code-review + TDD + checks)

- **Аналоги:** `gen:wiki-checks` (объективные проверки) [FACT]; Vitest; L0–L4 /check [FACT ТЗ]; «Wiki docs in sync» CI-гейт [FACT].
- **Недостаёт:** двухосевого ревью кода (Standards/Spec); Fowler-baseline; converge-петли (Spec Kit).
- **Переиспользование:** code-review-скилл копируется; Fowler-запашки — в чек-лист; converge — как repeat-петля в OpenCode-командах.
- **Точки:** CI (добавить ревью-этап); Debate System (Standards-ось и Spec-ось как два участника дебатов); Wiki-Brain (ретроспективный поиск стандартов).
- **Риски:** дублирование gen:wiki-checks — ревью работает по коду, checks — по docs; разделить формулировки.
- **Изменения [PROP]:** code-review-скилл; двухосевая схема в CI-скрипт `scripts/opencode/`; опционально Debate-режим «Code Review» (Standards-агент vs Spec-агент).

### H. Self-Improvement / Retro Engine

- **Аналоги:** Debates (33 стратегии) [FACT]; Memory Subsystem; wiki-history [FACT]; нет retro-дисциплины.
- **Недостаёт:** категорий retro; «environment, not model»; deterministic-checks-first политики.
- **Переиспользование:** retro-скилл копируется; его категории — чек-лист; `.out-of-scope/`-KB (10 файлов) — образец для ai-os-new (в т.ч. для ответов «не делаем новый скилл»).
- **Точки:** Debate System (retro как дебаты пост-мортема); Memory (паттерны повторяющихся ошибок); EventBus (`retro.completed` → события генерации новых guardrails).
- **Риски:** retro без enforcement вырождается в советы; каждой находке — владелец-скрипт (pre-commit/CI).
- **Изменения [PROP]:** retro-скилл; `.out-of-scope/` в ai-os-new; таблица «finding → deterministic check» в CONTRIBUTING-эквиваленте.

### 7.1 SuperAgents OS Integration Matrix

| Компонент                    | Существующий аналог                   | Переиспользуем                          | Код ядра нужен?               | Services/Panels            | Риск дублирования               | Сложность            |
| ---------------------------- | ------------------------------------- | --------------------------------------- | ----------------------------- | -------------------------- | ------------------------------- | -------------------- |
| A. Requirements Intelligence | Assistant Chat, wiki                  | скиллы как md + режим дебатов           | нет (P0) / опц. режим (P2)    | Assistant, Chat, Wiki      | с Debates (низкий)              | низкая               |
| B. Engineering KG            | graph.json, CBM, gen:wiki-connections | GLOSSARY/ADR как источники              | нет (скрипты gen:*)           | Wiki-Brain, Graph, CBM MCP | с Knowledge Graph (средний)     | средняя              |
| C. Spec Engine               | docs/sessions, gen:wiki-checks        | to-spec/to-tickets шаблоны              | нет                           | AGEMS, wiki, CI            | с docs/wiki (низкий)            | низкая               |
| D. Task Graph                | AGEMS Tasks, Projects                 | wayfinder поверх AGEMS                  | **да, поле blocked_by** [HYP] | AGEMS, Projects, EventBus  | с AGEMS-статусами (средний)     | средняя              |
| E. Agent Execution           | OpenCode + scripts/opencode           | implement/…/pr скиллы                   | нет                           | OpenCode Desktop           | нет (вне ядра)                  | низкая               |
| F. Parallel Impl Engine      | нет (осознанно)                       | НЕ строить в ОС; OpenCode + [SUB]-tools | нет (вне ОС)                  | Graph/Workflows (визуал)   | высокий при переносе в ОС       | высокая (не строить) |
| G. Automated QA              | gen:wiki-checks, Vitest, L0–L4        | code-review + Fowler-baseline           | нет (CI-скрипты)              | CI, Debates, Wiki-Brain    | с gen:wiki-checks (низкий)      | низкая               |
| H. Retro Engine              | Debates, Memory, wiki-history         | retro-скилл + .out-of-scope             | нет                           | Debates, Memory, EventBus  | с post-mortem дебатами (низкий) | низкая               |

---

## 8. Самоулучшающаяся система разработки

### 8.1 Механизм retro-скилла [FACT]

1. Выполнил задачу → сессия завершилась.
2. Пользователь вызывает `/retro` (default: текущая сессия).
3. Агент читает первичные источники сессии (логи), ищет кандидатов по 7 категориям: **Navigation** (указатели на файлы), **Automated checks** (линтинг/типизация/тесты; «Read the repo's own check command first... A repo with no guardrail is itself a finding»), **Coding standards** (механическое → deterministic check «full stop»; judgement calls → CODING_STANDARDS.md), **Global AGENTS.md** (слишком большой?), **Tool economy** (дорогие вызовы), **No-ops** (инструкции, не меняющие поведение), **Information access** (teeing dev-серверов, readonly-доступ к сервисам).
4. Кандидаты подаются пользователю **most severe first**; решение за человеком.
5. Implementation vs Review: «the review agent should be responsible for imposing coding standards, not the implementation agent» (контекстное давление разное).

### 8.2 Петля самоулучшения (7 шагов ТЗ) → проекция на нашу экосистему [PROP]

| Шаг ТЗ                              | Реализация в экосистеме                                                                                                                                | Инструменты               |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------- |
| 1. Выполняет задачу                 | OpenCode /implement (tdd + seams)                                                                                                                      | implement, tdd            |
| 2. Получает результаты тестирования | CI: Vitest + gen:wiki-checks; L0–L4 /check                                                                                                             | существующие gen:*        |
| 3. Независимое ревью                | code-review: два параллельных субагента (Standards/Spec); в SuperAgents OS — Debate-режим с двумя ролями                                               | code-review, Debates      |
| 4. Анализирует ошибки               | /retro по логам сессии                                                                                                                                 | retro                     |
| 5. Повторяющиеся проблемы           | Memory Subsystem: паттерны; retro-категории как теги                                                                                                   | Memory, wiki-history      |
| 6. Предлагает изменения             | retro-кандидаты → deterministic check (pre-commit/CI) **или** CODING_STANDARDS/AGENTS.md-строка; «Default to building the check over writing the rule» | retro, writing-for-agents |
| 7. Проверяет эффективность          | следующий прогон: guardrail срабатывает; retro повторно проверяет no-op                                                                                | CI, EventBus              |

### 8.3 Retro как постоянный механизм [PROP]

Чтобы retro не был разовым: (1) триггер в EventBus: `session.completed` → предложение /retro; (2) таблица «finding → check» в CONTRIBUTING-эквиваленте; (3) `.out-of-scope/`-KB: каждая отвергнутая идея — MD-файл с причиной (как в mp-skills: 10 файлов); (4) квартальный «retro of retros» — Debates-сессия, где система анализирует, какие guardrails реально сработали (аналог chief-of-staff lint: «every claim dated»).

---

## 9. Практическое применение с OpenCode Desktop

Условия [FACT ТЗ]: Windows 10, OpenCode Desktop 1.19.4, Node.js 24, PowerShell 5.1, слабое железо.

### 9.1 Какие Skills устанавливать первыми [PROP]

Волна 1 (P0, чистая установка): `grilling`, `grill-me`, `grill-with-docs`, `domain-modeling`, `tdd`, `code-review`, `implement`, `to-spec`, `to-tickets`, `handoff`, `research`, `setup-matt-pocock-skills` (обязателен при установке: «include setup-matt-pocock-skills» [FACT]).
Волна 2 (P1): `wayfinder`, `implement-spec`, `retro`, `pr`, `prototype`, `diagnosing-bugs`, `triage`, `wizard`.
Волна 3 (P2, по мере надобности): `improve-codebase-architecture`, `codebase-design`, `teach`, `to-questionnaire`, `wait-what`, `writing-for-agents`.

### 9.2 Какие требуют адаптации [PROP]

| Skill                         | Адаптация под Windows 10 / ai-os-new                                                       |
| ----------------------------- | ------------------------------------------------------------------------------------------ |
| wizard                        | bash-шаблон → Git-Bash или PowerShell-порт; `open_url` уже cross-platform (WSL) [FACT]     |
| improve-codebase-architecture | HTML-отчёт: `start <path>` на Win — уже в скилле [FACT]; Tailwind/Mermaid CDN требуют сеть |
| wayfinder                     | нужен issue tracker: GitHub (gh) или local `.scratch/`; для ai-os-new — AGEMS/локальный    |
| implement-spec                | worktree × N на слабом железе — ограничить фронт 2–3                                       |
| triage                        | нужен gh-CLI + labels; для ai-os-new маппинг на AGEMS-статусы                              |
| pr                            | GH-специфика — адаптировать под их PR-флоу                                                 |
| research                      | background-агент: на слабом железе — 1–2 параллельно                                       |

### 9.3 Организация проектной документации [PROP]

```
ai-os-new/
├── AGENTS.md                    # + «## Agent skills» блок из setup-скилла
├── GLOSSARY.md                  # NEW: терминология (формат GLOSSARY-FORMAT.md)
├── docs/
│   ├── adr/                     # NEW: ленивые ADR (NNNN-slug.md)
│   ├── wiki/                    # существующие 366 материалов
│   ├── sessions/                # существующие checkpoints
│   │   └── specs/               # NEW: to-spec артефакты (TEMPLATE.md)
│   ├── agents/                  # NEW: issue-tracker.md, triage-labels.md, domain.md
│   └── inventory.json / graph.json / manifest.json  # gen:* добавит новые типы
├── .opencode/
│   ├── skills/                  # 27–28 promoted skills (npx skills add -a opencode)
│   ├── agents/                  # NEW: implementer.md, merger.md, explorer.md (subagent-фронт)
│   └── commands/                # NEW: /vault, /context-расширения (из прошлого исследования)
├── .scratch/<feature>/issues/   # локальный issue tracker (to-tickets, wayfinder)
└── .out-of-scope/               # NEW: KB отвергнутых концепций (retro-скилл)
```

### 9.4 GitHub Issues или локальные задачи [PROP]

- Слабое железо + один разработчик → **локальный режим** `.scratch/` (поддерживается нативно [FACT to-tickets/setup]); `gh` не обязателен.
- Если репо на GitHub и есть CI — GitHub Issues + `gh` (setup-скилл автоматически предложит по `git remote`).
- AGEMS Tasks [HYP]: маппинг «ticket = AGEMS-задача с blocked_by»; при отсутствии — не блокировать внедрение, локальный режим совместим.

### 9.5 Git Worktree на слабом железе [PROP]

- `git worktree add ../aios-task-<N> -b task/<slug>` на ticket; после merge — `git worktree remove`.
- Максимум 2–3 одновременных (500MB/агент [SUB]); SSD обязателен.
- `node_modules`: `worktree.symlinkDirectories`-эквивалент — pnpm store или install-команда в AGENTS.md.
- Против портовых конфликтов: блок портов по Pane-паттерну [SUB] — env `TASK_PORT_BASE=$((4000+N*10))`.

### 9.6 Безопасный запуск субагентов [PROP]

- OpenCode subagents: `.opencode/agents/*.md` с `mode: subagent` [FACT]; fresh context по умолчанию — «subagents run with fresh context in their own child sessions».
- Из AGENTS.md mp-skills [FACT]: «Some harnesses (Codex, for one) fork the parent conversation by default» — в OpenCode проверить `agents`-entries в opencode.jsonc; fresh context — в описании субагента.
- Ревью-агент ≠ имплементационный: «the review agent should be responsible for imposing coding standards» [FACT retro].
- Лимиты: 1–2 research-фона; implement-spec на слабом железе — последовательный фронт.

### 9.7 Что НЕ параллелить на слабом железе [PROP]

- Полный test-suite параллельно с implementer (Vitest жрёт CPU): полный suite — один раз в конце implement.
- Два implementer в одном worktree (write-scope конфликт).
- gen:wiki-* регенерацию параллельно с коммитом (CI «Wiki docs in sync» упадёт): регенерация — pre-commit.
- Playwright MCP и research-фоны одновременно (память).
- Более 2 worktrees на 8 ГБ RAM.

---

## 10. Roadmap внедрения и приоритеты

### 10.1 Фазы

| Фаза                | Содержимое                                                                                                                                                                                         | Код ядра                   | Сложность     | Готовность когда                                            |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | ------------- | ----------------------------------------------------------- |
| **P0 (неделя 1)**   | Установка Skills в OpenCode (`npx skills add -a opencode`, включить setup); `/setup-matt-pocock-skills` (tracker: local/GitHub); GLOSSARY.md + docs/adr/; копия grilling/tdd/code-review/implement | нет                        | низкая        | скиллы вызываются, /grill-me работает в ai-os-new           |
| **P1 (недели 2–3)** | to-spec/to-tickets в процесс; specs в docs/sessions/specs/; `ready-for-agent`→AGEMS [HYP]; pr-скилл; первый /retro после реальной сессии                                                           | нет                        | низкая        | первый spec→tickets→implement→review→PR цикл завершён       |
| **P2 (недели 4–6)** | wayfinder на первом крупном куске; research-ветки; implement-spec с фронтом 2–3; retro-категории в CONTRIBUTING-эквивалент; .out-of-scope/                                                         | нет (только .opencode/)    | средняя       | wayfinder-карта доведена до «way clear»                     |
| **P3 (месяц 2)**    | Integration с SuperAgents OS: Debate-режимы (Requirements Interview, Code Review двух-осевой, retro post-mortem); Wiki-Brain + GLOSSARY/ADR источники; gen:docs-graph тип adr                      | скрипты gen:*              | средняя       | дебаты запускаются из скиллов; graph.json содержит adr-узлы |
| **P4 (месяц 3)**    | AGEMS blocked_by [HYP-проверка схемы]; EventBus-события task.claimed/blocked; панель Workflows визуализирует фронт                                                                                 | да (1 контракт + миграция) | высокая [HYP] | wayfinder-фронт виден в AGEMS без дублирования              |
| **P5 (месяц 4+)**   | chief-of-staff-стиль LLM-wiki в Memory; «retro of retros» квартальный; converge-петли в CI                                                                                                         | опционально                | средняя       | повторяющиеся ошибки падают; guardrails срабатывают в CI    |

### 10.2 Приоритеты P0/P1/P2

- **P0 (критично, неделя):** скиллы в OpenCode; GLOSSARY.md; docs/adr/; local tracker; первый grilling→implement→code-review цикл на реальной задаче ai-os-new.
- **P1 (важно, месяц):** to-spec/to-tickets стандартизация; pr-формат; retro после каждой сессии; .out-of-scope/; merge-danger в PR.
- **P2 (желательно, квартал):** wayfinder для крупного куска; implement-spec (последовательный режим); Debate-интеграция; Wiki-Brain+GLOSSARY; gen:docs-graph adr.

### 10.3 Mermaid Dependency Graph (Skills)

```mermaid
flowchart LR
    subgraph user["User-invoked (оркестрация)"]
        GM[grill-me] --> G
        GWD[grill-with-docs] --> G
        GWD --> DM
        TS[to-spec] --> TT
        TT --> IM[implement] & IMS[implement-spec]
        IM --> TDD --> CR
        IM --> CR
        IMS --> TDD2[tdd × N implementers] --> CR2[code-review]
        WF[wayfinder] --> G
        WF --> DM
        WF --> RS
        TR[triage] --> G
        TR --> DM
        RT[retro] --> WFA[writing-for-agents]
        ICA[improve-codebase-architecture] --> CBD[codebase-design]
        ICA --> G
    end
    subgraph model["Model-invoked (дисциплина)"]
        G[grilling]
        DM[domain-modeling]
        TDD
        CR
        CBD
        RS[research]
        PR[pr]
        DB[diagnosing-bugs]
        PT[prototype]
        WZ[wizard]
    end
    CR --> PR
    IM --> PR
    TS -.->|glossary+ADR| DM
    TDD -.->|shape of interface| CBD
    RT -.->|style guide| WFA
    WF -.->|research tickets| RS
```

### 10.4 Архитектурная диаграмма методологии (Engineering Intelligence Layer)

```mermaid
flowchart TB
    subgraph L1["1. Requirements Intelligence"]
        GR[grilling / grill-with-docs]
        DM[domain-modeling]
        GR --> DM
    end
    subgraph L2["2. Knowledge (Engineering KG)"]
        GL[GLOSSARY.md]
        ADR[docs/adr/]
        DM --> GL & ADR
    end
    subgraph L3["3. Specification"]
        TS[to-spec]
        TT[to-tickets]
    end
    subgraph L4["4. Planning (Wayfinder)"]
        WF[wayfinder map + decision tickets]
        RS[research branches]
        WF --> RS
    end
    subgraph L5["5. Implementation"]
        IM[implement / implement-spec]
        TDD[tdd @ seams]
        WT[worktrees + subagents]
        IM --> TDD --> WT
    end
    subgraph L6["6. Quality Assurance"]
        CR[code-review: Standards+Spec]
        CI[Vitest + gen:wiki-checks + L0–L4 /check]
        CR --> CI
    end
    subgraph L7["7. Self-Improvement"]
        RT[retro]
        OS[.out-of-scope KB]
        RT --> OS
    end
    L1 --> L2 --> L3 --> L4 --> L5 --> L6 --> L7
    L7 -.->|"guardrails, steering, standards"| L1 & L2 & L5
    subgraph Hosts["Исполнители"]
        OC[OpenCode Desktop: skills, subagents, worktrees]
        SA[SuperAgents OS: Debates, Wiki-Brain, AGEMS, EventBus]
    end
    L4 & L5 & L6 -.-> OC
    L1 & L2 & L7 -.-> SA
```

---

## 11. GitHub Project Catalog [SUB]

| Проект                                   | URL                                                 | Stars   | Назначение для нас                                                |
| ---------------------------------------- | --------------------------------------------------- | ------- | ----------------------------------------------------------------- |
| mattpocock/skills                        | github.com/mattpocock/skills                        | ~346.8k | Базовый набор 27–28 promoted skills                               |
| obra/superpowers                         | github.com/obra/superpowers                         | ~337.6k | Альтернативный набор (15 skills, 16 harnesses); SessionStart-hook |
| github/spec-kit                          | github.com/github/spec-kit                          | ~156k   | SDD-шаблоны + converge; 44 интеграции                             |
| DietrichGebert/ponytail                  | github.com/DietrichGebert/ponytail                  | ~212.9k | Анти-переинжиниринг (один SKILL.md)                               |
| JuliusBrussee/caveman                    | github.com/JuliusBrussee/caveman                    | ~126.7k | Token-экономика (trim-2, blocks)                                  |
| ruvnet/ruflo (claude-flow)               | github.com/ruvnet/ruflo                             | ~84.3k  | Swarm-оркестрация; PowerShell-native                              |
| Fission-AI/OpenSpec                      | github.com/Fission-AI/OpenSpec                      | ~77.1k  | Лёгкий spec-слой; Stores для параллельных агентов                 |
| bmad-code-org/BMAD-METHOD                | github.com/bmad-code-org/BMAD-METHOD                | ~56.7k  | Процесс-владелец (сравнение)                                      |
| eyaltoledano/claude-task-master          | github.com/eyaltoledano/claude-task-master          | ~28.6k  | PRD→DAG; MCP                                                      |
| smtg-ai/claude-squad                     | github.com/smtg-ai/claude-squad                     | 9.0k    | tmux+worktrees TUI (не для Win10 без WSL)                         |
| automazeio/ccpm                          | github.com/automazeio/ccpm                          | 8.5k    | Epic-worktree + file-scope; depends_on/parallel/conflicts_with    |
| MrLesk/Backlog.md                        | github.com/MrLesk/Backlog.md                        | ~7.7k   | Markdown-канбан; три review-чекпойнта                             |
| open-gsd/gsd-core                        | github.com/open-gsd/gsd-core                        | 12.2k   | Wave-параллелизм; STATE.md                                        |
| Dicklesworthstone/claude_code_agent_farm | github.com/Dicklesworthstone/claude_code_agent_farm | 925     | Lock-based координация без worktrees; RAM-цифры                   |
| modu-ai/moai-adk                         | github.com/modu-ai/moai-adk                         | 1.3k    | Lanes + write-scope; Win-натив                                    |
| greenfield-inc/Pane                      | github.com/greenfield-inc/Pane                      | 730     | Port blocks per pane; Win .exe                                    |
| tarunms7/forge-orchestrator              | github.com/tarunms7/forge-orchestrator              | 44      | Auto rebase+fast-forward                                          |
| QuintinShaw/pi-dynamic-workflows         | github.com/QuintinShaw/pi-dynamic-workflows         | 620     | JS-workflow: agent()/parallel(); 16 concurrent                    |
| Pimzino/spec-workflow-mcp                | github.com/Pimzino/spec-workflow-mcp                | 4.3k    | SDD через MCP + web-дашборд                                       |
| buildermethods/agent-os                  | github.com/buildermethods/agent-os                  | 5.7k    | Standards-injection (v3)                                          |

---

## 12. Риски, ограничения и нерешённые вопросы

1. **[HYP] AGEMS blocked_by**: схема AGEMS Tasks не проверена (DeepWiki за checkpoint); до P4 — локальный режим `.scratch/`.
2. **[HYP] REST/MCP aios-tasks**: в AGENTS.md ai-os-new не найдено; ТЗ утверждает 8 инструментов — проверить `opencode.jsonc`.
3. **Звёздности [SUB]** — снапшоты 2026-12-14; API-лимиты GitHub; claude-flow→ruflo redirect механика не подтверждена.
4. **Слабое железо**: implement-spec с фронтом >3 нестабилен (500MB/агент [SUB]); worktree = N чекаутов на диске.
5. **Windows 10 + PowerShell 5.1**: tmux-стеки (claude-squad, agent-farm, shogun) — только через WSL2; wizard — bash (Git-Bash) или PowerShell-порт; Gemini CLI требует Win11 24H2+ (не наш случай).
6. **Дублирование Debates/Assistant**: grilling и code-review реализуются как режимы существующих панелей, не новые панели; иначе получим 830→900 панелей и энтропию.
7. **Retro без enforcement**: «Default to building the check over writing the rule» [FACT] — каждая находка обязана стать deterministic check, иначе retro вырождается в советы.
8. **Wiki-генерация**: любое изменение `.md`/`.json` в docs/ требует `npm run gen:wiki-*` [FACT]; GLOSSARY.md и ADR должны попасть в gen-конвейер, иначе CI «Wiki docs in sync» падает.
9. **Нерешённое**: открыт вопрос, где живёт wayfinder-карта для ai-os-new — AGEMS [HYP], Projects-объект, или local `.scratch/`; решение в P2 по факту проверки AGEMS-схемы.
10. **Нерешённое**: перенос `pr`-скилла (GH-специфика) на их PR-флоу; merge-danger (one/two-way door) обязателен.
11. **Числа 27 vs 40**: видео ТЗ упоминает «27 Skills» — это срез на момент релиза; в репозитории 41 папка SKILL.md, promoted 27–28 [FACT]; при установке через `npx skills add` берите актуальный набор, а не видео.
12. **Граница исследования**: DeepWiki-страницы Assistant-internals/Wiki-Brain-internals/A2A-MCP не прочитаны (security checkpoint) [FACT §1.4 прошлого исследования]; выводы §7.D/H по AGEMS — [HYP] до проверки в src/.

---

## 13. Верификационный appendix

Проверки, выполненные первично (клон + raw + docs), 2026-12-14:

| #   | Проверка                                                                                                               | Метод                                                                                                                                                                                                                                              | Результат                                                                                                                      |
| --- | ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Существование и структура mattpocock/skills                                                                            | git clone --depth 100; find; git log 183 коммита                                                                                                                                                                                                   | [FACT] 41 SKILL.md, 27–28 promoted, v1.3.2, последний коммит dc4eb4d 2026-12-13                                                |
| 2   | Полный состав buckets                                                                                                  | ls skills/{engineering,productivity,in-progress,misc,deprecated}                                                                                                                                                                                   | [FACT] 19+8+10+4+0; deprecated пуст                                                                                            |
| 3   | AGENTS.md / GLOSSARY.md / SCOPE.md                                                                                     | cat                                                                                                                                                                                                                                                | [FACT] правила buckets, invocation, em-dash-запрет, fresh-context правило                                                      |
| 4   | Все promoted SKILL.md прочитаны                                                                                        | cat (wayfinder, grilling, tdd, code-review, implement*, to-*, triage, retro, research, prototype, handoff, wizard, domain-modeling, codebase-design, pr, ask-matt, setup, diagnosing-bugs, writing-for-agents, teach, to-questionnaire, wait-what) | [FACT] цитаты в §3                                                                                                             |
| 5   | Способ установки в OpenCode                                                                                            | README + skills.sh                                                                                                                                                                                                                                 | [FACT] `npx skills@latest add mattpocock/skills -a opencode`; `skills-lock.json`                                               |
| 6   | История (CHANGELOG 1.3.x + git log)                                                                                    | head -60 CHANGELOG; git log --oneline                                                                                                                                                                                                              | [FACT] свежие правки: wayfinder Decisions heading, tdd mock drift, ADR-with-code, AGENTS.md-not-symlink                        |
| 7   | SuperAgents OS conventions                                                                                             | raw: AGENTS.md, package.json (gen:*), docs/manifest.json, docs/wiki/README.md                                                                                                                                                                      | [FACT] 366 wiki, 13 секций, 22 gen-скрипта; [не найдено] aios-tasks REST/MCP — вынесено в §12                                  |
| 8   | OpenCode subagents                                                                                                     | opencode.ai/docs/agents (субагент)                                                                                                                                                                                                                 | [FACT] mode: subagent; built-ins build/plan/general/explore; «background» формулировка; [SUB] слово «parallel» не используется |
| 9   | Альтернативы (BMAD, Spec Kit, OpenSpec, Superpowers, GSD, Task Master, Backlog.md, Ruflo, Ponytail, Caveman, Agent OS) | субагент по GitHub-страницам                                                                                                                                                                                                                       | [SUB] сводные таблицы §6.1/§11; негативные находки §12.3                                                                       |
| 10  | Parallel-dev tooling (claude-squad, ccpm, farm, Pane, moai, forge, swarmstorm, pr-cockpit...)                          | субагент                                                                                                                                                                                                                                           | [SUB] §5; Windows 10 таблица; слабое железо                                                                                    |

Отдельно отмечено: **источники [SUB] не переоткрыты мной напрямую** (субагент проверял по GitHub-страницам); при цитировании в wiki/ADR это оговаривать.

---

## 14. Источники

**Первинные (прочитаны напрямую):**

- mattpocock/skills: клон commit dc4eb4d (2026-12-13); README, AGENTS.md, GLOSSARY.md, SCOPE.md, CHANGELOG.md; все 41 SKILL.md; .claude-plugin/plugin.json; scripts/*.sh; CHANGELOG 1.3.2 — github.com/mattpocock/skills
- OpenCode: opencode.ai/docs/agents (subagents), docs/commands, docs/mcp-servers, docs/plugins, docs/build/plugins/server — [FACT §3]
- SuperAgents OS: raw.githubusercontent.com/egilyad/ai-os-new/main/{README.md, AGENTS.md, package.json, docs/manifest.json, docs/wiki/README.md} — github.com/egilyad/ai-os-new
- git-worktree docs: git-scm.com/docs/git-worktree — [SUB §5.1]
- Claude Code docs (subagents, worktrees): code.claude.com/docs/en/{subagents, best-practices, setup} — [SUB §5.2]

**Субагентские (проверены по GitHub, мной не переоткрыты):**

- BMAD, Spec Kit, OpenSpec, Superpowers, GSD-линейка, Task Master, Backlog.md, Ruflo, Ponytail, Caveman, Agent OS, ccpm, claude-squad, farm, Pane, moai-adk, forge, swarmstorm, pr-cockpit, pi-dynamic-workflows, spec-workflow-mcp — все URL в §6.1/§11.

**Файл:** [matt-pocock-skills-research.md](/home/z/my-project/download/matt-pocock-skills-research.md)
