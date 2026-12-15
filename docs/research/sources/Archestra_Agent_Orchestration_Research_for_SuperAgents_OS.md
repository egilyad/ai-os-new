# Archestra: оркестрация агентов, governance, runtime-инфраструктура и возможности интеграции для SuperAgents OS

**Технический исследовательский отчёт** · 2026-12-12 · русский · формат: md (+pdf)
**Объект:** github.com/archestra-ai/archestra, клон HEAD `d3cc4ff` (2026-12-12 08:11 UTC), версия **1.5.0-rc.51**. 12 310 файлов, 503 МБ (клон), dual-license **AGPL-3.0 / Enterprise** (LICENSE.md). Все ключевые факты проверены по исходному коду (пути `файл:строка` относительны к корню репо); реализованное отделено от заявленного. Ни один проект не модифицировался.

**Маркировка:** `[ФАКТ]` — проверено по коду этой сессии; `[ОГОВОРКА]` — честно признано самим проектом в docs/коде; `[НЕ ВЕРИФ.КОНКУР]` — по общим знаниям о конкурентных фреймворках без свежей проверки кода; `[ПРЕДЛОЖЕНИЕ]` — рекомендация.

---

## 1. Executive Summary

1. **Archestra — production-grade «Secure AI Platform», а не исследовательский прототип**: монолит Fastify (~142 route-группы) + PostgreSQL (Drizzle, 248 схем, 682 миграции) + опциональный Kubernetes; 2 147 бэкенд-тестов, 940 фронтенд, 58 Playwright-e2e; 403 релиза в CHANGELOG, RC каждые несколько дней (rc.49→rc.51 за 4 дня) `[ФАКТ]`.
2. **Это одновременно четыре системы**: LLM-шлюз (26 провайдеров, virtual API keys, metering), MCP-шлюз/реестр/«оркестратор», среда исполнения агентов (триггеры: chat, A2A, cron, email, Slack/Teams/Telegram/Jira, webhooks), RAG-платформа. Managed-агенты исполняются **в подах K8s, где работает сторонний CLI** — образы `agent-claude-code`, `agent-codex`, **`agent-opencode`**, `agent-grok`, `agent-kimi`, `agent-copilot` (docker_images/agent/README.md) `[ФАКТ]`.
3. **Ответ на ключевой вопрос (Часть 2):** это полноценная мультиагентная среда исполнения — агенты имеют идентичность, RBAC, бюджеты, песочницы, durable-прогоны, — но **оркестрация = LLM-делегирование внутри управляемого control plane**, а не workflow-движок: нет DAG/пайплайнов, нет общей памяти агентов, межагентный контекст = строка `message` + файлы; жёсткие границы (глубина делегирования 5, 500 шагов на прогон, repeat-ceiling) `[ФАКТ]`.
4. **Главная находка для SuperAgents OS — progressive tool loading**: контракт «агент видит 2 метa-инструмента» (`search_tools` + `run_tool`, режим `tool_exposure_mode: search_and_run_only`), компактные сигнатуры (enum ≤20 значений, вложенность ≤2 уровней, эллипсис), LLM-сгенерированный поисковый словарь `tool_search_texts`, ключённый по `definition_hash`. Это прямое решение задачи «тысячи инструментов без раздувания контекста» `[ФАКТ]`.
5. **Динамическое подключение подтверждено кодом**: Auto-режим (`agents.access_all_tools`) исполняет любой доступный пользователю инструмент **per-call, ничего не записывая в агента** (dynamic-tools.ts:30-41); параллельно существуют Custom (`agent_tools`), denylist (`agent_excluded_tools`), per-conversation (`conversation_enabled_tools`). Навыки зеркалят те же режимы (`access_all_skills` + `list_skills`/`load_skill`) `[ФАКТ]`.
6. **Безопасность — enterprise-grade местами по-настоящему**: детерминированный движок guardrails OpenAPPA с метками trust×audience вне LLM-цикла, RBAC с математическим правилом без эскалации, fail-closed boot-гейты, SLSA Build L3 + VEX + еженедельный VEX-triage-агент. **НО**: guardrails/SSO/Vault/шифрование/retention/hibernation — Enterprise (>30 пользователей платно); sandbox = непривилегированные поды (не kernel-isolation); привилегированные прогоны — документированная дыра `[ФАКТ]`.
7. **Памяти агента нет** — только история чата, компакции, орг-RAG и файлы workspace: «chat history + org RAG + files», никакого аналога Wiki-Brain `[ФАКТ]`.
8. **Durable execution есть на уровне задачи**: `agent_runs` — машина состояний в Postgres, reconciler переподбирает прогоны после деплоев, есть продолжение хода с потерянного пода; но шаг-чекпоинтов LLM-цикла нет `[ФАКТ]`.
9. **Расхождения docs↔code найдены**: «self-serve promotion» сред — нет promote-endpoint (перемещение = Clone); «Kubernetes operator» — нет оператора/CRD для MCP (это in-process `McpServerRuntimeManager`); «клиент видит два инструмента» — упрощение (остаются meta/ask_user/approval-инструменты) `[ФАКТ]`.
10. **Для SuperAgents OS — переносить паттерны, не платформу** (AGPL, Postgres/K8s-footprint); для **OpenCode Desktop Archestra уже сегодня может быть внешним control plane** (LLM-proxy как провайдер + MCP-шлюз как один MCP-сервер). 10 идей и сценарии A/B/C — в §12, §15.

---

## 2. Что такое Archestra на самом деле

**Определение по коду.** Self-hosted серверная платформа «всё-в-одном» для предприятия, у которой три равноправных лица `[ФАКТ]`:

- **Connection/control plane**: LLM-шлюз (26 провайдер-адаптеров: Anthropic, OpenAI, Azure, Bedrock, Groq, Mistral, xAI… — routes/proxy/, регистрация server.ts:447-472) с виртуальными ключами, лимитами стоимости и полным учётом токенов (`interactions`); MCP-шлюз (routes/mcp-gateway/, 1748 строк) с OAuth, On-Behalf-Of и RFC 9728-дискавери; connection-setup-механика, которая правит конфиги Claude Code/Codex/Cursor под себя (services/agent-connection-setup/, матрица клиент→провайдер connection-setup.ts:139-171).
- **Agent operating environment**: агенты = строки БД (schemas/agent.ts:50) с конфигурацией (модель/пул/auto-router, инструменты, навыки, MCP, политики), 7 типов триггеров, делегирование, песочницы, durable-прогоны, бюджеты, guardrails.
- **Приложение для конечных пользователей**: веб-чат с проектами, MCP-приложениями (агент собирает HTML-микроприложения в iframe-песочнице), RAG, Slack/Teams/email-фронтенды.

**Чем это НЕ является** `[ФАКТ]`: не фреймворк для разработчиков (нет SDK «встрой в своё приложение» — только self-hosted сервер); не workflow-движок (нет DAG/пайплайнов); не браузерная система (тяжёлый серверный footprint); не «ИИ-ОС» — нет концепции Kernel/Panels, это классический трёхслойный web-стек. **«Мозг» managed-агентов делегирован внешним CLI** — Archestra оркеструет, изолирует, тарифицирует и защищает их исполнение в подах.

**Dual-license**: AGPL-3.0 по умолчанию; Enterprise — по SPDX-маркерам, snippet-регионам и путям `*.ee.*`/`ee/` (LICENSE.md:3-27); весь EE-код всегда в дереве и гейтится в рантайме по числу пользователей: **<30 пользователей — все EE-функции бесплатны** (enterprise-tier.ts:7,57-71,114-116) `[ФАКТ]`.

---

## 3. Архитектурная схема

```mermaid
flowchart TB
    subgraph CL["Клиенты"]
        IDE["Claude Code / Codex / Cursor (LLM-proxy + MCP-шлюз)"]
        WEB["Web-чат React 19 (SSE + resumable transport)"]
        CHATOPS["Slack / MS Teams / Telegram / Jira / Email"]
        EXT["Внешние агенты (A2A v1/v2)"]
    end
    subgraph BE["Fastify backend: web + worker (server.ts, 142 route-группы)"]
        PX["LLM Proxy: 26 провайдеров,<br/>virtual keys, metering, guardrails"]
        GW["MCP Gateway (агент типа mcp_gateway):<br/>OAuth/OBO, search_tools/run_tool"]
        A2A["A2A server: agent cards, durable tasks, streaming"]
        EXEC["executeA2AMessage:<br/>цикл агента, depth 5, 500 шагов,<br/>делегирование agent__slug, self-fork"]
        SK["Skills: SKILL.md, digest, версии, маркетплейс"]
        KB["RAG: 18 коннекторов → чанки → pgvector+BM25"]
        AD["RBAC/Audit/Admin, OpenAPPA guardrails"]
    end
    subgraph DB[("PostgreSQL — Drizzle, 248 схем, 682 миграции")]
        AGR["agents, agent_runs, a2a_tasks (durable), interactions"]
        REG["internal_mcp_catalog, mcp_server, tools, skills, kb_chunks"]
    end
    subgraph K8["Kubernetes (опционально)"]
        POD["Agent Runtime pods:<br/>Claude Code / Codex / OpenCode CLI в поде,<br/>Sandbox API + встроенный контроллер, warm pool"]
        MCPD["Deployment на каждый local-MCP +<br/>hibernation scale-to-zero (EE)"]
        SBX["Sandbox-поды (код навыков):<br/>deny-all ingress, unprivileged"]
    end
    subgraph OUT["Внешний мир"]
        LLM["LLM-провайдеры"]
        MCS["MCP-серверы (remote URL / stdio / docker)"]
        CN["Коннекторы: GitHub, Confluence, Jira, Drive, Notion…"]
    end
    IDE --> PX
    IDE --> GW
    WEB --> EXEC
    CHATOPS --> EXEC
    EXT --> A2A
    EXEC --> AGR
    EXEC --> REG
    EXEC --> POD
    GW --> MCPD
    GW --> MCS
    EXEC --> SBX
    PX --> LLM
    KB --> CN
    AD --> BE
```

**Поток данных запроса агента** `[ФАКТ]`: триггер → `executeA2AMessage` (a2a-executor.ts:264): проверка прав (EE resource-RBAC) → резолюция модели (пул/auto-router/тиры) → сборка ToolSet (MCP-инструменты + `agent__peer`-делегирования + встроенные `archestra__*`) → системный промпт (tool-denial rules, каталог навыков, KB-инструкция) → `streamText`-цикл (AI SDK) с `prepareStep`-гвардом контекста → каждый tool-call проходит OpenAPPA-политику → токены/стоимость в `interactions`, ход в UIMessage, durable-статус в `agent_runs`.

---

## 4. Разбор основных компонентов

| Компонент                     | Где (file:line)                                                           | Назначение                                                          | Технологии/зависимости                       | Ограничения                                                      |
| ----------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------- | ---------------------------------------------------------------- |
| Bootstrap сервера             | server.ts:848 (web), :1504 (worker), :1714                                | Fastify-приложение + 60+ фоновых сервисов, graceful drain           | Fastify, Node                                | god-file 1723 строк; монолитный стартап                          |
| Реестр роутов                 | routes/index.ts:1-132 (132) + index.ee.ts (10)                            | Все REST/proxy/gateway-маршруты                                     | Fastify-плагины                              | —                                                                |
| LLM Proxy                     | routes/proxy/* (26 провайдеров)                                           | Пасsthru/трансляция провайдеров, virtual keys, metering, guardrails | AI SDK адаптеры, undici                      | по адаптеру на провайдера                                        |
| Примитив исполнения           | agents/agent-run-stream.ts:90, MAX_AGENT_STEPS=500 (:34)                  | streamText + recovery (пустой ответ ×3, context-overflow retry)     | Vercel AI SDK                                | цикл in-memory, без шаг-чекпоинтов                               |
| A2A-исполнитель               | agents/a2a-executor.ts:264, MAX_DELEGATION_DEPTH=5 (:95)                  | headless-прогон для chatops/schedule/email/делегирования            | AI SDK, MCP-клиент                           | межагентный контекст = строка message                            |
| Делегирование                 | archestra-mcp-server/delegation.ts:213 + clients/chat-tool-builder.ts:515 | пиры как `agent__slug`-инструменты, self-fork тиры fast/smart       | MCP-style wrapping                           | глубина 5, нет DAG                                               |
| A2A inbound                   | routes/a2a/v1.ts:221, v2.ts                                               | agent cards, задачи, streaming, файлы                               | собственная реализация протокола             | серверная сторона не на @a2a-js/sdk                              |
| A2A outbound                  | services/a2a-outbound-client.ts:43                                        | делегирование внешним A2A-агентам                                   | @a2a-js/sdk 1.1.0                            | 5 мин таймаут, 5 МБ кап, через границу — только message (:40-42) |
| Reconciler                    | services/agent-runtime/reconciler.ts:24-108                               | переподбор durable-прогонов после деплоев                           | Postgres + K8s watch                         | poll-based                                                       |
| Pod-раны                      | services/agent-runtime/pod-run.ts:596,974                                 | запуск/steer/failover в Sandbox-подах                               | @kubernetes/client-node, Sandbox API v1beta1 | нужен кластер                                                    |
| Встроенный Sandbox-контроллер | k8s/agent-runtime/builtin-sandbox-controller.ts:15-38                     | 4 вида Sandbox-объектов → Podы/PVC/Service                          | K8s custom objects                           | каждый реплика рендерит                                          |
| MCP runtime                   | k8s/mcp-server-runtime/manager.ts:240                                     | Deployment на MCP-сервер, hibernate/wake, egress-политика           | K8s Apps API                                 | hibernation = EE                                                 |
| Очередь задач                 | task-queue/task-queue.ts:12 (lanes, maxAttempts 5)                        | фоновые задачи (KB, расписания, rollup)                             | Drizzle `tasks`                              | poll-based                                                       |
| Skills                        | database/schemas/skill.ts:33-90; skills/*                                 | SKILL.md-хранилище, digest-устаревание, маркетплейс                 | Postgres, GitHub                             | —                                                                |
| ChatOps                       | agents/chatops/chatops-manager.ts:172                                     | Slack/Teams/Telegram/Jira двунаправленно                            | provider SDK                                 | паритет по skill'у                                               |
| Auth                          | auth/better-auth.ts:177                                                   | сессии, API keys, OAuth-провайдер, SSO                              | better-auth                                  | —                                                                |
| Enterprise-тир                | enterprise-tier.ts:7,57-71                                                | free <30, EE-гейты в рантайме                                       | env + счётчик юзеров                         | —                                                                |

**Центральное vs вспомогательное**: центральное — LLM-proxy, MCP-gateway, `executeA2AMessage`, Drizzle-слой, guardrails; вспомогательное — ai-labs (бенчмарк-плейграунд, нет ссылок из production-кода), mcp-catalog (данные витрины сайта, 876 манифестов, через proxy-роут routes/archestra-catalog-proxy.ts), migration-kit, dev-vm `[ФАКТ]`.

---

## 5. Agent Runtime и Orchestration (Часть 2)

**Жизненный цикл агента** `[ФАКТ]`: строка в `agents` (248 колонок контекста: model/pool/auto-router, networkPolicy, runtime, toolExposureMode, Auto/Custom-триада accessAllTools/Skills/Subagents, progressiveSubagentLoading, subagentLoadBalancing) → конфиг-версии через `agent_versions` head-pointer (schemas/agent.ts:295-299) → триггер → прогон → durable-статус. **Создание/конфигурация** — админка/вебхуки; **запуск/остановка** — 7 триггеров (chat, A2A v1/v2, cron `schedule_triggers`+Postgres-очередь, входящий email (Outlook webhook + sender-auth), ChatOps, webhooks, MCP-gateway tool-calls); остановка прогонов + **суспенд workspace** через AgentSandbox CRD `operatingMode: "Suspended"` (k8s/agent-runtime/manager.ts:933-948) с сохранением PVC.

**Делегирование и параллельность**: каждый доступный агент = инструмент `agent__<slug>` для пиры (delegation.ts:213-222), Auto-режим синтезирует их динамически по видимости вызывающего; **self-fork** — агент может один раз форкнуть себя на тир fast/smart/normal (subagent-tiers.ts:22-56, guard a2a-executor.ts:307-316). Несколько tool-calls в одном шаге исполняются параллельно (поведение AI SDK) → делегирования перекрываются; балансировщик `subagentLoadBalancing` раскидывает запросы по подчинённым (services/agent-runtime/subagent-load-balancer.ts).

**Передача контекста**: только `message`-строка делегирования + файлы; **общей памяти/blackboard нет**; у каждого A2A-контекста своя компакция (agents/a2a/a2a-context-compaction.ts).

**Обработка ошибок/ретраи/таймауты** `[ФАКТ]`: транзакционные ретраи БД (database/retry.ts); пустой ответ ×3 (agent-run-stream.ts:116); **context-overflow recovery на любом шаге цикла** — `withContextOverflowRetry` (agents/context-overflow-retry.ts:38-83) ловит rejection первого чанка стрима, парсит форматы ошибок vLLM/OpenRouter/Anthropic/Bedrock (routes/chat/context-trimming.ts:81-180), применяет лестницу обрезки (середина → системные → новейшие tool-results) и ретраит in-place (коммит 63d0303); repairToolCall для malformed-вызовов (a2a-executor.ts:706-733); repeat-call ceiling как вторая stop-условие (:692-695); запуски: maxRetries=min(3,policy), maxOomEscalations=2, failover по fallbackAgentIds (pod-run.ts:674-677); OOM-forensics (k8s/agent-runtime/memory-kill.ts).

**Продолжение прерванных задач**: reconciler переподбирает `agent_runs` после rolling deploy (reconciler.ts:24-28), `continueInterruptedTurn`/`resumeAgentRun` (pod-run.ts:678-684,974) — ход, чей под был потерян, продолжается из сохранённого transcript'а (rc.50 #11687); контракта «replay mid-tool-loop» нет — supervisor «не воспроизводит прерванный ход» (docker_images/agent/runtime-contract.md).

**Human-in-the-loop**: `ask_user`-elicitation (clients/chat-mcp-elicitation.ts; ChatOps рендерит кнопки), OpenAPPA review-pause (a2a-executor.ts:187-189,442-445), approval-карточки с TTL (review 10 мин / question 30 мин / история 30 дней, openappa/hitl-review.ts:201-215), фоновые сабагенты спрашивать не могут; attention-сигнал пода через tmux user-options `@archestra_attention` → `agent_runs.attentionState`.

**Вердикт по вопросу ТЗ**: **полноценная мультиагентная среда исполнения** (идентичность, права, бюджеты, песочницы, durable-прогоны, наблюдаемость — всё есть), но **не мультиагентный «оркестратор» в смысле workflow**: координация возникает из choices модели, ограниченных guard'ами. Для «ОС агентов» не хватает: планировщика/DAG-языка, общей памяти, шаг-чекпоинтов; кроме того, «мозг» серьёзных прогонов — внешний CLI в поде `[ФАКТ]`.

---

## 6. MCP и Skills Infrastructure (Часть 3)

**MCP-шлюз = строка агента** с `agentType='mcp_gateway'` (schemas/agent.ts:72; каждому пользователю авто-создаётся personal gateway, models/agent.ts:5295-5330). Stateless, header `mcp-session-id`, RFC 9728 protected-resource metadata для автодискавери авторизации клиентами, протокольные ревизии 2025-11-25/2026-07-28, legacy-SSE, extensions: Tasks, Subscriptions, elicitation/re-auth, file upload `[ФАКТ]`.

**Аутентификация (4 стратегии, routes/mcp-gateway/utils.ts:2427)**: внешний IdP JWT по per-agent JWKS → платформенные токены/сервисные аккаунты → workload-OIDC федеративные → OAuth scope `mcp`. **On-Behalf-Of**: Entra OBO со стратегией «identity агента → override-client сервера → exchange-client IdP» (services/identity-providers/enterprise-managed/exchange-strategies/entra-obo-strategy.ts:36), плюс RFC 8693 и Okta. Rate-limiting с admission-пулами (services/mcp-gateway-rate-limit.ts:171).

**Реестр — три сущности** `[ФАКТ]`:

- `internal_mcp_catalog` — **определение сервера** (shared): serverType local|remote|builtin|app|desktop_mcp, localConfig (command/args/image/transport), userConfig, oauthConfig, awsIamConfig, scope personal|team|org, environmentId, замороженный `deploymentName` (переименование не осиротит Deployment), `clonedFrom`-линейность, approval-гейт образа;
- `mcp_server` — **инсталляция** (per-caller): секреты, environmentValues, статусы установки, oauth-refresh-телеметрия, hibernationMode;
- `tools` — **снапшот инструмента** (уникальность `(catalogId,name)`): namespaced `prefix__rawName`, кэшированная input-schema, `delegateToAgentId` (агент-как-инструмент).

**Синхронизация**: инструменты **не фетчатся лениво** — они синхронизированы в Postgres (`reloadToolsForServer`, services/mcp-reinstall.ts:613) и пересинхронизируются по `notifications/tools/list_changed` с 1-секундным coalescing-окном (services/mcp-tools-list-changed.ts); live-сервер касается только `tools/call`.

**Динамическое подключение — центральная находка** `[ФАКТ]`:

- `tool_exposure_mode: search_and_run_only` (schemas/agent.ts:193) — `tools/list` показывает **только `search_tools` + `run_tool`** (+ meta/ask_user/approval/UI-инструменты с выделенными UI-контрактами; фильтр routes/mcp-gateway/utils.ts:2900-2947);
- `search_tools` (archestra-mcp-server/search-tools.ts:244): keyword/regex-ранжирование по именам/описаниям/аргументам, **макс. 20 результатов**, пагинация, подсказки по непарным терминам; оценка токен-стоимости каждого инструмента (services/mcp-tool-token-estimate.ts);
- **компактные сигнатуры** вместо полной JSON-Schema: `name<!|?>:type` в одну строку, enum ≤20 значений, вложенные объекты ≤2 уровней, `…`-эллипсис (:145-170); полная схема — только в ошибках валидации `run_tool`;
- **`tool_search_texts`** (schemas/tool-search-text.ts:11-19): LLM-сгенерированные поисковые ключевые слова, **ключ = definition_hash** — при изменении определения текст просто перестаёт матчиться и перегенерится через task-queue; при неудачной регенерации подаётся последний хороший (fail-soft);
- `run_tool` (run-tool.ts:55-69,233): точная диспетчеризация по имени, short-name recovery, repair слабых моделей (обёрнутые аргументы), запрет рекурсии search/run;
- **per-call доступ**: Auto-режим исполняет любой инструмент пользователя без записи в агента (dynamic-tools.ts:30-41,52-107); гейты на каждый вызов: настройка агента + идентичность пользователя + видимость каталога + per-tool RBAC + exclusions + conversation-toggles + guardrails.

**Ответы на вопросы Части 3**: (1) **да**, большая библиотека инструментов/MCP-серверов/навыков живёт отдельно от агентов (tools висят на catalog-items, не на агентах) и подключается динамически per-call `[ФАКТ]`; (2) **да**, архитектура переносима: в OpenCode Desktop — напрямую (OpenCode = MCP-клиент: подключите MCP-шлюз Archestra как один MCP-сервер и получите весь каталог через 2 мета-инструмента; либо портируйте паттерн search/run в собственный tool-слой), в SuperAgents OS — паттерном (Registry-сервис поверх Dexie); (3) сравнение режимов:

| Ось              | Статическое (config-time)                                | Динамическое (runtime)                                   |
| ---------------- | -------------------------------------------------------- | -------------------------------------------------------- |
| Инструменты      | `agent_tools` + pinned `mcpServerId`; Manual-режим шлюза | `access_all_tools` + search_tools/run_tool; Auto-режим   |
| Дискавери        | полный tools/list                                        | 2 мета-инструмента, keyword+LLM-словарь                  |
| Denylist         | неприменим                                               | `agent_excluded_tools`                                   |
| Креды            | `static` pinned install                                  | `dynamic` (resolve-at-call) / `enterprise_managed` (OBO) |
| Навыки           | `agent_skills`                                           | `access_all_skills` + list_skills/load_skill             |
| Per-conversation | —                                                        | `conversation_enabled_tools`                             |

**Навыки** `[ФАКТ]`: формат — **SKILL.md по спецификации agentskills.io** (skills/parser.ts); хранение Postgres + опциональный Git-синк; **content-addressed публикация**: канонический frontmatterBlob + sha256-digest, устаревание enforce'ится DB-триггером (миграция 0407, schemas/skill.ts:54-90); append-only `skill_versions`; активация — XML-блок `<skill_content>` + инструмент `load_skill` (mount в песочницу по касанию); skills-расширение MCP `io.modelcontextprotocol/skills` с `skill://` URI и digest'ами (SEP-2640, routes/mcp-gateway/skills.ts:27-48); маркетплейс = встроенный git-http-сервер + share-ссылки (sha256-токен); навыки внешних MCP-серверов — только discovery-метаданные (байты остаются на источнике, caps 5000 навыков/64KB frontmatter); `agentName`-колонка позволяет активации **делегировать другому агенту** вместо загрузки в контекст (schemas/skill.ts:122).

---

## 7. Security и Governance (Часть 4)

**RBAC** `[ФАКТ]`: каталог ~30 ресурсов × действия (admin/editor/member/platformAdmin + кастомные роли), правило **без эскалации** — `findUngrantablePermissions`: выдать роль может только держатель всех её прав (shared/access-control.ts:223-244); права проверяются **из БД на каждый запрос** (не из куки), API-ключи действуют по живым правам владельца (auth/better-auth.ts:326-334); object-level ACL — ScopedResourceSchema на 20+ типов объектов (EE); member не видит политику guardrails, но она к нему применяется.

**Lethal Trifecta** (docs/pages/agents/guardrails/index.md:27-44): приватные данные + недоверенный контент + способность выводить данные. Реализация — **OpenAPPA**: политики TOML, метки **trust × audience** на сессию, у каждого инструмента `delta` (как меняет метку) и `requires` (какая нужна); метки только ужесточаются; движок работает **вне LLM-цикла** — «инъекция не может изменить его решения»; Rust-ядро openappa-rs + 122 файла TS-интеграции; режимы Off/Observe/Enforce; ремеди: human-approval / sanitizer / attest-schema (жёсткий JSON-ответ сабагента) / accept-restrictions; credential-scoping через `[credentials]`-биндинги (openappa/declarations.ts). Гейт: EE (>30 юзеров платно).

**Остальное** `[ФАКТ]`: better-auth (OIDC+SAML SSO с domain-verification и 10 IdP, API keys, 2FA, OAuth-провайдер для MCP); шифрование контента — AAD-привязка шифротекста к `<table>.<column>` (пересадка между колонками невозможна), HKDF, двухключевая ротация, **fail-closed boot-гейт** с canary-строками (content-encryption/guard.ee.ts:38-70); encrypted-chat честно «НЕ end-to-end» (encrypted-chat.ts:15-27) `[ОГОВОРКА]`; секреты: DB AES-256-GCM по умолчанию / Vault (EE, без лицензии молча падает в DB с warning); песочница: unprivileged-поды, digest-pinned образ (pip отключён шимом → uv --require-hashes), **deny-all ingress** + per-env egress-политика с авто-выбором провайдера (plain/Cilium/GKE-FQDN/AWS, k8s/code-sandbox/network-policy.ts:62); gVisor/Kata — опционально через runtimeClassName; **привилегированные Agent-Runtime-поды — документированная дыра** (manifests.ts:383-397) `[ОГОВОРКА]`; аудит: ~200 событий, before/after-снапшоты, IP, impersonator, OTLP-экспорт в SIEM; retention-окна — EE-only, fail-closed при конфигурации без лицензии.

**Что фактически реализовано vs заявлено**: SSO/RBAC/OpenAPPA/audit/OTel — реально; консолидированной threat-model-страницы нет (только разрозненные оговорки), sandbox-escape-риски формально не перечислены. «Enterprise-grade» — с тремя оговорками: EE-гейтинг сужает OSS-поверхность, песочница — поды без kernel-изоляции, дыры документированы, но не формализованы `[ФАКТ]`.

---

## 8. Observability (Часть 5)

`[ФАКТ]` **Трейсы**: OTel NodeSDK + Fastify-инструментация; спаны HTTP, **LLM-вызовов (GenAI semconv, захват промптов ≤10 KB)**, **MCP-вызовов** (атрибуты `mcp.blocked`/`mcp.blocked_reason`), OpenAPPA-диспетчеризации; OTLP-экспортёр, Sentry-процессоры. **Метрики**: Prometheus на **отдельном порту** с auth-хуком (server.ts:482-497); 17 доменных модулей: `llm_proxy_request_duration_seconds`, `mcp_tool_calls_total`/duration/размеры, agent-run, task-queue, limit, rag, sandbox, skill, `openappa_hook_dispatches_total`, `openappa_yells_total`. **Логгирование**: каждый LLM-запрос — строка в `interactions` с полным токен-учётом (включая cache read/write) и атрибуцией по пользователю; `interaction_session_heads` — проекция «новейший на сессию» для дешёвой пагинации. **Waterfall-UI**: frontend/src/app/llm/logs/[id]/_parts/request-waterfall.tsx — каждый LLM-запрос сессии и его MCP-вызовы на одной временной шкале; guardrails-вкладка логирует «yells» (инъекционные отчёты) с состоянием резолюции. **Аудит-UI**: Logs → Audit с before/after и impersonator.

**Может ли служить центром наблюдения за группой автономных агентов?** Частично `[ПРЕДЛОЖЕНИЕ на основе ФАКТ]`: агенты, чей LLM-трафик идёт через proxy, а tool-трафик — через MCP-шлюз, наблюдаемы полностью (токены, стоимость, вызовы, спаны, guardrails); агенты **вне** Archestra невидимы. Собираемые данные: стоимость/токены по 9 осям разреза (креденшл/команда/агент/модель/провайдер/человек/приложение/навык/MCP-сервер), полные tool-call-аргументы/результаты (mcp_tool_calls), execution-таймлайны, guardrail-решения, аудит-события — т.е. достаточная база для последующего анализа/обучения/улучшения промптов и политик.

---

## 9. Memory и Knowledge (Часть 6)

`[ФАКТ]` **Памяти агента НЕТ**: ни facts-store, ни семантической/эпизодической памяти, ни пер-агентных предпочтений (grep подтверждает отсутствие memory-таблиц). Полный инвентарь персистентности: (1) история чата + todoList/artifact на конверсацию; (2) компакции как first-class строки (conversation_compactions: summary, граница по message-id, провайдер/модель, токены до/после); (3) орг-RAG; (4) файлы workspace на PVC; (5) transcripts прогонов + interactions-лог.

**RAG-пайплайн** (полный, зрелый): 18 коннекторов (Jira, Confluence, GitHub, GitLab, ServiceNow, Notion, SharePoint, Drive, Dropbox, OneDrive, Asana, Linear, Outline, Salesforce, web-crawler, Perforce, M-Files + file_upload) → единая воронка chunk-and-store → чанкинг chonkie RecursiveChunker + tiktoken, **parent/child двухпроходное индексирование** (родительские пассажи перерезаются на детей с parentIndex — ребёнок не пересекает границу родителя, родитель восстанавливается точно) → **contextual headers** (Anthropic-style, best-effort) → эмбеддинги per-org-моделью (7 провайдеров, 6 размерностей в kb-chunk.ts:71-76) → хранение **pgvector в том же Postgres** (единственный рантайм-бэкенд; внешний индекс — контракт на будущее с построчной верификацией) → retrieval: **LLM query expansion** (семантическая + keyword-полоса, детект «самого свежего») → vector-полоса ∥ keyword-полоса (**portable BM25 в SQL из статистических таблиц**, websearch_to_tsquery per ftsLanguage, ts_rank-fallback) → RRF k=60 внутри / k=50 между полосами с весами → parent-dedup → rerank (LLM structured / native Cohere) → child→parent resolve → neighbor expansion → цитаты `documentId#chunkIndex` + quote-verification. Полосный timeout: одна полоса упавшая — выбрасывается, результаты сливаются (query.ts:678-694). **Подключение к агенту**: авто-инжект инструмента `query_knowledge_sources` + одна строка в системный промпт (services/knowledge-search-instruction.ts) — не «заливание» контента, а инструмент.

**Управление контекстом** (переносимо в браузер): cross-turn компакция (порог 0.8 окна, хвост 25% verbatim ≤20k, persisted), **per-step guard** (prepareStep: капа гигантских tool-результатов + компакция префикса в LLM-резюме при переполнении на любом шаге цикла, при этом полный transcript сохраняется; калибровка плотности чар/токен по фактическим шагам), контекст-overflow retry (см. §5).

**Интеграция с Wiki-Brain / Knowledge Graph / долговременной памятью SuperAgents OS**: прямого аналога для заимствования нет — переносимы **паттерны retrieval** (RRF-гибрид с portable-BM25-статистиками, query expansion, parent/child-чанки, contextual headers, цитирование+верификация цитат) в существующий Wiki-Brain (у OS уже есть BM25 и embeddings в aios-wiki-brain — Archestra добавляет второй порядок фьюжна, полосную деградацию, rerank-ступень); и **механика компакции/guard'ов** в assistant-service (бюджет 12 000 символов сегодня — первый-fit; guard из Archestra даст и mid-turn защиту) `[ПРЕДЛОЖЕНИЕ]`.

## 10. Анализ исходного кода (Часть 7)

`[ФАКТ]` **Структура**: корень = `platform/` (продукт: backend, frontend, archestra-rs, archestra-cli, helm, e2e-tests, docker_images, benchmarks), `ai-labs/` (Rust-бенчмарк archestra-bench, вне production), `mcp-catalog/` (данные витрины сайта: 876 манифестов), `migration-kit/`, `docs/pages/` (документация в-repo), `vex/` (OpenVEX). **Слои backend** (platform/backend/src): routes (358 файлов, 142 группы) → services/agents/k8s/openappa/task-queue → models/ (~1 файл на Drizzle-таблицу) → database/schemas (248) + migrations (682) → shared-контракты (@archestra/shared: zod, route-table, tool short-names, генерируемый OpenAPI-клиент hey-api). **API**: REST + SSE-чат (AI SDK data-stream) + A2A v1/v2 + MCP (stateless) + WebSocket только для browser-panel; OpenAPI → типизированный клиент.

**Тесты**: 2 147 бэкенд-*.test.ts (387 unit, 16 integration, 8 cluster), 940 фронтенд, 58 Playwright-e2e (chat-стриминг, context-window, knowledge-permission-sync, MCP install/orchestrator, hibernation-сьют api-k8s-hibernation, vault-k8s, SSRF), Rust-тесты в core-крейтах. Покрытие сильнее всего ровно там, где риск: делегирование, компакция, прокси-трансляция, K8s-reconcile/continuation, права.

**Docker/deployment**: docker_images — sandbox_base (digest-pinned Python 3.14/Debian 13, pip→uv --require-hashes, USER 1000, --network=none на тестах образа), agent (harness-образы Claude Code/Codex/OpenCode/Grok/Kimi/Copilot + runtime-contract.md: tmux-сессия, attention-опции, OOM-score 1000, failure-JSON), mcp_server, p4_shim. Helm-чарт **единственная зависимость — bitnami/postgresql 18**; **Redis отсутствует везде**; web+worker Deployment, migration Job, HPA/PDB/ingress; dev — Tilt (kind/OrbStack) или dev-lite.sh без K8s. **Требуемый минимум = PostgreSQL**; K8s нужен только для local-MCP/Agent-Runtime/песочниц; S3/MinIO опционально `[ФАКТ]`.

**Версия/состояние**: 1.5.0-rc.51 (2026-12-06); линия 1.5 с 2026-10-21 (rc.1), 1.4 с 2026-09-08; 403 релиза в CHANGELOG, каждый с PR-номером и хешем. Темы 1.4/1.5: Agent Runtime (OOM, продолжение хода на потерянном поде rc.50 #11687, A2A-файлы #11689), model pools + auto-routing LP (router-core), rooms, log-archive в blob (rc.51), Slack burst-coalescing, guardrails/OpenAPPA review UX `[ФАКТ]`. Миграции 0000→0682 — экстремальная скорость схемы; server.ts 1723 строк и config.ts 4554 строки — точки технического долга. **Rust-крейты** (archestra-rs): app-runtime-core (оболочка/скан HTML приложений — load-bearing), image-core (безопасное сжатие изображений, анти-bomb — load-bearing), router-core (budget-LP выбор тиров fast/normal/smart — опциональный auto-routing), openappa-rs (guardrail-рантайм, частично EE) — все по паттерну «чистый core + тонкий NAPI» `[ФАКТ]`.

---

## 11. Сравнение с конкурентами (Часть 8)

⚠️ `[НЕ ВЕРИФ.КОНКУР]` — конкурентные строки основаны на общих знаниях о фреймворках на дату отчёта, без свежей проверки их кода в этой сессии; строка Archestra — на проверенном коде. Не выдумываю бенчмарки — их нет.

| Критерий                     | **Archestra** `[ФАКТ]`                                             | Mastra                           | Agno                 | CrewAI          | LangGraph                        | MS Agent Framework     | OpenAI Agents SDK | Pydantic AI              | AgentTeams     |
| ---------------------------- | ------------------------------------------------------------------ | -------------------------------- | -------------------- | --------------- | -------------------------------- | ---------------------- | ----------------- | ------------------------ | -------------- |
| 1. Agent Runtime             | полный: 7 триггеров, durable-прогоны, поды                         | workflow-рантайм в TS-приложении | лёгкий runtime-класс | процессный      | граф-исполнение                  | инфраструктурный       | тонкий client-SDK | typed-агент-класс        | командный слой |
| 2. Multi-Agent Orchestration | LLM-делегирование (depth 5), self-fork, балансировщик; **нет DAG** | workflow-графы                   | команды/координация  | crew-роли       | **графы состояний — сильнейший** | workflows/агенты       | handoffs          | делегирование ограничено | тимы/роли      |
| 3. Dynamic Tool Discovery    | **search_tools/run_tool + LLM-словарь — сильнейший**               | нет (реестр статичен)            | нет                  | нет             | нет                              | нет                    | нет               | нет                      | нет            |
| 4. MCP Infrastructure        | **шлюз+реестр+K8s-runtime+OBO — сильнейший**                       | клиент                           | клиент               | клиент          | клиент                           | клиент+шлюз-компоненты | клиент            | клиент                   | клиент         |
| 5. Skills Management         | SKILL.md+digest+marketplace+git-синк                               | нет                              | нет                  | нет             | нет                              | нет                    | нет               | нет                      | частично       |
| 6. Memory                    | нет (история+компакции)                                            | векторная память/working         | встроенная memory    | короткая/долгая | checkpoint-store                 | нет своей              | нет своей         | нет своей                | частично       |
| 7. Knowledge/RAG             | полный пайплайн (18 коннекторов, hybrid RRF, rerank)               | встроенный RAG                   | KB-компонент         | KB-инструменты  | внешние                          | внешние                | file-search       | внешние                  | частично       |
| 8. Permissions/Governance    | **RBAC+ACL+OpenAPPA+audit — сильнейший**                           | нет                              | нет                  | нет             | нет                              | частично (Entra)       | нет               | нет                      | нет            |
| 9. Observability             | OTel+Prometheus+waterfall+interactions                             | базовая                          | базовая              | базовая         | LangSmith                        | OTel                   | трейсы OpenAI     | Logfire                  | базовая        |
| 10. Durable Execution        | task-level (runs+reconciler+продолжение хода)                      | workflows durable                | нет                  | нет             | **checkpoints — сильнейший**     | Durable-Objects        | нет               | нет                      | нет            |
| 11. Human-in-the-loop        | ask_user+approval-TTL+review-pause                                 | interrupt-паттерн                | нет                  | human_input     | interrupts — сильные             | нет                    | нет               | нет                      | частично       |
| 12. Extensibility            | сервер self-hosted; SDK нет; плагины = GitHub-репо навыков         | **кодовая — сильнейшая**         | кодовая              | кодовая         | кодовая                          | кодовая                | кодовая           | кодовая                  | кодовая        |
| 13. Self-hosting             | **полный** (docker/helm/dev-lite), но Postgres-обязателен          | в вашем приложении               | в приложении         | SaaS+lib        | в приложении                     | Azure-центрично        | SaaS-центрично    | в приложении             | SaaS           |
| 14. Integration Complexity   | высокая (сервер, БД, при желании K8s)                              | средняя                          | низкая               | низкая-средняя  | средняя-высокая                  | средняя                | низкая            | низкая                   | средняя        |

**Archestra лучше**: MCP-инфраструктура и dynamic tool discovery (уникально), governance/audit, skills-менеджмент, self-hosted полнота, observability домена LLM/MCP-вызовов. **Хуже**: нет DAG/workflow-языка (LangGraph, Mastra), нет пер-агентной памяти (Mastra/Agno/CrewAI), нет SDK для встраивания (это продукт, не библиотека — инверсия всех остальных), интеграционная сложность сервера. **Иначе**: делегирование как инструменты вместо ролей/графов — дешёвый и правдоподобный дизайн, но без гарантий структуры; durability — на уровне задачи, а не шага (LangGraph checkpoint'ит шаги).

---

## 12. Возможности для SuperAgents OS (Часть 9)

**Контекст соблюдён**: рекомендую ТОЛЬКО паттерны/механизмы в существующем стеке (Kernel→Services→Panels, EventBus, Dexie, DI); **никаких PostgreSQL/NestJS/Prisma/Redis/Socket.io/BullMQ не требуется** — все идеи ниже ложатся на Dexie+EventBus+Web Crypto, а K8s-механики сознательно не переносятся `[ПРЕДЛОЖЕНИЕ]`.

**10 архитектурных идей** (проблема → механизм → как работает → изменения в OS → проверка → приоритет):

1. **Прогрессивная загрузка инструментов (search_tools/run_tool)** — проблема: рост каталога MCP/инструментов раздувает промпт агента; механизм: tool_exposure_mode + 2 мета-инструмента + компактные сигнатуры (search-tools.ts:145-170); в OS: CapabilityService-обёртка над существующим tool-executor: имя/описание/сигнатура в Dexie, `search_tools` ранжирует keyword+совпадения, `run_tool` диспетчеризует через t-code/t-mcp-гейты; проверка: промпт агента ≤2 мета-инструментов при 200+ инструментах в реестре; **высокий**.
2. **LLM-словарь поиска инструментов по definition_hash** — проблема: имена инструментов не матчат запросы пользователя; механизм: tool_search_texts (schemas/tool-search-text.ts:11-19); в OS: фоновая задача генерирует keywords при регистрации/изменении определения, деградация — последний хороший текст; проверка: поиск по неявным формулировкам находит инструмент; **высокий**.
3. **Делегирование как инструменты (agent__slug + self-fork тиры)** — проблема: мультиагентность OS (debate/qa-agent) без единого интерфейса; механизм: delegation.ts:213-312 + цепочка depth/cycle-гвардов; в OS: каждый агент топологии = инструмент для ассистента (у OS уже есть sub-agent-service.ts:47-114, добавка — цепочка и тир-форк fast/smart по модели); проверка: ассистент делегирует без ручного промпта, глубина обрывается на 5; **высокий**.
4. **Per-step контекст-гвард + компакция** — проблема: бюджет assistant-service 12 000 символов (first-fit) не защищает mid-turn переполнение; механизм: step-context-guard.ts + context-compaction.ts:16-41; в OS: prepareStep-хук в цикле ассистента: капа результатов инструментов, компакция префикса в резюме (LLMRegistry), полный transcript — в cognitiveTraces; проверка: длинный ход не падает по контексту, полный след сохранён; **высокий**.
5. **Context-overflow retry** — проблема: отказ провайдера по длине в середине цикла = потерянный ход; механизм: context-overflow-retry.ts:38-83 (парсер ошибок + лестница обрезки); в OS: обёртка над LLMRouter-вызовом с retry на провайдерных форматах ошибок; проверка: инжект переполнения → ход продолжается; **средний**.
6. **Content-addressed digest навыков + DB-триггер устаревания** — проблема: у OS три несведённые скилл-модели без версионной целостности; механизм: skills sha256-digest (schemas/skill.ts:54-90); в OS: canonical frontmatter + digest в Dexie skills, событие устаревания в EventBus, активация через load_skill с mount-on-touch; проверка: правка SKILL.md помечает устаревание; **высокий**.
7. **Trust×audience метки для tool-вызовов (мини-OpenAPPA)** — проблема: t-search/t-code гейты бинарны, нет отслеживания «прочитал из веба → отправил наружу»; механизм: метки trust/audience, только ужесточение, delta/requires на инструмент (openappa/trust-audience.ts); в OS: label-поле в контексте прогона + таблица правил инструмента, детерминированная проверка в tool-pipeline перед исполнением (не LLM!); проверка: инжекция в веб-странице не переключает метку; **высокий** (ядро Lethal-Trifecta-защиты, port ~200-400 строк).
8. **Durable-runs журнал + reconciler** — проблема: перезагрузка вкладки/браузера теряет ходы; механизм: agent_runs + reconciler (reconciler.ts:24-108); в OS: Dexie-журнал прогонов (статус, модель, лимиты, целевой контакт), on-start «re-adopt» незавершённых, продолжение из transcript; проверка: kill-вкладку mid-ход → восстановление; **средний**.
9. **Иерархический RBAC с правилом без эскалации** — проблема: права OS сегодня — режимы read-only/guarded/workspace/full; механизм: grants=Resource:Action, findUngrantablePermissions (access-control.ts:223-244); в OS: расширение PermissionService (не сессия — Dexie на каждый запрос), кастомные роли с замороженными снимками; проверка: выдача роли с правом, которого нет у выдающего, — отказ; **средний**.
10. **Прогрессивная загрузка сабагентов** — проблема: 10+ агентов в промпте ассистента; механизм: progressiveSubagentLoading (agent.ts:272) — пиры скрыты из списка, доступны через search/run; в OS: поверх №1, каталог агентов как инструменты; проверка: агент находит исполнителя поиском; **средний**.

**Перенос без изменений**: компакция-контракт, формула digest, лестница обрезки, label-правила, RBAC-инвариант. **С адаптацией**: search_tools (Dexie вместо Postgres-FTS; лёгкий JS-BM25 или бинарный поиск по keywords), reconciler (вкладки вместо подов), OpenAPPA-мини (без TOML — zod/JSON-правила). **Не переносить**: K8s-Sandbox-контроллер, hibernation, ChatOps-провайдеры, LLM-proxy (у OS свой LLMRegistry + провайдерная модель), helm/enterprise-гейтинг (не нужен внутреннему продукту).

**Отдельные сервисы OS**: Verification-смежное из прошлого отчёта не трогаем; здесь — **CapabilityRegistryService** (инструменты+навыки+агенты в одной Dexie-схеме с digest/versions/keywords), **ContextGuardService** (компакция+гвард), **TrustLabelService** (политики вызовов).

**Внешний runtime/control plane?** **Для OpenCode Desktop — да, сегодня**: Archestra умеет (а) быть провайдером через LLM-proxy (opencode провайдер с URL/ключом), (б) быть единственным MCP-сервером для OpenCode через MCP-шлюз (один URL → весь каталог инструментов с search/run и правами). Это сценарий «внешний control plane» без изменения OpenCode `[ФАКТ-основа]`. **Для SuperAgents OS — нет**: OS — браузерная локальная система, тянуть сервер Postgres ради неё противоречит её природе; Archestra может быть лишь опциональным federation-хабом (A2A-вызовы наружу), а не фундаментом.

**Интеграция без потери независимости**: все 10 идей — паттерны в Kernel/Services OS; ни одна не требует внешнего процесса. Единственная внешняя точка — опциональный A2A-мост (OS уже имеет .opencode-интеграции) и опциональное подключение Archestra как MCP-источника, если команда решит развернуть его отдельно `[ПРЕДЛОЖЕНИЕ]`.

**Усиление OpenCode Desktop**: (1) progressive tool loading — если OpenCode-плагин экспонирует t-search-каталог OS как search/run-инструменты, клиентский контекст перестаёт расти с числом навыков; (2) digest-навыки: каталог SKILL.md OS проверяет устаревание по sha256 (конвергенция с выводами отчёта по 100x — там stamp/validate, тут digest-триггер); (3) trust-метки для t-mcp/t-code.

---

## 13. Архитектура общей библиотеки навыков и инструментов (Часть 10)

**Главный вопрос ТЗ: как дать агенту тысячи навыков/инструментов, не грузя их в контекст и не назначая навсегда?** Ответ Archestra, подтверждённый кодом `[ФАКТ]`: **двухуровневый реестр + два мета-инструмента + дайджесты**. Проекция на SuperAgents OS `[ПРЕДЛОЖЕНИЕ на основе ФАКТ-механики]`:

```mermaid
flowchart LR
    subgraph LIB["Общая библиотека (Dexie, отдельная от агентов)"]
        REG["CapabilityRegistry: skills (SKILL.md+digest),<br/>tools (name+compactSignature+definitionHash),<br/>mcp-источники, agents-as-tools"]
        KWD["Поисковый слой: keywords (LLM, по definitionHash)<br/>+ BM25/векторный индекс"]
        VER["Версии: append-only версии, tags, compatibility,<br/>scope: personal|team|org"]
    end
    subgraph AG["Агент (любой)"]
        PR["Системный промпт: 2 мета-инструмента<br/>search_tools / run_tool + список_навыков_описания"]
        L1["load_skill: по касанию,<br/>mount-on-demand"]
    end
    PR -->|"1. search_tools(запрос)"| KWD
    KWD -->|"2. ≤20 компактных карточек"| PR
    PR -->|"3. run_tool(name, args)"| REG
    REG -->|"4. гейты: RBAC+trust-labels+исключения"| EXEC["Исполнение: t-code/t-mcp/sandbox"]
    PR --> L1
    L1 -->|"digest проверка"| REG
```

**Реестры**: SkillsRegistry (SKILL.md-тела в Dexie, sha256-canonical-digest, доступ через `load_skill`, mount-on-touch — тело грузится ТОЛЬКО при активации); MCPRegistry (подключения: URL/транспорт/креды в Web Crypto/secrets-стор; снапшоты инструментов: name+rawName+schema+definitionHash, пересинхронизация по событию list_changed); ToolRegistry (union: встроенные t-инструменты OS + MCP + агенты как инструменты); AgentCapabilityRegistry (для каждого агента: Auto/Custom-режимы accessAll*/явные списки + exclusions; ничего не «устанавливается навсегда» — гранты это строки Dexie). **Версионирование**: append-only версии + текущий указатель; **совместимость**: поле compatibility (по типу agentskills.io/100x stamp — конвергенция с прошлым отчётом); **зависимости**: объявляются в frontmatter, резолвятся при mount; **метаданные**: description (для активации), tags, scope, coût-оценка токенов; **условия доступа**: grants (Resource:Action) + trust-label requires; **динамическое подключение**: per-call resolve (гейты на каждый вызов, состояние не пишется в агента); **отключение после выполнения**: инструменты stateless — реестр ничего не держит после call; навесы навыков сбрасываются по концу хода; **повторное использование**: одна запись библиотеки — сколько угодно агентов, гранты решают.

**Почему это работает в браузере**: все тяжёлые части Archestra (pgvector-FTS, K8s) не нужны — на 10³-10⁴ инструментов достаточно keyword-BM25 (у OS уже есть BM25 в wiki-brain — реюз) + LLM-keywords; полнотекстовый индекс Dexie покрывает остальное `[ПРЕДЛОЖЕНИЕ]`.

---

## 14. Ограничения и риски (Часть 11)

`[ФАКТ]` **Архитектурные**: монолитный server.ts (1723 строки) + config.ts (4554 строки, env-only без файлового слоя); no-plugin-API (расширение = форк); монолит Fastify, не микросервисы; делегирование без DAG — структура не гарантирована; межагентный контекст — строка. **Развёртывание**: minimum = Postgres + Node (dev-lite), но весь K8s-контур (Agent-Runtime, local-MCP, песочницы, hibernation) требует кластера; Tilt-стек нетривиален (merge-queue, dev-VM). **Ресурсоёмкость**: worker+web, EmbEdding-батчи, MCP-поды на каждый local-сервер (без EE-hibernation они не засыпают); на 30+ пользователей начинается платный контур. **Внешние зависимости**: только Postgres обязателен; LLM/MCP/коннекторы — по использованию; Sparkpost и пр. не требуются. **Vendor lock-in**: умеренный — данные в Postgres (Drizzle-схемы открыты), но no-exit-пути для conversations/skills в форматах конкурентов; export есть не везде; migrations-kit частично закрывает (не верифицировано детально). **Безопасность**: см. §7 — guardrails и шифрование в EE-контуре; sandbox без kernel-изоляции; privileged-прогоны документированы. **Масштабирование**: Postgres-очередь вместо Redis — ок до средних нагрузок; mcp_tool_calls/interactions растут без GG (retention — EE, по умолчанию выключен!); полная таблица аналитики на каждой странице нагрузочна. **Поддержка**: кодовая база огромна (12K файлов), 682 миграции, RC-каденция — догонять форку сложно. **Open-source vs платное**: AGPL-3.0 (копилефт — для внутренних продуктов ок, для SaaS на его базе — вопрос юристам); всё перечисленное в §7-EE; pricing-доки вынесены на сайт. **Честные отсутствия**: нет памяти агента, нет DAG, нет workflow-SKD, нет promote-endpoint, «K8s-operator» — in-process менеджер, «два инструмента» — упрощение `[ФАКТ]`.

---

## 15. Рекомендованная стратегия интеграции (Часть 12)

**Сценарий A — Archestra как внешняя инфраструктура** (OpenCode/Desktop-контур; OS не трогаем): сложность **низкая** (дни): развернуть helm/dev-lite, подключить LLM-proxy как провайдер OpenCode + MCP-шлюз как MCP-сервер (один URL на весь каталог), настроить connection-setup для Claude Code/Cursor. Зависимости: Postgres (+K8s только для local-MCP). Преимущества: немедленно — governance/audit/токены/guardrails без единой строки кода. Недостатки: внешний сервер, AGPL-рамки, <30-пользовательский порог. Расширение: A2A-фронтир для OS-агентов. Риски: приватность (промпты через шлюз), EE-гейты. **Порядок**: dev-lite → proxy-провайдер → MCP-шлюз → пилотная команда.

**Сценарий B — заимствовать паттерны внутрь SuperAgents OS**: сложность **средняя** (4-8 недель по §12-списку, ядро №1+№2+№6 ≈ 2-3 недели). Зависимости: ноль внешних. Преимущества: сохраняет независимость OS (EventBus/Dexie/DI), решает проблему масштаба навыков и контекста нативно; каждая идея автономно тестируема. Недостатки: это дизайн по мотивам, не код-реюз (лицензия не обязывает — мы не копируем код, переносим механику; если копировать дословно JS-фрагменты — AGPL копилефт, поэтому реализуем заново). Риски: перестроить Catalog OS поверх трёх существующих скилл-моделей — миграция. **Порядок**: №1 search/run → №2 keywords → №6 digest → №4 context-guard → №7 trust-labels → №3 delegation → №8-№10.

**Сценарий C — гибрид**: A для команды OpenCode-пользователей + B для OS-ядра; между ними — A2A/MCP-федерац­ия. Сложность **средняя+** (обе части, плюс мост). Преимущества: быстрый выигрыш + стратегическая независимость; OS-каталог может позже сам стать MCP-сервером для Archestra. Недостатки/риски: два источника правды для инструментов, двойная эксплуатация. Порядок: A (недели) и B-спринт-1 параллельно.

**Рекомендация: B как основа, A как опциональный эксперимент** `[ПРЕДЛОЖЕНИЕ]`. Обоснование: главная ценность Archestra для OS — паттерны (прогрессивная загрузка, digest-реестр, trust-метки, компакция), все они реализуемы в существующем стеке без серверов и лицензионной нагрузки; сценарий A не масштабируется на OS-пользователей (браузерная природа) и создаёт операционную зависимость, но полезен как живой референс и как control plane для OpenCode-контура команды. C — после того, как B-ядро (#1/#2/#6) заработает: федерация станет дешёвой.

---

## 16. Roadmap экспериментов

1. **E1 (1-2 дня, высокий)**: прототип CapabilityRegistry в OS: 50 инструментов/30 навыков в Dexie, промпт ассистента = 2 мета-инструмента; метрика — точность поиска ≥90% на 20 запросах, размер промпта константен.
2. **E2 (2-3 дня)**: LLM-keywords по definitionHash; A/B поиск с/без на неявных формулировках.
3. **E3 (2-3 дня)**: digest-навыки + load_skill mount-on-touch; проверка устаревания по правке.
4. **E4 (3-5 дней)**: context-guard в ассистенте: инжект длинного хода; метрика — отсутствие context-ошибок, полный след в cognitiveTraces.
5. **E5 (3-4 дня)**: мини-OpenAPPA: trust-метки на 5 типовых инструментах OS; инжекция в веб-контент не меняет решений.
6. **E6 (1 неделя)**: делегирование agent__slug + depth-5 + self-fork в существующем sub-agent-service.
7. **E7 (опционально, 2-3 дня)**: Archestra dev-lite в песочнице; подключить её MCP-шлюз к OpenCode Desktop; замерить удобство (один URL, права, метрики) — данные для решения по сценарию A.
8. **E8 (после E1-E5)**: durability-журнал прогонов + восстановление после перезагрузки вкладки.

---

## 17. Таблица конкретных файлов и модулей

`[ФАКТ]` Все пути от корня `archestra/`: **Ядро исполнения**: platform/backend/src/server.ts:848,1504,1714; agents/agent-run-stream.ts:34,90; agents/a2a-executor.ts:95,264,296-321,576-589,692-695,706-733,783-788; agents/step-context-guard.ts; agents/context-overflow-retry.ts:38-83; agents/subagent-tiers.ts:22-56; agents/chatops/chatops-manager.ts:172. **Делегирование/A2A**: archestra-mcp-server/delegation.ts:80,213-312; clients/chat-tool-builder.ts:515; routes/a2a/v1.ts:221, v2.ts:149,367; services/a2a-outbound-client.ts:34-49; agents/a2a/a2a-manager.ts; services/agent-runtime/reconciler.ts:24-108; services/agent-runtime/pod-run.ts:596,674-677,974; k8s/agent-runtime/{manager.ts:933-948, manifests.ts:283-297,383-397,405-418, builtin-sandbox-controller.ts:15-38, warm-pool.ts:226-247}. **MCP**: routes/mcp-gateway/index.ts:125,195-220; routes/mcp-gateway/utils.ts:2427,2900-2947; routes/mcp-gateway/skills.ts:27-48; archestra-mcp-server/{search-tools.ts:100,145-170,244-; run-tool.ts:55-130,233-; dynamic-tools.ts:30-41,52-107,383-412; skills.ts:121-}; services/mcp-reinstall.ts:613-673; services/mcp-tools-list-changed.ts; schemas/{internal-mcp-catalog.ts:37-46,70,80-94,116,152,188,217-230; mcp-server.ts:50,105-119,128-137; tool.ts:74-84,112,130-132; tool-search-text.ts:11-19; agent-tool.ts:7-42; agent-excluded-tool.ts:5-11; conversation-enabled-tool.ts}; k8s/mcp-server-runtime/manager.ts:240,276-333,2026-2132; k8s/shared.ts:28-62; services/identity-providers/enterprise-managed/exchange-strategies/{entra-obo-strategy.ts:36; rfc8693-token-exchange.ts}. **Навыки**: database/schemas/skill.ts:24-52,54-90,122-199; skills/{parser.ts, skill-activation.ts:15-28, skill-catalog-prompt.ts, built-in-skills.ts:103-108,173-400, marketplace/git-http-backend.ts, github-import.ts, mcp-external.ts}; schemas/mcp-catalog-skill.ts:8-24; schemas/skill-share-link.ts:20-. **RAG**: knowledge-base/{connectors/registry.ts:44-90; chunk-and-store.ts:34-115; chunker.ts:55-151,211-246; contextual-retrieval.ts:23-40; embedder.ts:97-127; kb-llm-client.ts:82-131; query.ts:57-58,77-373,493-579,602-622,678-694; query-expansion.ts:27-80; reranker.ts:20-70; RETRIEVAL_BACKENDS.md}; schemas/kb-chunk.ts:33-38,62-140; models/kb-chunk.ts:167-191,379-405,751-808,885-952; archestra-mcp-server/knowledge-management.ts:363-377,547-830; services/knowledge-search-instruction.ts:13-74. **Контекст**: services/context-compaction.ts:16-41; routes/chat/compaction/compact-messages.ts:74-223,463-464; schemas/conversation-compaction.ts:12-33; shared/chat.ts:52; routes/chat/context-trimming.ts:81-280. **Security/Governance**: auth/better-auth.ts:118,177-337; auth/idp.ee.ts:20-76; shared/access-control.ts:18,95-271,223-244; shared/resource-permissions.ts:4; auth/permission-gated.ts:16; openappa/{service.ts:193,208,769; trust-audience.ts; policy-text.ts; hitl-review.ts:201-216; remedies.ts; batteries.ts; command-normalization.ts:12}; content-encryption/{index.ee.ts:14-33; guard.ee.ts:38-70; encrypted-chat.ts:15-27}; secrets-manager/{index.ts:44-70; vault.ee.ts:26}; utils/crypto.ts:11,44,269; enterprise-tier.ts:7-57-71,114-116; middleware.ts:22-79; data-retention/license-gate.ee.ts:19; k8s/code-sandbox/{pod-backend.ts:27-37; network-policy.ts:62; manager.ts:787-794}; docker_images/sandbox_base/Dockerfile:35-127; k8s/capabilities.ts:17. **Observability**: observability/tracing/{sdk.ts:144; llm.ts:75; mcp.ts:60; openappa.ts:47; attributes.ts:129-130}; observability/metrics-registration.ts:18,40-72,41-60; observability/metrics/{llm-proxy.ts:7; mcp.ts:79-103; openappa.ts:34-45}; middleware/audit-log-hook.ts:38; types/audit-log.ts:16-255; observability/audit-log-export.ts; models/interaction-session-head.ts:7-13; schemas/interaction.ts:303-343; frontend/src/app/llm/logs/[id]/_parts/{request-waterfall.tsx; ran-on-strip.tsx; guardrails-context.tsx}. **Инфра**: task-queue/task-queue.ts:12-56; config.ts:266-274,1262-1310,3522-3528,3668-3698,4024-4050,4455-4489; helm/archestra/Chart.yaml (bitnami/postgresql 18.0.8); Tiltfile:1-90; docker_images/agent/{README.md; runtime-contract.md}; archestra-rs/{app-runtime-core/src/lib.rs:1-22; image-core/src/lib.rs:1-30; router-core/README.md:1-50; openappa-rs/README.md:1-40}; ai-labs/README.md:1-14; vex/openvex.json; mcp-catalog/README.md; routes/archestra-catalog-proxy.ts; platform/shared/route-table.ts; LICENSE.md:3-27.

---

## 18. Первоисточники

`[ФАКТ]` **Исследованный checkout**: github.com/archestra-ai/archestra, HEAD `d3cc4ff` (2026-12-12 08:11 UTC), v1.5.0-rc.51, клон в /home/z/my-project/repo-archestra/archestra; LICENSE.md (AGPL-3.0 + LicenseRef-Archestra-Enterprise, правила резолюции :3-27), LICENSE_AGPL, LICENSE_ENTERPRISE, NOTICE — отсутствует; README.md (позиционирование «Secure AI Platform»); platform/CHANGELOG.md (403 релиза); platform/package.json, backend/frontend package.json (версия 1.5.0-rc.51, стек). **Документация в-repo**: docs/pages/{get-started, mcp/{index.md,servers/{adding.md,self-hosted.md}, gateway.md}, agents/{index, guardrails/index.md, runtime/index.md, skills}, admin/{identity/okta.md, entra-obo.md, scim.md, workload-identity.md, deployment/{secret-storage.md, verify-releases.md}}, insights/{logs.md, usage.md}, chat, knowledge}. **Внешнее**: archestra.ai (сайт/доки/Slack — по README-ссылкам; в этой сессии сайт не открывался, все выводы — из кода и in-repo docs); ghcr.io/archestra-ai/{sandbox-base, agent-*}; agentskills.io/specification (формат SKILL.md); openappa.com (спека guardrail-движка);extensions.agents.x-k8s.io/v1beta1 (Kubernetes Agent Sandbox API); RFC 9728 (protected resource metadata), RFC 8693 (token exchange); @a2a-js/sdk 1.1.0 (A2A-протокол); bitnami/postgresql 18.0.8 (helm). **Конкурентные строки §11** — `[НЕ ВЕРИФ.КОНКУР]` без открытия репозиторьев конкурентов в этой сессии; при необходимости могу верифицировать их код в отдельном прогоне.

**Разграничение честности**: все `файл:строка` — код этой сессии `[ФАКТ]`; ограничения и признания проекта — `[ОГОВОРКА]`; сравнение конкурентов — `[НЕ ВЕРИФ.КОНКУР]`; интеграционные идеи и сценарии — `[ПРЕДЛОЖЕНИЕ]`. Бенчмарков и производственных цифр в отчёте нет — их не существует в источниках, которые я проверял. Ни один байт Archestra, OpenCode или SuperAgents OS не изменён.
