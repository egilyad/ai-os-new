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
| `stochastic-exclusion-search` | Stochastic Exclusion Search (SES) | 1 | Завершён: baseline SS проверен | Запланирована | Запланировано | Сопоставить контракты SES с подтверждённой SS-инфраструктурой; спроектировать минимальный delta без второго scheduler/storage |
| `role-stochastic-search` | Role Stochastic Search | 1 | Завершён: RoleService и versioning проверены | Запланирована | Запланировано | Проследить фактический путь применения roleId к prompt агента; спроектировать read-only snapshot/applier |
| `concept-blending` | Concept Blending | 2 | Завершён: текущий debate helper проверен | Частично реализован | Видим | Сохранить debate helper; спроектировать отдельную standalone-операцию по implementation spec |
| `knowledge-gap-discovery` | Knowledge Gap Discovery (KGD) | 12 исходников пакета (11 общих + 1 KGD-only) | Завершён: E0 report создан | Запланирована | Запланировано | E1 pilot: проверить precision/recall, ловушки полноты и доступность analyst/judge + real embeddings |
| `enriched-knowledge` | Enriched Knowledge (EK) | 11 общих документов KGD+EK | Завершён: E0 report создан | Запланирована | Запланировано | После E1/E2: реализовать gap-directed search+fetch, enrichment categories, trust и provenance |
| `topic-research-system` | Topic Research System (TRS) | 3 | Завершён: R0 audit report создан | Запланирована | Запланировано | Превратить PRE-SPEC в инженерное ТЗ; не начинать R1 до фиксации контрактов и acceptance tests |
| `agent-presence-system` | Agent Presence System | 1 | Завершён: R0 audit report создан | Частично: R1 state machine + lifecycle-managed adapter/hydration + PresenceStore + SVG renderer + AssistantFace + отдельная PresencePanel; карточки используют canonical AgentIdentity (имя, роль, provider/model, avatar emoji) | Частично: отдельный Presence route/menu entry с собственным EN/RU label key | Разобрать CI-блокеры базовой ветки; фильтры All/Active/Idle/Offline добавлены; state-machine/adapter/store/PresencePanel tests включены в test:stable и test:coverage; отдельный bounded PresenceTransitionStore добавлен в PR: append-only runtime history, sequence, capacity 1000, agent filter, immutable snapshots и tests; adapter teardown race защищён при незавершённой async hydration, добавлен regression test; lifecycle generation token исключает stale hydration после destroy/restart; PresenceStore публикует frozen arrays и objects, включая empty state, добавлены regression tests; task/debate tracking очищается при terminated/initializing/AGENT_RESTARTED, runtime state заменяется на offline/waking, запоздавшие завершения не воскрешают старые активности; focused Presence CI job выполняется независимо от quality gate; результаты тестов ещё ожидаются; appearance profiles позже |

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

**Статус:** аудит смежной Stochastic Search-инфраструктуры завершён; реализация SES не подтверждена.

Подтверждённые файлы:
- Панель: `src/components/StochasticSearchPanel/StochasticSearchPanel.tsx`.
- Оркестратор: `src/kernel/services/stochastic-search/stochastic-search-service.ts`.
- Пост-анализ: `src/kernel/services/stochastic-search/stochastic-analysis-service.ts`.
- Контракты: `src/kernel/contracts/stochastic-search.ts`, `src/kernel/contracts/stochastic-search-analysis.ts`.
- Хранилище: `src/kernel/services/stochastic-search/stochastic-search-storage.ts`, `src/kernel/services/stochastic-search/stochastic-finding-storage.ts`.
- Dexie: `src/kernel/services/dexie-schema.ts`, `src/kernel/services/dexie/schema-versions.ts`.
- EventBus: `src/kernel/events/registry-groups/event-registry-group-10-stochastic-search.ts`.
- DI/lazy services: `src/kernel/instances/services-extras.ts`.
- Тесты: `src/kernel/services/stochastic-search/stochastic-search-service.test.ts`, `src/kernel/services/stochastic-search/stochastic-analysis-service.test.ts`.

**Что уже есть:** повторные запуски одного вопроса; настройка provider/model/temperature/topP/maxTokens; concurrency 1–10; RPM/TPM; AbortController; stop/resume; persisted run records; answer hash; extraction findings; embeddings, cosine similarity, deduplication/merge review, contradictions, clusters, synthesis; отдельные Dexie stores и событие обновления.

**Ключевое отличие от SES по исходному ТЗ:** текущий сервис заранее создаёт одинаковые run-записи и отправляет один и тот же вопрос каждому запуску. Worker pool допускает параллельное выполнение. Нет подтверждённого feedback loop, где следующий prompt строится из accepted-ответов предыдущих запусков. Пост-анализ похожести выполняется отдельно после генерации и не является NoveltyGate.

**Не обнаружены в проверенных SES/SS путях:** ExclusionHistory/ExclusionBuilder; exact/semantic/concept/hybrid in-run gate; accepted-only exclusion digest cascade; SES D1/D2/D3 stop rules; policy epochs; SES baseline arms; SES-specific experiment/run/exclusion/vector/concept/judge/metrics tables; SES-specific lifecycle events.

**Решение аудита:** переиспользовать LLM adapter, rate limiter, AbortController, Dexie, append-only run-storage pattern, EventBus/DI, embedding и similarity infrastructure, Markdown export. SES должен добавить последовательный цикл с concurrency=1 и новые доменные контракты/хранилища только там, где их требует ТЗ. Не превращать существующий Stochastic Search в дублирующий сервис и не считать пост-анализ эквивалентом novelty gate.

## 3.2. Второй аудит: Role Stochastic Search

**Статус:** аудит существующей ролевой инфраструктуры завершён; интеграция роли в фактический путь исполнения агента требует отдельного подтверждения.

Подтверждённые файлы:
- Ролевой сервис: `src/kernel/services/role-service.ts`.
- Контракт роли: `src/kernel/types/role-types.ts`.
- Хранилище ролей: `src/kernel/contracts/storage/roles-store.ts`.
- UI существующей системы ролей: `src/components/RolesPanel/RolesPanel.tsx`, `src/components/RolesPanel/RoleLibrary.tsx`.
- История версий: `src/kernel/services/role-version-service.ts`.
- Отдельный registry abstraction: `src/kernel/services/unified-role-service.ts`, `src/kernel/contracts/unified-role.ts`.
- Agent execution references: `src/kernel/services/agent-service.ts`, `src/kernel/services/agent-runtime/agent-runtime.ts`, `src/kernel/contracts/agent-runtime.ts`.

**Что подтверждено:** RoleService загружает роли через RolesStore; при пустом store записывает DEFAULT_ROLES. Роль содержит `id`, `name`, `systemPrompt`, `baseTemperature`, capabilities/permissions и metadata. RolesPanel читает тот же RoleService и реагирует на `ROLES_UPDATED`. RoleVersionService сохраняет до 50 исторических снимков роли в localStorage; RoleService записывает snapshot при изменении роли.

**Важная граница:** в репозитории есть отдельный UnifiedRoleRegistry, но его ROLE_DEFINITIONS сейчас заменён пустым массивом fallback. Его нельзя автоматически принимать за источник истины существующей RolesPanel-библиотеки. Каноническая текущая система для UI — RoleService + RolesStore.

**Незакрытый execution-вопрос:** проверенный `AgentService.resolveAgent` получает systemPrompt/prompt и roleName из topology node config; `AgentRuntime.buildSystemPrompt` использует строку `cfg.role`. В просмотренном пути не подтверждён прямой вызов `RoleService.getRole(roleId)`, который переносил бы полный текст инструкции выбранной роли в LLM system prompt. У RoleService есть `getRoleForNode`, но само по себе это не доказывает подключение метода к runtime.

**Решение аудита:** Role Stochastic Search должен читать роли через существующий RoleService, сохранять собственный snapshot выбранных role instructions и version/hash на старте эксперимента, а применение роли выполнять через явно проверенный адаптер к реальному agent execution path. Не создавать вторую библиотеку ролей и не менять глобальную конфигурацию агента между слотами.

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

1. Подготовить E1 pilot для KGD/EK по исходному execution plan; отдельно подтвердить модельные конфигурации и реальный embedding provider.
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
| SES | Инженерное ТЗ v1.0 с алгоритмом последовательных запусков, типами исключений, моделями данных, тестовой стратегией и acceptance criteria. Подтверждена смежная Stochastic Search инфраструктура. | Отдельная SES integration design: точные adapter contracts к существующим SS LLM/rate-limit/storage/embedding/EventBus/DI; собственные accepted-only exclusion history, sequential runner, novelty gate, stop rules и policy epochs. Не дублировать scheduler/storage SS. | **Needs integration design** — E0 по baseline закрыт, E1 ещё не начинать без delta-дизайна. |
| Role Stochastic Search | Инженерное ТЗ v1.0 с role schedule, snapshots/hash, resume, статистикой, Role Lens, тестами и фазами R0–R*. Подтверждены RoleService, RolesStore и RoleVersionService. | Закрыть execution bridge: доказать, как выбранный roleId и неизменяемый snapshot systemPrompt попадают в конкретный LLM run без изменения глобальной роли агента. Уточнить version/hash contract и тест изоляции между слотами. | **Blocked on execution bridge** — кодовый путь применения роли остаётся открытым. |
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

1. Закрыть SES integration design и Role Stochastic Search execution bridge.
2. Сформировать adapter plan для standalone Concept Blending, не затрагивая debate helper.
3. Провести KGD/EK E1 pilot; после его результатов принять решение о переходе к реализации.
4. Подготовить полное engineering spec для Topic Research System.
5. Подтвердить Presence CI/tests, затем выполнить узкий mobile/accessibility audit.
6. После каждого gate обновлять отдельный статус паспорта и эту карту только по проверяемым фактам.
