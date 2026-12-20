# Component Development Map — VisualMind / SuperAgents OS

**Дата среза:** 2026-12-20  
**Основа:** Component Registry PR #57, исходный пакет из 20 Markdown-вложений Gmail, CI run #2142.  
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
| `concept-blending` | Concept Blending | 2 | Заблокирован: нужен свежий аудит | Частично реализован | Видим | Сопоставить существующий ConceptBlenderPanel с implementation spec и закрыть AU-вопросы |
| `knowledge-gap-discovery` | Knowledge Gap Discovery (KGD) | 12 общих документов KGD+EK | Не начат | Запланирована | Запланировано | Выполнить E0-аудит репозитория по execution plan |
| `enriched-knowledge` | Enriched Knowledge (EK) | 12 общих документов KGD+EK | Не начат | Запланирована | Запланировано | Сначала подтвердить контракты KGD и approval gate; затем планировать E0/E1 |
| `topic-research-system` | Topic Research System (TRS) | 3 | Не начат | Запланирована | Запланировано | Сохранить статус PRE-SPEC: TP, QGR и Coverage Matrix — составные концепции, не готовое инженерное ТЗ |
| `agent-presence-system` | Agent Presence System | 1 | Не начат в паспорте | Запланирована | Запланировано | Разобрать исследование и проверить реальные avatar/presence building blocks; не считать avatar service готовой Presence System |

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
CI: [run #2142](https://github.com/egilyad/ai-os-new/actions/runs/50557819717)

Результат:
- Type-check & Lint: failed на TypeScript; ESLint, Wiki sync и Documentation health пропущены из-за раннего отказа type-check.
- Security Audit: failed — npm audit сообщает 3 уязвимости (1 moderate, 2 high), в цепочках DOMPurify и React Router.
- Unit tests, coverage, build, dependency graph, circular dependency, E2E и screenshots: skipped; это не успешные проверки.

В TypeScript-логе на этом срезе нет ошибок в файлах PR #57 (`src/component-registry/**`, `src/components/ComponentRegistry/**`, изменённых route/i18n-файлах). Ошибки находятся в других, не изменённых этим PR файлах проекта: MemoryPanel, RolesPanel, cross-tab services, notification-inbox/overview-hub contracts, orchestrator tests, permission middleware и других. Это отделяет локальную проверку PR от общего технического долга, но не заменяет успешный полный CI.

## 6. Блокеры по компонентам

1. **Общий:** полный CI блокируется существующими TypeScript-ошибками вне изменённых файлов PR #57.
2. **Общий:** Security Audit блокируется high-severity advisory в зависимостях; исправление требует отдельной оценки обновлений и совместимости.
3. **Concept Blending:** нужен новый аудит текущего репозитория; приложенный audit-файл — протокол и программа будущего аудита, а не положительный результат.
4. **KGD/EK:** сначала фаза E0 и закрытие AU-Q, затем строго последовательные E0 → E1 → E2 → E3 → E4 → E5.
5. **TRS:** PRE-SPEC нельзя повышать до инженерного ТЗ без аудита и согласования состава.
6. **Agent Presence:** проверить реальные пути/контракты avatar service и отдельно спроектировать presence lifecycle.

## 7. Правила синхронизации Wiki и Registry

- Для каждой записи документа сохранять исходное имя, тип, язык, версию и статус.
- Общие KGD/EK документы регистрировать один раз как общий источник, связывая их с обоими паспортами.
- `wikiSlug` и `wikiPath` заполнять только после создания и проверки конкретной Wiki-статьи.
- Не превращать название файла в выдуманный slug или URL.
- Статус документации не выводить из статуса реализации; четыре статусные шкалы остаются независимыми.
- Не помечать документ `approved` только потому, что он загружен в Wiki.
- Сгенерированные файлы `docs/wiki/*.md` не редактировать вручную: источник статей — `src/components/WikiPanel/wiki-*.ts`, генератор — `scripts/gen-wiki-docs.mjs`.

## 8. Следующая последовательность

1. Продолжить аудит оставшихся компонентов: KGD/EK, TRS и Agent Presence; отдельно закрыть execution integration gap для Role Stochastic Search.
2. Снять блокирующие ошибки TypeScript и security advisories отдельными задачами, не смешивая их с Component Registry.
3. Повторить CI и получить результаты ESLint, Wiki sync, документации, unit tests и build.
4. **Выполнено:** добавлен канонический Wiki-модуль `src/components/WikiPanel/wiki-component-specs.ts` с шестью статьями-указателями; все 20 исходных документов перечислены по группам. Оригиналы остаются первоисточниками во вложениях Gmail; Wiki даёт стабильную навигацию к исходному письму, а не выдаёт карточки за копии полного ТЗ.
5. **Выполнено в коде:** шесть статей подключены к `WIKI_ARTICLES`; 20 исходных документов получили подтверждённые `wikiSlug` (общий пакет KGD/EK связан с обоими паспортами).
6. **Добавлен регрессионный тест:** `src/component-registry/wiki-document-links.test.ts` проверяет существование всех ссылок и уникальность slug.
7. **Ожидает CI:** генерация `docs/wiki`, проверка уникальности slug и deep-link resolver должны быть подтверждены прогоном Wiki sync / тестов.
8. Продолжить компонентные аудиты, начиная с Role Stochastic Search.

---

*Эта карта — рабочий baseline на 2026-12-20. Все статусы и зависимости должны обновляться по доказательствам из кода, тестов и исходных документов; предположения явно маркируются.*
