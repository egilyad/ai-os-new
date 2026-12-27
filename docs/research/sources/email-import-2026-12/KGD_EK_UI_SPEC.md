# KGD_EK_UI_SPEC.md — UI Specification

**Проект:** SuperAgents OS · **Компоненты:** KGD + EK
**Версия комплекта:** 1.1 · **Дата:** 2026-12-17 · **Родитель:** [SRC] v1.0 (§19)
**Согласовано с:** `KGD_EK_ARCHITECTURE.md` §4/§4a/§5, `KGD_EK_EVENTS_AND_CONTRACTS.md` (события → UI), `KGD_EK_DATA_MODEL.md`
**[v1.1]** Экран 2 перестроен: «Coverage & Discovery» с тремя табами (Карта / Обнаружение направлений / Границы знания) — три измерения показываются раздельно, динамика по циклам, knownUnknowns. Новые элементы: диалог гейта цикла (экран 5), Unresolved→Unknowns-секция, honest-бейджи «в пределах доступных методов». Концепция — `KGD_EK_COVERAGE_AND_COMPLETENESS.md` §6, §10 (требования ТЗ п.10).

---

## 0. Общие принципы

1. **Одна панель — восемь экранов.** `KnowledgeEnrichmentPanel` — единственная точка входа в реестр панелей ОС [AU-Q11]. Внутри — вкладки/маршруты по экранам 1–8. Отдельная UI-система не создаётся: используются существующие компоненты и паттерны ОС (таблицы, деревья, бейджи, loading/empty/error) [AU-Q11a — снимок фактического UI-kit на E0].
2. **Честность UI (§19.3 [SRC] + [v1.1] K-E9):** никогда не подписывать корпус «полным» после обогащения; **[v1.1]** никогда не показывать численную «полноту темы» — только пару статусов (CoverageLevel, DiscoveryLevel) и discoveryConfidence словами с обоснованием; визуализация карты — это карта известных системе аспектов, **не объективная полнота человеческого знания** (подпись-дисклеймер на экране 2); trust-уровни — словами; ручное разрешение — с пометкой «решение пользователя»; просроченные Current Data — с бейджем; presentation-only — отдельной секцией; каждый gap показывает симптом.
3. **Состояние:** данные — liveQuery из Dexie (не копии в Zustand); UI-состояние (активные вкладки, фильтры, выбор) — Zustand-стор модуля `useKgdEkState.ts`. Прогресс — подписка на события kgd:*/ek:* + liveQuery по статусам.
4. **Общий формат описания экрана:** назначение · расположение · компоненты · состояние (state) · действия пользователя · отображаемые данные · loading/empty/error · связь с существующими панелями.
5. **[v1.1] Цвет не единственный носитель информации:** каждый статус-бейдж дублируется текстом/иконкой (доступность + честность).

## 1. Карта экранов и навигация

```text
KnowledgeEnrichmentPanel
├── 1 KgdDashboard            (вход; список корпусов, запуск KGD, история анализов/циклов)
├── 2 CoverageDiscoveryScreen (из 1: «Покрытие и обнаружение» — 3 таба [v1.1])
│     ├── таб A: Coverage Map     (дерево аспектов, 5 метрик, происхождение)
│     ├── таб B: Discovery        (источники обнаружения, направления, вопросы без ответов)
│     └── таб C: Unknowns & Dynamics (границы знания + динамика покрытия по циклам)
├── 3 GapExplorer             (из 1/2: «Пробелы»; фильтры; УТВЕРЖДЕНИЕ РАУНДА — чекпоинт)
├── 4 GapDetails              (из 3: досье пробела; из 6/7 — обратные переходы)
├── 5 ResearchMonitor         (из 3 после запуска: живой монитор раунда EK + гейт цикла [v1.1])
├── 6 FindingsExplorer        (из 5/1: 5 категорий + Unresolved)
├── 7 ContradictionViewer     (из 5/6: досье споров)
└── 8 MetricsDashboard        (из 5/1: 12 метрик + discovery-метрики [v1.1])
```

Переходы вперёд — контекстные кнопки; назад — стандартная навигация панели. Из чужих панелей ОС (SS/RSS/SES, E5 опция) — deep-link `?corpusPrefill=<experimentIds>` на экран 1.

## 2. Экран 1 — KGD Dashboard

- **Назначение:** выбор/регистрация корпуса, запуск KGD, обзор истории анализов и раундов.
- **Расположение:** корневой экран панели.
- **Компоненты:** (а) мастер регистрации корпуса (3 шага: выбор экспериментов → мультивыбор прогонов с предпросмотром → фиксация снапшота с отображением snapshotHash); (б) список корпусов (карточки: вопрос, компоненты-источники, runCount, даты, статусы анализов/раундов); (в) панель «Последний анализ» со сводкой (аспекты/пробелы по типам); (г) кнопка JSON-импорта (fallback, [AU-Q3]).
- **Состояние (Zustand):** `activeCorpusId`, мастер-шаг, выбор прогонов.
- **Действия:** registerCorpus (мастер); runKgd(corpusId) — с подтверждением стоимости (~$0.03, отображается прогноз); открыть Coverage/GapExplorer; удалить корпус (подтверждение с перечислением каскадно удаляемого); retry failed-анализ.
- **Данные:** kgd_corpus, последние kgd_coverage/kgd_gap-агрегаты, ek_round-статусы.
- **States:** loading — скелетоны карточек; empty — «Нет корпусов. Зарегистрируйте корпус из экспериментов SS/RSS/SES» + кнопка импорта; error — баннер с retry (kgd:analysis_failed payload).
- **Связь:** кнопки в панелях SS/RSS/SES «Диагностировать этот корпус» (E5, опционально).

## 3. Экран 2 — Coverage & Discovery ([v1.1] перестроен; был Coverage Map)

Три таба показывают три измерения раздельно (K-E9): что известно и как раскрыто (A), как обнаруживались направления (B), где границы знания и как менялось покрытие (C). Постоянный дисклеймер под шапкой экрана: «Карта показывает аспекты, известные системе на данный момент. Это не измерение полноты предметной области».

### 3a. Таб A — Coverage Map (что известно и как раскрыто)

- **Назначение:** карта известных аспектов с пятью пер-аспектными метриками и происхождением каждого аспекта.
- **Компоненты:** шапка со статусной парой `CoverageLevel × DiscoveryLevel` (двумя бейджами со словами: insufficient/partial/well_covered × unexplored/scanning/saturated — никогда не одним словом); дерево аспектов (2 уровня): в строке аспекта — coverageScore (шкала 0–1, красный < θ_cov → жёлтый → зелёный, + число), бейдж происхождения (`expected` / `checklist` / `research questions` / `corpus` / `external` / `adversarial` — с тултипом-обоснованием origin.evidence), мини-индикаторы Evidence/Consistency/Freshness/Depth (иконки 3 уровней: слабо/средне/хорошо — по числам, но словами в тултипе); панель деталей аспекта (claims с runId, находки EK с origin, зависимости из Dependency Analysis).
- **Действия:** раскрыть подтемы; клик на аспект → детали; фильтр по источнику происхождения; переключение analysisVersion/cycleNumber; переход «Смотреть как пробел».
- **Данные:** kgd_coverage (aspects с origin и метриками), kgd_claim, kgd_aspect_lineage.
- **States:** loading; empty — «Карта ещё не построена» + кнопка запуска; error — баннер стадии.
- **Связь:** низкое покрытие → GapExplorer; external-аспекты → таб B (origin-evidence).

### 3b. Таб B — Discovery (как обнаруживались направления)

- **Назначение:** прозрачность обнаружения: какие источники запускались, что нашли, какие направления потенциально отсутствуют, какие вопросы остались без ответов.
- **Компоненты:** (а) панель «Источники обнаружения» — 5 карточек (Expected / Checklist+Questions / Corpus / External / Adversarial): статус (запущен/не запускался), стоимость, результаты последнего прогона (для External: discovery-запросы, извлечённые направления, фантомы; для Adversarial: предложено/выжило/отвергнуто); (б) список направлений ST-6 (label, откуда: external-URL или adversarial, статус cross-check, приоритет) — «потенциально отсутствующие направления», с кнопкой «в пробелы»; (в) список UnansweredQuestion (текст, origin, важность) — «вопросы, на которые корпус не отвечает».
- **Действия:** включить/выключить источники для следующего анализа (fast/standard/deep-переключатель с прогнозом стоимости); конвертировать UnansweredQuestion в gap (подтверждение); dismiss вопроса; запуск discovery-прогона отдельно (в пределах лимитов, подтверждение стоимости).
- **Данные:** ek_discovery (DiscoveryRunRecord), kgd_unanswered, kgd_gap (ST-6), KgdSourcesConfig.
- **States:** loading; empty — «Источники C/E не запускались. Карта построена только из внутренних источников — её полнота не проверялась» (честная формулировка); error.
- **Связь:** ST-6 → GapExplorer; discovery-прогоны → экран 5 (если в раунде).

### 3c. Таб C — Unknowns & Dynamics (границы знания и динамика)

- **Назначение:** честная карта незнания + история изменения покрытия по циклам.
- **Компоненты:** (а) блок discoveryConfidence: уровень словами (low/medium/high) + список свидетельств за/против (из evidenceFor/evidenceAgainst) — никогда без обоснования; (б) блок knownUnknowns: перечень «что система знает, чего она не знает» (незапущенные источники, непокрытые домены, нет обзоров, открытые вопросы) + для каждого — remediation («запустить External Discovery»); (в) блок «Динамика по циклам»: timeline циклов (из kgd_cycle_diff): новые/удалённые/переименованные аспекты, delta coverageScore, новые/закрытые gaps, изменение discoveryConfidence с reason, stopReason последнего цикла (словами из enum — «насыщение в пределах доступных методов», а не «тема изучена»); график marginalGain по циклам (diminishing returns); (г) блок повторяющихся пробелов (repeatedInCycles) с диагностикой RepetitionDetector.
- **Действия:** выбрать цикл для сравнения карт (diff-view двух версий); запустить следующий цикл (→ гейт-диалог с прогнозом); открыть Known Limitations отчёта.
- **Данные:** kgd_coverage (discoveryConfidence, knownUnknowns, domainStatus), kgd_cycle_diff, kgd_aspect_lineage, kgd_gap.repeatedInCycles.
- **States:** loading; empty (циклов нет) — «Один анализ без циклов. Итеративный цикл выключен» + кнопка включить; error.
- **Связь:** повторяющиеся gaps → GapExplorer; diff → таб A с двумя версиями.

## 4. Экран 3 — Gap Explorer (чекпоинт утверждения раунда)

- **Назначение:** работа со списком пробелов и **утверждение состава раунда EK** — ключевой контрольно-пропускной пункт (ARCHITECTURE §4).
- **Компоненты:** таблица пробелов (тип, подтип, формулировка, symptomRef-ссылка, confidence, priority, closability, costEstimate, статус); фильтры по типу/статусу/confidence; сортировка по priority; **отдельная collapsible-секция presentation-only** (MG-*, без чекбоксов поиска по умолчанию); панель утверждения раунда: состав (чекбоксы), расчётный бюджет (Σ costEstimate по типам), лимиты (maxGaps/maxQueries/budgetUsd — редактируемые), порядок адаптеров.
- **Действия:** исключить/включить gap; изменить приоритет вручную (кнопка «поднять» — обновление priority с statementSource='manual' и пометкой); переквалифицировать MG-* в поисковый (только MG-1/MG-4 с внешним характером); **утвердить раунд** (создаёт EkRound, статус round_configured) → переход на экран 5; запуск KGD-переанализа (новая analysisVersion, подтверждение).
- **Данные:** kgd_gap (фильтры по corpusId+analysisVersion), дефолты из constants/thresholds.
- **States:** loading; empty — «Пробелов не найдено: корпус полон в рамках диагностированного пространства» (+ Known Limitations напоминание); error.
- **Связь:** symptomRef-ссылка → экран 4 (GapDetails) или исходный фрагмент ответа (2).

## 5. Экран 4 — Gap Details

- **Назначение:** досье одного пробела: симптом, проверяемость, все раунды/запросы/находки.
- **Компоненты:** заголовок (тип/подтип/статус); блок симптома (symptomRef с evidence — цитата/метрика и переход к исходным данным); crossCheck-блок (вердикт, модель, цитата опровержения, если refuted); ProvenanceChain (переиспользуемый компонент): gap → queries → materials → findings → claims, раскрывающийся по клику на каждом уровне; история статусов (createdAt/updatedAt, раунды, ekStats).
- **Действия:** переход по любому звену цепочки; ручное разрешение (для споров — экран 7); retry unreachable.
- **Данные:** getGapChain(gapId) (K-E4), kgd_gap.
- **States:** loading; empty-цепочка — «Запросов ещё не было» (gap не исследовался); error.
- **Связь:** findings → экран 6; contradictions → экран 7.

## 6. Экран 5 — EK Research Monitor

- **Назначение:** живой монитор раунда EK: лента gap-циклов, метрики раунда в реальном времени, бюджет.
- **Компоненты:** шапка раунда (статус, стоп-причина, elapsed, **[v1.1] cycleNumber**); лента событий (из ek:* событий + **[v1.1] kgd:discovery_***\*: discovery-запросы отображаются отдельным типом записей); карточка текущего gap-цикла (statement, queries, hits, findings); живые метрики (gapsClosed/total, spentUsd vs budgetUsd с прогресс-баром, costPerGap, **[v1.1] cycleBudgetUsd — отдельный прогресс-бар цикла**); кнопки **pause / resume / stop**; soft-prompt раннего стопа (marginal-правило) — ненавязчивый диалог; **[v1.1] диалог гейта цикла** (по kgd:cycle_gate_reached): сводка diff (новые аспекты/gaps/закрытия, repeated), рекомендация continue/stop с причинами, прогноз стоимости следующего цикла, кнопки «Продолжить цикл» / «Остановиться» — решение только за пользователем (EVENTS §4a).
- **Действия:** pause (после текущего gap-цикла); resume; stop (немедленно, незавершённые → deferred, подтверждение); подтвердить/отклонить ранний стоп; **[v1.1] в диалоге гейта — продолжить/остановить цикл (продолжение блокируется при maxCycles/repetition с объяснением)**; перейти к находкам/метрикам/динамике (экран 2, таб C).
- **Данные:** liveQuery ek_round (costTracking, result), kgd_gap (статусы), поток событий.
- **States:** loading; active (лента обновляется); paused (баннер, кнопка resume); finished/ek_partial (итоговая сводка + кнопки экспорта); error (ek_failed: причина из payload, retry идемпотентный).
- **Связь:** из GapExplorer после утверждения; кнопка «Открыть Debates» для открытых споров (E5, [AU-Q4]).

## 7. Экран 6 — Findings Explorer

- **Назначение:** обзор находок по 5 категориям + Unresolved с полной provenance.
- **Компоненты:** таб-вид: Additions / Confirmations / Contradictions / Current Data / Sources / **Unresolved** (шестой таб, явный); таблица находок категории (statement, trust-уровень словами, бейджи: partialOverlap, «требует refresh» по expiresAt, publishedAt); разворот находки → ProvenanceChain (gap → query → excerpt с подсветкой charSpan → источник); для Confirmations — связь с claim корпуса (сравнение бок-о-бок: claim vs statement).
- **Действия:** фильтры (round, trustLevel, validity); переход в GapDetails; для Current Data с истёкшим validityPeriod — кнопка «Refresh» (явный запрос, RefreshService); экспорт категории.
- **Данные:** ek_finding (фильтры [corpusId+category]), ek_material/ek_source (цепочка), kgd_claim.
- **States:** loading; empty на табе — «В этой категории находок нет» (+ для Unresolved пояснение «незакрытое — тоже результат»); error.
- **Связь:** Contradictions-таб → экран 7 (полные досье).

## 8. Экран 7 — Contradiction Viewer

- **Назначение:** досье споров: обе стороны, доказательства, ручное разрешение.
- **Компоненты:** список споров (scope, статус, detectorKind); разворот досье: сторона A (claim корпуса с цитатой и runId) ↔ сторона B (finding с excerpt и источником); evidence обеих сторон (sourceIds с trust-профилями словами и классами); статус (open/resolved_*); блок resolution (если есть — с источником); блок manualVerdict (визуально отделён: рамка/цвет + подпись «Решение пользователя — не факт из источников»).
- **Действия:** ручное разрешение (диалог с обязательным текстом вердикта → manualVerdict, статус resolved_manual); экспорт спора в Debates (E5, [AU-Q4], подтверждение); фильтры по статусу.
- **Данные:** ek_contradiction, ek_finding, ek_source, kgd_claim.
- **States:** loading; empty — «Открытых споров нет» (+ пояснение: это не всегда хорошо — противоречия могли быть не обнаружены); error.
- **Связь:** из Findings/Monitor; при resolved_by_date — информационный блок «обе стороны верны в своих датах».

## 9. Экран 8 — Metrics Dashboard

- **Назначение:** 12 метрик раунда/корпуса + кривая закрытия.
- **Компоненты:** сетка карточек-метрик (значение, формула-подсказка, оговорки; LLM-зависимые — с пометкой); gapClosureCurve — линейный график (cumulative closed по gap-порядку); gapTypeDistribution — гистограмма (до/после верификации); trustWeightedCoverage рядом с невзвешенной (инвариант честности); sourceCredibilityProfile — распределение классов + доля независимых кластеров; переключатель roundId.
- **Действия:** выбор раунда; экспорт метрик (в составе result-отчёта); просмотр weights (фиксированные, с пояснением «конвенция, не измерение»).
- **Данные:** ek_metrics, ek_round.
- **States:** loading; empty — «Метрики появятся после первого раунда»; error.
- **Связь:** из ResearchMonitor (по завершении) и KgdDashboard.

## 10. Матрица «экран → таблицы → события»

| Экран | Читает | Подписан на события |
|---|---|---|
| 1 KgdDashboard | kgd_corpus, kgd_coverage, ek_round, kgd_cycle_diff | kgd:corpus_registered, kgd:analysis_*, kgd:cycle_* |
| 2 CoverageDiscoveryScreen [v1.1] — таб A | kgd_coverage (aspects+origin), kgd_claim, kgd_aspect_lineage | kgd:coverage_built |
| 2 — таб B | ek_discovery, kgd_unanswered, kgd_gap (ST-6) | kgd:discovery_*, kgd:adversarial_completed, kgd:unanswered_* |
| 2 — таб C | kgd_coverage (discoveryConfidence/knownUnknowns), kgd_cycle_diff, kgd_gap.repeatedInCycles | kgd:discovery_confidence_changed, kgd:cycle_gate_reached, kgd:cycle_stopped |
| 3 GapExplorer | kgd_gap (включая evidenceSources), kgd_unanswered (конвертация) | kgd:analysis_completed, kgd:unanswered_status_changed |
| 4 GapDetails | getGapChain, kgd_gap | ek:gap_* |
| 5 ResearchMonitor | ek_round, kgd_gap, kgd_cycle_diff (гейт) | все ek:*, kgd:discovery_*, kgd:cycle_gate_reached, kgd:cycle_stopped |
| 6 FindingsExplorer | ek_finding, ek_material, ek_source, kgd_claim | ek:finding_created |
| 7 ContradictionViewer | ek_contradiction, ek_finding, ek_source | ek:contradiction_* |
| 8 MetricsDashboard | ek_metrics, ek_round, ek_discovery (discovery-метрики [v1.1]) | ek:round_finished, kgd:cycle_stopped |

## 11. Требования к реализации (для coding agent)

- Экранные компоненты — функциональные React-компоненты; данные — `liveQuery` (Dexie) через хуки; никакого дублирования данных в Zustand.
- Все действия, меняющие данные, — через сервисы из DI (не прямые записи в Store из UI); UI только отображает и инициирует.
- Текст user-facing — язык пользователя ОС; термины глоссария [SRC §3.1] не переводить в синонимы.
- Loading/empty/error — обязательны для каждого экрана и каждого таба (проверяется UI-тестами, TESTING_SPEC UI-K*, UI-K11 [v1.1]).
- Доступность: навигация клавиатурой по таблицам; контраст цветовой шкалы покрытия не единственный носитель информации (дублируется числом).
- **[v1.1] Запрещённые UI-формулировки (K-E9, проверяется UI-K11):** «тема изучена полностью», «полнота знаний X%», «корпус полный», «COMPLETE». Допустимые: «покрытие диагностированных пробелов X%», «обнаружение направлений: high/medium/low (с обоснованием)», «в пределах доступных методов обнаружения», «карта известных системе аспектов». Гейт-диалог и стоп-причины — только из enum CC §8.3.
