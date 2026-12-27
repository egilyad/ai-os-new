# KGD_EK_FILE_TREE.md — File Tree Specification

**Проект:** SuperAgents OS · **Компоненты:** KGD + EK
**Версия комплекта:** 1.1 · **Дата:** 2026-12-17 · **Родитель:** [SRC] v1.0 (§16, §24)
**Согласовано с:** `KGD_EK_ARCHITECTURE.md` §2/§7 (включая [v1.1]-сервисы), `KGD_EK_IMPLEMENTATION_SPEC.md` (§21–§26), `KGD_EK_DATA_MODEL.md` (16 таблиц), `KGD_EK_EVENTS_AND_CONTRACTS.md`
**[v1.1]** Изменения: +8 kgd-файлов (discovery-сервисы), +orchestrator/kgdEkCycle, экран 2 → CoverageDiscoveryScreen, +discovery-тесты, +3 пилотных скрипта, схема 16 таблиц. Все новые файлы помечены `[v1.1]` в дереве и таблице §2.

---

## 0. Как читать этот документ

1. **Корень модуля `src/features/knowledge-enrichment/`** — [ПРЕДЛОЖЕНИЕ], базируется на конвенции features-каталогов [AU-Q21: фактическая структура `src/` фиксируется на E0 (проверка A2)]. Если в ОС иная конвенция (например, `src/components/` или `src/services/<name>/`), корень переносится, внутренняя структура не меняется.
2. Статусы: **CREATE** (новый), **MODIFY** (изменение существующего), **REUSE** (используется без изменений).
3. Ни один файл не создаётся «ради формального разделения»: каждый соответствует сервису из ARCHITECTURE §7 (один сервис — один файл), либо типу/утилите с конкретной причиной. **[v1.1]** Отклонённые при проектировании v1.1 файлы (отдельный unknownUnknownsService.ts, discoveryUI-панель) перечислены в дереве с причиной — как и в v1.0.
4. Все MODIFY-пути — гипотезы до E0 (см. REPOSITORY_INTEGRATION §5): точные файлы схемы БД/реестра панелей заполнит аудит.

## 1. Полное дерево новых модулей

```text
src/features/knowledge-enrichment/
├── index.ts                          # CREATE — точка входа: DI-регистрация (lazy, включая [v1.1]-сервисы), экспорт панели
├── types/
│   ├── kgd.ts                        # CREATE — CorpusRef, Claim, Aspect(+origin+5 метрик [v1.1]), CoverageMapRecord(+cycle/domainStatus/knownUnknowns [v1.1]), Gap(+evidenceSources [v1.1]), SymptomRef(+dependency/external_direction [v1.1]), KgdStage(10 [v1.1]), AspectLineage/UnansweredQuestion/CycleDiffRecord [v1.1]
│   ├── ek.ts                         # CREATE — GapQuery, SourceMaterial, SourceRecord, Finding, ContradictionRecord, EkRound, EnrichmentRoundConfig(+sources/cycle [v1.1]), MetricsRecord, DiscoveryRunRecord [v1.1], RoundStatus
│   ├── adapters.ts                   # CREATE — ExternalRetrieverAdapter, SearchHit, FetchedPage, FetchError
│   ├── enums.ts                      # CREATE — GapType, GapSubtype (18 [v1.1]: +ST-6/EP-5), GapStatus, RoundStatus, FindingCategory, TrustLevel, SourceClass, MetricId, GapDetectionSource/CoverageLevel/DiscoveryLevel [v1.1]
│   └── domain.ts                     # CREATE — KgdErrorKind, TokenUsage, SourceTrust, TermEntry, BudgetSnapshot, KgdSourcesConfig/KnownUnknown [v1.1]
└── constants/
    └── thresholds.ts                 # CREATE — θ_cov=0.3, θ_same=0.85, θ_synd=0.9, θ_new=0.6 [v1.1], лимиты §9.1 ARCHITECTURE (вкл. maxCycles/maxDiscoveryQueries [v1.1]), дефолты EnrichmentRoundConfig

src/features/knowledge-enrichment/orchestrator/
├── knowledgeEnrichmentOrchestrator.ts # CREATE — state machine раунда+цикла [v1.1], композиция KGD/EK, pause/resume/stop
├── budgetTracker.ts                  # CREATE — учёт spentUsd/queries/fetches (+cycleBudgetUsd [v1.1]), события ek:budget_warning
└── kgdEkCycle.ts                     # CREATE [v1.1] — гейт цикла, RepetitionDetector, CycleDiffRecord, anti-oscillation

src/features/knowledge-enrichment/kgd/
├── corpusRegistry.ts                 # CREATE — registerCorpus (снапшот+hash), импорт, чтение
├── importCorpusJson.ts               # CREATE — fallback-импорт корпуса из JSON (AU-Q3, fallback E2)
├── coverageAnalyzer.ts               # CREATE — карта: шаги 0–5 [v1.1: working set, research questions, 6 метрик, lineage]
├── claimsExtractor.ts                # CREATE — FActScore-атомизация (LLM+Zod), span-гарды, кэш
├── gapDetector.ts                    # CREATE — 18 подтипов [v1.1] симптомов → GapCandidate
│   # (отклонено: detectorFixtures.ts — фикстуры живут в __tests__/fixtures)
├── crossCheckVerifier.ts             # CREATE — анти-фантомы: единый для всех источников [v1.1], 2 промпта
├── gapClassifier.ts                  # CREATE — тип/подтип, priority, closability, presentation-only
├── checklists.ts                     # CREATE — библиотека чек-листов 5–8 доменов [SRC §6.1]
├── researchQuestionsBank.ts          # CREATE [v1.1] — банки исследовательских вопросов по доменам (источник A)
├── externalDiscovery.ts              # CREATE [v1.1] — ExternalDiscoveryService: обзорные запросы, таксономии, ST-6 (живая реализация в E3)
├── dependencyAnalyzer.ts             # CREATE [v1.1] — DependencyAnalyzer: предпосылки/ограничения/отказы → EP-5/ST-4
├── adversarialAnalyzer.ts            # CREATE [v1.1] — AdversarialAnalyzer: challenge-проход (judge ≠ analyst), 100% cross-check
├── discoveryConfidence.ts            # CREATE [v1.1] — DiscoveryConfidenceEvaluator: low/medium/high + knownUnknowns + domainStatus
└── unansweredQuestions.ts            # CREATE [v1.1] — UnansweredQuestionService: CRUD + конвертация (только пользователь)

src/features/knowledge-enrichment/ek/
├── gapQueryBuilder.ts                # CREATE — гибрид LLM+rules, нормализация, intentNote, sourceAffinity
├── retrievalOrchestrator.ts          # CREATE — gap-циклы, relevance-гейт (CRAG), retry, статусы gap
│   # (отклонено: relevanceGate.ts — гейт внутри retrievalOrchestrator, единый gap-цикл)
├── adapters/
│   ├── webSearchAdapter.ts           # CREATE — обёртка web search ОС [AU-Q7]
│   ├── documentsAdapter.ts           # CREATE — обход экспортированных документов/исследований [AU-Q8]
│   └── wikiBrainAdapter.ts           # CREATE — слот E4+ [AU-Q5] (создаётся в E4, если аудит подтвердил)
├── sanitize.ts                       # CREATE — видимый текст, лимит 20k, маркеры EXTERNAL_DATA
├── enrichmentService.ts              # CREATE — экстракция находок + категоризация (§11–12 SRC)
├── sourceRegistry.ts                 # CREATE — реестр источников, классы доменов, fetch-статистика
├── trustEvaluator.ts                 # CREATE — уровни strong…unverified, правила §13 SRC
├── syndication.ts                    # CREATE — origin-кластеры (cos ≥ 0.9), независимость подтверждений
├── contradictionService.ts           # CREATE — 3 уровня детекции, досье, K-E7
├── refreshService.ts                 # CREATE — refresh просроченных Current Data (явный)
└── reanalyze.ts                      # CREATE — повторный анализ без fetch/search (K-E6)

src/features/knowledge-enrichment/store/
├── kgdEkStore.ts                     # CREATE — Dexie-обёртка, схема 16 таблиц [v1.1], миграции (вкл. v1→v2 §3.5a DATA_MODEL)
├── canonicalId.ts                    # CREATE — детерминированные ID + gapFingerprint [v1.1] (DATA_MODEL §6)
└── kgdEkRepo.ts                      # CREATE — репозиторий: типизированные CRUD/queries (+getDiscoveryChain/getCycleHistory [v1.1])

src/features/knowledge-enrichment/events/
└── kgdEkEvents.ts                    # CREATE — Zod-схемы всех kgd:*/ek:* событий (вкл. discovery/cycle/unanswered [v1.1])

src/features/knowledge-enrichment/metrics/
└── metricsCalculator.ts              # CREATE — 12 метрик §15 SRC + 5 discovery-метрик [v1.1 §12a ARCHITECTURE]

src/features/knowledge-enrichment/export/
├── kgdEkExporter.ts                  # CREATE — raw+result (14 секций + [v1.1] подразделы 2a/12a: 3 измерения, Cycle History, Unknowns)
└── renderMarkdownFallback.ts         # CREATE — только если E0 отклонил MarkdownExporter [AU-Q13]

src/features/knowledge-enrichment/ui/
├── KnowledgeEnrichmentPanel.tsx      # CREATE — корневая панель (регистрация в реестре панелей ОС)
├── KgdDashboard.tsx                  # CREATE — экран 1: выбор корпуса, запуск KGD, история анализов/циклов [v1.1]
├── CoverageDiscoveryScreen.tsx       # CREATE [v1.1 — замена CoverageMapScreen] — экран 2: 3 таба (Coverage Map / Discovery / Unknowns & Dynamics)
│   # (отклонено в v1.1: отдельная UnknownsPanel.tsx — третий таб CoverageDiscoveryScreen; отдельная discoveryUi.tsx — паттерны ОС)
├── GapExplorer.tsx                   # CREATE — экран 3: таблица пробелов (18 подтипов [v1.1]), фильтры, утверждение раунда
├── GapDetails.tsx                    # CREATE — экран 4: досье пробела (вкл. ST-6 origin-ссылки [v1.1]), симптом, цепочка
├── ResearchMonitor.tsx               # CREATE — экран 5: лента gap-циклов (+discovery-события), гейт-диалог цикла [v1.1], бюджет
├── FindingsExplorer.tsx              # CREATE — экран 6: 5 категорий + Unresolved, цепочка provenance
│   # (отклонено: correlationPanel.tsx — связи показываются внутри GapDetails/FindingsExplorer)
├── ContradictionViewer.tsx           # CREATE — экран 7: досье споров
├── MetricsDashboard.tsx              # CREATE — экран 8: 12+5 метрик [v1.1], кривая закрытия
├── useKgdEkState.ts                  # CREATE — Zustand-стор модуля (UI-состояние, не данные)
├── useGapChain.ts                    # CREATE — hook полной цепочки gap→query→material→finding (K-E4)
├── ProvenanceChain.tsx               # CREATE — переиспользуемый компонент цепочки provenance (+direction-звено [v1.1])
└── states.tsx                        # CREATE — Loading/Empty/Error-компоненты по паттерну ОС [AU-Q11a]

__tests__/ (расположение — по конвенции ОС [AU-Q14a]; фиксируется E0)
├── fixtures/
│   ├── corpora.ts                    # CREATE — синтетические корпуса (полный/частичный/пустой coverage)
│   ├── trapCorpora.ts                # CREATE [v1.1] — корпуса-ловушки (высокое покрытие + отсутствующие направления; CC §9.2)
│   ├── referenceTrees.ts             # CREATE [v1.1] — эталонные деревья направлений и контрольные вопросы
│   ├── pages.ts                      # CREATE — HTML-фикстуры, включая инъекционные (T-K9) + обзорные survey-страницы [v1.1]
│   ├── llmScripts.ts                 # CREATE — скриптованные последовательности мок-LLM (+discovery/adversarial-сценарии [v1.1])
│   └── referenceMetrics.ts           # CREATE — эталонные значения 12+5 метрик для U-K12
├── kgd.unit.test.ts                  # CREATE — U-K1…U-K6
├── crossCheck.unit.test.ts           # CREATE — U-K4 (анти-фантомы, включая adversarial-кандидаты [v1.1])
├── discovery.unit.test.ts            # CREATE [v1.1] — U-K13…U-K16 (five sources, discovery honesty, фингерпринты)
├── ek.unit.test.ts                   # CREATE — U-K7…U-K12 (query builder, sanitize, категоризация, trust, syndication, противоречия, метрики)
├── storage.test.ts                   # CREATE — S-K1…S-K9 (схема, индексы, миграции incl. v1→v2 [v1.1], идемпотентность, каскадное удаление)
├── events.test.ts                    # CREATE — E-K1…E-K4 (последовательности incl. циклическая [v1.1], payload-схемы, изоляция)
├── integration.test.ts               # CREATE — T-K1…T-K13
├── discovery.integration.test.ts     # CREATE [v1.1] — T-K14…T-K18 (ST-6-конвейер, цикл, честность, повторы, unknowns)
├── ui.test.tsx                       # CREATE — UI-K1…UI-K11 [v1.1: +запрещённые формулировки]
└── regression.test.ts                # CREATE — R-K1…R-K3 (K-E1…K-E9 + K-C1…K-C4 [v1.1] после изменений ОС)

scripts/kgd_pilot/                   # CREATE (E1) — пилотный прототип, вне src/ (исследовательский код)
├── README.md                         # CREATE — протокол пилота §22 SRC + [v1.1] CC §9
├── corpus_builder.py                 # CREATE — сборка 8+2 [v1.1] доменных корпусов
├── kgd_pipeline.py                   # CREATE — минимальный KGD: expected topics + dependency [v1.1] + adversarial [v1.1] + cross-check + one-shot конкурент
├── ek_pipeline.py                    # CREATE — минимальный EK: query+search+extract+categorize
├── discovery_pipeline.py             # CREATE [v1.1] — External Discovery прототип (обзорные запросы → направления)
├── trap_corpora.py                   # CREATE [v1.1] — корпуса-ловушки для confusion-эксперимента
├── reference_trees.py                # CREATE [v1.1] — эталонные деревья/вопросы домена 10
├── labeling_template.csv             # CREATE — шаблон ручной разметки (real/phantom/presentation-only + ST-6-направления [v1.1])
├── stats.py                          # CREATE — Wilson CI, paired-сравнения C1/C2/C3, recall/precision против эталонов [v1.1], ablation [v1.1]
└── results/                          # CREATE — результаты (H0–H7 отчёты)

docs/knowledge-enrichment/           # CREATE — документация в репозитории ОС
├── README.md                         # CREATE — этот комплект (адаптированная копия, 12 документов [v1.1])
└── E0_AUDIT_REPORT.md                # CREATE — заполняется на фазе E0
```

Пометки «(отклонено: …)» показывают отклонённые файлы и причину — защита от формального разрастания структуры. [v1.1]-маркировка отличает новые файлы доработки от v1.0.

## 2. Новые файлы (таблица CREATE — полный реестр)

| Путь | Статус | Назначение | Экспортируемые сущности | Зависимости |
|---|---|---|---|---|
| index.ts | CREATE | DI-регистрация lazy-фабрик всех сервисов; экспорт панели | `registerKnowledgeEnrichment(di)` , `KnowledgeEnrichmentPanel` | все сервисы, DI ОС [AU-Q10] |
| types/kgd.ts | CREATE | канонические KGD-типы | `CorpusRef, Claim, Aspect, CoverageMapRecord, Gap, SymptomRef, KgdStage, KgdReport` | — |
| types/ek.ts | CREATE | канонические EK-типы | `GapQuery, SourceMaterial, SourceRecord, Finding, ContradictionRecord, EkRound, EnrichmentRoundConfig, MetricsRecord, RoundStatus` | enums |
| types/adapters.ts | CREATE | контракт адаптеров | `ExternalRetrieverAdapter, SearchHit, FetchedPage, FetchError` | types/ek |
| types/enums.ts | CREATE | енумы без логики | `GapType, GapSubtype, GapStatus, RoundStatus, FindingCategory, TrustLevel, SourceClass, MetricId, KgdErrorKind` | — |
| types/domain.ts | CREATE | общие доменные типы | `TokenUsage, SourceTrust, TermEntry, BudgetSnapshot, CostTable` | enums |
| constants/thresholds.ts | CREATE | пороги и лимиты (единственное место изменения) | `THRESHOLDS, LIMITS, DEFAULT_ROUND_CONFIG, COST_TABLE` | — |
| orchestrator/knowledgeEnrichmentOrchestrator.ts | CREATE | state machine, композиция, resume | `KnowledgeEnrichmentOrchestrator` | kgd/*, ek/*, store, events, DI |
| orchestrator/budgetTracker.ts | CREATE | учёт бюджета | `BudgetTracker` | types |
| kgd/corpusRegistry.ts | CREATE | снапшоты корпусов | `CorpusRegistry` | store, types |
| kgd/importCorpusJson.ts | CREATE | JSON-импорт (fallback) | `importCorpusJson(file): Promise<CorpusRef>` | corpusRegistry |
| kgd/claimsExtractor.ts | CREATE | FActScore-атомизация | `ClaimsExtractor` | LLMRegistry [AU-Q6], kgd_vector |
| kgd/coverageAnalyzer.ts | CREATE | карта покрытия (3 измерения [v1.1]) | `CoverageAnalyzer` | claimsExtractor, Embeddings [AU-Q6], checklists, researchQuestionsBank [v1.1], dependencyAnalyzer [v1.1], adversarialAnalyzer [v1.1] |
| kgd/gapDetector.ts | CREATE | детекция 18 подтипов [v1.1] | `GapDetector` | store |
| kgd/crossCheckVerifier.ts | CREATE | анти-фантомы (единый для всех источников [v1.1]) | `CrossCheckVerifier` | LLMRegistry |
| kgd/gapClassifier.ts | CREATE | классификация/приоритеты | `GapClassifier` | store, thresholds |
| kgd/checklists.ts | CREATE | библиотека чек-листов | `checklists: DomainChecklist[]`, `matchChecklist(question)` | — |
| kgd/researchQuestionsBank.ts | CREATE [v1.1] | банки исследовательских вопросов (источник A) | `researchQuestionsBanks: DomainQuestionBank[]`, `matchBank(question)` | — |
| kgd/externalDiscovery.ts | CREATE [v1.1] | External Discovery (источник C): обзорные запросы, таксономии, ST-6 | `ExternalDiscoveryService` | адаптеры EK, EnrichmentService-конвейер, Embeddings, CrossCheckVerifier |
| kgd/dependencyAnalyzer.ts | CREATE [v1.1] | Dependency Analysis (источник D): предпосылки/ограничения/отказы | `DependencyAnalyzer` | LLMRegistry, Embeddings |
| kgd/adversarialAnalyzer.ts | CREATE [v1.1] | Adversarial Analysis (источник E): challenge, judge ≠ analyst | `AdversarialAnalyzer` | LLMRegistry (judge), CrossCheckVerifier |
| kgd/discoveryConfidence.ts | CREATE [v1.1] | discoveryConfidence + knownUnknowns + domainStatus | `DiscoveryConfidenceEvaluator` | store, ek_discovery |
| kgd/unansweredQuestions.ts | CREATE [v1.1] | вопросы без ответов + конвертация (только пользователь) | `UnansweredQuestionService` | store, gapDetector-конвейер |
| orchestrator/kgdEkCycle.ts | CREATE [v1.1] | гейт цикла, RepetitionDetector, CycleDiffRecord | `CycleGate, RepetitionDetector, buildCycleDiff` | store, events |
| ek/gapQueryBuilder.ts | CREATE | гибридные запросы | `GapQueryBuilder` | LLMRegistry, thresholds |
| ek/retrievalOrchestrator.ts | CREATE | gap-циклы, гейт, retry | `RetrievalOrchestrator` | adapters, sanitize, enrichmentService |
| ek/adapters/webSearchAdapter.ts | CREATE | web search ОС | `WebSearchAdapter implements ExternalRetrieverAdapter` | web search ОС [AU-Q7] |
| ek/adapters/documentsAdapter.ts | CREATE | документы/исследования ОС | `DocumentsAdapter` | documents API ОС [AU-Q8] |
| ek/adapters/wikiBrainAdapter.ts | CREATE | Wiki Brain (E4) | `WikiBrainAdapter` | Wiki Brain API [AU-Q5] |
| ek/sanitize.ts | CREATE | безопасность fetch | `sanitizePage(raw): FetchedPage` | — |
| ek/enrichmentService.ts | CREATE | экстракция+категоризация | `EnrichmentService` | LLMRegistry, store |
| ek/sourceRegistry.ts | CREATE | реестр источников | `SourceRegistry` | store |
| ek/trustEvaluator.ts | CREATE | trust-уровни | `TrustEvaluator` | types |
| ek/syndication.ts | CREATE | origin-кластеры | `clusterOrigins(materials), independenceLevel(...)` | Embeddings |
| ek/contradictionService.ts | CREATE | споры | `ContradictionService` | LLMRegistry, store |
| ek/refreshService.ts | CREATE | refresh Current Data | `RefreshService` | retrievalOrchestrator (только явный вызов) |
| ek/reanalyze.ts | CREATE | анализ без fetch | `reanalyze(roundId, opts)` | store |
| store/kgdEkStore.ts | CREATE | схема 16 таблиц [v1.1]+миграции (вкл. v1→v2) | `KgdEkStore, KGD_EK_SCHEMA_VERSION, kgdEkTables` | Dexie ОС [AU-Q1] |
| store/canonicalId.ts | CREATE | детерминированные ID + gapFingerprint [v1.1] | `claimId(), gapId(), queryId(), gapFingerprint() …` | — |
| store/kgdEkRepo.ts | CREATE | типизированный репозиторий | `KgdEkRepo` (+`getDiscoveryChain, getCycleHistory` [v1.1]) | kgdEkStore |
| events/kgdEkEvents.ts | CREATE | Zod-схемы событий | все `*Event` схемы + `publishKgdEkEvent` обёртка | EventBus ОС [AU-Q9] |
| metrics/metricsCalculator.ts | CREATE | 12 метрик + 5 discovery-метрик [v1.1] | `MetricsCalculator` | store |
| export/kgdEkExporter.ts | CREATE | отчёты raw+result (14 секций + 2a/12a [v1.1]) | `KgdEkExporter` | MarkdownExporter [AU-Q13] |
| export/renderMarkdownFallback.ts | CREATE | рендер (только если E0 отклонил MDE) | `renderMarkdown(ast)` | — |
| ui/ — 13 файлов (11 .tsx: панель + 8 экранов (экран 2 = CoverageDiscoveryScreen [v1.1]) + ProvenanceChain + states; 2 .ts: useKgdEkState, useGapChain) | CREATE | 8 экранов (экран 2 — 3 таба [v1.1]) + панель + hooks + states | компоненты/hooks | Zustand, liveQuery, паттерны UI ОС [AU-Q11] |
| __tests__/* — 12 файлов (+3 фикстуры [v1.1]: trapCorpora, referenceTrees; discovery.unit, discovery.integration, ui.test) | CREATE | тесты (полный реестр — TESTING_SPEC) | — | Vitest [AU-Q14], fake-indexeddb |
| scripts/kgd_pilot/* — 10 позиций (+3 [v1.1]: discovery_pipeline, trap_corpora, reference_trees) | CREATE | пилот E1 v1.1 | — | — (вне ОС) |
| docs/knowledge-enrichment/* | CREATE | документация (12 документов комплекта [v1.1] + E0-отчёт) | — | — |

## 3. Изменяемые существующие файлы (MODIFY — гипотезы до E0)

| Путь | Статус | Назначение изменения | Что меняется |
|---|---|---|---|
| Файл Dexie-схемы ОС (где db.version(n)) [AU-Q1/Q2] | MODIFY | добавить 16 таблиц kgd_*/ek_* [v1.1: 12 + 4 discovery/cycle] | +1 версия схемы со stores(kgdEkTables) (KGD_EK_SCHEMA_VERSION=2 [v1.1], upgrade-функция — DATA_MODEL §3.5a); импорт kgdEkTables из модуля |
| Реестр/роутер панелей [AU-Q11] | MODIFY | зарегистрировать KnowledgeEnrichmentPanel | +1 запись по конвенции ОС |
| Реестр DI-инициализации (Kernel bootstrap) [AU-Q10] | MODIFY | подключить registerKnowledgeEnrichment() | +1 вызов lazy-регистрации |
| Типизированный реестр событий, если есть [AU-Q9] | MODIFY | добавить типы kgd:*/ek:* | объединение схем |
| package.json (scripts) | MODIFY | при необходимости: test-скрипты для нового модуля | только если конвенция требует отдельных скриптов |
| Существующие панели SS/RSS/SES (опционально, E5) | MODIFY | кнопка «Диагностировать корпус» из их UI | добавление кнопки → переход на KgdDashboard с prefill corpusId; только если аудит подтвердит точку входа |

**Правило MODIFY:** каждое изменение существующего файла минимально (добавление записи/версии/кнопки), без правки чужой логики. Все шесть MODIFY-точек перечислены исчерпывающе; новых MODIFY-точек без решения E0 создавать нельзя.

## 4. Точки регистрации (сводка)

| Точка | Файл | Действие |
|---|---|---|
| Схема Dexie | файл схемы БД ОС | `db.version(n+KGD_EK_SCHEMA_VERSION).stores(kgdEkTables)` |
| DI | Kernel bootstrap [AU-Q10] | `registerKnowledgeEnrichment(di)` — все фабрики lazy |
| Панель | реестр панелей [AU-Q11] | регистрация KnowledgeEnrichmentPanel |
| События | реестр типов событий [AU-Q9] | слияние kgdEkEvents |
| Тесты | конфиг Vitest [AU-Q14] | включение каталога тестов (обычно автоматическое) |

## 5. Точки интеграции с существующими панелями

- **KgdDashboard ← SS/RSS/SES-панели (E5, опционально):** кнопка «Диагностировать этот корпус» — единственная точка; prefill experimentIds → выбор прогонов. Обратных кнопок из KGD/EK в чужие панели нет (навигация — через общий реестр).
- **ContradictionViewer → Debates (E5, [AU-Q4]):** кнопка «Отправить в дебаты» — экспорт ContradictionRecord; требует контракта Debates из E0.
- Внутри модуля все 8 экранов — маршруты/вкладки внутри одной панели (UI_SPEC §1).

## 6. Файлы типов и контрактов (карта)

- `types/enums.ts` — все перечисления (истина в одной точке).
- `types/kgd.ts` + `types/ek.ts` — сущности DATA_MODEL §1 (1:1).
- `types/adapters.ts` — внешний контракт адаптеров (EVENTS_AND_CONTRACTS §7).
- `events/kgdEkEvents.ts` — контракты событий (EVENTS_AND_CONTRACTS §2–3).
- `constants/thresholds.ts` — все пороги/лимиты (калибровка E1 меняет только этот файл).

## 7. Файлы тестов

Полная матрица «тест → файл → фаза» — `KGD_EK_TESTING_SPEC.md`. Здесь — размещение: `__tests__/` рядом с модулем (или по конвенции ОС; фиксируется E0), фикстуры изолированы в `__tests__/fixtures/` для переиспользования между unit/integration.

## 8. Файлы документации

- `docs/knowledge-enrichment/README.md` — адаптация этого комплекта для репозитория ОС.
- `docs/knowledge-enrichment/E0_AUDIT_REPORT.md` — результат аудита (REPOSITORY_INTEGRATION §2.2).
- Обновления настоящего комплекта при изменении решений — через версию комплекта (1.x) с changelog.

## 9. Соответствие принципам (самопроверка структуры)

- Нет дублирующих реестров/шин/экспортеров — всё через DI/EventBus/MDE ОС (или явный fallback с tech-debt).
- Нет абстракций без нужды: 4 слоя — types/constants (чистые), kgd (диагностика), ek (восполнение), orchestrator (композиция) + store/events/metrics/export/ui (инфраструктура). Сервисов 15 — все из ARCHITECTURE §7.
- KGD и EK не импортируют друг друга (правило импортов EVENTS_AND_CONTRACTS §5).
- Структура соответствует Kernel → Services → Panels: сервисы регистрируются в DI, панель — в реестре панелей.
