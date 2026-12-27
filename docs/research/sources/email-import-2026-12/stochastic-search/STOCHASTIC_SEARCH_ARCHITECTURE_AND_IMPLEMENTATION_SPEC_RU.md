<!-- Source: self-sent Gmail thread 1a27b93c13a6456e, 15 December 2026. Extracted from the final specification section of the email body. Historical specification snapshot; not an assertion of current implementation. -->

# Stochastic Search Engine — Спецификация архитектуры и реализации v2.0

**Проект:** SuperAgents OS · **Компонент:** Stochastic Search Engine
**Документ:** улучшенная техническая спецификация, готовая к передаче в
OpenCode
**Версия:** 2.0 (замена ТЗ v1.0) · **Дата:** 2026-12-15
**Обоснование каждого решения:**
`STOCHASTIC_SEARCH_DEEP_TECHNICAL_RESEARCH_RU.md` (далее — [Исследование],
с указанием раздела)

---

## 1. Назначение и рамка

Stochastic Search Engine — самостоятельная панель + сервис SuperAgents OS,
которая многократно (N = 10–500) отправляет один и тот же исследовательский
вопрос одной и той же модели, сохраняет все оригинальные ответы, извлекает
из них отдельные находки, выявляет смысловые дубли и противоречия,
группирует материал и собирает два Markdown-документа: `raw_research.md`
(все оригиналы) и `research_result.md` (анализ, дедупликация, противоречия,
синтез, provenance).

Компонент **не является** Multi-Agent Debate, Council, Tree/Graph of
Thoughts, MCTS или системой оркестрации. Это движок покрытия пространства
ответов одной модели: нет ролей, нет коммуникации между запусками, нет
голосования за «правильный» ответ, нет автообновления других компонентов OS.

**Принципиальные инварианты** (нарушение любого = баг P0):

- I1. Оригинальные ответы неизменяемы и не удаляются никогда.
- I2. Любая находка прослеживается до прогона (run_id) и фрагмента
исходного текста.
- I3. Объединение дублей — это группа ссылок, а не замена текста; операция
обратима.
- I4. Противоречия никогда не разрешаются автоматически и не сливаются с
дублями.
- I5. Частота встречаемости находки — сигнал распространённости, не
истинности.
- I6. Повторный анализ и пересборка отчётов не требуют повторной генерации.
- I7. Размер чата/контекста LLM не ограничивает размер итогового документа.

## 2. Ключевые проектные решения (зафиксировано по результатам исследования)

| # | Решение | Обоснование |
|---|---|---|
| D1 | seed между запусками **не фиксируется**; seed и `system_fingerprint`
сохраняются в метаданных прогона | Фиксированный seed даёт почти идентичные
ответы и уничтожает покрытие [Исследование §2.2] |
| D2 | Дефолтные параметры diversity: `temperature: 1.0`, `top_p: 0.95`.
Для Anthropic — только один из temperature/top_p. UI предупреждает о
моделях с игнорируемыми/неподдерживаемыми sampling-параметрами |
[Исследование §2.2, §2.4] |
| D3 | Планировщик прогонов: p-queue (concurrency +
`intervalCap`/`interval` = RPM) + собственный TPM-бакет + p-retry (backoff
с jitter) + AbortController (Stop) | [Исследование §6.1] |
| D4 | Экстракция находок — **один LLM-вызов на прогон**, JSON Schema через
constrained decoding; схема определяется в Zod 4 (`z.toJSONSchema()`),
валидация `safeParse` | Lost in the Middle [Исследование §3.3];
переносимость схем [§3.1] |
| D5 | Дедупликация трёхуровневая: auto-merge (cos ≥ τ_high) → LLM-judge
(τ_mid-зона, батч, перестановка позиций) → auto-keep; лексический гвард
отрицаний форсирует пары в LLM-тир | Слепота к отрицаниям [Исследование
§4.6], несопоставимость порогов [§4.5] |
| D6 | Косинусная близость — brute-force Float32Array в Web Worker (n ≤
10000); ANN-индексы не вводятся | Расчёт [Исследование §4.2] |
| D7 | Тематическая кластеризация — Louvain (graphology) на kNN-графе
сходства; группировка дублей — Union-Find | [Исследование §4.3] |
| D8 | Противоречия: кандидаты (внутри дедуп-групп + BM25-перекрытие
сущностей/чисел) → батчная LLM-классификация пар по 6-way таксономии с
confidence. Никогда n² | [Исследование §5.4–5.7] |
| D9 | Эмбеддинги — существующий Embeddings Service; модель обязана быть
мультиязычной (ответы на русском) | [Исследование §4.6] |
| D10 | Векторный поиск для интерактивных запросов — существующий Orama
(`vector[N]`, hybrid); для batch-дедупликации не используется | Orama 3.x
уже поддерживает [Исследование §4.2] |
| D11 | Хранение — Dexie 4.x: новая группа таблиц в существующей
инфраструктуре; оригиналы append-only; анализ версионирован
(`analysis_version`); все ключи идемпотентны (bulkPut) | [Исследование
§7.1–7.2] |
| D12 | Сборка Markdown — чистая функция от сохранённых данных (массив
секций → Blob); таблицы markdown-table; навигация якорями
`RUN-001`/`F-014`; сохранение showSaveFilePicker → fallback `a[download]` |
[Исследование §8, §6.4] |
| D13 | LLM-синтез — опциональный этап, map-reduce по кластерам; при
отключении отчёт собирается из структурированных находок без LLM | ТЗ §4.8 |
| D14 | Метрики исследования: «эффективно уникальных ответов k/N», кривая
насыщения (новые находки на прогон), встречаемость находок, согласованность
| [Исследование §2.4, §5.4] |
| D15 | Новых тяжёлых зависимостей нет: разрешены только p-queue, p-retry
(или собственный backoff), jsonrepair, markdown-table, graphology +
graphology-communities-louvain; marked — если ещё не в проекте |
[Исследование §10] |

## 3. Функциональные требования

Идентификаторы FR-x используются в тестах и критериях приёмки. Приоритет:
**M** (must, v1) / **S** (should, v1 если дёшево) / **L** (later, вне v1).

### 3.1. Research Input

- **FR-01 (M)** Создание исследования: один исследовательский вопрос
(обязательное поле), выбранная модель+провайдер через LLMRegistry,
количество запусков N (default 10, диапазон 1–500 с предупреждением о
стоимости > 100), параметры генерации (temperature, top_p,
max_output_tokens), параметры параллельного выполнения (concurrency 1–10
default 3, RPM/TPM-лимиты с разумными дефолтами per-provider).
- **FR-02 (M)** Pre-flight панель до запуска: расчётная стоимость
(редактируемые цены, сохраняются с датой), оценка длительности по RPM/TPM,
предупреждение о неподдерживаемых/игнорируемых sampling-параметрах
выбранной модели, подтверждение пользователем.
- **FR-03 (M)** Проверка возможностей провайдера: матрица возможностей
(seed / temperature / top_p / top_k) на уровне LLMRegistry; если модель
детерминированна de facto (temp=0 или игнорирует параметры) — явное
предупреждение в UI: «разные ответы не гарантируются».
- **FR-04 (M)** Валидация входа: непустой вопрос (≤ 4000 символов), N ≥ 1,
max_output_tokens в пределах модели.

### 3.2. Stochastic Runner

- **FR-05 (M)** Каждый прогон: уникальный `run_id`; строго одинаковый
исходный промпт (вопрос + системный промпт конфигурации, зафиксированный в
исследовании); никакие результаты предыдущих прогонов не попадают во вход;
полный ответ сохраняется до начала любого анализа.
- **FR-06 (M)** Независимость: параллелизм через p-queue; rate limiting RPM
(`intervalCap`) + TPM-бакет по ожидаемым output-токенам; при 429/529 —
экспоненциальный backoff с jitter (max 3 попытки на прогон).
- **FR-07 (M)** Ошибка одного прогона не останавливает исследование: прогон
получает статус `failed` с текстом ошибки; остальные продолжаются.
- **FR-08 (M)** Остановка (Stop): отмена очереди, отмена in-flight через
AbortSignal; уже завершённые прогоны сохраняются; исследование переходит в
`stopped`, доступное для возобновления (дозапуск недостающих прогонов).
- **FR-09 (M)** Возобновление после закрытия вкладки/перезагрузки: очередь
персистентна (planned-прогоны в Dexie); при открытии исследования со
статусом running — диалог «продолжить/остановить».
- **FR-10 (M)** Метаданные прогона: model, provider, версия модели (если
доступна), параметры генерации, seed (если задан
провайдером/пользователем), system_fingerprint (если возвращается),
timestamp начала/конца, длительность, usage (prompt/completion/total tokens
— если провайдер вернул), статус, текст ошибки, хэш ответа (для быстрой
проверки точных дублей).

### 3.3. Raw Results Storage

- **FR-11 (M)** Append-only: запись прогона один раз; обновление разрешено
только для полей статуса/ошибки/usage. Сырой текст ответа неизменяем
(инвариант I1).
- **FR-12 (M)** Оригиналы доступны для просмотра в UI в любой момент,
независимо от состояния анализа.

### 3.4. Finding Extraction

- **FR-13 (M)** Извлечение — один LLM-вызов на успешный прогон: переносимая
JSON Schema (Zod → JSON Schema): плоский объект, все поля required (null
вместо пропуска), `additionalProperties:false`, только
type/enum/required/items.
- **FR-14 (M)** Каждая находка: `finding_id` (детерминированный:
research_id + run_id + порядковый номер), исходная формулировка (verbatim),
нормализованная формулировка (для сравнения; не заменяет исходную),
категория (enum:
fact/observation/idea/hypothesis/interpretation/recommendation/question/limitation/other),
описание-квалифайеры (условия, версии, даты, скоуп — если есть в тексте),
ссылка run_id + индекс сегмента + офсеты.
- **FR-15 (M)** Промпт атомарной декомпозиции по образцу FActScore:
«разложи ответ на короткие утверждения, каждое передаёт одну единицу
информации; сохрани дословные формулировки; не превращай
гипотезу/идею/мнение в факт — пометь категорию».
- **FR-16 (M)** Конвейер нарушений схемы: проверка finish_reason (обрезка →
прогон помечается `extraction_truncated`, retry один раз с бо́льшим
max_tokens) → jsonrepair → JSON.parse → Zod safeParse → один retry с
текстом ошибки в промпте → финальная неудача: статус `extraction_failed`,
прогон остаётся в raw_research.md, в статистике отчёта.
- **FR-17 (S)** Локальная предсегментация marked.lexer (заголовки/списки;
код-блоки и таблицы — непрозрачные атомарные блоки, сохраняемые verbatim и
линкуемые, но не декомпозируемые) — используется как контекст для промпта и
как фолбэк-сегментация при `extraction_failed` (находки с пометкой
`heuristic: true`).

### 3.5. Semantic Deduplication

- **FR-18 (M)** Эмбеддинги всех находок батчами (100–200 на запрос) через
Embeddings Service; вектора кэшируются в Dexie (Float32Array) — повторный
анализ не пере-энкодит.
- **FR-19 (M)** Гибридная генерация кандидатов: cosine top-k (k=5) ∪ Orama
BM25 top-k (k=5) на нормализованных формулировках.
- **FR-20 (M)** Трёхуровневое решение для каждой пары кандидатов:
  - cos ≥ τ_high (default 0.92, калибруется) и гвард отрицаний не сработал
→ **auto-merge**;
  - τ_mid ≤ cos < τ_high (default полоса 0.80–0.92) **или** сработал гвард
отрицаний → **LLM-judge** (батч 10–20 пар, перестановка позиций, вердикт +
confidence);
  - ниже → **auto-keep**.
- **FR-21 (M)** Гвард отрицаний: лексический чек пары на частицы
отрицания/ограничения (ru: не, нет, нельзя, без, только, кроме; en: not,
no, never, without, only, except) в одной формулировке и отсутствие в
другой → форс-роут в LLM-judge независимо от косинуса.
- **FR-22 (M)** Группировка: Union-Find по рёбрам auto-merge + LLM-merge →
merge-группы. Группа хранит: ID представителя, все member finding_id,
счётчик повторений, все исходные формулировки, существенные различия (поле
`differences`, заполняется LLM-judge при merge).
- **FR-23 (M)** UI калибровки: гистограмма распределения косинусов
пар-кандидатов, маркеры τ_high/τ_mid, перезапуск дедупликации с новыми
порогами без пере-энкодинга (пересчёт < 1 c при n ≤ 5000).
- **FR-24 (M)** Настройки дедупликации сохраняются в `analysis_config`;
изменение порога после анализа — новая `analysis_version` (старая
сохраняется).

### 3.6. Contradiction Detection

- **FR-25 (M)** Кандидаты на противоречия: (a) пары внутри одной
merge-группы или с cos ≥ τ_mid, не слитые (включая все пары, где сработал
гвард отрицаний); (b) пары с перекрытием сущностей/чисел по BM25 из разных
кластеров. Кап на пару находок: топ-10 кандидатов; общий бюджет вызовов
задаётся в конфигурации (default ≤ 2000 LLM-вызовов на анализ) с оценкой до
запуска.
- **FR-26 (M)** Батчная LLM-классификация пар по таксономии: `equivalent /
contradicting / complementary-different-conditions /
version-or-time-specific / perspective-difference / unrelated` + confidence
0–100 + краткое обоснование. Определения классов и по одному примеру — в
системном промпте судьи.
- **FR-27 (M)** Промпт судьи явно требует: сравнить полярность (отрицание),
квантификаторы (все/некоторые/только), условия применимости, версии и даты;
«утверждения противоречат, только если не могут быть истинны одновременно
при одинаковых условиях, версиях и временны́х рамках».
- **FR-28 (M)** Каждой паре передаётся контекст: исходное предложение +
квалифайеры обеих находок (не только нормализованная формулировка).
- **FR-29 (M)** Результат: contradiction-группы (пары с вердиктом
contradicting + участвующие находки), статус `potential_contradiction`;
подтверждение человеком — UI-действие (статус `confirmed_contradiction` /
`dismissed`). Никакого авторазрешения (инвариант I4).
- **FR-30 (S)** Двусторонний суд (A→B и B→A) для пар с confidence < 70;
расхождение вердиктов → понижение confidence и в очередь ревью.

### 3.7. Clustering and Ordering

- **FR-31 (M)** Тематическая кластеризация: kNN-граф (k=10, вес = косинус)
по **всем** находкам (включая члены merge-групп) → Louvain (graphology).
Каждая находка получает cluster_id; одиночки — кластер «unclustered».
- **FR-32 (M)** Заголовки кластеров: топ-термины кластера по
TF-IDF/BM25-весам Orama локально (без LLM) + (S) опционально один LLM-вызов
на кластер для человекочитаемого названия (бюджет ≤ 50 вызовов).
- **FR-33 (M)** Сортировка в отчёте: кластеры по числу уникальных находок
(убыв.), внутри кластера — по встречаемости (число прогонов), затем по
finding_id (стабильность).

### 3.8. Research Synthesis и Export

- **FR-34 (S)** Опциональный LLM-синтез: map-reduce по кластерам (сводка
кластера ≤ N находок за вызов) → финальный синтез по сводкам; все вызовы
учитываются в токен-статистике; переключаем выкл (default: вкл для N ≤ 100
прогонов).
- **FR-35 (M)** При выключенном синтезе Executive Summary собирается
локально: топ-кластеры, число уникальных/повторяющихся находок,
противоречия, кривая насыщения — без LLM.
- **FR-36 (M)** `raw_research.md`: параметры исследования, вопрос, полный
список прогонов со статусами и метаданными, каждый полный ответ с якорем
`RUN-xxx`, ошибки/предупреждения. Никакой дедупликации.
- **FR-37 (M)** `research_result.md`: 14 секций по структуре ТЗ §6.2
(Research Metadata → … → Processing Statistics). Для каждой находки/группы:
утверждение, «обнаружено в k из N запусков», список источников RUN-xxx, все
исходные формулировки. Формат — по образцу ТЗ.
- **FR-38 (M)** Сборка — чистая функция от данных (идемпотентная,
байт-в-байт воспроизводимая при тех же данных и конфигурации); пересборка
не вызывает LLM (кроме FR-34, кэшируемого).
- **FR-39 (M)** Экспорт: `showSaveFilePicker` (при поддержке) → fallback
`a[download]` + Blob, обязательный `revokeObjectURL`; сборка секциями в
Blob-массив (без `+=`-конкатенаций).
- **FR-40 (M)** Большие исследования: batch-обработка всех этапов (единица
работы = прогон/пара/кластер), промежуточное сохранение после каждой
единицы, сборка документа частями. Ни один этап не требует «всё в один
контекст LLM».

### 3.9. Статусы и управление

- **FR-41 (M)** Статусы исследования: `created → running → stopping →
stopped | completed | completed_with_errors | failed | cancelled`; анализ:
`pending → running → completed | failed` на каждый этап
(extraction/embedding/dedup/judge/contradictions/clustering/synthesis/export).
- **FR-42 (M)** Повторное открытие исследования из списка исследований;
повторный анализ (сброс статусов этапов B+ при сохранении этапа A) — с
явным подтверждением и созданием новой `analysis_version`.
- **FR-43 (M)** Токен-бюджет на исследование (задаётся при создании):
суммарные токены всех LLM-вызовов (генерация + анализ); при исчерпании —
пауза с диалогом «увеличить бюджет / остановиться».

## 4. Архитектура

### 4.1. Компоненты и потоки

```text
Kernel → Services → Panels (существующая архитектура SuperAgents OS)

┌────────────────────────────────────────────────────────────────────┐
│ Panel: StochasticSearchPanel (React 19, Zustand store) │
│ ├── ResearchForm (вопрос, модель, N, параметры, pre-flight) │
│ ├── ProgressView (прогоны, статусы, счётчики, кривая насыщения) │
│ ├── RunsBrowser (оригинальные ответы) │
│ ├── FindingsView (находки, merge-группы, кластеры, фильтры) │
│ ├── ContradictionsView (карточки пар, ручное подтверждение) │
│ └── ExportView (сборка, экспорт двух .md) │
└───────────────┬────────────────────────────────────────────────────┘
                │ вызывает через DI (lazy registerFactory)
┌───────────────▼────────────────────────────────────────────────────┐
│ Service: StochasticSearchService (оркестратор, state machine) │
│ ├─ EventBus: stochastic_search:* (progress/run_done/stage_done) │
│ ├─ StochasticRunner (p-queue + TPM-бакет + p-retry + Abort) │
│ │ └─ LLMRegistry → provider adapter (существующий) │
│ ├─ RunStorage (Dexie, append-only) │
│ ├─ FindingExtractor (Zod-схема + jsonrepair + marked-сегментация) │
│ ├─ DeduplicationEngine (Worker: cosine; Union-Find; гвард отриц.) │
│ │ ├─ Embeddings Service (существующий) │
│ │ └─ Orama (существующий: BM25/hybrid, interactive queries) │
│ ├─ ContradictionDetector (кандидаты → батчный LLM-суд) │
│ ├─ FindingsClusterer (Louvain через graphology, Worker) │
│ ├─ ResearchSynthesizer (map-reduce по кластерам, опционально) │
│ └─ MarkdownExporter (markdown-table, Blob-сборка, File System API)│
└────────────────────────────────────────────────────────────────────┘
```

### 4.2. Контракты модулей

| Модуль | Назначение | Вход | Выход | Ошибки | Повторное выполнение |
|---|---|---|---|---|---|
| StochasticSearchService | Управление жизненным циклом исследования, state
machine, координация этапов | ResearchConfig | Research, статусы, события
EventBus | Любые — логируются, исследование продолжает работать | Да:
идемпотентные переходы по статусам |
| StochasticRunner | Независимые генерации с rate limiting | RunTask[] (все
параметры из ResearchConfig) | RunRecord[] (полные ответы + метаданные) |
ProviderError (retry → failed-статус прогона), AbortError (Stop) | Да:
planned-прогоны персистентны; resume продолжает незавершённые |
| RunStorage | Append-only хранение оригиналов | RunRecord | RunRecord[],
запросы по research_id/status | QuotaExceededError | Запись идемпотентна
(bulkPut по run_id) |
| FindingExtractor | Извлечение находок из одного ответа | RunRecord |
Finding[] | SchemaError (конвейер FR-16), ExtractionFailed | Да: повторный
вызов на прогон с failed-экстракцией |
| DeduplicationEngine | Кандидаты, трёхуровневое решение, merge-группы |
Finding[] + вектора + BM25 | SimilarityPair[], MergeGroup[] | LLMJudgeError
(пара → keep без слияния), WorkerError | Да: пересчёт от кэша векторов |
| ContradictionDetector | Кандидаты пар → LLM-классификация | Finding[],
MergeGroup[], SimilarityPair[] | ContradictionGroup[] | LLMJudgeError (пара
→ отложена), BudgetExceeded (стоп + отчёт) | Да: несудённые пары — статус
pending |
| FindingsClusterer | Тематические кластеры | Finding[] + вектора |
Cluster[] (label, member_ids) | — (локальный, детерминированный) | Да:
чистая функция |
| ResearchSynthesizer | Опциональный LLM-синтез | Cluster[] + Finding[] +
сводки | SynthesisSections | LLMError (секция → локальная заглушка FR-35) |
Да: кэш сводок по cluster_id |
| MarkdownExporter | Сборка двух документов | research_id (+
analysis_version) | Blob raw_research.md, Blob research_result.md |
ExportError | Да: чистая функция, бесконечно пересобираемая |

### 4.3. Pipeline (state machine исследования)

```text
[A. GENERATION]──►[B. EXTRACTION]──►[C. EMBEDDING]──►[D. DEDUP]──►[E.
CONTRADICTIONS]──►[F. CLUSTERING]──►[G. SYNTHESIS*]──►[H. EXPORT READY]
      │ │ │ │
│ │ │
      └─ единица: прогон ┴─ прогон ──┴─ батч эмбеддингов ┴─ пара ─┴─ батч
пар ─┴─ разово (Worker) ┴─ кластер ─┴─ разово ┘
```

Правила:

1. Этапы B–H выполняются только для прогонов со статусом `succeeded`.
2. Каждый этап персистирует результат каждой единицы работы немедленно
(после прогона / после батча / после пары).
3. Возобновление: service при старте читает статусы единиц и запускает
только незавершённые.
4. Повторный анализ (новая analysis_version): копирует raw runs (ссылочно),
сбрасывает этапы B–H.
5. `G. SYNTHESIS` помечен `*` — опционален; при отключении отчёт собирается
локально (FR-35).
6. Экспорт (H) доступен в любой момент после A: raw_research.md — уже после
завершения генерации; research_result.md — по мере готовности этапов
(незавершённые секции помечаются «этап не завершён», но документ
собирается).

### 4.4. Модель исполнения: локально / LLM / пакетно / параллельно / после
всех запусков

| Операция | Где | Режим | Параллельность | Когда относительно запусков |
|---|---|---|---|---|
| Генерация ответов (A) | LLM | по одному запросу на прогон | да, p-queue
concurrency + RPM/TPM (3–10 параллельно) | — |
| Сегментация marked (B, пре-шаг) | локально | пакетно (все прогоны) |
Worker | по мере поступления прогонов (инкрементально, не ждать все N) |
| Извлечение находок (B) | LLM | 1 вызов на прогон, батчи не нужны | да,
отдельная очередь с теми же лимитами | инкрементально после каждого
succeeded-прогона |
| Эмбеддинги (C) | LLM (Embeddings Service) | батчи 100–200 находок | да,
ограничено лимитами сервиса | после каждого батча находок; недостающие —
при завершении |
| Косинус + кандидаты (C/D) | локально | разово на полный набор (Worker) |
однопоточный Worker (быстро: см. §7.1) | после завершения эмбеддингов всех
находок версии анализа |
| LLM-judge дедупликации (D) | LLM | батчи 10–20 пар | да, очередь | после
построения кандидатов |
| Union-Find группировка (D) | локально | разово | синхронно, микросекунды
| после всех решений по парам |
| Кандидаты противоречий (E) | локально | разово + BM25-запросы | синхронно
| после D |
| Суд противоречий (E) | LLM | батчи 10–20 пар | да, очередь | после
генерации кандидатов |
| Кластеризация Louvain (F) | локально | разово (Worker) | однопоточный |
после C (требует все вектора) |
| Синтез (G) | LLM (опционально) | map-reduce: по кластерам | да, очередь |
после D/E/F |
| Сборка Markdown (H) | локально | секциями, Blob-массив | синхронно или
Worker | в любой момент после A (raw) / после соответствующих этапов
(result) |

Принципы: (1) всё, что можно посчитать локально — локально (нулевая
стоимость, детерминизм, офлайн); (2) LLM-вызовы — только там, где нужна
семантика (экстракция, суд, синтез), всегда батчами и с бюджетом; (3)
инкрементальность: этапы B и C стартуют до завершения генерации (по мере
succeeded-прогонов), тяжёлые разовые локальные шаги (косинус, Louvain) —
после полноты данных; (4) никакая операция не требует «все ответы в одном
контексте LLM» (инвариант I7).

## 5. TypeScript interfaces (целевые контракты v1)

```typescript
// ===== Исследование =====
export type ResearchStatus =
  | 'created' | 'running' | 'stopping' | 'stopped'
  | 'completed' | 'completed_with_errors' | 'failed' | 'cancelled';

export interface ResearchConfig {
  question: string; // один вопрос, ≤ 4000 символов
  modelId: string; // из LLMRegistry
  providerId: string;
  plannedRuns: number; // N, 1..500
  generation: {
    temperature?: number; // undefined = провайдерский дефолт
    topP?: number; // для Anthropic взаимоисключающе с
temperature
    maxOutputTokens: number;
    systemPrompt?: string; // фиксируется в исследовании,
одинаков для всех прогонов
  };
  runner: {
    concurrency: number; // 1..10, default 3
    rpmLimit: number; // default per-provider
    tpmLimit: number; // default per-provider
  };
  budget: { maxTotalTokens: number }; // FR-43
  prices?: { // для pre-flight расчёта,
редактируемые
    inputPer1M: number; outputPer1M: number; capturedAt: string;
  };
}

export interface Research {
  researchId: string; // uuid
  createdAt: string;
  status: ResearchStatus;
  config: ResearchConfig;
  effectiveRuns: number; // фактически planned после
stop/resume
  analysisVersion: number; // инкремент при повторном анализе
  stats?: ResearchStats; // см. §8.3
}

// ===== Прогон =====
export type RunStatus =
  | 'planned' | 'running' | 'succeeded' | 'failed' | 'cancelled';

export interface RunRecord {
  runId: string; // uuid
  researchId: string;
  seq: number; // человекочитаемый номер: RUN-001
  status: RunStatus;
  // вход (копия на момент запуска — иммутабельна)
  prompt: string; // точный отправленный промпт
  params: ResearchConfig['generation'];
  seed?: number; // если задан
  // результат
  answer?: string; // ПОЛНЫЙ оригинал; неизменяем после
записи
  systemFingerprint?: string; // OpenAI
  modelVersion?: string;
  answerHash?: string; // SHA-256, для детекции точных
дублей
  usage?: { promptTokens?: number; completionTokens?: number; totalTokens?:
number };
  // служебное
  startedAt?: string; finishedAt?: string;
  durationMs?: number;
  errorText?: string;
  retryCount?: number;
}

// ===== Находка =====
export type FindingCategory =
  | 'fact' | 'observation' | 'idea' | 'hypothesis' | 'interpretation'
  | 'recommendation' | 'question' | 'limitation' | 'other';

export interface Finding {
  findingId: string; // `${researchId}:${runId}:${seq}` —
детерминированный
  researchId: string;
  analysisVersion: number;
  runId: string;
  runSeq: number; // для отображения RUN-xxx
  seqInRun: number;
  category: FindingCategory;
  verbatimText: string; // исходная формулировка, неизменяема
  normalizedText: string; // для сравнения; НЕ заменяет
verbatim
  qualifiers?: string; // «в Node 20+», «для малых команд»,
«на 2023 год»
  segmentIndex: number; // индекс markdown-сегмента в ответе
  charStart: number; charEnd: number; // офсеты в ответе
  heuristic?: boolean; // true = фолбэк-сегментация без LLM
  embedding?: Float32Array; // кэш (или отдельная таблица по
объёму)
}

// ===== Дедупликация =====
export interface SimilarityPair {
  researchId: string; analysisVersion: number;
  findingIdA: string; findingIdB: string;
  cosine: number; // brute-force, Worker
  bm25Score?: number;
  candidateSource: 'cosine' | 'bm25' | 'both' | 'intra-cluster';
  decision: 'auto_merge' | 'llm_merge' | 'keep' | 'llm_keep' | 'pending';
  judgeVerdict?: 'equivalent' | 'not_equivalent' | 'unclear';
  judgeConfidence?: number; // 0..100
  judgeReason?: string;
  negationGuard: boolean; // сработал гвард отрицаний
}

export interface MergeGroup {
  groupId: string; //
`${researchId}:${analysisVersion}:g${n}`
  researchId: string; analysisVersion: number;
  representativeFindingId: string;
  memberFindingIds: string[]; // все члены; тексты НЕ удаляются
  occurrenceCount: number; // в скольких прогонах встречается
  sourceRunSeqs: number[]; // RUN-xxx для отчёта
  verbatimVariants: string[]; // все исходные формулировки
  differences?: string; // существенные различия (от
LLM-judge)
}

// ===== Противоречия =====
export type ContradictionVerdict =
  | 'equivalent' | 'contradicting' | 'complementary-different-conditions'
  | 'version-or-time-specific' | 'perspective-difference' | 'unrelated';

export interface ContradictionPair {
  pairId: string; researchId: string; analysisVersion: number;
  findingIdA: string; findingIdB: string;
  verdict: ContradictionVerdict;
  confidence: number; // 0..100
  reason: string;
  judgeModelId: string;
  status: 'potential' | 'confirmed' | 'dismissed'; // confirmed/dismissed
— только человеком
  candidateReason: string; // почему пара стала кандидатом
}

export interface ContradictionGroup {
  groupId: string; researchId: string; analysisVersion: number;
  pairIds: string[];
  summary: string; // описание различия
  status: 'potential' | 'confirmed' | 'dismissed';
}

// ===== Кластеры =====
export interface Cluster {
  clusterId: string; researchId: string; analysisVersion: number;
  label: string; // TF-IDF-термины или LLM-название
  labelSource: 'tfidf' | 'llm';
  memberFindingIds: string[];
}

// ===== Этапы и события =====
export type PipelineStage =
  | 'generation' | 'extraction' | 'embedding' | 'dedup'
  | 'contradictions' | 'clustering' | 'synthesis' | 'export';

export interface StageState {
  researchId: string; analysisVersion: number; stage: PipelineStage;
  status: 'pending' | 'running' | 'completed' | 'failed';
  doneUnits: number; totalUnits: number;
  startedAt?: string; finishedAt?: string; errorText?: string;
}

// ===== Сервисные контракты =====
export interface StochasticRunner {
  start(researchId: string, signal: AbortSignal): Promise<void>;
  // p-queue: { concurrency, intervalCap: rpmLimit, interval: 60_000 }
  // TPM-бакет: резервирование expectedOutputTokens перед .add()
  stop(researchId: string): Promise<void>; // abort + дождаться in-flight
}

export interface FindingExtractor {
  extractRun(run: RunRecord, signal: AbortSignal): Promise<Finding[]>;
  // 1 LLM-вызов; конвейер нарушений FR-16
}

export interface DeduplicationEngine {
  buildCandidates(f: Finding[]): Promise<SimilarityPair[]>; // Worker
+ Orama
  resolve(pairs: SimilarityPair[], cfg: DedupConfig, signal: AbortSignal):
Promise<MergeGroup[]>;
}

export interface DedupConfig {
  tauHigh: number; // default 0.92
  tauMid: number; // default 0.80
  judgeBatchSize: number; // 10..20
  maxJudgeCalls: number; // default 2000
}

export interface ContradictionDetector {
  buildCandidates(findings: Finding[], groups: MergeGroup[], pairs:
SimilarityPair[]): Promise<ContradictionPair[]>;
  classifyBatch(pairs: ContradictionPair[], signal: AbortSignal):
Promise<ContradictionPair[]>; // 10–20 пар/вызов
}

export interface MarkdownExporter {
  buildRaw(researchId: string): Promise<Blob>;
  buildResult(researchId: string, analysisVersion: number): Promise<Blob>;
  // чистые функции от Dexie-данных; никаких LLM-вызовов
  save(blob: Blob, filename: string): Promise<void>;
  // showSaveFilePicker → fallback a[download] + revokeObjectURL
}
```

## 6. Схема хранения (Dexie / IndexedDB)

Новая группа таблиц в существующей Dexie-инфраструктуре проекта (решение о
том же инстансе БД или отдельном Dexie-инстансе — Phase 0, по стандартам
проекта). Версия схемы — очередной `db.version(n)`.

```typescript
// Декларация Dexie (индексы после '++' / первичного ключа)
export class StochasticSearchStore extends Dexie {
  researches = this.table('research', 'researchId, status, createdAt');
  runs = this.table('run', 'runId, researchId, [researchId+status],
seq, status, answerHash');
  findings = this.table('finding', 'findingId,
[researchId+analysisVersion], runId, category');
  embeddings = this.table('embedding', 'findingId,
[researchId+analysisVersion]'); // findingId → Float32Array
  simPairs = this.table('simPair', '[researchId+analysisVersion],
decision');
  mergeGroups = this.table('mergeGroup', 'groupId,
[researchId+analysisVersion]');
  contraPairs = this.table('contraPair', 'pairId,
[researchId+analysisVersion], status');
  contraGroups= this.table('contraGroup', 'groupId,
[researchId+analysisVersion], status');
  clusters = this.table('cluster', 'clusterId,
[researchId+analysisVersion]');
  stages = this.table('stage', '[researchId+analysisVersion+stage],
status');
  synthesis = this.table('synthesis', '[researchId+analysisVersion],
sectionId'); // кэш сводок кластеров
}
```

Правила:

1. **Первичные ключи** — короткие (< 100 байт, см. Р10-обоснование в
[Исследование §7.1]); тяжёлый контент — в значениях.
2. **Идемпотентность**: все записи анализа — `bulkPut` по детерминированным
ключам; повторный прогон этапа не создаёт дублей (Р11).
3. **analysisVersion** входит в составной ключ всех аналитических таблиц:
повторный анализ не затирает предыдущий (история изменений обработки —
требование ТЗ §5); старые версии доступны для сравнения и отката настроек.
4. **runs — append-only**: обновляются только
status/errorText/usage/времена через `update()`; answer не перезаписывается
(I1).
5. **Прогресс-события** в UI — через `liveQuery` по runs/stages + EventBus
(`stochastic_search:run_completed`, `:stage_completed`,
`:research_status_changed`, `:budget_warning`).
6. **Логическая структура ТЗ §5**
(`StochasticSearch/research_{id}/manifest.json + runs/*.md +
analysis/*.json + exports/*.md`) реализуется как **структура экспорта** при
MarkdownExporter (manifest.json собирается из research+runs;
runs/run_001.md — из RunRecord; analysis/*.json — из таблиц анализа) —
физически всё живёт в Dexie.
7. `navigator.storage.persist()` при инициализации компонента;
`QuotaExceededError` — перехват с пользовательским сообщением.
8. Оценка объёма на 500 прогонов: ответы 5–25 МБ + находки ~1–5 МБ +
вектора (5000 × 1536 × 4 Б ≈ 31 МБ) — суммарно < 60 МБ против квот в
ГБ-диапазоне [Исследование §7.1].

## 7. Алгоритмы

### 7.1. Косинусная близость (Web Worker, brute-force)

```text
ВХОД: вектора v[1..n] (Float32Array, L2-нормированы на этапе эмбеддинга)
for i in 1..n:
  for j in i+1..n: # верхний треугольник
    s = dot(v[i], v[j]) # n*(n-1)/2 операций
    if s >= tauMid: emit(pair(i, j, s)) # ниже tauMid — не хранится
Сложность: n=5000 → 12.5M пар ≈ 76.8 GFLOP ≈ 0.5–3 с в JS [Исследование
§4.2]
Матрицу не материализуем; храним только пары ≥ tauMid (килобайты–мегабайты).
```

### 7.2. Трёхуровневая дедупликация

```text
1. Кандидаты: cosine top-5 на находку ∪ Orama BM25 top-5 на нормализованный
текст
2. Для каждой пары-кандидата:
   negationGuard = лексический чек (FR-21)
   if NOT negationGuard AND cosine >= tauHigh: decision = auto_merge
   elif (cosine >= tauMid) OR negationGuard: decision → LLM-judge (батч
10–20 пар,
        каждая пара в двух порядках; вердикт
equivalent/not_equivalent/unclear + confidence;
        equivalent в обоих порядках → llm_merge; иначе → llm_keep)
   else: keep
3. Union-Find по рёбрам (auto_merge ∪ llm_merge) → merge-группы
4. Группа: representative = находка с макс. встречаемостью (tie → меньший
findingId);
   occurrenceCount = число УНИКАЛЬНЫХ run_id среди членов
Бюджет: maxJudgeCalls (default 2000); при исчерпании остаток пар → pending
+ предупреждение.
```

### 7.3. Кандидаты противоречий + батчный суд

```text
Кандидаты:
  (a) все пары с решением keep/llm_keep И (cosine >= tauMid ИЛИ
negationGuard)
      — внутри merge-групп и «почти-дублей» живут отрицания (слепота
эмбеддингов)
  (b) пары из разных кластеров с перекрытием чисел/сущностей (BM25 top-3 по
каждому
      числу/термину-сущности) — «X стоит $5» vs «X стоит $10»
  (c) кап: ≤ 10 кандидатов на находку, ≤ maxJudgeCalls пар всего
Суд: батч 10–20 пар → JSON: [{pairId, verdict(6-way), confidence, reason}]
  промпт: определения классов + примеры + правила сравнения
(полярность/квантификатор/
  условия/версии/даты) + контекст обеих находок (исходное предложение +
квалифайеры)
  verdict=contradicting AND confidence>=50 → ContradictionGroup
(status=potential)
  confidence<70 → (S) повторный суд в обратном порядке; расхождение → в
очередь ревью
```

### 7.4. Тематическая кластеризация (Louvain)

```text
1. Граф graphology: вершины = все находки (не представители групп —
сохраняем полноту);
   рёбра = топ-10 соседей по косинусу (вес = косинус, если >= tauMid)
2. louvain(graph, { resolution: 1.0 }) → метки сообществ
3. Изоляты и сообщества < 3 участников → 'unclustered'
4. Заголовки: топ-5 терминов по BM25-весам внутри кластера (локально)
Детерминизм: фиксировать random seed Louvain в analysis_config (пересборка
стабильна).
```

### 7.5. Кривая насыщения

```text
Для k = 1..N (в порядке seq прогонов):
  unique(k) = число merge-групп, впервые встреченных в первых k прогонах
  marginal(k) = unique(k) - unique(k-1)
Отчёт: таблица/график marginal по k; рекомендация «остановиться», когда
marginal ≈ 0
на последних 10–20 прогонах. Считается локально из merge-групп.
```

### 7.6. Сборка Markdown (чистая функция)

```text
buildRaw(researchId):
  research + runs (по seq) → секции:
    [метаданные, вопрос, параметры, таблица прогонов (markdown-table),
     для каждого прогона: "## RUN-xxx" + статус + метаданные + полный ответ]
  parts: string[] → new Blob(parts, {type: 'text/markdown'})
buildResult(researchId, analysisVersion):
  [метаданные, вопрос, executive summary (FR-34/35), статистика,
   уникальные находки (по кластерам, сортировка FR-33),
   находки по категориям (таблица), повторяющиеся (merge-группы:
формулировки + RUN-xxx),
   редкие/уникальные (встречаемость 1), противоречия (карточки пар),
   альтернативные интерпретации (perspective-difference), ограничения
(limitation),
   синтез, provenance-таблица finding→RUN, статистика обработки]
  Якоря: <a id="F-014"></a>; ссылки [RUN-001](raw_research.md#run-001) —
относительная
  ссылка между двумя файлами в одном каталоге экспорта.
```

## 8. Обработка ошибок, масштабирование, UI

### 8.1. Таксономия ошибок и политика

| Класс | Пример | Политика |
|---|---|---|
| ProviderTemporary | 429, 529, 5xx, network | p-retry: экспон. backoff +
jitter, max 3; после — статус failed прогона, исследование продолжается |
| ProviderFatal | 401, 403, invalid model | Пауза исследования (stopping),
сообщение пользователю; resume после исправления |
| Truncation | finish_reason=length | Один retry с увеличенным max_tokens;
повторная обрезка → прогон succeeded, экстракция помечается
extraction_truncated |
| SchemaViolation | битый/невалидный JSON | Конвейер FR-16: jsonrepair →
parse → safeParse → retry с ошибкой → extraction_failed (прогон сохранён) |
| LLMJudgeError | суд не вернул вердикт для пары | Пара → keep (дедуп) /
pending (противоречия); никогда не блокирует этап |
| QuotaExceeded | IndexedDB quota | Перехват, сообщение, предложение
удалить старые исследования |
| BudgetExceeded | токен-бюджет FR-43 | Graceful пауза после завершения
in-flight; диалог |
| AbortError | Stop пользователем | Ожидаемое завершение: очередь отменена,
статусы planned → cancelled |
| WorkerError | крэш Worker | Перезапуск Worker, повтор единицы работы;
данные уже персистентны |

Все ошибки логируются в существующую систему логирования OS + пишутся в
StageState.errorText / RunRecord.errorText (видны в UI и в raw_research.md).

### 8.2. Масштабирование (проверено расчётами [Исследование §2.6, §4.2,
§5.5])

| N прогонов | Находок (реалистично) | LLM-вызовов всего | Локально |
Wall-clock (Anthropic T1, ~8 ответов/мин) |
|---|---|---|---|---|
| 10 | 150–400 | ~15–30 | < 0.1 c | ~2 мин |
| 50 | 750–2000 | ~70–130 | ~1 c | ~7–10 мин |
| 100 | 1500–4000 | ~140–300 | ~1–3 c | ~15–25 мин |
| 500 | 7500–20000 | ~700–2500 (+суд с капом 2000) | ~5–30 c (Worker) |
~1–1.5 ч |

Правила масштабирования: TPM-учёт в планировщике; эмбеддинги батчами
100–200; LLM-judge только серая зона с капом; Worker для
косинуса/Louvain/сборки; секционная сборка Blob; никаких «всё в один
промпт». Для N > 250 UI показывает предупреждение о длительности и
предлагает поэтапный режим (сначала 100, анализ, потом продолжение — resume
добавляет planned-прогоны).

### 8.3. UI (StochasticSearchPanel)

1. **ResearchForm**: вопрос (textarea, счётчик символов), выбор
модели/провайдера (LLMRegistry), N (слайдер 1–500 + число), параметры
генерации (с предупреждениями FR-03), параметры параллельности, бюджет.
**Pre-flight карточка**: стоимость, длительность, предупреждения; кнопка
«Запустить» активна только после подтверждения оценки.
2. **ProgressView**: прогресс генерации (x/N, статусы поцветно), живые
счётчики (находки, дубли, уникальные, противоречия), мини-график кривой
насыщения, кнопки Stop/Pause(v1: Stop; Pause = S).
3. **RunsBrowser**: таблица прогонов (seq, статус, длительность, токены),
клик — полный ответ; дешёвый детект точных дублей (answerHash) — бейдж
«дубликат RUN-xxx».
4. **FindingsView**: вкладки «Все / По кластерам / По категориям / Дубли /
Уникальные»; карточка находки: verbatim, категория, квалифайеры,
RUN-источники, merge-группа (с возможностью «разъединить» — ручное
редактирование группы); панель калибровки порогов (гистограмма, FR-23).
5. **ContradictionsView**: карточки пар (две формулировки + условия +
вердикт + confidence + reason + RUN-ссылки), действия «Подтвердить
противоречие» / «Отклонить» (status → confirmed/dismissed), фильтр по
статусу.
6. **ExportView**: статус этапов (8 стадий с прогрессом), кнопки «Собрать
raw_research.md» / «Собрать research_result.md», повторная сборка в любой
момент, предпросмотр первой секции; выбор — синтез вкл/выкл.
7. **Список исследований** (левая навигация панели): статус, дата, N,
счётчики; открытие/возобновление/повторный анализ (новая analysis_version,
с подтверждением).

Реактивность: Zustand-стор на `liveQuery` Dexie + подписка на EventBus; все
тяжёлые вычисления — Worker, UI не блокируется (НФТ-9).

## 9. Тесты

Стек — по стандартам проекта (предположительно Vitest; зафиксировать на
Phase 0). Моки: LLMRegistry (записанные ответы провайдеров, включая битые
JSON и 429), Embeddings Service (детерминированные вектора).

### 9.1. Unit

- U1. Scheduler: RPM/TPM-бакет соблюдает лимиты при замоканных задержках;
backoff с jitter; AbortController отменяет in-flight.
- U2. Idempotency: повторный `bulkPut` находок/пар не создаёт дублей
(счётчик строк неизменен).
- U3. Cosine Worker: на синтетических векторах — корректные пары, паритет с
эталонной реализацией, только пары ≥ tauMid.
- U4. Union-Find: транзитивность merge (A~B, B~C → одна группа), корректный
occurrenceCount по уникальным run_id.
- U5. Negation guard: пары «работает/не работает», «только в X/кроме X» —
форс-роут в judge независимо от косинуса.
- U6. Judge prompt builder: батчи ≤ 20, перестановка позиций, 6-way
вердикты парсятся, невалидный ответ пары → pending.
- U7. JSON-конвейер: обрезанный JSON → repair → parse; невалидная схема →
retry → extraction_failed; сырой текст сохранён.
- U8. MarkdownExporter: детерминизм (двойная сборка — идентичный хэш), все
якоря RUN-xxx/F-xxx присутствуют и уникальны, все секции research_result.md
не пусты.
- U9. Saturation curve: на синтетических данных — корректный
unique(k)/marginal(k).
- U10. Louvain-обёртка: фикс. seed — стабильные метки кластеров.

### 9.2. Integration (моки провайдеров)

Тесты ТЗ §13 (обязательные сценарии):

| ТЗ-тест | Сценарий | Проверки |
|---|---|---|
| Т1 Повторная генерация | 10 прогонов, перехват запросов | Все запросы
побайтово идентичны (кроме seed); 10 RunRecord; ответ в каждом |
| Т2 Одинаковые ответы | 3 прогона возвращают идентичный текст | answerHash
равен; merge-группа с 3 членами; оригиналы не тронуты; «обнаружено в 3/10» |
| Т3 Разные формулировки | пары «локальное хранение»/«хранение на
устройстве»/«без облака» | Гибридные кандидаты находят; LLM-judge →
equivalent; группа сохраняет все формулировки |
| Т4 Уникальная информация | 1 находка только в 1 прогоне | Не исчезла; в
секции Rare/Unique; occurrenceCount=1 не понижает ранг |
| Т5 Противоречия | «функция обязательна» vs «функция необязательна» | Пара
≠ merge; ContradictionGroup potential; не слита с дублями; ручное
подтверждение работает |
| Т6 Ошибка провайдера | прогоны 3 и 7 → 429/500 | Остальные 8 succeeded;
статусы failed с текстом; исследование completed_with_errors |
| Т7 Большое исследование | 50 прогонов × ~2000 токенов | Пакетная
экстракция; пересборка отчёта после закрытия/открытия; размер MD > суммы
контекстов |
| Т8 Повторный анализ | повтор на сохранённых прогонах | 0 LLM-вызовов
генерации (счётчик мока); новая analysis_version; старая доступна |
| Т9 (добавл.) Остановка/возобновление | Stop на прогоне 5/10 | 5+
сохранены, очередь отменена; resume дозапускает 5; итог 10 |
| Т10 (добавл.) Бюджет | исчерпание токен-бюджета | Graceful пауза; диалог;
resume после увеличения |

### 9.3. Дополнительные обязательные

- Регрессионный: прогон полного пайплайна на фиксированном датасете из ~10
записанных ответов — стабильные счётчики (находки/группы/противоречия)
между запусками.
- Производительный: n=5000 синтетических векторов — Worker-косинус < 10 с
(грубый потолок CI, реальное ~0.5–3 с).
- Целостность: после каждого этапа — проверка «осиротевших» находок
(finding.runId существует) и обратных ссылок.

## 10. Критерии приёмки v1

Отображение на 20 критериев ТЗ §12 (нумерация ТЗ):

| ТЗ | Критерий | Проверка |
|---|---|---|
| 1–3 | Вопрос, модель, N запусков | FR-01; UI ResearchForm; тест Т1 |
| 4 | Идентичный вход, независимость | FR-05; побайтовое сравнение запросов
в Т1 |
| 5 | Полное сохранение ответов | FR-11, I1; Т1, Т2 |
| 6 | Ошибка прогона не уничтожает остальные | FR-07; Т6 |
| 7 | Остановка | FR-08; Т9 |
| 8 | Повторное открытие | FR-42; Т7 (reopen), Т9 |
| 9 | Извлечение находок | FR-13–16; Т3, Т4 |
| 10 | Объединение смысловых дублей | FR-19–22; Т2, Т3 |
| 11 | Сохранение всех источников при merge |
MergeGroup.sourceRunSeqs/verbatimVariants; Т3 |
| 12 | Уникальные не теряются | I3, FR-22; Т4 |
| 13 | Противоречия не сливаются с дублями | FR-25–29, I4; Т5 |
| 14 | Структурированный отчёт | FR-37; U8 |
| 15–16 | Экспорт обоих .md | FR-36–39; Т7 |
| 17 | Пакетная обработка больших исследований | FR-40; Т7 |
| 18 | Пересборка без повторной генерации | FR-38, I6; Т8 |
| 19 | Отзывчивый UI | Worker + liveQuery; ручная проверка при 500 прогонах
|
| 20 | Существующие функции OS не ломаются | Регрессионный прогон suites
проекта; компонент — аддитивный (новые таблицы/сервис/панель, ядро не
меняется) |

Дополнительно к ТЗ (из исследования): pre-flight стоимость/длительность
(FR-02), кривая насыщения (D14), калибровка порогов (FR-23), токен-бюджет
(FR-43), ручная очередь противоречий (FR-29) — критерии приёмки: наличие в
UI и покрытие тестами.

## 11. Границы первой версии

**Входит в v1:** всё, что описано в FR-01–FR-43 с приоритетом M и S (S —
при низкой стоимости реализации; решение по каждому S принимает OpenCode по
итогам Phase 0), модули §4, схема §6, алгоритмы §7, UI §8.3.

**Не входит в v1** (запрещено без отдельного архитектурного решения, по ТЗ
§10 и разделу 9 запроса):

- многомодельные прогоны и дебаты (одна модель на исследование — фиксация);
- Multi-Agent / Council / Consensus-механизмы, Tree of Thoughts, Graph of
Thoughts, MCTS;
- автоматическое интернет-исследование и фактчекинг по внешним источникам;
- Judge Agent как отдельная персистентная сущность (суд — stateless
LLM-вызовы внутри ContradictionDetector);
- автоматическое разрешение противоречий и автоматическое переобучение
порогов;
- сложные когнитивные графы поверх находок (только кластеры Louvain);
- изменение других компонентов OS, отдельный сервер, новые хранилища кроме
Dexie-таблиц компонента;
- ANN-индексы (hnswlib-wasm и пр.) — brute-force до n=10000;
- NLI-энкодеры в браузере (transformers.js);
- Pause/resume отдельных LLM-вызовов (только Stop исследования целиком).

## 12. Фазы реализации и критерии готовности

| Фаза | Содержание | Критерии готовности (Definition of Done) |
|---|---|---|
| **Phase 0. Аудит инфраструктуры** (без изменений кода) | Карта:
LLMRegistry (возможности моделей: seed/temp/top_p/structured outputs,
лимиты), провайдерские адаптеры (retry/abort/usage), существующие сервисы
хранения (инстансы Dexie, паттерны версионирования), Orama (версия,
vector-поддержка, индексы), Embeddings Service (модель, размерность, батчи,
мультиязычность), EventBus (топики), DI (паттерны registerFactory),
паттерны панелей, стандарт тестов, наличие zod/marked в зависимостях,
версия Node/Vite vs p-queue@10 | Документ-карта: (1) каждый
переиспользуемый механизм с именем модуля и точкой интеграции; (2) список
новых компонентов; (3) 8 решений из §13 зафиксированы по фактам проекта |
| **Phase 1. Генерация и сохранение** | StochasticSearchService +
StochasticRunner + RunStorage + ResearchForm + ProgressView + RunsBrowser;
экспорт raw_research.md | Т1, Т6, Т9 проходят; побайтовая идентичность
промптов; raw_research.md валиден; UI отзывчив при 100 прогонах; resume
после reload работает |
| **Phase 2. Извлечение находок** | FindingExtractor (Zod-схема, конвейер
FR-16, marked-сегментация) + findings-таблица + FindingsView (только «Все»)
| Т3, Т4, Т7 (экстракция); U7; на 10 записанных реальных ответах — ≥ 90%
успешных экстракций; extraction_failed не роняет этап |
| **Phase 3. Дедупликация и противоречия** | Embeddings-кэш,
DeduplicationEngine (Worker, 3-tier, гвард, Union-Find),
ContradictionDetector (кандидаты + батчный суд), кластеризация Louvain,
калибровка в UI, ContradictionsView | Т2, Т3, Т5; U3–U6; гистограмма
калибровки работает; пере-дедуп с новым порогом без пере-эмбеддинга; суд
укладывается в бюджет вызовов |
| **Phase 4. Синтез и Markdown Export** | ResearchSynthesizer (map-reduce,
опционально) + MarkdownExporter (оба документа, якоря, таблицы) +
ExportView | Т7, Т8; U8 (детерминизм); все 14 секций research_result.md
заполнены; пересборка после повторного анализа корректна; сохранение в файл
(picker + fallback) |
| **Phase 5. Тестирование и масштабирование** | Полные
integration-сценарии, нагрузочные (N=500/5000 векторов), регрессионный
датасет, полировка UI | Все Т1–Т10 зелёные; регрессионный датасет стабилен;
Worker-косинус n=5000 < 10 с; полный прогон suites OS зелёный; ручная
проверка 500 прогонов на реальной модели — UI не блокируется, отчёт
собирается |

Между фазами — обязательное тестирование (по ТЗ этапы A–E). Каждая фаза —
отдельный PR/ветка; Phase 0 не содержит кода.

## 13. Решения, которые необходимо принять до начала кодирования (вход
Phase 0)

1. **Планировщик**: p-queue@10 (engines node≥22 в manifest; в браузере
работает, но требует транспиляции Vite) vs p-queue@^8 vs собственный
семафор ~50 строк. Критерий: актуальная связка Node/Vite/esbuild проекта.
2. **Формат finding_id и границы analysis_version**: предлагаемый формат —
`${researchId}:${runId}:${seqInRun}`; вопрос миграции при изменении промпта
экстракции (новая analysis_version vs мутация — запрещено).
3. **Хранение векторов**: поле Finding.embedding vs отдельная таблица
embedding (рекомендуется отдельная — findings читаются часто, вектора
только дедупом).
4. **Embedding-модель**: подтвердить мультиязычность существующего
Embeddings Service; при отсутствии — текст-эмбеддинг через
LLMRegistry-провайдера (text-embedding-3-small-класс) с фиксацией модели в
analysis_config (смена модели = новая analysis_version).
5. **Structured outputs по провайдерам**: матрица поддержки (OpenAI strict
/ Anthropic output_config / Gemini responseSchema / OpenRouter-зависимость
/ Ollama format=json); fallback — промпт-режим JSON + jsonrepair для
провайдеров без constrained decoding.
6. **Dexie-инстанс**: те же таблицы в существующей БД vs отдельный
Dexie-инстанс — по стандартам проекта.
7. **Человекочитаемые номера**: RUN-001 = seq прогона; F-014 = порядковый
номер находки в порядке (runSeq, seqInRun) — стабильность между
analysis_version подтверждить (finding_id детерминирован — номер
производен).
8. **Стандарт тестов и моки LLM** (Vitest + перехватчики на уровне
LLMRegistry-интерфейса — не на fetch).

## 14. Открытые вопросы (не блокируют Phase 0–1)

- Точные дефолты RPM/TPM per-provider (сверить с актуальными лимитами на
момент реализации; в UI — редактируемые).
- Дефолтные пороги τ_high/τ_mid на конкретной embedding-модели проекта —
калибруются на Phase 3 по гистограмме + 50–100 размеченных парах.
- Бюджет LLM-суда по умолчанию (2000 вызовов) — валидировать на реальных
данных Phase 3.
- Нужен ли OPFS-кэш собранных отчётов (при < 25 МБ — вероятно нет; решение
на Phase 4).

---

## Приложение. Сводка соответствия ТЗ v1.0 → спецификация v2.0

| Раздел ТЗ v1.0 | Раздел настоящей спецификации | Изменения по существу |
|---|---|---|
| §3 Pipeline | §4.3 | Добавлены единицы работы и правила персистентности
каждого этапа; экспорт возможен по мере готовности |
| §4.1 Research Input | FR-01–04 | Добавлены pre-flight расчёт
стоимости/времени, матрица возможностей провайдера, валидация |
| §4.2 Stochastic Runner | FR-05–10, §7 | Конкретизированы: p-queue +
TPM-бакет + p-retry + AbortController; персистентная очередь; seed не
фиксируется |
| §4.3 Raw Storage | FR-11–12, §6 | Append-only формализован; answerHash;
ограничения на update |
| §4.4 Finding Extraction | FR-13–17 | Зафиксирован «один вызов на прогон»,
переносимая Zod-схема, конвейер ошибок, FActScore-промпт, категория
limitation+other |
| §4.5 Semantic Dedup | FR-18–24, §7.2 | Конкретизирован 3-tier алгоритм с
порогами, гвардом отрицаний, LLM-judge с бюджетом, обратимость merge |
| §4.6 Contradiction Detection | FR-25–30, §7.3 | Зафиксированы
кандидат-генерация, 6-way таксономия, батчинг, confidence, ручная очередь
подтверждения |
| §4.7 Clustering | FR-31–33, §7.4 | Louvain вместо неопределённой
«группировки»; TF-IDF заголовки; детерминизм |
| §4.8 Synthesis | FR-34–35 | Map-reduce по кластерам; локальный фолбэк
Executive Summary |
| §5 Хранение | §6 | Физическая схема Dexie (8 таблиц + правила
идемпотентности и версионирования); структура ТЗ — уровень экспорта |
| §6 Markdown Export | FR-36–40, §7.6 | Чистая функция, якоря,
markdown-table, Blob-сборка секциями, File System Access + fallback |
| §7 UI | §8.3 | Добавлены pre-flight, кривая насыщения, калибровка
порогов, карточки противоречий, список исследований |
| §8 Декомпозиция | §4.1–4.2 | Сохранены все 10 модулей ТЗ; каждому —
контракт (вход/выход/ошибки/retry) |
| §9 НФТ | Встроены в FR и §8 | Токен-бюджет формализован (FR-43);
worker-офлайн вычислений |
| §10 Не входит в v1 | §11 | Расширено (без ANN, NLI-энкодеров, Pause
отдельных вызовов) |
| §11 Этапы A–E | §12 Phase 0–5 | Phase 0 (аудит) без кода; каждому этапу —
DoD |
| §12 Критерии приёмки (20) | §10 | Полное отображение 1:1 + 5
дополнительных из исследования |
| §13 Тесты 1–8 | §9 | Т1–Т8 сохранены + Т9 (stop/resume), Т10 (бюджет) +
unit U1–U10 |
| §14 Принципы качества | §1 инварианты I1–I7 | Формализованы как
проверяемые инварианты P0 |
