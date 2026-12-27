# Role Stochastic Search — Инженерное техническое задание v1.0

**Проект:** SuperAgents OS · **Компонент:** Role Stochastic Search
**Тип документа:** инженерное ТЗ для пофазовой реализации (готово к передаче coding agent)
**Версия:** 1.0 · **Дата:** 2026-12-16
**Архитектурный образец:** Stochastic Search Engine (спецификация v2.0 — `STOCHASTIC_SEARCH_ARCHITECTURE_AND_IMPLEMENTATION_SPEC_RU.md`, далее **[SS-Spec]**; исследование — `STOCHASTIC_SEARCH_DEEP_TECHNICAL_RESEARCH_RU.md`, далее **[SS-Research]**)

---

## 0. Резюме

Role Stochastic Search — компонент SuperAgents OS, который многократно выполняет **один и тот же исходный запрос** через **одного и того же агента** на **одной и той же модели**, меняя единственную переменную эксперимента — **заранее существующую роль** этого агента. Все запуски независимы; результаты сохраняются полностью и проходят тот же конвейер анализа, что и Stochastic Search (извлечение находок, дедупликация, противоречия, кластеризация), с надстройкой «role lens» — сравнительной аналитикой по ролям (матрица присутствия находок, Jaccard-сходство ролей, точный критерий Фишера с поправкой Бенджамини–Хохберга, уникальные и общие находки, противоречия между ролями).

**Ключевой факт аудита:** репозиторий SuperAgents OS недоступен в среде подготовки настоящего ТЗ (см. §1.1). Поэтому все утверждения о существующем коде в этом документе имеют явный статус подтверждения, а неподтверждаемое вынесено в §12 «Открытые вопросы» с рекомендованными решениями по умолчанию. Документ построен так, чтобы coding agent мог реализовать компонент по фазам (§11), заменяя принятые по умолчанию решения фактами реального репозитория в рамках Phase R0 (аудит) без пересмотра остальной архитектуры: все точки интеграции изолированы в §12.

---

## 1. Обязательный аудит существующей архитектуры

### 1.1. Статус доступа к кодовой базе и правила чтения этого документа

Аудит выполнен исчерпывающе и дал отрицательный результат по доступу к исходному коду:

| Проверка | Метод | Результат |
|---|---|---|
| Рабочая область песочницы | `find` по `/home/z`, `/tmp`, `/opt`, `/workspace`, `/srv` (package.json / tsconfig.json, вне node_modules) | Исходников SuperAgents OS нет; только skills-пакеты и toolchain среды |
| Поиск признаков стека | `grep -rl "LLMRegistry\|registerFactory\|Kernel"` по `*.ts/tsx` вне node_modules | Пусто |
| Git-репозиторий рабочей области | `git ls-files` | Только артефакты предыдущей экспертизы (2 отчёта, 5 расчётных скриптов) — кода ОС нет |
| Публичный репозиторий | поиск exact-фразы «SuperAgents OS»; GitHub API `search/repositories?q="SuperAgents OS"` | `total_count: 0`; публичной версии не существует |

**Следствие.** Ни один файл, сервис, контракт или метод SuperAgents OS не может быть процитирован «по аудиту репозитория» — их текст физически недоступен. Чтобы ТЗ оставалось честным и при этом реализуемым, каждое утверждение о существующей системе помечено источником:

- **[SS-Spec]** — механизм спроектирован в спецификации Stochastic Search v2.0 (документ предыдущей экспертизы, передан вместе с настоящим ТЗ). Форма контрактов, таблицы Dexie, статусы, конвейер анализа — оттуда.
- **[TZ]** — механизм заявлен как существующий в исходном ТЗ Stochastic Search v1.0 и/или в настоящем ТЗ Role Stochastic Search (раздел «Контекст проекта»: React 19, Vite 8, TypeScript 6, Zustand, Dexie/IndexedDB, Orama BM25, Embeddings Service, LLMRegistry, Kernel → Services → Panels, EventBus, DI/lazy registerFactory; «в проекте уже существуют многочисленные панели, сервисы, инструменты, механизмы памяти, исследований, дебатов, синтеза и графовой навигации»).
- **[AU]** — Audit Unverified: механизм заявлен, но его файлы/имена/сигнатуры не подтверждены аудитом. Все такие пункты собраны в §12 с решением по умолчанию (что принимает coding agent, если реальность совпала) и альтернативой (если нет).

Утверждений без пометки о существующем коде в документе нет; всё новое проектируется с нуля и помечено как новое.

### 1.2. Stochastic Search как архитектурный образец

Существующая реализация Stochastic Search описана в [SS-Spec] со следующей структурой (статус каждого элемента в реальном коде — [AU], см. §12.1):

| Элемент образца | Что берёт новый компонент | Источник |
|---|---|---|
| `StochasticSearchService` — оркестратор, state machine исследования (`created → running → stopping → stopped → completed → completed_with_errors → failed → cancelled`) | Та же модель статусов и переходов, перепрофилированная под эксперимент с ролями | [SS-Spec §3.9, §4.1] |
| `StochasticRunner` — планировщик прогонов: p-queue (concurrency + `intervalCap`/`interval` = RPM) + TPM-бакет + p-retry (backoff с jitter, ≤3) + AbortController (Stop) | Переиспользуется целиком; заменяется только источник вариации: вместо стохастического сэмплинга — назначение роли по плану | [SS-Spec §3.2, §7]; [SS-Research §6.1] |
| `RunStorage` — append-only хранение оригиналов (обновление только status/error/usage) | Переиспользуется с расширением: поля роли (`roleId`, `roleVersion`, `rolePromptHash`, `slotSeq`) | [SS-Spec §3.3, §6] |
| Конвейер анализа: `FindingExtractor` (1 LLM-вызов на прогон, Zod 4 → `z.toJSONSchema()`, jsonrepair-конвейер) → `DeduplicationEngine` (эмбеддинги, brute-force cosine в Worker, 3-tier: auto-merge/LLM-judge/auto-keep, гвард отрицаний, Union-Find) → `ContradictionDetector` (кандидаты → батчный LLM-суд, 6-way таксономия) → `FindingsClusterer` (Louvain) → `ResearchSynthesizer` (опциональный map-reduce) | Переиспользуется целиком — находки не знают, откуда пришла вариация; надстройка role lens добавляется поверх результатов дедупликации | [SS-Spec §3.4–3.8, §7] |
| `MarkdownExporter` — сборка raw/result документов как чистая функция от данных (Blob-массив, markdown-table, якоря RUN-xxx/F-xxx, showSaveFilePicker → `a[download]` fallback) | Переиспользуется; в research_result.md добавляются секции сравнения ролей | [SS-Spec §3.8, §7.6] |
| Схема Dexie: `research / run / finding / embedding / simPair / mergeGroup / contraPair / contraGroup / cluster / stage / synthesis`; правила идемпотентности (bulkPut по детерминированным ключам), `analysisVersion`, короткие ключи | Проектируемая схема экспериментов с ролями следует тем же правилам (§7) | [SS-Spec §6]; [SS-Research §7] |
| Интеграция: LLMRegistry, Embeddings Service, Orama, EventBus (`stochastic_search:*`), DI lazy registerFactory, паттерны панелей | Те же точки интеграции; топики событий `role_stochastic_search:*` (не смешивать с `stochastic_search:*`) | [TZ]; [SS-Spec §4.1] |

**Принцип переиспользования:** новый компонент — это «второй потребитель» той же конвейерной архитектуры. Если реализация SS уже присутствует в репозитории, код анализа (экстракция/дедуп/противоречия/кластеризация/экспорт) должен использоваться через общие модули, а не копироваться (§12.2 — два допустимых варианта и рекомендация).

### 1.3. Существующая система ролей [AU — целиком]

Настоящее ТЗ требует использования «заранее существующих ролей SuperAgents OS». Аудит не может подтвердить ни один из перечисленных ниже механизмов — их имена и контракты **обязаны быть зафиксированы в Phase R0** (§11.1):

| Требуемый механизм | Что нужно от него компоненту | Решение по умолчанию (если реальность отличается) |
|---|---|---|
| Реестр ролей (список доступных ролей с id) | Перечислить роли для мультивыбора в UI; проверять существование id на старте и в каждом запуске | Если реестра как сервиса нет, а роли — записи в Dexie/константы: читать из того же хранилища, где их читает сам агент; отдельный реестр НЕ создавать |
| Определение роли: системная инструкция/промпт, имя, описание | Получить текст инструкции по role_id для сборки промпта запуска | Если инструкции хранятся как поля записи роли — использовать это поле; версию брать из поля версии, иначе генерировать хэш текста (см. §4.3) |
| Назначение роли агенту | Воспроизвести тот же механизм передачи роли в контекст модели, что использует ОС при обычном запуске агента — чтобы эксперимент варьировал то же самое, что варьирует ОС | Если назначение встроено в execution-путь агента и не выделяется отдельно — точка интеграции выносится в `RoleApplier` (§6.1) с единственной обязанностью: собрать промпт запуска из агента+роли+запроса тем же способом, каким это делает ОС |
| Версионирование инструкций ролей | Зафиксировать `roleVersion` каждого запуска; обнаружить изменение роли между запусками | Если версий нет: `rolePromptHash = SHA-256(текст инструкции)` — детект дрейфа по хэшу |
| UI управления ролями | Ничего не менять; компонент только читает роли | — |
| API/сервисы ролей | Читать через существующие сервисы, не через прямой доступ к хранилищу, если сервис существует | Если сервиса нет — чтение из хранилища напрямую, инкапсулированное в `RolesReader` (§6.1) |

### 1.4. Прочая инфраструктура [TZ + AU]

| Механизм | Статус | Что берём |
|---|---|---|
| Механизмы работы с агентами | [AU] | Понятие «агент» и его привязка к модели; запуск одного агента на одном промпте. Phase R0: имя модуля запуска, контракт (`AgentRuntime`? `AgentExecutor`?), возможность запустить агента с переопределённой ролью без мутации глобального состояния агента |
| LLMRegistry, провайдеры, API-ключи | [TZ] | Выбор модели, исполнение запросов, лимиты. Phase R0: контракт вызова, поддержка usage/стоимости, seed/fingerprint [SS-Research §2.2] |
| История запусков | [AU] | Компонент ведёт свою историю (role_runs) и не зависит от общей истории чатов; вопрос двойной записи — §12.5 |
| Системы анализа результатов | [SS-Spec] | Весь конвейер находок (§1.2) |
| Экспорт | [SS-Spec] | MarkdownExporter |
| Кэширование | [SS-Spec] | Кэш эмбеддингов по findingId |
| RPM/TPM ограничения | [SS-Spec] | Планировщик runner (p-queue intervalCap + TPM-бакет) |
| Оценка стоимости | [SS-Spec] | Pre-flight расчёт; сетка цен для нового расчёта — §9.2 |
| Остановка/возобновление | [SS-Spec] | AbortController + персистентная очередь + статусы единиц работы |
| Тестовая инфраструктура | [AU] | Предположительно Vitest (стандарт Vite-проектов); моки на уровне LLMRegistry-интерфейса [SS-Spec §13-8]. Phase R0: подтвердить |

---

## 2. Поведение компонента: контракт эксперимента

### 2.1. Замороженные константы и единственная переменная

Эксперимент (role experiment) создаётся из пяти входов пользователя:

1. `agentId` — один существующий агент [AU];
2. `modelId` — одна модель, используемая этим агентом (выбор ограничен моделями агента; см. §8.1);
3. `query` — один исходный запрос (≤ 4000 символов);
4. `roleIds` — от 2 до 12 существующих ролей [AU] (минимум 2 — иначе нет сравнения; одна роль допустима только в режиме повтора, §3.2, и помечается как нерепрезентативная);
5. `totalRuns` (N) — количество запусков (1–200).

**Инварианты эксперимента** (нарушение любого = баг P0):

- **E1. Единственная переменная — роль.** Агент, модель, запрос, параметры генерации фиксируются в `ExperimentConfig` в момент создания и далее неизменяемы. Любое изменение (смена модели, правка запроса) = новый эксперимент, а не продолжение старого.
- **E2. Независимость запусков.** Запуск i не видит ответов запусков j≠i, не видит факт их существования и не получает их в контекст. Промпт каждого запуска собирается с нуля из: замороженного запроса + инструкции роли данного запуска + базового системного промпта агента (если такой есть в ОС [AU]).
- **E3. Изоляция ролей.** В каждом запуске используется ровно одна роль. Смешивание инструкций двух ролей в одном промпте запрещено. Переход роли между запусками не оставляет состояния: смена роли = полная пересборка промпта, никаких «дельт» или остатков предыдущей роли.
- **E4. Полнота сохранения.** Полный ответ, полный отправленный промпт, идентичность роли (id + версия + хэш инструкции) и все метаданные сохраняются до начала любого анализа.
- **E5. Прослеживаемость.** Любая находка в анализе прослеживается: finding → run → role (id, версия) + slot в расписании.
- **E6. Повторная обработка без повторной генерации.** Анализ и пересборка отчётов выполняются над сохранёнными ответами.

### 2.2. Расписание: единственный механизм варьирования

Каждому запуску i (1..N) назначается роль по **плану расписания** (role schedule) — детерминированной функции от конфигурации. План вычисляется один раз при старте, материализуется как массив записей и сохраняется в эксперименте (см. §3.1 — почему снимок, а не пересчёт на лету).

Пример из настоящего ТЗ (k=4 роли, N=10) воспроизводится режимом `round_robin` — проверено расчётом (`scripts/role_schedule_math.py`, §1 «SCHEDULES»):

| Запуск | Агент | Модель | Роль |
|---|---|---|---|
| 1 | Agent A | Model X | Researcher |
| 2 | Agent A | Model X | Critic |
| 3 | Agent A | Model X | Architect |
| 4 | Agent A | Model X | Synthesizer |
| 5 | Agent A | Model X | Researcher |
| 6 | Agent A | Model X | Critic |
| 7 | Agent A | Model X | Architect |
| 8 | Agent A | Model X | Synthesizer |
| 9 | Agent A | Model X | Researcher |
| 10 | Agent A | Model X | Critic |

Распределение при N=10, k=4: Researcher 3, Critic 3, Architect 2, Synthesizer 2 (остаток N mod k = 2 достаётся первым ролям списка — правило §3.3).

### 2.3. Что делает каждый запуск

1. Сервис берёт из плана слот i: `{slotSeq: i, roleId}`.
2. Читает актуальную инструкцию роли `roleId` через `RolesReader` [AU] (+ версию/хэш).
3. Собирает промпт: базовый системный промпт агента (если есть [AU]) + инструкция роли + замороженный запрос — тем же способом, каким ОС назначает роль агенту при обычной работе [AU].
4. Проверяет целостность: хэш инструкции роли совпадает с зафиксированным при старте эксперимента (иначе — блокирующее предупреждение, §4.3).
5. Отправляет запрос через LLMRegistry на замороженную модель с замороженными параметрами.
6. Сохраняет полный ответ + промпт + метаданные (§5).
7. Фиксирует статус слота: `succeeded` / `failed` (после retry) / `cancelled`.

Запуски идут через планировщик SS (concurrency + RPM/TPM, §1.2); порядок слотов — по возрастанию slotSeq (инвариант плана), параллельность не меняет назначение ролей (слот знает свою роль независимо от других).

---

## 3. Экспериментальный механизм

### 3.1. RoleSchedulePlanner — детерминированный план

**Контракт:** чистая функция `buildSchedule(config): ScheduleSlot[]`. Детерминизм обязателен и проверен расчётом (§5 скрипта: пересчёт `round_robin` и `random_seeded(42)` битово совпадает). План материализуется в `RoleExperiment.scheduleSnapshot` при старте.

**Почему снимок, а не пересчёт:** (a) пользователь мог удалить/переименовать роль в реестре между сессиями — пересчёт по живому реестру дал бы другой план и молча исказил бы эксперимент; (b) целостность resume = сравнение пересчитанного плана со снимком (§3.6); (c) снимок фиксирует порядок roleIds на момент старта (пользователь мог изменить порядок выбора).

### 3.2. Режимы расписания

| Режим | Правило | Область применения | Ограничения |
|---|---|---|---|
| `round_robin` **(default)** | `roleIds[i mod k]`, i = 0..N−1 | Общий случай; ровно пример ТЗ §2.2 | — |
| `balanced_interleaved` | Квоты `q = N div k`, остаток первым k′ = N mod k ролям; выдача чередуется | N не кратно k, важна равномерность позиций | Совпадает с round_robin при k \| N |
| `sequential` | Блоками: роль 1 × r₁, роль 2 × r₂, … | Режим «полного прохода по роли» (удобно для чтения raw-ответов подряд) | **Позиционный сдвиг**: блоки смешивают эффект роли с эффектом позиции/усталости; в статистическом режиме не рекомендуется (расчёт §1: роли идут позициями 1–2, 3–4, 7–8 и т.д.) |
| `random_seeded` | `seededRandom(seed).choice(roleIds)`; seed в конфиге | Исследовательский режим | Детерминирован только при фиксированном seed; НЕ использовать crypto-random — план должен воспроизводиться |

Повторы ролей (раздел 2 исходного ТЗ: «если запусков больше, чем ролей»): во всех режимах повторение встроено в правило; в `round_robin`/`balanced` повторы распределяются равномерно (первым ролям списка при N mod k ≠ 0), в `sequential` задаётся явный вектор повторов `(r₁..r_k)`, Σrᵢ = N.

**Валидация конфигурации:** N ≥ 1; N ≤ 200 (жёсткий потолок v1); 2 ≤ k ≤ 12 (при k=1 — предупреждение «сравнение ролей невозможно»); k ≤ N (иначе — ошибка валидации: «ролей больше, чем запусков — часть ролей не выполнится»; разрешить нельзя, это сломает интерпретацию); режим `sequential` требует Σrᵢ = N.

### 3.3. Правило остатков и стабильность

При N mod k = r ≠ 0 первые r ролей в порядке выбора пользователя получают ⌈N/k⌉ повторов, остальные ⌊N/k⌋. Порядок roleIds фиксируется в снимке плана на момент старта — дальнейшие изменения выбора пользователем порядка не влияют на текущий эксперимент.

### 3.4. Прогресс, пауза, продолжение, стоп

- Статусы эксперимента — модель SS [SS-Spec §3.9]: `created → running → stopping → stopped → completed | completed_with_errors | failed | cancelled`.
- Прогресс: по слотам (i/N) и по ролям (для каждой роли — выполнено/запланировано повторов). События EventBus `role_stochastic_search:slot_completed` c телом `{experimentId, slotSeq, roleId, status}`.
- Пауза (Stop): отмена очереди, отмена in-flight через AbortSignal, завершённые слоты сохраняются; эксперимент переходит в `stopped` и **продолжаем**: resume запускает только незавершённые слоты того же плана (сравнение пересчитанного плана со снимком — §3.6).
- Ошибка слота не останавливает эксперимент (модель SS FR-07): слот после 3 retry → `failed`, план продолжает выполняться; итог — `completed_with_errors`.

### 3.5. Повтор неудачных запусков

- Автоматический retry: тот же слот (та же роль), тот же slotSeq, до 3 попыток с backoff+jitter (p-retry, модель SS) — попытки счётчиком `retryCount` в записи запуска.
- Ручной re-run: пользователь перезапускает `failed`-слот из UI (кнопка на слоте в истории) — создаётся новая попытка в том же слоте; старые попытки сохраняются (attempts-история слота, §5.1).
- Re-run успешного слота: разрешён явно (кнопка «перезапустить слот»), помечается как `manual_rerun: true`; по умолчанию анализ использует последнюю успешную попытку слота, все попытки доступны в raw-экспорте.

### 3.6. Целостность resume

При открытии `stopped`/`running` (после перезагрузки) эксперимента сервис: (1) пересчитывает план из сохранённого конфига; (2) сверяет с `scheduleSnapshot` побайтово; (3) при расхождении — эксперимент помечается `plan_corrupted` и блокируется до решения пользователя (пересобрать план с нуля / продолжить по снимку); (4) проверяет существование и хэши всех ролей плана в реестре (§4.3 — что делать при дрейфе ролей).

### 3.7. Исключение утечки контекста (E2/E3 — технические гарантии)

- Промпт каждого запуска строится функцией `buildRunPrompt(frozenQuery, roleInstruction, agentBasePrompt)` без доступа к другим запускам (чистая функция, нет общего состояния).
- Параллельные запуски: каждая задача очереди получает собственный экземпляр контекста (никаких разделяемых mutable-объектов между задачами).
- Тест-гарантия (§10.2, Т-R2): для всех N запусков побайтово сравниваются пары «одинаковая роль» — различаться должны только фрагменты, обязанные различаться; и проверяется, что промпты разных ролей содержат инструкции только своей роли (grep-чек инструкций других ролей в промпте = 0 вхождений).
- Если ОС поддерживает «память агента» между запусками [AU] — по умолчанию эксперимент выполняется с чистым контекстом (флаг `freshContextPerRun: true`); влияние памяти — открытое расширение, в v1 запрещено (§12.6).

---

## 4. Роль как управляемая переменная: идентификация и защита от дрейфа

### 4.1. Идентификация роли в запуске

Каждый запуск сохраняет:

- `roleId` — идентификатор из реестра ролей [AU];
- `roleName` — человекочитаемое имя (для отчёта);
- `roleVersion` — версия инструкции роли, если реестр версионирован [AU]; иначе — `null`;
- `rolePromptHash` — SHA-256 полного текста инструкции роли, использованной в запуске (всегда; это первичный детектор дрейфа);
- `slotSeq` — номер слота в расписании.

### 4.2. Снимок инструкций на старте

При старте эксперимента в `RoleExperiment.roleInstructionsSnapshot` сохраняется полный текст инструкции каждой выбранной роли + версия + хэш (на случай удаления/правки роли в реестре во время эксперимента: запуски продолжают использовать снимок, а не живой реестр — эксперимент внутренне консистентен). Снимок отображается в отчёте и в UI (вкладка «Роли эксперимента»).

### 4.3. Дрейф роли (инструкция изменилась в реестре между запусками)

Сравнение хэша живой роли с хэшем снимка перед каждым запуском:

- Совпадает → запуск выполняется.
- Не совпадает → запуск **не выполняется**, эксперимент переходит в `paused_role_drift` с карточкой в UI: «Инструкция роли R изменилась (v1 → v2). Продолжить со старой версией (снимок) / продолжить с новой версией (роль будет помечена как смешанная версия — статистика по этой роли помечается) / остановить». Выбор фиксируется в `roleDriftDecisions[]` и попадает в отчёт.
- Роль удалена из реестра → запуск продолжается по снимку с пометкой `role_deleted_during_run: true` (данные не теряются).

Обоснование жёсткости: смешение версий инструкции внутри одной роли незаметно искажает единственную переменную эксперимента — это худший из тихих багов компонента; поэтому по умолчанию он блокируется, а не логируется.

### 4.4. Ограничения интерпретации (честность эксперимента)

Компонент обязан явно сообщать в UI и отчёте:

- Роль меняет промпт → любые различия могут быть эффектом роли, но не доказательством (нет контрольной группы «без роли» в v1; добавление baseline-запусков «роль по умолчанию агента» — опция конфигурации §12.7, включается флагом `includeBaselineRun: true`, слот с `roleId: null` — только если у агента есть роль по умолчанию [AU]);
- Размер выборки: при r повтора роли одиночная находка «присутствует r/r в одной роли и 0/r в другой» значима (точный критерий Фишера, расчёт §9.1) начиная с r=4 без поправки на множественность и устойчиво к поправке Бенджамини–Хохберга при F≈25–100 находках начиная с r≈8; UI показывает подсказку рекомендуемого N при выборе конфигурации;
- Один агент + одна модель + один запрос = различияAttributable к роли, но генерация недетерминирована [SS-Research §2.1–2.2]: повтор одной роли тоже даёт разброс; поэтому минимальная интерпретируемая конфигурация — r ≥ 2 на роль (сравнение роли с собой для оценки «шума повторов» — метрика §9.1 `withinRoleDiversity`).


---

## 5. Сохранение данных: что фиксируется в каждом запуске

### 5.1. Записи запуска (role_run) и попытки (role_run_attempt)

Для каждого запуска сохраняются (каркас — модель SS RunRecord [SS-Spec §5], расширения полей роли):

| Поле | Содержимое | Источник |
|---|---|---|
| `runId` | uuid | новое |
| `experimentId` | ссылка на эксперимент | новое |
| `slotSeq` | номер слота в расписании (1..N) | §3 |
| `roleId`, `roleName`, `roleVersion`, `rolePromptHash` | идентификация роли §4.1 | новое (поверх [AU]-реестра) |
| `agentId`, `modelId`, `providerId` | замороженные константы (копия в каждой записи — самодостаточность) | [TZ] |
| `query` | исходный запрос (замороженная копия) | новое |
| `promptSent` | **полный отправленный промпт** (базовый промпт агента + инструкция роли + запрос) — сохраняется дословно | новое (гарантия E2/E3 проверяема постфактум) |
| `generationParams` | temperature/top_p/max_tokens и пр. (замороженные) | [SS-Spec] |
| `answer` | полный ответ; неизменяем после записи | [SS-Spec] |
| `usage` | prompt/completion/total tokens, если провайдер вернул | [SS-Spec] |
| `costUsd` | расчётная стоимость запуска (по ценам pre-flight) | [SS-Spec] |
| `startedAt/finishedAt/durationMs` | время | [SS-Spec] |
| `status` | `planned/running/succeeded/failed/cancelled` | [SS-Spec] |
| `errorText`, `retryCount` | ошибки и число попыток | [SS-Spec] |
| `manualRerun` | признак ручного перезапуска | §3.5 |

Попытки (retry, ручные перезапуски) пишутся в отдельную таблицу `role_run_attempt` (1:N к слоту); анализ использует последнюю успешную попытку слота, raw-экспорт — все.

### 5.2. Что ещё сохраняется на уровне эксперимента

- `ExperimentConfig` (все 5 входов + параметры генерации + режим расписания + seed, если random_seeded) — неизменяем после старта (E1);
- `scheduleSnapshot` (§3.1) — снимок плана: массив `{slotSeq, roleId}`;
- `roleInstructionsSnapshot` (§4.2) — полные тексты инструкций ролей на старте;
- `roleDriftDecisions` (§4.3);
- статусы этапов анализа (модель SS StageState);
- результаты анализа: findings/embeddings/simPairs/mergeGroups/contraPairs/contraGroups/clusters/synthesis — по правилам SS (analysisVersion, идемпотентные ключи) [SS-Spec §6];
- **role lens — результаты сравнительной аналитики** (§6.4–6.5): rolePresenceMatrix, pairwiseRoleStats, roleMetrics — отдельная таблица, тоже версионированная по analysisVersion.

Полный ответ и промпт каждого запуска доступны в UI в любой момент независимо от состояния анализа (модель SS FR-12).

---

## 6. Архитектура

### 6.1. Компоненты

Принцип: компонент = второй потребитель конвейера SS. Всё, что касается вариации «роли», изолировано в двух новых модулях (`RoleSchedulePlanner`, `RoleApplier`/`RolesReader`); конвейер анализа и экспорт используются из SS через общие модули (варианты — §12.2).

```text
Kernel → Services → Panels (существующая архитектура)

┌──────────────────────────────────────────────────────────────────────┐
│ Panel: RoleStochasticSearchPanel (React 19, Zustand)                 │
│  ├── ExperimentForm (агент, модель, запрос, роли, N, режим, pre-flight)│
│  ├── ProgressView (слоты × роли, статусы, счётчики)                  │
│  ├── RunsBrowser (полные ответы + промпты + роль слота)              │
│  ├── RoleLensView (матрица присутствия, Jaccard, Фишер, уникальное)  │
│  ├── FindingsView / ContradictionsView (из конвейера SS)             │
│  └── ExportView (raw + result отчёты)                                │
└───────────────┬──────────────────────────────────────────────────────┘
                │ DI (lazy registerFactory)
┌───────────────▼──────────────────────────────────────────────────────┐
│ Service: RoleStochasticSearchService (оркестратор, state machine)    │
│  ├─ RoleSchedulePlanner (новое, чистая функция: config → план)       │
│  ├─ RolesReader [AU-адаптер существующего реестра ролей]             │
│  ├─ RoleApplier (сборка промпта запуска: агент+роль+запрос)          │
│  ├─ RoleExperimentRunner (обёртка SS-планировщика: слоты → очереди) │
│  │    └─ LLMRegistry → провайдер (существующий)                      │
│  ├─ RunStorage (Dexie, append-only, таблицы role_*)                  │
│  ├─ [Из SS через общие модули] FindingExtractor,                    │
│  │    DeduplicationEngine, ContradictionDetector, FindingsClusterer, │
│  │    ResearchSynthesizer, MarkdownExporter                          │
│  └─ RoleLensAnalyzer (новое: метрики сравнения ролей поверх          │
│       mergeGroups/contraPairs; ЛОКАЛЬНЫЙ, без LLM)                   │
└──────────────────────────────────────────────────────────────────────┘
EventBus: role_stochastic_search:* (experiment_created, slot_completed,
  stage_completed, status_changed, role_drift_detected, budget_warning)
```

### 6.2. Контракты модулей

| Модуль | Назначение | Вход | Выход | Ошибки | Повторное выполнение |
|---|---|---|---|---|---|
| RoleSchedulePlanner | Детерминированный план слотов | ExperimentConfig | ScheduleSlot[] (снимок) | ConfigValidationError (N<k, Σr≠N и т.п.) | Чистая функция — тривиально |
| RolesReader | Чтение ролей из существующей системы [AU] | roleId[] | RoleDefinition[] (id, name, instruction, version?) | RoleNotFound (блокирует старт) | Idempotent read |
| RoleApplier | Сборка промпта запуска | frozenQuery + RoleDefinition + agentBasePrompt | {prompt, rolePromptHash} | — (чистая функция) | Чистая функция |
| RoleExperimentRunner | Исполнение слотов через SS-планировщик (p-queue concurrency+RPM, TPM-бакет, p-retry, Abort) | experimentId, signal | role_run записи | ProviderTemporary/Fatal (модель SS таксономии) | Resume: только незавершённые слоты |
| RunStorage | Append-only хранение | role_run / attempt | запросы | QuotaExceeded | bulkPut по ключам |
| Конвейер SS | Анализ находок | succeeded role_runs | findings → mergeGroups/contraPairs/clusters | модель SS [SS-Spec §8.1] | модель SS |
| RoleLensAnalyzer | Сравнение ролей (локально) | mergeGroups + role_runs + findings | RolePresenceMatrix, PairwiseRoleStats, RoleMetrics | — | Чистая функция от данных анализа |
| MarkdownExporter (расширение SS) | Оба отчёта | experimentId (+analysisVersion) | raw/experiment_result Blobs | модель SS | Чистая функция |

### 6.3. Pipeline

```text
[R0 план+снимки]──►[R1 ГЕНЕРАЦИЯ (слоты×роли)]──►[R2 ЭКСТРАКЦИЯ]──►[R3 ДЕДУП]──►[R4 ПРОТИВОРЕЧИЯ]──►[R5 КЛАСТЕРИЗАЦИЯ]──►[R6 ROLE LENS]──►[R7 СИНТЕЗ*]──►[R8 ЭКСПОРТ]
   план ролей           единица: слот                 слот              батч         батч пар           разово (Worker)      разово (локально)   опц. map-reduce     чистая функция
```

Правила — модель SS [SS-Spec §4.3]: этапы R2+ только для succeeded-слотов; персист после каждой единицы; resume — незавершённые единицы; повторный анализ = новая analysisVersion при сохранённых запусках; R6 RoleLens выполняется после R3 (нужны mergeGroups) и использует R4/R5 при готовности (противоречия между ролями — после R4; кластеры с ролевой раскраской — после R5). Отчёты собираются в любой момент (незавершённые секции помечаются).

---

## 7. TypeScript interfaces и схема Dexie

### 7.1. Interfaces (целевые контракты v1)

```typescript
// ===== Конфигурация эксперимента =====
export type ScheduleMode =
  | 'round_robin'          // default: roleIds[i mod k]
  | 'balanced_interleaved' // квоты q/q+1, чередование
  | 'sequential'           // блоки: роль × r_i повторов
  | 'random_seeded';       // seeded RNG, seed в конфиге

export interface RoleExperimentConfig {
  agentId: string;                 // ровно один агент [AU: из существующей системы агентов]
  modelId: string;                 // ровно одна модель агента
  providerId: string;
  query: string;                   // один исходный запрос, ≤ 4000 символов, замораживается
  roleIds: string[];               // 2..12 существующих ролей [AU: из реестра ролей]
  totalRuns: number;               // N: 1..200; k ≤ N
  scheduleMode: ScheduleMode;
  repeatsPerRole?: number[];       // только sequential: Σ = totalRuns
  randomSeed?: number;             // только random_seeded
  generation: {                    // замораживается: E1
    temperature?: number;
    topP?: number;
    maxOutputTokens: number;
  };
  runner: { concurrency: number; rpmLimit: number; tpmLimit: number };
  includeBaselineRun?: boolean;    // опция: слот «роль по умолчанию агента» (см. §12.7)
  budget: { maxTotalTokens: number };
}

// ===== Слоты плана =====
export interface ScheduleSlot {
  slotSeq: number;                 // 1..N, порядок исполнения
  roleId: string | null;           // null = baseline-слот (роль агента по умолчанию)
}

export interface ScheduleSnapshot {
  slots: ScheduleSlot[];
  builtFrom: Pick<RoleExperimentConfig,
    'roleIds' | 'totalRuns' | 'scheduleMode' | 'repeatsPerRole' | 'randomSeed'>;
  configHash: string;              // для проверки целостности resume (§3.6)
}

// ===== Роль в контексте эксперимента =====
export interface RoleDefinition {         // читается RolesReader [AU]
  roleId: string;
  name: string;
  instruction: string;             // полный текст системной инструкции роли
  version?: string;                // если реестр версионирован [AU]
}

export interface RoleInstructionsSnapshotEntry {
  roleId: string;
  name: string;
  instruction: string;
  version?: string;
  promptHash: string;              // SHA-256(instruction)
}

export type RoleDriftAction =
  | 'keep_snapshot'        // продолжать со старой версией (по умолчанию)
  | 'switch_to_new'        // продолжить с новой; роль помечается mixed_version
  | 'stop_experiment';

export interface RoleDriftDecision {
  roleId: string;
  oldHash: string; newHash: string;
  detectedAtSlot: number;
  action: RoleDriftAction;
  decidedBy: 'user' | 'auto';
}

// ===== Эксперимент =====
export type ExperimentStatus =
  | 'created' | 'running' | 'stopping' | 'stopped' | 'paused_role_drift'
  | 'completed' | 'completed_with_errors' | 'failed' | 'cancelled';

export interface RoleExperiment {
  experimentId: string;            // uuid
  createdAt: string;
  status: ExperimentStatus;
  config: RoleExperimentConfig;    // неизменяем после старта (E1)
  scheduleSnapshot: ScheduleSnapshot;
  roleInstructions: RoleInstructionsSnapshotEntry[];  // снимок §4.2
  roleDriftDecisions: RoleDriftDecision[];
  analysisVersion: number;
  stats?: ExperimentStats;
}

// ===== Запуск =====
export type RoleRunStatus =
  | 'planned' | 'running' | 'succeeded' | 'failed' | 'cancelled';

export interface RoleRunRecord {
  runId: string;                   // uuid
  experimentId: string;
  slotSeq: number;                 // слот плана
  roleId: string | null;           // null = baseline
  roleName: string;                // для отображения/отчёта
  roleVersion?: string;
  rolePromptHash: string;          // SHA-256(instruction) — детектор дрейфа
  // замороженные константы (копия, самодостаточность записи)
  agentId: string; modelId: string; providerId: string;
  query: string;
  // исполнение
  promptSent: string;              // ПОЛНЫЙ промпт (agent base + role + query)
  generationParams: RoleExperimentConfig['generation'];
  answer?: string;                 // полный ответ; неизменяем (E4)
  usage?: { promptTokens?: number; completionTokens?: number; totalTokens?: number };
  costUsd?: number;
  startedAt?: string; finishedAt?: string; durationMs?: number;
  status: RoleRunStatus;
  errorText?: string;
  retryCount: number;
  manualRerun: boolean;
  attemptOfSlot?: number;          // какая по счёту попытка слота (для attempts-истории)
}

export interface RoleRunAttempt {  // история попыток слота (retry + ручные)
  attemptId: string;
  runId: string;                   // ссылка на основную запись
  slotSeq: number;
  attemptNo: number;
  startedAt: string; finishedAt?: string;
  status: RoleRunStatus;
  errorText?: string;
  answer?: string;                 // полный ответ попытки (включая неудачные partial)
}

// ===== Анализ: находки (совместимо с конвейером SS) =====
export interface RoleFinding {     // = SS Finding + ролевая проекция
  findingId: string;               // `${experimentId}:${runId}:${seqInRun}` — детерминированный
  experimentId: string;
  analysisVersion: number;
  runId: string;
  slotSeq: number;
  roleId: string | null;           // денормализовано для быстрых запросов RoleLens
  category: 'fact' | 'observation' | 'idea' | 'hypothesis' | 'interpretation'
           | 'recommendation' | 'question' | 'limitation' | 'other';
  verbatimText: string;
  normalizedText: string;
  qualifiers?: string;
  segmentIndex: number;
  charStart: number; charEnd: number;
  heuristic?: boolean;
}

// RoleRunRecord → конвейер SS маппится в SS-совместимый вид:
// конвейеру нужен только runId + ответ + analysisVersion; roleId не требуется
// (роль учитывается ТОЛЬКО в RoleLens поверх mergeGroups).

// ===== Role Lens: результаты сравнения ролей =====
export interface RolePresenceCell {
  roleId: string;
  mergeGroupId: string;            // группа эквивалентных находок (из SS DeduplicationEngine)
  presentInRuns: number;           // в скольких запусках этой роли найдка встретилась
  totalRoleRuns: number;           // всего запусков этой роли (успешных)
}

export interface RolePresenceMatrix {
  experimentId: string; analysisVersion: number;
  // mergeGroupId → roleId → {presentInRuns, totalRoleRuns}
  matrix: Record<string, Record<string, RolePresenceCell>>;
}

export interface PairwiseRoleStats {
  roleA: string; roleB: string;
  sharedGroups: number;            // группы, присутствующие в обеих ролях
  onlyA: number; onlyB: number;    // группы, уникальные для роли
  jaccard: number;                 // shared / (shared + onlyA + onlyB)
  fisherP: number | null;          // точный критерий Фишера по самой сильной группе
                                  // (min p по группам); null = недостаточно данных
  contradictionsBetween: number;   // contraPairs с ролями A и B по разные стороны
}

export interface RoleMetrics {
  roleId: string;
  runsPlanned: number; runsSucceeded: number;
  findingsTotal: number;           // до дедупликации
  uniqueGroupsContributed: number; // mergeGroups, где роль — единственный источник
  avgAnswerTokens?: number;
  withinRoleDiversity: number;     // средний попарный косинус ответов одной роли
                                  // (низкий = роль сама по себе даёт разброс — «шум повторов»)
  avgLengthChars: number;
}

// ===== Сервисные контракты =====
export interface RoleSchedulePlanner {
  build(config: RoleExperimentConfig): ScheduleSnapshot;      // чистая, детерминированная
  recalcAndCompare(config: RoleExperimentConfig,
                   snapshot: ScheduleSnapshot): 'match' | 'mismatch';  // §3.6
}

export interface RolesReader {                                // [AU] адаптер реестра
  listRoles(): Promise<RoleDefinition[]>;
  getRole(roleId: string): Promise<RoleDefinition | undefined>;
}

export interface RoleApplier {
  buildRunPrompt(query: string, role: RoleDefinition | null,
                 agentBasePrompt?: string): { prompt: string; rolePromptHash: string };
  // чистая; role=null → baseline (промпт агента без роли)
}

export interface RoleLensAnalyzer {
  analyze(runs: RoleRunRecord[], mergeGroups: SS_MergeGroup[],
          findings: RoleFinding[], contraPairs: SS_ContradictionPair[]): RoleLensResult;
  // полностью локально, без LLM; SS_MergeGroup/SS_ContradictionPair — типы конвейера SS
}

export interface RoleLensResult {
  presence: RolePresenceMatrix;
  pairwise: PairwiseRoleStats[];   // C(k,2) пар
  metrics: RoleMetrics[];
  interpretationNotes: string[];   // ограничения интерпретации §4.4 (автотекст)
}

export interface RoleExperimentRunner {
  start(experimentId: string, signal: AbortSignal): Promise<void>;
  stop(experimentId: string): Promise<void>;
  rerunSlot(experimentId: string, slotSeq: number): Promise<void>;  // §3.5
  resume(experimentId: string, signal: AbortSignal): Promise<void>; // §3.6
}
```

### 7.2. Схема Dexie (новые таблицы)

По правилам SS [SS-Spec §6]: короткие ключи, идемпотентные bulkPut, analysisVersion в составных ключах аналитических таблиц, append-only для ответов. Новая группа таблиц `role_*` в существующей Dexie-инфраструктуре (вопрос «тот же инстанс или отдельный» — §12.4).

```typescript
export class RoleStochasticSearchStore extends Dexie {
  roleExperiments = this.table('role_experiment',
    'experimentId, status, createdAt');
  roleRuns = this.table('role_run',
    'runId, experimentId, [experimentId+status], slotSeq, roleId, [experimentId+roleId]');
  roleRunAttempts = this.table('role_run_attempt',
    'attemptId, runId, [experimentId+slotSeq]');
  // Конвейерные таблицы SS переиспользуются (findings/embeddings/simPairs/
  // mergeGroups/contraPairs/contraGroups/clusters/stages/synthesis) — см. §12.2:
  // вариант A: те же таблицы с experimentId в ключе; вариант B: параллельные
  // role_findings/... с идентичной структурой.
  roleLens = this.table('role_lens',
    '[experimentId+analysisVersion]');  // RoleLensResult целиком
}
```

Оценка объёма: N=200 запусков × (10–50 КБ ответ+промпт) ≈ 2–10 МБ + находки/вектора — суммарно < 40 МБ против квот в ГБ-диапазоне [SS-Research §7.1]. Физическая структура экспорта (каталог с manifest.json / runs/ / analysis/ / exports/) — уровень MarkdownExporter, не хранилище [SS-Spec §6-6].

---

## 8. Пользовательский интерфейс

### 8.1. Панель RoleStochasticSearchPanel (по образцу SS-панели [SS-Spec §8.3])

1. **ExperimentForm**: выбор агента (один, из существующих [AU]); выбор модели — ограничен моделями выбранного агента [AU], одна; запрос (textarea, счётчик); выбор ролей — мультивыбор из существующего реестра [AU] с поиском, порядок выбора = порядок в round_robin; N (слайдер/число 1–200) + режим расписания (4 кнопки; sequential открывает ввод повторов по ролям); параметры генерации/параллельности/бюджета. **Живой предпросмотр плана**: таблица «запуск → роль» (как в §2.2) — обновляется при любом изменении входов; показывает распределение повторов по ролям и предупреждения (N<k; N mod k ≠ 0; рекомендация r≥2, статистический режим r≥8 — §9.1).
2. **Pre-flight карточка**: стоимость (по k×r сетке §9.2), длительность (RPM/TPM), предупреждения; подтверждение перед стартом.
3. **ProgressView**: прогресс по слотам (i/N) с цветовой ролевой маркировкой; отдельная строка на роль (выполнено/запланировано); счётчики находок/дублей/противоречий (живые, из конвейера); кнопки Stop; пауза по дрейфу роли — карточка решения (§4.3).
4. **RunsBrowser**: таблица слотов (№, роль, статус, длительность, токены, стоимость, retry, ручной перезапуск); клик — полный ответ + полный промпт (свернуто) + роль и её хэш; кнопка «Перезапустить слот» (§3.5).
5. **RoleLensView** (главная новая вкладка):
   - матрица присутствия (mergeGroups × роли, ячейка = x/r с цветом);
   - парные сравнения: Jaccard-теплокарта k×k, список shared/onlyA/onlyB по выбранной паре;
   - таблица Фишера: для каждой группы p-value с BH-поправкой, сортировка по значимости, явная пометка «статистическая значимость ограничена: размер выборки r» (§4.4);
   - уникальные по ролям находки (вкладка на роль);
   - противоречия между ролями (пары формулировок + вердикты судьи + RUN-ссылки, паттерн SS ContradictionsView);
   - `withinRoleDiversity` на роль («шум повторов» — база для интерпретации различий).
6. **FindingsView / ContradictionsView** — из конвейера SS, с фильтром по роли.
7. **ExportView**: сборка `raw_experiment.md` (все оригиналы: слот, роль, промпт, ответ, метаданные) и `experiment_result.md` (структура §8.2); повторная сборка в любой момент.
8. **История экспериментов** (левая навигация): статус, дата, k/N, роли; открытие/resume/повторный анализ.

### 8.2. Структура experiment_result.md

```markdown
# Role Stochastic Search Experiment
## 1. Experiment Metadata        (агент, модель, N, режим расписания, бюджет)
## 2. Original Query
## 3. Roles                      (роль, версия, хэш инструкции, снимок инструкции)
## 4. Schedule                   (таблица слот→роль, распределение повторов)
## 5. Executive Summary          (локальная сборка или LLM-синтез R7)
## 6. Statistics                 (запуски, токены, стоимость, ошибки, дрейф ролей)
## 7. Role Lens                  (матрица присутствия, Jaccard, Фишер+BH, unique по ролям)
## 8. Findings by Role           (по ролям → кластерам → находкам, RUN-ссылки)
## 9. Cross-Role Contradictions  (пары + вердикты + источники)
## 10. Repeated vs Unique        (группы: какие роли дали повтор, какие — уникальное)
## 11. Limitations               (§4.4 автотекст: размер выборки, недетерминизм, нет baseline)
## 12. Synthesis                 (опционально, R7)
## 13. Provenance                (finding → RUN → slot/role)
## 14. Processing Statistics
```

Формат находки в отчёте — модель SS (утверждение, обнаружено k/N запусков, источники RUN-xxx, исходные формулировки), с добавлением строки «Роли: Researcher (2/3), Critic (0/3)».

---

## 9. Анализ и сравнение результатов

### 9.1. RoleLensAnalyzer — алгоритмы (все локальные, без LLM)

Вход: succeeded role_runs + findings + mergeGroups + contraPairs (конвейер SS). Числа ниже подтверждены расчётом `scripts/role_schedule_math.py`.

**(a) Матрица присутствия.** Для каждой mergeGroup и каждой роли: `presentInRuns` = число запусков роли, в которых найдена хоть одна находка группы; `totalRoleRuns` = успешные запуски роли. Пример структуры и Jaccard-расчёта — §3 скрипта.

**(b) Jaccard-сходство ролей.** Для пары ролей (A,B): множества групп с присутствием; `jaccard = |A∩B| / |A∪B|`. Пример (расчёт): Researcher/Architect = 0.50, Architect/Synthesizer = 0.67, Critic/Researcher = 0.25.

**(c) Точный критерий Фишера (role-effect).** Для группы g и пары ролей (A,B): таблица [[a, rA−a], [b, rB−b]], где a = запуски роли A с группой, rA = всего запусков роли A. Двусторонний точный тест (реализация ~40 строк, без зависимостей). Порог значимости 0.05; поправка на множественность — Benjamini–Hochberg по всем парам (группа × пара ролей). Ключевые числа (расчёт §2 скрипта):

| Ситуация | r (повторов роли) | p (без поправки) |
|---|---|---|
| Находка есть во всех запусках роли A, ни в одном роли B (r/r vs 0/r) | 4 | 0.0286 (<0.05) |
| то же | 5 | 0.0079 |
| то же | 8 | 0.00016 |
| Находка в (r−1)/r запусков A, 0/r в B | 5 | 0.0476 |
| Находка в (r−1)/r A vs 1/r B | 7 | 0.0291 |

Вывод для UI-подсказок: **минимально интерпретируемый эксперимент r≥2 (шум повторов), «статистический режим» r≥8** — при r=8 даже одиночная находка r/r vs 0/r проходит BH-поправку при F=25–100 группах (расчёт: adj p ≤ 0.0155 < 0.05); при k=4 это N=32 (стоимость — центы, §9.2).

**(d) Уникальные находки роли.** Группы, присутствующие только в одной роли (пример расчёта: G-003 — только Critic). В отчёте — секция «Unique by Role» с явной пометкой: уникальность ≠ важность (принцип качества SS: частота не оценка истинности).

**(e) Противоречия между ролями.** contraPairs (конвейер SS), где стороны принадлежат разным ролям: группируются в «cross-role contradictions» с интерпретационной пометкой «различие перспектив ролей — ожидаемый эффект эксперимента» (модель SS: perspective-difference ≠ логическое противоречие [SS-Research §5.3]).

**(f) Шум повторов.** `withinRoleDiversity` = средний попарный косинус ответов внутри одной роли (вектора уже есть из конвейера) — база, относительно которой интерпретируются межролевые различия; показывается рядом с Jaccard.

### 9.2. Стоимость и длительность (сетка подтверждена расчётом)

Стоимость запуска (500 in + 1000 out токенов; цены-классы из [SS-Research §2.6], помечены там как [M] для OpenAI/Anthropic): gpt-4o-mini $0.0007; gpt-4.1-mini $0.0018; Claude Haiku-класс $0.0055; Claude Sonnet-класс $0.0165. Сетка N=k×r:

| k \ r | 1 | 3 | 5 | 8 |
|---|---|---|---|---|
| 2 | N=2 | 6 | 10 | 16 |
| 3 | 3 | 9 | 15 | 24 |
| 4 | 4 | 12 | 20 | 32 |
| 6 | 6 | 18 | 30 | 48 |

Примеры: k=4, r=3 (N=12) на gpt-4.1-mini — **$0.02**; статистический режим k=4, r=8 (N=32) — **$0.06**; k=6, r=5 (N=30) на Sonnet-классе — **$0.50**. Длительность ограничена rate limits (модель SS [SS-Research §2.6]); при N≤200 и concurrency 3 — минуты даже с учётом TPM.

Ограничения оценки (обязательны в отчёте): цена/токены зависят от провайдера (usage при наличии); «качество» и «полнота» ответа не измеряются объективно без внешнего эталона — компонент измеряет **структурные** различия (объём, категории находок, покрытие групп, уникальность) и прямо пишет это в Limitations (§4.4): любая метрика «роли A ответ полнее» — дескриптив, не вердикт.

---

## 10. Тесты

Стек — стандарт проекта [AU: предположительно Vitest]; моки: LLMRegistry (записанные ответы, 429/500, битый JSON), RolesReader (фиксированный реестр 4–6 ролей, возможность менять инструкцию между вызовами — для теста дрейфа), реестр агентов.

### 10.1. Unit

- U-R1. Planner: round_robin(k=4,N=10) → в точности пример §2.2 (проверено расчётом); N mod k ≠ 0 → первым ролям +1; sequential Σr=N; random_seeded детерминирован (два вызова — идентичны, расчёт §5 скрипта); ошибки валидации (N<k, k=1 предупреждение, Σr≠N).
- U-R2. Изоляция ролей: buildRunPrompt для k ролей — в промпте роли i нет фрагментов инструкций ролей j≠i (греп по маркерам); тот же roleId → побайтово одинаковый ролевой фрагмент; query входит дословно во все.
- U-R3. Drift: хэш изменился → статус paused_role_drift + карточка; keep_snapshot → запуски по снимку; switch_to_new → пометка mixed_version; удалённая роль → запуск по снимку + role_deleted_during_run.
- U-R4. Resume: пересчёт плана vs снимок — match/mismatch (mismatch → plan_corrupted); после Stop на слоте 5/10 → resume запускает ровно 5 недостающих слотов с теми же ролями.
- U-R5. Attempts: retry ×3 → 3 записи попыток; ручной rerun → manualRerun=true; анализ берёт последнюю успешную попытку слота.
- U-R6. RoleLens на синтетике: известные presence-данные → точные Jaccard (0.25/0.33/0.50/0.67 по примеру расчёта) и p-value Фишера (сверка с эталоном: r/r vs 0/r при r=4 → 0.0286); BH-поправка корректна; unique-by-role корректен.
- U-R7. Cost: pre-flight сетка k×r совпадает с расчётной таблицей §9.2.
- U-R8. Идемпотентность: повторный bulkPut слотов/находок не создаёт дублей.

### 10.2. Integration

| ID | Сценарий | Проверки |
|---|---|---|
| Т-R1 | Полный эксперимент k=4, N=10, режим round_robin (пример ТЗ) | 10 запусков; роли распределены 3/3/2/2; все промпты содержат свою роль и не содержат чужих; все ответы+промпты сохранены; отчёты собраны |
| Т-R2 | Независимость | k=4, N=8, параллельность 3; побайтовое сравнение промптов одинаковых ролей (кроме вариации роли — её нет) — идентичны; ответы запусков не появляются в чужих промптах |
| Т-R3 | Ошибка провайдера | 2 слота → 429/500 | retry×3 → failed; остальные слоты выполнены; completed_with_errors; ручной rerun слота восстанавливает |
| Т-R4 | Стоп/резюм | Stop на 6/10 | 6 сохранены; resume → +4 с ролями по плану; итог = план |
| Т-R5 | Дрейф роли | инструкция меняется после слота 3 | пауза; решения (3 ветки) работают; отчёт фиксирует drift |
| Т-R6 | Повторный анализ | после завершения | новая analysisVersion; 0 LLM-вызовов генерации (счётчик мока); RoleLens пересчитан |
| Т-R7 | Статистический режим | k=4, r=8 (N=32), синтетические ответы с заложенным эффектом | Фишер+BH выделяет заложенные группы; withinRoleDiversity в норме |
| Т-R8 | Экспорт | N=10 | raw_experiment.md: все 10 промптов+ответов с ролями; experiment_result.md: все 14 секций; якоря RUN/slot; пересборка детерминирована |

### 10.3. Критерии прохождения фаз — в §11.

---

## 11. План реализации по фазам

Каждая фаза независимо проверяема; зависимости линейные (кроме R2+ и R6, которые можно параллелить после R1). Для каждой фазы: цель, файлы, сервисы, зависимости, тесты, критерии завершения (DoD). Пути файлов — целевая структура по образцу SS [AU: фактические пути каталогов репозитория фиксируются в Phase R0]; имена сервисов — контракты §7.1.

**Phase R0 — Аудит репозитория и фиксация точек интеграции (без кода)** · цель: заменить все [AU]-пункты §12 фактами. Действия: (1) изучить реализацию Stochastic Search (панель/сервисы/контракты/хранилище/события/DI) и зафиксировать реальные имена; (2) изучить систему ролей: реестр, инструкции, версии, назначение агенту, хранение, UI; (3) изучить агентов: запуск, базовый промпт, привязка модели, возможность переопределить роль без мутации агента; (4) изучить тест-инфраструктуру и фактические пути. Выход: карта интеграции (обновлённый §12 с реальными именами/путями) + решение по §12.2 (общие модули vs параллельные таблицы). DoD: ни одного [AU] без фактического значения или зарегистрированного решения; согласование архитектурных решений из §12 утверждено.

**Phase R1 — Планировщик и генерация** · цель: эксперимент до raw-экспорта. Файлы: `RoleSchedulePlanner`, `RolesReader` (адаптер), `RoleApplier`, `RoleExperimentRunner` (обёртка SS-планировщика), таблицы `role_experiment/role_run/role_run_attempt`, `RoleStochasticSearchService`, панель: ExperimentForm + ProgressView + RunsBrowser + история; DI-регистрация; топики EventBus. Сервисы: LLMRegistry, SS-планировщик, Dexie, EventBus, DI. Зависимости: R0. Тесты: U-R1–U-R5, U-R7, U-R8; Т-R1–Т-R5. DoD: пример ТЗ (k=4, N=10) проходит end-to-end; stop/resume/retry работают; дрейф ролей блокирует по §4.3; raw_experiment.md собирается; UI не блокируется при N=50.

**Phase R2 — Конвейер анализа (переиспользование SS)** · цель: findings → mergeGroups → contraPairs → clusters на данных эксперимента. Файлы: интеграционный слой «role_run → SS-конвейер» (маппинг runId/answer/analysisVersion), настройка analysisVersion-политики. Сервисы: FindingExtractor, DeduplicationEngine, ContradictionDetector, FindingsClusterer, Embeddings Service, Orama. Зависимости: R1 (+SS реализация). Тесты: SS-тесты экстракции/дедупа на role-данных (Т-R6 частично); Т-R1 расширить проверкой находок. DoD: на 10 записанных реальных ответах конвейер проходит; повторный анализ без генерации; UI FindingsView с фильтром по роли.

**Phase R3 — RoleLensAnalyzer** · цель: сравнительная аналитика. Файлы: `RoleLensAnalyzer` (матрица, Jaccard, Фишер, BH, unique, cross-role contradictions, withinRoleDiversity), таблица `role_lens`, вкладка RoleLensView. Сервисы: только Dexie + вектора из R2 (без LLM). Зависимости: R2. Тесты: U-R6; Т-R7 (синтетика с заложенным эффектом). DoD: все метрики §9.1 считаются и отображаются; подписи ограничений интерпретации (§4.4) видны в UI и отчёте.

**Phase R4 — Отчёты и экспорт** · цель: оба документа. Файлы: расширение MarkdownExporter (секции ролей §8.2: Roles, Schedule, Role Lens, Cross-Role Contradictions, Limitations), ExportView. Сервисы: SS MarkdownExporter, markdown-table, File System Access API. Зависимости: R3. Тесты: Т-R8; детерминизм пересборки. DoD: 14 секций; все RUN/слот/роль-ссылки кликабельны; пересборка идентична.

**Phase R5 — Опциональный синтез и полировка** · цель: R7-этап (map-reduce по кластерам, SS-модель), Executive Summary с ролевой сводкой, полировка UI. Зависимости: R4. Тесты: синтез-кэш, отключаемость (отчёт без LLM). DoD: при выключенном синтезе отчёт полный; при включённом — все вызовы в токен-статистике.

**Phase R6 — Нагрузка и регресс** · цель: N=200, k=12; регресс suites ОС. Зависимости: R5. Тесты: производственные (план 200 слотов; Worker-косинус при ~8–40k находок [SS-Spec §8.2]); полный регресс проекта. DoD: N=200 без блокировки UI; существующие функции ОС не затронуты (компонент аддитивен); все Т-R зелёные.

---

## 12. Открытые вопросы и решения по умолчанию (вход Phase R0)

Все пункты [AU] собраны здесь. Формат: вопрос → решение по умолчанию (что реализует coding agent, если реальность совпала с ожиданием) → альтернатива (если нет). Ни один пункт не блокирует R0; пункты 12.1–12.3 блокируют R1.

1. **12.1. Реальная реализация Stochastic Search в репозиторе** — существует ли уже в коде (панель/сервисы/таблицы) и каковы имена? По умолчанию: компонент строится по [SS-Spec] v2.0 как параллельная реализация (таблицы `role_*`, свои сервисы). Альтернатива (SS уже реализован): вынести конвейер анализа в общие модули и переиспользовать (предпочтительно; см. 12.2).
2. **12.2. Общие модули vs параллельные таблицы.** По умолчанию: анализ находок (экстракция/дедуп/противоречия/кластеризация) — общие модули, таблицы SS переиспользуются с experimentId в ключе (конвейеру всё равно, откуда вариация). Альтернатива: параллельные `role_findings/...` — если SS-таблицы завязаны на research-специфику (поля, которые нельзя обобщить без миграции).
3. **12.3. Система ролей: реестр/инструкции/версии/назначение.** По умолчанию: `RolesReader` — тонкий адаптер над существующим хранилищем ролей; назначение роли воспроизводится в `RoleApplier` тем же способом, что ОС. Альтернатива: если назначение роли глубоко встроено в execution-путь агента и не может быть вызвано отдельно — интегрировать запуск эксперимента в этот путь с флагом «роль переопределена экспериментом» (не меняя поведение агента вне эксперимента).
4. **12.4. Dexie-инстанс: общий или отдельный.** По умолчанию: тот же инстанс, новая группа таблиц `role_*` (решение SS [SS-Spec §13-6]). Альтернатива: отдельный Dexie-инстанс — по стандартам проекта.
5. **12.5. Двойная запись в общую историю запусков ОС.** По умолчанию: экспериментальные запуски НЕ пишутся в общую историю чатов/запусков (это эксперимент, а не пользовательская сессия); visible только внутри панели. Альтернатива: писать с тегом `role_experiment` — если стандарты ОС требуют единую историю.
6. **12.6. Память агента между запусками.** По умолчанию: `freshContextPerRun: true` (E2). Альтернатива: режим `withAgentMemory` — отдельным решением после v1 (влияет на интерпретируемость).
7. **12.7. Baseline-запуски «роль по умолчанию».** По умолчанию: выключено; при включении слоты `roleId: null` (промпт агента без ролевой инструкции) добавляются в конец плана, в анализе — как отдельная «роль» Default. Требует подтверждения, что у агента есть роль по умолчанию [AU].
8. **12.8. Тестовая инфраструктура и моки.** По умолчанию: Vitest + моки на уровне интерфейсов LLMRegistry/RolesReader [SS-Spec §13-8]. Альтернатива: по стандартам проекта.
9. **12.9. Локализация имён ролей в отчёте.** По умолчанию: имя роли из реестра как есть; категоризация ролей (реsearch/critique/synthesis) не производится — роли используются как есть, без семантической интерпретации компонентом.
10. **12.10. Потолок N=200.** По умолчанию: жёсткий потолок v1 (стоимость/длительность/объём находок при k≤12); расширение — после R6.

---

## 13. Риски и их закрытие (дополнение к рискам SS)

Компонент наследует все 12 рисков SS и их решения [SS-Research §9] (галлюцинации, false-merge, потеря деталей, ложные противоречия, контекст, rate limits, стоимость, JSON, прерывания, IndexedDB, дубли записей, потеря provenance). Специфичные для role-вариации:

| # | Риск | Решение |
|---|---|---|
| R-R1 | Смешивание инструкций ролей в одном промпте (E3) | Чистая функция сборки промпта; снимки инструкций; тест U-R2 (греп чужих инструкций); один roleId на слот |
| R-R2 | Дрейф инструкции роли во время эксперимента | Хэш-сравнение перед каждым запуском; блокирующая пауза с выбором; фиксация решений в отчёте (§4.3) |
| R-R3 | Утечка ответов между запусками (E2) | Сборка промпта без доступа к другим запускам; fresh context; тест Т-R2 побайтовым сравнением |
| R-R4 | Ложная атрибуция различий роли (позиционный сдвиг, недетерминизм) | round_robin по умолчанию (равномерность позиций); withinRoleDiversity как база «шума»; r≥2 минимально, r≥8 статистически; Limitations в отчёте (§4.4) |
| R-R5 | Мультисессионное искажение плана (resume после изменений реестра) | scheduleSnapshot + пересчёт-сверка; plan_corrupted → блокировка (§3.6) |
| R-R6 | Мутация глобального состояния агента при переопределении роли | RoleApplier не меняет конфигурацию агента: роль подставляется только в промпт запуска; проверка R0 (12.3) |

---

## Приложение A. Соответствие требованиям исходного ТЗ

| Раздел ТЗ | Покрытие |
|---|---|
| §1 Аудит (SS, роли, инфраструктура) | §1 (статус доступа и правила), §12 (карта [AU]); Phase R0 — повторный аудит на реальном репозитории |
| §2 Поведение (выбор 1+1+1+роли+N, повторение ролей) | §2 (E1–E6, расписание), §3.2–3.3 (правила повторов) |
| §3 Экспериментальный механизм (порядок, повторы, прогресс, пауза, ретраи, история) | §3 (планировщик, 4 режима, resume, re-run, integrity) |
| §4 Сохранение и анализ (поля запуска, сравнение ролей) | §5 (поля), §9 (RoleLens: различия/полнота/факты/противоречия/уникальное/сходства/ограничения) |
| §5 UI (панель по образцу SS) | §8 |
| §6 Архитектурные требования | §6–7 (Kernel→Services→Panels, EventBus, DI, переиспользование SS/ролей) |
| §7 Структура ТЗ | Инженерный комплект: FR-инварианты, контракты, схема, алгоритмы, тесты |
| §8 План реализации по фазам | §11 (R0–R6: цель/файлы/сервисы/зависимости/тесты/DoD) |
| §9 Строгие ограничения | §2.1 (E1–E6), §12.6–12.7, отсутствие мультиагентности/смены моделей/новых ролей |
| §10 Требования к результату | Аудит-статусы честные (§1.1), реальные пути невозможны без доступа — зафиксировано как открытые вопросы §12; самодостаточность для coding agent — §0, §11, §12 |

## Приложение B. Расчётный скрипт

`scripts/role_schedule_math.py` — расписания (4 режима; round_robin(k=4,N=10) = пример ТЗ), позиционный анализ, точный критерий Фишера + BH для r=2..10, примеры Jaccard/unique, сетка стоимости k×r, проверка детерминизма планов. Все таблицы §9 и §3 этого ТЗ ссылаются на его вывод.
