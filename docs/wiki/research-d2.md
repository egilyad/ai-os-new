<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# Направление «Компоненты рассуждений» (Reasoning Components) — разбор исходников (d2)

> Раздел: **Исследования и технологии** · Статус: documented · Теги: исследования, cognitive-components

Источники: `docs/research/sources/d2.md`

# Направление «Компоненты рассуждений» (Reasoning Components) — разбор исходников (d2)

Все четыре репозитория прочитаны по исходникам (только чтение, ничего не запускалось). Пути в тексте указаны относительно `/home/z/my-project/research/repos/<owner>__<repo>/`.

## 0. Расхождение между заданием и реальными снимками

Структура, описанная в задании, **ни для одного** из четырёх репозиториев не совпала с тем, что лежит локально. Ниже разобран реальный код; отсутствующие пути перечислены явно, чтобы можно было проверить, те ли коммиты скачаны.

- `spcl__graph-of-thoughts`: нет файла `graph_of_thoughts/graph_of_thoughts.py` (класс `GraphOfThoughts`, методы `solve`, `clear`), нет каталогов `executor/` (`Executor`, `GraphExecutor`, `BufferExecutor`, `SequentialExecutor`, `ParallelExecutor`), `operators/` (`Generate`, `Score`, `Evaluate`, `Validate`, `Aggregate`, `Prepare`), `thoughts/` (`ValidityState`, `ScoreStates`, `TextThoughts`), `prompts/`. Реально есть `controller/`, `language_models/`, `operations/`, `parser/`, `prompter/`.
- `princeton-nlp__tree-of-thought-llm`: нет `tot/method/` (`best_first_search.py`, `dfs.py`, `bfs.py`, `SearchNode`, `Method`), нет `tot/models/` (`gpt.py`, `baichuan.py`), нет `scripts/tot_text.py`, `tot_math.py`, `tot_tree_search.py`, `tot_game24.py`. Реально есть `src/tot/methods/bfs.py`, `src/tot/models.py`, `src/tot/prompts/`, `src/tot/data/`, `src/tot/tasks/`, корневой `run.py`, оболочки `scripts/**/*.sh` и один ноутбук `scripts/crosswords/search_crosswords-dfs.ipynb`.
- `maitrix-org/llm-reasoners`: базовые классы лежат в `reasoners/base.py`, а не в `reasoners/algorithm/base.py`; нет `reasoners/lm.py` (есть пакет `reasoners/lm/`), нет `reasoners/dataset.py`. В `reasoners/algorithm/` только `beam_search.py`, `dfs.py`, `greedy.py`, `mcts.py`, `random.py`; файлов `rap.py`, `a_star.py`, `bfs.py`, `mcts_quant.py`, `world_model.py`, `torch_env_utils.py`, `greedy_search.py` нет. В `reasoners/benchmark/` есть `gsm8k.py`, `blocksworld.py`, `prontoqa.py`, `aqua.py`, `hotpotqa.py`, `prosqa.py`; файлов StrategyQA, ProofWriter, GameOf24, AIME нет. Методов `generate_next_thoughts` нет ни в одном файле. Дополнительно в снимке есть пакет `reasoners/agent/` (`ReasonerAgent`), о котором задание не упоминает.
- `jina-ai/thinkgpt`: нет `thinkgpt/agents/` (`agents.py`, `diagnosis.py`, `planning.py`, `prediction.py`, `reflection.py`), `thinkgpt/llm/` (`openai.py`, `mock.py`), `thinkgpt/memory/`, `thinkgpt/prompts/`, `thinkgpt/tools/`, `thinkgpt/utils.py` (`FixCoder`), каталога `benchmark/`. Реально это ранняя версия `0.0.4` — плоский пакет из 9 модулей. Методов `deduction`, `induction`, `abduction`, `evaluate`, `react`, `learn`, `improve`, `self_refine`, `plan_and_execute` в снимке нет (проверено поиском по всем `.py` и `.md`). Есть только `memorize`, `remember`, `predict`, `abstract`, `infer`, `refine`, `condition`, `select`, `summarize`, `chunked_summarize`.

---

## spcl/graph-of-thoughts — Graph of Thoughts: граф операций над «мыслями»
**Уровень доверия:** H

**1. Назначение и стек.** Фреймворк решает задачу, строя статический направленный граф операций (Graph of Operations, GoO), который исполняется над «мыслями» и порождает граф рассуждения (Graph Reasoning State). Язык — Python `>=3.8`, пакет `graph_of_thoughts` версии `0.0.3`, лицензия BSD (файл `LICENSE`, трёхпунктовый текст с обязательной цитатой). Зависимости из `pyproject.toml`: `openai>=1.0.0,<2.0.0`, `backoff`, а также тяжёлые `torch`, `transformers`, `accelerate`, `bitsandbytes`, `matplotlib`, `numpy`, `pandas`, `scipy`, `sympy`. Провайдеры: OpenAI Chat Completions (`language_models/chatgpt.py`, класс `ChatGPT`) и локальная Llama-2 через HuggingFace с 4-битной квантизацией (`language_models/llamachat_hf.py`, класс `Llama2HF`, нужны GPU). БД и векторное хранилище не нужны; ключ читается из переменной окружения `OPENAI_API_KEY` либо из `config.json` (`chatgpt.py:57`).

**2. Архитектура и структура модулей.**
- `graph_of_thoughts/operations/operations.py` — базовый класс `Operation` и девять операторов: `Score`, `ValidateAndImprove`, `Generate`, `Improve`, `Aggregate`, `KeepBestN`, `KeepValid`, `GroundTruth`, `Selector`; перечисление `OperationType`.
- `graph_of_thoughts/operations/graph_of_operations.py` — `GraphOfOperations`: список операций, корни `roots` и листья `leaves`.
- `graph_of_thoughts/operations/thought.py` — `Thought`: состояние `state: Dict`, счётчики и флаги `scored`, `validated`, `compared_to_ground_truth`.
- `graph_of_thoughts/controller/controller.py` — `Controller`: обходит граф и вызывает `operation.execute(...)`, сериализует результат в JSON.
- `graph_of_thoughts/prompter/prompter.py` и `graph_of_thoughts/parser/parser.py` — абстрактные `Prompter` и `Parser` с пятью методами на каждый (по типу операции).
- `graph_of_thoughts/language_models/` — `AbstractLanguageModel`, адаптеры `ChatGPT`, `Llama2HF`, `config_template.json`.
- `examples/{sorting,doc_merge,keyword_counting,set_intersection}/` — по каждому примеру классы `*Prompter`, `*Parser` и функции-строители графа `io()`, `cot()`, `tot()`, `tot2()`, `got()`; промпты лежат строковыми атрибутами класса промптера и продублированы в `example_prompts_*.md`.

Отдельного каталога для шаблонов промптов нет: шаблоны — это атрибуты классов в примерах, заполняются через `str.format` (например `examples/sorting/sorting_032.py:32-45`, `:178-183`).

**3. Как техника становится компонентом.** Механизм — подкласс базового класса плюс внедряемые колбэки. Каждый оператор наследует `Operation` и реализует абстрактные `_execute(lm, prompter, parser, **kwargs)` и `get_thoughts()`. Публичный `Operation.execute()` (`operations.py:101-122`) проверяет, что все предшественники исполнены (`can_be_executed`, `:57-64`), вызывает `_execute` и ставит `executed = True`. Точки подмены поведения:
- новый оператор = подкласс `Operation` (регистра и декораторов нет, все операторы перечислены явно в `operations/__init__.py`);
- вызов модели заменяется Python-функцией через аргументы конструктора: `Score(scoring_function=...)`, `ValidateAndImprove(validate_function=...)`, `GroundTruth(ground_truth_evaluator=...)`, `Selector(selector=...)`; если функция не задана, оператор сам вызывает модель через `prompter` и разбирает ответ через `parser` (`operations.py:222-235`, `:339-355`);
- знание о задаче выносится в подклассы `Prompter` и `Parser`, которые передаются в `Controller` и прокидываются в каждый оператор при `execute`;
- состояние мысли — обычный `dict`; методы промптера принимают `**kwargs`, поэтому ключи состояния становятся именованными аргументами шаблона (`Generate._execute`, `operations.py:450`).

Таким образом CoT, ToT и GoT в этом фреймворке — не разные классы, а разные графы из одних операторов: `cot()` и `io()` в `examples/sorting/sorting_032.py:464-493` строят одинаковый граф `Generate(1,1) -> Score(1, False, utils.num_errors) -> GroundTruth(utils.test_sorting)` и различаются только значением `method` в начальном состоянии, которое выбирает шаблон внутри `generate_prompt` (`:209-212`); `tot()` — это `Generate(1, 20) -> Score -> KeepBestN(1, False)`, повторённые дважды (`:496-522`).

Про неопубликованные операторы: **в README нет ни слова о том, какие операторы не опубликованы**. В `README.md` и в `graph_of_thoughts/*/README.md` упоминаются только перечисленные выше девять операторов (`graph_of_thoughts/operations/README.md:37-70`); поиск слов «publish», «not available», «TODO» по README ничего не дал.

**4. Публичный API (дословно из кода).**

```python
class Operation(ABC):                                     # graph_of_thoughts/operations/operations.py:38
    def execute(
        self, lm: AbstractLanguageModel, prompter: Prompter, parser: Parser, **kwargs
    ) -> None:                                            # graph_of_thoughts/operations/operations.py:101-103
    @abstractmethod
    def _execute(
        self, lm: AbstractLanguageModel, prompter: Prompter, parser: Parser, **kwargs
    ) -> None:                                            # graph_of_thoughts/operations/operations.py:124-127
    @abstractmethod
    def get_thoughts(self) -> List[Thought]:              # graph_of_thoughts/operations/operations.py:142-143

class Score(Operation):                                   # graph_of_thoughts/operations/operations.py:154
    def __init__(
        self,
        num_samples: int = 1,
        combined_scoring: bool = False,
        scoring_function: Callable[
            [Union[List[Dict], Dict]], Union[List[float], float]
        ] = None,
    ) -> None:                                            # graph_of_thoughts/operations/operations.py:161-168

class Generate(Operation):                                # graph_of_thoughts/operations/operations.py:391
    def __init__(
        self, num_branches_prompt: int = 1, num_branches_response: int = 1
    ) -> None:                                            # graph_of_thoughts/operations/operations.py:398-400

class ValidateAndImprove(Operation):                      # graph_of_thoughts/operations/operations.py:269
    def __init__(
        self,
        num_samples: int = 1,
        improve: bool = True,
        num_tries: int = 3,
        validate_function: Callable[[Dict], bool] = None,
    ) -> None:                                            # graph_of_thoughts/operations/operations.py:276-282

class Aggregate(Operation):                               # graph_of_thoughts/operations/operations.py:536
    def __init__(self, num_responses: int = 1) -> None:   # graph_of_thoughts/operations/operations.py:543

class KeepBestN(Operation):                               # graph_of_thoughts/operations/operations.py:612
    def __init__(self, n: int, higher_is_better: bool = True) -> None:  # graph_of_thoughts/operations/operations.py:619

class Selector(Operation):                                # graph_of_thoughts/operations/operations.py:840
    def __init__(self, selector: CallableList[Thought, List[Thought]]) -> None:  # graph_of_thoughts/operations/operations.py:848

class GraphOfOperations:                                  # graph_of_thoughts/operations/graph_of_operations.py:15
    def append_operation(self, operation: Operation) -> None:   # graph_of_thoughts/operations/graph_of_operations.py:30
    def add_operation(self, operation: Operation) -> None:      # graph_of_thoughts/operations/graph_of_operations.py:47

class Thought:                                            # graph_of_thoughts/operations/thought.py:15
    def __init__(self, state: Optional[Dict] = None) -> None:   # graph_of_thoughts/operations/thought.py:22
    @staticmethod
    def from_thought(thought: Thought) -> Thought:             # graph_of_thoughts/operations/thought.py:39-40

class Controller:                                         # graph_of_thoughts/controller/controller.py:18
    def __init__(
        self,
        lm: AbstractLanguageModel,
        graph: GraphOfOperations,
        prompter: Prompter,
        parser: Parser,
        problem_parameters: dict,
    ) -> None:                                            # graph_of_thoughts/controller/controller.py:25-32
    def run(self) -> None:                                # graph_of_thoughts/controller/controller.py:56
    def get_final_thoughts(self) -> List[List[Thought]]:  # graph_of_thoughts/controller/controller.py:90
    def output_graph(self, path: str) -> None:            # graph_of_thoughts/controller/controller.py:101

class Prompter(ABC):                                      # graph_of_thoughts/prompter/prompter.py:14
    @abstractmethod
    def generate_prompt(self, num_branches: int, **kwargs) -> str:   # graph_of_thoughts/prompter/prompter.py:46-47
    @abstractmethod
    def score_prompt(self, state_dicts: List[Dict], **kwargs) -> str:  # graph_of_thoughts/prompter/prompter.py:74-75

class Parser(ABC):                                        # graph_of_thoughts/parser/parser.py:14
    @abstractmethod
    def parse_generate_answer(self, state: Dict, texts: List[str]) -> List[Dict]:  # graph_of_thoughts/parser/parser.py:50-51
    @abstractmethod
    def parse_score_answer(self, states: List[Dict], texts: List[str]) -> List[float]:  # graph_of_thoughts/parser/parser.py:78-79

class AbstractLanguageModel(ABC):                         # graph_of_thoughts/language_models/abstract_language_model.py:16
    @abstractmethod
    def query(self, query: str, num_responses: int = 1) -> Any:   # graph_of_thoughts/language_models/abstract_language_model.py:68-69
    @abstractmethod
    def get_response_texts(self, query_responses: Union[List[Any], Any]) -> List[str]:  # graph_of_thoughts/language_models/abstract_language_model.py:82-83

class ChatGPT(AbstractLanguageModel):                     # graph_of_thoughts/language_models/chatgpt.py:20
    def __init__(
        self, config_path: str = "", model_name: str = "chatgpt", cache: bool = False
    ) -> None:                                            # graph_of_thoughts/language_models/chatgpt.py:27-29
```

**5. Композиция.** Операции связываются в граф методами `append_operation` (операция становится преемником всех текущих листьев) и `add_operation` вместе с `Operation.add_predecessor` / `add_successor`; так получаются параллельные ветви и слияния. Реальный пример — сортировка слиянием, `examples/sorting/sorting_032.py:561-585`:

```python
    operations_graph = operations.GraphOfOperations()

    plans = operations.Generate(1, 1)
    operations_graph.append_operation(plans)  # generate the sublists
    for i in range(1, 3):
        list_id = f"List {i}"
        sub_list = operations.Selector(
            lambda thoughts, list_id=list_id: [
                thought for thought in thoughts if thought.state["part"] == list_id
            ]
        )
        sub_list.add_predecessor(plans)
        operations_graph.add_operation(sub_list)
        sort_sub_list = operations.Generate(1, 5)
        sort_sub_list.add_predecessor(sub_list)
        operations_graph.add_operation(sort_sub_list)
        ...
    final_aggregate = operations.Aggregate(10)
    operations_graph.append_operation(final_aggregate)
```

`Selector` делит мысли одного `Generate` на две ветви, каждая ветвь сортируется и оценивается отдельно, а `Aggregate` принимает обе ветви как предшественников и сливает (в `examples/doc_merge/doc_merge.py:608-610` слияние с двумя предшественниками записано явно через `aggregate.add_predecessor`).

**6. Можно ли использовать отдельно от фреймворка?** Ядро (операции, граф, `Thought`, `Prompter`, `Parser`, `AbstractLanguageModel`, `Controller`) написано на стандартной библиотеке. Чтобы вынести, нужно шесть файлов: `operations/operations.py`, `operations/thought.py`, `operations/graph_of_operations.py`, `parser/parser.py`, `prompter/prompter.py`, `language_models/abstract_language_model.py`. Один нюанс: `operations.py:17` импортирует `AbstractLanguageModel` из пакета `graph_of_thoughts.language_models`, чей `__init__.py` тут же импортирует `chatgpt.py` и `llamachat_hf.py`, поэтому без правки этой строки понадобятся `openai`, `backoff` и `torch`. Адаптер `ChatGPT` тянет за собой `openai>=1.0`; адаптер `Llama2HF` — `torch`, `transformers`, `bitsandbytes` и GPU.

**7. Интеграция с React + TypeScript + Zustand.** TypeScript/JS-кода, `package.json`, HTTP-сервера, OpenAPI-схем и потоковой передачи в репозитории нет (проверено поиском). Реалистичный путь — прямой порт ядра на TypeScript: девять операторов, `GraphOfOperations` и обходчик из `Controller.run` (`controller.py:56-88`, очередь готовых к исполнению операций) не содержат ничего, кроме работы со словарями и списками. Сохраняется модель «граф как данные» (её удобно хранить в Zustand и рендерить), теряется готовый учёт токенов и стоимости, который лежит в адаптерах модели.

**8. Требования к модели.** Нужен только текстовый ответ на промпт и параметр «число ответов» (`num_responses` передаётся как `n` в `chatgpt.py:117-124`). Logprobs, function calling, строгий JSON и эмбеддинги не используются; несколько моделей одновременно не предусмотрено — один `AbstractLanguageModel` на контроллер. Разбор ответа — регулярные выражения и срезы строк в парсере примера; для шага разбиения в `got()` ответ ожидается в виде JSON-объекта, который вырезается из текста и подаётся в `json.loads` (`examples/sorting/sorting_032.py:365-367`), то есть JSON-режим модели не требуется, но желателен (вывод).

**9. Пример использования.** `README.md:48-72`:

```python
gop = operations.GraphOfOperations()
gop.append_operation(operations.Generate())
gop.append_operation(operations.Score(scoring_function=utils.num_errors))
gop.append_operation(operations.GroundTruth(utils.test_sorting))

lm = language_models.ChatGPT("config.json", model_name="chatgpt")

ctrl = controller.Controller(
  lm,
  gop,
  SortingPrompter(),
  SortingParser(),
  {
    "original": to_be_sorted,
    "current": "",
    "method": "cot"
  }
)

ctrl.run()
ctrl.output_graph("output_cot.json")
```

**10. Ограничения и недостатки.** Тестов в репозитории нет. Абстрактные методы `improve_prompt`, `validation_prompt`, `score_prompt` и соответствующие `parse_*` в примере сортировки реализованы телом `pass`, то есть возвращают `None` (`examples/sorting/sorting_032.py:241-272`, `:424-461`). Промпты жёстко зашиты в классы примеров, параметры запуска (имя файла с данными, бюджет, выборка) тоже (`examples/sorting/README.md:23-29`). Исполнение строго последовательное, параллелизма и остановки по бюджету внутри фреймворка нет. `GroundTruth` требует функцию проверки с известным ответом, для открытых задач не годится. Версия `0.0.3`, исследовательский код.

---

## princeton-nlp/tree-of-thought-llm — Tree of Thoughts: пошаговый поиск BFS над текстовыми состояниями
**Уровень доверия:** H

**1. Назначение и стек.** Официальная реализация статьи «Tree of Thoughts»: на каждом шаге генерируются варианты продолжения, они оцениваются, и лучшие `b` сохраняются. Пакет `tree-of-thoughts-llm` версии `0.1.0`, лицензия MIT, Python `>=3.7`. Зависимости (`requirements.txt`): `openai==0.27.7`, `numpy`, `sympy`, `pandas`, `backoff`, `tqdm` и транзитивные. Провайдер один — OpenAI, причём под старый API `openai.ChatCompletion.create` (`src/tot/models.py:18-20`); базовый URL можно переопределить через `OPENAI_API_BASE`. Инфраструктура не нужна, кроме ключа `OPENAI_API_KEY`.

**2. Архитектура и структура модулей.**
- `src/tot/methods/bfs.py` (95 строк) — весь алгоритм: `get_samples`, `get_proposals`, `get_values`, `get_votes`, `solve`, `naive_solve`.
- `src/tot/models.py` (47 строк) — функции `gpt(...)` и `chatgpt(...)` с повторами через `backoff` и подсчётом токенов и стоимости.
- `src/tot/tasks/base.py` — класс `Task` с методами `__len__`, `get_input`, `test_output`.
- `src/tot/tasks/game24.py`, `text.py`, `crosswords.py` — классы `Game24Task`, `TextTask`, `MiniCrosswordsTask` (+ среда `MiniCrosswordsEnv`); `src/tot/tasks/__init__.py` — фабрика `get_task(name)`.
- `src/tot/prompts/game24.py`, `text.py`, `crosswords.py` — промпты как строки верхнего уровня модуля.
- `src/tot/data/` — `24/24.csv`, `crosswords/mini0505.json`, `text/data_100_random_text.txt`.
- `run.py` — разбор аргументов, цикл по задачам, запись логов в `logs/<task>/<params>.json`; `scripts/{game24,text,crosswords}/*.sh` — готовые наборы аргументов; `scripts/crosswords/search_crosswords-dfs.ipynb` — DFS для кроссвордов (функции `prompt_wrap`, `propose_score`, `get_candidates_to_scores`, `dfs`).

**3. Как техника становится компонентом.** Механизм — неформальный протокол задачи плюс функции с ветвлением по строковым флагам. Базовый `Task` объявляет только три метода, а решателю `solve` нужны дополнительные, не объявленные в базе: `steps`, `stops`, `standard_prompt_wrap`, `cot_prompt_wrap`, а также либо `propose_prompt_wrap` + `value_prompt_wrap` + `value_outputs_unwrap`, либо `vote_prompt_wrap` + `vote_outputs_unwrap`. Подмена поведения идёт тремя способами:
- **новая задача** — класс-наследник `Task` со статическими методами `*_prompt_wrap` / `*_outputs_unwrap` и строкой в фабрике `get_task` (`src/tot/tasks/__init__.py:1-12`, ветка `if/elif`);
- **шаг предложения** выбирается флагом `args.method_generate`: `'sample'` вызывает `get_samples` (независимые продолжения текста, используется для творческого письма), `'propose'` вызывает `get_proposals` (один промпт просит перечислить следующие шаги, ответ режется по `\n`, используется в игре 24) — `methods/bfs.py:58-61`;
- **шаг оценки** выбирается флагом `args.method_evaluate`: `'value'` вызывает `get_values` (каждый кандидат оценивается отдельно, по `n_evaluate_sample` запросов, с кэшем по тексту промпта), `'vote'` вызывает `get_votes` (все кандидаты в одном промпте, модель выбирает лучший) — `methods/bfs.py:65-68`; затем отбор `'sample'` (пропорционально значениям) или `'greedy'` (топ по значению) — `methods/bfs.py:71-75`.

Параметризация промптов: шаблоны — строки с полями `{input}`, `{answer}`; методы `*_prompt_wrap(x, y)` подставляют вход задачи `x` и дописывают текущее частичное решение `y` (например `Game24Task.propose_prompt_wrap`, `tasks/game24.py:65-73`, берёт числа из последней строки `y` через `get_current_numbers`). Числа лежат в трёх местах: `n_generate_sample`, `n_evaluate_sample`, `n_select_sample` — аргументы командной строки со значениями по умолчанию `1`, `1`, `1` (`run.py:58-60`); число шагов и стоп-последовательности — атрибуты задачи (`self.steps = 4`, `self.stops = ['\n'] * 4`, `tasks/game24.py:35-36`; `self.steps = 2` для текста, `tasks/text.py:23-24`); веса словесных оценок — словарь `value_map = {'impossible': 0.001, 'likely': 1, 'sure': 20}` с пометкой `# TODO: ad hoc` (`tasks/game24.py:90`). Для игры 24 в `scripts/game24/bfs.sh` заданы `n_evaluate_sample 3`, `n_select_sample 5`.

**4. Публичный API (дословно из кода).**

```python
def get_value(task, x, y, n_evaluate_sample, cache_value=True):   # src/tot/methods/bfs.py:6
def get_values(task, x, ys, n_evaluate_sample, cache_value=True): # src/tot/methods/bfs.py:16
def get_votes(task, x, ys, n_evaluate_sample):                    # src/tot/methods/bfs.py:28
def get_proposals(task, x, y):                                    # src/tot/methods/bfs.py:34
def get_samples(task, x, y, n_generate_sample, prompt_sample, stop):  # src/tot/methods/bfs.py:39
def solve(args, task, idx, to_print=True):                        # src/tot/methods/bfs.py:49
def naive_solve(args, task, idx, to_print=True):                  # src/tot/methods/bfs.py:90

def gpt(prompt, model="gpt-4", temperature=0.7, max_tokens=1000, n=1, stop=None) -> list:  # src/tot/models.py:22

class Task:                                                       # src/tot/tasks/base.py:4
    def __len__(self) -> int:                                     # src/tot/tasks/base.py:8
    def get_input(self, idx: int) -> str:                         # src/tot/tasks/base.py:11
    def test_output(self, idx: int, output: str):                 # src/tot/tasks/base.py:14

class Game24Task(Task):                                           # src/tot/tasks/game24.py:14
    def __init__(self, file='24.csv'):                            # src/tot/tasks/game24.py:27
    @staticmethod
    def propose_prompt_wrap(x: str, y: str='') -> str:            # src/tot/tasks/game24.py:65-66
    @staticmethod
    def value_prompt_wrap(x: str, y: str) -> str:                 # src/tot/tasks/game24.py:75-76
    @staticmethod
    def value_outputs_unwrap(x: str, y: str, value_outputs: list) -> float:  # src/tot/tasks/game24.py:85-86

def get_task(name):                                               # src/tot/tasks/__init__.py:1
def run(args):                                                    # run.py:9
def parse_args():                                                 # run.py:43
```

**5. Композиция.** Компоненты собираются не в коде, а аргументами командной строки; `run.py` связывает задачу, решатель и модель. Пример — `scripts/game24/bfs.sh:1-10`:

```bash
python run.py \
    --task game24 \
    --task_start_index 900 \
    --task_end_index 1000 \
    --method_generate propose \
    --method_evaluate value \
    --method_select greedy \
    --n_evaluate_sample 3 \
    --n_select_sample 5 \
    ${@}
```

Внутри `solve` шаги жёстко связаны в цикл `for step in range(task.steps)`: генерация, оценка, отбор (`methods/bfs.py:56-84`).

**6. Можно ли использовать отдельно от фреймворка?** Да, объём минимален: `src/tot/methods/bfs.py` и `src/tot/models.py` (142 строки суммарно) плюс один файл задачи и один файл промптов. Зависимости — `numpy`, `openai` (старой версии `0.27.7`), `backoff`; `sympy` и `pandas` нужны только классу `Game24Task` для проверки ответа. Всё остальное (`run.py`, логи, `scripts/`) — обвязка экспериментов.

**7. Интеграция с React + TypeScript + Zustand.** TypeScript/JS-кода, сервера, схем и потоковой передачи нет. Порт на TypeScript реалистичен и мал: цикл `solve` занимает около 40 строк (`methods/bfs.py:49-88`) и сводится к трём вызовам модели и сортировке. При порте исчезает неудобная деталь оригинала — модель здесь глобальная функция модуля, которую `solve` перевязывает на лету (`global gpt; gpt = partial(gpt, model=args.backend, temperature=args.temperature)`, `methods/bfs.py:50-51`); в TypeScript её естественно заменить интерфейсом `LLMClient`, передаваемым в конструктор. Состояние — строка `y`, поэтому дерево кандидатов и их оценки из `infos` (`methods/bfs.py:83`) можно класть в Zustand без преобразований.

**8. Требования к модели.** Нужны сэмплирование с `n > 1` (в `chatgpt` запросы режутся по 20 вариантов, `models.py:29-32`), параметр `temperature` и стоп-последовательности (`stop`). Logprobs, function calling и JSON не используются: оценка — это последнее слово ответа (`sure` / `likely` / `impossible`), голос — цифра в последней строке, найденная регулярным выражением (`tasks/text.py:72`). Несколько моделей одновременно не используются; в `parse_args` допустимые имена жёстко перечислены — `gpt-4`, `gpt-3.5-turbo`, `gpt-4o` (`run.py:45`).

**9. Пример использования.** `README.md:47-55`:

```python
import argparse
from tot.methods.bfs import solve
from tot.tasks.game24 import Game24Task

args = argparse.Namespace(backend='gpt-4', temperature=0.7, task='game24', naive_run=False, prompt_sample=None, method_generate='propose', method_evaluate='value', method_select='greedy', n_generate_sample=1, n_evaluate_sample=3, n_select_sample=5)

task = Game24Task()
ys, infos = solve(args, task, 900)
print(ys[0])
```

**10. Ограничения и недостатки.** Тестов нет. Базовый `Task` не объявляет методы, которые реально вызывает решатель, — контракт держится на соглашении. Модель — глобальная изменяемая переменная модуля `methods/bfs.py`; параллельный запуск двух задач с разными моделями в одном процессе невозможен (вывод). Версия `openai==0.27.7` закреплена, код использует устаревший интерфейс `openai.error.OpenAIError` и `choice.message.content`. Веса оценок и карта цен (`gpt_usage`, `models.py:39-47`) зашиты в код с пометками `TODO: ad hoc`. У `MiniCrosswordsTask` есть собственные методы `propose_outputs_unwrap` и `evaluate` (`tasks/crosswords.py:220`, `:241`), которые используются только в ноутбуке, а не в `solve`, — то есть DFS вынесен из библиотеки в блокнот. Публикация на PyPI есть (README ссылается на `pip install tree-of-thoughts-llm`), но это исследовательский код.

---

## maitrix-org/llm-reasoners — LLM Reasoners: мир, конфигурация наград и сменяемые алгоритмы поиска
**Уровень доверия:** H

**1. Назначение и стек.** Библиотека представляет алгоритм рассуждения как тройку «мировая модель + конфигурация поиска + алгоритм поиска» и включает набор готовых алгоритмов, адаптеров моделей, оценщиков бенчмарков и визуализатор. Пакет `llm-reasoners` версии `1.0.2`, лицензия Apache 2.0, Python `>=3.10`. Зависимости (`setup.py`): `torch`, `transformers`, `datasets`, `huggingface_hub`, `peft`, `optimum`, `bitsandbytes`, `fairscale`, `sentencepiece`, `openai`, `anthropic`, `google-generativeai`, `tarski`, `numpy`, `scipy`, `fire`, `tqdm`. Адаптеры в `reasoners/lm/`: `HFModel`, `LlamaModel`, `Llama2Model`, `Llama3Model`, `LlamaCppModel`, `ExLlamaModel` (локальные, нужен GPU), `OpenAIModel` (OpenAI или SGLang-сервер), `SGLangModel`, `BardCompletionModel` (Gemini), `ClaudeModel`; файл `deepseek_model.py` в пакет не импортируется. Внешних БД нет; визуализатор отправляет логи на удалённый сервис AWS (`reasoners/visualization/visualizer_client.py:11-12`).

**2. Архитектура и структура модулей.**
- `reasoners/base.py` — все базовые абстракции: `LanguageModel`, `Dynamics`, `WorldModel`, `DefaultWorldModel`, `Environment`, `SearchConfig`, `AlgorithmOutput`, `SearchAlgorithm`, `Reasoner`, `Evaluator`, `Tool`, типы `State`, `Action`, `Example`, `Trace`.
- `reasoners/algorithm/` — `beam_search.py` (`BeamSearch`, `BeamSearchNode`, `BeamSearchResult`), `dfs.py` (`DFS`, `DFSNode`, `DFSResult`, `CW_DFS`), `mcts.py` (`MCTS`, `MCTSNode`, `MCTSResult`, `MCTSAggregation`), `greedy.py` (`GreedySearch`, `GreedySearchNode`, `GreedySearchResult`), `random.py` (`RandomShooting`). Других алгоритмов в снимке нет.
- `reasoners/lm/` — десять адаптеров моделей (перечислены выше).
- `reasoners/benchmark/` — `GSM8KEvaluator`, `BWEvaluator`, `ProntoQAEvaluatorFinal`, `AQuAEvaluator`, `Hotpotqaevaluator`, `ProsQAEvaluator`.
- `reasoners/visualization/` — `TreeLog` и `TreeLogEncoder` (дерево в JSON), `TreeSnapshot`, `VisualizerClient`, функция `visualize`, консольная команда `reasoners-visualizer`.
- `reasoners/tools/` — `Tool`-обёртки `wikisearch`, `wikilookup`, `wikifinish`.
- `reasoners/agent/` — отдельный пакет `ReasonerAgent` (веб-агент с модулями `actor`, `critic`, `planner`, `encoder`, `policy`, `world_model`); к конвейеру рассуждений отношения не имеет и здесь не разбирается.
- `examples/<метод>/<датасет>/` — `CoT`, `Least-to-most`, `ToT`, `RAP`, `Self-Eval`, `Grace`, `StructChem`, `DRPO`, `Eurus`, `PromptAgent`, `COLD-Attack`, `Inference-Scaling-SGL`, `LongCoT_Search`, `ReAct`, `SGL`, `browsergym`, `ReasonerAgent-Web`. В каждом примере пара файлов `world_model.py` + `search_config.py` и скрипт `inference.py`.

**3. Как техника становится компонентом.** Механизм — два подкласса с абстрактными методами и один объект-алгоритм, которые связывает `Reasoner`. Техника (ToT, RAP, Least-to-Most, Self-Eval) не является классом; она выражается тем, **как** реализованы методы конфигурации и мировой модели, а цикл поиска берётся готовый:
- `WorldModel` требует `init_state() -> State`, `step(state, action) -> State | (State, dict)`, `is_terminal(state) -> bool` (`reasoners/base.py:95-109`);
- `SearchConfig` требует `get_actions(state) -> list[Action]` и `reward(state, action, **kwargs) -> tuple[float, dict]`, опционально `fast_reward(state, action) -> tuple[float, dict]` (`reasoners/base.py:148-155`);
- алгоритм (`BeamSearch`, `DFS`, `MCTS`, `GreedySearch`, `RandomShooting`) — готовый подкласс `SearchAlgorithm` с `__call__(world_model, search_config, **kwargs) -> AlgorithmOutput`.

Поведение подменяется тремя способами. Во-первых, наследованием: новый метод = новая пара `SearchConfig`/`WorldModel`, а алгоритм импортируется (в `examples/ToT/game24/inference.py:53-57` и `examples/Least-to-most/gsm8k/inference.py:42-51` пары разные, а сборка одинаковая). Во-вторых, параметрами конструктора алгоритма: `BeamSearch(beam_size=..., max_depth=..., sampling_strategy=..., reward_aggregator=...)`, `MCTS(n_iters=..., depth_limit=..., w_exp=..., simulate_strategy=..., output_strategy=..., aggregator=...)`. В-третьих, внедрением задачи: `Reasoner.__call__(example, prompt)` перед выходом на алгоритм вызывает `update_example(example, prompt=prompt)` у модели мира и конфигурации (`reasoners/base.py:185-191`), после чего они пользуются `self.example` и `self.prompt`.

Дополнительное соглашение — сквозная передача кэша: словарь `aux`, возвращённый `step`, и `fast_reward_details`, возвращённый `fast_reward`, алгоритм подмешивает в именованные аргументы `reward` (`MCTS._expand`, `reasoners/algorithm/mcts.py:228-229`), поэтому сигнатура `reward` у каждой задачи своя (например `reward(self, state, action, r_useful=None, confidence=None)` в `examples/Least-to-most/gsm8k/search_config.py:112-114`).

**4. Публичный API (дословно из кода).**

```python
class GenerateOutput(NamedTuple):                          # reasoners/base.py:27
    text: list[str]
    log_prob: Optional[list[np.ndarray]] = None

class LanguageModel(ABC):                                  # reasoners/base.py:32
    @abstractmethod
    def generate(self,
                 inputs: list[str],
                 max_length: Optional[int] = None,
                 max_new_tokens: Optional[int] = None,
                 do_sample: bool = False,
                 temperature: float = 1.0,
                 top_k: int = 50,
                 top_p: float = 1.0,
                 num_return_sequences: int = 1,
                 eos_token_id: Union[None, str, int, list[str, int]] = None,
                 hide_input: bool = True,
                 output_log_probs: bool = False,
                 stopping_criteria: Optional[StoppingCriteriaList] = None,
                 **kwargs) -> GenerateOutput:             # reasoners/base.py:33-47
    @abstractmethod
    def get_loglikelihood(self,
                          prefix: str,
                          contents: list[str],
                          **kwargs) -> np.ndarray:       # reasoners/base.py:81-85

class Dynamics(ABC, Generic[State, Action]):               # reasoners/base.py:93
    @abstractmethod
    def step(self, state: State, action: Action) -> Union[State, Tuple[State, dict]]:  # reasoners/base.py:98-99

class WorldModel(Dynamics, Generic[State, Action, Example]):   # reasoners/base.py:111
    def update_example(self, example: Example, prompt = None) -> None:  # reasoners/base.py:116

class SearchConfig(ABC, Generic[State, Action, Example]): # reasoners/base.py:143
    @abstractmethod
    def get_actions(self, state: State) -> list[Action]: ...    # reasoners/base.py:148-149
    def fast_reward(self, state: State, action: Action) -> tuple[float, dict]:  # reasoners/base.py:151
    @abstractmethod
    def reward(self, state, action, **kwargs) -> tuple[float, dict]: ...        # reasoners/base.py:154-155

class SearchAlgorithm(ABC):                                # reasoners/base.py:169
    @abstractmethod
    def __call__(self, world_model: WorldModel, search_config: SearchConfig, **kwargs) -> AlgorithmOutput: ...  # reasoners/base.py:172-173

class Reasoner(ABC, Generic[State, Action, Example]):      # reasoners/base.py:176
    def __init__(self,
                 world_model: Dynamics[State, Action],
                 search_config: SearchConfig[State, Action, Example],
                 search_algo: SearchAlgorithm) -> None:    # reasoners/base.py:177-180
    def __call__(self, example: Optional[Example] = None, prompt = None, **kwargs) -> AlgorithmOutput[State]:  # reasoners/base.py:185

class Evaluator():                                         # reasoners/base.py:193
    def evaluate(self,
                 reasoner,
                 shuffle_prompt=True,
                 num_shot=4,
                 resume=0,
                 log_dir=None):                            # reasoners/base.py:205-210
    def evaluate_sc(self,
                 reasoner,
                 shuffle_prompt=True,
                 num_shot=4,
                 resume=0,
                 n_sc = 10,
                 log_dir=None):                            # reasoners/base.py:264-270

class MCTSNode(Generic[State, Action, Example]):           # reasoners/algorithm/mcts.py:19
class MCTSResult(NamedTuple):                              # reasoners/algorithm/mcts.py:65
class MCTSAggregation(Generic[State, Action, Example], ABC):   # reasoners/algorithm/mcts.py:76
    def __init__(self, retrieve_answer: Callable[[State], Hashable],
                 weight_policy: str = 'edge'):             # reasoners/algorithm/mcts.py:77-78

class MCTS(SearchAlgorithm, Generic[State, Action, Example]):   # reasoners/algorithm/mcts.py:120
    def __init__(self,
                 output_trace_in_each_iter: bool = False,
                 w_exp: float = 1.,
                 depth_limit: int = 5,
                 n_iters: int = 10,
                 cum_reward: Callablelist[float, float] = sum,
                 calc_q: Callablelist[float, float] = np.mean,
                 simulate_strategy: str | Callablelist[float, int] = 'max',
                 output_strategy: str = 'max_reward',
                 uct_with_fast_reward: bool = True,
                 aggregator: Optional[MCTSAggregation] = None,
                 disable_tqdm: bool = True,
                 node_visualizer: Callable[[MCTSNode], dict] = lambda x: x.__dict__):  # reasoners/algorithm/mcts.py:121-133
    def __call__(self,
                 world_model: WorldModel[State, Action, Example],
                 search_config: SearchConfig[State, Action, Example],
                 log_file: Optional[str] = None,
                 **kwargs) -> MCTSResult:                  # reasoners/algorithm/mcts.py:305-309

class BeamSearch(SearchAlgorithm, Generic[State, Action]):   # reasoners/algorithm/beam_search.py:55
    def __init__(self, beam_size: int, max_depth: int, sampling_strategy: str = 'argmax',
                 replace: Optional[bool] = None, temperature: Optional[float] = None,
                 temperature_decay: Optional[float] = None, reject_sample: Optional[bool] = None,
                 reject_min_reward: Optional[float] = None, unbiased: Optional[bool] = None,
                 reward_aggregator: Union[CallableList[Any, float], str] = 'last', action_dedup: bool = False,
                 early_terminate: bool = True, return_beam: bool = False, **kwargs) -> None:  # reasoners/algorithm/beam_search.py:56-61

class DFS(SearchAlgorithm, Generic[State, Action]):       # reasoners/algorithm/dfs.py:56
    def __init__(self, 
                 total_states: int = 100, 
                 max_per_state: int = 3, 
                 depth: int = 10,
                 prior: bool = True,
                 max_terminal_nodes: int = 10,
                 return_if_single_first_action: bool = False,
                 use_mp: bool = False):                   # reasoners/algorithm/dfs.py:62-69

class GreedySearch(SearchAlgorithm, Generic[State, Action]):   # reasoners/algorithm/greedy.py:53

class OpenAIModel(LanguageModel):                          # reasoners/lm/openai_model.py:14
    def __init__(
        self,
        model: str,
        max_tokens: int = 2048,
        temperature=0.0,
        additional_prompt=None,
        backend: Literal["openai", "sglang"] = "openai",
        is_instruct_model: bool = False,
    ):                                                    # reasoners/lm/openai_model.py:15-23

class GSM8KEvaluator(Evaluator):                           # reasoners/benchmark/gsm8k.py:12

def visualize(
    result: Union[TreeLog, MCTSResult, BeamSearchResult, DFSResult], **kwargs
):                                                        # reasoners/visualization/visualizer_client.py:91-93
```

**5. Композиция.** Компоненты соединяются конструктором `Reasoner`, а задача и промпт приходят позже, при вызове. Реальный пример — `examples/Least-to-most/gsm8k/inference.py:42-51`:

```python
    world_model = GSM8kWorldModel(base_model=base_model, prompt={},
                                  n_confidence=n_confidence, batch_size=batch_size, temperature=temperature,
                                  early_stop_base=early_stop_base, early_stop_threshold=early_stop_threshold)
    config = GSM8kConfig(base_model=base_model, prompt={},
                         n_actions=n_action, batch_size=batch_size, temperature=temperature,
                         reward_alpha=reward_alpha, reward_confidence_default=reward_confidence_default, depth_limit=depth_limit)
    search_algo_params |= {'cum_reward': cum_reward, 'calc_q': calc_q, 'disable_tqdm': disable_tqdm,
                           'output_trace_in_each_iter': output_trace_in_each_iter}
    search_algo = search_algo(**search_algo_params)
    reasoner = Reasoner(world_model=world_model, search_config=config, search_algo=search_algo)
```

В ноутбуке `demo.ipynb` та же схема: классы `BlocksWorldModelRAP(WorldModel)` / `BWConfigRAP(SearchConfig)` и `BlocksWorldModelToT(WorldModel)` / `BWConfigToT(SearchConfig)` собираются в `Reasoner` с разными алгоритмами.

**6. Можно ли использовать отдельно от фреймворка?** Частично. Связка `Reasoner` + `SearchConfig` + `WorldModel` + `SearchAlgorithm` из `reasoners/base.py` занимает около 100 строк, но сам файл на верхнем уровне импортирует `transformers` (`StoppingCriteriaList`) и `torch` (нужен только `Evaluator` для проверок `torch.distributed`), поэтому для выноса эти импорты придётся убрать. Файл алгоритма (`beam_search.py`, `dfs.py`, `mcts.py`) зависит только от `numpy`, `tqdm` и базовых классов. Адаптер `OpenAIModel` зависит только от `openai` и `numpy`. Тянет фреймворк целиком использование локальных моделей: `HFModel` и Llama-адаптеры требуют `torch`, `transformers`, `accelerate`, `bitsandbytes`, а примеры импортируют `world_model` и `utils` как модули верхнего уровня, то есть запускаются только из своего каталога.

**7. Интеграция с React + TypeScript + Zustand.** TypeScript/JS-кода, HTTP-сервера и OpenAPI-схем нет; потоковой генерации нет. Есть консольная команда `reasoners-visualizer` (`setup.py:10-12`) и формат `TreeLog` — дерево поиска, сериализуемое в JSON через `TreeLogEncoder` (`reasoners/visualization/tree_log.py:8`, `:26`); этот формат с узлами, рёбрами и наградами подходит на роль схемы событий для интерфейса на React (вывод). Реалистичный путь — порт на TypeScript: интерфейсы `WorldModel`, `SearchConfig`, `SearchAlgorithm` переводятся один к одному, `numpy` в алгоритмах заменяется обычными массивами. При порте с `OpenAIModel` сохраняется только генерация текста; вычисление логитов и правдоподобия (`get_next_token_logits`, `get_loglikelihood`) для OpenAI в оригинале и так не реализовано — возбуждается `NotImplementedError` (`reasoners/lm/openai_model.py:139`, `:146`).

**8. Требования к модели.** Абстрактный `LanguageModel` требует три метода: `generate`, `get_next_token_logits`, `get_loglikelihood`. На практике логиты нужны отдельным конфигурациям: в `examples/ToT/game24/search_config.py:115-119` режим `calc_reward='logits'` берёт логиты следующих токенов для слов `sure` / `likely` / `impossible`; режим `'sampling'` (используется по умолчанию) обходится обычной генерацией с `do_sample=True` и `num_return_sequences=n_eval`. Важен параметр `eos_token_id` в виде списка строк или идентификаторов токенов (`examples/README.md:24` предупреждает, что без него разбор ответов ломается). Function calling, строгий JSON и эмбеддинги не используются; несколько моделей одновременно не предусмотрено.

**9. Пример использования.** `README.md:224-230`:

```python
world_model = BlocksWorldModel(base_model=base_model, prompt=prompt)
config = BWConfig(base_model=llama_model, prompt=prompt)
# save the history of every iteration for visualization
search_algo = MCTS(output_trace_in_each_iter=True)
reasoner = Reasoner(world_model=world_model, search_config=config, search_algo=search_algo)
for i, example in enumerate(dataset):
    algo_output = reasoner(example)
```

**10. Ограничения и недостатки.** Каталога тестов нет. В `reasoners/base.py` продублированы импорты (строки `1-2` и блок `13-16`, повторяющий строки `8-11`), в `reasoners/algorithm/mcts.py` — тоже (`1-4`, `9-10`, `179-182`, где `node_visualizer` и `aggregator` присваиваются дважды); признак поспешных правок. `OpenAIModel.generate` принимает список промптов, но требует `len(prompt) == 1` (`reasoners/lm/openai_model.py:63-65`); ветка для не-инструктивных моделей передаёт `prompt=` в `chat.completions.create` и читает `choice["text"]` (`:108-122`) — для современного OpenAI API это выглядит нерабочим (вывод). `Evaluator.evaluate_sc` жёстко обращается к полям `sub_question` и `sub_answer` состояния (`reasoners/base.py:311`), то есть годится только для состояний вида Least-to-Most. В `reasoners/tools/wikiutils.py` используется `requests` без импорта. В `README.md` ссылки ведут на несуществующие каталоги `examples/guided_gsm8k`, `examples/tot_game24`, `examples/grace_gsm8k` (сейчас это `Self-Eval`, `ToT/game24`, `Grace`). В примерах повсюду зашиты имена моделей и пути к чекпоинтам.

---

## jina-ai/thinkgpt — ThinkGPT (ранняя версия 0.0.4): техники мышления как миксины над LangChain
**Уровень доверия:** H

**1. Назначение и стек.** Библиотека добавляет к модели OpenAI «примитивы мышления»: память с поиском по эмбеддингам, выведение правил из наблюдений, вывод новых наблюдений из фактов, самодоработку по критике, условие и выбор на естественном языке, сжатие знаний суммаризацией. Пакет `thinkgpt` версии `0.0.4`, лицензия Apache 2.0, Python `>=3.7`, сборка Poetry. Зависимости (`pyproject.toml`): `openai ^0.27.4`, `tiktoken`, `docarray <=0.21.0`, `langchain ^0.0.141`. Провайдер один — OpenAI, причём кроме чата обязательно используются эмбеддинги `OpenAIEmbeddings` (`thinkgpt/llm.py:46`). БД и векторное хранилище не нужны: память — `DocumentArray` в оперативной памяти.

**2. Архитектура и структура модулей.** Пакет плоский, один файл на технику:
- `thinkgpt/llm.py` — класс `ThinkGPT`, собранный множественным наследованием из `ChatOpenAI` и семи миксинов; переопределяет `generate` и `predict`, добавляя параметр `remember`;
- `thinkgpt/memory.py` — `MemoryMixin` (`memorize`, `remember`), цепочка `ExecuteWithContextChain`;
- `thinkgpt/abstract.py` — `AbstractMixin` (`abstract`), `AbstractChain`, few-shot промпт `ABSTRACTION_PROMPT`;
- `thinkgpt/infer.py` — `InferMixin` (`infer`), `InferChain`, промпт `INFERENCE_PROMPT`;
- `thinkgpt/refine.py` — `RefineMixin` (`refine`), `RefineChain`;
- `thinkgpt/condition.py` — `ConditionMixin` (`condition`), `ConditionChain`, парсер `ConditionOutputParser`;
- `thinkgpt/gpt_select.py` — `SelectMixin` (`select`), `SelectChain`, парсер `SelectOutputParser`;
- `thinkgpt/summarize.py` — `SummarizeMixin` (`summarize`, `chunked_summarize`), `SummarizeChain`;
- `thinkgpt/helper.py` — `LineSeparatorOutputParser`, `PythonREPL`, `get_n_tokens`, `fit_context`;
- `examples/` — семь скриптов: `code_self_refinement.py`, `replay_criticize_refine.py`, `replay_expand_memory.py`, `teach_remember_refine.py`, `teach_tunisian.py`, `teach_this_library.py`, `natural_language_condition.py`.

Каталогов `agents/`, `prompts/`, `tools/`, `benchmark/` в снимке нет (см. раздел 0).

**3. Как техника становится компонентом.** Механизм — пара «цепочка + миксин» и множественное наследование. Каждая техника оформлена одинаково: класс `XChain(LLMChain)` из LangChain, в конструкторе которого закреплён шаблон промпта, и метод `predict(...)`, прогоняющий ответ через парсер; рядом — `XMixin` с одним методом, который делегирует цепочке. Класс `ThinkGPT` собирает их строкой объявления:

`class ThinkGPT(ChatOpenAI, MemoryMixin, AbstractMixin, RefineMixin, ConditionMixin, SelectMixin, InferMixin, SummarizeMixin, extra=Extra.allow)` (`thinkgpt/llm.py:23`),

а в `__init__` создаёт восемь цепочек, передавая им один и тот же объект модели (`thinkgpt/llm.py:48-58`). Точки подмены поведения:
- новая техника = новый модуль с парой `XChain`/`XMixin`, которую нужно дописать в объявление класса (регистра нет);
- цепочка подменяется через аргумент конструктора (`refine_chain=RefineChain(...)`, `thinkgpt/llm.py:30-42`) или точечно при вызове (`select(..., select_chain=...)`, `thinkgpt/gpt_select.py:86-88`);
- примеры для few-shot промпта `select` передаются параметром `select_examples` конструктора `SelectChain` (`thinkgpt/gpt_select.py:64`); у остальных цепочек примеры зашиты в модуль.

Шаблоны хранятся как объекты `PromptTemplate` и `FewShotPromptTemplate` на уровне модуля и заполняются через `predict(**kwargs)` цепочки; строковый параметр `instruction_hint` есть у каждой техники и дописывается в префикс промпта.

Соответствие методов когнитивным техникам (по коду и README): `abstract(observations)` — индукция, вывод правил из наблюдений (`thinkgpt/abstract.py:96`, README называет это «Induce rules from observations»); `infer(facts)` — вывод новых наблюдений из фактов, ближайший аналог дедукции (`thinkgpt/infer.py:64`; README — «Inference»); `refine(content, critics)` — самодоработка по критике, техника Self-Refine (`thinkgpt/refine.py:33`); `predict(prompt, remember=...)` — генерация с подставленным контекстом из памяти (`thinkgpt/llm.py:62-82`); `memorize` / `remember` — запись и поиск в памяти (`thinkgpt/memory.py:31`, `:46`); `condition` — логическое суждение модели (`thinkgpt/condition.py:66`); `select` — выбор из вариантов (`thinkgpt/gpt_select.py:86`); `summarize`, `chunked_summarize` — сжатие знаний. Абдукция как отдельный метод не найдена.

**4. Публичный API (дословно из кода).**

```python
class ThinkGPT(ChatOpenAI, MemoryMixin, AbstractMixin, RefineMixin, ConditionMixin, SelectMixin, InferMixin, SummarizeMixin, extra=Extra.allow):  # thinkgpt/llm.py:23
    def __init__(self,
                 memory: DocumentArray = None,
                 execute_with_context_chain: ExecuteWithContextChain = None,
                 abstract_chain: AbstractChain = None,
                 refine_chain: RefineChain = None,
                 condition_chain: ConditionChain = None,
                 select_chain: SelectChain = None,
                 infer_chain: InferChain = None,
                 summarize_chain: SummarizeChain = None,
                 verbose=True,
                 # TODO: model name can be specified per mixin
                 **kwargs
                 ):                                        # thinkgpt/llm.py:30-42
    def generate(
            self, prompts: List[List[str]], stop: Optional[List[str]] = None, remember: Union[int, List[str]] = 0
    ) -> LLMResult:                                        # thinkgpt/llm.py:62-64
    def predict(
            self, prompt: str, stop: Optional[List[str]] = None, remember: Union[int, List[str]] = 0
    ) -> str:                                              # thinkgpt/llm.py:79-81

class MemoryMixin:                                         # thinkgpt/memory.py:26
    def memorize(self, concept: Union[str, Document, DocumentArray, List]):  # thinkgpt/memory.py:31
    def remember(self, concept: Union[str, Document] = None, limit: int = 5, sort_by_order: bool = False, max_tokens: Optional[int] = None) -> List[str]:  # thinkgpt/memory.py:46

class AbstractChain(LLMChain):                             # thinkgpt/abstract.py:84
class AbstractMixin:                                       # thinkgpt/abstract.py:93
    def abstract(self, observations: List[str], instruction_hint: str = '') -> List[str]:  # thinkgpt/abstract.py:96

class InferChain(LLMChain):                                # thinkgpt/infer.py:52
class InferMixin:                                          # thinkgpt/infer.py:61
    def infer(self, facts: List[str], instruction_hint: str = '') -> List[str]:  # thinkgpt/infer.py:64

class RefineChain(LLMChain):                               # thinkgpt/refine.py:20
class RefineMixin:                                         # thinkgpt/refine.py:30
    def refine(self, content: str, critics: List[str], instruction_hint: str = '') -> str:  # thinkgpt/refine.py:33

class ConditionChain(LLMChain):                            # thinkgpt/condition.py:54
    def predict(self, question: str, instruction_hint: str = '', **kwargs: Any) -> bool:  # thinkgpt/condition.py:58
class ConditionMixin:                                      # thinkgpt/condition.py:63
    def condition(self, question: str, instruction_hint: str = '') -> bool:  # thinkgpt/condition.py:66

class SelectChain(LLMChain):                               # thinkgpt/gpt_select.py:63
    def __init__(self, select_examples: Optional[List] = None, **kwargs):  # thinkgpt/gpt_select.py:64
    def predict(self, question: str, options: List[str], instruction_hint: str = '', num_choices: int = None, **kwargs: Any) -> List[str]:  # thinkgpt/gpt_select.py:75
class SelectMixin:                                         # thinkgpt/gpt_select.py:83
    def select(self, question: str, options: List[str], instruction_hint: str = '', select_chain: Optional[SelectChain] = None, num_choices: int = None) -> List[str]:  # thinkgpt/gpt_select.py:86

class SummarizeChain(LLMChain, extra=Extra.allow):         # thinkgpt/summarize.py:19
class SummarizeMixin:                                      # thinkgpt/summarize.py:34
    def summarize(self, content: str, max_tokens: int = 4096, instruction_hint: str = '') -> str:  # thinkgpt/summarize.py:37
    def chunked_summarize(self, content: str, max_tokens: int = 4096, instruction_hint: str = '') -> str:  # thinkgpt/summarize.py:44

class PythonREPL(BaseModel):                               # thinkgpt/helper.py:16
    def run(self, command: str) -> Tuple[str, Optional[str]]:  # thinkgpt/helper.py:22
```

**5. Композиция.** Техники соединяются вручную в коде примера — результат одного метода становится аргументом другого. Пример — самокритика памяти, `examples/replay_criticize_refine.py:20-32`:

```python
for observation in llm.remember(limit=10):
    # Reflect on the old memory and self-criticize
    critic = llm.predict(f"What critic can you say about the following observation? If there is no critic, just say nothing. Observation: {observation}")
    choices = llm.select('given the following observation and criticism, would you remove, refine or keep the observation?\n'
                        f'Observation: {observation}\n'
                        f'Critics: {critic}', options=['refine', 'remove', 'keep'], num_choices=1)

    choice = choices[0] if len(choices) == 1 else None

    if choice.lower() == 'refine':
        new_observation = llm.refine(content=observation, critics=[critic], instruction_hint='Just give the new observation and nothing else')
```

Здесь `remember` → `predict` (критика) → `select` (решение) → `refine` (исправление); в `examples/teach_remember_refine.py:11-19` цепочка другая: `predict` → `PythonREPL().run` → `refine` по тексту исключения.

**6. Можно ли использовать отдельно от фреймворка?** Каждый модуль зависит от `langchain` (`LLMChain`, `PromptTemplate`, `BaseOutputParser`) и `openai`; модуль памяти дополнительно от `docarray` и `numpy`. Вынести можно только содержательную часть — шаблоны промптов с few-shot примерами и парсеры ответов, это десятки строк на технику; сами обёртки ценности не несут, так как повторяют `LLMChain`. Класс `ThinkGPT` целиком тянет `ChatOpenAI`, `OpenAIEmbeddings`, `docarray`, `tiktoken`.

**7. Интеграция с React + TypeScript + Zustand.** TypeScript/JS-кода, сервера, схем и потоковой передачи нет. Каждая техника — один вызов модели с шаблоном, поэтому реалистичный путь — не порт кода, а перенос шаблонов: промпты из `abstract.py`, `infer.py`, `refine.py`, `condition.py`, `gpt_select.py` переписываются в шаблонные строки TypeScript вместе с логикой парсинга (`text.split('\n')`, сравнение с `'true'` / `'false'`, фильтр по списку опций). Память переносится заменой `DocumentArray.find` на любое векторное хранилище, доступное из TypeScript; при этом сохраняется идея `fit_context` — обрезать список найденных фрагментов по бюджету токенов (`thinkgpt/helper.py:46-55`).

**8. Требования к модели.** Нужны чат-модель OpenAI и обязательно эмбеддинги OpenAI: `OpenAIEmbeddings` создаётся без параметров в `ThinkGPT.__init__` (`thinkgpt/llm.py:46`) и вызывается при каждой записи и каждом поиске (`thinkgpt/memory.py:34`, `:52`). Нужен подсчёт токенов через `tiktoken` с именем модели по умолчанию `gpt-3.5-turbo` (`thinkgpt/helper.py:39-43`). Logprobs, function calling и строгий JSON не используются; несколько моделей одновременно не предусмотрены (в коде есть пометка `TODO: model name can be specified per mixin`, `thinkgpt/llm.py:40`).

**9. Пример использования.** `README.md:31-36`:

```python
from thinkgpt.llm import ThinkGPT
llm = ThinkGPT(model_name="gpt-3.5-turbo")
# Make the llm object learn new concepts
llm.memorize(['DocArray is a library for representing, sending and storing multi-modal data.'])
llm.predict('what is DocArray ?', remember=llm.remember('DocArray definition'))
```

**10. Ограничения и недостатки.** Это ранняя версия: пакет `0.0.4`, агентов (`NewIdeaAgent`, `JudgeAgent`, `JudgeTools`), планирования, предсказания, рефлексии, инструментария и бенчмарка из задания в снимке нет. Тестов нет. Версии зависимостей сильно устарели (`openai ^0.27.4`, `langchain ^0.0.141`, `docarray <=0.21.0`), то есть повторная сборка на актуальных версиях невозможна без переработки. `PythonREPL.run` выполняет произвольный код через `exec` (`thinkgpt/helper.py:28`) — при переносе это риск безопасности. `chunked_summarize` просто склеивает суммаризации кусков (`thinkgpt/summarize.py:55-56`), хотя README обещает объединить их вызовом модели (`README.md:123`). Класс `RememberOutputParser` в `thinkgpt/abstract.py:74` нигде не используется. Примеры для few-shot промптов, кроме `select`, зашиты в модуль.

---

## Least-to-Most и Self-Consistency в этой выборке

**Least-to-Most prompting.** Реализован только в `maitrix-org/llm-reasoners`, и не как отдельный модуль библиотеки, а как три комплекта примеров: `examples/Least-to-most/gsm8k/`, `examples/Least-to-most/AQuA/`, `examples/Least-to-most/strategyQA/` (в каждом `world_model.py`, `search_config.py`, `inference.py`). Библиотечная поддержка — в оценщике: `GSM8KEvaluator` и `AQuAEvaluator` принимают `sample_prompt_type="l2m"` и собирают три промпта — `decomposition`, `overall`, `solving` (`reasoners/benchmark/gsm8k.py:36-46`). Механика для GSM8K:
- состояние `GSM8kState = list[SubResult]`, где `SubResult(sub_question, sub_answer, confidence)` — список уже решённых подзадач (`examples/Least-to-most/gsm8k/world_model.py:8-14`);
- при `update_example` конфигурация одним жадным вызовом получает из условия «общий вопрос» задачи (`search_config.py:34-43`);
- `get_actions(state)` — это декомпозиция: промпт `decomposition` получает исходную задачу, общий вопрос и цепочку предыдущих вопросов и ответов и просит следующий подвопрос; если предыдущий подвопрос закончился точкой или достигнут `depth_limit`, единственным действием становится служебная строка `' "' + self.overall_question + '"!'` с маркером терминальности `!` (`search_config.py:45-101`);
- `WorldModel.step(state, action)` — это решение: промпт `solving` получает задачу, предыдущие пары вопрос-ответ и новый подвопрос; ответ выбирается большинством среди `n_confidence=8` сэмплов, а доля большинства становится `confidence` во вспомогательном словаре (`world_model.py:50-108`);
- `fast_reward` возвращает константу `1`, а `reward` считает `r_useful ** reward_alpha * r_conf ** (1 - reward_alpha)` из величины и уверенности (`search_config.py:103-117`).

Декомпозиция и решение здесь чередуются на каждом шаге, а не выполняются двумя фазами. Запускается комплект через алгоритм поиска: по умолчанию `MCTS` (`inference.py:20`), в README для примера указано `--n_iters 1`, то есть одна итерация без ветвления. В `spcl__graph-of-thoughts`, `princeton-nlp__tree-of-thought-llm` и `jina-ai/thinkgpt` Least-to-Most как именованный модуль не найден. Ближайшее — граф `got()` для сортировки в GoT (разбить список, отсортировать части, слить), но это вручную собранный граф под одну задачу, а не переиспользуемый компонент (вывод).

**Self-Consistency.** В `maitrix-org/llm-reasoners` реализован в трёх местах, ни одно не является самостоятельным компонентом:
- `Evaluator.evaluate_sc(reasoner, ..., n_sc=10)` в `reasoners/base.py:264-332`: запускает `reasoner` `n_sc` раз с одинаковым промптом, извлекает ответы и берёт самый частый через `Counter(output_list).most_common(1)[0][0]` (`:317`). Метод связан с состоянием Least-to-Most: для лога читает `terminal_state[k].sub_question` и `.sub_answer` (`:311`). Используется в `examples/RAP/AQuA/inference_rap_sc.py:94`.
- `CoTReasoner` в `examples/CoT/gsm8k/inference.py:14-57`: класс вне `Reasoner`, генерирует `n_sc` цепочек и возвращает список текстов; голосование вынесено в `cot_sc_extractor` (`examples/CoT/gsm8k/utils.py:56-63`), где `Counter.most_common(1)` выбирает ответ.
- внутри мировой модели Least-to-Most: выбор ответа большинством с ранней остановкой, если доля большинства не ниже `early_stop_threshold` (`examples/Least-to-most/gsm8k/world_model.py:83-104`).

Кроме того, функция `majority_voting` продублирована в `examples/Self-Eval/gsm8k/utils.py:6` и `examples/Grace/gsm8k/utils.py:45`, а в `examples/CoT/strategyQA/inference.py:24` есть параметр `self_consistency`. В остальных трёх репозиториях голосования по частоте ответа нет: в `princeton-nlp/tree-of-thought-llm` режим `naive_solve` с `--n_generate_sample 100` сэмплирует сто цепочек CoT (`scripts/game24/cot_sampling.sh`), но в `run.py:33-35` считаются только среднее `r` и доля задач с хотя бы одним верным ответом, без выбора большинства; «vote» там — это оценка кандидатов моделью в одном промпте (`methods/bfs.py:28-32`), а не Self-Consistency. В `spcl__graph-of-thoughts` ближайший аналог — `Generate(1, N)` → `Score` → `KeepBestN`, то есть выбор лучшего по оценке, а не по частоте. В `jina-ai/thinkgpt` не найдено ничего.

---

## Сводка по направлению

**Повторяющиеся паттерны инкапсуляции.** Во всех четырёх проектах техника превращается в компонент через подкласс базового класса с абстрактными методами; декораторов, реестров и точек подключения плагинов нет ни в одном. В `spcl/graph-of-thoughts` это `Operation._execute` и пара `Prompter`/`Parser`; в `maitrix-org/llm-reasoners` — пара `WorldModel` (`step`, `is_terminal`) и `SearchConfig` (`get_actions`, `reward`); в `jina-ai/thinkgpt` — `XChain(LLMChain)` плюс `XMixin`; в `princeton-nlp/tree-of-thought-llm` контракт вообще не объявлен — решатель полагается на методы `Task`, которых нет в базовом классе. Регистрация везде явная: список импортов в `__init__.py` (GoT, llm-reasoners), ветка `if/elif` в `get_task` (ToT), строка множественного наследования (ThinkGPT).

Второй общий приём — разделение потока управления и знания о задаче. Цикл (обход графа, шаг поиска, цепочка промпта) написан один раз, а промпты и разбор ответов приходят снаружи: через объекты `Prompter`/`Parser`, через `update_example(example, prompt)`, через методы `*_prompt_wrap`, через шаблоны LangChain. Третий — узкий интерфейс модели: `AbstractLanguageModel.query`, функция `gpt()`, `LanguageModel.generate`, `ChatOpenAI`. Все четыре проекта разделяют «предложить кандидатов», «оценить кандидатов» и «отобрать», но по-разному оформляют оценку: функция или промпт в GoT, целые веса `value_map` в ToT, `reward` плюс `fast_reward` и кэш через `**kwargs` в llm-reasoners.

**Что выглядит готовым к переносу.** Наиболее переносимы два ядра. Первое — GoT: девять операторов, `GraphOfOperations` и обходчик `Controller.run` написаны на стандартной библиотеке и прямо переводятся в классы TypeScript; модель «граф как данные» удобна для хранения в Zustand. Второе — четвёрка `Reasoner`/`WorldModel`/`SearchConfig`/`SearchAlgorithm` из llm-reasoners вместе с `BeamSearch`, `DFS`, `MCTS` (заменой `numpy` служат обычные массивы); к ним прилагается формат `TreeLog` для визуализации дерева. Цикл `solve` из ToT (около 40 строк) — самый короткий готовый компонент ToT с выбором между `sample`/`propose` и `value`/`vote`. Из ThinkGPT переносить стоит только шаблоны промптов с few-shot примерами и парсеры, а также идею обрезки контекста по бюджету токенов.

**Общее в API.** Везде на вход подаётся задача (строка или объект), число шагов и branching-параметры задаются в конструкторе или аргументами, на выходе — последовательность состояний и оценки. Везде оценка и генерация — отдельные вызовы модели с кэшем по тексту промпта.

**Несовместимости.** Состояния несовместимы: словарь в GoT, строка-префикс в ToT, обобщённый тип `State` в llm-reasoners, набор документов в памяти ThinkGPT. Результаты тоже разные: `List[List[Thought]]`, кортеж `(ys, info)`, `MCTSResult`/`BeamSearchResult`/`DFSResult`. Ни один проект не поддерживает TypeScript, HTTP-сервер, схемы и потоковую передачу; все вызовы модели синхронные, точек наблюдения за ходом рассуждения нет, кроме `node_visualizer` в `MCTS` и записи итогового дерева после завершения. Для интеграции с React + Zustand в каждом случае нужен собственный слой событий поверх перенесённого ядра.

---

## Связанные материалы

- [Когнитивные компоненты и методы рассуждения](./research-hub-cognitive-components.md)
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md)

[← Все материалы](./README.md)
