<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# Компоненты работы с информацией в ai-os-new

> Раздел: **Исследования и технологии** · Статус: documented · Теги: исследования, memory, knowledge-graph

Источники: `docs/research/sources/ai-os-new-information-components.md`

# Компоненты работы с информацией в ai-os-new

Дата: 2026-11-25. Объект: `C:\Users\deda donik\Desktop\projects\myproject25112026\ai-os-new-main` (локальный снимок без `.git`). Режим: только чтение; проект, конфигурация OpenCode и репозитории не изменялись.

## 1. Что уже есть

| Компонент | Влияние на информацию | Где |
| --- | --- | --- |
| Линзы (`LENS_LIBRARY`, `LensEngineService`) | Добавляют перспективы: `prompt-prefix`, `perspective-inject`, `context-filter`, `output-transform`, `scoring-rubric`, `composite`; стек сортируется по приоритету и проверяется на конфликты | `src/kernel/services/lens-engine/lens-library.ts:10-481`, `lens-engine-service.ts:56-101,188-210` |
| Исключения (`ExceptionTemplate`, `buildExceptionVeto`) | Вычитают запрещённые ответы: шаблон текста добавляется в промпт как «НЕ отвечай так» | `src/kernel/types/exception-template.ts:10-33`, `src/components/ExceptionsPanel/exception-veto.ts:9-20` |
| Кристаллы (`CrystalVaultService`) | Фиксируют проверяемые утверждения с жизненным циклом `semi → crystal → superseded/refuted`, версиями и связями с дебатами | `src/kernel/types/crystal-types.ts:12`, `src/kernel/services/crystal-vault/crystal-vault-service.ts:49-188`, `crystal-debate-bridge.ts:44-90` |
| Джункшены (`JunctionEngineService`) | Ищут пересечения между кристаллами и дебатами: contradiction, abstraction, structural analogy, pattern completion | `src/kernel/types/junction-types.ts:8-18`, `src/kernel/services/junction-engine/junction-engine-service.ts:184-287` |
| Синтез (`SynthesisEngineService`) | Собирает декартово произведение ролей и линз, делит результат на зоны консенсуса, несогласия и неопределённости | `src/kernel/types/synthesis-types.ts:17-34`, `src/kernel/services/synthesis/synthesis-engine-service.ts:259-448,489-524` |
| Research Engine | Ищет источники, дедуплицирует URL, режет клеймы из сниппетов, строит отчёт | `src/kernel/services/research-engine-service.ts:74-87,342-358,586-667`, `research-algorithms.ts:48-158` |
| Knowledge Generator | Гипотеза → доказательства → псевдо peer review → кристалл | `src/kernel/services/knowledge-generator/knowledge-generator-service.ts:187-250,418-438` |
| Fact-check / outcome validator / provenance / insight bus | Проверка фактов в дебатах, валидация исхода, граф происхождения, обратная инъекция инсайтов | `src/kernel/services/fact-check-service.ts:108-180`, `debate-runtime/governor/outcome-validator.ts:44-73`, `trust/provenance-service.ts:36-121`, `debate-runtime/insight-bus.ts:118-204` |

## 2. Как это работает вместе

Путь информации: источник → клейм → кристалл → пересечение → синтез → экспорт в кристалл/форум → отчёт/инсайт → обратно в промпт. Линзы обогащают контекст на входе, исключения запрещают определённые формулировки, кристаллы хранят закреплённые утверждения, джункшены соединяют домены, синтез собирает несколько перспектив и сохраняет несогласие.

Разрывы, подтверждённые кодом:

1. Два разных конвейера линз: `applyStack` в оркестраторе (`orchestration-service.ts:425-441`) и упрощённый `buildLensGuidance` в Assistant/Chat (`lens-guidance.ts:8-26`). Второй поддерживает только часть трансформаций и не проверяет конфликты.
2. Исключения работают только как инструкция в промпте; `matchMode` (`contains/exact/regex`) и scope `assistant/chat` нигде не применяются, пост-проверки готового ответа нет.
3. Происхождение не сквозное: коллектор слушает 5 типов событий, шина in-memory и lossy, для `CRYSTAL_FORMED` ссылка идёт на несуществующий `verdict:<crystalId>` (`provenance-collector.ts:39-47`).
4. Семантика доказательств эвристическая: trigram/stem/hash-cosine и Jaccard вместо эмбеддингов/NLI (`junction-engine-service.ts:344-353`, `crystal-vault-service.ts:282-304`). `negationForm` и `evidenceRefs` не участвуют в проверке полярности.
5. Несогласие теряется при экспорте: `exportToCrystal()` берёт только консенсус (`synthesis-engine-service.ts:189-224`), а peer review генератора всегда `accept` (`knowledge-generator-service.ts:39-74`).
6. Много декларативных возможностей: `debateStrategy` в синтезе только сохраняется, `applyStack` не вызывается, `forum://` в джункшенах не загружается, кандидаты живут в памяти, вики помечает такие разделы как `verified`.

## 3. Новые компоненты, влияющие на информацию

| Компонент (id) | Что делает | Зачем в этой системе | Минимальная реализация |
| --- | --- | --- | --- |
| `lens-compiler` | Единый компилятор стека линз: валидация, разрешение конфликтов, сортировка, полный набор трансформаций, preview diff | Устраняет расхождение между `applyStack` и `buildLensGuidance` | Одна функция `compileStack(stack, context) → {system, user, outputRules, dropped}`; Assistant/Chat/оркестратор вызывают только её |
| `veto-gate` | Детерминированная пост-проверка готового ответа по `contains/exact/regex` и scope; при срабатывании — retry/карантин/журнал | Превращает исключения из просьбы в ограничение |Checker после генерации, event `veto:triggered`, метрика по шаблону |
| `claim-grounding-verifier` | Проверяет, что каждый клейм подтверждён цитатой из полного текста источника; вызывает существующий `FactCheckService` | Research Engine сейчас режет клеймы из сниппетов и не вызывает реальный fact-check | Подключить `fact-check-service.ts:217-272` к `research-engine-service.ts:467-487`, хранить `quoteSpan` |
| `provenance-graph-writer` | Пишет рёбра `source → claim → finding → report → crystal → junction → forum` в репозиторий вместе с сущностью, а не только через шину | Lossy EventBus теряет происхождение | Добавить запись рёбер в DAL кристалла/синтеза/форума; убрать фиктивный `verdict:<crystalId>` |
| `source-diversity-ranker` | Переранжирует источники по независимости, достоверности и свежести; наказывает дубли доменов и моделей | Синтез берёт top-5 без дедупа по источнику; `CredibilityScorer` работает только в дебатах | Один `rankSources(items)` перед `synthesize`; конфигурируемые веса и пояснение в отчёте |
| `dissent-exporter` | Экспортирует несогласие и неопределённость как отдельные кристаллы-контраргументы или связи `challenges` с `neededEvidences` | Сейчас в кристалл попадает только консенсус | Расширить `exportToCrystal()`: dissent → `propose()` с `originKind:'dissent'`, link к исходному кристаллу |
| `claim-atomizer` | Разбивает составные утверждения на атомарные проверяемые клеймы перед кристаллизацией | Кристалл — свободный текст; нельзя проверить часть утверждения | Простая эвристика по союзам + LLM-проход; каждый атом получает `evidenceRefs` |
| `uncertainty-budget` | Задаёт, сколько неопределённости допустимо в синтезе; при превышении запускает дополнительный поиск или помечает «неразрешимо» | Есть зоны неопределённости, но нет управляемого порога | Поле `maxUnresolved` в `SynthesisInput`; отчёт с причиной и списком вопросов |
| `information-debt-meter` | Считает долг по устаревшим источникам, открытым противоречиям, неподтверждённым кристаллам и пропущенным срокам проверки | Позволяет видеть качество информации как метрику | Формула на основе статусов кристаллов, возрасте `evidenceRefs`, junction-контраргументов |
| `novelty-gate` | Отсекает клеймы, которые уже есть в кристаллах/памяти, чтобы синтез не производил дубли | Есть поиск по кристаллам, но нет проверки новизны | BM25/эмбеддинг-поиск перед `propose()`; порог и причина отклонения |
| `saturation-detector` | Останавливает исследование, когда новые источники перестают давать новые клеймы | Предотвращает бесконечный поиск и лишние расходы | Скользящее окно: доля новых атомов < порога → `STOP` с отчётом |
| `calibration-judge` | Калибрует confidence по истории исходов (Welch/EvalHub уже есть) вместо хэш-jitter и констант | Уверенность сейчас детерминированная и не отражает реальную точность | Использовать `quality-impact-collector.ts` + `eval-hub.ts` как источник калибровки |

Приоритет MVP: `lens-compiler` → `veto-gate` → `claim-grounding-verifier` → `provenance-graph-writer` → `dissent-exporter`. Это закрывает наиболее опасные разрывы: расхождение линз, неисполняемые запреты, неподтверждённые клеймы, потерю происхождения и потерю несогласия.

## 4. Источники

Три независимых read-only разведки: линзы/исключения; кристаллы/джункшены/синтез; research/knowledge generator/provenance/quality. Все выводы сверены с кодом по указанным `file:line`. Ни один файл проекта не изменён, npm/git/build не запускались.

---

## Связанные материалы

- [Память, second brain и графы знаний](./research-hub-memory-systems.md)
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md)

[← Все материалы](./README.md)
