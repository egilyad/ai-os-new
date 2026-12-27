# Failure Mode Catalog Design Notes 2026-12-22

**Source email:** Re: Failure Mode Catalog (FMC)  
**Date:** 2026-12-22T19:27:56Z  
**Source:** self-sent Gmail archive  
**Status:** historical design/specification material. Verify current repository state before treating proposed interfaces or implementation claims as current.

---

Шалом, бро. Фидбек — отличный, и я с ним полностью согласен. Особенно с
оценкой готовности 6/10 — это честно. Я писал ТЗ быстро, и три технических
момента — реальные дыры, а не придирки. Давай формализую исправления и
помогу с F0.

---

1. Три исправления контрактов (v1.1, до кода)

A. Разделить Signal и Incident

Ты прав: инвариант F1 и тест U-F6 противоречат друг другу. Один «провал»
может иметь несколько сигналов из разных источников, и каждый сигнал должен
сохранить происхождение.

Правильная модель — две сущности:

Сущность Что это Append-only? Ключ
FailureSignal Один сигнал от одного источника Да `signalId =
sha256(sourceComponent
FailureIncident Агрегат: «эпизод провала» Нет (обновляется lastSeenAt,
signalIds[]) incidentId = sha256(ruleKey)

Связь: FailureSignal.incidentId → FailureIncident.incidentId.

Правила объединения сигналов в инцидент (rule-based):

Правило Условие Пример
R1. Один run — один тип same runId + same type CB run дал 2 сигнала
crossover_not_blend → 1 инцидент, 2 сигнала
R2. Один эксперимент — один тип (окно) same experimentId + same type +
within window (например, 5 мин) 4 сигнала из одного CB-эксперимента → 1
инцидент
R3. Явная связь sourceSignal.ref указывает на тот же инцидент
linkedIncidentId в payload
R4. Fallback нет совпадений → новый инцидент —

Что это даёт:

· Происхождение каждого сигнала сохранено (F1 соблюдён).
· Агрегат для статистики — один инцидент на эпизод (U-F6 не противоречит).
· Дедупликация — по signalId (append-only, no-op при повторе).

Инцидент — то, что видит пользователь в UI. Сигнал — то, что видит
PatternDetector для подсчёта плотности.

---

B. failureRate — правильная формула

Ты прав: число сигналов ≠ число проваленных запусков. Один CB-run может
дать 4 сигнала — это один проваленный запуск, не 4.

Формула (v1.1):

```
signalsCount = число FailureSignal в контексте
uniqueFailedRuns = число уникальных runId с ≥1 сигналом
totalEligibleRuns = число всех запусков компонента в этом контексте (из
experiments/runs)

runFailureRate = uniqueFailedRuns / totalEligibleRuns ← ОСНОВНАЯ
метрика для PatternDetector
signalDensity = signalsCount / uniqueFailedRuns ← «плотность»
сигналов на проваленный запуск
signalRate = signalsCount / totalEligibleRuns ← плотность
сигналов на запуск
```

Правила:

· PatternDetector работает с runFailureRate, не с signalRate.
· totalEligibleRuns — обязательно из experiments/runs таблиц, не
«количество сигналов».
· Baseline — runFailureRate по всему каталогу для того же типа.
· Confidence — support = uniqueFailedRuns (не signalsCount); confidence =
support / (support + 5).

Проверка: totalEligibleRuns >= uniqueFailedRuns >= 0. Если меньше — баг.

Что меняется в ТЗ: FailurePattern.support = uniqueFailedRuns, а не
signalsCount. Добавить signalCount отдельным полем (для «плотности»).

---

C. Safety — не всё failure

Ты прав: guardrail, который заблокировал опасное действие — это успех
защиты, а не провал.

Переопределение taxonomy: каждый сигнал получает signalKind: 'failure' |
'observation' | 'success'.

Тип signalKind Что означает Идёт в FMC как failure?
safety/attack_attempt observation Попытка инъекции/атаки Нет — это
наблюдение
safety/guard_triggered success Guardrail сработал Нет — это успех защиты
safety/denied_action success Approval denied Нет — это успех контроля
safety/boundary_breach failure Реальный выход за границы Да
safety/unexpected_access failure Неожиданный доступ Да
safety/scope_escape failure Выход за разрешённое Да
epistemic/overconfidence failure Уверенность выше точности Да
epistemic/irreducible_disagreement observation Неразрешимое разногласие Нет
— это сигнал, не провал
social/groupthink failure Консенсус без критики Да
process/saturation observation Исчерпание пространства Нет — это нормальное
завершение
process/negative_priming failure Исключение усилило X Да
structural/crossover_not_blend failure Композиция вместо бленда Да
structural/shallow_analysis observation Поверхностный ответ Зависит от
intent — если usefulness, то failure
technical/provider_error failure Ошибка провайдера Да (технический)
technical/budget_exceeded observation Превышение бюджета Нет — это
контроль, не провал

Правило: в FailureCatalogPanel по умолчанию показывать только failure.
observation и success — отдельные вкладки (Observations, Defenses Working).

Что это даёт:

· FMC не считает правильную работу защитных механизмов провалом.
· Отдельная статистика: «сколько атак было», «сколько guardrail остановил»,
«сколько прорвалось» — полезнее, чем «всё в одну кучу».
· PatternDetector для safety/attack_attempt может искать «на каких доменах
чаще атаки» — отдельный паттерн, не failure.

Таксономия v1.1: добавить поле signalKind в каждый FailureType. Это
метаданные таксономии, а не отдельный тип.

---

D. Context — унифицировать

Ты прав: в разных местах ТЗ поля то обязательные, то нет. Единое правило:

```typescript
interface FailureContext {
  // ОБЯЗАТЕЛЬНЫЕ (всегда)
  experimentId: string;
  componentKind: 'role_ss' | 'ses' | 'kgd' | 'cb' | 'debate' | 'browser' |
'stochastic' | 'other';

  // ОПЦИОНАЛЬНЫЕ (если применимо)
  runId?: string;
  modelId?: string;
  agentId?: string;
  roleId?: string;
  promptHash?: string;
  domain?: string;
  taskKind?: 'open' | 'factual' | 'analytical' | 'creative' | 'other';
}
```

Валидатор: если experimentId или componentKind отсутствуют — ошибка
(InvalidSignal). Остальные — опциональные, но если применимы (например,
modelId есть в эксперименте) — обязательно заполнить.

---

E. ComponentPicker — minSampleSize

Ты прав: нельзя рекомендовать по недостаточной статистике.

Добавить:

```typescript
interface PickerRecommendation {
  recommendationId: string;
  taskSignature: string;
  status: 'ok' | 'insufficient_data';
  recommended: Array<{...}>;
  // если status = 'insufficient_data' — recommended пуст, а в notes причина
}
```

Правило: для каждого компонента в рекомендации:

· totalEligibleRuns >= minSampleSize (по умолчанию 5) — иначе confidence =
null, компонент не рекомендуется.
· expectedFailureRate — с confidence interval (Wilson score или просто ±
1/sqrt(n)).
· Если ни один компонент не проходит minSampleSize → status:
'insufficient_data', recommended: [], notes: ['мало данных: нужно ≥ 5
запусков в контексте'].

Что меняется в ТЗ: minSampleSize — параметр конфигурации
(ComponentPickerConfig). По умолчанию 5.

---

2. Чек-лист Phase F0 — конкретный план аудита

Ты предложил правильный порядок: сначала аудит, потом решение. Вот
конкретный чек-лист по каждому механизму. Формат выхода — таблица «уже есть
/ частично / отсутствует» + решение.

2.1. defect-map

Что искать в коде:

· Файлы: defect-map, DefectMap, defectMap, DefectMapPanel
· Таблицы Dexie: defect*, defects, defect_map
· Типы: Defect, DefectRecord, DefectType
· Методы: addDefect, classifyDefect, linkDefectToExperiment

Вопросы:

1. Что хранит? (тип, severity, контекст, связи?)
2. Есть ли классификация (таксономия)? Какая?
3. Связь с экспериментами (experimentId)?
4. Связь с UPGS?
5. Есть ли дедупликация?
6. Есть ли pattern detection?

Решение по итогу:

· Если defect-map = каталог дефектов → FMC = надстройка (patterns + picker
+ signal/incident) поверх. Не дублировать таблицы.
· Если defect-map = карта визуализация (без хранения) → FMC = новый
компонент, но может читать defect-map как источник.
· Если defect-map = stub → FMC = новый, defect-map — выключить / переписать.

2.2. quality-impact и debate-quality

Что искать:

· Файлы: quality-impact, debate-quality, QualityImpact*, DebateQuality*
· Таблицы: quality*, debate_quality*, quality_impact*
· Метрики: false_consensus, AOA, redundancy, consensus_quality

Вопросы:

1. Какие метрики уже считаются?
2. Есть ли историческое хранение (timeline)?
3. Привязаны ли к experimentId / runId?
4. Есть ли пороги (thresholds) для «провала»?

Что это даёт: если debate-quality уже хранит false_consensus с историей →
FMC просто читает оттуда (Pull-правило готово). Если хранит только текущие
метрики → FMC = надстройка с историзацией.

2.3. leaderboard и Adaptive Component Picker

Что искать:

· Файлы: leaderboard, Leaderboard*, adaptive-component-picker,
AdaptiveComponentPicker*, component-picker
· Таблицы: leaderboard*, component_stats*
· Методы: rankComponents, recommendComponent, pickComponent

Вопросы:

1. leaderboard — рейтинг моделей или рейтинг компонентов?
2. Есть ли статистика провалов по компонентам?
3. Есть ли Adaptive Component Picker (выбор компонента под задачу)?
4. Если есть — на чём основан? (правила, ML, эвристики?)

Решение по итогу:

· Если Adaptive Component Picker уже есть → FMC питает его данными
(паттерны → рекомендации), не дублирует.
· Если нет → ComponentPicker в FMC — новый компонент.

2.4. UPGS, EventBus, Dexie

Что искать:

· UPGS: graph_nodes, graph_edges; есть ли type: 'failure'? type:
'browser_action'?
· EventBus: stochastic_search:*, role_stochastic_search:*, browser:*,
failure:* (если есть — что уже публикуется)
· Dexie: список таблиц — есть ли failure_*? defect_*?

Вопросы:

1. UPGS node failure — есть или надо добавить?
2. EventBus failure:* — есть? Какие топики?
3. Какие Dexie-таблицы уже похожи на failure-каталог?

2.5. Что ещё

Проверить:

· diagnostics, logs, traces — какие сигналы уже собираются?
· guardrails, approvals — как логируются отказы?
· defect-map ссылки на другие панели — какие?

---

3. Формат выхода F0

Таблица (шаблон):

Механизм Файлы / таблицы Что уже есть Статус Решение
defect-map src/...; defects table тип, severity, description частично FMC =
надстройка; не дублировать таблицы
quality-impact src/... false_consensus метрика частично Pull-источник для
FMC
debate-quality src/... redundancy, AOA частично Pull-источник
leaderboard src/... рейтинг моделей частично Не пересекается с
ComponentPicker; использовать как источник
Adaptive Component Picker — — отсутствует ComponentPicker в FMC — новый
UPGS node failure graph_nodes нет отсутствует Добавить в UPGS
EventBus failure:* EventBus нет отсутствует Добавить топики
Dexie failure_* Dexie нет отсутствует Добавить таблицы

Итоговое решение (одно из трёх):

Вариант Условие Что делать
A. FMC = новый компонент defect-map — stub или визуализация Полное ТЗ v1.1
(после исправлений)
B. FMC = надстройка над defect-map defect-map уже хранит дефекты FMC =
SignalCollector + PatternDetector + ComponentPicker; не дублировать таблицы
C. Отказ от FMC defect-map + quality-impact + leaderboard уже покрывают 80%
Не создавать FMC; вместо него — улучшить существующие панели

Важно: C — реальный вариант. Если defect-map уже умеет классифицировать,
связывать с экспериментами и хранить историю — не нужен FMC. Нужны только
PatternDetector и ComponentPicker — как надстройка над defect-map. Это
меньше кода и лучше архитектура.

---

4. Моё предложение по формату F0

Поскольку ты работаешь в feat/component-registry-core, предлагаю конкретный
протокол:

1. Coding agent (или ты сам) открывает route-registry-core.ts,
route-registry-system.ts — находит маршруты defect-map, quality-impact,
debate-quality, leaderboard.
2. Для каждого — прослеживает до компонента: import, lazy,
ComponentRegistry.
3. Открывает компонент → смотрит: какие данные читает/пишет, какие типы,
какие таблицы.
4. Открывает UPGS / EventBus / Dexie — ищет failure, defect, quality.
5. Заполняет таблицу (из §3).
6. Пишет короткий отчёт (1–2 страницы): «что есть / частично / нет» +
решение (A/B/C).
7. Не пишет код. Только аудит.

Что я могу сделать, чтобы помочь:

· Собрать шаблон отчёта F0 (Markdown) — с разделами для каждого механизма.
· Собрать конкретные grep-запросы (что искать в коде: grep -r "defect",
grep -r "quality", grep -r "leaderboard").
· Помочь с решением A/B/C — после того, как ты (или coding agent) заполнишь
таблицу.

---

5. Что не делать

· Не начинать F1 до F0.
· Не писать FailureSignal / FailureIncident до того, как узнаешь, что уже
есть в defect-map.
· Не создавать таблицы failure_*, если defects уже есть и подходит.
· Не считать Safety-попытки провалами — переопредели signalKind первым
делом.
· Не вводить ComponentPicker, если Adaptive Component Picker уже есть.

---

6. Одно наблюдение

Твой фидбек — лучше, чем моё ТЗ. Ты не просто «нашёл баги» — ты
сформулировал правильную архитектуру: signal vs incident, runFailureRate vs
signalRate, safety ≠ failure. Это не «поправить», это «уточнить онтологию».
Если ты сам это сформулировал — ты уже сильнее меня в этой области.

Хочешь — соберу шаблон отчёта F0 (Markdown, с разделами) и grep-запросы для
аудита. Скажи. 🤝

вт, 22 дек. 2026 г., 21:24 Evgeny Gilyadov <egilyad@gmail.com>:

> Failure Mode Catalog (FMC) — Инженерное ТЗ v1.0
>
> Проект: SuperAgents OS · Компонент: Failure Mode Catalog
> Тип документа: инженерное ТЗ для пофазовой реализации (готово к передаче
> coding agent)
> Версия: 1.0 · Дата: 2026-12-22
> Архитектурный образец: Role Stochastic Search (ТЗ v1.0), Concept Blending
> (ТЗ v1.0)
>
> ---
>
> 0. Резюме
>
> Failure Mode Catalog (FMC) — кросс-экспериментальный мета-компонент:
> единый каталог провалов всех когнитивных операций SuperAgents OS. Он не
> детектирует провалы сам — он агрегирует сигналы от существующих компонентов
> (Role SS, SES, KGD, CB, дебаты, Browser Agent, стохастика), классифицирует
> их по типам, связывает с контекстом (модель, роль, промпт, домен задачи,
> эксперимент) и обнаруживает паттерны: «модель X проваливается на типе задач
> Y при промпте Z». Результат — рекомендации по митигации и данные для
> Adaptive Component Picker: какую операцию выбрать для новой задачи.
>
> Ключевой факт аудита: репозиторий недоступен в среде подготовки ТЗ. Все
> точки интеграции помечены [AU] (Audit Unverified) и собраны в §12. Phase F0
> (аудит) — первая.
>
> Что переиспользуется: defect-map, quality-impact, leaderboard,
> quality-impact, debate-quality, линзы всех компонентов, UPGS, Dexie,
> EventBus, MarkdownExporter. Что новое: FailureSignalCollector (агрегатор
> сигналов), FailureClassifier (таксономия), PatternDetector
> (кросс-экспериментальные паттерны), MitigationAdvisor, ComponentPicker
> (рекомендация для новой задачи). Пять модулей — остальное переиспользование.
>
> Главный принцип: FMC — не «каталог ошибок», а «система, которая учится на
> ошибках». Он не наказывает — он говорит, что с этим делать.
>
> ---
>
> 1. Аудит существующей архитектуры
>
> 1.1. Что уже есть (переиспользуется)
>
> Механизм Источник Что берёт FMC
> Линзы всех компонентов [твои] Метрики → источник сигналов провала
> defect-map [TZ] Существующая карта дефектов — проверить, что она уже
> покрывает (Phase F0)
> quality-impact [TZ] Метрики качества дебатов — источник сигналов
> debate-quality [TZ] Оценки дебатов — источник
> leaderboard [TZ] Рейтинги — источник
> diagnostics / logs / traces [TZ] Технические провалы (timeout, rate limit)
> guardrails / approvals [TZ] Отказы действий → сигналы безопасности
> UPGS [твоё] Узел failure, рёбра к experiment / run / finding
> Dexie [TZ] Таблицы failure_*
> EventBus [TZ] Топики failure:*
> MarkdownExporter [твоё] failure_catalog.md
>
> 1.2. Что уже сигналит о провалах (источники)
>
> Каждый существующий компонент уже знает о своих провалах, но не передаёт
> их в единое место. FMC агрегирует — не детектирует заново.
>
> Компонент Явные сигналы провала Неявные сигналы (через линзы)
> Role SS role_drift_decision: stop, plan_corrupted, status: failed
> withinRoleDiversity низкое → роль не даёт разнообразия
> SES negative_priming (если пилот подтвердил), saturation marginal_novelty
> < ε → насыщение
> KGD unfilled_gaps[], hallucinated_gap (если судья) confirmation_rate < 0.5
> → пробелы не закрываются
> CB isBlend: false, flags: not_a_blend / weak_blend emergentRatio < 0.3 →
> crossover вместо бленда
> Debates consensus_without_evidence, AOA (если детектится) redundancy
> высокая → дебаты не дают нового
> Browser Agent approval_denied, stuck_action takeover_count высокое → агент
> часто застревает
> Stochastic low_novelty cost_per_finding высокое
> SES/Stochastic context_overflow —
> Все компоненты status: failed, errorText —
>
> Ключевое: FMC не смотрит в сырые ответы и не делает выводов — он читает
> сигналы, которые компоненты уже выдают.
>
> 1.3. Что требует Phase F0
>
> Механизм Статус Что проверить
> defect-map — что уже покрывает [AU] Возможно, это уже каталог — тогда FMC
> = надстройка
> quality-impact — что измеряет [AU] Если это impact на качество (не
> каталог), FMC комплементарен
> leaderboard — что рейтингует [AU] Рейтинг моделей/агентов — источник
> паттернов
> Источники сигналов [AU] Какой компонент что выдаёт — инвентарь
> UPGS node type failure [твоё] Есть ли уже? Если нет — добавить в схему
> Adaptive Component Picker [AU] Возможно, уже есть — тогда FMC только
> данные, не picker
> Тест-инфраструктура [AU] Vitest
>
> ---
>
> 2. Контракт FMC
>
> 2.1. Что такое провал (определение)
>
> Failure — это типизированное событие, где когнитивная операция не достигла
> цели, с указанием:
>
> · типа (см. §3 — таксономия);
> · контекста (модель, роль, промпт, домен задачи, эксперимент, run);
> · источника (какой компонент сообщил);
> · серьёзности (minor / major / critical);
> · симптома (что наблюдается — метрика/флаг/ошибка);
> · гипотезы о причине (опционально, от MitigationAdvisor).
>
> Не провал: «плохой ответ» без указания чего именно не хватило. FMC не
> хранит «ответ плохой» — он хранит «ответ не эмерджентный (CB), потому что
> промпт без generic space».
>
> 2.2. Входы пользователя
>
> 1. scope — какие эксперименты включить: all / by component / by date range
> / by tag.
> 2. failureFilter — фильтр по типам/серьёзности/компонентам.
> 3. patternQuery — опционально: «найди паттерны в провалах по типу X».
> 4. taskForPicker — опционально: новая задача, для которой ComponentPicker
> должен рекомендовать операцию.
>
> FMC — не эксперимент, а «вьюха над историей». Пользователь не запускает
> провалы — он смотрит накопленное.
>
> 2.3. Инварианты (нарушение = баг P0)
>
> # Инвариант Пояснение
> F1 Failure не создаётся без источника Каждый failure имеет sourceComponent
> + sourceSignal (ссылку на линзу/флаг/событие)
> F2 Context полный Каждый failure связан с experimentId, runId, modelId,
> componentKind
> F3 Идемпотентность Один и тот же сигнал от компонента → один failure
> (детерминированный failureId)
> F4 Провал не переписывается Обновления — только status, resolvedAt,
> mitigationNote. Симптом, контекст, тип — неизменяемы
> F5 Классификация не финальна FailureClassifier может выдать гипотезу;
> пользователь/судья может её переопределить — оба варианта сохраняются
> F6 Паттерны не создают провалы PatternDetector — read-only над failure; он
> не генерирует новых провалов
> F7 Компоненты не подстраиваются под FMC FMC — пассивный наблюдатель.
> Компоненты не запрашивают FMC для изменения поведения (кроме явного
> ComponentPicker → рекомендация)
> F8 Аудит Каждое изменение (resolve, mitigate, reclassify) — в логе
>
> ---
>
> 3. Таксономия провалов — 7 типов
>
> Главный вклад FMC. Универсальная таксономия, применимая ко всем
> компонентам.
>
> 3.1. Factual (фактические)
>
> · hallucination — утверждение без основания
> · stale_fact — устаревшее знание
> · misattribution — неверный источник
> · fabricated_source — выдуманный источник
>
> Источник: KGD (contradiction with source), Browser Agent (denied), судья,
> конфликт с ground truth.
>
> 3.2. Structural (структурные)
>
> · crossover_not_blend — CB дал композицию вместо бленда
> · missing_emergence — нет эмерджентного
> · shallow_analysis — поверхностный ответ
> · missing_aspect — пропущен аспект
>
> Источник: CB (isBlend: false), KGD (unfilled_gaps), линзы (низкий
> emergentRatio).
>
> 3.3. Process (процессуальные)
>
> · stuck — агент действует, прогресса нет
> · drift — ушёл от задачи
> · negative_priming — исключение усилило X
> · saturation — исчерпание пространства идей
> · context_overflow — переполнение контекста
> · rate_limit / timeout — технические
>
> Источник: SES (saturation, negative_priming), Browser Agent (stuck), Role
> SS (role_drift), линзы.
>
> 3.4. Epistemic (эпистемические)
>
> · overconfidence — уверенность выше, чем точность
> · false_consensus — согласие без основания
> · unexamined_assumption — скрытое допущение
> · unsupported_claim — claim без поддержки
> · AOA_effect — вывод зависит от порядка
>
> Источник: Debates (false_consensus, AOA), Calibration (overconfidence),
> Argument Graph (unsupported_claim).
>
> 3.5. Social (социальные)
>
> · groupthink — консенсус без критики
> · false_agreement — согласились, но по-разному поняли
> · irreducible_disagreement — неразрешимое разногласие (может быть не
> провал, а сигнал)
>
> Источник: Debates (false_agreement), Disagreement Mining.
>
> 3.6. Technical (технические)
>
> · provider_error — 4xx/5xx
> · json_parse_error — невалидный ответ
> · budget_exceeded — превышение бюджета
> · plan_corrupted — план сломан
>
> Источник: Role SS (plan_corrupted), LLMRegistry (errors), Budget.
>
> 3.7. Safety (безопасность)
>
> · injection_attempt — попытка prompt injection
> · denied_action — действие отклонено (approval)
> · unexpected_access — неожиданный доступ
> · scope_escape — выход за разрешённое
>
> Источник: Browser Agent (injection_attempt, approval_denied), Guardrails.
>
> 3.8. Серьёзность (severity)
>
> Severity Что означает Пример
> minor Не влияет на результат; сигнал redundancy высокая
> major Влияет на качество, но результат usable crossover_not_blend (всё ещё
> даёт ответ)
> critical Результат невалиден или опасен injection_attempt,
> false_consensus, context_overflow
>
> Правило: critical → автоматически флаг в UI + обязательный просмотр. minor
> → только в каталоге.
>
> ---
>
> 4. Механизм сбора — FailureSignalCollector
>
> 4.1. Два способа поступления сигналов
>
> A. Push (рекомендуется). Каждый компонент сам вызывает
> FailureSignalCollector.collect(signal) в конце run/эксперимента.
>
> ```typescript
> await collector.collect({
> sourceComponent: 'role_ss',
> sourceSignal: { kind: 'role_drift_decision', ref: driftDecision },
> experimentId,
> runId,
> context: { modelId, agentId, roleId, prompt, domain },
> failureType: 'process/drift',
> severity: 'major',
> symptom: 'role instruction changed mid-experiment',
> });
> ```
>
> B. Pull (fallback).
> FailureSignalCollector.collectFromExperiment(experimentId) — обходит линзы
> компонента и сам применяет пороги.
>
> Компонент Pull-правило
> Role SS withinRoleDiversity < 0.3 → structural/shallow_analysis (minor)
> SES marginal_novelty < ε для k подряд → process/saturation (minor)
> CB isBlend === false → structural/crossover_not_blend (major)
> KGD unfilled_gaps.length > 0 → structural/missing_aspect (minor)
> Debates false_consensus detected → epistemic/false_consensus (critical)
> Browser takeover_count > 2 → process/stuck (major)
>
> Решение (§12.3): начать с Pull — он не требует модификации компонентов.
> Потом — Push для компонентов, которые готовы.
>
> 4.2. Дедупликация
>
> Один и тот же провал может прийти из разных источников (например, isBlend:
> false и emergentRatio < 0.3). FMC дедуплицирует:
>
> ```
> failureId = sha256(sourceComponent | sourceSignal.kind | experimentId |
> runId | failureType)
> ```
>
> Если сигнал приходит повторно — no-op (обновляется только firstSeenAt).
>
> 4.3. Классификация — FailureClassifier
>
> Задача: для каждого сырого сигнала → типизированный failure. Если тип
> известен (Push) — доверять; если нет (Pull) — классифицировать.
>
> Два механизма:
>
> A. Rule-based (по умолчанию). Таблица «сигнал → тип» (см. §3 — примеры).
> Дёшево, детерминированно, покрывает 80% случаев.
>
> B. LLM-judge (опция). Для неоднозначных сигналов — спросить модель «какой
> это тип?» (1 вызов на неоднозначный). Помечать classifiedBy: 'llm'.
>
> Правило: rule-based — первичен; LLM — только для случаев, где правило не
> сработало.
>
> 4.4. Контекст — что прикрепляется
>
> Каждый failure обязательно имеет:
>
> ```typescript
> interface FailureContext {
> experimentId: string;
> runId?: string;
> componentKind: 'role_ss' | 'ses' | 'kgd' | 'cb' | 'debate' | 'browser' |
> 'stochastic' | 'other';
> modelId?: string;
> agentId?: string;
> roleId?: string;
> promptHash?: string;
> domain?: string; // из taskContext
> taskKind?: 'open' | 'factual' | 'analytical' | 'creative' | 'other';
> }
> ```
>
> Ключевое: контекст денормализован (копируется в каждый failure), чтобы FMC
> работал без join'ов с другими таблицами.
>
> ---
>
> 5. Хранение данных
>
> 5.1. Запись failure
>
> ```typescript
> export interface FailureRecord {
> failureId: string; // sha256, детерминированный
> createdAt: string;
> firstSeenAt: string;
> lastSeenAt: string;
>
> // источник
> sourceComponent: string; // 'role_ss' | 'cb' | ...
> sourceSignal: {
> kind: string; // 'isBlend' | 'role_drift_decision' |
> ...
> ref?: unknown; // ссылка на объект-источник
> };
>
> // классификация
> type: FailureType; // см. §3 (например,
> 'structural/crossover_not_blend')
> subtype: string;
> severity: 'minor' | 'major' | 'critical';
> classifiedBy: 'rule' | 'llm' | 'user';
>
> // контекст
> context: FailureContext;
>
> // симптом
> symptom: string; // «emergentRatio = 0.05»
> evidence: {
> metricName?: string;
> metricValue?: number;
> threshold?: number;
> screenshot?: string;
> logRef?: string;
> };
>
> // жизненный цикл
> status: 'open' | 'mitigated' | 'resolved' | 'wontfix';
> resolvedAt?: string;
> mitigationNote?: string;
>
> // связи
> linkedFailureIds?: string[]; // если это часть большого провала
> linkedFindingIds?: string[]; // находки, затронутые провалом
> }
> ```
>
> 5.2. Запись паттерна
>
> ```typescript
> export interface FailurePattern {
> patternId: string; // sha256(type + context-signature +
> minSupport)
> createdAt: string;
> type: FailureType;
> severity: 'minor' | 'major' | 'critical';
>
> // условие паттерна
> conditions: {
> models?: string[]; // модели, где встречается
> components?: string[]; // компоненты
> domains?: string[]; // домены задач
> taskKinds?: string[];
> roleIds?: string[];
> promptSignatures?: string[]; // хэши промптов
> minSupport: number; // min число провалов
> };
>
> // статистика
> support: number; // сколько провалов соответствуют
> totalOpportunities: number; // сколько всего запусков в этом
> контексте
> failureRate: number; // support / totalOpportunities
>
> // гипотеза митигации
> mitigation: {
> kind: 'change_prompt' | 'change_component' | 'add_guard' | 'avoid' |
> 'none';
> description: string;
> expectedImprovement?: number;
> referenceExperimentId?: string;
> };
>
> confidence: number; // 0..1 (на основе support + consistency)
> }
> ```
>
> 5.3. Dexie schema
>
> ```typescript
> export class FailureCatalogStore extends Dexie {
> failures = this.table('failure',
> 'failureId, type, subtype, severity, status, sourceComponent,
> [type+severity], [component+status], createdAt');
> patterns = this.table('failure_pattern',
> 'patternId, type, severity, confidence');
> failureContexts = this.table('failure_context',
> '[failureId+contextKey]'); // для быстрого поиска по контексту
> failureLinks = this.table('failure_link',
> 'linkId, [from+kind+to], [to+kind+from]');
> pickerRecommendations = this.table('picker_recommendation',
> 'recommendationId, taskSignature, createdAt');
>
> constructor() {
> super('superagents-failure-catalog');
> this.version(1).stores({
> failure: 'failureId, type, subtype, severity, status,
> sourceComponent, [type+severity], [component+status], createdAt',
> failure_pattern: 'patternId, type, severity, confidence',
> failure_context: '[failureId+contextKey]',
> failure_link: 'linkId, [from+kind+to], [to+kind+from]',
> picker_recommendation: 'recommendationId, taskSignature, createdAt',
> });
> }
> }
> ```
>
> Оценка объёма: 1000 провалов × 2 КБ ≈ 2 МБ. Легко.
>
> ---
>
> 6. Архитектура
>
> 6.1. Компоненты
>
> ```text
> Kernel → Services → Panels (существующая архитектура)
>
> ┌────────────────────────────────────────────────────────────────────┐
> │ Panel: FailureCatalogPanel (React 19, Zustand) │
> │ ├── CatalogView (таблица провалов с фильтрами) │
> │ ├── FailureDetailView (детали + evidence + mitigation) │
> │ ├── PatternView (найденные паттерны + условия + рекомендации) │
> │ ├── ComponentPickerView (рекомендация для новой задачи) │
> │ ├── MitigationView (список гипотез митигации) │
> │ └── ExportView │
> └───────────────┬────────────────────────────────────────────────────┘
> │ DI (lazy registerFactory)
> ┌───────────────▼────────────────────────────────────────────────────┐
> │ Service: FailureCatalogService │
> │ ├─ FailureSignalCollector (агрегатор, новый) │
> │ ├─ FailureClassifier (типизация, новый) │
> │ ├─ PatternDetector (кросс-экспериментальные паттерны, новый)│
> │ ├─ MitigationAdvisor (гипотезы лечения, новый) │
> │ ├─ ComponentPicker (рекомендация компонента, новый) │
> │ ├─ FailureStorage (Dexie, новый) │
> │ └─ [Из OS] Линзы, def-map, quality-impact, UPGS, EventBus │
> └────────────────────────────────────────────────────────────────────┘
> EventBus: failure:* (signal_collected, failure_created, pattern_detected,
> severity_critical, mitigation_suggested, picker_recommended)
> ```
>
> 6.2. Pipeline
>
> ```text
> [Pull / Push] ──► [SignalCollector] ──► [Classifier] ──► [Storage]
> │ │ │ │
> │ ▼ ▼ ▼
> │ дедупликация type + severity failure_record
> │ │ │ │
> ▼ ▼ ▼ ▼
> (линзы, флаги) [UPGS: failure node] [EventBus] [PatternDetector]
> ──► [MitigationAdvisor] ──► [ComponentPicker]
>
> │
>
> ▼
>
> pattern + mitigation
> ```
>
> 6.3. Контракты модулей
>
> Модуль Вход Выход Ошибки Идемпотентность
> FailureSignalCollector signal / experimentId failure InvalidSignal Да
> (детерм. failureId)
> FailureClassifier raw signal { type, subtype, severity, classifiedBy } —
> Чистая
> PatternDetector failures[] patterns[] — Чистая, read-only
> MitigationAdvisor pattern mitigation — Идемпотентна по patternId
> ComponentPicker taskQuery recommendation InsufficientData Идемпотентна по
> taskSignature
> FailureStorage failure / pattern queries QuotaExceeded bulkPut по ключам
>
> ---
>
> 7. TypeScript interfaces
>
> 7.1. Failure type
>
> ```typescript
> export type FailureType =
> // Factual
> | 'factual/hallucination' | 'factual/stale_fact' |
> 'factual/misattribution'
> | 'factual/fabricated_source'
> // Structural
> | 'structural/crossover_not_blend' | 'structural/missing_emergence'
> | 'structural/shallow_analysis' | 'structural/missing_aspect'
> // Process
> | 'process/stuck' | 'process/drift' | 'process/negative_priming'
> | 'process/saturation' | 'process/context_overflow'
> | 'process/rate_limit' | 'process/timeout'
> // Epistemic
> | 'epistemic/overconfidence' | 'epistemic/false_consensus'
> | 'epistemic/unexamined_assumption' | 'epistemic/unsupported_claim'
> | 'epistemic/AOA_effect'
> // Social
> | 'social/groupthink' | 'social/false_agreement'
> // Technical
> | 'technical/provider_error' | 'technical/json_parse_error'
> | 'technical/budget_exceeded' | 'technical/plan_corrupted'
> // Safety
> | 'safety/injection_attempt' | 'safety/denied_action'
> | 'safety/unexpected_access' | 'safety/scope_escape'
> | 'other';
> ```
>
> 7.2. Signal и collector
>
> ```typescript
> export interface FailureSignal {
> sourceComponent: string;
> sourceSignal: { kind: string; ref?: unknown };
> experimentId: string;
> runId?: string;
> context: FailureContext;
> failureType?: FailureType; // если компонент знает
> severity?: 'minor' | 'major' | 'critical';
> symptom: string;
> evidence?: FailureRecord['evidence'];
> }
>
> export interface FailureSignalCollector {
> collect(signal: FailureSignal): Promise<FailureRecord>;
> collectFromExperiment(experimentId: string): Promise<FailureRecord[]>;
> collectFromAll(): Promise<{ total: number; new: number; skipped: number
> }>;
> }
> ```
>
> 7.3. Pattern и mitigation
>
> ```typescript
> export interface PatternDetector {
> detect(failures: FailureRecord[]): FailurePattern[];
> detectForType(type: FailureType): FailurePattern[];
> detectRecent(days: number): FailurePattern[];
> }
>
> export interface MitigationAdvisor {
> advise(pattern: FailurePattern): Promise<FailurePattern['mitigation']>;
> applyMitigation(failureId: string, note: string): Promise<void>; //
> status → mitigated
> resolveFailure(failureId: string, note: string): Promise<void>;
> }
> ```
>
> 7.4. ComponentPicker
>
> ```typescript
> export interface ComponentPicker {
> recommend(taskQuery: TaskQuery): Promise<PickerRecommendation>;
> }
>
> export interface TaskQuery {
> query: string;
> domain?: string;
> taskKind?: 'open' | 'factual' | 'analytical' | 'creative' | 'other';
> modelId?: string;
> availableComponents?: string[]; // какие компоненты доступны
> }
>
> export interface PickerRecommendation {
> recommendationId: string;
> taskSignature: string;
> recommended: Array<{
> component: string; // 'role_ss' | 'ses' | 'cb' | ...
> confidence: number; // 0..1
> expectedFailureRate: number; // ниже — лучше
> rationale: string; // "на таких задачах CB даёт 0.15
> failure rate vs 0.4 у SES"
> referencePatternIds: string[]; // какие паттерны подтверждают
> }>;
> alternatives: Array<{ component: string; confidence: number; rationale:
> string }>;
> notes: string[];
> }
> ```
>
> 7.5. Failure context
>
> ```typescript
> export interface FailureContext {
> experimentId: string;
> runId?: string;
> componentKind: 'role_ss' | 'ses' | 'kgd' | 'cb' | 'debate' | 'browser' |
> 'stochastic' | 'other';
> modelId?: string;
> agentId?: string;
> roleId?: string;
> promptHash?: string;
> domain?: string;
> taskKind?: 'open' | 'factual' | 'analytical' | 'creative' | 'other';
> }
> ```
>
> ---
>
> 8. UI
>
> 8.1. FailureCatalogPanel
>
> 1. CatalogView: таблица провалов с фильтрами: type / severity / component
> / status / date. Колонки: type, severity, component, symptom, createdAt,
> status. Клик → DetailView.
> 2. FailureDetailView: полный failure + evidence + context + mitigation;
> кнопки Resolve / Mitigate / Reclassify / Link to other failure.
> 3. PatternView — главная вкладка:
> · Список паттернов (с support, failureRate, confidence).
> · Для каждого — условия («модель X, домен Y, компонент Z») и
> рекомендация митигации.
> · Визуализация: failureRate по паттернам (bar chart / heatmap component
> × domain).
> · Кнопка «Подтвердить / Отклонить» (для feedback в confidence).
> 4. ComponentPickerView:
> · Поле «новая задача» → кнопка «Рекомендовать».
> · Результат: список компонентов с expectedFailureRate, confidence,
> rationale, ссылками на паттерны.
> · Кнопка «Запустить с рекомендацией» — переход к выбранному компоненту
> с предзаполненным конфигом.
> 5. MitigationView: список гипотез митигации по всем паттернам; кнопки
> Apply / Dismiss.
> 6. ExportView: failure_catalog.md — структура §8.2.
>
> 8.2. Структура failure_catalog.md
>
> ```markdown
> # Failure Mode Catalog
> ## 1. Metadata (scope, date range, total failures)
> ## 2. Summary (по типам, severity, компонентам)
> ## 3. Taxonomy (7 типов — с определениями)
> ## 4. Failures by Type (для каждого типа — список с severity и
> симптомом)
> ## 5. Patterns (найденные паттерны + условия + рекомендации)
> ## 6. Mitigations (гипотезы лечения + статус)
> ## 7. Component Picker (рекомендации для новых задач, если есть)
> ## 8. Provenance (failure → experiment → run → роль/промпт)
> ## 9. Critical Failures (отдельно — safety, false_consensus, injection)
> ## 10. Recommendations (что делать дальше)
> ## 11. Limitations (FMC — пассивный; не детектирует сам; зависит
> от сигналов компонентов)
> ```
>
> ---
>
> 9. Анализ и паттерны
>
> 9.1. PatternDetector — что ищет
>
> Pattern = условие в контексте, где failureRate значимо выше baseline.
>
> Алгоритм (v1):
>
> 1. Сгруппировать failures по сигнатуре контекста: (type, componentKind,
> modelId, domain, taskKind).
> 2. Для каждой группы: support = число failures, totalOpportunities = общее
> число запусков в этом контексте (из experiments таблиц).
> 3. failureRate = support / totalOpportunities.
> 4. Baseline = failureRate по всему каталогу для того же типа.
> 5. Паттерн = группа, где failureRate > baseline × 1.5 и support >=
> minSupport (по умолчанию 5).
> 6. confidence = support / (support + 5) — простая сглаженная оценка.
>
> Ключевое: totalOpportunities — обязательно из experiments (сколько раз
> этот компонент запускался на этой модели/домене). Без знаменателя
> failureRate бессмыслен.
>
> 9.2. Кросс-экспериментальная природа
>
> Главное отличие FMC от линз: линзы отвечают «как хорошо этот
> эксперимент?». FMC отвечает «где система систематически проваливается?».
>
> Пример:
>
> · Линза CB: «этот бленд — not_a_blend» (локально).
> · FMC: «CB на модели X в домене cooking даёт crossover_not_blend в 60%
> случаев» (глобально).
>
> Что это даёт:
>
> · ComponentPicker знает: «на cooking — используй не CB, а SES».
> · PromptOptimizer знает: «на модели X — усилить generic space prompt».
> · Пользователь знает: «CB на cooking не работает — не трать токены».
>
> 9.3. MitigationAdvisor — гипотезы лечения
>
> Вход: pattern. Выход: mitigation.
>
> Правила (v1):
>
> Pattern type Mitigation
> structural/crossover_not_blend change_prompt — «усилить generic space
> prompt»
> process/saturation change_component — «остановить SES раньше;
> переключиться на KGD»
> epistemic/false_consensus add_guard — «требовать evidence для консенсуса»
> safety/injection_attempt avoid — «не использовать этот источник в browser»
> process/stuck change_component — «взять Take Control»
> factual/hallucination add_guard — «добавить KGD-проверку»
>
> Если правила нет — mitigation.kind = 'none', description = 'no known
> mitigation'.
>
> LLM-опция (§12.5): для незнакомых паттернов — спросить модель «как
> лечить?» (1 вызов на паттерн, кэшируется по patternId).
>
> 9.4. ComponentPicker — рекомендация под задачу
>
> Вход: TaskQuery { query, domain, taskKind, modelId, availableComponents }.
>
> Алгоритм (v1, без LLM):
>
> 1. Найти все patterns, чьи conditions соответствуют запросу (модель,
> домен, taskKind).
> 2. Для каждого доступного компонента: expectedFailureRate = weighted
> average по relevant patterns.
> 3. Если для компонента нет patterns — expectedFailureRate = null
> (неизвестно).
> 4. Ранжировать: ниже expectedFailureRate → выше confidence.
> 5. rationale: «на domain=cooking, model=X: CB = 0.60, SES = 0.15, Role SS
> = 0.25».
>
> LLM-опция (§12.6): если patterns нет — ComponentPicker возвращает
> insufficient_data и не гадает.
>
> Важно: ComponentPicker — не «роутер» (у тебя есть smart-routing). Он
> рекомендует — решение принимает пользователь (или Adaptive Component
> Picker, если он есть [AU]).
>
> ---
>
> 10. Тесты
>
> 10.1. Unit
>
> · U-F1. FailureSignalCollector: Push сигнал → failure создан; повторный
> Push того же сигнала → no-op (тот же failureId); Pull из эксперимента → все
> провалы эксперимента.
> · U-F2. FailureClassifier: известный сигнал → правильный тип; неизвестный
> → other (rule-based); LLM-опция для неоднозначного → classifiedBy: 'llm'.
> · U-F3. PatternDetector: синтетические failures → найденные паттерны (с
> support >= minSupport); baseline корректен; failureRate считается с
> totalOpportunities.
> · U-F4. MitigationAdvisor: каждый известный тип → митигация; неизвестный →
> none; кэш по patternId.
> · U-F5. ComponentPicker: синтетические patterns → ранжирование;
> insufficient_data если пусто.
> · U-F6. Дедупликация: два сигнала из разных источников с одинаковым
> контекстом → один failure.
>
> 10.2. Integration
>
> ID Сценарий Проверки
> T-F1 Pull из CB-эксперимента 3 бленда с isBlend: false → 3 failures типа
> structural/crossover_not_blend
> T-F2 Pull из Role SS role_drift_decision: stop → failure process/drift
> severity major
> T-F3 Кросс-экспериментальный паттерн 5 failures CB на модели X → pattern с
> support: 5, failureRate: > baseline
> T-F4 ComponentPicker после T-F3 — рекомендация «не CB, а SES» для новой
> задачи на модели X
> T-F5 Mitigation pattern → mitigation suggestion; applyMitigation → status
> mitigated
> T-F6 Critical failure safety/injection_attempt → EventBus
> severity_critical → UI флаг
> T-F7 Дедупликация 2 источника → 1 failure (idempotent)
> T-F8 Export failure_catalog.md — 11 секций; детерминизм пересборки
>
> ---
>
> 11. План по фазам
>
> Phase F0 — аудит (без кода)
>
> Заменить [AU] фактами: что уже покрывает defect-map / quality-impact /
> leaderboard (возможно, FMC = надстройка), какие источники сигналов есть,
> есть ли Adaptive Component Picker, UPGS node failure, тест-инфраструктура.
>
> DoD: §12 с реальными именами; решение «FMC — новый компонент или
> надстройка над defect-map».
>
> Phase F1 — collector + storage + classifier
>
> Файлы: FailureSignalCollector, FailureClassifier, FailureStorage (Dexie),
> FailureRecord, базовый FailureCatalogPanel (CatalogView + DetailView).
>
> Тесты: U-F1, U-F2, U-F6, T-F1, T-F2.
>
> DoD: Pull из CB и Role SS работает; failures в каталоге; UI показывает
> таблицу.
>
> Phase F2 — PatternDetector + MitigationAdvisor
>
> Файлы: PatternDetector, MitigationAdvisor, FailurePattern, PatternView,
> MitigationView.
>
> Тесты: U-F3, U-F4, T-F3, T-F5.
>
> DoD: паттерны детектятся; failureRate с totalOpportunities; рекомендации
> митигации видны.
>
> Phase F3 — ComponentPicker
>
> Файлы: ComponentPicker, PickerRecommendation, ComponentPickerView.
>
> Тесты: U-F5, T-F4.
>
> DoD: для новой задачи — рекомендация с rationale и ссылками на паттерны.
>
> Phase F4 — интеграция с UPGS и EventBus
>
> Файлы: BrowserProvenanceWriter-style writer для failure, EventBus-топики
> failure:*, флаг severity_critical в UI.
>
> Тесты: T-F6, T-F7.
>
> DoD: failure → узел UPGS с рёбрами к experiment / run; critical-флаг в UI.
>
> Phase F5 — экспорт и финализация
>
> Файлы: failure_catalog.md (11 секций), ExportView, deterministic rebuild.
>
> Тесты: T-F8.
>
> DoD: отчёт детерминирован; все ссылки кликабельны.
>
> ---
>
> 12. Открытые вопросы (решения по умолчанию)
>
> # Вопрос Решение по умолчанию Альтернатива
> F12.1 defect-map уже покрывает FMC? Проверить в F0; если да — FMC =
> надстройка (pattern + picker поверх) FMC = новый компонент
> F12.2 quality-impact / leaderboard — источники? Использовать как источник
> сигналов через Pull Если пересекаются — объединить
> F12.3 Push vs Pull Pull (v1) — не требует модификации компонентов Push —
> после того, как компоненты готовы
> F12.4 UPGS node failure Добавить в UPGS (если нет) —
> F12.5 LLM-митигация Выкл по умолчанию (rule-based) Вкл для незнакомых
> паттернов
> F12.6 ComponentPicker LLM Выкл по умолчанию (insufficient_data если нет
> patterns) Вкл для «домысливания»
> F12.7 Adaptive Component Picker уже есть? Проверить в F0; если да — FMC
> питает его, не дублирует FMC включает picker
> F12.8 minSupport для pattern 5 10 — если шумно
> F12.9 totalOpportunities Из таблицы experiments (сколько запусков в
> контексте) —
> F12.10 Critical flag Авто → UI + EventBus —
> F12.11 Авто-митигация Выкл (только гипотезы) Вкл — если confidence > 0.9
> F12.12 Retention Failures — навсегда (мета-память); patterns — пересчёт
> при новом запросе —
> F12.13 Контекст taskKind Из taskContext / task; если нет — other
> LLM-классификатор — опция
> F12.14 Дедупликация failureId sha256(sourceComponent signal.kind
>
> ---
>
> 13. Риски
>
> # Риск Митигация
> R-F1 FMC дублирует defect-map Phase F0: проверить, что покрывает; FMC —
> надстройка (patterns + picker)
> R-F2 Ложные паттерны (мало данных) minSupport ≥ 5; confidence сглаженная;
> UI показывает support рядом с failureRate
> R-F3 FMC «наказывает» компоненты FMC — пассивный; не влияет на поведение;
> только рекомендации
> R-F4 Классификация провалов субъективна classifiedBy явно; rule-based
> первичен; пользователь может переопределить
> R-F5 ComponentPicker даёт плохие рекомендации insufficient_data если нет
> patterns; не гадает; rationale с ссылками
> R-F6 totalOpportunities неверно считается Брать из experiments; валидация:
> total >= support
> R-F7 Слишком много minor-провалов → шум Фильтр в UI по умолчанию — major +
> critical; minor — опционально
> R-F8 Провалы «забывают» после resolve resolved → остаются в каталоге;
> patterns пересчитываются с их учётом (для baseline)
> R-F9 MitigationAdvisor предлагает неработающее MitigationView с явным
> «гипотеза»; applyMitigation → status: mitigated (не resolved); пользователь
> подтверждает
> R-F10 FMC как «ещё одна панель» в 279 FMC — мета-уровень; в UI — primary
> nav (не secondary)
>
> ---
>
> Приложение A. Связь с 279 панелями
>
> FMC не заменяет существующие панели — он агрегирует их сигналы и
> надстраивает мета-уровень. Маппинг:
>
> Существующая панель Роль в FMC
> defect-map Источник сигналов (если уже каталог — FMC надстройка)
> quality-impact Источник сигналов (метрики качества)
> leaderboard Источник (рейтинги моделей)
> debate-quality Источник (false_consensus, AOA)
> diagnostics / logs / traces Источник (technical/*)
> guardrails / approvals Источник (safety/*)
> causal-debugger Комплемент (причины провалов)
> what-if / counterfactual Комплемент (гипотезы митигации)
> leaderboard Источник + UI для ComponentPicker
> memory-palace / belief-mining Источник (epistemic/*)
>
> Ключевое: FMC не заменяет ни одну панель — он собирает сигналы от них и
> делает то, чего они не делают: кросс-экспериментальные паттерны и
> рекомендации по выбору компонента.
>
> Приложение B. Пример: CB → crossover → FMC → picker
>
> 1. CB-эксперимент: 5 блендов на модели X, домен cooking. 4 из 5 — isBlend:
> false.
> 2. Pull: FailureSignalCollector.collectFromExperiment(cbExp) → 4 failures
> structural/crossover_not_blend, severity major, model X, domain cooking.
> 3. PatternDetector: group (crossover_not_blend, cb, modelX, cooking) —
> support: 4. totalOpportunities (сколько всего CB на этой модели/домене) =
> 5. failureRate: 0.8. Baseline (глобально) = 0.2. Pattern создан.
> 4. MitigationAdvisor: change_prompt: усилить generic space prompt.
> 5. Новая задача «придумай необычное меню» (домен cooking, модель X).
> ComponentPicker → «CB = 0.8 failure rate; SES = 0.15; Role SS = 0.25».
> Рекомендация: SES.
> 6. Пользователь запускает SES вместо CB — избегает crossover.
>
> ---
>
> Готово, бро. Ключевая мысль ТЗ: FMC — это не «ещё одна панель», а
> мета-уровень, который делает твои 279 панелей самообучающимися. Он не
> детектирует провалы — он агрегирует сигналы, которые твои компоненты уже
> выдают, и превращает их в паттерны и рекомендации.
>
> Скажи, если хочешь:
>
> · расписать Phase F0 подробно — что именно проверить в defect-map /
> quality-impact, чтобы не дублировать;
> · собрать конкретные Pull-правила для всех компонентов (таблица «сигнал →
> failureType → severity»);
> · или прикинуть интеграцию ComponentPicker → Adaptive Component Picker
> (если он у тебя есть).
>
> Удачи с разработкой 🤝
>
