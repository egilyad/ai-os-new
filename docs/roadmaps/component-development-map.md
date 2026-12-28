# Component Development Map — VisualMind / SuperAgents OS

**Дата среза:** 2026-12-20  
**Основа:** Component Registry PR #57, исходный пакет из 20 Markdown-вложений Gmail, аудит репозитория по каждому проверенному компоненту.  
**Статус карты:** initial baseline; статусы не означают, что компонент уже реализован или принят.

## 1. Назначение

Эта карта связывает:
- паспорт компонента в `src/component-registry/registry.ts`;
- исходные ТЗ и исследования;
- аудит репозитория;
- существующие реализации и зависимости;
- проверки, блокеры и следующий допустимый шаг.

Исходные документы остаются первоисточниками. Статья Wiki должна быть индексом/контекстом и ссылаться на исходный документ, а не подменять его пересказом.

## 2. Сводная карта компонентов

| Component ID | Компонент | Документы из исходного пакета | Аудит репозитория | Реализация по текущему паспорту | Меню | Следующий шаг |
|---|---|---:|---|---|---|---|
| `stochastic-exclusion-search` | Stochastic Exclusion Search (SES) | 1 | R0 integration audit completed | SES not implemented; SS provides provider, embeddings, storage and analysis building blocks | Видим | Define shared request-capacity gate and generic analysis dataset seam; keep SES sequential accepted-history loop separate |
| `role-stochastic-search` | Role Stochastic Search | 1 | R0 integration audit completed | R1 foundation: RoleService readiness, immutable snapshots/applier, schedule planner, shared executor/capacity gate, isolated Dexie experiment/run/attempt storage; runner and analysis pipeline remain incomplete | Видим | Complete runner orchestration: concurrency, atomic attempt/result persistence, resume/retry and role-drift pause/decision |
| `concept-blending` | Concept Blending | 2 | Завершён: текущий debate helper проверен | Частично: debate helper; standalone workflow не реализован | Видим | Спроектировать отдельную standalone-операцию, сохранив debate helper |
| `knowledge-gap-discovery` | Knowledge Gap Discovery (KGD) | 12 исходников пакета (11 общих + 1 KGD-only) | Завершён: E0 report создан | Не реализован; есть смежные extraction/claims/embedding blocks | Видим | Провести E1 pilot и подтвердить real embeddings + analyst/judge |
| `enriched-knowledge` | Enriched Knowledge (EK) | 11 общих документов KGD+EK | Завершён: E0 report создан | Не реализован; есть search/Wiki/knowledge adapters, но общий fetch не подтверждён | Видим | Закрыть KGD E1 и safe-fetch/provenance contract; обогащать только approved gaps |
| `topic-research-system` | Topic Research System (TRS) | 3 | Завершён: R0 audit report создан | Не реализован как единый TP → QGR → CM workflow; TopicGraph/ResearchEngine смежные | Видим | Подготовить полноценное engineering spec и пилот A/B/C/D |
| `agent-presence-system` | Agent Presence System | 1 | Завершён: R0 audit report создан | R1 baseline реализован: state machine, adapter, store, SVG renderer, AssistantFace, отдельная панель и transition journal; CI не подтверждён | Видим | Проверить CI/tests на текущем HEAD; затем mobile, reduced-motion и accessibility audit |

## 3. Инвентарь исходного пакета — 20 документов

Все файлы найдены во вложениях Gmail-письма `vtorayaseriyatz777` от 2026-12-19. Ниже указаны точные исходные имена. Отдельная Wiki-статья/slug для каждого файла должна быть назначена только после создания статьи и проверки её наличия в корпусе Wiki.

### SES (1)
- `STOCHASTIC_EXCLUSION_SEARCH_ENGINEERING_SPEC_RU.md` — инженерное ТЗ v1.0.

### Role Stochastic Search (1)
- `ROLE_STOCHASTIC_SEARCH_ENGINEERING_SPEC_RU.md` — инженерное ТЗ v1.0.

### Concept Blending (2)
- `CONCEPT_BLENDING_IMPLEMENTATION_SPEC_RU.md` — implementation spec v1.0-draft.
- `CONCEPT_BLENDING_REPOSITORY_AUDIT_RU.md` — аудит; документ прямо сообщает, что аудит кода не проведён и исходный код в среде подготовки был недоступен.

### KGD + EK (12; общие документы, не дублировать как 24 самостоятельных источника)
- `KNOWLEDGE_GAP_DISCOVERY_ENRICHED_KNOWLEDGE_ENGINEERING_SPEC_RU.md` — родительское инженерное ТЗ v1.0.
- `KGD_EK_ARCHITECTURE.md` — архитектура v1.1.
- `KGD_EK_DATA_MODEL.md` — модель данных v1.1.
- `KGD_EK_IMPLEMENTATION_SPEC.md` — спецификация реализации v1.1.
- `KGD_EK_EVENTS_AND_CONTRACTS.md` — события и контракты v1.1.
- `KGD_EK_UI_SPEC.md` — UI-спецификация v1.1.
- `KGD_EK_EXECUTION_PLAN.md` — последовательный план E0–E5.
- `KGD_EK_FILE_TREE.md` — дерево файлов v1.1.
- `KGD_EK_REPOSITORY_INTEGRATION.md` — интеграция с репозиторием v1.1.
- `KGD_EK_TESTING_SPEC.md` — тестовая спецификация v1.1.
- `KGD_EK_OPEN_QUESTIONS.md` — реестр AU-Q и открытых вопросов.
- `KGD_EK_COVERAGE_AND_COMPLETENESS.md` — уточнение Coverage vs Completeness v1.1.

### Topic Research System (3)
- `TOPIC_PROFILER_REPOSITORY_AUDIT_RU.md` — аудит Topic Profiler / Question Grid Runner / Coverage Matrix.
- `QUESTION_GRID_COVERAGE_RESEARCH_RU.md` — исследование концепций; не инженерное ТЗ.
- `TOPIC_RESEARCH_SYSTEM_PRE_SPEC_RU.md` — PRE-SPEC; не считать implementation-ready ТЗ.

### Agent Presence System (1)
- `AGENT_PRESENCE_SYSTEM_RESEARCH_RU.md` — техническое исследование и предпроектная архитектура.

## 3.1. Первый аудит: Stochastic Exclusion Search

**Статус:** R0 integration audit завершён. Реализация SES не подтверждена. Полный отчёт: [SES + Role Stochastic Search R0 integration audit](../sessions/2026-12-20-ses-role-stochastic-integration-r0.md).

**Подтверждённые точки интеграции:**
- Runner: `src/kernel/services/stochastic-search/stochastic-search-service.ts`; contract: `src/kernel/contracts/stochastic-search.ts`.
- Storage: `src/kernel/services/stochastic-search/stochastic-search-storage.ts`; shared DB: `src/kernel/services/dexie-schema.ts`, versions: `src/kernel/services/dexie/schema-versions.ts`.
- Analysis: `src/kernel/services/stochastic-search/stochastic-analysis-service.ts`, `stochastic-analysis-storage.ts`, `finding-extractor.ts`.
- Provider: `ILLMClientService.chat()`, DI key `llmClientService`; embedding: `IEmbeddingPort.embed()`, DI key `embeddingService`.
- Registration: `src/kernel/service-registration/phase112-stochastic-search.ts`; canonical EventBus registry group 10.

**Что фактически делает SS:** заранее создаёт run-записи с одинаковым вопросом; worker pool выполняет независимые запросы с concurrency 1–10. Внутри сервиса есть AbortController и resume/stop. RPM/TPM reservation logic теперь вынесена в общий `ProviderCapacityGate`, зарегистрированный singleton в Phase 112. Сохранённые ответы и SHA-256 защищены от перезаписи. Пост-анализ включает извлечение находок, embeddings, cosine similarity, deduplication/merge review, contradictions, clusters и synthesis.

**Критические отличия от предположений SES-ТЗ:**
1. `runResearch()` отправляет один и тот же `research.question` как user message; нет per-run dynamic prompt/system instruction и accepted-history feedback loop. Concurrency=1 сама по себе не реализует SES.
2. В текущем коде не найден общий `StochasticRunner`, p-queue или p-retry. Оркестрация worker pool остаётся внутри `StochasticSearchService`; RPM/TPM gate уже извлечён в общий `ProviderCapacityGate`, но generic message executor ещё отсутствует.
3. `StochasticSearchAnalysisService` и storage напрямую читают таблицы `stochasticResearches/stochasticRuns` по researchId/analysisVersion. Это не универсальный pipeline для SES-owned run records.
4. Реальный provider API — `ILLMClientService`, не `LLMRegistry`.
5. Текущая Dexie schema chain: определения до v45 + динамически добавленная v46 для SS. SES/RSS tables должны добавляться в общий `SuperAgentsDB` и центральную цепочку миграций; на проверенном HEAD следующая версия — v47, если до реализации схема не изменится. Не создавать отдельный `Dexie` subclass.

**Решение R0:** SES сохраняет собственный sequential orchestration, accepted-only exclusion history, novelty gate, stop rules и доменные таблицы. Shared `ProviderCapacityGate` и dynamic-message `StochasticRunExecutor` уже извлечены и подключены к SS через singleton DI. Также `IStochasticAnalysisSourceReader` отделил metadata read от SS таблицы; default Dexie adapter оставлен. Полный analysis/finding storage port и component-owned adapters ещё нужны, чтобы переиспользовать алгоритмы без фиктивных SS records. Runtime novelty gate остаётся отдельным answer-level механизмом.

## 3.2. Второй аудит: Role Stochastic Search

**Статус:** R0 execution integration audit завершён; автоматический RoleService → agent system-prompt bridge не подтверждён. Полный отчёт: [SES + Role Stochastic Search R0 integration audit](../sessions/2026-12-20-ses-role-stochastic-integration-r0.md).

**Подтверждённые точки интеграции:**
- Canonical role service: `src/kernel/services/role-service.ts`; Role type: `src/kernel/types/role-types.ts`; storage contract: `src/kernel/contracts/storage/roles-store.ts`.
- Version history: `src/kernel/services/role-version-service.ts`.
- Agent resolver: `src/kernel/services/agent-service.ts`; normal conversation bridge: `src/kernel/services/conversation-execution-engine.ts`.
- Provider call: `ILLMClientService.chat()`; registration: `phase4-agents-roles.ts` and `phase5-routing-llm.ts`.

**Что фактически подтверждено:** RoleService загружает/сохраняет существующие роли, `getRole(roleId)` возвращает запись с `systemPrompt`, `baseTemperature`, permissions/capabilities и metadata; topology assignments синхронизируются из `roleId`. RoleVersionService сохраняет до 50 исторических снимков в local-storage adapter; `updateRole()` записывает snapshot. RolesPanel остаётся отдельной существующей системой и не заменяется новым компонентом.

**Execution bridge:** `AgentService.resolveAgent()` строит system prompt из topology node config `systemPrompt/prompt` и добавляет skill prompts. `ChatExecutionEngine` передаёт именно `agent.systemPrompt` как system message. Просмотренный execution path не вызывает `RoleService.getRole(roleId)` и не добавляет `Role.systemPrompt`. Отдельный `AgentRuntime.buildSystemPrompt()` использует `cfg.role/persona/memory`, но тоже не читает RoleService. Поэтому нельзя считать текущее roleId assignment подтверждённым способом передачи полного текста Role в LLM.

**Дополнительные блокеры:**
- **Реализован первый контрактный слой:** `RoleService.init()` теперь разделяет in-flight promise, предоставляет `whenReady()`, выставляет `_initialized` только после `load()`, очищает listeners при ошибке/уничтожении и защищает от устаревшего завершения через generation guard. Добавлены lifecycle-тесты, pure `RoleSnapshotBuilder`/`RoleApplier` с SHA-256 role prompt hash, explicit provider/model (pinned by agent or supplied by frozen experiment config), замороженным снимком, agent-only baseline slot и неизменным user query, а также `RoleSchedulePlanner` с четырьмя режимами, валидацией, frozen schedule snapshot, baseline slot и resume fingerprint. Добавлен domain contract `role-stochastic-search.ts` с типами experiment/schedule/run/attempt/drift и preflight validation/freeze для конфигурации. Тесты lifecycle, snapshot builder, schedule planner, config contract, analysis source adapter, shared capacity gate и dynamic-message executor, а также существующий StochasticSearchService regression suite включены в `test:stable` и `test:coverage`, но ещё не запускались. Runner, persistence, resume/drift orchestration, analysis pipeline и UI пока не реализованы. Общие `ProviderCapacityGate` и `StochasticRunExecutor` доступны через DI и уже используются существующим SS; metadata reader seam для анализа выделен, но storage adapter ещё не обобщён.
- `addRole()` не создаёт начальный RoleVersion snapshot; `updateRole()` создаёт. `metadata.version` опциональна, а ID из RoleVersionService не является упорядоченной semantic version. Первичный детектор дрейфа — SHA-256 замороженного systemPrompt.
- `getRole()` возвращает внутренний объект, а `getAllRoles()` копирует только массив. Snapshot builder должен копировать нужные поля и не мутировать Role.

**Решение R0 / первый R1 контрактный слой:** `RoleSnapshotBuilder` и `RoleApplier` уже реализованы как pure helpers: замораживают agent base prompt/skills, explicit provider/model, выбранный role systemPrompt и SHA-256 hash; собирают per-run messages с неизменным исходным query. Generation settings остаются ответственностью будущего runner — не применять `role.baseTemperature` автоматически. Не менять topology/agent global config и не расширять permissions/tools. v1 — text-only. Следующий шаг: runner contract + persisted exact prompt/hash + role drift/resume policy. Примечание: в исходном ТЗ `round_robin` и `balanced_interleaved` формально дают одинаковый порядок при заявленном правиле остатков; это зафиксировано в R0 отчёте, алгоритм не был произвольно изменён.

## 3.3. Третий аудит: Concept Blending

**Статус:** аудит текущего кода завершён; соответствие полной standalone-спецификации — частичное.

Подтверждённые файлы:
- UI: `src/components/ConceptBlenderPanel/ConceptBlenderPanel.tsx`.
- UI-тесты: `src/components/ConceptBlenderPanel/ConceptBlenderPanel.test.tsx`.
- Логика: `src/kernel/services/debate-runtime/concept-blender.ts`.
- Контракт: `src/kernel/contracts/debate-blending.ts`.

**Что реально реализовано:** вспомогательный механизм для тупиков в дебатах. Он анализирует последние шесть аргументов, ищет заранее заданные текстовые триггеры, вычисляет интенсивность и выбирает пары из фиксированного каталога из десяти концептуальных пар. Затем строит детерминированный текст blend. Панель получает аргументы из live debate store, позволяет выбрать агента/раунд/тему, обнаружить тупик и вывести результат. Есть UI-тесты на заголовок, deadlock detection, генерацию blend и использование реальных агентов.

**Чего нет относительно standalone ТЗ:** свободный ввод 2–4 концепций + обязательной цели; Creative/Structured pipeline с LLM; input/generic/blend spaces; projection с keep/adapt/drop; emergent structure и unblending provenance; структурированная валидация/repair; develop/re-run отдельных этапов; оценка независимым судьёй; сравнение кандидатов; сохранённые сессии/checkpoints/resume; MD/JSON export. В проверенных файлах нет отдельного доменного хранилища или отдельного standalone Concept Blending service.

**Архитектурное решение:** не удалять и не переименовывать существующий debate helper. Он остаётся отдельным инструментом разрешения тупиков в дебатах. Standalone Concept Blending из исходного ТЗ — отдельная capability с собственным сервисом и UI, использующая общую инфраструктуру OS через проверенные адаптеры. Нельзя считать наличие старого ConceptBlender доказательством реализации нового компонента.

## 3.4. Четвёртый аудит: Knowledge Gap Discovery + Enriched Knowledge

**Статус:** E0 завершён для обоих паспортов. Самостоятельная KGD/EK-система в репозитории не обнаружена; подтверждены только смежные механизмы.

**KGD — найденные строительные блоки:**
- `FindingExtractor`: `src/kernel/services/stochastic-search/finding-extractor.ts` — verbatim/normalized findings с source offsets.
- Debate claim extraction/graph: `src/kernel/services/debate-runtime/debate-governor/claim-extractor.ts`, `claim-graph.ts`, `contradiction-detector.ts`.
- `EmbeddingService`: `src/kernel/services/embedding-service.ts`; реальные provider vectors через opt-in `ProviderEmbeddingService`.
- `ObsGapsService`: `src/kernel/services/obs-gaps-service.ts` — это покрытие instrumentation сервисов, а не пробелы знаний.
- `KnowledgeGeneratorService`: `src/kernel/services/knowledge-generator/knowledge-generator-service.ts` — детерминированный цикл гипотезы/свидетельств/peer review/crystallization, не corpus diagnosis.

**EK — найденные строительные блоки:**
- Внешний поиск: `src/kernel/services/research-adapters/source-adapter-registry.ts` и `source-adapters.ts`.
- Внутренний Wiki: `src/kernel/services/wiki-brain/wiki-query.service.ts`, `wiki-research.service.ts`.
- Knowledge storage: `src/kernel/services/crystal-vault/crystal-vault-service.ts`.
- Источники и claims: `src/kernel/contracts/research-engine.ts`.

**Ключевые расхождения с исходным ТЗ:**
1. `ISourceAdapter` имеет `search()`, но не общий `fetch()`; EK нужен отдельный safe-fetch слой.
2. Stochastic runs не имеют accepted/rejected статуса; завершённый прогон не становится accepted автоматически.
3. Provider embeddings включаются конфигурацией; offline hash vectors не годятся для production semantic validation.
4. `LLMClientService` позволяет выбирать provider/model и AbortSignal, но LLMRegistry и model knowledgeCutoff не найдены. Наличие двух подходящих моделей для analyst/judge нужно подтвердить в E1.
5. Главная Dexie-схема — v45; Wiki Brain изолирован в отдельной Dexie DB v3. Предпочтительный путь — новая версия основной БД после проверки миграций.
6. EventBus, typed Zod event registry и lazy DI уже есть. Добавлять нужно только KGD/EK события и сервисные фабрики.
7. KnowledgePanel и KnowledgeGenPanel уже существуют и остаются отдельными. KGD/EK потребуют третью панель на E5.

**AU-Q:** Q1/Q2, Q4/Q5, Q9/Q10/Q11 подтверждены; Q3/Q6/Q7/Q8/Q13/Q16/Q17/Q19/Q20 частично подтверждены; Q6a/Q8a/Q12/Q14a/Q18/Q22/Q23 требуют runtime/конфигурационной проверки или специализированного решения. Полная таблица — `docs/knowledge-enrichment/E0_AUDIT_REPORT.md`.

**Go/No-Go:** E0 — completed; E1 — conditional GO; E2–E5 — NO-GO до прохождения предыдущих gates. В E1 обязательны пилотные корпуса-ловушки, ручная разметка и проверка analyst/judge/real embeddings. До успешного E1 нельзя начинать production KGD-код.

## 3.5. Пятый аудит: Topic Research System (TRS)

**Статус:** R0-аудит кода завершён. TRS как единый TP → QGR → CM workflow не реализован; обнаружена значительная смежная основа в Topic Graph и Research Engine.

**Topic Graph — сильный substrate, но не TRS:**
- `src/kernel/services/topic-graph/topic-graph-service.ts`: ingest, LLM claim extraction, source/evidence provenance, dedup, conflicts, concepts, relations, aspect decomposition, weak-aspect question suggestions.
- `src/kernel/contracts/topic-graph/types.ts`: TopicSource, TopicClaim, TopicEvidence, TopicConflict, TopicAspect и processing runs.
- `src/kernel/services/topic-graph/topic-graph-dexie.ts`: отдельная БД `aios-topic-graph`, schema v2.
- `src/components/TopicGraphPanel/TopicGraphPanel.tsx`: graph/knowledge/sources/coverage/candidates/diff views.
- `src/kernel/service-registration/phase86-topic-graph.ts`: lazy DI; LLM + embedding adapters.

**Существенная граница:** TopicGraph `decomposeAspects()` создаёт 5–10 аспектов из уже импортированных claims; `aspectQuestions()` генерирует 3–5 plain-string вопросов для слабых аспектов. Эти вопросы не являются persisted Question entities и не имеют type/priority/DAG/lifecycle/wave/budget. TopicAspect — post-hoc corpus-derived data, не полный TopicProfile.

**Coverage:** TopicGraph `completeness()` считает scalar из количества concepts/sources/claims (50/30/20) и дополнительно aspect states (covered/partial/empty). Контракт прямо оговаривает, что это не настоящая coverage. Не переиспользовать scalar как полноту TRS. CM должна быть отдельной многомерной матрицей с evidence, состояниями, confidence и knownUnknowns.

**Research Engine:**
- `src/kernel/services/research-engine-service.ts` + `src/kernel/services/research-algorithms.ts`: сессия с последовательными loops; каждый loop выполняет один поисковый запрос, snippet claim extraction и deterministic synthesis.
- Follow-up question выбирается из `newQuestions` предыдущих циклов или генерируется generic deeper-analysis fallback.
- Нет persistent QuestionGrid, question lifecycle, dependency DAG, wave execution, per-question budget, user approval checkpoints и TRS cycle orchestrator. Сессии хранятся через BucketStorageAdapter, а не в выделенной grid-схеме.

**Другие компоненты:** TopicSuggester — curated topic list; Research Cockpit/ResearchHub — агрегаторы существующих процессов. Они не заменяют TP/QGR/CM.

**Архитектурное решение:** TopicGraph использовать как источник claims/evidence и graph projection; TopicAspect — только как seed corpus-derived направлений. ResearchEngine и source adapters — как канал поиска/исполнения. Создать самостоятельные TP/QGR/CM сервисы и тонкий ResearchSessionOrchestrator. TopicGraphPanel и ResearchEnginePanel сохранить; TRS позже получает отдельную панель и отдельный пункт меню.

**Статус документов:** три исходных файла — audit/research/PRE-SPEC, не approved engineering spec. Предыдущий audit документ от 2026-12-17 утверждал, что код недоступен; это историческое ограничение среды подготовки, оно superseded текущим R0-аудитом, оригинал не переписывается.

**Gate:** R0 — completed; R1 — NO-GO до подготовки инженерного ТЗ с contracts, storage strategy, events, DI, route/menu, test matrix и acceptance criteria. Затем обязательный пилот A/B/C/D до выбора V2/V3.

Полный отчёт: `docs/topic-research-system/R0_AUDIT_REPORT.md`.

## 3.6. Шестой аудит: Agent Presence System

**Статус:** R0 завершён; R1 baseline реализован в feature branch, но полный CI для текущего HEAD не подтверждён.

**Подтверждённые основания:** canonical AgentIdentity/AgentService, runtime lifecycle, EventBus, Crew task persistence, AssistantFace и avatar helpers. Они остаются источниками и инфраструктурой; Presence не создаёт вторую систему идентичности.

**Реализованный Presence baseline:**
- Pure state machine и контракты в `src/kernel/contracts/presence.ts` и `src/kernel/services/presence/presence-state-machine.ts`: per-agent activity leases, priority arbitration, min-hold, pulse TTL, stale/duplicate suppression, authoritative replace.
- Lifecycle-managed EventBus adapter, bootstrap registration, shared PresenceStore и authoritative hydration из AgentService.
- Crew task recovery через Dexie с разрешением roleId → canonical agentId; eventRevision/lifecycle-generation guards защищают от устаревших async snapshots.
- Resume reconciliation запускается по RUNTIME_READY и visibilitychange без постоянного polling. Восстанавливаются только durable Crew task leases; Debate/Tool Approval остаются event-derived, поскольку надёжного authoritative recovery API для них нет.
- SVG renderer интегрирован с AssistantFace; reduced-motion CSS учтён; отдельная PresencePanel и отдельный пункт меню сохранены независимо от Agents и Assistant.
- Bounded PresenceTransitionStore хранит только committed transitions, имеет монотонный sequence, capacity 1000, agent filter и immutable snapshots.

**Оставшиеся ограничения:** appearance profile persistence и расширенная система сцен не входят в текущий baseline. После перезапуска нельзя считать Debate/Approval активными без отдельного authoritative query contract. Текущий CI должен быть повторно проверен на точном PR HEAD; предыдущий run на более раннем SHA не является доказательством.

**Следующий gate:** получить актуальный CI, запустить Presence-focused и полный целевой набор тестов; затем провести узкую проверку Android/mobile performance, reduced-motion и accessibility. Широкое повторное исследование не требуется.

Полный отчёт: `docs/agent-presence-system/R0_AUDIT_REPORT.md`.
Дизайн R1: `docs/agent-presence-system/R1_STATE_MACHINE_DESIGN.md`.

## 4. Зависимости и границы ответственности

| Откуда | Связь | Куда | Уровень уверенности / ограничение |
|---|---|---|---|
| Role Stochastic Search | использует существующую ролевую инфраструктуру | Roles | Требование исходного ТЗ; точные API подтвердить аудитом |
| SES | использует/расширяет идеи существующего Stochastic Search | Stochastic Search | Соседняя инфраструктура не доказывает наличие persisted-result exclusion |
| KGD | выявляет и валидирует пробелы | EK | Прямая связь из спецификации: диагностическая часть отдельно от обогащения |
| EK | принимает только одобренные пробелы и обогащает знания с provenance | KGD / knowledge storage | Approval gate и происхождение источников обязательны |
| TRS | объединяет Topic Profiler, Question Grid Runner, Coverage Matrix | Research / coverage workflow | PRE-SPEC; внутренние границы и зависимости уточнить на аудите |
| Agent Presence | может использовать существующий avatar service как строительный блок | Avatar service | Наличие avatar service не является доказательством готовой Presence System |
| Concept Blending | существующая панель является точкой интеграции | ConceptBlenderPanel | Не создавать параллельную панель/сервис до аудита |

## 5. CI и общие блокеры на срезе

PR: [#57 — Component Registry core and passport navigation](https://github.com/egilyad/ai-os-new/pull/57)  
Commit с исправлением тестового импорта: `9d816d800d4e553ade4e32f78c1ea8b94bdad09c`  
Последний завершённый CI на коммите `b350385`: [run #2162](https://github.com/egilyad/ai-os-new/actions/runs/50559534527) — TypeScript и Security Audit failed; Wiki Sync, ESLint, tests/build были skipped. В TypeScript-логе обнаружены синтаксические ошибки в новой Wiki-статье TRS; исправление внесено отдельным коммитом `07a4391`. [Skill checks #153](https://github.com/egilyad/ai-os-new/actions/runs/50559534859) на `b350385` прошёл. CI #2166 на `7dcb69d` был `in_progress` на момент проверки; он не включает последующее исправление `07a4391`.

Результат:
- Type-check & Lint: failed на TypeScript; ESLint, Wiki sync и Documentation health пропущены из-за раннего отказа type-check.
- Security Audit: failed — npm audit сообщает 3 уязвимости (1 moderate, 2 high), в цепочках DOMPurify и React Router.
- Unit tests, coverage, build, dependency graph, circular dependency, E2E и screenshots: skipped; это не успешные проверки.

В TypeScript-логе на этом срезе нет ошибок в файлах PR #57 (`src/component-registry/**`, `src/components/ComponentRegistry/**`, изменённых route/i18n-файлах). Ошибки находятся в других, не изменённых этим PR файлах проекта: MemoryPanel, RolesPanel, cross-tab services, notification-inbox/overview-hub contracts, orchestrator tests, permission middleware и других. Это отделяет локальную проверку PR от общего технического долга, но не заменяет успешный полный CI.

## 6. Блокеры по компонентам

1. **Общий:** полный CI блокируется существующими TypeScript-ошибками вне изменённых файлов PR #57.
2. **Общий:** Security Audit блокируется high-severity advisory в зависимостях; исправление требует отдельной оценки обновлений и совместимости.
3. **Concept Blending:** аудит завершён; существующий debate helper не покрывает standalone implementation spec.
4. **KGD/EK:** E0 закрыт; E1 pilot остаётся обязательным гейтом до E2.
5. **TRS:** R0 завершён; PRE-SPEC остаётся исследовательским документом. Перед R1 требуется отдельное инженерное ТЗ и пилот A/B/C/D.
6. **Agent Presence:** R1 baseline (state machine, adapter, store, SVG renderer, AssistantFace, отдельная панель и transition journal) реализован в feature branch; CI текущего HEAD и итоговые тесты ещё не подтверждены. Appearance profiles и authoritative recovery для Debate/Approval остаются вне текущего baseline.

## 7. Правила синхронизации Wiki и Registry

- Для каждой записи документа сохранять исходное имя, тип, язык, версию и статус.
- Общие KGD/EK документы регистрировать один раз как общий источник, связывая их с обоими паспортами.
- `wikiSlug` и `wikiPath` заполнять только после создания и проверки конкретной Wiki-статьи.
- Не превращать название файла в выдуманный slug или URL.
- Статус документации не выводить из статуса реализации; четыре статусные шкалы остаются независимыми.
- Не помечать документ `approved` только потому, что он загружен в Wiki.
- Сгенерированные файлы `docs/wiki/*.md` не редактировать вручную: источник статей — `src/components/WikiPanel/wiki-*.ts`, генератор — `scripts/gen-wiki-docs.mjs`.

## 8. Следующая последовательность

1. **KGD/EK E1 — подготовка начата:** см. [E1 Pilot Preflight](../knowledge-enrichment/E1_PREFLIGHT.md). Offline fixtures и bounded pilot-only HTTPS fetcher реализованы; reference tree содержит 20 критериев с source line locators; CI #3 прошёл (Python compile + 14/14 тестов). Перед live runs подтвердить no-cost LLM, независимый judge (или зафиксировать деградацию), real provider embeddings, живую search/fetch reachability и объём ручной разметки; reference tree ожидает экспертной проверки. Платные API не использовать без отдельного разрешения. E2 остаётся NO-GO до принятия E1.
2. Подготовить полноценное инженерное ТЗ для TRS на основе PRE-SPEC и R0 report; R1 пока не начинать.
3. Для Agent Presence сначала получить CI и выполнить targeted/full test verification на текущем HEAD; затем проверить mobile performance, reduced-motion и accessibility. Не добавлять новые Presence слои до подтверждения baseline.
4. Отдельно закрыть execution integration gap для Role Stochastic Search.
5. Снять блокирующие ошибки TypeScript и security advisories отдельными задачами, не смешивая их с Component Registry.
7. **Выполнено:** добавлен канонический Wiki-модуль `src/components/WikiPanel/wiki-component-specs.ts` с шестью статьями-указателями; все 20 исходных документов перечислены по группам. Оригиналы остаются первоисточниками во вложениях Gmail; Wiki даёт стабильную навигацию к исходному письму, а не выдаёт карточки за копии полного ТЗ.
8. **Выполнено в коде:** шесть статей подключены к `WIKI_ARTICLES`; 20 исходных документов получили подтверждённые `wikiSlug` (общий пакет KGD/EK связан с обоими паспортами).
9. **Добавлен регрессионный тест:** `src/component-registry/wiki-document-links.test.ts` проверяет существование всех ссылок и уникальность slug.
10. **Ожидает CI:** генерация `docs/wiki`, проверка уникальности slug и deep-link resolver должны быть подтверждены прогоном Wiki sync / тестов.
11. **E0/R1:** KGD/EK и TRS имеют отдельные E0/R0 reports; Agent Presence имеет R0 report и расширенный R1 baseline в feature branch (state machine, adapter, store, renderer, AssistantFace, PresencePanel и transition journal). Полный CI для текущего HEAD и тестовые результаты ещё не подтверждены.

---

*Эта карта — рабочий baseline на 2026-12-20. Все статусы и зависимости должны обновляться по доказательствам из кода, тестов и исходных документов; предположения явно маркируются.*

## Source attachment inventory audit (2026-12-20)

Проверен оригинальный Gmail thread `1a290a506ea209ea`: одно письмо содержит ровно 20 Markdown-вложений. Сверка с `COMPONENT_REGISTRY` подтверждает, что все 20 уникальных имён файлов представлены в паспортах.

| Группа | Уникальных исходников | Паспортные ссылки |
|---|---:|---:|
| SES | 1 | 1 |
| Role Stochastic Search | 1 | 1 |
| Concept Blending | 2 | 2 |
| KGD + EK | 12 | 23 |
| Topic Research System | 3 | 3 |
| Agent Presence System | 1 | 1 |
| **Итого** | **20** | **31** |

KGD и EK ссылаются на 11 общих документов пакета; `KGD_EK_COVERAGE_AND_COMPLETENESS.md` зарегистрирован только в KGD, поскольку это диагностическая модель покрытия. Повторные ссылки в двух паспортах не создают дубликатов исходников.

Шесть Wiki-страниц — проверенные навигационные указатели на оригинальное письмо, а не копии полных вложений. `wiki-document-links.test.ts` теперь проверяет полный набор из 20 уникальных имён, общую часть KGD/EK, KGD-only coverage document, наличие шести Wiki slugs, Gmail URL и уникальность slug.

Примечание: два устаревших комментария в паспортах SES и Role Stochastic Search исправлены — теперь они отражают существование подтверждённых Wiki-указателей. Новые проверки добавлены в тестовый код, но на текущем HEAD `99054d1` GitHub Actions run пока не появился; результат тестов ожидает CI.

## Navigation and passport workspace audit (2026-12-20)

Проверены `route-registry.tsx`, `routes.tsx`, `Sidebar.tsx`, типы маршрутов и RU/EN nav translations.

- Component Registry создаёт отдельную секцию меню `section-component-passports`.
- Для каждого паспорта генерируется собственный пункт с уникальным ID `component-{componentId}`, адресом `/components/{componentId}`, исходным `componentId`, отображаемым названием из паспорта и lazy loading.
- `Sidebar` использует `item.label` как fallback, поэтому имена семи компонентов не заменяются общей надписью «Обзор».
- `routes.tsx` разрешает эти записи через `ComponentInfoPage componentId={...}`; одна универсальная реализация отображает разные данные паспортов.
- Существующие отдельные Agents, Assistant и Presence entries в системной навигации сохранены; Component Registry не подменяет их.

Добавлены автоматические проверки: совпадение названий пунктов меню с именами паспортов, lazy loading, отсутствие повторяющихся nav IDs/route paths и рендер отдельных паспортных рабочих пространств для всех семи ID. Эти проверки добавлены в репозиторий, но ещё не исполнены: на последнем проверенном HEAD CI run отсутствовал.



## 9. Source-grounded implementation readiness audit (2026-12-20)

Аудит основан на чтении всех 20 оригинальных Markdown-вложений из Gmail thread `1a290a506ea209ea`, сверке паспортов/ Wiki-указателей и проверке существующих файлов репозитория на ветке `feat/component-registry-core`. Статус «аудит завершён» означает, что существующий код и границы проверены; он не означает готовность нового компонента к реализации.

| Компонент | Что уже подготовлено | Что ещё требуется до самостоятельной реализации | Текущий gate |
|---|---|---|---|
| SES | Инженерное ТЗ v1.0; R0 integration audit с точными SS/provider/embedding/Dexie точками. | Shared RPM/TPM `ProviderCapacityGate` уже извлечён и подключён к SS через singleton DI; остаётся generic analysis dataset port. SES-owned sequential runner, accepted-only history, novelty gate, stop rules, epochs и таблицы в общей Dexie. | **Needs integration design** — R0 завершён; E1 после утверждения shared seams. |
| Role Stochastic Search | Инженерное ТЗ v1.0; R0 подтвердил RoleService/RoleVersionService и отсутствие автоматического Role → system-prompt bridge. | RoleService readiness promise; immutable RoleSnapshot/RoleApplier; explicit provider/model; prompt hash/drift; fixed generation params; text-only boundary. | **Needs integration contract** — R0 завершён; R1 после readiness + snapshot tests. |
| Concept Blending | Полная implementation spec v1.0-draft (pipeline, порты, модели, промпты, persistence, UI, тесты, фазы). Текущий ConceptBlenderPanel/service проверен. | Сохранить существующий debate deadlock helper как отдельный механизм. Закрыть AU-Q через реальные LLM/embedding/storage/export/DI adapters; создать самостоятельный сервис, сессию и отдельный UI workflow для 2–4 концепций + цели, unblending provenance, evaluation и export. Исторический attachment-аудит «код недоступен» не актуален; текущий аудит репозитория его supersedes. | **Needs adapter design** — старый helper не является реализацией standalone Concept Blending. |
| KGD | 12 исходников пакета: 11 общих KGD/EK документов плюс KGD-only Coverage/Completeness. Есть архитектура, data model, events/contracts, UI, execution plan E0–E5, testing и open questions. E0 report подтверждает смежные building blocks и отсутствие standalone KGD. | Провести E1 pilot по precision/recall, coverage-vs-completeness и discovery hypotheses; подтвердить реальный embedding provider и analyst/judge model availability. Сохранить read-only immutable CorpusRef и явный accepted/approved gate. | **Pilot gate** — не переходить к E2/широкой реализации до результатов E1. |
| EK | Использует тот же пакет из 11 общих документов; отдельной копии KGD-only Coverage документа нет. Определены approval gate, provenance, trust, contradictions и этапы E0–E5. | Сначала закрыть совместный KGD/EK E1 и контракты approved Gap. В E0 найденный SourceAdapterRegistry поддерживает search, но не общий fetch; нужен безопасный fetch слой, provenance и лимиты. EK не должен диагностировать gaps заново или писать без одобрения. | **Depends on KGD pilot + fetch contract** — обогащение только одобренных пробелов. |
| Topic Research System | 3 исходника: repository audit, исследование TP/QGR/CM и PRE-SPEC. R0 report проверил TopicGraph и ResearchEngine как смежные основы. | Нужна полноценная engineering spec: TP/QGR/CM contracts, data model/storage strategy, events/DI, question lifecycle/DAG/waves/budget/checkpoints, coverage dimensions, UI, tests и acceptance criteria. Отдельно провести пилот A/B/C/D. Не дублировать TopicGraph или ResearchEngine. | **Needs engineering spec** — PRE-SPEC недостаточно для R1/реализации. |
| Agent Presence System | Исследование + R0 report; в feature branch реализованы R1 state machine, EventBus adapter, PresenceStore, lifecycle hydration/reconciliation, SVG renderer, AssistantFace integration, отдельная PresencePanel/menu и bounded transition journal. | Подтвердить CI и тесты на точном текущем HEAD. Затем узкий mobile/accessibility audit: Android performance, reduced-motion, focus/labels/contrast и поведение при скрытой вкладке. Appearance persistence и authoritative Debate/Approval recovery — отдельные будущие решения. | **Verification gate** — кодовый baseline есть, но текущая проверка не подтверждена. |

### Общие правила готовности

1. Все семь паспортов имеют отдельные пункты меню и отдельные URL/рабочие пространства через универсальную `ComponentInfoPage`; это не означает семь дублирующих реализаций страницы.
2. Wiki-страницы — навигационные индексы на исходное Gmail-письмо. Они не являются копиями полных вложений; оригинальные документы остаются первоисточниками.
3. Статус repositoryAudit не должен автоматически переводить documentation или implementation в completed.
4. Не создавать панели/сервисы, которые дублируют существующие Agents, Assistant, Presence, Roles, TopicGraph, ResearchEngine, Stochastic Search или ConceptBlender helper.
5. Новые материалы следующих серий компонентов не добавлять, пока текущие семь не пройдут соответствующие gates.
6. PR #57 остаётся Draft; readiness audit не является разрешением на merge.

### Порядок ближайших работ

1. Закрыть общий request-capacity/analysis seam и RoleService readiness + immutable RoleSnapshot/RoleApplier contracts; после этого открыть SES E1 и RSS R1 gates.
2. Сформировать adapter plan для standalone Concept Blending, не затрагивая debate helper.
3. Провести KGD/EK E1 pilot; после его результатов принять решение о переходе к реализации.
4. Подготовить полное engineering spec для Topic Research System.
5. Подтвердить Presence CI/tests, затем выполнить узкий mobile/accessibility audit.
6. После каждого gate обновлять отдельный статус паспорта и эту карту только по проверяемым фактам.


## 3.2. Role Stochastic Search — R1 persistence foundation

**Реализовано в ветке `feat/component-registry-core`:**
- Контракт `IRoleExperimentStore`: `src/kernel/contracts/role-experiment-store.ts`.
- Dexie adapter: `src/kernel/services/role-stochastic-search/role-experiment-store.ts`.
- Три изолированные таблицы добавлены аддитивной миграцией: `roleExperiments`, `roleRuns`, `roleRunAttempts`.
- Записи эксперимента, запусков и попыток имеют независимые идентификаторы; batch runs запрещено смешивать между экспериментами.
- Защита от перезаписи исходного query, материализованного prompt и уже сохранённого ответа.
- Тесты хранения добавлены в `test:stable` и `test:coverage`; они написаны, но ещё не исполнены.

**Дополнительно реализовано:** read-only `RoleServiceReader` и контракт `IRolesReader`; адаптер ждёт RoleService readiness, сохраняет точный текст инструкции, версию и SHA-256 hash, возвращает undefined для удалённой роли и не меняет библиотеку ролей.

**Добавлен первый execution vertical slice:** `RoleExperimentRunner` замораживает конфигурацию, строит расписание, материализует все prompt snapshots и planned run records до обращения к провайдеру; `executeRun` исполняет сохранённый prompt через общий executor и сохраняет ответ/попытку. Создание эксперимента и всех planned slots выполняется одной Dexie read-write транзакцией. Тесты покрывают атомарное планирование, успешный запуск, ошибку провайдера и запрет запуска остановленного эксперимента.

**Добавлен bounded worker pool:** `executeExperiment` запускает не более `config.runner.concurrency` работников, прекращает выдачу новых слотов после отмены сигнала и сводит результаты в summary; состояние эксперимента становится `completed`, `completed_with_errors` или `stopped`. `claimRun` реализует атомарный Dexie compare-and-set, поэтому два конкурирующих вызова не должны запускать один слот одновременно; неудачный слот допускается к следующей попытке.

**Не реализовано:** атомарная транзакция run+attempt, восстановление «зависших» running после аварийного завершения, отдельная команда stop для уже работающего эксперимента, автоматический resume, role drift pause/decision, Role Search analysis/finding storage.

**Следующий шаг:** согласованно сохранять run+attempt, добавить recovery для зависших running, затем реализовать stop/resume и role-drift gate. До этого не считать R1 execution pipeline готовым.

### Role Search — transactional completion (2026-12-20)

- `finishRun` writes the terminal run and attempt in one Dexie transaction across `roleRuns` and `roleRunAttempts`; validates slot identity and terminal status.
- Provider errors are separated from persistence errors. A failed commit must not be reclassified as a provider failure.
- Batch dispatch only selects planned slots; failed slots require an explicit retry. A batch with running slots is not marked completed.
- Added transaction and invalid-completion tests (mocked Dexie; actual rollback still requires integration testing).
- Remaining: durable attempt start / lease ownership, crash recovery, cross-batch concurrency and stop coordination, explicit resume/retry, role drift gate. No claim of verified test execution.

## Agent appearance integration — GroupChat identity refresh (2026-12-24)

- `GroupChatPanel` now reads the active agent topology at render time instead of memoizing the initial topology forever. This handles the common mount-before-agent-registration order: after the panel rerenders with loaded chats or other state, newly registered agents are available to the identity resolver.
- Participant matching remains backward-compatible: stable agent IDs are preferred, topology labels are accepted case-insensitively, and canonical `AgentIdentity.displayName` remains the fallback for older saved chats. The persisted `GroupChat.members` and `turn.speaker` values are not rewritten.
- `CouncilPanel` already uses `AgentDisplay` for participants and judges with an `agentId`; participants without an agent retain their role-specific `RoleCharacter`.
- `TeamDetailsPanel` roster entries are professional role slots (`team.roleIds`), not agent records. Their `RoleCharacter` remains role-seeded; do not replace it with `AgentDisplay` unless a real role-to-agent assignment contract is introduced.
- Commit: `303a29ef205d99f16ad3561980d43b79eb31bf7f` (`fix(group-chat): refresh agent identity lookup with topology`).
- Verification remains intentionally deferred until the implementation batch is complete; TypeScript, unit and E2E results are not claimed.

### GroupChat canonical labels (2026-12-24)

- GroupChat turn headers now resolve known speakers through `AgentIdentity` and display the canonical display name instead of repeating the persisted legacy member label beside the avatar.
- Manual next-speaker and post-speaker selectors retain the persisted member value as the option value (so service behavior and saved chats are unchanged) while showing the canonical display name as the visible option label.
- Unknown/custom members remain visible under their original label; no persisted chat data is migrated or rewritten.
- Commit: `9592648114eebbfa3f95f056f9cc91bdf7b6240c` (`fix(group-chat): show canonical participant names`).
- Verification remains deferred with the rest of the implementation batch.

### Agent Tasks canonical selector labels (2026-12-24)

- Agent Tasks selector options now use `resolveAgentIdentity(agent.id).displayName` instead of topology `name` values, and its current-selection placeholder prefers the canonical display name over the internal ID.
- The editable agent ID field and task payload remain unchanged; this is a presentation-only identity consistency fix.
- Commit: `f972d4df9417db5c1503954fc9c2cc7f2d9e75f1` (`fix(agent-tasks): use canonical agent labels`).
- Verification remains deferred until the implementation batch is complete.

### Canonical identity labels — comparison and protocol surfaces (2026-12-24)

- Agent Comparison cards now use `resolveAgentIdentity(agent.id).displayName` for both the avatar name and visible title, falling back to the topology name when needed.
- Agent Protocol registered-agent cards and message source/target labels now resolve canonical display names while retaining stable IDs for selection, routing and protocol data.
- Dashboard Agent Live Board already derives its visible name and avatar metadata from `resolveAgentIdentity`; no duplicate change was needed.
- Commits: `850dfee67edc5f7e2be3e815d0d8ae4e043f5164` and `72b4731b4ef9b75d24961015082bede6ee44edad`.
- Verification remains deferred until the implementation batch is complete.

### Agent Cards canonical identity (2026-12-24)

- `AgentsPanel/AgentCard` already resolved `AgentIdentity` for avatar metadata but still displayed topology `agent.name` in the card title and accessible/action labels.
- Card title, avatar label, accessible name, pause/resume labels and delete callback display label now consistently prefer `identity.displayName` with the topology name as fallback. Stable `agent.id` remains the operational identifier.
- Commit: `4cc4316a25555dfd136bb9bc07d7b5e8804918ac`.
- Verification remains deferred until the implementation batch is complete.

### Meta Agent canonical identity labels (2026-12-24)

- `src/components/MetaAgentPanel/MetaAgentPanel.tsx` now resolves the selected agent's canonical `AgentIdentity.displayName` before requesting a directive.
- The all-agents directive list uses canonical display names, and the agent selector plus selected-directive heading show the same identity label.
- Stable agent IDs remain unchanged in selection state, controller calls, and returned directive records.
- Debate argument author names remain historical snapshot data; this change does not rewrite stored debate content.
- Implementation commit: `52a7859d6a3c6b7640b5cc8fa668b0d04911c71f`.
- Validation remains deferred with the PR #57 implementation batch.

### Meta Agent and Debate Runtime identity labels (2026-12-24)

- `src/components/MetaAgentPanel/MetaAgentPanel.tsx` uses canonical `AgentIdentity.displayName` in the selected-agent directive request, all-agent directive requests, selector options, and selected directive heading.
- `src/components/DebateRuntimePanel/AgentControlPanel.tsx` uses the canonical display name in the injected debate argument attribution and per-agent message placeholder; stable IDs remain the operational keys.
- `src/components/CouncilPanel/CouncilPanel.tsx` was reviewed and already resolves topology nodes to canonical display names before building selectors and participant/judge records; no change was needed there.
- `src/components/DebateResearch/AgentAuditCard.tsx` receives an `AuditedAgentPrompt` without a canonical agent ID, so its `agent.name` is retained as source data rather than guessed to be an identity.
- Implementation commits: `52a7859d6a3c6b7640b5cc8fa668b0d04911c71f`, `1adaa14557a90015a8c469ae4bed9640803377da`.
- Validation remains deferred with the PR #57 implementation batch.

### Group Chat topology refresh subscription (2026-12-24)

- `src/components/GroupChatPanel/GroupChatPanel.tsx` now subscribes to the existing `EVENTS.SYSTEM_TOPOLOGY_MOUNTED` event through the shared `eventBus`.
- A topology mount triggers a local render, after which the panel reads the latest active topology for its agent selector and legacy-member resolution.
- The subscription returns the EventBus unsubscribe callback from the React effect; no new event name or service API was introduced.
- This covers topology remounts. It does not claim to observe arbitrary in-place mutations that do not emit the mounted event.
- Implementation commit: `80f21b1b3203aade6ef513756a3671957b1c2247`.
- Validation remains deferred with the PR #57 implementation batch.

### Chat and task assignee identity labels (2026-12-24)

- `src/components/ChatPanel/ChatPanel.tsx` now displays canonical `AgentIdentity.displayName` in the agent attachment selector and success status; selection and session persistence continue to use stable agent IDs.
- Chat Panel subscribes to the existing `EVENTS.SYSTEM_TOPOLOGY_MOUNTED` event so its agent selector refreshes after topology remounts.
- `src/components/TasksPanel/TaskDetailModal.tsx` keeps the editable `assigneeId` field intact and adds a resolved canonical display label when that ID matches an agent in the active topology.
- Debate verdict key-argument records currently expose `agentName` without a canonical `agentId`; the UI retains that stored snapshot rather than guessing an identity mapping.
- Implementation commits: `2225bee0a926ccf3fbce37a86dd07da76e85fdc0`, `8cf889e4628b2a16bbdfa48d3adbc452e934db9c`, `285e5013af02b83f8dd0c5c6206023ed06fe46f2`.
- Validation remains deferred with the PR #57 implementation batch.

### Debate History legacy participant labels (2026-12-24)

- `src/components/DebatePanel/HistoryItem.tsx` now prefers canonical `AgentIdentity.displayName` for legacy participants when `agentId` (or the legacy participant ID) resolves to a known agent.
- The stored participant name remains a fallback for historical records whose IDs cannot be resolved; no historical debate data is rewritten.
- The argument filter now uses canonical names for resolvable argument agent IDs, with the stored argument name/ID retained as fallback.
- Existing `AgentDisplay` rendering for participants with explicit `agentId` remains unchanged.
- Implementation commit: `9519d706622a705342b6a02a95cc43acecc44786`.
- Validation remains deferred with the PR #57 implementation batch.

### Debate Live speaker and judge identity labels (2026-12-24)

- `src/components/DebateLive/SpeakerNode.tsx` now prefers the resolved canonical `AgentIdentity.displayName` for the speaker label and avatar's accessible name. The topology node label remains a fallback only when the identity resolver returns `UNKNOWN_AGENT_LABEL`.
- `src/components/DebateLive/JudgeCenter.tsx` applies the same fallback rule and reuses one resolved display label for both the judge avatar and visible caption.
- Debate role labels (`node.role`), topology IDs, session keys, avatar selection, and stored session data remain unchanged; professional/conversation roles are not treated as agent identities.
- Implementation commits: `3551774b32971c5e6a00ea102129151130d15070` and `b759536f01f6c75134d961f684ab8dc131b4b114`.
- Validation remains deferred until the implementation batch is complete.

### Debate chat and runtime participant identity labels (2026-12-24)

- `src/components/DebatePanel/DebateChat.tsx` now uses the canonical identity label for argument authors and agent-error entries. If an agent is not currently resolvable, the existing `agentLabel` callback is used as a compatibility fallback; human-in-loop arguments display as `You`. Stored argument IDs and payloads are unchanged.
- `src/components/DebateRuntimePanel/SessionOverviewTab.tsx` displays the canonical agent name beside each state avatar; unresolved topology IDs use `UNKNOWN_AGENT_LABEL`, never the raw ID.
- `DebateVerdictPanel` key-argument snapshots currently expose `agentName` without a canonical `agentId`; this surface is intentionally left unchanged rather than guessing an identity mapping.
- Implementation commits: `e2d62bbdb12874a3ce41ded06d95fe7defb729c4` and `43815a5e35c4d3ae1edd876f6f3dc9c3a4829de9`.
- Validation remains deferred until the implementation batch is complete.

### Debate replay identity labels (2026-12-24)

- `src/components/DebateReplayEventDetail.tsx` now shows the resolved canonical participant name in the current-event header and avatar accessible name; raw event `agentId` remains the fallback when identity resolution is unavailable.
- `src/components/DebateReplayTimeline.tsx` now shows canonical names for replay argument authors and error entries, with stable IDs retained for event identity and keys.
- Replay payloads, stored timeline entries, restore behavior, and session IDs are unchanged. The history/session card already uses `AgentDisplay` for argument authors, so no duplicate change was needed there.
- Implementation commits: `894a4678b6c741c38474c052dff017e361fb8cee` and `36307a026157af8dddedf22fd2e207df4505f571`.
- Validation remains deferred until the implementation batch is complete.

### Agents table canonical identity labels (2026-12-24)

- `src/components/AgentsPanel/AgentsTable.tsx` now prefers the canonical `AgentIdentity.displayName` for the visible agent name, avatar accessible name, and row accessible label.
- The existing `agent.name` remains the compatibility fallback when the canonical resolver returns `UNKNOWN_AGENT_LABEL`; the stable agent ID remains visible as secondary technical metadata and is still used for keys and all actions.
- Role labels, provider/model metadata, agent IDs, and persistence are unchanged.
- Implementation commit: `d3c8bd13c58a01bd106edcf1ba67c1830201fea6`.
- Validation remains deferred until the implementation batch is complete.

### Agents table and live handoff labels (2026-12-24)

- `src/components/AgentsPanel/AgentsTable.tsx` now prefers canonical `AgentIdentity.displayName` for the visible agent name, avatar accessible name, and row accessible label. The stored `agent.name` remains the fallback when resolution is unavailable; stable IDs remain visible as secondary technical metadata and continue to drive keys/actions.
- `src/components/AgentsPanel/LiveActivityStream.tsx` now resolves both endpoints of handoff activity messages to canonical agent display names instead of exposing their internal IDs in the message text. Event IDs and payloads remain unchanged.
- Professional role labels, provider/model metadata, and persistence are unchanged.
- Implementation commits: `d3c8bd13c58a01bd106edcf1ba67c1830201fea6` and `22411758c91895440e21f4ea23167a3846614b13`.
- Validation remains deferred until the implementation batch is complete.

### Canonical identity fallback consistency (2026-12-24)

- `src/components/AgentProtocolPanel.tsx` now distinguishes the resolver's `UNKNOWN_AGENT_LABEL` sentinel from a resolved identity. Registered-agent cards preserve their protocol-provided `agentName` when topology resolution is unavailable; message history uses the safe unknown-agent label rather than exposing unresolved source/target IDs as display names.
- `src/components/AgentComparisonPanel.tsx` now preserves the agent service's stored name when canonical resolution is unavailable, both when building comparison entries and when rendering comparison cards.
- `src/components/AgentsPanel/AgentDetailPanel.tsx` now uses the canonical display name consistently in the detail heading and avatar accessible name, retaining `agent.name` as the unresolved fallback. The professional `agent.role` remains a separate role label.
- Stable agent IDs, comparison selection, protocol routing, and persistence remain unchanged.
- Implementation commits: `62cc1be378998cfc3a9d1b1bd54d13fe0c6fc0a7`, `40c9a717667965679aeae96d898319a13611d112`, `cf045709e4179b120d5d3d0a1297959b0cffef1a`, `ece64a9aeb8c3c793ed433c013debb30a2ecdfb1`, and `3b7b44ce2b0a3aaf211a67390b3e8abe9996fa44`.
- Validation remains deferred until the implementation batch is complete.


### Agent Card unresolved-name fallback (2026-12-24)

- `src/components/AgentsPanel/AgentCard.tsx` now distinguishes the `UNKNOWN_AGENT_LABEL` resolver sentinel from a resolved canonical identity.
- The card's visible title, avatar name, accessible card label, pause/resume labels, and delete callback label use the canonical display name when resolved and preserve the agent service's `agent.name` otherwise.
- Stable `agent.id` remains the operational identifier; role, status, actions, and persisted data are unchanged.
- Implementation commit: `d247e1194767c0111e1f62dca351b7c8cc7c9818`.
- Validation remains deferred until the implementation batch is complete.


### Agent Tasks and Dashboard fallback consistency (2026-12-24)

- `src/components/AgentTasksPanel/AgentTasksPanel.tsx` now distinguishes the unresolved identity sentinel from a canonical name. The selector and selected-agent label preserve the agent service's source name when resolution is unavailable; the avatar is shown only for a resolved canonical identity.
- `src/components/DashboardPanel/AgentLiveBoard.tsx` now uses the topology node label when the identity resolver returns `UNKNOWN_AGENT_LABEL`, rather than displaying the sentinel as though it were a resolved name.
- Agent IDs, task attribution, topology keys, and execution payloads remain unchanged.
- Implementation commits: `777c0c74e21f8b3cdffef5d7ba9b7287424b54cc` and `ba6291f60eac252ec96150eb4d955059b1625522`.
- `AgentGroupsSection` uses source agent names in its selector; `AgentHistoryTab` is version metadata keyed by agent ID, not an agent-name surface. `AgentHandoffsTab` exposes stored `fromAgent`/`toAgent` values, but their contract was not confirmed in this review, so no speculative ID-to-name mapping was added.
- Validation remains deferred until the implementation batch is complete.


### Agent handoff and group selector identity labels (2026-12-24)

- Confirmed `TaskHandoffService.HandoffRequest.fromAgent` and `toAgent` are stable agent IDs: handoffs are filtered by those values, target validation receives `toAgent`, and event payloads preserve both IDs.
- `src/components/AgentsPanel/AgentHandoffsTab.tsx` now resolves both endpoints through `AgentIdentity`. When an endpoint is unresolved, it shows the selected agent's source name for that agent and the safe `UNKNOWN_AGENT_LABEL` for other unresolved IDs; raw IDs are not presented as names.
- `src/components/AgentsPanel/AgentGroupsSection.tsx` now uses canonical identity names in the agent multi-select, preserving the source agent name as fallback. Selected values and group membership continue to use stable IDs.
- Implementation commits: `59aee62e959c7ab6714ddbdc25b6707ec9805022` and `9065591a7e08f6495b4475cbbe8487ed20621825`.
- Handoff records, event payloads, filtering, routing and persistence remain unchanged. Validation remains deferred until the implementation batch is complete.


### Agent observability identity label (2026-12-24)

- `src/components/AgentsPanel/AgentObservabilityTab.tsx` now renders the canonical display name in the router telemetry entry and retains the stable agent ID in brackets as diagnostic metadata.
- Metrics lookup and routing remain keyed by the original agent ID; no telemetry payload or persistence schema changed.
- Implementation commit: `4cd220f4aba68eb31a41d9f34883767dc14c501f`.
- Validation remains deferred until the implementation batch is complete.


### ELO leaderboard and Agent Journal historical-name fallback (2026-12-24)

- `src/components/AgentsPanel/EloLeaderboard.tsx` now prefers the canonical `AgentIdentity.displayName`, but falls back to the persisted `AgentElo.agentName` when the resolver returns `UNKNOWN_AGENT_LABEL`. The ELO service already stores `agentName` alongside the stable `agentId`; ranking, rating history, opponent references and keys remain unchanged.
- `src/components/AgentJournalPanel/JournalEntryCard.tsx` applies the same rule using the journal record's persisted `agentName`, but only when it is non-empty and differs from `agentId`. Journal events that historically stored the ID as the name continue to show the safe unknown-agent label rather than exposing the ID as a person-facing name.
- Agent avatar accessible names use the same selected display label. No storage migration, identity mapping guess, or payload change was introduced.
- Implementation commits: `d09651d240d38bde50edc4efd870784254fa2e56` and `bf9229053b7d5daabb21087e1fb92569b176af7f`.
- Validation remains deferred until the implementation batch is complete; TypeScript, unit and E2E results are not claimed.


### Agent statistics chart identity label (2026-12-24)

- `src/components/AgentsPanel/AgentStatsDashboard.tsx` now resolves each top-agent chart label through canonical `AgentIdentity.displayName`, preserving the supplied agent name when the resolver cannot resolve the ID.
- Statistics aggregation, agent IDs, sorting, metrics and chart values are unchanged.
- Implementation commit: `4a87c3b7f258ef3204bb5b57c6e55016c95e6786`.
- Validation remains deferred until the implementation batch is complete.


### Shared avatar, display and Council identity safety (2026-12-24)

- `src/components/AgentsPanel/AgentAvatar.tsx`: avatar `alt`/`title` labels no longer fall back to the internal agent ID; missing names use `Unknown Agent`. Stable IDs remain inputs for deterministic avatar selection.
- `src/components/Common/AgentDisplay.tsx`: normalizes empty/whitespace identity names to the shared `UNKNOWN_AGENT_LABEL` constant.
- `src/components/CouncilPanel/CouncilPanel.tsx`: unresolved topology entries use their human-readable node label when present, otherwise `UNKNOWN_AGENT_LABEL`; the stable node ID remains the assignment value and persisted `agentId`.
- GroupChat review: current participant resolution accepts stable IDs, topology labels and canonical names to read legacy sessions. Its creation UI still uses a mixed legacy member string contract; changing that requires a service/schema migration review, so no speculative rewrite was made in this pass.
- Implementation commits: `17bab97ae379da64a922d26ace064d491e9a83d7`, `ab2085f87ed567c07aafa617acb60cf3880d1d6d`, `01d53877570e0ab5996c872f331cf30573e972e1`.
- Validation remains deferred until the implementation batch is complete.

### Group Chat stable participant IDs (2026-12-24)

- Reviewed `GroupChatService`, `GroupChat` / `ChatTurn` contracts, Dexie-backed repository usage and the demo seed. The service intentionally treats member and speaker values as opaque strings; those values are used consistently for membership validation, speaker rotation, turn attribution and LLM cache scope.
- `src/components/GroupChatPanel/GroupChatPanel.tsx` now stores `topology node.id` when an available agent is selected. Canonical `AgentIdentity.displayName` and topology labels are presentation-only; manually entered values that resolve to an available agent are normalized to its stable ID.
- Unmatched custom participants remain their original strings. Existing chats with legacy topology labels or canonical names continue to resolve for display and retain their persisted member / speaker values; no Dexie schema migration or historical record rewrite was introduced.
- The demo seed's three named participants remain external/custom participants because it has no verified topology-agent mapping.
- Implementation commit: `88bb8b09982266e5eefb28a4a7248b5abe61d5aa` (`fix(group-chat): persist selected agent ids`).
- Validation remains deferred until the implementation batch is complete.

### Director participant picker identity labels (2026-12-24)

- `src/components/DirectorPanel/ParticipantsField.tsx` now labels available-agent options with canonical `AgentIdentity.displayName`, falling back to the agent service's source name when identity resolution is unavailable.
- Participant values remain stable `agent.id`; per-conversation `role` remains distinct from the agent's base role. Scenario contracts and runtime orchestration are unchanged.
- Nearby review confirmed `AgentIdentityChip` already handles selected participants and `RunTab` already renders the current participant through `AgentDisplay`; no changes were needed there. Role-based `TeamChat` remains role-oriented and was intentionally left untouched.
- Implementation commit: `206998fd7c4c4e09f4421fd639466a1e457ab1e4`.
- Validation remains deferred until the implementation batch is complete.

### Debate setup and prompt-audit identity labels (2026-12-24)

- `src/components/DirectorPanel/ParticipantsField.tsx` now shows canonical identity names in the agent picker, with source-name fallback; participant values remain stable agent IDs and conversation roles remain separate.
- `src/components/DebatePanel/DebateSetupWizard.tsx` and the reusable `AgentsStep.tsx` now use canonical names for available-agent options, selected chips and filtering, while selection values remain the original stable IDs. Unknown or non-topology labels retain their supplied text.
- `src/components/DebateResearch/AgentAuditCard.tsx` resolves canonical identity only for audit records whose source is `topology`. Role-source records retain their role name because role IDs are not agent IDs.
- `DebateSetupWizard` historical-figure selection and prompt-audit data contracts were not changed. No debate runtime, strategy, prompt, or persistence payload changed.
- Implementation commits: `206998fd7c4c4e09f4421fd639466a1e457ab1e4`, `af3f7fe5ea8c7d39f86ce4351d63ca881a28bec0`, `1f62c2eb1251907e34de62ac3e81292825cb9748`, `eee8535d6c8820b0732927e78130694232b565df` (final reusable AgentsStep label pass), `4a15f8f9a37b8bc510997a7cdbd163088c3fe72f`.
- Validation remains deferred until the implementation batch is complete.


### Budget panel canonical agent labels and adjacent identity review (2026-12-24)

- `src/components/BudgetPanel/AgentBudgetSection.tsx` now resolves each budget row's `agentId` through canonical `AgentIdentity.displayName`. If unresolved, it preserves a meaningful supplied budget name; if that name is blank or merely repeats the internal ID, it uses `UNKNOWN_AGENT_LABEL` rather than exposing the ID as a person-facing label.
- Budget values, percentage calculations, row keys and agent IDs are unchanged.
- Adjacent review: `AgentMarketplacePanel` author is marketplace attribution text, not a verified topology agent; `PersonaSelector` and persona operations use persona IDs; `GraphChatSidebar` cache scope uses the dedicated `ai-graph-builder` system actor; `AgentHistoryTab` uses agentId only for version lookup/rollback. These were intentionally not remapped to AgentIdentity.
- Implementation commit: `ba30856ea8132f701100c5cd0c5cb22b87aedafa`.
- Validation remains deferred until the implementation batch is complete.


### Agent Journal entry creation and filter identity consistency (2026-12-24)

- `src/components/AgentJournalPanel/JournalAddForm.tsx` now resolves the selected topology agent through canonical `AgentIdentity.displayName` before storing the journal's descriptive `agentName`. If unresolved, it retains a meaningful source name and avoids using a bare internal ID as the visible name.
- `src/components/AgentJournalPanel.tsx` now labels the active-agent filter chip with canonical identity first, then a meaningful persisted journal name, and finally `UNKNOWN_AGENT_LABEL`.
- Journal records, stable `agentId` values, filtering, service persistence and historical entries are unchanged.
- Implementation commits: `6a7fe23e4164a971422ea986c282d5f313f352a8`, `db2a7b32cc26ce999ed787adbb212778c5ab1c3e`.
- Validation remains deferred until the implementation batch is complete.


### Agent detail panel canonical identity labels (2026-12-24)

- `src/components/AgentsPanel/AgentDetailPanel.tsx` now uses the resolved canonical `AgentIdentity.displayName` (with the existing source-name fallback) in the save-as-template label, delete confirmation display name, hierarchy tab's agent label and direct-chat heading/placeholder.
- Agent configuration, stable IDs, template configuration payload, hierarchy relationships, chat routing and persistence remain unchanged. The source `agent.name` is not rewritten.
- Implementation commit: `6b31ba474df171591acb527d1a3d29ab7edc9bad`.
- Validation remains deferred until the implementation batch is complete.


### Live activity stream canonical agent labels (2026-12-24)

- `src/components/AgentsPanel/LiveActivityStream.tsx` now prefers canonical `AgentIdentity.displayName` for topology lifecycle, step, spawn, removal, restart and handoff activity labels.
- Spawn events retain their supplied descriptive name only as a fallback when canonical identity is unavailable. Missing names use `UNKNOWN_AGENT_LABEL` instead of leaking an internal ID. Provider labels on stream events remain provider metadata, not agent identity.
- Event IDs, routing, event subscriptions, local activity history and diagnostic `agentId` values are unchanged.
- Implementation commit: `43afadf579825a0ac2344174fe35ad261d33acff`.
- Validation remains deferred until the implementation batch is complete.


### Agent detail hierarchy and operational tabs identity labels (2026-12-24)

- `src/components/AgentsPanel/AgentDetailPanel.tsx` now resolves hierarchy parent/child agent IDs to canonical display names. Unresolved hierarchy references use `UNKNOWN_AGENT_LABEL` instead of exposing IDs.
- Approval Policy, Budget and Repository tab headings now use the selected agent's canonical display name rather than an ID prefix. The same canonical label is passed into hierarchy and direct-chat tab context.
- Parent/child relationships, approval policy lookups, budget queries, repository bindings, stable IDs and all persistence/service calls remain unchanged.
- Implementation commit: `189a864129899ea746bd0f0defa255cd27cbd7f2`.
- Validation remains deferred until the implementation batch is complete.

### Agents table action labels — canonical identity consistency (2026-12-24)
- `src/components/AgentsPanel/AgentsTable.tsx` now uses the already-resolved canonical `displayName` for Configure, Pause/Resume, Duplicate and Delete accessible labels, and passes that display label to the delete confirmation callback.
- Stable `agent.id` remains the identifier for all actions; agent data, routing and persistence are unchanged.
- Commit: `4e96d7b1da05f574f13dd65ffbad82cf0abde69b`.


### Agent identity presentation — continued

- `AgentsTable` and `AgentCard` resolve topology-backed display names while retaining the original `agent.id` for selection and actions.
- `AgentsPanelView` now resolves the canonical topology identity before creating delete-confirmation state, so the confirmation dialog uses the same display name regardless of whether deletion starts from the grid, table, or detail panel. The stored ID remains the deletion target.
- Capability, infrastructure and policy tabs do not display agent identity; profile characteristics intentionally show role/configuration data. No identity remapping is needed there.
- Role/persona/session identifiers remain outside `AgentIdentity` unless a topology agent ID is explicitly available.

- `DebateRuntimePanel/AgentControlPanel` now checks `UNKNOWN_AGENT_LABEL` explicitly before falling back to the configured agent name. This prevents the unresolved-identity sentinel from appearing as a visible agent label; control actions continue to use the stable agent ID.


### Debate history participant identity boundary (2026-12-24)

- `src/components/DebatePanel/HistoryItem.tsx` now resolves canonical identity only through the explicit `participant.agentId` field. The debate-local `participant.id` is no longer assumed to be a topology agent ID; legacy entries without `agentId` use their persisted participant name, role label, or a neutral `Participant` fallback.
- Legacy participant avatar rendering no longer requests canonical avatar metadata using the debate-local participant ID. Stable participant IDs, session history, filtering, restore behavior and stored snapshots are unchanged.
- `src/components/DebateRuntimePanel/AgentControlPanel.tsx` now uses the canonical agent name for injected-argument attribution, then the configured source name, and finally `UNKNOWN_AGENT_LABEL`; unresolved agent IDs are not emitted as display names.
- CouncilPanel selectors were reviewed and already resolve topology IDs to canonical labels while preserving IDs as option values; no additional change was needed.
- Validation remains deferred until the implementation batch is complete.


- Debate history argument-filter options also use `UNKNOWN_AGENT_LABEL` when neither canonical identity nor a meaningful persisted `agentName` is available; the stable `agentId` remains the filter value and is not shown as a label.


### Meta-agent directive identity fallback (2026-12-24)

- `src/components/MetaAgentPanel/MetaAgentPanel.tsx` now resolves topology-backed agent names through `AgentIdentity` and falls back to the agent service's configured `name` when the resolver returns `UNKNOWN_AGENT_LABEL`.
- The selected-agent directive, all-agent directive generation, selector options and directive heading use the same display-name resolver. A missing selected agent uses the safe unknown label rather than echoing the raw ID.
- Directive controller calls still receive the original stable agent ID; debate argument attribution, selection values, graph/session state and persistence are unchanged.
- Adjacent review: `DebateSessionCard` already uses `AgentDisplay` for argument authors; `DebateChat` already supports its supplied `agentLabel` fallback; `SessionListPanel` has only session agent IDs and correctly leaves unresolved avatars with the shared safe label. `DebateVerdictPanel` stores display-only historical `agentName` snapshots without canonical agent IDs and remains unchanged.
- Implementation commit: 7ad1db0992f122e6c3ad203cd38f8c1739049d7f.
- Validation remains deferred until the implementation batch is complete.

- Follow-up refinement: the Meta Agent directive heading now reuses one selected-agent lookup and the shared display-name result; no non-null assertion or repeated lookup is needed.


## 2026-12-24 — AgentIdentity UI consistency: Presence и Debate Runtime

**Изменения на ветке `feat/component-registry-core`:**
- `src/components/DebateRuntimePanel/SessionOverviewTab.tsx` — подписи участников `selected.agentStates` остаются привязанными к явному topology `agentId` и используют canonical `resolveAgentIdentity()`. Если topology-узел не разрешается, UI показывает `UNKNOWN_AGENT_LABEL`, а не внутренний ID. Аналогично подпись текущего thinking-агента теперь проходит через resolver и безопасный fallback.
- `src/components/PresencePanel/PresencePanel.tsx` — карточка Presence продолжает получать идентичность и визуальные метаданные из canonical resolver; неизвестный агент отображается как `Unknown Agent`, а не как технический `snapshot.agentId`. Сам Presence contract и persisted `agentId` не менялись.
- `src/components/SREAgentPanel/AlertItem.tsx` — просмотрен: alert содержит сообщение/время/уровень, отдельного agent identity label нет; изменений не требуется.
- `src/components/DebatePanel/DebateVerdictPanel.tsx` — `arg.agentName` оставлен как историческое имя из verdict snapshot. Без гарантированного canonical `agentId` нельзя подменять его текущей topology-идентичностью.
- `src/components/DebatePanel/DebateSessionCard.tsx` — аргументы уже используют `AgentDisplay` с явным `arg.agentId`; без дополнительной правки.
- `src/components/DebateRuntimePanel/SessionListPanel.tsx` — аватары уже разрешают `agentState.agentId` через canonical resolver.
- `src/components/DebateRuntimePanel/SessionOverviewTab.tsx` сохраняет topology ID в React key и AgentAvatar input; меняется только отображаемая подпись.

**Границы:** topology IDs, event payloads, Presence snapshots, session persistence, participant IDs, historical verdict snapshots и action targets не менялись. Role/persona/system actor IDs не затрагивались.

**Коммиты:**
- `65bb09c8231a637a2b38983bc33b4f52ee7a0f7b` — safe unresolved-agent labels in Debate Runtime.
- `d10537d0885536dacc212ad6fa11268d1d402b2a` — safe unresolved-agent labels in Presence.

**Проверки:** unit/TS/build/E2E/CI по-прежнему отложены до завершения текущего implementation package; в этом batch не запускались.


### Room и GroupChat identity labels (2026-12-24)

- `src/components/RoomPanel/RoomPanel.tsx` — live-feed scope label now resolves the invocation's topology agent through `resolveAgentIdentity()`. If unresolved, it uses a meaningful configured source name only when that name differs from the ID; otherwise it shows `UNKNOWN_AGENT_LABEL`. Existing `AgentDisplay` invocation rows remain unchanged.
- `src/components/GroupChatPanel/GroupChatPanel.tsx` — topology-backed member labels now prefer canonical `AgentIdentity.displayName`; unresolved identities use a meaningful topology label only when it differs from the stable ID, otherwise `UNKNOWN_AGENT_LABEL`.
- GroupChat's opaque persisted member/speaker values, legacy custom participant names, speaker rotation, membership checks, event payloads, and LLM cache scope remain unchanged. Unknown external/custom participants continue to display their supplied participant string; they are not guessed to be topology agents.
- `GraphStudioPanel` was reviewed: canonical identity is resolved only for graph nodes with `kind === 'agent'`, `refType === 'agent'`, and an explicit `refId`. Graph labels remain a compatibility fallback; selected-agent actions retain the explicit ref ID.
- `RoomPanel` invocation targets and live-feed session scoping remain unchanged. No room/invocation persistence or schema changes.

**Commits:**
- `1852ed1e4f70037a71d1cade311d3213a7e66576` — Room live-feed canonical labels.
- `72054ba31f93bf1f3196dcc82a3130b24e1fe196` — GroupChat safe unresolved topology labels.

**Validation:** unit tests, TypeScript, build, E2E, and CI remain deferred until the implementation package is complete; not run in this batch.

### Fleet and Assistant identity boundary audit (2026-12-24)

- `src/components/FleetPanels/{CouncilsPanel,CrewsPanel,FrontierPanel,InteropPanel}.tsx` are thin wrappers around FleetPanel; no independent identity rendering.
- `src/components/FleetPanel/FleetPanel.tsx` renders crew roles with explicit `role.agentId` through `AgentDisplay`. Roles without an agent binding use `RoleCharacter` and `role.name`; role IDs must not be resolved as topology agent IDs. Council, peer, graph and other object names are not agent identity labels.
- `src/components/Assistant/AssistantPanel.tsx` uses `ASSISTANT_AGENT_ID` for Presence snapshot selection, not as a displayed name. `PresenceAvatarRenderer.tsx` is a generic state renderer with an accessible label, not an agent identity resolver.
- `src/components/AssistantAdminPanel/AssistantAdminPanel.tsx` edits the configured Assistant label and role. Preserve the editable topology label and its save contract rather than replacing it with a derived display name.
- `src/components/SocialLeaderboardPanel.tsx` delegates rendering to the already reviewed `EloLeaderboard`.

**Outcome:** no additional UI changes warranted in this audit. No persistence, IDs, role semantics, or runtime contracts changed. Validation remains deferred; no tests, TypeScript, build, E2E or CI run.

### Task selectors and remaining identity boundaries (2026-12-24)

- `src/components/AgentTasksPanel/AgentTasksPanel.tsx`: selected-agent and option labels prefer canonical identity; unresolved fallback accepts a source name only if it differs from the ID, otherwise uses `UNKNOWN_AGENT_LABEL`. The editable agent ID, task creation and execution targets remain unchanged.
- `src/components/TasksPanel/TaskDetailModal.tsx`: resolves the display name only for an explicit matching topology agent; the assignee input remains an editable ID and save contract is unchanged.
- `src/components/TasksPanel/TasksPanel.tsx`: no additional direct agent label found.
- `src/components/GraphWorkbenchPanel/DebateLens.tsx`: trajectories are keyed by historical `agentName` snapshots; no canonical ID established, so labels remain unchanged.
- `src/components/DirectorPanel/AgentIdentityChip.tsx`: already accepts canonical `AgentIdentityView` and uses its display name and ID.
- `src/components/DebateRuntimePanel/TopologyDiagram.tsx`: no direct agent label found.

**Commits:** `0fa5fe2c6ed8a32e77f55ac0579e78fdacf16c69`, `6116875839c4458ffe08bf7a219a98ff97fc7dff` — task selector fallback guards.

**Validation:** unit/TS/build/E2E/CI remain deferred; not run in this batch.

### Live board and comparison identity fallbacks (2026-12-24)

- `src/components/DashboardPanel/AgentLiveBoard.tsx`: unresolved topology labels no longer expose the node ID as the agent name; preserve a distinct configured label, otherwise show `UNKNOWN_AGENT_LABEL`.
- `src/components/AgentComparisonPanel.tsx`: apply the same guard to the source agent name before comparison and search. Selection keys and agent IDs remain unchanged.
- `src/components/DebateResearch/AgentAuditCard.tsx`: role prompt records remain separate from topology identity; no change. Marketplace item authors are not established topology agent IDs.

**Commits:** `1a81827f8aa4b1b0000ba6799a838e533836c2fc`, `bd46edb7c7606e86b33eddc3614e8d0334000a5f`.

**Validation:** unit/TS/build/E2E/CI deferred; not run in this batch.

### Replay and role/session boundaries (2026-12-24)

- `src/components/DebateReplayEventDetail.tsx`: unresolved event agent IDs now render `UNKNOWN_AGENT_LABEL` rather than the raw ID. The original event payload remains unchanged and available in the detail view.
- Reviewed `RolesPanel/TeamPipeline.tsx`, `TeamChat.tsx`, `TeamWizard.tsx`, and `TeamsTab.tsx`: role IDs represent role-team participants, not established topology agent IDs; preserve role semantics.
- Reviewed chat session management, session hub, workflow list and topology gallery: session, workflow and topology names are not agent identities.

**Commit:** `19bbf5dc86715c5d60eb1245ef69acca6053a3e6`.

**Validation:** unit/TS/build/E2E/CI remain deferred; not run in this batch.


### Prompt audit identity fallback (2026-12-24)

- `src/components/DebateResearch/AgentAuditCard.tsx`: guard source-name fallback against empty names and names equal to the record ID; use `UNKNOWN_AGENT_LABEL` otherwise. Canonical lookup remains restricted to topology records; role prompt identity is not treated as topology identity.
- Reviewed `DebateRuntimePanel/AgentControlPanel.tsx` and `BudgetPanel/AgentBudgetSection.tsx`; existing identity handling retained.

**Commit:** `f575a8b9d940ed4d80d84183544ee084b30fb3e7`.

**Validation:** unit/TS/build/E2E/CI deferred; not run in this batch.


### Live speakers and director participants (2026-12-24)

- `src/components/DebateLive/SpeakerNode.tsx`: prefer canonical identity; reject empty labels and labels equal to the node ID, otherwise use `UNKNOWN_AGENT_LABEL`. Session keys unchanged.
- `src/components/DirectorPanel/ParticipantsField.tsx`: guard selector name fallback against raw IDs and use the shared unknown constant. Participant IDs and per-conversation roles unchanged.
- Reviewed history argument rendering and routing/decision views; routing provider/model and trace node identifiers are separate from agent identity.

**Commits:** `a6977ff93587a026badafd3b22666db18f836dea`, `558300feb72226ff0c69f1e23e02baf7ed59d1fb`.

**Validation:** unit/TS/build/E2E/CI deferred; not run in this batch.


### Live judge identity (2026-12-24)

- `src/components/DebateLive/JudgeCenter.tsx`: canonical judge name preferred; fallback accepts a nonempty label distinct from the node ID, otherwise `UNKNOWN_AGENT_LABEL`. Runtime node identity unchanged.
- Reviewed Director turn and run selectors: canonical resolver already used. Arena layout and active speaker IDs remain runtime keys.

**Commit:** `36edbf8b5b20ee5a82b5fa53bd8ff4923e80258a`.

**Validation:** unit/TS/build/E2E/CI deferred; not run in this batch.

### Debate participant selection (2026-12-24)

- `src/components/DebatePanel/AgentsStep.tsx`: prefer canonical identity, accept only a nonempty distinct source label, and use the shared unknown label for unresolved selections. Missing selection records no longer expose raw IDs as names, including remove-button labels. Selection IDs remain unchanged.
- Reviewed `AgentEditor.tsx`: graph node IDs and editable labels are strategy configuration, not topology identity; preserve them.

**Commit:** `560d9d52ce03c550577887731cb3c35c84ffcde7`.

**Validation:** unit/TS/build/E2E/CI deferred; not run in this batch.

### Debate chat and history identity (2026-12-24)

- `src/components/DebatePanel/DebateChat.tsx`: guard fallback labels for arguments and agent errors against empty values and raw IDs; human participant display unchanged.
- `src/components/DebatePanel/HistoryItem.tsx`: use shared unknown constant and guard source names in participant and argument filters. Legacy participant roles remain available as fallback; historical data and filter keys unchanged.
- Reviewed `DebateSessionCard.tsx`: argument identity already uses AgentDisplay.

**Commits:** `3c3a2a32a5f1b0bc1f8232007eee406f8d06b3b6`, `aaa292e79da7aaef01e5bd04594b680fa8f0ae66`.

**Validation:** unit/TS/build/E2E/CI deferred; not run in this batch.

### Debate voting identity (2026-12-24)

- `src/components/DebatePanel/VotePanelSection.tsx`: handle the canonical unknown sentinel explicitly; use a distinct source label or the shared unknown label. Vote IDs and persistence unchanged.
- Reviewed `ActivitySection.tsx` and `DebateVerdictPanel.tsx`: metrics and verdict argument names are historical result snapshots; retain their recorded labels. Tournament participants without an agent ID remain separate from topology identities.

**Commit:** `91abe8020e186ccc6d21506f172e3fc5ef8eee5e`.

**Validation:** unit/TS/build/E2E/CI deferred; not run in this batch.


### Agent identity — Debate setup and review

- `DebateSetupWizard.tsx`: canonical identity first; meaningful source label only when distinct from ID; otherwise Unknown Agent, including removed/unavailable selections.
- `ReviewStep.tsx`, `DebateSetupFormSections.tsx`: same fallback for review, participant cards and constraint selectors. Stable selection IDs unchanged.
- Historical figures, archetype names and human collaborators remain separate identity domains; no changes to persisted session snapshots or runtime participant naming.
- Commits: dce4049431ddd21376dabb27dc6182908d3107ce, 5488514e6229e21001fa578983b35898b5a77033, 5437b6bd4f372817fc6f09acac12f90deefd871f.
- Validation: deferred to package-wide verification; no tests/build/CI run in this batch.


### Agent identity — Debate probe results

- `src/components/DebatePanel/ProbeResults.tsx` and `ProbeResultsList.tsx`: resolve participant display names through canonical identity; use a meaningful source label when available, otherwise Unknown Agent instead of raw ID.
- Probe requests, result keys, expansion state and participant IDs remain unchanged.
- Commits: 9b48d766571d38be6e99477c2ec86bb8d56669c9, e64a4ae0533d471ebe6eb37b7cb94ddbef848104.
- Validation deferred to package-wide verification; no tests/build/CI run in this batch.


### Runtime debate controls — identity fallback (2026-12-24)

- `src/components/DebateRuntimePanel/AgentControlPanel.tsx`: reject empty source names and names equal to the agent ID in both card headers and injected argument speaker labels. Prefer canonical identity, otherwise a meaningful source name or `UNKNOWN_AGENT_LABEL`. Agent action IDs and session payload structure unchanged.
- Reviewed `SessionOverviewTab.tsx`: canonical identity already used for agent states and thinking indicator. `TopologyDiagram.tsx` renders topology node labels as graph configuration; no change to node IDs or editable labels.
- Commit: 98fac235c9e84047d990e3aa273116d4d1a0e6b6.
- Validation: unit/TS/build/E2E/CI deferred to package-wide verification; not run in this batch.


### CI stabilization after f7467c2 (2026-12-24)

- GitHub PR #57 reports mergeable=false, mergeable_state=dirty against main. Do not merge until conflicts are resolved and checks pass.
- CI run 51568155926: five focused checks succeeded; Type-check & Lint failed (job 159379957763). Log reports TS6192 in AgentGroupsSection.tsx, TS6133 in PresencePanel.tsx and TS2322 in SessionOverviewTab.tsx.
- Removed unused identity imports in the first two files; provided a non-undefined fallback for the thinking-agent translation parameter in SessionOverviewTab. No changes to identity keys or runtime actions.
- Fix commits: f4c7faa46204cfbda8f9ccb52805671132deae41, 91a1240d4d643852f20363a17e5531d62ce4aae1, 1fe79e5dce8b4aa5847ec6a9074d1ac63c8fe5f0.
- Await fresh CI before declaring success. Merge conflicts and PR decomposition remain open; no merge performed.


## SES — atomic resume boundary (2026-12-26)

Review of the current main implementation found a stale-write window: resumeSession previously saved a paused snapshot unconditionally before claiming execution. A second tab could claim or finish the session between the read and save. The resume path now uses claimForResume in a single Dexie read/write transaction, checking paused/failed status and the expected fencing epoch, applying the budget and acquiring the next owner together. A stale request is rejected; existing checkpoint ownership fencing remains in place. Added focused store regression coverage for stale budgets and old owners, and updated the service test double. This is not a real multi-tab browser verification. CI was pending at the time of the change; SES remains partially implemented until checks and browser verification pass. No Wiki sync is required.

Commits: 00113e5d (contract), 033a614c (store), b1a9faff (service), 7fc56201 and 6c59941f (tests).


## RSS — execution boundary follow-up (2026-12-26)

Current main inspection: role experiment creation freezes role prompts and materializes planned slots; runner has lease/fencing, budget tracking, explicit retry and durable stop. The runner recognizes paused_role_drift but does not currently detect role prompt drift or expose a decision transition. RoleDriftDecision is a contract, not proof of an implemented workflow.

Next: design and test a drift gate before claiming a planned slot, comparing current role prompt hash with the frozen snapshot; pause durably before provider calls on mismatch. Define explicit keep_snapshot / switch_to_new / stop_experiment semantics, including how future planned slots are updated without altering historical attempts. Ensure finalization cannot overwrite a drift pause and protect transitions under the current lease/fencing model. Do not infer a decision automatically. Verify with concurrent workers and stale-owner tests. No implementation or runtime validation claimed by this audit.

## Role Stochastic Search — role-drift execution gate

- The runner now rebuilds the current role snapshot immediately before reserving budget or claiming a run.
- A changed role prompt is recorded as `pendingRoleDrift` and atomically moves the experiment to `paused_role_drift`.
- The provider is not called for the affected slot; the frozen prompt and planned run remain unchanged.
- The Dexie pause transaction is the cross-tab scheduling barrier. Existing in-flight provider calls may finish, but the store's claim gate rejects new slots after the pause is committed.
- Normal experiment finalization does not overwrite `paused_role_drift`.
- Added a runner test asserting that prompt drift pauses before provider execution and preserves the planned slots.
- Explicit decision handling (keep frozen snapshot / switch remaining slots / stop) remains the next part of this component; a paused experiment is not auto-resumed.
- CI was triggered for the implementation commits; results are pending at the time of this note.

### Role Stochastic Search — explicit role-drift decisions

- Added `RoleExperimentRunner.resolveRoleDrift(experimentId, action)` for the three explicit actions.
- Every decision requires the experiment to be paused, acquires the experiment lease, and refuses while any slot claim remains running.
- `keep_snapshot` records the exact old/new hash decision and permits the existing frozen prompts to continue; a later, different role hash still triggers a new pause.
- `switch_to_new` rebuilds the current role snapshot, verifies it still matches the detected hash, and atomically replaces prompts only for remaining planned slots of that role. Historical/succeeded/failed slots are not rewritten.
- `stop_experiment` records the decision and transitions to stopped without invoking a provider.
- The Dexie transaction verifies the pending detection identity and refuses stale decisions or unresolved running claims.
- Added runner tests for all three actions. CI verification is pending; do not mark RSS complete until type-check, focused tests, and full CI pass.


### Verification and lease boundary (2026-12-26)

- CI #3752 (commit d977aacb): all 31 jobs succeeded, including type-check, full unit tests, build and security. This verifies that revision, not subsequent commits.
- Follow-up: await the role-drift store transaction before releasing the experiment lease in the runner's finally block (commit c8b75e68). A returned promise without await would release the lease before the transaction settles. Fresh CI required for this change.
- RSS remains partially implemented: real cross-tab verification and user-facing decision controls are still outstanding. No automatic Wiki synchronization is required.


## Concept Blending — current implementation audit (2026-12-26)

The earlier baseline in section 3.3 is historical. Main already contains a separate standalone workspace, six-phase pipeline (input space, projection, composition, completion, elaboration, unblending), LLM adapter through the shared executor, Dexie key-value session store, session service, Markdown/JSON export and focused tests. The original debate deadlock helper remains separate. Do not create a duplicate pipeline.

- Fixed checkpoint revision timestamps: each pipeline checkpoint now advances strictly even when phases finish within the same millisecond. This is required by the store's optimistic concurrency check.
- Enforced the 2–4 input concept boundary in both pipeline creation/resume and workspace validation.
- Added regression tests for frozen-clock revisions and input bounds. Commits: df43dea1, 95cf6b65, 1e2430e7, 3a6e7377, df718c03.
- Remaining verification: fresh CI for these commits; inspect structured phase output/provenance and independent evaluation against the original specification, plus cross-tab recovery and UI behavior. The current adapter's candidate scores are generated by the phase executor, not proof of independent judging. Do not mark the full specification complete yet. No Wiki auto-sync requirement.


### Concept Blending — identity and checkpoint fencing

- Reject duplicate candidate IDs in the LLM adapter so selection and export cannot ambiguously refer to two candidates.
- Dexie checkpoint writes now require a strictly advancing timestamp as well as matching the expected previous revision. The pipeline and session service generate advancing revisions.
- Regression tests cover duplicate IDs and unchanged/older revisions. Commits: 0a3afdba, 45f6b0ac, 44165408, 8360ebe7. Fresh CI pending.
- Still open: independent judging (current scores are model-generated), explicit source provenance and safe recovery of a session potentially running in another tab. Recovery currently requires explicit confirmation and warns that a phase may repeat; this is not proof of cross-tab liveness. Do not mark these capabilities complete.

- Candidate replacement in a later phase now clears a selection whose ID is no longer present; completion ranks the current candidates instead. Regression test added. Commits: 884a51b0, a850e2b4. CI run 3766 pending at audit time.

## Claude audit d977aac — initial verification (2026-12-26)

Source: ai-os-audit.md, static review only. Full RivalLabs inventory is still pending; the following is not a complete audit.

- Confirmed deploy lacked full-tests in needs. Commit 15babbe9 adds the full matrix as a deployment dependency; CI result pending.
- Confirmed CodexService.prompt stores a proposed diff but does not apply it. Commit 4afd9dc4 changes applied to false. No workspace modification is performed by this adapter.
- Confirmed LiteLlmService.proxy returns an echo, not a model response; classify as simulated. LangfuseService.eval returns 0.85 with no scores; this is a default, not a measured score.
- Confirmed local-secret-store writes plaintext; vault integration and migration require separate design and tests. Do not claim encryption at rest for this backend.
- Nvidia enterprise service contains static compliance and region data; distinguish defaults from verified live status. Distillation service explicitly identifies itself as mock.
- Next: complete per-service inventory with code references, verify UI labels, inspect code-runner and proxy on current main. Run typecheck, lint and affected tests after changes. No Wiki sync requirement.


### Local execution and proxy boundary (2026-12-26)

- `scripts/cors-proxy.mjs` previously called listen without a host, exposing the listener on unspecified interfaces. It now binds to 127.0.0.1 (e9317de0). This is not authentication; origin checks do not protect against local clients.
- `server/code-runner-sidecar.mjs` now refuses startup without a token in production or with non-loopback binding (6f51c273). Previously an empty token could match an empty bearer credential.
- The runner allows Node with arbitrary arguments. A working-directory restriction and reduced environment are not OS isolation: code may still access files and network with the process privileges. Do not describe this as a security sandbox. Process-tree termination, symlink confinement, resource limits and network isolation remain open.
- Proxy strips authorization and API-key headers; authenticated provider requests through it require separate review. No end-to-end provider success or security isolation verified here.
- Fresh CI and focused regression tests for these changes are pending. No Wiki synchronization required.


### Secret storage and KeyVault — boundary audit (2026-12-26)

- LocalSecretStore currently writes plaintext to the app KV store. Its label is not evidence of encryption. KeyVault is a separate passphrase-based service; do not claim all external secrets are encrypted.
- KeyVault now rejects unlock when its verifier is absent or malformed (7353ac87); regression tests added (c589ca36). Creation must precede unlock. CI not yet verified.
- Remaining: inspect onboarding callers for compatibility; design explicit migration of existing local secrets with atomic write and recovery, without silently losing or exposing values. Do not auto-migrate until the vault is unlocked.
- Secret-storage utility moves a limited set of legacy keys to sessionStorage; sessionStorage is not encrypted at rest. Other keys may still use localStorage. Review callers and UI before claiming coverage.
- KeyVault bulk operations can return plaintext when locked or encryption fails; callers must enforce fail-closed persistence. Audit all write paths before changing this contract; existing integration tests explicitly cover the legacy behavior.
- No Wiki auto-sync required.


### KeyRegistry — persistence guard (2026-12-26)

- Commit b7cad3d9 adds a post-encryption guard: when a vault exists, reject nonempty unencrypted keys before persistence. This covers encryption fallback and a vault locking during the asynchronous operation.
- Legacy no-vault behavior remains unchanged. This is not a migration of LocalSecretStore.
- Regression test for encryption fallback added (612004d8, e1fa9e06): checks rejection, no bulk write or deletion, and unchanged stored records. CI not verified.
- Next: test encryption failure, inspect remaining API-key write paths, and verify onboarding after the verifier change.


### Onboarding — rejected key registration (2026-12-26)

- Commit 9d5714eb: onboarding now checks the nullable result of addKey before advancing. A duplicate or rejected key no longer displays completion; the input is cleared only after success.
- KeyRegistry.addKey rolls back its in-memory insertion on a persistence exception. Onboarding handles the exception in its existing error path.
- No-vault storage and LocalSecretStore remain plaintext; no claim of universal encryption. Focused UI regression and CI verification remain pending.


### Performance baseline — 2026-12-28

- CI run 52271507674: production build succeeded; dist artifact 18040506571 is approximately 27.9 MB compressed (not initial page transfer size). Most checks passed. kernel-rest reported 403 passing tests but a worker RPC teardown error; investigate separately, do not treat the job as green.
- Baseline run 52271507637 failed before browser measurement with shell error 126 (argument list too long). No cold/warm timings are available yet. Root cause is not established.
- Baseline workflow now uses the same production build command and base path as CI (commit 1eb6eed7). This is a controlled retry, not a verified fix. Measure cold and repeat loads in Chromium; record JS/CSS transfer, decoded size, hub-ready time, errors and largest resources before optimizing.
- Preserve existing functionality and both navigation modes. Do not use generated Wiki synchronization as a required performance gate.


## Performance: externalize Wiki (2026-12-28)

- Public documentation lives at https://egilyad.github.io/ai-os-new/wiki/ and remains published from the repository. Keep the source corpus for the documentation generator; do not bundle it into the admin runtime.
- Admin Wiki and Wiki Brain routes now forward to the public Wiki; remove their embedded navigation entries. Other tools in the documentation section remain.
- Remove static Wiki corpus imports from assistant wiring and MemoryGraph. Existing local WikiBrain pages remain available to project knowledge; automatic seeding from the public corpus is disabled. This is a behavior change, not a deletion of local data.
- Validate production build and check that the wiki-articles chunk is absent. Measure startup again; previous performance job hid a timeout through tee, so no valid cold/warm baseline yet.
- Follow-up: audit other wiki-related generated assets, demo navigation and public deep links, and validate runtime behavior in CI before further optimization.


## Performance: Monaco tab-level lazy loading

- EditorsPanel now dynamically imports CodeEditor only when the Code Editor tab is rendered, with a Suspense loading fallback.
- Monaco remains self-hosted; no CDN or editor feature was removed.
- Commits: ab05cfbd, 1f04b7e3.
- Verification pending: production build, network requests on each Editors tab, and editor functionality after opening the code tab. This does not establish a reduction in initial app payload until the build and network traces are measured.


## Performance: Mermaid on demand

- Commit d7592545: ChatPanel/MermaidDiagram dynamically imports Mermaid only when a non-empty diagram is rendered; ordinary Markdown no longer statically imports the engine through this component.
- Existing strict security initialization and SVG sanitization retained.
- Verify: ordinary chat, valid/invalid Mermaid, theme changes, repeated diagrams, navigation cancellation, and production network/chunk analysis. ELK may be a transitive Mermaid chunk; other import paths and actual initial-load savings remain to be checked.


## Performance: Vis Network on demand

- Commit da6ababc: Common/VisGraph dynamically imports vis-network/standalone on graph mount instead of at module evaluation.
- Cleanup cancels pending initialization and destroys the network instance; load failure is surfaced in the graph container.
- Verify in production: graph navigation, click callbacks, physics, theme, rapid mount/unmount, failure recovery, and network requests. No measured startup gain claimed yet.


## Performance: editor tabs on demand

- Commit e32e0152: EditorsPanel loads TipTap RichTextEditor and React Flow DslCanvas through React.lazy only when their respective tabs mount. Monaco remains separately lazy-loaded.
- Verify production network requests, rich text editing and HTML output, canvas interactions, tab switching and loading fallbacks. Rich Text is the default Editors tab, so TipTap still loads when that panel opens. No startup speedup measured yet.


## Startup audit — 2026-12-28

- Inspected src/main.tsx, src/kernel/runtime.ts, src/kernel/bootstrap.ts, src/kernel/bootstrap-phases.ts and src/kernel/services/lifecycle-manager.ts. The splash renders before runtime.start(); the application shell renders after it completes.
- Bootstrap initializes services in a sequential loop, including a wildcard tier; lifecycle.startAll() also awaits each start sequentially. The tier comment about parallel initialization does not match the current implementation.
- LifecycleManager.tryInit retries up to four attempts with 1s/2s/4s delays. A failing optional service can therefore delay startup. Actual delays and bottlenecks have not yet been measured.
- Runtime registers the database, DAL, security, storage and scheduler; bootstrap also performs key migration, snapshot loading and hydration before services. Do not defer these without a dependency and security audit.
- Memory watchdog runs every 5s; runtime health checks every 30s. Their actual CPU and memory impact is unmeasured.
- Next: add opt-in per-stage and per-service timings (including retries), capture cold/warm production startup and hub-ready time; then evaluate deferral or concurrency only for proven independent non-critical services. Preserve shutdown, restart, event ordering and both navigation modes. No startup behavior changed by this audit.


### Startup timing instrumentation

- Commits 87bcbcbb and c461c868 add opt-in VITE_DEBUG_STARTUP=true timing logs for each lifecycle init attempt and total bootstrap duration. Disabled by default; Vite environment flags are set at build time.
- These are elapsed wall-clock times, not CPU usage. Retries and asynchronous waits can contribute to total bootstrap time; individual attempt logs exclude retry backoff. No change to service ordering or retry policy.
- Next: run a production build with the flag enabled, collect cold/warm logs and hub-ready timings, compare with a normal build. Check CI and startup behavior before changing service scheduling. No measured improvement claimed.

### Shell timing marker

- Commit a12de7c7 adds an opt-in first App effect marker, measured from navigation start using performance.now(). It runs once per module lifetime, including React StrictMode effect replay.
- This is a shell effect marker, not proof that the hub is visible or interactive. It does not measure paint, CPU time, or deferred panel readiness. No timing result or speedup is claimed.
- Build with VITE_DEBUG_STARTUP=true for diagnostics; compare cold and warm production launches under the same conditions. Capture the shell marker alongside bootstrap and lifecycle logs. Normal builds leave the marker disabled.
