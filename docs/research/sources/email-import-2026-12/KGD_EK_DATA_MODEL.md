# KGD_EK_DATA_MODEL.md — Data Model and Storage Specification

**Проект:** SuperAgents OS · **Компоненты:** KGD + EK
**Версия комплекта:** 1.1 · **Дата:** 2026-12-17 · **Родитель:** [SRC] v1.0 (§17, §18)
**Согласовано с:** `KGD_EK_ARCHITECTURE.md` (§5 цепочка, §7 ownership), `KGD_EK_IMPLEMENTATION_SPEC.md` (TS-типы), `KGD_EK_FILE_TREE.md` (`types/`)
**[v1.1]** Изменения концепции Coverage vs Completeness — `KGD_EK_COVERAGE_AND_COMPLETENESS.md` §10; здесь — модель данных: новые поля (Aspect.origin, пер-аспектные метрики, Gap.evidenceSources, cycleNumber), 4 новые таблицы (kgd_aspect_lineage, ek_discovery, kgd_unanswered, kgd_cycle_diff), схема v2 с миграцией без потери данных. Все изменения аддитивны; CorpusRef, GapQuery, Finding, SourceMaterial структурно не меняются.

---

## 0. Статусная модель

Все структурные сущности — **новые** [ПРЕДЛОЖЕНИЕ]. Существующие механизмы хранения ОС — [AU]: единый Dexie-инстанс [AU-Q1], места расширения схемы [AU-Q2]. Правило маркировки — ARCHITECTURE §0. Идентификаторы — детерминированные (`хэш(родитель, соль)` или ULID [AU-Q20: предпочтительный генератор ID ОС]); формат ID фиксируется в E0.

---

## 1. Канонические сущности (11 основных + 2 служебные)

### 1.1. CorpusRef (kgd_corpus) — снапшот корпуса

```typescript
export interface CorpusRef {
  corpusId: string;                      // ULID
  question: string;                      // исходный вопрос корпуса
  sourceExperimentIds: string[];         // SS/RSS/SES/Debates [AU-Q3]
  sourceComponents: string[];            // ['ss','rss','ses','debates'] — для статистики
  runs: ReadonlyArray<{                  // снапшот прогонов (K-E1: неизменяемость)
    runId: string;                       // ID из источника (для обратной ссылки)
    component: string;                   // 'ss' | 'rss' | 'ses' | 'debates'
    answer: string;                      // полный текст ответа (снапшот)
    role?: string;                       // для RSS-корпусов
    acceptedAt?: string;                 // ISO-8601
  }>;
  snapshotHash: string;                  // SHA-256 по канонизированному JSON(runs)
  runCount: number;                      // денормализация для быстрых счётчиков
  createdAt: string;                     // ISO-8601
  registeredBy: string;                  // 'ui' | 'import'
  sourceExperimentsDeleted?: boolean;    // пометка «источник-эксперимент удалён» (§8.3 ARCHITECTURE)
}
```

- **PK:** corpusId. **Индексы:** snapshotHash, createdAt.
- **Ограничения:** runs неизменяем после регистрации (только чтение; K-E1); повторная регистрация того же набора прогонов детектируется по snapshotHash → возвращает существующий corpusId (идемпотентность).
- **История:** не версионируется — корпус и есть снимок; «повторный анализ» создаёт новые kgd_coverage/kgd_gap с новой analysisVersion, корпус не трогается.

### 1.2. Claim (kgd_claim) — атомарное утверждение корпуса

```typescript
export interface Claim {
  claimId: string;                       // детерминированный: hash(corpusId, runId, charStart, charEnd)
  corpusId: string;
  runId: string;                         // снапшотный runId (из CorpusRef.runs)
  text: string;                          // атомарное утверждение
  charStart: number; charEnd: number;    // span в run.answer (гвард: answer.slice(start,end) === text)
  hasCitation: boolean;                  // маркер цитирования в исходном тексте рядом со span
  temporalMarkers?: string[];            // «последний», «текущий», «2024», «v3.2»… (для TP-детекции)
  supportType: 'cited' | 'self_evident' | 'unsupported';  // для EP-1
  embeddingRef?: string;                 // → kgd_vectors (см. §7)
}
```

- **PK:** claimId. **Индексы:** corpusId, [corpusId+hasCitation], [corpusId+runId].
- **Валидация при записи:** span-гвард обязателен; text.length > 0; text.length ≤ 500 (атомарность FActScore).
- **Правила обновления:** append-only (кластеризация/анализ не меняет claim); embeddingRef проставляется отдельным update (безопасно: не меняет семантику).
- **История:** claims не удаляются; при новой analysisVersion создаются новые claims только если изменился экстрактор (extractorVersion в kgd_coverage.meta).

### 1.3. Aspect (внутри kgd_coverage.records) — ось покрытия

```typescript
export interface Aspect {
  aspectId: string;                      // hash(corpusId, analysisVersion, label)
  label: string;                         // формулировка аспекта
  origin: AspectOrigin;                  // [v1.1] КАК ОБНАРУЖЕН — обязателен (K-E8)
  parentAspectId?: string;               // вложенность ≤ 2 уровней
  depth: 0 | 1;                          // 0 — корневой, 1 — подтема
  coverageScore: number;                 // 0..1 (измерение Corpus Coverage)
  evidenceStrength?: number;             // [v1.1] 0..1 — сила доказательной базы (CC §4)
  consistency?: number | 'no_data';      // [v1.1] 0..1 | 'no_data' (CC §4)
  freshness?: number;                    // [v1.1] 0..1 (CC §4)
  explorationDepth?: number;             // [v1.1] 0..1 (CC §4)
  supportingClaimIds: string[];
  supportingRunIds: string[];
  dependencies?: Array<{                 // [v1.1] Dependency Analysis
    onAspectId: string; kind: 'prerequisite' | 'related';
  }>;
}

export type GapDetectionSource =         // [v1.1] источник обнаружения (5 источников CC §3)
  | 'expected-topics' | 'checklist' | 'research_questions'
  | 'corpus-derived' | 'external' | 'adversarial' | 'dependency';

export interface AspectOrigin {          // [v1.1]
  source: 'expected-topics' | 'checklist' | 'research_questions'
        | 'corpus-derived' | 'external' | 'adversarial';   // источник появления аспекта в карте
  evidence: string;                      // ID чек-листа / версия промпта / discoveryRunRef / adversarialRunRef
  modelId?: string;                      // какая модель сгенерировала (judge ≠ аналитик)
  firstSeenCycle: number;                // cycleNumber появления (0 = исходный анализ)
  discoveryRunRef?: string;              // для source='external': ссылка на ek_discovery (K-E8)
}
```

- Хранится **внутри записи CoverageMap** (не отдельная таблица) — аспекта всегда читаются вместе с картой [ПРЕДЛОЖЕНИЕ: аспекты без карты не запрашиваются, отдельная таблица избыточна].
- **Ограничения:** depth ≤ 1; coverageScore ∈ [0,1]; aspectId уникален в карте; **[v1.1] origin обязателен (K-E8); для source='external' — discoveryRunRef обязателен; пер-аспектные метрики могут быть undefined только для аспектов без claims (тогда consistency='no_data')**.
- **[v1.1] Поле `source` v1.0 расщеплено на `origin.source`** (6 значений вместо 3); миграция — §3.5a.

### 1.4. CoverageMap (kgd_coverage) — карта покрытия

```typescript
export interface CoverageMapRecord {
  corpusId: string;
  analysisVersion: string;               // semver экстрактора+аналитика, напр. '1.0.0'
  cycleNumber: number;                   // [v1.1] 0 = исходный анализ, 1+ = итеративные циклы
  map: CoverageMap;                      // { question, aspects: Aspect[], termIndex: TermEntry[] }
  claimsSnapshotRef: string;             // хэш множества claimIds (для детекта дрейфа)
  workingSetRef: {                       // [v1.1] рабочее множество анализа цикла (K-E1: корпус не мутирует)
    corpusRunIds: string[];              // всегда все runs корпуса
    includedRoundIds: string[];          // раунды EK, чьи excerpts вошли в анализ (циклы ≥ 1)
  };
  domainStatus: {                        // [v1.1] статусная пара (CC §6.2) — два измерения, не одно
    coverageLevel: 'insufficient' | 'partial' | 'well_covered';
    discoveryLevel: 'unexplored' | 'scanning' | 'saturated';
  };
  discoveryConfidence: {                 // [v1.1] (CC §5) — качественное, с обоснованием
    level: 'low' | 'medium' | 'high';
    evidenceFor: string[];               // свидетельства за (ID discovery/adversarial runs)
    evidenceAgainst: string[];           // свидетельства против (новые направления последнего цикла)
  };
  knownUnknowns: KnownUnknown[];         // [v1.1] явные границы (CC §5): незапущенные источники и т.д.
  stageStatus: Record<KgdStage, 'pending'|'running'|'done'|'failed'|'skipped'>; // crash-resume
  meta: {
    extractorVersion: string;
    detectorVersion: string;
    modelIds: { analysis: string; crossCheck: string; judge?: string };   // [v1.1] judge для adversarial
    promptVersions: Record<string, string>;
    builtAt: string;
    thresholds: { thetaCov: number; thetaSame: number; thetaVerify: number; thetaNew: number }; // [v1.1] +thetaNew
  };
  createdAt: string;
}
export type KgdStage = 'extraction' | 'expected_topics' | 'external_discovery' | 'dependency_analysis'
  | 'adversarial_pass' | 'coverage_scoring' | 'discovery_confidence' | 'detection' | 'cross_check' | 'classification';
// [v1.1] +4 стадии (external_discovery/dependency_analysis/adversarial_pass/discovery_confidence);
// стадии, не активные в режиме анализа, получают 'skipped' — resume-семантика сохраняется.

export interface KnownUnknown {          // [v1.1]
  kind: 'source_not_run' | 'domain_not_covered' | 'no_survey_found' | 'open_unanswered' | 'other';
  description: string;                   // «External Discovery не выполнялся — бюджета не было»
  remediation?: string;                  // что запустить, чтобы снять ограничение
}
```

- **PK:** [corpusId+analysisVersion] (составной). **Индексы:** corpusId.
- **История:** все версии карт хранятся (сравнение/откат — правило SS [SS-Spec §6.3]); новая analysisVersion не затирает старую.

### 1.5. Gap (kgd_gap) — пробел

```typescript
export interface Gap {
  gapId: string;                         // hash(corpusId, subtype, symptomRef)
  corpusId: string;
  analysisVersion: string;               // какая карта его нашла
  cycleNumber: number;                   // [v1.1] цикл первого обнаружения (0 = исходный)
  type: GapType;                         // 'structural'|'epistemic'|'temporal'|'confidence'|'meta'
  subtype: GapSubtype;                   // 'ST-1'…'MG-4' (16 значений v1.0) + [v1.1] 'ST-6'|'EP-5' (18)
  statement: string;                     // каноническая формулировка
  statementSource: 'detector' | 'cross_check' | 'classifier' | 'manual';
  symptomRef: SymptomRef;                // К-E2: обязательный
  evidenceSources: GapDetectionSource[]; // [v1.1] какие источники обнаружения его нашли (может быть несколько)
  firstSeenCycle: number;                // [v1.1] = cycleNumber (K-C2 RepetitionDetector)
  repeatedInCycles: number[];            // [v1.1] циклы, где фингерпринт повторился без закрытия
  relatedClaimIds: string[]; relatedAspectIds: string[];
  crossCheck: {
    checked: boolean;
    verdict: 'confirmed' | 'refuted' | 'not_applicable';  // refuted → false_positive
    citation?: string;                   // цитата корпуса, если покрытие найдено
    modelId: string; promptVersion: string;
  };
  detectionConfidence: 'high' | 'medium' | 'low';
  presentationOnly: boolean;             // Meta-правило
  priority: number;                      // 0..1 (impact × confidence × closability / cost)
  closability: number;                   // 0..1
  status: GapStatus;                     // жизненный цикл §5.3 ARCHITECTURE
  costEstimateUsd: number;               // предсказание (таблица [SRC §8.3] + [v1.1] ST-6/EP-5)
  ekStats?: {                            // денормализация из ek_finding (обновляется orchestrator'ом)
    roundsTried: number; queriesIssued: number;
    findingsCount: number; closedAt?: string; closedByFindingId?: string;
  };
  deferredReason?: string;
  createdAt: string; updatedAt: string;
}
```

- **PK:** gapId. **Индексы:** corpusId, [corpusId+type], [corpusId+status], [corpusId+analysisVersion], **[v1.1] [corpusId+cycleNumber], [corpusId+subtype]**, priority.
- **Ограничения:** status-переходы только по матрице (ARCHITECTURE §5.3); crossCheck.checked=true обязателен для status ≠ detected/false_positive; statement ≤ 200 символов; **[v1.1] evidenceSources непуст; для subtype='ST-6' в symptomRef.kind='external_direction' обязателен discoveryRunRef или adversarialRunRef (K-E8)**.
- **Правила обновления:** поля статуса/приоритета обновляемы; statement/symptomRef/типы — неизменяемы (переквалификация = новая запись + crossRef, либо ручная переквалификация с statementSource='manual' и записью в audit-лог раунда); **[v1.1] repeatedInCycles обновляет только RepetitionDetector (оркестратор)**.
- **Удаление:** не удаляются никогда (история детекции — материал для precision-статистики).
- **[v1.1] Gap-фингерпринт (для K-C2):** `gapFingerprint = hash(subtype + normalizedSymptomObject + aspectClusterId)` — вычислимое поле, не хранится отдельно (детерминирован из записи).

### 1.5а. SymptomRef (вложенная структура, не таблица)

```typescript
export type SymptomRef =
  | { kind: 'aspect'; aspectId: string; evidence: string }   // аспект с coverageScore < θ_cov
  | { kind: 'claim'; claimId: string; evidence: string }     // claim unsupported / temporal marker
  | { kind: 'term'; termId: string; evidence: string }       // термин без определения
  | { kind: 'runPair'; runIdA: string; runIdB: string; evidence: string }  // CF-2 расхождение
  | { kind: 'dependency'; targetClaimId: string; missingWhat: 'prerequisite'|'constraint'|'failure_scenario'|'dependency'|'assumption'; evidenceQuote: string }  // [v1.1] EP-5/ST-4
  | { kind: 'external_direction'; directionLabel: string; sourceUrls: string[]; discoveryRunRef?: string; adversarialRunRef?: string; evidence: string }; // [v1.1] ST-6 (K-E8: ≥1 ref обязателен)
```

### 1.6. GapQuery (ek_query) — поисковый запрос

```typescript
export interface GapQuery {
  queryId: string;                       // hash(gapId, text)
  gapId: string; corpusId: string; roundId: string;
  text: string;                          // нормализованный запрос
  rawLlmQueries: string[];               // до нормализации (provenance правила)
  intentNote: string;                    // ≤ 20 слов (объяснимость, K-E3)
  sourceAffinity: SourceClass[];         // приоритетные классы источников
  engineParams?: Record<string, unknown>; // site:, date-операторы (rule-based)
  status: 'planned' | 'issued' | 'failed' | 'reformulated';
  issuedAt?: string; adapterId?: string;
  usage?: TokenUsage;                    // стоимость query-build LLM-вызова
}
```

- **PK:** queryId. **Индексы:** gapId, [roundId+gapId], roundId.
- **Ограничения:** gapId обязателен (K-E3); text ≤ 100 символов; sourceAffinity непуст.

### 1.7. SourceMaterial (ek_material) — извлечённый материал

```typescript
export interface SourceMaterial {
  materialId: string;                    // hash(queryId, url)
  queryId: string; gapId: string; roundId: string; corpusId: string;
  url: string; urlNorm: string;          // нормализованный URL (дедуп)
  domain: string;
  sourceClass: SourceClass;              // по реестру доменов [AU-Q8a]
  fetchedAt: string;                     // системная дата
  publishedAt?: string | 'unknown';
  excerpts: ReadonlyArray<{ text: string; charStart: number; hash: string }>; // sanitized
  fullTextRef?: string;                  // Blob-ключ полного текста (опционально, для reanalyze)
  originClusterId: string;               // syndication-кластер
  fetchError?: 'timeout' | 'http_error' | 'parse_error';
  truncated: boolean;                    // обрезан по 20k лимиту
  fetchUsage?: { durationMs: number; bytes: number };
}
```

- **PK:** materialId. **Индексы:** gapId, [roundId+gapId], urlNorm, originClusterId, [corpusId+domain].
- **Ограничения:** excerpts ≤ 20k токенов суммарно; excerpts пуст → материал считается failed (parse_error).
- **История:** материалы неизменяемы (K-E5); повторный fetch того же url в другом gap-цикле того же раунда создаёт новую запись только если предыдущая failed; успешные материалы переиспользуются по кэшу (K-E6).

### 1.8. Source (ek_source) — реестр источников

```typescript
export interface SourceRecord {
  sourceId: string;                      // hash(urlNorm)
  urlNorm: string; domain: string;
  sourceClass: SourceClass;              // primary|academic|code|news|blog_community|aggregator|internal
  classBasis: 'domain_registry' | 'llm_heuristic' | 'user_override';  // обоснование класса
  firstSeenAt: string; lastSeenAt: string;
  usageCount: number;                    // во скольких материалах/раундах
  trustProfile: SourceTrust;             // §13.3 [SRC]: {class, independenceClusterId, publishedAt, directEvidence, coiFlags}
  fetchStats: { success: number; timeout: number; httpError: number };
}
```

- **PK:** sourceId. **Индексы:** domain, sourceClass, originClusterId (через trustProfile).
- **Правила обновления:** usageCount/fetchStats обновляются; sourceClass/user_override — только ручное действие с записью basis='user_override'.

### 1.9. Finding (ek_finding) — находка

```typescript
export interface Finding {
  findingId: string;                     // hash(materialId, charStart, charEnd, category)
  roundId: string; gapId: string; corpusId: string;
  materialId: string; sourceId: string;
  category: 'addition' | 'confirmation' | 'contradiction' | 'current_data' | 'source_ref' | 'unresolved';
  statement: string;
  charStart: number; charEnd: number;    // span в excerpt (гвард)
  closesGap: 'full' | 'partial' | 'no';
  relatedClaimIds: string[];             // для confirmation/contradiction
  trustLevel: 'strong' | 'adequate' | 'weak' | 'unverified';
  trustBasis: string;                    // краткое объяснение уровня
  fetchedAt: string; publishedAt?: string | 'unknown';
  validityPeriod?: 'ephemeral' | 'seasonal' | 'stable';
  expiresAt?: string;                    // для refresh-бейджа
  partialOverlap?: boolean;
  extractorVersion: string;
  status: 'active' | 'superseded';       // reanalyze с новой версией → superseded, не удаление
  createdAt: string;
}
```

- **PK:** findingId. **Индексы:** gapId, [roundId+category], [gapId+category], [corpusId+category].
- **Категория source_ref:** запись-указатель «gap закрыт источником X» без statement (ссылочная сущность категории Sources [SRC §12.1]).
- **Валидация:** span-гвард в excerpt; категория из enum; Contradiction без relatedClaimIds или contradictionRef → invalid (отбрасывается с счётчиком).
- **История:** никогда не удаляются; reanalyze помечает superseded и создаёт новые с новой extractorVersion (история категоризации сохраняется).

### 1.10. ContradictionRecord (ek_contradiction) — досье спора

```typescript
export interface ContradictionRecord {
  contradictionId: string;               // hash(claimRefA, claimRefB, scope)
  corpusId: string; roundId?: string;
  claimA: { text: string; ref: { kind: 'claim' | 'finding'; id: string } };
  claimB: { text: string; ref: { kind: 'claim' | 'finding'; id: string } };
  scope: string;                         // точный предмет спора
  evidenceA: string[];                   // sourceIds стороны A
  evidenceB: string[];                   // sourceIds стороны B
  status: 'open' | 'resolved_manual' | 'resolved_external' | 'resolved_by_date';
  resolution?: { text: string; sourceId?: string; resolvedAt: string };
  manualVerdict?: string;                // решение пользователя — отдельным полем, не как факт
  debateExportId?: string;               // ссылка на экспорт в Debates (E5 [AU-Q4])
  detectorKind: 'internal' | 'external' | 'cross';  // 3 уровня [SRC §14.2]
  createdAt: string; updatedAt: string;
}
```

- **PK:** contradictionId. **Индексы:** corpusId, status, [corpusId+status].
- **Ограничения:** авто-разрешение только resolved_by_date (Temporal-тривиальный, K-E7); manualVerdict ≠ resolution (разные сущности).

### 1.11. EnrichmentRound + EnrichmentRoundConfig (ek_round)

```typescript
export interface EkRound {
  roundId: string;
  corpusId: string;
  status: RoundStatus;                   // ARCHITECTURE §4
  config: EnrichmentRoundConfig;         // §1.11.1
  gapIds: string[];                      // утверждённый состав
  costTracking: {
    estimatedUsd: number; spentUsd: number;
    llmCalls: number; queriesIssued: number; fetches: number;
    perGap: Record<string, number>;      // gapId → spentUsd
  };
  result: {
    gapsClosed: number; gapsNotFound: number; gapsNotClosable: number;
    findingsByCategory: Record<FindingCategory, number>;
    finishedAt?: string; stopReason?: 'completed'|'budget'|'max_queries'|'user_stop'|'marginal_rule';
  };
  createdAt: string; updatedAt: string;
}
```

#### 1.11.1. EnrichmentRoundConfig (вложенная структура)

```typescript
export interface EnrichmentRoundConfig {
  gapFilter?: { types?: GapType[]; minPriority?: number; maxGaps?: number };
  budget: {
    maxGapsPerRound: number;             // default 10
    maxQueriesPerGap: number;            // default 2
    maxTotalQueries: number;             // default 25
    budgetUsd: number;                   // default 0.50
    timeoutPerPageMs: number;            // default 15000
    maxDiscoveryQueries: number;         // [v1.1] default 3 (0–5); только deep-режим
  };
  adapters: Array<'web_search' | 'wiki_brain' | 'documents' | 'graph' | 'agent'>;
  adapterOrder: 'internal_first' | 'external_first' | 'explicit';  // [SRC §26.6]
  sources: KgdSourcesConfig;             // [v1.1] какие источники обнаружения активны (CC §3.6)
  cycle: {                               // [v1.1] параметры итеративного цикла (CC §8)
    enabled: boolean;                    // default false (v1.0-поведение: один раунд)
    maxCycles: number;                   // default 3, max 5
    cycleBudgetUsd: number;              // default 0.50
    totalBudgetUsd: number;              // default 1.50
    repetitionPolicy: { repeatWindow: number; maxRepeats: number };  // default {2, 3} → стоп
  };
  llmProfile: {
    extractorModelId: string;            // EK-экстракция
    judgeModelId?: string;               // cross-check / вердикты (модель ≠ экстрактору [SRC §7.5]; [v1.1] + adversarial judge)
    queryBuilderModelId: string;
    analystModelId?: string;             // [v1.1] модель-аналитик CoverageAnalyzer (≠ judge — K-E8-дисциплина)
  };
  thresholds: { thetaSame: number; thetaConflict: 'llm'; thetaNew: number };   // [v1.1] +thetaNew (0.6, калибровка E1)
}

export interface KgdSourcesConfig {      // [v1.1] CC §3.6
  mode: 'fast' | 'standard' | 'deep';
  expectedTopics: boolean;               // A — всегда true
  corpusDerived: boolean;                // B — всегда true
  externalDiscovery: boolean;            // C — только deep
  dependencyAnalysis: boolean;           // D — standard/deep
  adversarial: boolean;                  // E — standard/deep
}
```

### 1.12. MetricsRecord (ek_metrics) — снимок метрик раунда

```typescript
export interface MetricsRecord {
  roundId: string;
  analysisVersion: string;               // версия MetricsCalculator
  metrics: Record<MetricId, number | Record<string, number>>;
  // MetricId: 'gapCoverage' | 'gapTypeDistribution' | 'gapBySource' | 'confirmationRate'
  //   | 'contradictionRate' | 'recencyEffect' | 'trustWeightedCoverage' | 'costPerGap'
  //   | 'gapClosureCurve' | 'unresolvedGaps' | 'unresolvedContradictions' | 'sourceCredibilityProfile'
  computedAt: string;
  weights: { strong: number; adequate: number; weak: number; unverified: number }; // зафиксированные веса
}
```

- **PK:** [roundId+analysisVersion]. Метрики неизменяемы (пересчёт = новая версия).

### 1.13. Служебные сущности

- **KgdReport** — не таблица: view над kgd_coverage + kgd_gap (+ export-файл).
- **EkRoundReport** — не таблица: view над ek_round + ek_finding + ek_contradiction + ek_metrics.
- **kgd_vectors / ek_vectors** — хранение эмбеддингов (Float32Array → Blob) для claims/aspects/gap-дедуп/excerpts-кластеризации, паттерн SES [SES-Spec §13]: таблица `kgd_vector` (key: hash(entityId, embedVersion), value: Blob). Отдельная таблица нужна, т.к. векторы тяжёлые и читаются отдельно от сущностей.

### 1.13a. [v1.1] Новые сущности (4 таблицы — COVERAGE_AND_COMPLETENESS §10)

#### AspectLineage (kgd_aspect_lineage) — история аспектов между циклами

```typescript
export interface AspectLineageRecord {
  fingerprint: string;                   // hash(normalizedLabel-семантика) — стабилен между циклами (эмбеддинг-кластер)
  corpusId: string;
  appearances: ReadonlyArray<{           // append-only (K-C4)
    cycleNumber: number; aspectId: string; label: string;
    change: 'introduced' | 'unchanged' | 'renamed' | 'merged' | 'split' | 'removed';
    renamedFrom?: string;                // прежний fingerprint при merge/split
  }>;
  lastSeenCycle: number;
}
```

- **PK:** fingerprint. **Индексы:** corpusId, lastSeenCycle. Назначение: терминологическая стабильность карты, детект paraphrase-oscillation (CC §8.4), UI-динамика (таб 3 экрана 2). Заполняется после каждого цикла при построении Coverage Map (CoverageAnalyzer).

#### DiscoveryQuery + DiscoveryRunRecord (ek_discovery) — discovery-запросы External Discovery

```typescript
export interface DiscoveryRunRecord {
  runId: string;                         // ULID
  corpusId: string; cycleNumber: number; analysisVersion: string;
  queries: ReadonlyArray<{               // discovery-запросы (НЕ GapQuery — K-E3-аналог: нет свободного поиска без runId)
    text: string; intentNote: string; sourceAffinity: SourceClass[];
  }>;
  materialsFound: number;                // fetched обзорных страниц
  directionsExtracted: ReadonlyArray<{   // извлечённые направления предметной области
    label: string; description: string;
    sourceUrl: string; excerptHash: string;   // provenance (K-E4)
    isNew: boolean;                      // cos < thetaNew ко всем аспектам текущей карты
    matchedAspectId?: string;            // если не новое — к какому аспекту близко
  }>;
  stats: {
    candidatesProposed: number;          // до cross-check
    candidatesRejected: number;          // фантомы (cross-check отверг)
    st6Confirmed: number;                // выжившие → ST-6 gaps
    newTermsFound: string[];             // терминологический дифф (CC §7.1)
  };
  usage: TokenUsage;                     // стоимость прогона
  startedAt: string; finishedAt?: string;
}
```

- **PK:** runId. **Индексы:** [corpusId+cycleNumber]. Владелец: ExternalDiscoveryService. ST-6-кандидаты проходят CrossCheckVerifier; подтверждённые создаются через GapDetector-конвейер (ownership ARCHITECTURE §7).

#### UnansweredQuestion (kgd_unanswered) — вопросы без ответов

```typescript
export interface UnansweredQuestion {
  questionId: string;                    // hash(corpusId, text)
  corpusId: string; cycleNumber: number; // цикл обнаружения
  text: string;                          // вопрос, на который корпус не отвечает
  origin: 'adversarial' | 'research_questions_bank' | 'user';
  adversarialRunRef?: string;            // provenance
  importanceNote?: string;               // почему важно (из adversarial-прохода)
  status: 'open' | 'converted_to_gap' | 'dismissed';
  convertedGapId?: string;               // если пользователь конвертировал
  createdAt: string;
}
```

- **PK:** questionId. **Индексы:** [corpusId+status], corpusId. Владелец: UnansweredQuestionService. Конвертация в gap — **только пользователь** (матрица EVENTS §4).

#### CycleDiffRecord (kgd_cycle_diff) — diff карт и причины остановки цикла

```typescript
export interface CycleDiffRecord {
  corpusId: string;
  cycleNumber: number;                   // diff между cycleNumber-1 → cycleNumber (≥ 1)
  aspects: {
    added: Array<{ aspectId: string; label: string; originSource: GapDetectionSource }>;
    removed: Array<{ aspectId: string; label: string; reason: string }>;
    renamed: Array<{ fromAspectId: string; toAspectId: string }>;
    coverageDelta: Array<{ aspectId: string; delta: number }>;   // >0 = покрытие выросло
  };
  gaps: {
    newDetected: number; newVerified: number; closed: number;
    repeatedFingerprints: string[];      // K-C2
  };
  discoveryConfidenceChange: { from: string; to: string; reason: string }; // с обоснованием
  stopReason?: 'saturation' | 'diminishing_returns' | 'budget' | 'max_cycles'
             | 'repetition' | 'user_stop';   // причина прекращения (если цикл последний)
  marginalGain: number;                  // (новые аспекты + закрытия) / costUsd цикла
  costUsd: number;
  createdAt: string;
}
```

- **PK:** [corpusId+cycleNumber]. Владелец: KnowledgeEnrichmentOrchestrator. K-C1/K-C3: каждый цикл завершается записью; stopReason — только из enum (никаких формулировок «тема изучена»).

---

## 2. ER-диаграмма (связи)

```mermaid
erDiagram
    KGDCORPUS ||--o{ KGDCOVERAGE : "analysisVersion × cycleNumber ×N [v1.1]"
    KGDCORPUS ||--o{ KGDCLAIM : "атомизация"
    KGDCOVERAGE }o--o{ KGDCLAIM : "supportingClaims"
    KGDCORPUS ||--o{ KGDGAP : "детекция (evidenceSources [v1.1])"
    KGDCOVERAGE ||--o{ KGDGAP : "symptomRef.aspect"
    KGDCLAIM ||--o{ KGDGAP : "symptomRef.claim"
    KGDCORPUS ||--o{ EKROUND : "раунды ≤ 3 на цикл"
    KGDGAP ||--o{ EKROUND : "утверждённый состав"
    KGDGAP ||--o{ EKQUERY : "K-E3"
    EKROUND ||--o{ EKQUERY : "issue"
    EKQUERY ||--o{ EKMATERIAL : "search+fetch"
    EKMATERIAL }o--|| EKSOURCE : "urlNorm"
    EKMATERIAL ||--o{ EKFINDING : "экстракция"
    KGDGAP ||--o{ EKFINDING : "closesGap"
    KGDCLAIM ||--o{ EKFINDING : "confirmation/contradiction"
    EKFINDING ||--o{ EKCONTRADICTION : "стороны спора"
    EKROUND ||--|| EKMETRICS : "снимок"
    EKMATERIAL }o--o{ EKMATERIAL : "syndication-кластер (originClusterId)"
    KGDCORPUS ||--o{ EKDISCOVERY : "discovery-прогоны [v1.1] (cycleNumber)"
    EKDISCOVERY ||--o{ KGDGAP : "ST-6 направления (через cross-check) [v1.1]"
    EKDISCOVERY ||--o{ KGDCOVERAGE : "aspects.origin external [v1.1]"
    KGDCORPUS ||--o{ KGDUNANSWERED : "вопросы без ответов [v1.1]"
    KGDUNANSWERED |o--o| KGDGAP : "конвертация (только пользователь) [v1.1]"
    KGDCORPUS ||--o{ KGDCYCLEDIFF : "diff карт по циклам [v1.1]"
    KGDCOVERAGE ||--o{ KGDASPECTLINEAGE : "фингерпринты аспектов [v1.1]"
```

---

## 3. Dexie-схема (проверка предложенной в [SRC §18])

### 3.1. Сверка: предложено vs рекомендуется

| Таблица [SRC §18] | Вердикт | Корректировка комплекта |
|---|---|---|
| kgd_corpus | сохранить | + индекс createdAt; поля sourceComponents, registeredBy |
| kgd_coverage | сохранить | PK → составной [corpusId+analysisVersion]; + stageStatus (crash-resume); аспекты внутри записи |
| kgd_claim | сохранить | + индекс [corpusId+runId]; поля supportType, temporalMarkers, embeddingRef |
| kgd_gap | сохранить | + индекс [corpusId+analysisVersion]; поля crossCheck{}, ekStats{}, statementSource; costEstimateUsd обязателен |
| ek_round | сохранить | + config целиком; costTracking с perGap; result-агрегаты |
| ek_query | сохранить | + rawLlmQueries (provenance), usage, status |
| ek_material | сохранить | + urlNorm, truncated, fetchUsage; fullTextRef опционально |
| ek_source | сохранить | + classBasis, fetchStats, usageCount |
| ek_finding | сохранить | + trustBasis, extractorVersion, status(superseded) |
| ek_contradiction | сохранить | + detectorKind, debateExportId |
| ek_metrics | сохранить | + weights (фиксация конвенций); **[v1.1] + discovery-метрики §12a ARCHITECTURE** |
| — (новое) | **kgd_vector** | эмбеддинги Float32Array→Blob (паттерн SES) — в [SRC] упоминались в тексте, но таблицы не было |
| — (новое [v1.1]) | **kgd_aspect_lineage** | история аспектов между циклами (K-C4, динамика UI) — DATA_MODEL §1.13a |
| — (новое [v1.1]) | **ek_discovery** | DiscoveryQuery + DiscoveryRunRecord (External Discovery) |
| — (новое [v1.1]) | **kgd_unanswered** | UnansweredQuestion (вопросы без ответов) |
| — (новое [v1.1]) | **kgd_cycle_diff** | CycleDiffRecord (diff карт + причины остановки, K-C1/K-C3) |

**Итог: 11 таблиц [SRC] подтверждены с уточнениями + kgd_vector (v1.0 комплекта) + 4 новые [v1.1]. Итого 16 таблиц.**

### 3.2. Декларация

```typescript
// kgdEkStore.ts — расширение существующего Dexie-инстанса [AU-Q1/Q2]
export const KGD_EK_SCHEMA_VERSION = 2; // [v1.1] v2: +4 таблицы + индексы; подставляется в очередной db.version(n) ОС

export const kgdEkTables = {
  kgdCorpora:    'kgd_corpus, corpusId, snapshotHash, createdAt',
  kgdCoverage:   'kgd_coverage, [corpusId+analysisVersion], corpusId, cycleNumber',   // [v1.1] +cycleNumber
  kgdClaims:     'kgd_claim, claimId, corpusId, [corpusId+hasCitation], [corpusId+runId]',
  kgdGaps:       'kgd_gap, gapId, corpusId, [corpusId+type], [corpusId+status], [corpusId+analysisVersion], [corpusId+cycleNumber], [corpusId+subtype], priority',  // [v1.1] +2 индекса
  kgdVectors:    'kgd_vector, vectorId',                    // vectorId = hash(entityId, embedVersion)
  kgdAspectLineage: 'kgd_aspect_lineage, fingerprint, corpusId, lastSeenCycle',      // [v1.1]
  kgdUnanswered: 'kgd_unanswered, questionId, corpusId, [corpusId+status]',          // [v1.1]
  kgdCycleDiff:  'kgd_cycle_diff, [corpusId+cycleNumber], corpusId',                 // [v1.1]
  ekRounds:      'ek_round, roundId, corpusId, status, createdAt',
  ekQueries:     'ek_query, queryId, gapId, [roundId+gapId], roundId',
  ekMaterials:   'ek_material, materialId, gapId, [roundId+gapId], urlNorm, originClusterId',
  ekSources:     'ek_source, sourceId, domain, sourceClass, originClusterId',
  ekFindings:    'ek_finding, findingId, gapId, [roundId+category], [gapId+category], [corpusId+category]',
  ekContradictions: 'ek_contradiction, contradictionId, corpusId, status, [corpusId+status]',
  ekMetrics:     'ek_metrics, [roundId+analysisVersion]',
  ekDiscovery:   'ek_discovery, runId, [corpusId+cycleNumber]',                      // [v1.1]
} as const;
```

### 3.3. Правила (наследование [SS-Spec §6])

1. **Первичные ключи** — короткие детерминированные хэши (< 100 байт); тяжёлый контент (excerpts, vectors, fullText) — в значениях.
2. **Идемпотентность:** все записи — `bulkPut` по детерминированным ключам; повторный прогон шага не создаёт дублей.
3. **analysisVersion** в ключах аналитических таблиц (kgd_coverage, kgd_gap, ek_finding.extractorVersion, ek_metrics): история обработки сохраняется, откат возможен.
4. **Append-only:** kgd_corpus.runs, kgd_claim, ek_material.excerpts, kgd_gap.statement/symptomRef — не перезаписываются.
5. **Прогресс UI** — liveQuery по kgd_gap.status / ek_round.status + события (EVENTS_AND_CONTRACTS).
6. **navigator.storage.persist()** при инициализации компонента; QuotaExceededError — перехват с сообщением.
7. Мульти-Entry индексы Dexie (`*tags`) не используются (не требуется).

### 3.4. Миграции

| Версия | Изменение | Upgrade-функция |
|---|---|---|
| v(n+1) = KGD_EK_SCHEMA_VERSION 1 (v1.0 комплекта) | создание 12 таблиц | чистый `stores()` — без upgrade-функции (новые таблицы) |
| v(n+2) = 2 **[v1.1]** | +4 таблицы (kgd_aspect_lineage, ek_discovery, kgd_unanswered, kgd_cycle_diff); +2 индекса kgd_gap ([corpusId+cycleNumber], [corpusId+subtype]); +индекс cycleNumber kgd_coverage | см. §3.5a |
| v(n+3) = 3 (план) | ek_source.originClusterId → отдельная таблица ek_origin_cluster, если кластеров > 10k | миграция: bulkPut из denormalized поля; поле остаётся как кэш |

#### 3.5a. [v1.1] Upgrade-функция v1→v2 (обратная совместимость)

```typescript
// Миграция без потери данных: все изменения аддитивны; существующие записи
// дорасчитываются до v1.1-семантики; даунгрейд не разрушает данные (новые таблицы
// просто остаются без читателя).
db.version(n + 2).stores(kgdEkTablesV2).upgrade(async (tx) => {
  // 1. kgd_coverage: проставить дефолты v1.1 существующим картам
  await tx.table('kgd_coverage').toCollection().modify((rec: any) => {
    if (rec.cycleNumber === undefined) rec.cycleNumber = 0;
    if (rec.workingSetRef === undefined) rec.workingSetRef = { corpusRunIds: [], includedRoundIds: [] };
    if (rec.domainStatus === undefined) rec.domainStatus = { coverageLevel: 'insufficient', discoveryLevel: 'unexplored' }; // консервативно
    if (rec.discoveryConfidence === undefined) rec.discoveryConfidence = { level: 'low', evidenceFor: [], evidenceAgainst: [] };
    if (rec.knownUnknowns === undefined) {
      rec.knownUnknowns = [
        { kind: 'source_not_run', description: 'Анализ выполнен до v1.1: External Discovery / Adversarial не запускались' },
      ];
    }
    // аспекты: source → origin
    for (const a of rec.map?.aspects ?? []) {
      if (a.origin === undefined && a.source !== undefined) {
        a.origin = { source: a.source, evidence: a.checklistRef ?? 'v1.0-migration', firstSeenCycle: 0 };
        delete a.source; delete a.checklistRef;
      }
    }
  });
  // 2. kgd_gap: дефолты v1.1
  await tx.table('kgd_gap').toCollection().modify((g: any) => {
    if (g.cycleNumber === undefined) g.cycleNumber = 0;
    if (g.firstSeenCycle === undefined) g.firstSeenCycle = 0;
    if (g.repeatedInCycles === undefined) g.repeatedInCycles = [];
    if (g.evidenceSources === undefined) g.evidenceSources = ['expected-topics', 'checklist', 'corpus-derived'].slice(0, 1); // происхождение v1.0 неизвестно точно → консервативно первый допустимый
  });
  // 3. Новые таблицы создаются пустыми (stores()); исторические записи не требуются:
  //    lineage/cycle_diff/unanswered строятся со следующего анализа (K-C4 — с цикла ≥ 1).
});
```

**Правила обратной совместимости:** (а) ни одно поле v1.0 не удаляется — только добавляются; (б) `evidenceSources` для мигрированных gaps помечается консервативно (точный источник v1.0-детекции не сохранялся); (в) повторный прогон upgrade идемпотентен (все проверки `=== undefined`); (г) downgrade-safe: v1.1-поля игнорируются старым кодом (extra fields в Dexie не валидируются). Тест миграции — S-K9 (TESTING_SPEC).
| v(n+3) = 3 (план) | kgd_gap + индекс [corpusId+subtype] при живом фильтре по подтипам | rebuild индекса — Dexie сам при открытии |

Правило миграций: **никаких разрушающих миграций**; данные KGD/EK не удаляются при даунгрейде (таблицы просто остаются). Каждая миграция — отдельная версия схемы; тест миграции обязателен (S-K8, TESTING_SPEC).

### 3.5. Объёмы (прогноз, не измерение)

Раунд на 10 gaps: 10 queries + ~20 materials × 5–10 КБ excerpts + ~15 findings + sources ≈ **< 0.5 МБ**; векторы: (80 claims + 30 аспектов + 20 excerpts) × 1536 × 4 Б ≈ 0.8 МБ. Квоты IndexedDB некритичны [SS-Research §7.1]. Полный текст страницы (fullTextRef) хранится **опционально** (config-флаг, default off) — экономия места; reanalyze работает от excerpts.

---

## 4. Использование существующего Dexie-инстанса vs отдельного

| Критерий | Единый инстанс ОС [AU-Q1] | Отдельный KgdEkStore |
|---|---|---|
| Транзакции между kgd_* и существующими | возможны | нет |
| Миграции | координируются с версиями ОС (риск конфликтов версий) | независимы |
| liveQuery-джойны с SS-таблицами | возможны | нет |
| Удаление компонента | таблицы остаются в основной БД | БД удаляется целиком |
| Сложность | +1 версия схемы ОС | +1 Dexie-конструктор |

**Рекомендация [ПРЕДЛОЖЕНИЕ]:** единый инстанс (соответствует [SS-Spec §6] и local-first принципам); fallback — отдельный инстанс, если аудит покажет запрет расширения схемы (решает E0, критерий AU-Q2). DI-токен `KgdEkStore` в обоих случаях одинаковый — код сервисов не меняется.

---

## 5. Правила удаления (что можно и нельзя удалять)

| Объект | Удаление | Правило |
|---|---|---|
| Corpus + все производные | только каскадом по явному действию пользователя | «Удалить корпус со всеми анализами и раундами»; таблицы SS не затрагиваются никогда |
| Отдельный gap | запрещено | история детекции — материал precision-статистики |
| Отдельный finding | запрещено | superseded вместо удаления |
| Отдельный материал | запрещено | K-E5/K-E6 (reanalyze без fetch) |
| Раунд EK | только каскадом с корпусом | — |
| Источник (ek_source) | запрещено | реестр накапливает историю доверия |

## 6. Детерминированные ID (спецификация генерации)

```typescript
// canonicalId.ts — все ID детерминированы для идемпотентности bulkPut
claimId     = sha256(corpusId + runId + charStart + ':' + charEnd).slice(0, 16)
aspectId    = sha256(corpusId + analysisVersion + label).slice(0, 16)
gapId       = sha256(corpusId + subtype + JSON.stringify(symptomRef)).slice(0, 16)
queryId     = sha256(gapId + text).slice(0, 16)
materialId  = sha256(queryId + urlNorm).slice(0, 16)
sourceId    = sha256(urlNorm).slice(0, 16)
findingId   = sha256(materialId + charStart + ':' + charEnd + category).slice(0, 16)
contradictionId = sha256(refA.id + refB.id + scope).slice(0, 16)
vectorId    = sha256(entityId + embedVersion).slice(0, 16)
corpusId / roundId = ULID()   // несущие сущности — временная сортируемость [AU-Q20]
```

Коллизии: 16 hex-символов = 64 бита — при < 10^6 записей вероятность пренебрежима; при конфликте (bulkPut перезапишет) — добавляется salt-повтор с логом (гарантия: findingId уникален по построению из материала+span+категории).

## 7. Векторы

Паттерн [SES-Spec §13]: `kgd_vector { vectorId, value: Blob(Float32Array) }`. Эмбеддинги: claims (дедуп/дисперсия CF-1), aspects (coverage-близость), gap-формулировки (дедуп §7.4 [SRC]), excerpts (syndication cos ≥ 0.9). embedVersion фиксируется в meta карты; смена модели эмбеддингов → пересчёт с новой версией (старые хранятся). Web Worker для > 30 материалов [SRC §21.4].

## 8. Согласование с другими документами

- TS-типы здесь — канонические; IMPLEMENTATION_SPEC на них ссылается (не дублирует поля, даёт поведение).
- События об изменении статусов — EVENTS_AND_CONTRACTS §2–3.
- Миграции и тесты хранилища — TESTING_SPEC S-K1…S-K8.
- Полнота полей для UI-экранов — UI_SPEC §приложения (матрица «экран → таблицы»).
