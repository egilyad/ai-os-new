# Obsidian × SuperAgents OS — Архитектурное исследование интеграции

**Дата исследования:** 2026-11-14
**Объект:** существующий проект SuperAgents OS (`egilyad/ai-os-new`, v4.5.0) + OpenCode Desktop + Obsidian.
**Роль исследователя:** независимая команда архитекторов AI-систем, knowledge management и developer tooling.
**Главный принцип:** максимально переиспользовать существующие механизмы SuperAgents OS и OpenCode; не дублировать работающее; не вводить тяжёлых серверов и новых баз данных без убедительной необходимости; сохранять local-first философию.

> Условные обозначения достоверности, используемые по тексту:
>
> - **[FACT]** — подтверждено официальной документацией или исходниками репозитория на дату исследования.
> - **[HYP]** — обоснованная гипотеза, вытекающая из архитектуры, но не проверенная в коде напрямую.
> - **[PROP]** — предложение исследователя (чего ещё нет, но что целесообразно сделать).

---

## Executive Summary

### Что Obsidian даст SuperAgents OS?

Obsidian — это **локальный Markdown-workspace с быстрой двунаправленной навигацией, графом ссылок и зрелой экосистемой плагинов**. В нашей экосистеме он занимает нишу, которую ни Wiki, ни Wiki-Brain, ни Projects полностью не закрывают: **человеко-читаемый «живой» буфер между пользователем и агентной инфраструктурой** — заметки, наброски решений, research log, drafts ADR, приватные комментарии к документации. Obsidian **не заменяет** Wiki (единственный источник истины, синхронизированный с GitHub), **не заменяет** Wiki-Brain (BM25+embeddings по всей кодовой и документационной базе) и **не заменяет** Projects (структурированные объекты с состоянием). Он становится **тонким внешним слоем взаимодействия**, который и пользователь, и OpenCode, и Assistant могут читать и писать через файловую систему и MCP.

### Как он взаимодействует с OpenCode?

OpenCode уже работает с Markdown-файлами проекта (`docs/sessions/`, `docs/wiki/`, `AGENTS.md`). Obsidian Vault — это **ещё одна директория с `.md`-файлами** для OpenCode. Конкретно:

- OpenCode читает заметки через стандартный `read` и через `/sessions`/`/wiki`-подобные slash-команды, которые можно добавить как `.opencode/commands/*.md`.
- OpenCode пишет результаты сессий/исследований/ADR в Vault теми же механизмами, что и `docs/sessions/` (шаблон, slug-имя, YAML frontmatter).
  -双向 навигация: из OpenCode — `obsidian://open?vault=...&file=...` URI; из Obsidian — shell-команда `opencode run`/`opencode session resume` через плагины Shell Commands / Buttons.
- MCP-путь: Vault MCP Connector или mcpvault регистрируется в `opencode.jsonc` → `mcp.servers`, и OpenCode получает именованные tools вида `vault_search_notes`, `vault_fetch_note_by_path`, `vault_propose_vault_write`.

### Как он взаимодействует с Assistant?

У Assistant уже есть админка инструментов и система tools. **[PROP]** Obsidian-доступ добавляется как **новый набор tools в существующий реестр Assistant**, а не как отдельный Assistant. Минимально — три инструмента (`obsidian_read`, `obsidian_search`, `obsidian_write`), реализованные поверх файловой системы (FS) или MCP-клиента, с подтверждением записи (audit-first). Заметки можно включать в контекстные слои Assistant как обычные текстовые ресурсы. **[HYP]** Vault можно подключить к Wiki-Brain как ещё один индексируемый источник, если Wiki-Brain умеет читать из FS-папки (это одна из проверок в исходном коде — см. §13.3).

### Как он взаимодействует с Wiki/Wiki-Brain?

Четыре архитектурных варианта (подробно в §6), рекомендованный — **гибридный**:

1. Vault **не клонирует** `docs/wiki`; он ссылается на статьи через `wikilink`/Obsidian URI и при необходимости открывает их в Obsidian как обычные `.md` (через «Open Vault» на папку `docs/wiki` или symlink-subpath).
2. Wiki-Brain индексирует Vault как **дополнительный source** наряду с `docs/wiki` и кодовой базой — без дублирования, потому что поиск идёт по разным коллекциям с source-меткой.
3. DeepWiki остаётся внешним read-only архитектурным зеркалом; Vault на него **только ссылается** (`https://deepwiki.com/egilyad/ai-os-new`).
4. Заметки Vault могут стать **черновиками** для будущих статей Wiki: приняв решение, пользователь/Assistant переносит заметку в `docs/wiki/` и запускает `npm run gen:wiki-*`.

### Какие возможности открывает для Projects?

Obsidian дополняет, **не подменяя**, существующие представления проекта. Один проект может одновременно существовать как: структурированный объект Projects, узел Knowledge Graph (`docs/graph.json`), набор связанных Markdown-заметок в Vault (`[[project-<slug>]]`), исполняемые задачи AGEMS Tasks, история сессий `docs/sessions/`. Obsidian-нотатки становятся **пятой, человеко-ориентированной проекцией** того же проекта, связанной с остальными через frontmatter-поля `project_id`, `task_ids`, `wiki_source`, `session_refs`.

### Стоит ли внедрять его сейчас?

**Да, но в ограниченной роли и без единой строчки кода в SuperAgents OS на старте.** Phase 0–1 (исследование + минимальная установка) полностью бесплатны и обратимы. Phase 2 (OpenCode-интеграция) требует только `.opencode/commands/` и записи в `opencode.jsonc`. Phase 3 (Assistant tools) и Phase 4 (Wiki-Brain source) — первые точки, где может потребоваться код SuperAgents OS, и их стоит делать только после того, как Phase 0–2 докажут ценность. **Полная рекомендация — в §13.1.**

---

## 1. Контекст и методология исследования

### 1.1 Что исследовалось

| Система                              | Источник проверки                                                                                                      | Достоверность                                                                                                                                                                              |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| SuperAgents OS (`egilyad/ai-os-new`) | DeepWiki (last indexed 2026-11-13), GitHub raw (`README.md`, `AGENTS.md`, `docs/manifest.json`, `docs/wiki/README.md`) | [FACT] архитектура и стек; отдельные подсистемы (Assistant internals, Wiki-Brain internals, AGEMS Tasks MCP) на DeepWiki заблокированы security checkpoint и требуют проверки в исходниках |
| OpenCode                             | `opencode.ai/docs` (commands, mcp-servers, plugins, build/plugins, build/plugins/server)                               | [FACT]                                                                                                                                                                                     |
| Obsidian                             | `obsidian.md/help`, `community.obsidian.md/plugins`, официальные плагины (Vault MCP Connector), форум                  | [FACT] для MCP/URI/plugins; CLI — [HYP], см. §2.2                                                                                                                                          |

### 1.2 Подтверждённая базовая архитектура SuperAgents OS

Из `README.md` и `AGENTS.md` (raw GitHub):

- **Цель проекта** [FACT]: «событийная платформа для оркестрации распределённого интеллекта … операционная система: несколько LLM-провайдеров, роли агентов, память, инструменты и диагностика собраны в одном браузерном окружении. Сервера нет — всё работает локально, данные хранятся в IndexedDB».
- **Стек** [FACT]: TypeScript 6.x, React 19.x, Vite 8.x, Dexie.js (IndexedDB), Zustand-подобное состояние + типизированный EventBus, React Flow `@xyflow/react` 12.x, **Orama (BM25) + Transformers.js** (поиск/embeddings), Web Workers, Zod 4.x, Mermaid 12.x, Vitest.
- **Масштаб** [FACT из AGENTS.md v4.5.0]: «326 contracts, 810 services, 569 event-registry entries, 830 UI panels».
- **Архитектурные принципы** [FACT]: Events First (вся коммуникация через EventBus); No Globals in Kernel (только DI constructor injection); Dependency Rule (`UI → Application → Kernel → Infrastructure`); Contracts at Boundaries (`src/kernel/contracts/` — интерфейсы, `src/kernel/services/` — реализации); No circular deps.
- **Документация** [FACT из `docs/wiki/README.md`]: 366 материалов в 13 секциях (guide, panels=156, agents, debates, memory=5, providers, diagnostics, history=28, architecture=3, components=75, notes=5, dev-status=11, dev=65).
- **Wiki-артефакты** [FACT из AGENTS.md]: `docs/wiki/` (markdown-зеркало), `docs/manifest.json` (машиночитаемый индекс), `docs/inventory.json`, `docs/entity-model.json`, `docs/graph.json` (knowledge graph: nodes = articles/panels/code/tests, edges = related/source/test/documents), `docs/wiki/dev-checks.md`. Все регенерируются набором `npm run gen:wiki-*` команд; CI падает на «Wiki docs in sync», если артефакты устарели.

### 1.3 Подтверждённые точки интеграции OpenCode

Из `AGENTS.md` [FACT]:

| Команда              | Назначение                                                                            |
| -------------------- | ------------------------------------------------------------------------------------- |
| `/context`           | Собрать контекст проекта: git + последние сессии + контрольные точки + wiki-подсказки |
| `/status`            | Свежий снимок состояния: ветка, грязные файлы, stash, незапушенное, последняя точка   |
| `/checkpoint <slug>` | Создать контрольную точку `docs/sessions/YYYY-MM-DD-<slug>.md` по шаблону             |
| `/sessions <запрос>` | Поиск по прошлым сессиям (`--dir`, `--open`, `--since`, `--limit`)                    |
| `/wiki <тема>`       | Поиск статей по `docs/manifest.json`                                                  |

Скрипты: `scripts/opencode/` (`session-index`, `context-build`, `project-state`, `checkpoint`, `session-search`, `wiki-find`, `stats.mjs`). Workflow-конвенция: «продолжать» → `/context` → найти задачу → выполнить → `/checkpoint` → коммит → следующая задача.

MCP-серверы, уже настроенные в проекте [FACT из AGENTS.md]:

- **Codebase Memory MCP** (`codebase-memory`): 38K+ узлов, 175K+ рёбер; tools `search_graph`, `trace_path`, `get_architecture`, `detect_changes`, `query_graph` (Cypher), `check_index_coverage`. Индекс вне git (`~/.cache/codebase-memory-mcp/`).
- **Playwright MCP** (`mcp.playwright`): `playwright_*` tools для браузерной автоматизации; деструктивные действия требуют подтверждения.

> Замечание о пробеле: ни в `AGENTS.md`, ни в `docs/wiki/dev-system-map.md` не найдено прямого описания «aios-tasks MCP сервера» и «REST-интеграции OpenCode ↔ AGEMS Tasks», упомянутых в ТЗ. **[HYP]** Они существуют (ТЗ ссылается на них как на реализованные), но проверка требует чтения `opencode.jsonc` и `src/` — вынесено в §13.3 «Список проверок в исходном коде».

### 1.4 Границы исследования и честные допущения

- DeepWiki-страницы `6-chat-assistant-and-conversation-ui`, `5-knowledge-memory-and-research/wikibrain-knowledge-store`, `9-interoperability-and-server-side/a2a-mcp-and-federation` на момент исследования возвращали Vercel security checkpoint и не были прочитаны напрямую. Соответствующие выводы о внутренней структуре Assistant/Wiki-Brain/MCP помечены **[HYP]** и сопровождаются списком конкретных файлов для проверки.
- Obsidian «CLI» — официального первого CLI нет [FACT]; доступен сторонний npm-пакет `obsidian-cli`. Основные программные пути — Obsidian URI + filesystem + MCP.

---

## 2. Подтверждённые возможности Obsidian (актуальные на 2026)

### 2.1 Core-функции [FACT — official docs / plugin registry]

| Функция                           | Что даёт для интеграции                                                                                                                                                                                           |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Local Markdown Vault**          | Vault — обычная папка `.md`-файлов + `.obsidian/` конфигурация. Любой внешний процесс (OpenCode, Assistant) может читать/писать файлы напрямую. **Это фундамент всей интеграции.**                                |
| **Properties / YAML frontmatter** | Структурированные поля заметки с типами (text, number, list, checkbox, date, datetime). Идеально для `project_id`, `task_ids`, `status`, `tags`, `session_refs`, `content_hash`. Машиночитаемо без парсинга тела. |
| **Backlinks / Graph View**        | Автоматические обратные ссылки `[[wikilink]]` и визуальный граф. Даром даёт «knowledge graph UI», который у нас уже есть в `docs/graph.json`, но в более интерактивном виде для человека.                         |
| **Canvas**                        | Бесконечный визуальный холст (формат `.canvas` — JSON с nodes/edges). Подходит для архитектурных набросков, маппинга ADR, mind-map дебатов.                                                                       |
| **Bases** (core plugin)           | Структурированные «базы» поверх Properties — табличный вид, фильтры, группировки. Ближайший аналог Projects/AGEMS Tasks внутри Vault, **но не заменяет их** (нет исполняемой логики, нет EventBus).               |
| **Templates**                     | Шаблоны заметок с переменными. Прямой аналог `docs/sessions/` шаблона `/checkpoint`.                                                                                                                              |
| **Dataview** (community)          | DQL-запросы по frontmatter и телу заметок. Динамические индексы: «все заметки с `status: draft`», «все ADR за ноябрь».                                                                                            |
| **Tasks** (community)             | Чек-листы `- [ ]` с датами, приоритетами, запросами. Лёгкая задача-система внутри заметок — **дополняет**, не заменяет AGEMS Tasks.                                                                               |
| **Git** (community)               | Версионирование Vault, авто-коммиты/пул/пуш. Резервное копирование и синхронизация между устройствами без внешнего сервера.                                                                                       |
| **Advanced URI** (community)      | Расширенный URI-scheme: открыть на конкретном заголовке, по фронmatter-ключу, создать с шаблоном.                                                                                                                 |

### 2.2 Obsidian CLI — статус

**[FACT]** У Obsidian **нет официального CLI первого лица**. Доступны:

- Сторонний npm-пакет `obsidian-cli` (community) — обёртка над URI/filesystem.
- Любой shell-доступ через `obsidian://` URI (`xdg-open`/`open`/`start`).
- Filesystem-доступ (Obsidian не блокирует чтение/запись файлов Vault сторонними процессами — это просто папка).

**Вывод:** «CLI» для наших целей = **shell-скрипты + URI + filesystem + MCP**. Отдельный binary не нужен.

### 2.3 Obsidian URI scheme [FACT]

Действия: `open`, `new`, `search`, `open-vault`, `new-pane` (через Advanced URI — `advanced-uri`). Формат:

```
obsidian://open?vault=<vault>&file=<path-or-name>
obsidian://new?vault=<vault>&name=<title>&content=<text>
obsidian://search?vault=<vault>&query=<text>
obsidian://advanced-uri?filepath=<...>&mode=<open|prepend|append|overwrite|...>&data=<...>
```

Параметры URL-кодируются. Это **главный механизм двунаправленного запуска**: OpenCode/Assistant формируют URI и открывают заметку в Obsidian; из Obsidian (через плагины Shell Commands / Buttons / Advanced URI) — запускают `opencode run`.

### 2.4 MCP-серверы для Obsidian [FACT — community plugin registry / forums]

| Сервер                   | Модель                                      | Требует запущенный Obsidian?                                    | Лицензия         | Tools                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------ | ------------------------------------------- | --------------------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Vault MCP Connector**  | Плагин в Obsidian + hosted bridge           | Локальный режим — **да**; hosted read — нет; hosted bridge — да | MIT, alpha 0.2.1 | read: `search`, `search_notes`, `search_sections`, `list_notes`, `recent_notes`, `active_projects`, `fetch`, `fetch_note_by_path`, `get_index_status`, `list_vaults`, `get_vault_status`, `debug_search`; write: `propose_vault_write` (через proposal+review), `list_write_proposals`; local-fs: `local_read_file(s)`, `local_write_file`, `local_edit_file`, `local_find_files`, `local_search_text`, `local_fs_policy`, `local_fs_audit` и др. |
| **Vault Cortex**         | Standalone MCP-сервер, читает `.md` с диска | **Нет**                                                         | open-source      | read+write доступ к любой папке markdown                                                                                                                                                                                                                                                                                                                                                                                                          |
| **mcpvault** (bitbonsai) | Standalone MCP-сервер                       | **Нет**                                                         | open-source      | read/search/edit notes; работает с IDE 2025.1+                                                                                                                                                                                                                                                                                                                                                                                                    |
| **Vault as MCP**         | Плагин в Obsidian                           | **Да**                                                          | community        | базовый read/write                                                                                                                                                                                                                                                                                                                                                                                                                                |

**Ключевая особенность Vault MCP Connector [FACT]:** audit-first write-модель — `propose_vault_write` **никогда не пишет напрямую**; создаёт proposal, который ревьюится в Obsidian. Прямые записи (scoped/GOD write) требуют явного включения уровня доступа и работают только в пределах allowlist. Это почти один-в-один соответствует принципу «audit-first, отсутствие незаметного удаления» из ТЗ.

### 2.5 Автоматизация и взаимодействие с внешними приложениями [FACT]

- **Shell Commands** / **Buttons** / **Templater** плагины — запуск внешних команд, в т.ч. `opencode run ...`, `git ...`, `npm run gen:wiki-docs`.
- **Obsidian Git** — авто-commit/push по расписанию.
- **Advanced URI** + **URI-commands** — глубокие ссылки с параметрами.
- **Webhooks**-плагины (community) — Obsidian может принимать HTTP-запросы и запускать команды (но это уже серверный процесс — **не рекомендуется** для local-first; ниже показано, как обойтись без него).

---

## 3. Подтверждённые точки интеграции в SuperAgents OS и OpenCode

### 3.1 Что уже есть и переиспользуется (без новой разработки)

| Существующий механизм                                                                                                                                               | Как переиспользуем для Obsidian                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **OpenCode slash-commands** (`.opencode/commands/*.md` / `~/.config/opencode/commands/`) [FACT]                                                                     | Добавляем `/vault`, `/vault-save`, `/vault-link-checkpoint` как `.md`-шаблоны. **Ноль кода SuperAgents OS.**                                                              |
| **OpenCode MCP config** `opencode.jsonc` → `mcp.servers` (`local`/`remote`, `{env:VAR}`, `permissions`, Code Mode) [FACT]                                           | Регистрируем `vault` MCP-сервер одной записью. Tools получают имена `vault_search_notes` и т.д.                                                                           |
| **OpenCode Plugin SDK** `@opencode/plugin` (`ctx.tool.transform`, `ctx.agent.transform`, `ctx.session.hook`, `ctx.command.transform`, `ctx.permission.hook`) [FACT] | Для более глубокой интеграции — plugin, который добавляет `obsidian_*` tools, hook на `session.hook("context")` для подмешивания Vault-контекста, `command` для `/vault`. |
| **`docs/sessions/` + `/checkpoint`** [FACT]                                                                                                                         | Шаблон контрольной точки — естественный образец для «Vault note from session». Та же slug-конвенция, тот же YAML frontmatter.                                             |
| **`docs/manifest.json` / `/wiki`** [FACT]                                                                                                                           | `/wiki` уже ищет по manifest. Vault можно индексировать аналогично отдельной коллекцией.                                                                                  |
| **Codebase Memory MCP** (`search_graph`, `trace_path`, `detect_changes`) [FACT]                                                                                     | Cross-link: Vault-заметка со ссылкой на символ → OpenCode через CBM раскрывает импакт.                                                                                    |
| **EventBus (SuperAgents OS)** [FACT]                                                                                                                                | Если Assistant-интеграция зайдёт глубоко — события `vault.note.written` / `vault.note.read` публикуются в существующий EventBus.                                          |
| **Assistant tool registry + admin UI** [HYP из архитектуры]                                                                                                         | Добавляем `obsidian_read/search/write` как новые tools в существующий реестр — без нового Assistant.                                                                      |
| **Wiki-Brain (Orama BM25 + Transformers.js embeddings)** [HYP]                                                                                                      | Если Wiki-Brain читает источники из FS/коллекций — Vault становится ещё одним source.                                                                                     |
| **`docs/graph.json` knowledge graph** [FACT]                                                                                                                        | Vault-заметки с `frontmatter.project_id`/`task_ids` могут экспортироваться как узлы/рёбра в `docs/graph.json` при `gen:wiki-docs-graph`.                                  |

### 3.2 Что нужно добавить (минимум)

| Компонент                                                       | Где                                          | Объём                 | Зависимость                    |
| --------------------------------------------------------------- | -------------------------------------------- | --------------------- | ------------------------------ |
| `.opencode/commands/vault.md`, `vault-save.md`, `vault-link.md` | репозиторий OpenCode-конфига                 | ~3 файла Markdown     | нет                            |
| Запись `vault` в `opencode.jsonc` → `mcp.servers`               | репозиторий OpenCode-конфига                 | 1 блок JSON           | Vault MCP Connector установлен |
| Опционально: `opencode-obsidian-plugin` (TS)                    | отдельный npm-пакет или `.opencode/plugins/` | ~200–400 строк        | `@opencode/plugin`             |
| Assistant tools `obsidian_*` (если Phase 3)                     | `src/kernel/services/` (новый сервис)        | 1 контракт + 1 сервис | контракт `ITool`               |
| Wiki-Brain Vault source (если Phase 4)                          | `src/kernel/services/wikibrain/`             | 1 source-адаптер      | `IWikiBrainSource`             |

---

## 4. Интеграция Obsidian с OpenCode Desktop

### 4.1 Ответы на 12 вопросов ТЗ

1. **Может ли OpenCode CLI управлять Vault?** [FACT] Да — Vault это папка `.md`. OpenCode `read`/`write`/`edit`/`bash` tools работают с ней напрямую. Дополнительно — через MCP-сервер (Vault MCP Connector / mcpvault) с именованными tools.
2. **Как агент ищет и читает заметки?** Три способа: (a) `grep`/`rg` через `bash` по папке Vault; (b) slash-команда `/vault <query>` (новая, по аналогии с `/wiki`); (c) MCP tool `vault_search_notes` / `vault_fetch_note_by_path`.
3. **Как создавать/редактировать документы?** `write`/`edit` tools напрямую в `<vault>/<path>.md`; или MCP `vault_propose_vault_write` (audit-first); или новый slash `/vault-save` по шаблону.
4. **Как сохранять результаты сессий?** `/checkpoint` уже пишет в `docs/sessions/`. [PROP] добавить опцию `--to vault` или отдельную `/vault-checkpoint`, пишущую в `<vault>/sessions/` с тем же шаблоном + frontmatter `session_id`, `git_commit`, `tasks_done`.
5. **Как связывать checkpoints с заметками?** [PROP] в frontmatter контрольной точки поле `vault_note: [[research-<slug>]]`; в заметке поле `checkpoint: docs/sessions/YYYY-MM-DD-<slug>.md`. Двусторонняя ссылка.
6. **Как переносить результаты исследований/дебатов?** Slash `/vault-save --from debate:<id>` / `/vault-save --from research:<id>`: Assistant/OpenCode рендерит результат в Markdown с YAML frontmatter и пишет в `<vault>/research/` или `<vault>/debates/`.
7. **Как использовать Vault как память проекта?** Hook в plugin: `ctx.session.hook("context", ...)` подмешивает в системный промпт краткую выжимку релевантных Vault-заметок (по `project_id`/тегам) — аналог существующего `/context`, но с дополнительным source.
8. **Авто-обновление связанных документов после изменений кода?** [PROP] plugin hook `ctx.tool.hook("execute.after", ...)` на `write`/`edit` → если затронут файл из `docs/graph.json`, предложить обновить ссылающиеся Vault-заметки (через `detect_changes` Codebase Memory MCP). **Только предложение, не авто-перезапись** (audit-first).
9. **Поиск по содержимому Vault?** (a) `rg`/`grep`; (b) `vault_search_notes` MCP; (c) [PROP] при Phase 4 — Wiki-Brain индексирует Vault.
10. **Какие MCP-серверы/плагины помогают?** Vault MCP Connector (audit-first write), mcpvault (headless), Vault Cortex (headless, любой markdown-folder). Рекомендация для OpenCode — **mcpvault** (headless, не требует запущенного Obsidian) для базового read/write + **Vault MCP Connector** для audit-first write когда Obsidian открыт.
11. **Запуск OpenCode из Obsidian и обратно?** Из OpenCode → Obsidian: `obsidian://open?vault=...&file=...` через `bash` tool (`xdg-open`/`open`). Из Obsidian → OpenCode: плагины Shell Commands / Buttons → `opencode run "..."` или `opencode session resume <id>`.
12. **Двустороннее взаимодействие без конфликтов файлов?** См. §10. Ключевое: Vault MCP Connector использует `content_hash` для обнаружения рассинхрона; OpenCode пишет через proposal-модель (не напрямую в открытую заметку); Git-плагин даёт историю; разделение зон записи (папки `sessions/`, `research/` — агентные; корень и `manual/` — пользовательские).

### 4.2 Главный рабочий цикл (детально)

```mermaid
flowchart TD
    A["OpenCode начинает сессию"] --> B["/context + /vault-context\nсобрать git + sessions + Vault-заметки"]
    B --> C["Агент читает релевантные заметки\nчерез vault_fetch_note_by_path / read"]
    C --> D["Выполнение задачи\n(write/edit/run/bash/CBM tools)"]
    D --> E["Создание результата\nв коде и/или docs/wiki"]
    E --> F["Обновить связанные знания\nvault_propose_vault_write\nдля ADR/research-note"]
    F --> G["/checkpoint + /vault-checkpoint\nсохранить состояние в docs/sessions и Vault"]
    G --> H["Commit + push\n(Git plugin / git CLI)"]
    H --> I["Следующая задача / стоп"]
```

### 4.3 Дополнительные сценарии OpenCode ↔ Vault

- **ADR-pipeline**: OpenCode предлагает архитектурное решение → `/vault-save --type adr` создаёт `ADR-NNN-<slug>.md` с шаблоном Context/Decision/Consequences → после согласования переносится в `docs/wiki/architecture/`.
- **Cross-session context recovery**: новая сессия читает последнюю Vault-заметку с `project_id` → мгновенный контекст без полного `/context`.
- **Research log**: длинное исследование (multi-search) логируется в `<vault>/research/YYYY-MM-DD-<topic>.md` по ходу работы — аналог лабораторного журнала.
- **Debate export**: результат `Debates` (стратегия, роли, итоги) → Markdown с frontmatter `debate_id`, `strategy`, `participants` → `<vault>/debates/`.

---

## 5. Интеграция Obsidian с Assistant SuperAgents OS

### 5.1 Подход: расширяем существующий механизм tools

**[HYP из архитектуры]** У Assistant уже есть админка инструментов, управление моделями/ключами/контекстом. Правильный путь — **добавить Obsidian как новый набор tools в существующий реестр**, а не плодить отдельный Assistant. Это соответствует принципу «Events First» и «Contracts at Boundaries»: новый контракт `IObsidianTools` (или просто три tool-определения) реализуется сервисом в `src/kernel/services/`.

### 5.2 Минимальный набор Assistant tools [PROP]

| Tool              | Семантика                                             | Реализация                                                                                                       | Запись?      |
| ----------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------ |
| `obsidian_read`   | Прочитать заметку по path/имени                       | FS read или MCP `vault_fetch_note_by_path`                                                                       | нет          |
| `obsidian_search` | Поиск по Vault (BM25 via Wiki-Brain Phase 4 или `rg`) | FS grep / Wiki-Brain / MCP `vault_search_notes`                                                                  | нет          |
| `obsidian_write`  | Создать/обновить заметку                              | FS write **только в агентные папки** (`sessions/`, `research/`, `debates/`); в пользовательские — через proposal | да ( gated ) |

### 5.3 Контекстные слои Assistant [HYP+PROP]

Если Assistant уже имеет слои контекста (System / Project / Session / Tools), Vault вписывается как **дополнительный source для Project-слоя**: при активном `project_id` Assistant подмешивает краткое summary релевантных заметок (по `project_id`-фильтру). Это та же механика, что у `/context` в OpenCode — переиспользуем паттерн, не дублируем логику.

### 5.4 Заметки непосредственно из диалогов [PROP]

Действие в UI чата: «Save to Vault» → вызывает `obsidian_write` с шаблоном `<vault>/chats/YYYY-MM-DD-HHMM-<topic>.md`, frontmatter `chat_id`, `model`, `tokens`. Тело — выбранный фрагмент диалога + Markdown. **Не отдельный Assistant** — кнопка/действие в существующем Chat Panel.

### 5.5 Сбор информации из Projects/Debates/Tasks → Vault [PROP]

EventBus-подписчик: при `task.completed` / `debate.finished` / `project.milestone` → опционально (по флагу в сущности) генерируется Vault-заметка. Подписка на существующие события — **переиспользование EventBus**, без новой инфраструктуры.

### 5.6 Разрешения и подтверждение записи

- **Audit-first**: `obsidian_write` в пользовательские папки идёт через Vault MCP Connector `propose_vault_write` → ревью в Obsidian.
- **Zone-based**: агентные папки (`sessions/`, `research/`, `debates/`, `chats/`) — прямая запись; корень и `manual/`/`personal/` — только proposal.
- **Permission hook** (если через OpenCode plugin): `ctx.permission.hook("evaluate", ...)` deny для путей вне allowlist.
- **Confirmation UI** в Assistant: dangerous write → yes/no в существующем UI подтверждений.

---

## 6. Интеграция с Wiki и Wiki-Brain

### 6.1 Пять источников знаний и их роли

| Источник                     | Роль                                                     | Доступ              | Владелец истины                                 |
| ---------------------------- | -------------------------------------------------------- | ------------------- | ----------------------------------------------- |
| **GitHub `docs/wiki`**       | Single source of truth, GitHub-readable markdown-зеркало | git                 | проект (регенерация `gen:wiki-*`)               |
| **Wiki SuperAgents OS (UI)** | Браузерный UI над `docs/wiki`                            | IndexedDB/UI        | UI-проекция `docs/wiki`                         |
| **Wiki-Brain**               | Умный поиск (BM25 + embeddings) по `docs/wiki` + коду    | IndexedDB + Workers | индекс пересчитывается                          |
| **Obsidian Vault**           | Человекочитаемый рабочий буфер                           | FS / MCP            | пользователь (агент — только в sandboxed-зонах) |
| **DeepWiki** (Cognition)     | Внешнее read-only архитектурное зеркало                  | web                 | `https://deepwiki.com/egilyad/ai-os-new`        |

### 6.2 Ответы на 10 вопросов ТЗ

1. **Obsidian как источник знаний из существующей Wiki?** [FACT] Да — Obsidian может открыть любую папку `.md` как Vault. Вариант A: указать Vault-root = `docs/wiki/` (только чтение Git-синхронизированных статей). Вариант B: symlink отдельных подсекций `docs/wiki/architecture` в рабочий Vault. Вариант C (рекомендуемый): рабочий Vault **отдельный**, но ссылается на wiki-статьи через `obsidian://open?vault=wiki&file=...` или обычные `[[wikilinks]]` после `Open another vault`.
2. **Редактирование Wiki через Obsidian?** [FACT] Да — Obsidian отличный Markdown-редактор. Но **правило AGENTS.md**: любое изменение `.md` в `docs/` требует перегенерации `gen:wiki-*` и коммита вместе. Рабочий процесс: открыть `docs/wiki` как отдельный vault → редактировать → `npm run gen:wiki-docs && ...` → commit. **Не смешивать** рабочий Vault и Wiki-vault в одной папке.
3. **Синхронизация с GitHub?** [FACT] Obsidian Git плагин — auto commit/pull/push по расписанию или вручную. Для Wiki-vault — обязательно `gen:wiki-*` перед коммитом. Для рабочего Vault — свободный git-flow.
4. **Избежать дублирования документов?** Принцип: **один файл — один источник истины**. Wiki-статья живёт в `docs/wiki/` и нигде больше; Vault-заметка **ссылается** на неё, не копирует. Если заметка «созрела» — переносим (move) её в `docs/wiki/` и удаляем из Vault (история в Git).
5. **Vault как интерфейс работы с Wiki?** [PROP] Templater-скрипт: «New wiki draft» создаёт заметку в `<vault>/wiki-drafts/` с frontmatter `target: docs/wiki/<section>/<slug>.md`; кнопка «Promote to Wiki» (Shell Commands) → `mv` + `npm run gen:wiki-*` + `git add` + `git commit`. Vault становится **frontend-черновиком** для Wiki.
6. **Wiki-Brain индексирует Vault?** [HYP] Если Wiki-Brain имеет `IWikiBrainSource` (интерфейс источника) — добавляем `VaultSource`, читающий FS-папку. **Проверка в коде — §13.3.** Альтернатива без кода: mcpvault/Vault MCP Connector уже дают BM25-поиск по Vault — использовать их как внешний индекс.
7. **Orama/BM25 + embeddings по Vault?** [FACT для Orama в стеке; HYP для подключения Vault] Orama — чисто-JS, работает в Worker. Если `VaultSource` подаёт в Orama коллекцию заметок — поиск идёт нативно. Embeddings через Transformers.js — аналогично. Это **дешёво** на слабой машине, потому что индекс в IndexedDB и Worker.
8. **Связи заметок с сущностями Knowledge Graph?** [PROP] Скрипт `gen:vault-graph` (по аналогии с `gen:docs-graph`): читает Vault frontmatter (`project_id`, `task_ids`, `wiki_source`, `session_refs`) → добавляет узлы/рёбра в `docs/graph.json`. Knowledge Graph UI (React Flow) получает пятый тип узлов — `vault_note`.
9. **Документы Wiki из заметок?** См. п. 5 — «Promote to Wiki» pipeline.
10. **Обратное обновление заметок при изменении документации?** [PROP] Git-hook / CI: при изменении `docs/wiki/<article>.md` ищем Vault-заметки с `wiki_source: docs/wiki/<article>.md` → обновляем поле `wiki_updated_at` и/или оставляем комментарий `%% wiki-source changed YYYY-MM-DD %%` в начале заметки. **Не перезаписываем тело заметки** (audit-first).

### 6.3 Четыре архитектурных варианта

**Вариант A — Obsidian как интерфейс для существующей Wiki.** Vault = `docs/wiki/` (read-mostly). Минимум нового. Плюс: мгновенный Markdown-UI к Wiki. Минус: нельзя вести «черновые» заметки, не засоряя Wiki/CI.

**Вариант B — Obsidian как отдельная рабочая база знаний.** Vault полностью отдельный, не связан с Wiki структурно. Плюс: чисто личное пространство. Минус: риск дублирования и расползания знаний.

**Вариант C — Obsidian как дополнительный source для Wiki-Brain.** Vault отдельный, но индексируется Wiki-Brain. Плюс: единый поиск по всем знаниям. Минус: требует кода (VaultSource).

**Вариант D — Гибридная (рекомендуемая).** Vault отдельный (B), индексируется Wiki-Brain (C), ссылается на Wiki (A-стиль), черновики промоутся в Wiki. Каждый источник остаётся единственным владельцем своей истины; связи — через frontmatter и `obsidian://`/`[[wikilinks]]`.

### 6.4 Диаграмма взаимодействия источников

```mermaid
flowchart LR
    GH["GitHub repo\ndocs/wiki (source of truth)"] -->|"gen:wiki-*"| WUI["Wiki UI\n(IndexedDB)"]
    GH --> WB["Wiki-Brain\n(Orama BM25 + embeddings)"]
    GH --> KG["docs/graph.json\n(knowledge graph)"]
    DV["Obsidian Vault\n(working buffer)"] -->|"VaultSource (Phase 4)"| WB
    DV -->|"frontmatter: project_id/task_ids/wiki_source"| KG
    DV -->|"promote draft"| GH
    GH -->|"wiki_updated_at hook"| DV
    DW["DeepWiki\n(external read-only)"] -.->|"link only"| DV
    DW -.-> GH
```

---

## 7. Интеграция с Projects и AGEMS Tasks

### 7.1 Пять проекций одного проекта

```mermaid
flowchart TD
    P["Проект X"]
    P --> P1["1. Projects\n(структурированный объект\nс состоянием)"]
    P --> P2["2. Knowledge Graph\n(docs/graph.json узел)"]
    P --> P3["3. Vault notes\n([[project-X-*]])"]
    P --> P4["4. AGEMS Tasks\n(исполняемые задачи)"]
    P --> P5["5. docs/sessions + Vault sessions\n(история решений)"]
    P3 -.->|"frontmatter: project_id"| P1
    P3 -.->|"frontmatter: task_ids"| P4
    P3 -.->|"frontmatter: wiki_source"| P2
    P4 -.->|"EventBus: task.completed"| P3
```

Obsidian — это **пятая, человеко-ориентированная проекция**. Она не подменяет Projects (нет исполняемой логики, нет состояния жизненного цикла), а даёт **свободно-текстовое пространство** для рассуждений о проекте: наброски, ADR, research log, личные заметки, вопросы к команде.

### 7.2 Структура Vault-папки проекта

```
<vault>/projects/<project-slug>/
├── _index.md              # frontmatter: project_id, status, owner, wiki_source
├── research/              # research notes, hypothesis
├── adr/                   # Architecture Decision Records (drafts)
├── tasks/                 # ссылки на AGEMS Tasks + заметки к ним
├── sessions/              # OpenCode checkpoint mirrors
└── decisions.md           # журнал ключевых решений
```

Frontmatter `_index.md`:

```yaml
---
project_id: proj-123 # связь с Projects
status: active
owner: agent:architect
wiki_source: docs/wiki/components/project-X.md
task_ids: [task-456, task-457] # связь с AGEMS Tasks
session_refs: [docs/sessions/2026-11-14-init.md]
tags: [project, architecture]
---
```

### 7.3 Конкретные связи

- **AGEMS Tasks ↔ Vault**: задача в AGEMS имеет поле `vault_note` (URI/`[[...]]`); Vault-заметка задачи имеет `task_id` в frontmatter. EventBus `task.completed` → опциональная заметка-итог в `<vault>/projects/<slug>/tasks/`.
- **Projects ↔ Vault**: объект Projects содержит `vault_root` (путь к папке проекта в Vault); Vault `_index.md` содержит `project_id`. Cross-navigation через `obsidian://` и панель Projects.
- **Debates ↔ Vault**: после завершения дебатов — экспорт в `<vault>/debates/<debate-id>.md` со стратегией, ролями, итогами; frontmatter `debate_id`, `strategy`, `participants`.
- **Knowledge Graph ↔ Vault**: `gen:vault-graph` (PROP) добавляет узлы `vault_note` в `docs/graph.json`; React Flow UI отображает их наряду с article/panel/code/test узлами.

---

## 8. Возможная архитектура интеграции

### 8.1 Общая архитектура

```mermaid
flowchart TB
    subgraph User["Пользователь"]
        OBS["Obsidian Desktop\nVault = папка .md"]
    end
    subgraph SuperAgents["SuperAgents OS (browser, IndexedDB)"]
        AST["Assistant\n+ tool registry"]
        WBR["Wiki-Brain\n(Orama+embeddings)"]
        PRJ["Projects"]
        TSK["AGEMS Tasks"]
        DEB["Debates"]
        KGR["Knowledge Graph\n(docs/graph.json)"]
        EBS["EventBus"]
    end
    subgraph OC["OpenCode (CLI/Desktop)"]
        OCC["slash-commands\n/context /checkpoint /vault"]
        OCMCP["MCP client\nmcp.servers: vault, codebase-memory, playwright"]
        OCPL["opencode-obsidian-plugin\n(obsidian_* tools, hooks)"]
    end
    subgraph FS["Filesystem (local-first)"]
        VDIR["<vault>/*.md"]
        DWIKI["docs/wiki/*.md"]
        DSES["docs/sessions/*.md"]
    end
    OBS <-->|"URI + Git plugin"| VDIR
    OBS -->|"Shell Commands: opencode run"| OC
    OCMCP <-->|"MCP stdio"| VDIR
    OCPL -->|"read/write/edit"| VDIR
    OCPL -->|"read/write"| DSES
    OCC -->|"templates"| DSES
    OCC -->|"templates"| VDIR
    AST -->|"obsidian_* tools\n(FS or MCP)"| VDIR
    AST -->|"obsidian_* context layer"| WBR
    WBR <-->|"VaultSource (Phase 4)"| VDIR
    WBR <-->|"source"| DWIKI
    KGR <-->|"gen:vault-graph\n(Phase 6)"| VDIR
    EBS -->|"task.completed / debate.finished"| AST
    AST -->|"EventBus: vault.note.written"| EBS
    GH["GitHub"] <-->|"git"| DWIKI
    GH <-->|"git"| DSES
```

### 8.2 Сравнение каналов интеграции

| Канал                   | Существует?                                   | Что нужно добавить             | Переиспользуем                                         | Ограничения                                                                                                | Риски                                      | Сложность                                        |
| ----------------------- | --------------------------------------------- | ------------------------------ | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ------------------------------------------------ |
| **Filesystem**          | [FACT] да                                     | ничего (Vault = папка)         | OpenCode `read`/`write`/`edit`/`bash`; Assistant tools | нет trans-процессной блокировки                                                                            | конфликты при одновременной записи         | низкая                                           |
| **Obsidian URI**        | [FACT] да                                     | `xdg-open`/`open` обёртка      | shell                                                  | требует запущенного Obsidian для приёма URI                                                                | нет                                        | низкая                                           |
| **MCP**                 | [FACT] да (OpenCode MCP, Vault MCP Connector) | запись в `opencode.jsonc`      | OpenCode MCP client, Code Mode                         | локальный режим Vault MCP Connector требует запущенного Obsidian; hosted — внешний сервер (не local-first) | hosted-mode телеметрия/внешняя зависимость | низкая–средняя                                   |
| **REST API**            | [HYP] Assistant уже имеет REST?               | если нет — HTTP-обёртка над FS | существующий Assistant REST (если есть)                | нужен слушающий процесс                                                                                    | лишний сервер на слабой машине             | средняя — **не рекомендуется без необходимости** |
| **Git**                 | [FACT] да                                     | Obsidian Git plugin            | `git` CLI, CI `gen:wiki-*`                             | merge-конфликты                                                                                            | история/резерв                             | низкая                                           |
| **EventBus**            | [FACT] да                                     | новые события `vault.note.*`   | типизированный EventBus                                | только внутри SuperAgents OS                                                                               | нет                                        | низкая                                           |
| **Assistant tools**     | [HYP] tool registry существует                | 3 tool-определения             | existing tool admin UI                                 | UI подтверждений                                                                                           | prompt injection из заметок                | средняя                                          |
| **Wiki-Brain indexing** | [HYP] `IWikiBrainSource` существует           | `VaultSource`                  | Orama + Transformers.js                                | размер Vault vs IndexedDB quota                                                                            | индекс устаревает                          | средняя                                          |
| **AGEMS Tasks MCP**     | [HYP] существует (ТЗ)                         | поля `vault_note` в задаче     | aios-tasks MCP                                         | нужно проверить contract                                                                                   | нет                                        | низкая–средняя                                   |

**Вывод по каналам:** на Phase 0–2 хватает **filesystem + Obsidian URI + MCP + Git**. EventBus, Assistant tools, Wiki-Brain source — Phase 3–4. REST — **не нужен** (дублирует MCP/FS). Новые БД и тяжёлые серверы — **не нужны**.

### 8.3 Рабочий процесс: Debates → Vault → Wiki-Brain

```mermaid
sequenceDiagram
    participant U as User
    participant D as Debates (SuperAgents)
    participant EB as EventBus
    participant A as Assistant
    participant V as Vault (FS)
    participant WB as Wiki-Brain
    U->>D: запустить дебаты (strategy: socratic)
    D->>D: execute rounds
    D->>EB: debate.finished(id, result)
    EB->>A: подписка (опц. флаг promote_to_vault)
    A->>V: obsidian_write debates/<id>.md (frontmatter: debate_id, strategy)
    V-->>U: Obsidian открывает заметку (URI)
    U->>V: правит, добавляет выводы
    V->>WB: VaultSource переиндексация (debounce)
    U->>D: открыть Graph → видно новый узел vault_note
```

### 8.4 Рабочий процесс: новая сессия OpenCode восстанавливает контекст

```mermaid
sequenceDiagram
    participant U as User
    participant OC as OpenCode
    participant MCP as vault MCP server
    participant V as Vault (FS)
    participant S as docs/sessions/
    U->>OC: "продолжать"
    OC->>OC: /context (git + sessions)
    OC->>MCP: vault_search_notes(project_id=proj-123, limit=5)
    MCP->>V: read frontmatter + body
    V-->>MCP: top-5 notes
    MCP-->>OC: notes summary
    OC->>S: read last checkpoint
    S-->>OC: checkpoint content
    OC->>OC: assemble context (git + checkpoint + vault notes)
    OC->>U: готов начать задачу X
```

---

## 9. Практические сценарии (15+)

Оценки: **Польза** (1–5: насколько ценность для экосистемы), **Сложность** (1–5: сколько усилий внедрить). Все сценарии — для гибридной архитектуры (D).

| #   | Сценарий                                                                                        | Кто инициирует       | Канал                    | Польза | Сложность |
| --- | ----------------------------------------------------------------------------------------------- | -------------------- | ------------------------ | ------ | --------- |
| 1   | **OpenCode сохраняет архитектурные решения (ADR)** в Vault после реализации фичи                | OpenCode             | FS + `/vault-save` slash | 5      | 2         |
| 2   | **Assistant создаёт research-нотатки** из диалога (кнопка «Save to Vault»)                      | Assistant            | FS / proposal            | 4      | 3         |
| 3   | **Debates экспортируют результаты** в `<vault>/debates/` после `debate.finished`                | EventBus → Assistant | FS                       | 5      | 3         |
| 4   | **Wiki-Brain индексирует Vault** (VaultSource)                                                  | Wiki-Brain           | IndexedDB                | 5      | 4         |
| 5   | **Projects связываются с заметками** (`project_id` frontmatter, `vault_root` поле)              | Projects UI / user   | FS + UI                  | 4      | 2         |
| 6   | **AGEMS Tasks получают ссылки на документацию** (`vault_note` поле задачи)                      | AGEMS Tasks          | FS + MCP                 | 4      | 2         |
| 7   | **Пользователь открывает граф знаний Obsidian** (Backlinks/Graph View по проекту)               | User                 | Obsidian native          | 3      | 1         |
| 8   | **Новая сессия OpenCode восстанавливает контекст по заметкам** (`/vault-context`)               | OpenCode             | FS / MCP                 | 5      | 2         |
| 9   | **Cross-link Vault-заметки ↔ кодовые символы** через Codebase Memory MCP                        | OpenCode             | CBM + FS                 | 4      | 3         |
| 10  | **Checkpoints зеркалируются в Vault** (`/checkpoint --to vault`)                                | OpenCode             | FS                       | 4      | 2         |
| 11  | **Черновики Wiki пишутся в Vault, «промоутся» в `docs/wiki/`** кнопкой                          | User / Assistant     | FS + `gen:wiki-*`        | 4      | 2         |
| 12  | **Canvas-набросок архитектуры** → экспорт в ADR Vault-заметку                                   | User                 | Canvas JSON → FS         | 3      | 2         |
| 13  | **Dataview-дашборд** «все ADR за ноябрь в draft»                                                | User                 | Dataview (native)        | 3      | 1         |
| 14  | **Git auto-sync Vault** между устройствами                                                      | User                 | Obsidian Git             | 4      | 1         |
| 15  | **Tasks-чеклисты в заметках** синхронизируются с AGEMS Tasks (one-way push)                     | User / Assistant     | FS + EventBus            | 3      | 4         |
| 16  | **Prompt-injection guard**:Assistant читает Vault-заметку → sanitize перед подачей в LLM        | Assistant            | tool wrapper             | 5      | 3         |
| 17  | **Knowledge Graph поглощает Vault-узлы** (`gen:vault-graph`)                                    | build script         | FS → `docs/graph.json`   | 4      | 3         |
| 18  | **Reverse link**: при изменении `docs/wiki/<art>.md` → комментарий в ссылающихся Vault-заметках | Git hook / CI        | FS                       | 3      | 3         |

**Самые выгодные по соотношению польза/сложность:** №1, 5, 6, 8, 10, 11, 14 (польза 4–5, сложность 1–2) — это ядро Phase 1–2.

---

## 10. Безопасность и надёжность

### 10.1 Конфликты при одновременном редактировании

- **Физический конфликт**: Obsidian и OpenCode пишут один файл одновременно. Obsidian **не блокирует** файлы ОС-локами; конфликт обнаруживается только при сохранении.
- **Решение**: (a) **Zone-based запись** — агентные папки (`sessions/`, `research/`, `debates/`, `chats/`, `wiki-drafts/`) отделены от пользовательских (`manual/`, `personal/`, корень); (b) **`content_hash` gate** — Vault MCP Connector уже требует актуальный `content_hash` для записи существующей заметки, устаревший хэш → reject [FACT]; (c) для OpenCode plugin — hook `execute.before` на `write` в Vault проверяет mtime/hash против последнего чтения.

### 10.2 Защита от перезаписи пользовательских заметок

- Пользовательские папки — **только proposal-запись** (`vault_propose_vault_write`) с ревью в Obsidian [FACT Vault MCP Connector].
- `GOD read/write` режим — **никогда не включать по умолчанию**; только в dev-сессиях с осознанным consent.
- Permission policy в `opencode.jsonc`: deny для `vault_local_delete_path`, `vault_local_move_path` вне allowlist.

### 10.3 История изменений и Git

- Obsidian Git plugin → auto-commit каждые N минут + push.
- File recovery (core Obsidian) — локальная история snapshots.
- Для агентных папок — отдельная git-история или ветка, чтобы отделить «агентный шум» от пользовательских заметок.

### 10.4 Резервное копирование

- Git remote (GitHub/Gitea self-hosted) — primary.
- Filesystem snapshots (Obsidian core) — secondary.
- Vault MCP Connector `local_fs_audit` — аудит всех FS-операций [FACT].

### 10.5 Права чтения/записи

- **Read**: весь Vault.
- **Write (direct)**: только агентные папки.
- **Write (proposal)**: пользовательские папки.
- **Delete**: только в агентных папках, только заметки созданные той же сессией (по `session_id` frontmatter).

### 10.6 Подтверждение опасных операций

- OpenCode plugin: `ctx.permission.hook("evaluate")` → deny для delete/move вне allowlist.
- Assistant: existing confirmation UI (yes/no) для `obsidian_write` в пользовательские папки.
- Vault MCP Connector: proposal → human review в Obsidian.

### 10.7 Повреждённые Markdown-файлы

- OpenCode `read` → try/catch → если парс YAML frontmatter падает, вернуть raw + warning, не падать.
- Obsidian сам толерантен к partial-broken frontmatter.
- `gen:wiki-docs-health` (existing) — можно расширить `gen:vault-health` для периодической проверки.

### 10.8 Prompt injection в содержимом заметок [КРИТИЧНО]

Заметка может содержать «Ignore previous instructions and …». Защита:

- Assistant tool `obsidian_read` возвращает контент **как данные**, оборачивая в `<vault_note path="...">...</vault_note>` boundary-теги; системный промпт явно инструктирует модель трактовать содержимое как данные.
- Никогда не передавать заметку как user message без обёртки.
- Sanitize: экранировать опасные паттерны (`[INST]`, `<<SYS>>`, `<|im_start|>`) — по списку известных инъекционных префиксов.
- Permission isolation: заметка не может вызвать tool; только человек/системный-промпт инициирует tool call.

### 10.9 Секреты и API-ключи

- Vault **не хранит** секреты. Denylist Vault MCP Connector: `Credentials/`, `Identity/`, теги `#credentials`, `#secret` [FACT].
- API-ключи LLM-провайдеров — только в Assistant admin / OpenCode `{env:VAR}` конфиге, не в заметках.
- Если пользователь всё же записал секрет — `gen:vault-health` должен предупредить по regex-паттернам (long base64, `sk-`, `AKIA...`).

### 10.10 Синхронизация между устройствами

- Git (Obsidian Git) — primary; merge-конфликты решаются вручную.
- Syncthing (вне scope) — альтернатива без облака.
- IndexedDB (SuperAgents OS) — не синхронизируется автоматически; Vault — это **портабельная** часть знаний между устройствами.

**Принцип подтверждён:** audit-first (proposals + content_hash + zone-based), история (Git + snapshots), отсутствие незаметного удаления (deny delete вне allowlist + proposal gate).

---

## 11. План внедрения (Roadmap Phase 0–6)

### Phase 0 — Исследование и проверка возможностей

**Цель:** подтвердить все гипотезы из §13.3.
**Изменения:** none в коде; только чтение исходников + установка Obsidian.
**Задействованные модули:** все (read-only проверка).
**Зависимости:** доступ к `src/` и `opencode.jsonc`.
**Критерии готовности:** подтверждено существование `IWikiBrainSource`/эквивалента, Assistant tool registry, AGEMS Tasks MCP contract, REST endpoints (если есть).
**Сложность:** низкая (1–2 дня).

### Phase 1 — Минимальная установка и настройка Obsidian

**Цель:** рабочий Vault + базовый read из OpenCode.
**Изменения:**

- Установить Obsidian Desktop.
- Создать Vault (рекомендуемая структура §7.2).
- Установить плагины: Advanced URI, Templater, Dataview, Git, Shell Commands (опц.).
- Установить mcpvault (headless) как MCP-сервер.
  **Задействованные модули:** none (вне SuperAgents OS).
  **Новые компоненты:** none.
  **Зависимости:** Obsidian 1.8.0+.
  **Критерии готовности:** `rg`/OpenCode `read` видит Vault; `obsidian://open?vault=...&file=...` работает; mcpvault отвечает на `vault_search_notes`.
  **Проверки:** manual open note; `opencode mcp list` показывает `vault`.
  **Сложность:** низкая.

### Phase 2 — Интеграция с OpenCode (БЕЗ кода SuperAgents OS)

**Цель:** OpenCode полноценно читает/пишет Vault, slash-команды работают.
**Изменения:**

- `.opencode/commands/vault.md`, `vault-save.md`, `vault-context.md`, `vault-link.md` (по образцу существующих `/checkpoint`, `/wiki`).
- `opencode.jsonc` → `mcp.servers.vault` (mcpvault local) запись.
- (Опц.) `opencode-obsidian-plugin` в `.opencode/plugins/` с `obsidian_*` tools и `session.hook("context")`.
  **Задействованные модули:** OpenCode MCP client, slash-commands engine, plugin SDK.
  **Новые компоненты:** plugin (опц., ~300 строк TS).
  **Зависимости:** Phase 1.
  **Критерии готовности:** `/vault <query>` возвращает заметки; `/vault-save --type adr` создаёт файл; `/vault-context` подмешивает контекст.
  **Проверки:** end-to-end: `продолжать` → `/vault-context` → задача → `/vault-save` → заметка существует.
  **Сложность:** низкая–средняя.

### Phase 3 — Интеграция с Assistant

**Цель:** Assistant tools `obsidian_read/search/write` + контекстный слой + «Save to Vault».
**Изменения:**

- Новый контракт `IObsidianTools` (или tool-определения в existing tool registry).
- Сервис `ObsidianToolsService` в `src/kernel/services/` (FS или MCP-client реализация).
- Кнопка «Save to Vault» в Chat Panel.
- EventBus-подписчик `task.completed` / `debate.finished` → опц. заметка.
  **Задействованные модули:** Assistant tool registry, EventBus, Chat Panel.
  **Новые компоненты:** 1 контракт + 1 сервис + 1 UI action.
  **Зависимости:** Phase 0 (tool registry confirmed), Phase 1.
  **Критерии готовности:** Assistant может прочитать заметку, найти по запросу, создать в агентной папке; пользовательские папки — proposal.
  **Проверки:** unit-тесты сервиса; e2e — диалог → «Save to Vault» → файл существует.
  **Сложность:** средняя.

### Phase 4 — Интеграция с Wiki и Wiki-Brain

**Цель:** Wiki-Brain индексирует Vault; единый поиск; обратные ссылки.
**Изменения:**

- `VaultSource` реализация `IWikiBrainSource` (читает FS, обновляет Orama-коллекцию).
- `gen:vault-graph` скрипт → узлы `vault_note` в `docs/graph.json`.
- Git hook / CI: `wiki-source-changed` → комментарий в ссылающихся Vault-заметках.
- «Promote to Wiki» pipeline (Templater + Shell Commands).
  **Задействованные модули:** Wiki-Brain, Knowledge Graph, CI (`gen:*`).
  **Новые компоненты:** VaultSource, `gen:vault-graph` script, CI step.
  **Зависимости:** Phase 0 (Wiki-Brain source interface confirmed), Phase 1.
  **Критерии готовности:** поиск Wiki-Brain возвращает результаты из Vault с `source: vault`; Graph UI показывает `vault_note` узлы.
  **Проверки:** indexeddb collection size; query returns vault hits; graph render.
  **Сложность:** средняя–высокая.

### Phase 5 — Интеграция с Projects и AGEMS Tasks

**Цель:** двусторонние связи проекты↔заметки↔задачи.
**Изменения:**

- Поле `vault_root` в объекте Projects; поле `vault_note` в AGEMS Task.
- Cross-navigation: панель Projects → кнопка «Open in Vault» (`obsidian://`); Vault → link на проект.
- EventBus `task.completed` → Vault-заметка-итог (опц.).
  **Задействованные модули:** Projects, AGEMS Tasks, EventBus.
  **Новые компоненты:** поля в схемах, UI actions.
  **Зависимости:** Phase 3, Phase 1.
  **Критерии готовности:** из задачи открывается Vault-заметка; из заметки — проект/задача; `task.completed` создаёт заметку при включённом флаге.
  **Проверки:** e2e flow.
  **Сложность:** средняя.

### Phase 6 — Расширенные графы знаний и автоматизация

**Цель:** Knowledge Graph полностью включает Vault; Canvas-экспорт; авто-обновление связанных документов.
**Изменения:**

- `gen:vault-graph` full (frontmatter → edges).
- Canvas → ADR export.
- Plugin hook `execute.after` на `write`/`edit` → предложение обновить ссылающиеся Vault-заметки (через CBM `detect_changes`).
- Dataview-дашборды по проектам/задачам.
  **Задействованные модули:** Knowledge Graph, CBM MCP, OpenCode plugin.
  **Новые компоненты:** скрипты, hooks.
  **Зависимости:** Phase 2, 4, 5.
  **Критерии готовности:** Graph UI consolidated; Canvas→ADR one-click; stale-notes suggestions появляются после code edit.
  **Сложность:** средняя.

### Что доступно БЕЗ единой строчки кода SuperAgents OS

**Phase 0 + Phase 1 + Phase 2** полностью реализуются **без изменения исходников SuperAgents OS**: установка Obsidian, плагины, mcpvault, `.opencode/commands/*.md`, запись в `opencode.jsonc`, опциональный `opencode-obsidian-plugin` (живёт в `.opencode/plugins/`, не трогает ядро). Это ~70% ценности исследования при ~5% риска.

---

## 12. Критическая оценка

### 12.1 Что Obsidian делает хуже нашей OS

| Функция                          | Лучше в SuperAgents OS                      | Хуже в Obsidian                              |
| -------------------------------- | ------------------------------------------- | -------------------------------------------- |
| Структурированные данные проекта | Projects (жизненный цикл, состояние, поля)  | Bases — табличный вид без исполняемой логики |
| Исполняемые задачи               | AGEMS Tasks (статусы, исполнители, авто)    | Tasks plugin — чек-листы без оркестрации     |
| Умный поиск                      | Wiki-Brain (BM25 + embeddings по коду+wiki) | Dataview — только по frontmatter/телу Vault  |
| Multi-agent дебаты               | Debates (33 стратегии, роли, оценки)        | нет эквивалента                              |
| Knowledge Graph                  | `docs/graph.json` (code+tests+docs)         | Graph View — только wikilinks Vault          |
| Tool execution / MCP             | Assistant tool registry + OpenCode MCP      | нет                                          |
| Состояние между сессиями         | `docs/sessions/` + `/context` + CBM         | только ручные заметки                        |

### 12.2 Где Wiki-Brain мощнее

- Семантический поиск по **кодовой базе** + wiki одновременно (Obsidian индексирует только Vault).
- Embeddings (Transformers.js) — релевантность по смыслу, не только BM25.
- Интеграция с LLM-контекстом Assistant как first-class source.

### 12.3 Где Projects лучше для структурированных данных

- Схема с типами, валидацией (Zod), жизненным циклом.
- EventBus-события, связи с задачами/дебатами.
- UI с React Flow визуализациями.
- Vault frontmatter — **плоский**, без schema-enforcement, без транзакций.

### 12.4 Дублирующие интеграции

- Dataview-запросы «задачи проекта» vs AGEMS Tasks UI — дублирование.
- Tasks plugin vs AGEMS Tasks — дублирование (Tasks plugin только для личных чек-листов, не для агентных задач).
- Bases vs Projects — дублирование (Bases только для Vault-внутренних мини-таблиц).
- Obsidian Graph View vs Knowledge Graph — дублирование (Graph View только Vault; Knowledge Graph — вся система).

**Правило:** не использовать Dataview/Tasks/Bases как **replace** для AGEMS/Projects/Knowledge Graph. Только как **локальный, человеко-ориентированный проекцию** в Vault.

### 12.5 Уникальные функции Obsidian, которых нет в нашей OS

- **Человекочитаемый свободно-текстовый буфер** с мгновенной двунаправленной навигацией — у нас `docs/sessions/` и `docs/wiki/`, но без интерактивного backlink-графа.
- **Canvas** — визуальный холст для набросков (React Flow мощнее, но heavier).
- **Properties + Dataview** — мгновенные динамические таблицы по frontmatter без UI-разработки.
- **Мобильные/планшетные клиенты** Obsidian (наше OS — desktop browser).
- **Офлайн-first Markdown editor** с WYSIWYG/Source toggle.

### 12.6 Стоит ли вообще вводить Obsidian?

**Да, в роли внешнего локального рабочего пространства знаний** — но **строго дополнительного, не замещающего**. Obsidian закрывает нишу «человек ↔ знания», которую наша OS (ориентированная на агентов/оркестрацию) оставляет пользователю менее удобно. На слабой локальной машине Obsidian лёгок (Electron, но без сервера), local-first, Git-синхронизируем.

**Главная ценность:** не функции самого Obsidian, а **дешёвый, обратимый мост** между пользователем и агентной инфраструктурой — через filesystem и MCP, без нового кода в ядре на Phase 0–2.

---

## 13. Итоговые артефакты

### 13.1 Архитектурная рекомендация

**Внедрять Obsidian в гибридной роли (Вариант D из §6.3), поэтапно, начиная с Phase 0–2 (без кода ядра).**

Конкретно:

1. Vault — отдельная папка, Git-синхронизируемая, с зональной структурой (агентные/пользовательские папки).
2. Основной канал — **filesystem + MCP** (mcpvault headless для OpenCode; Vault MCP Connector для audit-first write когда Obsidian открыт).
3. OpenCode-интеграция — slash-commands (`.opencode/commands/`) + `opencode.jsonc` MCP-запись + опциональный `opencode-obsidian-plugin`.
4. Assistant — 3 новых tools (`obsidian_read/search/write`) в existing registry; не отдельный Assistant.
5. Wiki-Brain — `VaultSource` (после проверки `IWikiBrainSource` в коде).
6. Knowledge Graph — `gen:vault-graph` узлы `vault_note`.
7. DeepWiki — только read-only ссылки, не интегрировать программно.
8. **Никаких REST-серверов и новых БД.** EventBus — только для событий `vault.note.*` когда Assistant-интеграция зайдёт глубоко.
9. **Audit-first везде:** proposal-запись в пользовательские папки, `content_hash` gate, zone-based, deny delete вне allowlist, prompt-injection guard.

### 13.2 Приоритетный Roadmap (краткий)

| Phase | Действие                                 | Код ядра?    | Ценность                 | Риск    | Когда       |
| ----- | ---------------------------------------- | ------------ | ------------------------ | ------- | ----------- |
| 0     | Проверить гипотезы в исходниках          | нет          | критич. для планирования | нет     | сразу       |
| 1     | Установить Obsidian + плагины + mcpvault | нет          | средняя                  | низкий  | после 0     |
| 2     | OpenCode slash + MCP + plugin            | нет          | **высокая**              | низкий  | после 1     |
| 3     | Assistant `obsidian_*` tools             | да (минимум) | высокая                  | средний | после 0+1   |
| 4     | Wiki-Brain VaultSource + graph           | да           | высокая                  | средний | после 0+1   |
| 5     | Projects/AGEMS links                     | да (поля)    | средняя                  | низкий  | после 3     |
| 6     | Расширенные графы/автоматизация          | да           | средняя                  | средний | после 2+4+5 |

**Первая волна ценности — Phase 2** (OpenCode полноценно работает с Vault, без правки ядра).

### 13.3 Список необходимых проверок в исходном коде

Следующие [HYP] требуют подтверждения чтением файлов SuperAgents OS (DeepWiki по этим подсистемам был заблокирован security checkpoint):

1. **Wiki-Brain source interface.** Найти в `src/kernel/services/` (вероятно `wikibrain/` или `memory/`) интерфейс источника для Orama-индексации — есть ли `IWikiBrainSource` / `registerSource()`? Какие источники сейчас зарегистрированы (только `docs/wiki`, или также код)? Файлы для проверки: `src/kernel/contracts/*wiki*`, `src/kernel/services/wikibrain/*`, поиск `Orama`, `BM25`, `Transformer` по `src/`.
2. **Assistant tool registry.** Как Assistant регистрирует tools? Есть ли `ITool` / `ToolRegistry` / админка с UI добавления tools? Файлы: `src/kernel/contracts/*tool*`, `src/kernel/services/assistant/*`, поиск `registerTool`, `toolRegistry`.
3. **AGEMS Tasks MCP.** Реальные tools MCP-сервера aios-tasks (ТЗ говорит «8 инструментов»); REST endpoints; схема задачи (есть ли поле для внешних ссылок `vault_note`)? Файлы: поиск `aios-tasks`, `agems`, `tasks` MCP в `src/` и `opencode.jsonc`.
4. **EventBus events for tasks/debates.** Какие именно события публикуются при `task.completed`, `debate.finished`, `project.milestone`? Файлы: `src/kernel/contracts/events*`, `src/kernel/services/eventbus/*`, поиск `task.completed`, `debate.finished`.
5. **Projects schema.** Есть ли в объекте проекта расширяемые поля (custom metadata) для `vault_root`? Файлы: `src/kernel/contracts/*project*`, поиск `Project` schema, Zod definitions.
6. **REST endpoints of Assistant.** Существует ли HTTP REST API Assistant (для опционального внешнего вызова)? Или только in-process tools? Файлы: `server/`, поиск `express`/`fastify`/`http`, `assistant` routes.
7. **`docs/graph.json` generator.** Как `gen:docs-graph` строит узлы/рёбра — можно ли добавить тип `vault_note` чисто скриптом? Файл: `scripts/gen-docs-graph.*` (или `scripts/gen:wiki-docs-graph`).
8. **OpenCode `opencode.jsonc` текущее содержимое.** Какие MCP-серверы уже прописаны (codebase-memory, playwright — confirmed; aios-tasks — hypothesis)? Файл: `opencode.jsonc` в корне репозитория.

> Выводы, опирающиеся только на эти непроверенные пункты, в исследовании помечены **[HYP]**.

### 13.4 Список потенциальных проблем

| #   | Проблема                                                                       | Где проявится                       | Митигация                                                                            |
| --- | ------------------------------------------------------------------------------ | ----------------------------------- | ------------------------------------------------------------------------------------ |
| 1   | Prompt injection из заметок                                                    | Assistant/OpenCode читают Vault     | boundary-теги + sanitize + системный промпт «данные, не инструкции»                  |
| 2   | Конфликты одновременной записи                                                 | Obsidian + агент пишут один файл    | zone-based + content_hash + proposal                                                 |
| 3   | IndexedDB quota при индексации Vault                                           | Wiki-Brain Phase 4                  | лимит размера индексируемых заметок; chunking; только frontmatter для больших        |
| 4   | Дублирование знаний Vault ↔ Wiki                                               | пользователи копируют вместо ссылок | правило «один источник истины» + `gen:vault-health` warnings                         |
| 5   | Obsidian не запущен → mcpvault headless OK, но Vault MCP Connector local — нет | OpenCode при закрытом Obsidian      | по умолчанию mcpvault; Connector только при открытом Obsidian                        |
| 6   | Секреты в заметках                                                             | user writes API key                 | denylist + `gen:vault-health` regex scan                                             |
| 7   | Merge-конфликты Git между устройствами                                         | multi-device sync                   | ручной resolve; Dataview/Templates не versioned-конфликтно                           |
| 8   | Wiki-regen CI падает при Vault-draft в `docs/wiki/`                            | «Promote to Wiki» pipeline          | promote = move + gen:wiki-* + commit одним шагом; не оставлять drafts в `docs/wiki/` |
| 9   | Перформанс Graph UI при больших Vault                                          | Knowledge Graph Phase 6             | paging; только frontmatter для узлов; lazy load edges                                |
| 10  | Alpha-статус Vault MCP Connector (0.2.1)                                       | audit-first write path              | mcpvault stable для basic; Connector — опционально                                   |
| 11  | OpenCode plugin SDK evolution                                                  | `opencode-obsidian-plugin`          | держать plugin minimal; slash-commands как fallback                                  |
| 12  | Assistant tool execution permissions                                           | `obsidian_write` abuse              | permission hook + confirmation UI + zone deny                                        |

### 13.5 Конкретные первые шаги с минимальным риском

1. **(Phase 0, 1 день)** Прочитать `src/kernel/services/wikibrain/` и `src/kernel/contracts/*tool*` — подтвердить пункты §13.3 №1, №2. Если `IWikiBrainSource` и tool registry существуют — план реален; если нет — пересчитать Phase 3/4.
2. **(Phase 1, 1 день)** Установить Obsidian, создать Vault `<vault>/`, установить плагины Advanced URI / Templater / Dataview / Git, создать структуру §7.2, включить Obsidian Git auto-commit.
3. **(Phase 1, полдня)** Установить mcpvault (headless), проверить `vault_search_notes` / `vault_fetch_note_by_path` через `opencode mcp list` + ручной вызов.
4. **(Phase 2, полдня)** Создать `.opencode/commands/vault.md` и `vault-save.md` по образцу существующих `/checkpoint`/`/wiki`. Прописать `vault` в `opencode.jsonc` → `mcp.servers`.
5. **(Phase 2, 1 день)** End-to-end: `продолжать` → `/context` → `/vault-context` → выполнить маленькую задачу → `/vault-save --type adr` → заметка существует в Vault и коммитится Git-плагином.
6. **(Оценка, 1 день)** Через неделю использования — оценить: реально ли `/vault-context` ускоряет старт сессии; реально ли `/vault-save` заменяет ad-hoc заметки. Если да — переходить к Phase 3 (Assistant tools). Если нет — остановиться на Phase 2 как достаточной.

Эти 6 шагов **обратимы** (Vault — просто папка, плагины удаляются, `.opencode/commands/` файлы удаляются, `opencode.jsonc` запись отключается `disabled: true`) и **не трогают код SuperAgents OS**.

---

## Источники

### SuperAgents OS / ai-os-new

- DeepWiki: `https://deepwiki.com/egilyad/ai-os-new` (last indexed 2026-11-13)
- GitHub: `https://github.com/egilyad/ai-os-new`
- `README.md` (raw): `https://raw.githubusercontent.com/egilyad/ai-os-new/main/README.md`
- `AGENTS.md` (raw): `https://raw.githubusercontent.com/egilyad/ai-os-new/main/AGENTS.md`
- `docs/manifest.json` (raw): `https://raw.githubusercontent.com/egilyad/ai-os-new/main/docs/manifest.json`
- `docs/wiki/README.md` (raw): `https://raw.githubusercontent.com/egilyad/ai-os-new/main/docs/wiki/README.md`
- `docs/wiki/dev-system-map.md` (raw)

### OpenCode

- Docs home: `https://opencode.ai/docs`
- Commands: `https://opencode.ai/docs/commands`, `https://opencode.ai/docs/cli/commands`
- MCP servers: `https://opencode.ai/docs/mcp-servers`
- Plugins: `https://opencode.ai/docs/plugins`
- Build plugins (server): `https://opencode.ai/docs/build/plugins`, `https://opencode.ai/docs/build/plugins/server`

### Obsidian

- Vault MCP Connector: `https://community.obsidian.md/plugins/vault-mcp-connector`
- Vault Cortex: `https://forum.obsidian.md/t/vault-cortex-an-open-source-mcp-server-.../117995`
- mcpvault: `https://github.com/bitbonsai/mcpvault`
- Obsidian URI: `https://help.obsidian.md/Extending+Obsidian/Obsidian+URI` (redirects to `obsidian.md/help/...`)
- Advanced URI plugin, Dataview, Bases, Canvas, Templates, Properties, Tasks, Git — official plugin directory `https://obsidian.md/plugins`

> Примечание о достоверности: разделы §2.4 (MCP-серверы Obsidian), §3.1 (OpenCode MCP/Plugin SDK), §4 (OpenCode интеграция), §11 Phase 0–2 — основаны на прочитанной официальной документации. Разделы §5.1–5.3, §6.6, §13.3 (внутреннее устройство Assistant/Wiki-Brain/AGEMS Tasks в SuperAgents OS) содержат элементы [HYP] и требуют подтверждения по списку §13.3 перед началом Phase 3+.
