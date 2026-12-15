# NotebookLM MCP как внешний исследовательский движок для SuperAgents OS

## Технический исследовательский отчёт (deep technical research brief)

**Дата:** 9 декабря 2026 г.
**Версия:** 1.0
**Статус:** исследовательская оценка (не реализация)
**Хост-система:** SuperAgents OS (репозиторий [egilyad/ai-os-new](https://github.com/egilyad/ai-os-new), v4.5.0)
**Объекты исследования:** [jacob-bd/gemini-notebook-mcp-cli](https://github.com/jacob-bd/gemini-notebook-mcp-cli), [CharlieCardenasToledo/gemini-notebook-mcp](https://github.com/CharlieCardenasToledo/gemini-notebook-mcp), [Rafaspaziani/notebooklm-mcp](https://github.com/Rafaspaziani/notebooklm-mcp), официальный Gemini Notebook API и экосистема

**Метод верификации.** Каждый ключевой факт в отчёте промаркирован уровнем достоверности: **[V]** (verified — проверено первой рукой: прочитан исходный код из tarball-снапшотов `main`-ветки, локального клона ai-os-new, реестров PyPI/npm, официальных страниц документации), **[R]** (README claim — заявлено в README/документации проекта, в коде не подтверждено), **[U]** (unverified — не удалось подтвердить; GitHub REST API с данного IP исчерпал лимит 403, метрики звёзд взяты из отрендеренных страниц). Приложение Д воспроизводит все контрольные проверки.

**Важное замечание о терминах.** 16 июля 2026 г. Google переименовал NotebookLM в **Gemini Notebook** [V, 1]; веб-приложение переехало на `notebook.google.com`. В отчёте сохраняется название «NotebookLM» там, где речь о репозиториях и историческом названии, и «Gemini Notebook» — о текущем продукте Google. Кодовые идентификаторы, имена файлов, RPC-ID и названия инструментов оставлены в оригинале.

---

# 1. Резюме для руководителя (Executive Summary)

**Вопрос исследования.** Может ли Google NotebookLM (Gemini Notebook) в связке с существующими open-source MCP-коннекторами стать внешней подсистемой исследования и обработки знаний для SuperAgents OS — без замены существующего Wiki-Brain?

**Краткий ответ.** Технически — да, зрелые коннекторы существуют и покрывают 8 из 8 шагов целевого рабочего процесса. Но прямая интеграция в production сейчас преждевременна: **все неофициальные коннекторы стоят на недокументированных внутренних API Google** (или DOM-автоматизации), что создаёт неустранимый риск поломки и изменения условий использования, а **официальный Gemini Notebook API (public preview с ноября 2026) пока не умеет главное — запрашивать блокнот с цитатами**. Рекомендация: **ЭКСПЕРИМЕНТ** — ограниченный интеграционный контур поверх существующей MCP-инфраструктуры SuperAgents OS с архитектурой «adapter-behind-MCP», готовой к замене бэкенда на официальный API, без втягивания недокументированного клиента в ядро системы.

**Ключевые находки:**

1. **Из трёх заданных репозиториев реально независимых проектов два.** [jacob-bd/gemini-notebook-mcp-cli](https://github.com/jacob-bd/gemini-notebook-mcp-cli) (Python, 55 MCP-инструментов, ~6,7 тыс. звёзд [U], 2428 тестов, v0.17.0 от 09.12.2026 — день исследования) — доминирующий проект; [Rafaspaziani/notebooklm-mcp](https://github.com/Rafaspaziani/notebooklm-mcp) — его пассивное зеркало-форк на v0.9.11 без единого собственного коммита [V]. [CharlieCardenasToledo/gemini-notebook-mcp](https://github.com/CharlieCardenasToledo/gemini-notebook-mcp) (TypeScript, 32 инструмента) — активное продолжение архивированного PleasePrompto/notebooklm-mcp.

2. **Два разных технических подхода.** jacob-bd не использует браузерную автоматизацию для операций с данными: клиент напрямую вызывает внутренний RPC-протокол Google `batchexecute` (~60 реверс-инжиниренных RPC-ID захардкожены в `core/base.py:262-336`) [V], а браузер нужен только для извлечения cookies аутентификации (CDP, без Playwright). Toledo наоборот — чистая DOM-автоматизация через Patchright (stealth-форк Playwright), вообще без обращения к внутренним API [V]. Это создаёт разные профили хрупкости: RPC-ID могут ротироваться Google без предупреждения; DOM-селекторы ломаются от любого редизайна UI.

3. **Аутентификация — самое слабое место.** Ни один неофициальный коннектор не использует OAuth: все переигрывают сессионные cookies личного Google-аккаунта (`SID`, `HSID`, `SSID`, `APISID`, `SAPISID` + CSRF-токен `SNlM0e`) [V]. Cookies живут недели, хранятся на диске (у jacob-bd — опционально AES-256-GCM + OS keychain [V]), фактически являются полными учётными данными аккаунта. Никогда не хранить их в открытом виде и не передавать агентам — прямо подтверждено всеми тремя проектами.

4. **Официальный API закрывает не ту половину задачи.** Gemini Notebook API (consumer, `notebook.googleapis.com`, public preview с ~04.11.2026, бесплатный, OAuth 2.0) умеет: создавать блокноты, добавлять источники (URL, YouTube, текст, файлы до 200 МиБ), читать статус [V, 2, 3]. НЕ умеет: чат/запросы к блокноту, генерацию артефактов (аудио и др.), удаление, Google Drive — всё это «roadmap» без дат [V, 4]. Официальный remote MCP Google (`notebook.googleapis.com/mcp`, 7 инструментов) повторяет те же ограничения [V, 5]. Enterprise-версия (pre-GA, Discovery Engine) умеет генерировать Audio Overviews, но стоит от $135/мес и для бизнес-аккаунтов [R, 6].

5. **SuperAgents OS уже готов к интеграции наполовину.** В кодовой базе уже есть: `MCPService` с методом `registerLocalServer()` для in-process MCP-серверов [V, проверено в клоне], паттерн `WikiBrainMcpServer` (4 инструмента `wiki.*`), EventBus (566 уникальных типизированных событий с Zod-схемами [V — точнее, чем «286» в предварительном досье]), Dexie (131 таблица в v45 [V]), персонаж ResearchAgent (`agent-research`). Конфликт имён: локальный `NotebookService` (rivals10) уже существует — внешний сервис должен получить другое имя [V].

6. **Рабочий процесс «8 шагов» поддерживается коннектором jacob-bd напрямую на 8 из 8 шагов** (создание блокнота → импорт 20–30 источников → запросы с разных перспектив → цитаты → сравнение → бриф → сохранение в Wiki-Brain → проверка человеком), но шаги 5 (дебаты) и 7 (синхронизация с Wiki-Brain) требуют оркестрации на стороне SuperAgents OS — сам MCP-сервер о дебатах ничего не знает.

7. **Риски и вокруг.** Двухдневная активность релизов jacob-bd (11+ релизов за ноябрь–декабрь 2026) показывает и силу (живучесть), и хрупкость (Google меняет RPC-ID на ходу: `izAoDd` → `ozz5Z` фиксируется в коде с комментарием «Google is rolling out a new RPC» [V]). PleasePrompto/notebooklm-mcp (3,4 тыс. звёзд) архивирован в сентябре 2026 с предупреждением «may stop working» [V, 7]. Master-token Android-бэкенд notebooklm-py (20,5 тыс. звёзд) ещё мощнее, но требует полный аккаунт-токен [V].

**Финальная рекомендация: ЭКСПЕРИМЕНТИРОВАТЬ (см. раздел 9).** Построить минимальный PoC-контур за ~5–7 рабочих дней силами одного инженера, с изоляцией через существующую MCP-инфраструктуру, выделенным Google-аккаунтом, и явными критериями успеха/провала (раздел 8). Не интегрировать в ядро. Отложить решение о production до выхода официального API-метода запросов (roadmap) или стабилизации Enterprise API.

---

# 2. Исследование репозиториев

## 2.1. Сводная идентификация

| Характеристика   | jacob-bd/gemini-notebook-mcp-cli                         | CharlieCardenasToledo/gemini-notebook-mcp                                                        | Rafaspaziani/notebooklm-mcp                   |
| ---------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| Природа проекта  | Оригинальный проект («Gemini Notebook CLI & MCP Server») | Развитие архивированного PleasePrompto/notebooklm-mcp (README о форке, дивергентная история [R]) | **Пассивное зеркало jacob-bd** на v0.9.11 [V] |
| Версия           | v0.17.0 (09.12.2026) [V: pyproject + PyPI]               | v2.5.0 в репо; npm 2.4.1 (29.11.2026) [V: package.json + registry]                               | v0.9.11 (13.08.2026) [V: pyproject]           |
| Язык/рантайм     | Python ≥3.11                                             | TypeScript, Node ≥22.13                                                                          | Python ≥3.11 (копия апстрима)                 |
| Пакет            | PyPI `notebooklm-mcp-cli` [V]                            | npm `@charlie.act7/gemini-notebook-mcp` [V]                                                      | Публикует только апстрим                      |
| Звёзды           | ~6.7k [U]                                                | 0 [U]                                                                                            | 0 [V: страница]                               |
| Лицензия         | MIT [V]                                                  | MIT (копирайт PleasePrompto сохранён) [V]                                                        | MIT [V]                                       |
| MCP-инструментов | **55** [V: пересчитано в снапшоте]                       | **32** [V: пересчитано в снапшоте]                                                               | 43 (= апстрим v0.9.11) [V]                    |
| Механизм         | Прямые внутренние RPC `batchexecute` [V]                 | DOM-автоматизация (Patchright) [V]                                                               | Как апстрим [V]                               |
| Тесты            | 201 файл, 2 428 функций [V]                              | 24 файла, 124 кейса [V]                                                                          | 31 файл (апстрим) [V]                         |

_Таблица 1. Идентификация трёх заданных репозиториев. Маркировка достоверности — в тексте._

## 2.2. jacob-bd/gemini-notebook-mcp-cli — доминирующий проект

### 2.2.1. Архитектура и организация кода

Проект устроен как многослойное Python-приложение (430 файлов) с двумя бинарными точками входа из одного пакета [V, `pyproject.toml:57-62`]:

```toml
[project.scripts]
nlm = "notebooklm_tools.cli.main:cli_main"              # CLI (Typer)
notebooklm-mcp = "notebooklm_tools.mcp.server:main"     # MCP-сервер (FastMCP)
```

Слои [V, дерево из tarball]: `core/` — RPC-клиент (`BaseClient` в `core/base.py`, 1 509 строк; `NotebookLMClient` в `core/client.py` компонует 12 доменных миксинов: Export, Download, Studio, Research, Conversation, Source, Sharing, Notebook, Notes, Labels, Collections, Usage); `services/` — бизнес-логика, общая для CLI и MCP (паритет проверяется тестами `tests/test_mcp_cli_parity.py` [V]); `mcp/tools/` — 25 модулей с функциями-инструментами, декорированными `@logged_tool()` (чувствительные — `@unlogged_tool()`, например `source_search` для приватности [V]); `cli/` — Typer-приложение с 20 командными модулями; `utils/cdp.py` (~2 300 строк) — собственная реализация Chrome DevTools Protocol поверх `websocket-client` [V].

**Ключевое архитектурное решение:** браузер используется ТОЛЬКО для получения cookies при входе; все операции с данными — обычные HTTP-вызовы (httpx) внутренних эндпоинтов Google. В зависимостях нет Playwright/Puppeteer/Selenium [V: проверен `pyproject.toml` + grep по дереву].

### 2.2.2. Механизм: недокументированный протокол batchexecute

Все операции отправляются на `https://notebooklm.google.com/_/LabsTailwindUi/data/batchexecute` [V, `core/base.py:233-236`] — классический RPC-протокол Google-веб-приложений: тело формы `f.req=[[["wXbhsf", "[params]", null, "generic"]]]` + CSRF-токен `at=`, URL-параметры `rpcids`, `bl` (build label), ответы с анти-XSSI префиксом `)]}'`. В коде захардкожено ~60 реверс-инжиниренных RPC-ID [V, `core/base.py:262-336`], выборочно:

```python
RPC_LIST_NOTEBOOKS = "wXbhsf"     # перечислить блокноты
RPC_CREATE_NOTEBOOK = "CCqFvf"     # создать блокнот
RPC_DELETE_NOTEBOOK = "WWINqb"    # удалить блокнот
RPC_ADD_SOURCE = "izAoDd"         # URL/текст/Drive (legacy)
RPC_ADD_SOURCE_V2 = "ozz5Z"       # URL-источники (новый rollout, issue #121)
RPC_CREATE_STUDIO = "R7cb6c"     # аудио/видео и все артефакты Studio
RPC_START_FAST_RESEARCH = "Ljjv0c"   # быстрое исследование (web/Drive)
RPC_START_DEEP_RESEARCH = "QA9ei"    # глубокое исследование (web)
RPC_GET_USAGE = "EylDcb"         # остаток квоты
```

Потоковые запросы к блокноту идут отдельным эндпоинтом `/_/LabsTailwindUi/data/...LabsTailwindOrchestrationService/GenerateFreeFormStreamed` с 9-слотовой структурой запроса [V, `core/conversation.py:540-573`]. Файловая загрузка — трёхшаговый resumable-протокол `x-goog-upload-*` (адаптирован из notebooklm-py, признано в комментарии кода [V, `core/sources.py:15`]).

**Инженерия вокруг хрупкости** (всё [V]): переменная окружения `NOTEBOOKLM_RPC_OVERRIDES` позволяет горячо патчить ротированные RPC-ID без релиза («Lets users hot-patch rotated batchexecute method IDs without a release» — дословно из docstring `core/base.py:116-120`); закреплённые фолбэки build-label; retry с экспоненциальным backoff для 429/RESOURCE_EXHAUSTED; мутации «fail closed» (не повторяются при неоднозначном ответе сервера), только read-only RPC из allowlist `_REPLAY_SAFE_READ_RPCS`; красация cookies из логов.

### 2.2.3. Аутентификация и работа с Google-аккаунтом

Без OAuth и API-ключей: воспроизведение сессионных cookies реального браузера [V]:

```python
REQUIRED_COOKIES = ["SID", "HSID", "SSID", "APISID", "SAPISID"]  # core/auth.py:438
match = re.search(r'"SNlM0e":"([^"]+)"', html)  # CSRF из WIZ_global_data
```

Вход (`nlm login`) запускает реальный браузер пользователя (Chrome/Brave/Edge/Arc/Vivaldi/Opera; Firefox читает `cookies.sqlite` напрямую [V]) с `--remote-debugging-port`, пользователь входит в Google вручную, cookies извлекаются через CDP-команду `Network.getAllCookies` [V, `utils/cdp.py`]. Хранение: `~/.notebooklm-mcp-cli/profiles/<имя>/cookies.json`; **защищённый режим** — AES-256-GCM шифрование с ключом в OS keychain (`keyring`), TOCTOU-безопасная запись, отказ от симлинков [V, `core/credential_store.py`]. Трёхслойное самовосстановление сессии: (1) обновление CSRF/сессии, (2) перечитывание cookies с диска, (3) headless-повторный вход через сохранённый профиль браузера [V, `core/base.py:996-1110`]; ограничение: браузеро-зависимые cookies `PSIDTS` нельзя обновить из чистого HTTP-клиента [V, комментарий в коде]. Экспериментальный CDP-транспорт `NOTEBOOKLM_RPC_TRANSPORT=cdp` выполняет те же POST через `fetch` внутри сохранённого браузерного профиля, когда Google отклоняет replay-запросы как не-браузерные [V, `core/cdp_transport.py`]. Мультиаккаунтность через именованные профили [V].

### 2.2.4. Инструменты MCP — полный реестр

**55 инструментов** [V — пересчитано независимо по декораторам в снапшоте; совпадает с README]. Полный реестр — в Приложении Б; структура групп:

| Группа            | Инструменты (перечислены полностью)                                                                                                                                                                                               |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Блокноты (6)      | `notebook_list`, `notebook_get`, `notebook_describe`, `notebook_create`, `notebook_rename`, `notebook_delete` (с confirm-гейтом)                                                                                                  |
| Источники (8)     | `source_add` (url/text/drive/file; bulk `urls`; 43 расширения файлов), `source_list_drive`, `source_sync_drive`, `source_rename`, `source_delete`, `source_describe`, `source_get_content`, `source_search` (эксперим., unlogged) |
| Чат (8)           | `notebook_query`, `notebook_query_start`, `notebook_query_status`, `chat_configure`, `chat_list`, `chat_get`, `chat_export`, `chat_save_to_note`, `chat_delete`                                                                   |
| Studio (4)        | `studio_create` (audio/video/report/flashcards/infographic/slide_deck/data_table/xlsx/interactive_report/comic), `studio_status`, `studio_revise`, `studio_delete`, `report`                                                      |
| Скачивание (3)    | `download_artifact`, `download_all_artifacts`, `export_artifact` (в Docs/Sheets)                                                                                                                                                  |
| Research (3)      | `research_start` (fast/deep), `research_status`, `research_import` (в т.ч. cited-only)                                                                                                                                            |
| Организация (11)  | `note`, `label` (server-side), `collection_*` (5), `tag` (локально), `alias` (локально)                                                                                                                                           |
| Шаринг (4)        | `notebook_share_status/public/invite/batch`                                                                                                                                                                                       |
| Автоматизация (3) | `batch`, `cross_notebook_query`, `pipeline`                                                                                                                                                                                       |
| Системные (5)     | `refresh_auth`, `save_auth_tokens`, `profile`, `usage_get`, `server_info`                                                                                                                                                         |

_Таблица 2. Группы 55 инструментов jacob-bd (все имена [V])._

Схемы инструментов автогенерируются FastMCP из Python type hints [V]; server name `gemini-notebook-mcp`; транспорты: stdio (по умолчанию), streamable-HTTP (127.0.0.1:8000, stateless по умолчанию из-за бага python-sdk#2416), legacy SSE [V, `mcp/server.py`]. Точка роста контекста: 55 инструментов — README сам советует выборочное включение групп через `NOTEBOOKLM_DISABLED_GROUPS` [V, `mcp/tool_groups.py` — 14 групп]. Безопасность: отказ привязки к не-loopback интерфейсу без `NOTEBOOKLM_ALLOW_EXTERNAL_BIND=1` с дословным предупреждением «binding externally exposes your Google cookies to anyone on the network» [V, `mcp/server.py:271-289`].

### 2.2.5. Цитирование и провенанс

Цитаты парсятся **из RPC-потока**, не из UI [V, `core/conversation.py:1067-1148`]: пассажи источников лежат в `type_info[3]`, ID родительского источника — `passage[1][5][0][0][0]`, процитированный текст — вложенные триплеты `[start, end, text]`. Возврат: `sources_used[]`, `citations {номер → source_id}`, `references[]` с полями `source_id`, `citation_number`, `chunk_id`, `cited_text` (реальный фрагмент источника), `cited_table` [V]. Номера [1], [2] в тексте ответа индексируются в `references` — **провенанс прослеживается до текста источника** [V]. История чата персистится на сторону Google (server-assigned conversation_id возвращается в потоке) и видна в веб-UI [V, `core/conversation.py:636-650`].

### 2.2.6. Артефакты, batch, кросс-ноутбучный поиск

- **Studio**: аудио (4 формата: deep_dive/brief/critique/debate), видео (10 стилей), отчёты, флешкарты/квизы, инфографики (11 стилей), слайд-деки (+ правка по слайдам через `KmcKPe`), таблицы/XLSX, интерактивные отчёты, **комиксы** (новое в v0.17.0) — всё [V, `core/studio.py` + `constants.py`].
- **Batch** — клиентский веер `ThreadPoolExecutor` поверх последовательных RPC (`services/batch.py`) [V]: запрос/добавление источников/создание/удаление/studio по спискам блокнотов.
- **cross_notebook_query** — тоже клиентская агрегация: один `notebook_query` на блокнот + сведение цитат [V, `services/cross_notebook.py`]. Это не серверный RPC.
- **Pipelines** — локальные YAML-шаги в `~/.notebooklm-mcp-cli/pipelines/` (встроенные: `ingest-and-podcast`, `research-and-report`, `multi-format`) [V]. Не функция Google.
- **Research**: fast (~30 с, ~10 источников) и deep (~5 мин, ~40 источников, только web) с импортом найденного, включая режим «только процитированное» [V].

### 2.2.7. Тесты, релизы, обслуживание

201 тестовый файл, 2 428 тестовых функций [V], включая security-тесты (редакция логов, изоляция креденшелов, path traversal), parity-тесты CLI↔MCP и e2e с живым входом (opt-in). Релизы: 11+ за 02.11–09.12.2026 [V, CHANGELOG]. 17+ контрибьюторов в кредитах [V]. Честный README: «Vibe Coding Alert» — автор не-разработчик, строил с ИИ-ассистентами, приглашает экспертов к рефакторингу [V]. Дисклеймер: «internal APIs … may not be aligned with Google's Terms of Service» [V, README:167-175].

## 2.3. CharlieCardenasToledo/gemini-notebook-mcp — DOM-автоматизация

### 2.3.1. Архитектура

TypeScript ~14,7 тыс. строк: `src/index.ts` (CLI + монтаж MCP-сервера на `@modelcontextprotocol/sdk` 1.32.2 [V]), `src/tools/definitions/*.ts` (декларативные схемы инструментов), `src/tools/handlers.ts` (1 719 строк реализации), `auth/auth-manager.ts` (1 090 строк), `session/browser-session.ts` (управление живым Chrome), `notebooklm/selectors.ts` (601 строка, **реестр селекторов с версией `2026.11.1`** и 8 локалями, «Last verified: 2026-11-29» [V]). Транспорты: stdio (по умолчанию) и Streamable-HTTP (POST/GET/DELETE `/mcp`, `/healthz`, `/readyz`, bearer-токен для не-loopback, лимит тела 1 МиБ, ≤32 сессий) [V, `src/transport/http.ts`].

### 2.3.2. Механизм: Patchright-автоматизация реального Chrome

`grep -rn "batchexecute" src/` → **0 совпадений** [V]. Всё взаимодействие — через CSS-селекторы: `textarea.query-box-input`, `button.submit-button`, `.to-user-container .message-text-content`, клики по кнопкам цитат со скрейпингом панели выдержек [V, `src/notebooklm/citations.ts`]. «Человеко-подобное» поведение: набор текста 160–240 WPM, задержки, Безье-траектории мыши — чтобы обойти обнаружение ботов Google [V, `src/utils/stealth-utils.ts`]. Устойчивость к изменениям UI: версионированный реестр селекторов, класс ошибки `UI_CHANGED`, ежемесячная live-реверификация [V, `docs/`].

### 2.3.3. Аутентификация

`setup_auth` открывает реальный Chrome (`chromium.launchPersistentContext`) на постоянном профиле `~/.local/share/notebooklm-mcp/chrome_profile/`, URL входа `accounts.google.com/...continue=notebook.google.com`, ожидание до 10 минут; персистенция — сам профиль + `storageState()` в `browser_state/state.json` (chmod 600) [V]. Проверяются критические cookies `SID, HSID, SSID, APISID, SAPISID, OSID, __Secure-1PSID, __Secure-3PSID` [V, `auth-manager.ts:36-46`]. **Шифрованного хранилища нет** — изоляция только каталогом профиля [V]. Есть legacy-код авто-входа по email/паролю, выключенный по умолчанию [V]. Мультиаккаунт через `--account` с изолированными поддеревьями [V].

### 2.3.4. Инструменты и возможности

32 инструмента [V — пересчитано], ключевые: `ask_question` (4 формата цитат: none/inline/footnotes/json; `clean`, `max_length`, `fresh_conversation`), `add_source` (**только url/text/youtube** — загрузка файлов и Drive «picker flows» не экспонированы [V]), `batch_add_sources` (≤25, последовательный), `generate_artifact` (**только `audio_overview`** — `export type ArtifactType = "audio_overview";` [V, `artifact-store.ts:7`]), цепочка персистентных заданий аудио с переживаемыми перезапусками сервера, локальная библиотека блокнотов (`list_notebooks` — только локальная; `remove_notebook` НЕ удаляет блокнот на стороне Google [V]; НО есть `list_account_notebooks` + `import_account_notebook` + `sync_library` для чтения живой учётной сетки [V]). **Кросс-ноутбучный поиск контента отсутствует** — только метаданный поиск по локальной библиотеке [V]. **Создания/удаления блокнотов на стороне Google нет** [V]. Каждый ответ несёт конверт `_provenance` (`via: "chrome-automation"`) и префикс-маркер «[AI-GENERATED via Google NotebookLM …]» с предупреждением рассматривать цитаты как недоверенный ввод [V, `src/tools/handlers.ts:307`, `src/utils/disclaimer.ts:17`].

### 2.3.5. Тесты, релизы, обслуживание

24 тестовых файла, 124 кейса с HTML-фикстурами в 5 локалях [V]; 4 CI-workflow (включая CodeQL, OIDC-публикацию); до 2.4.1 включительно релизы в npm с июля 2026 [V, registry]; последний коммит 05.12.2026 — проект активен [U: страница]. Открытый issue #21 — отказ `add_source` на корейской локали (не хватает селектора) — живой пример DOM-хрупкости [U: issues-страница]. 0 звёзд, один мейнтейнер [U].

## 2.4. Rafaspaziani/notebooklm-mcp — зеркало, не проект

README, бейджи и `pyproject.toml` указывают на апстрим jacob-bd [V — проверено повторно по raw-URL]:

```toml
[project.urls]
Homepage = "https://github.com/jacob-bd/gemini-notebook-mcp-cli"
Repository = "https://github.com/jacob-bd/gemini-notebook-mcp-cli"
Issues = "https://github.com/jacob-bd/gemini-notebook-mcp-cli/issues"
```

0 звёзд/форков, 756 коммитов — все авторства jacob-bd и контрибьюторов апстрима, последний синхронизирован 13.08.2026 («release: v0.9.11»), ни одного коммита Rafaspaziani в видимой истории [V]. **Техническая оценка этого репозитория = оценка апстрима на v0.9.11** (43 инструмента на тот момент; для исследований ссылаться на jacob-bd). Материальной ценности для SuperAgents OS не добавляет; в таблице сравнения (раздел 7.3) приводится как «апстрим 4 месяца назад».

## 2.5. Другие релевантные реализации (материальные отличия)

Полный обзор экосистемы — в досье [ecosystem.md](research/ecosystem.md); здесь — только проекты с **материально иными** возможностями:

1. **teng-lin/notebooklm-py** (20,5 тыс. звёзд [V через search API], PyPI `notebooklm-py` v0.8.7 [V], пуш 08.12.2026) — самый крупный неофициальный клиент. Уникальность: **двойной бэкенд** — batchexecute по умолчанию + **опциональный Android gRPC-бэкенд с мобильными bearer-токенами** (полностью обходит web build labels, RPC-ID и cookies; master-токен = «мощнейший полноаккаунтный креденшол», проект сам рекомендует выделенный аккаунт) [V, README]. Полное покрытие Studio-артефактов + cited chat + Deep Research + собственный MCP-сервер (stdio и remote через туннель) + REST-сервер + CLI + скиллы [V]. Для SuperAgents OS это главный «запасной» кандидат, если jacob-bd деградирует.

2. **PleasePrompto/notebooklm-mcp** (3,4 тыс. звёзд, **архивирован 10.09.2026**, README: «may stop working when the upstream services change. Feel free to fork» [V, 7]) — родоначальник линии DOM-автоматизации, из которой вырос проект Toledo; как самостоятельный вариант больше не рассматривается.

3. **Официальный remote MCP Google** — `https://notebook.googleapis.com/mcp`, 7 инструментов (создание/чтение/обновление блокнотов и источников), OAuth scope `https://www.googleapis.com/auth/notebook`, Streamable HTTP [V, 5]. Единственный легитимный по ToS путь MCP-доступа, но без запросов и артефактов. **Прямой кандидат на «прозрачную замену бэкенда» в будущем.**

4. Нишевые: `@pan-sec/notebooklm-mcp` (security-hardened, 87★ [V]), `@roomi-fields/notebooklm-mcp` + `n8n-nodes-gemini-notebook` (единственный n8n-вариант [V]), `paolodalprato/notebooklm-mcp-structured` (контроль верности источников, 41★ [V]), `joeseesun/qiaomu-anything-to-notebooklm` (6,7 тыс.★, скилл-препроцессор источников — решает задачу сбора, не управления [V]). `patrickchugh/undocumented-notebooklm-api` — **404, репозиторий удалён** [V] (исторический канонический разбор batchexecute; живые знания — теперь в docs notebooklm-py и jacob-bd).

## 2.6. Сравнение «README-заявления» против «проверено в коде»

| Заявление                                        | Статус           | Комментарий                                                                                                                                   |
| ------------------------------------------------ | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| jacob-bd: «55 tools»                             | **V**            | Пересчитано по декораторам: ровно 55 в 25 файлах                                                                                              |
| jacob-bd: «free tier ~50 queries/day»            | **R**            | В коде нет лимита; метрика — compute-окна с 02.09.2026 (RPC `EylDcb`), числа в KNOWN_ISSUES помечены «approximate, not officially documented» |
| jacob-bd: Enterprise-хосты поддерживаются        | **R**            | Код-пути enterprise существуют [V], но README сам ставит «experimental»                                                                       |
| Toledo: «fork of PleasePrompto»                  | **R**            | GitHub-метка форка отсутствует (API 403 [U]); идентичная структура + сохранённый копирайт делают форк почти достоверным                       |
| Toledo: «stealth против bot-детекции работает»   | **R**            | Механизм в коде есть [V]; эффективность runtime-поведение, статически недоказуемо                                                             |
| Rafaspaziani: что-либо собственное               | **опровергнуто** | Зеркало jacob-bd v0.9.11 [V]                                                                                                                  |
| notebooklm-py: «Android-бэкенд избегает cookies» | **V**            | Заявление соответствует README и подтверждено описанием архитектуры [V], но runtime-поведение не тестировалось                                |

_Таблица 3. Расхождения между README и кодом._

---

# 3. Экосистема и официальный API (контекст решения)

## 3.1. Хронология ключевых событий

| Дата          | Событие                                                                                  | Значение                             |
| ------------- | ---------------------------------------------------------------------------------------- | ------------------------------------ |
| 2024-11       | Выход NotebookLM (продукт); старт MCP (Anthropic)                                        | Контекст                             |
| 2025-02       | NotebookLM Plus через Google One AI Premium                                              | Появление тиров                      |
| 2025-06-18    | Спецификация MCP 2025-06-18 (последняя полностью опубликованная) [V, 8]                  | stdio + Streamable HTTP              |
| 2026-07-16    | Переименование NotebookLM → **Gemini Notebook**, переезд на `notebook.google.com` [V, 1] | Домены/URL-чашка уже дважды менялась |
| 2026-09-10    | Архивация PleasePrompto/notebooklm-mcp [V, 7]                                            | Первая крупная «смерть» коннектора   |
| 2026-09-14    | Breaking change в Enterprise v1alpha (Discovery Engine) [V, 9]                           | Google меняет схемы без оглядки      |
| ~2026-11-04   | Публичный превью **Gemini Notebook API** (consumer) [V, 2, 3]                            | Первый легальный API                 |
| 2026-11-06/16 | Смена URL enterprise-приложения («go/ added; lm removed») [V]                            | Подтверждение темпа изменений        |
| 2026-11-12    | Enterprise → «Gemini Notebook for business» [V, 10]                                      | Переименование ≠ стабильность        |
| 2026-12-09    | v0.17.0 jacob-bd (день исследования) [V]                                                 | Живучесть неофициальной линии        |

_Таблица 4. Хронология (все записи [V] сверены с первоисточниками)._

## 3.2. Официальный Gemini Notebook API — что он даёт и чего не даёт

**Да** [V, 2, 3, 5]: REST `https://notebook.googleapis.com/v1`; бесплатно в превью; OAuth 2.0 Bearer (API-ключи не принимаются) + заголовок `x-goog-user-project`; создание/листинг/чтение/переименование блокнотов; источники: публичные URL, YouTube с субтитрами, текст/Markdown, загрузка файлов ≤200 МиБ (только REST); статусы источников `PROCESSING → ACTIVE/FAILED`. Квоты: 100 RPM чтение + 100 RPM запись на проект; 20 CreateSource/мин на пользователя; 500 тыс. слов/источник; 429 RESOURCE_EXHAUSTED с RetryInfo [V, 3].

**Нет** [V, 4]: чат/запросы к блокноту («Retrieving information from a notebook» — roadmap); генерация артефактов, включая Audio Overviews (roadmap); удаление чего-либо (roadmap); Google Drive (roadmap); Workspace-аккаунты (403 PERMISSION_DENIED). Токен из стандартного `gcloud auth print-access-token` не имеет нужного scope — нужно минтить с scope `https://www.googleapis.com/auth/notebook` [V, 5].

**Вывод для SuperAgents OS:** официальный API сегодня — «половина системы»: он может создать блокнот и наполнить источниками, но не может ни задать вопрос, ни получить цитаты. Вся исследовательская ценность NotebookLM (grounded Q&A с цитатами) сегодня доступна только через неофициальные клиенты или через Enterprise API (pre-GA, от $9/лицензия/мес, мин. 15 лицензий [R], с Audio Overviews [V, 6], но тоже без чата: упомянутый в release notes «Retrieve» API верифицировать не удалось [U]).

## 3.3. Лимиты продукта (Free/Plus/Pro/Ultra)

[V, 11 — официальная страница планов]:

| Лимит                                 | Free | Plus | Pro | Ultra   |
| ------------------------------------- | ---- | ---- | --- | ------- |
| Блокнотов на пользователя             | 100  | 200  | 500 | 500     |
| Источников на блокнот (кроме заметок) | 50   | 100  | 300 | 500–600 |

Суточные квоты Free-тира (50 чат-вопросов/день, 3 Audio/Video Overview/день, окно обновления ~5 ч) — стабильно сообщаются третьими сторонами [R, 12], на открытой официальной странице отсутствуют; jacob-bd фиксирует переход Google на compute-окна + недельный кап с 02.09.2026 [V, `docs/API_REFERENCE.md` с захваченными ответами RPC `EylDcb`]. Для PoC на 20–30 источников достаточно Free-тира по источникам (50/блокнот), но запросы 3 агентских ролей + дебаты + синтез лягут в ~50 запросов/день впритык — нужен Plus/Pro или дозирование.

---

# 4. Совместимость с архитектурой SuperAgents OS

## 4.1. Подтверждённая архитектура хоста

Все пункты проверены в локальном клоне `egilyad/ai-os-new` v4.5.0 (коммит 1e96f3d от 25.11.2026) [V]:

- **Стек:** React 19.2.5 + Vite 8.1.6 + TypeScript ~6.0, Zustand, Dexie ^4.4.2, zod ^4.4.3. SPA в nginx-unprivileged; НЕ чисто браузерное — опциональные Node-сайдкары: `server/sync-server.mjs` (Company Gateway, :3001), `server/browser-sidecar.mjs` (Playwright, :3100), `server/code-runner-sidecar.mjs` (:3102) [V, `Dockerfile`, `docker-compose.quickstart.yml`].
- **Kernel → Services → Panels:** `src/kernel/container.ts` — DI-контейнер с ленивой регистрацией `registerFactory` (фабрика выполняется при первом `get()`), детекцией циклических зависимостей, LIFO-`destroy()`; регистрация через **110 уникальных фаз** `registerPhase0…111` [V — пересчитано: точнее, чем «~50» в docs/wiki/architecture.md и «~112» в предварительном досье]; консьюмеры через `lazyService()` Proxy из `src/kernel/instances/` [V].
- **EventBus:** 566 уникальных типизированных событий [V — пересчитано; уточнение предварительного досье], каждое с Zod-схемой payload, fail-fast валидация → dead-letter-queue; fire-and-forget по контракту [V, `src/kernel/events/event-bus.ts`, `event-registry.ts`].
- **Персистентность:** `SuperAgentsDB extends Dexie` — версии v5→v45, **131 таблица** в финальной схеме [V — пересчитано]; 5 сателлитных БД: `WikiBrainDB` (aios-wiki-brain), `ProjectGraphDB`, `TopicGraphDB`, `AttachmentDB`, `AssistantPlannerDB`; generic-KV через `database.getKv/setKv` [V].
- **Существующие подсистемы** (реальные имена): Assistant (`services/assistant/assistant-service.ts`, permission-gated tool loop, 4 knowledge layers); Wiki-Brain (`services/wiki-brain/`, Zod-типы `contracts/wiki-brain/types.ts`, BM25 + embeddings, KnowledgeUnit с evidence); Project Graph (`services/project-graph/`, node kinds `research|knowledge|document`, relations `evidence_for`, `cites`, `created_from`, статусы `proposed→active→superseded`); Debate (`services/debate-runtime/`, 277 файлов, топологии `linear|roundtable|judge|tree-of-thought|red-blue`); Research Engine (`research-engine-service.ts`, 33 source-адаптера); ResearchAgent (`agents/ResearchAgent/persona.ts`, id `agent-research`, tools `['web_search','summarize','document_query']`) [V].
- **MCP уже есть, и это решающий факт:** `MCPService` (`src/kernel/services/mcp-service.ts`) — JSON-RPC 2.0 поверх HTTPS fetch, `protocolVersion: '2025-03-26'`, `tools/list|call`, реконнект с backoff, **`registerLocalServer(id, name, handle)` для in-process серверов** [V — строка 499 подтверждена], конфиг в Dexie KV `super_agents_mcp_servers`, дефолтные `mcp-local-files`(:3001)/`mcp-github`(:3002). Встроенные in-process MCP-серверы: `MemoryMcpServer` (`mcp-memory`) и **`WikiBrainMcpServer`** (инструменты `wiki.search`, `wiki.read_page`, `wiki.graph_query`, `wiki.add_knowledge_unit`) [V — проверено в клоне]. Плюс `McpHarnessService` (прокси/здоровье), `MCPPanel` UI (`/mcp`), tool-каталог с группой `mcp`, permission-класс `tool:mcp` [V].
- **Провайдеры:** `AdapterFactory` — 29+ LLM-провайдеров (gemini, openrouter, groq, openai, anthropic, ollama, …) с декораторами retry/circuit-breaker/fallback/cost-manager; ключи в `KeyService`/`KeyVault` — мастер-ключ из passphrase (WebCrypto), fail-closed [V]. **Никаких plaintext-ключей в localStorage — архитектурный стандарт хоста.**
- **Имя NotebookLM в коде хоста отсутствует** для Google-продукта: поиски дают только локальный `NotebookService` (rivals10, «P.1 NotebookLM-style notebooks») — RAG по локальным KV-заметкам с podcast-скриптами; это НЕ интеграция Google NotebookLM [V].

## 4.2. Совместимость по пунктам ТЗ

| Требование среды                | Совместимость             | Комментарий                                                                                                                                       |
| ------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| React + Vite + TypeScript       | Полная                    | Оба коннектора — внешние процессы; UI-часть ложится на стандартный паттерн панелей                                                                |
| Kernel → Services → Panels      | Полная                    | Новая фаза регистрации (phase112+) + `lazyService` — родной паттерн [V]                                                                           |
| EventBus                        | Полная                    | Новые Zod-события `notebooklm:*` добавляются в registry-group [V]                                                                                 |
| DI + lazy-регистрация           | Полная                    | `register('notebooklmService', ...)` — first-wins, аддитивно безопасно [V]                                                                        |
| Dexie/IndexedDB                 | Полная                    | KV `notebooks/…` или новая таблица в `DEXIE_VERSION_DEFS` v46 [V]                                                                                 |
| Существующий Wiki-Brain         | **Дополнение, не замена** | NotebookLM = внешняя фабрика evidence; Wiki-Brain = локальное хранилище проверенного; связка через `WikiIngestService`/`KnowledgeUnitService` [V] |
| Существующая MCP-инфраструктура | **Уже есть**              | `registerLocalServer` + `WikiBrainMcpServer` как образец [V]                                                                                      |
| stdio MCP-сервер в браузере     | **Невозможна**            | Браузерная вкладка не порождает процессы; нужен HTTP-транспорт или Node-сайдкар [V — `server/browser-sidecar.mjs` паттерн]                        |

_Таблица 5. Матрица совместимости с архитектурой SuperAgents OS._

## 4.3. Роль NotebookLM: внешний knowledge-processing сервис, не замена Wiki-Brain

Принципиальный вывод: NotebookLM ценен SuperAgents OS ровно тремя вещами, которых нет локально: (1) **загрузка до 50–300 источников на блокнот и RAG по ним на стороне Google** (без локального дублирования корпуса), (2) **grounded-ответы с машинно-извлекаемыми цитатами** (структура `references[]` с `cited_text`), (3) **генерация мультимедиа-артефактов** (аудио/видео/слайды/инфографика) из корпуса. Всё остальное — хранение проверенного знания, граф, дебаты, оркестрация агентов — уже реализовано в SuperAgents OS и **должно остаться локальным**. Wiki-Brain остаётся единственным источником истины для верифицированного знания; NotebookLM становится «внешним исследователем», поставляющим кандидаты знаний с цитатами, которые человек/агенты валидируют перед записью.

---

# 5. Предложенные рабочие процессы: анализ выполнимости

ТЗ описывает 8-шаговый сценарий. Пошаговая выполнимость через jacob-bd MCP (55 инструментов) — главный кандидат; Toledo указан как альтернатива.

| #   | Шаг ТЗ                                                           | Поддержка MCP                                                                                                                                                                                                                             | Что нужно сверх MCP                                                                                                                                    |
| --- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Research-агент создаёт блокнот под технологию                    | **Напрямую**: `notebook_create` (jacob-bd) [V]. Toledo: создания на стороне Google нет — только локальная библиотека [V]                                                                                                                  | Ничего                                                                                                                                                 |
| 2   | Импорт GitHub-доков, статей, PDF, YouTube                        | **Напрямую**: `source_add` url/text/file/drive; bulk `urls`; PDF/DOCX/EPUB/аудио/видео (43 расширения); YouTube как URL [V]. Toledo: url/text/youtube, без файлов [V]                                                                     | Выделить аккаунт с достатком квот (Free: 50 источников/блокнот)                                                                                        |
| 3   | Запросы нескольких агентов с разных когнитивных перспектив       | **Напрямую**: `notebook_query` (+`chat_configure` для смены цели чата: default/learning_guide/custom + custom_prompt) [V]; параллелизм через `batch` (клиентский веер) [V]                                                                | Оркестрация ролей (скептик/архитектор/инженер) — промпты уровнем выше; сериализация против race-condition на conversation_id                           |
| 4   | Сбор ответов с цитатами                                          | **Напрямую**: `notebook_query` возвращает `answer`, `sources_used`, `citations`, `references[]` с `cited_text` [V]; `chat_export` в md/json [V]                                                                                           | Ничего (парсинг структуры — тривиален)                                                                                                                 |
| 5   | Дебат-агенты сравнивают и ищут противоречия                      | **Частично**: MCP даёт сырьё (ответы+цитаты), но «дебаты» — не его функция. `cross_notebook_query` умеет опросить несколько блокнотов и агрегировать [V]                                                                                  | **Оркестрация обязательна**: существующая Debate-подсистема SuperAgents OS (топологии judge/red-blue, `debateSessions`) принимает находки как вход [V] |
| 6   | Синтез-агент строит Research Brief                               | **Частично**: `studio_create` (report/Briefing Doc) даёт саммари Google-модели по блокноту [V]; `research_start/import` — fast/deep web-исследование [V]                                                                                  | Бриф в формате SuperAgents OS собирает локальный синтез-агент (LLM хоста) из цитат и вердиктов дебатов; Studio-отчёт — вспомогательный                 |
| 7   | Сохранение проверенного в Wiki-Brain, обновление Knowledge Graph | **Нет**: MCP не знает о Wiki-Brain. Валидированные unit'ы пишутся через `WikiBrainMcpServer` → `wiki.add_knowledge_unit` [V] и `ProjectGraphService` (nodes kind `research`/`knowledge`, edges `evidence_for`/`cites`/`created_from`) [V] | **Оркестрация обязательна**:resholding-правила «что считать проверенным» (например: выдержал дебаты + ≥2 независимых цитаты)                           |
| 8   | Человек инспектирует источники и артефакты                       | **Напрямую**: `source_get_content` (полный текст) [V], `notebook_share_public` (публичная ссылка на блокнот для браузера) [V], `download_artifact` (MP3/MP4/PDF/PPTX/PNG/CSV) [V]; плюс локальная панель с провенансом                    | UI-панель NotebookLMPanel со списком evidence                                                                                                          |

_Таблица 6. Выполнимость 8 шагов рабочего процесса._

**Вердикт по workflow:** 5 из 8 шагов поддерживаются напрямую инструментами jacob-bd; шаги 5, 7 требуют оркестрации на стороне SuperAgents OS (что корректно — дебаты и граф уже есть локально), шаг 6 — гибридный. Toledo покрывает заметно меньше (нет создания блокнотов, нет файлов, нет research) и для этого workflow не подходит как основной, только как DOM-фолбэк для `ask_question` при блокировке RPC-доступа. **Дополнительной оркестрации для шагов 1–4, 8 не требуется** — важный факт: «use-case ТЗ» не тянет за собой новый подфреймворк.

**Выявленные риски workflow-уровня:** (а) конкурентный доступ к одному блокноту из нескольких агентских сессий — jacob-bd отвечает потокобезопасностью singleton-клиента [V], но порядок ходов в одном conversation не гарантируется при параллельных запросах — каждому агенту нужен свой conversation_id; (б) ToS-риск масштабируется с числом запросов — Free-квота ~50/день [R] исчерпывается одним прогоном сценария; (в) аудио/видео-генерация — минуты ожидания (`studio_status` polling) [V] — не блокирующая, но требует async-модели, уже имеющейся в OS.

---

# 6. Надёжность, безопасность и ограничения

## 6.1. Недокументированные API и хрупкость автоматизации

**Неустранимый первичный риск.** Все неофициальные коннекторы работают против интерфейсов, которые Google не обещает сохранять. Доказанная динамика: ротация RPC-ID фиксируется прямо в коде jacob-bd («Google is rolling out a new RPC (ozz5Z) to replace izAoDd for URL sources», issue #121) [V]; build-label хрупкость каталогизирована в `docs/KNOWN_ISSUES.md` [V]; смена домена (ноутбук → notebook.google.com, июль 2026 [V]) и смена enterprise-URL (ноябрь 2026 [V]) уже происходили; PleasePrompto архивирован именно из-за деградации [V, 7]; enterprise v1alpha breaking change 14.09.2026 [V, 9]. Митигации: `NOTEBOOKLM_RPC_OVERRIDES` (горячий патч RPC-ID без релиза), pinned build-label фолбэки, 3-слойное восстановление аутентификации, версионированный реестр селекторов у Toledo ( selector version `2026.11.1`) — всё [V]. Вердикт: хрупкость реальна, но управляема на горизонте недель; проект-апстрим живой и реагирует днями.

## 6.2. Аутентификация, cookies, истечение сессий

- Сессия = Google-cookies. Реальный срок жизни ~2–4 недели [R — README обоих проектов], реально зависит от поведения Google (browser-bound cookies `PSIDTS` не обновляются headless-клиентом [V]).
- jacob-bd: трёхслойное самовосстановление + `AuthHealthChecker` (мульти-проба, TTL 30 c) + headless-повторный вход + CDP-транспорт как крайний вариант [V]. Toledo: восстановление = повторный `setup_auth` вручную [V].
- Оба проекта проверяют одинаковые базовые cookie-наборы (`SID/HSID/SSID/APISID/SAPISID` + `__Secure-*PSID`) [V]. Кража этого набора = полный доступ к аккаунту Google.

## 6.3. Ограничения аккаунта, квоты, rate limits

- Продуктовые: Free 100 блокнотов/50 источников; Pro 500/300 [V, 11]. Compute-модель с 02.09.2026: скользящие ~5-часовые окна + недельный кап по тиру (RPC `EylDcb` возвращает остаток) [V, docs jacob-bd]. Суточные числа Free (~50 чатов, ~3 аудио) — третьестепенные источники [R, 12].
- Официальный API: 100 RPM на проект, 20 источников/мин, 429 с RetryInfo [V, 3]. Неофициальный путь: те же продуктовые квоты + риск более грубых блокировок.
- 429/RESOURCE_EXHAUSTED обрабатываются retry с backoff в обоих клиентах [V]; у jacob-bd — мутации fail-closed [V].

## 6.4. Приватность данных и владение

- Источники загружаются на аккаунт Google: содержимое PDF/статей/репозиториев покидает машину SuperAgents OS. Для корпоративных данных это решение уровня комплаенса. Митигация: выделенный Google-аккаунт (рекомендация и jacob-bd, и notebooklm-py [V]), только публичные/несекретные источники.
- Ответы и цитаты тоже reside на Google-стороне (история чатов видна в веб-UI [V]). Публичная ссылка `notebook_share_public` открывает контент блокнота — по умолчанию выключена, включение только осознанное [V].
- Владение: данные принадлежат аккаунту; удаление блокнота необратимо (`notebook_delete` с confirm-гейтом [V]).

## 6.5. Риск экспонирования Google-креденшелов агентам

Ключевой архитектурный принцип: **агенты никогда не должны видеть cookies**. Cookies — транспортная ответственность MCP-сервера, запущенного оператором; агенты видят только инструменты `notebook_list`/`notebook_query`. Оба проекта подтверждают модель: MCP-сервер единолично владеет аутентификацией; инструменты не принимают креденшолы (кроме fallback `save_auth_tokens`, который jacob-bd сам рекомендует не использовать [V]). Правила, которые должны попасть в SuperAgents OS: (1) `refresh_auth`/`save_auth_tokens`/`profile` — исключить из набора, экспонируемого агентам (env-gating `NOTEBOOKLM_DISABLED_TOOLS` [V]); (2) хранилище cookies — OS keychain + AES-GCM (режим jacob-bd `protected` [V]) или sidecar-процесс с собственным доступом к файловой системе; **никогда — plaintext в localStorage/IndexedDB** (стандарт хоста: KeyVault fail-closed [V]); (3) MCP-транспорт — только loopback, никогда внешний bind (обоими проектами enforced [V]).

## 6.6. Конкурентный доступ и мульти-агентность

- jacob-bd: singleton-клиент с `threading.Lock` («FastMCP dispatches sync tool functions into a thread pool» — комментарий в коде [V]); batch — ThreadPoolExecutor с `max_concurrent` [V]. Но семантика «один conversation_id = последовательная история» означает: параллельные агенты должны либо получать разные conversation_id (каждый `new_conversation=True`), либо сериализоваться.
- Toledo: v2.5 добавил per-account FIFO-очередь `NotebookOperationCoordinator` (≤32 операций, никогда не пересылает вопрос повторно при потере ответа — `SUBMISSION_INDETERMINATE`) [V] — самое честное решение для DOM-подхода, где реальный Chrome один.
- Для SuperAgents OS: на стороне оркестратора уже есть ExecutionQueue/ISTopology [V] — конкурентность блокнотов должна проходить через неё, а не через ad-hoc параллелизм.

## 6.7. Восстановление после ошибок и ретраи

jacob-bd: экспоненциальный backoff на 429/5xx; отдельный потолок rate-limit-ретраев (`NOTEBOOKLM_RATE_LIMIT_MAX_RETRIES`, default 3); replay только read-only RPC; 400 при истёкшем CSRF лечится слоем 1 восстановления; cooldown + failure budget против refresh-штормов [V]. Toledo: turn-state machine `not_submitted→submitted→answer_observed→citations_extracted→completed`; `SUBMISSION_INDETERMINATE` не ретраится; `fresh_conversation` гарантирует чистый контекст [V]. Для интеграции: маппинг ошибок коннектора на статусы SuperAgents OS (`notebooklm:error`, `notebooklm:degraded`) + политика «мутации не ретраятся автоматически» — наследовать fail-closed принцип [V].

## 6.8. Портативность и зависимость от UI Google

RPC-подход (jacob-bd/notebooklm-py): зависит от RPC-ID + build-label + структуры payload (позиционные индексы массивов: `first_elem[4][3]`, `passage[1][5][0][0][0]` [V]) — ломается от рефакторинга бэкенда, но переживает редизайны UI. DOM-подход (Toledo): зависит от CSS-селекторов и лока-текстов — ломается от редизайна (issue #21: корейская локаль уже сломана [U]) и A/B-тестов. Любой путь держится на одном аккаунте одного вендора; выхода нет до GA официального Retrieve/chat API.

## 6.9. Free против paid

Free: 100 блокнотов, 50 источников/блокнот [V], ~50 чатов/день + 3 аудио/день [R] — достаточно для PoC, мало для регулярного мультиагентного использования. Plus/Pro (через Google One AI Premium): 200–500 блокнотов, 100–300 источников, больше compute [V, 11]. Enterprise («Gemini Notebook for business»): от $135/мес, pre-GA API, IAM/VPC-SC/CMEK [V/R, 6] — легитимный путь для компании, но продукт ещё нестабилен (schema breaking change сентябрь 2026 [V, 9]). Официальный consumer API: бесплатен в превью, цены после GA не объявлены [V].

## 6.10. Сводная карта рисков

| Риск                                          | Вероятность                                            | Влияние                          | Митигация                                                                    |
| --------------------------------------------- | ------------------------------------------------------ | -------------------------------- | ---------------------------------------------------------------------------- |
| Ротация RPC-ID / build-label Google           | Высокая (месяцы)                                       | Блокирование коннектора до патча | `NOTEBOOKLM_RPC_OVERRIDES`, живой апстрим, второй клиент (notebooklm-py)     |
| Блокировка cookie-replay (browser-bound auth) | Средняя                                                | Частичный отказ запросов         | CDP-транспорт (jacob-bd) [V], DOM-клиент как фолбэк                          |
| Бан/ограничение аккаунта за автоматизацию     | Низкая–средняя (кейсов не найдено [U], ToS-риск явный) | Потеря аккаунта                  | Выделенный аккаунт, умеренный rate, приоритет официального API в архитектуре |
| Утечка cookies                                | Средняя (файловая система)                             | Компрометация Google-аккаунта    | AES-GCM + keychain, loopback-only, no-plaintext-правило                      |
| Исчерпание квот Free в мультиагентном цикле   | Высокая                                                | Деградация workflow              | usage_get мониторинг [V], дозирование, Plus/Pro для продления                |
| Ломка от переименований/переездов Google      | Средняя (2 случая за 5 мес [V])                        | URL-миграции                     | Именованные константы хостов, обновления апстрима                            |
| История чатов попадает в веб-UI аккаунта      | Гарантированная                                        | Компрометация приватности тем    | Выделенный аккаунт, политика «не грузить секреты в блокнот»                  |

_Таблица 7. Карта рисков (вероятности — экспертные оценки на основе [V]-фактов динамики)._

---

# 7. Архитектурное предложение

## 7.1. Принципы

1. **Повторное использование вместо изобретения** (приоритет ТЗ): не пишем свой NotebookLM-клиент; берём существующий MCP-сервер (jacob-bd) как чёрный ящик; вся адаптация — тонкий слой в SuperAgents OS по уже существующим паттернам (`WikiBrainMcpServer`, `MemoryMcpServer`, sidecars).
2. **Внешнее остаётся внешним**: ядро OS не знает о batchexecute/RPC-ID; общение — только через MCP-протокол. Замена jacob-bd на официальный remote MCP Google (`notebook.googleapis.com/mcp` [V, 5]) или notebooklm-py не должна менять что-либо, кроме конфигурации endpoint.
3. **Wiki-Brain не заменяется**: NotebookLM — фабрика кандидатов знаний; Wiki-Brain — валидированное хранилище; Knowledge Graph — структура связей. Проверенное знание проходит gate перед записью.
4. **Креденшолы вне браузера и вне агентов**: cookies живут в MCP-сервере/sidecar-процессе (ОС-уровень шифрования), в браузер SuperAgents OS не попадают никогда.
5. **Ничего лишнего**: никаких новых очередей/баз/микросервисов сверх существующих EventBus/Dexie/sidecar-паттернов.

## 7.2. Компоненты (все имена — предложения; существующие пути SuperAgents OS — [V])

**NotebookLMService** (`src/kernel/services/notebooklm/`, новая фаза `phase112-notebooklm.ts`, имя в DI — `notebooklmService`, не `notebookService` — конфликт с rivals10 [V]). Ответственность: lifecycle внешнего MCP-подключения (health-check `server_info`/`get_health`), конфигурация (какой backend: `jacob-bd-http` | `official-remote-mcp` | `toledo-http`), пул инструментов с ретраями и маппингом ошибок, счётчик квот (периодический `usage_get`). НЕ реализует протокол NotebookLM.

**NotebookRegistry** — тонкий слой данных поверх Dexie KV (`database.getKv/setKv`, ключ `notebooklm_registry`): маппинг «проект/тема SuperAgents OS ↔ notebook_id Google», тип источника, метка тег-структуры (`tag` jacob-bd — локальный `tags.json` на стороне сервера [V] — используется для группирования), статусы синхронизации, conversation_id на агентскую роль. Зеркалит минимум, нужный для восстановления после перезапуска OS.

**NotebookResearchWorkflow** (`src/kernel/services/notebooklm/notebook-research-workflow.ts`) — оркестратор 8-шагового сценария из ТЗ как конечный автомат поверх существующего `orchestration-service.ts` [V] (ExecutionQueue/ISTopology): create → import → query(×roles) → collect → debate (вызов существующей Debate-подсистемы [V]) → synthesize (локальный LLM) → wiki-sync (gate) → report. Это единственный новый «умный» компонент; всё остальное — обвязка.

**MCP-адаптер** — два варианта, оба без новизны: (а) **переменная конфигурации существующего MCPService**: сервер jacob-bd запускается оператором в режиме `--transport http` (loopback:8000 [V]) и добавляется через MCPPanel как обычный внешний сервер (0 строк кода для PoC!); (б) для полной автоматизации — Node-сайдкар `server/notebooklm-sidecar.mjs` по образцу `browser-sidecar.mjs` [V]: порождает/оживляет процесс `notebooklm-mcp`, healthz, token-bearer на loopback. Вариант (а) достаточно для PoC; вариант (б) — для production.

**Citation & Provenance слой** (`src/kernel/services/notebooklm/provenance.ts`) — нормализация `references[]` от jacob-bd (поля `source_id`, `citation_number`, `cited_text`, `chunk_id` [V]) или `_provenance`-конверта Toledo [V] в единую внутреннюю структуру `EvidenceRef { notebookId, sourceId, cited_text, locator }`; затем — существующие механизмы: `KnowledgeUnitService` (evidence-carrying units [V]) и Project Graph edges `evidence_for`/`cites` [V]. Генерация ссылок на оригиналы: `notebook_share_public` (временная, review-режим) + `source_get_content` для локального просмотра выдержек.

**EventBus-события** (новая registry-group, Zod-схемы по образцу [V]): `notebooklm:connected/disconnected`, `notebooklm:notebook:created`, `notebooklm:source:imported`, `notebooklm:query:completed {notebookId, role, citationCount}`, `notebooklm:sync:wiki {unitIds, rejected[]}`, `notebooklm:error {code, retryable}` — все соответствуют существующему стилю имён (`mcp:updated`, `webhook:delivery:failed` [V]).

**AssistantPanel integration** — `PanelActionDescriptor` в `src/components/Assistant/panel-actions-catalog.ts` [V] + 2–4 действия реестра (`notebook.open(topic)`, `notebook.ask(question)`, `notebook.sync(project)`), проходящие permission-класс `tool:mcp` [V]. Панель `src/components/NotebookLMPanel/`: статус подключения/квот, список блокнотов реестра, evidence-карточки с цитатами, кнопка «продвинуть в Wiki-Brain» (HITL-гейт — стандарт хоста «writes ask the human first» [V, `contracts/assistant.ts`]).

**Wiki-Brain synchronization** — двусторонняя: (1) после валидации — `wiki.add_knowledge_unit` через WikiBrainMcpServer [V] с provenance-полями; Knowledge Graph: node kind `research`/`knowledge` + edges `created_from` (блокнот), `evidence_for` (цитата→unit), `cites` (unit→источник) [V]; (2) опционально обратно: избранные Wiki-Brain страницы как `source_add text` в новый блокнот (для дебатов «с внешним вторым мнением»).

## 7.3. Поток данных (описание; диаграмма — раздел 7.4)

1. Пользователь/агент инициирует Research-задачу → `NotebookResearchWorkflow` создаёт запись в NotebookRegistry и вызывает через MCP `notebook_create`.
2. Импорт: список URL/файлов → `source_add` (последовательный, batch-режим коннектора для URL); статус источников опрашивается `notebook_get` до `ACTIVE`.
3. Для каждой роли (скептик/архитектор/инженер) — `notebook_query` со своим `new_conversation=True` и `chat_configure(custom_prompt=персpective)` [V]; ответы нормализуются в `EvidenceRef[]`.
4. Дебаты: локальная Debate-подсистема получает evidence-пакет; вердикты (`debateVerdicts` [V]) возвращаются в workflow.
5. Синтез: LLM-провайдер хоста (AdapterFactory [V]) собирает Research Brief из цитат + вердиктов; Studio-отчёт Google (`studio_create report`) — опциональное приложение.
6. Gate: юниты с вердиктом «подтверждено» и ≥N цитат → `wiki.add_knowledge_unit` + граф-рёбра; остальные помечаются `proposed` (статусная модель Project Graph [V]).
7. События каждого шага публикуются в EventBus; панель и AssistantPanel реактивно обновляются.
8. Человек: панель → выдержки (`cited_text`), полные тексты (`source_get_content`), артефакты (`download_artifact`), при необходимости — временная публичная ссылка на блокнот в браузере.

## 7.4. Диаграммы

Диаграмма 1 — целевая архитектура (см. рисунок в документе): слои SuperAgents OS (UI-панели / Kernel-сервисы / Dexie) слева, внешний MCP-сервер (jacob-bd) справа, Google Gemini Notebook — внешний мир; связи: AssistantPanel → NotebookLMService → MCPService → (HTTP loopback) → notebooklm-mcp (cookies в OS keychain) → batchexecute/GenerateFreeFormStreamed → Google. Wiki-sync: NotebookResearchWorkflow → WikiBrainMcpServer → WikiBrainDB; граф-рёбра через ProjectGraphService.

Диаграмма 2 — последовательность 8-шагового workflow (sequence): агент-роли, MCP-вызовы, дебаты, gate, синхронизация.

_Mermaid-исходники обеих диаграмм — в Приложении В (единый источник истины; PNG-рендеры встроены в DOCX/PDF)._

## 7.5. Что остаётся внешним (явный список)

- Весь протокол NotebookLM (batchexecute, RPC-ID, cookies, селекторы) — в MCP-сервере jacob-bd, НЕ в кодовой базе SuperAgents OS.
- Хранилище cookies и процесс входа — в MCP-сервере/сайдкаре (ОС-уровень), НЕ в браузере OS.
- Тела источников (PDF-файлы) — на аккаунте Google; SuperAgents OS хранит только `source_id` + цитаты + (опционально) кэш выдержек.
- Генерация мультимедиа — на стороне Google (Studio).
- Извлечение цитат — на стороне коннектора (уже реализовано [V]); OS только нормализует.

---

# 8. Proof of Concept: минимальный план

## 8.1. Дизайн

**Тема (реальная):** «Apache Kafka против NATS для event-driven архитектуры SuperAgents-класса» — тема с обилием публичных источников (доки GitHub, статьи, YouTube-разборы, PDF) и заведомыми противоречиями в источниках (гарантии доставки, ordering, exactly-once).

**Инфраструктура:** один выделенный Google-аккаунт (Free на PoC; Plus если квот не хватит); MCP-сервер jacob-bd v0.17.0 в `--transport http` на loopback; SuperAgents OS dev-сборка; MCPPanel-конфигурация endpoint (0 кода) + ветка `poc/notebooklm` с минимальной панелью.

**Импорт (шаг 2 ТЗ): 20–30 источников** — 10 официальных стр. документации (kafka.apache.org, docs.nats.io), 8–10 статей/бенчмарков, 5 GitHub-README/discussions, 3–4 YouTube с субтитрами, 2–3 PDF (whitepapers). Проверка: `notebook_get` → все `ACTIVE`.

**Три агентских роли (шаг 3):** (а) **Скептик** — «какие заявления источников противоречат друг другу? где слабые доказательства?»; (б) **Архитектор** — «какие инженерные компромиссы существенны для мультиагентной OS?»; (в) **Инженер-по-надёжности** — «какие failure-режимы и митигации документированы?». Каждая роль: 5 запросов, свой conversation_id, `chat_configure` с custom_prompt роли.

**Сбор (шаг 4):** все 15 ответов нормализуются в `EvidenceRef[]` (дедуп по `chunk_id`, группировка по source_id).

**Сравнение с прямым LLM (шаг 5 доп.):** те же 15 вопросов задаются gemini/openrouter-провайдеру SuperAgents OS напрямую (без NotebookLM); сравнение по метрикам ниже.

**Дебаты (шаг 5):** evidence-пакет → существующая Debate-подсистема (топология judge, 2 раунда) → список противоречий и недостающих доказательств.

**Синтез (шаг 6):** Research Brief markdown (позиции, доказательства с цитатами, противоречия, открытые вопросы) локальным LLM; экспорт + опционально `studio_create(report)` для сверки.

**Сохранение (шаг 7):** валидированные юниты → тестовая зона Wiki-Brain (отдельный тест-проект «PoC-NotebookLM», не пересекающийся с прод-данными) + Project Graph nodes/edges со статусом `proposed`.

**Инспекция (шаг 8):** человек открывает панель: выдержка → `source_get_content` → публичная ссылка на блокнот (по желанию).

## 8.2. Измеримые критерии успеха

| #   | Критерий                                                      | Порог успеха                                                                            | Порог провала                  |
| --- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------ |
| 1   | Источники импортированы и `ACTIVE`                            | ≥ 25 из 30 за ≤ 60 мин (включая retries)                                                | < 20 или > 50% ручных повторов |
| 2   | Цитируемость ответов                                          | ≥ 90% ответов содержат ≥ 1 валидную цитату с непустым `cited_text`                      | < 70% или цитаты без текста    |
| 3   | Сравнение с прямым LLM: доля ответов с проверяемым источником | NotebookLM ≥ 90% vs прямой LLM ≤ 30% (ожидаемо)                                         | NotebookLM < 60%               |
| 4   | Обнаружение противоречий                                      | ≥ 3 подтверждённых противоречия между источниками, каждое с ≥ 2 цитатами                | 0 противоречий                 |
| 5   | Дебаты производят вердикты                                    | 100% заявлений классифицированы (consensus/contradicted/unproven)                       | > 30% inconclusive             |
| 6   | Синхронизация Wiki-Brain                                      | ≥ 10 юнитов записано с полным provenance (source_id + cited_text), граф-рёбра корректны | < 5 или потерян provenance     |
| 7   | Стабильность                                                  | 0 разрывов аутентификации за прогон; ≤ 3 авторекавери-события                           | Ручной re-login mid-run        |
| 8   | Квоты                                                         | Прогон уложился в Free-квоты (запросов < 50, аудио = 0)                                 | Исчерпание квот до конца       |
| 9   | Провал-детект                                                 | ≥ 2 «отсутствующих доказательств» задокументировано (gap-анализ)                        | 0                              |

_Таблица 8. Критерии успеха PoC (все метрики автоматизируемы логированием MCP-вызовов)._

## 8.3. Порядок работ и трудоёмкость

| День | Работа                                                                                                                      | Код в SuperAgents OS            |
| ---- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| 1    | Выделенный аккаунт, `uv tool install notebooklm-mcp-cli`, `nlm login` (protected mode), `--transport http`, проверка из CLI | 0                               |
| 2    | MCPPanel: добавить endpoint; smoke: `notebook_create` + 5 источников + `notebook_query` из Assistant через `tool:mcp`       | 0                               |
| 3    | Скрипт импорта 30 источников (batch), проверка `ACTIVE`                                                                     | 0 (CLI)                         |
| 4    | Прогон 3×5 запросов, сбор EvidenceRef (временный логгер MCP-вызовов)                                                        | ~50 строк                       |
| 5    | Подключение Debate-подсистемы + judge-прогон на evidence-пакете                                                             | ~100 строк (конвертер форматов) |
| 6    | Синтез-бриф + сравнение с прямым LLM (скрипт)                                                                               | ~100 строк                      |
| 7    | Wiki-sync в тестовую зону + граф-рёбра; панель инспекции (MVP)                                                              | ~200 строк                      |
| 8–9  | Резерв на поломки (ротация RPC, квоты, повторные прогоны)                                                                   | —                               |

_Таблица 9. PoC-план: 5–7 рабочих дней одного инженера, ~450 строк интеграционного кода, 0 строк клиентского кода NotebookLM._

**Критерии решения после PoC:** ≥ 7 из 9 порогов успеха → рекомендовать расширение до пилота (сайдкар, панель, официальные API-догляд); 4–6 → доработка и повторный прогон; ≤ 3 → заморозка до выхода официального Retrieve-API.

---

# 9. Итоговая рекомендация

## 9.1. Вердикт: ЭКСПЕРИМЕНТИРОВАТЬ (условное «да» PoC, «нет» production)

Формулировка из четырёх вариантов ТЗ (интегрировать / экспериментировать / отложить / отклонить): **экспериментировать** — построить изолированный PoC-контур по разделу 8, не интегрируя в ядро и не обещая production, с явной точкой пересмотра решения.

## 9.2. Обоснование

**За эксперимент (не откладывать/отклонять):**

- Рабочий процесс ТЗ выполним на 8/8 шагов готовыми инструментами [V] — ценность реальна и достижима за неделю.
- Стоимость входа минимальна: существующая MCP-инфраструктура SuperAgents OS принимает внешний сервер без единой строки кода [V]; всё новое — тонкие слои по родным паттернам.
- jacob-bd — редкий образец дисциплины в серой зоне (2 428 тестов, честные KNOWN_ISSUES, security-харднинг) [V]; риск управляем выжимкой максимумов из готового.
- notebooklm-py (20,5 тыс.★) и Toledo — живые запасные варианты; официальный remote MCP Google — легитимная точка миграции, когда появится Retrieve.

**Против немедленной интеграции (не интегрировать):**

- Фундаментальная зависимость от недокументированных API с доказанной ротацией [V] — в ядре OS таким вещам не место.
- ToS-неопределённость автоматизации личных аккаунтов; кейсов банов не найдено [U], но и разрешений нет.
- Официальный API не покрывает главного (запросы+цитаты) [V, 4] — миграционный маршрут к полностью легальному стеку ещё не готов.
- Скрытые операционные затраты: cookie-lifecycle, квоты, мониторинг хрупкости — постоянная нагрузка.

**Против полного отказа (не отклонять):**

- Возможность изоляции идеальна: внешний MCP-сервер за loopback — взрывозащищённый контур; провал PoC ничего не стоит, кроме инженерного времени.
- Повторное использование готового (приоритет ТЗ) максимальное: 0 строк клиентского кода.

**Условия пересмотра в сторону «интегрировать»:** (1) GA официального Retrieve/chat API с цитатами — немедленная миграция NotebookLMService на `notebook.googleapis.com/mcp` и пересмотр; (2) успех PoC ≥ 7/9 + стабильность ≥ 4 недель; (3) появление Enterprise-лицензии у организации (легальный путь).

**Условия пересмотра в сторону «отклонить»:** (1) PoC ≤ 3/9; (2) зафиксированные блокировки/деградации доступа для аккаунта; (3) появление предупреждений Google против неофициальной автоматизации.

## 9.3. Что делать немедленно (чек-лист)

1. Создать выделенный Google-аккаунт для экспериментов (не основной!) — до любых технических шагов.
2. Установить jacob-bd v0.17.0 в protected mode (`nlm login` → AES-GCM + keychain), `--transport http`, loopback-only.
3. Добавить endpoint в MCPPanel SuperAgents OS (0 кода), проверить вызовы `notebook_*` через Assistant с permission-классом `tool:mcp`.
4. Запустить PoC по разделу 8, собирая метрики таблицы 9.
5. Параллельно: подписаться на roadmap официального API [4] и релизы jacob-bd/notebooklm-py (RSS/gh-watch).
6. По итогам — пересмотр по критериям 9.2.

---

# Приложение А. Глоссарий (EN↔RU)

| Термин                          | Русский эквивалент / пояснение                                                                                                                                                                                   |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MCP (Model Context Protocol)    | Протокол модели-контекста; открытый протокол (спецификация 2025-06-18 [V, 8]) подключения инструментов к LLM-агентам; сервер экспонирует `tools` с JSON-Schema `inputSchema`; транспорты stdio / Streamable HTTP |
| batchexecute                    | Внутренний RPC-протокол Google-веб-приложений; тело `f.req=[[["rpcid", params]]]`; не документирован                                                                                                             |
| RPC-ID                          | Короткие идентификаторы внутренних методов (напр. `wXbhsf`); Google их ротирует                                                                                                                                  |
| Build label (bl)                | Версия фронтенд-сборки в параметрах batchexecute (напр. `boq_labs-tailwind-frontend_...`)                                                                                                                        |
| CDP (Chrome DevTools Protocol)  | Протокол управления Chrome; здесь — только для извлечения cookies (`Network.getAllCookies`)                                                                                                                      |
| Patchright                      | Stealth-форк Playwright (обход детекции автоматизации)                                                                                                                                                           |
| Cookie replay                   | Воспроизведение сессионных cookies реального браузера вместо OAuth                                                                                                                                               |
| CSRF-токен (SNlM0e)             | Токен из HTML страницы NotebookLM, требуется в `at=` каждого RPC                                                                                                                                                 |
| Grounded answer / citations     | Ответ, привязанный к источникам, с машинно-извлекаемыми цитатами                                                                                                                                                 |
| Audio Overview                  | «Подкаст» NotebookLM: аудио-обзор источников (2 ведущих)                                                                                                                                                         |
| Deep Research                   | Режим NotebookLM: автономный веб-поиск (~40 источников, ~5 мин) с импортом                                                                                                                                       |
| Wiki-Brain                      | Подсистема SuperAgents OS: локальная компилируемая база знаний [V]                                                                                                                                               |
| Knowledge Graph / Project Graph | Локальный граф сущностей SuperAgents OS (nodes/edges, provenance) [V]                                                                                                                                            |
| EventBus                        | Типизированная шина событий SuperAgents OS (Zod-валидация) [V]                                                                                                                                                   |
| Dexie / IndexedDB               | Браузерное хранилище SuperAgents OS (131 таблица v45 [V])                                                                                                                                                        |
| DI-контейнер / фаза регистрации | Ленивый реестр сервисов SuperAgents OS (`registerFactory`, 110 фаз [V])                                                                                                                                          |
| Sidecar                         | Опциональный Node-процесс рядом с браузерной OS (паттерн ai-os-new [V])                                                                                                                                          |
| HITL                            | Human-in-the-loop; гейт подтверждения человеком                                                                                                                                                                  |
| PoC                             | Proof of Concept — проверка жизнеспособности                                                                                                                                                                     |
| Public preview / Pre-GA         | Стадии готовности Google API: превью / до общедоступности                                                                                                                                                        |
| ToS                             | Terms of Service — условия использования                                                                                                                                                                         |
| Provenance                      | Провенанс: прослеживаемость утверждения до первоисточника                                                                                                                                                        |

# Приложение Б. Полный реестр MCP-инструментов jacob-bd v0.17.0 (55, все [V])

`notebook_list(max_results=100)` · `notebook_get(notebook_id)` · `notebook_describe(notebook_id)` · `notebook_create(title)` · `notebook_rename(notebook_id,new_title)` · `notebook_delete(notebook_id,confirm)` · `source_add(notebook_id,source_type=url|text|drive|file,url?,urls?,text?,title?,file_path?,document_id?,wait)` · `source_list_drive(notebook_id)` · `source_sync_drive(source_ids,confirm)` · `source_rename(notebook_id,source_id,new_title)` · `source_delete(source_ids,confirm)` · `source_describe(source_id)` · `source_get_content(source_id,wait)` · `source_search(notebook_id,query,source_ids,max_results,snippet_chars)` · `notebook_query(notebook_id,query,source_ids?,conversation_id?,new_conversation?,timeout?)` · `chat_configure(notebook_id,goal=default|learning_guide|custom,custom_prompt?,response_length?)` · `notebook_query_start(...)` → query_id · `notebook_query_status(query_id)` · `chat_list(notebook_id,limit)` · `chat_get(notebook_id,conversation_id)` · `chat_export(notebook_id,conversation_id,format=md|json)` · `chat_save_to_note(...)` · `chat_delete(notebook_id,confirm)` · `studio_create(notebook_id,artifact_type=audio|video|report|flashcards|infographic|slide_deck|data_table|data_table_xlsx|interactive_report|comic,...)` · `studio_status(notebook_id,action,artifact_id?,...)` · `studio_revise(slide_instructions|comic-ops)` · `studio_delete(notebook_id,artifact_id,confirm)` · `report(action=get|elements|generate,plan,wait_for)` · `download_artifact(notebook_id,artifact_type,output_path,artifact_id?,output_format?,wait?)` · `download_all_artifacts(notebook_id?,output_dir,artifact_types?)` · `export_artifact(notebook_id,artifact_id,export_type=docs|sheets)` · `research_start(query,source=web|drive,mode=fast|deep,notebook_id?,title?)` · `research_status(notebook_id,task_id?,auto_import?)` · `research_import(notebook_id,task_id,source_indices?,cited_only?)` · `note(notebook_id,action=create|list|update|delete,...)` · `label(notebook_id,action=auto|list|reorganize|create|rename|set_emoji|move_source|delete,...)` · `collection_list()` · `collection_create(name,notebook_ids)` · `collection_edit(collection_id,...)` · `collection_set_emoji(collection_id,emoji)` · `collection_delete(collection_id,confirm)` · `notebook_share_status(notebook_id)` · `notebook_share_public(notebook_id,is_public)` · `notebook_share_invite(notebook_id,email,role=viewer|editor)` · `notebook_share_batch(notebook_id,recipients,confirm)` · `batch(action=query|add_source|create|delete|studio,notebook_names|tags,...)` · `cross_notebook_query(query,notebook_names|tags|all,max_concurrent)` · `pipeline(action=run|list|create,pipeline_name,steps?,variables?)` · `tag(action=add|list|select, tags, query)` · `alias(action=list|get|set|delete,...)` · `refresh_auth(profile?)` · `save_auth_tokens(cookies,csrf_token?,...)` · `profile(action=list|status|switch,make_default?)` · `usage_get(profile?)` · `server_info()`

Toledo (32, все [V]): `ask_question(question,session_id?,notebook_id?|notebook_url?,source_format=none|inline|footnotes|json,clean?,max_length?,fresh_conversation?,show_browser?,browser_options?)` · `add_source(type=url|text|youtube,content,title,...)` · `batch_add_sources(sources[≤25],stop_on_error)` · `list_sources` · `get_source` · `get_source_status` · `generate_artifact(type=audio_overview,custom_prompt?,wait_for_completion?,timeout_ms?)` · `list_artifacts` · `get_artifact_status(job_id)` · `download_artifact(job_id,destination_dir)` · `generate_audio(custom_prompt?,wait_for_completion?,timeout_ms?)` · `get_audio_status` · `download_audio(destination_dir)` · `add_notebook` · `list_notebooks` · `list_account_notebooks` · `import_account_notebook(google_notebook_id)` · `sync_library(apply?)` · `get_notebook` · `select_notebook` · `update_notebook` · `remove_notebook` · `search_notebooks` · `get_library_stats` · `list_sessions` · `close_session(session_id)` · `reset_session(session_id)` · `get_health` · `get_readiness(notebook_id?,check_notebook?,include_sources?)` · `setup_auth(show_browser?,browser_options?)` · `re_auth` · `cleanup_data(confirm,preserve_library?,preview_token?)`

Официальный remote MCP Google (7, [V, 5]): `create_notebook`, `get_notebook`, `list_notebooks`, `update_notebook`, `create_source`, `get_source`, `list_sources`.

# Приложение В. Mermaid-исходники диаграмм

```mermaid
%% Диаграмма 1: Целевая архитектура интеграции
flowchart LR
    subgraph SAO["SuperAgents OS (браузер)"]
        direction TB
        UI["AssistantPanel / NotebookLMPanel"]
        EVT["EventBus (Zod-события notebooklm:*)"]
        subgraph K["Kernel-сервисы"]
            NLS["NotebookLMService"]
            REG["NotebookRegistry (Dexie KV)"]
            WFL["NotebookResearchWorkflow"]
            MCPS["MCPService (существующий)"]
            WB["WikiBrainMcpServer (существующий)"]
            PGS["ProjectGraphService (существующий)"]
            DEB["Debate-подсистема (существующая)"]
        end
        DB[("Dexie: WikiBrainDB / ProjectGraphDB / KV")]
    end
    subgraph EXT["Процесс оператора (loopback)"]
        MCPC["notebooklm-mcp (jacob-bd, FastMCP)"]
        KEY[("cookies: AES-256-GCM + OS keychain")]
    end
    subgraph GOO["Google"]
        GNB["Gemini Notebook (notebook.google.com)"]
    end
    UI --> NLS
    NLS --> MCPS
    MCPS -- "JSON-RPC 2.0 / streamable-HTTP (127.0.0.1)" --> MCPC
    MCPC --> KEY
    MCPC -- "batchexecute / GenerateFreeFormStreamed" --> GNB
    WFL --> NLS
    WFL --> DEB
    WFL --> WB
    WFL --> PGS
    WB --> DB
    PGS --> DB
    REG --> DB
    NLS --> EVT
```

```mermaid
%% Диаграмма 2: Последовательность 8-шагового workflow
sequenceDiagram
    participant RA as ResearchAgent
    participant WF as NotebookResearchWorkflow
    participant MC as notebooklm-mcp (внешний)
    participant RO as Роли (скептик/архитектор/инженер)
    participant DE as Debate-подсистема
    participant WB as Wiki-Brain + Project Graph
    participant H as Человек
    RA->>WF: задача «исследовать технологию X»
    WF->>MC: notebook_create(title)
    MC-->>WF: notebook_id
    WF->>MC: source_add × 20–30 (url/file/text/youtube)
    MC-->>WF: sources ACTIVE
    loop каждая роль (3)
        WF->>MC: chat_configure(custom_prompt=роль)
        WF->>MC: notebook_query × 5 (new_conversation)
        MC-->>WF: answer + references[] (cited_text)
    end
    WF->>RO: EvidenceRef[] (нормализованные цитаты)
    RO-->>WF: ответы ролей
    WF->>DE: evidence-пакет (topology=judge)
    DE-->>WF: вердикты: противоречия, недостающие доказательства
    WF->>WF: синтез Research Brief (LLM хоста)
    WF->>H: бриф + карточки evidence (HITL-гейт)
    H->>WB: подтверждение → wiki.add_knowledge_unit + рёбра evidence_for/cites
    WF->>MC: source_get_content / download_artifact (по запросу)
    MC-->>H: выдержки, артефакты, ссылка на блокнот
```

# Приложение Г. Риски, ограничения и открытые вопросы (сводка)

1. **RPC-ротация** — мониторить KNOWN_ISSUES jacob-bd и `NOTEBOOKLM_RPC_OVERRIDES` как первую помощь.
2. **Квоты Free для мультиагентных прогонов** — вероятно, недостаточны; заложить Plus в бюджет эксперимента.
3. **Enterprise «Retrieve» API** — существование упомянуто в release notes, стадия не верифицирована [U] — открытый вопрос.
4. **Спецификация MCP «2026-07-28»** — Google использует строку новой версии протокола в `_meta` [V, 5], но опубликованной страницы спеки не найдено [U].
5. **Звёзды/коммиты jacob-bd и ai-os-new** — GitHub API rate-limited (403) [V: зафиксировано]; цифры из отрендеренных страниц [U].
6. **Равномерность аудио-квот и «3 аудио/день» Free** — официальная страница не публикует; только сторонние источники [R].
7. **Практика банов за автоматизацию** — кейсов не найдено [U]; решение — выделенный аккаунт.
8. **Является ли Toledo «официальным» продолжателем PleasePrompto** — формально нет GitHub-fork-метки [U], содержательно — да [V: структура, копирайт, changelog].
9. **`mgoldsborough/notebooklm`** — существование не подтверждено [U]; не включён в сравнение.
10. **Долговременная стабильность cookie-сессий** — README обоих проектов даёт «2–4 недели» [R]; собственная статистика появится в PoC (метрика 7).

# Приложение Д. Протокол верификации (воспроизведение всех контрольных проверок)

| #   | Проверка                                  | Метод                                                                                                            | Результат                                                                                                                |
| --- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| 1   | Существование и содержимое 3 репозиториев | `curl raw.githubusercontent.com/…/HEAD/pyproject.toml`, `package.json`; tarball `codeload.github.com` (HTTP 200) | Подтверждено [V]                                                                                                         |
| 2   | 55 инструментов jacob-bd                  | `grep -c "@logged_tool\|@unlogged_tool" repo-snapshot/src/src/notebooklm_tools/mcp/tools/*.py`                   | **55 в 25 файлах**                                                                                                       |
| 3   | 32 инструмента Toledo                     | `grep -oh 'name: "[a-z_]*"' …/tools/definitions*`                                                                | **32 уникальных имени**                                                                                                  |
| 4   | RPC-ID jacob-bd                           | `grep RPC_ base.py`                                                                                              | `wXbhsf`(262), `CCqFvf`(265), `izAoDd`(270), batchexecute-URL(233) — на месте                                            |
| 5   | `REQUIRED_COOKIES`                        | `grep auth.py:438`                                                                                               | `["SID","HSID","SSID","APISID","SAPISID"]`                                                                               |
| 6   | Toledo без batchexecute                   | `grep -rn batchexecute src/`                                                                                     | **0 совпадений**                                                                                                         |
| 7   | Toledo: Patchright pinned                 | `package.json:65`                                                                                                | `"patchright": "1.56.0"`                                                                                                 |
| 8   | Rafaspaziani = зеркало                    | `[project.urls]` pyproject                                                                                       | Все 3 URL → jacob-bd                                                                                                     |
| 9   | `registerLocalServer` ai-os-new           | `sed -n 495,510p mcp-service.ts`                                                                                 | Строка 499, сигнатура совпадает                                                                                          |
| 10  | WikiBrainMcpServer tools                  | grep `wiki\.`                                                                                                    | 4 инструмента: search/read_page/graph_query/add_knowledge_unit                                                           |
| 11  | События EventBus ai-os-new                | regex `event('…')` по 9 registry-groups                                                                          | **566 уникальных имён** (досье говорило 286 — исправлено)                                                                |
| 12  | Таблицы Dexie                             | парсинг `DEXIE_VERSION_DEFS`                                                                                     | v5→v45, **131 таблица** в v45 (досье: 129 — уточнено)                                                                    |
| 13  | Фазы регистрации                          | regex `registerPhaseNN` в index.ts                                                                               | **110 уникальных номеров**, max 111                                                                                      |
| 14  | ResearchAgent                             | `persona.ts`                                                                                                     | id `agent-research`, tools `web_search/summarize/document_query`                                                         |
| 15  | PyPI                                      | `pypi.org/pypi/notebooklm-mcp-cli/json`                                                                          | latest 0.17.0, автор Jacob Ben-David                                                                                     |
| 16  | npm                                       | `registry.npmjs.org`                                                                                             | `@charlie.act7/gemini-notebook-mcp` 2.4.1 (2026-11-29); `notebooklm-mcp` 2.0.0 (2026-05-01) — другое имя = другой проект |
| 17  | GitHub API                                | `api.github.com/repos/…`                                                                                         | **403 rate-limited** для всех 6 репо — метрики звёзд остались [U]                                                        |
| 18  | notebooklm-py                             | PyPI + README raw                                                                                                | v0.8.7, 20 534★ через search API [V], Android-бэкенд описан                                                              |

# Источники

1. Rename NotebookLM → Gemini Notebook — https://blog.google/innovation-and-ai/products/gemini-notebook/notebooklm-gemini-notebook [V]
2. Gemini Notebook API docs — https://developers.google.com/notebook/docs [V]
3. API rate limits — https://developers.google.com/notebook/docs/rate-limits [V]
4. API roadmap — https://developers.google.com/notebook/docs/roadmap [V]
5. Official MCP server — https://developers.google.com/notebook/docs/mcp [V]
6. Enterprise Audio Overview API — https://docs.cloud.google.com/gemini/enterprise/notebooklm-enterprise/docs/api-audio-overview [V]
7. PleasePrompto/notebooklm-mcp (архив) — https://github.com/PleasePrompto/notebooklm-mcp [V]
8. MCP specification 2025-06-18 — https://modelcontextprotocol.io/specification/2025-06-18/basic/index [V]
9. Enterprise v1alpha breaking change — https://google-cloud-radar.com/changes/2026-09-14-discoveryengine [V]
10. Gemini Enterprise release notes — https://docs.cloud.google.com/gemini/enterprise/docs/release-notes [V]
11. Планы и лимиты Gemini Notebook — https://support.google.com/gemininotebook/answer/16213268 [V]
12. Сторонние данные о суточных квотах Free — https://medium.com/@mubashirburfat4/notebooklm-free-vs-plus-vs-pro-vs-ultra-which-plan-is-actually-worth-it-in-2026-4b4c4adfe829 и др. [R]
13. jacob-bd/gemini-notebook-mcp-cli — https://github.com/jacob-bd/gemini-notebook-mcp-cli; PyPI https://pypi.org/project/notebooklm-mcp-cli/ [V]
14. CharlieCardenasToledo/gemini-notebook-mcp — https://github.com/CharlieCardenasToledo/gemini-notebook-mcp; npm https://www.npmjs.com/package/@charlie.act7/gemini-notebook-mcp [V]
15. Rafaspaziani/notebooklm-mcp — https://github.com/Rafaspaziani/notebooklm-mcp [V]
16. teng-lin/notebooklm-py — https://github.com/teng-lin/notebooklm-py; PyPI https://pypi.org/project/notebooklm-py/ [V]
17. egilyad/ai-os-new (SuperAgents OS) — https://github.com/egilyad/ai-os-new; анализ клона v4.5.0, коммит 1e96f3d [V]
18. nlmtools API-анализ (кросс-проверка официальных доков) — https://www.nlmtools.com/blog/notebooklm-api [V]
19. Enterprise notebooks API — https://docs.cloud.google.com/gemini/enterprise/notebooklm-enterprise/docs/api-notebooks [V]
20. Enterprise pricing ($9/лицензия/мес, мин. 15) — по данным nlmtools [R]; перед производственным использованием сверить с https://cloud.google.com/pricing

_Отчёт подготовлен без написания какого-либо кода для SuperAgents OS (исследовательская и архитектурная оценка, как требует ТЗ). Все утверждения о коде относятся к существующим открытым репозиториям._
