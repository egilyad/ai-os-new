# Perplexity Multiplayer Teammates и Multiagent Effort: архитектурное исследование и проекция на SuperAgents OS

**Дата:** 13 декабря 2026 · **Формат:** MD + PDF · **Язык:** русский (названия продуктов, моделей и кодовые идентификаторы — в оригинале)
**Целевой проект:** SuperAgents OS ([egilyad/ai-os-new](https://github.com/egilyad/ai-os-new/), React 19 / Vite 8 / TypeScript 6 / Zustand / Dexie / EventBus + DI) — исследуются переиспользуемые архитектурные паттерны, а не клонирование продукта.
**Важно о методе:** внутренний код Perplexity закрыт. В отчёте строго разделены четыре уровня: **[ДОК]** — официально задокументировано (блог/changelog Perplexity, цитируется дословно), **[НАБЛ]** — внешне наблюдаемое поведение, **[ВЫВОД]** — архитектурный вывод автора, **[ПРОЕКТ]** — предлагаемый дизайн для SuperAgents OS. Сайты perplexity.ai блокируют прямое чтение из этой среды (HTTP 403), поэтому официальные формулировки собраны через поисковые сниппеты и сторонние разборы, цитирующие первоисточник; каждая такая цитата помечена источником.

---

## 1. Executive Summary

За ноябрь–декабрь 2026 Perplexity выстроила трёхступенчатую архитектуру агентной коллаборации поверх продукта Computer: **Teammates** (4–6.11.2026) — постоянные специализированные агенты с собственной памятью, инструментами и изолированными облачными рабочими столами; **Multiagent Effort** (17.11.2026) — временные команды до 16 агентов на разных frontier-моделях (Opus 5.5, GPT-6.1 Sol, Gemini 4 Carbon) под lead-агентом (Fable 5.2) с горизонтальным обменом находками и взаимной проверкой; **Multiplayer** (9.12.2026) — несколько Teammates и приглашённые люди в одном общем Project-чате. Это две разные системы с одним фундаментом: persistent-слои (идентичность, память, права) — у Teammates; эфемерная параллельная исполнительная машина — у Multiagent Effort.

Ключевой паттерн, который стоит перенести в SuperAgents OS: **разделение «персистентной роли» и «эпизодической исполнительной мощности»**. Perplexity не делает subagent'ов постоянными — она даёт постоянным агентам право поднимать временные параллельные сессии Computer и других teammates. Второй переносимый паттерн — **один диалог с lead-агентом как единственная точка ответственности**: пользователь разговаривает не с роем, а с одним менеджером, который декомпозирует, делегирует, собирает синтез и отвечает за результат. Третий — **изоляция как привилегия**: каждый teammate получает собственный cloud-десктоп и браузерные сессии, а сохранённые креды агенту не видны.

Ограничения продукта, важные для архитектурного вывода: документация тонкая (multiplayer описан в основном X-постами), Greenehouse/Salesforce/Calendar в ноябрьских changelog-записях не упоминаются (подтверждены Slack, GitHub, Gmail + managed-коннекторы Agent API: Google Drive, Notion, Linear, Datadog), независимых бенчмарков нет, лимиты кредитов не опубликованы. В сравнении с фреймворками (раздел 8): два из семи известных фреймворков архивированы (OpenAI Swarm → Agents SDK, AutoGen → Microsoft Agent Framework), а Perplexity занимает уникальную нишу «product-grade multi-agent для нетехнических бизнес-ролей», где у открытых фреймворков нет готового эквивалента persistent-команд с workspace и человеческими правами.

Для SuperAgents OS рекомендовано 7 фаз: от Persistent Identity (расширение существующих `agent-identity`/`agent-generator`) через Shared Workspace и Messaging к Multiagent Execution на базе `LLMRegistry`+`provider-router`, с Peer Review поверх debate-runtime и Approval поверх `agems-approval-service` (одноразовый claim уже реализован в ОС). Часть паттернов уже есть в кодовой базе — blueprint переиспользует, а не изобретает.

## 2. Хронология и статус фактов

![Хронология](mermaid_ppx/pp1_timeline.png)

_Рисунок 1: три ступени Perplexity за 6 недель — от persistent-агентов к общей комнате людей и машин._

| Дата          | Событие                                                                                                                                                                                                                  | Уровень подтверждения                                         |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------- |
| февраль 2026  | Запуск Perplexity Computer — агентный хост с браузером (предыстория)                                                                                                                                                     | [ДОК]                                                         |
| 04–06.11.2026 | **Teammates**: persistent-агенты для ongoing work, Max-тариф, web; changelog 6.11 добавляет Brain в Projects, локальный Computer на Mac, Voice mode, уровень effort ultra                                                | [ДОК]                                                         |
| 13.11.2026    | Teammates в Mac-приложении                                                                                                                                                                                               | [ДОК]                                                         |
| 17.11.2026    | **Multiagent Effort** в Computer: lead + до 16 агентов, уровень усилий выше Ultra                                                                                                                                        | [ДОК]                                                         |
| 24.11.2026    | Changelog-сводка: Multiagent на web/iOS/Android/Mac (Max и Enterprise Max), teammates на mobile + voice-звонки, Chrome-расширение Computer, Orchestrator/Context/Monitor API, Agent API connectors, «из чата в teammate» | [ДОК]                                                         |
| 09.12.2026    | **Multiplayer Teammates**: несколько Teammates + люди в одном Project; «share context, hand off tasks, and review each other»                                                                                            | [ДОК] (X-анонс; help-центр от 03.12 описывает sharing-модель) |

Тарифы и доступ [ДОК]: Teammates — Max ($200/мес; research preview также на Enterprise Pro/Max); Multiagent — Max и Enterprise Max; Brain в Projects — бесплатно всем. Лимиты на количество teammates не опубликованы [НАБЛ].

## 3. Multiplayer Teammates — продуктовая архитектура (задание 1)

![Teammate vs subagent](mermaid_ppx/pp3_teammate.png)

_Рисунок 2: persistent-команда против обычных subagent'ов — различия, которые делает Perplexity (левый блок) [ДОК/ВЫВОД], и типичный ephemeral-паттерн (правый блок) [ВЫВОД]._

**Что задокументировано о Teammates:**

- Определение [ДОК]: «personal agents that own ongoing work» — агент получает не промпт, а работу; сам планирует, исполняет параллельно, доводит до готовности к ревью.
- Память [ДОК]: «project goals, task history and shared files persist across runs» — цели проекта, история задач и общие файлы переживают перезапуски; обратная связь (например, срок поставщика) учитывается в будущих задачах.
- Проактивность [ДОК]: «watches for changes and acts without being asked» — агент сам замечает изменения (клиент перестал покупать → черновик оффера; за 72 часа до дедлайна → follow-up).
- Изоляция [ДОК]: «each teammate runs in a separate environment, with browser sessions separate from other teammates»; сохранённые креды шифруются и «not visible to the agent» [НАБЛ: help-центр].
- Инструменты [ДОК]: использует ваши Computer-задачи, skills, память; на запуске подтверждены коннекторы **Slack, GitHub, Gmail**; 24.11 добавлены managed-коннекторы Agent API: **Google Drive, Notion, Linear, Datadog** + возможность подключить свой remote MCP-сервер.
- Человек [ДОК]: инспекция работы, ревью результатов, перехват десктопа (Take control) и перенаправление; уведомление на телефон «when a teammate needs a decision».

**Чем persistent teammates отличаются от обычных subagent'ов** [ВЫВОД на основе ДОК]: субагент рождается из промпта родителя, наследует его контекст и умирает с завершением задачи; teammate — это (1) стабильная идентичность с ролью и инструкциями, (2) собственная долговременная память и история задач, (3) индивидуальный набор инструментов и разрешений, (4) право поднимать Computer-сессии и других teammates, (5) проактивные триггеры вместо ожидания промпта, (6) членство в Project с людьми. Perplexity применяет фабрику ролей: примеры ролей из лонч-поста — Marketing, Sales, Customer support, Operations, On-call Engineer.

**Multiplayer (9.12)** [ДОК]: несколько Teammates в одном Project «share context, files and instructions, and can message each other»; люди приглашаются в чат; «exchange context, hand off tasks and review each other's output» [НАБЛ — покрытие прессы]. Владелец проекта сохраняет финальный sign-off — «агенты не могут аппрувить собственную работу» [НАБЛ]. Help-центр (03.12, до запуска multiplayer) фиксировал: чат teammate виден только владельцу, share = read-only, групповая работа — через Slack-канал — это описание **до** multiplayer; новые правила доступа в документации ещё не стабилизированы [ВЫВОД].

## 4. Multiagent Effort — архитектура исполнения (задание 2)

![Архитектура Multiagent](mermaid_ppx/pp2_effort.png)

_Рисунок 3: lead-агент декомпозирует и синтезирует; исполнители обмениваются находками напрямую и проверяют друг друга [ДОК]._

Документированное поведение [ДОК, блог 17.11]:

- **Lead-агент** (Claude Fable 5.2): «decomposes the prompt, selects suitable executors, maintains global context, and aggregates final outputs». Пользователь ведёт один диалог — с lead-агентом.
- **До 16 исполнителей**: «a single task can now be handled by a team of up to 16 auxiliary AI agents» на разных frontier-моделях; по умолчанию Claude Opus 5.5, GPT-6.1 Sol, Gemini 4 Carbon; опционально Fable 5.2 и GPT-6 Astra [ДОК]. «Up to 16» — не 16 разных LLM: экземпляры могут разделять модели, размер команды масштабируется под задачу [ВЫВОД].
- **Горизонтальная коммуникация**: агенты «explore problems in parallel, pass intermediate findings directly to one another», «information does not have to route through the coordinator at every step» — пример: агент-контракт передаёт оговорку о выручке напрямую финансовому агенту.
- **Взаимная проверка**: агенты «verify peers' conclusions»; финальный синтез собирает lead-агент.
- **Общие артефакты**: «agents coordinate edits in shared files».
- **Отказы**: «updates are propagated specifically to the affected agents»; «canceling the task stops the entire team simultaneously».
- **Наблюдаемость**: панель показывает, чем занят каждый агент [ДОК, changelog 24.11].
- **Отличие от режимов** [ДОК]: Ultra — строгая иерархия lead-reports; Multiagent — прямое разделение находок и co-edit; Model Council — независимые ответы на один промпт для сравнения.

Что НЕ документировано (важно для честности): внутренние протоколы коммуникации, механика выбора моделей, бюджеты токенов/кредитов на 16 агентов, лимиты параллелизма ниже 16, retry-политика, измерения качества синтеза. Гипотезы о внутреннем устройстве в отчёте не строятся; для SuperAgents OS предлагается собственный дизайн (раздел 9), вдохновлённый внешне наблюдаемым поведением.

## 5. Shared Project Workspace (задание 3)

![Shared Workspace](mermaid_ppx/pp4_workspace.png)

_Рисунок 4: предлагаемая архитектура общего воркспейса [ПРОЕКТ] — люди и агенты пишут в общее состояние через EventBus с версионированием и разрешением конфликтов._

**Концепция Perplexity** [ДОК]: Project — скоуп общности: teammates в одном Project «share context, files and instructions»; Brain обновляет память проекта ежедневно из разговоров и файлов; файлы — общие; приглашённые люди читают/комментируют. Управление версиями, владельцы файлов, конкурентное редактирование в документации не раскрыты [НАБЛ] — известны только внешние проявления (co-edit в Multiagent: «agents coordinate edits in shared files»).

**Предлагаемая реализация для SuperAgents OS** [ПРОЕКТ]:

- **Project-scoped state**: таблица `project_state(project_key, goals, policies, permissions_json)` в SQLite/Dexie; политиками управляет владелец (кто из агентов какие секции может менять).
- **Shared artefacts**: `artefact(id, project_key, kind, content_ref, version, owner_agent_id, updated_at)`; контент — в Dexie-блобах/файлах, метаданные — в SQLite. Версия растёт на каждое изменение: полная история в `artefact_versions` (никаких деструктивных апдейтов).
- **Concurrent editing**: секционирование артефактов (каждый агент владеет своей секцией/документом — как разъезд по ролям); для общих секций — optimistic locking (`version` в WHERE) + очередь событий; агентам не разрешается править чужие секции без handoff [ПРОЕКТ — заимствует идею из ревизий Chronicle: новое не затирает старое, а сменяет].
- **File ownership**: `owner_agent_id` на артефакте; правило «правит владелец, остальные предлагают правки через PR-подобные предложения» (proposal → review → merge).
- **Task history**: `task(project_key, assigned_to, status, artefact_refs, decided_by)` — уже частично покрыто `agems-task-service`; дополнить связкой «задача → артефакт → версия».
- **Context synchronization**: Project-контекст (цели + активные карточки памяти + незакрытые решения) пересобирается перед ходом каждого агента — аналог pre-turn radar из предшествующего исследования памяти.
- **Conflict resolution**: EventBus-события `artefact.updated` → воркспейс-сервис проверяет конфлик версий: при коллизии побеждает правка владельца секции, проигравшая становится предложением; версии сохраняются у обеих.
- **Permissions**: матрица `subject (human/agent) × action (read/comment/edit/approve/assign) × scope (project/section/artefact)`; у людей — роли (owner, member, reviewer), у агентов — гранулярные гранты.

## 6. Human-in-the-Loop (задание 4)

![Approval-контур](mermaid_ppx/pp5_approval.png)

_Рисунок 5: approval-контур [ПРОЕКТ] — риск-классификация операций, асинхронные уведомления, одноразовый claim, полный аудит-трейл._

**Что документировано у Perplexity** [ДОК]: владелец проекта сохраняет финальный sign-off; уведомление на телефон «when a teammate needs a decision»; Enterprise-админ выбирает, какие роли получают Multiagent; Take control — человек может перехватить десктоп агента. Аппрув-очереди, TTL, маршрутизация решений — не раскрыты [НАБЛ].

**Дизайн для SuperAgents OS** [ПРОЕКТ], на основе уже существующего `agems-approval-service` (в ОС реализован одноразовый claim аппрува — защита от повторного использования):

- **Decision router**: перед исполнением операция классифицируется по риск-классу (low → авто; medium → batch-подтверждение в конце сессии; high: внешние действия, деньги, удаление, от имени человека → явный approval). Классификация — политиками проекта, не моделью.
- **Approval request**: `request(kind, payload, risk, requested_by_agent, expires_at)`; TTL обязателен; истёкшее = отклонённое.
- **Claim-семантика**: approve/decline — одноразовый claim (в ОС уже есть), повторное использование требует нового запроса; агенту запрещено аппрувить собственные заявки (`requested_by != approver`).
- **Маршрутизация решений**: по матрице «риск × скоуп»: владелец артефакта → владелец проекта → администратор; каскад делегирования с таймаутом.
- **Асинхронные уведомления**: EventBus → notification-каналы ОС (UI inbox, push, в будущем Slack-мост); уведомление содержит ровно одну заявку с контекстом и диффом.
- **Аудит-трейл**: каждая заявка и вердикт пишутся в `approval_log(subject, decision, rationale, at)` + связка с task/artefact-версией — «почему агенту разрешили» всегда восстановимо.

## 7. Инструменты и интеграции (задание 5)

| Интеграция                            | Статус у Perplexity                                                                                                                                         | Модель разрешения [ДОК/НАБЛ]                                                 |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Slack                                 | подтверждён (запуск 04.11: teammates пишут коллегам; help-центр рекомендует как групповую площадку; managed-коннектор Agent API)                            | teammate добавляется в каналы; консервативная рекомендация — отдельный канал |
| GitHub                                | подтверждён (выбор конкретных репозиториев **на каждого teammate**)                                                                                         | индивидуальные гранты per-agent                                              |
| Gmail                                 | подтверждён на запуске (в обзорах; риск prompt injection через письма отмечен самими обозревателями)                                                        | доступ через изолированную сессию; креды скрыты от агента                    |
| Google Calendar                       | явно не назван в ноябрьских записях; пример «check my email and calendar every morning» [НАБЛ]                                                              | н/д                                                                          |
| Greenhouse, Salesforce                | в ноябрьских changelog отсутствуют; встречаются в раннем enterprise-маркетинге [НАБЛ, LOW]                                                                  | н/д                                                                          |
| Google Drive, Notion, Linear, Datadog | managed-коннекторы Agent API (24.11) [ДОК]                                                                                                                  | централизованное хранение кред                                               |
| Свой remote MCP-сервер                | да [ДОК]                                                                                                                                                    | через Agent API connectors                                                   |
| Browser / Computer                    | изолированный cloud-десктоп на teammate; Chrome-расширение — задачи в вашем залогиненном браузере; полностью локальный режим на Mac [ДОК]                   | site-разрешения в Settings → Browser use                                     |
| Skills / Plugins                      | Agent Plugins (пакеты skills+connectors, импорт с GitHub); Brain сам создаёт «self-improving skills» из повторяющихся сценариев и правок пользователя [ДОК] | включены по умолчанию (US Max), редактируются                                |

**Ключевой паттерн разрешений** [ВЫВОД]: инструмент не «включён глобально», а выдан конкретному teammate при его создании (шаг 2 сетапа: «connect tools»), затем уточняется грантами (какие репозитории, какие каналы). Креды centrally stored, шифрованы, агенту не показываются — инструмент исполняется от имени, но без доступа к секрету. Для ОС: `tool_grant(agent_id, tool, scope_json)` + брокер секретов, где инструмент получает маркер с правами, а не пароль.

## 8. Сравнение с фреймворками (задание 6)

Верифицировано по живым данным GitHub/PyPI/npm 13.12.2026 (сабагент-исследование; atom-фиды, registry API).

| Фреймворк                           | Версия · дата                         | Лицензия                    | Статус                                                                                                                | Персист. агенты (инструкции/инструменты per-agent) | Параллельность + peer-review/синтез                                                      | Shared workspace                         | Unique-паттерн                                                       |
| ----------------------------------- | ------------------------------------- | --------------------------- | --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------- | -------------------------------------------------------------------- |
| **Perplexity Teammates/Multiagent** | 04.11–09.12.2026                      | проприетарно                | продукт                                                                                                               | да: роли+инструменты+память+изоляция               | да: до 16, горизонтальные находки, cross-check, синтез lead                              | да: Project (context/files/instructions) | product-grade persistent-команда с людьми в одной комнате            |
| OpenAI Swarm                        | нет релизов; коммит 15.04.2026        | MIT                         | **архивирован** (→ OpenAI Agents SDK 0.27.0, 09.12.2026)                                                              | да (instructions+tools)                            | нет                                                                                      | частично (context variables)             | handoffs + routines как минимальная педагогика                       |
| AutoGen                             | python-v0.7.5 (19.08.2025)            | CC-BY-4.0 (репо; PyPI: MIT) | **архивирован** (→ MS Agent Framework)                                                                                | да                                                 | частично (групповые чаты в осн. последовательны)                                         | частично (общий чат)                     | actor-style event-driven core                                        |
| CrewAI                              | 1.15.52 (11.12.2026)                  | MIT                         | активен                                                                                                               | да (role/goal/backstory + tools)                   | частично (hierarchical manager)                                                          | частично (memory)                        | Crews + Flows, HITL-фидбек                                           |
| LangGraph                           | 1.3.3 (12.12.2026; GA 1.0 — окт 2025) | MIT                         | активен                                                                                                               | частично (агент = узел графа)                      | да (fan-out/fan-in суперстепы)                                                           | да (state + checkpointing)               | durable execution, time-travel, interrupts                           |
| CAMEL                               | 0.2.90 stable / 0.2.91a7 alpha        | Apache-2.0                  | активен                                                                                                               | да                                                 | частично (Workforce: coordinator+workers, параллельность)                                | частично (share_memory)                  | role-playing/inception prompting, общества агентов до 1M (симуляция) |
| AgentScope                          | 2.0.13 (08.12.2026)                   | Apache-2.0                  | активен                                                                                                               | да                                                 | да (TeamPipeline: задачи раунда конкурентны, участник-участник запрещён, синтез лидером) | частично                                 | агент-сервисы с realtime voice, SOP                                  |
| Microsoft Agent Framework           | agent-framework 1.27.0 (08.12.2026)   | MIT                         | очень активен                                                                                                         | да                                                 | да (concurrent/group workflows + графы)                                                  | да (workflow state)                      | слияние Semantic Kernel + AutoGen; A2A-протокол; checkpointing       |
| «Neural Swarms»                     | (нет)                                 | (нет)                       | **не LLM-фреймворк**: научные работы по нейроуправлению роями дронов (aerorobotics/neural-swarm, ICRA 2020/T-RO 2021) | нет                                                | нет                                                                                      | нет                                      | в LLM-матрицу не включать                                            |

**Главные развилки сравнения.** (1) **Persistent team vs временный swarm**: Perplexity и CrewAI держат персистентность ролей; Swarm/Model Council — чистая эфемерность; Multiagent Effort — гибрид: эфемерная команда внутри persistent-продукта. (2) **Поток коммуникации: иерархия vs горизонталь**: Ultra/AutoGen/CrewAI-иерархия — через менеджера; Multiagent/CAMEL-Workforce — участники обмениваются напрямую; AgentScope TeamPipeline запрещает member-to-member — противоположный выбор. (3) **Workspace как первоклассная сущность**: только Perplexity (Project с людьми/правами) и отчасти LangGraph (state+checkpoints); в фреймворках «общее» — это чат или state, а не редактируемый артефакт с версиями. (4) **Human-in-the-loop**: у фреймворков — interrupt/feedback; у Perplexity — продуктовые права (owner sign-off, admin-роли, Take control). (5) **Мультипликация моделей**: Perplexity систематично использует разнородность frontier-моделей для взаимной проверки; LangGraph/MAF позволяют, но не поощряют; это их редкое «продуктовое» преимущество.

## 9. Integration Blueprint для SuperAgents OS (задание 7)

Текущая база [HIGH — по коду ai-os-new]: `agent-identity.ts`, `agent-generator.ts`, `agent-avatar-service`, Agent Registry, `agent-channel-service`, `agent-execution-service`, `autonomy-orchestrator`, `multi-agent-project-service`, `agems-approval-service` (одноразовый claim approve), `agems-task-service`, debate-runtime (десятки сервисов спора/консенсуса), `llm-client-service` + `provider-router` + `router-debate-selector`, Wiki-Brain, graph-сервис, provenance-collector, EventBus + DI (bootstrap Tier 5-6). Это означает: **persona/identity, задачи, approvals, debate и маршрутизация моделей уже существуют** — blueprint строит Teammates из готовых блоков, добавляя недостающее: shared workspace, агентные каналы, multiagent-оркестратор и синтез.

Соответствие требований A–H:

- **A. Persistent Teammates**: расширение Agent Registry: `teammate(id, role, instructions, memory_refs, tool_grants)` — сущность живёт в DI-контейнере, поднимается на старте; инструкции версионировать через существующий `agent-config-revision-service`; аватары/роли — `agent-avatar`/`agent-identity` уже есть.
- **B. Shared Project Workspace**: новый `workspace-service` поверх Dexie/SQLite (раздел 5): артефакты+версии+секции+владение; UI — панель в стиле существующих Project Graph/Topic Graph.
- **C. Agent-to-Agent Communication**: `agent-channel-service` (уже есть) + протокол сообщений: `message(from_agent, to_agent|channel, kind: handoff|finding|review_request, refs)`; EventBus-события `agent.message`, `task.handoff`; уведомления людям — через существующие каналы UI.
- **D. Multiagent Effort**: новый `effort-orchestrator`: lead-агент (модель из LLMRegistry через provider-router) декомпозирует → параллельные исполнители (разные провайдеры — router уже поддерживает пул; `router-debate-selector` умеет выбирать модели для дебатов — переиспользовать для «разнообразия моделей») → обмен находками через channel → cross-check (peer review) → синтез lead-агентом. Лимит параллелизма — настраиваемый (по аналогии с 16), по бюджету провайдеров.
- **E. Peer Review**: debate-runtime уже предоставляет механику состязательных проверок; добавить режим «review»: рецензент получает находку + критерии, вердикт — structured output; провенанс — `provenance-collector`.
- **F. Human Approval**: `agems-approval-service` — готовая основа (claim, TTL, статусы); добавить риск-классификацию и маршрутизацию (раздел 6).
- **G. Dynamic Team Formation**: `agent-generator` (фабрика) + шаблоны ролей: «создать команду под цель» = генерация N teammate-конфигов из шаблона, выдача грантов, привязка к project; смена состава — через config-revision с человеческим approval.
- **H. Shared Memory**: модель Chronicle (из предшествующего исследования CrossMem: layer2/layer3-карточки, epistemic_status, superseded_by, material-hash дедуп, autoCool) в `memory-orchestrator` + мост в Wiki-Brain: карточки решений — как wiki-страницы; pre-turn radar — как прехук хода каждого teammate (0 LLM-токенов).

## 10. Unified Architecture (задание 8)

![Unified architecture](mermaid_ppx/pp6_unified.png)

_Рисунок 6: предлагаемая унифицированная архитектура [ПРОЕКТ]: три нативных слоя SuperAgents OS + оркестрация + знания + человеко-контур; внешние интеграции — по краю._

**Нативные сервисы ОС** (внутри ядра, EventBus-связность): Agent Registry + Persistent Identity; Shared Workspace (артефакты/версии/права); Agent Messaging (каналы/handoffs); Memory Orchestrator (Chronicle-модель + интеграция Wiki-Brain/граф знаний); Execution History + Provenance; Approval/Governance (agems); EventBus как единая шина состояний.

**Слой оркестрации** (настраиваемые политики поверх ядра): Multi-Agent Orchestrator (lead+parallel, бюджеты); Supervisor (наблюдение за командой, эскалации); Peer Review (debate-механика); Dynamic Agent Factory (шаблоны команд).

**Внешние интеграции** (остаются за пределами ядра): LLM-провайдеры (LLMRegistry/provider-router — точки выхода наружу); MCP-инструменты и Slack/почта-мосты (у CrossMem — 5 IDE-парсеров; у ОС — свои коннекторы); Cloud Desktop-эквивалент — headless-браузер ОС как отдельный сервис с site-разрешениями.

**Граница нативное/внешнее** [ПРОЕКТ-решение]: всё, что определяет поведение агентов и права (identity, workspace, memory, approvals, messaging, orchestration) — нативно, потому что это и есть «локальный контроль», ради которого строится ОС; всё, что касается мира снаружи (модели, сайты, внешние чаты) — интеграции через явные шлюзы с правами. Это зеркально выбору Perplexity: продукт-ядро (identity/workspace/permissions) — их, инфраструктура исполнения (cloud desktop, модели) — арендованная, но с изоляцией.

## 11. Implementation Roadmap (задание 9)

![Roadmap 7 фаз](mermaid_ppx/pp7_roadmap.png)

| Фаза                                        | Модули                                                 | Интерфейсы/структуры                                                           | Зависимости                           | Риски                                                 | Критерии готовности                                                                                                                   |
| ------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------ | ------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| **Фаза 1. Persistent Identity**             | agent-identity, agent-generator, config-revision       | `teammate(id, role, instructions[], tool_grants[])` в Dexie/SQLite             | (нет)                                 | расползание инструкций без версий                     | teammate создаётся/редактируется, версии инструкций прослеживаются, перезапуск ОС сохраняет его                                       |
| **Фаза 2. Shared Workspace**                | новый workspace-service                                | `artefact`, `artefact_version`, `section_owner`, права                         | Dexie/SQLite, EventBus                | конфликты конкурентных правок                         | два агента правят разные секции без потери; конфликтная правка становится предложением; история версий полна                          |
| **Фаза 3. Messaging + Handoffs**            | agent-channel, EventBus                                | `message(kind: handoff                                                         | finding                               | review_request, refs)`, события                       | фаза 1                                                                                                                                | потеря сообщений при перезапуске | handoff A→B передаёт задачу и контекст; канал логируется; человек видит переписку |
| **Фаза 4. Multiagent Execution**            | новый effort-orchestrator, provider-router, llm-client | `effort_run(lead, plan, workers[], budget, parallel_limit)`                    | фазы 1,3; LLMRegistry                 | стоимость 16 параллельных ходов; таймауты провайдеров | задача декомпозируется, исполнители идут параллельно, бюджет исполняется, отмена останавливает всех, панель показывает статус каждого |
| **Фаза 5. Peer Review + Synthesis**         | debate-runtime, provenance                             | `review(finding, reviewer, verdict, rationale)`, `synthesis`                   | фаза 4                                | формальность ревью (соглашательство)                  | рецензент независимо верифицирует 2+ факта; синтез цитирует источники; провенанс восстановим                                          |
| **Фаза 6. Approval + Governance**           | agems-approval, agems-task                             | риск-классы, маршрутизация, TTL, claim, audit-log                              | фазы 2,4                              | слишком частые запросы = игнорирование                | high-risk операция без человека не исполняется; claim одноразовый; аудит-трейл полный                                                 |
| **Фаза 7. Shared Memory + Knowledge Graph** | memory-orchestrator, Wiki-Brain, graph                 | карточки Chronicle (layer2/layer3), superseded_by, ревизии; мост карточка→wiki | фазы 1,2; пред. исследование CrossMem | дубль-накопление карточек                             | карточка переживает сессии, дедуп по material-hash работает, radar инжектит контекст перед ходом, решения видны в Wiki-Brain          |

**Оценка последовательности**: фазы 1–3 — фундамент (идентичность+пространство+коммуникации) без LLM-нагрузки; фаза 4 — самый дорогой этап (исполнение); фазы 5–7 — надёжность и память. Каждая фаза заканчивается работающей вертикалью (создан teammate → общее пространство → передача задач → параллельный прогон → проверка → аппрув → память), а не изолированной библиотекой.

## 12. Архитектурные решения и рекомендации (задание 10)

1. **Перенять у Perplexity**: разделение persistent-роли и эфемерной исполнительной мощности; один lead-агент как точка ответственности для пользователя; горизонтальный обмен находками между исполнителями; взаимная проверка равных; редактируемый Project как первоклассная сущность; права выдавать per-agent; крипто-изоляция секретов от агентов.
2. **Не копировать**: облачную модель (ОС локальна — team-cloud заменяется SQLite-состоянием и EventBus); «16» как магическое число (сделать лимит конфигом с бюджетом); закрытость протоколов (EventBus-события — открытый контракт ОС).
3. **Делать нативно в ОС**: identity, workspace, messaging, approvals, memory, orchestration — ядро локального контроля.
4. **Оставлять внешним**: LLM-провайдеры, браузерная автоматизация, внешние чаты (Slack/почта) — через шлюзы с грантами; при этом Slack-мост для уведомлений — низкий приоритет (EventBus-каналы ОС уже дают внутренние уведомления).
5. **Переиспользовать готовое в ОС**: agems-approval (claim), debate-runtime (peer review), provider-router + router-debate-selector (разнообразие моделей), agent-config-revision (версии инструкций), provenance-collector (аудит), Wiki-Brain (память проектов) — blueprint не требует переписывания этих подсистем.
6. **Честность оценок**: продукт Perplexity демонстрационно силён, но независимых бенчмарков нет; собственные метрики принимать по фазам roadmap (время до результата, доля handoff'ов без правки человека, доля пойманных peer-review ошибок).
7. **Неподтверждённое**: форматы сообщений агентов Perplexity, механика model routing, бюджеты 16 агентов, обработка отказов исполнителя, лимиты teammates на Project, Greenhouse/Salesforce-интеграции (в проверенных changelog от 06.11 и 24.11 отсутствуют) — не закладывать в архитектуру ОС как факты.

_Отчёт подготовлен 13.12.2026. Диаграммы (PNG + .mmd) — `download/mermaid_ppx/`. Уровни: [ДОК] — официальные формулировки Perplexity (через поисковые сниппеты и вторичные разборы с цитатами), [НАБЛ] — внешне наблюдаемое, [ВЫВОД] — вывод автора, [ПРОЕКТ] — предлагаемый дизайн. Внутренняя реализация Perplexity не выдумывалась; всё, что не документировано, вынесено в раздел 12.7._
