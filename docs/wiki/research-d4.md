<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# Направление «Компоненты ролей» (Role Components) — разбор исходников

> Раздел: **Исследования и технологии** · Статус: documented · Теги: исследования, cognitive-components

Источники: `docs/research/sources/d4.md`

# Направление «Компоненты ролей» (Role Components) — разбор исходников

Дата разбора: 2026-12-14. Все пути — относительно корня репозитория `/home/z/my-project/research/repos/<owner>__<repo>/`. Читались только исходники, README и манифесты пакетов; ничего не запускалось. Имена и пути из подсказок проверялись по коду; отсутствующее помечено «не найдено».

---

## FoundationAgents__MetaGPT — роли через подкласс `Role` и pub/sub по действиям

**Уровень доверия:** H

**1. Назначение и стек.** MetaGPT моделирует «виртуальную компанию»: роли (ProductManager, Architect, ProjectManager, Engineer, QaEngineer) обмениваются сообщениями через окружение и выполняют цепочку `Action`. Язык — Python, базовые зависимости (`requirements.txt`): `pydantic>=2.5.3`, `openai~=1.64.0`, `anthropic`, векторные хранилища (`lancedb`, `qdrant-client`, `faiss_cpu`), `redis`. Провайдеры регистрируются в `metagpt/provider/llm_provider_registry.py` (METAGPT, SPARK, AZURE, ARK, ANTHROPIC/CLAUDE, BEDROCK, DASHSCOPE, QIANFAN, OPENROUTER_REASONING, OLLAMA, GEMINI, OPENAI, ZHIPUAI). Инфраструктура для базового цикла не нужна — только LLM API; векторные БД нужны отдельным инструментам.

**2. Архитектура и структура модулей.** `metagpt/roles/role.py` — базовый класс `Role` и `RoleContext`; `metagpt/roles/di/role_zero.py` — `RoleZero` (режим ReAct с инструментами), от него наследуются роли в `metagpt/roles/*.py`; `metagpt/actions/action.py` — `Action`; `metagpt/schema.py` — `Message`, `Task`, `Plan`, `MessageQueue`; `metagpt/environment/base_env.py` — `ExtEnv` и `Environment` (доставка сообщений, история); `metagpt/team.py` — `Team`; `metagpt/memory/memory.py` — `Memory`; `metagpt/subscription.py` — `SubscriptionRunner`; `metagpt/prompts/` — тексты промптов ролей. Абстракции: `BaseRole` (`metagpt/base/base_role.py:7`), `BaseEnvironment` (`metagpt/base/base_env.py:16`).

**3. Как техника становится компонентом.** Персона — это подкласс `Role` с pydantic-полями `profile`, `goal`, `constraints`, из которых шаблоны `PREFIX_TEMPLATE` / `CONSTRAINT_TEMPLATE` (`metagpt/roles/role.py:51-52`) собирают системный промпт в `_get_prefix()` (`:323`). Поведение подменяется переопределением `_think()` / `_act()` (`:340`, `:381`), а подписка на сообщения — вызовом `_watch({ClassNameAction})` (`:284`): `_observe()` (`:399`) выбирает из `rc.msg_buffer` только сообщения с совпадающим `cause_by`. В `RoleZero` роль определяется полем `instruction` (текст обязанности) и списком `tools: list[str]`; `_think()` (`metagpt/roles/di/role_zero.py:198`) подставляет в `SYSTEM_PROMPT` (`metagpt/prompts/di/role_zero.py:25`) плейсхолдеры `{role_info}`, `{task_type_desc}`, `{available_commands}`, `{example}`, `{instruction}`; точка расширения — `_update_tool_execution()` (`:195`). Динамическое назначение ролей как отдельного механизма не найдено: состав ролей фиксирован вызовом `Team.hire()`.

**4. Публичный API (дословно из кода).**
```python
class Role(BaseRole, SerializationMixin, ContextMixin, BaseModel):            # metagpt/roles/role.py:125
    name: str = ""
    profile: str = ""
    goal: str = ""
    constraints: str = ""
    desc: str = ""
    rc: RoleContext = Field(default_factory=RoleContext)
    addresses: set[str] = set()

def _watch(self, actions: Iterable[Type[Action]] | Iterable[Action])          # metagpt/roles/role.py:284
def set_addresses(self, addresses: Set[str])                                   # metagpt/roles/role.py:293
def set_env(self, env: BaseEnvironment)                                        # metagpt/roles/role.py:308
async def _think(self) -> bool                                                 # metagpt/roles/role.py:340
async def _act(self) -> Message                                                # metagpt/roles/role.py:381
async def _observe(self) -> int                                                # metagpt/roles/role.py:399
async def run(self, with_message=None) -> Message | None                       # metagpt/roles/role.py:530

class RoleZero(Role)                                                           # metagpt/roles/di/role_zero.py:55
    tools: list[str] = []
    instruction: str = ROLE_INSTRUCTION
    max_react_loop: int = 50

def add_role(self, role: BaseRole)                                             # metagpt/environment/base_env.py:156
def publish_message(self, message: Message, peekable: bool = True) -> bool     # metagpt/environment/base_env.py:175
async def run(self, k=1)                                                       # metagpt/environment/base_env.py:197

class Team(BaseModel)                                                          # metagpt/team.py:32
def hire(self, roles: list[Role])                                              # metagpt/team.py:83
def invest(self, investment: float)                                            # metagpt/team.py:92
def run_project(self, idea, send_to: str = "")                                 # metagpt/team.py:102
async def run(self, n_round=3, idea="", send_to="", auto_archive=True)         # metagpt/team.py:123

async def subscribe(self, role: Role, trigger: AsyncGenerator[Message, None],
                    callback: Callable[[Message], Awaitable[None]])           # metagpt/subscription.py:40
```
Методы `init_actions` и `Role.subscribe` из подсказки — **не найдено**.

**5. Композиция.** `Team.hire()` кладёт роли в `Environment`; `run_project()` публикует `Message(content=idea)`, `Environment.run(k=1)` запускает все незанятые роли параллельно (`gather`), каждая роль в цикле `_observe → _think → _act` возвращает `Message` с `cause_by=<имя Action>` и `send_to={addresses}`; `publish_message()` маршрутизирует по `is_send_to(message, addrs)` в `role.put_message`. Пример (`metagpt/software_company.py:14`):
```python
def generate_repo(...):
    company = Team(context=ctx)
    company.hire([TeamLeader(), ProductManager(), Architect(), Engineer2(), DataAnalyst()])
    company.invest(investment)
    asyncio.run(company.run(n_round=n_round, idea=idea))
```
Роли соединяются и через `_watch`: `Architect` следит за `WritePRD`, `Engineer` — за `WriteTasks`, `SummarizeCode`, `WriteCode`, `WriteCodeReview`, `FixBug` (`metagpt/roles/architect.py`, `engineer.py`).

**6. Можно ли использовать отдельно от фреймворка?** Частично. Идея «персона = профиль + цель + ограничения + наблюдаемые действия» переносится как структура данных без кода. Вынести класс `Role` отдельно сложно: он тянет `RoleContext` → `Memory`, `MessageQueue`, `Planner`, `Environment`, `Context`, `SerializationMixin`, `LLM` и реестр провайдеров. Отдельно переносимы шаблоны промптов (`metagpt/prompts/di/role_zero.py`, `metagpt/prompts/di/architect.py`) и сама схема «инструкция + список инструментов + цикл до 50 итераций» (вывод).

**7. Интеграция с React + TypeScript + Zustand.** TypeScript/JS SDK не найдено (единственный `package.json` — `environment/minecraft/mineflayer/package.json`, служебный для Minecraft). HTTP-сервера и OpenAPI-схем в снятом коде не найдено; сериализация команды есть (`Team.serialize()` / `Team.deserialize()`, `metagpt/team.py:59/68`). Реалистичный путь — sidecar на Python, которому передаются `profile/goal/constraints/instruction/tools`, а в Zustand хранятся роли, адреса и очередь сообщений; теряется исполнитель инструментов (`Editor`, `Terminal`, `Browser`), привязанный к локальной ОС.

**8. Требования к модели.** Function calling нужен для `RoleZero` (команды инструментов парсятся из ответа, `_run_commands` в `role_zero.py:385`); обычному `Role` достаточно текстового ответа по шаблону. Строгий JSON не требуется, logprobs — нет. Несколько моделей одновременно допустимы (роль задаёт `llm_name_or_type` у `Action`); эмбеддинги нужны только инструментам поиска.

**9. Пример использования.** См. пункт 5 (`metagpt/software_company.py:14`). Описание полей готовой роли — `metagpt/roles/architect.py:17`: `class Architect(RoleZero)`, `name = "Bob"`, `instruction = ARCHITECT_INSTRUCTION`, `tools = ["Editor:write,read,similarity_search", "RoleZero", "Terminal:run_command"]`.

**10. Ограничения и недостатки.** Имена и промпты ролей жёстко зашиты в классах (`ProductManager` — «Alice», `Architect` — «Bob», `ProjectManager` — «Eve», `Engineer` — «Alex», `QaEngineer` — «Edward»); тексты инструкций англоязычные, не параметризуются через конфиг. Адресация строковая (`send_to`), типовой проверки нет. Динамическое назначение ролей отсутствует (вывод по `Team.hire`). Состав ролей в `generate_repo` (`TeamLeader`, `Engineer2`, `DataAnalyst`) отражает ветку DataInterpreter, а не «классическую» компанию из README.

---

## camel-ai__camel — персона как pydantic-модель, диада `RolePlaying`, `Workforce`

**Уровень доверия:** H

**1. Назначение и стек.** CAMEL — фреймворк для multi-agent-сценариев: чат-агент с инструментами, ролевые диалоги «assistant/user», генерация персон из текста, декомпозиция задач в `Workforce`. Пакет `camel-ai` версии `0.2.91a7`, Apache-2.0, Python `>=3.10,<3.15` (`pyproject.toml`); зависимости — `pydantic`, `openai`, `httpx`, `mcp`, `tiktoken`, `websockets`. Провайдеры — через `ModelFactory._MODEL_PLATFORM_TO_CLASS_MAP` (`camel/models/model_factory.py`): OLLAMA, VLLM, SGLANG, OPENAI_COMPATIBLE_MODEL, OPENAI, AZURE, ANTHROPIC, GROQ, GEMINI, MISTRAL, BEDROCK, ZHIPU и др. БД и GPU не обязательны.

**2. Архитектура и структура модулей.** `camel/agents/` — `BaseAgent` (`base.py:17`), `ChatAgent` (`chat_agent.py:376`), `TaskSpecifyAgent`/`TaskPlannerAgent`/`TaskCreationAgent`/`TaskPrioritizationAgent` (`task_agent.py`), `RoleAssignmentAgent` (`role_assignment_agent.py:36`), `CriticAgent` (`critic_agent.py:41`); `camel/personas/persona.py` — `Persona`; `camel/personas/persona_hub.py` — `PersonaHub`; `camel/messages/base.py` — `BaseMessage` с `role_name` и `role_type`; `camel/societies/role_playing.py` — `RolePlaying`; `camel/societies/workforce/` — `Workforce`, `Worker`, `TaskChannel`; `camel/tasks/task.py` — `Task`, `TaskState`; `camel/toolkits/function_tool.py` — `FunctionTool` и декоратор `tool`; `camel/models/base_model.py` — `BaseModelBackend`.

**3. Как техника становится компонентом.** Здесь три независимых механизма. (а) Персона — данные: `Persona(name, description)` с двумя промптами `text_to_persona_prompt` и `persona_to_persona_prompt`; `PersonaHub.text_to_persona(text, action)` (`persona_hub.py:96`) превращает текст в персон через LLM — это «генерация экспертов из документа». (б) Когнитивная перспектива в диалоге — системное сообщение, собранное `SystemMessageGenerator.from_dicts(meta_dicts, role_tuples=[(assistant_role_name, RoleType.ASSISTANT), (user_role_name, RoleType.USER)])` в `RolePlaying._get_sys_message_info` (`role_playing.py:298`); роль задаётся строкой и `RoleType` из `camel/types/enums.py` (`ASSISTANT`, `USER`, `SYSTEM`, `CRITIC`, `EMBODIMENT`, `DEFAULT`). (в) Динамическое назначение — `RoleAssignmentAgent.run` (`role_assignment_agent.py:61`): LLM распределяет роли по описаниям; в `Workforce` координатор раскладывает `Task` на подзадачи и назначает `assigned_worker_id`. Каталогов `persona_mapper.py`, `data/` и класса `MetaAgent` — **не найдено**.

**4. Публичный API (дословно из кода).**
```python
class Persona(BaseModel)                                                       # camel/personas/persona.py:23
    name: Optional[str] = None
    description: Optional[str] = None
    text_to_persona_prompt: Union[TextPrompt, str]
    persona_to_persona_prompt: Union[TextPrompt, str]

def __init__(self, model: Optional[BaseModelBackend] = None)                   # camel/personas/persona_hub.py:38  (class PersonaHub)
def text_to_persona(self, text: str, action: Literal["read", "write", "like", "dislike"] = "read") -> Persona   # camel/personas/persona_hub.py:96

def __init__(self, assistant_role_name: str, user_role_name: str, *, critic_role_name: str = "critic", task_prompt: str = "", with_task_specify: bool = True, with_task_planner: bool = False, with_critic_in_the_loop: bool = False, ..., task_type: TaskType = TaskType.AI_SOCIETY, ...)   # camel/societies/role_playing.py:92  (class RolePlaying)
def step(self, assistant_msg: BaseMessage) -> Tuple[ChatAgentResponse, ChatAgentResponse]   # camel/societies/role_playing.py:631

class ChatAgent(BaseAgent)                                                     # camel/agents/chat_agent.py:376
def __init__(self, system_message: Optional[Union[BaseMessage, str]] = None, model=None, memory: Optional[AgentMemory] = None, ..., tools: Optional[List[Union[FunctionTool, Callable]]] = None, ...)   # camel/agents/chat_agent.py:490
def step(self, input_message: Union[BaseMessage, str], response_format: Optional[Type[BaseModel]] = None) -> Union[ChatAgentResponse, StreamingChatAgentResponse]   # camel/agents/chat_agent.py:2906

class Worker(BaseNode, ABC)                                                    # camel/societies/workforce/worker.py:34
    async def _process_task(self, task: Task, dependencies: List[Task], stream_callback=None) -> TaskState   # camel/societies/workforce/worker.py:63
class SingleAgentWorker(Worker)                                                # camel/societies/workforce/single_agent_worker.py:200
def add_single_agent_worker(self, description: str, worker: ChatAgent, ...) -> Workforce     # camel/societies/workforce/workforce.py:3031
def __init__(self, func: Callable, openai_tool_schema=None, synthesize_schema: bool = False, ...)   # camel/toolkits/function_tool.py:563  (class FunctionTool)
def tool(func=None, *, openai_tool_schema=None, ...)                           # camel/toolkits/function_tool.py:1126
```
`WorkerNode`, `RoleType.EMBEDDING`, метод `Workforce.new_worker` — **не найдено** (есть `Worker`, `SingleAgentWorker`, `RoleType.EMBODIMENT`, параметр `new_worker_agent`).

**5. Композиция.** `RolePlaying` собирает конвейер из агентов-«техник»: `TaskSpecifyAgent` уточняет задачу (`_init_specified_task_prompt`, `:214`), `TaskPlannerAgent` планирует (`_init_planned_task_prompt`, `:264`), затем диада `step()`: ответ user-агента становится вводом assistant-агента (и наоборот), `CriticAgent` при `with_critic_in_the_loop` останавливает диалог. В `Workforce` дерево `Worker`-узлов связано `TaskChannel` (`task_channel.py:85`): `post_task`, `get_assigned_task_by_assignee`, `return_task`; `Worker._listen_to_channel()` (`worker.py:151`) в бесконечном цикле берёт задачи и запускает `_process_single_task` как `asyncio.Task`. Пример роли-работника:
```python
workforce.add_single_agent_worker(
    "A worker that writes code",
    worker=ChatAgent(system_message="You are a programmer.", model=model),
)
```

**6. Можно ли использовать отдельно от фреймворка?** `Persona` (`camel/personas/persona.py`, 104 строки) зависит только от pydantic и `camel.prompts` — переносится почти целиком; `PersonaHub` тянет `BaseModelBackend` и парсер ответа. `RolePlaying` вынести трудно: импортирует `ChatAgent`, `SystemMessageGenerator`, `TaskType`, память и модели. `Worker`/`TaskChannel` — самодостаточная схема «канал задач + воркер» для порта на TS (вывод).

**7. Интеграция с React + TypeScript + Zustand.** TypeScript-пакета (`camel-ts` или `package.json`) — **не найдено**. Есть HTTP/Docker-рантаймы (`camel/runtimes/remote_http_runtime.py`). Реалистичный путь — sidecar с `RolePlaying`/`PersonaHub` на Python и передача в Zustand `Persona`-объектов и потока `ChatAgentResponse` (`stream_callback`); тип `Persona` переносится в TS один в один.

**8. Требования к модели.** Function calling для `ChatAgent` с инструментами; структурированный вывод через `response_format` (pydantic-схема) в `step()` и `_run()` моделей; для `PersonaHub` — строгий JSON (`PersonaResponse`); эмбеддинги не нужны. Несколько моделей: у каждого агента свой `model`.

**9. Пример использования.** README (строки ~96–112): `ChatAgent` + `SearchToolkit`; пример диады — `examples/code/role_playing.py:26`. Фрагмент пункта 5 — по сигнатуре `add_single_agent_worker` (`camel/societies/workforce/workforce.py:3031`).

**10. Ограничения и недостатки.** `chat_agent.py` — 6544 строки, `workforce.py` — 6314 строки (монолитные модули, высокая связность). `RolePlaying` ограничен диадой (+ критик), более трёх ролей в одном диалоге нет (вывод по сигнатуре `__init__`). Класс `MetaAgent`, каталог персон `data/` и `camel-ts` отсутствуют. Альфа-версия пакета (`0.2.91a7`).

---

## OpenBMB__AgentVerse — правило симуляции как композиция пяти стратегий

**Уровень доверия:** H

**1. Назначение и стек.** AgentVerse запускает симуляции с множеством агентов (класс, тюрьма, покемоны) и решение задач группой; поведение среды задаётся YAML-конфигом задачи, где перечислены роли и «правило» из пяти стратегий. Python, `requirements.txt`: `pydantic==1.10.7`, `openai==1.1.0`, `langchain==0.0.157`, `gradio`, `fastapi==0.95.1`, `uvicorn`. LLM — реестр `llm_registry` (`agentverse/llms/__init__.py`), базовый класс `BaseLLM` (`agentverse/llms/base.py:19`), реализация `OpenAIChat`; локальные модели — список `LOCAL_LLMS`. Инфраструктура не нужна, LLM API обязателен; интерфейс — Gradio (`agentverse/gui.py`).

**2. Архитектура и структура модулей.** Пакет `agentverse/agentverse/`: `simulation.py` (`Simulation`), `tasksolving.py`, `initialization.py` (загрузка `config.yaml`), `registry.py`, `message.py`; `agents/base.py` (`BaseAgent`), `agents/simulation_agent/conversation.py`, `agents/tasksolving_agent/`; `environments/base.py`, `environments/simulation_env/{basic.py, rules/…}`, `environments/tasksolving_env/rules/`; `memory/`, `output_parser/`, `tasks/{simulation,tasksolving}/<task>/config.yaml`. Реестров семь: для агентов, сред, порядка, видимости, селектора, обновления памяти, описания среды (вывод по `*_registry` в правилах).

**3. Как техника становится компонентом.** Единица поведения — класс-стратегия, зарегистрированный декоратором `@OrderRegistry.register("sequential")`, `@VisibilityRegistry.register("all")`, `@SelectorRegistry.register("basic")`, `@UpdaterRegistry.register("basic")`, `@DescriberRegistry.register("basic")` и т. п. Механизм подмены — `Registry.build(type, **kwargs)` (`registry.py:19`): `SimulationRule.__init__` (`environments/simulation_env/rules/base.py:44`) читает секцию `rule` из `config.yaml` и для каждого слота строит нужный класс. Пять слотов: кто ходит (`order`), кто кого видит (`visibility`), какие сообщения доходят (`selector`), что попадает в память (`updater`), как среда описывает себя агенту (`describer`). Персона — поля `role_description` и `name` агента в YAML, подставляемые в `prompt_template` через `Template(...).safe_substitute({agent_name, env_description, role_description, chat_history})` (`agents/simulation_agent/conversation.py`). Динамическое назначение ролей для решения задач — `TasksolvingRule` (`environments/tasksolving_env/rules/base.py:28`) с ролями `role_assigner`, `decision_maker`, `executor`, `evaluator`; `role_assign()` (`:71`) выбирает состав группы через LLM. Классов `AssignmentStrategy`, `AutoAssignmentStrategy`, `SimulationAgent`, `MessagePool` — **не найдено**.

**4. Публичный API (дословно из кода).**
```python
class Registry(BaseModel)                                                     # agentverse/registry.py:6
    name: str
    entries: Dict = {}
    def register(self, key: str)                                               # agentverse/registry.py:12
    def build(self, type: str, **kwargs)                                       # agentverse/registry.py:19

class SimulationRule(BaseRule)                                                 # agentverse/environments/simulation_env/rules/base.py:32
    order: BaseOrder
    visibility: BaseVisibility
    selector: BaseSelector
    updater: BaseUpdater
    describer: BaseDescriber

def get_next_agent_idx(self, environment) -> List[int]                          # agentverse/environments/simulation_env/rules/order/base.py:12  (class BaseOrder)
def select_message(self, environment, messages: List[Message]) -> List[Message]   # agentverse/environments/simulation_env/rules/selector/base.py:16  (class BaseSelector)
def update_memory(self, environment)                                           # agentverse/environments/simulation_env/rules/updater/base.py:16  (class BaseUpdater)

class BasicEnvironment(BaseEnvironment)                                        # agentverse/environments/simulation_env/basic.py:20
    max_turns: int = 10
    async def step(self) -> List[Message]                                      # agentverse/environments/simulation_env/basic.py:57

class BaseAgent(BaseModel)                                                     # agentverse/agents/base.py:17
    name: str
    role_description: str
    memory: BaseMemory
    receiver: Set[str]
    def step(self, env_description="") -> Message                              # agentverse/agents/base.py:34

class Message(BaseModel)                                                       # agentverse/message.py:7
    content: Any
    sender: str
    receiver: Set[str] = {"all"}

class Simulation                                                                # agentverse/simulation.py:14
    def __init__(self, agents: List[BaseAgent], environment: BaseEnvironment)  # agentverse/simulation.py:14
    @classmethod
    def from_task(cls, task: str, tasks_dir: str)                               # agentverse/simulation.py:20
    def run(self)                                                               # agentverse/simulation.py:41
```
Метода `step()` у `Simulation` нет — используется `next()` (`simulation.py:53`).

**5. Композиция.** Конфиг задачи (`agentverse/tasks/simulation/nlp_classroom_3players/config.yaml`, 73 строки):
```yaml
environment:
  env_type: sim-basic
  max_turns: 10
  rule:
    order: {type: sequential}
    visibility: {type: all}
    selector: {type: basic}
    updater: {type: basic}
    describer: {type: basic}
agents:
  - agent_type: conversation
    name: Professor Micheal
    role_description: "..."
    memory: {memory_type: chat_history}
    llm: {llm_type: gpt-4, model: gpt-4}
```
Шаг среды (`basic.py:57`): `get_next_agent_idx` → `get_env_description` → `asyncio.gather(*[agents[i].astep(...)])` → `select_message` → `update_memory` → `update_visible_agents`.

**6. Можно ли использовать отдельно от фреймворка?** Да, проще всего среди разбранных: `agentverse/registry.py` — 27 строк (pydantic-модель со словарём), а пять базовых стратегий — тонкие абстрактные классы (`get_next_agent_idx`, `update_visible_agents`, `select_message`, `update_memory`, `get_env_description`). Для порта на TS достаточно этих интерфейсов и YAML-схемы `rule`; не переносятся сами агенты (завязаны на `BaseLLM` и pydantic v1).

**7. Интеграция с React + TypeScript + Zustand.** Официального JS/TS SDK нет; каталог `ui/` — шаблон Phaser3 на TypeScript (`package.json` name `phaser3-typescript-project-template`, `typescript ^5.0.3`), без обращений к бэкенду в исходниках `ui/src` (вывод: заглушка). Есть GUI на Gradio и fastapi в зависимостях. Схема «пять стратегий + реестр по строковому ключу» напрямую ложится на Zustand: в сторе хранятся `rule` и `agents`, а JS-реализации стратегий подставляются по `type`.

**8. Требования к модели.** Только текстовая генерация (`llm.generate_response` + `output_parser.parse`), function calling не обязателен; формат ответа контролируется парсером задачи. Модель и температура задаются на каждого агента в `config.yaml`.

**9. Пример использования.** README: `agentverse-simulation --task simulation/nlp_classroom_9players`, `python agentverse_command/main_simulation_gui.py --task simulation/nlp_classroom_9players`; программный вызов — `Simulation.from_task(task, tasks_dir)` затем `simulation.run()`.

**10. Ограничения и недостатки.** Зависимости сильно устарели (`pydantic==1.10.7`, `openai==1.1.0`, `langchain==0.0.157`, `fastapi==0.95.1`). README прямо говорит «We're refactoring the code». Пять слотов правила относятся только к симуляции; для решения задач — отдельный `TasksolvingRule`, т. е. две несовместимые иерархии. Подсказанные `agentverse/frontend/`, `Simulation.step`, `MessagePool`, `AssignmentStrategy` отсутствуют.

## OpenBMB__ChatDev — ChatDev 2.0 (DevAll): роли как YAML-граф узлов с реестром типов

**Уровень доверия:** H

**1. Назначение и стек.** Снята не «классическая» ChatDev, а платформа ChatDev 2.0 / DevAll: сценарий разработки описывается YAML-графом из узлов (промпт, агент-узел, счётчик цикла), исполняется сервером с Websocket-потоком событий и визуально редактируется во фронтенде. README: «Jan 07, 2026 … official release of ChatDev 2.0 (DevAll)»; «The classic ChatDev (v1.x) has been moved to the `chatdev1.0` branch». Пакет `DevAll` 0.1.0, Apache-2.0, Python `>=3.12,<3.13` (`pyproject.toml`); зависимости — `pyyaml`, `openai`, `pydantic==2.12.5`, `fastapi==0.124.0`, `uvicorn`, `websockets`, `mcp`, `fastmcp`, `faiss-cpu`, `mem0ai`, `google-genai`, `networkx`, `tenacity`. Провайдеры — реестр `ProviderRegistry` (`runtime/node/agent/providers/base.py:81`) с зарегистрированными `openai` и `gemini`; в YAML задаются `provider`, `base_url`, `api_key` (через переменные `${BASE_URL}`, `${API_KEY}`). Векторное хранилище — только для памяти `faiss`/`mem0`.

**2. Архитектура и структура модулей.** `entity/` — конфиги узлов (`entity/configs/node/{agent,human,literal,loop_counter,python_runner,subgraph,thinking,tooling,memory}.py`), рёбра (`entity/configs/edge/`), `entity/graph.py`, `entity/messages.py` (`Message` с `MessageRole`: SYSTEM, USER, ASSISTANT, TOOL); `workflow/` — граф и исполнители (`workflow/executor/{dag,parallel,cycle,dynamic_edge}_executor.py`); `runtime/` — ядро: `runtime/node/registry.py`, `runtime/node/builtin_nodes.py`, `runtime/node/executor/{base,agent_executor,factory}.py`, `runtime/node/agent/{providers,memory,thinking,tool,skills}`, `runtime/edge/{conditions,processors}`, `runtime/sdk.py`; `schema_registry/registry.py` — JSON-схемы конфигов для редактора; `server/` — FastAPI-приложение и маршруты; `yaml_instance/*.yaml` — готовые сценарии (`ChatDev_v1.yaml` — 1021 строка, `MACNet_v1.yaml`, `deep_research_v1.yaml`); `yaml_template/design.yaml`; `frontend/` — визуальный редактор.

**3. Как техника становится компонентом.** Персона здесь — не класс, а значение поля `role` в конфиге агент-узла (в `FIELD_SPECS` оно подписано «System Prompt») плюс `provider`/`name` (модель) и списки `tooling`, `thinking`, `memories`, `skills`. Узел нового типа добавляется декоратором `register_node_type(name, config_cls=…, executor_cls=…, capabilities=…)` (`runtime/node/registry.py:46`): реестр связывает строковый `type` из YAML с dataclass-конфигом и классом исполнителя, а `NodeRegistration.build_executor(context, subgraphs=…)` создаёт экземпляр. Поведение подменяется реализацией `NodeExecutor.execute(node, inputs)`: для агента — `AgentNodeExecutor` (`runtime/node/executor/agent_executor.py:43`) с перехватываемыми этапами `_build_system_prompt` (`:261`), `_apply_pre_generation_thinking` (`:456`), `_apply_memory_retrieval` (`:504`), `_handle_tool_calls` (`:563`). Когнитивные режимы — свой реестр: `register_thinking_mode("reflection", config_cls=ReflectionThinkingConfig, manager_cls=SelfReflectionThinkingManager)` в `builtin_thinking.py`, диспетчер `ThinkingManagerFactory.get_thinking_manager`; хранилища памяти — `"simple"`, `"file"`, `"blackboard"`, `"mem0"`. Условия и обработчики рёбер — свои реестры в `runtime/edge/`. Роли CEO, Programmer, Code Reviewer, Test Designer в `ChatDev_v1.yaml` — комбинация literal-узла с текстом и агент-узла; циклы — `loop_counter`. Наследования `Phase`/`ChatChain` здесь нет. Файлов `chatdev/`, `phase.py`, `chain.py`, `chat_env.py`, `communicator.py`, `CompanyConfig/phase_config.json`, `role_config.json` — **не найдено**.

**4. Публичный API (дословно из кода).**
```python
node_registry = Registry("node_type")                                         # runtime/node/registry.py:10
def register_node_type(name: str, *, config_cls, executor_cls, capabilities=None, executor_factory=None, summary=None)   # runtime/node/registry.py:46
def get_node_registration(name: str) -> NodeRegistration                      # runtime/node/registry.py:70

class NodeExecutor(ABC)                                                       # runtime/node/executor/base.py:63
    def execute(self, node: Node, inputs: List[Message]) -> List[Message]    # runtime/node/executor/base.py:78
class AgentNodeExecutor(NodeExecutor)                                         # runtime/node/executor/agent_executor.py:43

@dataclass
class AgentConfig(BaseConfig)                                                 # entity/configs/node/agent.py:323
    provider: str
    name: str            # модель
    role: str | None     # системный промпт
    params: Dict
    tooling: List[ToolingConfig]
    thinking: ThinkingConfig | None
    memories: List[MemoryAttachmentConfig]

class ProviderRegistry                                                       # runtime/node/agent/providers/base.py:81
    def register(cls, name, provider_class, *, label=None, summary=None)     # (classmethod)

app = FastAPI(title="DevAll Workflow Server", version="1.0.0")                # server/app.py:7
@router.websocket("/ws")                                                      # server/routes/websocket.py:10
@router.post("/api/workflow/execute")                                         # server/routes/execute.py:14
def run_workflow(yaml_file, *, task_prompt, attachments=None, session_name=None, fn_module=None, variables=None, log_level=None) -> WorkflowRunResult   # runtime/sdk.py:75
```

**5. Композиция.** Узлы соединяются рёбрами `EdgeLink(target, config, trigger=True, condition="true", carry_data=True, keep_message, clear_context, …)` (`entity/configs/node/node.py:38`); условие ребра — выражение, обработчик — `process_config`/`payload_processor`. Фрагмент `yaml_instance/ChatDev_v1.yaml`:
```yaml
nodes:
  - id: programmer
    type: agent
    config:
      name: gpt-4o
      provider: openai
      base_url: ${BASE_URL}
      api_key: ${API_KEY}
      role: |-
        ${COMMON_PROMPT}
        You are Programmer ...
      tooling:
        - type: function
          config: { tools: [{ name: "uv_related:All" }] }
edges:
  - { from: ceo, to: programmer, trigger: true, condition: "true" }
```
(Структура передана по прочитанному файлу; идентификаторы узлов сокращены.) Исполнение: `run_workflow()` строит граф, `NodeExecutorFactory.create_executor(node_type, context, subgraphs)` берёт исполнителей из реестра, поток событий идёт в `/ws`.

**6. Можно ли использовать отдельно от фреймворка?** Схема переносима, код — нет: `AgentConfig`, `AgentNodeExecutor`, реестры режимов мышления и памяти завязаны на `ExecutionContext`, менеджеры инструментов, логирования и памяти. Отдельно переносимы YAML-формат «узел с `role`/`provider`/`tooling`/`thinking`» и идея `register_node_type` (вывод).

**7. Интеграция с React + TypeScript + Zustand.** Из всех проектов у ChatDev 2.0 самый готовый транспорт: FastAPI-сервер, `POST /api/workflow/execute`, Websocket `/ws`, CRUD сценариев `/api/workflows…`, роутер JSON-схем конфигов (`server/routes/config_schema_router.py`) — на этом можно строить React-редактор. Штатный фронтенд — Vue 3 (`frontend/package.json`: name `devall`, `vue ^3.5.22`, `@vue-flow/core`, `vite ^7.1.7`), а не React. В Zustand естественно ложится граф `nodes`/`edges` и поток событий из `/ws`; теряется исполнение Python-узлов и локальные инструменты (`uv_related`).

**8. Требования к модели.** Function calling — основной режим агент-узла (`_handle_tool_calls`); несколько моделей/провайдеров в одном графе допустимы; strict JSON не обязателен; эмбеддинги — только для памяти `faiss`/`mem0`.

**9. Пример использования.** CLI `run.py` и `runtime/sdk.py:75` `run_workflow(yaml_file, task_prompt=…)`; визуально — `frontend/`. Конфиг выше — `yaml_instance/ChatDev_v1.yaml`.

**10. Ограничения и недостатки.** Версия 0.1.0, Python ровно 3.12; всего два провайдера (`openai`, `gemini`). Промпты ролей и `${COMMON_PROMPT}` зашиты в YAML-инстансы. Исходники классической ChatDev (фазы, `ChatChain`, `role_config.json`) в этой ветке отсутствуют — для их разбора нужна ветка `chatdev1.0` (в репозитории отсутствует).

---

## microsoft__autogen — агент с `description` + `handoffs`, команды на runtime с подписками

**Уровень доверия:** H

**1. Назначение и стек.** AutoGen 0.7.x (пакеты `autogen-agentchat`, `autogen-core`, `autogen-ext`): высокоуровневый слой AgentChat (агенты, команды, условия завершения) над актёрским runtime (агенты, темы, подписки). Python ≥3.10; есть .NET-реализация в `dotnet/src/`. Провайдеры — в `autogen-ext`: `models/{anthropic,azure,llama_cpp,ollama,openai,replay,semantic_kernel}`(`python/packages/autogen-ext/src/autogen_ext/models/`). БД не нужна; для distributed-режима — gRPC (`runtimes/grpc`). Статус: README помечен «Archived», «Project archived and no longer maintained» (`README.md:19-21`); причина — переход в Microsoft Agent Framework, «New users should start with Microsoft Agent Framework» (`README.md:29`). Дата архивации в README не указана — **не найдено**.

**2. Архитектура и структура модулей.** `python/packages/autogen-core/src/autogen_core/` — `_base_agent.py` (`BaseAgent`), `_routed_agent.py` (`RoutedAgent`, декораторы `message_handler`, `event`, `rpc`), `_subscription.py` / `_type_subscription.py` / `_default_subscription.py`, `_component_config.py` (сериализация компонентов), `_single_threaded_agent_runtime.py`, `tools/`. `python/packages/autogen-agentchat/src/autogen_agentchat/` — `agents/` (`AssistantAgent`, `UserProxyAgent`, `SocietyOfMindAgent`, `CodeExecutorAgent`, `MessageFilterAgent`), `teams/_group_chat/` (`RoundRobinGroupChat`, `SelectorGroupChat`, `Swarm`, `GraphFlow`/`DiGraphBuilder`, `_magentic_one/`), `conditions/_terminations.py`, `messages.py`, `tools/{_agent,_task_runner_tool,_team}.py`, `ui/_console.py`. `python/packages/autogen-ext/` — `agents/{web_surfer,file_surfer,magentic_one,openai,azure,video_surfer}`, `code_executors/`, `tools/{azure,code_execution,graphrag,http,langchain,mcp,semantic_kernel}`, `runtimes/grpc`, `memory/`, `experimental/task_centric_memory`.

**3. Как техника становится компонентом.** (а) Персона — параметры конструктора: `name`, `description` (по нему `SelectorGroupChat` выбираает говорящего), `system_message`, `tools`; готовые «эксперты» — `MultimodalWebSurfer`, `FileSurfer`, `MagenticOneCoderAgent`. (б) Handoff — объект `Handoff(target, description, message)`, превращаемый в инструмент: `Handoff.handoff_tool` (`base/_handoff.py:51`) возвращает `FunctionTool` с именем `transfer_to_{target}`; `Swarm` перехватывает вызов и передаёт ход. (в) Подписки — `TypeSubscription(topic_type, agent_type)` и `DefaultSubscription(agent_type)`: runtime доставляет сообщение по совпадению темы, а внутри агента — по типу аннотации обработчика `@message_handler`. (г) Оркестрация — класс `Team` с `termination_condition`; условия комбинируются операторами `&` / `|`. (д) Сериализация — `ComponentBase` с `dump_component()` / `load_component()`: команду можно сохранить в JSON/YAML. Каталогов `task-centric/`, `magentic_one_utils/` — **не найдено**.

**4. Публичный API (дословно из кода).**
```python
class Handoff(BaseModel)                                                      # autogen_agentchat/base/_handoff.py:12
    target: str
    description: str = ""
    name: str = ""
    message: str = ""
    @property
    def handoff_tool(self) -> BaseTool[BaseModel, BaseModel]                  # autogen_agentchat/base/_handoff.py:51

class TerminationCondition(ABC, ComponentBase[BaseModel])                     # autogen_agentchat/base/_termination.py:15
    async def __call__(self, messages: Sequence[BaseAgentEvent | BaseChatMessage]) -> StopMessage | None   # :59
    def __and__(self, other) -> TerminationCondition                           # autogen_agentchat/base/_termination.py:79
    def __or__(self, other) -> TerminationCondition                            # autogen_agentchat/base/_termination.py:83

def __init__(self, name: str, model_client: ChatCompletionClient, *, tools: List[BaseTool[Any, Any] | Callable[..., Any] | Callable[..., Awaitable[Any]]] | None = None, workbench=None, handoffs: List[HandoffBase | str] | None = None, model_context: ChatCompletionContext | None = None, description: str = "An agent that provides assistance with ability to use tools.", system_message: str | None = "You are a helpful AI assistant. Solve tasks using your tools. Reply with TERMINATE when the task has been completed.", ...)   # autogen_agentchat/agents/_assistant_agent.py:724  (class AssistantAgent)

def __init__(self, participants: List[ChatAgent | Team], model_client: ChatCompletionClient, *, name: str | None = None, termination_condition: TerminationCondition | None = None, max_turns: int | None = None, selector_prompt: str = "...", allow_repeated_speaker: bool = False, max_selector_attempts: int = 3, selector_func: Optional[SelectorFuncType] = None, candidate_func: Optional[CandidateFuncType] = None, ...)   # autogen_agentchat/teams/_group_chat/_selector_group_chat.py:597  (class SelectorGroupChat)

def __init__(self, participants: List[ChatAgent], graph: DiGraph, *, name: str | None = None, description: str | None = None, termination_condition: TerminationCondition | None = None, max_turns: int | None = None, runtime: AgentRuntime | None = None, custom_message_types: List[type[BaseAgentEvent | BaseChatMessage]] | None = None) -> None   # autogen_agentchat/teams/_group_chat/_graph/_digraph_group_chat.py:783  (class GraphFlow)

def add_node(self, agent: ChatAgent, activation: Literal["all", "any"] = "all") -> "DiGraphBuilder"   # autogen_agentchat/teams/_group_chat/_graph/_graph_builder.py:104
def add_conditional_edges(self, ...)                                           # autogen_agentchat/teams/_group_chat/_graph/_graph_builder.py:156

class TypeSubscription(Subscription)                                           # autogen_core/_type_subscription.py:10
    def __init__(self, topic_type: str, agent_type: str | AgentType, id: str | None = None)   # autogen_core/_type_subscription.py:10
class DefaultSubscription(TypeSubscription)                                    # autogen_core/_default_subscription.py:10
def message_handler(func=None, *, strict: bool = True, match: None | Callable[[ReceivesT, MessageContext], bool] = None)   # autogen_core/_routed_agent.py:56
def __init__(self, func: Callable[..., Any], description: str, name: str | None = None, global_imports: Sequence[Import] = [], strict: bool = False)   # autogen_core/tools/_function_tool.py:88  (class FunctionTool)
```
Параметра `custom_speaker_selection` и функции `run_factory` — **не найдено** (реальные имена — `selector_func`, `candidate_func`; методы `BaseGroupChat.run` `:247` и `run_stream` `:351`).

**5. Композиция.** README, раздел «Multi-Agent Orchestration» (строки ~114–153): эксперты оборачиваются в `AgentTool` и становятся инструментами общего ассистента — роли назначаются динамически через вызов инструмента.
```python
math_agent = AssistantAgent("math_expert", model_client=model_client,
    system_message="You are a math expert.", description="A math expert assistant.")
math_agent_tool = AgentTool(math_agent, return_value_as_last_message=True)
agent = AssistantAgent("assistant",
    system_message="You are a general assistant. Use expert tools when needed.",
    model_client=model_client, tools=[math_agent_tool, chemistry_agent_tool], max_tool_iterations=10)
await Console(agent.run_stream(task="What is the integral of x^2?"))
```
Другие схемы: `Swarm` (передача хода через handoff-инструменты), `SelectorGroupChat` (LLM-«режиссёр» по `selector_prompt`), `GraphFlow` + `DiGraphBuilder` (направленный граф с условными рёбрами), `MagenticOneGroupChat` (оркестратор `MagenticOneOrchestrator` с «task ledger» и «progress ledger», промпты в `teams/_group_chat/_magentic_one/_prompts.py`), `SocietyOfMindAgent` (команда как один агент).

**6. Можно ли использовать отдельно от фреймворка?** Частично: `Handoff` → `FunctionTool` и условия завершения с `&`/`|` (`base/_handoff.py`, `base/_termination.py`, `conditions/_terminations.py`) — маленькие самостоятельные единицы, но зависят от `BaseTool`, `Component` и pydantic. Команды и runtime вынести нельзя без `autogen-core` целиком.

**7. Интеграция с React + TypeScript + Zustand.** Официального TypeScript/JS SDK — **не найдено**: единственные `package.json`/`*.ts` относятся к UI AutoGen Studio (`python/packages/autogen-studio/frontend/`). Есть потоковая передача событий: `run_stream()` выдаёт `BaseAgentEvent | BaseChatMessage | TaskResult`, а `UserProxyAgent` реализует ввод человека через `UserInputRequestedEvent`. Реалистичный путь — sidecar на Python с пересылкой событий в браузер (WebSocket) и хранением списка агентов/команд/состояния завершения в Zustand. Поскольку проект архивирован, для нового кода это только источник паттернов (вывод).

**8. Требования к модели.** Function calling обязателен для инструментов, handoff и `Swarm`/`SelectorGroupChat`; несколько моделей допустимы (у каждой команды/агента свой `model_client`); strict-режим инструмента включается флагом `strict=True` у handoff-инструмента.

**9. Пример использования.** Базовый (README, строки ~60–69): `model_client = OpenAIChatCompletionClient(model="gpt-4.1")`, `agent = AssistantAgent("assistant", model_client=model_client)`, `print(await agent.run(task="Say 'Hello World!'"))`. Оркестрация — фрагмент пункта 5.

**10. Ограничения и недостатки.** Проект архивирован, обновлений и исправлений безопасности не будет; README сам не рекомендует производственное использование (`README.md:25`). Два языка реализации (Python и .NET) удваивают поверхность поддержки. Magentic One и веб-агенты (`MultimodalWebSurfer`) требуют Playwright/браузера. Зашитые английские промпты (`selector_prompt`, системные сообщения по умолчанию).

## microsoft/agent-framework — оркестрации (Handoff, GroupChat, Magentic) поверх типизированного графа

**Уровень доверия:** H

**1. Назначение и стек.** Microsoft Agent Framework (MAF) — приёмник AutoGen: «open, multi-language framework for building production-grade AI agents and multi-agent workflows in .NET and Python» (`README.md`); Go SDK вынесен в отдельный репозиторий. Пакет `agent-framework-core` версии 1.27.0, MIT, Python `>=3.11` (`python/packages/core/pyproject.toml`); зависимости — `msgspec`, `pydantic`, `typing-extensions`, `opentelemetry-api`, `pyyaml`, `python-dotenv`. Оркестрации — отдельный пакет `agent-framework-orchestrations` (`python/packages/orchestrations/`). Провайдеры — отдельные пакеты `python/packages/{openai,anthropic,azure,ollama,gemini,mistral,bedrock,nvidia,cohere,…}`. БД не нужна; чекпойнты — через `CheckpointStorage`.

**2. Архитектура и структура модулей.** `python/packages/core/agent_framework/`: `_agents.py` (`BaseAgent`, `Agent`), `_types.py` (`Message`, `Content`, `ChatResponse`, `AgentResponse`), `_tools.py` (`FunctionTool`, декоратор `tool`), `_middleware.py` (`AgentMiddleware`, `FunctionMiddleware`, `ChatMiddleware`), `_workflows/` (`_executor.py`, `_events.py`, `_workflow_context.py`, `_workflow_builder.py`, `_workflow.py`, `_functional.py`, `_agent.py`, `_request_info_mixin.py`), `_sessions.py`, `_mcp.py`, `_skills.py`, `declarative/`, `ag_ui/`. `python/packages/orchestrations/agent_framework_orchestrations/`: `_sequential.py`, `_concurrent.py`, `_group_chat.py`, `_handoff.py`, `_magentic.py`, `_base_group_chat_orchestrator.py`. Каталоги верхнего уровня: `dotnet/src/` (C#), `declarative-agents/{agent-samples,workflow-samples}`, `go/`, `skills/`.

**3. Как техника становится компонентом.** Базовая единица — `Executor` с методами, помеченными `@handler(input=…, output=…, workflow_output=…)`: маршрутизация идёт по типам аннотаций, а `WorkflowContext.send_message(message, target_id)` отправляет данные дальше по ребру. Роли-персоны — `Agent(client, instructions, name, description, tools, middleware)`: `description` используется оркестратором при выборе говорящего. Handoff реализован как инструмент: `HandoffAgentExecutor._create_handoff_tool` (`_handoff.py:397`) создаёт `@tool(name="handoff_to_<id>", approval_mode="never_require")` с пустым телом, а `_AutoHandoffMiddleware(FunctionMiddleware)` (`:142`) перехватывает вызов и превращает его в событие `HandoffSentEvent`. Выбор говорящего — функция `selection_func: GroupChatSelectionFunction` (`Callable[[GroupChatState], Awaitable[str] | str]`, `_group_chat.py:96`) либо LLM-оркестратор `AgentBasedGroupChatOrchestrator`. Magentic — `StandardMagenticManager` с журналом прогресса `MagenticProgressLedger` (`_magentic.py:310`). Человек в цикле — `ctx.request_info(request_data, response_type)` → `WorkflowEvent.request_info(...)`, ответ возвращается через `Workflow.run(...)` и `@response_handler`.

**4. Публичный API (дословно из кода).**
```python
class Executor(RequestInfoMixin, DictConvertible)                            # _workflows/_executor.py:36
    def __init__(self, id: str, *, type: str | None = None, type_: str | None = None, defer_discovery: bool = False, **_: Any) -> None   # _workflows/_executor.py:179
def handler(func=None, *, input: type | types.UnionType | str | None = None, output: type | types.UnionType | str | None = None, workflow_output: type | types.UnionType | str | None = None)   # _workflows/_executor.py:588

class WorkflowContext(Generic[OutT, W_OutT])                                 # _workflows/_workflow_context.py:218
    async def send_message(self, message: OutT, target_id: str | None = None) -> None   # :319
    async def yield_output(self, output: W_OutT) -> None                     # :351
    async def request_info(self, request_data: object, response_type: type, *, request_id: str | None = None) -> None   # :404

class WorkflowEvent(Generic[DataT])                                          # _workflows/_events.py:171
class WorkflowBuilder                                                        # _workflows/_workflow_builder.py:48
    def add_edge(self, source: Executor | SupportsAgentRun, target: Executor | SupportsAgentRun, condition: EdgeCondition | None = None) -> Self   # :227
    def build(self) -> Workflow                                              # :728
class Workflow(DictConvertible)                                              # _workflows/_workflow.py:248

def __init__(self, client: SupportsChatGetResponse[OptionsCoT], instructions: str | None = None, *, id: str | None = None, name: str | None = None, description: str | None = None, tools: ToolTypes | Callable[..., Any] | Sequence[ToolTypes | Callable[..., Any]] | None = None, default_options: OptionsCoT | None = None, context_providers: Sequence[ContextProvider] | None = None, middleware: Sequence[MiddlewareTypes] | None = None, ...) -> None   # _agents.py:2256  (class Agent)
def __init__(self, role: RoleLiteral | str, contents: Sequence[Content | str | Mapping[str, Any]] | None = None, *, author_name: str | None = None, message_id: str | None = None, additional_properties: MutableMapping[str, Any] | None = None, raw_representation: Any | None = None) -> None   # _types.py:2433  (class Message)

class HandoffConfiguration                                                  # orchestrations/_handoff.py:93
    def __init__(self, *, target: str | SupportsAgentRun, description: str | None = None) -> None   # orchestrations/_handoff.py:104
def get_handoff_tool_name(target_id: str) -> str                              # orchestrations/_handoff.py:130
class HandoffBuilder                                                         # orchestrations/_handoff.py:643
    def add_handoff(self, source: Agent, targets: Sequence[Agent], *, description: str | None = None) -> "HandoffBuilder"   # :791
    def build(self) -> Workflow                                              # :1038
TerminationCondition: TypeAlias = Callablelist[Message, bool | Awaitable[bool]]   # orchestrations/_base_group_chat_orchestrator.py:58
GroupChatSelectionFunction = Callable[[GroupChatState], Awaitable[str] | str]  # orchestrations/_group_chat.py:96
```
Пути в блоке даны относительно `python/packages/core/agent_framework/` (кроме помеченных `orchestrations/` — относительно `python/packages/orchestrations/agent_framework_orchestrations/`).

**5. Композиция.** `python/samples/03-workflows/orchestrations/handoff_simple.py`:
```python
from agent_framework import Agent, Message, tool
from agent_framework.orchestrations import HandoffAgentUserRequest, HandoffBuilder

triage_agent = Agent(client=client, instructions="You are frontline support triage. ...", name="triage_agent")
refund_agent = Agent(client=client, instructions="You process refund requests.", name="refund_agent", tools=[process_refund])
# далее: HandoffBuilder(...).participants([...]).add_handoff(triage_agent, [refund_agent, order_agent, return_agent])
```
Общий вид: `WorkflowBuilder(start_executor=…)` → `add_edge(source, target, condition)` / `add_chain(executors)` / `add_fan_out_edges` / `add_switch_case_edge_group` → `build()` → `workflow.run(message)`; результат `WorkflowRunResult(list[WorkflowEvent])` с `get_outputs()`, `get_final_state()`.

**6. Можно ли использовать отдельно от фреймворка?** Нет: `Executor`, `Agent`, оркестрации связаны через `WorkflowContext`, `SupportsAgentRun`, `ChatClient`, сериализацию msgspec. Переносимы как паттерны: (1) handoff-инструмент с пустым телом и перехват middleware; (2) `selection_func` как чистая функция `state → имя говорящего`; (3) запрос данных извне (`request_info`/`response_handler`); (4) ролевой `description` агента как вход для селектора (вывод).

**7. Интеграция с React + TypeScript + Zustand.** Официального TypeScript SDK **не найдено**: `package.json` есть только у DevUI (`python/packages/devui/frontend/package.json`: `react ^19.3.1`, `typescript 5.9.3`, `vite ^8.3.4`) и у трёх демонстрационных фронтендов (`python/samples/05-end-to-end/{chatkit-integration,ag_ui_single_agent,ag_ui_workflow_handoff}/frontend`). Для связи с браузером служат протоколы AG-UI (модуль `ag_ui/` в core, пакет `agent-framework-ag-ui`), A2A (`a2a/`), MCP-hosting, Responses; `Workflow.to_json()` (`_workflow.py:469`) даёт сериализацию графа. Реалистичный путь — Python sidecar с AG-UI, Zustand хранит `WorkflowEvent`-ленту и список участников.

**8. Требования к модели.** Function calling нужен для инструментов, handoff и инструментов оркестратора; несколько моделей допустимы (у каждого `Agent` свой `client`); строгий JSON не обязателен; эмбеддинги — только в пакетах векторных хранилищ.

**9. Пример использования.** Сэмпл выше (`python/samples/03-workflows/orchestrations/handoff_simple.py`); другие сэмплы оркестраций — тот же каталог (`handoff_autonomous.py`, `handoff_with_tool_approval_checkpoint_resume.py`).
**10. Ограничения и недостатки.** Быстрое развитие и частые переименования (в `orchestrations/__init__.py` объекты лениво реэкспортируются из отдельного пакета, без него — `ModuleNotFoundError`). Пакеты провайдеров и хостинга привязывают к экосистеме Azure/Foundry (сэмпл `handoff_simple.py` требует `FOUNDRY_PROJECT_ENDPOINT`). Базовые абстракции (`_agents.py` > 2700 строк, `_types.py` > 5700 строк) тяжело портировать целиком.

---

## stanford-oval__storm — генерация «перспектив» и экспертных персон поверх DSPy

**Уровень доверия:** H

**1. Назначение и стек.** STORM пишет энциклопедические статьи: сначала многоперспективный диалог «писатель ↔ эксперт» собирает источники, затем генерируются план и текст; Co-STORM добавляет модератора, симулированного пользователя и mind-map. Пакет `knowledge-storm` 1.1.1, Python `>=3.10` (`setup.py:18-19,36`); `requirements.txt`: `dspy_ai==2.4.9`, `litellm`, `wikipedia`, `sentence-transformers`, `qdrant-client`, `langchain-qdrant`, `trafilatura`, `diskcache`. Модели (`knowledge_storm/lm.py`): `LitellmModel`, `OpenAIModel`, `AzureOpenAIModel`, `ClaudeModel`, `GroqModel`, `GoogleModel`, `VLLMClient`, `OllamaClient`, `TogetherClient`, `TGIClient`, `DeepSeekModel`. Поиск (`rm.py`): `YouRM`, `BingSearch`, `VectorRM`, `SerperRM`, `BraveRM`, `SearXNG`, `DuckDuckGoSearchRM`, `TavilySearchRM`, `GoogleSearch`, `AzureAISearch`. Нужен внешний поисковый API; Qdrant/эмбеддинги — только для `VectorRM`.

**2. Архитектура и структура модулей.** `knowledge_storm/interface.py` — абстракции `Agent`, `Engine`, `LMConfigs`, `KnowledgeCurationModule`, `OutlineGenerationModule`, `ArticleGenerationModule`, `ArticlePolishingModule`, `Retriever`, `InformationTable`; `storm_wiki/engine.py` — `STORMWikiLMConfigs`, `STORMWikiRunnerArguments`, `STORMWikiRunner`; `storm_wiki/modules/` — `knowledge_curation.py`, `persona_generator.py`, `outline_generation.py`, `article_generation.py`, `article_polish.py`; `collaborative_storm/engine.py` — `CollaborativeStormLMConfigs`, `DiscourseManager`, `CoStormRunner`; `collaborative_storm/modules/` — `co_storm_agents.py`, `expert_generation.py`, `simulate_user.py`, `warmstart_hierarchical_chat.py`; `frontend/demo_light/` — Streamlit-демо.

**3. Как техника становится компонентом.** Персона — строка на естественном языке, полученная от LLM: `dspy.Signature GenPersona` (`persona_generator.py:56`) по теме и планам родственных страниц Википедии выдаёт список «редакторов» с описаниями; `StormPersonaGenerator.generate_persona(topic, max_num_persona)` (`:134`) добавляет базовую персону «Basic fact writer». Перспектива вводится в вопрос через поле `persona` сигнатуры `AskQuestionWithPersona` (`knowledge_curation.py:139`), а диалог для каждой персоны идёт отдельным потоком (`_run_conversation`, `:286`). В Co-STORM роли — подклассы `Agent` (`CoStormExpert`, `SimulatedUser`, `Moderator`, `PureRAGAgent`), а кто говорит дальше, решает `DiscourseManager.get_next_turn_policy(...) -> TurnPolicySpec` (`engine.py:461`) с флагами `should_update_experts_list`, `should_reorganize_knowledge_base`, `should_polish_utterance`; новых экспертов порождает `GenerateExpertModule` (`expert_generation.py:43`). Подсказанные файлы `storm_wiki_engine.py`, `collab_enum.py`, `information_retrieval.py` — **не найдено**.

**4. Публичный API (дословно из кода).**
```python
class Agent(ABC)                                                            # knowledge_storm/interface.py:565
    def __init__(self, topic: str, role_name: str, role_description: str)   # knowledge_storm/interface.py:590
    def get_role_description(self)                                           # возвращает f"{self.role_name}: {self.role_description}"
    @abstractmethod
    def generate_utterance(self, knowledge_base: KnowledgeBase, conversation_history: List[ConversationTurn], logging_wrapper: "LoggingWrapper", **kwargs)   # knowledge_storm/interface.py

class GenPersona(dspy.Signature)                                             # knowledge_storm/storm_wiki/modules/persona_generator.py:56
    topic = dspy.InputField(prefix="Topic of interest:", format=str)
    examples = dspy.InputField(prefix="Wiki page outlines of related topics for inspiration:\n", format=str)
    personas = dspy.OutputField(format=str)

class StormPersonaGenerator                                                  # knowledge_storm/storm_wiki/modules/persona_generator.py:114
    def __init__(self, engine: Union[dspy.dsp.LM, dspy.dsp.HFModel])        # :131
    def generate_persona(self, topic: str, max_num_persona: int = 3) -> List[str]   # :134

class AskQuestionWithPersona(dspy.Signature)                                 # knowledge_storm/storm_wiki/modules/knowledge_curation.py:139
class TopicExpert(dspy.Module)                                               # knowledge_storm/storm_wiki/modules/knowledge_curation.py:181
    def __init__(self, engine: Union[dspy.dsp.LM, dspy.dsp.HFModel], max_search_queries: int, search_top_k: int, retriever: Retriever)   # :189
class StormKnowledgeCurationModule(KnowledgeCurationModule)                  # knowledge_storm/storm_wiki/modules/knowledge_curation.py:247

class STORMWikiLMConfigs(LMConfigs)                                          # knowledge_storm/storm_wiki/engine.py:21
    conv_simulator_lm = None; question_asker_lm = None; outline_gen_lm = None; article_gen_lm = None; article_polish_lm = None
class STORMWikiRunner(Engine)                                                # knowledge_storm/storm_wiki/engine.py:171
    def __init__(self, args: STORMWikiRunnerArguments, lm_configs: STORMWikiLMConfigs, rm)   # :174
    def run(self, topic: str, ground_truth_url: str = "", do_research: bool = True, do_generate_outline: bool = True, do_generate_article: bool = True, do_polish_article: bool = True, remove_duplicate: bool = False, callback_handler: BaseCallbackHandler = BaseCallbackHandler())   # :341

class TurnPolicySpec                                                         # knowledge_storm/collaborative_storm/engine.py:294
    should_reorganize_knowledge_base: bool = False
    should_update_experts_list: bool = False
    should_polish_utterance: bool = False
    agent: Agent = None
    def get_next_turn_policy(self, conversation_history: List[ConversationTurn], dry_run=False, simulate_user=False, simulate_user_intent: str = None) -> TurnPolicySpec   # knowledge_storm/collaborative_storm/engine.py:461  (class DiscourseManager)
```

**5. Композиция.** `STORMWikiRunner.__init__` (`storm_wiki/engine.py:174`) собирает конвейер: `Retriever(rm, max_thread)` → `StormPersonaGenerator(lm_configs.question_asker_lm)` → `StormKnowledgeCurationModule(...)` (внутри `ConvSimulator`: `TopicExpert` отвечает с поиском, вопрос задаёт `AskQuestionWithPersona`) → модули плана и статьи. Пять слотов `LMConfigs` позволяют ставить разные модели на симуляцию диалога, вопросы, план, генерацию и полировку; `LMConfigs.init_check()` предупреждает о незаполненных `*_lm`.

**6. Можно ли использовать отдельно от фреймворка?** Да: `persona_generator.py` и сигнатуры `AskQuestionWithPersona`/`TopicExpert` зависят только от DSPy и `Retriever`. Схема «список перспектив → параллельные интервью → таблица фактов» переносится на TS без DSPy, если заменить `dspy.Signature` на шаблон промпта (вывод).

**7. Интеграция с React + TypeScript + Zustand.** TypeScript SDK и HTTP-сервера нет: `frontend/demo_light/` — Streamlit-приложение (`storm.py`, `stoc.py`, `demo_util.py`), `package.json` отсутствует. Реалистичный путь — sidecar с сохранением `conversation_log.json` и статусами этапов (`do_research`, `do_generate_outline`, …) в Zustand; потеряется кэширование DSPy и callbacks.

**8. Требования к модели.** Нужен только текстовый вывод; function calling и logprobs не используются. Разные модели для разных слотов поощряются; в `init_openai_model` по умолчанию `gpt-4o-mini-2024-07-18` для диалога и вопросов (`engine.py:62-66`). Эмбеддинги — только при `VectorRM`.

**9. Пример использования.** Конструктор и запуск — `knowledge_storm/storm_wiki/engine.py:174-362`: `STORMWikiRunner(args, lm_configs, rm).run(topic=...)`; демонстрация — `frontend/demo_light/storm.py` (содержимое не читалось).

**10. Ограничения и недостатки.** Персоны — только строки без идентификаторов и истории; жёсткая привязка к `dspy_ai==2.4.9`. Промпты зашиты в docstring сигнатур. Диалог ограничен `max_conv_turn=3` и `max_perspective=3` по умолчанию. Конвейер заточен под статьи Википедии.

---

## openai/swarm — `Agent` и handoff как возврат агента из функции

**Уровень доверия:** H

**1. Назначение и стек.** Swarm — учебная (experimental, educational) библиотека клиентской оркестрации: `Agent` с инструкциями и функциями, передача разговора между агентами. README: «Swarm is now replaced by the OpenAI Agents SDK» (`README.md:6`). Пакет `swarm` 0.1.0 (`setup.cfg`), Python; зависимости в этом проходе не проверялись; хранит состояние только в `context_variables` между вызовами.

**2. Архитектура и структура модулей.** `swarm/core.py` (`Swarm`), `swarm/types.py` (`Agent`, `Response`, `Result`), `swarm/util.py` (`function_to_json`, `merge_chunk`), `swarm/repl/repl.py` (демо-REPL), `examples/`, `tests/`. Файла `swarm/repl.py` нет — **не найдено** (реальный путь `swarm/repl/repl.py`).

**3. Как техника становится компонентом.** Роль — pydantic-модель `Agent(name, model, instructions, functions, tool_choice, parallel_tool_calls)`; `instructions` может быть функцией, получающей `context_variables`. Handoff не имеет отдельного класса: если функция возвращает объект `Agent`, `Swarm.handle_tool_calls` делает его активным, заменяя системный промпт, история сохраняется (README:167, 279). Поведение подменяется набором `functions` агента.

**4. Публичный API (дословно из кода).**
```python
class Agent(BaseModel)                                                       # swarm/types.py:14
    name: str = "Agent"
    model: str = "gpt-4o"
    instructions: Union[str, Callable[[], str]] = "You are a helpful agent."
    functions: List[AgentFunction] = []
    tool_choice: str = None
    parallel_tool_calls: bool = True
class Result(BaseModel)                                                      # swarm/types.py:29
    value: str = ""
    agent: Optional[Agent] = None
    context_variables: dict = {}
class Swarm                                                                  # swarm/core.py:26
    def __init__(self, client=None)                                          # swarm/core.py:27
    def handle_tool_calls(self, tool_calls: List[ChatCompletionMessageToolCall], functions: List[AgentFunction], context_variables: dict, debug: bool) -> Response   # swarm/core.py:89
    def run_and_stream(...)                                                  # swarm/core.py:139
    def run(self, agent: Agent, messages: List, context_variables: dict = {}, model_override: str = None, stream: bool = False, debug: bool = False, max_turns: int = float("inf"), execute_tools: bool = True) -> Response   # swarm/core.py:231
def function_to_json(func) -> dict                                           # swarm/util.py:31
```

**5. Композиция.** Цикл из README (строки ~119–124): «1. Get a completion from the current Agent; 2. Execute tool calls and append results; 3. Switch Agent if necessary; 4. Update context variables, if necessary; 5. If no new function calls, return».

**6. Можно ли использовать отдельно от фреймворка?** Да, это самый переносимый проект: ядро — один файл `core.py`, типы — `types.py`. Порт на TS сводится к `Agent`, `Result` и циклу «completion → tool calls → смена агента».

**7. Интеграция с React + TypeScript + Zustand.** SDK нет; проект сам «клиентский» и почти не имеет серверной части, поэтому портируется напрямую: `Agent` → тип, `context_variables` → срез Zustand, `stream=True` даёт поток чанков.

**8. Требования к модели.** OpenAI Chat Completions с tool calling (схемы функций строятся через `function_to_json` из сигнатуры Python); строгий JSON не нужен.

**9. Пример использования.** README (строки ~107–110): `from swarm import Swarm` → `client = Swarm()` → `client.run(agent=…, messages=[…])`.

**10. Ограничения и недостатки.** Проект официально заменён Agents SDK и не развивается; функции должны быть Python-функциями (схемы из аннотаций); state не хранится; «If an Agent calls multiple functions to hand-off to an Agent, only the last handoff function will be used» (README:279).

---

## google-deepmind/concordia — агент как набор компонентов с хуками `pre_act` / `post_act`

**Уровень доверия:** H

**1. Назначение и стек.** Concordia — библиотека для симуляций с генеративными агентами: личность, память, планирование и наблюдение собираются из компонентов, а «game master»-компоненты управляют миром. Пакет `concordia`, Apache-2.0 (`LICENSE`), Python `>=3.12` (`setup.py:68`); зависимости (`setup.py`): `absl-py`, `ipython`, `matplotlib`, `numpy>=1.26`, `pandas`, `python-dateutil`, … CHANGELOG: `[2.4.0] - 2026-03-06`. Модель — абстрактный `LanguageModel` (`concordia/language_model/language_model.py:37`), конкретные провайдеры — в `concordia/contrib/` и `examples/` (в данном проходе не читались); обёртки `call_limit_wrapper.py`, `retry_wrapper.py`, `profiled_language_model.py`.

**2. Архитектура и структура модулей.** `concordia/typing/entity_component.py` — `BaseComponent`, `EntityWithComponents`, фазы; `concordia/agents/entity_agent.py` — `EntityAgent`; `concordia/components/agent/` — компоненты агента (`instructions.py`, `plan.py`, `memory.py`, `observation.py`, `select_act_component.py`, `concat_act_component.py`, `question_of_recent_memories.py`, `all_similar_memories.py`, `scripted_act.py`, `puppet_act.py`, `human_act_component.py`, `image_text_act_component.py`, `report_function.py`); `concordia/components/game_master/` — компоненты ведущего (`next_acting.py`, `make_observation.py`, `instructions.py`, `terminate.py`, `payoff_matrix.py`, `world_state.py`, `switch_act.py`, `inventory.py`, `player_roster.py`, `questionnaire.py`, `open_ended_questionnaire.py`, …); `concordia/associative_memory/basic_associative_memory.py` — `AssociativeMemoryBank`; `concordia/document/` — `Document`, `InteractiveDocument`; `concordia/prefabs/{entity,game_master,simulation}/` — готовые сборки.

**3. Как техника становится компонентом.** Агент — `EntityAgent(agent_name, act_component, context_components: Mapping[str, ContextComponent])`: компонент владеет сущностью через `set_entity`, а сущность в нужные моменты вызывает его хуки `pre_act(...)`, `post_act(...)`, `pre_observe(...)`, `post_observe(...)` (`entity_component.py:237/255/273/292`). Когнитивная техника (инструкция, план, память, наблюдение) — класс компонента, чей `pre_act` возвращает фрагмент текста контекста; порядок фрагментов задаётся ключами `context_components`. Персона собирается в prefab: `concordia/prefabs/entity/{minimal,basic,basic_scripted,basic_with_plan,conversational,rational,puppet}.py` (`class Entity(prefab_lib.Prefab)`, `prefabs/entity/basic.py:35`). Роль ведущего — тот же механизм, но с компонентами `game_master`.

**4. Публичный API (дословно из кода).**
```python
class EntityAgent(entity_component.EntityWithComponents)                     # concordia/agents/entity_agent.py:31
  def __init__(self, agent_name: str, act_component: entity_component.ActingComponent, context_components: Mapping[str, entity_component.ContextComponent] = (types.MappingProxyType({})))   # concordia/agents/entity_agent.py:38

class BaseComponent(metaclass=abc.ABCMeta)                                   # concordia/typing/entity_component.py:90
  def pre_act(...)                                                           # concordia/typing/entity_component.py:237
  def post_act(...)                                                          # concordia/typing/entity_component.py:255
  def pre_observe(...)                                                       # concordia/typing/entity_component.py:273
  def post_observe(...)                                                      # concordia/typing/entity_component.py:292

class Instructions(constant.Constant)                                        # concordia/components/agent/instructions.py:22
class Plan(...)                                                              # concordia/components/agent/plan.py:27
class AssociativeMemoryBank                                                  # concordia/associative_memory/basic_associative_memory.py:30
class LanguageModel(metaclass=abc.ABCMeta)                                   # concordia/language_model/language_model.py:37
class InteractiveDocument(document.Document)                                 # concordia/document/interactive_document.py:47
  def __init__(self, model: language_model.LanguageModel, contents: Iterable[document.Content] = (), rng: np.random.Generator | None = None) -> None   # concordia/document/interactive_document.py:50
class Entity(prefab_lib.Prefab)                                              # concordia/prefabs/entity/basic.py:35
```

**5. Композиция.** Сборка агента — передача словаря компонентов в `EntityAgent` (`prefabs/entity/basic.py` и др.); каждый компонент получает `set_entity(self)` в `__init__` (`entity_agent.py:64-68`). Компоненты ведущего (`game_master`) связываются тем же способом с сущностью «ведущего» в `prefabs/simulation/generic.py`.

**6. Можно ли использовать отдельно от фреймворка?** Механизм (компонент + четыре хука + упорядоченный словарь контекста) переносится без кода; отдельные компоненты (`Instructions`, `Plan`, память) зависят от `InteractiveDocument`, `LanguageModel` и `associative_memory`, но это небольшие модули.

**7. Интеграция с React + TypeScript + Zustand.** TypeScript SDK и HTTP-сервера **не найдено** (`package.json` в репозитории отсутствует); запуск — через `bin/` и `concordia/command_line_interface/`. Для React-ОС паттерн компонентов естественно ложится на Zustand: агент = список компонентов с `pre/post`-хуками, контекст = конкатенация результатов `pre_act`.

**8. Требования к модели.** Только текстовая генерация через `LanguageModel` и `InteractiveDocument` (имя метода генерации в этом проходе не проверялось); function calling в прочитанных файлах не используется. Для `AssociativeMemoryBank` нужен скоринг похожести воспоминаний (в прочитанном файле — косинусная мера, `basic_associative_memory.py:153`).

**9. Пример использования.** Прямой вызов — `EntityAgent("name", act_component, {"instructions": …, "plan": …})` по сигнатуре `entity_agent.py:38`; готовый сценарий — `prefabs/simulation/generic.py`. README-примеры в этом проходе не читались.

**10. Ограничения и недостатки.** Исследовательский характер проекта (вывод); `python_requires='>=3.12'` (`setup.py:68`); содержимое prefab-файлов и `contrib` не проверялось. `concordia/components/README.md` и README-примеры в этом проходе не читались.

---

## Сводка по направлению

**Повторяющиеся паттерны инкапсуляции.** Во всех девяти проектах роль оказывается не классом-«экспертом», а одним из четырёх видов: (1) подкласс базового агента с полями-атрибутами персоны (MetaGPT `Role`/`RoleZero`, STORM/Co-STORM `Agent`, Concordia `EntityAgent`); (2) объект-данные (camel `Persona`, Swarm `Agent`, agent-framework `Agent` с `instructions`/`description`); (3) строка-промпт в конфигурации (AgentVerse `role_description`, ChatDev 2.0 `role`, storm-«перспективы»); (4) функция-селектор (AutoGen `selector_func`, agent-framework `GroupChatSelectionFunction`, Co-STORM `DiscourseManager`). Подписка и маршрутизация сообщений сделаны тремя способами: pub/sub по имени действия (MetaGPT `_watch` + `send_to`), адресация `receiver` в сообщении (AgentVerse), типизированные темы и подписки (AutoGen `TypeSubscription`/`@message_handler`, agent-framework `@handler` + рёбра графа). Handoff везде превращают в инструмент: AutoGen `Handoff.handoff_tool` (`transfer_to_<target>`), agent-framework `handoff_to_<id>` с перехватом middleware, Swarm — возврат `Agent` из функции; в MetaGPT и ChatDev отдельного handoff нет (вывод).

**Готовые к переносу компоненты.** Наиболее переносимы: (а) реестр по строковому ключу и пять стратегий AgentVerse (`order`, `visibility`, `selector`, `updater`, `describer`) — тонкие интерфейсы, которые напрямую ложатся на TS; (б) camel `Persona` + `PersonaHub.text_to_persona` — генерация персон из текста; (в) STORM `GenPersona`/`AskQuestionWithPersona` — «перспективы» как список строк и параллельные интервью; (г) условия завершения AutoGen с операторами `&`/`|`; (д) handoff-инструмент agent-framework и AutoGen; (е) компонентная модель Concordia (`pre_act`/`post_act`); (ж) базовый цикл Swarm.

**Общее в API.** Практически везде есть `Agent(name, instructions/system_message, tools)`, `run()/step()` с сообщениями и поток событий/сообщений; команды принимают список участников и `termination_condition` (AutoGen, agent-framework), а состав ролей задаётся списком в коде (MetaGPT `Team.hire`) или YAML (AgentVerse, ChatDev 2.0).

**Несовместимости.** Форматы сообщений различаются: camel `BaseMessage(role_name, role_type)`, AutoGen `TextMessage`/`HandoffMessage`, agent-framework `Message(role, contents, author_name)`, AgentVerse `Message(sender, receiver)`, Concordia — свободный текст через `InteractiveDocument`. Разные модели завершения: условия-объекты (AutoGen), булева функция (agent-framework `TerminationCondition`), счётчики циклов в YAML (ChatDev 2.0), отсутствие таковых в Swarm и MetaGPT. Официальных TypeScript SDK нет ни у одного проекта; HTTP/Websocket-транспорт есть только у ChatDev 2.0 (FastAPI + `/ws`) и agent-framework (AG-UI/A2A/DevUI на React 19). AutoGen архивирован, Swarm заменён Agents SDK, поэтому как источники паттернов полезнее agent-framework, camel, AgentVerse и STORM.

---

## Связанные материалы

- [Когнитивные компоненты и методы рассуждения](./research-hub-cognitive-components.md)
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md)

[← Все материалы](./README.md)
