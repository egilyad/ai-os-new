# KGD_EK_EVENTS_AND_CONTRACTS.md — Event and Integration Contracts

**Проект:** SuperAgents OS · **Компоненты:** KGD + EK
**Версия комплекта:** 1.1 · **Дата:** 2026-12-17 · **Родитель:** [SRC] v1.0 (§16.2, §20)
**Согласовано с:** `KGD_EK_ARCHITECTURE.md` (§4, §4a, §7), `KGD_EK_DATA_MODEL.md`, `KGD_EK_FILE_TREE.md`
**[v1.1]** Новые события: discovery/adversarial/cycle/unanswered (§2a); payload `cycleNumber` добавлен в события анализа; матрица «автоматически vs подтверждение» дополнена гейтом цикла (§4a). Концепция — `KGD_EK_COVERAGE_AND_COMPLETENESS.md`.

---

## 0. Статусная модель

**Важно: имена существующих событий ОС не подтверждены аудитом.** Соседние спецификации фиксируют только паттерн: `stochastic_search:run_completed`, `:stage_completed`, `:research_status_changed`, `:budget_warning` [SS-Spec §6.5]. Поэтому все события KGD+EK ниже — **новые** [ПРЕДЛОЖЕНИЕ], публикуемые на существующем EventBus [AU-Q9]. Перед реализацией фаза E0 сверяет: (а) реальный API EventBus (publish/subscribe/once/off, типизация payload); (б) конвенцию именования (наличие префикса компонента); (в) наличие wildcard-подписок. Если конвенция иная — имена ниже адаптируются, семантика сохраняется.

## 1. Конвенции

1. **Пространство имён:** `kgd:` (диагностика) и `ek:` (восполнение). Имя = `'<ns>:<сущность>_<действие>'`, snake_case.
2. **Payload-контракт:** каждое событие — Zod-схема в `events/kgdEkEvents.ts` (см. FILE_TREE). Событие без схемы — запрещено.
3. **Publisher единственный** (ownership из ARCHITECTURE §7); подписчиков много. Событие публикуется **после** персиста изменения (post-commit), никогда — до.
4. **Fire-and-forget:** publisher не ждёт подписчиков; ошибки подписчиков не влияют на publisher (изоляция через EventBus-обёртку [AU-Q9]).
5. **Один payload — одна версия:** изменение полей payload = новое имя события с суффиксом `_v2` + запись в changelog раздела.

## 2. Реестр событий KGD (publisher — по ownership-таблице ARCHITECTURE §7: оркестратор для analysis_*, CorpusRegistry для corpus_registered, CoverageAnalyzer/GapDetector/CrossCheckVerifier для своих)

| Событие | Payload (TS) | Когда | Subscriber'ы |
|---|---|---|---|
| `kgd:corpus_registered` | `{ corpusId, snapshotHash, runCount, sourceComponents }` | CorpusRegistry зарегистрировал снапшот | UI (список корпусов), будущие панели |
| `kgd:analysis_started` | `{ corpusId, analysisVersion, cycleNumber, stages, sourcesRun }` | runKgd() начал работу (цикл 0 или N+1) | UI (прогресс) |
| `kgd:stage_completed` | `{ corpusId, analysisVersion, cycleNumber, stage: KgdStage, counts? }` | шаг конвейера завершён | UI (прогресс) |
| `kgd:coverage_built` | `{ corpusId, analysisVersion, cycleNumber, aspectCount, aspectSources: { expected, checklist, researchQuestions, corpusDerived, external, adversarial }, domainStatus }` | CoverageMap сохранена | UI (карта) |
| `kgd:gap_detected` | `{ corpusId, gapId, type, subtype, evidenceSources }` | GapDetector сохранил кандидата (detected) | UI (счётчики детекции) |
| `kgd:gap_verified` | `{ corpusId, gapId, verdict: 'confirmed'\|'refuted' }` | CrossCheckVerifier вынес вердикт | UI, GapClassifier (внутренний вызов, не событие) |
| `kgd:analysis_completed` | `{ corpusId, analysisVersion, cycleNumber, gapsTotal, byStatus, unansweredCount, discoveryConfidence, reportRef }` | конвейер KGD завершён (цикл) | UI (Gap Explorer), возможные подписчики ОС |
| `kgd:analysis_failed` | `{ corpusId, analysisVersion, cycleNumber, stage, error: { kind: KgdErrorKind, message } }` | фатальная ошибка конвейера | UI (error state) |
| `kgd:corpus_deleted` | `{ corpusId }` | каскадное удаление корпуса | UI |

### 2a. [v1.1] События discovery / adversarial / cycle / unanswered (publisher — по ARCHITECTURE §7)

| Событие | Payload (TS) | Когда | Subscriber'ы |
|---|---|---|---|
| `kgd:discovery_started` | `{ corpusId, cycleNumber, runId, queryCount }` | ExternalDiscoveryService начал обзорный прогон | UI (экран 2, таб Discovery) |
| `kgd:discovery_completed` | `{ corpusId, cycleNumber, runId, directionsExtracted, isNewCount, st6Confirmed, rejectedAsPhantoms }` | прогон завершён (включая adversarial-статистику) | UI, DiscoveryConfidenceEvaluator (внутренний вызов) |
| `kgd:adversarial_completed` | `{ corpusId, cycleNumber, proposed: { directions, assumptions, questions }, survived, rejected }` | adversarial-проход + cross-check завершены | UI (экран 2) |
| `kgd:discovery_confidence_changed` | `{ corpusId, cycleNumber, from, to, reason }` | DiscoveryConfidenceEvaluator изменил уровень (с обоснованием — K-E9) | UI (бейдж уверенности) |
| `kgd:cycle_gate_reached` | `{ corpusId, cycleNumber, diff: { newAspects, newGaps, closedGaps, repeated }, recommendation: 'continue'\|'stop', reasons: string[] }` | цикл завершён, гейт цикла достигнут (§8.2 CC) | UI (диалог «продолжать?»); решение — только пользователь |
| `kgd:cycle_stopped` | `{ corpusId, cycleNumber, stopReason: 'saturation'\|'diminishing_returns'\|'budget'\|'max_cycles'\|'repetition'\|'user_stop' }` | цикл остановлен (stopReason из enum — K-C3: без формулировок полноты) | UI, MetricsCalculator |
| `kgd:unanswered_created` | `{ corpusId, questionId, origin }` | новый вопрос без ответа (adversarial/банк/пользователь) | UI (экран 2, таб Unknowns) |
| `kgd:unanswered_status_changed` | `{ corpusId, questionId, status: 'converted_to_gap'\|'dismissed', gapId? }` | конвертация (действие пользователя) или dismiss | UI |

### 2.1. Примеры payload (канонические Zod-схемы)

```typescript
// events/kgdEkEvents.ts (фрагмент; полные схемы — там же)
export const GapVerifiedEvent = z.object({
  corpusId: z.string(),
  gapId: z.string(),
  verdict: z.enum(['confirmed', 'refuted']),
  at: z.string(),                      // ISO-8601
});
export type GapVerifiedEvent = z.infer<typeof GapVerifiedEvent>;

export const AnalysisCompletedEvent = z.object({
  corpusId: z.string(),
  analysisVersion: z.string(),
  gapsTotal: z.number().int(),
  byStatus: z.record(z.string(), z.number().int()),
  reportRef: z.string(),               // идентификатор отчёта для UI-перехода
  at: z.string(),
});
```

## 3. Реестр событий EK

| Событие | Payload (TS) | Когда | Subscriber'ы |
|---|---|—|---|
| `ek:round_configured` | `{ roundId, corpusId, gapIds, budget }` | пользователь утвердил состав | UI (Research Monitor) |
| `ek:round_started` | `{ roundId, corpusId, gapCount, estimatedUsd }` | runEk() стартовал | UI, BudgetTracker (внутренний) |
| `ek:query_executed` | `{ roundId, gapId, queryId, adapterId, hitsCount }` | search завершён | UI (лента) |
| `ek:material_fetched` | `{ roundId, gapId, materialId, domain, ok, bytes? }` | fetch+sanitize завершён | UI (лента) |
| `ek:gap_researching` | `{ roundId, gapId }` | gap-цикл начат | UI |
| `ek:finding_created` | `{ roundId, gapId, findingId, category, trustLevel }` | Finding сохранён | UI (Findings Explorer) |
| `ek:contradiction_open` | `{ corpusId, contradictionId, scope }` | ContradictionService открыл спор | UI (Contradiction Viewer), Debates-экспортёру (E5) |
| `ek:contradiction_updated` | `{ corpusId, contradictionId, status }` | статус спора изменён (в т.ч. manual) | UI |
| `ek:gap_closed` | `{ roundId, gapId, status: 'closed'\|'closed_not_found'\|'not_closable' }` | финальный статус gap | UI (счётчики), MetricsCalculator (триггер пересчёта) |
| `ek:budget_warning` | `{ roundId, spentUsd, budgetUsd, percent }` | 50/80/100% бюджета | UI (бейдж) |
| `ek:round_finished` | `{ roundId, corpusId, status: 'ek_done'\|'ek_partial'\|'ek_failed'\|'round_cancelled', result, stopReason? }` | раунд завершён | UI (финальный экран), MetricsCalculator |
| `ek:refresh_started` / `ek:refresh_completed` | `{ roundId?, findingIds, scope }` | RefreshService (явный запрос) | UI |

### 3.1. Подписки KGD+EK на существующие события ОС (все — [AU-Q9a])

| Существующее событие (имя — гипотеза до E0) | Зачем подписываемся | Действие |
|---|---|---|
| `stochastic_search:research_status_changed`-подобное | авто-предложение «корпус готов — можно диагностировать» после завершения SS-исследования | UI: ненавязчивое предложение (не автозапуск) |
| события удаления экспериментов (если есть) | пометка `sourceExperimentsDeleted` в kgd_corpus | CorpusRegistry.update flag |
| события Wiki Brain (если есть, E4+) | кандидат на адаптер внутреннего источника | вне v1 |

**Правило:** KGD+EK подписывается только на события с существующими контрактами; не найдено контракта — не подписываемся (опрос liveQuery вместо). Автоматических действий по чужим событиям, кроме пометки флага и UI-подсказки, нет.

## 4. Подтверждения и автоматика (matrix)

| Действие | Автоматически? | Обоснование |
|---|---|---|
| registerCorpus | по действию пользователя (кнопка) | снапшот = обязательство хранения |
| runKgd | по действию | стоит LLM-бюджет (~$0.03) |
| Cross-check каждого gap | **да** (внутри runKgd) | анти-фантомы — инженерное требование, не опция |
| Утверждение состава раунда EK | **только пользователь** | контрольно-пропускной пункт бюджета (ARCHITECTURE §4) |
| runEk (gap-циклы) | да, после утверждения | пользователь уже дал мандат раундом |
| fetch страниц, поиск | да, в пределах лимитов | мандат раунда |
| Переформулировка запроса (CRAG) | да, 1 раз | лимит maxQueriesPerGap |
| Категоризация находок | да | детерминированные правила + LLM-вердикты |
| Авто-разрешение противоречия | **нет** (кроме resolved_by_date тривиального) | K-E7 |
| manualVerdict | только пользователь | отделено от resolution |
| Refresh Current Data | только пользователь | повторный fetch запрещён (K-E6) |
| **[v1.1] External Discovery (discovery-запросы)** | да, **внутри утверждённого цикла** (deep-режим включён пользователем в конфиге раунда) | мандат цикла; maxDiscoveryQueries-лимит |
| **[v1.1] Adversarial-проход** | да, в режимах standard/deep | дешёвый противовес; 100% кандидатов через cross-check |
| **[v1.1] Конвертация UnansweredQuestion в gap** | **только пользователь** | вопрос ≠ пробел; решение о поиске — за человеком |
| **[v1.1] Переход к следующему циклу (гейт)** | **только пользователь** (kgd:cycle_gate_reached → UI-диалог) | точка бюджета цикла (аналог утверждения раунда) |
| **[v1.1] Остановка цикла по правилам** | да (saturation/diminishing_returns/budget/max_cycles/repetition) — с kgd:cycle_stopped и диагностикой | защита от бесконечного цикла (CC §8.3); пользователь может остановить всегда, но не может продолжить сверх maxCycles=5 |
| Повторный KGD | только пользователь (внутри цикла — через гейт цикла) | анти-gap-спираль → управляемый цикл (CC §8) |
| Экспорт в Debates | только пользователь | [AU-Q4] |
| Перевод finding в superseded | да, при reanalyze с новой версией экстрактора | история сохраняется |
| Удаление корпуса | только пользователь, каскад | DATA_MODEL §5 |

## 5. Избежание циклических зависимостей

Правило импортов ( enforced eslint-boundary [AU-Q12: наличие линтера — E0]):

```text
types/ (чистые типы, ноль импортов) ← все
events/ (Zod-схемы, импортирует types) ← все
kgd/ и ek/ НЕ импортируют друг друга ни напрямую, ни через re-export
orchestrator/ импортирует kgd/ и ek/ (единственная точка композиции)
store/ импортирует types (схема Dexie)
ui/ импортирует store (liveQuery), events (подписки), types; НЕ импортирует сервисы напрямую (только через DI)
```

- Событие `ek:gap_closed` подписчика MetricsCalculator — **внутренний вызов** оркестратора (не через EventBus, чтобы не гонять пересчёт метрик через шину): EventBus для UI и внешних компонентов, внутренние пересчёты — прямые вызовы. Если E0 покажет, что в ОС принят паттерн «всё через шину» — MetricsCalculator подписывается, но публикует только `ek:metrics_updated` (без обратных рёбер).
- KGD-сервисы не знают об EK: GapClassifier пишет `queued`-статусы, раунд читает их как вход (связь через данные, не через код).

## 6. DI-контракты (токены)

```typescript
// di/tokens.ts
export const KgdEkStoreToken = /* DI-токен [AU-Q10: способ объявления токенов ОС] */;
export const CorpusRegistryToken, CoverageAnalyzerToken, GapDetectorToken,
  CrossCheckVerifierToken, GapClassifierToken, GapQueryBuilderToken,
  RetrievalOrchestratorToken, EnrichmentServiceToken, SourceRegistryToken,
  TrustEvaluatorToken, ContradictionServiceToken, RefreshServiceToken,
  MetricsCalculatorToken, KgdEkExporterToken, KnowledgeEnrichmentOrchestratorToken = …;
// [v1.1] новые токены
export const ExternalDiscoveryServiceToken, AdversarialAnalyzerToken,
  DependencyAnalyzerToken, DiscoveryConfidenceEvaluatorToken,
  UnansweredQuestionServiceToken = …;
export const ExternalRetrieverAdapterToken = /* мульти-токен: Map<adapterId, adapter> */;
```

Регистрация — lazy `registerFactory` [AU-Q10] в единственной точке входа модуля (`index.ts`, см. FILE_TREE §4). Сервисы регистрируются фабриками (не инстансами) — тяжёлые зависимости (LLM, Embeddings) резолвятся при первом использовании. Adapter-мапа собирается из зарегистрированных реализаций `ExternalRetrieverAdapter`.

## 7. Контракты адаптеров источников (интерфейс + SLA)

```typescript
// types/adapters.ts — единый интерфейс (ARCHITECTURE §2)
export interface ExternalRetrieverAdapter {
  readonly id: 'web_search' | 'wiki_brain' | 'documents' | 'graph' | 'agent';
  readonly sourceClass: SourceClass | 'multi';
  /** Поиск: возвращает хиты с URL и сниппетами. Таймаут — на стороне адаптера. */
  search(query: GapQuery, topK: number): Promise<SearchHit[]>;
  /** Fetch+sanitize: только видимый текст, ≤ 20k ток., маркеры данных не здесь (в EnrichmentService). */
  fetch(hit: SearchHit): Promise<FetchedPage>;
  /** Проверка доступности (для пропуска пустых адаптеров, [SRC §26.6]). */
  isAvailable?(): Promise<boolean>;
}
export interface SearchHit { url: string; title: string; snippet?: string; domain: string; rank: number; }
export interface FetchedPage { url: string; text: string; publishedAt?: string | 'unknown'; bytes: number; }
```

SLA адаптеров: search ≤ 10 c; fetch ≤ 15 c (timeoutPerPageMs); ошибки — типизированный результат (`FetchError`), не throw наружу конвейера. WebSearchAdapter оборачивает существующий web search механизм ОС [AU-Q7] — контракт сверяется на E0; DocumentsAdapter — обход экспортированных документов/исследований ОС [AU-Q8]; WikiBrainAdapter — E4+ [AU-Q5]. GraphKnowledge/Agent — слоты v2.

## 8. Контракт MarkdownExporter

`KgdEkExporter` строит дерево секций (14 секций отчёта, [SRC §19.2]) как AST/структуру и передаёт существующему MarkdownExporter [AU-Q13] для рендера; если его контракт несовместим (E0), fallback — собственный минимальный рендер `renderMarkdown(ast)` в `export/renderMarkdownFallback.ts` (создаётся только по решению E0; дублирование фиксируется как tech-debt). Raw-экспорт — JSON-dump всех таблиц раунда + manifest (паттерн SS).

## 9. Событийная последовательность happy path (T-K1; [v1.1] расширение — T-K15 для цикла)

```text
kgd:corpus_registered → kgd:analysis_started(cycle=0)
→ kgd:stage_completed(extraction) → kgd:stage_completed(expected_topics)
→ [v1.1, deep] kgd:discovery_started → kgd:discovery_completed
→ [v1.1] kgd:stage_completed(external_discovery) → kgd:stage_completed(dependency_analysis)
→ kgd:adversarial_completed → kgd:stage_completed(adversarial_pass)
→ kgd:stage_completed(coverage_scoring) → kgd:discovery_confidence_changed?
→ kgd:stage_completed(discovery_confidence)
→ kgd:gap_detected ×N (включая ST-6/EP-5) → kgd:gap_verified ×N → kgd:stage_completed(cross_check)
→ kgd:stage_completed(classification) → kgd:coverage_built → kgd:analysis_completed
→ [v1.1] kgd:unanswered_created ×q?
→ [пользователь утверждает раунд] ek:round_configured → ek:round_started
→ на каждый gap: ek:gap_researching → ek:query_executed → ek:material_fetched ×k
   → ek:finding_created ×m → (ek:contradiction_open)? → ek:gap_closed
→ ek:budget_warning? → ek:round_finished → [MetricsCalculator: ek_metrics]
→ [v1.1, если cycle.enabled] kgd:cycle_gate_reached → [пользователь: продолжить]
→ kgd:analysis_started(cycle=1) → … → kgd:cycle_stopped | повтор до стоп-условия → экспорт
```

Порядок обязателен для теста T-K1 (assertion последовательности с мок-EventBus); циклическая часть — T-K15 (два цикла, включая diff-события и stop-причину).
