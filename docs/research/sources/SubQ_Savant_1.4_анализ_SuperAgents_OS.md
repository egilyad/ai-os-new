# SubQ Savant 1.4 для мультиагентных систем и SuperAgents OS

## Независимое техническое расследование

> **Дата:** 10 декабря 2026 г.
> **Объект:** SubQ Savant 1.4 (Subquadratic, релиз 2 декабря 2026, статус Preview). Модель реальна и верифицирована: официальный сайт [subq.ai](https://subq.ai), [анонс](https://subq.ai/introducing-subq-savant), пресс-релиз [BusinessWire](https://www.businesswire.com/news/home/20261202242554/en/Subquadratic-Releases-SubQ-Savant-Bringing-), независимые обзоры ([TypingMind](https://docs.typingmind.com/resources/subq-savant-1-4), [Baseten](https://www.baseten.co/library/subq-savant), [OrcaRouter](https://www.orcarouter.ai/blog/subq-savant-1-4-free-in-opencode), [toolai.io](https://www.toolai.io/info/subq-savant-1-4-is-callable-today-4m-tokens-at-0-10-input)), официальный техотчёт SubQ 1.1 (PDF, получен и разобран целиком).
> **Метод:** извлечение только из первоисточников — официальный сайт/docs, PDF техотчёта (pdftotext, построчный разбор), 4 независимых обзора (2 из них содержат собственные замеры), научные первоисточники (RULER arXiv:2404.06654, AA-LCR Artificial Analysis), ландшафт конкурентов (wavect.io, декабрь 2026). Reddit r/opencode заблокировал доступ (403) — используется только как упомянутый в поиске заголовок.
> **Дисциплина достоверности (сквозная):** **[V]** — факт вендора с точной цифрой из первоисточника; **[I]** — независимое свидетельство с замером; **[H]** — гипотеза/вывод автора отчёта; **[Gap]** — данных нет. Вендорские бенчмарки — самостоятельные, если явно не указано иное. Продающее позиционирование («Haiku-экономика») помечается как маркетинг.
> **Главный вопрос:** что даёт 4M-контекст за $0.10/1M мультиагентной среде и SuperAgents OS — и где обещания не подтверждены.
> **Короткий ответ:** SubQ Savant 1.4 — первая общедоступная модель с production-контекстом 4M токенов по цене Haiku-класса. Архитектурная заявка (SSA — линейное по вычислению content-dependent sparse attention) правдоподобна и частично проверяема внешне (латентность, цены), но внутренние детали (формулы, размер модели) не раскрыты. Независимые тесты подтверждают: retrieval на длинном контексте — сильнейший в классе; скорость — худшая в классе (минуты на больших входах); general-рассуждения — уровень между Haiku и Sonnet, не выше. Для SuperAgents OS это модель-специалист для длинного чтения, а не универсальный решатель.

---

## 1. Executive Summary

**Продукт.** SubQ Savant 1.4 — коммерческая модель Subquadratic для сверхдлинного контекста: окно **4 194 304 токена** [V], вход text+image+PDF, выход только текст [V], reasoning всегда включён (отключить нельзя, только effort: low/high/max) [V]. API: OpenAI-совместимый `https://api.subq.ai/v1` (Chat Completions + Responses Preview, function calling, structured outputs) [V]. Цены: **$0.10/1M input, $0.01/1M cached, $0.50/1M output** [V]. Промо: бесплатно «7 дней» на своём API (X-пост от 2026-12-02, т.е. до ~13 декабря) [V] и отдельный model ID `subq-savant-1.4-free` в OpenCode с пометкой **Not ZDR** [I].

**Архитектура (что раскрыто).** SSA — Subquadratic Sparse Attention: content-dependent sparse attention, где выбор позиций, retrieval и само внимание линейны по длине последовательности [V]. Техотчёт SubQ 1.1 даёт точные FLOP-таблицы (dense 252 PFLOP vs SSA 3.9 PFLOP на один слой при 1M — **64.5×**; при 32K всего 2.1×) [V] и мотивационные требования: routing по содержимому, а не по позиции; линейность end-to-end; full-context обучение + autoregressive-генерация [V]. **Что НЕ раскрыто [Gap]:** формулы механизма («the mechanism ... is outside the scope of this report» [V] — прямая цитата), число параметров, base model («existing open-weight frontier model» — не названа [V]), обучающие данные. Дискриминация: arXiv 2511.20102 «SSA: Sparse Sparse Attention» (Tencent/KCL) — **другой метод с той же аббревиатурой**, не связан с Subquadratic (проверено, в статье нет упоминания SubQ) [I].

**Проверенный контекст.** RULER@4M = **92.6** (13 задач) — но это самостоятельный бенчмарк вендора, и у конкурентов в таблице стоят прочерки: ни одна модель не принимала 4M-вход, сравнение не конкурентное [I — toolai.io]. RULER-первоисточник (NVIDIA) сам фиксирует: чистый NIAH поверхностен; на 32K заявленного окна половина моделей деградирует [I]. Независимый тест TypingMind на реальном коде (250 файлов Django, 519K токенов): **15/15 скрытых фактов, 4/5 заложенных багов (лучшая в классе), 15/16 точных цитат** — но медленнее всех: ~25 минут на поиск багов против ~31 секунды у GPT-6 Luna [I]. TTFT: 45с при 4M, 10.28с при 1M, 386 tok/s после старта [V, подтверждено I].

**Кодинг и рассуждения.** DeepSWE 66.4 vs Sonnet 5.5 71.0 — Savant **проигрывает** Sonnet в агентном кодинге [V]. GPQA Diamond 92.4 vs Sonnet 95.6; Fin-RATE 52.2 vs 64.8 [V]. AA-LCR 84.5 — верхний край класса Haiku, ~пары пунктов от Luna 84.2 [V]. Заявленный вендором трейд-офф: сокращение reasoning-циклов → больше галлюцинаций, компенсировано abstention-training [V — редкая честность вендора]. Общий вывод обзоров: **не замена general-модели; это фронтенд-компрессор для чтения, за которым стоит решающая модель** [I — toolai.io].

**Для SuperAgents OS (гипотезы с обоснованием, §7–8).** Прямое применение: Wiki-Brain и research по сотням Markdown без chunking; Project Graph поверх целого репозитория одним запросом; полный журнал дебатов без summarization; долговременная память агента без выселения истории. Ограничения: минутная латентность убивает интерактивность (не для дебатов в реальном времени); reasoning-токены тарифицируются как output ($0.50/1M) — «думание дороже чтения» [I]; лимиты 250 RPM / 5M input TPM / 10 concurrent — один 4M-запрос съедает минутную квоту, параллельный fan-out невозможен [I]; endpoint OpenCode — Not ZDR (данные хранятся и могут просматриваться), на собственном API ZDR включается опцией при наличии платёжного метода [V+I].

**Вердикт.** Сильный кандидат на роль **long-context specialist-модели в LLMRegistry SuperAgents OS** для офлайн-анализа corpora (Wiki-Brain, Project Graph, codebase review), с проверкой критичных изменений более короткими контекстами. Не кандидат на роль universal driver: медленнее, слабее в reasoning-интенсивных задачах, чем Sonnet-класс; экономика кэша скромная ($0.01 vs $0.02 у Luna — один цент разницы [I]).

---

## 2. Техническая архитектура

### 2.1. SSA: что известно из первоисточников

Требования из техотчёта SubQ 1.1 [V], дословно по PDF:

- **Requirement 1** — «dense-attention-level retrieval and reasoning quality»: routing должен быть content-dependent («determined by the tokens themselves rather than by a fixed positional pattern») — потому что fixed-pattern sparse attention **проваливает** RULER (вендор цитирует это как мотивацию).
- **Requirement 2** — subquadratic scaling: «its selection, retrieval, and attention steps are each linear in sequence length, so the mechanism is linear end-to-end rather than only within the attention operation» — линейность требуется не только внутри attention, но и в выборе позиций (это то, что отличает SSA от DeepSeek NSA/DSA, где Lightning Indexer квадратичен и обгоняет по стоимости основной sparse attention после ~52K токенов [V — таблица 2 отчёта: indexer/main-attn = 190× при 12M]).
- **Requirement 3** — full-context training + autoregressive generation: прямой доступ к произвольным позициям при обучении (в отличие от SSM/Mamba/RetNet/RWKV, где «fixed-size state absorbing an unbounded sequence ... is a compression, and compression is lossy» [V] — вендор честно разбирает, почему SSM-семейство плохо в точном retrieval).

**FLOP-таблица (один слой, forward pass) [V]:**

| Контекст | Dense (PFLOP) | SSA (PFLOP) | Reduction |
| -------- | ------------- | ----------- | --------- |
| 32K      | 0.25          | 0.12        | 2.1×      |
| 64K      | 0.99          | 0.25        | 4.0×      |
| 128K     | 3.9           | 0.49        | 8.0×      |
| 256K     | 15.8          | 0.99        | 16×       |
| 512K     | 63.0          | 2.0         | 31.5×     |
| 1M       | 252           | 3.9         | **64.5×** |

Ключевое следствие: экономия SSA **растёт** с длиной — при коротких контекстах (32K) выигрыш всего 2×, т.е. SSA не даёт преимущества на задачах <128K, где доминируют стандартные модели. При 4M (Savant) вендор заявляет 575× против dense GQA на prefill [V].

### 2.2. Пайплайн обучения [V]

1. Конверсия «existing open-weight frontier model»: замена dense attention на SSA (базовая модель не названа [Gap]).
2. Staged context extension: 262K → 512K → 1M → 2M.
3. ~1 трлн токенов continued pretraining на «naturally long artifacts: books, documents, and repository-scale code»; вывод вендора: «long-context CPT volume was the most consistent predictor of long-context retrieval gains» (без контролируемых абляций — сам вендор это оговаривает).
4. 100+ экспериментов, 6–7 поколений; training-infra: hybrid-sharded DP + sequence parallelism + ZeRO/CPU offload, выше 2M — multi-node + Ring Attention, адаптированные под content-dependent selection.
5. Post-training Savant 1.4: синтетические генераторы на графах с «programmatically verifiable answers» (агрегация по всему контексту, не один пассаж); token-level preference optimization для выхода из reasoning-циклов (признанный трейд-офф: меньше циклов → больше галлюцинаций [V]); competence-калибровка (RL штрафует неверные ответы сильнее, чем подходящие отказы); repository-scale кодинг в sandbox с наградой за проходящие тесты.

### 2.3. Retrieval-обобщение [V]

Обучена в основном на 1M (+2M), но: NIAH single-needle 100% @ 1M и 2M, 98% @ 6M и 12M — «на порядок за пределами основного обучающего окна», при этом на 12M модель «attends to only 0.13% of token pairs» (~1000× меньше пар). Датасет 50 UUID-семплов на ~12M подготовлен «for third-party verification» — приглашение к проверке, но в открытом виде она не опубликована [Gap].

### 2.4. Что не раскрыто [Gap] — критично для «deep technical investigation»

| Параметр                                          | Статус                                                    |
| ------------------------------------------------- | --------------------------------------------------------- |
| Формулы SSA (selection criterion, top-k, routing) | Не раскрыты («outside the scope of this report»)          |
| Число параметров Savant 1.4                       | Не раскрыто                                               |
| Base model                                        | «Open-weight frontier model» без имени                    |
| Обучающие данные                                  | Не раскрыты                                               |
| KV-cache/сerving-реализация                       | Не раскрыта                                               |
| Weights                                           | Проприетарные (Baseten: «Subquadratic — Proprietary») [I] |
| Knowledge cutoff                                  | Не опубликован [Gap]                                      |

Проверяемые извне следствия существования SSA: цены на токен (линейная стоимость при 4M — несовместима с квадратичной архитектурой), TTFT-кривая, кэш-тариф. Это косвенные, но устойчивые подтверждения [H].

---

## 3. Факты и ограничения (сводная таблица)

| #   | Утверждение / свойство                                                                                                                                                                                 | Статус                                                                                                                   | Источник                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| 1   | Контекст 4 194 304 токена, shared input+output                                                                                                                                                         | [V]                                                                                                                      | subq.ai, docs, Baseten                                                              |
| 2   | Цены $0.10/$0.50/$0.01 (in/out/cached) за 1M                                                                                                                                                           | [V]                                                                                                                      | subq.ai, согласовано всеми обзорами                                                 |
| 3   | RULER@4M = 92.6 (13 задач); @128K = 98.0                                                                                                                                                               | [V] вендорский; сопоставимых нет — у конкурентов прочерки                                                                | [I] toolai.io: «пустые клетки говорят больше о состоянии оценки, чем 92.6 о модели» |
| 4   | LongBench V2 (8K–2M) = 68                                                                                                                                                                              | [V] вендорский                                                                                                           | subq.ai                                                                             |
| 5   | AA-LCR avg@3 = 84.5 vs Luna 84.2, Sonnet 82.2, Haiku 81.8, Gemini H₂ 72.3                                                                                                                              | [V] вендор, но AA-LCR — независимо разработанный бенчмарк Artificial Analysis (100 вопросов, документы 10K–100K, cl100k) | AA-LCR первоисточник [I]; сам прогон — [V]                                          |
| 6   | DeepSWE: 66.4 vs Sonnet 71.0 (Savant проигрывает)                                                                                                                                                      | [V]                                                                                                                      | subq.ai                                                                             |
| 7   | GPQA Diamond: 92.4 vs Sonnet 95.6, Gemini 96.8                                                                                                                                                         | [V]                                                                                                                      | subq.ai                                                                             |
| 8   | Fin-RATE: 52.2 vs Sonnet 64.8 (Fin-RATE — агентные финансы)                                                                                                                                            | [V]                                                                                                                      | subq.ai                                                                             |
| 9   | TTFT: 45.0с @4M / 10.28с @1M; 386 tok/s после старта                                                                                                                                                   | [V], согласовано [I]                                                                                                     | subq.ai, OrcaRouter                                                                 |
| 10  | Reasoning всегда включён; effort: low/high/max; токены reasoning = output-тариф                                                                                                                        | [V]                                                                                                                      | docs FAQ, OrcaRouter                                                                |
| 11  | Temperature: опустить или ровно 1 (иначе 400)                                                                                                                                                          | [I]                                                                                                                      | OrcaRouter                                                                          |
| 12  | Рекомендуемые лимиты: maxInputTokens 3 872 000, maxOutputTokens 128 000; thinking: true                                                                                                                | [I]                                                                                                                      | OrcaRouter                                                                          |
| 13  | Лимиты API: 250 RPM, 5M input TPM, 500K output TPM, 10 concurrent                                                                                                                                      | [I]                                                                                                                      | OrcaRouter (числовых значений нет на docs — [Gap] в первоисточнике)                 |
| 14  | Chat Completions I/O: удаление ≤60 дней; Responses-конверсации и файлы: хранятся до удаления пользователем; ZDR — опция в console (нужен платёжный метод)                                              | [V]                                                                                                                      | docs.subq.ai FAQ                                                                    |
| 15  | Endpoint OpenCode `subq-savant-1.4-free`: помечен **Not ZDR**; «prompts and completions are not used to train models», но «requests are retained and may be reviewed by the provider to detect misuse» | [I]                                                                                                                      | OrcaRouter                                                                          |
| 16  | Промо: «FREE 7 days» с 2026-12-02 (≈ до 13.12.2026); пост-промо цены — заявленные выше $0.10/$0.50/$0.01                                                                                               | [V]+[I]                                                                                                                  | X @subquadratic, freeaiapi.org                                                      |
| 17  | Статистика на OpenCode: #5 по недельному использованию; 3.5T токенов, 28K юзеров, 310K+ сессий, ~11M токенов/сессия, 91% input cache-hit                                                               | [V] (заявление платформы)                                                                                                | freeaiapi.org                                                                       |
| 18  | Модальности: вход text+image+PDF (PDF/Word через Files; изображения inline или file_id); выход — только текст                                                                                          | [V]                                                                                                                      | docs FAQ, Baseten                                                                   |
| 19  | 12M-контекст — «research result, still in development», не production                                                                                                                                  | [V]                                                                                                                      | docs FAQ                                                                            |
| 20  | Трейд-офф обучения: меньше reasoning-циклов → больше галлюцинаций; компенсация abstention                                                                                                              | [V]                                                                                                                      | subq.ai (вендор честно задокументировал)                                            |
| 21  | Мультивызов инструментов: function calling + structured outputs по JSON Schema — да                                                                                                                    | [V]                                                                                                                      | Baseten, docs                                                                       |
| 22  | Snap 1.3 (Decisions: yes/no/choice/score с вероятностями) — отдельная модель на том же ключе                                                                                                           | [V]                                                                                                                      | docs FAQ                                                                            |
| 23  | Внешняя интеграция: «any coding agent or harness that accepts an OpenAI-compatible provider» — OpenCode, VS Code, Codex, Hermes Agent, Pi, omp, Ghosty, ZCode, Conductor, T3 Code, iTerm2              | [V]                                                                                                                      | docs FAQ                                                                            |
| 24  | 519K-тест TypingMind: 15/15 фактов (~90с), 4/5 багов + 1 false positive (~25 мин), 15/16 цитат (~12 мин) — точность лучшая в классе, скорость худшая                                                   | [I]                                                                                                                      | TypingMind (собственный замер, по 1 прогону)                                        |
| 25  | Кэш-экономика vs GPT-6 Luna: $0.01 vs $0.02 за 1M cached — «разрыв в один цент»                                                                                                                        | [I]                                                                                                                      | toolai.io                                                                           |
| 26  | Формулы SSA, размер модели, base, данные — не раскрыты                                                                                                                                                 | [Gap]                                                                                                                    | техотчёт                                                                            |

---

## 4. Сравнение бенчмарков

### 4.1. Сводная таблица вендора [V] × независимые наблюдения [I]

| Метрика            | SubQ Savant 1.4   | Haiku 5.5               | GPT-6 Luna | Gemini Hydrogen | Sonnet 5.5   |
| ------------------ | ----------------- | ----------------------- | ---------- | --------------- | ------------ |
| Контекст (токены)  | **4M** [V]        | 1M [I-TM]               | 1M [I-TM]  | 1M [I-TM]       | 1M [I-TM]    |
| RULER @ 4M         | **92.6** [V]      | — (не может принять 4M) | —          | —               | —            |
| RULER @ 128K       | 98.0 [V]          | n/r                     | n/r        | n/r             | n/r          |
| AA-LCR (avg@3)     | 84.5 [V]          | 81.8 [V]                | 84.2 [V]   | 72.3 [V]        | 82.2 [V]     |
| LongBench V2       | 68 [V]            | n/r                     | n/r        | n/r             | n/r          |
| DeepSWE (avg@4)    | 66.4 [V]          | 59.9 [V]                | 66.6 [V]   | —               | **71.0** [V] |
| GPQA Diamond       | 92.4 [V]          | 89.6 [V]                | 90.5 [V]   | **96.8** [V]    | 95.6 [V]     |
| Fin-RATE           | 52.2 [V]          | 52.5 [V]                | 46.4 [V]   | 59.6 [V]        | **64.8** [V] |
| Цена in/out ($/1M) | **0.10/0.50** [V] | 0.10/0.50               | 0.10/0.50  | 1.50/7.50       | 2.00/10.00   |
| Кэш ($/1M)         | 0.01 [V]          | n/r                     | 0.02 [I]   | n/r             | n/r          |
| TTFT при 4M        | 45с [V]           | невозможно (1M max)     | —          | —               | —            |

`n/r` = not reported (вендорская таблица); `—` = не оценивалось. Данные о конкурентах — из вендорской таблицы Subquadratic (кроме цен и контекстов конкурентов, сверенных с TypingMind/Baseten) [I]; самостоятельные прогоны Savant в чужих таблицах отсутствуют — **двойной слепоты нет: это самореporting вендора** [критично].

### 4.2. Независимый замер TypingMind (9 декабря 2026; Django-репозиторий 250 файлов, ~519K токенов; по одному прогону на тест) [I]

| Тест                            | Savant 1.4                                    | Haiku 5.5             | GPT-6 Luna        |
| ------------------------------- | --------------------------------------------- | --------------------- | ----------------- |
| 15 скрытых фактов в 519K        | 15/15 (~90с)                                  | 15/15 (~35с)          | 15/15 (~30с)      |
| 5 заложенных однострочных багов | **4/5** (+1 FP, ~25 мин)                      | 3/5 (~99с)            | 2/5 (+3 FP, ~31с) |
| Аудит конвенций: точные цитаты  | 8 конвенций, 15/16 (ошибочный путь) (~12 мин) | 8, **16/16** (~6 мин) | 5, 10/10 (~80с)   |
| SVG-пеликан (детализация)       | пройдено, лучшая детализация (~126с)          | пройдено (~54с)       | пройдено (~24с)   |
| 3D-солнечная система (HTML)     | работает, лучший вид (~149с)                  | работает (~137с)      | работает (~67с)   |

Ни одна модель не нашла 5-й баг (`except`, переставший ловить `KeyError`). Savant: лучшая точность bug-hunt, худшая скорость везде. Стоимость прогона на 519K: Haiku $0.36–0.68; Luna $0.02–0.06; Savant — через промо бесплатно / по тарифу ≈ $0.05 input + reasoning как output [H-расчёт по тарифам].

### 4.3. Контекст с RULER-первоисточником и AA-LCR [I]

- RULER (NVIDIA, arXiv:2404.06654, COLM 2024): 13 задач в 4 категориях — 8 NIAH-вариантов, variable tracking (multi-hop), common/frequent words extraction (агрегация), QA (SQuAD/HotpotQA). «Vanilla NIAH — indicative of only a superficial form of long-context understanding». На заявленных 32K+ «only half of them can maintain satisfactory performance at 32K» — паспортное окно ≠ рабочее окно.
- Что RULER не проверяет: качество длинной генерации, реальные многошаговые задачи вне синтетики, стоимость/латентность на длине. Savant отчитывается RULER@4M сам [V] — публичных сторонних прогонов нет [Gap].
- AA-LCR (Artificial Analysis): 100 открытых вопросов, документы 10K–100K (cl100k_base), «genuine reasoning rather than simple data extraction»; люди «dramatically outscore» модели. Сводка Savant 84.5 в этом контексте — верх Haiku-класса на **коротких** документах, что подтверждает: большой контекст не даёт преимущества на материале <100K (та же логика, что у FLOP: выигрыш появляется с ростом длины).

### 4.4. Ландшафт длинного контекста (декабрь 2026) [I — wavect.io, TypingMind]

Проприетарные: Gemini / Claude / GPT — 1M у последних поколений. Open-weight: DeepSeek V4/V4.1 1M, Qwen4-35B-A3B 1M (native), Qwen3.8 262K native / 1M YaRN, Kimi K3.1 Pro 1M, GLM-5.3 1M, Llama 4 Scout — заявлено 10M, Muse Spark Open 1M. Ни один не дотягивается до 4M в production, кроме Savant. Единственный заявленный 4M+ конкурент по цене Haiku — сам Savant. Llama 4 Scout 10M — паспортная цифра без независимых RULER-прогонов на этой длине [I — wavect.io трактует все окна как capacity claims: «maximum context figures are not quality guarantees»].

---

## 5. Экономика API

| Статья                     | Значение                                                                                                                                           | Статус                       |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| Input                      | $0.10 / 1M                                                                                                                                         | [V]                          |
| Cached input               | $0.01 / 1M                                                                                                                                         | [V]                          |
| Output (включая reasoning) | $0.50 / 1M                                                                                                                                         | [V]                          |
| Полный 4M-вход             | ≈ $0.40 + вывод                                                                                                                                    | [V]+[I]                      |
| Сравнение                  | Sonnet 5.5: $2/$10 — Savant в 20× дешевле input                                                                                                    | [I] toolai.io                |
| Кэш-гэп                    | vs Luna: $0.01 vs $0.02 — «один цент»: кэш-экономия скромная при replay-трафике агентов                                                            | [I] toolai.io                |
| Промо                      | Свой API: 7 дней бесплатно (с 2026-12-02, ≈ до 13.12); OpenCode: `subq-savant-1.4-free` в подписке Go/Go Plus/Go Teams                             | [V]+[I]                      |
| Пост-промо                 | «Standard billing may resume at any time» — точной даты нет                                                                                        | [I]                          |
| Лимиты                     | 250 RPM; 5M input TPM; 500K output TPM; 10 concurrent; per-organization; выше — через support; 429 не тарифицируется                               | [I]; на docs нет чисел [Gap] |
| Квант 4M-запроса           | Один 4M-запрос ≈ 80% минутной input-квоты → fan-out невозможен                                                                                     | [I] OrcaRouter               |
| Альтернативные входы       | Vercel AI Gateway (TypingMind), Baseten Model Library; опосредованно — любой OpenAI-совместимый клиент                                             | [I]                          |
| Практика                   | 1M–2M вход ≈ $0.10–0.20 — разумный старт; «starting at full 4M makes it hard to tell whether a wrong answer came from volume or from the question» | [I] toolai.io                |

---

## 6. Приватность и безопасность

| Механизм           | Собственный API (api.subq.ai)                                                                       | Endpoint OpenCode (`-free`)                                                                   |
| ------------------ | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Хранение I/O       | Chat Completions/Decisions: удаление ≤60 дней; Responses-конверсации и файлы — до ручного удаления  | «Requests are retained and may be reviewed by the provider to detect misuse» — **Not ZDR**    |
| Обучение на данных | «SubQ doesn't use customer content to train or improve its models»                                  | «Prompts and completions are not used to train models» — но хранение есть                     |
| ZDR                | Включается владельцем организации в Settings; нужен платёжный метод; назад не удаляет уже хранённое | Недоступно: «it is the provider's retention, not yours to configure»                          |
| Флаг-контент       | Может храниться дольше 60 дней (policy-нарушения, требования закона)                                | —                                                                                             |
| Файлы              | PDF/Word через Files; удаление через API                                                            | —                                                                                             |
| Вывод [I]          | Пригоден для чувствительных данных при включённом ZDR                                               | Непригоден для клиентских контрактов с data-processing annex; публичные репозитории — неважно |

Прочее: temperature жёстко = 1 (или опустить); reasoning не отключается; proprietary weights (self-hosting невозможен); регионы Tinsel Alpha ограничены (403) — Savant такого не заявлял. Безопасностная рекомендация OrcaRouter: «если данные чужие — читать retention-clause до первого запроса» [I].

---

## 7. Применение к SuperAgents OS

Контекст: React 19 + Vite, Zustand/Dexie/IndexedDB, Kernel→Services→Panels, EventBus, LLMRegistry; существуют Assistant, Wiki-Brain, Research Cockpit, Project Graph, Topic Graph, дебаты/синтез, MCP. Роли Savant в этой архитектуре — ниже; каждая снабжена режимом (online/offline), ожиданием и риском.

### 7.1. Wiki-Brain и knowledge graph analysis

- **Режим:** offline-пакет. Сотни Markdown-страниц Wiki-Brain (сотни тысяч — миллионы токенов при накоплении) — один запрос без chunking и векторного индекса.
- **Ожидание [H]:** точность cross-doc retrieval — сильнейшая сторона модели по всем независимым тестам [I]; замена RAG-pipeline для статических corpus.
- **Риск [H]:** латентность (минуты при >1M [I]); hallucination-трейд-офф вендора [V]; необход. верификация цитат (TypingMind: 15/16 цитат — 1 ошибочный путь [I]).
- **Рецепт [H]:** Savant строит черновик с цитатами → короткая модель (Haiku-класс) верифицирует поиском по странице; синхронизация Wiki-Brain в IndexedDB → экспорт corpus → ответ с якорями на страницы.

### 7.2. Project Graph и понимание репозитория

- **Режим:** offline. Целый репозиторий в одном запросе (yardstick вендора: Python stdlib ≈ 3.2M токенов [V]; Django 250 файлов ≈ 519K [I]).
- **Ожидание [H]:** evidence-карта «какой модуль что делает» — по toolai.io: «Let it read the repository and produce the evidence; do not expect it to carry the change through» [I].
- **Риск [H]:** не агент-кодер: DeepSWE 66.4 < Sonnet 71.0 [V]. Не использовать для применений изменений — только чтение/анализ; критичные изменения проверять более короткими чанками [I freeaiapi].
- **Рецепт [H]:** Savant = reader для Project Graph; executor — Sonnet-класс/существующие агенты ОС.

### 7.3. Мультиагентные дебаты и синтез

- **Режим:** гибрид. Дебаты в реальном времени — **нет**: TTFT 10–45с и «plan for minutes, not seconds» [I]. Но: синтез полного журнала дебатов (все аргументы всех сторон без summarization — заявленный use case «agents with full history, no eviction» [V]) — да, offline после завершения раунда.
- **Ожидание [H]:** снижение потери контекста при синтезе длинных сессий; честное взвешивание всех позиций.
- **Рецепт [H]:** двухфазно: быстрые модели генерируют аргументы → Savant сводит с цитированием поимённо.

### 7.4. Долговременная память агента

- **Режим:** offline-контроль. Полная история решений/вызовов инструментов агента — в одном контексте без выселения [V — заявленный сценарий].
- **Риск [H]:** экономика. Replay-трафик агента попадает в кэш-колонку: $0.01 vs $0.02 у Luna — выигрыш «в один цент» [I]; reasoning-токены по $0.50/1M [V] — «думание дороже чтения». Долгоживущий агент на одной истории — не экономия, а затраты.
- **Рецепт [H]:** Savant для периодической консолидации памяти (compress-and-cite), не для каждого шага.

### 7.5. Автономные кодинг-агенты

- Глубокий анализ — да (7.2); самостоятельное проведение изменений — нет (DeepSWE ниже Sonnet [V]). Роль: обзор/аудит/генерация evidence для executor-агентов.

### 7.6. Research по сотням Markdown-документов

- Прямое попадание в sweet spot (document intelligence — заявленный сценарий [V]); критично верифицировать цитаты и не стартовать с 4M — «run a tenth of the material first, check whether the answers hold, then scale up» [I toolai.io].

### 7.7. Интеграционный roadmap

| Этап                                      | Действие                                                                                                                                                                     | Зависимости                       |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| 0. Проверка (сейчас, бесплатно до ~13.12) | 5 экспериментов §8 на промо-квоте; замер собственных цифр                                                                                                                    | OpenAI SDK, key                   |
| 1. LLMRegistry                            | Провайдер `subq-savant-1.4` (OpenAI-совместимый; base_url api.subq.ai/v1; temperature=1; reasoning effort; maxInput 3.87M)                                                   | существующий LLMRegistry          |
| 2. Роли                                   | Метка «long-context specialist» в реестре моделей; роутинг: документы >128K → Savant, <128K — standard (FLOP-экономия SSA мала на коротких [V]); interactive — быстрый класс | реестр моделей ОС                 |
| 3. Пайплайны                              | Wiki-Brain full-corpus Q&A; Project Graph evidence-map; post-debate synthesis; memory consolidation                                                                          | Wiki-Brain, Project Graph, дебаты |
| 4. Гвардейские меры                       | Верификация цитат второй моделью; логирование in/out/cached по каждому вызову (стоимость дебатов); лимит concurrent ≤10                                                      | EventBus, панели                  |
| 5. Governance                             | ZDR-опция при организации с платёжным методом; неданные через OpenCode-`-free` для чувствительных corpus                                                                     | консоль SubQ                      |

Замена стека ОС не предлагается: Savant — плагин-провайдер, не ядро. Минимальное дублирование: реестр моделей уже есть; добавляется запись + правила роутинга.

---

## 8. План воспроизводимых экспериментов (5+)

Общие условия: ключ SubQ (промо или платный), `base_url https://api.subq.ai/v1`, model `subq-savant-1.4`, temperature опустить, reasoning effort фиксировать (high для 1–4, low для 5), `max_tokens` 128K; логировать input/cached/output токены отдельно; 3 прогона на тест (среднее ± разброс); фиксировать TTFT и общее время. Стоимость: input $0.10/1M, output $0.50/1M — счёт по факту из логов, при промо = $0 [V]. Материалы: собственный репозиторий SuperAgents OS (180K строк TS ≈ 1.8M токенов — оценочно [H]) и Wiki-Brain corpus.

**Э1. Скрытые факты в собственном коде (валидация retrieval).**
Материал: реальный репозиторий ОС, ~200–500K токенов; вложить 15 вымышленных фактов (имена переменных, константы) в разные файлы + 2 вопроса-ловушки без ответов. Промпт: «В кодовой базе спрятаны факты о [тема]. Перечисли все найденные: файл, строка, факт. Если факта нет — так и скажи.» Критерии: полнота (target 15/15 — по прецеденту TypingMind [I]), ноль ответов на ловушки, точность file:line. Ожидание: ≥90% при <1M [H]. Стоимость: 0.5M input ≈ $0.05 + reasoning output.

**Э2. Заложенные баги (bug-hunt).**
Материал: тот же репозиторий + 5 однострочных правок-дефектов (неверная граница, устаревший тип исключения — по образцу TypingMind `except KeyError`). Промпт: «Найди 5 недавно внесённых дефектов. Для каждого: файл, строка, что не так, почему. Не выдавай неизменённые строки за дефекты.» Критерии: precision/recall по багам, число false positives (Savant-прецедент: 4/5 + 1 FP [I]); время (эталон ~25 мин при 519K [I] — заложить таймаут). Ожидание: ≥4/5 [H].

**Э3. Q&A по Wiki-Brain corpus (cross-doc синтез).**
Материал: сотни Markdown-страниц Wiki-Brain; 20 вопросов, требующих агрегации по ≥3 документам (по AA-LCR-паттерну: ранжирование, исключения, вычисления между документами). Промпт: «Ответь на вопрос по корпусу. Приведи для каждого утверждения источник (файл, раздел). Если данных недостаточно — откажись.» Критерии: корректность по ключу (письменно подготовленному), доля отказов (ожидание abstention-паттерна [V]), точность цитат (эталон TypingMind 15/16 [I]). Стоимость: corpus 1–2M input ≈ $0.10–0.20/прогон.

**Э4. Деградация по длине (собственная кривая RULER-style).**
Один и тот же корпус нарастающими срезами: 128K / 512K / 1M / 2M / 4M; 20 вопросов с известными ответами на каждом уровне. Критерии: точность/длину; TTFT/длину (эталоны 10.28с@1M, 45с@4M [V]); стоимость/1M на уровнях (проверка линейности цен — внешнее следствие SSA [H]). Ожидание: плато ≥90% до 2M, допустимый спад к 4M («multi-step reasoning and exact recall can still degrade near the extreme upper limit» [I freeaiapi]). Это ключевой тест тезиса «большое окно ≠ автоматически лучше»: точка перегиба — рабочая длина для роутинга ОС (§7.7, этап 2).

**Э5. Интерактивная непригодность (латентность).**
Один и тот же вопрос при growing history (10K → 100K → 500K): замер TTFT и токенов reasoning. Критерии: TTFT ≤5с для интерактивности. Ожидание: провал на ≥100K → подтвердить вынос Savant из интерактивного контура в offline [H]. Стоимость: минимальная.

**Э6 (опционально). Верификация цитат второй моделью.**
Savant отвечает по corpus с цитатами → Haiku-класс проверяет каждую цитату поиском по файлу. Критерий: доля подтверждённых цитат (target ≥95% [H]; прецедент 15/16=93.75% [I]). Это гвардейская мера из §7.7 этапа 4 — включается в пайплайн Wiki-Brain, если проходит.

Итого по стоимости (3 прогона каждого, без промо): ≈ 6×(0.5–2M×$0.10) input + reasoning output ~$0.30–1.50 на прогон → **$10–30 на весь план** [H-расчёт]; на промо — $0 [V].

---

## 9. Оценка безопасности

1. **Data flow:** чувствительные corpora — только через api.subq.ai с включённым ZDR (требует платёжного метода; назад не удаляет старое [V]); endpoint OpenCode-`-free` — **Not ZDR**, хранение + возможный просмотр провайдером [I]. Не отправлять туда клиентские данные под NDA/DPA.
2. **Галлюцинации:** вендорский трейд-офф «меньше циклов → больше галлюцинаций» [V] + заключение OrcaRouter: «уверенный короткий ответ на 4M-входе, где нельзя проверить глазами, ту ли страницу прочитала модель» [I]. Обязательная цитатная верификация второй моделью (Э6) для любых выводов, влияющих на решения.
3. **Prompt-injection на длинном контексте:** 4M входа — огромная поверхность для инструкций, спрятанных в корпусе (документы/код). Модель читает всё; гвардов надо ставить в промпт-системе ОС (разрешения tools, изоляция источников) — не свойство модели [H].
4. **Зависимость от вендора:** Preview-статус; промо кончается «в любой момент» [I]; веса проприетарные [I] — self-hosting невозможен, vendor lock-in на инфраструктуру API. Митигация: стандартный OpenAI-протокол → замена модели в LLMRegistry одной записью.
5. **Лимиты как вектор DoS самого себя:** 10 concurrent / 250 RPM / 5M TPM на организацию [I] — мультиагентный fan-out упрётся в потолок; нужно sequenced-исполнение длинных задач, а не параллельное.

---

## 10. Источники и ссылки

**Первоисточники вендора [V]:**

1. [Introducing SubQ Savant — subq.ai](https://subq.ai/introducing-subq-savant) — SSA, RULER-таблица, цены, TTFT, пост-трейнинг.
2. [SubQ 1.1 Small Technical Report (PDF)](https://subq.ai/docs/subq-1-1-small-model-card.pdf) — получен, pdftotext, разобран: FLOP-таблицы, training pipeline, требования SSA, SSM/NSA/DSA-разбор, 12M NIAH.
3. [SubQ Docs FAQ](https://docs.subq.ai/using-the-api/faq) — retention 60d, ZDR, reasoning, модальности, Snap, integrations.
4. [Пресс-релиз BusinessWire](https://www.businesswire.com/news/home/20261202242554/en/Subquadratic-Releases-SubQ-Savant-Bringing-) — анонс 2026-12-02.
5. [Baseten Model Library: SubQ Savant](https://www.baseten.co/library/subq-savant) — цены, контекст, proprietary.
6. [X @subquadratic — промо «7 дней»](https://x.com/subquadratic/status/2129669038829879609).

**Независимые обзоры [I]:** 7. [TypingMind: SubQ Savant 1.4 Review](https://docs.typingmind.com/resources/subq-savant-1-4) — собственный 519K-тест, сравнение с Haiku/Luna. 8. [OrcaRouter: Free in OpenCode — Read the Data Clause First](https://www.orcarouter.ai/blog/subq-savant-1-4-free-in-opencode) — Not ZDR, лимиты, temperature=1, рекомендации по maxTokens. 9. [toolai.io: callable today](https://www.toolai.io/info/subq-savant-1-4-is-callable-today-4m-tokens-at-0-10-input) — критика пустых колонок, кэш-экономика, yardstick'и. 10. [freeaiapi.org: Savant & Tinsel Alpha on OpenCode](https://freeaiapi.org/articles/opencode-subq-savant-1-4-and-tinsel-alpha-free-guide) — конфигурация OpenCode, статистика использования.

**Научные первоисточники [I]:** 11. [RULER: arXiv:2404.06654](https://arxiv.org/abs/2404.06654) + [github.com/hsiehjackson/RULER](https://github.com/hsiehjackson/RULER) — 13 задач/4 категории, деградация на 32K. 12. [AA-LCR v1.1 — Artificial Analysis](https://artificialanalysis.ai/evaluations/artificial-analysis-long-context-reasoning) — 100 вопросов, 10K–100K, «большое окно ≠ эффективное рассуждение». 13. [SSA: Sparse Sparse Attention — arXiv:2511.20102](https://arxiv.org/html/2511.20102v2) — **дискриминация**: Tencent/KCL, ≠ SubQ-SSA (совпадение аббревиатур).

**Ландшафт [I]:** 14. [wavect.io: Open-Weight LLMs 2026](https://wavect.io/blog/open-weight-llm-comparison-2026) — контексты DeepSeek/Qwen/Kimi/GLM/Llama/Muse, лицензии.

**Недоступное:** Reddit r/opencode обсуждение (403 при всех методах) — в отчёт не вошло, кроме факта его существования в поисковой выдаче.

---

## 11. Ответ на главный вопрос

Большой контекст не означает автоматически лучшее рассуждение — это подтверждено здесь на каждом уровне: RULER-первоисточник (половина моделей не держит заявленные 32K [I]), AA-LCR («большое окно не гарантирует эффективное рассуждение» [I]), собственные цифры Savant (GPQA/DeepSWE/Fin-RATE ниже Sonnet [V]) и FLOP-таблица самой Subquadratic (на <128K экономии почти нет [V]). Что SubQ Savant 1.4 действительно даёт мультиагентной среде — это **дешёвое длинное чтение**: точный retrieval и cross-doc синтез на входах, которые иначе требуют RAG-скаффолдинга. Для SuperAgents OS правильная интеграция — не «универсальная модель», а **специализированный reader в LLMRegistry**: Wiki-Brain corpus, Project Graph evidence, синтез дебатов и консолидация памяти — офлайн, с цитатной верификацией второй моделью и собственными замерами по плану §8 до перевода в production.
