<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# Направление D1: «Промптинг как программирование»

> Раздел: **Исследования и технологии** · Статус: documented · Теги: исследования, cognitive-components

Источники: `docs/research/sources/d1.md`

# Направление D1: «Промптинг как программирование»

Дата разбора: 2026-12-14. Способ: только чтение исходников (Read, `ls`, `grep`, `sed`), ничего из репозиториев не запускалось. Версии взяты из метаданных самих репозиториев. Файлы `.env` и ключи не открывались.

## stanfordnlp/dspy — DSPy: сигнатуры, модули и телепромптеры
**Уровень доверия:** H

**1. Назначение и стек.** DSPy 3.5.0 (`dspy/__metadata__.py`) описывает запрос к LLM как `Signature` (что подаётся на вход и что ждём на выходе), а связку сигнатур и техник — как `Module` с методом `forward`. Оптимизаторы (`Teleprompter`) компилируют модуль на размеченном `trainset`: подбирают инструкции и few-shot примеры. Язык — Python (`>=3.10,<3.16` в `pyproject.toml`), ключевые зависимости: `pydantic>=2.11`, `litellm`, `jsonschema`, `json-repair`, `diskcache`, `gepa`, `anyio`, `cachetools`. Провайдеры подключаются через движок `lm15` или `litellm` (параметр `engine` в `dspy.LM`, `dspy/clients/lm.py:157`). Инфраструктура — только дисковый кэш (`diskcache`); БД и векторное хранилище не нужны.

**2. Архитектура и структура модулей.**
- `dspy/primitives/` — база: `BaseModule` (`base_module.py:20`: `named_parameters`, `deepcopy`, `dump_state`/`load_state`, `save`/`load`), `Module`, `Example`, `Prediction`.
- `dspy/signatures/` — `Signature` (`signature.py:271`, pydantic-модель с метаклассом `SignatureMeta`), `InputField`/`OutputField` (`field.py`).
- `dspy/predict/` — техники как модули: `Predict`, `ChainOfThought`, `BestOfN`, `Refine`, `MultiChainComparison`, `ReAct`/`ReActV2`, `KNN`, `RLM`, `Flex`, `Tool`, `Parallel`, функция `majority` (экспорт в `dspy/predict/__init__.py`).
- `dspy/teleprompt/` — оптимизаторы: `BootstrapFewShot`, `BootstrapFewShotWithRandomSearch`, `MIPROv2`, `COPRO`, `KNNFewShot`, `Ensemble`, `GEPA`, `SIMBA`, `BetterTogether`, `InferRules`, `BootstrapFinetune` (`dspy/teleprompt/__init__.py`).
- `dspy/adapters/` — `Adapter`: превращает сигнатуру, примеры и входы в промпт и разбирает ответ; подклассы `ChatAdapter`, `JSONAdapter`, `XMLAdapter`, `TwoStepAdapter`; типы полей в `dspy/adapters/types/`.
- `dspy/clients/` — `BaseLM`, `LM`; `dspy/dsp/utils/settings.py` — синглтон `Settings`; `dspy/utils/callback.py` — `BaseCallback`; `dspy/streaming/` — `streamify`, `StreamListener`; `dspy/evaluate/evaluate.py` — `Evaluate`.

Не найдено: файлы вида `dspy/chain_of_thought.py` на верхнем уровне (всё лежит в `dspy/predict/`); `ProgramOfThought` (удалён в 3.5, в `docs/docs/community/upgrading-to-3-5.md:60` предложена замена `RLM`); `MIPROvO`, `EnsembleReducer` (реальный класс — `Ensemble`), `dspy.LabeledExample`, `dsp.Example`. Каталог `dspy/predict/avatar/` ссылается на несуществующий `dspy.TypedPredictor` — устаревший код (вывод); `dspy/predict/retry.py` целиком закомментирован.

**TypeScript-версия.** В репозитории нет ни одного `*.ts` и `package.json`. В `docs/docs/community/built-with-dspy.md:69-70` перечислены сторонние порты — `ax` (ax-llm/ax, «Inspired by DSPy for TypeScript») и `dspy.ts` (ruvnet/dspy.ts, «Complete TypeScript implementation»); там же, в строке 72, сказано, что они официально не поддерживаются.

**3. Как техника становится компонентом.** Техника — это подкласс `Module`, который принимает сигнатуру (или готовый модуль) в конструкторе и в `forward` вызывает вложенный `Predict`, добавляя к сигнатуре служебные поля. `ChainOfThought` добавляет поле `reasoning` через `signature.prepend` (`chain_of_thought.py:51`). `BestOfN` и `Refine` принимают `module` и `reward_fn`, на каждой попытке делают `lm.copy(rollout_id=rid, temperature=1.0)` и `module.deepcopy()`, считают `self.reward_fn(kwargs, pred)` и останавливаются при достижении `threshold` (`best_of_n.py:50-67`). `Refine` вводит поле `hint_` и подменяет адаптер контекстом `dspy.context(adapter=WrapperAdapter())` (`refine.py:129`). Поведение подменяется в трёх точках: набор полей сигнатуры, адаптер (формат промпта и разбор ответа), конфигурация LM. Оптимизатор меняет не код, а состояние: `BootstrapFewShot._train` присваивает `predictor.demos = augmented_demos + sampled_demos` (`bootstrap.py:272`), а `KNNFewShot.compile` подменяет метод `forward` через `types.MethodType` (`knn_fewshot.py:68`). Наблюдение идёт через `BaseCallback` (`on_module_start`, `on_module_end`, `on_lm_start`, `on_lm_end`) и запись в `settings.trace` (`predict.py:251`).

**4. Публичный API (дословно из кода).**
```python
class Module(BaseModule, metaclass=ProgramMeta):                          # dspy/primitives/module.py:43
def __call__(self, *args, **kwargs) -> Prediction:                        # dspy/primitives/module.py:97
def named_predictors(self):                                               # dspy/primitives/module.py:134
class Example                                                               # dspy/primitives/example.py:4
class Prediction(Example)                                                   # dspy/primitives/prediction.py:4
class Signature(BaseModel, metaclass=SignatureMeta)                         # dspy/signatures/signature.py:271
class Predict(Module, Parameter)                                            # dspy/predict/predict.py:45
def __init__(self, signature: str | type[Signature], callbacks: list[BaseCallback] | None = None, **config):   # dspy/predict/predict.py:60
def forward(self, **kwargs):                                                # dspy/predict/predict.py:262
class ChainOfThought(Module)                                                # dspy/predict/chain_of_thought.py:12
def __init__(self, signature: str | type[Signature], rationale_field: FieldInfo | None = None, rationale_field_type: type | None = None, **config: dict[str, Any],):   # dspy/predict/chain_of_thought.py:37
class BestOfN(Module)                                                       # dspy/predict/best_of_n.py:7
def __init__(self, module: Module, N: int, reward_fn: Callable[[dict, Prediction], float], threshold: float, fail_count: int | None = None,):   # dspy/predict/best_of_n.py:36
class Refine(Module)                                                        # dspy/predict/refine.py:41
class MultiChainComparison(Module)                                          # dspy/predict/multi_chain_comparison.py:7
def __init__(self, signature, M=3, temperature=0.7, **config):              # dspy/predict/multi_chain_comparison.py:8
class ReAct(Module)                                                         # dspy/predict/react.py:37
def __init__(self, signature: type[Signature], tools: list[Callable | Tool], max_iters: int = 20):   # dspy/predict/react.py:52
def majority(prediction_or_completions, normalize=default_normalize, field=None):   # dspy/predict/aggregation.py:12
class Teleprompter                                                          # dspy/teleprompt/teleprompt.py:53
def compile(self, student: Module, *, trainset: list[Example], teacher: Module | None = None, valset: list[Example] | None = None, **kwargs) -> Module:   # dspy/teleprompt/teleprompt.py:64
class Adapter                                                               # dspy/adapters/base.py:64
def format(self, signature: type[Signature], demos: list[dict[str, Any]], inputs: dict[str, Any],) -> Prompt:   # dspy/adapters/base.py:317
def parse(self, signature: type[Signature], completion: str) -> dict[str, Any]:   # dspy/adapters/base.py:589
class BaseCallback                                                          # dspy/utils/callback.py:51
def streamify(program: "Module", status_message_provider: StatusMessageProvider | None = None, stream_listeners: list[StreamListener] | None = None, include_final_prediction_in_output_stream: bool = True, is_async_program: bool = False, async_streaming: bool = True,) -> Callable[[Any, Any], Awaitable[Any]]:   # dspy/streaming/streamify.py:52
```

**5. Композиция.** Модули вкладываются друг в друга: техника принимает готовый `Module`, оптимизатор — «студента» и данные. Пример из `tests/predict/test_multi_chain_comparison.py` (сокращённо):
```python
candidates = dspy.ChainOfThought(BasicQA, n=2)(question=...).completions
dspy.MultiChainComparison(BasicQA, M=2)(candidates, question=...)
```
Здесь `ChainOfThought(..., n=2)` делает две выборки с рассуждением, а `MultiChainComparison` заставляет вторую модель сравнить кандидатов и выбрать итог.

**6. Можно ли использовать отдельно от фреймворка?** Нет. `Predict` импортирует `Signature`, `Adapter`, `BaseLM`, `Settings`, `Prediction`; вынести один файл не получится. Логика `BestOfN` и `majority` (`dspy/predict/aggregation.py`) мала, но её реалистичнее переписать, чем вырезать (вывод).

**7. Интеграция с React + TypeScript + Zustand.** TypeScript/JS SDK, HTTP-сервер и OpenAPI-спецификации в репозитории не найдены (в дереве нет `package.json` и `*.ts`; отдельного поиска сервера не проводилось). Стриминг есть только на стороне Python (`streamify`, `StreamListener`). Реалистичный путь — порт идей на TS (сигнатура как тип + «предиктор» как функция с конфигурацией) либо sidecar-сервис на Python; во втором случае теряются типизация сигнатур на этапе компиляции и прямой доступ к `Settings.context`.

**8. Требования к модели.** `BestOfN` фиксирует `temperature=1.0`, то есть нужна выборка с отличной от нуля температурой; `ChainOfThought(..., n=2)` требует несколько completions за вызов. `ReAct` — вызов инструментов (`BaseLM.supports_function_calling`, `base_lm.py:154`). `KNN` требует эмбеддинги (параметр `vectorizer: Embedder`). `JSONAdapter` рассчитан на ответ в JSON и чинит его через `json_repair`. `Flex` исполняет код, написанный оптимизатором, в песочнице. Требований к logprobs не найдено.

**9. Пример использования.** Из `tests/predict/test_best_of_n.py` (сокращённо):
```python
predict = dspy.Predict(BasicQA)
best = dspy.BestOfN(module=predict, N=3, reward_fn=reward_fn, threshold=1.0)
result = best(question=...)
```

**10. Ограничения и недостатки.** Широкая поверхность зависимостей (`litellm`, `gepa`, `pydantic`); API меняется между версиями (перечень переименований и удалений — в `docs/docs/community/upgrading-to-3-5.md`); в пакете остались мёртвые части (`dspy/predict/avatar`, закомментированный `retry.py`). Тестов много — 141 файл в `tests/`.

## microsoft/sammo — SAMMO: промпт-программы как дерево объектов и поиск по мутациям
**Уровень доверия:** H

**1. Назначение и стек.** SAMMO 0.3.4rc0 (`pyproject.toml`), лицензия MIT, — библиотека для автоматической оптимизации промпт-программ: промпт или цепочка промптов представляется деревом объектов, по которому ходят «мутаторы», а поиск (лучевой или переборный) отбирает лучший вариант по метрике. Python (`^3.9,<3.13`); зависимости: `pyglove`, `beartype`, `spacy`, `diskcache`, `orjson`, `pybars3`, `aiohttp`, `jsonpath_ng`, `lxml`, `cssselect`, `mistletoe`, `quattro`, `dill`, `frozendict`. Провайдеры — `OpenAIChat`, `AzureChat`, `GeminiChat`, `AnthropicChat`, эмбеддинги `OpenAIEmbedding`, для тестов `MockedRunner` (`sammo/runners.py`). Инфраструктуры нет, только кэш.

**2. Архитектура и структура модулей.** Пакет плоский, `sammo/`: `base.py` — `Component`, `Runner`, `EvaluationScore`, `Template`; `components.py` — операции (`GenerateText`, `Union`, `Output`, `run`); `mutators.py` — преобразования; `search.py` — оптимизаторы; `search_op.py` — операторы пространства поиска; `instructions.py` и `express.py` — язык описания промптов и разбор Markdown; `runners.py` — клиенты REST; `data.py` — `DataTable`; `extractors.py` — разбор ответов; `store.py`, `scheduler.py` — служебные части. Не найдено: файлы `operations.py`, `transformation.py`, каталоги `optimization/` и `prompts/`, классы `Parser`, `Hashing`, `Renderable` в `base.py`, функция `run_sync`.

**3. Как техника становится компонентом.** Каждая часть промпта — объект `Component`, оформленный как символический объект библиотеки PyGlove (`@pg.symbolize(eq=True)`, `base.py:256`), поэтому по дереву можно искать фрагменты CSS-селекторами (`find_all`, `base.py:298`) и клонировать их с заменой. Преобразование — подкласс `Mutator` с методом `mutate`: он получает кандидата, данные и раннер, находит в дереве нужные узлы и возвращает изменённые копии; `Rewrite` применяет результат через `pg.clone(candidate, override={p: r for p, r in segment_paths})` (`mutators.py:384`). Пространство поиска задаётся декларативно операторами `one_of`, `many_of`, `permutate`, `optional` (`search_op.py:75-114`), а `BeamSearch` или `EnumerativeSearch` перебирают варианты и оценивают их функцией `objective`. Вызов модели спрятан в `GenerateText.__call__(runner, context, ...)` (`base.py:316`).

Готовые когнитивные техники: перефразирование и сжатие фрагментов (`Paraphrase`, `Rewrite`, `ShortenSegment`, `StopwordsCompressor`), автоматическое составление инструкций по примерам (`APE`, `mutators.py:571`; `InduceInstructions`, `:645`), подбор few-shot примеров (`FewshotExamples`, `RandomFewshotExamples`, `EmbeddingFewshotExamples` в `instructions.py:170-202`; `DropExamples`), отбор параметров (`DropParameter`, `ReplaceParameter`). Chain-of-thought, self-consistency, best-of-n и декомпозиция как готовые сущности не найдены.

**4. Публичный API (дословно из кода).**
```python
class Component                                                        # sammo/base.py:257
def __init__(self, child: Any | str, reference_id: str | None = None, reference_classes: list[str] | None = None,):   # sammo/base.py:270
def find_all(self, css_selector: str) -> list[PyGloveMatch]:           # sammo/base.py:298
async def __call__(self, runner: Runner, context: dict, dynamic_context: frozendict | None = None) -> list[LLMResult] | LLMResult:   # sammo/base.py:316
class Runner                                                            # sammo/base.py:48
class GenerateText(Component)                                           # sammo/components.py:36
def __init__(self, child: Component, reference_id=None, system_prompt: TUnion[str, None] = None, history: TUnion[Component, None] = None, seed=0, randomness: float = 0, max_tokens=None, json_mode: bool = False, on_error: Literal["raise", "empty_result"] = "empty_result", *, runner: Runner | None = None,):   # sammo/components.py:52
class Output(Component)                                                 # sammo/components.py:272
def run(self, runner: Runner, data: TUnion[DataTable, list, None] = None, progress_callback: TUnion[Callable, bool] = True, priority: int = 0, on_error: TUnion[Literal["raise", "empty_result"], None] = None,) -> DataTable:   # sammo/components.py:291
class Mutator(abc.ABC)                                                  # sammo/mutators.py:44
async def mutate(self, candidate: Output, data: DataTable, runner: sammo.base.Runner, n_mutations: int = 1, random_state: int = 42,) -> list[MutatedCandidate]:   # sammo/mutators.py:74
class Rewrite(Mutator)                                                  # sammo/mutators.py:363
class BagOfMutators(Mutator)                                            # sammo/mutators.py:787
def __init__(self, starting_prompt: Output | Callable, *bag, seed: int = 42, sample_for_init_candidates: bool = True)   # sammo/mutators.py:788
class Optimizer                                                         # sammo/search.py:34
def __init__(self, runner: sammo.base.Runner, search_space: Callable[[], Output] | None, objective: Callable[[DataTable, DataTable, bool], float], maximize: bool = False,):   # sammo/search.py:37
class BeamSearch(Optimizer)                                             # sammo/search.py:220
def __init__(self, runner, mutator: Mutator, objective, maximize: bool = True, beam_width: int = 4, depth: int = 6, mutations_per_beam: int = 8, n_initial_candidates: int = 1, add_previous: bool = True, priors: Literal["uniform"] | dict = "uniform", max_evals: int | None = None)   # sammo/search.py:223
class EnumerativeSearch(Optimizer)                                      # sammo/search.py:418
def one_of(candidates: Iterable, reference_id: str | None = None) -> Any:   # sammo/search_op.py:75
def many_of(num_choices: int, candidates: Iterable, reference_id: str | None = None) -> Any:   # sammo/search_op.py:84
async def generate_text(self, prompt: str, max_tokens: int | None = None, randomness: float | None = 0, seed: int = 0, priority: int = 0, system_prompt: str | None = None, history: list[dict] | None = None, json_mode: bool | JsonSchema = False,) -> LLMResult:   # sammo/runners.py:382
class MetaPrompt(DocumentComponent)                                     # sammo/instructions.py:134
class MarkdownParser                                                    # sammo/express.py:39
```

**5. Композиция.** Промпт собирается из вложенных `Component`, мутаторы — в `BagOfMutators`, всё вместе — в оптимизатор. Из `README.md` (сокращённо):
```python
spp = MarkdownParser(PROMPT_IN_MARKDOWN).get_sammo_program()
mutation_operators = BagOfMutators(Output(GenerateText(spp)), Paraphrase("#instr"), Rewrite("#instr", "Make this more verbose.\n\n {{{{text}}}}"))
prompt_optimizer = BeamSearch(runner, mutation_operators, accuracy)
prompt_optimizer.fit(d_train)
prompt_optimizer.show_report()
```
Здесь `MarkdownParser` превращает Markdown с комментариями-метками вида `<!-- #instr -->` в дерево компонентов, а селектор `"#instr"` адресует нужный фрагмент (`sammo/express.py:39-50`).

**6. Можно ли использовать отдельно от фреймворка?** Нет: компоненты завязаны на PyGlove, `Runner` и `DataTable`. Минимальный набор для выноса — `base.py`, `components.py`, `runners.py`, `data.py` (вывод).

**7. Интеграция с React + TypeScript + Zustand.** TypeScript/JS SDK и HTTP-сервер в репозитории не встречались; CLI и потоковую передачу не проверял. Реалистичный путь — перенос идей (промпт как дерево с адресуемыми узлами, мутаторы, декларативное пространство поиска) либо sidecar на Python; во втором случае сохраняется весь поиск, но добавляются сетевые вызовы.

**8. Требования к модели.** Подходит любая chat-модель через раннер; параметр `json_mode` в `generate_text` включает режим JSON по схеме или по флагу. Для `EmbeddingFewshotExamples` нужны эмбеддинги (`OpenAIEmbedding`). Logprobs и function calling не требуются. Поиск делает много вызовов, поэтому важен кэш — параметры `cache` и `equivalence_class` в `BaseRunner.__init__` (`runners.py:181`).

**9. Пример использования.** Запуск оптимизации из того же примера `README.md`:
```python
prompt_optimizer = BeamSearch(runner, mutation_operators, accuracy)
prompt_optimizer.fit(d_train)
prompt_optimizer.show_report()
```

**10. Ограничения и недостатки.** Версия — кандидат в релиз (0.3.4rc0); необычная зависимость от PyGlove означает собственный API адресации и клонирования объектов, порог входа высокий; поддерживаемый диапазон Python ограничен `<3.13`; наличие тестов не проверял.

## zou-group/textgrad — TextGrad: автоградиент по тексту
**Уровень доверия:** H

**1. Назначение и стек.** TextGrad 0.1.8 (`setup.py`, там же «Development Status :: 2 - Pre-Alpha») переносит обратное распространение на текст: промпт, решение или код — это `Variable`, вызов LLM — `Function` со своим `backward`, а «градиент» — текстовая критика от LLM-«критика» вместо чисел. Оптимизатор `TextualGradientDescent` переписывает значение переменной по этим градиентам. Python (`>=3.9`), зависимости: `openai`, `litellm`, `tenacity`, `python-dotenv`, `pandas`, `diskcache`, `graphviz`, `datasets`, `httpx`. Провайдеры выбираются по имени в `get_engine` (`textgrad/engine/__init__.py:31`): OpenAI, Azure, Anthropic, Gemini, Together, Cohere, Ollama, vLLM, Groq; префикс `experimental:` даёт `LiteLLMEngine`. Инфраструктуры нет, только кэш.

**2. Архитектура и структура модулей.** `textgrad/variable.py` — `Variable` (`value`, `role_description`, `predecessors`, `requires_grad`, `gradients: Set[Variable]`). `textgrad/autograd/` — `function.py` (`Function`, `BackwardContext`, `Module`), `llm_ops.py` (`LLMCall`, `FormattedLLMCall`, `LLMCall_with_in_context_examples`), `string_based_ops.py` (`StringBasedFunction`), `algebra.py` (`Sum`, `Aggregate`), `multimodal_ops.py`, `functional.py`. `textgrad/engine/` — `EngineLM` и реализации; `textgrad/optimizer/optimizer.py` — `Optimizer`, `TextualGradientDescent`, `TextualGradientDescentwithMomentum`; `textgrad/model.py` — `BlackboxLLM`; `textgrad/loss.py` — `TextLoss`, `MultiFieldEvaluation`, `MultiChoiceTestTime`; `textgrad/config.py` — синглтон обратного движка. Сценарии лежат в `evaluation/` и `textgrad/tasks/`, тесты — в `tests/`. Не найдено: файлы `textgrad/engine.py`, `textgrad/blackbox_llm.py`, `textgrad/optimizer.py`, каталог `textgrad/benchmarks/`, класс `TextualGradient` (градиент — это обычная `Variable` в множестве `gradients`).

**3. Как техника становится компонентом.** Техника — подкласс `Function` с методами `forward` и `backward`. В `forward` вызывается LLM, а ответу назначается `grad_fn`: `response.set_grad_fn(BackwardContext(backward_fn=self.backward, ...))` (`llm_ops.py:72`). При `loss.backward()` граф обходится в топологическом порядке (`variable.py:151`), градиенты каждой переменной схлопываются в `_check_and_reduce_gradients` (`variable.py:282`), после чего вызывается её `grad_fn`. `BackwardContext.__call__` просто вызывает `self.backward_fn(*args, backward_engine=...)` (`function.py:56`). Сам `backward` строит промпт для критика из значения переменной и контекста, вызывает `backward_engine` и добавляет ответ в `variable.gradients` (`llm_ops.py:109-174`). Оптимизатор — подкласс `Optimizer` с методом `step()`: `TextualGradientDescent.step` показывает модели значение и градиенты, достаёт текст между тегами `<IMPROVED_VARIABLE>` и `</IMPROVED_VARIABLE>` и вызывает `parameter.set_value(new_value)` (`optimizer.py:168-186`). Поведение подменяется назначением `grad_fn` на переменную и выбором `EngineLM`.

**4. Публичный API (дословно из кода).**
```python
class Variable                                                            # textgrad/variable.py:11
def __init__(self, value: Union[str, bytes] = "", image_path: str = "", predecessors: List['Variable']=None, requires_grad: bool=True, *, role_description: str,):   # textgrad/variable.py:12
def backward(self, engine: EngineLM = None):                              # textgrad/variable.py:151
class Function(ABC)                                                       # textgrad/autograd/function.py:8
class BackwardContext                                                     # textgrad/autograd/function.py:28
class Module(ABC)                                                         # textgrad/autograd/function.py:63
class LLMCall(Function)                                                   # textgrad/autograd/llm_ops.py:21
def __init__(self, engine: EngineLM, system_prompt: Variable = None):     # textgrad/autograd/llm_ops.py:22
def forward(self, input_variable: Variable, response_role_description: str = VARIABLE_OUTPUT_DEFAULT_ROLE) -> Variable:   # textgrad/autograd/llm_ops.py:36
class StringBasedFunction(Function)                                       # textgrad/autograd/string_based_ops.py:43
def __init__(self, fn: Callable, function_purpose: str)                   # textgrad/autograd/string_based_ops.py:44
class Sum(Function)                                                       # textgrad/autograd/algebra.py:34
class BlackboxLLM(Module)                                                 # textgrad/model.py:8
def __init__(self, engine: Union[EngineLM, str] = None, system_prompt: Union[Variable, str] = None):   # textgrad/model.py:9
def get_engine(engine_name: str, **kwargs) -> EngineLM:                   # textgrad/engine/__init__.py:31
class Optimizer(ABC)                                                      # textgrad/optimizer/optimizer.py:48
class TextualGradientDescent(Optimizer)                                   # textgrad/optimizer/optimizer.py:81
def __init__(self, parameters: List[Variable], verbose: int=0, engine: Union[EngineLM, str]=None, constraints: List[str]=None, new_variable_tags: List[str]=None, optimizer_system_prompt: str=OPTIMIZER_SYSTEM_PROMPT, in_context_examples: List[str]=None, gradient_memory: int=0):   # textgrad/optimizer/optimizer.py:82
def step(self):                                                           # textgrad/optimizer/optimizer.py:168
class TextLoss(Module)                                                    # textgrad/loss.py:9
def set_backward_engine(engine: Union[EngineLM, str], override: bool = False, **kwargs):   # textgrad/config.py:45
```

**5. Композиция.** Переменные связываются в граф операциями; оптимизатор получает список обучаемых переменных. Из `evaluation/prompt_optimization.py` (сокращённо):
```python
system_prompt = tg.Variable(STARTING_SYSTEM_PROMPT, requires_grad=True, role_description=...)
model = tg.BlackboxLLM(llm_api_test, system_prompt)
optimizer = tg.TextualGradientDescent(engine=llm_api_eval, parameters=[system_prompt])
```

**6. Можно ли использовать отдельно от фреймворка?** Частично. Ядро (`variable.py`, `autograd/function.py`, `autograd/llm_ops.py`) мало, но завязано на `EngineLM` и синглтон `SingletonBackwardEngine` (`config.py:4`); при переносе нужно заменить движок и глобальное состояние на явную передачу (вывод).

**7. Интеграция с React + TypeScript + Zustand.** TypeScript/JS SDK, HTTP-сервер, CLI и OpenAPI в репозитории не найдены. Путь — порт идеи (`Variable` + `BackwardContext` + обход графа — это несколько сотен строк) либо sidecar на Python; во втором случае сохраняется вся логика, но появляются сетевые вызовы и теряется типизация на этапе компиляции.

**8. Требования к модели.** Нужна модель, которая послушно отвечает текстом по шаблону: результат оптимизации достаётся по тегам `<IMPROVED_VARIABLE>`, строгий JSON и function calling не используются. Как правило, нужны две модели — «исполнитель» (`llm_api_test`) и «критик» (`llm_api_eval`, задаётся через `set_backward_engine`). Logprobs и эмбеддинги не требуются; для изображений есть `MultimodalLLMCall`.

**9. Пример использования.** Цикл оптимизации из того же файла (сокращённо):
```python
optimizer.zero_grad()
# прямой проход: model(x) и вычисление loss
loss.backward()
optimizer.step()
```

**10. Ограничения и недостатки.** Статус Pre-Alpha; глобальный синглтон обратного движка; промпты зашиты в коде на английском (`textgrad/prompts.py` содержит только `GRADIENT_TEMPLATE`, остальные шаблоны — в `llm_ops.py`); результат зависит от того, выдержит ли модель теги.

## microsoft/PromptWizard — PromptWizard: оптимизация промпта по YAML-сценарию
**Уровень доверия:** H

**1. Назначение и стек.** PromptWizard 0.2.2 (`promptwizard/version.py`) ищет лучший инструкцию и few-shot примеры для задачи: генерирует варианты промптов, оценивает их на обучающих примерах, критикует и уточняет лучшие. Вся настройка — YAML-файлы (гиперпараметры и пул промптов). Python, зависимости (`setup.py`): `datasets`, `tiktoken`, `nltk`, `openai`, `azure-identity`, `azure-search-documents`, `pyyaml`, `pyarrow`, `llama-index`, `python-dotenv`. Провайдеры — OpenAI или Azure OpenAI (`promptwizard/glue/common/llm/llm_mgr.py`, выбираются переменными окружения `MODEL_TYPE`, `OPENAI_MODEL_NAME`, `AZURE_OPENAI_*`). Инфраструктуры нет; датасет подаётся JSONL-файлом.

**2. Архитектура и структура модулей.** Входная точка — `promptwizard/glue/promptopt/instantiate.py` (`GluePromptOpt`); техника — `glue/promptopt/techniques/critique_n_refine/core_logic.py` (`CritiqueNRefine`); общие абстракции — `techniques/common_logic.py` (`PromptOptimizer`, `DatasetSpecificProcessing`); параметры — `techniques/base_classes.py`; все шаблоны промптов — `techniques/critique_n_refine/prompt_pool.yaml`; реестр — `glue/promptopt/utils.py`; константы — `glue/promptopt/constants.py`. Экспорт пакета — только `GluePromptOpt` (`promptwizard/__init__.py`). Не найдено: класс `PromptWizard`, файл `promptoptimizer.py`, методы `generate`/`generate_synthetic`/`code_gen`, каталоги `evaluation/`, `logic/`, `prompt_template/`.

**3. Как техника становится компонентом.** Техника — подкласс абстрактного `PromptOptimizer` с методом `get_best_prompt(self, params) -> (str, Any)`; выбирается по строке из YAML через `get_promptopt_class(prompt_technique_name)`, которая возвращает тройку «класс техники, класс гиперпараметров, класс пула промптов» (`utils.py:9`). Перечисление `SupportedPromptOpt` содержит единственное значение `CRITIQUE_N_REFINE = "critique_n_refine"` (`constants.py:9`). Пул промптов — класс с полями-строками, загружаемый из YAML, поэтому тексты можно менять, не трогая код. Порядок стадий внутри `get_best_prompt` (`core_logic.py:466-616`): цикл `gen_different_styles` → `get_prompt_score` → `select_top_prompts` → уточнение; отбор решённых примеров; цикл критики и подбора примеров; необязательные `generate_reasoning`, `generate_expert_identity`, `generate_intent_keywords`; итоговый промпт собирается как `prompt_pool.final_prompt.format(instruction, answer_format, few_shot_examples)`.

**4. Публичный API (дословно из кода).**
```python
class GluePromptOpt                                                   # promptwizard/glue/promptopt/instantiate.py:17
def __init__(self, prompt_config_path: str, setup_config_path: str, dataset_jsonl: str, data_processor: DatasetSpecificProcessing, dataset_processor_pkl_path: str = None, prompt_pool_path: str = None):   # promptwizard/glue/promptopt/instantiate.py:33
def get_best_prompt(self,use_examples=False,run_without_train_examples=False,generate_synthetic_examples=False,resolve_tie_criteria="max") -> (str, Any):   # promptwizard/glue/promptopt/instantiate.py:109
def evaluate(self, test_dataset_jsonl: str) -> float:                 # promptwizard/glue/promptopt/instantiate.py:123
def predict_and_access(self, question: str, gt_answer: str) -> (bool, str, str):   # promptwizard/glue/promptopt/instantiate.py:157
class PromptOptimizer(ABC)                                            # promptwizard/glue/promptopt/techniques/common_logic.py:7
class DatasetSpecificProcessing(ABC)                                  # promptwizard/glue/promptopt/techniques/common_logic.py:18
def get_promptopt_class(prompt_technique_name: str) -> (PromptOptimizer, PromptOptimizationParams, PromptPool):   # promptwizard/glue/promptopt/utils.py:9
class CritiqueNRefine(PromptOptimizer, UniversalBaseClass)            # promptwizard/glue/promptopt/techniques/critique_n_refine/core_logic.py:42
def gen_different_styles(self, base_instruction: str, task_description: str, mutation_rounds: int = 2, thinking_styles_count: int = 10) -> List:   # .../critique_n_refine/core_logic.py:91
def critique_and_refine(self, prompt: str, critique_example_set: List, further_enhance: bool = False) -> str:   # .../critique_n_refine/core_logic.py:123
def get_prompt_score(self, instructions: List[str], params) -> List:   # .../critique_n_refine/core_logic.py:171
def generate_reasoning(self, task_description, instruction, question, answer) -> str:   # .../critique_n_refine/core_logic.py:337
def generate_expert_identity(self, task_description: str) -> str:     # .../critique_n_refine/core_logic.py:355
def generate_best_examples(self, examples: List, params) -> List:     # .../critique_n_refine/core_logic.py:378
```

**5. Композиция.** Компоненты соединяются конфигурацией: `GluePromptOpt` читает `promptopt_config.yaml` (имя техники и гиперпараметры), `setup_config.yaml` и `prompt_pool.yaml`, по имени техники берёт класс из реестра и передаёт ему данные, пул промптов и обработчик датасета (`instantiate.py:61-107`). Пример из `demos/scenarios/dataset_scenarios_demo.ipynb` (сокращённо):
```python
gp = GluePromptOpt(promptopt_config_path, setup_config_path, ...)
best_prompt, expert_profile = gp.get_best_prompt(use_examples=True, run_without_train_examples=False, generate_synthetic_examples=False)
```

**6. Можно ли использовать отдельно от фреймворка?** Да, пакет невелик: нужны `promptwizard/glue/promptopt/`, `glue/common/llm/llm_mgr.py` и `glue/paramlogger/`. Но придётся тащить `azure-*`, `llama-index` и `datasets` из `setup.py` либо править импорты (вывод).

**7. Интеграция с React + TypeScript + Zustand.** TypeScript/JS SDK и HTTP-сервер не найдены; CLI не проверял. Путь — sidecar-сервис вокруг `GluePromptOpt.get_best_prompt` либо порт схемы «стадии + YAML-пул промптов». При порте сохраняется главный актив — тексты промптов и порядок стадий; теряется готовая интеграция с Azure.

**8. Требования к модели.** Подходит любая chat-модель OpenAI или Azure OpenAI; температура фиксирована на 0.0 (`llm_mgr.py`). Строгий JSON, function calling и logprobs не нужны. Пользователь должен реализовать `DatasetSpecificProcessing` для своего датасета, в том числе `access_answer` для проверки ответа.

**9. Пример использования.** Вызов после оптимизации (`instantiate.py:170-172`):
```python
final_prompt = self.prompt_pool.eval_prompt.format(instruction=self.BEST_PROMPT, question=question)
llm_output = self.prompt_opt.chat_completion(user_prompt=final_prompt, system_prompt=self.EXPERT_PROFILE)
is_correct, predicted_ans = self.data_processor.access_answer(llm_output, gt_answer)
```

**10. Ограничения и недостатки.** Одна техника на всё; тестов в репозитории не найдено; в docstring есть «TODO: Explain this method»; жёсткая привязка к OpenAI/Azure; часть настройки идёт через `pickle`-файл (`dataset_processor_pkl_path`); в каталоге `demos/` лежат файлы `.env` (не открывались).

## guidance-ai/guidance — Guidance: грамматики и управляемая генерация
**Уровень доверия:** H

**1. Назначение и стек.** Guidance 0.3.2 (`guidance/__init__.py`) — библиотека для управления выводом LLM: программа собирается из грамматических узлов, и модель может генерировать только то, что им соответствует. Python (`>=3.10`), зависимости (`pyproject.toml`): `jinja2`, `numpy`, `pydantic>=2`, `requests`, `psutil`, `guidance-stitch==0.1.5`, `llguidance==1.6.1`; дополнительно `openai`, `llama-cpp-python`, `transformers`, `onnxruntime`. Модели: `OpenAI`, Azure (`create_azure_openai_model`, `create_azure_aifoundry_model`), локальные `LlamaCpp`, `Transformers`, `OnnxRuntimeGenAI`, `Mock` (`guidance/models/__init__.py`). Жёсткое ограничение декодирования требует локальную модель с движком; для остальных хватит HTTP API.

**2. Архитектура и структура модулей.** `guidance/_guidance.py` — декоратор `guidance` и классы `GuidanceFunction`, `GuidanceMethod`; `guidance/_ast.py` — узлы (`RuleNode`, `Function`, `ToolCallNode`, `JsonNode`); `guidance/_grammar.py` — низкоуровневые `gen`, `select`, `capture`, `repeat`; `guidance/library/` — пользовательские функции (`_gen.py`, `_json.py`, `_block.py`, `_role.py`, `_pydantic.py`, `_capture.py`); `guidance/models/_base/_model.py` — `Model`, `ModelStream`; `guidance/models/_engine/` — `Engine`; `guidance/models/_openai*.py` — работа с OpenAI; `guidance/_tools.py` — `Tool`; `guidance/trace/_trace.py` — `TraceNode`; `guidance/chat.py` — шаблоны диалогов; `client/graphpaper-inline/` — клиент визуализации на Svelte и TypeScript. Тесты — `tests/unit/` (`test_decorator.py`, `test_grammar.py`, `test_model.py`, `test_parser.py`, `test_trace.py`). Не найдено: `guidance/program.py`, класс `Program`, функции `silent`/`hide`, каталог `guidance/instructions`.

**3. Как техника становится компонентом.** Базовая абстракция — грамматический узел. Функция `gen(...)` возвращает `RuleNode`, `select(...)` — узел выбора, `json(schema=...)` — `JsonNode`; узлы складываются с моделью оператором `+` (`Model.__add__`, `_model.py:100`), который разбирает строку в узлы и применяет их по очереди. Своя техника пишется как Python-функция с декоратором `@guidance`: аргумент `lm` подставляется автоматически, а функции доступны `gen`, `select`, `with user():` (`guidance/_guidance.py:17`; `_decorator` в строке 129 для `stateless=True` сразу строит узел и называет его именем функции). Роли — контекстные менеджеры: `role`, `system`, `user`, `assistant` открывают и закрывают блок через `_active_blocks` (`library/_block.py:16`). Инструменты — `Tool.from_callable`, `from_regex`, `from_lark`, `from_grammar` (`_tools.py:96-159`), вызов — `gen(tools=[...])`. Строгость обеспечивается по-разному: локальный движок режет недопустимые токены через `llguidance` (`models/_llama_cpp.py:25,68`), а для OpenAI регулярные выражения не поддерживаются (`"Regex not yet supported for OpenAI"`, `models/_openai_base.py:594-598`), JSON идёт через `response_format` с `json_schema` и `strict: True` (`_openai_base.py:601-617`).

**4. Публичный API (дословно из кода).**
```python
def guidance(f=None, *, stateless=False, cache=False, dedent=True, model=Model,):   # guidance/_guidance.py:17
class GuidanceFunction                                                   # guidance/_guidance.py:44
class GuidanceMethod                                                     # guidance/_guidance.py:80
class Model:                                                             # guidance/models/_base/_model.py:58
def __add__(self, other: str | Function | ASTNode) -> Self:              # guidance/models/_base/_model.py:100
class ModelStream                                                        # guidance/models/_base/_model.py:330
def gen(regex: str | None = None, stop: str | None = None, stop_regex: str | None = None, suffix: str | None = None, stop_capture: str | None = None, name: str | None = None, temperature: float | None = None, max_tokens: int | None = None, list_append: bool = False,) -> RuleNode:   # guidance/_grammar.py:27
def select(options: Sequence[str | int | float | GrammarNode], name: str | None = None, list_append: bool = False) -> GrammarNode:   # guidance/_grammar.py:61
def capture(value: GrammarNode, name: str, list_append: bool = False) -> RuleNode:   # guidance/_grammar.py:175
def gen(name=None, *, max_tokens=None, list_append=False, regex=None, tools=None, hide_tool_call=False, stop: str | list[str] | None = None, stop_regex: str | list[str] | None = None, suffix: str | None = None, n=1, temperature=None, top_p=1.0, save_stop_text: bool | str = False, tool_choice: Literal["auto", "required"] = "auto",):   # guidance/library/_gen.py:13
def json(name: str | None = None, *, schema: None | str | JSONSchema | type[pydantic.BaseModel] | pydantic.TypeAdapter[Any] = None, temperature: float | None = None, max_tokens: int | None = None, separators: tuple[str, str] | None = None, whitespace_flexible: bool = False, whitespace_pattern: str | None = None, lenient: bool = False,):   # guidance/library/_json.py:13
def role(role: str) -> AbstractContextManager:                           # guidance/library/_role.py:8
def block(name=None, opener=None, closer=None):                          # guidance/library/_block.py:16
class Tool(BaseModel)                                                    # guidance/_tools.py:77
def from_callable(cls, callable: Callable, *, name: str | None = None, description: str | None = None, parameters: builtins.type[BaseModel] | dict[str, Any] | None = None,) -> "Tool":   # guidance/_tools.py:96
class OpenAI(Model)                                                      # guidance/models/_openai.py:34
class Engine(ABC)                                                        # guidance/models/_engine/_engine.py:38
```

**5. Композиция.** Функции вкладываются как обычные вызовы Python и оператор `+`. Из `README.md` (строки 168–190, сокращённо):
```python
@guidance
def zero_shot_multiple_choice(language_model: Model, question: str, choices: list[str]):
    with user():
        language_model += question + "\n"
        for i, choice in enumerate(choices):
            language_model += f"{chr(i+ASCII_OFFSET)} : {choice}\n"
    with assistant():
        language_model += select([chr(i + ASCII_OFFSET) for i in range(len(choices))], name="string_choice")
    return language_model
```

**6. Можно ли использовать отдельно от фреймворка?** Нет: `Model`, интерпретатор, движок и `llguidance` связаны; отрезать одну функцию вроде `select` без остального не получится. Для OpenAI-моделей ценность ниже, так как регулярные ограничения там не работают.

**7. Интеграция с React + TypeScript + Zustand.** TypeScript в репозитории есть, но только для визуализации трассировки (`client/graphpaper-inline/`, пакет `graphpaper` 0.0.1, Svelte, d3, dompurify; `packages/python` — служебный), а не SDK. HTTP-сервер, CLI и OpenAPI не найдены. Стриминг есть (`Model.stream()`, `ModelStream`). Реалистичный путь — держать Guidance на стороне сервера рядом с локальной моделью и отдавать в React поток токенов и захваченные переменные (`lm["name"]`); сама грамматика в браузере не работает.

**8. Требования к модели.** Для полного эффекта нужна локальная модель с доступом к логитам (`LlamaCpp`, `Transformers`, `OnnxRuntimeGenAI`). Через `OpenAI` доступны `gen` без регулярного выражения, `json` и вызов инструментов; `select` с несколькими вариантами без ограничения декодирования опирается только на промпт (вывод). Параметр `n` в `gen` не реализован (`assert n == 1`, `library/_gen.py`), `top_p` отличное от 1 тоже.

**9. Пример использования.** Вызов функции из того же примера `README.md` (строки 225–229):
```python
lm_temp = lm + zero_shot_multiple_choice(question=mcq["question"], choices=mcq["choices"])
converted_answer = ord(lm_temp["string_choice"]) - ASCII_OFFSET
```

**10. Ограничения и недостатки.** Два разных уровня возможностей для локальных и удалённых моделей; в коде много пометок `TODO` (`library/_gen.py`, `models/_openai_base.py`); сигнатура `n` объявлена, но не работает; экспериментальные и «сломанные» модели вынесены в отдельные каталоги (`guidance/models/experimental`, `broken_models`).

## microsoft/TypeChat — TypeChat: схема вместо промпта
**Уровень доверия:** H

**1. Назначение и стек.** TypeChat 0.3.0 (`typescript/package.json`) — библиотека TypeScript/JavaScript: запрос на естественном языке переводится в JSON-объект, соответствующий TypeScript-схеме, ответ проверяется и при ошибке один раз «чинится» (`README.md`: «TypeChat replaces prompt engineering with schema engineering»). Точки входа: `typechat`, `typechat/ts`, `typechat/zod`, `typechat/interactive`. Требует Node `>=24.22.1`; peer-зависимости необязательные: `typescript ^7.0.2`, `undici ^8.10.0`, `zod ^4.4.3`. Модели: OpenAI (Chat Completions и Responses API), Azure OpenAI или любой OpenAI-совместимый адрес (`typescript/src/model.ts:125-207`). Инфраструктуры нет. В репозитории есть также `python/` и `dotnet/` — их не разбирал.

**2. Архитектура и структура модулей.** `typescript/src/typechat.ts` — `createJsonTranslator` и цикл «перевод → проверка → починка»; `modelTypes.ts` — `TypeChatLanguageModel`, `PromptSection`, `PromptContent`; `result.ts` — `Result<T>`, `Success<T>`, `Error`; `model.ts` — фабрики моделей; `ts/validate.ts`, `ts/validation.ts`, `ts/compiler.ts` — валидатор на компиляторе TypeScript; `zod/validate.ts` — валидатор на Zod; `ts/program.ts` — перевод в JSON-программы; `interactive/` — диалоговый режим. Примеры — в `typescript/examples/` (`sentiment`, `math`, `multiSchema`, `coffeeShop` и др.), тесты — в `typescript/test/` и `typescript/tests/`.

**3. Как техника становится компонентом.** Техника — именованная функция-член объекта-переводчика, которую можно заменить. `createJsonTranslator` возвращает объект с полями `attemptRepair`, `stripNulls`, `createSystemPrompt`, `createRequestPrompt`, `createRepairPrompt`, `validateInstance`, `translate` (`typechat.ts:124-135`). В `translate` промпт собирается из system-сообщения со схемой и user-сообщения с запросом; из ответа вырезается текст от первой `{` до последней `}`, выполняется `JSON.parse`, затем `validator.validate` и `validateInstance` (`typechat.ts:211-239`). При ошибке, если `attemptRepair`, в историю добавляются ответ ассистента и user-сообщение с диагностикой, после чего делается ещё одна попытка (`typechat.ts:258-260`). Декомпозиция задачи — отдельный переводчик `createProgramTranslator`: он заменяет `createSystemPrompt`, `createRepairPrompt` и `createModuleTextFromJson` и получает программу из шагов `@steps` с `@func`, `@args`, `@ref`, которую исполняет `evaluateJsonProgram` (`ts/program.ts:160, 216-247`).

Готовые когнитивные техники: уточнение по ошибке (починка с диагностикой) и декомпозиция в виде JSON-программы. Пример маршрутизации между подсхемами — `typescript/examples/multiSchema/src/` (файлы `router.ts`, `agent.ts`; код не читал). Chain-of-thought, self-consistency и best-of-n не найдены.

**4. Публичный API (дословно из кода).**
```ts
export interface TypeChatLanguageModel                      // typescript/src/modelTypes.ts:63
complete(prompt: string | PromptSection[]): Promise<Result<string>>;   // typescript/src/modelTypes.ts:94
export interface TypeChatJsonTranslator<T extends object>   // typescript/src/typechat.ts:15
translate(request: PromptContent, promptPreamble?: string | PromptSection[]): Promise<Result<T>>;   // typescript/src/typechat.ts:82
export interface TypeChatJsonValidator<T extends object>    // typescript/src/typechat.ts:88
validate(jsonObject: object): Result<T>;                    // typescript/src/typechat.ts:104
export function createJsonTranslator<T extends object>(model: TypeChatLanguageModel, validator: TypeChatJsonValidator<T>, { promptLayout = "schema-first" }: TypeChatTranslatorOptions = {}): TypeChatJsonTranslator<T>   // typescript/src/typechat.ts:118
export type Result<T> = Success<T> | Error;                 // typescript/src/result.ts:61
export function error(message: string, details?: Pick<Error, "data" | "responseText" | "metadata">): Error   // typescript/src/result.ts:78
export function createTypeScriptJsonValidator<T extends object = object>(schema: string, typeName: string, schemaValidationTypeName: string = typeName): TypeScriptJsonValidatorWithSchemaValidation<T>   // typescript/src/ts/validate.ts:25
export function createZodJsonValidator<T extends Record<string, z.ZodType>, K extends keyof T & string>(schema: T, typeName: K): TypeChatJsonValidator<z.infer<T[K]> & object>   // typescript/src/zod/validate.ts:14
export function createProgramTranslator(model: TypeChatLanguageModel, schema: string, options?: TypeChatTranslatorOptions): TypeChatJsonTranslator<Program>   // typescript/src/ts/program.ts:216
export async function evaluateJsonProgram(program: Program, onCall: (func: string, args: unknown[]) => Promise<unknown>)   // typescript/src/ts/program.ts:160
export function createLanguageModel(env: Record<string, string | undefined>, options?: Pick<LanguageModelOptions, "temperature">): TypeChatLanguageModel   // typescript/src/model.ts:125
export function createOpenAILanguageModel(apiKey: string | undefined, model: string, endPoint = "https://api.openai.com/v1/chat/completions", org = "", options?: LanguageModelOptions): TypeChatLanguageModel   // typescript/src/model.ts:160
```

**5. Композиция.** Модель и валидатор соединяются в переводчике фабрикой. Из `typescript/examples/sentiment/src/main.ts` (строки 20–24):
```ts
const model = createLanguageModel(process.env);
const schema = fs.readFileSync(path.join(__dirname, "sentimentSchema.ts"), "utf8");
const validator = createTypeScriptJsonValidator<SentimentResponse>(schema, "SentimentResponse");
const translator = createJsonTranslator(model, validator);
```

**6. Можно ли использовать отдельно от фреймворка?** Да, это самостоятельный пакет. Ядро (`typechat.ts`, `result.ts`, `modelTypes.ts`) не опирается на Node API; к Node привязан только `model.ts`. Валидатор `typechat/ts` тянет компилятор TypeScript (`typescript/unstable/*`, виртуальная файловая система — `ts/validate.ts:1-3`) и для браузера тяжёл; там уместнее `createZodJsonValidator` либо экспериментальный пакет `experimental/browser` (`@typechat/experimental-browser`, private, работает на `@typescript/typescript-wasip1-wasm`).

**7. Интеграция с React + TypeScript + Zustand.** Проект уже на TypeScript и не зависит от UI-фреймворка. Стриминга нет — `complete()` возвращает ответ целиком. Что переносится в React + TS напрямую: (1) тип `Result<T>` как дискриминированное объединение; (2) интерфейс `TypeChatLanguageModel` из одного метода `complete` — адаптер над `fetch`; (3) объект-переводчик с заменяемыми функциями; (4) цикл починки с диагностикой; (5) утилита `stripNulls`; (6) тип `PromptSection`. В Zustand естественно хранить `Result<T>` последнего перевода и флаг `attemptRepair`.

**8. Требования к модели.** Нужна модель, которая пишет JSON по схеме в промпте. Соответствие гарантируется проверкой после ответа, а не декодированием; function calling и logprobs не используются, температура по умолчанию 0. Допускается передача изображений во входе (`ImagePromptContent`, `modelTypes.ts:37`).

**9. Пример использования.** Из того же файла (строки 26–33, сокращённо):
```ts
const response = await translator.translate(request);
if (!response.success) {
    console.log(response.message);
    return;
}
console.log(`The sentiment is ${response.data.sentiment}`);
```

**10. Ограничения и недостатки.** Валидатор на компиляторе требует Node и peer-зависимости TypeScript 7; починка делается только одна; JSON вырезается по фигурным скобкам, поэтому посторонние скобки в ответе сломают разбор (вывод); браузерный пакет объявлен как частное исследование.

## promptfoo/promptfoo — Promptfoo: оценка промптов и red teaming
**Уровень доверия:** H (читал выборочно: типы, реестры проверок, базовые классы плагинов, примеры конфигурации)

**1. Назначение и стек.** Promptfoo 0.128.0 (`package.json:5`), лицензия MIT (`package.json:6`), — CLI и библиотека для оценки промптов, моделей и агентов и для red teaming (`README.md:1,12`). Ставится через `npm install -g promptfoo`, а также `brew` и `pip` (`README.md:28-32`). Написан на TypeScript; в `examples/` 246 каталогов, из них 37 с `redteam` в имени. Провайдеры — 133 файла в `src/providers/`. По умолчанию всё выполняется локально (`README.md:74`); сервер (`src/server/`), база (`src/database/`) и облако — опциональные части.

**2. Архитектура и структура модулей.** `src/evaluator/engine.ts` (4424 строки) — движок оценки: класс `Evaluator` (:2166), функция `evaluate` (:4388). `src/types/` — zod-схемы конфигурации: `TestSuite` (`index.ts:1313`), `TestCase` (:1024), `Assertion` (:831), `ApiProvider` (`providers.ts:141`). `src/assertions/` и `src/matchers/` — проверки: `contains`, `equals`, `regex`, `is-json`, `llmRubric`, `factuality`, `geval`, `modelGradedClosedQa`, `rouge`, `perplexity`, `refusal`, `javascript`, `python` и др. `src/redteam/plugins/` — 70 файлов с плагинами уязвимостей и базовый `base.ts`; `src/redteam/strategies/` — стратегии атак (`bestOfN`, `iterative`, `crescendo`, `goat`, `hydra`, `multilingual`, `gcg`, кодировки). `src/prompts/` — работа с промптами, `src/optimizer/promptOptimizer.ts` — оптимизация промпта, `src/server/routes/` — `eval.ts`, `redteam.ts`, `configs.ts`, `providers.ts`, `traces.ts`, `src/commands/` — CLI.

**3. Как техника становится компонентом.** Три механизма. Во-первых, конфигурация как данные: `promptfooconfig.yaml` задаёт `prompts`, `providers`, `tests[].vars` и `assert`, а движок обходит все сочетания промптов, провайдеров и тестов. Во-вторых, проверка — строковый `type` и его обработчик: `'is-json': handleIsJson`, `'llm-rubric': handleLlmRubric` (`src/assertions/index.ts:261, 271`), запуск — `runAssertion` (`:680`). В-третьих, плагины и стратегии — классы с идентификатором, собранные в реестры `Plugins`, `Strategies`, `Graders`; программный API отдаёт их вместе с базовыми классами `RedteamPluginBase` и `RedteamGraderBase` (`src/index.ts:48-62`). Свою проверку добавляют функцией `javascript` или `python` прямо в конфиге (`src/assertions/javascript.ts`, `python.ts`), свой плагин — подклассом `RedteamPluginBase` с полем `id` и методом `generateTests`.

Готовые когнитивные техники: `select-best` — LLM-судья выбирает лучший из нескольких ответов (`examples/eval-select-best/promptfooconfig.yaml`; особый случай в `runAssertions`, `src/assertions/index.ts:775`); оценка по рубрике (`llm-rubric`); стратегии `bestOfN`, `iterative`, `crescendo`, `goat`, `hydra` — итеративное уточнение атакующих промптов; оптимизация промпта (`optimizePromptTestSuite`, `src/optimizer/promptOptimizer.ts:708`). Chain-of-thought и self-consistency не найдены: Promptfoo оценивает ответы, а не порождает их (вывод).

**4. Публичный API (дословно из кода).**
```ts
export interface ApiProvider extends MinimalApiProvider {   // src/types/providers.ts:141
  callApi: CallApiFunction;                                // src/types/providers.ts:142
  transform?: string | TransformFunction;                  // src/types/providers.ts
export type Assertion = z.infer<typeof AssertionSchema>;   // src/types/index.ts:831
export type TestSuite = z.infer<typeof TestSuiteSchema>;   // src/types/index.ts:1313
export abstract class RedteamPluginBase {                  // src/redteam/plugins/base.ts:42
  abstract readonly id: string;                            // src/redteam/plugins/base.ts:46
  constructor(protected provider: ApiProvider, protected purpose: string, protected injectVar: string, protected config: PluginConfig = {},)   // src/redteam/plugins/base.ts:62
  async generateTests(n: number, delayMs: number = 0, templateGetter: () => Promise<string> = this.getTemplate.bind(this),): Promise<TestCase[]>   // src/redteam/plugins/base.ts:107
export abstract class RedteamGraderBase {                  // src/redteam/plugins/base.ts:398
export function createAssertion(type: Assertion['type'], metric: string): Assertion   // src/redteam/plugins/base.ts:613
export interface Strategy {                                // src/redteam/strategies/types.ts:94
  action: (testCases: TestCaseWithPlugin[], injectVar: string, config: Record<string, any>, strategyId?: string, runtimeContext?: StrategyRuntimeContext,) => Promise<TestCase[]>;   // src/redteam/strategies/types.ts
export async function runAssertion(                        // src/assertions/index.ts:680
export async function runCompareAssertion(                 // src/assertions/index.ts:910
export function evaluate<TEvaluation extends EvaluationRecord, TResult extends EvaluationStoreResult = EvaluationStoreResult,>(testSuite: TestSuite, evalRecord: TEvaluation, options: InternalEvaluateOptions, runtime: EvaluatorRuntime<TEvaluation, TResult>,): Promise<TEvaluation>   // src/evaluator/engine.ts:4388
export async function optimizePromptTestSuite(             // src/optimizer/promptOptimizer.ts:708
```

**5. Композиция.** Компоненты соединяются YAML-файлом: несколько промптов, один провайдер, тесты с проверками. Из `examples/eval-select-best/promptfooconfig.yaml` (строки 2–20):
```yaml
description: Selecting best response from multiple generated tweets

prompts:
  - 'Write a tweet about {{topic}}'
  - 'Write a very concise, funny tweet about {{topic}}'

providers:
  - openai:chat:gpt-5.4-mini

tests:
  - vars:
      topic: bananas
    assert:
      - type: select-best
        value: choose the funniest tweet
```

**6. Можно ли использовать отдельно от фреймворка?** Как библиотека — да: `src/index.ts:64-82` экспортирует `evaluate`, `loadApiProvider`, `loadApiProviders`, `assertions`, `guardrails`, `cache`, `redteam`. Вырезать отдельные проверки труднее: они зависят от общих типов, кэша и загрузчика провайдеров (вывод).

**7. Интеграция с React + TypeScript + Zustand.** Это npm-пакет на TypeScript с CLI (`bin` → `dist/src/entrypoint.js`, `package.json:56-64`), программным API и локальным сервером (`src/server/`). Схема конфигурации подключается из примеров по адресу `https://promptfoo.dev/config-schema.json`. Ядро рассчитано на Node (базы, процессы, файлы), поэтому для React-приложения реалистичен запуск CLI как отдельного процесса либо своего сервера, а в Zustand стоит хранить результат оценки и конфигурацию. Потоковую передачу событий не проверял.

**8. Требования к модели.** Модель задаётся провайдером, ограничений нет. Для `llm-rubric`, `select-best` и проверки фактической точности (`factuality`) нужна модель-судья (`src/matchers/llmGrading.ts`); для red team — модель-генератор атак. Проверка `perplexity` (`src/assertions/perplexity.ts`) требует logprobs, меры семантической близости — эмбеддинги (`callEmbeddingApi`, `src/types/providers.ts`; `src/matchers/similarity.ts`). Сравнение нескольких моделей — основная функция.

**9. Пример использования.** Запуск из `README.md` (строки 40–44): в каталоге с `promptfooconfig.yaml` выполняется `promptfoo eval`, затем открывается просмотр результатов.

**10. Ограничения и недостатки.** Очень большой движок (`engine.ts` — 4424 строки); red team требует отдельной модели-генератора и части функций может передаваться в облако (`src/redteam/remoteGeneration.ts`); многие проверки работают только с конкретными провайдерами (файлы `src/assertions/openai.ts`, `guardrails.ts`).

## ianarawjo/ChainForge — ChainForge: визуальный редактор потоков промптов
**Уровень доверия:** M (читал структуру, `package.json`, маршруты сервера, README; исходный код узлов не читал)

**1. Назначение и стек.** ChainForge 0.3.7.8 (`setup.py:37`), лицензия MIT (`setup.py:44`), Python `>=3.10` (`setup.py:100`) — визуальная среда для сравнения промптов и моделей на графах (`README.md:8`), построенная на ReactFlow и Flask (`README.md:17`). Фронтенд — `chainforge/react-server/` (`package.json`: `react ^18.2.0`, `reactflow ^11.0`, `zustand ^4.3.7`, `typescript ^5.1.3`, `@emotion/react`). Бэкенд — `chainforge/flask_app.py`; зависимости (`chainforge/requirements.txt`): `flask`, `openai`, `cohere`, `transformers`, `sentence-transformers`, `lancedb`, `whoosh`, `pymupdf`, `python-docx`. Запуск `chainforge serve`, интерфейс на `localhost:8000` (`README.md:47, 91`). Базы данных нет.

**2. Архитектура и структура модулей.** `react-server/src/` — компоненты узлов: `BaseNode.tsx`, `PromptNode.tsx`, `ScriptNode.tsx`, `CodeEvaluatorNode.tsx`, `LLMEvalNode.tsx`, `SimpleEvalNode.tsx`, `MultiEvalNode.tsx`, `InspectorNode.tsx`, `VisNode.tsx`, `SplitNode.tsx`, `JoinNode.tsx`, `SelectVarsNode.tsx`, `ItemsNode.tsx`, `TextFieldsNode.tsx`, `TabularDataNode.tsx`, `CommentNode.tsx`, узлы RAG (`UploadNode`, `ChunkNode`, `RetrievalNode`, `RerankNode`, `RagChatNode`). Инфраструктура: `store.tsx`, `useNodeRunner.ts`, `runDownstream.ts`, `NodeLabelComponent.tsx`, `TemplateHighlightTextarea.tsx`, `ResponseGridView.tsx`, `LLMResponseInspector.tsx`, `ResponseRatingToolbar.tsx`, `JudgeAgreementView.tsx`. `react-server/src/backend/` — модули TypeScript для запросов к моделям (`models.ts`, `inferenceRequests.ts`, `nodeRunnerRegistry.ts`, `query.ts`). На Python: `flask_app.py`, `providers/protocol.py`, `rag/`, `oaievals/`, `energy/`.

**3. Как техника становится компонентом.** Узел — это React-компонент плюс «раннер», зарегистрированный по идентификатору узла. Общая оболочка — `BaseNode` (`BaseNode.tsx:30`); выполнение регистрируется функциями `registerNodeRunner` и `getNodeRunner` (`nodeRunnerRegistry.ts:23, 33`); компонент подключается хуком `useNodeRunner(nodeId, run)` (`useNodeRunner.ts:57`); запуск идёт по графу через `runDownstreamOf` (`runDownstream.ts:27`). Состояние лежит в одном хранилище Zustand: `useStore = create<StoreHandles>(...)` (`store.tsx:601`). Python-код пользователя исполняет сервер по маршруту `/app/executepy` (`flask_app.py:484`). Главная особенность — декартово произведение входов: если вход — список, поток прогоняет все комбинации (`README.md:150`).

Готовые когнитивные техники: оценка ответов (LLM-судья в `LLMEvalNode`, скрипт в `CodeEvaluatorNode`, набор критериев в `MultiEvalNode`). Chain-of-thought, self-consistency, refinement и best-of-n как отдельные узлы не найдены (судя по списку файлов).

**4. Публичный API (дословно из кода).**
```ts
export const BaseNode: React.FC<BaseNodeProps> = ({      // chainforge/react-server/src/BaseNode.tsx:30
export interface StoreHandles                             // chainforge/react-server/src/store.tsx:484
const useStore = create<StoreHandles>((set, get) => ({   // chainforge/react-server/src/store.tsx:601
export function registerNodeRunner(                      // chainforge/react-server/src/backend/nodeRunnerRegistry.ts:23
export function getNodeRunner(nodeId: string): NodeRunner | undefined   // chainforge/react-server/src/backend/nodeRunnerRegistry.ts:33
export function useNodeRunner(nodeId: string, run: NodeRunner): void    // chainforge/react-server/src/useNodeRunner.ts:57
export async function runDownstreamOf(                   // chainforge/react-server/src/runDownstream.ts:27
@app.route('/app/executepy', methods=['POST'])           # chainforge/flask_app.py:484
@app.route('/api/flows/<filename>', methods=['PUT'])     # chainforge/flask_app.py:1098
```

**5. Композиция.** Компоненты соединяются рёбрами графа: узел промпта, затем узлы вызова модели, затем узлы оценки и инспектор. Примеры потоков — в `chainforge/examples/`; сами файлы потоков (`.cforge`, `README.md:167`) в этом проходе не разбирал.

**6. Можно ли использовать отдельно от фреймворка?** Фронтенд связан с Flask-бэкендом через модули `react-server/src/backend/`, поэтому код узлов по отдельности не переносится; переносимы приёмы (вывод).

**7. Интеграция с React + TypeScript + Zustand.** Проект уже построен на этом стеке, HTTP API у него внутренний, для собственной страницы (`README.md:49`). Что стоит перенять для библиотеки когнитивных компонентов (вывод по структуре файлов): (1) общий `BaseNode` с меткой, статусом и рамкой, а содержимое — в компоненте узла; (2) разделение «компонент узла» и «раннер» через реестр по типу узла; (3) одно хранилище Zustand на граф; (4) `TemplateHighlightTextarea` и `SelectVarsNode`: переменная в шаблоне соединяется с выходом другого узла; (5) списочные входы и прогоны по всем комбинациям; (6) инспектор ответов с ручной оценкой (`ResponseRatingToolbar`, `JudgeAgreementView`) — способ собирать обратную связь от человека; (7) `CommentNode` для пояснений в графе.

**8. Требования к модели.** Провайдеры — OpenAI, Anthropic, Google, OpenAI-совместимые шлюзы через `OPENAI_BASE_URL` (`README.md:97-126`), свои провайдеры (`chainforge/examples/custom_provider_*.py`), локальные модели через Ollama (`README.md:33`). Для узлов оценки нужна модель-судья; эмбеддинги нужны узлам RAG.

**9. Пример использования.** Запуск сервера из `README.md` (строка 49, сокращённо):
```shell
chainforge serve --host 0.0.0.0 --allowed-hosts your.server.name
```

**10. Ограничения и недостатки.** Сервер исполняет Python-код пользователя и поэтому принимает запросы только со своей страницы (`README.md:49`); веб-версия урезана (`README.md:33`); тяжёлые Python-зависимости; разбор кода узлов остался за рамками этого прохода.

## hinthornw/promptimizer — promptim: цикл улучшения промпта на LangSmith
**Уровень доверия:** H

**1. Назначение и стек.** Пакет называется `promptim`, версия 0.0.9 (`pyproject.toml`). Это CLI-инструмент: берёт промпт, датасет и вычислители оценки и в цикле улучшает промпт метапромптом (`README.md:5`). Python `>=3.11`; зависимости: `click`, `langchain`, `langchain-anthropic`, `langchain-openai`, `langsmith`, `pandas`, `rich`, `python-dotenv`, `trustcall`. Датасеты, эксперименты и очередь разметки хранятся в LangSmith (`README.md:22-28`). Код лежит в `src/promptim/`; каталога `promptimizer/` в репозитории нет.

**2. Архитектура и структура модулей.** `trainer.py` — `PromptTrainer` (:67) и `PromptOptimizer` (:837). `optimizers/` — `base.py` (`BaseMutator` :23, `BaseOptimizer` :37), `metaprompt.py`, `debate.py`, `feedback_guided.py`, `fewshot.py`. `algorithms/` — `base.py` (`BaseAlgorithm` :24), `minibatch.py`, `mipro.py`, `tpe_sampler.py`, `phaseevo/`. `types.py` — `PromptConfig` (:35), `PromptWrapper` (:77), `TaskLike` (:292), `Task` (:310), `OptimizedPromptOutput` (:351). `tasks/` — готовые задачи; `__main__.py` — команды `create`, `train`, `run`.

**3. Как техника становится компонентом.** Схема двухуровневая. Оптимизатор (подкласс `BaseOptimizer`, метод `improve_prompt`, `optimizers/base.py:39`) предлагает правку промпта по результатам на батче, а алгоритм (подкласс `BaseAlgorithm`) задаёт обход данных — минибатчи, `mipro`, `phaseevo`, TPE. `PromptTrainer.__init__` принимает оба объекта (`trainer.py:70`); `PromptOptimizer` — тонкая обёртка, которая создаёт `MetaPromptOptimizer` с `pm_types.DEFAULT_METAPROMPT` (`trainer.py:847-849`). Ответ модели структурирован: `OptimizedPromptOutput` с полями `analysis`, `hypothesis`, `improved_prompt` (`types.py:351-354`).

Готовые когнитивные техники: уточнение (цикл по минибатчам; новая версия промпта сохраняется, только если выросла оценка на `dev`, `README.md:117-121`); обратная связь от человека (`optimizers/feedback_guided.py`, очередь разметки — `README.md:127-146`); дебаты — `DebaterOptimizer`: выявляет уязвимости промпта (`_identify_vulnerabilities`, `debate.py:245`), предлагает защиты (`_propose_defenses`, `:334`), проводит раунды (`_conduct_debate`, `:372`) и применяет согласованные изменения (`_apply_consensus_changes`, `:179`); few-shot (`optimizers/fewshot.py`). Chain-of-thought, self-consistency и best-of-n не найдены. Упоминаний `dspy` в `src/`, `README.md` и `pyproject.toml` нет. Методов `optimize`, `improve`, `optimize_for` нет — есть `train`, `optimize_prompt`, `apply_metaprompt`, `improve_prompt`.

**4. Публичный API (дословно из кода).**
```python
class PromptTrainer                                         # src/promptim/trainer.py:67
def __init__(self, optimizer: pm_optimizers.BaseOptimizer, algorithm: Optional["BaseAlgorithm"] = None, client: Optional[ls.Client] = None, seed: int = 43, experiment_dir: str = "~",):   # src/promptim/trainer.py:70
async def train(self, task: pm_types.Task, *, initial_population: Union[pm_types.PromptWrapper, list[pm_types.PromptWrapper], None, str, ...   # src/promptim/trainer.py:138
async def optimize_prompt(self, task: pm_types.Task, initial_prompt: Optional[Union[str, dict, pm_types.PromptWrapper]] = None, train_size: Optional[int] = None, batch_size: int = 40, ...   # src/promptim/trainer.py:227
class PromptOptimizer(PromptTrainer)                        # src/promptim/trainer.py:837
def __init__(self, model: BaseChatModel, meta_prompt: Optional[str] = None, seed: int = 42):   # src/promptim/trainer.py:840
async def apply_metaprompt(self, current_prompt: pm_types.PromptWrapper, meta_prompt: str, task: pm_types.Task, results: list[ExperimentResultRow], other_attempts: list | None = None,) -> pm_types.PromptWrapper:   # src/promptim/trainer.py:863
class BaseMutator(ABC)                                      # src/promptim/optimizers/base.py:23
class BaseOptimizer(BaseMutator)                            # src/promptim/optimizers/base.py:37
async def improve_prompt(                                   # src/promptim/optimizers/base.py:39
class DebaterOptimizer(optimizers.BaseOptimizer)            # src/promptim/optimizers/debate.py:32
class BaseAlgorithm(Generic[C], ABC)                        # src/promptim/algorithms/base.py:24
class Task(TaskLike)                                        # src/promptim/types.py:310
class OptimizedPromptOutput(Protocol):                      # src/promptim/types.py:351
```

**5. Композиция.** Задача описывается файлом `config.json` и кодом `task.py` с вычислителями; трейнер соединяет задачу, оптимизатор и алгоритм. Заготовка вычислителя из `README.md` (строки 91 и 66, сокращённо):
```python
predicted: AIMessage = run.outputs["output"]
# Implement your evaluation logic here
score = len(str(predicted.content)) < 180  # Replace with actual score
```

**6. Можно ли использовать отдельно от фреймворка?** Нет: трейнер создаёт клиент LangSmith (`ls.Client()` в `PromptTrainer.__init__`, `trainer.py`), а результаты и разметка читаются из экспериментов LangSmith.

**7. Интеграция с React + TypeScript + Zustand.** TypeScript/JS SDK, HTTP-сервер и OpenAPI не найдены; есть только CLI `promptim` (`pyproject.toml`, раздел `[project.scripts]`). Для React-приложения реалистичен sidecar-процесс либо перенос самой идеи цикла: минибатч → метапромпт → принять правку, если оценка на отложенной выборке выросла.

**8. Требования к модели.** Модель задаётся конфигом через `init_chat_model` (`trainer.py:859`), значение по умолчанию — `pm_types.DEFAULT_OPTIMIZER_MODEL_CONFIG`. Модель должна возвращать структурированный ответ `analysis`, `hypothesis`, `improved_prompt`; для этого используется зависимость `trustcall` (вывод). Нужен доступ к LangSmith.

**9. Пример использования.** Запуск обучения из `README.md` (строка 130):
```shell
promptim train --task ./my-tweet-task/config.json --annotation-queue my_queue
```

**10. Ограничения и недостатки.** Версия 0.0.9; жёсткая привязка к LangSmith; класс `PromptOptimizer` в docstring назван «Legacy wrapper for backward compatibility» (`trainer.py:838`); разбор файлов `algorithms/` и `tasks/` остался поверхностным.

## Сводка по направлению

**Повторяющиеся паттерны инкапсуляции.** Во всех девяти проектах техника превращается в компонент одним из пяти способов. Первый — описание интерфейса отдельно от поведения: `Signature` в DSPy, схема TypeScript или Zod в TypeChat, грамматический узел в Guidance; исполнение подставляется позже адаптером или интерпретатором. Второй — класс-обёртка над вложенным модулем: `BestOfN` и `Refine` в DSPy принимают готовый `Module`, в TextGrad операция — подкласс `Function` с парой `forward`/`backward`, в SAMMO техника — узел дерева `Component`. Третий — конфигурация как данные: YAML-пул промптов и гиперпараметры в PromptWizard, `promptfooconfig.yaml` в Promptfoo, `config.json` в promptim. Четвёртый — реестр по строковому идентификатору: `get_promptopt_class` в PromptWizard, `Plugins`/`Strategies`/`Graders` в Promptfoo, `registerNodeRunner` в ChainForge. Пятый — перехват вызовов: колбэки `BaseCallback` и подмена `forward` в DSPy, назначение `grad_fn` в TextGrad.

**Оптимизация промпта** везде построена как «варианты → оценка метрикой → отбор или правка», различается способ получать варианты: случайные мутации и поиск по лучу (SAMMO), стадии критики (PromptWizard, DSPy), текстовый градиент (TextGrad), метапромпт (promptim).

**Что выглядит готовым к переносу.** TypeChat переносится в React + TypeScript почти целиком: `Result<T>`, интерфейс модели из одного метода, переводчик с заменяемыми функциями и цикл починки. Из Promptfoo — формат «промпты × провайдеры × тесты» и проверка `select-best`. Из ChainForge — приёмы организации библиотеки: общий `BaseNode`, реестр раннеров, одно хранилище Zustand, инспектор с ручной оценкой. Из Python-проектов проще всего портировать идеи, а не код: `BestOfN` и `Refine` из DSPy, цикл «минибатч → метапромпт» из promptim.

**Общее в API.** Оптимизатор всюду принимает три вещи — программу или промпт, данные и метрику: `compile(student, *, trainset, ...)`, `fit(data)`, `train(task)`, `evaluate(testSuite, evalRecord, ...)`. Метрика — функция обратного вызова, но сигнатуры разные: `metric(example, prediction, trace)` в DSPy, `objective` с тремя аргументами в SAMMO, `evaluators: list[Callable[[Run, Example], dict]]` в promptim.

**Несовместимости.** Семь проектов — только Python (DSPy, SAMMO, TextGrad, PromptWizard, Guidance, promptim) или Python с TypeScript-фронтом (ChainForge). Модели данных не согласуются: `Example` и `Prediction` в DSPy, `DataTable` в SAMMO, `Variable` в TextGrad, объекты LangSmith в promptim. DSPy и TextGrad полагаются на глобальное состояние (`Settings`, синглтон обратного движка), SAMMO и promptim — на явную передачу объектов. Официальной TypeScript-версии DSPy в репозитории нет, только сторонние порты.

**Что не удалось найти.** Готовых компонентов self-consistency нет нигде, кроме связки `ChainOfThought(..., n=...)` с `MultiChainComparison` в DSPy; в Guidance не реализованы `n > 1` и `top_p`. Код узлов ChainForge и файлы потоков не читались, CLI PromptWizard не проверялся, серверные и потоковые возможности Promptfoo проверены частично.

---

## Связанные материалы

- [Когнитивные компоненты и методы рассуждения](./research-hub-cognitive-components.md)
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md)

[← Все материалы](./README.md)
