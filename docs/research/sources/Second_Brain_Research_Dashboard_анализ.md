# Second Brain Research Dashboard — глубокий технический анализ и потенциал интеграции с SuperAgents OS

> **Дата исследования:** 9 декабря 2026 г.
> **Объект:** [coleam00/second-brain-research-dashboard](https://github.com/coleam00/second-brain-research-dashboard) (107 ★, 32 форка, 53 коммита)
> **Метод:** клонирование и построчное чтение исходников (бэкенд ~18 000 строк Python, фронтенд ~12 000 строк TS/TSX), анализ тестов, e2e-спек, конфигурации, истории коммитов.
> **Заказчик:** команда SuperAgents OS («ai-os-new»).

---

## A. Executive Summary — Резюме для руководства

**Что это.** Second Brain Research Dashboard (автор — Cole Medin, тот же, что у second-brain-starter) — это **полноценное работающее приложение generative UI**: пользователь вставляет Markdown-документ, а ИИ-агент на лету превращает его в интерактивный дашборд из 50+ типов компонентов. В отличие от second-brain-starter (чистая методология без кода), здесь **реальный код обоих контуров**: Python-бэкенд (FastAPI + Pydantic AI + AG-UI протокол, ~18 000 строк, включая ~9 600 строк тестов) и React 19-фронтенд (~12 000 строк TS/TSX). Проект создан за 6 дней (30.01–04.02.2026) в дисциплине Linear-трекинга (44 issues DYN-184…DYN-228) и с тех пор не развивался.

**Три ключевых механизма, стоящих исследования:**

1. **A2UI (Agent-to-UI)** — собственный протокол представления UI как типизированных сериализуемых спецификаций: `A2UIComponent {type: "a2ui.StatCard", id, props, children?, layout?, zone?}`. LLM **не генерирует HTML/JSX** — он выбирает из **закрытого каталога 53 валидных типов** и заполняет props; фронтенд рендерит через реестр React-компонентов. Это принципиально безопасная и надёжная схема «агент → интерфейс».
2. **Трёхстадийный LLM-пайплайн с валидацией на каждом шаге**: анализ контента → выбор layout (10 стратегий, rule-based + LLM fallback) → выбор компонентов (жёсткий system-prompt-контракт + variety-enforcement: ≥4 типов, ≤2 подряд, ≤40% доминирования) → сборка через **типизированные Python-генераторы** с нормализацией, восстановлением обрезанного JSON и fallback в CalloutCard для неизвестных типов.
3. **AG-UI протокол + CopilotKit v2** — двунаправленная синхронизация состояния фронт↔бэк через SSE-поток событий (RUN_STARTED, STATE_SNAPSHOT, STATE_DELTA с JSON Patch, TEXT_MESSAGE_*, RUN_FINISHED), при этом состояние фронтенда — «проекция» агентного состояния (компоненты стримятся в UI по мере генерации).

**Вердикт для SuperAgents OS.** Проект **заслуживает глубокого заимствования архитектурных механизмов** — это ровно та отсутствующая у нас capability: «ИИ-сущности создают, обновляют и оперируют собственными интерактивными исследовательскими интерфейсами». Наша архитектура (Kernel → Services → Panels, EventBus, DI) идеально подходит для встраивания A2UI-паттерна **без замены чего-либо**: компоненты каталога — это «панели, описанные данными», а EventBus нативно заменяет SSE-транспорт (у нас всё в одном рантайме, стриминг не нужен HTTP). Копировать напрямую код нельзя (нет LICENSE — все права сохранены), но паттерны, структуры данных и промпт-контракты не охраняются; кроме того, 50 React-компонентов придётся переписать под наш стек (у них Tailwind 4 + shadcn, у нас свой UI) — или взять только схему пропсов.

**Главные ограничения проекта, которые надо понимать до интеграции:** однодокументный скоуп (одна генерация = один дашборд, нет персистентности — refresh стирает всё); интерактивность компонентов чисто локальная (сортировка таблицы, копирование кода), **без замыкания действий обратно на агента**; `fast-json-patch` объявлен в зависимостях, но в коде не вызывается — JSON Patch-дельты применяет внутри CopilotKit, в репозитории собственной обработки нет; проект заморожен с февраля 2026.

---

## 1. Архитектура репозитория

### 1.1. Идентификация

| Параметр       | Значение                                                                                                             |
| -------------- | -------------------------------------------------------------------------------------------------------------------- |
| Репозиторий    | https://github.com/coleam00/second-brain-research-dashboard                                                          |
| Автор          | Cole Medin (52 из 53 коммитов; 1 — Rasmus Widing, merge)                                                             |
| Сроки          | 30.01.2026 → 04.02.2026 (6 дней разработки), 53 коммита                                                              |
| Звёзды / форки | 107 / 32; 1 watcher; описания нет («No description, website, or topics»)                                             |
| Лицензия       | **Нет файла LICENSE** — все права сохранены                                                                          |
| Issue-трекинг  | Linear-проект «Dynamous» (`.linear_project.json`: 44 issues DYN-184…DYN-228, все созданы)                            |
| Тесты          | Python: 621 unit-тест в 5 файлах (~9 600 строк); Frontend: vitest (1 файл, 34 кейса variety) + 5 Playwright e2e-спек |

### 1.2. Структура (181 файл)

```
second-brain-research-dashboard/
├── agent/                          # Python-бэкенд (18 034 строк, из них тесты 9 490)
│   ├── main.py                     # Starlette-обёртка: AG-UI POST /, GET /info, /health;
│   │                               #   трансформация SSE PascalCase → SCREAMING_SNAKE_CASE
│   ├── agent.py                    # Pydantic AI Agent + DashboardState (общее состояние)
│   │                               #   + инструменты analyze_content, generate_components
│   ├── content_analyzer.py         # parse_markdown: заголовки/ссылки/YouTube/GitHub/код/таблицы;
│   │                               #   классификация (LLM + эвристика), извлечение сущностей
│   ├── layout_selector.py          # 10 layout-стратегий: rule-based → doc-type mapping → LLM
│   ├── a2ui_generator.py           # 5 370 строк: A2UIComponent-модель, каталог 53 типов,
│   │                               #   46+ типизированных generate_* фабрик, эвристический
│   │                               #   orchestrate_dashboard (без LLM)
│   ├── llm_orchestrator.py         # 1 223 строки: call_llm (OpenRouter), 3 LLM-стадии,
│   │                               #   build_a2ui_component (нормализация пропсов), зоны/ширины
│   ├── prompts.py                  # 755 строк: промпт-конструкторы + validate_component_variety
│   └── tests/                      # 621 тест (test_a2ui_generator 435, layout 66, orchestrator 38,
│                                   #   prompts 37, tag generators 45)
├── frontend/                       # React 19 + Vite + TS (~12 071 строк)
│   ├── src/main.tsx                # CopilotKitProvider + HttpAgent("@ag-ui/client") → backend:8000
│   ├── src/App.tsx                 # 3 вью (input/loading/dashboard), зоны, progress-бар, activity-log
│   ├── src/hooks/useDashboardAgent.ts   # useAgent (CopilotKit v2): state, setState, runAgent, abortRun
│   ├── src/lib/a2ui-catalog.tsx    # РЕЕСТР: 54 типа → React-рендереры
│   ├── src/lib/layout-engine.ts    # width hint (full/half/third/quarter) → col-span-12-система
│   ├── src/utils/a2ui-validator.ts # 11 типов ошибок, циклы, глубина, сериализуемость, дубли ключей
│   ├── src/utils/variety-enforcement.ts  # фронтовая копия variety-правил + suggestDiverseType
│   ├── src/components/A2UIRenderer.tsx   # рекурсивный рендер + Unknown Component card + A2UIDebugger
│   ├── src/components/A2UI/       # 50 React-компонентов в 11 категориях
│   ├── src/pages/                  # 9 тестовых страниц (?test, ?showcase, ?validator-test…)
│   ├── e2e/                        # 5 Playwright-спек (smoke, app-flow, copilotkit-integration, full-flow)
│   └── docs/A2UI_PROTOCOL.md       # спецификация протокола A2UI v0.8
├── sample-documents/               # 5 демо-документов
└── .claude_settings.json           # Linear MCP + playwright MCP разрешения
```

### 1.3. Стек и зависимости

**Бэкенд** (`agent/pyproject.toml`): Python ≥3.10; `pydantic-ai>=0.1.0` (агент с `to_ag_ui()`, `StateDeps`), `fastapi>=0.115`, `uvicorn`, `ag-ui-protocol>=0.1.0`, `httpx>=0.27` (прямые вызовы OpenRouter), `pydantic>=2.0`, `python-multipart`, `python-dotenv`, `python-dateutil`, `copilotkit>=0.1.0`. Dev: pytest, pytest-asyncio, black, ruff. Менеджер — uv.

**Фронтенд** (`frontend/package.json`): `@copilotkit/react-core|react-ui|runtime ^1.51.3`, `@ag-ui/client` (транзитивно, `HttpAgent`), `fast-json-patch ^3.1.1` (**объявлен, но в src/ не импортируется ни разу**), React 19.2.4, Vite 5.4.11, TypeScript 5.9.3, Tailwind 4 + shadcn/ui (Radix accordion/tabs/slot), framer-motion 12, lucide-react, react-markdown + remark-gfm/breaks. Dev: Vitest 4, Playwright 1.58.

### 1.4. Архитектура бэкенда: агентный контур

**Входная точка AG-UI** (`agent/main.py`): `agent.to_ag_ui(deps=StateDeps(DashboardState()))` — Pydantic AI сам строит AG-UI-приложение; автор оборачивает его Starlette-роутами `POST /` (запуск), `GET /info`, `GET /health`, и **трансформирует SSE-поток**: `transform_sse_stream()` переводит имена событий из PascalCase (`StateSnapshot`) в SCREAMING_SNAKE_CASE (`STATE_SNAPSHOT`) по таблице `EVENT_TYPE_MAP` (18 типов событий AG-UI) — костыль совместимости с ожиданиями фронтенда. CORS: `allow_origins=["*"]`.

**Общее состояние** (`agent/agent.py:25-54`, `DashboardState(BaseModel)`): `markdown_content`, `document_title`, `document_type`, `content_analysis`, `layout_type`, `components: list[dict]`, `status` (idle/analyzing/generating/complete/error), `progress: 0-100`, `current_step`, `activity_log[]`, `error_message`. Это состояние **синхронизируется с фронтендом** через AG-UI `StateSnapshotEvent`.

**Агент и инструменты**: Pydantic AI `Agent` с system-prompt «workflow: 1) analyze_content() 2) generate_components()». Два инструмента:

- `analyze_content` (agent.py:98) — вызывает `parse_markdown` + `analyze_content_with_llm`, обновляет state (progress 20→40), возвращает `StateSnapshotEvent` для синхронизации;
- `generate_components` (agent.py:154) — итерирует `orchestrate_dashboard_with_llm()` (async generator!), **добавляет компоненты в state по одному** (progress 50→95 по 3 за компонент), возвращает финальный снапшот.

**Пайплайн генерации** (`llm_orchestrator.py:1133-1183`, `orchestrate_dashboard_with_llm`):

1. `parse_markdown()` — без LLM: заголовки, ссылки (regex `YOUTUBE_LINK_REGEX`, `GITHUB_LINK_REGEX`, `MARKDOWN_LINK_REGEX`), код-блоки, таблицы;
2. `analyze_content_with_llm()` — 1-й LLM-вызов: классификация (tutorial/research/article/guide/notes/technical_doc/overview) + сущности; при сбое — `_classify_heuristic()`;
3. `select_layout_with_llm()` — 2-й LLM-вызов: выбор layout из 7 стратегий + confidence + reasoning + alternatives; в `layout_selector.py` продублирована rule-based логика (code>5 → instructional; tables>2 → data; media>3 → media; sections>10 → reference);
4. `select_components_with_llm()` — 3-й LLM-вызов (`max_tokens=16000`, `temperature=0.4`): полный документ в промпте (лимит 30 000 симв.) + жёсткий system-контракт («покрой ВСЕ секции», «≥6 типов», «15-25 компонентов для 5+ секций»); ответ — JSON `{components: [{component_type, priority, zone, props}]}`;
5. `extract_json_from_response()` — извлечение JSON из markdown-блоков, а при обрезанном ответе — **`_recover_truncated_components()`**: посимвольный парсинг с подсчётом глубины скобок и учётом экранирования строк, спасающий полные объекты из обрезанного массива;
6. `expand_component_specs()` — развертывание батченных спек (ProConItem с items[]) в отдельные компоненты;
7. `build_a2ui_component(spec, analysis)` — гигантский матчинг: case-insensitive нормализация типа (`COMPONENT_TYPE_CANONICAL` — 40 псевдонимов), маппинг LLM-пропсов на сигнатуры фабрик (например, `trend: "up"` → `change_type: "positive"`, парсинг "+23%" → `change: 23.0`), невалидные компоненты → `None`, **неизвестный тип → CalloutCard-fallback** с JSON-дампом пропсов (никогда не падает);
8. `apply_layout_and_zone()` — ширина (explicit width_hint → `COMPONENT_DEFAULT_WIDTHS` → "full") и семантическая зона (explicit → `COMPONENT_DEFAULT_ZONES` → "content").

**Важно**: существует и полностью эвристический путь `orchestrate_dashboard()` (a2ui_generator.py:5037) — генерация дашборда без единого LM-вызова, используется тестами (все 38 тестов оркестратора проходят без API-ключа).

### 1.5. Архитектура фронтенда

**Подключение** (`main.tsx`): `HttpAgent({url: BACKEND_URL, agentId: "dashboard_agent"})` из `@ag-ui/client`, оборачивается в `CopilotKitProvider` (v2, `agents__unsafe_dev_only` — т.е. связка пока «dev-only» без продакшн-аутентификации). 9 тестовых страниц переключаются query-параметрами (`?test`, `?showcase`…).

**Хук** (`useDashboardAgent.ts`): `useAgent({agentId})` → `agent.state` (типизированный `DashboardState`, дублирует Python-модель), `agent.setState(...)` (запись markdown до запуска), `agent.addMessage({role: "user", content: "Please analyze..."})`, `agent.runAgent()`, `agent.abortRun()`. Производное: `componentsByZone = groupByZone(components)` — группировка по 7 зонам.

**Рендеринг** (`App.tsx`): три вью. Loading показывает progress-бар из `state.progress`, activity-log и **уже застримленные компоненты** (`A2UIRendererList`). Dashboard рендерит зоны в фиксированном порядке `ZONE_ORDER = ['hero','metrics','insights','content','media','resources','tags']`, каждая зона — секция с иконкой и цветом (`ZONE_CONFIG`); metrics — grid 2/3/4 колонки; остальные — 12-колоночная сетка, где `getGridSpan(component)` из `layout-engine.ts` мапит width hint → `col-span-12 md:col-span-6 lg:col-span-4` и т.п.

### 1.6. Конфигурация и деплой

Переменные: `OPENROUTER_API_KEY` (обязателен), `OPENROUTER_MODEL` (по умолчанию в коде оркестратора — `anthropic/claude-haiku-4.5`, в README — `anthropic/claude-sonnet-4` — расхождение), `BACKEND_PORT=8000`, `VITE_BACKEND_URL`. Деплоя нет (нет Dockerfile/CI) — только локальный запуск `uvicorn` + `vite`. `.claude_settings.json` раскрывает процесс разработки: проект делался Claude Code с Linear MCP (44 issues) и playwright MCP.

---

## 2. Архитектура A2UI (Agent-to-UI)

### 2.1. Как агенты генерируют описания UI

Агент **не пишет UI напрямую**. LLM-стадия `select_components_with_llm` возвращает декларативные спеки:

```json
{
  "components": [
    {
      "component_type": "StatCard",
      "priority": "high",
      "zone": "metrics",
      "props": {
        "title": "AI Market",
        "value": "$196B",
        "trend": "up",
        "trendValue": "+23%"
      }
    }
  ]
}
```

Далее спека проходит через **типизированную Python-фабрику** (`build_a2ui_component` → `generate_stat_card(...)`) — это критически важный слой: LLM-вывод никогда не попадает в UI напрямую, он нормализуется, валидируется и достраивается до полного `A2UIComponent`. Итоговая модель (`a2ui_generator.py:101-172`):

```python
class A2UIComponent(BaseModel):
    type: str = Field(pattern=r"^a2ui\.[A-Z][a-zA-Z0-9]*$")   # только a2ui.PascalCase
    id: str                                                     # kebab-case, уникальный
    props: dict[str, Any]                                       # JSON-сериализуемые
    children: list[str] | dict[str, list[str]] | None           # для layout-контейнеров
    layout: dict[str, str] | None                               # {"width": "full|half|third|quarter"}
    zone: str | None                                            # hero|metrics|insights|content|media|resources|tags
```

Валидация на стороне бэкенда: `@field_validator` на type/id; `VALID_COMPONENT_TYPES` — **закрытый каталог 53 типов** (генерация неизвестного типа → ValueError); `validate_component_props()` — обязательные пропсы для ключевых типов (StatCard: value+label; VideoCard: videoId+platform; HeadlineCard: title; RankedItem: rank+title…); `is_valid_external_url()` — отклонение относительных путей, localhost, мусора.

### 2.2. Как UI представлен структурированными данными

Спецификация `frontend/docs/A2UI_PROTOCOL.md` (v0.8) фиксирует контракт: обязательные поля id/type/props; props — только JSON-сериализуемые (функции/undefined запрещены); children — массив валидных компонентов, максимум глубины 10, без циклов; layout {width, height, position: relative|absolute|fixed|sticky, className}; styling {variant, theme, className}. Тот же интерфейс продублирован в TypeScript (`a2ui-catalog.tsx:32-49`).

### 2.3. Каталоги компонентов

**Бэкенд**: `VALID_COMPONENT_TYPES` (53 типа) + 46+ фабрик `generate_*` (у каждой — docstring с примерами, валидация аргументов, ValueError на мусор).
**Фронтенд**: `a2uiCatalog: Record<string, ComponentRenderer>` — 54 записи, маппинг `"a2ui.StatCard" → (props) => <StatCard {...props}/>`. Часть компонентов (Tag, Badge, StatusIndicator, PriorityBadge, CategoryTag) реализована **инлайн прямо в каталоге**. Расхождение бэк/фронт каталогов: 53 vs 54 — фронтенд не имеет рендерера для `a2ui.ExpertTip` в разделе People (он зарегистрирован в Summary-секции каталога), а инлайн-рендереры CategoryTag есть только на фронте.

### 2.4. Выбор layout

Двухконтурная схема (задвоена в `layout_selector.py` и `llm_orchestrator.py`): (1) rule-based по метрикам контента — code_blocks>5 → instructional (confidence 0.9), tables>2 → data (0.85), youtube+github>3 → media (0.88), sections>10 → reference (0.82); (2) doc-type mapping (`LAYOUT_MAPPINGS`, 7 типов документов → 7 layout'ов + компонентные подсказки); (3) при низком confidence — LLM-выбор с текстовым протоколом `LAYOUT:/CONFIDENCE:/REASONING:/ALTERNATIVES:`. На практике основной путь — LLM-оркестратор; semantic zones (7) — более значимая система организации, чем layout-типы: они определяют **физическое размещение** на странице.

### 2.5. Валидация сгенерированных интерфейсов

Четыре рубежа: (1) Pydantic-валидация модели и каталога на бэкенде; (2) variety-enforcement после LLM-выбора (`prompts.py:684`): ≥4 уникальных типов, ≤2 одинаковых подряд, доминирование ≤40% (при ≥5 компонентах) — нарушения логируются как WARNING (не блокируют); (3) фронтовый `a2ui-validator.ts` — 11 типов ошибок (MISSING_REQUIRED_FIELD, INVALID_TYPE, UNREGISTERED_TYPE, NON_SERIALIZABLE_PROP, CIRCULAR_REFERENCE, DUPLICATE_KEY, INVALID_LAYOUT…), рекурсивная проверка дерева, подсчёт статистики; (4) рендер-защита `A2UIRenderer`: незарегистрированный тип → жёлтая карточка «Unknown Component» с JSON-дампом (а не крах), невалидный компонент → красная карточка.

### 2.6. Рендеринг и композиция

`A2UIRenderer` рекурсивен: находит рендерер в каталоге, рендерит children, применяет layout/styling-обёртки. Композиция **декларативно возможна** (children в модели, Section/Grid/Columns принимают дочерние ID), **но в LLM-пайплайне фактически не используется**: оркестратор генерирует плоский список, а вложенность заменена зонами + grid-сеткой. Это осознанное упрощение: зоны дают стабильный layout без риска сломать композицию.

### 2.7. Обратная связь агенту

Минимальная: `agent.addMessage()` / `agent.setState()` / `agent.runAgent()` / `agent.abortRun()` — всё, что может фронт. Интерактивные компоненты (сортировка DataTable, копирование CodeBlock, клики TagCloud через `onTagClick?.()`, чекбоксы ChecklistItem) — **чисто локальные**, событий агенту не шлют. Паттерн «component → action → agent» не реализован (кнопка Regenerate просто повторяет генерацию). Это самое слабое место A2UI-реализации для наших амбиций «агенты оперируют своими интерфейсами».

### 2.8. Реализованное vs концептуальное

| Механизм                                 | Статус                                                                                            |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------- |
| A2UIComponent-модель + каталог + фабрики | ✅ Реализовано (бэк и фронт)                                                                      |
| Валидатор протокола на фронте            | ✅ Реализовано (a2ui-validator.ts, тестовая страница ?validator-test)                             |
| Variety-enforcement                      | ✅ Реализовано в двух копиях (Python prompts.py + TS variety-enforcement.ts)                      |
| Зоны + width-хинты                       | ✅ Реализовано                                                                                    |
| Вложенные children                       | ⚠️ Модель и рендерер готовы, пайплайн не использует                                               |
| Обратные действия UI→агент               | ❌ Не реализовано                                                                                 |
| Персистентность дашбордов                | ❌ Нет (refresh = потеря)                                                                         |
| A2UI v0.8 как внешний стандарт           | ❝ Собственная спецификация; на внешние стандарты (напр. Vercel AI SDK generative UI) не ссылается |

---

## 3. AG-UI и стриминг

### 3.1. Реализация протокола

AG-UI — открытый протокол агент↔фронтенд-событий. Здесь он реализован тремя слоями:

1. **Бэкенд**: Pydantic AI `agent.to_agui(deps=StateDeps(DashboardState()))` — встроенная интегция; `StateDeps` — механизм двунаправленного state-синка (frontend state → deps.state агента; StateSnapshotEvent агента → frontend state);
2. **Транспорт**: SSE (`text/event-stream`), POST-ответ на запуск; `transform_sse_stream()` перекодирует имена событий в SCREAMING_SNAKE_CASE (совместимость с ожиданиями фронтенда);
3. **Фронтенд**: `HttpAgent` из `@ag-ui/client` (создан в main.tsx) + `useAgent` из `@copilotkit/react-core/v2` (хук) — CopilotKit v2 выступает Consumer'ом AG-UI-событий и React-сторой состояния.

### 3.2. События и data flow (полный путь от агента до UI)

```
[Фронтенд]                                  [Бэкенд]
useDashboardAgent.generateDashboard(md)
  ├─ agent.setState({markdown_content})     →  включается в RunAgentInput.state
  ├─ agent.addMessage({role:user, ...})
  └─ agent.runAgent() ── POST / (AG-UI) ──→  Pydantic AI to_ag_ui()
                                               │  LLM решает вызвать analyze_content
                                               ├─ RUN_STARTED
                                               ├─ TEXT_MESSAGE_* (рассуждения агента)
                                               ├─ TOOL_CALL_* (analyze_content)
                                               │    ├ parse_markdown (локально)
                                               │    ├ analyze_content_with_llm → OpenRouter
                                               │    └ StateSnapshotEvent(state{status:analyzing,
                                               │        progress:40, content_analysis})  ← 1-й синк
                                               ├─ TOOL_CALL_* (generate_components)
                                               │    ├ analyze_content_with_llm / select_layout…
                                               │    └ async for component in orchestrate_...():
                                               │        state.components.append(...)  по одному
                                               │        progress: 50→95
                                               │        (компоненты стримятся в state)
                                               └─ StateSnapshotEvent(final state{status:complete,
                                                  progress:100, components:[...]})   ← финальный синк
  ← SSE: event: RUN_STARTED / STATE_SNAPSHOT / TEXT_MESSAGE_* / RUN_FINISHED
  │
React-стор (CopilotKit): применяет снапшоты/дельты → agent.state
  → useMemo groupByZone → App перерисовывает зоны
  → progress-бар и activity-log отражают статус в реальном времени
  → компоненты появляются по мере стрима (loading-вью их уже показывает)
```

### 3.3. JSON Patch, восстановление, реконнект

- **JSON Patch (RFC 6902)**: `fast-json-patch ^3.1.1` в зависимостях фронтенда, но **grep по src/ не находит ни одного импорта** — применение STATE_DELTA-патчей инкапсулировано внутри `@copilotkit`/`@ag-ui/client`. Собственного кода обработки дельт в репозитории нет; более того, основной путь синка здесь — полные `StateSnapshotEvent` из инструментов агента, а не инкрементальные дельты (README упоминает StateDelta, но в agent.py эмитятся только снапшоты).
- **Обработка обрыва ответа LLM**: единственный реализованный механизм восстановления — `_recover_truncated_components()` (посимвольное извлечение полных объектов из обрезанного JSON) + полный fallback-контур (эвристика → дефолтные layout/компоненты).
- **Реконнект SSE / retry**: отсутствует. Ошибка LLM → `raise` в `select_components_with_llm` (orchestrator) → исключение до агента; статус error не выставляется структурно (error_message в модели есть, но путь записи не найден). `abortRun()` — единственный контроль со стороны пользователя.
- **Frontend/backend синхронизация**: строго через AG-UI-события; прямых REST-вызовов фронтенда к бэкенду нет (кроме /health в e2e-проверках).

---

## 4. Система компонентов

### 4.1. Каталог: 53 типа (бэкенд) / 54 рендерера (фронтенд) / 50 физических React-компонентов

| Категория             | Компоненты                                                                                        | Файлы                                |
| --------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------ |
| **News (4)**          | HeadlineCard, TrendIndicator, TimelineEvent, NewsTicker                                           | `frontend/src/components/A2UI/News/` |
| **Media (4)**         | VideoCard, ImageCard, PlaylistCard, PodcastCard                                                   | `A2UI/Media/`                        |
| **Data (6)**          | StatCard, MetricRow, ProgressRing, ComparisonBar, DataTable, MiniChart                            | `A2UI/Data/`                         |
| **Lists (4)**         | RankedItem, ChecklistItem, ProConItem, BulletPoint                                                | `A2UI/Lists/`                        |
| **Resources (4)**     | LinkCard, ToolCard, BookCard, RepoCard                                                            | `A2UI/Resources/`                    |
| **People (4)**        | ProfileCard, CompanyCard, QuoteCard, ExpertTip                                                    | `A2UI/People/`                       |
| **Summary (4)**       | TLDR, KeyTakeaways, ExecutiveSummary, TableOfContents                                             | `A2UI/Summary/`                      |
| **Comparison (4)**    | ComparisonTable, VsCard, FeatureMatrix, PricingTable                                              | `A2UI/Comparison/`                   |
| **Instructional (4)** | StepCard, CodeBlock, CalloutCard, CommandCard                                                     | `A2UI/Instructional/`                |
| **Layout (7)**        | Section, Grid, Columns, Tabs, Accordion, Carousel, Sidebar                                        | `A2UI/Layout/`                       |
| **Tags (8)**          | TagCloud, CategoryBadge, DifficultyBadge, PriorityBadge, StatusIndicator, Tag, Badge, CategoryTag | `A2UI/Tags/` + инлайн в каталоге     |

Плюс fallback-рендереры инлайн: Tag, Badge, CategoryTag, StatusIndicator, PriorityBadge (в `a2ui-catalog.tsx:139-196`).

### 4.2. Интерфейсы и качества

- **Интерактивность локальная**: DataTable — сортировка по колонкам (`sortable?: boolean`, `useState sortColumn/sortDirection`, числовое/строковое сравнение); CodeBlock — copy-to-clipboard; Tabs/Accordion/Carousel — Radix/локальный state; TagCloud — `onTagClick?.()`; ChecklistItem — чек. **Никаких событий агенту.**
- **Визуализация данных**: MiniChart — **собственный SVG-рендер** (line/bar, авто-масштаб, без библиотек); ProgressRing — SVG-кольцо; ComparisonBar — div-бары; DataTable/FeatureMatrix/PricingTable/ComparisonTable — таблицы. Полноценных чартов (scatter, оси, зум) нет — сознательно мини-масштаб.
- **Устойчивость к мусорным пропсам**: компоненты принимают и `label`, и `title` (StatCard: `const displayLabel = label || title || 'Metric'`); `change/changeType` конвертируются в trend-строку. Двойная толерантность к бэк/LLM-расхождениям.
- **Расширение каталога**: бэкенд — добавить строку в `VALID_COMPONENT_TYPES` + фабрику + ветку в `build_a2ui_component` + ветку в LAYOUT_MAPPINGS; фронтенд — запись в `a2uiCatalog` + React-компонент. Регистрация статическая (не runtime), но тривиальная.
- **Zone/width-система**: `COMPONENT_DEFAULT_ZONES` (40 типов → 7 зон) и `COMPONENT_DEFAULT_WIDTHS` (37 типов → full/half/third/quarter) на бэкенде; зеркальные `TYPE_DEFAULT_WIDTHS` в `layout-engine.ts` на фронте. Ширина → 12-колоночная сетка: full=12, half=6, third=4, quarter=3, с брейкпоинтами (мобайл — всё full).

### 4.3. Самые ценные компоненты для SuperAgents OS

1. **DataTable (sortable)** — прямое попадание в Research Cockpit: агентные таблицы сравнения/результатов.
2. **StatCard / MetricRow / TrendIndicator** — метрики исследований и дебатов.
3. **TimelineEvent** — хронология research-прогресса (наш Research Cockpit).
4. **ComparisonTable / FeatureMatrix / VsCard** — визуализация мультиагентных дебатов (позиции агентов = колонки).
5. **KeyTakeaways / ExecutiveSummary / TLDR** — синтез-артефакты.
6. **CalloutCard (fallback-семантика)** — паттерн «никогда не падать на неизвестных данных».
7. **RepoCard / LinkCard / ProfileCard** — карточки сущностей для Project Graph / WikiBrain.
8. **CodeBlock (copyable)** — демонстрация кода в отчётах.

---

## 5. Исследовательская визуализация

Как проект представляет research-контент:

- **Результаты исследований** → ExecutiveSummary/TLDR/KeyTakeaways (синтез), StatCard/MetricRow (метрики), ComparisonBar (сравнения).
- **Знания** → карточки сущностей (RepoCard, ToolCard, BookCard, ProfileCard, CompanyCard) + TagCloud/CategoryBadge (таксономия). По сути — «карточный» режим графа знаний без рёбер.
- **Отчёты** → TableOfContents + секционные зоны; полный markdown-просмотр рядом (вкладка Source).
- **Таблицы** → DataTable из markdown-таблиц (parse_markdown извлекает их структурно).
- **Графики** → MiniChart (SVG line/bar из массива чисел).
- **Взаимосвязи** → **отсутствуют как таковые**: нет графа, нет рёбер, нет навигации между концептами. Связи выражаются только через соседство в зоне и TagCloud.
- **Прогресс** → progress + current_step + activity_log (синхронизируемые в реальном времени) — простая, но рабочая модель «агентного статуса» в UI.
- **Инсайты** → QuoteCard, ExpertTip, CalloutCard, HeadlineCard (sentiment-окраска).

**Применимость к нашим подсистемам:**

- **Project Graph / Topic Graph** — ❌ не поддерживается напрямую (нет рёбер/графа); но карточные компоненты (RepoCard, ProfileCard, LinkCard) переиспользуемы как ноды-визитки. Для графа нужен свой компонент (у них его нет).
- **WikiBrain** — частично: TLDR/KeyTakeaways/TagCloud хороши для карточек заметок и облака тегов; полноценная навигация по базе — вне скоупа проекта.
- **Research Cockpit** — ✅ максимальное совпадение: весь паттерн «документ → структурированный интерактивный дашборд» и есть Research Cockpit в миниатюре. TimelineEvent + activity_log + progress — готовая схема «прогресс исследования».
- **Мультиагентные дебаты** — ComparisonTable/FeatureMatrix/VsCard естественно ложатся на «позиции агентов × критерии».

---

## 6. Сравнение с SuperAgents OS

| Аспект             | SuperAgents OS                                      | Second Brain Research Dashboard                                        | Вывод                                           |
| ------------------ | --------------------------------------------------- | ---------------------------------------------------------------------- | ----------------------------------------------- |
| Стек               | React 19 + Vite + TS (близок: у них Vite 5, TS 5.9) | React 19 + Vite 5 + TS 5.9                                             | ✅ совместимы                                   |
| Архитектура        | Kernel → Services → Panels; DI lazy registerFactory | Монолит App.tsx + хук + каталог                                        | Наша сильнее                                    |
| Состояние          | Zustand (+ Dexie персистентность)                   | CopilotKit-стор агента (RAM, без персистентности)                      | Наша сильнее                                    |
| События            | EventBus (единственная шина)                        | SSE AG-UI-события (HTTP-транспорт)                                     | Эквивалент по роли; у нас нет сетевой прослойки |
| Данные             | Dexie/IndexedDB/sql.js                              | Нет персистентного слоя вообще                                         | Наша сильнее                                    |
| LLM                | LLMRegistry                                         | OpenRouter через httpx; 3 профильных вызова                            | Наша сильнее (registry vs хардкод)              |
| Поиск              | Orama BM25 + embeddings                             | Нет (вход один документ)                                               | Наша сильнее                                    |
| Генеративный UI    | **Нет**                                             | ✅ A2UI: каталог 53 типов, 3-стадийный LLM-пайплайн, variety, fallback | **Их уникальная capability**                    |
| Агентный UI-статус | Частично (AssistantPanel)                           | progress/activity_log/события в реальном времени                       | Дополнение                                      |
| Markdown → дашборд | **Нет**                                             | ✅ полный конвейер с классификацией и layout-выбором                   | **Их уникальная capability**                    |
| Мультиагентность   | Дебаты, синтез, workflows                           | Один агент с 2 инструментами                                           | Наша сильнее                                    |
| Тесты              | (нет данных)                                        | 621 Python + 34 vitest + e2e                                           | Образцовая дисциплина для 6-дневного проекта    |

### Итоги по шести пунктам

1. **Уже есть у нас**: агентная инфраструктура (LLMRegistry, дебаты, workflows), персистентность, поиск, шина событий, DI, панели. Всё, что у них — «надстройка над UI», у нас — «фундамент под UI».
2. **Новые возможности у них**: (а) генеративный UI по закрытому каталогу — агенты создают интерфейсы; (б) конвейер markdown→дашборд с классификацией/layout; (в) семантические зоны как модель организации дашборда; (г) variety-enforcement как guarantee против «дашборда из одинаковых карточек»; (д) агентный progress/activity-log как UI-паттерн.
3. **Лучшие реализации**: их `build_a2ui_component` — эталон defensive-нормализации LLM-вывода (case-insensitive типы, парсинг «+23%», восстановление обрезанного JSON, fallback-карточка); их трёхуровневая валидация (Pydantic → variety → рендер-защита) — образец конвейера доверия к LLM-данным.
4. **Архитектурные конфликты**: (а) у них нет персистентности — наш цикл «дашборд → Dexie → переоткрытие» требует собственной схемы хранения спек; (б) их интерактивность замкнута локально — для «агент оперирует интерфейсом» нужен канал событий UI→агент, у них отсутствующий; (в) Catalog у них — глобальный статический объект, у нас DI-паттерн требует регистрации через registerFactory; (г) их зоны зашиты в App.tsx — у нас должно быть декларативно конфигурируемо на уровне Panels.
5. **Переиспользуемые компоненты**: валидатор A2UI (a2ui-validator.ts — переносится почти как есть), variety-enforcement (обе копии), layout-engine (width→grid), ~20 презентационных компонентов (переписать под наш UI-kit), промпт-контракты (prompts.py), `_recover_truncated_components` (алгоритм).
6. **Возможности интеграции**: см. раздел 7 — ключевой сценарий: «Research Cockpit генерирует дашборд по итогам дебатов/исследования; агент и пользователь смотрят на один и тот же агентно-сгенерированный интерфейс; действия в интерфейсе возвращаются агенту через EventBus».

---

## 7. Предложения интеграции

### 7.1. Д1. A2UI-слой SuperAgents OS: каталог + валидатор + рендерер (P0)

- **Feature**: базовый механизм «UI как данные»: типизированные спецификации компонентов, закрытый каталог, валидация, рекурсивный рендерер.
- **Исходные файлы**: `frontend/src/lib/a2ui-catalog.tsx` (реестр), `frontend/src/components/A2UIRenderer.tsx` (рендер + Unknown-card + A2UIDebugger), `frontend/src/utils/a2ui-validator.ts` (валидатор), `frontend/docs/A2UI_PROTOCOL.md` (контракт), `agent/a2ui_generator.py:101-172` (Pydantic-модель).
- **Техническая реализация (у них)**: `Record<string, ComponentRenderer>`; рендерер рекурсивен; незарегистрированный тип → жёлтая карточка с дампом; валидатор проверяет 11 классов ошибок.
- **Адаптация для нас**: TypeScript-модуль в ядре: `src/a2ui/types.ts` (A2UISpec), `src/a2ui/catalog.ts` — регистрация через DI `registerFactory('a2ui.catalog', ...)`; рендерер-компонент `<A2UIHost spec={...}/>`; валидатор — перенос их файла (чистая функция, нет зависимостей); рендереры компонентов — на нашем UI-kit, начиная с ~15 самых ценных (см. §4.3). Отличия: отказ от `zone`-зашивки — зоны как конфиг плагина дашборда.
- **Точки интеграции**: DI-ядро (регистрация), Panels (A2UIHost как универсальная панель-«рамка»), EventBus (`a2ui:render`, `a2ui:error`).
- **Зависимости**: нет внешних (валидатор — чистый TS).
- **Сложность**: **средняя** (механизм — низкая; порт ~15 компонентов — основная работа).
- **Риски**: расхождение каталогов бэк/фронт (у них уже 53≠54) — лечится генерацией типов из единого источника (у нас: JSON-схема каталога в Dexie + TS-типы из неё).
- **Выгоды**: единый механизм для всех агентных интерфейсов; безопасность (никакого LLM-HTML); тестируемость UI-спеками.

### 7.2. Д2. Пайплайн «research → дашборд» на LLMRegistry (P0)

- **Feature**: превращение результатов исследований/дебатов в дашборд: анализ → выбор структуры → выбор компонентов → сборка.
- **Исходные файлы**: `agent/llm_orchestrator.py` (весь), `agent/prompts.py` (промпт-контракты: `format_content_analysis_prompt`, `format_layout_selection_prompt`, `format_component_selection_prompt`), `agent/content_analyzer.py` (parse_markdown), `agent/layout_selector.py`.
- **Техническая реализация (у них)**: 3 LLM-вызова с понижением температуры (0.7 → 0.4 на компонентах), лимит контекста 30k, JSON-контракт, восстановление обрезанного JSON, эвристический fallback-контур без LLM.
- **Адаптация**: сервис `DashboardCompilerService`: вход — артефакты SuperAgents OS (markdown-отчёты дебатов, результаты Research-агентов, WikiBrain-заметки); вместо OpenRouter — LLMRegistry-профили («analysis», «layout», «components» — можно разными моделями); вместо SSE — **EventBus-события** `dashboard:component:added` (наш аналог их стриминга в state); зона/width — как у них; их `parse_markdown` переносим в TS (он regex- based, тривиален); их `_recover_truncated_components` — переносим дословно (алгоритм, 60 строк).
- **Точки интеграции**: Research Cockpit (кнопка/автотриггер «Собрать дашборд»), WikiBrain (дашборд по заметке/топику), дебаты (итоговая витрина).
- **Зависимости**: Д1; LLMRegistry.
- **Сложность**: **средняя**.
- **Риски**: качество промптов решает всё — стартовать с их формулировок (они отлажены на 5 демо-документах и 34 variety-тестах) и адаптировать под наши артефакты; стоимость 3 вызовов на дашборд (у нас будет П3-подобный учёт из предыдущего отчёта).
- **Выгоды**: главная новая capability ОС — «исследование превращается в интерактивный артефакт».

### 7.3. Д3. Variety-enforcement как сервис качества UI (P1)

- **Feature**: гарантия разнообразия сгенерированного UI (≥N типов, ≤K подряд, ≤D% доминирования) — защита от «LLM зациклился на одной карточке».
- **Исходные файлы**: `agent/prompts.py:684` (`validate_component_variety`), `frontend/src/utils/variety-enforcement.ts` (+ `suggestDiverseType`, `wouldViolateVariety` — их фронтовая версия даже полнее), `agent/tests/test_prompts.py`, `frontend/src/utils/__tests__/variety-enforcement.test.ts` (34 кейса).
- **Техническая реализация**: чистые функции над массивом спек; suggestDiverseType подсказывает замену.
- **Адаптация**: TS-модуль `a2ui/variety.ts` — перенос их фронтовой версии + параметризация правил (VARIETY_RULES как конфиг); вызов в Д2 после LLM-выбора; violations → EventBus-событие + лог в панель.
- **Точки интеграции**: Д2; возможный ретрай-контур (если violations — повторный уточняющий LLM-вызов, у них его нет — только WARNING).
- **Зависимости**: Д1.
- **Сложность**: **низкая**.
- **Риски**: нет; правила эмпирические — параметризовать.
- **Выгоды**: детерминированный контроль качества LLM-генерации UI; переносится вместе с тестами.

### 7.4. Д4. Агентный статус-стрим: progress + activity_log + zones (P1)

- **Feature**: UI-модель жизненного цикла агентной работы: status/idle…complete, progress 0-100, current_step, activity_log[] — синхронизируемые в реальном времени.
- **Исходные файлы**: `agent/agent.py` (DashboardState, обновления в инструментах: progress 20→40→50→95→100), `frontend/src/App.tsx` (loading-вью: progress-бар + лог + стримящиеся компоненты), `frontend/src/hooks/useDashboardAgent.ts`.
- **Адаптация**: это у нас почти есть (EventBus!) — недостаёт стандартизированной **схемы статуса агентной задачи** для UI: `AgentTaskStatus {status, progress, currentStep, activityLog[]}` в Zustand-сторе, обновляемая через EventBus-события `agent:task:progress`; панели (Research Cockpit, дебаты, компиляция дашбордов) подписываются единым компонентом `<AgentTaskProgress taskId=.../>`.
- **Точки интеграции**: EventBus, AssistantPanel, Research Cockpit.
- **Зависимости**: нет.
- **Сложность**: **низкая**.
- **Риски**: нет.
- **Выгоды**: единый UX наблюдения за агентами; их модель проверена в бою.

### 7.5. Д5. Персистентные дашборды как панели (P1)

- **Feature**: сохранение сгенерированных дашбордов, переоткрытие, обновление.
- **Исходная реализация**: ❌ отсутствует у них (refresh = потеря) — мы делаем сами; их вклад — формат данных (сериализуемые спеки это позволяют).
- **Адаптация**: таблица Dexie `dashboards {id, title, sourceRef, specComponents[], zones, createdAt, updatedAt}`; панель-плагин «Agent Dashboard» в реестре панелей; сгенерированный дашборд = панель, которую агент может «перегенерировать» (диф-обновление компонентов по id).
- **Точки интеграции**: Panels, Dexie, WikiBrain (линковка дашборда на заметки-источники — их TLDR/KeyTakeaways из Source-view).
- **Зависимости**: Д1, Д2.
- **Сложность**: **средняя**.
- **Риски**: версионирование спек (эволюция каталога) — поле `catalogVersion` в записи.
- **Выгоды**: превращение «одноразовых просмотров» в накопленные исследовательские артефакты — то, чего у проекта-донора нет вовсе.

### 7.6. Д6. Канал действий UI → агент (P2)

- **Feature**: интерактивные компоненты дашборда отправляют события агенту (клик по ноде графа → запрос исследования; выбор в таблице → уточнение; кнопка → запуск workflow).
- **Исходная реализация**: ❌ у них не реализовано (только onTagClick-заглушки); концепт следует из AG-UI (ToolCall-контур) и их же модели props (компоненты уже принимают onTagClick-колбэки).
- **Адаптация**: расширение A2UISpec: опциональное поле `actions: {onEvent: string /* EventBus-топик */, payload}`; `<A2UIHost>` инжектит обработчики, публикующие `a2ui:action:{topic}` в EventBus; подписчики — AssistantService, Research-агенты, WikiBrain (например, TagCloud-клик → поиск по тегу в Orama — прямая синергия с нашим BM25).
- **Точки интеграции**: Д1 (рендерер), EventBus, AssistantService, WikiBrain.
- **Зависимости**: Д1.
- **Сложность**: **средняя-высокая** (дизайн контракта действий + безопасность).
- **Риски**: канал «UI-событие → агент» открываетprompt-инъекции через данные (компонент с вредоносным payload) — обязательна валидация payload по JSON-схеме и allowlist топиков.
- **Выгоды**: завершает концепцию «агенты оперируют своими интерфейсами»; дашборд становится живым пультом, а не постером.

### 7.7. Д7. Эвристический fallback-контур генерации (P2)

- **Feature**: генерация дашборда без LLM (или при его недоступности): rule-based анализ + маппинг документ→компоненты.
- **Исходные файлы**: `agent/a2ui_generator.py:5037` (`orchestrate_dashboard` — полный без-LLM пайплайн), `agent/layout_selector.py` (rule-based правила), `agent/content_analyzer.py:291` (`_classify_heuristic`), 435 тестов test_a2ui_generator.py проходят **без API-ключа**.
- **Адаптация**: TS-порт эвристик; в Д2 — graceful degradation: LLMRegistry недоступен → эвристический дашборд (пусть проще, но есть).
- **Зависимости**: Д1, Д2.
- **Сложность**: **средняя**.
- **Выгоды**: устойчивость к сбоям LLM; бесплатные быстрые превью; тестируемость конвейера без токенов.
- **Риски**: дублирование правил с LLM-путём — держать единый конфиг.

### Reject — что НЕ принимать

- **CopilotKit v2 как слой состояния**: у нас Zustand + EventBus; двойная сторa и `agents__unsafe_dev_only`-хаки нам не нужны. Берём паттерн (агентный state-sync), не библиотеку.
- **SSE/AG-UI HTTP-транспорт**: у нас один рантайм — EventBus решает то же без сетевого слоя. AG-UI имеет смысл только если мы захотим внешних агентов (отдельное решение, P2+).
- **`transform_sse_stream` (PascalCase→SCREAMING_SNAKE)**: чистый костыль совместимости — не образец для подражания.
- **Layout-selector как отдельная LLM-стадия**: 7 «layout-типов» почти не влияют на итог (зоны важнее) — у нас объединить выбор layout+зон в один вызов с выбором компонентов (экономия вызова; их же данные это подтверждают: layout_decision в основном подставляет дефолты).
- **Framer-motion-обвязка**: анимации — вкусовщина нашего UI-kit.
- **Зашивка зон в App.tsx**: берём zones как данные, не как код вью.

---

## 8. Безопасность и надёжность

| Аспект                    | Реализация в проекте                                                                                                                                                                                                                  | Оценка                 | Что брать нам                                                                                  |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | ---------------------------------------------------------------------------------------------- |
| Валидация агентного UI    | Pydantic-модель + закрытый каталог 53 типов + `validate_component_props` + фронтовый валидатор (11 классов ошибок)                                                                                                                    | ✅ Сильная             | Полный конвейер; у нас добавить JSON-Schema на props per-type (у них только partial)           |
| Allowlist компонентов     | `VALID_COMPONENT_TYPES` — LLM не может вывести тип вне каталога                                                                                                                                                                       | ✅ Сильная             | Да, как основа                                                                                 |
| Untrusted data            | `is_valid_external_url()` — отсечение относительных путей/localhost; URL в href только http(s)                                                                                                                                        | ⚠️ Частично            | Санитайзинг URL-пропсов; у нас добавить проверку схемы + rel=noopener                          |
| XSS                       | **Ни одного `dangerouslySetInnerHTML`** в кодовой базе (проверено grep); всё через React-пропсы; react-markdown для Source-view                                                                                                       | ✅ Сильная             | Подтверждённый паттерн «никогда не рендерить LLM-HTML»                                         |
| Разрешения / действия     | Интерактивность локальная; внешних действий нет; `abortRun()` — единственный контроль                                                                                                                                                 | ⚠️ Слабо (им не нужно) | Для Д6 — свой контур: allowlist действий + подтверждение опасных                               |
| Ресурсы                   | Лимит 30k симв. контекста; `max_tokens=16000`; глобальный счётчик ID; **нет лимита количества компонентов/глубины дерева на рантайме** (глубина проверяется валидатором на фронте, но рендер не защищён от аномально больших списков) | ⚠️ Средне              | Хардкапы: maxComponents (у них LLM-правило 15-25 — мягкое), maxDepth, maxProps                 |
| Отказоустойчивость стрима | Fallback-карточки на Unknown; recovery обрезанного JSON; эвристический контур; **но**: нет retry, нет реконнекта SSE, статус error не проставляется структурно                                                                        | ⚠️ Средне              | Их recovery-парсер + fallback-семантика; добавить retry с экспонентой                          |
| Приватность               | Ключи только в .env; но весь документ уходит в OpenRouter (внешний API); CORS `*`                                                                                                                                                     | ⚠️                     | У нас LLMRegistry может маршрутизировать на локальные модели — преимущество нашей архитектуры  |
| Лицензия                  | **Нет LICENSE**                                                                                                                                                                                                                       | ❌                     | Код не копировать; паттерны/алгоритмы/промпты — реализовывать самостоятельно с атрибуцией идеи |

**Безопасно принимать**: закрытый каталог, конвейер валидации, variety-enforcement, fallback-карточки, recovery-парсер JSON, отсутствие dangerouslySetInnerHTML, URL-санитайзер. **Требует доработки**: лимиты ресурсов, канал UI→агент (Д6), обработка ошибок стрима. **Не принимать**: CORS `*`, отправку сырого контента во внешние API без опции локальной модели.

---

## 9. Deliverables (сводные артефакты)

### B. Архитектурная диаграмма

```
┌────────────────────────────────────────────────────────────────────────────────────┐
│                    SECOND BRAIN RESEARCH DASHBOARD                                 │
│                                                                                    │
│  FRONTEND (React 19 + Vite + TS + Tailwind 4 + shadcn)                             │
│  ┌──────────────┐  ┌───────────────────┐  ┌─────────────────────────────────────┐  │
│  │ MarkdownInput│  │ App.tsx           │  │ pages/ (9 тестовых: ?showcase…)     │  │
│  │ (paste/.md)  │  │ 3 вью: input/     │  └─────────────────────────────────────┘  │
│  └──────┬───────┘  │ loading/dashboard │  ┌─────────────────────────────────────┐  │
│         │          │ ZONE_ORDER×7 зон  │  │ utils/a2ui-validator.ts (11 ошибок) │  │
│         ▼          └────────┬──────────┘  │ utils/variety-enforcement.ts        │  │
│  ┌──────────────────────────▼──────────┐  └─────────────────────────────────────┘  │
│  │ useDashboardAgent (useAgent CK v2)  │◄─ state: DashboardState (двойник Py)     │
│  │ setState / addMessage / runAgent /  │   componentsByZone (useMemo)             │
│  │ abortRun                            │                                          │
│  └──────────┬──────────────────────────┘                                          │
│             │  HttpAgent (@ag-ui/client) — SSE                     │
│  ┌──────────▼──────────────────────────────────────────────────────▼───────────┐  │
│  │ lib/a2ui-catalog.tsx: 54 типа → React-рендереры (закрытый каталог)          │  │
│  │ components/A2UIRenderer.tsx: рекурсивный рендер, children, layout/styling,  │  │
│  │   Unknown Component card, A2UIDebugger                                      │  │
│  │ lib/layout-engine.ts: width(full/half/third/quarter) → 12-col grid span     │  │
│  └──────────────────────────────────────────────────────────────────────────────┘  │
└──────────────────────────────────┬─────────────────────────────────────────────────┘
                                   │ AG-UI Protocol: POST / → SSE
                                   │ RUN_STARTED │ STATE_SNAPSHOT │ TEXT_MESSAGE_*
                                   │ TOOL_CALL_* │ RUN_FINISHED
                                   ▼
┌────────────────────────────────────────────────────────────────────────────────────┐
│  BACKEND (FastAPI/Starlette + Pydantic AI + OpenRouter)                            │
│                                                                                    │
│  main.py: to_ag_ui(StateDeps[DashboardState]) + SSE-трансформация имён событий    │
│                                                                                    │
│  agent.py: Pydantic AI Agent ── инструменты:                                       │
│    analyze_content ──► content_analyzer.parse_markdown (regex: заголовки/ссылки/   │
│    │                   YouTube/GitHub/код/таблицы) + эвристика классификации       │
│    │                 ──► llm_orchestrator.analyze_content_with_llm  [LLM-вызов 1] │
│    generate_components ──► select_layout_with_llm                  [LLM-вызов 2]  │
│    │                      (правила: code>5/tables>2/media>3/sections>10)           │
│    │                    ──► select_components_with_llm             [LLM-вызов 3]  │
│    │                      (JSON-контракт; temperature 0.4; 16k tokens; 30k конт.) │
│    │                    ──► extract_json_from_response + recovery обрезанного     │
│    │                    ──► expand_component_specs (батчи → атомы)                │
│    │                    ──► build_a2ui_component: нормализация типа (40 алиасов), │
│    │                      маппинг пропсов, unknown → CalloutCard-fallback         │
│    │                    ──► apply_layout_and_zone (дефолты зон/ширин)             │
│    │                    ──► validate_component_variety (≥4 типа, ≤2 подряд, ≤40%) │
│    └─ async yield компонентов → state.components (стрим) → StateSnapshotEvent      │
│                                                                                    │
│  a2ui_generator.py: A2UIComponent (Pydantic) + VALID_COMPONENT_TYPES (53)         │
│    + 46 фабрик generate_* + эвристический orchestrate_dashboard (без LLM)         │
│  tests/: 621 unit-тест                                                             │
└────────────────────────────────────────────────────────────────────────────────────┘
```

### C. Каталог компонентов — см. §4.1 (полная таблица с путями)

### D. Диаграмма data flow Agent→UI — см. §3.2 (посеквентная схема)

### E. Технические факты — см. §1 (таблица идентификации), §1.3 (зависимости), §2-§4

### F. Сравнение — см. §6

### G. Дорожная карта интеграции

| Приоритет  | Интеграция                                                                               | Сложность       | Зависимости        |
| ---------- | ---------------------------------------------------------------------------------------- | --------------- | ------------------ |
| **P0**     | Д1: A2UI-слой (каталог+валидатор+рендерер+15 компонентов)                                | средняя         | —                  |
| **P0**     | Д2: Пайплайн research→дашборд на LLMRegistry + EventBus-стрим                            | средняя         | Д1                 |
| **P1**     | Д3: Variety-enforcement (+тесты)                                                         | низкая          | Д1                 |
| **P1**     | Д4: Агентный статус-стрим (progress/activity)                                            | низкая          | —                  |
| **P1**     | Д5: Персистентные дашборды в Dexie как панели                                            | средняя         | Д1, Д2             |
| **P2**     | Д6: Канал действий UI→агент (EventBus-контур)                                            | средняя-высокая | Д1 (+безопасность) |
| **P2**     | Д7: Эвристический fallback-контур (без LLM)                                              | средняя         | Д1, Д2             |
| **Reject** | CopilotKit; SSE/AG-UI транспорт; отдельная LLM-стадия layout; зашивка зон; framer-motion | —               | —                  |

Рекомендуемый порядок: **Д1 → Д3 (быстрый выигрыш, вместе с тестами) → Д4 → Д2 → Д5 → Д7 → Д6**.

### H. Спецификация для имплементации в OpenCode Desktop

**Этап 1 — A2UI-ядро (Д1).** Создать `src/a2ui/`:

- `types.ts`: `A2UISpec {id, type: \`a2ui.${string}\`, props: Record<string, unknown>, children?: A2UISpec[], layout?: {width?: 'full'|'half'|'third'|'quarter'}, zone?: string, actions?: {topic: string, payload?: unknown}[]}`— модели по`frontend/docs/A2UI_PROTOCOL.md`и`a2ui-catalog.tsx:32-49`;
- `validator.ts`: порт `frontend/src/utils/a2ui-validator.ts` (функции `validateA2UIComponent`, `validateA2UIComponents`, `formatValidationResult`; 11 типов ошибок из `ValidationErrorType`);
- `catalog.ts`: `registerA2UIComponent(type, renderer, meta)`; регистрация в DI через `registerFactory('a2ui.catalog')`; `meta` включает обязательные пропсы (расширить их `validate_component_props`, a2ui_generator.py:425) и дефолтные zone/width (по `COMPONENT_DEFAULT_ZONES/WIDTHS`, llm_orchestrator.py:74-184);
- `A2UIHost.tsx`: рекурсивный рендер по образцу `A2UIRenderer.tsx:43-146` (Unknown-карточка, layout-обёртка,children) + публикация `a2ui:missing-component` в EventBus;
- `variety.ts`: порт `variety-enforcement.ts` + правила как конфиг (`{minTypes: 4, maxConsecutive: 2, maxDominance: 0.4}`); тесты — порт их 34 кейсов.

**Этап 2 — компоненты.** Порядок портирования (по ценности для Research Cockpit): DataTable(sortable), StatCard, KeyTakeaways, CalloutCard, CodeBlock(copyable), TimelineEvent, ComparisonTable, FeatureMatrix, MetricRow, TrendIndicator, TLDR, QuoteCard, LinkCard, RepoCard, TagCloud, StatusIndicator. Каждый — на компонентах SuperAgents OS; пропсы — по их интерфейсам (`A2UI/Data/StatCard.tsx` и т.д., пути в §4.1); толерантность к alias-пропсам (label||title, change/changeType→trend) сохранить.

**Этап 3 — компилятор дашбордов (Д2).** Сервис `DashboardCompilerService` (DI): `compile(source: {markdown | debateLog | researchResult}): AsyncGenerator<A2UISpec>`:

1. `parseMarkdown()` — TS-порт `content_analyzer.py:98-205` (regex-функции; YouTube/GitHub-паттерны взять дословно: строки 67-95);
2. LLM-анализ — LLMRegistry-профиль `dashboard-analysis`; промпт — адаптация `prompts.py:573` (format_content_analysis_prompt), выход JSON {document_type, entities, confidence};
3. LLM-компоненты — профиль `dashboard-components`, temperature 0.4, промпт — адаптация `format_component_selection_prompt` (prompts.py:634) + правила из system-prompt `llm_orchestrator.py:419-427` (покрытие всех секций, ≥6 типов, 15-25 компонентов); контекст — до 30k;
4. `extractJson()` + `recoverTruncatedComponents()` — TS-порт `llm_orchestrator.py:269-326` (посимвольный парсер глубины; обратить внимание на экранирование `\"` внутри строк — их код это учитывает);
5. `buildComponent()` — порт `build_a2ui_component` (llm_orchestrator.py:585+): case-нормализация типов (алиасы — их список `COMPONENT_TYPE_CANONICAL`), маппинг пропсов, fallback → CalloutCard;
6. зоны/ширины — таблицы дефолтов (llm_orchestrator.py:74-184);
7. каждый yield → EventBus `dashboard:component:added {dashboardId, spec}` + финал `dashboard:completed`.

**Этап 4 — статус и персистентность (Д4, Д5).** Zustand-стор `agentTasks`: `{[taskId]: {status, progress, currentStep, activityLog[]}}`; EventBus-события `agent:task:update`; панель `<AgentTaskProgress/>`. Dexie-таблица `dashboards` (§7.5); панель-плагин «Agent Dashboard»; в Research Cockpit — действие «Компилировать дашборд» (шаблон вызова этапа 3).

**Этап 5 (опционально) — действия UI→агент (Д6).** Контракт `actions` в A2UISpec; `A2UIHost` публикует `a2ui:action:{topic}`; allowlist топиков в конфиге панели; JSON-Schema-валидация payload; обработчики: AssistantService, WikiBrain (TagCloud→Orama-поиск по тегу), Research-запуски.

**Тесты**: порт их Python-тестов как vitest: variety (34 кейса — есть готовые), генераторы компонентов (структурные проверки типа/пропсов — по образцу test_a2ui_generator.py), recovery-парсер (edge-cases обрезанного JSON), e2e: генерация дашборда из фикстуры без LLM (эвристический контур — этап Д7 при необходимости).

### I. Недостающая информация и неверифицированные утверждения

1. **README vs код (расхождения)**: README обещает endpoint `/agent` и `/ag-ui/stream` — в коде только `POST /`, `/info`, `/health` (main.py:219-221). README заявляет «StateDelta, JSON Patch (RFC 6902)» как механизм — в собственном коде проекта применение патчей не найдено (зависимость fast-json-patch объявлена, не импортируется; эмитятся StateSnapshot-события). Модель по умолчанию: README — claude-sonnet-4, код — claude-haiku-4.5. Заявлено «59 A2UI components» — фактически: 53 типа в бэкенд-каталоге, 54 рендерера на фронте, 50 файлов React-компонентов.
2. **AG-UI внутри Pydantic AI/CopilotKit**: механика `to_ag_ui()` и форматы RunAgentInput/Output не читались (внешние библиотеки) — описание в §3 основано на их публичных API и поведении, наблюдаемом в коде проекта.
3. **Точное число звёзд/форков**: GitHub API был rate-limited в момент проверки; 107★/32 fork — со страницы репозитория (WebFetch). Числа могли измениться.
4. **Runtime-поведение** (реальная генерация через OpenRouter, качество LLM-компонентов) не проверялось — нет API-ключа; выводы о качестве основаны на коде, промптах, тестах и 30 скриншотах в `screenshots/`.
5. **Внешние стандарты**: заявленная «A2UI v0.8» — собственная спецификация проекта, а не внешний стандарт; соответствие внешним A2UI-инициативам не проверялось.
6. **Linear-issues DYN-184…228**: только IDs в `.linear_project.json`; содержание задач недоступно.
7. **Лицензионные намерения автора** неизвестны (как и в первом отчёте); перед любым копированием кода — запросить MIT/Apache у автора (Cole Medin активен, отвечает на PR).
8. **E2e-тесты** не запускались (нет окружения); их содержание прочитано как спецификация поведения.
