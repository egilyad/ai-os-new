# CONCEPT_BLENDING_IMPLEMENTATION_SPEC_RU.md

**Техническое задание: компонент Concept Blending для SuperAgents OS**

Версия: 1.0-draft. Дата: 2026-12-17. Язык: русский. Статус: implementation-ready при условии закрытия пунктов `[AU-Q]` аудитом (см. сопроводительный документ `CONCEPT_BLENDING_REPOSITORY_AUDIT_RU.md`).

**Дисциплина маркировки (обязательна для всего документа):**
- **[VERIFIED]** — подтверждено исходным кодом SuperAgents OS. **В этом документе нет ни одного тега [VERIFIED]: исходный код недоступен (протокол проверки — аудит, раздел 1). Все такие места помечены [AU-Q] и закрываются аудитом по программе аудита, раздел 4.**
- **[PROPOSED]** — новое проектное решение, принадлежит этому компоненту (типы, файлы компонента, промпты, алгоритм).
- **[AU-Q]** — требует сверки с реальным кодом SuperAgents OS перед реализацией; в спеке указан конкретный вопрос аудита.
- **[EXPERIMENTAL]** — гипотеза, частично подкреплённая пилотным экспериментом (декабрь 2026; 4 кейса × 3 условия; артефакты в `download/experiment/`), требует экспериментальной проверки на этапе реализации (раздел 10, 16).

**Глобальное ограничение:** ни один интерфейс, путь, событие или таблица SuperAgents OS в этом документе не объявляется существующим. Компонент изолирован портом-адаптером: ядро логики зависит только от собственных интерфейсов `Cbl.*Port` [PROPOSED]; конкретные адаптеры к сервисам OS пишутся только после аудита и обязаны ссылаться на реальные классы/функции OS с путями и строками кода.

---

## 1. Назначение компонента

**Назначение.** Concept Blending — самостоятельная когнитивная операция SuperAgents OS, реализующая концептуальную интеграцию (Фоконье–Тёрнер): из двух и более исходных концепций и задачи пользователя строится **новая концептуальная структура** через выборочный перенос элементов, выявление общих структур, отбрасывание части элементов и порождение эмерджентных свойств, — с обязательным объяснением происхождения каждого результата (unblending).

**Ответственность компонента (границы):**

Вход: исходные концепции (≥2), цель/задача в свободной формулировке, опционально — контекст применения и ограничения, режим работы.
Выход: один или несколько блендов; модель происхождения (что сохранено, что отброшено, что возникло и почему); оценка качества; сохранённая сессия; экспорт.

**Компонент НЕ является:** системой brainstorming (не генерирует списки идей без блендинга), debate-системой, research-пайплайном, multi-agent orchestration, универсальной «когнитивной платформой». Он не включает Debate, Council, KGD, EK и другие компоненты OS ни в реализацию, ни в обязательные зависимости [задание, разделы 3, 15].

**Теоретическая база (установленная, не наша):** Conceptual Integration Networks (Fauconnier & Turner, Cognitive Science 22(2), 1998, DOI 10.1207/s15516709cog2202_1; The Way We Think, Basic Books, 2002). Терминология операции: input spaces, generic space, selective projection, composition, completion, elaboration, emergent structure; «unblending» — инженерное имя операции трассировки, операционализирующей теоретический принцип unpacking. Предыдущее исследование (см. [EXPERIMENTAL]-пункты) показало: прирост качества идей даёт уже явное описание метода в промпте; контрактный JSON-режим нужен для трассируемости, компоновки и верифицируемости, без constrained decoding он хрупок (валидный JSON в 1 из 4 кейсов пилота).

---

## 2. Требования и границы ответственности

### 2.1 Функциональные требования

| ID | Требование | Марка |
|---|---|---|
| F-1 | Принимать ≥2 исходные концепции (текстом; до 4 [PROPOSED], обоснование — раздел 5.11) | [PROPOSED] |
| F-2 | Принимать цель в свободной формулировке; цель обязательна (управляет отбором элементов) | [PROPOSED] |
| F-3 | Опционально: контекст применения и ограничения (например, «только локальные вычисления», «бюджет ≤ X») | [PROPOSED] |
| F-4 | Два режима: Creative Blend и Structured Blend (гипотеза — раздел 6) | [EXPERIMENTAL] |
| F-5 | Генерировать несколько вариантов бленда (по умолчанию 3, настраивается 1–5) | [PROPOSED] |
| F-6 | Для Structured: фиксировать сохранённые/отброшенные/адаптированные элементы с причинами | [PROPOSED] |
| F-7 | Для Structured: выделять эмерджентные свойства и трассировать их происхождение | [PROPOSED] |
| F-8 | Повторная генерация выбранного бленда (развитие, уточнение) без повторного анализа входов | [PROPOSED] |
| F-9 | Сравнение нескольких блендов (в рамках одной сессии и между сессиями) | [PROPOSED] |
| F-10 | Сохранение сессий, повторное открытие, продолжение работы | [PROPOSED] |
| F-11 | Экспорт результата (MD, JSON) | [PROPOSED], механизм — [AU-Q-A10] |
| F-12 | Оценка качества (9 метрик) с независимым судьёй ≠ генератор | [EXPERIMENTAL] |
| F-13 | Передача результата другим компонентам OS — только через существующие механизмы, если аудит их подтвердит | [AU-Q-A12] |
| F-14 | Запуск из Assistant — опционально, без жёсткой зависимости | [AU-Q-A9] |

### 2.2 Нефункциональные требования

| ID | Требование |
|---|---|
| N-1 | Компонент не изменяет существующие сервисы, панель-каркас, общую архитектуру OS; все новые файлы — внутри директории компонента |
| N-2 | Ядро логики (`core/`) не импортирует слои OS напрямую — только порты `Cbl.*Port` |
| N-3 | Отмена операции на любом этапе; таймауты всех LLM-вызовов; повторные попытки только по идемпотентному ключу |
| N-4 | Восстановление после перезагрузки: чекпойнт после каждого завершённого этапа |
| N-5 | Валидация всего, что возвращает LLM: невалидный JSON не «протекает» в UI |
| N-6 | Юнит-тесты ядра не выполняют сетевых вызовов (мок LlmPort) |
| N-7 | Русский и английский язык промптов — параметр конфигурации (промпты ниже даны на русском) |

### 2.3 Явные НЕ-требования

- Не делаем универсальный brainstorming: операция всегда требует ≥2 концепций.
- Не делаем автоматическое применение бленда в проектах: экспорт/передача — ручное действие пользователя (или явный вызов другим компонентом через его собственный механизм [AU-Q-A12]).
- Не храним сырые ответы LLM дольше сессии, кроме отладочного флага (privacy/объём).

---

## 3. Пользовательские сценарии

| # | Сценарий | Шаги | Покрывает |
|---|---|---|---|
| U-1 | Творческая генерация | Открыть панель → ввести «квантовая механика» + «кулинария» → цель «новая концепция для научно-популярного формата» → режим Creative → 3 бленда → выбрать один → «Развить» → экспорт MD | F-1..F-5, F-8, F-11 |
| U-2 | Инженерная задача с ограничениями | Ввести «городское планирование» + «операционная система» → цель «принцип маршрутизации трафика пешеходов» → ограничения «без капремонта улиц» → Structured → разбор проекции (что сохранено/отброшено) → эмерджентные свойства → оценка → сохранение | F-2..F-7, F-10, F-12 |
| U-3 | Сравнение вариантов | Один вход + одна цель → два прогона (Creative и Structured) → сравнение бок-о-бок в панели «Сравнение» | F-4, F-9 |
| U-4 | Продолжение работы | Открыть сохранённую сессию → «Развить бленд #2 в направлении цели» → новый кандидат добавляется в сессию | F-8, F-10 |
| U-5 | Через Assistant (если [AU-Q-A9] подтвердит расширяемый реестр действий) | «Сделай концептуальный бленд X и Y для Z» → Assistant вызывает действие → результат отображается в панели, панель открывается | F-14 |
| U-6 | Вход из Wiki Brain (если [AU-Q-A12] подтвердит механизм) | В панели выбрать материал Wiki Brain как одну из концепций → остальной поток без изменений | F-13 |

Детализация UI — раздел 11.

---

## 4. Архитектура компонента

### 4.1 Форма компонента: сервис + панель (не «только skill», не «только MCP»)

Решение по форме принимается по результатам аудита, но каркас зафиксирован: **компонент = (а) внутренний сервис с доменной логикой + (б) панель UI + (в) опциональные адаптеры (Assistant action, вход из Wiki Brain)** [PROPOSED]. Обоснование: операция имеет состояние (сессии, история, чекпойнты) и пользовательский артефакт (бленды) — значит, нужна модель данных и UI; при этом ядро — чистая функция над портами, поэтому оно же вызывается любым другим механизмом (Assistant, другой компонент) без дублирования.

Форма «сервис» предпочтительнее «skill-промпта», потому что: (1) операция многошаговая с чекпойнтами; (2) результат — структурированные данные, а не текст; (3) требуется независимая оценка. Форма «MCP-инструмент» неприменима внутри OS (OS — не внешний клиент) [PROPOSED].

### 4.2 Слои и директории

Расположение директории компонента в дереве репозитория — [AU-Q-A1] (по конвенции OS; аудит, раздел 4.1). Внутренняя структура [PROPOSED]:

```
<components-root>/concept-blending/     # точное место — [AU-Q-A1]
  index.ts                    # публичный экспорт компонента + функция регистрации
  core/                       # ЧИСТАЯ логика, без импортов OS
    types.ts                  # доменные типы (раздел 8)
    ports.ts                  # Cbl.LlmPort, Cbl.EmbeddingsPort?, Cbl.StoragePort, Cbl.ClockPort
    algorithm.ts              # оркестрация этапов (раздел 5), статусная машина
    validation.ts             # инварианты результатов, repair-триггеры
    evaluation.ts             # вычислимые метрики + вызов судьи
    pipeline-creative.ts      # режим Creative (1 вызов)
    pipeline-structured.ts    # режим Structured (1–2 вызова + аудит)
  adapters/                   # реализация портов на реальных сервисах OS (все — [AU-Q])
    llm-adapter.ts            # Cbl.LlmPort → реальный LLM-слой OS [AU-Q-A2]
    storage-adapter.ts        # Cbl.StoragePort → Dexie/IndexedDB [AU-Q-A5]
    embeddings-adapter.ts    # опц. Cbl.EmbeddingsPort → EmbeddingsService [AU-Q-A3]
  ui/                         # Панель ConceptBlendingPanel [AU-Q-A1, A8]
    ConceptBlendingPanel.tsx
    components/               # BlendTimeLine, ProjectionView, EmergenceView,
                              # BlendCompare, SessionList, EvalBadge
  prompts/                    # версии промптов (раздел 9; файлы неизменяемы, новые версии = новые файлы)
    v1.creative.md / v1.structured-analysis.md / v1.structured-blend.md
    v1.audit.md / v1.judge.md / v1.develop.md
  schema/                     # JSON Schema вывода моделей (раздел 9.9)
    blend-structured.schema.json   # S1: analysis+projection
    blend-candidates.schema.json   # S2: кандидаты (и develop)
    eval-judge.schema.json          # J: судья
  tests/                      # рядом с компонентом (или по конвенции OS [AU-Q-A11])
    core/*.test.ts, adapters/*.test.ts, ui/*.test.tsx
```

### 4.3 Порты (контракты ядра) [PROPOSED]

Ядро объявляет минимум портов. Адаптеры — единственное место, где появляется реальный API OS.

```ts
// core/ports.ts [PROPOSED]
// Пространство имён Cbl* — интерфейсы самого компонента (валидный TS: CblLlmCall и т.д.)
export interface CblLlmCall {
  prompt: string;                    // собранный промпт (см. раздел 9)
  system?: string;
  jsonSchema?: unknown;              // JSON Schema структурированного вывода
  model?: string;                    // выбор модели — по контрактам OS [AU-Q-A2]
  maxOutputTokens?: number;
  timeoutMs: number;                 // обязательно
  signal?: AbortSignal;              // обязательно: отмена
  idempotencyKey: string;            // защита от двойной оплаты (раздел 15)
}
export interface CblLlmResult {
  content: string;                   // сырой текст
  parsedJson?: unknown;              // если OS поддерживает structured output
  usage?: { promptTokens?: number; completionTokens?: number };
  modelId: string;
  finishReason?: string;
}
export interface CblLlmPort {
  call(req: CblLlmCall): Promise<CblLlmResult>;
}
export interface CblEmbeddingsPort {          // ОПЦИОНАЛЬНО [AU-Q-A3]
  embed(texts: string[]): Promise<number[][]>;
}
export type CblSavedSession = import('./types').CblBlendSession; // = CblBlendSession, раздел 8
export interface CblStoragePort {
  saveSession(s: CblSavedSession): Promise<void>;
  loadSession(id: string): Promise<CblSavedSession | undefined>;
  listSessions(): Promise<CblSavedSession[]>;
  deleteSession(id: string): Promise<void>;
}
```

Дальше по тексту используются сокращённые имена портов `Cbl.LlmPort` и т.п. — все они означают эти интерфейсы (`CblLlmPort`, `CblEmbeddingsPort`, `CblStoragePort`).

Порты для Assistant-действия и экспорта не выделяются: действие Assistant — тонкая обёртка над `BlendingService` в `index.ts` (регистрируется только если аудит подтвердит расширяемый реестр [AU-Q-A9]); экспорт — утилита `core/export.ts` (чистая функция в строку), а запись в ФС/буфер — через существующий механизм OS [AU-Q-A10].

### 4.4 Оркестрация зависимостей

`BlendingService` [PROPOSED] — единственный вход компонентов OS в операцию:

```ts
export class BlendingService {
  constructor(
    private readonly llm: Cbl.LlmPort,
    private readonly store: Cbl.StoragePort,
    private readonly embeddings?: Cbl.EmbeddingsPort,   // опция
    private readonly config: CblRuntimeConfig,
  ) {}
  async run(request: Cbl.BlendRequest, hooks?: Cbl.ProgressHooks): Promise<Cbl.BlendSession>;
  async develop(sessionId: string, candidateId: string, direction?: string): Promise<Cbl.BlendSession>;
  async evaluate(sessionId: string, candidateId?: string): Promise<Cbl.EvaluationReport>;
  async cancel(sessionId: string): Promise<void>;
}

// Конфигурация времени выполнения [PROPOSED]; способ хранения конфигурации в OS — [AU-Q-A4]
export interface CblRuntimeConfig {
  defaultMode: 'creative' | 'structured';
  defaultCandidateCount: number;        // 1..5, default 3
  auditEmergenceByDefault: boolean;     // default true (structured)
  repairAttempts: number;                // default 2 (5.6.4)
  llmTimeoutMs: number;                  // default 120_000
  idempotencyTtlHours: number;           // default 24 (14.4)
  judgeModelId?: string;                 // судья ≠ генератор (10.3); выбор — [AU-Q-A2]
  costPerMTokens?: { input?: number; output?: number }; // best-effort оценка costEstimateUsd
}
```

Регистрация сервиса в DI OS (`registerFactory` или эквивалент) — [AU-Q-A4]: реальная сигнатура регистрации, lifetime и способ резолва берутся из аудита; компонент не создаёт параллельный DI-механизм.

---

## 5. Алгоритм Concept Blending

### 5.1 Карта этапов

Нумерация — по заданию. «Вызов» = отдельный LLM-вызов.

| # | Этап | Обязателен? | Реализация | Отдельный вызов? | Что передаётся дальше |
|---|---|---|---|---|---|
| 1 | Input Space A | Да | Structured: разбор входа в элементы/роли/связи (часть вызова S1) | Нет | `ConceptualSpace` |
| 2 | Input Space B (+C, D) | Да | Аналогично | Нет | `ConceptualSpace[]` |
| 3 | Выделение структурных элементов | Да | В том же вызове S1 (LLM) | — | элементы с id `a1..` `b1..` |
| 4 | Generic Space | Да (Structured), мягко (Creative) | В том же вызове S1: общие схемы + counterpart-пары | Нет | `GenericSpace` |
| 5 | Selective Projection | Да (Structured) | В том же вызове S1: keep/adapt/drop + причина→цель | Нет | `ProjectionRecord[]` |
| 6 | Composition | Да | Вызов S2 (Structured) / S-creative (Creative): построение сцены бленда | Structured: да | `BlendCandidate.blendSpace` |
| 7 | Completion | Да | В том же вызове S2: достройка фоновыми фреймами | Нет | `completion` |
| 8 | Elaboration | Да | В том же вызове S2: «прогон» бленда | Нет | `elaboration` |
| 9 | Emergence Detection | Да | Поле `emergent[]` в S2 + **код-проверка** (5.6) + опц. аудит-вызов S3 | Опц. | `emergent[]` с `whyEmergent` |
| 10 | Unblending | Да (Structured) | Поле `unblending[]` в S2 + **код-валидация ссылок** | Нет | трассы `tracedTo` |

**Итог: Creative = 1 вызов; Structured = 1–2 вызова (+1 опциональный аудит; +1 вызов судьи при оценке).** Искусственная декомпозиция на 10 отдельных вызовов отвергнута [PROPOSED]: пилот [EXPERIMENTAL] не показал выигрыша качества от фрагментации, зато фрагментация умножает латентность, стоимость и точки отказа; объединение этапов 1–5 в один reasoning-first JSON-вызов сохраняет все артефакты для проверки и повторного использования.

### 5.2 Поток Structured Blend (прод)

```
run(request)
 ├─ validateRequest (код): концепции 2..4, цель непуста, длина входов ≤ лимита
 ├─ [S1] analysis+projection (LLM, jsonSchema):
 │    вход: концепции+цель+контекст/ограничения → выход AnalysisResult {
 │      inputSpaces (5–7 эл/пространство, id, role, relations),
 │      genericSpace {sharedSchemas, counterparts},
 │      projection[ ВСЕ элементы ] {keep|adapt|drop, reason→цель} }
 │    код: validation.ts — инварианты V1..V5 (5.6); провал → repair (≤2) → ошибка E-V
 ├─ checkpoint(stage:'analyzed') → сохранение сессии
 ├─ [S2] blend synthesis (LLM, jsonSchema):
 │    вход: AnalysisResult + цель → выход BlendCandidate[] × n {
 │      name, blendSpace, composition, completion, elaboration,
 │      emergent[≥2]{feature, whyEmergent}, unblending[≥1]{emergentFeature,
 │      tracedTo[существующие id], combination}, goalFit }
 │    код: V6..V9; провал → repair → ошибка E-V
 ├─ checkpoint(stage:'blended')
 ├─ (config.audit) [S3] emergence audit (LLM): контрфактический тест 5.6.3 —
 │    «проверь, что каждое emergent-свойство отсутствует в каждом входе отдельно»
 │    → помечает emergent[].confirmedEmergent=false, если свойство найдено во входе
 ├─ checkpoint(stage:'audited') → статус completed
 └─ (пользователь/вызов) evaluate(): [J] judge-вызов (раздел 10) + код-метрики
```

### 5.3 Поток Creative Blend (упр.)

Один вызов [S-creative] (промпт 9.2): метод Фоконье–Тёрнера описан в тексте промпта (входы → общий каркас → селективный перенос → эмерджент → прогон), вывод — 3 кандидата в **лёгком JSON** `{name, essence, spark, goalFit}` (обоснование: пилот [EXPERIMENTAL] — «метод в промпте» дал максимальные novelty/surprise/emergence-оценки судей при 5× меньшей стоимости). Без полей проекции/трасс — осознанное упрощение режима; развитие (develop) и оценка доступны.

### 5.4 Повторная генерация (develop)

`develop(sessionId, candidateId, direction?)` — вызов [S-dev] (9.7): вход — выбранный кандидат + краткая выжимка AnalysisResult + цель (+ направление от пользователя) → новый кандидат в сессии (родственная связь `parentId`). Не повторяет S1 (анализ переиспользуется из сессии) — экономия ~50% стоимости прогона [PROPOSED].

### 5.5 Перезапуск отдельных этапов

- S1 и S2 — отдельные чекпойнты: провал/отмена на S2 не перезапускает S1 (подставляется сохранённый `AnalysisResult`).
- repair-цикл (5.6.4) перезапускает только текущий вызов с текстом ошибки инварианта.
- `develop`/`evaluate` не меняют ранее завершённых стадий (append-only к кандидатам).

### 5.6 Обнаружение ошибок (код, не LLM)

| ID | Инвариант | Проверка | Провал |
|---|---|---|---|
| V1 | 2 ≤ концепции ≤ 4; цель непуста; каждая ≤ 2000 симв. [PROPOSED] | код | E-INPUT |
| V2 | В каждом inputSpace 5–7 элементов; id уникальны в рамках пространства | код по JSON | repair |
| V3 | projection покрывает 100% элементов; decision ∈ {keep, adapt, drop} | код | repair |
| V4 | Каждая причина reason непуста и упоминает цель или элемент цели (совпадение ≥1 токена цели, case-insensitive) | код | repair |
| V5 | genericSpace.counterpairs ссылаются на существующие id | код | repair |
| V6 | У каждого кандидата ≥2 emergent с непустым whyEmergent | код | repair |
| V7 | ≥1 unblending; tracedTo непуст и содержит только существующие id | код | repair |
| V8 | blendSpace/composition/completion/elaboration непусты | код | repair |
| V9 | JSON валиден по схеме 9.9 | код (JSON Schema validate) | repair |
| V10 | [S3-аудит]: emergent-свойство не присутствует дословно в тексте входов; подтверждается судьёй | LLM-аудит | пометка `confirmedEmergent=false` (не ошибка) |

**repair-цикл [PROPOSED]:** до 2 повторов вызова с добавлением в промпт списка нарушенных инвариантов; после 2 провалов — операция завершается ошибкой E-V с сохранением чекпойнта; пользователь может перезапустить этап вручную. (Пилот [EXPERIMENTAL]: без constrained decoding валидность 1/4 — поэтому при отсутствии нативного structured output в LLM-слое OS [AU-Q-A2] repair обязателен, а критерий приёмки AC-8 снижается с 95% до 80% — раздел 18.)

### 5.7 Что сохраняется и что пересчитывается

Сохраняется всё (сессия — источник истины): AnalysisResult, кандидаты, оценки, модель, версии промптов, usage/стоимость, статусы этапов. Пересчитываемо (не хранится): нормализованные производные отображения (например, сводка «сохранено X / отброшено Y» — считается из projection при рендере).

### 5.8-5.10 Роль эмбеддингов [AU-Q-A3, опция]

Если EmbeddingsService существует: (а) «входной фильтр близости» — cosine similarity двух концепций > 0.85 → предупреждение «концепции слишком близки, бленд может выродиться в синонимию» (не блокировка); (б) метрика новизны `embeddingDistance` в оценке (10.2); (в) дедупликация кандидатов внутри сессии. Без эмбеддингов всё это деградирует: (а) не показывается, (б) метрика отсутствует, (в) дедуп на совпадении имён.

### 5.11 Ограничение числа входов

N=2 — базовый. N=3–4 [PROPOSED]: один вызов S1 с N пространствами; counterparts вычисляются по схеме «каждый с каждым» — O(N²) пар, при N=4 и 6 элементах это ≤15 пар — приемлемо. N>4 — не поддерживается (валидатор V1). Обоснование: комбинаторика проекций и трасс взрывается, а качество проецирования деградирует; для «блендинга с массивом концепций» нужен другой компонент (retrieval), который вне границ [задание, раздел 15].

---

## 6. Режимы работы

### 6.1 Гипотеза двух режимов [EXPERIMENTAL — не окончательное решение]

| | Creative Blend | Structured Blend |
|---|---|---|
| Приоритет | неожиданность, скорость, дешевизна | верифицируемость, трассировка, пригодность к передаче |
| Вызовы | 1 (+judge опц.) | 1–2 (+аудит опц., +judge опц.) |
| Артефакты | кандидаты `{name, essence, spark, goalFit}` | полный контракт (проекция, эмерджентность, трассы) |
| Схема вывода | лёгкий JSON | полный JSON Schema |
| Стоимость (Sonnet-класс, оценка) | ~$0.004 | ~$0.02–0.03 |
| Когда предлагать | исследование, творческие задачи, первый проход | инженерные задачи, аудит происхождения, передача дальше |

Пилот [EXPERIMENTAL] поддерживает разделение: свободный «метод в промпте» выиграл novelty/surprise/emergence у контрактного режима, контрактный — practicalUtility, goalRelevance, traceability; обычный штурм проиграл обоим. **Но**: выборка мала (4 кейса, 1 модель), согласованность судей низкая (r=0.32) — поэтому режимы обязаны пройти сравнение на этапе Quality Evaluation (раздел 16) до признания разделения финальным; альтернатива, которую проверяет эксперимент: один режим с флагом `artifactDepth: 'light' | 'full'` [PROPOSED].

### 6.2 Правила переключения

Режим выбирает пользователь; по умолчанию — Creative (дешевле) [PROPOSED]. Подсказка в UI: «Structured — когда нужно объяснить происхождение или передать результат дальше». Автопереключения нет (не решаем за пользователя).

---

## 7. Модель данных

### 7.1 Сущности

Верхняя сущность — **BlendSession** (один прогон операции от ввода до результата; сохраняется целиком). Внутри — AnalysisResult, BlendCandidate[], EvaluationReport[], DevelopingLink.

### 7.2 Обязательные / опциональные поля

| Поле | Обяз. | Комментарий |
|---|---|---|
| `id`, `createdAt`, `updatedAt`, `status` | да | статусная машина 15.1 |
| `mode` (creative/structured) | да | |
| `inputs.concepts[]`, `inputs.goal` | да | цель обязательна (F-2) |
| `inputs.context`, `inputs.constraints[]` | нет | |
| `analysis.inputSpaces[]`, `analysis.genericSpace`, `analysis.projection[]` | structured — да; creative — нет | |
| `candidates[]` (id, name, essence/blendSpace, emergent[], …) | да | creative-кандидат — подмножество полей |
| `candidates[].unblending[]` | structured — да | |
| `candidates[].parentId` | нет | для develop-цепочек |
| `evaluations[]` (по кандидату) | нет | добавляются по запросу |
| `runtime.model`, `runtime.promptVersions`, `runtime.usage`, `runtime.costEstimate`, `runtime.durationMs` | да (usage/cost — best-effort) | воспроизводимость и аудит расходов |
| `errors[]` | нет | журнал repair-ов и сбоев |
| `checkpoints` | да | этап + timestamp (восстановление) |

### 7.3 Версионирование

- `schemaVersion: 'cbl/1'` на сессии — миграции хранилища вперёд, никогда не переписывая старые сессии задним числом [PROPOSED].
- `promptVersions` — фиксируются в сессии (какие версии промптов произвели результат): старые бленды остаются интерпретируемыми при обновлении промптов. Промпты хранятся файлами `prompts/v*.md` — новая версия = новый файл, не правка [PROPOSED].

### 7.4 Повторный анализ

`evaluate` можно перевычислить (оценка — производная кандидата); пересоздать кандидаты нельзя — только `develop`/новый прогон. Сессия append-only по кандидатам и оценкам (история не теряется) [PROPOSED].

---

## 8. TypeScript-интерфейсы

Полные контракты [PROPOSED] (согласование с типами OS — [AU-Q]: если в OS есть общие типы «модель», «сессия», «результат панели» — адаптеры маппят их, не дублируют).

```ts
// core/types.ts
export const CBL_SCHEMA_VERSION = 'cbl/1' as const;
export const CBL_MAX_CONCEPTS = 4;
export const CBL_CONCEPT_MAX_CHARS = 2000;

export type CblBlendMode = 'creative' | 'structured';
export type CblProjectionDecision = 'keep' | 'adapt' | 'drop';
export type CblSessionStatus =
  | 'running'            // идёт LLM-этап (subStage: analyzing | blending | auditing)
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface CblBlendRequest {
  concepts: string[];                       // 2..CBL_MAX_CONCEPTS (V1)
  goal: string;                             // непустая (V1)
  context?: string;
  constraints?: string[];
  mode: CblBlendMode;
  candidateCount?: number;                  // default 3, 1..5
  auditEmergence?: boolean;                 // default true при structured
}

export interface CblSpaceElement {
  id: string;                               // 'a1'..'a7', 'b1'..'b7', ...
  name: string;
  role: string;                             // функция элемента в пространстве
  relations?: Array<{ to: string; type: string }>;
}
export interface CblConceptualSpace {
  sourceIndex: number;                      // индекс в concepts[]
  elements: CblSpaceElement[];              // 5..7 (V2)
}
export interface CblCounterpartPair { a: string; b: string; basis: string; }
export interface CblGenericSpace {
  sharedSchemas: string[];
  counterparts: CblCounterpartPair[];        // id существуют (V5)
}
export interface CblProjectionRecord {
  elementId: string;
  decision: CblProjectionDecision;
  reason: string;                           // упоминает цель/элементы цели (V4)
}
export interface CblAnalysisResult {
  inputSpaces: CblConceptualSpace[];
  genericSpace: CblGenericSpace;
  projection: CblProjectionRecord[];        // 100% покрытие (V3)
}

export interface CblEmergentFeature {
  feature: string;
  whyEmergent: string;                      // (V6)
  confirmedEmergent?: boolean;              // выставляется аудит-этапом S3
}
export interface CblUnblendingTrace {
  emergentFeature: string;
  tracedTo: string[];                       // существующие id элементов (V7)
  combination: string;                      // какая новая связка породила
}
export interface CblBlendCandidate {
  id: string;                               // 'cand-1'...
  name: string;
  // structured-only (deep):
  blendSpace?: string;                      // сцена смешанного пространства
  composition?: string;
  completion?: string;
  elaboration?: string;
  unblending?: CblUnblendingTrace[];        // structured: ≥1 (V7)
  // common:
  essence: string;                          // творческое ядро, ≤60 слов
  spark?: string;                           // creative: «в чём неожиданность»
  emergent: CblEmergentFeature[];           // ≥2 (V6)
  goalFit: string;
  parentId?: string;                        // develop-цепочка
  createdAtIso: string;
}

export interface CblMetricScores {
  blendNovelty?: number; preservedElements?: number; discardedElements?: number;
  emergentElements?: number; blendSurprise?: number; structuralCoherence?: number;
  goalRelevance?: number; practicalUtility?: number; sourceTraceability?: number;
  // код-метрики (не LLM):
  embeddingDistance?: number;               // при наличии Cbl.EmbeddingsPort
  projectionCoverage: number;               // 0..1, из V3
  traceIntegrity: number;                   // 0..1, из V7
}
export interface CblEvaluationReport {
  candidateId: string;
  judgeModelId?: string;                    // судья ≠ генератор (10.3)
  scores: CblMetricScores;
  comment?: string;
  evaluatedAtIso: string;
}

export interface CblRuntimeInfo {
  modelId: string;
  promptVersions: Record<string, string>;   // {structured:'v1', judge:'v1', ...}
  usage: { promptTokens: number; completionTokens: number; llmCalls: number };
  costEstimateUsd?: number;                 // best-effort, по прейскуранту конфига
  durationMs: number;
}
export interface CblCheckpoint { stage: 'analyzed' | 'blended' | 'audited'; atIso: string; }
export interface CblErrorEntry { stage: string; code: string; message: string; atIso: string; }

export interface CblBlendSession {
  schemaVersion: typeof CBL_SCHEMA_VERSION;
  id: string;                               // uuid
  status: CblSessionStatus;
  subStage?: 'analyzing' | 'blending' | 'auditing';
  mode: CblBlendMode;
  inputs: { concepts: string[]; goal: string; context?: string; constraints?: string[] };
  analysis?: CblAnalysisResult;             // structured: обязателен после stage≥analyzed
  candidates: CblBlendCandidate[];
  evaluations: CblEvaluationReport[];
  runtime: CblRuntimeInfo;
  checkpoints: CblCheckpoint[];
  errors: CblErrorEntry[];
  createdAtIso: string;
  updatedAtIso: string;
}

export interface CblProgressHooks {
  onStage?(stage: CblSessionStatus | CblCheckpoint['stage']): void;
  onCandidate?(c: CblBlendCandidate): void;
}
```

---

## 9. LLM-промпты и структурированный вывод

### 9.1 Общие правила промптов [PROPOSED]

1. Reasoning-first порядок полей: анализ → проекция → кандидаты (результаты пилота и литературы: жёсткий формат с «ответом раньше рассуждения» ухудшает качество).
2. Все промпты — файлы `prompts/v*.md` с плейсхолдерами `{{...}}`; сборка — `core`-функцией; версии неизменяемы.
3. Язык промпта — параметр (даны на русском); имена полей вывода — всегда английские (JSON-контракт).
4. Схемы — `schema/blend-structured.schema.json` (S1), `schema/blend-candidates.schema.json` (S2/develop), `schema/eval-judge.schema.json` (J) [PROPOSED] — единый источник истины; если LLM-слой OS поддерживает нативный structured output [AU-Q-A2] — схема передаётся ему, иначе — валидация кодом + repair (5.6).

### 9.2 Промпт S-creative (v1.creative.md) [PROPOSED]

> Объедини концепции «{{conceptA}}» и «{{conceptB}}» методом концептуального блендинга (Фоконье и Тёрнер). Цель: {{goal}}.{{contextLine}}{{constraintsLine}}
> Шаги (выполни внутренне, не выводя): выдели ключевые элементы и роли обоих концептов; найди общий каркас; спроецируй в новое пространство выборочно — сохрани одно, отбрось другое, исходя из цели; построй бленд с эмерджентной структурой — новыми связями и свойствами, которых нет ни в одном источнике; «прогони» бленд и проверь его работу.
> Выдай ровно {{n}} блендов. JSON строго по схеме: [{«name», «essence» (≤60 слов), «spark» (в чём неожиданность и откуда она возникла), «goalFit»}]. Только JSON, без markdown-обёрток.

### 9.3 Промпт S1 (анализ+проекция, v1.structured-analysis.md) [PROPOSED]

> Ты — этап анализа операции концептуального блендинга. Концепции: A=«{{conceptA}}», B=«{{conceptB}}» ({{conceptListLine}}). Цель (обуславливает отбор): {{goal}}.{{contextLine}}{{constraintsLine}}
> Сначала проанализируй, лишь потом формируй JSON (поля идут в порядке рассуждения):
> 1) inputSpaces: для каждого входа 5–7 элементов {id: a1…/b1…, name, role, relations}; role — функция элемента в своём пространстве;
> 2) genericSpace: sharedSchemas — общие схемы входов; counterparts — пары двойников {a, b, basis};
> 3) projection: для КАЖДОГО элемента {elementId, decision: keep|adapt|drop, reason}. Причина обязана ссылаться на цель: почему для {{goal}} этот элемент сохранён/адаптирован/отброшен.
> Никаких кандидатов-блендов на этом этапе. Только JSON по схеме.

### 9.4 Промпт S2 (синтез блендов, v1.structured-blend.md) [PROPOSED]

> Ты — этап синтеза операции концептуального блендинга. Данные анализа (JSON): {{analysisJson}}. Цель: {{goal}}.{{constraintsLine}}
> Построй ровно {{n}} кандидатов-блендов. Для каждого:
> blendSpace — сцена/фрейм смешанного пространства; composition — что спроецировано и как соединено (по projection, не всё!); completion — какие фоновые фреймы достроены; elaboration — что происходит при «прогоне» бленда; essence ≤60 слов; emergent — ровно 2–4 свойства {feature, whyEmergent: почему нет ни в одном входе по отдельности}; unblending — {emergentFeature, tracedTo: [id элементов из анализа], combination: какая новая связка их соединила}; goalFit.
> tracedTo обязан содержать только существующие id. Только JSON по схеме.

### 9.5 Промпт S3 (аудит эмерджентности, v1.audit.md) [PROPOSED]

> Концепции: {{conceptA}} = {{conceptA_full}}, {{conceptB}} = {{conceptB_full}}. Свойство-кандидат на эмерджентность: «{{feature}}». Проверь контрфактически: содержится ли это свойство (или его прямой аналог) в концепции A отдельно? в B отдельно? Ответ JSON: {«presentInA»: bool, «presentInB»: bool, «explanation»}.

### 9.6 Промпт J (судья, v1.judge.md) [PROPOSED]

> Оцени бленд по 9 метрикам (0–10): blendNovelty, preservedElements, discardedElements, emergentElements, blendSurprise, structuralCoherence, goalRelevance, practicalUtility, sourceTraceability. Концепции: {{concepts}}. Цель: {{goal}}. Кандидат: {{candidateJson}}.
> Правила: emergentElements — только за свойства, которых нет ни в одном входе по отдельности; sourceTraceability — можно ли по тексту восстановить происхождение элементов; не учитывай объём и стиль. Судья не должен знать, кем сгенерирован кандидат. Только JSON: {scores:{…}, comment}.

### 9.7 Промпт D (develop, v1.develop.md) [PROPOSED]

> Развей выбранный бленд. Бленд (JSON): {{candidateJson}}. Анализ входов (сокращённый JSON): {{analysisShort}}. Цель: {{goal}}. Направление развития: {{direction|«углубить наиболее перспективную сторону»}}. Сохрани преемственность (не ломай ядро), усиль эмерджентность. Формат — как у исходного кандидата. Только JSON.

### 9.8 Repair-фрагмент (добавляется при повторе) [PROPOSED]

> Предыдущий ответ нарушает контракт: {{violationsList}} (например: «projection не покрывает элементы a3,b5», «tracedTo ссылается на несуществующий id b9»). Исправь ТОЛЬКО эти нарушения, не меняя остальное. Ответ — снова только JSON по схеме.

### 9.9 Структурированный вывод

`schema/blend-structured.schema.json` (S1) и `schema/blend-candidates.schema.json` (S2, develop) [PROPOSED] строятся 1:1 из типов раздела 8 (`additionalProperties: false`, `required` — все обязательные поля 7.2, диапазоны: `candidateCount` 1–5, элементы 5–7, reason/whyEmergent minLength 1); `eval-judge.schema.json` — по 9.6. Если аудит [AU-Q-A2] установит, что LLM-слой OS поддерживает JSON Schema/structured output — схема передаётся в вызов; валидация в `validation.ts` выполняется всегда (двойной контроль).

---

## 10. Оценка качества

### 10.1 Таблица метрик (9 метрик задания)

| Метрика | Что измеряет | Как получается | Алгоритм/код? | LLM-judge? | Ограничения и ошибки | Объективная проверка |
|---|---|---|---|---|---|---|
| blendNovelty | Новизна бленда как комбинации по отношению к типичным сочетаниям | judge J (0–10) + доп. embedding-дистанция к «типичному» описанию пары, если порт есть | частично (embeddingDistance) | да | judge сжимает шкалу вверх; зависимость от формулировки цели | pairwise-сравнения; дистанция эмбеддингов |
| preservedElements | Осмысленность сохранённого | judge + код: projectionCoverage (V3) | да (coverage) | да | «осмысленность» субъективна; coverage — только формальная полнота | coverage = 1.0 проверяемо |
| discardedElements | Осмысленность отброшенного | judge + код: доля drop с reason→цель (V4) | да (доля валидных причин) | да | judge может считать любое отбрасывание «осмысленным» | все drop-причины содержат цель |
| emergentElements | Настоящая эмерджентность — новые связи/свойства, отсутствующие в каждом входе отдельно | judge + **S3-аудит** (контрфактический тест) + код (V6/V7) | частично (структура полей) | да | модель-генератор склонна декоративно называть свойства «эмерджентными»; judge-не-аудитор это пропустит | confirmedEmergent от S3; tracedTo-целостность (traceIntegrity) |
| blendSurprise | Неожиданность результата | judge | нет | да | близка к novelty, но коррелирует не идеально; сжатие шкалы | pairwise |
| structuralCoherence | Внутренняя связность сцены бленда | judge | нет | да | субъективна; у creative-режима меньше данных для оценки | pairwise; частично цельность composition→elaboration |
| goalRelevance | Соответствие цели | judge (цель — в промпте судьи) | нет | да | judge видит цель — может подыгрывать формулировке | pairwise в слепую к режиму |
| practicalUtility | Практическая применимость | judge; для инженерных кейсов — экспертная проверка вне компонента | нет | да | LLM оптимистична к «практичности» абстрактных идей | ручная экспертная валидация на тест-наборе 16.4 |
| sourceTraceability | Возможность восстановить происхождение | **код в первую очередь** (traceIntegrity: доля unblending-трасс с корректными ссылками) + judge | **да (главная)** | доп. | creative-режим по определению не трассируется глубоко | traceIntegrity вычислим точно |

**Принцип независимости:** судья никогда не совпадает с генератором в рамках одной сессии (выбор модели судьи — из доступных в OS [AU-Q-A2]); judge-промпт не содержит режима генерации, имени модели-генератора и версии промпта; кандидаты оцениваются по одному (не списком), чтобы избежать позиционных эффектов. **Самооценка генератора (`goalFit` в кандидате) не используется как оценка качества** — это поле-объяснение, не метрика.

### 10.2 Код-метрики (вычисляются без LLM)

- `projectionCoverage` = |обоснованные элементы| / |все элементы| (цель 1.0, V3);
- `traceIntegrity` = |трассы с корректными tracedTo| / |все трассы| (V7);
- `embeddingDistance` (если есть порт): средняя косинусная дистанция кандидата к каждому из входов и к «наивной сумме» входов (низкая дистанция к сумме = поверхностная комбинация);
- счётчики: кандидатов, drop-решений, confirmedEmergent.

### 10.3 Ключевые различия, которые обязана ловить система оценки

| Различие | Механизм |
|---|---|
| Неожиданная комбинация ≠ новая структура | emergentElements оценивается только за новые **связи/отношения**, не за лексические гибриды; S3-аудит presence-тест |
| Красивая, но бессмысленная генерация | связка judge: goalRelevance + practicalUtility + structuralCoherence; низкая структурная связность при высокой novelty — флаг «подозрительно» |
| Новая структура ≠ полезная концепция | раздельные метрики + финальная рекомендация агрегируется как взвешенная сумма (веса — конфигурация, не зашиты) |
| Поверхностная комбинация | embeddingDistance к «сумме входов» + judge-инструкция с негативным примером |

### 10.4 Агрегация и представление

Оценка не подменяет решение: в UI — бейджи по метрикам (11.4), сортировка/сравнение; финальный выбор всегда за пользователем. Рекомендация «лучший кандидат» (если включена) — только по явной формуле `0.3*novelty + 0.25*goalRelevance + 0.2*practicalUtility + 0.15*coherence + 0.1*surprise` [PROPOSED, EXPERIMENTAL веса] и показывается вместе с разбором, а не вместо него.

---

## 11. UI/UX

### 11.0 Обязательное предисловие

Все UI-решения опираются на паттерны, которые **должен подтвердить аудит** [AU-Q-A1, A8]: реестр панелей, базовый компонент панели, существующие UI-примитивы (кнопки, списки, модальные окна, индикаторы прогресса). Ниже — контент и композиция; окончательные имена компонентов/стилей — по конвенциям OS. Не создаём новый UI-framework.

### 11.1 Где открывается

Панель **Concept Blending** регистрируется в общем реестре панелей OS тем же способом, каким зарегистрированы существующие панели [AU-Q-A1]. Если в OS есть навигация/меню панелей — пункт «Concept Blending» добавляется туда по существующему механизму. Плюс — быстрый запуск из Assistant [AU-Q-A9] и из Wiki Brain («сделать бленд с этим материалом»), если такие точки входа реально существуют [AU-Q-A12]; обе — опциональные адаптеры.

### 11.2 Экраны и поток

**Экран A. Новая операция** (вход в панель, пустое состояние):
- поля «Концепция 1», «Концепция 2» (+ «добавить концепцию» до 4); 
- поле «Цель» (обязательное, с подсказкой-примером);
- опц. «Контекст», «Ограничения» (чипы-строки);
- переключатель режима Creative / Structured (с пояснением 6.1);
- счётчик кандидатов (1–5, default 3);
- кнопка «Выполнить блендинг» (disabled, пока не заполнены ≥2 концепции и цель — V1 в UI);
- предупреждение близости концепций (если порт эмбеддингов дал sim > 0.85) — некритичное.

**Экран B. Прогресс**: этапы (анализ → синтез → аудит) с чекпойнтами; кнопка «Отменить» всегда (N-3); частичные результаты показываются по чекпойнтам (`onCandidate`). Промежуточный результат этапа S1 (Structured): компактная схема «пространства → общий каркас → проекция» (то, что уже сохранено чекпойнтом).

**Экран C. Результаты**: список карточек-кандидатов (имя, essence, spark, бейджи метрик, статус confirmedEmergent); клик — карточка-деталь (D).

**Экран D. Карточка кандидата (Structured)** — три блока, соответствующих вопросу задания:
- **Сохранено / адаптировано / отброшено** — ProjectionView: три колонки-списка из `analysis.projection` с причинами (reason), ссылающимися на цель;
- **Эмерджентное** — EmergenceView: свойство + whyEmergent + статус S3-аудита (подтверждено/сомнительно) + unblending-трасса (элемент → связь → свойство);
- **Бленд** — текстовые секции blendSpace/composition/completion/elaboration/goalFit.
Действия: «Развить» (F-8), «Оценить» (F-12), «Экспорт MD/JSON» (F-11), «Сравнить…» (F-9).

**Экран E. Сравнение**: выбор 2–4 кандидатов (в т.ч. из разных сессий) → таблица метрик бок-о-бок + diff ключевых полей; переключатель «показывать код-метрики».

**Экран F. Сессии**: список сохранённых сессий (цель, концепции, дата, статус), открыть/удалить; продолжение = экран C/D с сохранённым анализом.

**Экран G. Ошибка/восстановление**: при статусах failed/cancelled — что успело сохраниться, кнопка «Продолжить с чекпойнта» / «Повторить этап» (5.5).

### 11.3 Ввод концепций

Текстовые поля + (если подтверждено [AU-Q-A12]) кнопка «взять из Wiki Brain» у поля концепции. Вставка длинного текста обрезается по 2000 симв. с индикатором (V1).

### 11.4 Отображение метрик

Бейдж-строка на карточке: 9 мини-индикаторов (0–10) с tooltip «что измеряет» (текст 10.1); код-метрики (projectionCoverage, traceIntegrity) — отдельными техническими бейджами; judge-оценки помечаются как «независимая оценка», само поле goalFit — как «заявление модели».

### 11.5 Доступность и состояния

Все длительные операции — отменяемы; пустые состояния объясняют следующий шаг; ошибки — с кодом и человеческим описанием (15.2). Язык UI — по языку OS; тексты ниже в ТЗ — русские, выносятся в словарь локализации [AU-Q-A1].

---

## 12. Интеграции с существующей OS

**Принцип: интегрировать только подтверждённое; каждая интеграция — опциональный адаптер, ядро не зависит от неё.**

| Точка | Что делаем | Статус |
|---|---|---|
| Assistant | Действие «concept-blending.run» (обёртка над BlendingService): параметры — концепции, цель, режим; результат — карточка в панели. Реализуется **только если** аудит подтвердит расширяемый реестр действий Assistant; компонент не зависит от Assistant | [AU-Q-A9] |
| Skills | Промпты компонента живут в `prompts/` компонента; регистрация их как skill OS — по конвенции OS, если навыки — реальный механизм с версионированием | [AU-Q-A6] |
| Wiki Brain (вход) | Кнопка «взять материал как концепцию» — через механизм передачи материалов, если он существует; без обратной зависимости | [AU-Q-A12] |
| Projects / Research (выход) | «Передать результат» — через существующий механизм передачи артефактов между компонентами, если он существует; иначе — только экспорт файла | [AU-Q-A12] |
| Debates/KGD/EK | **Не интегрируем.** Никаких зависимостей в любую сторону (задание, раздел 15) | — |
| EventBus | Компонент эмитит только свои события `cbl.session.updated`, `cbl.candidate.created` (имена по конвенции OS [AU-Q-A7]); подписки на чужие события — нет | [AU-Q-A7] |
| LLM-слой / LLMRegistry | Адаптер Cbl.LlmPort: выбор модели (пользовательский выбор из реестра моделей OS, если он есть), structured output, usage, отмена | [AU-Q-A2] |
| Хранилище | Таблицы компонента через Dexie-миграцию по конвенции OS | [AU-Q-A5] |
| Экспорт | Утилита экспорта → существующий механизм сохранения файлов | [AU-Q-A10] |

**Автономность:** ядро (`core/`) компилируется и тестируется без единого импорта из OS. Удаление любого адаптера не ломает остальные, кроме storage-адаптера (минимально необходимого).

---

## 13. Хранение данных

### 13.1 Структура [PROPOSED] — реализация через реальный Dexie-механизм [AU-Q-A5]

Одна таблица сессий `cbl_sessions` (ключ — `id`): значение — сериализованный `Cbl.BlendSession` (JSON-строка; сессии могут быть большими, но читаются только целиком — строчная запись достаточна и не требует JOIN). Индексы: `updatedAt`, `status`. Если конвенция OS требует отдельные таблицы под кандидатов/оценки — переносится по образцу существующего компонента [AU-Q-A5]; до аудита фиксируется только **модель данных** (раздел 7), не физическая схема.

### 13.2 Миграции

Только добавление новой `.version(n).stores({...})` по конвенции OS [AU-Q-A5]; никаких правок чужих таблиц. Развилка миграций отсутствует: `schemaVersion` в JSON-теле позволяет читать старые сессии новыми версиями компонента (13.4).

### 13.3 Что сохраняется

Сессия целиком (5.7): чекпойнты — после каждого завершённого этапа; промежуточные LLM-ответы — нет (только прошедшие валидацию артефакты). Сохранение — синхронно с чекпойнтом, не по расписанию.

### 13.4 Чтение старых сессий

Новые поля модели — опциональные: старая сессия без `confirmedEmergent` рендерится (поле трактуется как «аудит не проводился»). Миграционного кода для тел — избегаем; при нечитаемом JSON — сессия помечается `failed` с ошибкой E-S, данные не теряются.

### 13.5 Восстановление после перезагрузки

При старте компонента: сессии в статусе `running` → статус `interrupted`-эквивалент (если таковой есть в конвенциях OS; иначе `failed` с особым кодом E-INT) + предложение «Продолжить с последнего чекпойнта» (5.5). Идемпотентность LLM-вызовов — по `idempotencyKey` (15.4), чтобы «Продолжить» не оплатило уже выполненный этап дважды.

---

## 14. Производительность и стоимость

### 14.1 Количество LLM-вызовов

| Режим | Мин. | Типично | Максимум |
|---|---|---|---|
| Creative | 1 | 1 | 1 + 2 repair |
| Structured (analysis+synthesis) | 2 | 2 | 2 + 4 repair (по 2 на этап) |
| + аудит S3 | — | +n×кандидатов (пакетом — 1) | +1 |
| + оценка judge | — | +n×кандидатов | +n×кандидатов |
| develop | 1 | 1 | 1 + 2 repair |

(n = кандидатов, default 3; judge и аудит — опциональны и включаются пользователем/конфигом.)

### 14.2 Стоимость (оценки на Sonnet-класс, $2/$10 за 1M токенов in/out, дек-2026)

| Операция | Токены (in/out) | Стоимость |
|---|---|---|
| Creative (1 вызов) | ~600 / ~900 | ~$0.010 |
| Structured S1+S2 | ~1100 / ~2400 | ~$0.026 |
| Аудит S3 (пакет) | ~800 / ~600 | ~$0.007 |
| Judge (на кандидата) | ~700 / ~400 | ~$0.005×n |
| **Structured полный** | — | **~$0.05** при n=3 с судом и аудитом |
| Creative полный с судом | — | ~$0.03 при n=3 |

Creative ≈ 2–5× дешевле Structured; развилки выбора модели: разрешаем выбор модели в UI (если реестр моделей OS даёт выбор [AU-Q-A2]); для Creative разумно предлагать более дешёвую модель по умолчанию [PROPOSED].

### 14.3 Латентность

Sequential: Creative ~15–25 с; Structured ~35–60 с (два вызова) + аудит/судья. Кандидаты S2 приходят пакетом — показ по мере готовности не возможен без стриминга (стриминг структурированного JSON не даёт частично-годных кандидатов) → прогресс-индикатор этапов, а не кандидатов [PROPOSED].

### 14.4 Кэширование и повторная оплата

- Идемпотентный ключ: hash(mode, concepts, goal, constraints, promptVersions, model) [PROPOSED] — повторный запуск того же запроса в течение TTL конфига (default 24 ч) отдаёт сохранённый результат без LLM-вызовов (гарантия «не платить дважды за одно и то же»).
- Кэш ответов LLM — внутри сессии: `develop`/`evaluate` не повторяют S1 (5.4).

### 14.5 Большие входы

Ограничения V1 (концепция ≤2000 симв.) — валидируются до вызовов. Большие пространства (макс. 4 входа) — O(N²) counterparts ≤ 15 пар; поведение при максимальных значениях покрыто тестами T-17 и T-19 (16.2).

---

## 15. Обработка ошибок и восстановление

### 15.1 Статусная машина сессии

```
        ┌────────── running ──────────┐
        │  (analyzing→blending→auditing)
        ▼                 ▼            ▼
   completed          failed        cancelled
        ▲                 │              │
        └── retry-stage ──┴── resume ─────┘
(переходы: running→completed | failed→running (retry stage) |
 cancelled/failed→running (resume с чекпойнта); completed — терминальный)
```

Чекпойнты: `analyzed`, `blended`, `audited` (5.2). Все переходы пишут `errors[]`/`checkpoints[]`.

### 15.2 Классы ошибок

| Код | Причина | Действие системы | Что видит пользователь |
|---|---|---|---|
|---|---|---|---|
| E-INPUT | Нарушен V1 | отказ до вызовов | подсветка полей |
| E-LLM | таймаут/сетевая ошибка LLM-слоя | повтор ×1 c backoff, затем failed + чекпойнт | «Повторить этап» |
| E-V | невалидный JSON после 2 repair | failed + чекпойнт + violations в errors[] | список нарушений + «Повторить этап» |
| E-S | ошибка хранилища | failed; данные сессии в памяти — попытка повторного save | «Сохранить повторно» |
| E-INT | прервано перезагрузкой/отменой | статус cancelled/interrupted, чекпойнты целы | «Продолжить с чекпойнта» |
| E-JUDGE | судья недоступен | оценка пропускается (кандидаты целы) | «Оценка недоступна, повторить позже» |

### 15.3 Отмена

AbortController в Cbl.LlmPort обязателен: отмена останавливает текущий вызов; всё, что завершилось до отмены, — сохранено (чекпойнты); повтор — с последнего чекпойнта. За отменённый, но завершившийся на стороне провайдера вызов отвечает идемпотентный ключ (не списываем дважды) [PROPOSED].

### 15.4 Защита от повторных платных операций

Идемпотентность (14.4) + фиксация usage в сессии + подтверждение повторного прогона, если идемпотентный ключ совпадает, а кэш выключен пользователем. `costEstimateUsd` — best-effort по прейскуранту из конфига [AU-Q-A2: если OS имеет собственный подсчёт стоимости — используем его].

---

## 16. Тестирование

### 16.1 Стратегия

Все unit-тесты ядра — на моке `Cbl.LlmPort` (детерминированные ответы, включая намеренно невалидные JSON для repair-тестов). Интеграционные — с реальным LLM-слоем OS по его тестовым паттернам [AU-Q-A11]. UI — по средствам OS. Никакие тесты не ходят в сеть, кроме явно помеченного smoke-набора (опционально, ручной прогон).

### 16.2 Unit tests (ядро)

| ID | Тест |
|---|---|
| T-01 | Парсинг S1-ответа: элементы 5–7, id уникальны (V2) |
| T-02 | V3: projection без элемента → repair-триггер с корректным violationsList |
| T-03 | V4: reason без упоминания цели → repair |
| T-04 | V5: counterpart на несуществующий id → repair |
| T-05 | V6: <2 emergent → repair |
| T-06 | V7: tracedTo на несуществующий id → repair |
| T-07 | Repair-цикл: 2 успеха подряд после провалов → completed |
| T-08 | Repair-цикл: 3-й провал → failed E-V, чекпойнт проанализированного этапа цел |
| T-09 | Схема-валидация: additionalProperties=false отсеивает лишние поля |
| T-10 | Creative-парсер: лёгкий JSON |
| T-11 | develop: parentId проставлен, анализ не передан в промпт целиком (мок-проверка содержимого вызова) |
| T-12 | Код-метрики: projectionCoverage/traceIntegrity на фикстурах |
| T-13 | evaluate: judge-вызов не содержит режима генерации/modelId генератора |
| T-14 | Идемпотентный ключ: одинаковый запрос → 0 повторных вызовов при попадании в кэш |
| T-15 | Статусная машина: все переходы 14.1 |
| T-16 | Восстановление: сессия running при загрузке → interrupted/failed + resume с чекпойнта |
| T-17 | V1: 1 концепция / 5 концепций / пустая цель → E-INPUT |
| T-18 | Обрезка концепции >2000 симв. |
| T-19 | 3 и 4 входа: counterparts O(N²) построены корректно |
| T-20 | Unblending-трасса → источник: обратный поиск элемента по id |

### 16.3 Integration tests

| ID | Тест |
|---|---|
| T-21 | Полный Structured-прогон на моке LLM со скриптованными ответами трёх этапов → completed, сессия читается из хранилища |
| T-22 | Сохранение/загрузка сессии через реальный storage-адаптер (Dexie) [AU-Q-A5] |
| T-23 | Отмена на этапе S2: чекпойнт `analyzed` сохранён, повтор использует его (счётчик вызовов) |
| T-24 | Сбой хранилища: E-S, повторный save |
| T-25 | Выбор модели через реальный реестр [AU-Q-A2] |
| T-26 | Assistant-действие (если реализовано [AU-Q-A9]): запуск и отображение результата |
| T-27 | Экспорт MD/JSON через реальный механизм [AU-Q-A10] |

### 16.4 UI tests

| ID | Тест |
|---|---|
| T-28 | Ввод 2 концепций + цели → кнопка активна; без цели — disabled |
| T-29 | Прогресс-этапы отражают статусы; отмена работает |
| T-30 | Карточка кандидата: ProjectionView показывает три группы (keep/adapt/drop) с причинами |
| T-31 | EmergenceView: confirmedEmergent-статусы отображаются различимо |
| T-32 | Сравнение 2 кандидатов: таблица метрик и diff |
| T-33 | Сессии: список, открытие, удаление |
| T-34 | Продолжение с чекпойнта после E-INT |
| T-35 | Экспорт из карточки |

### 16.5 Quality evaluation (экспериментальная проверка гипотез)

| ID | Сравнение | Гипотеза |
|---|---|---|
| Q-1 | Concept Blending (метод в промпте) vs обычный brainstorm-промпт | блендинг-промпт даёт более высокие novelty/emergence/surprise [EXPERIMENTAL — пилот поддержал] |
| Q-2 | Concept Blending vs простой crossover-промпт («объедини темы A и B») | блендинг даёт больше новых структур, crossover — больше поверхностных гибридов |
| Q-3 | Structured (полный контракт) vs Creative (лёгкий) | Creative выигрывает novelty/surprise; Structured — traceability/utility [EXPERIMENTAL — пилот поддержал] |
| Q-4 | Оценка независимым судьёй vs самооценка | самооценка завышена; судья ≠ генератор обязателен [EXPERIMENTAL] |
| Q-5 | S3-аудит включён/выключен | аудит снижает долю ложных эмерджентностей [EXPERIMENTAL] |

### 16.6 Тестовые сценарии (из задания, раздел 11)

| # | Пара | Тип | Что проверяем |
|---|---|---|---|
| SC-1 | Квантовая механика + кулинария | абстракт | неожиданность без потери связности; S3-аудит отсекает «квантовый суп» как не-эмерджент |
| SC-2 | Архитектура ПО + биологическая эволюция | смешанный | полезные инженерные выводы (не только метафора) |
| SC-3 | Городское планирование + операционная система | практический | практическая применимость; workload с ограничениями |
| SC-4 | Система памяти + социальная организация | абстракт | emergence detection на далёких доменах |
| SC-5 | Две концепции из одной технической области (например, индекс B-tree + хеширование) | контроль близости | операция не вырождается в синонимию; фильтр близости срабатывает |
| SC-6 | Практическая инженерная задача с ограничениями («ритуалы онбординга» + «CI/CD-пайплайн», ограничения: без новых инструментов, ≤2 недели) | практический | goal-conditioned проекция: ограничения реально влияют на keep/drop |

Каждый сценарий: 3 повтора, judge-оценка по 9 метрикам, код-метрики; пары SC-1..SC-4 — «необычные», SC-5..SC-6 — обязательный практический противовес (по требованию задания: не только абстрактные пары).

### 16.7 Определение «успеха» эксперимента

Принимаем гипотезу, если по judge-метрикам novelty и emergentElements операция блендинга (Q-1/Q-2) превышает базлайн минимум на 1.0 балла (0–10) при n≥10 прогонов на сценарий и согласованности судей ≥0.5; для Q-3 — аналогично по traceability/utility. Иначе — возвращаемся к упрощению (один режим, флаг глубины, 6.1).

---

## 17. Фазы реализации

**Правила для кодирующего агента (OpenCode/Codex) — обязательные:**
1. Фаза 0 обязательна и блокирует всё остальное: заполнить программу аудита (аудит, раздел 4), закрыть [AU-Q]; при расхождении кода и этой спеки — остановиться и задать вопрос, не «подгонять» код.
2. Не переписывать существующие сервисы OS; не менять общую архитектуру; не создавать параллельных механизмов (DI, EventBus, хранилище, LLM-обёртка); не устанавливать новые зависимости без письменного обоснования в PR; не трогать чужие компоненты.
3. Переход к следующей фазе — только при зелёных критических тестах фазы (перечислены) и code review.
4. Решения, требующие согласования до реализации: [AU-Q-A1..A12] (список — раздел 19.3), выбор DI-lifetime, финальная физическая схема хранилища, точный текст локализации.

### Фаза 0 — Аудит репозитория (без написания кода)
- Цель: закрыть все [AU-Q]; заменить порты знаниями о реальных контрактах.
- Действия: выполнить программу аудита 4.1–4.12; заполнить таблицы; зафиксировать несоответствия.
- Критерии: заполнен CONCEPT_BLENDING_REPOSITORY_AUDIT_RU.md; каждый [AU-Q] закрыт (реальный контракт или явная деградация).
- Выход: обновлённая спека с [VERIFIED]-ссылками (файл:строка).

### Фаза 1 — Ядро на портах (вертикальный срез, детерминированное)
- Создать: `core/types.ts`, `core/ports.ts`, `core/validation.ts`, `core/algorithm.ts` (только Structured-поток), `prompts/v1.*`, `schema/*.json`, `tests/core/*.test.ts` (T-01..T-20).
- Использовать: ничего из OS (ядро изолировано) — единственная фаза, не требующая адаптеров.
- Критерии: T-01..T-20 зелёные; `npm test core` без сети.
- Тесты: T-01..T-20. Переход: все зелёные + спека не нарушена (порты не «протекли» в core).

### Фаза 2 — Адаптеры LLM и хранилища
- Создать: `adapters/llm-adapter.ts`, `adapters/storage-adapter.ts` (по контрактам из Фазы 0), регистрацию в DI OS.
- Использовать: реальный LLM-слой [AU-Q-A2], реальный Dexie-механизм [AU-Q-A5].
- Критерии: T-21..T-25 зелёные (интеграционные, с мок-сервером/скриптованными ответами, если таковы паттерны OS [AU-Q-A11]); migration добавлена по конвенции, чужие таблицы не тронуты.
- Тесты: T-21..T-25. Переход: зелёные + ревью миграции.

### Фаза 3 — Сервис и минимальная панель (вертикальный срез UI)
- Создать: `index.ts` (регистрация компонента), `ui/ConceptBlendingPanel.tsx` + экраны A/B/C/D, `core/export.ts`.
- Использовать: реальный реестр панелей [AU-Q-A1], UI-примитивы OS.
- Критерии: ручной сценарий U-1 и U-2 проходит end-to-end; T-28..T-31, T-33, T-35 зелёные.
- Тесты: T-28..T-35 (кроме сравнения). Переход: U-1/U-2 ручной чек-лист закрыт.

### Фаза 4 — Оценка, развитие, сравнение, отмена/восстановление
- Создать: `core/evaluation.ts` (judge), `core/pipeline-creative.ts`, develop-поток, экран E (сравнение), экран G, resumed/чекпойнт-логика.
- Критерии: T-11..T-16, T-32, T-34 зелёные; отмена на живом LLM работает (ручной smoke).
- Переход: зелёные + эксперимент Q-3/Q-4 подготовлен (фикстуры).

### Фаза 5 — Интеграции (опциональные, каждая — отдельный PR)
- Assistant-действие [AU-Q-A9], вход из Wiki Brain [AU-Q-A12], экспорт-механизм [AU-Q-A10] — только те, что аудит подтвердил.
- Критерий каждой: интеграция отключаема, ядро не зависит от неё, T-26/T-27 зелёные.

### Фаза 6 — Экспериментальная валидация (не код: исследование)
- Прогнать Quality evaluation 16.5–16.6 (30+ прогонов), зафиксировать, подтвердить/опровергнуть режимы и метрики, откалибровать веса 10.4. Решение по результатам: оставить два режима / один режим с флагом глубины.

### Фазы и артефакты — зависимость от аудита

Фазы 2–5 заблокированы Фазой 0 (нужны реальные контракты). Фаза 1 может выполняться параллельно с Фазой 0 (ядро изолировано) — это осознанный выбор для экономии времени, но merge Фазы 1 невозможен до закрытия [AU-Q-A1] (расположение файлов).

---

## 18. Критерии приёмки

| ID | Критерий | Проверка |
|---|---|---|
| AC-1 | Ввод 2–4 концепций + обязательной цели; UI блокирует невалидный ввод | T-17, T-28 |
| AC-2 | Structured-режим производит проекцию с 100% покрытием и причинами, привязанными к цели | T-02..T-03, projectionCoverage=1.0 на фикстурах |
| AC-3 | У каждого structured-кандидата ≥2 emergent и ≥1 unblending с корректными tracedTo | T-05..T-06 |
| AC-4 | Unblending-трасса позволяет найти исходные элементы по id (клик/переход) | T-20, UI-ручная |
| AC-5 | Отмена на любом этапе сохраняет чекпойнты; «Продолжить с чекпойнта» не повторяет выполненные LLM-вызовы | T-14, T-23, T-34 |
| AC-6 | Идемпотентный ключ: одинаковый запрос дважды = одна оплата | T-14 |
| AC-7 | Восстановление после перезагрузки: сессия не теряется, статус корректен | T-16 |
| AC-8 | Валидность структурированного вывода ≥95% вызовов (при нативном structured output) / ≥80% (при его отсутствии, с repair) | лог repair-ов за прогон набора SC-1..SC-6 |
| AC-9 | Судья ≠ генератор; judge-промпт не раскрывает режим/модель генератора | T-13 |
| AC-10 | Экспорт MD и JSON воспроизводит все артефакты сессии | T-27, T-35 |
| AC-11 | Ни один файл вне директории компонента не изменён (кроме регистрации и миграции по конвенции) | ревью diff |
| AC-12 | Каждая интеграция (Assistant/WikiBrain/экспорт) отключаема независимо | ревью + T-26/T-27 при включённых флагах |
| AC-13 | Эксперимент 15.5–15.6 проведён и зафиксирован; решение по режимам документировано | отчёт Фазы 6 |
| AC-14 | Все unit-тесты без сети; интеграционные — по паттернам OS | CI [AU-Q-A11] |

---

## 19. Ограничения и нерешённые вопросы

### 19.1 Ограничения (принятые)

- Максимум 4 входных концепции; концепция ≤2000 симв.
- Без стриминга кандидатов (пакетный ответ S2); прогресс — по этапам.
- Без автоматических cross-компонентных действий: любые передачи результатов — ручные или через подтверждённые аудитором механизмы.
- Метрики judge — 0–10 с известными смещениями; система не скрывает это (бейдж «независимая оценка», код-метрики рядом).
- Точность unblending ограничена честностью LLM: трассы проверяются формально (ссылки), но семантическая корректность — только judge/аудитом.

### 19.2 Нерешённые вопросы (требуют решения владельца/аудита)

1. Поддерживает ли LLM-слой OS нативный structured output и отмена вызова? [AU-Q-A2] — влияет на AC-8 и весь repair-дизайн.
2. Существует ли EmbeddingsService? [AU-Q-A3] — определяет метрику embeddingDistance и фильтр близости.
3. Расширяемый ли реестр действий Assistant? [AU-Q-A9] — определяет Фазу 5a.
4. Есть ли механизм передачи артефактов между компонентами? [AU-Q-A12] — определяет Фазу 5b.
5. Конвенция размещения компонента и панелей? [AU-Q-A1] — блокирует merge Фазы 1.
6. Финальное решение по режимам (два режима vs один с флагом) — после Фазы 6.

### 19.3 Реестр [AU-Q] (сводный, для закрытия аудитом)

A1 — реестр панелей/конвенция размещения; A2 — LLM-слой (structured output, отмена, стоимость, реестр моделей); A3 — EmbeddingsService; A4 — DI (registerFactory, lifetime); A5 — Dexie (версия, миграции, конвенции); A6 — промпты/skills (хранение, версионирование); A7 — EventBus (сигнатуры, конвенции имён); A8 — UI-примитивы; A9 — Assistant actions (расширяемость, контракт); A10 — экспорт (механизм, переиспользование); A11 — тестовая инфраструктура (раннер, моки, CI); A12 — межкомпонентные передачи (Wiki Brain вход, Projects/Research выход).

---

## 20. Отчёт о самопроверке (раздел 16 задания)

| Критерий задания | Статус |
|---|---|
| 1. Был ли реально исследован исходный код? | **НЕТ — код недоступен; это зафиксировано в первом документе с протоколом проверки; аудит заменён программой аудита (Фаза 0)** |
| 2. Все ли утверждения о существующих API подтверждены? | Утверждений о коде OS нет; все зависимости оформлены [AU-Q] с вопросами аудита |
| 3. Нет ли выдуманных путей/сервисов? | Пути/сервисы OS не утверждаются; собственные пути компонента помечены [PROPOSED] и зависят от [AU-Q-A1] |
| 4. Понятно, что реализуется? | Да: границы (раздел 2), сценарии (3), алгоритм (5), модель (7–8) |
| 5. Определимы ли конкретные изменения? | Да, после Фазы 0; до неё — защищённая структура + правила Фаз (16) |
| 6. Проверяемые критерии завершения? | Да: T-01..T-35, AC-1..AC-14, критерии фаз |
| 7. Дублирующие механизмы? | Нет: порты-адаптеры; запрет параллельных DI/EventBus/хранилищ (16, правила) |
| 8. Архитектура превышает потребности? | Нет: 1–2 вызова в режиме, минимум слоёв, Creative-режим как дешёвая альтернатива; упрощение — ось эксперимента Фазы 6 |
| 9. Поэтапная реализуемость без перестройки OS? | Да: Фаза 1 вообще не касается OS; Фазы 2–5 — тонкие адаптеры |
| 10. Достаточно ли для самостоятельной работы OpenCode/Codex? | Да, при передаче вместе с Документом 1 и доступом к репозиторию: кодирующий агент обязан начать с Фазы 0 |

**Явное указание критического пробела (по требованию задания):** ключевой критерий 1 («исходный код реально исследован») **не выполнен** — SuperAgents OS недоступна в этой среде (приватный репозиторий; протокол поиска — Документ 1, раздел 1). Все инженерные решения, зависящие от кода, изолированы в [AU-Q] и портах; ТЗ implementation-ready условно: оно становится полностью готовым к передаче кодирующему агенту после выполнения Фазы 0 (аудита) владельцем репозитория или агентом с доступом.

---

*Документ 2 из 2. Сопровождается: `CONCEPT_BLENDING_REPOSITORY_AUDIT_RU.md` (Документ 1). Термины операции соответствуют предыдущему исследованию (отчёт «Концептуальный блендинг как операция AI OS», декабрь 2026).*
