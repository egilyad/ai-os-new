# Pydantic AI v2.79.0: агентные возможности, управление инструментами, durable execution и мультиагентная архитектура

**Глубокое техническое исследование для SuperAgents OS и OpenCode Desktop**
Базовая версия: **v2.79.0** (тег `v2.79.0`, коммит `2f7048f`, 4 декабря 2026). Аудит последующих релизов: v2.80.0 (8 декабря 2026), v2.81.0 (11 декабря 2026). Дата исследования: 12 декабря 2026. Все выводы о коде проверены по клону репозитория `pydantic/pydantic-ai` на теге v2.79.0 (если явно не указана другая версия).

---

## 1. Executive Summary

Pydantic AI к концу 2026 года перестал быть «просто типизированным агентным фреймворком» и стал **четырёхуровневой экосистемой с чёткими границами**: (1) ядро `pydantic-ai-slim` — Agent, модели, toolsets, capabilities, durable-исполнение и MCP-клиент на голом Python + pydantic; (2) `pydantic-ai-harness` — SDK верхнего уровня с ~50 capabilities (Coder, FileSystem, Skills, AskUser, PlanMode, SubAgents, sandbox-провайдеры); (3) `pydantic-ai-pax` — TUI-харнесс «всё есть плагин» (бывший CLAI 2, миграция `.clai/` → `.pax/` подтверждена в коде `paths.py`); (4) внешние durable-движки (Temporal, DBOS, Prefect, Hatchet, Absurd, AWS Lambda) и MCP-серверы. Критически важно: **не всё, что называется «Pydantic AI», входит в базовый пакет** — Harness и Pax ставятся отдельно, а durable-исполнение требует внешнего движка.

Центральные инженерные находки для SuperAgents OS. **Первое** — `ToolAnnotations` (`tools.py:757`): пять опциональных поведенческих полей (`read_only`, `destructive`, `idempotent`, `open_world`, `long_running`), которые **никогда не отправляются модели**, используются capability-системой (например, `long_running=True` автоматически переводит инструмент в фоновое исполнение в `BackgroundTools`) и зеркалируют MCP ToolAnnotations. Это готовый словарь для машиночитаемого Tool Registry с управлением по поведению, а не по имени инструмента. **Второе** — `CapabilityNamespace` (`agent/spec.py:359`): четырёхуровневая ленивая резолюция имён capability (types → names → entry_points → modules → built-in), где `module:attribute`-цели импортируются только при первом использовании имени в спеке, а модель сама подгружает deferred-капабилити (скиллы) через tool `load_capability`, переживающий компакцию. **Третье** — durable-исполнение как плагинная архитектура поверх внешних движков: `durable_unsupported_reason()` у capability, `RunContext.in_flight` (drain/cancel/detach), `HandleDeferredToolCalls` с resume-токенами и durable-ожиданием человеческого ответа. **Четвёртое** — `MCPToolset(tools=...)`: заранее известный список инструментов сервера без подключения при инициализации; сессия открывается лениво при первом вызове.

По безопасности: пять CVE 2026 года затрагивают line V1/V2 до ~2.66.0; **два CVE опубликованы после v2.79.0** — CVE-2026-142788 (CVSS 6.5, раскрытие учётных данных MCP-сервера через производный идентификатор при MCP Apps + AG-UI/Vercel AI; прямые `MCPToolset` и явные идентификаторы не затронуты) и CVE-2026-149781 (CVSS 6.8, pydantic-ai-harness: данные, возвращённые инструментом, могли быть реконструированы в файловые типы по форме — SSRF/чтение s3:// с учётными данными приложения). **Вывод: v2.79.0 нельзя считать безопасной для production без проверки GHSA-mgmv-r532-pg36 и GHSA-985j-fggj-xw7r; целевая версия — не ниже v2.81.0.**

Итоговая рекомендация для SuperAgents OS — **стратегия B с элементами C**: перенести в TypeScript метаданные инструментов (ToolAnnotations-словарь), ленивую резолюцию capability-имён, паттерны durable-чекпойнтов и authority-модель рабочих областей; вынести в опциональный внешний Python-рантайм (pydantic-ai + Temporal/DBOS) только специализированных агентов и тяжёлые durable-задачи, интегрируя их через AgentSpec (YAML/JSON) и MCP — без переписывания ядра SuperAgents OS и без жёсткой связки с одним фреймворком.

---

## 2. Что такое Pydantic AI на самом деле

### 2.1 Семь слоёв, которые нельзя смешивать

Исходный код на теге v2.79.0 разделяется на четыре Python-пакета в одном репозитории плюс внешние движки. Смешение этих слоёв — главный источник ошибочных архитектурных выводов, поэтому привязка каждой возможности к слою даётся всюду ниже.

**Ядро — `pydantic-ai-slim/pydantic_ai/`** (пакет `pydantic-ai-slim`, ставится как `pydantic-ai` с extras). Стандартная библиотека + pydantic + httpx + anyio; 50+ модулей: `agent/` (AbstractAgent, AgentSpec, wrapper), `capabilities/` (AbstractCapability и ~50 встроенных: Compaction, ModelFallback, WebSearch, WebFetch, Thinking, SetToolMetadata, HandleDeferredToolCalls, FileUnderstanding, ImageGeneration и т.д.), `toolsets/` (AbstractToolset, FunctionToolset, filtered/prefixed/deferred/wrapper-обёртки, ApprovalRequiredToolset), `durable_exec/` (адаптеры Temporal/DBOS/Prefect/Hatchet + базовая механика), `mcp.py` (MCPToolset и MCP-протокол поверх FastMCP Client), `workspaces/` (Workspace, AuthorityWorkspace, LocalWorkspace, readonly), `conversation.py` / `conversation_store.py`, `in_flight.py`, `computer_use.py`, `models/`, `providers/`, `ui/`, `realtime/`, `embeddings/`, `common_tools/`. Сюда же — `pydantic_graph` (отдельный пакет) и `pydantic_evals`.

**Harness — `src/pydantic_ai_harness/`** (пакет `pydantic-ai-harness`). «Батарейный» SDK поверх ядра: ~50 capability-пакетов — `coder/` (агент-программист), `file_system/`, `skills/`, `ask_user/`, `plan_mode/`, `subagents/`, `background_tools/`, `code_mode/`, `compaction/` (стратегии), `repo_context/`, `conversation_search/`, `detect_loops/`, `wrap_up_at_limits/`, `approval_reviewer/`, `judge/`, `cdp_browser/`, `browser_use/`, `computer_use/`, `convert_files/`, sandbox-провайдеры (`docker`, `e2b`, `daytona`, `bubblewrap`, `boxd` и др.), durable-движки `absurd/`, `aws_lambda/`, `azure_durable_task/`, `dbos/`, `temporal/`, `prefect/`. Требует отдельной установки; ядро работает без него.

**Pax — `src/pydantic_ai_pax/`** (пакет `pydantic-ai-pax`, beta). TUI-кодинг-агент и интерфейс для произвольных агентов (`pax --agent my_module:agent`): builtin_plugins (coder, coder_recall, coder_skills, planning, detect_loops, compaction, ask_user_menu, github, google_workspace, notion, linear, logfire, notifications и др.), CLI, web-ui, auth (OAuth/PKCE, OpenRouter), модельные настройки. Всё — плагины, включая агент-кодера. Наследие CLAI 2: директория `pydantic-clai2` → `pydantic-ai-pax` с симлинк-миграцией (`paths.py:30 pax_dir`).

**Внешние движки и инфраструктура** — Temporal, DBOS, Prefect, Hatchet, Absurd, AWS Lambda Durable Functions (durable-исполнение), MCP-серверы (через FastMCP Client), model-провайдеры, Logfire (observability; отдельный сервис), Slack-интеграция Pax. Ничего из этого не входит в пакет: движки — отдельные серверы/сервисы.

### 2.2 Ключевые абстракции ядра (по коду)

- **Agent и жизненный цикл.** `Agent` (через `agent/abstract.py`, `agent/wrapper.py`) — декларативная сборка: model, instructions, tools/toolsets, capabilities, deps_type, output_schema, retries, end_strategy. Исполнение — граф из трёх типов узлов (`_agent_graph.py`: UserPromptNode, ModelRequestNode, CallToolsNode) поверх `pydantic_graph`; хуки `wrap_run` / `wrap_node_run` у capability перехватывают узлы. `AgentSpec` (`agent/spec.py:87`) — сериализуемое в YAML/JSON описание агента (model, instructions, capabilities, tool_timeout...), `CapabilityNamespace` — где имена спека резолвятся в классы (раздел 5).
- **Модель.** `Model` + `providers/` (OpenAI, Anthropic, Google, Bedrock, Azure, Vertex, Groq, Mistral, xAI, OpenRouter...), ModelProfile с supported_image_media_types (важно для ConvertFiles), `select_model` / ModelFallback capability, потоковая передача, retry-политики (`_model_request_attempts.py`, NON_RETRYABLE).
- **Dependency injection.** Классическая для pydantic-экосистемы: `RunContext[DepsT]` с типизированным `deps`, проверяемым по `deps_type`; инструменты получают ctx или нет (`takes_ctx`).
- **Structured output.** `output_schema` (TypedDict/BaseModel) → выходные инструменты (output tools); `ToolDefinition.outer_typed_dict_key` из `tools.py`.
- **Инструменты.** `Tool` (`tools.py:401`): name, parameters_json_schema, description, `annotations: ToolAnnotations | None`, `timeout`, `durable: bool | None`, `requires_approval`, `sequential`, `defer_loading`, `ui_visibility`, `metadata`, `tool_kind`. Исполнение — `_tool_execution.py`, менеджмент — `tool_manager.py`.
- **Message history / компакция.** `messages.py` (ModelRequest/ModelResponse + части: ToolReturnPart, RetryFeedbackPart, CapabilityLoadDeltaPart, ToolAvailabilityDeltaPart, CompactionPart...), `post_compaction_window`, capabilities `Compaction`/`NativeCompaction`/`SummarizingCompaction` (harness), `InContextCompaction` — **только с v2.80.0** (#16656).
- **Streaming и события.** EventStreamHandler, `AgentStreamEvent`, CapabilityEvent (namespaced), process_event_stream-capability; realtime-сессии для голоса.
- **Мультиагентность.** В ядре — `Agent.override` (подмена инструмента/модели в run), агент-как-инструмент вручную; полноценный `SubAgents` (DelegationTask, DynamicAgentSpec, SavedTasks, RemoteSubAgent) — в Harness (`subagents/`).
- **Capability-система.** `AbstractCapability` (`capabilities/abstract.py:272`) — единица расширения: toolset-обёртки, инструкции, wrap_run/wrap_node_run, on_event, authority, `durable_unsupported_reason`, from_spec/serialization_name, combine/ordering. Является основой и Harness, и скиллов, и всего перечисленного выше.
- **Расширяемость рантайма.** Точки: capabilities (код), CapabilityNamespace (имена), entry points (`pydantic_ai.capabilities`), AgentSpec (данные), toolsets-обёртки, plugins Pax (интерфейс пользователя).

### 2.3 Чего в ядре нет (частые заблуждения)

В `pydantic-ai-slim` **нет**: кодинг-агента (Coder — Harness), файловых инструментов модели (FileSystem — Harness; в ядре есть только `workspaces` как протокол для capability), скиллов (Skills — Harness, поверх deferred-механики ядра), AskUser (Harness), PlanMode (Harness), песочниц (Harness-провайдеры), durable-движка (только адаптеры; сам движок — внешний), UI (TUI Pax / UI-адаптеры AG-UI/Vercel AI — отдельный слой `ui/`), хранилища сессий (реализации ConversationStore — на приложении; в Harness есть обёртки). Это разделение и есть главный ответ на вопрос «что такое Pydantic AI»: **композируемое ядро с контрактами, поверх которого собран продукт (Harness/Pax)**.

---

## 3. Архитектурная диаграмма

![Слои экосистемы Pydantic AI](mermaid_pydantic_ai/pai1_layers.png)

_Рисунок 1: четыре слоя экосистемы по коду v2.79.0: Pax → Harness → ядро (pydantic-ai-slim) → внешние движки. Каждый верхний слой — отдельный pip-пакет; стрелка — зависимость._

Поток исполнения одного прогона агента в ядре: `Agent.run()` строит граф узлов → UserPromptNode добавляет промпт (+ capability-инструкции, авторитетные части) → ModelRequestNode выбирает модель (select_model/fallback), готовит инструменты через toolset-цепочку (FunctionToolset + MCPToolset + обёртки filtered/deferred/approval_required) и делает запрос → CallToolsNode исполняет вызовы (`_tool_execution.py`; timeout, sequential, durable-обёртка) → результаты возвращаются в историю → цикл до финального output или стоп-условия (UsageLimits, tool_calls_limit, WrapUpAtLimits в Harness). Capability вмешиваются в каждую фазу через wrap-хуки и обёрнутые toolsets; события идут в EventStreamHandler; in_flight-работа трекается реестром и завершается по drain/cancel/detach.

## 4. ToolAnnotations — поведенческая модель инструментов

### 4.1 Что это (по коду v2.79.0)

`ToolAnnotations` (`pydantic_ai_slim/pydantic_ai/tools.py:757`) — dataclass из пяти опциональных полей-«хинтов», прямо названных в докстринге «зеркалом словаря MCP ToolAnnotations плюс long_running»:

| Поле                         | Значение                                                                                                            | Семантика из докстринга                                                                          |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `read_only: bool \| None`    | `True` — инструмент не изменяет окружение                                                                           | MCP `readOnlyHint`                                                                               |
| `destructive: bool \| None`  | `True` — возможны деструктивные обновления; `False` — только аддитивные                                             | MCP `destructiveHint`; осмысленно только при `read_only != True`                                 |
| `idempotent: bool \| None`   | `True` — повторный вызов с теми же аргументами не даёт дополнительного эффекта                                      | MCP `idempotentHint`; осмысленно только при `read_only != True`                                  |
| `open_world: bool \| None`   | `True` — взаимодействие с «открытым миром» внешних сущностей (web-поиск: открытый мир; memory-инструмент: закрытый) | MCP `openWorldHint`                                                                              |
| `long_running: bool \| None` | `True` — типично выполняется секунды и более; `False` — возвращает быстро                                           | **Расширение Pydantic AI**, отсутствует в MCP; потребители — realtime-сессии, durable-движки, UI |

Три семантических правила из докстринга (важнейшие для проектирования):

1. **«They're never sent to the model»** — аннотации никогда не попадают в запрос модели; модель видит только name, description, parameters_json_schema.
2. **`None` ≠ `False`**: поле, оставленное `None`, означает «неизвестно/не указано» и **никогда не меняет поведение**; capability действует только на явно установленное значение («A capability may act on an annotation that's set, since it was set on purpose»).
3. Аннотации инструментов из MCP-сервера — это декларации того сервера: «act on them only for servers you trust».

### 4.2 Восемь вопросов по каждому свойству

- **Где объявляется.** В коде: `Tool(..., annotations=ToolAnnotations(read_only=True))` (параметр `annotations` конструктора `Tool`, `tools.py:437`) или `@agent.tool_plain(annotations=...)`. Для MCP: декларации сервера.
- **Как хранится.** Поле `annotations: ToolAnnotations | None` в `ToolDefinition` (`tools.py:868`), создаётся при регистрации инструмента toolset'ом.
- **Передаётся ли модели.** Нет — ни в каком виде (вырезаются при сборке запроса).
- **Использует ли фреймворк сам.** Ядро v2.79.0 — не как автоматическая политика (нет встроенного «read_only → без подтверждения»). Но: harness-capability `BackgroundTools` (`background_tools/_capability.py:254`) **использует `long_running=True` как критерий фонового исполнения по умолчанию** (селектор по умолчанию — `metadata={'background': True}` или `long_running=True`; явный `background`-метадата выигрывает у аннотации; `background: 'optional'` отдаёт решение модели).
- **Могут ли capability менять исполнение по аннотациям.** Да — через `approval_required_func(ctx, tool_def, tool_args)` в `ApprovalRequiredToolset` (`toolsets/approval_required.py`) пользовательская политика имеет доступ к `tool_def.annotations` и любым другим полям; `BackgroundTools` — готовый пример. `requires_approval: bool` на `Tool` — отдельный, более простой механизм (инструмент, требующий одобрения → `ApprovalRequired` exception → `DeferredToolRequests`).
- **Взаимодействие с MCP ToolAnnotations.** `_map_tool_annotations` (`mcp.py:2369`): `read_only_hint → read_only`, `destructive_hint → destructive`, `idempotent_hint → idempotent`, `open_world_hint → open_world`; MCP `title` намеренно не переносится (не поведенческий хинт); **`long_running` никогда не ставится для MCP-инструментов** (в MCP нет эквивалента). Если сервер не задал аннотации — возвращается `None` (все поля неизвестны).
- **Что при неизвестном/неуказанном значении.** `None` — «ничего не значит и никогда не меняет поведение»; не трактуются как `False` и не блокируют ничего.
- **Что при противоречии аннотации реальному поведению.** Ничего не проверяется — фреймворк слеп к противоречиям: `read_only=True` на инструменте, удаляющем файлы, всё равно попадёт в read-only-списки доверчивой политики. Аннотация — **заявленное намерение автора**, не гарантия; enforcement — ответственность вызывающего кода/движка.

### 4.3 Различения: метаданные ≠ права ≠ политика ≠ ...

| Понятие                   | Где в Pydantic AI                                                                                                 | Ответственность                               |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Поведенческие метаданные  | `ToolAnnotations`                                                                                                 | Автор инструмента; описывает эффект на мир    |
| Права (permissions)       | Нет в ядре; `requires_approval` — ближайшее; sandbox-провайдеры Harness                                           | Вызывающее приложение                         |
| Политика исполнения       | `ApprovalRequiredToolset.approval_required_func`; harness `approval_reviewer`                                     | Приложение: решает по `tool_def` + аргументам |
| Планирование (scheduling) | `BackgroundTools`; `sequential` на Tool/FunctionToolset                                                           | Фреймворк                                     |
| Подтверждение (approval)  | `ApprovalRequired` exception → `DeferredToolRequests`; `HandleDeferredToolCalls` (в т.ч. с resume-токенами)       | Приложение/человек                            |
| Идемпотентность           | Аннотация `idempotent`; durable-движки дают exactly-once для operations, но вызов инструмента вне operation — нет | Смешанная                                     |

### 4.4 Может ли это стать основой централизованного Tool Registry — и как верифицировать

Да — это лучший в исследованном поле словарь для реестра: пять полей покрывают ось «чтение/запись», «разрушительность», «повторяемость», «внешний мир», «длительность». Но реестр обязан отличать **заявленное** от **проверенного**. Практическая схема верификации поведения независимо от декларации: (1) тестовое окружение (контейнер) и dry-run/поллинг состояния — для read_only сравнить снимки ФС/БД до и после; (2) идемпотентность — двойной вызов + дифф эффектов; (3) open_world — трассировка сетевых вызовов (egress-лог песочницы); (4) long_running — измеренные распределения длительности по телеметрии; (5) для MCP — сопоставление деклараций сервера с наблюдаемым поведением (аннотации доверенного сервера — вход, не истина).

### 4.5 Предлагаемая схема метаданных инструментов (вдохновлено Pydantic AI)

Ниже — JSON-схема реестра для SuperAgents OS (словарь Pydantic AI + обязательные поля управления), с примерами для девяти запрошенных случаев:

```json
{
  "name": "read_file",
  "version": "1.4.0",
  "annotations": {
    // словарь Pydantic AI
    "read_only": true,
    "destructive": false,
    "idempotent": true,
    "open_world": false,
    "long_running": false
  },
  "annotations_source": "author | verified | mcp:<server>",
  "effects": ["fs:read"], // машиночитаемые эффекты для верификации
  "risk_class": 1, // вычисляет PermissionBroker
  "requires_approval": false,
  "timeout_ms": [500, 10000],
  "input_schema": {},
  "output_schema": {},
  "capabilities_needed": ["fs"],
  "owner": "kernel:fs-service",
  "deprecated": false
}
```

| Инструмент                            | read_only | destructive | idempotent | open_world | long_running | risk |
| ------------------------------------- | --------- | ----------- | ---------- | ---------- | ------------ | ---- |
| Read-only поиск (grep по воркспейсу)  | true      | false       | true       | false      | false        | 1    |
| Чтение файла (read_file)              | true      | false       | true       | false      | false        | 1    |
| Запись файла (write_file)             | false     | false       | true       | false      | false        | 2    |
| Удаление файла (delete_file)          | false     | true        | false      | false      | false        | 3    |
| Запрос к БД (sql_query)               | true*     | false*      | true       | false      | false        | 2    |
| Внешний API (http_request)            | false     | false       | false      | true       | false        | 3    |
| Долгое исследование (research_task)   | false     | false       | false      | true       | true         | 2    |
| Деплой (deploy_app)                   | false     | true        | false      | true       | true         | 4    |
| Человеческое подтверждение (ask_user) | true      | false       | true       | false      | false        | 1    |

\* `sql_query` честно аннотировать нельзя без разбора запроса: по умолчанию `read_only=None` (неизвестно) + `effects: ["db:query"]`, а risk-движок понижает класс только при верифицированном SELECT-only-профиле (read-only реплика/роль БД). Это иллюстрирует главное правило реестра: **непроверенное — `None`, а не угаданное значение**.

---

## 5. Архитектура Capabilities

![Поток ToolAnnotations](mermaid_pydantic_ai/pai2_annotations.png)

_Рисунок 2: поток поведенческих метаданных: объявление (код/MCP) → ToolDefinition.annotations → потребители-capability (только set-значения) и вырезание из запроса модели. Исходник Mermaid — в приложении к диаграммам._

### 5.1 AbstractCapability — единица расширения

`capabilities/abstract.py:272` — dataclass-иерархия (с `_CapabilityAuthority`): ключевые методы и свойства: `get_wrapper_toolset(toolset)` (обернуть инструменты), `get_instructions()` (вставить инструкции), `wrap_run` / `wrap_node_run` / `wrap_model_request` (+ on_*_error-варианты), `on_event` / `listens_to(event)`, `for_agent(agent)`, `combine(classmethod)` (схлопывание нескольких instance одного класса), `get_ordering()` (CapabilityOrdering — порядок применения), `with_authority(au)` / `_effective_authority()` (уровень доверия вставляемых инструкций), `get_serialization_name()` / `from_spec()` (участие в AgentSpec), `durable_unsupported_reason(spec: DurabilityEngineSpec) -> str | None` (заявить о несовместимости с durable-движком), `has_wrap_run_event_stream`, realtime-хуки. Совместимость: `_validate_runtime_capabilities` / `_validate_override_capabilities`; `apply`/`visit_and_replace` — обход дерева.

### 5.2 CapabilityNamespace — резолюция имён (новое в v2.79.0)

![Резолюция capability](mermaid_pydantic_ai/pai3_capability.png)

_Рисунок 3: AgentSpec → CapabilityNamespace (тиры с ленивым импортом) → рантайм: deferred-загрузка моделью через load_capability, выживание компакции, обработка конфликтов._

`agent/spec.py:359`. Спек называет capability **голым именем класса** (`- Coder: {}`), никогда import-путём — «the caller decides which class each name means». Резолюция по тирам, **первый тир с именем выигрывает**:

1. `types` — классы, переданные напрямую (`custom_capability_types`);
2. `names` — словарь `имя → 'module:attribute'` (пример из докстринга: `{'Coder': 'pydantic_ai_harness.coder:Coder'}`);
3. `entry_points` — группа entry points (`'pydantic_ai.capabilities'`): любой установленный пакет может внести имя; entry point с именем built-in игнорируется с warning'ом, называющим пакет;
4. `modules` — модули, все capability-классы из `__all__` (импортируются сразу при использовании namespace);
5. встроенные capabilities ядра.

Правила конфликтов: два разных класса на одно имя внутри одного тира — ошибка; для `entry_points` — ошибка только когда спек реально использует имя (ленивое наказание); клеш-имя не попадает в JSON-схему и «Valid choices». **Ленивость**: `names`/`entry_points` ничего не импортируют, пока спек не использует имя; `modules` импортируются при использовании namespace (иначе нельзя найти классы).

### 5.3 Динамическая активация: да, агенты грузят capability по требованию

Механика v2.79.0 делает ответ утвердительным на всех уровнях:

- **Уровень объявления**: спек называет capability, но класс не импортируется до использования (5.2).
- **Уровень исполнения — `load_capability`**: harness-capability `Skills` (`skills/_capability.py:101`) превращает директории со `SKILL.md` в **deferred capabilities**: модель видит только имя, описание и `when_to_use`, и сама вызывает инструмент `load_capability`, когда скилл нужен; тело загружается и инструмены появляются в последующих запросах.
- **Выживание компакции**: `_capability_loads.py` — загруженная capability считается загруженной, пока запись о загрузке в `post_compaction_window`; каждая поставляемая стратегия компакции, удаляющая запись, восстанавливает её как `CapabilityLoadDeltaPart`; с `preserve_loaded_capabilities=False` — выгружает с честным уведомлением. Функция чистая (сообщения + ids) — работает workflow-side в durable-ранах.
- **Отзыв**: `ToolAvailabilityDeltaPart` сообщает модели об исчезновении инструментов.

**Недоступность/сбой**: имя не резолвится → ValueError с «Valid choices»; клеш → ошибка при использовании; скилл с `disable-model-invocation: true` не попадает в каталог; скилл-дубликат по симлинку/байтам — считается одним; слишком длинное описание — warning.

### 5.4 Библиотека capabilities, независимая от агентов

Да: классы не привязаны к определениям агентов — связывание происходит (а) в коде `Agent(capabilities=[...])`, (б) в **AgentSpec + Namespace** (данные), (в) через entry points (пакеты). Это три пути одной библиотеки: внутрирепозиторная (`pydantic_ai_harness.*`), внешние пакеты (PyPI + entry point), пользовательские (`types`/`names`). Для SuperAgents OS это готовый паттерн «реестр расширений с ленивой загрузкой по имени».

---

## 6. Динамические инструменты, MCP и ленивая загрузка

### 6.1 MCP-стек v2.79.0 (по `mcp.py`, 2400+ строк)

- **`MCPToolset`** (`mcp.py:787`) — рекомендованный способ работы с MCP, построен на **FastMCP `Client`**: transports HTTP (streamable), SSE, stdio, in-process FastMCP-сервер, multi-server конфиги (`load_mcp_toolsets`). Префикс `prefer_tasks` (SEP-1686, task-augmented execution), sampling (модель для сервера: `sampling_model`), elicitation, логирование, progress, roots, OAuth/bearer/MCPAuthFunc.
- **Пер-ран аутентификация**: `auth`/`headers` как функция RunContext → каждому рану своя копия toolset и **своя MCP-сессия** (`for_run`).
- **Жизненный цикл**: по умолчанию toolset подключается при входе (раз за ран) и листит инструменты; `list_changed`-нотификации инвалидируют кэш; `cache_tools`/`cache_resources`/`cache_prompts`; `id` обязателен для durable-движков (идентифицирует activities/steps workflow).
- **Обработка ошибок инструментов**: `tool_error_behavior` — `'retry'` (ModelRetry, модель сама чинится; default), `'error'` (проброс), `'failed'` (ToolFailed, модель видит ошибку); `max_retries`.
- **Фильтрация/селективная экспозиция**: обёртки `FilteredToolset`/`PrefixedToolset` (`toolsets/filtered.py`, `prefixed.py`), `prepare_tools`-capability, `include_instructions` (инструкции сервера в инструкции агента).

### 6.2 `MCPToolset(tools=...)` — kept-список без подключения

Ключевая фича v2.79.0 (докстринг конструктора, `mcp.py:1040`): параметр `tools: Sequence[mcp_types.Tool] | None` — список инструментов сервера, полученный заранее (например, через `MCPToolset.list_tools()`). С ним: (1) инструменты агента строятся **без подключения к серверу**; (2) `get_tools()` больше не листит у сервера; (3) **сессия открывается лениво при первом запросе, которому она нужна** (первый вызов инструмента) и держится до выхода из toolset; (4) список используется как есть — обновление при изменении набора инструментов сервера — ответственность вызывающего; (5) нельзя комбинировать с `include_instructions` (он требует подключения).

### 6.3 Четыре стратегии загрузки и ответ на «тысячи инструментов»

| Стратегия                                       | Механизм Pydantic AI v2.79.0                                                                                                              | Контекстная цена                                   |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| A. Всё при инициализации                        | `Agent(tools=[...])` / toolset без фильтров                                                                                               | N определений в каждом запросе                     |
| B. Подключение + подмножество                   | `MCPToolset(...)` + `FilteredToolset`/`include`-селекторы; `tools=` kept-список                                                           | k определений, коннект лениво при вызове           |
| C. Динамическое обнаружение в рантайме          | `defer_loading=True` на инструментах + `_tool_search.py` (tool search); `load_capability` для скиллов; `ToolSearchTool`-подобная механика | ~0 до момента запроса                              |
| D. Центральный реестр с загрузкой по требованию | CapabilityNamespace (имена) + deferred capabilities (Skills) + entry points                                                               | имя+описание в каталоге; тело по `load_capability` |

Ответ на вопрос «как выставить тысячи инструментов, не раздувая контекст»: Pydantic AI имеет **все механические примитивы** (deferred_loading, tool search, load_capability, MCPToolset(tools=), filtered/prefixed-обёртки, динамические toolsets через `prepare_tools`), но **не имеет самого распределённого каталога** — реестра, живущего вне процесса агента, с версионированием, правами и поиском. Это инфраструктура, которую приложение строит само (или SuperAgents OS — см. раздел 16): ядро даёт ленивость, но не даёт реестра как сервиса.

### 6.4 Проект архитектуры Tool Registry (для SuperAgents OS)

Компоненты (детали интеграции — в разделе 16): **Tool Registry** (TS: Dexie-таблица метаданных из 4.5 + полнотекстовый индекс name/description) → **MCP Registry** (реестр серверов: URL, transport, auth-политика, health, кэш `list_tools` с TTL) → **Capability Registry** (имена → TS-модули/Python entry points, лениво) → **Discovery API** (поиск по метаданным: модель запрашивает «найди инструмент для X», получает каталог имя+описание) → **Lazy Loading** (attach инструментов в сессию агента по требованию; для MCP — kept-список + ленивый коннект как в 6.2) → **Permission Evaluation** (risk = f(annotations, effects, контекст) → подтверждение или отказ) → **Runtime Attachment/Detachment** (динамический toolset агента, `ToolAvailabilityDeltaPart`-подобные события в EventBus) → **Version Management** (version + deprecated в метаданных; миграции схем аргументов; для MCP — пин версий сервера).

---

## 7. Durable Execution и восстановление

### 7.1 Что это в Pydantic AI: плагинная модель поверх внешних движков

`durable_exec/` в ядре — **не собственный движок**, а контракт + адаптеры: `_base.py` (2875 строк: durable-обёртка рана, операции, кодеки), `temporal/`, `dbos/`, `prefect/`, `hatchet/` (адаптеры), `_operation.py`/`_operation_backend.py` (инструменты → operations), `_run_context.py`, `_codec.py` (сериализация сообщений), `_capability_operation.py`, `_runtime_toolsets.py` (какие toolset'ы видны в workflow), `_engine_support.py`, `_non_retryable.py`, `_retry_after.py`. В Harness: `absurd/`, `aws_lambda/`, `azure_durable_task/`, `dbos/`, `temporal/`, `prefect/` (+ `dynamic_workflow/`). Разделение гарантий: **exactly-once/персистентность/таймеры даёт движок** (Temporal workflow и т.п.); **Pydantic AI отвечает за то, что агентный ран выражен как детерминированный workflow**: инструменты становятся operations с журналируемыми результатами, недетерминизм вынесен наружу.

### 7.2 Ответы на семь вопросов

![Durable execution](mermaid_pydantic_ai/pai4_durable.png)

_Рисунок 4: durable-модель Pydantic AI: ран как workflow из операций на внешнем движке, персистенция сообщений и журнала, in_flight-политики, deferred-токены и AskUser, отказ несовместимых capability._

1. **Что именно персистится.** Журнал операций (вызовы инструментов и их результаты), сообщения рана (ModelRequest/ModelResponse с частями), состояние capability (что загружено — CapabilityLoadDeltaPart-записи), metadata рана; сериализуемый spec агента. Не персистятся Python-объекты (deps, инструментные колбэки) — они восстанавливаются кодом workflow.
2. **Что реконструируется после рестарта.** Ран: сообщения + журнал операций → replay пропускает уже записанные операции (их результаты воспроизводятся из журнала) и продолжает с точки сбоя; `durable_replay` (`_durable_replay.py`) обеспечивает согласованность; capability-загрузки восстанавливаются `_capability_loads.py` (чистая функция от сообщений).
3. **Какие операции воспроизводимы (replay).** Вызовы инструментов, оформленные как operations; в v2.81.0 добавлена защита: «Refuse a durable dynamic tool call whose tool the unit rebuilt differently than at discovery» (#17209) — динамические инструменты, собранные иначе, чем при обнаружении, отвергаются (антидрейф).
4. **Как предотвращаются дубли побочных эффектов.** Гарантия exactly-once — движка (Temporal activity); кодек и `_operation_backend.py` дают стабильность имён/порядка; для ручных внешних действий Pydantic AI не гарантирует (как и OpenAI SDK в своём approval-флоу) — идиоматично выносить побочные эффекты в operations; `idempotent`-аннотация — сигнал для политик, не enforcement.
5. **Незакрытые tool-вызовы у агента.** Инструменты с `requires_approval=True` (или через ApprovalRequiredToolset) бросают `ApprovalRequired` → ран завершается выходом `DeferredToolRequests`; `HandleDeferredToolCalls` (`capabilities/deferred_tool_handler.py:49`) резолвит их: handler-форма отвечает на месте (`approve_all`, точечные approve/deny), token-форма `(ctx, requests, token)` отдаёт resume-токен внешнему ответчику (Slack/e-mail/строка БД) → `wait_for_external_event` ждёт.
6. **Человеческое подтверждение во время приостановки.** `AskUser` (Harness, `ask_user/`): вопросы модели идут в durable-ожидание; в v2.79.0 фикс расширил durable-ожидание token-handler'ов HandleDeferredToolCalls и AskUser на **Absurd** (#15486); движки без поддержки внешних событий отказывают с `UserError` (тест: все durable-движки отказывают PlaywrightBrowser/CDPBrowser/Peers/IPythonCodeMode, #15521 — они не воспроизводимы). v2.81.0: inline-аппрувленные deferred-вызовы считаются в `tool_calls_limit` (#16107), решения об одобрении пишутся как span events (#17176).
7. **Когда capability нельзя использовать в durable.** `durable_unsupported_reason(spec: DurabilityEngineSpec) -> str | None` — capability заявляет несовместимость; `_durable_container_spec` и валидация до старта workflow (fallback/ошибка до, а не посреди рана).

### 7.3 RunContext.in_flight

`in_flight.py`: реестр работы, живущей дольше шага, который её начал (`RunContext.in_flight`). `InFlightOnEnd` для каждой единицы: **`'drain'`** (результат принадлежит рану: ран ждёт и даёт модели ещё ход на поставленном в очередь контенте; при паузе на DeferredToolRequests — ждёт всё), **`'cancel'`** (best-effort, бесполезно после конца рана), **`'detach'`** (живёт в ресурсе вне рана — shell-джоба, воркспейс-процесс; ран показывает её в списке, но не ждёт и не отменяет). Снапшоты/события (`InFlightWorkSnapshot`, `InFlightWorkEvent`), durable-согласованность (`_durable_replay`). Для SuperAgents OS это канонический словарь «фоновая работа агента»: три политики окончания — вместо ad-hoc флагов.

### 7.4 Гарантии Pydantic AI против гарантий движка

| Гарантия                                                                             | Кто даёт                                                   |
| ------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| Персистентность журнала, таймеры, очереди, exactly-once operations                   | Durable-движок (Temporal/DBOS/...)                         |
| Ран агента как детерминированный workflow; операции из инструментов; кодек сообщений | Pydantic AI                                                |
| Отказ несовместимых capability до старта; отказ replay-опасных инструментов          | Pydantic AI (валидация + тесты)                            |
| Идемпотентность произвольного внешнего вызова вне operation                          | Никто — ответственность приложения                         |
| Безопасность durable-состояния (доступ к persisted state)                            | Приложение + движок (профиль «Durable agent» THREAT_MODEL) |

## 8. Мультиагентная архитектура и делегация

### 8.1 Что есть в ядре, что в Harness, что нет

**Ядро**: агент-как-инструмент собирается вручную (функция-обёртка, запускающая другой `Agent.run`), `Agent.override(model=..., tools=...)` — подмена модели/инструментов в конкретном ране (рекомендуется для тестирования родительских агентов, чьи инструменты делегируют, — рецепт скилла #15478), общие типы сообщений. **Harness `subagents/`** — полноценная подсистема: `SubAgent` (описание дочернего агента), `DelegationTask`/`DelegationTasks`, `DelegationToolCall`, `DynamicAgentSpec`/`DynamicAgents`/`DynamicAgentFactory` (создание агентов на лету), `ModelOption` (выбор модели на делегацию), `RemoteSubAgent` (внешние агенты), `SavedTasks`/`SavedTaskProblem`, `InMemoryTransport`/`InMemoryDeferredStateStore`, события (`DelegationStartedEvent`, `DelegationFinishedEvent`, `ChildMessageEvent`, `ParentMessageEvent`, `SubAgentMessageEvent`, `AgentCreatedEvent`, `AgentOverride`), `BackgroundReason`. **Внешняя оркестрация** — dynamic_workflow, judge, peers.

Механика делегации: родительский агент получает инструменты делегации (дочерний агент как инструмент); задачи идут с передачей слов пользователя и родительского руководства (recipe #15505); перехват вывода — `_sub_agent_output.py`; PlanModeGuard фильтрует «non-read-only delegation tools» в режиме планирования; `Judge` (`judge/`) — независимая проверка результатов; контекст субагентов изолирован (свежая история), передача — через результаты задач.

### 8.2 Гетерогенные команды и разные модели

Способность Pax выбирать разные сохранённые модели для субагентов подтверждается: (1) `ModelOption`/`ModelOption`-механика в `subagents/`; (2) Pax README: «Switch models mid-conversation... let a fallback chain move on to the next model»; (3) per-prompt `$MODEL`/`+EFFORT`-переопределения в Pax — **v2.81.0** (#17124); (4) `select_model`/`ModelFallback` в ядре. Следовательно, гетерогенные команды (разные провайдеры/классы моделей на разных ролях) поддерживаются конструктивно: у каждого субагента своя модель и свой capability-набор. Ограничение: права/токены — на уровне приложения (в делегации нет собственного permission-протокола «родитель→дочерний агент», кроме workspace-запросов `DelegationWorkspaceRequest`).

### 8.3 Сравнение паттернов

Делегация (родитель решает, кому и что; дочерний агент с изолированным контекстом; результат возвращается как tool result) — подходит для специализации и изоляции контекста. Tool invocation (та же модель, локальный эффект) — дёшево, без границ. Sub-agent execution через `subagents/` — полноценные жизненные циклы/события. Внешняя оркестрация (dynamic_workflow, judge) — потоки задач и проверки. Иерархические системы — рекурсивная делегация + `PlanMode` для планирования сверху. **Может ли Pydantic AI быть исполнительным слоем чужой ОС?** Да: AgentSpec+CapabilityNamespace (декларативное описание агентов данными), entry points (плагины), MCP-интероп, ACP/AG-UI/Vercel-адаптеры, durable-раны с resume — всё это интерфейсы «агент как ресурс». Чего нужно достроить снаружи: реестр агентов и команд, права на уровне ОС, общая память/знания, workflow-г governance, UI. Это ровно зоны, где SuperAgents OS уже сильна.

---

## 9. Pax — харнесс и среда разработки

### 9.1 Граница: что Pax, а что библиотека

Pax (`pydantic_ai_pax`) — TUI-приложение (prompt_toolkit) + web-ui + CLI поверх Harness `Coder`: сессии (resume/fork/rewind, `--resume-claude`/`--resume-codex` — продолжение сессий Claude Code/Codex на любой модели), выбор моделей и аккаунтов (ChatGPT/Copilot-подписки, API-ключи, OpenRouter; слоты ключей — `key_slot`), sandbox-команды (`/sandbox` — микро-VM или hosted), code mode со speculative execution (read-only вызовы начинаются до того, как модель допишет код), встроенные плагины (github, google_workspace, notion, linear, logfire-интеграции, notifications), `--agent my_module:agent` (свой агент в среде Pax). Всё, что относится к ядру/фреймворку (ToolAnnotations, capabilities, durable, MCP) — НЕ Pax; Pax — потребитель. **Pax вне скоупа threat model до 1.0** (THREAT_MODEL.md): баг Pax — не vulnerability, кроме случаев пробоя границы ядра/харнесса.

### 9.2 Ключевые фичи Pax (по коду v2.79.0 и release notes)

- **Plan mode** (`plan_mode/_capability.py`, Harness + плагин Pax `planning.py`): `PlanModeGuard` фильтрует write/shell/IPython и non-read-only-делегацию, держит plan-инструкции, экспонирует `exit_plan_mode` (модель предлагает план; `on_approve`-колбэк; снятие без переписывания истории).
- **Сессионный форк** (`/fork`): форк диалога в фон; `ConversationStore.fork(scope=)` (v2.79.0 fix #16105: форкает только из того же scope, если не указан `source_scope=`); rewind к более раннему промпту — `branch` из сообщения.
- **Repo-scoped recall** (`/reflect`, плагин `coder_recall.py`): накопление и вызов репозиторного контекста (подробнее в разделе 10); `repo_context/_capability.py` в Harness — три стратегии (инструкция-автозагрузка, память AGENTS.md-стиля, скилл-загрузка).
- **Plugin primitives** (`plugins/`, PLUGINS.md): команды, меню, тулзы, sandbox-провайдеры, кастомный agent serving через web-ui (custom agent через `pax --agent`; web-ui подаёт его же).
- **Глобальные инструкции пользователя**: user-global instruction files поверх проектных (с authority ниже операторских); personal skills выигрывают коллизии имён у проектных — v2.80.0 (#15994).
- **Permission modes и verification**: настройки разрешений (инструментные подтверждения через `ApprovalRequired`/`approval_reviewer`), верификационные настройки Coder (прогон тестов/сборки после правок — `Coder` capability), **детектор циклов** (`detect_loops/` — отдельная capability: останавливает повторяющиеся без прогресса вызовы), **WrapUpAtLimits** (`wrap_up_at_limits/_capability.py:64`): при последнем допустимом запросе (лимит UsageLimits/timeout) — финальный запрос с сохранением кэша (tool definitions остаются, function tools отключены) + `WrapUpPart` с причиной; `wrapped_up_by` читает причину постфактум. Это самый элегантный паттерн «мягкого завершения у лимитов» из всех, что исследованы в серии.
- **Миграция `.clai/` → `.pax/`**: `paths.py` — директория `pydantic-clai2` → `pydantic-ai-pax` под XDG_CONFIG_HOME/XDG_STATE_HOME; `pax_dir()` переносит (один раз на процесс), оставляя симлинк для старых процессов; конкурентные переносы безопасны; отказ переноса → использование старой папки (данные никогда не делятся между двумя). Репозиторий `clai/` в корне — отдельный пакет `pydantic-clai2` (наследие).

### 9.3 Переиспользуемые паттерны для OpenCode Desktop

Да, по всем восьми пунктам вопроса: (1) сессии — ConversationStore-модель (append-only log + branch/fork + scope-владение) переносится в Dexie напрямую; (2) dev-окружение — план-режим + code mode + verification — как профили агента; (3) плагины — «всё есть плагин» = точная карта для extension-архитектуры OpenCode Desktop; (4) скиллы — SKILL.md-каталог с ленивой загрузкой (см. 10.2); (5) репозиторный контекст — трёхстратегийная RepoContext; (6) персистентные инструкции проекта — authority-модель (10.3); (7) разрешения — approval_required_func-политика + описания команд; (8) интерактивное планирование — PlanModeGuard (фильтрация write-инструментов + exit_plan_mode); (9) ветвление сессий — fork/branch как пользовательская операция над Dexie-логом.

---

## 10. Память, скиллы и контекст

### 10.1 Разделение контекстов (по коду)

| Слой                        | Носитель                                                                                                                                                                                                 | Изменение в ране                                                                                        |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Инструкции агента           | `instructions=` (str/функции), capability-instructions (`get_instructions`)                                                                                                                              | стабильны; cache-friendly prefix                                                                        |
| Проектные инструкции        | RepoContext: AGENTS.md → CLAUDE.md по директориям, `walk_up` до корня репо, дедуп по контенту, широкие первыми                                                                                           | читаются один раз на старт рана, вставляются как системные; изменение между ранами — append, не rewrite |
| Пользовательские глобальные | user-global instruction files (Pax)                                                                                                                                                                      | authority ниже операторских                                                                             |
| Скиллы                      | директории SKILL.md → deferred capabilities                                                                                                                                                              | тело грузится моделью по `load_capability`                                                              |
| Память (memory)             | MEMORY.md-механика Coder (`read_memory`; отсутствующий MEMORY.md = пустой, fix #16288); RepoContext memory-стратегия                                                                                     | аккумулируется между ранами                                                                             |
| История диалога             | `Conversation`/`ModelMessage`-история; компакция (core Compaction/NativeCompaction; harness SummarizingCompaction + `incremental_instruction` v2.80.0 #16760; InContextCompaction opt-in v2.80.0 #16656) | переписывается/сжимается по политике                                                                    |
| Рантайм-контекст            | RunContext (deps, in_flight, tool_call_approved, conversation_id), capability state                                                                                                                      | per-run                                                                                                 |

### 10.2 Skills и RepoContext (механика)

**Skills** (Harness, `skills/_capability.py:101`): библиотеки — директории воркспейса; каждый непосредственный потомок с `SKILL.md` → deferred capability с именем, description, `when_to_use` (это видит модель); тело — Markdown, загружается `load_capability`; файлы скилла **не исполняются** и читаются только при `read_files=True`; `disable-model-invocation: true` исключает из каталога; дубликаты (симлинк/байтовая идентичность) — один; превышение Agent Skills-лимита описания — warning + сохранение. **RepoContext** (`repo_context/_capability.py`): (1) instruction autoload (по умолчанию): первый существующий из AGENTS.md/CLAUDE.md на директорию, `walk_up='repo_root'|'all'`, дедуп по контенту, широкие первыми; файл ниже `'operator'`-authority никогда не попадает в инструкции — рабочий каталог сам называет его модели (читать файловыми инструментами), предок ниже порога — вообще не показывается; (2) репо-память; (3) скилл-загрузка. Всё через `ctx.workspace` (без воркспейса ран падает на старте).

### 10.3 Authority-модель воркспейсов и её security-смысл

`workspaces/authority.py`: `AuthorityWorkspace(wrapped, authority=..., path_authority=...)` — **кап авторитета файлов**: `authority='none'` для чужого контента (клонированный репозиторий, sandbox, заполненный другим процессом), `'user'` для файлов пользователя, `'operator'` для инструкций оператора; `path_authority` даёт своим путям уровень (vendored-зависимость → 'none', соседний операторский файл → 'operator'), **самый длинный совпавший путь выигрывает**; обёртки **никогда не поднимают** уровень (при нескольких — минимум). Ключевая семантика: меняется **как текст файла достигает модели** (capability part с `WorkspaceSource.from_workspace` и авторитетом файла), а не что агент может делать в воркспейсе. Плюс v2.79.0-тест: «every capability part reaches each provider in a voice its authority allows» (#14442) — провайдеры получают части в допустимом для их авторитета «голосе». Security-следствие: **низкоавторитетный контент не может молча стать доверенной инструкцией** — прямое противоядие от prompt injection через репозиторий. В сочетании с THREAT_MODEL (#16883, v2.81.0: PromptInjectionDefender — классификатор, не security-граница) это и есть честная модель: механические барьеры (authority) + вероятностный детектор (defender) — разные классы.

### 10.4 Что взять в SuperAgents OS / OpenCode

Пятислойная модель (из прошлого отчёта серии) полностью совместима с этим разделением: изменяемый рабочий контекст ↔ история диалога+компакция; неизменяемый аудит ↔ append-only ConversationStore-семантика («each message stored once»); персистентные знания ↔ WikiBrain/граф + MEMORY.md-паттерн; чекпойнты ↔ in_flight/durable; восстановление ↔ ConversationStore.load + replay. Добавления из Pydantic AI: **authority-разметка каждого источника текста, попадающего в контекст** (у Dexie-таблиц — колонка authority с тем же правилом «никогда не повышаем»), и **скиллы как deferred capabilities** (имя+описание в каталоге, тело по требованию) для WikiBrain — с немедленной экономией контекста.

---

## 11. Мультимодальные и файловые возможности

### 11.1 FileSystem (Harness, v2.79.0)

`file_system/_capability.py`: доступ к ФС **только через `ctx.workspace`** (LocalWorkspace или sandbox-провайдер; без воркспейса ран падает на старте). `root_dir` — граница содержания: цель должна быть внутри **и как написана, и после разрешения симлинков**; `read_only_patterns` охраняют записи; `'/'` выключает проверки. Честно задокументировано: **guardrail ≠ изоляция** — симлинк, подменённый между проверкой и использованием, не ловится; Shell-команды не ограничены вовсе; изоляция зависит от backend'а (LocalWorkspace не даёт её). `max_media_bytes` (default MAX_MEDIA_BYTES, `_capability.py:137`) ограничивает размер медиа; сериализуется в политику (`durable_policy`-подобный словарь конфигурации).

### 11.2 ConvertFiles, PDF/видео, ComputerUse, CDPBrowser

- **ConvertFiles** (`convert_files/_capability.py`): перед каждой попыткой запроса каждая картинка с media type, отсутствующим в `supported_image_media_types` ModelProfile, конвертируется (HEIC/HEIF/AVIF → JPEG, прочее → PNG, или в то, что модель читает); конвертированная версия уходит только с этим запросом — **история хранит оригинал** (модель позже, читающая оригинал, получает его); конвертация — durable operation `convert` (записывается раз на запрос, не пересчитывается на replay); URL-файлы не конвертируются; провал (битый файл, вне растровых форматов, >max_pixels) — отправляется как есть.
- **FileUnderstanding** (core capability) — понимание файлов без картинок.
- **ComputerUse** (Harness `computer_use/`) + core `computer_use.py`: управление GUI; **DisplayRestartedEvent** — событие перезапуска дисплея (модель узнаёт, что экран пересоздан, и не доверяет старым скриншотам — антистейл для компьютерных агентов).
- **CDPBrowser** (`cdp_browser/_capability.py`): сырой Chrome DevTools Protocol (`browser_cdp` tool; `browser_drive` с driver) — «low-level API, models do best when they write code that calls the tool in loops: combine it with CodeMode»; свой Chrome с throwaway-профилем на ран. В durable-ранах PlaywrightBrowser/CDPBrowser **отказывают** (тест #15521). BrowserUse — высокоуровневая альтернатива.
- **Влияние на контекст**: конвертированные картинки не дублируются в истории (экономия), CDP-скриншоты — только текущий ран.

### 11.3 Применимость в desktop-ОС

Для OpenCode Desktop прямым образом переносимы: (1) workspace-обязательность файловых операций (все файловые тулзы — через единый workspace-интерфейс, не в обход); (2) root_dir+symlink-проверка как дешёвый guardrail (с честной оговоркой про изоляцию); (3) max_media_bytes + форматная конверсия с сохранением оригинала в истории; (4) DisplayRestartedEvent-паттерн для любого меняющегося UI-источника (в т.ч. для скриншотов веб-панелей); (5) throwaway-профиль браузера на ран.

---

## 12. Безопасность и управление (governance)

### 12.1 Собранная модель (по THREAT_MODEL.md, SECURITY.md, коду)

Шесть профилей развёртывания (server app / UI adapter / realtime voice / local CLI-harness / sandboxed workspace / durable agent) — каждый со своим владельцем границ; порог vulnerability: **документированная граница + реалистичный путь эксплойта**; вне порога — hardening-баги (DoS, свои секреты в своих трейсах, prompt injection без пробоя границы, требования отключённых secure-defaults). Pax вне скоупа до 1.0. Примеры границ: SSRF-блоки (запрос мимо документированного блок-листа в internal network/метаданные), выход за пределы sandbox, credential не тому сервису, «action that skips an authorization check the library enforces, such as a tool approval».

### 12.2 Аннотации против enforcement — что есть на самом деле

Pydantic AI даёт **примитивы, а не единую governance-систему**: ToolAnnotations (авторские декларации), `requires_approval` (индикатор), ApprovalRequiredToolset (механизм требования одобрения — с callback-политикой), ApprovalRequired→DeferredToolRequests→HandleDeferredToolCalls (цикл подтверждения с resume-токенами), authority-модель воркспейсов (механическая граница для текста), approval_reviewer (Harness), sandbox-провайдеры (изоляция), artifact_scanning, PromptInjectionDefender (классификатор, v2.81.0 явно помечен не-границей). Решение «какая политика из этого собирается» — на приложении. Триада для заимствования: **механические границы (authority, sandbox, approval-flow) должны быть отдельным слоем от деклараций (annotations) и от вероятностных детекторов (defender)**.

### 12.3 Проект policy engine (для SuperAgents OS)

Поток: **метаданные → risk-оценка → проверка прав → подтверждение → исполнение → аудит**. (1) Инструмент берётся из реестра (4.5); (2) `risk = f(annotations, effects, args, контекст проекта)`: правила — read_only=true & эффекты только чтение → класс 1; destructive=true или admin-эффекты → класс 4; open_world=true → +1; long_running=true → асинхронный путь (background + progress); idempotent=true → смягчение ретраев; None-поля → консервативный класс (как `sql_query` в 4.5); (3) PermissionBroker проверяет уровень агента против класса; (4) класс ≥3 → approval-модаль в AssistantPanel (описание команды в активном залоге — паттерн FreeHand + description-требование Pydantic AI Tool); (5) исполнение — в песочнице воркспейса при классе ≥2; (6) запись в append-only аудит (EventBus-событие с полным аргументом, вердиктом, меткой времени). Примеры ниже в разделе 16.

## 13. Аудит исходного кода

Все пути — от корня репозитория `pydantic/pydantic-ai` на теге **v2.79.0** (коммит `2f7048f`, 2026-12-04). Проверено чтением в этой сессии; тестовые файлы указаны там, где найдены.

| Область                  | Путь                                                                                                                                                    | Ключевые символы                                                                                                                                                    | Что реализует / взаимодействие                                                                              |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Agent                    | `pydantic_ai_slim/pydantic_ai/agent/abstract.py`, `agent/wrapper.py`                                                                                    | `AbstractAgent`, `WrapperAgent`                                                                                                                                     | декларативная сборка и wrap; граф узлов — `_agent_graph.py` (UserPromptNode/ModelRequestNode/CallToolsNode) |
| AgentSpec + Namespace    | `pydantic_ai_slim/pydantic_ai/agent/spec.py:87, :359`                                                                                                   | `AgentSpec.from_file`, `CapabilityNamespace`, `_CapabilityRegistry`                                                                                                 | YAML/JSON-агенты; резолюция имён capability (тиры, ленивый импорт, клеш-ошибки)                             |
| ToolAnnotations          | `pydantic_ai_slim/pydantic_ai/tools.py:757`                                                                                                             | `ToolAnnotations` (read_only/destructive/idempotent/open_world/long_running)                                                                                        | поведенческие хинты; в `ToolDefinition.annotations` (:868); никогда модели                                  |
| ToolDefinition           | `tools.py:401+`                                                                                                                                         | `Tool.__init__(annotations=, timeout=, durable=, requires_approval=, sequential=, defer_loading=, ui_visibility=)`                                                  | единое описание инструмента                                                                                 |
| Toolsets                 | `pydantic_ai_slim/pydantic_ai/toolsets/` (abstract, function, filtered, prefixed, approval_required, deferred_loading, set_metadata, external, wrapper) | `AbstractToolset`, `ApprovalRequiredToolset.call_tool`                                                                                                              | композиция инструментов; approval-обёртка бросает `ApprovalRequired`                                        |
| MCP                      | `pydantic_ai_slim/pydantic_ai/mcp.py:787, :975, :2369`                                                                                                  | `MCPToolset.__init__(tools=, cache_tools=, tool_error_behavior=, prefer_tasks=, auth=, headers=)`, `_map_tool_annotations`                                          | FastMCP Client; kept-список и ленивая сессия; аннотации MCP → ToolAnnotations                               |
| Capabilities             | `capabilities/abstract.py:272`                                                                                                                          | `AbstractCapability` (get_wrapper_toolset, get_instructions, wrap_run, wrap_node_run, on_event, combine, durable_unsupported_reason:742, for_agent, with_authority) | единица расширения всей системы                                                                             |
| Deferred-механика        | `capabilities/deferred_tool_handler.py:49`, `_deferred_capabilities.py`, `_capability_loads.py`                                                         | `HandleDeferredToolCalls` (2- и 3-аргументные handler'ы), `CapabilityLoadDeltaPart`, `post_compaction_window`                                                       | резолв deferred-вызовов; загрузка capability, переживающая компакцию                                        |
| Compaction               | `capabilities/compaction.py`, `native_compaction.py`, harness `compaction/`                                                                             | стратегии; `InContextCompaction` — только v2.80.0 (#16656)                                                                                                          | сжатие истории с сохранением загрузок                                                                       |
| Durable                  | `durable_exec/_base.py`, `_operation.py`, `_codec.py`, `_run_context.py`, `temporal/`, `dbos/`, `prefect/`, `hatchet/`                                  | durable-ран как workflow; операции-инструменты; движки-адаптеры                                                                                                     | гарантии движка + детерминизм рана                                                                          |
| In-flight                | `pydantic_ai_slim/pydantic_ai/in_flight.py`                                                                                                             | `InFlightWork`, `InFlightOnEnd` (drain/cancel/detach), `InFlightRegistry`                                                                                           | работа, живущая дольше шага                                                                                 |
| Workspaces/authority     | `workspaces/authority.py`, `workspace.py`, `local.py`, `readonly.py`, `protocol.py`                                                                     | `AuthorityWorkspace`, `Workspace.authority_of`                                                                                                                      | кап авторитета файлов; части с `WorkspaceSource`                                                            |
| ConversationStore        | `conversation_store.py`                                                                                                                                 | `ConversationStore` (load/save/branch/fork, scope=), `ConversationEntry`                                                                                            | append-only лог: «each message stored once»                                                                 |
| Skills                   | `src/pydantic_ai_harness/pydantic_ai_harness/skills/_capability.py:101`                                                                                 | `Skills`                                                                                                                                                            | SKILL.md-библиотеки → deferred capabilities; `load_capability`; файлы не исполняются                        |
| RepoContext              | `src/pydantic_ai_harness/.../repo_context/_capability.py`                                                                                               | `RepoContext`                                                                                                                                                       | три стратегии (autoload instructions / память / скиллы), AGENTS.md→CLAUDE.md, walk_up                       |
| AskUser                  | `src/pydantic_ai_harness/.../ask_user/_toolset.py`, `_events.py`                                                                                        | `AskUserToolset`, `AskUserRequestedEvent`/`AnsweredEvent`                                                                                                           | вопросы модели; durable-ожидание (v2.79.0: +Absurd, #15486)                                                 |
| SubAgents                | `src/pydantic_ai_harness/.../subagents/__init__.py`                                                                                                     | `SubAgent`, `DelegationTask(s)`, `DynamicAgentSpec`, `ModelOption`, `RemoteSubAgent`, `SavedTasks`, события делегации                                               | делегация, гетерогенные модели, внешние агенты                                                              |
| PlanMode                 | `src/pydantic_ai_harness/.../plan_mode/_capability.py`                                                                                                  | `PlanModeGuard` (active, instructions, on_approve, `exit_plan_mode`)                                                                                                | фильтрация write-инструментов в режиме плана                                                                |
| WrapUpAtLimits           | `src/pydantic_ai_harness/.../wrap_up_at_limits/_capability.py:64`                                                                                       | `WrapUpAtLimits`, `WrapUpPart`, `wrapped_up_by`                                                                                                                     | мягкое завершение у лимитов                                                                                 |
| BackgroundTools          | `src/pydantic_ai_harness/.../background_tools/_capability.py`                                                                                           | `BackgroundTools` (селектор `_marked_or_long_running`)                                                                                                              | фон по `long_running=True` / `metadata={'background':...}`                                                  |
| FileSystem               | `src/pydantic_ai_harness/.../file_system/_capability.py`                                                                                                | `FileSystem` (root_dir, read_only_patterns, `max_media_bytes`:137)                                                                                                  | файловые тулзы через workspace; guardrail ≠ изоляция                                                        |
| ConvertFiles             | `src/pydantic_ai_harness/.../convert_files/_capability.py`                                                                                              | `ConvertFiles`                                                                                                                                                      | конверсия неподдерживаемых форматов; оригинал в истории; durable `convert`                                  |
| CDPBrowser / ComputerUse | `src/pydantic_ai_harness/.../cdp_browser/_capability.py`, `computer_use/`; core `computer_use.py`                                                       | `CDPBrowser`, `DisplayRestartedEvent`                                                                                                                               | raw CDP; перезапуск дисплея; в durable — отказ                                                              |
| Pax                      | `src/pydantic_ai_pax/pydantic_ai_pax/` (paths.py:30 `pax_dir`, builtin_plugins/, cli/, plugins/)                                                        | миграция `pydantic-clai2`→`pydantic-ai-pax`; плагины coder/coder_recall/coder_skills/planning/detect_loops                                                          | TUI-харнесс; всё — плагины                                                                                  |
| Тесты                    | `tests/` (core), `src/pydantic_ai_harness/integration_tests/`, `src/pydantic_ai_pax/tests/`                                                             | в т.ч. `tests/test_skill_examples.py` (#16222), тест отказа durable-движков для PlaywrightBrowser/CDPBrowser/Peers/IPythonCodeMode (#15521)                         | покрытие механик выше                                                                                       |

PR-ссылки: ToolAnnotations в текущем виде — серия PR 2.7x (полная история в release notes v2.77–v2.79); HandleDeferredToolCalls durable+Absurd — #15486; capability-part voice — #14442; ConversationStore.fork(scope) — #16105; read_memory MEMORY.md — #16288; durable decode CapabilityEvent — #16270; shared durable dispatch dump — #16202.

---

## 14. Анализ версий и совместимости

### 14.1 v2.78.0 → v2.79.0 (2→4 декабря 2026, 229 коммитов)

Новое и значимое (по git log тега): `ModelInstructions` capability (пер-модельные инструкции, #14681); durable-ожидание AskUser/HandleDeferredToolCalls-токенов в Absurd (#15486); проверка «каждая capability-part достигает провайдера в допустимом голосе авторитета» (#14442); тест «все durable-движки отказывают PlaywrightBrowser/CDPBrowser/Peers/IPythonCodeMode» (#15521); fix `ConversationStore.fork(scope=)` (#16105); `read_memory` без MEMORY.md = пустая (#16288); durable-декод CapabilityEvent/CustomEvent (#16270); dumps JSON-crossing аргументов функции в shared durable dispatch (#16202); расширение скилла `building-pydantic-ai-agents` (рецепты: фон-аппрувалы #15509, слова пользователя в делегации #15505, output type NeedsHuman #15500, sync job workers #15479, sensitive data #15480). **Behavioral changes/defaults:** в v2.79.0 изменений дефолтов не выявлено. **Breaking/deprecations:** changelog.md («Catching up across V2 minor releases») не содержит секции v2.79.0 — «Later releases not listed below have no compatibility notes». **Миграция:** не требуется (в рамках v2.x-стабильности API).

### 14.2 v2.80.0 (8 декабря 2026, 161 коммит) и v2.81.0 (11 декабря 2026, 229 коммитов)

v2.80.0: `InContextCompaction` (opt-in: сама модель диалога компактирует историю из кэшированного префикса, #16656); `SummarizingCompaction.incremental_instruction` (#16760); personal skills побеждают коллизии имён (#15994); redaction sweep для `ToolReturn.metadata` (#16185); bounded Pax transcript (#16765); image-модели Google nano-banana 2.1/3 (#16710). v2.81.0: inline-аппрувленные deferred-вызовы считаются в `tool_calls_limit` (#16107); **отказ durable dynamic tool call при дрейфе инструмента** (#17209); span-events для решений об одобрении (#17176); `SpanReference` (#17187); per-prompt `$MODEL`/`+EFFORT` в Pax (#17124); ConversationSearch без дублей после компакции (#17172); THREAT_MODEL: PromptInjectionDefender — классификатор, не граница (#16883); Anthropic history fixes (#16998, #16939); GitHubProvider → removal в v3 (#16929).

### 14.3 Security-аудит: CVE, затрагивающие v2.79.0

Пять CVE 2026 года по pydantic-ai; по политике проекта (SECURITY.md) advisory публикуется **после** доступности патченных релизов.

| CVE / GHSA                                                   | CVSS | Суть                                                                                                                                                                                                                                                                                                                                                 | Затронутые версии                                                   | Фикс                                                                                                             | Релевантность для локального агентного окружения                                                                                                                                                                              |
| ------------------------------------------------------------ | ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CVE-2026-54249 / GHSA-h7p7-w5gc-xj3w                         | 6.8  | Клиент UI-адаптера (Vercel AI и др.) через UploadedFile-ссылки читает произвольные файлы аккаунта model-провайдера/облака (FileUrl валидированы, UploadedFile — нет)                                                                                                                                                                                 | 1.65.0–1.105.0; 2.0.0b1–b5                                          | 1.107.x / ≥2.5.0                                                                                                 | Нет для v2.79.0; важно только при приёме клиентской истории                                                                                                                                                                   |
| CVE-2026-65975 / GHSA-jpr8-2v3g-wgf9                         | 6.5  | AG-UI/Vercel-адаптеры: sanitize_messages убирает «dangling» клиентские tool-вызовы из недоверенной истории (defense-in-depth против исполнения чужих вызовов) — обходы фиксированы                                                                                                                                                                   | 1.88.0–<1.107.1; 2.0.0b1–<2.5.0                                     | ≥2.5.0                                                                                                           | Нет для v2.79.0                                                                                                                                                                                                               |
| CVE-2026-133505 / GHSA-4cj4-hgwf-4hc4                        | 5.9  | При сериализации/загрузке истории tool result с JSON-объектом в форме файловых типов реконструируется в файл → SSRF (URL в локальной сети) / чтение s3:// с учётными данными приложения                                                                                                                                                              | 1.x и 2.x < 2.66.0                                                  | 1.107.10 / 2.66.0                                                                                                | Нет для v2.79.0 (фикс старше)                                                                                                                                                                                                 |
| **CVE-2026-142788 / GHSA-mgmv-r532-pg36** (публ. 2026-12-07) | 6.5  | MCP-capability раскрывает credential в последнем path-сегменте URL сервера аутентифицированным пользователям chat-фронтенда: локальные MCP-капабилити **без явного идентификатора**, сервер с **MCP Apps**-инструментами, стрим ран через **AG-UI/Vercel AI**-адаптер; производный идентификатор сервера утекает в события фронтенда и dumps истории | v2.x до фикса (проверить диапазон в GHSA; публикация после v2.79.0) | патченный релиз доступен на дату advisory (по политике); следующий релиз после публикации — v2.80.0 (2026-12-08) | **Да для конфигураций с MCP Apps + UI-адаптером**; прямые `MCPToolset`-инстансы, явные идентификаторы и v1-line — не затронуты. Митигация: явный `id=` для всех MCP-toolset'ов, не стримить ранные события наружу, обновиться |
| **CVE-2026-149781 / GHSA-985j-fggj-xw7r** (публ. 2026-12-11) | 6.8  | pydantic-ai-harness: два пути конвертировали данные обратно в файловые типы **по форме** — mapping из tool-результата, CodeMode-сниппета или внешнего ответа на deferred-вызов мог стать файлом, который следующий запрос скачивает/референсит → SSRF / чтение s3:// с кредами приложения                                                            | v2.x до фикса (проверить в GHSA; публикация в день v2.81.0)         | патченный релиз на дату advisory; первый после публикации — **v2.81.0**                                          | **Да для v2.79.0/v2.80.0 при недоверенных tool-результатах/CodeMode/deferred-ответах**. Митигация: обновление до ≥ v2.81.0; ограничение egress; валидация входных данных инструментов                                         |

**Вывод по совместимости и безопасности:** v2.79.0 как базовая линия исследования корректна (все механики отчёта в ней есть), но **как production-версия — нет**: два CVE, опубликованных после неё (142788, 149781), затрагивают паттерны из этого же отчёта (MCP Apps + UI-адаптеры; file-реконструкция из tool-результатов/CodeMode). Рекомендация: исследование против v2.79.0, развёртывание — ≥ v2.81.0 (плюс мониторинг GHSA-страниц). Диапазоны затронутых версий обоих свежих CVE требуют сверки с GHSA (страницы advisories недоступны из исследовательской среды — таймауты; NVD-описания и даты подтверждены).

---

## 15. Сравнение с другими фреймворками

Версии на 11–12 декабря 2026 (PyPI/npm registry API + README, документации; сборка двух исследовательских сабпроцессов, уровни уверенности там же). Ключ: **системы занимают разные архитектурные слои** — библиотека (Pydantic AI, Agno-либ часть, CrewAI, OpenAI SDK, MAF), платформа-сервер (AgentOS/Agno, Archestra), оркестратор чужих рантаймов (AgentTeams), низкоуровневый рантайм-примитив (LangGraph), TUI-продукт (Pax; вне таблицы).

| Критерий             | Pydantic AI 2.79                                                                      | Mastra 1.89 (TS)                     | Agno 3.3.3                               | CrewAI 1.15.52                     | LangGraph 1.3.3                     | MAF 1.27                                        | OpenAI Agents SDK 0.27                       | Archestra 1.5.1                     | AgentTeams 1.2.9                     |
| -------------------- | ------------------------------------------------------------------------------------- | ------------------------------------ | ---------------------------------------- | ---------------------------------- | ----------------------------------- | ----------------------------------------------- | -------------------------------------------- | ----------------------------------- | ------------------------------------ |
| Agent Runtime        | ядро-граф + Harness Coder                                                             | Agent + workflows, dev-сервер        | Agent + AgentOS (durable-сервисы)        | Crew/Task/Flow                     | StateGraph + super-steps            | Agent + Harness Agent + Workflows               | Runner, SandboxAgent, Realtime               | платформа-шлюз, внешние рантаймы    | K8s-оркестрация контейнеров          |
| Capability-система   | **первоклассная** (AbstractCapability + Namespace + ленивость)                        | hooks/processors                     | компоненты + callable factories          | Crews/Flows/planning               | нет (runtime-примитивы)             | Harness-батареи                                 | guardrails/sessions/sandbox-caps             | hooks/plugins/mini-apps             | plugin platform + templates          |
| Tool-метаданные      | **ToolAnnotations (5 полей)**                                                         | нет (side-effect-совет)              | нет (флаги подтверждений)                | нет (ToolFailure)                  | нет                                 | read-only/write только в auto-approval файловых | MCP-annotations advisory в approval-callback | нет                                 | нет                                  |
| Dynamic tool loading | **defer_loading + tool search + load_capability + MCP tools=**                        | ToolSearchProcessor                  | callable factories                       | «custom:» строки                   | нет                                 | нет                                             | ToolSearchTool (deferred)                    | progressive (search_tools+run_tool) | нет (skills on demand)               |
| MCP                  | **MCPToolset (FastMCP, tools=, per-run auth, SEP-1686)**                              | клиент+сервер, typegen               | MCPTools + AgentOS-сервер                | mcps-строки, фильтры               | через langchain[mcp]                | hosted MCP (Foundry), Toolbox, A2A              | 3 транспорта + HostedMCPTool                 | gateway (OAuth+OBO), registry       | декларативные mcpServers через шлюз  |
| Skills               | SKILL.md → deferred capabilities                                                      | только dev-facing                    | dev-facing                               | **runtime SKILL.md-пакеты**        | нет                                 | Agent Skills (Harness)                          | LocalDirLazySkillSource (sandbox)            | SKILL.md + marketplace              | skills.sh (80k+) + Nacos             |
| Memory               | Conversation + MEMORY.md + compaction                                                 | Observational Memory                 | user-memory, agentic                     | единая LLM-Memory + RecallFlow     | store + checkpointer                | providers + semantic                            | Session (8+ бекендов) + agent-memory         | RAG knowledge base                  | MinIO-обмен + stateless workers      |
| Context management   | компакция (многоуровневая + v2.80 InContext)                                          | processors                           | Context Providers                        | respect_window + better_compaction | вне core (Deep Agents)              | compaction, bounded looping                     | compaction, context mgmt                     | >32KB → файлы                       | общий файловый обмен                 |
| Делегация            | SubAgents + ModelOption + judge                                                       | сабагенты-инструменты + workflows    | Team (coordinate/route/broadcast)        | manager + allow_delegation         | сабграфы + supervisor               | Handoff/Magentic/Concurrent                     | handoffs + as_tool                           | сабагенты + A2A                     | Manager→Leader→Workers (комнаты)     |
| Durable              | **плагин: Temporal/DBOS/Prefect/Hatchet/Absurd/Lambda + in_flight + deferred-tokens** | workflows durable (лизы, restart)    | AgentOS durable + queue                  | Flows @persist + checkpoints       | **checkpointer-ядро** + time travel | superstep-checkpoints (File/Cosmos/Foundry)     | RunState resume (не движок)                  | нет                                 | recovery воркеров + task state       |
| HITL                 | AskUser + deferred-токены                                                             | suspend/resume + askUser             | needs_confirmation/user_input + Approval | human_input + @human_feedback      | **interrupt()/resume**              | request_info + tool approval                    | ToolApprovalItem + RunState                  | каналы + guardrail-approval         | человек в каждой комнате (IM-native) |
| Permissions          | authority + approval_required + sandbox-провайдеры                                    | requireToolApproval + beforeToolCall | gating + RBAC (AgentOS)                  | слабые (security_config)           | нет                                 | approval-политики + auto-approval rules         | approval-гейты + sandbox manifest            | RBAC/SSO/OBO/Agent Identity         | уровни людей 1–3 + gateway           |
| Observability        | Logfire + OTel                                                                        | OTel + Studio + экспортёры           | AgentOS tracing                          | event bus + 12 интеграций          | LangSmith                           | OTel + DevUI                                    | встроенный tracing + UI                      | OTel + Prometheus + Insights        | AgentLoop + Dashboard                |
| Расширяемость        | **capabilities + entry points + AgentSpec**                                           | processors/hooks/storage             | toolkits/hooks/factories                 | tools/flows/protocols              | редьюсеры/checkpointers             | middleware/YAML-агенты                          | providers/sessions/guardrails                | hooks/plugins/registry              | 6 harness-рантаймов + плагины        |
| Runtime independence | Python-библиотека (без сервера) + внешние движки                                      | TS/Node                              | Python-либа + self-hosted OS             | Python-либа + AMP                  | Python-либа (+JS)                   | Python + .NET + Go                              | Python-либа (100+ LLM) + JS                  | self-hosted платформа               | надстройка над чужими рантаймами     |

**Сильные стороны Pydantic AI относительно каждого:** против Mastra — типизация, capability-модель и поведенческие метаданные против просто-инструментов; против Agno — отсутствие необходимости в отдельном сервере для базового сценария, зрелая durable-модель; против CrewAI — инженерная строгость (аннотации, authority, ленивость) вместо ролевой эвристики; против LangGraph — высокий уровень (готовые механики агента) при сохранении низкоуровневых хуков; против MSAF — vendor-нейтральность и легковесность (но MAF сильнее в .NET/облаке Microsoft); против OpenAI SDK — провайдеро-независимость + аннотации + настоящий durable; против Archestra/AgentTeams — библиотека, встраиваемая в чужую ОС (Archestra — платформа-шлюз, AgentTeams — оркестратор контейнеров; обе решают другой масштаб). **Слабые:** нет собственной платформы/сервера (нужно строить), нет поведенческих метаданных в UI-слое (адаптеры), CVE-история 2026 показывает чувствительность сериализационных путей, Pax — beta.

## 16. Интеграция в SuperAgents OS

![Интеграция в SuperAgents OS](mermaid_pydantic_ai/pai5_superagents.png)

_Рисунок 5: целевая архитектура: SuperAgents OS (ToolRegistry + PermissionBroker + EventBus) нативно в TypeScript; опциональный Python-рантайм (pydantic-ai ≥ v2.81.0 + durable-движок) за контрактом AgentSpec/MCP._

Рамка: ничего не переписывать; новые механизмы — как сервисы и паттерны поверх Kernel → Services → Panels, EventBus, DI (`registerFactory`), Dexie/IndexedDB, sql.js; без PostgreSQL/NestJS/Prisma/Redis/Socket.io/BullMQ (для них нет технического обоснования в браузерной ОС). Для каждого направления: проблема → механизм Pydantic AI → реализация → интерфейсы → валидация → приоритет.

### A. Tool Metadata Registry

- **Проблема**: инструменты SuperAgents OS описаны кодом, а не поведением; подтверждения и лимиты не могут опираться на машиночитаемые свойства.
- **Механизм**: `ToolAnnotations` (5 полей, None-семантика, «never sent to model») + `ToolDefinition`-словарь (timeout, durable, requires_approval).
- **Реализация**: TS-интерфейс `ToolMetadata` (схема 4.5) в ядре ОС; таблица Dexie `tool_registry`; каждый сервис регистрирует инструменты через `registerFactory`-провайдер с метаданными; EventBus-событие `tool.registry.updated`.
- **Интерфейсы**: `ToolRegistry.register(metadata)`, `ToolRegistry.search(query)`, `PermissionBroker.evaluate(tool, args, ctx)`.
- **Валидация**: юнит-тесты семантики None; снапшот-тест «метаданные всех зарегистрированных инструментов заполнены» (None — только у осознанно неизвестных полей, как sql_query).
- **Приоритет: High** (фундамент для B/C/D/E).

### B. Dynamic Capability Registry

- **Проблема**: агенты носят весь набор способностей постоянно; расширения требуют кода.
- **Механизм**: `CapabilityNamespace`-тиры (types/names/entry_points/modules/builtin), ленивая резолюция, `load_capability` + `CapabilityLoadDeltaPart` (выживание компакции), `ToolAvailabilityDeltaPart`.
- **Реализация**: TS-эквивалент: `CapabilityRegistry` с `names: Map<string, () => Promise<Module>>` (динамический import — родной ленивый механизм браузера); каталог capability = имя+описание в контексте агента; загрузка по вызову модели; после компакции диалога — повторная вставка маркеров загрузки (правило `_capability_loads.py`).
- **Интерфейсы**: `CapabilityRegistry.register(name, loader, description)`, `Agent.attachCapability(name)`, `EventBus: agent.capability.loaded/unloaded`.
- **Валидация**: тест «агент без загрузленной capability не содержит её инструментов в запросе»; тест «после компакции загрузка восстанавливается»; конфликт имён — ошибка регистрации.
- **Приоритет: High**.

### C. MCP и обнаружение инструментов

- **Проблема**: тысячи возможных инструментов нельзя класть в контекст каждого агента.
- **Механизм**: `MCPToolset(tools=...)` (kept-список + ленивая сессия), `defer_loading`, tool search, фильтрующие обёртки.
- **Реализации**: (1) `McpRegistry` (Dexie: серверы, health, кэш `list_tools` с TTL); (2) `attachTools(ids)` в сессию агента — kept-подмножество; (3) поисковый инструмент `find_tools(query)` — модель получает каталог и запрашивает attach; (4) для браузерных ограничений — MCP-коннектivity через OpenCode Desktop-бэкенд или Python-мост (см. F), локально в браузере — только HTTP-транспорт.
- **Интерфейсы**: `McpRegistry.list(serverId)`, `Session.attachTools(toolIds)`, `EventBus: session.tools.changed`.
- **Валидация**: измерение размера контекста до/после (цель: без изменений при каталоге из 1000+); ленивое подключение — только при первом вызове.
- **Приоритет: Medium-High**.

### D. Durable Task Execution

- **Проблема**: фоновые задачи и восстановление после сбоёв — вручную; чекпойнты ad-hoc.
- **Механизм**: операции-как-журнал (durable_exec), `RunContext.in_flight` (drain/cancel/detach), deferred-токены, `durable_unsupported_reason`.
- **Реализация (нативно TS)**: `TaskJournal` (append-only Dexie-лог шагов; идемпотентные ключи для сетевых вызовов; replay после рестарта); политики окончания фоновой работы — drain/cancel/detach в `AgentRuntime`; для тяжелых durable-сценариев — внешний Python-рантайм (Pydantic AI + Temporal/DBOS) за мостом.
- **Интерфейсы**: `TaskJournal.append(runId, step, result)`, `TaskJournal.replay(runId)`, `EventBus: task.checkpointed/resumed`.
- **Валидация**: kill-тест (перезагрузка вкладки/сервиса посреди многошаговой задачи → продолжение с последнего шага без дублей побочных эффектов).
- **Приоритет: Medium** (нативная часть) / **Low** (внешний движок — по мере потребности).

### E. Governance

- **Проблема**: подтверждения read/write/execute сегодня решения по месту; нет единообразия и аудита.
- **Механизм**: policy engine из 12.3: `risk = f(annotations, effects, args)`; authority-кап (никогда не повышаем); approval-цикл DeferredToolRequests/HandleDeferredToolCalls; WrapUpAtLimits.
- **Реализация**: `PermissionBroker`-сервис поверх существующей модели подтверждений AssistantPanel: метаданные → риск-класс → решение (авто / подтверждение / отказ) → append-only аудит-запись; authority-колонка для всех текстовых источников контекста (10.3).
- **Интерфейсы**: `PermissionBroker.evaluate(tool, args, ctx): Decision`, `EventBus: permission.requested/granted/denied`.
- **Валидация**: табличные тесты всех 9 примеров из 4.5; инвариант «обёртки не поднимают authority»; фаззинг аргументов.
- **Приоритет: High**.

### F. Делегация агентов (Python-рантайм как исполнитель)

- **Проблема**: специализированные агенты (research, code, judge) с моделями/библиотеками вне браузера.
- **Механизм**: AgentSpec (YAML/JSON) + CapabilityNamespace + SubAgents + MCP-интероп + durable.
- **Реализация**: тонкий мост SuperAgents OS ⇄ Python-рантайм: ОС создаёт `AgentSpec` (данные) → рантайм (pydantic-ai ≥ v2.81.0) исполняет → результаты/события через web-API/MCP назад в EventBus; OpenCode Desktop остаётся средой кодинга, pydantic-ai-агенты — для исследовательских/долгих задач по желанию.
- **Интерфейсы**: `PyAgentRuntime.submit(spec, callback)`, REST/MCP-эндпойнты; для OpenCode — ACP/MCP-мост уже существующего вида.
- **Валидация**: e2e-сценарий делегации research→code→judge с независимой проверкой (эксперимент 6).
- **Приоритет: Medium** (запускается после A/B/E).

### G. Memory и контекст (WikiBrain)

- **Проблема**: смешение персистентных знаний и временного контекста; экономия контекста.
- **Механизм**: Skills-as-deferred-capabilities; RepoContext-стратегии; ConversationStore (branch/fork); MEMORY.md.
- **Реализация**: WikiBrain-статьи как deferred capabilities (имя+описание в каталоге, тело по `load_capability`-аналогу); проектный контекст — трёхуровнево (AGENTS.md-эквивалент ОС + пользовательские + операторские, с authority); диалоги — Dexie-лог «каждое сообщение один раз» + branch/fork для дебатов и синтеза.
- **Интерфейсы**: `WikiBrain.asCapability(articleId)`, `Conversation.branch(conversationId, entryId)`.
- **Валидация**: измерение экономии контекста на research-агенте (эксперимент 1/2); тест authority-инварианта.
- **Приоритет: Medium-High**.

### H. OpenCode Desktop

- **Проблема**: capabilities, скиллы, план-режим, ветвление сессий для dev-воркфлоу.
- **Механизм**: всё из 9.3 — PlanModeGuard, Skills, fork, WrapUpAtLimits, detect_loops, verification.
- **Реализация**: профили агента OpenCode (plan-режим: фильтрация write-инструментов + `exit_plan`-сообщение; скиллы: SKILL.md-папки проекта/пользователя с ленивой загрузкой; сессии: fork/rewind над логом; лимиты: wrap-up-запрос вместо обрыва).
- **Валидация**: UX-тесты 5 сценариев (план → утверждение → исполнение; скилл из каталога; fork дебага; wrap-up у лимита бюджета; цикл-детекция).
- **Приоритет: Medium**.

---

## 17. Шесть практических экспериментов

Все эксперименты прототипируются без изменения архитектуры SuperAgents OS (новые сервисы регистрируются через DI). Python-инфраструктура нужна только экспериментам 5 и 6 (части B); 1–4 реализуются на TypeScript.

**Эксперимент 1 — Универсальная схема метаданных инструментов** (TS). _Цель_: единый реестр с поведенческими метаданными. _Гипотеза_: все существующие инструменты SuperAgents OS описываются схемой 4.5 без потери информации; None-поля — только там, где поведение действительно неизвестно. _Архитектура_: ToolRegistry-сервис + Dexie. _Интерфейсы_: `register/search/evaluate`. _Данные_: 30–60 инструментов ОС. _События_: `tool.registry.updated`. _Тесты_: миграция всех инструментов; противоречия (read_only с write-эффектами) ловятся линтером регистрации. _Критерий успеха_: 100% инструментов зарегистрированы; ≥90% аннотаций непротиворечивы. _Сложность_: низкая (2–3 дня). _Зависимости_: нет. _Риски_: неполнота effects — лечится итеративно. _Приоритет_: немедленный.

**Эксперимент 2 — Динамический реестр и ленивая загрузка** (TS). _Гипотеза_: каталог из 500+ инструментов занимает <2 тыс. токенов контекста; attach по требованию не ломает сессии. _Архитектура_: CapabilityRegistry (dynamic import) + find_tools + attachTools. _Тесты_: контекст-размер до/после; выгрузка после компакции; конфликт имён. _Критерий_: экономия контекста ≥5× против «всех инструментов сразу»; 0 потерь загруженных capability после компакции. _Сложность_: средняя (1–2 недели). _Риски_: циклы зависимостей — запрещать на регистрации.

**Эксперимент 3 — Обнаружение и активация capability** (TS). _Гипотеза_: модель корректно выбирает момент загрузки скилла (precision/recall против ручной разметки 20 задач). _Архитектура_: Skills-эквивалент над WikiBrain-статьями. _Метрики_: точность выбора, экономия токенов. _Критерий_: ≥80% правильных решений загрузки; экономия ≥40%. _Сложность_: средняя. _Риски_: модель грузит «на всякий случай» — регулировать описаниями when_to_use.

**Эксперимент 4 — Риск-ориентированный policy engine** (TS). _Гипотеза_: risk-классификация по метаданным ≥90% согласована с ручной разметкой 200 вызовов; время решения <50 мс. _Архитектура_: PermissionBroker + 9 тестовых инструментов (4.5) + approval-модаль. _Тесты_: таблица 9 случаев; фаззинг; инвариант authority. _Критерий_: 0 пропущенных классов ≥3; полный аудит-след. _Сложность_: средняя (1 неделя). _Риски_: False positives → настройка порогов.

**Эксперимент 5 — Durable-задача с чекпойнтом и восстановлением** (TS-журнал + опционально Python). _Гипотеза_: kill-тест (обрыв на середине 10-шаговой задачи с 2 сетевыми вызовами) возобновляется без дублей побочных эффектов. _Архитектура_: TaskJournal (Dexie, append-only, идемпотентные ключи) поверх существующих фоновых задач. _Тесты_: обрыв на каждом шаге; повторный replay; drain/cancel/detach. _Критерий_: 100% возобновление, 0 дублей. _Сложность_: средняя. _Python-вариант_: та же задача через pydantic-ai + Temporal для сравнения стоимости/сложности.

**Эксперимент 6 — Гетерогенная делегация с независимой проверкой** (TS + Python). _Гипотеза_: связка research-агент (модель A) → code-агент (OpenCode/модель B) → judge (модель C) завершает 8 из 10 задач корректно; judge ловит ≥80% подмен. _Архитектура_: мост из 16.F; AgentSpec для каждого агента; события делегации в EventBus. _Тесты_: 10 сидированных задач + 10 с намеренными ошибками code-агента. _Критерий_: см. гипотезу. _Сложность_: высокая (2–3 недели). _Риски_: стабильность моста — сначала 5.

---

## 18. Финальная архитектурная рекомендация

**Стратегия A (Pydantic AI как внешний рантайм всего)**: преимущества — зрелость capabilities/durable; недостатки — жёсткая связка с Python-стеком, потеря браузерных преимуществ (Dexie, EventBus-центричность), удвоение источников правды; сложность высокая; зависимости: Python-сервис в always-on; производительность: сетевой хоп на каждый ход; безопасность: расширенная поверхность (CVE-история сериализации); поддерживаемость: два языка; гибкость: низкая (замена фреймворка = замена ядра). Не рекомендуется.

**Стратегия B (перенос паттернов без фреймворка)**: преимущества — нулевые новые зависимости, полный суверенитет, всё в TypeScript-стеке; недостатки — не используются готовые Python-механики (durable-движки, Coder), повторная реализация мелочей; сложность средняя; производительность нативная; безопасность — своя поверхность; гибкость максимальная.

**Стратегия C (гибрид: ОС — знания/агенты/проекты/governance; pydantic-ai — специализированное Python-исполнение)**: преимущества — лучшее из обоих (контракт AgentSpec как граница; MCP/ACP как транспорт; durable для тяжёлых задач); недостатки — операционная сложность моста, два стека в отладке; сложность выше B, ниже A; зависимости: один опциональный Python-процесс; безопасность: мост — минимальный эксплойт-поверх (спецификация данных, не кода); гибкость высокая (pydantic-ai заменяем по контракту AgentSpec+MCP).

**Рекомендация: B как базовая стратегия, C как опциональный профиль.** Конкретно: немедленно — эксперименты 1, 4, 2 (метаданные → governance → ленивость: это ядро ценности и он не создаёт связки); затем 3 и 5 (нативные скиллы/чекпойнты); C включать точечно — эксперимент 6, когда появляются задачи, требующие Python-механик (Temporal-grade durable, специфичные библиотеки, judge-модели вне браузера), причём pydantic-ai в мосте всегда ≥ v2.81.0 и всегда за контрактом AgentSpec/MCP — тогда замена внешнего рантайма не задевает SuperAgents OS. Так ОС получает универсальный реестр инструментов, динамическую загрузку, поведенческое governance и durable-паттерны **без срастания с одним агентным фреймворком** — центральный вопрос задания решён: связность через открытые контракты данных (метаданные, спеки, события), а не через код фреймворка.

---

## 19. Справочная таблица исходного кода

Ключевые файлы для навигации по репозиторию (тег v2.79.0; полная таблица с описаниями — раздел 13):

| #   | Путь                                                                           | Символ                                                           | Роль                      |
| --- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------- | ------------------------- |
| 1   | `pydantic_ai_slim/pydantic_ai/tools.py`                                        | `ToolAnnotations` (:757), `ToolDefinition`                       | поведенческие метаданные  |
| 2   | `pydantic_ai_slim/pydantic_ai/mcp.py`                                          | `MCPToolset` (:787), `_map_tool_annotations` (:2369)             | MCP-стек, kept-список     |
| 3   | `pydantic_ai_slim/pydantic_ai/agent/spec.py`                                   | `AgentSpec` (:87), `CapabilityNamespace` (:359)                  | спеки и резолюция имён    |
| 4   | `pydantic_ai_slim/pydantic_ai/capabilities/abstract.py`                        | `AbstractCapability` (:272), `durable_unsupported_reason` (:742) | capability-контракт       |
| 5   | `pydantic_ai_slim/pydantic_ai/capabilities/deferred_tool_handler.py`           | `HandleDeferredToolCalls` (:49)                                  | цикл подтверждений        |
| 6   | `pydantic_ai_slim/pydantic_ai/_capability_loads.py`                            | `keep_loaded_state`                                              | загрузки против компакции |
| 7   | `pydantic_ai_slim/pydantic_ai/durable_exec/_base.py`                           | durable-ран, operations                                          | ядро durable              |
| 8   | `pydantic_ai_slim/pydantic_ai/in_flight.py`                                    | `InFlightOnEnd` (drain/cancel/detach)                            | фоновая работа            |
| 9   | `pydantic_ai_slim/pydantic_ai/workspaces/authority.py`                         | `AuthorityWorkspace`                                             | авторитет файлов          |
| 10  | `pydantic_ai_slim/pydantic_ai/conversation_store.py`                           | `ConversationStore` (branch/fork)                                | сессии                    |
| 11  | `pydantic_ai_slim/pydantic_ai/toolsets/approval_required.py`                   | `ApprovalRequiredToolset`                                        | механизм одобрения        |
| 12  | `src/pydantic_ai_harness/pydantic_ai_harness/skills/_capability.py`            | `Skills` (:101)                                                  | скиллы                    |
| 13  | `src/pydantic_ai_harness/pydantic_ai_harness/repo_context/_capability.py`      | `RepoContext`                                                    | репо-контекст             |
| 14  | `src/pydantic_ai_harness/pydantic_ai_harness/plan_mode/_capability.py`         | `PlanModeGuard`                                                  | план-режим                |
| 15  | `src/pydantic_ai_harness/pydantic_ai_harness/wrap_up_at_limits/_capability.py` | `WrapUpAtLimits` (:64)                                           | мягкое завершение         |
| 16  | `src/pydantic_ai_harness/pydantic_ai_harness/background_tools/_capability.py`  | `BackgroundTools`                                                | фон по long_running       |
| 17  | `src/pydantic_ai_harness/pydantic_ai_harness/subagents/__init__.py`            | `SubAgent`, `DelegationTask`, `DynamicAgentSpec`                 | делегация                 |
| 18  | `src/pydantic_ai_harness/pydantic_ai_harness/file_system/_capability.py`       | `FileSystem` (root_dir, max_media_bytes:137)                     | файлы                     |
| 19  | `src/pydantic_ai_harness/pydantic_ai_harness/convert_files/_capability.py`     | `ConvertFiles`                                                   | конверсия медиа           |
| 20  | `src/pydantic_ai_harness/pydantic_ai_harness/cdp_browser/_capability.py`       | `CDPBrowser`                                                     | raw CDP                   |
| 21  | `src/pydantic_ai_pax/pydantic_ai_pax/paths.py`                                 | `pax_dir` (:30)                                                  | миграция .clai→.pax       |
| 22  | `SECURITY.md`, `THREAT_MODEL.md`                                               | (документы)                                                      | политика безопасности     |

---

## 20. Первичные источники

1. Репозиторий (клон, тег v2.79.0, коммит 2f7048f): https://github.com/pydantic/pydantic-ai — все пути разделов 13/19 прочитаны из первых рук; `git log v2.78.0..v2.81.0` для версионного аудита.
2. Release notes: теги v2.78.0 (2026-12-02), v2.79.0 (2026-12-04), v2.80.0 (2026-12-08), v2.81.0 (2026-12-11) — по истории git и `docs/changelog.md`.
3. Статья политики безопасности: `SECURITY.md`, `THREAT_MODEL.md` (включая «PromptInjectionDefender is a classifier, not a security boundary», #16883).
4. CVE-записи (NVD REST API, проверено 2026-12-12): CVE-2026-54249/GHSA-h7p7-w5gc-xj3w; CVE-2026-65975/GHSA-jpr8-2v3g-wgf9; CVE-2026-133505/GHSA-4cj4-hgwf-4hc4; **CVE-2026-142788/GHSA-mgmv-r532-pg36** (публ. 2026-12-07); **CVE-2026-149781/GHSA-985j-fggj-xw7r** (публ. 2026-12-11). Диапазоны версий свежих CVE — сверять с GHSA-страницами (из среды недоступны).
5. Документация: ai.pydantic.dev / pydantic.dev/docs/ai (интерфейсы Harness/Pax упоминаются из README пакетов в репо; сайт напрямую из среды не открывался — сведения взяты из inside-repo docs и кода).
6. Сравнительные системы (через два исследовательских сабпроцесса, декабрь 2026): Mastra 1.89.0 (npm; mastra.ai/docs), Agno 3.3.3 (PyPI; docs.agno.com), CrewAI 1.15.52 (PyPI; docs.crewai.com — .md-страницы прочитаны напрямую), LangGraph 1.3.3 (PyPI; docs — напрямую), Microsoft Agent Framework 1.27.0 (PyPI; learn.microsoft.com), OpenAI Agents SDK 0.27.0 (PyPI; openai.github.io), Archestra platform 1.5.1 (GitHub API + docs.archestra.ai), AgentTeams v1.2.9 (github.com/agentscope-ai/AgentTeams + design-док).
7. Предыдущий отчёт серии: «Microsoft Freehand: минимальные харнесы и адаптивная автономия» (Research_Brief_Microsoft_Freehand_RU) — паттерны meter/last_good/permission-уровней переиспользуются в разделах 10/12/16.

_Отчёт подготовлен 12 декабря 2026 г. Исходная линия — v2.79.0; все более поздние функции явно помечены номером версии. Диаграммы: PNG и .mmd-исходники — в папке mermaid_pydantic_ai/ рядом с отчётом._
