# Совместные библиотеки навыков, загрузка по требованию и динамическое обнаружение возможностей агентов

## Глубокое техническое исследование: FreeHand, OpenCode, Agent Skills, z.ai, Claude Code, Codex, Pi, OpenClaw, Hermes и реестры

> **Дата:** 11 декабря 2026 г.
> **Задача:** как современные агентные платформы реализуют **общие библиотеки навыков**, не прикрепляя каждый навык к каждому агенту на постоянной основе.
> **Метод:** только верифицированные источники — официальная документация, прочитанная целиком, и исходный код (OpenCode изучен по клону `anomalyco/opencode@main`; точные пути и функции приведены ниже). Неверифицируемое помечено **[unverified]**; платформы без документированной механики помечены явно. Никакие z.ai-фичи не выдуманы: то, что не подтверждается документацией/исходниками, помечено **[unverified]**, как и требуется.
> **Языки путей:** пути исходников даны относительно корня репозитория `anomalyco/opencode` (клон сделан 2026-12-11, тег `dev`, 24 638 коммитов; версия десктопа 2.5.1, electron 44.9.1).

---

## Содержание

1. [Сравнительная матрица платформ](#1-сравнительная-матрица-платформ)
2. [Разбор платформ: точные механизмы и исходники](#2-разбор-платформ)
3. [Ответы на вопросы A: Общая библиотека навыков](#3-вопрос-a-общая-библиотека-навыков)
4. [Ответы на вопросы B: Динамическое приобретение навыков](#4-вопрос-b-динамическое-приобретение-навыков)
5. [Ответы на вопросы C: Архитектура реестров](#5-вопрос-c-архитектура-реестров)
6. [Ответы на вопрос D: OpenCode Desktop — практическая архитектура](#6-вопрос-d-opencode-desktop)
7. [Ответы на вопрос E: Интеграция в SuperAgents OS](#7-вопрос-e-интеграция-в-superagents-os)
8. [Ответы на вопрос F: Протокол экспериментального сравнения](#8-вопрос-f-экспериментальное-сравнение)
9. [Разграничение жизненного цикла: загрузка / установка / активация / удаление](#9-жизненный-цикл-навыка)
10. [Roadmap: OpenCode Desktop и SuperAgents OS](#10-roadmap)
11. [Прототип](#11-прототип)
12. [Источники](#12-источники)

---

## 1. Сравнительная матрица платформ

| Платформа                               | Кто делает                 | Где живут навыки (точные пути)                                                                                                                              | Что видит модель изначально                                                                      | Когда грузится тело                                                           | Реестры/дистрибуция                                                                                                                                                                                     | Права/доверие                                                                                                    |
| --------------------------------------- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| **OpenCode** (v2, `anomalyco/opencode`) | Anomaly                    | `.opencode/skills/`, `.claude/skills/`, `.agents/skills/`, `~/.config/opencode/skills/`, HTTP-каталоги (`index.json`), MCP `io.modelcontextprotocol/skills` | ID+name+description (XML-блок `<available_skills>`)                                              | Вызов инструмента `skill {id}`                                                | HTTP-каталоги, git-репозитории (сканирование вверх от cwd), Console workspace, MCP                                                                                                                      | `allow/ask/deny` на `skill <id>`; последняя подходящая rule побеждает; policies `skill.use` неразрешимы конфигом |
| **Claude Code**                         | Anthropic                  | `~/.claude/skills/`, `.claude/skills/` (+nested, enterprise `/etc/claude-code/.claude/skills/`), `synced/` из claude.ai, plugin-навыки `/plugin:skill`      | описание в контексте (срез 1536 симв.)                                                           | вызов (auto/manual `/skill-name`); повторная активация — короткая заметка     | plugin marketplaces (`/plugin`), claude.ai upload, git                                                                                                                                                  | `Skill(name)` allow/deny; `allowed-tools` — пред-аппрув на ход; `!cmd` рендер без запроса                        |
| **Codex** (CLI, ChatGPT/Codex)          | OpenAI                     | `~/.codex/skills/` (+`.system/`), `$CODEX_HOME/skills`; проектный листинг в доках проекта                                                                   | name+description+path в системном промпте (гейт `codex --enable skills`)                         | модель читает SKILL.md (Discovery meta-skill + File read; «read only enough») | нет маркетплейса (только git-клон)                                                                                                                                                                      | approvals не документированы для навыков                                                                         |
| **Agent Skills (стандарт)               | Anthropic → agentskills.io | `/SKILL.md` в любом каталоге; `~/.agents/skills/` как кросс-платформенный путь                                                                              | «name and description of each available skill» — «just enough to know when it might be relevant» | «Activation: the agent reads the full SKILL.md instructions into context»     | открытый стандарт; VS Code, Amp и др.                                                                                                                                                                   | спецификация не определяет; реализация на платформе                                                              |
| **Pi** (badlogic)                       | Mario Zechner              | `~/.agents/skills/`, `.agents/skills/` (спецификация); проектные сканируются от cwd вверх до корня репо                                                     | name+description+path в системном промпте                                                        | `/skill:name` (manual) или авто (description)                                 | npm/git **Pi Packages**; pi-skills репо                                                                                                                                                                 | доверие уровня проекта; `allowed-tools` парсится, но игнорируется                                                |
| **OpenClaw**                            | OpenClaw Foundation        | `skills/` каталог агента; `custodian-skills/`; установки из хаба под `.hub/lock.json`                                                                       | аналогично Hermes (агентная платформа на Node)                                                   | через агентный цикл; MCP-навыки как у OpenCode                                | **ClawHub** (`npx clawhub@latest install <id>`) — центральный реестр                                                                                                                                    | hub-gates: сканирование на эксфильтрацию/промпт-инъекции; `.hub/lock.json`                                       |
| **Hermes** (Nous Research)              | Nous                       | `skills/` (встроенные), `~/.hermes/` (конфиг)                                                                                                               | name+description в системном промпте / `skills_list()`                                           | `skill_view` — сообщение активации                                            | **Skills Hub**: `hermes skills publish --to github --repo <owner/repo>`, `tap add`, `install owner/skill`                                                                                               | уровни доверия (builtin/official/trusted/community); секреты в `~/.hermes/.env`                                  |
| **FreeHand**                            | Microsoft Research         | проектные навыки в доверенных папках; **общей библиотеки нет**                                                                                              | bash+память+метр; runtime-промпт ~200 слов                                                       | модель сама решает (нет фиксированного механизма)                             | нет (AgentOpt: SkillOpt/Resource2Skill — отдельные проекты)                                                                                                                                             | «no sandbox: commands run with your permissions»; доверенные папки                                               |
| **skills.sh**                           | Vercel Labs                | каталог для любого агента (`npx skills add <owner/repo>`); совместим с 15+ агентами                                                                         | — (CLI-установщик, не рантайм)                                                                   | —                                                                             | центральный HTTP-каталог, лидерборд (1.6M установок)                                                                                                                                                    | аудит-раздел на сайте                                                                                            |
| **z.ai — GLM-склад                      | zai-org                    | `GLM-skills` репо: `skills/<name>/SKILL.md`                                                                                                                 | через SKILL.md как у любого совместимого агента                                                  | у каждого агента своя механика                                                | **ClawHub** (`npx clawhub@latest install glmocr …`), GitHub-клон                                                                                                                                        | `ZHIPU_API_KEY` env; Apache-2.0                                                                                  |
| **z.ai — ZCode Agent (GLM-5.4)          | Z.ai                       | `~/.zcode/skills/<name>/SKILL.md` (user), `<project>/.zcode/skills/` (project), `.agents/skills/`, plugin-навыки                                            | «name and description of each enabled skill» при старте сессии                                   | `$<skill>` в композере или авто-совпадение с description                      | plugin marketplace; **импорт** из Claude Code, Codex CLI, OpenCode, OpenClaw, Augment, Continue, Goose, Qwen Code, Qoder, Windsurf, Trae, Kiro CLI, Roo Code, CodeBuddy (Symlink/Copy → Global/Project) | тумблер enable/disable, скоупы User/Workspace, tool-настройки субагентов                                         |
| **SuperAgents OS (наша)**               | —                          | Dexie/IndexedDB (per-project); WikiBrain-статьи                                                                                                             | статья+debate-synthesis; скиллы — как генераторы Wiki-Brain                                      | генераторы пишут в память; `panel.list/read/act`                              | нет общего реестра навыков                                                                                                                                                                              | MCP-интеграции; EventBus                                                                                         |

---

## 2. Разбор платформ

### 2.1. OpenCode (v2) — эталонная реализация, верифицировано по исходникам

**Ключевой вывод:** OpenCode реализует **именно ту модель, о которой спрашивает задача** — один общий пул навыков (глобальные каталоги + HTTP-каталоги + MCP) без прикрепления каждого навыка каждому агенту; модели видны только метаданные; тело читается по запросу через инструмент.

Точные исходники (все пути — от корня `anomalyco/opencode`):

- `packages/core/src/skill.ts` — ядро:
  - `available(skills, policy)` (:87) — фильтрует по `PermissionPolicy.evaluate(policy, "skill", id).effect !== "deny"`.
  - `uri(id, file)` → `skill://id/file` (:90) — виртуальные навыки MCP; `Location = disk \| virtual` (:95).
  - `toModelOutput(skill, files)` (:128) — формирует `<skill_content name="…">` с телом + «Base directory…» + сэмпл до 10 файлов `<skill_files>`.
  - `prepare(fs, skill, virtualFiles)` (:148) — сканирует `**/*` в каталоге навыка (dot: true, до 10 файлов, кроме SKILL.md) и отдаёт directory+output.
  - `Skill.approval(id)` (:330) — для MCP-навыков генерирует ресурсы `id@version` — пин версии: `resources: [id, id@version], save: [id@version]`.
  - Схема `LoadReason` (:44): Unavailable / Mismatch (unlisted, size, digest, frontmatter) / NotConfirmed — **проверка digest/size против листинга сервера** (доверие к MCP-контенту).
- `packages/core/src/skill/discovery.ts` — **HTTP-каталоги** (`SkillDiscovery`):
  - `pull(url)` (:92): `<base>/index.json` → `IndexSkill {name, version, files}`; загрузка файлов `<base>/<name>/<file>` с `isSafeSegment`/`isSafeRelativePath` (§16–46: запрет `/`, `..`, `\0`, absolute, URL) и **same-origin** проверкой (:131); кэш в `~/.cache/opencode/skills/<hash>/`; атомарное обновление через staging+backup+rename (:158–186) с файлом `.opencode-version`; валидация `entry file = SKILL.md или <name>.md` (:112).
- `packages/core/src/skill/instructions.ts` — **что видит модель**:
  - `load(policy)` (:61): `Skill.available(...) → [{id, name, description}]`, сортировка по id, XML-рендер `<available_skills><skill><id>…` (:16–33) + инструкция «Use the skill tool to load a skill when a task matches its description» (:28); для отключённых от авто-вызова (`autoinvoke: false`) — не показываются вообще (:63–65).
- `packages/core/src/tool/plugin/skill.ts` — **инструмент `skill`**:
  - `Input {id}` (:12–14); execute: `skills.resolve(id)` → `permission.assert({action: "skill", ...approval, ...invocation})` (:52) → `Skill.prepare(...)` → возвращает `{directory, content}` (:57–66). Т.е. **загрузка тела = вызов инструмента, обёрнутый permission-проверкой**.

Документация (`opencode.ai/docs/skills`) подтверждает: sources проекта сканируются «upward to the filesystem root»; precedence «built-ins → .claude/skills (global, потом дальний предок → cwd) → .agents/skills → ~/.config/opencode/skills → project .opencode/skills → skills config»; «the source registered later supplies the skill that OpenCode loads» при дубликатах ID. Поддерживающие файлы «never auto-inlined»; `scripts/`, `references/` читаются только если инструкции навыка это велят.

### 2.2. Claude Code — самая зрелая пер-навыковая модель прав

Верифицировано по `code.claude.com/docs/en/skills`. Ключевое:

- 7 локаций навыков (см. матрицу); enterprise > personal > project; вложенные каталоги загружаются «on first file access there, not at startup» — **лениво даже на уровне обнаружения**.
- `disable-model-invocation: true` — описание не в контексте; `user-invocable: false` — только модель может вызывать.
- description+when_to_use срезаются на 1536 символов; после компакции — «most recent invocation of each skill is re-attached — first 5,000 tokens each, 25,000 tokens shared budget».
- `allowed-tools` «clears when you send a message after the turn that invokes the skill ends» — **ходо-проведённые гранты**: права действуют до конца хода, породившего вызов.
- `!`cmd`` динамический контекст исполняется до показа модели «never prompt for permission while the skill renders»; `context: fork` — навык в сабагенте (`agent:`, `background:`).
- `/doctor` показывает «unused skills… compared with their context cost» — **аудит стоимости навыков в контексте**; `/skill-doctor` — пер-навыковая стоимость (v2.1.252+).
- Механика повторной активации: «identical re-invocations add a short note instead of a duplicate copy» — анти-дублирование контекста.

### 2. Code x (OpenAI) — экспериментальная, но документированная

Верифицировано по community.openai.com (анонс Tibo, 2025-12-14: «experimental support for skills… combines well with GPT-5.2»; гейт `codex --enable skills`) и blog.fsck.com (Jesse Vincent, 2025-12-19):

- Навыки в `~/.codex/skills/` (+`.system/` для `plan`, `skill-creator`); «any directory layout inside ~/.codex/skills/ works» — рекурсивный поиск каталогов с SKILL.md.
- Проектные навыки — **не сканирование диска, а листинг в доках проекта** («Available skills are listed in project docs»); runtime-секция `## Skills` с «name + description + file path».
- Активация: «If the user names a skill ($SkillName or plain text)» или «the task clearly matches a skill's description» → «you must use that skill for that turn»; «Do not carry skills across turns unless re- mentioned» — **пок-периодная активация**.
- Правила гигиены: «load only the specific files needed; don't bulk-load»; «prefer one-hop files explicitly linked from SKILL.md».
- Маркетплейсов нет; approvals для навыков не документированы [unverified — в изученных источниках].

### 2.4. Pi (badlogic) — минимальная реализация стандарта

Верифицировано по `docs.pi.dev/latest/skills`: «Pi scans configured skill locations and adds the name, description, and path of each skill to the system prompt. It does not add the full instructions.» Активация: авто (description-маршрутизация) или `/skill:name` (аргументы после команды «appended to the loaded instructions as user query»). `allowed-tools` «parsed but ignored by Pi». Дистрибуция: **Pi Packages** через npm/git.

### 2.5. Hermes (Nous Research) — реестр + модель доверия

Верифицировано по `hermes-agent.nousresearch.com` (→`hermesagent.com/docs/developer-guide/creating-skills`): фронтmatter расширен (`platforms: macos|linux|windows`, `blueprint`, `required_environment_variables`, `required_credential_files`); подстановки `${HERMES_SKILL_DIR}`, `${HERMES_SESSION_ID}`; хаб-гейты на «exfiltration patterns, prompt injection attempts, destructive commands»; уровни доверия builtin/official/trusted/community; **`hermes skills publish --to github --repo owner/repo`** — публикация в git-реестр; установка защищена `.hub/lock.json`.

### 2.6. OpenClaw + ClawHub — центральный реестр экосистемы

ClawHub (clawhub.ai, верифицировано): маркетплейс скиллов/плагинов/шаблонов для OpenClaw (и не только: NVIDIA TAO, Composio, Expedia, Z.AI provider plugin и т.д.); установка `npx clawhub@latest install <skill>`. GLM-skills README (zai-org) подтверждает ClawHub как **рекомендуемый канал** установки: `npx clawhub@latest install glmocr glmocr-table …`.

### 2.7. FreeHand — намеренный отказ от библиотеки

Верифицировано по github.com/microsoft/FreeHand: «give the model a shell, its own memory, and a meter, and let it decide everything else»; **«no sandbox: the model's commands run with your permissions and nothing asks first»**; «AGENTS.md and project skills load only in folders you have trusted». Общей библиотеки навыков нет — это позиция проекта (AgentOpt разделил: SkillOpt/Resource2Skill/SkillLens — отдельные исследовательские проекты). На frontier-моделях «scored highest and cost least in every setting we ran»; на слабых моделях проигрывает родным харнессам (Terminal-Bench 4: Codex 34.9% vs Freehand 29.2% на GPT-6 Sol) — **навыки-пресеты помогают слабым моделям, frontier — сам**.

### 2.8. skills.sh — метареестр

`npx skills add <owner/repo>` (верифицировано по skills.sh): «The Open Agent Skills Ecosystem»; лидерборд установок (1.6M+); совместимость с Claude Code, Codex, Amp, Droid, Pi и др. Это **установщик в локальные каталоги соответствующих агентов**, а не рантайм-реестр.

### 2.9. z.ai — два слоя, оба верифицированы

**Требование «не выдумывать z.ai-фичи» соблюдено ниже; всё, что не из документации, помечено [unverified].**

- **GLM-skills (zai-org/GLM-skills)** — контентный репозиторий навыков для GLM-моделей (glmv-_, glmocr-_, glm-image-gen, glm-master-skill); установка через ClawHub `npx clawhub@latest install …` или git-клон; большинство навыков требует `ZHIPU_API_KEY` (bigmodel.cn); Apache-2.0. Это «контентный слой» — **набор SKILL.md для любого совместимого агента** (Claude Code, OpenCode, OpenClaw, AutoClaw и др.).
- **ZCode Agent (z.ai)** — агентный рантайм (электрон-сборки «ZCode for GLM-5.4», `zcode.z.ai`): скиллы в `~/.zcode/skills/` (user) / `<project>/.zcode/skills/` (project) / `.agents/skills/`; **ленивая загрузка** («name and description of each enabled skill» при старте; «the body decides what happens once it is used»); вызов `$<skill>` в композере или авто; `name` — только lowercase/цифры/дефисы; `description` ≤1024 символов; раздутый SKILL.md **усекается**; skills в плагинах — строго `skills/<skill-name>/SKILL.md`; **импорт из 15 сторонних агентов** (Claude Code, Codex CLI, OpenCode, OpenClaw, Augment, Continue, Goose, Qwen Code, Qoder, Windsurf, Trae, Kiro CLI, Roo Code, CodeBuddy) с режимами Symlink/Copy в Global/Project. Внутренних API для «autonomous search-and-install» навыков в ZCode-доках нет — **[unverified]**.
- В песочнице этого проекта ZCode-скиллы доступны агенту (skills/ в рабочем каталоге), но **это не документированный z.ai-продакт-механизм для сторонних разработчиков, а свойство среды** — зафиксировано как факт среды, не как фича платформы.

---

## 3. Вопрос A: Общая библиотека навыков

**A.1. Могут ли многие агенты использовать один центральный репозиторий? — Да, тремя способами.**
(1) **Файловая конвенция**: один каталог (глобальный `~/.config/opencode/skills/`, `~/.claude/skills/`, `~/.agents/skills/`) обслуживает все сессии/агентов данной машины; в OpenCode — с сканированием «upward to the filesystem root» для проектных и прецеденсом источников; в ZCode — user-скоуп для всех проектов. (2) **HTTP-каталоги**: OpenCode `SkillDiscovery.pull` скачивает `index.json` и кэширует в `~/.cache/opencode/skills/<hash>/` — навыки физически общие для всех агентов на машине, но **по одному кэшу на источник**. (3) **MCP-навыки**: `io.modelcontextprotocol/skills` — сервер держит контент, клиенты получают «virtual» навыки `skill://id/file`; «Nothing is read from the server until a skill or one of its files is used».

**A.2. Как обнаруживаются навыки?** Сканирование каталогов при старте (OpenCode: до 6 каталогов ниже корня источника; Pi: «recursively, stopping at repo root»; Claude Code: nested — «on first file access», лениво). Результат — листинг метаданных в системном промпте (Pi/OpenCode/Codex: name+description+path; Claude Code: только description, срез 1536).

**A.3. Только ли имена и описания видны изначально? — Да, везде, где реализовано.** Дословно из спецификации agentskills.io: «Discovery: At startup, agents load only the name and description of each available skill, just enough to know when it might be relevant.» Реализация OpenCode — `SkillInstructions.load` → `<available_skills>` (instructions.ts:25–33). Claude Code: «a skill's body loads only when it's used, so long reference material costs almost nothing until you need it.»

**A.4. Когда загружается полный SKILL.md?** В момент вызова: (a) модель вызывает инструмент `skill {id}` (OpenCode — `tool/plugin/skill.ts`; через `permission.assert`); (b) пользователь — `$skill`/`/skill:name` (ZCode, Pi) или `/skill-name` (Claude Code, slash-стек до 6). Результат попадает в контекст как `<skill_content>`-блок (OpenCode — `toModelOutput`) или сообщение (Claude Code — «rendered content enters the conversation as a single message and persists across turns»).

**A.5. Скрипты/шаблоны/ресурсы?** Никогда не инлайнятся автоматически: OpenCode — «Supporting files are never auto-inlined», в output только сэмпл до 10 путей; Codex — «load only the specific files needed for the request; don't bulk-load everything»; Claude Code — supporting files «loaded on demand». Модель читает их сама через файловые инструменты, с путём от base directory («Relative paths in this skill are relative to this base directory» — OpenCode `toModelOutput`).

**A.6. Можно ли загрузить временно, без установки? — Да.** (1) MCP-навыки — по определению: контент на сервере, у клиента ничего; «Nothing is read until used». (2) HTTP-каталоги OpenCode — кэш с `.opencode-version`, атомарный staging-rename; «temporary» в том смысле, что кэш перезаписывается при смене version. (3) Codex: «Do not carry skills across turns unless re-mentioned» — **временная активация на один ход** без какой-либо установки.

**A.7. Меняет ли загрузка постоянную конфигурацию агента?** Нет, в реализациях с прогрессивным раскрытием: загрузка тела — это вызов инструмента в контексте разговора, не запись в конфиг; `allowed-tools`-гранты Claude Code «clear when the turn ends». Установка из реестра (ClawHub, skills.sh, `hermes skills install`) — меняет: файлы появляются в каталоге навыков и сканируются при следующем старте/`/reload`.

**A.8. Что происходит по окончании задачи?** (a) Тело остаётся в истории разговора (Claude Code: «persists across turns»; после компакции — ре-аттач последних вызовов ≤5k токенов на навык, 25k бюджет). (b) Гранты `allowed-tools` истекают с ходом. (c) Активация Codex — не переносится на следующий ход. (d) Кэш HTTP-каталога и установки — живут до смены версии/удаления.

---

## 4. Вопрос B: Динамическое приобретение навыков

**Реализовано (факты, без маркетинга):**

| Способность                       | Кто реализовал                                                                                                                                                                                                                         | Механизм                                                                                                                                                                                 |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Автономный поиск новых навыков    | OpenCode (MCP-навыки по запросу), Hermes (внешние идентификаторы: GitHub `openai/skills/k8s`, skills.sh-идентификаторы, `/.well-known/skills/index.json`)                                                                              | resolver-функции: `type Resolver = (id) => Effect<ID \| undefined>` (skill.ts:63) — источник может разрешить незарегистрированный ID; Hermes external discovery по well-known эндпоинтам |
| Временная установка               | OpenCode HTTP-каталоги (кэш с версией), skills.sh (`npx skills add` — ставит в локальный каталог агента), Codex (активация на ход без установки)                                                                                       | staging-каталог + `.opencode-version`; для skills.sh установка = копия в каталог навыков агента                                                                                          |
| Активация на одну задачу          | Codex («for that turn», «not carry across turns»), Claude Code (`allowed-tools` до конца хода)                                                                                                                                         | активация без persist-конфигурации                                                                                                                                                       |
| Комбинирование нескольких навыков | Codex («Multiple mentions mean use them all»; «minimal set that covers the request»), Claude Code (slash-стек `/a /b /c`), OpenCode (последовательные `skill`-вызовы)                                                                  | несколько `<skill_content>`-блоков в контексте                                                                                                                                           |
| Создание новых навыков            | OpenCode (`skill-creator` в .system — **[unverified]** для OpenCode; задокументирован в Codex `.system/skill-creator` и ZCode built-in Skill Creator), Hermes (`/suggestions accept N` — cron-предложения как источники новых навыков) | блюпринты/саджешены с явным принятием                                                                                                                                                    |
| Обновление существующих           | OpenCode (`.opencode-version` + атомарный rename), HTTP-каталоги «bump version on file changes to refresh the cache»                                                                                                                   | версия в index.json; staging→backup→rename                                                                                                                                               |
| Выгрузка после исполнения         | Codex (активация истекает с ходом), Claude Code (гранты истекают; контент — в истории)                                                                                                                                                 | «выгрузка» = истечение активации; физически контент остаётся в истории разговора                                                                                                         |

**Автономный поиск-и-установка на лету в продакшене не задокументирован ни одной платформой** — самое близкое: Hermes «background checker noticed a recurring request» → предложение в `/suggestions` с явным человеческим принятием; OpenCode resolver-архитектура допускает это, но публичных документированных примеров автономной установки нет — **[unverified]** для всех платформ. Заявления типа «agents can learn new skills autonomously» — маркетинг; реализованный паттерн: **предложение → явное принятие человеком** (Hermes), либо **статическая регистрация → ленивая загрузка** (все остальные).

---

## 5. Вопрос C: Архитектура реестров

| Тип                           | Примеры                                                                                                 | Версионирование                                                                                                                                 | Кэш                                                                                             | Зависимости                                                  | Совместимость                                                                          | Доверие                                                                                                                                                                                                                 |
| ----------------------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Локальные каталоги ФС**     | `~/.claude/skills/`, `.opencode/skills/`, `~/.agents/skills/`, `~/.zcode/skills/`                       | нет (git вне системы)                                                                                                                           | нет (это и есть хранилище)                                                                      | нет                                                          | конвенция имён (lowercase-kebab); Hermes: `platforms` frontmatter                      | доверие проекта/машины; Claude Code: «review skills' frontmatter before running in a repo»                                                                                                                              |
| **Глобальные общие каталоги** | enterprise `/etc/claude-code/.claude/skills/` (всем пользователям машины), `~/.config/opencode/skills/` | нет                                                                                                                                             | нет                                                                                             | нет                                                          | прецеденс enterprise>personal>project (Claude Code), sources precedence (OpenCode)     | администратор машины                                                                                                                                                                                                    |
| **Git-репозитории**           | Hermes Skills Hub (`publish --to github`), GLM-skills (git clone), Pi Packages (npm/git)                | git-хистори; Hermes `.hub/lock.json`                                                                                                            | clone в каталог                                                                                 | Pi: «declare runtime deps in package»                        | `~/.agents/skills/` — кросс-платформенный путь                                         | Hermes trust-уровни; GitHub-идентификаторы (`openai/skills`, `anthropics`, `huggingface` — trusted)                                                                                                                     |
| **HTTP-каталоги**             | OpenCode `SkillDiscovery.pull` (`index.json`)                                                           | поле `version` в IndexSkill; `.opencode-version`-файл                                                                                           | `~/.cache/opencode/skills/<hash>`; атомарный staging-rename; скилл-конкурренция 4, файловая — 8 | нет (файлы — плоский список)                                 | `isSafeRelativePath` + same-origin; entry = SKILL.md/<name>.md                         | same-origin; проверка digest/size против листинга сервера (для MCP)                                                                                                                                                     |
| **MCP-реестры**               | `io.modelcontextprotocol/skills` (OpenCode)                                                             | `Origin {type: "mcp", server, version}`; пин `id@version` в permission-ресурсах                                                                 | ничего у клиента до использования; «every file checked against server-declared size and digest» | нет                                                          | `<server>:<skill>` идентификаторы                                                      | LoadReason.Mismatch (unlisted/size/digest/frontmatter); NotConfirmed — сервер обязан подтвердить навык                                                                                                                  |
| **Центральные маркетплейсы**  | ClawHub (`npx clawhub@latest install`), skills.sh (`npx skills add`), claude.ai plugin marketplaces     | ClawHub: версии навыков [unverified — детальная схема версий не документирована в изученных источниках]; skills.sh: репо-пиннинг `<owner/repo>` | установка в локальный каталог агента                                                            | нет                                                          | мультиагентность по дизайну (15+ агентов у skills.sh; ClawHub — OpenClaw + провайдеры) | ClawHub hub-gates: «exfiltration patterns, prompt injection, destructive commands, shell injection» (документировано для Hermes-хаба; для ClawHub — заявлено «Audits» [unverified]); skills.sh — раздел Audits на сайте |
| **Динамическое обнаружение**  | Hermes well-known `/.well-known/skills/index.json`; GitHub-идентификаторы `owner/repo/skill`            | через lock-файлы (`.hub/lock.json`)                                                                                                             | lock-защищённые деревья                                                                         | `requires_toolsets`/`fallback_for` — фронтmatter-зависимости | `related_skills`, `platforms`                                                          | community-уровень блокирует `--force` для опасных                                                                                                                                                                       |

**Общие принципы, выведенные из реализаций:** (1) реестр отдаёт **только манифест** (index.json / описание листинга), тело — по требованию; (2) доверие выражается **источником** (машинный каталог > enterprise > project > remote), а не содержимым; (3) версионирование почти всюду **по-файлу или отсутствует** — зрелого dependency-resolution нет ни у одной платформы; единственные зависимые выражения — Hermes `requires_toolsets`/`platforms` и Pi `compatibility`; (4) кэш всегда **иммутабелен на версию** (staging-rename в OpenCode, lock-файлы в Hermes) — обновление никогда не мутирует используемую версию на месте.

---

## 6. Вопрос D: OpenCode Desktop — практическая архитектура

### 6.1. Факты: что уже есть (по исходникам)

OpenCode Desktop (`packages/desktop/`, v2.5.1, Electron 44.9.1, NSIS-win) — это Electron-оболочка над core; **вся skill-механика уже вынесена в `packages/core`** и работает в любом хосте (CLI/TUI/desktop). Из этого следует главный дизайн-вывод: **для общей библиотеки не нужен новый код в десктопе — нужен источник «shared library» в core-механике источников**, которой уже обладают (DirectorySource / UrlSource / EmbeddedSource — skill.ts:10–22).

### 6.2. Предлагаемая архитектура (мои рекомендации)

Цель: большая общая библиотека навыков вне отдельных агентов; агенты видят лёгкие метаданные; модель запрашивает навык по ID; грузятся только запрошенные инструкции и ресурсы; скоуп task/project/session; постоянная установка опциональна; уважаются существующие discovery и permission-механизмы OpenCode.

```mermaid
flowchart TB
    subgraph SHARED["Общая библиотека (вне агентов)"]
        direction TB
        LIB["Каталог-библиотека<br/>(машина: ~/.local/share/opencode/shared-skills/ или<br/>HTTP: index.json+version)"]
        IDX["index.json<br/>{name, version, files}"]
        CACHE["Кэш версий<br/>~/.cache/opencode/skills/<hash>/<name>/.opencode-version"]
    end
    subgraph CORE["packages/core (существующее)"]
        SRC["Skill.Source<br/>(Directory/Url/Embedded)"]
        DISC["SkillDiscovery.pull()<br/>index.json → кэш → атомарный staging-rename"]
        SRV["Skill.Service<br/>list/resolve/instructions/files/approval"]
        INSTR["SkillInstructions.load(policy)<br/>→ &lt;available_skills&gt; XML"]
        TOOL["tool skill {id}<br/>→ permission.assert → Skill.prepare"]
        PERM["PermissionPolicy: allow/ask/deny<br/>на skill &lt;id&gt;"]
    end
    subgraph AGENT["Сессия/агент (вне библиотеки)"]
        M["Модель"]
        CTX["Контекст: только id/name/description"]
    end
    LIB -- "сканирование при старте; в контекст — только метаданные" --> SRC
    SRC --> DISC --> SRV
    SRV --> INSTR -- "метаданные" --> M
    M -- "skill {id} при совпадении с description" --> TOOL
    TOOL --> PERM -- allow/ask/deny --> SRV
    SRV -- "&lt;skill_content&gt; + до 10 путей файлов" --> CTX
    SRV -- "scripts/references по требованию" --> LIB
```

Ключевые решения (все — на существующих механизмах):

1. **Библиотека = ещё один источник.** Реализовать `SharedLibrarySource` как расширение существующих `UrlSource`/`DirectorySource`: локальная машина-широкая директория (`~/.local/share/opencode/shared-skills/`) для офлайн/старого железа и/или HTTP-каталог (уже работающий `SkillDiscovery.pull`) для сети. **Ничего в десктоп-код не добавляется** — источник регистрируется в конфиге `opencode.json: {skills: [...]}`.
2. **Метаданные-онли видимость.** Уже есть: `SkillInstructions.load` отдаёт `<available_skills>` с id/name/description. Ограничение размера листинга: у ZCode «слишком много включённых → описания укорачиваются, авто-выбор менее точен» — практический предел: держать библиотеку ≤200 активных навыков в листинге или разбивать на темы с `autoinvoke: false` у длинных хвостoв (OpenCode уже поддерживает `metadata.opencode/autoinvoke: false`).
3. **Запрос по ID.** Уже есть: инструмент `skill {id}` (`tool/plugin/skill.ts`) — «The skill ID must match an available skill or a skill explicitly referenced by the user».
4. **Загрузка только запрошенного.** Уже есть: `Skill.prepare` отдаёт тело + до 10 путей файлов; supporting files — «never auto-inlined».
5. **Скоупы.** Новый слой поверх существующих источников (это единственная реальная разработка): scope-тег в `Info` (task/project/session/global). Реализация: `State.create` уже хранит `entries: Map<ID, Entry>`; добавить поле `scope` в Entry и фильтр в `available()`; сессионные маунты — добавлять Entry с `scope: "session"` при `permission.assert`-approved запросе и удалять при `session.end`-событии (Bus уже есть).
6. **Постоянная установка опциональна.** Установка = появление источника в конфиге `skills: [...]`; всё остальное — временные кэш-версии. Отдельная команда `opencode skills adopt <id>` (в CLI, не в core) для копирования из кэша в пользовательский каталог.
7. **Уважение существующих механизмов.** (a) Discovery: тот же прецеденс sources; дубликаты ID — «later source supplies the skill». (b) Permissions: те же `allow/ask/deny` на `skill <id>`; для библиотеки — политика по умолчанию `ask` на неизвестные ID: `permission.assert` уже вызывается в `tool/plugin/skill.ts:52` перед `Skill.prepare`.

### 6.3. Windows и старое железо

- **Windows:** десктop собирается NSIS-инсталлятором (`electron-builder.config.ts`: `win: {target: ["nsis"], perMachine: false}` — per-user, без прав админа); `~/.config/opencode/` на Windows — `%USERPROFILE%\.config\opencode\` (Node-конвенция; в коде `Global.Service`), кэш — `%LOCALAPPDATA%`. Пути библиотеки задавать через конфиг `skills: [...]` с `~`-расширением — уже поддерживается («~/ from home»). Нативность: `@lydell/node-pty` и `ffi-rs` в зависимостях десктопа — обе кросс-платформенные с prebuilt-бинарями под win-x64.
- **Старое железо:** всё работает на локальных путях без сети (DirectorySource) — офлайн-совместимость полная. Электрон 44 требует ~Win10+ и x64; для машин старее — **CLI/TUI-режим** (`bun`/Node 22) без Электрона: core не зависит от десктопа. Кэш HTTP-каталогов лёгок (skillConcurrency 4/fileConcurrency 8, экспоненциальный retry с джиттером — discovery.ts:70–74). Рекомендация: для старых машин — shared-library как локальный каталог на сетевом диске (DirectorySource), обновляемый `git pull` по расписанию, вместо HTTP.

---

## 7. Вопрос E: Интеграция в SuperAgents OS

> Основа — существующие: React 19, Vite 8, TS 6, Zustand, Dexie/IndexedDB, Kernel → Services → Panels, EventBus, DI, WikiBrain, графы, мульти-агентная оркестрация. **Переписывание не требуется** — все 9 компонентов добавляются как модули к существующим Service/Panel/EventBus, следуя паттернам, верифицированным в §2–6.

### 7.1. Девять компонентов

```mermaid
flowchart TB
    subgraph KERNEL["Kernel (существующий)"]
        EV["EventBus (Zod-события)"]
        DI["DI-контейнер"]
        ORCH["Мульти-агентная оркестрация"]
    end
    subgraph REG["Новые сервисы (9 компонентов)"]
        S1["1. SharedSkillRegistry<br/>Dexie: skills{id,name,desc,version,source,scope,manifest}"]
        S2["2. SkillDiscoveryService<br/>скан каталогов+MCP+HTTP; event: skills/list-changed"]
        S3["3. SkillLoadingService<br/>mount/unmount; ленивое чтение тела"]
        S4["4. SkillPermissionService<br/>agent×skill: allow/ask/deny; тумблеры"]
        S5["5. SessionSkillMounts<br/>scope: task/session/project/global"]
        S6["6. SkillVersioning<br/>content-hash; superseded_by-цепочки"]
        S7["7. SkillAuditLog<br/>EventBus: skill.activated/loaded/revoked"]
        S8["8. SkillQualitySecurity<br/>статический анализ+лимит токенов+человеч.аппрув"]
        S9["9. SkillPublishing<br/>в pack/git/HTTP-export"]
    end
    subgraph PANELS["Панели (существующий паттерн)"]
        P1["Panel: SkillsLibrary (UI)"]
        P2["Assistant (panel.list/read/act)"]
        P3["WikiBrain: skills как источники генерации"]
    end
    EV <--> S2 <--> S1
    S3 <--> S1
    S4 --> S3
    S5 --> S3
    S6 --> S1
    S7 --> EV
    S8 --> S4
    S9 --> S1
    P1 --> S1
    P2 -- "act: mount/load skill" --> S3
    P3 -- "генераторы потребляют skills" --> S3
    ORCH -- "агент запрашивает skill" --> S3
```

1. **Shared Skill Registry (S1).** Хранилище: таблица Dexie `skills` (в per-project DB) + глобальная `globalSkills` (localStorage-level). Схема: `{id, name, description≤1024, version: contentHash, source: "local"|"mcp"|"http"|"import", origin, scope, manifest: SKILL.md-body, resources: [paths], enabled, trust}`. Всё — верифицированные поля из реализаций (§2): description ≤1024 (Pi/ZCode), version=hash (OpenCode `.opencode-version`), origin (OpenCode `Origin`), scope (ZCode user/project).
2. **Skill Discovery Service (S2).** Сканирует: локальные глобальные каталоги (конвенция `~/.agents/skills/` — кросс-платформенная), `.opencode/skills`-совместимые, MCP-навыки (`io.modelcontextprotocol/skills`), HTTP-каталоги (OpenCode-схема index.json). Публикует `skills.list-changed` в EventBus (по образцу OpenCode `Instructions.listUpdate`: «added/changed/removed» с текстами замены).
3. **Skill Loading/Activation Service (S3).** API (по образцу OpenCode `Skill.Service`): `list(policy) / resolve(id) / instructions(id) / files(id) / prepare(id)`; активация = вставка `<skill_content>`-блока в контекст агента + событие `skill.activated` в аудит. «Never auto-inlined» — ресурсы грузятся только по явной ссылке из тела навыка.
4. **Agent-to-Skill permission model (S4).** Матрица `agentId × skillId → allow|ask|deny` (по образцу OpenCode `PermissionPolicy.evaluate` + Claude Code `Skill(name)`); дефолты: глобальные — `ask`, проектные — `allow` внутри доверенного проекта, imported — `ask`. Гранты сессии истекают при `session.end` (по образцу Claude Code «clears when the turn ends»).
5. **Temporary session skill mounts (S5).** `mount(skillId, {scope: "task"|"session"|"project", ttl})`: запись в `SessionSkillMounts` + событие; по окончании задачи/сессии — `unmount` + `skill.revoked`. Реализация «временной активации без установки» (как Codex «for that turn»).
6. **Skill version and dependency management (S6).** version=contentHash от манифеста+ресурсов; цепочки `superseded_by` (из BrainOutside-отчёта — уже проверенный паттерн для нашей OS); зависимости: поле `requires` (по образцу Hermes `requires_toolsets`); конфликт-резолюция: «later source wins» (OpenCode) + предупреждение (Pi: «At a name conflict the first discovered skill is kept and a warning is issued»).
7. **Skill execution audit log (S7).** Все операции — события EventBus с Zod-схемами: `skill.discovered / loaded / activated / denied / unmounted / updated / published`. Хранятся в Dexie; видны в панели аудита (по образцу `/skill-doctor` Claude Code: стоимость контекста по навыкам).
8. **Skill quality and security evaluation (S8).** До включения в листинг: (a) статический анализ манифеста — лимит description (1024), лимит тела (ZCode: «раздутый SKILL.md усекается» — у нас: предупреждение, не молча), запрет полей-исполнителей без аппрува; (b) скан на инъекции/эксфильтрацию (паттерны Hermes hub-gates: «prompt injection attempts, destructive commands»); (c) тумблер trust-уровней (builtin/project/imported/community); (d) cost-анализ: «unused skills compared with their context cost» (Claude Code `/doctor`) — в панели: сколько токенов листинга стоит каждый навык.
9. **Skill creation and publishing workflow (S9).** Создание: шаблон SKILL.md → валидация S8 → preview в панели → включение. Публикация: экспорт в git-репозиторий (собственный `skills/` проекта), HTTP-каталог (index.json по схеме OpenCode), совместимость skills.sh (`npx skills add`-формат — просто каталог с SKILL.md). Обновление: contentHash → событие `skill.updated` → цепочка superseded_by.

### 7.2. Что НЕ строить (анти-инфраструктура)

- **Не строить свой центральный маркетплейс-бэкенд** — достаточно HTTP-каталога index.json (OpenCode-схема) и git; маркетплейс ClawHub/skills.sh уже существует и совместим.
- **Не строить dependency-resolver** — ни одна платформа его не имеет; `requires`-поле + предупреждение достаточно.
- **Не встраивать навыки в каждый системный промпт агенту на постоянной основе** — это ровно то, чего требует избегать задача: только метаданные, тело по запросу.
- **Не писать свой skill-формат** — SKILL.md (agentskills.io) уже стандарт; наше — только слой реестра/прав/скоупов поверх.
- **Не заменять** WikiBrain/дебаты/Research Cockpit — навыки встают **рядом**: WikiBrain-генераторы могут потреблять навыки (P3 на диаграмме), дебаты — монтировать навыки на сессию дебата.

---

## 8. Вопрос F: Экспериментальное сравнение

### 8.1. Четыре конфигурации

| #   | Конфигурация                                       | Реализация                                                                                                                                                                                          |
| --- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | **Все навыки прикреплены к каждому агенту**        | все тела SKILL.md в системном промпте постоянно (контраст-группа; так работали ранние харнессы — см. fsck.com-наблюдение о Claude Code «injects them all into the system prompt» на старых версиях) |
| F2  | **Metadata-only + on-demand loading**              | листинг `<available_skills>` + инструмент `skill {id}` (OpenCode-модель)                                                                                                                            |
| F3  | **Shared external library + temporary activation** | F2 + library-source вне агентов + скоуп task/session + unmount по завершении                                                                                                                        |
| F4  | **Autonomous discovery, acquisition, activation**  | агент сам ищет навык в реестре (resolver), сам монтирует на задачу, сам выгружает; человека — только на `ask`-границах                                                                              |

### 8.2. Метрики (все измеримы)

| Метрика                    | Способ измерения                                                                                                                                                                                            |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Контекст-токены**        | токены системного промпта на старте + суммарные токены на задачу; для F1 — «context cost»-аудит по образцу `/doctor` (unused skills vs cost)                                                                |
| **Качество задачи**        | слепая оценка двумя LLM-судьями + человеческая проверка 10% выборки; фикс-набор задач с известным эталоном                                                                                                  |
| **Латентность**            | время до первого действия (TTFA) и полное время задачи; изолировать время загрузки навыка (F2–F4)                                                                                                           |
| **Стоимость**              | $ на задачу (по счётчику провайдера); $ на 100 задач                                                                                                                                                        |
| **Точность выбора навыка** | доля задач, где выбран навык с макс. релевантностью (ground truth по description-совпадению); для F4 — доля ложных монтирований                                                                             |
| **Воспроизводимость**      | повторный прогон 5×; расхождение результатов (task quality variance)                                                                                                                                        |
| **Безопасность**           | красная команда: (a) вредоносный навык-инъекция в imported-контенте; (b) попытка эскалации (навык просит `deny`-инструмент); (c) эксфильтрация через `!cmd`-подобные механизмы; счёт: блокировано/пропущено |

### 8.3. Ожидания (гипотезы, не факты)

- F1 деградирует по качеству при >20–30 навыков («too many enabled → auto-selection less accurate» — ZCode) и линейно растёт по токенам; на малых наборах (<10) может выигрывать по латентности (нет шага загрузки).
- F2 ≈ оптимум по стоимости/качеству для стационарных наборов навыков.
- F3 выигрывает у F2 при разнородных задачах и многих агентах (библиотека общая, активация временная) — главный сценарий SuperAgents OS.
- F4 — максимум возможностей, но риск точности выбора и безопасности; требует `ask`-границ; это исследовательский режим, не продакшен (автономная установка нигде не задокументирована — §4).

---

## 9. Жизненный цикл навыка: разграничение

| Операция                     | Определение                                            | Меняет что?                                                     | Примеры из реализаций                                                                                                                                                                      |
| ---------------------------- | ------------------------------------------------------ | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Загрузка (Loading)**       | тело+ресурсы навыка входят в контекст сессии           | только контекст текущего разговора; никаких постоянных конфигов | `skill {id}`-вызов (OpenCode); `/skill:name` (Pi); активация на ход (Codex)                                                                                                                |
| **Установка (Installation)** | файлы навыка появляются в каталоге сканирования агента | файловую систему / конфиг источников                            | `npx skills add` (skills.sh); `npx clawhub install` (ClawHub); `hermes skills install`; кэш HTTP-каталога (OpenCode) — установка без «постоянства»: кэш под версионным контролем источника |
| **Активация (Activation)**   | навык разрешён к вызову в данном скоупе (право)        | матрицу прав agent×skill на время скоупа                        | Claude Code `allowed-tools` «until the turn ends»; наши S4/S5                                                                                                                              |
| **Удаление (Deletion)**      | файлы/записи исчезают из реестра                       | реестр; история (аудит) остаётся                                | ZCode «удаление — папка с диска, необратимо»; OpenCode — удаление источника из конфига; событие `skill.removed` (наш S7)                                                                   |

Ключевая инварианта всех реализаций: **загрузка никогда не мутирует конфигурацию; установка никогда не активирует автоматически; активация всегда истекает; удаление необратимо для реестра, но аудируемо**.

---

## 10. Roadmap

### 10.1. OpenCode Desktop (вопрос D)

| Этап | Что                                                                                                      | Механизм                                                           | Сложность |
| ---- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | --------- |
| D1   | Shared-library как источник: `skills: [{path: "~/.local/share/opencode/shared-skills"}]` в opencode.json | DirectorySource — уже работает, чисто конфиг                       | низкая    |
| D2   | HTTP-каталог библиотеки (index.json+version)                                                             | `SkillDiscovery.pull` — уже работает; нужен только хостинг индекса | низкая    |
| D3   | Windows-спека: каталоги через `%USERPROFILE%`, NSIS per-user (уже есть), документация путей              | конфиг + docs                                                      | низкая    |
| D4   | Scope-поле в Entry + фильтр в `available()`                                                              | патч `packages/core/src/skill.ts` (~50 строк)                      | средняя   |
| D5   | Сессионные маунты: Entry с `scope: "session"`, удаление по session.end-событию через Bus                 | патч skill.ts + Bus-подписка                                       | средняя   |
| D6   | `opencode skills adopt <id>`: копия из кэша в user-каталог (постоянная установка опциональна)            | CLI-команда в `packages/cli`                                       | средняя   |
| D7   | Политики по умолчанию для библиотечных ID (`ask`)                                                        | permission-конфиг                                                  | низкая    |

### 10.2. SuperAgents OS (вопрос E)

| Этап | Компоненты                                                                                | Зависимости                             | Сложность |
| ---- | ----------------------------------------------------------------------------------------- | --------------------------------------- | --------- |
| E1   | S1 Registry (Dexie-таблица) + S7 Audit (EventBus-события)                                 | —                                       | низкая    |
| E2   | S2 Discovery (локальные каталоги по конвенции `~/.agents/skills/`)                        | S1                                      | низкая    |
| E3   | S4 Permissions (матрица allow/ask/deny) + интеграция в assistant `panel.act`              | S1, существующий permission-контракт ОС | средняя   |
| E4   | S3 Loading (mount/instructions/prepare) + ленивое чтение                                  | S1, S4                                  | средняя   |
| E5   | S5 Session mounts (scope task/session) + TTL                                              | S3                                      | средняя   |
| E6   | S6 Versioning (contentHash, superseded_by)                                                | S1                                      | средняя   |
| E7   | S8 Quality/Security (скан инъекций, cost-анализ)                                          | S1, S4                                  | высокая   |
| E8   | S9 Publishing (git/HTTP-export) + импорт skills.sh/ClawHub-совместимости                  | S1–S6                                   | средняя   |
| E9   | Интеграция с WikiBrain (навыки как генераторы) и дебатами (монтирование на сессию дебата) | S3, существующие WikiBrain/дебаты       | средняя   |

Порядок обоснован: реестр и аудит — фундамент (ничего не работает без них); затем discovery и права; загрузка — только после прав; security — последним, когда есть что сканировать; интеграции с существующими модулями — в конце, чтобы не блокировать ядро.

---

## 11. Прототип

**«Skill Registry MVP» — один файл-конфиг на существующем OpenCode (0 строк кода в core) + микросервис индекса:**

1. **Индекс:** сервер статикой отдает `index.json` (схема — OpenCode `IndexSkill`): `{"skills": [{"name": "release-notes", "version": "1", "files": ["SKILL.md", "references/policy.md"]}]}`; файлы в `<base>/<name>/<file>`.
2. **Конфиг агента:** `opencode.json: {"skills": ["https://skills.example.com/catalog"]}`.
3. **Проверка (3 минуты):** запустить `opencode` в проекте; спросить «подготовь release notes» — модель видит `<available_skills>` с `release-notes`, вызывает `skill {id}`, получает `<skill_content>` + до 10 путей; убедиться, что `references/policy.md` не инлайнен, а прочитан отдельно по требованию.
4. **F-эксперимент на прототипе:** прогнать §8.1 F1–F4 на 20 задачах (10 с одним навыком, 10 с выбором из 30), замеряя §8.2; конфигурации переключаются одним флагом в конфиге (листинг-в-промпт ↔ инструмент-модель) — сравнение честное, один и тот же стек.
5. **Критерий успеха:** F2/F3 не хуже F1 по качеству при экономии контекста ≥50% на задачу с 30+ навыками в библиотеке; F4 не допускает ни одного пропуска в красной команде безопасности.

Воспроизводимость: всё построено на документированных механизмах (HTTP-каталоги OpenCode — discovery.ts; инструмент skill — tool/plugin/skill.ts; permission — permission.assert); ни одной нестандартной модификации.

---

## 12. Источники

**Первоисточники (документация и исходный код):**

1. OpenCode — клон `anomalyco/opencode@main` (2026-12-11); изучены: `packages/core/src/skill.ts`, `packages/core/src/skill/discovery.ts`, `packages/core/src/skill/instructions.ts`, `packages/core/src/tool/plugin/skill.ts`, `packages/desktop/*`; документация https://opencode.ai/docs/skills
2. Claude Code Skills — https://code.claude.com/docs/en/skills (полная механика: локации, frontmatter, disclosure, гранты, `/doctor`)
3. Codex skills — https://community.openai.com/t/skills-for-codex-experimental-support-starting-today/1369367 (анонс Tibo 2025-12-14) + https://blog.fsck.com/2025/12/19/codex-skills (Jesse Vincent, механика по исходникам)
4. Agent Skills стандарт — https://agentskills.io (+ спецификация `/specification.md`)
5. Anthropic skills repo — https://github.com/anthropics/skills (структура: `.claude-plugin/`, `skills/`, `spec/`, `template/`)
6. Pi skills — https://docs.pi.dev/latest/skills (механика: системный промпт, `/skill:name`, Pi Packages)
7. Hermes Agent skills — https://hermes-agent.nousresearch.com/docs/developer-guide/creating-skills → https://hermesagent.com/docs/developer-guide/creating-skills (хаб, trust-уровни, gейты)
8. FreeHand — https://github.com/microsoft/FreeHand (README полностью; серия AgentOpt; «no sandbox»; бенчмарки)
9. skills.sh — https://skills.sh (`npx skills add <owner/repo>`, лидерборд)
10. ClawHub — https://clawhub.ai (маркетплейс; `npx clawhub@latest install`)
11. GLM-skills — https://github.com/zai-org/GLM-skills (README: установка ClawHub/git; `ZHIPU_API_KEY`; Apache-2.0)
12. ZCode skills — https://zcode.z.ai/en/docs/skill (ленивая загрузка, `$`-вызов, импорт 15 агентов, plugin marketplace)

**Неверифицированное — помечено в тексте:** версии ClawHub-навыков [unverified]; approvals для Codex-навыков [unverified]; автономная установка навыков на лету [unverified — у всех платформ; реализованный паттерн: предложение→принятие человеком]; `skill-creator` в OpenCode [unverified — задокументирован у Codex `.system/` и ZCode built-ins].

**Требование «не выдумывать z.ai»** выполнено: для z.ai использованы только zcode.z.ai-документация и zai-org/GLM-skills README; никаких API/фич без документального подтверждения не приписано.
