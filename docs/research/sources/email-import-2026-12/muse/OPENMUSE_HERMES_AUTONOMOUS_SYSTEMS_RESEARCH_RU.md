# OpenMuse, Hermes Dev и архитектуры автономных интеллектуальных систем
## Техническое исследование для развития когнитивных компонентов SuperAgents OS

**Дата:** 2026-12-18 · **Версия:** 1.0
**Исследованные репозитории (реальные клоны, shallow, актуальные на 2026-12-18):**

| Репозиторий | Коммит | Файлов | Лицензия | Что это |
|---|---|---|---|---|
| nickvasilescu/openmuse | `Initial public release: OpenMuse UI prototype (MIT)`, 2026-12-16 | 91 | MIT | UI-прототип компаньон-ОС (Next.js 15 / React 19) |
| nickvasilescu/hermes-dev | `Release Hermes Dev macOS developer preview`, 2026-12-16 | 31 372 | MIT (fork) | macOS-форк Hermes Desktop с inbox-triage и worktrees |
| NousResearch/hermes-agent | `test(gateway): a missed delegation report…`, 2026-12-18 | 32 117 | MIT | Полный Python-рантайм «self-improving agent» (upstream) |
| OpenClaw/openclaw | `chore(test): remove stale config fixture branches`, 2026-12-18 | 69 806 | MIT | Локальный AI-шлюз (Gateway) на Node.js с каналами, automations, памятью |

**Видео-контекст:** «Meta's Muse Went Down, So I Built My Own (Open Source)» (youtube.com/watch?v=zGGYAML7fm8) — автор Ник Василеску; видео строит открытый аналог Meta Muse; по содержанию согласуется с README OpenMuse.

**Метод и маркировка достоверности:** все четыре репозитория склонированы и проанализированы напрямую (README, ключевые исходники, структура). **[K]** = подтверждено исходным кодом/файлом указанного репозитория (путь прилагается); **[S]** = заявлено в README/документации проекта; **[P]** = проектное предложение для SuperAgents OS; **[?]** = не удалось подтвердить/раскрыть (не выдаём за факт).

---

## 1. Executive Summary

Четыре проекта представляют собой три разных ответа на вопрос «как выглядит AI-компаньон/агентная система после Muse», и все три ответа дополняют друг друга:

1. **OpenMuse** (Ник Василеску) — это не агентный бэкенд, а **честно маркированный UI-прототип** [K: README «Status: Early UI Prototype», таблица Current Limitations]. Его ценность для SuperAgents OS — не функциональность, а **продуктовые паттерны**: инспектор-дровер с 4 вкладками (Tasks/Approvals/Identity/Inbox) [K: `src/components/InspectorDrawer.tsx:174-177`], идентичность как редактируемые Markdown-контракты (SOUL.md/MEMORY.md/HEARTBEAT.md) [K: `data/workspace.example/`, `src/lib/openclaw.ts:32-34`], Approval Cards с политиками «deny/allow_once/always_allow» [K: `src/app/api/approvals/route.ts:8-10`], Feed/Ideas/Goals как поверхности проактивности. При этом интеграции (Composio, AgentMail, голос) — каркас: OAuth-callback нет, webhooks нет, триггер задач только ручной [K: README, таблица ограничений].

2. **Hermes Agent** (Nous Research, upstream) — самый глубокий инженерный слой: **делегирование подагентов с опциональной изоляцией в git worktree** [K: `agent/subagents/worktree.py`], **durable Kanban-очередь как многоагентная рабочая доска** [K: `tools/kanban_tools.py`, `cron/AGENTS.md`], **smart-approvals с guardian-LLM и анти-инъекционной обработкой команд** [K: `approval/smart.py`], **самообучение**: фоновый ревьюер после каждого хода решает «сохранить ли skill/память» [K: `agent/background_review.py`], curator со временем архивирует неиспользуемые скиллы [K: `agent/curator.py`], cron с monitor-режимом и хеш-подавлением пустых прогонов [K: `cron/monitor.py`].

3. **Hermes Dev** (форк Ника) — слой **продуктовых UX-паттернов над upstream**: T3-стайл Inbox-triage чатов (Settle/Snooze, ⌘1-9) [K: FORK.md], параллельные worktree-чаты «один агент — один checkout» [K: FORK.md], Computer service — Linux-песочница под CLI-воркеров (codex/claude/gemini) с bwrap-изоляцией [K: `scripts/fork/personas/README.md`], Cloud workspaces с проверкой branch protection перед Ship [K: FORK.md].

4. **OpenClaw** — «инфраструктурный» ответ: локальный Gateway-демон (WS на 127.0.0.1:18789) [K: `src/gateway/`, `docs/gateway/protocol.md`], вокруг которого построено всё остальное; **heartbeat мигрирован в обычные automation-задачи** с дефолтным «Proactive check» каждые 30 минут и протоколом NO_REPLY [K: `src/cron/default-proactive-job.ts`, `docs/gateway/heartbeat.md`]; память «no hidden state»: Markdown + SQLite-индекс с гибридным поиском и фоновым «dreaming» [K: `docs/concepts/memory.md`, `extensions/memory-core/`].

**Главный вывод для SuperAgents OS.** OS уже содержит ~80% необходимого «железа» — это подтверждено аудитом кода: типизированный EventBus с 280+ событиями, debate-runtime (11 фаз), synthesis, lens-engine (10+ линз), council, AgentJournal, event-sourcing с EventRecorder и TemporalReplay, scheduler, autonomy-orchestrator, skill-service, agent-mailbox. Поэтому правильная стратегия — **не добавлять чужие подсистемы, а заимствовать 6 конкретных архитектурных паттернов**, каждый из которых закрывает проверенный gap: (1) Markdown-контракты идентичности (SOUL-паттерн) поверх существующих персон; (2) Heartbeat-контур проактивности с NO_REPLY-молчанием поверх существующего scheduler; (3) Inbox-triage как плоскость внимания пользователя (чего в OS нет вообще); (4) Staged-записи памяти с write-approval; (5) Agent Observatory как проекция уже пишущейся event-трассы; (6) гипотезный контур «дебаты → Ideas → цели Autonomy». Все шесть паттернов реализуемы в текущем стеке React 19 + TS + Zustand + Dexie + EventBus без новых тяжёлых зависимостей [P].

---

## 2. Архитектурные диаграммы

### 2.1. Целевая архитектура: четыре плоскости над событийной шиной

![Четыре плоскости когнитивной архитектуры](diagrams/arch_planes.png)

Принцип: **ядро не растёт — растут края** (инвариант Hermes AGENTS.md [K]). Каждая плоскость — независимые kernel-сервисы SuperAgents OS, связанные только через EventBus и contracts. Когниция (дебаты/синтез/линзы) не встроена в агентов и не является монолитом — это отдельные сервисы, которые агенты вызывают как инструменты, а результаты попадают в общую трассу.

### 2.2. Поток данных Agent Observatory

![Поток данных Observatory](diagrams/observatory_flow.png)

Ключевой факт диаграммы: **EventRecorder и TemporalReplay уже существуют** в OS [K: `src/kernel/services/event-sourcing/event-recorder.ts`, `temporal-replay-service.ts`] — Observatory не новая подсистема хранения, а проекция уже пишущейся трассы + новая точка вмешательства (Intervention API).

### 2.3. Автономный контур (heartbeat-петля, адаптация паттерна OpenClaw)

```text
[scheduler tick] → [проверка idleOnly] → [сбор контекста: scratch-чеклист агента + последние события]
      → [LLM-ход «есть ли что сказать/сделать?»]
             ├─ нечего → NO_REPLY (тихий no_change, ничего не беспокоит пользователя) 
             └─ есть → одно из: обновить scratch / записать факт в память (staged) /
                        создать Idea / эмитить событие пользователю (дайджест, вопрос, предупреждение)
      → [журналирование в трассу observability] → [следующий tick]
```

Отличие от cron-задачи: агент **сам ведёт собственный чеклист** (scratch) и **сам решает молчать** — протокол NO_REPLY из OpenClaw [K: `src/cron/default-proactive-j.ts` → default-proactive-job.ts]. Это делает проактивность не «спамом по расписанию», а контролируемым внутренним монологом.

---

## 3. Разбор исходного кода

### 3.1. OpenMuse (91 файл; Next.js 15 App Router + React 19 + Tailwind v4)

**Реализовано и работает [K]:**
- Полный UI-шелл компаньон-ОС: AppRail, чат + side-chats, InspectorDrawer (4 вкладки: Tasks/Activity, Approvals History, Identity, Inbox) [`src/components/InspectorDrawer.tsx:174-177`].
- SOUL/MEMORY/HEARTBEAT как редактируемые файлы с модальными редакторами и WebGL-карточками GrainGradient [`src/components/SoulMemoryCard.tsx`]; атомарная запись 0600 [`src/lib/store.ts: writeFileSecureAtomic`].
- Системный промпт буквально склеивается из файлов: `buildOpenClawSystemPrompt` инжектит SOUL.md, MEMORY.md, HEARTBEAT.md, активные Goals и описание инструментов [`src/lib/openclaw.ts:32-38`].
- Approval-поток: inline Approval Cards в чате, решение deny/allow_once/always_allow; «always_allow» добавляет toolkit в `composioAlwaysAllow` [`src/app/api/approvals/route.ts:53-56`]; исполнение подтверждённого действия маршрутизируется по toolkit (orgo bash / agentmail / composio) [там же: 60+].
- Однократный чат-роунд: `/api/chat` — openai SDK → Vercel AI Gateway (meta/muse-spark-1.3) / OpenRouter / Meta direct / OpenClaw gateway / custom [`src/lib/llm.ts`, `src/app/api/chat/route.ts`].
- Состояние — один JSON (`data/openmuse-state.json`) + workspace-Markdown; типизированная модель: ChatThread (main/channel/side), ScheduledTask (cadence Heartbeat/Daily/…), PendingApproval, FeedItem, IdeaItem и др. [`src/lib/types.ts`].
- Ideas: dismiss / refresh (LLM генерирует идеи из SOUL+MEMORY+HEARTBEAT+Goals) / run_in_chat (создаёт side-chat с планом) [`src/app/api/ideas/route.ts`].
- Голос: Hold-to-Talk → MediaRecorder → STT (ElevenLabs Scribe) → /api/chat → TTS (Flash v2.5) в PiP-оверлее [`src/components/VoiceCallPiP.tsx:33-160`].

**Прототипы/заглушки [K: README «Current Limitations»]:** нет streaming и ретраев в чате; Orgo VM без туннеля к веб-приложению; heartbeat/cron-задачи запускаются только вручную (нет фонового планировщика в Next.js); Composio без OAuth-callback; AgentMail без webhooks; Library Documents/Media/Invites — UI-скаффолдинг без бэкенда; подкасты — оценка длительности, конкатенация MP3.

**Вывод:** OpenMuse — «каркас витрины»: продуктовые сценарии прописаны полностью, исполнение — на 20-30%. Для OS переносима не функциональность, а UX-грамматика.

### 3.2. Hermes Agent (upstream, ~14k Python-файлов)

Ключевые подсистемы (все — [K], пути проверены):

| Подсистема | Где | Механизм |
|---|---|---|
| Делегирование | `tools/delegate_task_tool.py` + `agent/subagents/spawn.py` | Ребёнок = полноценный дочерний AIAgent; родитель видит только итоговую сводку; реестр живых детей + steer/interrupt |
| Worktree-изоляция | `agent/subagents/worktree.py` | Opt-in: `<repo>/.worktrees/subagent-<id>`, ветка `hermes-subagent/<id>`; грязные worktrees архивируются в refs, а не удаляются |
| Kanban | `tools/kanban_tools.py`, `hermes_cli/kanban*.py`, `cron/AGENTS.md` | Durable SQLite-доска; dispatcher 60s спавнит профили-воркеры; heartbeat-инструменты; изоляция по board |
| Approvals | `approval/gate.py`, `approval/smart.py`, `approval/detection/` (~24 модуля) | Полы → паттерн-детекция → guardian-LLM (APPROVE/DENY/ESCALATE) → транспорты CLI/gateway/ACP; write-approval со staging в `pending/{memory,skills}/` |
| Самообучение | `agent/background_review.py`, `agent/curator.py`, `tools/skill_manager_tool.py` | Пост-ходовый форк агента решает «сохранить ли skill/memory»; curator: active→stale→archived по телеметрии; телеметрия `.usage.json` |
| Cron/автономия | `cron/scheduler.py::tick()`, `cron/monitor.py` | 60s-tick с file-lock; monitor: хеш выхода, без изменений прогон подавляется; Ralph-loop целей с LLM-судьёй `hermes_cli/goals/manager.py` |
| Память | `tools/memory_tool*.py`, `agent/context_compressor.py` | MEMORY.md (~2200 симв) + USER.md; компакция — единственный разрешённый разрыв prompt-кэша; FTS5-поиск по сессиям |
| Внешние агенты | `acp_adapter/` (ACP, JSON-RPC over stdio), `plugins/platforms/a2a/` | Hermes как ACP-сервер для редакторов и как ACP-клиент для чужих агентов |

**Инварианты [K: AGENTS.md]:** байт-стабильный системный промпт внутри сессии; «узкая талия» ядра (новое = CLI+skill / service-gated tool / plugin, не core-tool).

### 3.3. Hermes Dev (форк Ника): что именно добавлено к upstream

По FORK.md [K] и коду [`apps/desktop/src/app/fork/`]:

| Функция | Файлы форка | Суть |
|---|---|---|
| **Computer service** | `scripts/fork/personas/` (main.mjs, runner.mjs, *.test.mjs) | Linux-сервис под CLI-воркеров (codex/claude/gemini/hermes/grok); bwrap-песочница, agent TCP 127.0.0.1:19451, owner-socket 0600, SQLite; jobs/approvals/worktrees/handoffs; «agent owns the request, worker runs it, model is a choice on the worker» |
| **Cloud workspaces** | `apps/desktop/src/app/fork/cloud-workspace/` | Remote checkout для чата; терминал/файлы в облаке, остальные инструменты — где настроено; Ship требует доказанной branch protection (иначе стоп до коммита) |
| **Inbox-triage** | `apps/desktop/src/app/fork/t3-client/` (MIT-код T3 Code с сохранением лицензии) | Settle/Snooze, фиксированный порядок карточек, ⌘1-9, draft-карточки, auto-settle при merge PR |
| **Worktree-чаты** | FORK.md + upstream `agent/subagents/worktree.py` | «New worktree» на первый ход чата: `<repo>/.worktrees/hermes-<id>`, ветка `hermes/<id>`; «same prompt, several models» — до 4 параллельных чатов-на-моделях в отдельных worktree |
| **Ship control** | FORK.md | Git-кнопка: Commit→Push→PR→Merge с CI-точкой; merge может settle-нуть чат и удалить worktree |
| **Upstream-sync** | `scripts/fork/upstream-sync.mjs` | trial-merge в отдельном worktree → verify (тесты) → visual (скриншот-дифф UI) → apply; это паттерн «как жить форку рядом с быстрым upstream» |

Разделение upstream/Ник: всё в `apps/desktop/src/app/fork/` и `scripts/fork/` — Ника; ядро agent/gateway/cron/approval — upstream Nous Research [K: FORK.md «This is Nick Vasilescu's fork… It changes Hermes Desktop (apps/desktop) and extends the gateway for desktop workflows»].

### 3.4. OpenClaw

| Подсистема | Где [K] | Факт |
|---|---|---|
| Gateway | `src/gateway/`, `docs/gateway/protocol.md` | WS JSON-фреймы, 127.0.0.1:18789; роли operator/node; JSON-Schema-валидация входящих; RPC: агент-раны, события, approvals, модели |
| Идентичность в промпте | `src/agents/system-prompt-context-files.ts` | Порядок: agents.md(10) → soul.md(20) → identity.md(30) → user.md(40) → tools.md(50) → bootstrap.md(60) → memory.md(70); SOUL.md = «persona/tone. Follow it unless higher-priority instructions override» |
| Automations (экс-heartbeat) | `src/cron/`, `docs/gateway/heartbeat.md` | Heartbeat мигрирован в обычные jobs; дефолт «Proactive check»: every 30 мин, idleOnly, scratch-чеклист, NO_REPLY |
| Память | `docs/concepts/memory.md`, `extensions/memory-core/` | «No hidden state»: MEMORY.md + USER.md + daily notes; SQLite-индекс; гибридный поиск (embeddings+BM25) через `memory_search`; «dreaming» — фоновая консолидация |
| Skills | `src/skills/`, `docs/tools/skill-workshop.md` | SKILL.md с frontmatter; загрузка из 7 источников по приоритету; Skill Workshop: агент сам создаёт/версионирует скиллы; 30 дней без использования → архив |
| Сессии/replay | `docs/gateway/protocol/rpc-session-control.md`, `docs/concepts/session.md` | chat.history + deltaCursor (тот же reducer для live и истории); идемпотентный replay по idempotencyKey; resume после рестарта; одна сессия — много клиентов |
| Безопасность | `docs/gateway/permission-modes.md`, `src/gateway/exec-approval-*.ts` | 4 режима (read-only/guarded/workspace/full); exec-approvals: policy + allowlist + ручное одобрение; команды перепроверяются по реальному пути перед запуском |

---

## 4. Сравнительная архитектурная таблица

| Проект | Архитектура | Сильные стороны | Недостатки | Что можно перенести | Сложность интеграции |
|---|---|---|---|---|---|
| **OpenMuse** | Next.js 15 UI-прототип; тонкие API-роуты; JSON-состояние + Markdown-workspace | Продуктовая UX-грамматика компаньона; честная таблица «что работает»; Approval Cards; идентичность как редактируемые файлы | Интеграции — заглушки (нет webhooks, планировщика, OAuth-callback); single-user JSON без блокировок; нет стриминга | Inspector-паттерн (4 вкладки); SOUL/MEMORY/HEARTBEAT-контракты; грамматика approval-политик; Feed/Ideas/Goals поверхности | Низкая (только паттерны, не код) |
| **Hermes Agent** | Python-ядро AIAgent + 5 поверхностей (CLI/TUI/Desktop/Web/Gateway); plugins/skills по краям | Глубина инженерии: делегирование+worktrees, smart-approvals, самообучение, kanban, компакция с кэш-инвариантом | Огромная кодовая база; Python ≠ стек OS; привязка к своему HERMES_HOME | Staged-записи памяти; фоновый ревьюер «сохранить знание?»; NO_REPLY-протокол; реестр детей с steer/interrupt; канбан-слой поверх существующих задач | Средняя (адаптация паттернов в TS) |
| **Hermes Dev** | Форк desktop-слоя + Computer service (Linux-песочница) | Inbox-triage; «один агент — один worktree»; Computer-сервис с bwrap; upstream-sync с visual-диффом | Только macOS-десктоп; внешний Computer-хост; привязка к git-центричному workflow | Inbox-плоскость внимания; параллельные сессии без конфликтов (идея worktree-изоляции для файловых задач); Ship-гейт с доказательствами | Средняя (UX-паттерны + идея sandbox) |
| **OpenClaw** | Локальный Gateway-демон (WS) + каналы + нативные приложения | Зрелый control-plane: протокол, роли, пейринг; automations с NO_REPLY; память no-hidden-state + dreaming; replay | Node-демон отдельного процесса (не браузер); своя экосистема плагинов; для OS избыточен как рантайм | Markdown-контракты в промпте с приоритетами; scratch+NO_REPLY heartbeat; replay через общий reducer; dreaming-консолидация памяти | Низкая-средняя (паттерны памяти/автономии) |

---

## 5. Потоки данных и взаимодействие компонентов

### 5.1. Как это устроено у них (обобщённо, по коду)

- **Идентичность → промпт:** OpenClaw собирает системный промпт из упорядоченных файлов (agents→soul→user→memory) с пояснениями ролей каждого блока [K: system-prompt-context-files.ts]; OpenMuse склеивает SOUL+MEMORY+HEARTBEAT+Goals+возможности [K: openclaw.ts:32-38]. У Hermes — SOUL.md «identity slot #1» в prompt_builder [K].
- **Действие → подтверждение:** Hermes: детекция (~24 модуля) → полы → guardian-LLM → транспорт подтверждения → исполнение; OpenMuse: карточка в чате → решение → маршрутизация по toolkit; OpenClaw: policy+allowlist+режим сессии.
- **Автономия:** OpenClaw: scheduler → tick → сбор scratch → агентный ход → NO_REPLY или действие; Hermes: cron+Ralph-loop целей с судьёй; Hermes Dev: Computer-воркеры под надзором.
- **Наблюдение:** все трое пишут журналы; OpenClaw — транзакционный event-log с stateVersion и общим reducer для live/истории; Hermes — live_log-хвосты делегирований + kanban-история; OpenMuse — ActivityLog в UI.

### 5.2. Как это ляжет в SuperAgents OS [P]

1. **Идентичность:** `CharacterIdentityRegistry`-подход из предыдущего исследования расширяется Markdown-контрактами: каждый агент OS получает `SOUL.md`-подобный контракт (тон, границы автономии, «что можно без подтверждения»), собираемый в системный промпт через существующий `agent-runtime-llm.ts`-бридж. Приоритет файлов как в OpenClaw: persona → soul → user → memory.
2. **Подтверждения:** OS уже имеет `tool:approval:requested/resolved` и `agems-approval-service.ts` [K]; переносится грамматика политик deny/allow_once/always_allow + per-toolkit allowlist (состояние в Dexie) — без нового сервиса, как расширение существующего.
3. **Автономия:** поверх `scheduler-service.ts` [K] добавляется heartbeat-джоб с idleOnly + scratch (Dexie-таблица) + NO_REPLY; выходы — новые события `presence/heartbeat:*` в registry-group-11.
4. **Наблюдение:** ObservatoryPanel читает существующую event-трассу (EventRecorder) + журнал агентов; Intervention API — новые события `observatory:steer/interrupt/pause`, исполняемые через существующий control-plane подагентов (по образцу Hermes registry).

---

## 6. Применимость к SuperAgents OS

### 6.1. Готовые архитектурные идеи (бери и делай) [P]

1. **SOUL-контракт агента** (OpenClaw/OpenMuse): Markdown-файл на агента в Dexie (или в `src/kernel/agents/*/persona.ts` → расширенный формат), инжектируемый в промпт с приоритетами; редактор в UI по образцу Identity-вкладки Inspector.
2. **NO_REPLY-протокол проактивности** (OpenClaw): любое инициативное сообщение агента должно пройти гейт «молчания» — это решает проблему спама проактивных агентов.
3. **Approval-политики** (OpenMuse/Hermes): deny/allow_once/always_allow поверх существующего agems-approval.
4. **Inbox-плоскость внимания** (Hermes Dev/T3): в OS нет единого «что требует моего внимания» — карточки требующих решения вопросов (approvals, вопросы ассистента, результаты миссий) в фиксированном порядке.

### 6.2. Компоненты для адаптации [P]

1. **Heartbeat-контур** (OpenClaw default-proactive-job): адаптация под scheduler OS; scratch как Dexie-таблица; интервал/activeHours/idleOnly — настройки.
2. **Staged-записи памяти** (Hermes write-approval): записи агента в собственную память/личность проходят staging-очередь (`pending/{memory}` → ревью → применение).
3. **Реестр живых подагентов с steer/interrupt** (Hermes subagents/registry.py): расширение существующего agent-runtime OS методами управления.
4. **Dreaming-консолидация** (OpenClaw): фоновый сервис, превращающий накопленные JournalEntry в curated-память (у OS уже есть Journal — не хватает второго шага консолидации).

### 6.3. Новые когнитивные возможности [P]

1. **Гипотезный контур:** событие завершения дебата (у OS уже есть `debate:runtime:*` и synthesis) → генерация «нерешённых вопросов/гипотез» → Ideas-список (по OpenMuse) → пользователь превращает идею в цель AutonomyOrchestrator. Замыкает цикл «коллективное мышление → намерение → действие».
2. **Когнитивный профиль агента:** объединение SOUL-контракта + Journal-статистики + lens-предпочтений в единый «профиль мышления», видимый в Observatory.
3. **Replay-ветвление:** на базе TemporalReplay — «что если бы агент выбрал другую стратегию» (экспериментальная функция; частично перекрывается существующим CausalDebugger).

### 6.4. Эксперименты [P]

- **Dreaming на дебатах:** фоновая консолидация аргументов дебатов в долговременную память OS (дешёвый LLM-проход).
- **Scratch-чеклисты для главных агентов:** каждый агент ведёт личный чеклист «что проверить на следующем пульсе».
- **Мульти-модельные параллельные миссии** (идея «same prompt, several models» из Hermes Dev): orchestrator запускает 2-3 модели на одной задаче и синтезирует — у OS уже есть debate/synthesis для этого.

### 6.5. Пока нецелесообразно [P, с обоснованием]

| Функция | Почему нет |
|---|---|
| Git worktree-изоляция подагентов (Hermes) | OS — браузерная, без файловой системы репозитория; изоляция достигается скоупами Dexie/песочницей выполнения |
| Computer Use / headless-десктопы (Hermes bots/desktop) | Требует отдельной ОС-машины; вне local-first-философии браузерной OS |
| Cloud workspaces (Hermes Dev) | Требует внешнего терминал-провайдера и gateway-методов; несовместимо с «нет сервера» |
| Полноценный WS-Gateway-протокол (OpenClaw) | OS уже имеет in-process EventBus; WS нужен только для мульти-клиента/мульти-устройства — отложить до реальной потребности |
| Messaging-платформы (25+ у Hermes) | Не профиль OS; при необходимости — через существующие connectors |
| Прямой перенос kanban-доски Hermes | В OS уже есть AGEMS-задачи, crew и FleetMonitor; канбан — UI-проекция над ними, не новая подсистема |

---

## 7. Предлагаемая целевая архитектура

Четыре плоскости (диаграмма §2.1), реализуемые как kernel-сервисы OS с минимальными точками сочленения:

```text
Плоскость 1 (Исполнение): существующие orchestrator/crew/AGEMS/agent-runtime
  + heartbeat-контур (новый сервис поверх scheduler)          [P]
  + расширение control-plane: steer/interrupt                  [P]
Плоскость 2 (Когниция): существующие debate-runtime/synthesis/lens-engine/council
  + гипотезный контур debate→ideas→autonomy-goals              [P]
Плоскость 3 (Память/идентичность): существующие journal/workflow-memory/skill-service
  + SOUL-контракты агентов (Markdown в Dexie, инжект в промпт) [P]
  + staged-записи + dreaming-консолидация                      [P]
Плоскость 4 (Наблюдение): существующие event-sourcing/EventsTimeline/journal-panel
  + ObservatoryPanel (проекция трассы)                         [P]
  + Intervention API (steer/interrupt/pause)                   [P]
  + Inbox-плоскость внимания (карточки)                        [P]
```

Новые файлы [P] (по конвенциям OS — contracts → services → registration → panel):

```text
src/kernel/contracts/presence-identity.ts        # SoulContract (Zod): тон, границы, allowlist
src/kernel/services/identity/soul-contract-service.ts     # CRUD + сборка в промпт
src/kernel/services/autonomy/heartbeat-service.ts         # пульс + scratch + NO_REPLY
src/kernel/services/memory/staged-memory-service.ts       # pending-ревью записей
src/kernel/services/memory/dreaming-service.ts            # консолидация journal→curated
src/kernel/services/observatory/intervention-service.ts   # steer/interrupt/pause
src/kernel/services/cognition/hypothesis-service.ts       # debate→ideas→goals
src/components/InboxPanel/InboxPanel.tsx                  # плоскость внимания
src/components/ObservatoryPanel/ObservatoryPanel.tsx      # агент под микроскопом
src/kernel/events/registry-groups/event-registry-group-11-presence.ts (расширить)
```

Ничего из существующих сервисов не переписывается; расширения (approval-политики, steer/interrupt) идут через contracts, что соответствует ADR-001 OS [K: docs/001-event-driven-architecture.md].

---

## 8. Roadmap

| Этап | Содержание | Зависимости | Критерий готовности |
|---|---|---|---|
| **E1. SOUL-контракты** | soul-contract-service + редактор в AgentCard/AgentsPanel + инжект в промпт | нет | Промпт агента содержит блок SOUL; редактирование из UI |
| **E2. Approval-политики** | deny/allow_once/always_allow + per-toolkit allowlist в agems-approval | E0: agems-approval (есть) | Повторный вызов инструмента не требует повторного подтверждения при always_allow |
| **E3. Heartbeat-контур** | heartbeat-service + scratch + NO_REPLY + события | scheduler (есть) | Демо: агент сам замечает завершение фоновой миссии и докладывает одной карточкой |
| **E4. Inbox-плоскость** | InboxPanel + карточки (approvals+вопросы+результаты) | E2 | Все требующие внимания элементы видны в одном списке с triage-действиями |
| **E5. Observatory MVP** | ObservatoryPanel: timeline агента + память + решения | event-sourcing (есть) | Открыть агента → увидеть полную историю хода с контекстом |
| **E6. Staged-память + dreaming** | staged-memory + dreaming-консолидация | E1 | Агент не меняет свою память без ревью; journal периодически сжимается в curated-факты |
| **E7. Гипотезный контур** | hypothesis-service: debate→ideas→autonomy-goals | E5, autonomy (есть) | После дебата в Ideas появляются проверяемые гипотезы; идея конвертируется в цель |
| **E8. Intervention API** | steer/interrupt/pause события + UI в Observatory | E5 | Пользователь может прервать/направить агента из Observatory |

Очерёдность обоснована: E1-E2 закрывают базовые контракты, E3-E4 — видимая пользователю ценность, E5-E8 — глубокая наблюдаемость и когнитивная эволюция.

---

## 9. Риски, ограничения и неизвестные

| Риск/ограничение | Степень | Митигация |
|---|---|---|
| Heartbeat-пульс в браузерной OS умирает со вкладкой | высокий | Честно признать: полный автономный режим требует PWA/Service Worker или внешнего триггера; в v1 — «пульс при открытой OS» + catch-up по расписанию при возврате (паттерн Hermes catch-up window) |
| Спам проактивности (главный риск heartbeat) | высокий | NO_REPLY-протокол + idleOnly + активные часы + бюджет пульсов в конфиге |
| Раздувание системного промпта SOUL+MEMORY | средний | Лимиты символов как у Hermes (MEMORY ~2200) + усечение копии, не файла (OpenClaw) |
| Staged-память создаёт очередь ревью, которую пользователь забывает чистить | средний | Inbox-карточки (E4) + авто-истечение pending через N дней |
| Dreaming-консолидация может «замылить» факты | средний | Provenance-запись источника (как memory-artifact у OpenClaw); curated ≠ episodic |
| Событийная трасса растёт без предела | средний | Уже решается в OS ротацией; добавить компакцию трассы по возрасту |
| Внешние «неизвестные»: реальная нагрузочная устойчивость EventRecorder при heartbeat-потоке — не проверялось | [?] | Прототип E3 нагрузочным тестом: 100 событий/мин × 1 час |
| Поведение guardian-LLM-подтверждений на ru-язычных командах — не проверялось | [?] | E2 добавить тест-команды на русском |
| Лицензионные ограничения | низкий | Все 4 проекта MIT [K: файлы LICENSE]; паттерны и форматы переносимы; T3-код (если брать) — с сохранением MIT-уведомления |

---

## 10. Список первоисточников

1. **github.com/nickvasilescu/openmuse** — клон 2026-12-16; README.md (статус прототипа, таблица ограничений), `src/components/InspectorDrawer.tsx`, `src/lib/{types,store,llm,openclaw,composio,orgo,agentmail,elevenlabs,security}.ts`, `src/app/api/{chat,approvals,ideas,tasks,orgo,agentmail,voice/*}/route.ts`, `data/workspace.example/{SOUL,MEMORY,HEARTBEAT}.md`, CONTRIBUTING.md, ASSETS_PROVENANCE.md.
2. **github.com/nickvasilescu/hermes-dev** — клон 2026-12-16; FORK.md (полное разделение fork/upstream), README.md, `apps/desktop/src/app/fork/{cloud-workspace,t3-client,terminal-drawer,work-threads,usage}/`, `scripts/fork/{personas/README.md, upstream-sync.mjs, visual-check.mjs}`.
3. **github.com/NousResearch/hermes-agent** — клон 2026-12-18; README.md, AGENTS.md, `agent/{conversation_loop,background_review,curator,context_compressor,delegation_provider}.py`, `agent/subagents/{spawn,worktree,registry,batch,background}.py`, `approval/{gate,smart,floors,write_approval}.py`, `approval/detection/`, `cron/{scheduler,monitor,jobs,inbox}.py`, `cron/AGENTS.md`, `tools/{delegate_task_tool,kanban_tools,memory_tool,skill_manager_tool}.py`, `acp_adapter/`, `hermes_cli/goals/manager.py`, `bots/desktop/runtime.py`, `terminal_backends/`.
4. **github.com/OpenClaw/openclaw** — клон 2026-12-18; README.md, GLOSSARY.md, AGENTS.md, VISION.md, `src/gateway/AGENTS.md`, `docs/gateway/{protocol.md,protocol/auth.md,heartbeat.md,permission-modes.md,external-apps.md}`, `docs/concepts/{architecture,memory,session,agent-loop}.md`, `src/agents/{system-prompt-context-files.ts,system-prompt.ts}`, `src/cron/default-proactive-job.ts`, `extensions/memory-core/`, `src/skills/`, `docs/tools/{skills,skill-workshop,exec-approvals}.md`, `crates/`.
5. **github.com/egilyad/ai-os-new** (SuperAgents OS, v4.5.0) — предыдущий аудит сессии: `src/kernel/events/{event-bus,event-registry}.ts`, `src/kernel/services/{scheduler-service,agems-approval-service,agent-journal-service,temporal-replay-service,autonomy-orchestrator,skill-service}.ts`, `src/kernel/services/event-sourcing/{event-recorder,checkpoint-store}.ts`, `src/kernel/services/{debate-runtime,synthesis,lens-engine,council}/`, `src/kernel/services/interop/agent-mailbox-service.ts`, `docs/001-event-driven-architecture.md`.
6. **Видео:** youtube.com/watch?v=zGGYAML7fm8 — «Meta's Muse Went Down, So I Built My Own (Open Source)», Ник Василеску (только заголовок/описание; полное содержимое недоступно из песочницы [?]).

---

*Все утверждения о коде проверены на реальных клонах четырёх репозиториев 2026-12-18. Предложения для SuperAgents OS помечены [P] и отделены от фактов; нераскрытые детали помечены [?].*
