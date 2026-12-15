<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# Направление d3 — «Компоненты поиска» (MCTS, Beam Search, Best-of-N, итеративное уточнение, деревья поиска для LLM)

> Раздел: **Исследования и технологии** · Статус: documented · Теги: исследования, cognitive-components

Источники: `docs/research/sources/d3.md`

# Направление d3 — «Компоненты поиска» (MCTS, Beam Search, Best-of-N, итеративное уточнение, деревья поиска для LLM)

Дата разбора: 2026-12-14. Способ: только чтение исходников (`Read`, `grep`, `sed -n`), ничего из репозиториев не запускалось. Снимки веток по умолчанию лежат в `/home/z/my-project/research/repos/<owner>__<repo>/`; пакетов этих проектов в `research/pkgs/` нет, поэтому разбирались только репозитории.

Имена классов, файлов и параметров, названные в задании, но отсутствующие в коде, перечислены в разделах 2–3 каждого проекта с пометкой «не найдено» и сопоставлены с реальными именами.

---

## maitrix-org/llm-reasoners — библиотека алгоритмов поиска над LLM

**Уровень доверия:** H

**1. Назначение и стек.** Python-библиотека (пакет `llm-reasoners`, версия 1.0.2 в `setup.py`, лицензия Apache-2.0): алгоритмы дискретного поиска по дереву состояний (MCTS, Beam Search, DFS, жадный поиск, random shooting) оформлены как взаимозаменяемые классы, а предметная задача отделена от них парой `WorldModel` + `SearchConfig`. Ключевые зависимости по `setup.py`: `torch`, `transformers`, `datasets`, `numpy`, `scipy`, `openai`, `google-generativeai`, `anthropic`, `peft`, `bitsandbytes`, `tarski`; Python >= 3.10. Провайдеры — обёртки в `reasoners/lm/`: локальные модели (`HFModel`, `LlamaModel`, `Llama2Model`, `Llama3Model`, `LlamaCppModel`, `ExLlamaModel`, `SGLangModel`) и API (`OpenAIModel`, `ClaudeModel`, `BardCompletionModel`). Инфраструктура: GPU нужен только для локальных моделей; БД, векторных хранилищ и внешних сервисов нет.

**2. Архитектура и структура модулей.**

- `reasoners/base.py` — базовые абстракции: `LanguageModel`, `GenerateOutput`, `Dynamics`, `WorldModel`, `DefaultWorldModel`, `Environment`, `SearchConfig`, `AlgorithmOutput`, `SearchAlgorithm`, `Reasoner`, `Evaluator`, `Tool`.
- `reasoners/algorithm/` — пять алгоритмов: `mcts.py`, `beam_search.py`, `dfs.py`, `greedy.py`, `random.py`; экспорт — `reasoners/algorithm/__init__.py`. Файлов `rap.py`, `bfs.py`, `a_star.py`, `algorithm/base.py`, `algorithm/world_model.py` здесь нет — не найдено.
- `reasoners/lm/` — обёртки моделей.
- `reasoners/benchmark/` — каталоги датасетов (`aqua`, `blocksworld`, `gsm8k`, `hotpotqa`, `prontoqa`, `prosqa`); оценивание — класс `Evaluator` в `reasoners/base.py`.
- `reasoners/visualization/` — `tree_log.py`, `tree_snapshot.py`, `visualizer_client.py` (снимки дерева для визуализатора; entry point `reasoners-visualizer` в `setup.py`).
- `reasoners/agent/` — агентский слой (`ReasonerAgent`, `AgentModule`), относится к конвейерам, здесь не разбирается.
- `examples/` — по каталогу на метод: `COLD-Attack`, `CoT`, `DRPO`, `Eurus`, `Grace`, `Inference-Scaling-SGL`, `Least-to-most`, `LongCoT_Search`, `PromptAgent`, `RAP`, `ReAct`, `ReasonerAgent-Web`, `SGL`, `Self-Eval`, `StructChem`, `ToT`, `browsergym`. В каждом — свои `WorldModel` и `SearchConfig`.
- Каталога с тестами в корне репозитория нет — не найдено.

**3. Как техника становится компонентом.** Механизм — «подкласс базового класса + внедрение через конструктор». `SearchAlgorithm` — абстрактный класс с единственным контрактом `__call__(world_model, search_config, **kwargs) -> AlgorithmOutput` (`reasoners/base.py:173`). Алгоритм ничего не знает о задаче: переходы и вознаграждение он получает параметрами, а задача описывается подклассами `WorldModel` (`init_state`, `step`, `is_terminal`) и `SearchConfig` (`get_actions`, `fast_reward`, `reward`). Поведение подменяется присваиванием другого объекта в поле `search_algo` объекта `Reasoner`: `__call__` ранера обновляет пример в модели мира и конфиге и вызывает `self.search_algo(self.dynamics, self.search_config, **kwargs)` (`reasoners/base.py:185-191`).

Как устроены отдельные техники:

- **MCTS** (`reasoners/algorithm/mcts.py`). Цикл Select → Expand → Simulate → Backprop — метод `iterate` (`:184`). Расширение ленивое: дочерние узлы создаются с `state=None`, состояние вычисляется в `_expand` при первом посещении (`:222`). Выбор — UCT в `_uct`: `node.Q + self.w_exp * np.sqrt(np.log(len(node.parent.cum_rewards)) / max(1, len(node.cum_rewards)))` (`:212-213`). Вознаграждение двухуровневое: `fast_reward` — дешёвый приор, `reward` — настоящая оценка. «Симуляция» здесь не бросок до конца, а выбор одного ребёнка по `simulate_strategy` (`max`, `sample`, `random` или своя функция; словарь `default_simulate_strategies`, `:163-167`). `_back_propagate` (`:256`) дописывает кумулятивное вознаграждение в список `cum_rewards` каждого узла пути. Итог выбирается по `output_strategy` и может агрегироваться по всем терминальным узлам через `MCTSAggregation` (`:76`) с политикой веса `edge`, `edge_inverse_depth` или `uniform`.
- **Beam Search** (`reasoners/algorithm/beam_search.py`). Ключевые параметры: `sampling_strategy` (`argmax` или `stochastic`), `reward_aggregator` (строка или функция), `return_beam` (вернуть весь луч списком объектов `BeamSearchResult` вместо одного лучшего). Отбор — `_sample` (`:132`).
- **DFS** (`reasoners/algorithm/dfs.py`). Обходит действия в порядке приоритета `fast_reward` с лимитами `total_states`, `max_per_state`, `max_terminal_nodes`.
- **GreedySearch** (`reasoners/algorithm/greedy.py`) и **RandomShooting** (`reasoners/algorithm/random.py`) — жадный шаг и N случайных траекторий с выбором лучшей.

Имена из задания, которых в коде нет: `generate_next_thoughts`, `evaluate`, `expand_trace`, `simulate_policy`, `sample_policy`, `aggregate`, `explore_strategy`, `w_expansion`, класс `Algorithm`, поле `Output.terminal_node` — не найдено. Реальные аналоги: параметр разведки `w_exp` (`mcts.py:121`), симуляция — `simulate_strategy`, агрегация — `MCTSAggregation`, у результата `MCTSResult` есть `terminal_state`, а `terminal_node` есть только у `BeamSearchResult` (`beam_search.py:47-52`).

**Least-to-Most: реализован, но не как модуль алгоритма, а как пример** — `examples/Least-to-most/{gsm8k,AQuA,strategyQA}` (в каждом `inference.py`, `search_config.py`, `world_model.py`). Приём разложения вопроса инкапсулирован в паре `WorldModel` + `SearchConfig`:

- состояние — список пар «подвопрос — ответ»: `GSM8kState = list[SubResult]`, где `SubResult` содержит `sub_question`, `sub_answer`, `confidence` (`examples/Least-to-most/gsm8k/world_model.py:8-15`);
- `get_actions` (`search_config.py:45`) просит модель предложить следующий подвопрос либо терминальное действие — ответ на исходный вопрос;
- `step` (`world_model.py:50`) генерирует `n_confidence` ответов, берёт мажоритарный и считает уверенность как долю совпадающих ответов; состояние терминально, когда последний подвопрос заканчивается маркером `"!` (`world_model.py:110`);
- `fast_reward` возвращает константу `1, {'r_useful': 1}` (`search_config.py:103`), а `reward` (`:112`) комбинирует полезность и уверенность через `calculate_reward` (`:106`): `r_useful ** self.reward_alpha * r_conf ** (1 - self.reward_alpha)`.

Сам поиск выполняется обычными классами: `MCTS` для gsm8k и AQuA, `BeamSearch` для strategyQA. То есть Least-to-Most здесь — это «плагин задачи», а не «плагин алгоритма» (вывод).

**4. Публичный API (дословно из кода).**

```python
class LanguageModel(ABC):
    @abstractmethod
    def generate(self, inputs: list[str], max_length: Optional[int] = None, max_new_tokens: Optional[int] = None, do_sample: bool = False, temperature: float = 1.0, top_k: int = 50, top_p: float = 1.0, num_return_sequences: int = 1, eos_token_id: Union[None, str, int, list[str, int]] = None, hide_input: bool = True, output_log_probs: bool = False, stopping_criteria: Optional[StoppingCriteriaList] = None, **kwargs) -> GenerateOutput: ...
    # reasoners/base.py:34
    @abstractmethod
    def get_next_token_logits(self, prompt: Union[str, list[str]], candidates: Union[list[str], list[list[str]]], postprocess: Optional[str] = None, **kwargs) -> list[np.ndarray]: ...
    # reasoners/base.py:67
    @abstractmethod
    def get_loglikelihood(self, prefix: str, contents: list[str], **kwargs) -> np.ndarray: ...
    # reasoners/base.py:82

class Dynamics(ABC, Generic[State, Action]):
    @abstractmethod
    def init_state(self) -> State: ...
    # reasoners/base.py:96
    @abstractmethod
    def step(self, state: State, action: Action) -> Union[State, Tuple[State, dict]]: ...
    # reasoners/base.py:99
    @abstractmethod
    def is_terminal(self, state: State) -> bool: ...
    # reasoners/base.py:109

class SearchConfig(ABC, Generic[State, Action, Example]):
    @abstractmethod
    def get_actions(self, state: State) -> list[Action]: ...
    # reasoners/base.py:149
    def fast_reward(self, state: State, action: Action) -> tuple[float, dict]:
        return 0, {}
    # reasoners/base.py:151
    @abstractmethod
    def reward(self, state, action, **kwargs) -> tuple[float, dict]: ...
    # reasoners/base.py:155

class SearchAlgorithm(ABC):
    @abstractmethod
    def __call__(self, world_model: WorldModel, search_config: SearchConfig, **kwargs) -> AlgorithmOutput: ...
    # reasoners/base.py:173

class Reasoner(ABC, Generic[State, Action, Example]):
    def __init__(self, world_model: Dynamics[State, Action], search_config: SearchConfig[State, Action, Example], search_algo: SearchAlgorithm) -> None
    # reasoners/base.py:177-180
    def __call__(self, example: Optional[Example] = None, prompt = None, **kwargs) -> AlgorithmOutput[State]
    # reasoners/base.py:185

class MCTSResult(NamedTuple):
    terminal_state: State; cum_reward: float; trace: Trace; trace_of_nodes: list[MCTSNode]; tree_state: MCTSNode
    trace_in_each_iter: list[list[MCTSNode]] = None; tree_state_after_each_iter: list[MCTSNode] = None; aggregated_result: Optional[Hashable] = None
    # reasoners/algorithm/mcts.py:65-73

class MCTS(SearchAlgorithm, Generic[State, Action, Example]):
    def __init__(self, output_trace_in_each_iter: bool = False, w_exp: float = 1., depth_limit: int = 5, n_iters: int = 10, cum_reward: Callablelist[float, float] = sum, calc_q: Callablelist[float, float] = np.mean, simulate_strategy: str | Callablelist[float, int] = 'max', output_strategy: str = 'max_reward', uct_with_fast_reward: bool = True, aggregator: Optional[MCTSAggregation] = None, disable_tqdm: bool = True, node_visualizer: Callable[[MCTSNode], dict] = lambda x: x.__dict__)
    # reasoners/algorithm/mcts.py:121-133
    def __call__(self, world_model: WorldModel[State, Action, Example], search_config: SearchConfig[State, Action, Example], log_file: Optional[str] = None, **kwargs) -> MCTSResult
    # reasoners/algorithm/mcts.py:305

class BeamSearch(SearchAlgorithm, Generic[State, Action]):
    def __init__(self, beam_size: int, max_depth: int, sampling_strategy: str = 'argmax', replace: Optional[bool] = None, temperature: Optional[float] = None, temperature_decay: Optional[float] = None, reject_sample: Optional[bool] = None, reject_min_reward: Optional[float] = None, unbiased: Optional[bool] = None, reward_aggregator: Union[CallableList[Any, float], str] = 'last', action_dedup: bool = False, early_terminate: bool = True, return_beam: bool = False, **kwargs) -> None
    # reasoners/algorithm/beam_search.py:56-61
    def __call__(self, world: WorldModel[State, Action, State], config: SearchConfig[State, Action, State])
    # reasoners/algorithm/beam_search.py:197

class DFS(SearchAlgorithm, Generic[State, Action]):
    def __init__(self, total_states: int = 100, max_per_state: int = 3, depth: int = 10, prior: bool = True, max_terminal_nodes: int = 10, return_if_single_first_action: bool = False, use_mp: bool = False)
    # reasoners/algorithm/dfs.py:62-69

class RandomShooting(SearchAlgorithm, Generic[State, Action]):
    def __init__(self, n_shoot: int = 10, max_depth: int = 10)
    # reasoners/algorithm/random.py:16

def evaluate_sc(self, reasoner, shuffle_prompt=True, num_shot=4, resume=0, n_sc = 10, log_dir=None)
    # reasoners/base.py:264-270  (self-consistency: n_sc запусков ранера и голосование по ответам)
```

**5. Композиция.** Композиция декларативная: три объекта собираются в `Reasoner`, а `Evaluator` прогоняет ранер по датасету. Пример — Best-of-N с моделью вознаграждения (`examples/Eurus/inference.py:77-84`):

```python
reasoner = Reasoner(
    world_model=EurusWorldModel(base_model),
    search_config=EurusSearchConfig(base_model),
    search_algo=RandomShooting(n_shoot=best_of_n)
)
# run the reasoner
accuracy = evaluator.evaluate(reasoner, shuffle_prompt=True, num_shot=4, log_dir=log_dir, resume=resume)
```

Второй вид композиции — настройка алгоритма под пример: `examples/ToT/blocksworld/tot_inference.py:162-176` превращает строку `"beam"` или `"dfs"` в `BeamSearch(**params)` / `DFS(**params)`; примеры RAP передают в `MCTS` значения `cum_reward=np.mean, calc_q=max` и объект `MCTSAggregation`.

**6. Можно ли использовать отдельно от фреймворка?** Да, ядро поиска самодостаточно: нужны `reasoners/base.py` и один файл из `reasoners/algorithm/`. По импортам они тянут `numpy`, `torch` и `transformers` (только тип `StoppingCriteriaList` и `torch.distributed` в `Evaluator`; `reasoners/base.py:6,11,219`). Каталоги `reasoners/lm/`, `reasoners/benchmark/`, `reasoners/visualization/`, `reasoners/agent/` и `examples/` для работы алгоритма не нужны. Для переноса на TypeScript достаточно выкинуть `Evaluator` — оставшиеся алгоритмы оперируют списками и числами (вывод).

**7. Интеграция с React + TypeScript + Zustand.** TypeScript/JS SDK, HTTP-сервер, CLI и OpenAPI-схемы — не найдено (в `setup.py` единственная точка входа — `reasoners-visualizer`). Реалистичный путь — порт контракта, а не обёртка над Python: `SearchAlgorithm` превращается в интерфейс TS с методом `(world, config) => AlgorithmOutput`, а задача — в два объекта (`WorldModel`, `SearchConfig`) с асинхронными методами. Для Zustand удобно, что `MCTSResult` уже возвращает историю: `trace_in_each_iter` и `tree_state_after_each_iter` (`mcts.py:65-73`) — готовые срезы для покадрового просмотра дерева (вывод). При порте теряются локальные возможности обёрток моделей (`get_next_token_logits`, `get_loglikelihood`) и визуализатор.

**8. Требования к модели.** Контракт `LanguageModel` требует три метода: `generate`, `get_next_token_logits`, `get_loglikelihood` (`reasoners/base.py:34,67,82`). Самому поиску достаточно `generate`; логиты нужны отдельным конфигам примеров (например, `examples/Self-Eval/gsm8k` запрашивает `logprobs=5` в `get_actions`). Function calling и строгий JSON в ядре — не найдено. Нескольких моделей одновременно ядро не требует; стоимость — `n_iters` итераций MCTS, в каждой расширение и оценка вознаграждения.

**9. Пример использования.** Least-to-Most на GSM8K (`examples/Least-to-most/gsm8k/inference.py:18-52`, свёрнуто):

```python
def rap_gsm8k(base_model: LanguageModel, prompt: dict, search_algo: Type[SearchAlgorithm] = MCTS, ...,
              cum_reward: Callablelist[float, float] = np.mean, calc_q: Callablelist[float, float] = max,
              ..., aggregate: bool = True, **search_algo_params):
    world_model = GSM8kWorldModel(base_model=base_model, prompt={}, ...)
    config = GSM8kConfig(base_model=base_model, prompt={}, ...)
    search_algo_params |= {'cum_reward': cum_reward, 'calc_q': calc_q, 'disable_tqdm': disable_tqdm,
                           'output_trace_in_each_iter': output_trace_in_each_iter}
    search_algo = search_algo(**search_algo_params)
    reasoner = Reasoner(world_model=world_model, search_config=config, search_algo=search_algo)
```

**10. Ограничения и недостатки.**

- Ошибки в коде: при `action_dedup=True` список `actions` используется до присваивания (`beam_search.py:226-231`) — упадёт с `UnboundLocalError` (вывод); `output_strategy='max_visit'` проходит проверку в `assert` (`mcts.py:170`), но ни одной ветки, реализующей его, нет — итоговое состояние не будет выбрано (вывод); ветка `return_beam` в `GreedySearch` обращается к несуществующему полю `terminal_node` (`greedy.py:238-243`) (вывод).
- Несогласованность контрактов: `DFSResult` не имеет поля `trace` (`dfs.py:50-54`), хотя протокол `AlgorithmOutput` его требует (вывод); параметр `depth` в `DFS` помечен в коде как неиспользуемый (`dfs.py:71`).
- Аккуратность кода: дублированные импорты (`reasoners/base.py:1-2`, `reasoners/algorithm/mcts.py:1-4`), исследовательский стиль.
- Тестов в репозитории нет — не найдено; поведение проверяется только запусками примеров.
- Тяжёлые зависимости (`torch`, `transformers`) даже для работы через API; `Evaluator` завязан на `torch.distributed`.
- Промпты и разбор ответов лежат в примерах, а не в библиотеке — для новой задачи их нужно писать заново.

---

## lapisrocks/LanguageAgentTreeSearch — LATS: MCTS по траекториям языкового агента

**Уровень доверия:** H

**1. Назначение и стек.** Исходный код статьи LATS (лицензия MIT): MCTS, в котором LLM играет роль агента, оценщика ценности и генератора рефлексии, а среда возвращает внешнее вознаграждение. Это не библиотека, а три независимых набора скриптов: `hotpot/` (HotPotQA с поисковой средой), `webshop/` (среда WebShop), `programming/` (генерация кода с исполнением тестов). Зависимости: `hotpot/requirements.txt` — `openai==0.27.7`, `backoff`, `numpy`, `requests`, `sympy`, `tqdm`, `pandas`, `gym`, `transformers`; `programming/requirements.txt` — `openai==0.27.0`, `datasets`, `tenacity`, `torch`, `xformers`, `transformers`, `accelerate`. Провайдеры: OpenAI API через `openai.ChatCompletion.create` (модели выбираются флагом `--backend`: `gpt-4`, `gpt-3.5-turbo`, `gpt-3.5-turbo-16k`, `llama2`, `text-davinci-002` в `webshop/run.py`); в `programming/` фабрика `model_factory` (`programming/generators/factory.py:19`) добавляет локальные `starchat` и `codellama`. Инфраструктура: для `programming/` — исполнители кода (`programming/executors/`), для `hotpot/` и `webshop/` — соответствующие среды.

Пакета `lats/` и класса `LanguageAgentTreeSearch` в репозитории нет — не найдено. `setup.py` объявляет `package_dir={'': 'src'}`, но каталога `src/` не существует, поэтому штатная установка `pip install .` из снимка невозможна (вывод).

**2. Архитектура и структура модулей.**

- `hotpot/`: `base.py` (заготовка `Task`), `hotpotqa.py` (`HotPotQATask`), `lats.py` (поиск LATS), `tot.py` (`dfs_search`), `rap.py` (`mcts_search`), `models.py` (вызовы LLM), `hotpot.py` (шаблоны промптов), `run.py`, `wikienv.py`, `wrappers.py`.
- `webshop/`: `base.py`, `webshop.py` (`WebShopTask`), `lats.py` (LATS, `rollout`, `simple_search`), `models.py`, `prompt.py`, `run.py`.
- `programming/`: `main.py` (`strategy_factory`), `mcts.py`, `dfs.py`, `reflexion.py`, `immediate_refinement.py`, `immediate_reflexion.py`, `simple.py`, `test_acc.py`, `generators/` (интерфейс `Generator`, генераторы по языкам, модели), `executors/` (интерфейс `Executor`).
- Тестов нет — не найдено (файл `programming/test_acc.py` — это стратегия оценки, а не тест).

Названные в задании `lats/agents/lats.py`, `lats/prompt/prompt_strategy.py`, `react.py`, `react_reflect.py`, `treeofthought.py`, `lats/model/model.py` с классами `GPT3Model`/`ClaudeModel`/`TogetherModel`/`OpenSourceModel`, `lats/envs/env.py` (`Env`, `NodeText`), методы `generate_initial_expansion`, `reflect`, `simulate`, `run`, реестр стратегий промпта `treeofthought`/`react`/`react_reflect` — не найдено.

**3. Как техника становится компонентом.** Здесь два разных механизма, и оба слабее, чем в `llm-reasoners`.

**(а) `hotpot/` и `webshop/`: «утиная» типизация объекта задачи.** Поиск — набор функций уровня модуля, которые держат состояние в глобальных переменных (`env`, `gpt`, `failed_trajectories`, `reflection_map`, `webshop/lats.py`). Расширяемая часть — объект `Task`: он подставляет промпты и разбор ответов через статические методы, а поиск их вызывает. Подмена задачи = передача другого объекта в `lats_search(args, task, idx, ...)`.

Цикл MCTS в `webshop/lats.py`:

- **Selection** — `select_node` (`:574`): максимум UCT среди нетерминальных детей; если терминальный ребёнок получил вознаграждение 1, он возвращается сразу; узел, у которого все дети терминальны, удаляется у родителя.
- **Expansion** — `expand_node` (`:602`) и `generate_new_states` (`:612`): по `args.n_generate_sample` действий на узел (на нулевой глубине вдвое больше), действие выполняется в среде (`env.step`), результат — наблюдение и вознаграждение `r`; узел терминален, если `r > 0` или среда сообщила о завершении; траектории с `0 < r < 1` попадают в `failed_trajectories`.
- **Simulation** — `rollout` (`:548`): случайные действия до `max_depth`, среднее вознаграждение.
- **Evaluation** — `evaluate_node` (`:679`): LLM голосует за кандидатов, терминальным детям добавляется `max_vote + 1`, ценность ребёнка — доля голосов `votes[i] / max_vote`.
- **Backpropagation** — `backpropagate` (`:714`), скользящее среднее от узла к корню:

```python
def backpropagate(node, value):
    while node:
        node.visits += 1
        node.value = (node.value * (node.visits - 1) + value) / node.visits
        node = node.parent
```

**Ценности и вознаграждения.** Узел `Node` (`webshop/lats.py:302`) хранит `value` (оценка LLM или доля голосов), `reward` (вознаграждение среды `r`), `em`, `visits`. Оценка ценности — `get_value` (`:236`): задача строит промпт `value_prompt_wrap`, модель вызывается `n_evaluate_sample` раз, `value_outputs_unwrap` превращает ответ в число (у WebShop — число от «10» до «1» в тексте даёт 1.0…0.1, иначе −1; `webshop/webshop.py:202`), результат кэшируется.

**Рефлексия.** `get_samples` (`webshop/lats.py:266`) при появлении новых неудачных траекторий просит задачу сгенерировать саморефлексию (`generate_self_reflection(failed_trajectories, x)`) и передаёт её в промпт.

**Стратегии промпта.** Реестра или перечисления нет — не найдено. Выбор делает флаг командной строки `--prompt_sample` со значениями `standard` и `cot` (`webshop/run.py`): первый вызывает `task.standard_prompt_wrap(x, y)`, второй — `task.cot_prompt_wrap(x, y, reflection_map)`. Сами шаблоны — строковые константы: `webshop/prompt.py` (`score_prompt`, `reflection_prompt` и др.), `hotpot/hotpot.py` (`standard_prompt`, `cot_prompt`, `reflection_prompt`, `value_prompt`, `vote_prompt`, `compare_prompt` и др.).

Отличия `hotpot/lats.py`: среда создаётся на уровне модуля при импорте (`hotpot/lats.py:10-12`); `Node.uct` (`:101`) для непосещённого узла возвращает `value`; `rollout` идёт на глубину 4 и при упоре в лимит даёт `rewards=[-1]` (`:271`); `backpropagate` (`:386`) для терминального узла с нулевым вознаграждением распространяет вверх −1.

**(б) `programming/`: техника = функция с единой сигнатурой.** Это самое близкое в репозитории к «техника — модуль с унифицированным интерфейсом». `strategy_factory` (`programming/main.py:46-69`) по строке возвращает обёртку над функцией `run_*`; все стратегии принимают один набор именованных аргументов, а обёртка удаляет те ключи, которые конкретной стратегии не нужны:

```python
def strategy_factory(strategy: str):
    def kwargs_wrapper_gen(func, delete_keys=[]):
        def kwargs_wrapper(**kwargs):
            for key in delete_keys:
                del kwargs[key]
            return func(**kwargs)
        return kwargs_wrapper

    if strategy == "simple":
        return kwargs_wrapper_gen(run_simple, delete_keys=["expansion_factor", "max_iters"])
    elif strategy == "reflexion":
        return kwargs_wrapper_gen(run_reflexion, delete_keys=["expansion_factor"])
    elif strategy == "mcts":
        return kwargs_wrapper_gen(run_mcts, delete_keys=["expansion_factor"])
    elif strategy == "dfs":
        return kwargs_wrapper_gen(run_dfs, delete_keys=["expansion_factor"])
    elif strategy == "immediate-reflexion":
        return kwargs_wrapper_gen(run_immediate_reflexion, delete_keys=["expansion_factor"])
    elif strategy == "immediate-refinement":
        return kwargs_wrapper_gen(run_immediate_refinement, delete_keys=["expansion_factor"])
    elif strategy == "test-acc":
        return kwargs_wrapper_gen(run_test_acc, delete_keys=["expansion_factor", "max_iters"])
    else:
        raise ValueError(f"Strategy `{strategy}` is not supported")
```

Подмодули `programming/` тоже заменяемые: `generator_factory(lang)` даёт `Generator` для `py`/`python`, `rs`/`rust`, `go`/`golang`; `executor_factory(lang, is_leet)` — `Executor`; `model_factory(model_name)` — модель. MCTS здесь (`programming/mcts.py`) оперирует решениями-строками: `Node` (`:15`) хранит `solution`, `value`, `visits`, `reflection`, `test_feedback`; расширение генерирует `n` вариантов через `gen.func_impl(..., strategy="mcts", prev_func_impl=..., feedback=..., self_reflection=...)`; «симуляция» — прогон `exe.execute(child.solution, tests_i)`, дающий `reward_internal` (доля пройденных внутренних тестов) и `reward_real`; обратное распространение — `child.update(reward)` и затем по всем предкам (`programming/mcts.py:86`).

**4. Публичный API (дословно из кода).**

```python
class Task:
    def get_input(self, idx: int) -> str: ...
    def test_output(self, idx: int, output: str): ...
    # hotpot/base.py:2-14  (то же в webshop/base.py; тела-заглушки)

def lats_search(args, task, idx, iterations=50, to_print=True)
    # webshop/lats.py:408
def rollout(node, args, task, idx, max_depth=15)
    # webshop/lats.py:548
def select_node(node)
    # webshop/lats.py:574
def expand_node(node, args, task, idx)
    # webshop/lats.py:602
def generate_new_states(node, args, task, idx, n)
    # webshop/lats.py:612
def evaluate_node(node, args, task, idx)
    # webshop/lats.py:679
def backpropagate(node, value)
    # webshop/lats.py:714
def get_value(task, x, y, n_evaluate_sample, cache_value=True)
    # webshop/lats.py:236
def get_samples(task, x, y, n_generate_sample, prompt_sample, stop)
    # webshop/lats.py:266

class Node:
    def __init__(self, state, question, env_state=None, parent=None)
    # webshop/lats.py:302
    def uct(self)
    # webshop/lats.py:316

class WebShopTask(Task):
    def standard_prompt_wrap(x: str, y: str = '') -> str
    # webshop/webshop.py:55
    def cot_prompt_wrap(x, y='', reflection_mapping_list=[])
    # webshop/webshop.py:99
    def value_prompt_wrap(x, y, z: list = [], reflections: list = []) -> str
    # webshop/webshop.py:174
    def value_outputs_unwrap(evaluate_prompt)
    # webshop/webshop.py:202
    def generate_self_reflection(traj, question)
    # webshop/webshop.py:59  (переопределено в webshop/webshop.py:75)

def strategy_factory(strategy: str)
    # programming/main.py:46
def run_mcts(dataset, model_name, language, max_iters, pass_at_k, log_path, verbose, is_leetcode: bool = False, n: int = 5, number_of_tests: int = 2) -> None
    # programming/mcts.py:86
def run_immediate_refinement(dataset, model_name, language, max_iters, pass_at_k, log_path, verbose, is_leetcode) -> None
    # programming/immediate_refinement.py:9
def run_reflexion(dataset, model_name, language, max_iters, pass_at_k, log_path, verbose, is_leetcode: bool = False, number_of_tests: int = 2)
    # programming/reflexion.py:8

class Generator:
    def self_reflection(func, feedback, model) -> str
    # programming/generators/generator_types.py:9
    def func_impl(func_sig, model, strategy: str, prev_func_impl=None, feedback=None, self_reflection=None, num_comps=1, temperature=0.0) -> Union[str, List[str]]
    # programming/generators/generator_types.py:13-23
    def internal_tests(func_sig, model, max_num_tests=5) -> List[str]
    # programming/generators/generator_types.py:27

class Executor(ABC):
    def execute(func, tests, timeout=5) -> ExecuteResult
    # programming/executors/executor_types.py:11
```

**5. Композиция.** Алгоритм выбирается строкой командной строки, но контракт у всех вариантов одинаковый — кортеж из пяти элементов (`hotpot/run.py:28-34`):

```python
if args.algorithm == 'lats':
    state, value, all_nodes, reward, em = lats_search(args, task, i, args.iterations, True)
elif args.algorithm == 'tot':
    state, value, all_nodes, reward, em = dfs_search(args, task, i, args.iterations)
elif args.algorithm == 'rap':
    state, value, all_nodes, reward, em = mcts_search(args, task, i, args.iterations)
else:
    raise Exception("Search algorithm option not valid")
```

В `programming/` композиция идёт через фабрики: `main` собирает стратегию, генератор, модель и исполнятеля и вызывает их с общим набором аргументов.

**6. Можно ли использовать отдельно от фреймворка?** Фреймворка как такового нет — есть скрипты. Проще всего вынести `programming/`: структура `Node` и цикл в `programming/mcts.py` зависят только от интерфейсов `Generator` и `Executor` и фабрик. Поиск в `hotpot/` и `webshop/` привязан к глобальным переменным модуля, объекту среды и созданию среды при импорте — выносить придётся переписыванием (вывод). Установить проект как пакет нельзя (см. раздел 1).

**7. Интеграция с React + TypeScript + Zustand.** TypeScript/JS SDK, HTTP-сервер и OpenAPI — не найдено; интерфейс — CLI-скрипты `run.py` в каждом каталоге. В `README.md:20-24` для общего использования отсылают к реализациям LATS в LangGraph и LlamaIndex (вне этого репозитория, не проверялись). Реалистичный путь — порт: `Node` и `backpropagate` переносятся в TS без изменений; объект задачи естественно ложится в интерфейс вида `{ standardPromptWrap(x, y): string; valuePromptWrap(...): string; valueOutputsUnwrap(out): number; generateSelfReflection(traj, q): Promise<string> }`; возвращаемое дерево `all_nodes` — готовые данные для хранилища Zustand (вывод).

**8. Требования к модели.** Нужен чат-интерфейс с параметрами `n` (несколько вариантов за вызов) и `stop`; пример — `gpt(prompt, model="gpt-3.5-turbo", temperature=1.0, max_tokens=100, n=1, stop=None)` (`hotpot/models.py:39`). Оценка ценности и голосование рассчитаны на то, что модель отвечает числом от 1 до 10 (`webshop/webshop.py:202`). Logprobs и function calling — не найдено. Количество вызовов велико: на каждую итерацию приходятся генерация действий, голосование и рефлексии.

**9. Пример использования.** Программирование, запуск из `programming/run_lats_gpt4.sh`: `--strategy "mcts" --max_iters "8" --number_of_tests "2"`. Для WebShop — `webshop/run.py:26`:

```python
state, value, reward, em = lats_search(args, task, f'fixed_{i}', args.iterations, True)
```

**10. Ограничения и недостатки.**

- Непоследовательный результат поиска: в `webshop/lats.py` часть возвратов — кортеж из четырёх элементов (`:459`, `:475`, `:495`), часть — из пяти (`:442`); распаковка в `webshop/run.py` рассчитана на четыре, а в `hotpot/run.py` — на пять (вывод: на некоторых путях возможна ошибка распаковки).
- В `WebShopTask` метод `generate_self_reflection` определён дважды (`webshop/webshop.py:59` и `:75`), второй перекрывает первый; функции `select_node_softmax` (`webshop/lats.py:223`) и `uct_with_depth` (`:324`) нигде не используются.
- Промпты жёстко зашиты в строковые константы; задачи — в объектах с «утиной» типизацией, без базового контракта.
- Привязка к устаревшему API `openai` 0.27; код исследовательский, без тестов и выпусков.
- Поведение зависит от глобального состояния модуля и от порядка импорта (`hotpot/lats.py:10-12`).

---

## algorithmicsuperintelligence/optillm — прокси-сервер, где каждая техника — модуль с общим контрактом

**Уровень доверия:** H

**1. Назначение и стек.** Python-пакет `optillm` (версия 0.4.1 в `pyproject.toml`, лицензия Apache-2.0, Python >= 3.10): прокси-сервер на Flask, который показывает клиенту API, совместимый с OpenAI (`/v1/chat/completions`, `/v1/completions`), а внутри переписывает запрос техниками времени вывода — Best-of-N, MCTS, R*, self-consistency, переписывание запроса и другими. Зависимости по `pyproject.toml`: `flask`, `openai`, `litellm`, `numpy`, `networkx`, `scikit-learn`, `z3-solver`, `aiohttp`, `torch`, `transformers`, `tiktoken`, `gradio`, `mcp`, `math-verify`, `outlines`, `azure-identity`, `google-cloud-aiplatform`, `cerebras_cloud_sdk` и др. Выбор клиента — в `get_config()` (`optillm/server.py:63`): локальный вывод (`create_inference_client()` из `optillm/inference.py`), если задан `OPTILLM_API_KEY`; далее Cerebras, OpenAI с настраиваемым `base_url`, Azure OpenAI; по умолчанию — обёртка `LiteLLMWrapper` (`optillm/litellm_wrapper.py`). Инфраструктура: обязательной нет; GPU — только для локального вывода, Docker-файлы и `docker-compose.yaml` прилагаются.

**2. Архитектура и структура модулей.**

- `optillm/server.py` — маршрутизация, разбор запроса, выполнение техник, HTTP-эндпоинты; `optillm/__init__.py` (`:17-34`) повторно экспортирует его функции.
- Техники — плоские модули в `optillm/`: `bon.py`, `mcts.py`, `rstar.py`, `self_consistency.py`, `leap.py`, `reread.py`, `cot_reflection.py`, `rto.py`, `plansearch.py`, `pvg.py`, `moa.py`, `z3_solver.py`, пакеты `cepo/` и `mars/`.
- Декодеры для локальных моделей: `cot_decoding.py`, `entropy_decoding.py`, `thinkdeeper.py`, `thinkdeeper_mlx.py`, каталоги `autothink/`, `deepconf/`; локальный вывод — `inference.py`.
- `optillm/plugins/` — расширения: `coc`, `compact`, `deep_research`, `deepthink`, `executecode`, `genselect`, `json`, `longcepo`, `majority_voting`, `mcp`, `memory`, `privacy`, `proxy`, `readurls`, `router`, `spl`, `streaming_hints`, `web_search`.
- Вспомогательные: `batching.py`, `conversation_logger.py`, `litellm_wrapper.py`; есть `tests/` (около 45 файлов, в том числе `test_plugins.py`, `test_approaches.py`, `test_mcts_selection.py`), `scripts/`, `docs/llm-gateway.md`.

Каталогов `optillm/strategies/`, `optillm/samplers/`, `ceiling_plugins/`, констант `STRATEGY_REGISTRY`, класса `OptILLMProxy`, декораторов регистрации — не найдено. Флагов `--enable-plugins` и `OPTILLM_PLUGINS` нет: реальные имена — `--plugins-dir`/`OPTILLM_PLUGINS_DIR` и `--enable-unsafe-plugins`/`OPTILLM_ENABLE_UNSAFE_PLUGINS`.

**3. Как техника становится компонентом.** Механизм — «функция-модуль с единым контрактом плюс обнаружение по соглашению».

**Контракт.** Встроенная техника — это функция вида `(system_prompt, initial_query, client, model, [свои параметры,] request_config=None, request_id=None)`, которая возвращает пару `(response, completion_tokens)`, где `response` — строка либо список строк. Аннотация возврата в коде везде `-> str`, а фактически возвращается кортеж — например, `best_of_n_sampling` объявлена `-> str` (`optillm/bon.py:7`), но возвращает `completions[best_index], bon_completion_tokens` (`:142`).

**Регистрация.** Реестра нет. Встроенная техника подключается в трёх местах: модуль, имя в списке `known_approaches` (`optillm/server.py:204-205`) и ветка в цепочке `execute_single_approach` (`:415`). Полный список встроенных техник (15 имён): `none`, `mcts`, `bon`, `moa`, `rto`, `z3`, `self_consistency`, `pvg`, `rstar`, `cot_reflection`, `plansearch`, `leap`, `re2`, `cepo`, `mars`.

**Плагины.** Внешняя техника — файл `*.py` в `optillm/plugins/` или в локальном каталоге `<рабочая директория или plugins_dir>/optillm/plugins`. `load_plugins()` (`optillm/server.py:294`) находит файлы маской, загружает через `importlib` и требует у модуля два атрибута: `SLUG` и `run`; затем `plugin_approaches[module.SLUG] = module.run`. Локальный файл перекрывает одноимённый из пакета. Пример — `optillm/plugins/majority_voting_plugin.py`: `SLUG = "majority_voting"` (`:16`), `def run(system_prompt: str, initial_query: str, client, model: str, ...)` (`:76`). Плагин `executecode` по умолчанию отключён (`UNSAFE_DEFAULT_DISABLED_PLUGINS`, `server.py:292`).

**Формат маршрутизации** (три способа, в порядке приоритета; `README.md`, раздел «Selecting a technique»): префикс в имени модели (`model="moa-gpt-4o-mini"`), поле `extra_body={"optillm_approach": "bon|moa|mcts"}`, тег в системном или пользовательском сообщении (`<optillm_approach>re2</optillm_approach>`, извлекается функцией `extract_optillm_approach`, `server.py:740`). Композиция кодируется в той же строке: `&` — конвейер слева направо, ответ каждого этапа становится запросом следующего; `|` — параллельный запуск, результат — список. `parse_combined_approach` (`server.py:381`) превращает строку в операцию `SINGLE`, `AND` или `OR` и список техник; `&` выполняет `execute_combined_approaches` (`:524`), `|` — `execute_parallel_approaches` (`:533`, `asyncio.gather`).

**Включение.** Техника выбирается на запрос (см. выше) либо фиксируется флагом сервера `--approach`/`OPTILLM_APPROACH` (по умолчанию `auto`). Параметры техник — глобальные настройки сервера в `server_config` (`server.py:180`): `mcts_simulations`, `mcts_exploration`, `mcts_depth`, `best_of_n`, `rstar_max_depth`, `rstar_num_rollouts`, `rstar_c`, `n` и др.

**Как устроены отдельные техники.** `bon.py` — один вызов с `n=n, temperature=1`, отсев пустых и обрезанных ответов, затем LLM-судья («Rate the following responses on a scale from 0 to 10 … Respond with only a number.»). `mcts.py` — MCTS специально для диалога: `DialogueState`, `select` по UCT, `expand` генерирует три реплики ассистента и возвращает случайную, `apply_action` генерирует вероятный следующий запрос пользователя, терминальность — длина истории больше 10 или «goodbye», ценность — оценка модели от 0 до 1, лучший узел — по числу посещений; это не универсальный поиск по произвольной модели мира. `rstar.py` — собственный класс `Node`, действия `A1`–`A5`, выбор траектории по взаимной согласованности.

**4. Публичный API (дословно из кода).**

```python
def best_of_n_sampling(system_prompt: str, initial_query: str, client, model: str, n: int = 3, request_config: dict = None, request_id: str = None) -> str:
    # optillm/bon.py:7  (фактически возвращает (str, int), см. optillm/bon.py:142)
def chat_with_mcts(system_prompt: str, initial_query: str, client, model: str, num_simulations: int = 2, exploration_weight: float = 0.2, simulation_depth: int = 1, request_config: dict = None, request_id: str = None) -> str:
    # optillm/mcts.py:226
def advanced_self_consistency_approach(system_prompt: str, initial_query: str, client, model: str, request_config: dict = None, request_id: str = None) -> str:
    # optillm/self_consistency.py:100
def round_trip_optimization(system_prompt: str, initial_query: str, client, model: str, request_config: dict = None, request_id: str = None) -> str:
    # optillm/rto.py:18
def cot_reflection(system_prompt, initial_query, client, model: str, return_full_response: bool=False, request_config: dict = None, request_id: str = None):
    # optillm/cot_reflection.py:8
def re2_approach(system_prompt, initial_query, client, model, n=1, request_config: dict = None, request_id: str = None):
    # optillm/reread.py:7
def plansearch(system_prompt: str, initial_query: str, client, model: str, n: int = 1, request_config: dict = None, request_id: str = None) -> List[str]:
    # optillm/plansearch.py:212
def mixture_of_agents(system_prompt: str, initial_query: str, client, model: str, request_config: dict = None, request_id: str = None) -> str:
    # optillm/moa.py:7
def none_approach(client: Any, model: str, original_messages: List[Dict[str, str]], request_id: str = None, **kwargs) -> Dict[str, Any]
    # optillm/server.py:232  (передаёт запрос как есть, возвращает словарь ответа OpenAI)
def execute_single_approach(approach, system_prompt, initial_query, client, model, request_config: dict = None, request_id: str = None, messages: list = None)
    # optillm/server.py:415
def execute_combined_approaches(approaches, system_prompt, initial_query, client, model, request_config: dict = None)
    # optillm/server.py:524
async def execute_parallel_approaches(approaches, system_prompt, initial_query, client, model, request_config: dict = None)
    # optillm/server.py:533
def execute_n_times(n: int, approaches, operation: str, system_prompt: str, initial_query: str, client: Any, model: str, request_config: dict = None, request_id: str = None, messages: list = None) -> Tuple[Union[str, List[str]], int]
    # optillm/server.py:542
def load_plugins()
    # optillm/server.py:294
```

**Реальная форма возврата** на уровне HTTP: функция `proxy()` (`optillm/server.py:1004`) оборачивает результат в формат OpenAI — `{'model', 'choices': [{'index', 'message': {'role': 'assistant', 'content': resp}, 'finish_reason': 'stop'}], 'usage': {'completion_tokens', 'completion_tokens_details': {'reasoning_tokens'}}}` (`server.py:1057-1086`). При `|` в `content` попадает список.

**5. Композиция.** Композиция задаётся строкой техники и не требует кода (`README.md`, раздел «Combining techniques»):

```python
client.chat.completions.create(
    model="gpt-4o-mini",
    messages=messages,
    extra_body={"optillm_approach": "bon|moa|mcts"},
)
```

`cot_reflection&moa` — конвейер из двух техник; `bon|moa|mcts` — три техники параллельно.

**6. Можно ли использовать отдельно от фреймворка?** Частично. Простые техники (`bon.py`, `rto.py`, `cot_reflection.py`, `reread.py`, `moa.py`, `leap.py`, `pvg.py`, `plansearch.py`, `self_consistency.py`) по импортам зависят только от стандартной библиотеки, переданного клиента и журналирования пакета (`import optillm`, `conversation_logger`); `self_consistency.py` дополнительно использует `difflib`. Их можно вынести почти целиком. Тянут за собой больше: `mcts.py` (`numpy`, `networkx`), `rstar.py` (`aiohttp`), `z3_solver.py` (решатель Z3), `cepo` (берёт Best-of-N из `bon.py`), декодеры (`torch`, `transformers` через `inference.py`).

**7. Интеграция с React + TypeScript + Zustand.** Из четырёх проектов этот приспособлен лучше всех: HTTP-сервер с совместимым с OpenAI API, потоковая передача SSE (`generate_streaming_response`, `server.py:589`), CLI (`optillm = "optillm:main"` в `pyproject.toml`), Docker. TypeScript/JS SDK и OpenAPI-схемы — не найдено. Реалистичный путь для агентской ОС — sidecar-контейнер: фронтенд обращается к нему как к обычной OpenAI-совместимой конечной точке, а техника задаётся на запрос через `extra_body`; результат `|` (список кандидатов) можно показывать в интерфейсе выбора. При таком пути сохраняется всё, кроме техник для локальных моделей (декодеры), а настройки вида `best_of_n` остаются параметрами сервера, а не запроса (вывод).

**8. Требования к модели.** Большинству техник достаточно текстового чата; `bon`, `self_consistency`, `plansearch` используют несколько вариантов за вызов (`n`) и температуру. Техники `mcts`, `rstar`, `pvg`, `moa` делают много последовательных вызовов. `z3` предполагает, что модель выдаёт формулы, пригодные для решателя. Декодеры (`cot_decoding`, `entropy_decoding`, `thinkdeeper`, `deepconf`) требуют локальную модель через `optillm/inference.py`. Function calling и строгий JSON в контракте — не найдено (плагин `json` оформляет вывод отдельно).

**9. Пример использования.** `README.md`, раздел «Usage»:

```python
# 1. Model name prefix
client.chat.completions.create(model="moa-gpt-4o-mini", messages=messages)

# 2. extra_body field
client.chat.completions.create(
    model="gpt-4o-mini",
    messages=messages,
    extra_body={"optillm_approach": "bon|moa|mcts"},
)

# 3. Tag in the system or user prompt
client.chat.completions.create(
    model="gpt-4o-mini",
    messages=[{"role": "user", "content": "<optillm_approach>re2</optillm_approach> How many r's are there in strawberry?"}],
)
```

**10. Ограничения и недостатки.**

- Встроенная техника требует правки трёх мест (модуль, `known_approaches`, `execute_single_approach`); реестра нет.
- Параметры техник глобальны для сервера (`server_config`, `server.py:180`); аннотации возврата `-> str` не совпадают с фактическим кортежем.
- `mcts` привязан к сценарию диалога (`DialogueState`, `networkx`) и не допускает произвольной модели мира.
- Очень тяжёлый набор зависимостей в одном пакете (`torch`, `transformers`, `selenium`, `gradio`); плагин `executecode` исполняет код и поэтому отключён по умолчанию.
- Плагины загружаются из рабочей директории — произвольный код на пути загрузки (вывод).

---

## princeton-nlp/tree-of-thought-llm — Tree of Thoughts (эталонная реализация)

**Уровень доверия:** H

**1. Назначение и стек.** Эталонный код статьи «Tree of Thoughts» (лицензия MIT, Python >= 3.7 по `fetch_log.txt`): поиск по дереву частичных решений, где на каждом шаге LLM либо предлагает варианты, либо досэмплирует их, оценивает и отбирает лучшие. Зависимости — в `requirements.txt`; обращение к модели — через `openai.ChatCompletion.create` (`src/tot/models.py:20`), то есть API `openai` версии 0.27. Провайдер один — OpenAI: `--backend` с вариантами `gpt-4`, `gpt-3.5-turbo`, `gpt-4o` (`run.py:45`). Инфраструктура не нужна.

**2. Архитектура и структура модулей.** Проект минимален: `src/tot/methods/bfs.py` — весь поиск в одном файле; `src/tot/tasks/` — задачи `game24.py`, `text.py`, `crosswords.py` и заготовка `base.py`; `src/tot/models.py` — вызовы LLM и подсчёт токенов; `run.py` — командный интерфейс; `src/tot/prompts/`, `src/tot/data/` — промпты и данные. Файла `methods/dfs.py` нет — не найдено. Задачи создаются фабрикой `get_task` (`src/tot/tasks/__init__.py:1`).

**3. Как техника становится компонентом.** Классов-стратегий нет: поиск параметризуется тремя переключателями командной строки, каждый из которых выбирает одну из функций `bfs.py`.

- Генерация: `--method_generate` — `sample` вызывает `get_samples`, `propose` вызывает `get_proposals`.
- Оценка: `--method_evaluate` — `value` вызывает `get_values`, `vote` вызывает `get_votes`.
- Отбор: `--method_select` — `sample` или `greedy`.

Расширяемая часть — объект задачи с «утиным» типом `Task` (`src/tot/tasks/base.py:4`): он задаёт число шагов `steps`, стоп-последовательности `stops`, ввод и проверку ответа, а также статические методы вида `*_prompt_wrap` и `*_outputs_unwrap`, которые вызывают функции `bfs.py`. Подмена поведения — передачей другого `task` и другого `args` в `solve(args, task, idx)`; деревья как структуры данных нет, поиск держит только список текущих кандидатов `ys` (вывод: снимки дерева для визуализации не получить).

**4. Публичный API (дословно из кода).**

```python
def solve(args, task, idx, to_print=True)
    # src/tot/methods/bfs.py:49
def get_value(task, x, y, n_evaluate_sample, cache_value=True)
    # src/tot/methods/bfs.py:6
def get_values(task, x, ys, n_evaluate_sample, cache_value=True)
    # src/tot/methods/bfs.py:16
def get_votes(task, x, ys, n_evaluate_sample)
    # src/tot/methods/bfs.py:28
def get_proposals(task, x, y)
    # src/tot/methods/bfs.py:34
def get_samples(task, x, y, n_generate_sample, prompt_sample, stop)
    # src/tot/methods/bfs.py:39
def naive_solve(args, task, idx, to_print=True)
    # src/tot/methods/bfs.py:90
def gpt(prompt, model="gpt-4", temperature=0.7, max_tokens=1000, n=1, stop=None) -> list
    # src/tot/models.py:22

class Task:
    def get_input(self, idx: int) -> str: ...
    def test_output(self, idx: int, output: str): ...
    # src/tot/tasks/base.py:4-14
```

**5. Композиция.** Функции соединяются внутри цикла `solve` (`src/tot/methods/bfs.py:49-62`):

```python
def solve(args, task, idx, to_print=True):
    global gpt
    gpt = partial(gpt, model=args.backend, temperature=args.temperature)
    x = task.get_input(idx)  # input
    ys = ['']  # current output candidates
    infos = []
    for step in range(task.steps):
        # generation
        if args.method_generate == 'sample':
            new_ys = [get_samples(task, x, y, args.n_generate_sample, prompt_sample=args.prompt_sample, stop=task.stops[step]) for y in ys]
        elif args.method_generate == 'propose':
            new_ys = [get_proposals(task, x, y) for y in ys]
        new_ys = list(itertools.chain(*new_ys))
```

**6. Можно ли использовать отдельно от фреймворка?** Да: весь пакет мал, для переноса достаточно `methods/bfs.py`, `models.py` и `tasks/base.py`. Единственная внешняя связь — клиент `openai` 0.27 через `gpt`; для API-независимого использования функцию `gpt` нужно заменить (вывод).

**7. Интеграция с React + TypeScript + Zustand.** TypeScript/JS SDK, HTTP-сервер, OpenAPI — не найдено; есть только CLI. Реалистичный путь — порт: `solve` короткий и переносится в TS-функцию с тремя аргументами-стратегиями (генерация, оценка, отбор), а `Task` — в интерфейс; состояние поиска — просто массив кандидатов на шаг, что удобно для хранилища Zustand, но деревьев и истории шагов он не даёт (вывод).

**8. Требования к модели.** Нужен чат-интерфейс с `n` (несколько вариантов), `stop` и температурой (`src/tot/models.py:22`). Logprobs, function calling и строгий JSON — не найдено. Число вызовов растёт как «кандидаты × шаги × оценки».

**9. Пример использования.** Параметры командной строки, задающие технику (`run.py:55-60`):

```python
args.add_argument('--method_generate', type=str, choices=['sample', 'propose'])
args.add_argument('--method_evaluate', type=str, choices=['value', 'vote'])
args.add_argument('--method_select', type=str, choices=['sample', 'greedy'], default='greedy')
args.add_argument('--n_generate_sample', type=int, default=1)  # only thing needed if naive_run
args.add_argument('--n_evaluate_sample', type=int, default=1)
args.add_argument('--n_select_sample', type=int, default=1)
```

У `--method_generate` и `--method_evaluate` значения по умолчанию нет — оба флага обязательны (вывод).

**10. Ограничения и недостатки.** Исследовательский код без тестов (не найдено) и без выпусков; промпты жёстко зашиты в файлах задач; один алгоритм (пошаговый BFS) без объекта дерева, истории и визуализации; привязка к `openai` 0.27 и одному провайдеру; всего три задачи. По `fetch_log.txt` последний коммит — 2025-01-16.

---

## Отдельная отметка: Best-of-N и итеративное уточнение в этой выборке

| Проект | Best-of-N | Итеративное уточнение |
|---|---|---|
| `maitrix-org/llm-reasoners` | Отдельный компонент: класс `RandomShooting` (`reasoners/algorithm/random.py`), экспортируется из `reasoners/algorithm/__init__.py`, используется в `examples/Eurus/inference.py:77-84`. Близкий вариант — `BeamSearch(return_beam=True)`, возвращающий весь луч. | Отдельного компонента нет — не найдено. |
| `lapisrocks/LanguageAgentTreeSearch` | Отдельного компонента нет — не найдено. Ближайшее — раскрытие узла на `n_generate_sample` детей (`webshop/lats.py:602`) и сбор `pass_at_k` решений из дерева в `programming/`. | В `programming/` — отдельные модули с общим контрактом: `immediate_refinement.py` (`run_immediate_refinement`, `:9`), `reflexion.py` (`run_reflexion`, `:8`), `immediate_reflexion.py`; подключаются через `strategy_factory` (`programming/main.py:46-69`). В `hotpot/` и `webshop/` уточнение есть только внутри поиска — как рефлексии над неудачными траекториями (`webshop/lats.py:266`). |
| `algorithmicsuperintelligence/optillm` | Отдельный компонент: модуль `optillm/bon.py` (`best_of_n_sampling`, имя `bon`); варианты — плагины `majority_voting`, `genselect` и пакет `cepo` с настройкой `bestofn_n`. | Отдельные компоненты с тем же контрактом: `rto` (`round_trip_optimization`), `cot_reflection`; уточнение с поиском плана — `leap`, `plansearch`. |
| `princeton-nlp/tree-of-thought-llm` | Только как часть примера: отбор `--method_select sample` с `n_select_sample`; режим `--naive_run` просто генерирует `n_generate_sample` вариантов. | Не найдено. |

---

## Сводка по направлению

**Повторяющиеся паттерны инкапсуляции.** В выборке видны три способа превратить технику в компонент. Первый — «алгоритм как класс над двумя интерфейсами» (`llm-reasoners`): `SearchAlgorithm` получает `WorldModel` и `SearchConfig`, а техника подменяется присваиванием другого объекта в `Reasoner`. Второй — «функция с единым контрактом» (`optillm`, а внутри LATS — `programming/`): каждая техника — модуль с одинаковой сигнатурой `(system_prompt, initial_query, client, model, request_config, request_id) -> (response, completion_tokens)`, а композиция записывается строкой с операторами `&` и `|`. Третий — «утиный объект задачи» (LATS в `hotpot/` и `webshop/`, Tree of Thoughts): задача подставляет статические методы `*_prompt_wrap`, `*_outputs_unwrap`, `value_prompt_wrap`, `generate_self_reflection`, а поиск остаётся набором функций. Приём, общий для всех: LLM-оценка ценности, голосование и рефлексия оформлены как отдельные вызовы, результаты которых поиск использует как числа.

**Готовые к переносу компоненты.** Из `llm-reasoners` — контракт `SearchAlgorithm` и классы `MCTS`, `BeamSearch`, `DFS`, `RandomShooting`; они не зависят от задачи и уже возвращают историю дерева (`trace_in_each_iter`, `tree_state_after_each_iter`). Из `optillm` — техника как функция и обнаружение плагинов по атрибутам `SLUG` + `run`, а также операторы конвейера и параллельного запуска. Из LATS — узел `Node` с `uct` и `backpropagate` и фабрика стратегий с общими именованными аргументами; из Tree of Thoughts — тройка «генерация — оценка — отбор» как независимые переключатели.

**Общее в API.** Везде есть четыре роли: генерация кандидатов, оценка (ценность, голоса или вознаграждение среды), отбор или выбор по UCT, обратное распространение. Везде результат — лучший вариант плюс служебные данные (число токенов или дерево).

**Несовместимости.** Формы результата разные: объект `MCTSResult` (`llm-reasoners`), кортеж из четырёх или пяти элементов (LATS), пара «строка или список, токены» (`optillm`). По-разному представлено состояние: типизированный объект `State` (`llm-reasoners`), словарь действия и наблюдения (LATS), строка диалога или частичный ответ (`optillm`, Tree of Thoughts). Вознаграждение тоже описано по-разному: пара `fast_reward`/`reward`, число из ответа LLM по шкале 1–10 или вознаграждение среды. В отличие от остальных, `optillm` и Tree of Thoughts жёстко завязаны на клиент OpenAI версии 0.27 или на его формат.

**Что не удалось найти.** Перечисленные в задании имена (`optillm/strategies/`, `STRATEGY_REGISTRY`, `OptILLMProxy`, пакет `lats/`, классы `GPT3Model`/`ClaudeModel`, `rap.py`, `dfs.py` в Tree of Thoughts) в снятых ветках отсутствуют; в тексте они сопоставлены с реальными. Тестов нет в трёх проектах из четырёх (они есть только в `optillm`). Деревьев как отдельной структуры данных нет в LATS вне узлов и в Tree of Thoughts.

Общий вывод для будущей библиотеки: за основу стоит взять контракт «техника = модуль с единым входом и выходом» из `optillm`, а для древовидного поиска — разделение `WorldModel` / `SearchConfig` / `SearchAlgorithm` из `llm-reasoners` (вывод).

---

## Связанные материалы

- [Когнитивные компоненты и методы рассуждения](./research-hub-cognitive-components.md)
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md)

[← Все материалы](./README.md)
