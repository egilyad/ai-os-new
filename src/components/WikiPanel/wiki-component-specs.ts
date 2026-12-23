import type { WikiArticle } from './wiki-types';

// `sources` contains repository-resolvable evidence only. Original Gmail attachments
// remain authoritative and are linked from article bodies, not declared as local paths.

/**
 * Index cards for the VisualMind / Component Registry source pack.
 * The original Markdown attachments remain the authoritative documents in Gmail.
 * These Wiki pages provide stable in-app navigation and preserve source filenames;
 * they are not substitutes for, or rewritten copies of, the original specifications.
 */
export const COMPONENT_SPEC_ARTICLES: WikiArticle[] = [
  {
    slug: 'component-spec-ses',
    title: 'Stochastic Exclusion Search — исходное ТЗ',
    section: 'research-plans',
    tags: ['VisualMind', 'Component Registry', 'SES', 'engineering-spec', 'source-document'],
    freshness: 'documented',
    sources: [
      'docs/sessions/2026-12-21-ses-integration-r1.md',
      'src/kernel/contracts/ses.ts',
      'src/components/StochasticExclusionSearchPanel/StochasticExclusionSearchPanel.tsx',
      'src/components/StochasticExclusionSearchPanel/StochasticExclusionSearchPanel.test.tsx',
    ],
    related: ['component-spec-role-stochastic-search', 'research-library-index'],
    body: `## Назначение страницы

Карточка-указатель на первоисточник Stochastic Exclusion Search (SES). Полный текст ТЗ не переписывается в Wiki: первоисточник остаётся авторитетной версией.

## Исходный документ

- **Файл:** \`STOCHASTIC_EXCLUSION_SEARCH_ENGINEERING_SPEC_RU.md\`
- **Тип:** исследование концепции + инженерное ТЗ
- **Версия:** 1.0
- **Язык:** русский
- **Дата документа:** 2026-12-17

[Открыть письмо с оригинальным вложением в Gmail](https://mail.google.com/mail/u/0/#all/1a290a506ea209ea)

## Границы доказательств

Документ содержит собственные метки доказательности ([ФАКТ], [SS-Spec]/[RSS-Spec], [AU], [ПРЕДЛОЖЕНИЕ], [ГИПОТЕЗА]). Их смысл следует читать в оригинальном файле. Наличие ТЗ не доказывает реализацию SES в репозитории.

## Проверенный baseline репозитория

Аудит смежной инфраструктуры выполнен. Подтверждены панель StochasticSearchPanel, StochasticSearchService, отдельный пост-анализ с embeddings/cosine/deduplication, Dexie stores, EventBus и RPM/TPM + AbortController.

Это не SES: текущие прогоны повторяют один и тот же вопрос и могут выполняться параллельно. В проверенных путях не обнаружены accepted-history exclusion builder, последовательная обратная связь между запусками, in-run novelty gate и SES stop rules.

## Связь с Component Registry

- Паспорт: stochastic-exclusion-search
- Следующий шаг: спроектировать минимальный SES delta поверх подтверждённой SS-инфраструктуры.
- Связанный источник: [[component-spec-role-stochastic-search]].

## Важно

Эта Wiki-страница — навигационный указатель, а не сокращённая инженерная спецификация. Решения о реализации принимаются по оригинальному вложению.`,
  },
  {
    slug: 'component-spec-role-stochastic-search',
    title: 'Role Stochastic Search — исходное ТЗ',
    section: 'research-plans',
    tags: ['VisualMind', 'Component Registry', 'roles', 'stochastic-search', 'engineering-spec'],
    freshness: 'documented',
    sources: [
      'docs/sessions/2026-12-20-ses-role-stochastic-integration-r0.md',
      'src/kernel/contracts/role-stochastic-search.ts',
      'src/kernel/services/role-stochastic-search/role-experiment-runner.ts',
      'src/components/RoleStochasticSearchPanel/RoleStochasticSearchPanel.tsx',
      'src/components/RoleStochasticSearchPanel/RoleStochasticSearchPanel.test.tsx',
    ],
    related: ['component-spec-ses', 'roles-for-agents', 'research-library-index'],
    body: `## Назначение страницы

Карточка-указатель на оригинальное инженерное ТЗ Role Stochastic Search. Это отдельная возможность поиска, использующая существующую ролевую инфраструктуру; она не заменяет библиотеку ролей.

## Исходный документ

- **Файл:** \`ROLE_STOCHASTIC_SEARCH_ENGINEERING_SPEC_RU.md\`
- **Тип:** инженерное ТЗ
- **Версия:** 1.0
- **Язык:** русский

[Открыть письмо с оригинальным вложением в Gmail](https://mail.google.com/mail/u/0/#all/1a290a506ea209ea)

## Проверенный baseline репозитория

Подтверждены RoleService, RolesStore, Role с полем systemPrompt, UI RolesPanel и RoleVersionService (до 50 снимков на роль). Отдельный UnifiedRoleRegistry имеет пустой fallback-набор ролей и не должен подменять основной RoleService.

Execution gap: в проверенном пути AgentService.resolveAgent читает system prompt из topology node config, а AgentRuntime строит prompt из cfg.role. Прямое применение RoleService.getRole(roleId) в LLM runtime не подтверждено.

## Связь с Component Registry

- Паспорт: role-stochastic-search
- Смежная инфраструктура: существующая система ролей.
- Следующий шаг: проверить execution bridge и спроектировать read-only snapshot/applier без мутации глобальной конфигурации агента.

## Важно

Полный текст и его требования находятся в оригинальном вложении. Wiki не утверждает, что функциональность уже реализована.`,
  },
  {
    slug: 'component-spec-concept-blending',
    title: 'Concept Blending — исходные документы',
    section: 'research-plans',
    tags: ['VisualMind', 'Component Registry', 'Concept Blending', 'audit', 'implementation-spec'],
    freshness: 'documented',
    sources: [
      'src/kernel/contracts/concept-blending-pipeline.ts',
      'src/kernel/services/concept-blending/concept-blending-pipeline.ts',
      'src/kernel/services/concept-blending/concept-blending-pipeline.test.ts',
      'src/components/ConceptBlenderPanel/StandaloneConceptBlendingWorkspace.tsx',
      'src/components/ConceptBlenderPanel/StandaloneConceptBlendingWorkspace.test.tsx',
    ],
    related: ['panel-debate-toolkit', 'research-library-index'],
    body: `## Назначение страницы

Единая точка входа для двух исходных документов Concept Blending. Они имеют разные функции и не должны сливаться в один статус.

## Исходные документы

1. **\`CONCEPT_BLENDING_IMPLEMENTATION_SPEC_RU.md\`** — implementation spec v1.0-draft.
2. **\`CONCEPT_BLENDING_REPOSITORY_AUDIT_RU.md\`** — audit-документ v1.0.

[Открыть письмо с обоими оригинальными вложениями в Gmail](https://mail.google.com/mail/u/0/#all/1a290a506ea209ea)

## Критическое ограничение аудита

В приложенном audit-документе прямо указано, что аудит исходного кода не был проведён. Поэтому он не подтверждает текущую реализацию. Нужен отдельный актуальный аудит репозитория.

## Связь с Component Registry

- Паспорт: \`concept-blending\`
- Известная точка интеграции в паспорте: \`ConceptBlenderPanel\`.
- Не создавать дублирующие панель или сервис до проверки реализации и контрактов.

## Проверенный baseline репозитория

Сейчас в коде есть ConceptBlenderPanel и ConceptBlender, но это debate-deadlock helper: keyword-триггеры, фиксированный каталог концептуальных пар и детерминированная генерация текста. Он питается аргументами live debate.

Это не полная standalone-операция из implementation spec. В проверенных файлах нет прямого ввода 2–4 концепций с целью, LLM-пайплайна Structured/Creative, projection/unblending, provenance, judge/evaluation, session storage/checkpoints или экспорта.

Существующий debate helper нужно сохранить. Полная Concept Blending capability должна быть отдельной сущностью, а не заменой старого инструмента.

## Важно

Оригинальные файлы являются первоисточниками. Эта страница только связывает их с паспортом и статусами.`,
  },
  {
    slug: 'component-spec-kgd-ek',
    title: 'Knowledge Gap Discovery + Enriched Knowledge — общий пакет ТЗ',
    section: 'research-plans',
    tags: ['VisualMind', 'Component Registry', 'KGD', 'EK', 'shared-specification'],
    freshness: 'documented',
    sources: [
      'docs/knowledge-enrichment/E0_AUDIT_REPORT.md',
      'docs/knowledge-enrichment/E1_RUNTIME_ROUTE_AUDIT.md',
      'src/kernel/contracts/kgd.ts',
      'src/kernel/services/kgd/kgd-pipeline.ts',
      'src/kernel/services/kgd/kgd-pipeline.test.ts',
      'src/kernel/services/ek/kgd-enrichment-coordinator.ts',
      'src/kernel/services/ek/kgd-enrichment-coordinator.test.ts',
      'src/kernel/service-registration/phase117-kgd.ts',
    ],
    related: ['research-library-index', 'memory', 'panel-knowledge'],
    body: `## Назначение страницы

Общий индекс 12 документов пакета KGD + EK. Эти файлы описывают связанную систему и регистрируются здесь один раз, хотя используются двумя паспортами.

## Исходные документы

- \`KNOWLEDGE_GAP_DISCOVERY_ENRICHED_KNOWLEDGE_ENGINEERING_SPEC_RU.md\` — родительское инженерное ТЗ.
- \`KGD_EK_ARCHITECTURE.md\` — архитектура.
- \`KGD_EK_DATA_MODEL.md\` — модель данных.
- \`KGD_EK_IMPLEMENTATION_SPEC.md\` — спецификация реализации.
- \`KGD_EK_EVENTS_AND_CONTRACTS.md\` — события и контракты.
- \`KGD_EK_UI_SPEC.md\` — UI-спецификация.
- \`KGD_EK_EXECUTION_PLAN.md\` — план фаз E0–E5.
- \`KGD_EK_FILE_TREE.md\` — дерево файлов.
- \`KGD_EK_REPOSITORY_INTEGRATION.md\` — интеграция с репозиторием.
- \`KGD_EK_TESTING_SPEC.md\` — тестирование.
- \`KGD_EK_OPEN_QUESTIONS.md\` — открытые вопросы AU-Q.
- \`KGD_EK_COVERAGE_AND_COMPLETENESS.md\` — Coverage vs Completeness.

[Открыть письмо с оригинальными вложениями в Gmail](https://mail.google.com/mail/u/0/#all/1a290a506ea209ea)

## Разделение ответственности

- **KGD** — диагностика и валидация пробелов в существующем корпусе знаний.
- **EK** — направленное обогащение только одобренных пробелов с сохранением provenance.
- Между обнаружением пробела и записью обогащённого знания сохраняется approval gate.

## Паспорта

- \`knowledge-gap-discovery\`
- \`enriched-knowledge\`

## Результат E0-аудита репозитория (2026-12-20)

**Исторический срез E0 (2026-12-20).** На момент аудита были найдены следующие смежные строительные блоки:

- **KGD:** Stochastic FindingExtractor сохраняет verbatim/normalized finding и source offsets; Debate Governor извлекает claims и проверяет противоречия в debate ClaimGraph; EmbeddingService предоставляет provider-backed embeddings; ObsGapsService измеряет instrumentation coverage сервисов, а не полноту знаний.
- **EK:** Research SourceAdapterRegistry содержит внешние поисковые адаптеры; WikiQueryService и WikiResearchService дают внутренний Wiki search/synthesis; Crystal Vault хранит версионируемые knowledge crystals.
- **Нельзя смешивать:** Knowledge Generator — отдельный эвристический цикл генерации/кристаллизации; он не диагностирует gaps в существующем корпусе и не выполняет EK enrichment.

### Критические архитектурные находки

1. \`ISourceAdapter\` предоставляет \`search()\`, но общего \`fetch()\` контракта нет. EK потребуется безопасный fetch-адаптер.
2. В Stochastic Search нет статуса accepted/rejected. Есть queued/running/completed/failed; completed run нельзя автоматически объявлять accepted.
3. Provider-backed embeddings существуют, но включаются конфигурацией. Offline hash embeddings не подходят для production semantic validation.
4. \`LLMClientService\` позволяет выбирать provider/model и передавать AbortSignal; отдельного \`LLMRegistry\` и подтверждённого \`knowledgeCutoff\` в model profiles не найдено. Наличие двух сравнимых моделей нужно подтвердить в E1.
5. Основная Dexie-схема — v45; Wiki Brain намеренно изолирован в собственной Dexie DB v3. Для KGD/EK предпочтительна новая версия основной схемы после проверки миграций.
6. EventBus, typed Zod event registry и lazy DI уже есть. Для KGD/EK добавляются собственные события/фабрики, не новая шина/контейнер.
7. KnowledgePanel и KnowledgeGenPanel уже существуют и остаются самостоятельными. KGD/EK потребуют отдельную Knowledge Enrichment panel позднее, в E5.

Полный отчёт с точными путями, строками, AU-Q и Go/No-Go: \`docs/knowledge-enrichment/E0_AUDIT_REPORT.md\`.

## Текущее состояние реализации

- **KGD:** реализованы pipeline, извлечение claims, cross-check, хранение snapshots и gaps, DI Phase 117 и панель Knowledge Gap Discovery. Паспорт: \`knowledge-gap-discovery\`.
- **EK:** Phase 119 содержит workflow с явным approval port, retrieval, provenance, trust dossier и clustering; материалы сохраняются append-only. Отдельная панель \`src/components/EnrichedKnowledgePanel/EnrichedKnowledgePanel.tsx\` показывает сохранённые материалы всех корпусов и их provenance.
- **Осталось для EK:** production search/fetch и trust adapters, полноценный UI подтверждения и запусков, интеграционная и браузерная проверка. Панель пока только для просмотра, сетевой поиск не запускает. Статус паспорта — partially-implemented.
- **Проверки:** \`kgd-focused-tests.yml\` включает тесты KGD, EK workflow, EK store и панели. Результаты конкретного запуска проверяются в CI; статус не заменяет проверку реальных провайдеров.

## Последовательность

Исходный execution plan: E0 → E1 → E2 → E3 → E4 → E5. Исторические выводы E0 выше не являются текущим статусом реализации. Эта Wiki-страница не заменяет исходные 12 файлов.`,
  },
  {
    slug: 'component-spec-topic-research-system',
    title: 'Topic Research System — исходный пакет исследований',
    section: 'research-plans',
    tags: ['VisualMind', 'Component Registry', 'Topic Research', 'PRE-SPEC', 'audit'],
    freshness: 'documented',
    sources: [
      'docs/topic-research-system/R0_AUDIT_REPORT.md',
      'docs/topic-research-system/R1_ENGINEERING_SPEC.md',
      'docs/topic-research-system/R1_COVERAGE_MATRIX_CHECKPOINT.md',
      'src/kernel/contracts/topic-research-system.ts',
      'src/kernel/services/topic-research/topic-research-orchestrator.ts',
      'src/kernel/services/topic-research/topic-research-orchestrator.test.ts',
    ],
    related: ['research-topicgraph-roadmap', 'research-library-index'],
    body: `## Назначение страницы

Индекс трёх исходных материалов Topic Research System. Они описывают предпроектную концепцию и анализ, а не завершённое инженерное ТЗ.

## Исходные документы

1. \`TOPIC_PROFILER_REPOSITORY_AUDIT_RU.md\` — аудит Topic Profiler / Question Grid Runner / Coverage Matrix.
2. \`QUESTION_GRID_COVERAGE_RESEARCH_RU.md\` — исследование концепций.
3. \`TOPIC_RESEARCH_SYSTEM_PRE_SPEC_RU.md\` — PRE-SPEC.

[Открыть письмо с оригинальными вложениями в Gmail](https://mail.google.com/mail/u/0/#all/1a290a506ea209ea)

## Результат R0-аудита кода (2026-12-20)

**R0 завершён. TRS как единый TP → QGR → CM workflow пока не реализован.** Но в репозитории есть существенная смежная основа:

- TopicGraph уже умеет ingest источников, LLM-извлечение claims, evidence/provenance, concepts/relations/conflicts, aspect decomposition и генерацию вопросов для слабых аспектов.
- TopicGraph completeness использует простой entity-count score и aspect statuses. Это не полноценная Coverage Matrix: нет девяти измерений, lifecycle состояний и knownUnknowns.
- ResearchEngine выполняет итеративный поиск по одному вопросу за цикл, предлагает follow-up questions, но не имеет постоянной Question Grid, типов/приоритетов/DAG, lifecycle, waves, бюджета и пользовательских checkpoint gates.
- TopicGraph хранит данные в собственной Dexie DB v2; ResearchEngine сохраняет сессии через BucketStorageAdapter.
- TopicGraphPanel и ResearchEnginePanel уже существуют и должны остаться самостоятельными. TRS потребует отдельную панель/пункт меню после подготовки инженерного ТЗ.

**Архитектурное решение:** использовать TopicGraph как источник claims/evidence и graph projection; TopicAspect может дать corpus-derived seed для Topic Profile, но не заменяет профиль. Создать самостоятельные TP/QGR/CM сервисы и тонкий ResearchSessionOrchestrator. Не использовать scalar TopicGraph coverage как оценку полноты темы.

Полный отчёт с путями, строками, тестами и границами: \`docs/topic-research-system/R0_AUDIT_REPORT.md\`.

## Статус и ограничение

PRE-SPEC остаётся PRE-SPEC. Текущий R0-аудит закрывает прежнее ограничение документа 1 «код недоступен», но не превращает пакет в approved engineering spec. До R1 требуется полноценное инженерное ТЗ с контрактами, storage, событиями, UI и acceptance tests.

## Связь с Component Registry

- Паспорт: \`topic-research-system\`
- Отличать Topic Research workflow от Topic Graph: граф тем — смежная инфраструктура, а не доказательство наличия полного исследовательского процесса.`,
  },
  {
    slug: 'component-spec-agent-presence',
    title: 'Agent Presence System — исходное исследование',
    section: 'research-plans',
    tags: ['VisualMind', 'Component Registry', 'Agent Presence', 'research'],
    freshness: 'documented',
    sources: [
      'docs/agent-presence-system/R0_AUDIT_REPORT.md',
      'src/kernel/contracts/presence.ts',
      'src/kernel/services/presence/presence-state-machine.ts',
      'src/kernel/services/presence/presence-state-machine.test.ts',
      'src/components/PresencePanel/PresencePanel.tsx',
      'src/components/PresencePanel/PresencePanel.test.tsx',
    ],
    related: ['agents', 'panel-fleet', 'research-library-index'],
    body: `## Назначение страницы

Карточка-указатель на исследование Agent Presence System.

## Исходный документ

- **Файл:** \`AGENT_PRESENCE_SYSTEM_RESEARCH_RU.md\`
- **Тип:** техническое исследование и предпроектная архитектура
- **Версия:** 1.0
- **Язык:** русский

[Открыть письмо с оригинальным вложением в Gmail](https://mail.google.com/mail/u/0/#all/1a290a506ea209ea)

## Результат R0-аудита кода (2026-12-20)

**R0 завершён. Полноценной Agent Presence System в репозитории пока нет**, но уже существуют важные основания:

- AgentService — каноническая идентичность из topology и восемь runtime lifecycle states.
- EventBus содержит реальные события агентов, задач, crews, debates, research, assistant и tool approvals.
- AgentAvatarService и AgentAvatar дают детерминированные аватары; topology может задавать emoji/color/image override.
- AssistantPanel уже содержит CSS-лицо с состояниями idle/listening/thinking/speaking/error и голосовой канал.
- LiveActivityStream уже отображает события жизненного цикла и исполнения.

### Ключевые границы

1. AgentIdentity остаётся единственным источником имени, роли, модели, provider и avatar override. CharacterIdentityRegistry, если понадобится, хранит только appearance profiles.
2. AgentAvatarService — helper, а не Presence registry. Custom avatar Map локален экземпляру; resolver создаёт helper при fallback.
3. CharacterService из rivals2 — импорт persona/voice и клиентские адаптеры, не система визуального присутствия.
4. До текущей ветки не было AgentPresenceService, AnimationStateManager, CharacterSceneManager, AvatarRenderer, presenceStore или PresencePanel. Ветка добавляет PresenceStore, SVG Avatar Renderer и отдельную PresencePanel; PresencePanel читает runtime snapshots, показывает canonical AgentIdentity metadata, состояние/причину/время обновления, счётчики и фильтры All/Active/Idle/Offline с empty state для фильтра без совпадений.
5. EventBus уже имеет десять групп и hot streaming events. Presence должен слушать coarse-grained события, коалесцировать обновления и не менять producers.
6. В текущей main Dexie-схеме версия v45; старое предложение v47 не следует переносить без проверки актуальной migration chain.
7. Для v1 достаточно SVG/CSS/framer-motion без новых 3D-зависимостей. VRM/3D и lip-sync остаются будущими этапами.

Полный отчёт с путями и границами: docs/agent-presence-system/R0_AUDIT_REPORT.md.

## R1 — pure state machine

Добавлены canonical Presence contracts и pure per-agent state machine. Уточнён список: исходный документ называл его 16 состояниями, но фактически перечислял 20; R1 свёл его к 16 логическим состояниям, а sleeping/noticing_user/celebrating/confused оставил визуальными вариантами или короткими cues.

Реализованный baseline:
- start/end activity leases;
- временные pulse states с TTL;
- priority arbitration;
- min-hold после завершения видимой активности;
- возврат к следующей активной задаче, а не всегда к idle;
- stale/duplicate event suppression;
- изоляция состояния по agentId;
- authoritative replace для offline/restore.

Файлы: src/kernel/contracts/presence.ts, src/kernel/services/presence/presence-state-machine.ts, src/kernel/services/presence/presence-state-machine.test.ts. Дизайн: docs/agent-presence-system/R1_STATE_MACHINE_DESIGN.md.

EventBus adapter подключён к DI Phase 113 и подписывается на task lifecycle/HITL, tool approvals, agent lifecycle/restart и debate agent/session events. AgentService теперь возвращает одну общую initPromise для всех потребителей; после завершения и загрузки topology Presence выполняет authoritative hydration через getAgents(), затем включает EventBus subscriptions. Hydration очищает исчезнувшие agentId и нормализует runtime status: busy→working_laptop, initializing→waking, degraded/error→diagnosing, terminated→offline, ready/idle/paused→idle. Добавлен PresenceStore с immutable snapshots, subscribe/getSnapshot и тестами; adapter публикует обновления и после hydration, и после событий. Runtime запускает adapter через lifecycle-managed init/destroy, а не через побочный эффект lazy factory; bootstrap eagerly resolves adapter, поэтому подписки работают и без открытой Presence UI. Поскольку AgentService может быть инициализирован до mount topology, adapter дополнительно повторяет authoritative hydration на \`RUNTIME_READY\` — после mount и старта runtime. Добавлен lightweight SVG PresenceAvatarRenderer и AssistantFace использует общий PresenceStore как визуальный fallback, сохраняя локальные speech/listening/thinking/error состояния и все действия Assistant. CSS-анимации учитывают prefers-reduced-motion. Создана отдельная PresencePanel с независимым пунктом меню \`Presence\`; она не объединяет Agents и Assistant. Добавлены тесты панели (empty state, cards, active count, status filters, filtered-empty state); Presence state-machine/adapter/store и panel tests включены в оба целевых набора test:stable и test:coverage. Добавлен отдельный bounded PresenceTransitionStore (capacity 1000): он принимает только валидные PresenceTransition по Zod, присваивает монотонный sequence, хранит ограниченную append-only историю, поддерживает фильтр agentId/limit, подписки, очистку без сброса sequence и замороженные snapshots/entries. Phase 113 регистрирует его отдельно; PresenceEventAdapter записывает только фактически committed transitions, а PresenceStore продолжает хранить только текущие snapshots. Hydration не записывается как runtime transition history. Добавлен набор тестов журнала и независимый Presence-focused CI job; adapter использует lifecycle generation token, чтобы устаревшая async hydration не могла изменить состояние после destroy/restart; PresenceStore публикует замороженные массивы и snapshot objects; добавлены regression tests для обеих гарантий. При переходе агента в terminated/initializing и при AGENT_RESTARTED адаптер очищает принадлежащие ему task/debate tracking entries и делает authoritative replace состояния, чтобы запоздавшие completion/session events не возвращали устаревшую активность; добавлен regression test. Параллельные task leases, debate session leases и tool approvals остаются независимыми: завершение одной записи не удаляет соседние; при переназначении task прежний assignee освобождается до регистрации нового владельца. Добавлены regression tests на конкурентные активности и reassignment; тесты учитывают min-hold и явный expire. Выявлено, что CrewService публикует в TASK_STARTED AgentRole.id, а не обязательно canonical agentId. Phase 113 теперь загружает roleId→agentId mapping из CrewService, а adapter разрешает assignee перед созданием task lease; прямые agentId от других producers остаются поддержаны. Добавлен тест на разрешение role ID. CrewRepository хранит статусы задач в Dexie. Phase 113 теперь восстанавливает task leases со статусами running/awaiting_human при init и повторной reconciliation на RUNTIME_READY; roleId разрешается в canonical agentId, resolved ID проверяется по live AgentService registry, незарегистрированные/удалённые агенты и несвязанные role IDs игнорируются. taskOwners восстанавливается для последующих completion events. Snapshot hydration не записывается в transition journal. Добавлены regression tests на потерянные EventBus события и проверку identity mapping. Runtime-ready reconciliation использует eventRevision guard: если после начала async загрузки пришло новое live-событие, устаревший snapshot не применяется поверх него; отдельный тест проверяет эту гонку. Это покрывает startup/runtime-ready reconciliation; периодическая reconciliation в течение долгой сессии пока не реализована. PresenceEventAdapter теперь предоставляет reconcile(): параллельные триггеры используют один in-flight snapshot read, а snapshot отбрасывается при изменении eventRevision или lifecycle generation; destroy сбрасывает ссылку на текущую reconciliation, чтобы старый запрос не блокировал новый runtime. Метод вызывается через RUNTIME_READY и через document visibilitychange при возвращении приложения в visible; listener снимается при destroy. Это событийная сверка без таймера и постоянного polling. Resume reconciliation намеренно сбрасывает все event-derived transient leases (включая Debate и Tool Approval), потому что для них нет надёжного authoritative recovery query; затем восстанавливает только durable Crew task leases из Dexie. Поэтому после возврата из фона участники Debate не изображаются активными на основании устаревших событий; актуальные события снова наполняют Presence. Регрессионный тест проверяет, что transient debate lease сбрасывается, а durable Crew task восстанавливается. Дополнительный аудит источников активности (2026-12-20): Crew task status — durable в Dexie и остаётся единственным полностью подтверждённым Presence recovery source. Debate sessions сохраняются вместе с participants/agentStates, однако loadActiveSession восстанавливает только одну active/paused session и применяет zombie timeout 5 минут; нельзя автоматически считать всех участников работающими после reload. ApprovalService.gates и HitlInterruptService.waiting — in-memory Map; у HitlPending нет agentId, поэтому они не подходят для post-restart Presence hydration. Debate/approval activity остаётся event-derived в текущей сессии; восстановление после пропущенных событий требует отдельного authoritative query contract. Фактический результат CI на текущем head ещё не подтверждён. Appearance persistence и расширенная детализация AgentIdentity пока не реализованы; полный CI для текущей серии коммитов ещё не подтверждён.

## Границы реализации

Исследование остаётся предпроектным документом, а R0 закрывает аудит исходного кода. Следующий шаг — дождаться CI и проверить TypeScript/unit tests. Затем — SVG-прототип после проверки runtime hydration и event bridge; не начинать с 3D или генеративного видео.

## Связь с Component Registry

- Паспорт: \`agent-presence-system\`
- Следующий шаг: подтвердить CI и component tests; добавить отдельный журнал переходов Presence и appearance profiles; существующие Assistant и Agents панели сохраняются.`,
  },
];
