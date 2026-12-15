# 100x Engineer Skill: формальная верификация, мультиагентный контроль качества и интеграция с OpenCode и SuperAgents OS

**Технический исследовательский отчёт** · 2026-12-12 · русский · формат: md (+pdf)
**Объект:** github.com/DeadInternetStudios/100x-engineer-skill, клон HEAD `15bfc95` (2026-12-12), v0.1.8, MIT. Все ключевые факты проверены по исходному коду с точными ссылками `файл:строка`; реализованное отделено от заявленного. Ни один проект не модифицировался (чистое исследование, как требовало ТЗ).

**Маркировка:** `[ФАКТ]` — проверено по коду; `[ОГОВОРКА]` — честно признано самим проектом в docs/коде; `[ТЕОРИЯ]` — расчётное ожидание; `[ПРЕДЛОЖЕНИЕ]` — проектная рекомендация.

---

## 1. Executive Summary

**Главный вывод:** 100x Engineer Skill — это не «ещё один набор промптов», а редкий пример дисциплинированной инженерии вокруг ИИ-агентов: **~2 600 строк детерминированного кода верификации** (model checker + мутационное тестирование + хеш-детекция устаревания), не требующих ни одного LLM-вызова, плюс 13 SKILL.md-скиллов, которые учат агента _когда и как_ этим кодом пользоваться. При этом README-слоган «formally verified» завышает планку `[ОГОВОРКА]`: это pragmatic property-checking harness с настоящим explicit-state model checker внутри, но не TLA+/Spin-класс.

**Ответы на критические вопросы ТЗ:**

| Вопрос                                                                   | Ответ                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Может ли 100x стать переиспользуемой QC-подсистемой SuperAgents OS?      | **Да, частями.** Не CLI (Node-only, OS — браузер), а протоколы: property-checker (726 строк, zero deps), ledger+stale-детекция (lib/verify.mjs), trust-фенсы, run/sync-гейт. Судья-инфраструктура у OS уже своя (debate engine) — дублировать не надо.                                   |
| Работает ли движок верификации независимо от скиллов?                    | **Да, полностью.** `100x verify` никогда не вызывает модель; скиллы — только prose-инструкции «когда запускать». Человек может прогнать весь цикл verify/add/run/mutate/sync/finish без ИИ `[ФАКТ]`.                                                                                     |
| Могут ли независимые агенты делить один verification ledger?             | **Да, через git** — устаревание детектируется по хешу содержимого, поэтому два агента на разных checkout сходятся через git. Но: нет concurrency control (файл переписывается целиком), нет криптографической цепочки, «машина детектит устаревший код, но не лгущего коллегу» `[ФАКТ]`. |
| Можно ли представить verification evidence в Project Graph?              | **Да, без изменения схемы.** Отношения `evidence_for`/`evidence_against` уже есть в таксономии OS (project-types.ts:150-203); вердикт ложится в `payload` узла.                                                                                                                          |
| Может ли second-model review стать обобщённой «когнитивной линзой»?      | **Да.** Протокол judge (brief → findings.md с severity → triage с evidence) — это не Cursor-специфика; линзы (code → UI/UX → ship) обобщаются до набора линз, а в OS он маппится на debate judge-topology 1:1.                                                                           |
| Могут ли скиллы жить в shared library, не прикрепляясь к каждому агенту? | **Да — это и есть дизайн 100x.** Shared `~/.agents/skills` читают 23 приложения `[ФАКТ]`; OpenCode инъектит только описания, тела грузит по требованию.                                                                                                                                  |
| Какова минимальная полезная интеграция в OpenCode Desktop?               | Установка скиллов через штатный `100x install` + **валидация judge-команды `opencode run`** — 100x признаёт, что строка написана «по памяти доков» и никогда не тестировалась `[ОГОВОРКА]` (apps.md:128-134).                                                                            |

**Три самых переносимых механизма** (детально в §3): (1) property-checker — BFS-обход канонических JSON-состояний, conformance-guard'ы с отслеживанием off-model состояний (`!`), Tarjan SCC liveness под strong fairness; (2) run/sync-разделение в ledger — «зелёный прогон не доказывает, что модель всё ещё описывает код»: `sync` требует зелёного прогона + ran_hash == текущему хешу + заметку ≥12 символов (lib/verify.mjs:198-223); (3) мутационная валидация проверок — «проверка считается живой, только если она хотя бы раз падала» (red-файлы с digest).

**Зрелость:** 96 тест-файлов (~1 300 кейсов, тесты:код ≈ 2:1), 5 CI-workflows (включая fuzz + attested release), самоверификация репозитория собственным движком (verify/red ~110 файлов), но: v0.1.8-beta, npm не опубликован, Windows спроектирован, но не тестируется в CI `[ОГОВОРКА]`.

---

## 2. Архитектура репозитория (PART 1)

**Идентификация [ФАКТ]:** `github.com/DeadInternetStudios/100x-engineer-skill`, HEAD `15bfc95` (merge PR #85), package.json v0.1.8, MIT (LICENSE; © 2026 Dead Internet Studios), `"type": "module"`, `engines.node >= 22`, **ноль runtime-зависимостей** (devDeps: только eslint; Playwright и @cursor/sdk — pinned-загрузки по требованию, lib/pins.mjs: точные версии + SHA-512 integrity + `npm --ignore-scripts`). Происхождение: NOTICE.md честно фиксирует заимствования из **pstack** (cursor/plugins, pinned commit bf0c7cd, © Lauren Tan): decisions-лог, unattended-скелет, рабочие правила router'а — и перечисляет, что НЕ взято (swarm, arena, per-role subagent models).

**Структура (815 файлов, ~20 077 строк .mjs в lib+scripts+verify+bin):**

- `skills/100x*` — 13 скиллов (§6); `skills/100x/assets/` — переносимые в целевые проекты артефакты, включая **property-checker.mjs (726 строк)** и money/economy-симуляторы; `skills/100x/references/` — 29 справочных файлов (`100x ref <name>`).
- `bin/100x.mjs` (9 строк) → `lib/cli.mjs` → 31 команда в `lib/commands/` (init, log, clock, run, shots, verify×11, review-call/run/verify, solo, triage, night, watchdog, morning, registry, install, config, doctor, validate, eval…).
- `lib/` — ядро: verify.mjs (ledger), mutate.mjs (мутации), review.mjs (судья), seal.mjs (HMAC), trust.mjs (фенсы), decisions.mjs, config.mjs, install.mjs (485 строк), apps.mjs (76 приложений).
- `verify/` — **собственный ledger репозитория** (dogfooding): ledger.tsv, history.tsv, red/ ~110 файлов, mutation/, lifecycle.mjs (411 строк — второй model checker, верифицирует сам `100x install` по 13 свойствам).
- `evals/` (PROTOCOL.md, briefs.json 20 брифов), `fuzz/` (7 fuzz-таргетов, ClusterFuzzLite), `standalone/prove-it/` (zero-dependency скилл claim-дисциплины), `test/` (96 файлов).
- Мультихарнесс-манифесты: `.claude-plugin/marketplace.json`, `.codex-plugin/`, `.cursor-plugin/`, `.grok-plugin/`, `.plugin/` (agent-plugins.org schema 1.0.0) — все без hooks/commands/MCP: «skills + test templates only» (plugins/100x/README.md:49).

**Состояние:** проект-локально `.100x/` (project.md, decisions.tsv, STATE.md, run.json, clock.json, review/, verify/ — в .git/info/exclude по умолчанию), глобально `~/.100x/` (X100_HOME), скиллы `~/.agents/skills` (X100_SKILLS_DIR). Совместимость = (1) загрузка SKILL.md-папки + (2) возможность запускать shell-команды: «приложение, не умеющее запускать команды, не сможет запускать 100x» (docs/harnesses.md:16).

**Матрица переиспользуемости [ФАКТ]:**

| Компонент                            | Где                                     | Независимость                                                           | OpenCode                                      | SuperAgents OS                                                              |
| ------------------------------------ | --------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------- | --------------------------------------------------------------------------- |
| Скиллы (13 SKILL.md + 29 references) | skills/100x/SKILL.md:1-146              | Харнес-независимы, привязаны к CLI на PATH                              | Напрямую (apps.mjs:24 — opencode row 5 из 76) | Только как prompt-текст; контракт «запусти shell» требует сервис исполнения |
| Протокол судьи                       | lib/review.mjs:449-499                  | Файлы+Markdown, `via: harness\|command\|none`                           | Шаблон `opencode run` готов, но не тестирован | Маппится на debate judge-topology                                           |
| verify (ledger+stale)                | lib/verify.mjs (311)                    | Чистые fs+crypto                                                        | Как есть                                      | Тривиальный порт → IndexedDB/Web Crypto                                     |
| Мутации                              | lib/mutate.mjs (715)                    | Node (spawnSync, temp-копии); JS/TS авто, др. через --edits             | Как есть                                      | Переписать: браузер без fs/spawn; идея переносима                           |
| property-checker                     | skills/100x/assets/property-checker.mjs | Один файл, zero deps, нужны только console/process/JSON/structuredClone | Как есть                                      | Хороший порт-кандидат в TS                                                  |
| decisions-ledger                     | lib/decisions.mjs (77)                  | append-only TSV, 6 колонок                                              | Как есть                                      | Dexie-таблица + добавить хеш-цепочку (её нет!)                              |
| HMAC-seal                            | lib/seal.mjs (67)                       | node:crypto → Web Crypto                                                | Как есть                                      | Drop-in через Web Crypto                                                    |
| Trust-фенсы                          | lib/trust.mjs (22)                      | Чистая crypto-логика строк                                              | Как есть                                      | Прямой порт; в браузерной OS, читающей веб, ценнее                          |
| Bake-off-протокол                    | lib/eval/tally.mjs (389, pure)          | Правила подсчёта чистые; раннеры — Cursor SDK/ollama                    | Переиспользуем для A/B любых скиллов          | Логика sign-test+controls+withhold переносима                               |

**Что НЕ переиспользуется независимо:** 31 CLI-команда целиком (Node 22 + git + опц. Playwright), night/watchdog (требуют процессов), morning-server (HTTP), helper (Cursor SDK).

---

## 3. Технический анализ формальной верификации (PART 2)

### 3.1 Что это на самом деле

Движок — это **четыре независимых механизма** [ФАКТ]:

1. **Explicit-state model checker** — `skills/100x/assets/property-checker.mjs` (726 строк; движок = строки 148–726, ~580): BFS-обход пространства состояний с дедупликацией по каноническому JSON (`canon()` — рекурсивно отсортированные ключи, :187-195), инварианты на каждом состоянии (:327-332), guard-conformance для pre-условий (:344-347, 382-416), постусловия-clauses (:376), проверка чистоты apply (:369-373), deadlock-детекция (:419), **Tarjan SCC + liveness под strong fairness** (:571-672: замкнутые SCC, где все состояния избегают `to` → seed; обратный BFS помечает «doomed»-состояния; witness-трасса контрпримера, включая шаги, которые код делает вопреки модели — метка `!`).
2. **Мутационное тестирование** — `lib/mutate.mjs` (715 строк): собственный JS/TS-токенайзер (:114-155, корректно пропускает строки/комментарии/regex/шаблоны), 9 типов правок «дефектов, которые делает человек руками» (:244-321: сравнения, логика, арифметика, off-by-one, condition-форсинг, **operand** — выпадение операнда из `&&`-цепочки, **throw**-удаление, word-свопы), seeded Fisher-Yates/mulberry32 (≤300 мутантов, детерминированно), sandbox через `git ls-files`-копии с symlink node_modules, таймаут = 3× чистый прогон + 5с ∈ [10, 600]с, kill-критерий = exit≠0 ∨ timeout ∨ `FAIL `-строка ∨ **BOUNDED-вывод для строки, заявившей exhaustive** (lib/verify.mjs:181-187).
3. **TSV-ledger с hash-устареванием** — `lib/verify.mjs` (311 строк): формула `covers_hash = first16hex(sha256(Σ sorted files: relpath + "\0" + bytes + "\0"))` (:68-75); повторный хеш ≠ сохранённый → строка stale (:121-131). Ключевая идея — **run/sync-разделение**: `run` пишет `ran_hash` (хеш на момент прогона), но НЕ двигает `covers_hash`; `sync` двигает только если (a) последний прогон holds, (b) заметка ≥12 символов, (c) `ran_hash == текущему хешу` (:212-223) — «зелёный прогон не доказывает, что модель всё ещё _описывает_ новый код, только что старое описание ещё выполняется» (комментарий :196-197). Это machine-checked review gate.
4. **AI-инструкция** — prose ~700 строк (references/properties.md 87, must-not-break.md 65, kinds.md 98, SKILL.md, docs/verification.md 194): учит агента писать модель и вести ledger.

**Статус `holds`** требует зелёного + актуального + **хотя бы одного красного прогона** (red-файл — сохранённый падающий прогон на подсаженном дефекте, «анти-тест-который-не-может-упасть») [ФАКТ].

### 3.2 Что проверяется математически, а что остаётся суждением ИИ

| Категория                      | Механизм                                                                                                     | Где                                  | Машина или ИИ?                               |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------ | ------------------------------------ | -------------------------------------------- |
| Модель состояний               | JS-объект-литерал, JSON-канонические состояния                                                               | property-checker.mjs:79-146, 218-231 | Машина валидирует форму; **ИИ пишет модель** |
| Pre/guard                      | conformance к реальному коду: pre=true → код обязан принять; pre=false → обязан отказаться в стиле `refuses` | :344-347, 382-416                    | Машина                                       |
| Post                           | clause-список на каждый изменённый байт                                                                      | :203-211, 376                        | Машина                                       |
| Инварианты                     | на каждом посещённом состоянии                                                                               | :327-332                             | Машина                                       |
| Liveness                       | «из любого from-состояния достигается to» под strong fairness; Tarjan SCC + обратный BFS                     | :571-672                             | Машина (только при exhaustive)               |
| Deadlock                       | нет действий ∧ не terminal                                                                                   | :419                                 | Машина                                       |
| Exhaustive/bounded/sampled     | MAX_STATES=200000, MAX_DEPTH, MAX_OFF_MODEL=2000; BOUNDED называется причину                                 | :48-49, 156-173, 264-266, 713-714    | Машина                                       |
| Sampled (pinned)               | пул из 8 значений + скрейпинг литералов из spec-функций                                                      | :468-567                             | Машина                                       |
| Мутационная валидация проверок | 9 дефектов, kill-критерии, red-файл с digest                                                                 | lib/mutate.mjs:244-321, 518-614      | Машина                                       |
| Покрытие (rule)                | NO RULE / gaps / covering по git-diff                                                                        | lib/verify.mjs:250-279               | Машина                                       |
| Stale-детекция                 | повторный sha256 vs covers_hash                                                                              | lib/verify.mjs:68-75, 126            | Машина                                       |
| **Авторство спецификации**     | ИИ пишет pre/post/invariants/params по prose-инструкции                                                      | properties.md:17-63                  | **ИИ — единственная точка отказа**           |
| Заметки sync/amend/waive       | свободный текст ≥12 символов, машина проверяет только длину                                                  | verify.mjs:161-165, 213-214, 226-227 | **ИИ**                                       |
| Triage выживших мутантов       | эквивалентный мутант vs дыра                                                                                 | mutate.mjs:639                       | **ИИ**                                       |
| Red-файл, набранный руками     | принимается как red-proof с равным статусом                                                                  | verify.mjs:113-115                   | **ИИ/человек**                               |

**Вердикт по «формальности»:** это подлинный explicit-state model checker семейства TLC, но на три уровня ниже академических инструментов: свойства фиксированных форм (нет temporal-логики, вложенных модальностей, refinement-доказательств, symmetry/partial-order reduction), пространство — конечные JSON-состояния ~10⁵, связь с кодом — **conformance-тестирование исполнением**, а не семантическое отношение код↔спека. Сам проект говорит точнее всего: «You cannot formally verify an arbitrary program as a whole» (verification.md:7), «a pass is a proof for this model and these bounds», «when events can happen in a bad order across several actors, a model checker such as TLA+ fits better» (:194). Ledger при этом language-agnostic: строка может быть командой TLA+/Alloy/Dafny/pytest — properties.md:35-36 прямо называют эти альтернативы.

**Сильнейшие 3 механизма для извлечения:** (1) property-checker (single-file, MIT, zero deps); (2) run/sync-гейт с hash-stale — обобщается на любой чекер, потому что ledger хранит только команду; (3) мутационная валидация + BOUNDED-vs-exhaustive кросс-чек (редкий пример машины, проверяющей самоотчёт). **Слабейшие 3 звена:** авторство спеки («A model that states the wrong promise passes it» — verification.md:142), свободные тексты-обоснования и рукописные red-файлы (ничто не отличает усердие от фабрикации — код признаёт: verify.mjs:77-78 «it is not a signature»), триаж без механического оракула.

**Независимость от скиллов — подтверждена:** весь цикл `100x verify add/run/mutate/sync/status/finish` — чистый CLI; LLM нужен только как _автор_ спек и _читатель_ выживших мутантов. `standalone/prove-it` (114 строк, zero code) — обратное: чистая claim-дисциплина без машинерии.

---

## 4. Отчёт о совместимости с OpenCode (PART 3)

**Позиция 100x:** opencode — **first-class харнес, строка 5 из 76** в lib/apps.mjs:24: папка скиллов `~/.config/opencode/skills`, читает shared `~/.agents/skills`, call form `@100x` из официальных доков opencode.ai/docs/skills/ [ФАКТ]. Дополнительно: apps.md:58 документирует формат id моделей `provider/model` (пример `opencode-go/kimi-k3.1-pro`), скилл 100x-setup использует `opencode models` как источник списка моделей и предлагает план «OpenCode Go», docs/harnesses.md:117 включает opencode в официальный список.

**Установка на Windows [ФАКТ + ОГОВОРКА]:** `scripts/install.sh` (21 строка) = проверка Node≥22 + `exec node bin/100x.mjs install` — на Windows эквивалент `node bin\100x.mjs install`. Код Windows-совместим реализационно: proc.mjs (cmd.exe `/d /s /c`, windowsVerbatimArguments, поиск sh.exe Git-for-Windows, X100_SH), junctions при отказе симлинков (lib/links.mjs:24), PATHEXT-проверки в doctor (lib/doctor.mjs:99-110). Но: «Windows, bunx и yarn dlx не запускались» (docs/install.md:99) — спроектировано, не CI-протестировано. Установка pinned-релиза: tarball + печатный SHA-256 + `gh attestation verify` (build provenance); **на npm не опубликован** (docs/install.md:55) [ФАКТ].

**Требуемая структура:** каждая скилл-папка = `SKILL.md` (frontmatter name/description/license/compatibility/metadata.version) + опц. resources; frontmatter намеренно минимален — `allowed-tools`, `model`, `hooks` отвергнуты как непереносимые (docs/harnesses.md:26-40). OpenCode (v2.5.1, Anthropic-совместимый формат SKILL.md) грузит `.opencode/skills`, `~/.config/opencode/skills`, `~/.agents/skills` — **все 13 скиллов грузятся без адаптеров**; ни один не требует OpenCode-специфичных ключей.

**Как экспонируются CLI-команды:** никакой регистрации — агент вызывает `100x <command>` через свой shell-инструмент и _читает stdout_. Судья-делегация — три пути `via` (lib/review.mjs:449-499): `command` (шаблон review.command, detached, env-контракт X100_MODEL/PROVIDER/TASK/BRIEF/FINDINGS/ROOT/EXIT_FILE), `harness` (delegateTask-JSON для сабагент-инструмента хоста), `none` (агент выбирает сильнейшую иную модель сам). Self-review детектится (sameModel, lib/models.mjs:4-14).

**Конфигурация судьи в OpenCode:** `100x config role review --model <provider/model>`; шаблон judge-команды для opencode: `opencode run ${X100_MODEL:+-m "$X100_MODEL"} "$X100_TASK"` (apps.md:128-134) — **написан «по памяти доков», авторы честно просят проверить `opencode run --help` перед использованием, полный review через эту команду никто не прогонял** [ОГОВОРКА]. Это главный предмет валидации в эксперименте ниже.

**Ограничения Desktop:** десктоп бандлит собственный CLI (версия может отличаться от upstream checkout — снимайте `opencode --version` с установленного); judge через `via: command` требует запуска `opencode run` из-под внешнего процесса — в Desktop-сессии это отдельный процесс, не агент сессии (приемлемо: 100x сам стартует судью detached и поллит findings-файл).

### Воспроизводимый неразрушающий эксперимент (сценарий A, ~1 день)

1. **Изоляция:** `git worktree add ../oc-100x-test main` — эксперимент не касается основного checkout; все артефакты 100x живут в `.100x/` внутри worktree (плюс `--uninstall` ограничен записями MANIFEST).
2. **Установка:** `git clone https://github.com/DeadInternetStudios/100x-engineer-skill && cd 100x-engineer-skill && git checkout 15bfc95 && node bin/100x.mjs install --also opencode` → симлинки в `~/.agents/skills` + `~/.config/opencode/skills`, лаунчер `~/.local/bin/100x`. Проверка: `100x doctor`.
3. **Кофигурация:** `100x config role builder --model <id>` и `100x config role review --model <иной-вендор-провайдер/model>` — судья обязан отличаться от билдера (sameModel-детект).
4. **Валидация судьи (критический шаг):** в worktree-проекте `100x init` → `100x config set review.command 'opencode run ${X100_MODEL:+-m "$X100_MODEL"} "$X100_TASK"' --global` → `100x review-call` на маленькой задаче → убедиться, что `.100x/review/findings.md` появился с заголовками `## F<n> [blocker|major|minor|nit]`. Если `opencode run` не подходит — переключить на `via: harness` (сабагент-инструмент) и сравнить.
5. **Прогон A/B:** одна и та же короткая задача дважды — с `100x`-роутером и без него (новая сессия, тот же промпт). Замерить токены/время/итог (§10).
6. **Верификация без агента:** скопировать `skills/100x/assets/property-checker.mjs` в проект, написать модель на маленькую чистую функцию, `100x verify add|run` — убедиться, что детерминированная часть работает в вашей среде Node 22.
7. **Откат:** `100x install --uninstall` + удалить worktree. Ничего в OpenCode/проекте не изменено.

**Требуются ли адаптеры/правки:** нет — ни в OpenCode, ни в 100x. Единственная зона риска — judge-команда (шаг 4) и то, что `100x install` не имеет роута в `.opencode/skills` проектного уровня (ставит в `~/.agents/skills`; `--project-apps` умеет `.claude/skills`-стиль — при желании скопировать в `.opencode/skills` руками).

---

## 5. Анализ интеграции SuperAgents OS (PART 4)

Архитектура OS подтверждена по коду (React+Vite+TS, Kernel→Services→Panels, Zustand-сторы, Dexie v45, EventBus ~280 событий, DI-фазы, assistant-service с бюджетом 12 000 символов, Wiki-Brain, debate engine, Project/Topic Graph). Ключевые для QC поверхности [ФАКТ]:

- **Debate engine** — настоящий кандидат на «независимого судью»: judge/red-blue topologies (debate-types.ts:13), роли judge/devilAdvocate/… (:60-70), валидируемый zod-вердикт DebateVerdict{conclusionType, stanceResult, keyArguments, confidence 0..1} (:248-260), per-role модели через DEBATE_MODEL_PRIORITY-каскад (debate-llm-caller.ts:215-407), краш-рекавери, verdict-события. **Дублирует judge-часть 100x — строить вторую не нужно** `[ПРЕДЛОЖЕНИЕ: reuse]`.
- **AGEMS task state machine** — статусы включают IN_REVIEW/IN_TESTING/**VERIFIED**/AWAITING_APPROVAL с guard-таблицей и task:status:changed-событием (task-state-machine.ts:3-25, agems-task-service.ts:66-96) — готовый quality-gate.
- **Три существующих gate:** VerifyGateService.runGatedChange (изменение→проверка→откат, verify-gate-service.ts:36-100), ArtifactVerifierService (детерминированные чеки → LLM-судья, verdict pass/revise/reject + revert по деградации критических осей; **результаты не персистятся** — negative finding), debate-side pre-publish critic.
- **4 ledger-поверхности:** auditLogs (append-only, без цепочки), EventLog (SHA-256 checksum + prevSequence — единственный hash-chained, но prune 1000 строк и _решения исключены из записи_ event-recorder.ts:227-230), graphDecisions, traces (PII-redacted, caps 200; CognitiveStep уже имеет type `'verification'` — schema-types.ts:296!).
- **ProjectGraphProjection-паттерн** — готовый рецепт для VerificationProjection; отношения `evidence_for`/`evidence_against`/`supports`/`contradicts` уже в таксономии (project-types.ts:150-203).
- **code-runner-sidecar** — node-only allowlist (server/code-runner-sidecar.mjs:35), cwd-конфайнмент в `.code-runner/` (:75-80), bounded 20s/60s — место, где Node-часть 100x может легально исполняться; SandboxService — Web Worker + 5s для JS в браузере.
- **CapabilityTrustService** — лестница declared→discovered→verified с evidence-строками (capability-trust-service.ts:22-190) — **уже есть evidence-ledger для способностей**; успешный AssistantAction авто-промоутит capability в verified (assistant-action-registry.ts:122-137).
- **Assistant context:** блок `[TRUST LEDGER]` (assistant-service.ts:293-300) — образец для `[VERIFICATION STATUS]`-блока; action-группы research/navigation/work/coordination.

### Оценка предложенных компонентов ТЗ (A–G)

| Компонент ТЗ                      | Вердикт                            | Обоснование                                                                                                                                                                                |
| --------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A. Verification Service           | **Строить (порт)**                 | В OS нет детерминированного верификатора свойств. Порт property-checker.mjs (только console/process/JSON/structuredClone) + lib/verify.mjs-логика на Dexie/Web Crypto. ~600–900 строк.     |
| B. Agent Review Service           | **НЕ строить**                     | Debate engine + judge topology + per-role модели уже покрывают second-model review; недостаёт только моста задача→дебат (project-debate-integration.ts частично существует). Дублирование. |
| C. Evidence Ledger                | **Строить минимально**             | EventLog уже hash-chained, но prune-1000 и решения исключены. Добавить dedicated Dexie-таблицу verdicts (append-only, covers_hash-поля из модели 100x) — не заменяя EventLog.              |
| D. Formal Specification Generator | **Строить (инструкция+валидация)** | Это AI-роли: скилл-инструкция (порт properties.md) + машинная валидация формы модели (строки 218-231) + meta-чеки values/pinned. Без человека/ИИ-автора не работает — и не может.          |
| E. Verification Dashboard         | **Строить дёшево**                 | VerificationProjection (~120-180 строк по образцу project-graph-projection.ts) + узлы в Graph Studio (источник уже имеет 3, добавление 4-го показано в прошлых исследованиях).             |
| F. Cross-Agent Quality Gate       | **Строить из готового**            | AGEMS VERIFIED-переход + capability-trust verify() + правило: вердикт без covers_hash не переводит задачу в VERIFIED. ~60-100 строк моста.                                                 |
| G. Project Graph integration      | **Строить из готового**            | evidence_for/evidence_against уже в таксономии; вердикты = payload узлов с confidence. Дублирования нет.                                                                                   |

**Что 100x добавляет нового к OS** (после вычета дубликатов): (1) детерминированную верификацию вне LLM (в OS сегодня только lambda-verify в runGatedChange и in-browser sandbox-JS); (2) hash-chained immutable verdict-записи, привязанные к байтам кода; (3) дисциплину red-proof («проверка жива, только если падала»); (4) run/sync-гейт. **Чего НЕ надо переносить:** judge-LLM (есть debate), gated-change (есть VerifyGate), generic decisions-log (есть auditLogs+graphDecisions), 31 CLI-команду.

## 6. Архитектура библиотеки скиллов (PART 6)

**13 скиллов [ФАКТ]:** роутер **100x** (позвоночник: 9-стадийный пайплайн Stage 0–8, режимы-таблица) + режимы исполнения **mockup** (код за ~15 минут, UNREVIEWED by design), **overnight** (несколько брифов параллельно, watchdog, дети само-заворачиваются на 80% времени), **judge** (раунды ревью), **grind** (judge-циклы до «Ready to ship: yes», кап 15), **solo** (без сабмоделей, self-challenges), **wrapup** (дедлайн-режим, верификация на чистом checkout через `git worktree --detach`); режимы взаимодействия **continue** (resume из STATE.md), **status**, **report** (morning-gallery), **adhd** (малые ходы), **setup** (один вопрос → роли моделей), **bakeoff** (метаскилл A/B-теста самого 100x), плюс **prove-it** (standalone claim-дисциплина). 29 references-файлов вызываются по `100x ref <name>` — **скилл-тело мало, знания лежат в файлах, грузятся по требованию**: ровно та модель «библиотека отдельно от агентов», о которой спрашивает ТЗ.

**Ответ на ключевой вопрос ТЗ:** да, shared library скиллов может оставаться отдельной от агентов — 100x так и устроен [ФАКТ]:

- **Дискавери:** installer ставит симлинки в `~/.agents/skills` (shared, читают 23 приложения, включая opencode) и/или `--also <app>`/`--project`/`--project-apps` в собственные папки приложений; uninstall ограничен MANIFEST+hash — берёт назад только то, что ставил, оставляет отредактированные симлинки.
- **Загрузка по требованию:** OpenCode инъектит в системный промпт только `name`+`description` из frontmatter, тело SKILL.md грузится инструментом `skill` при вызове; у 100x second level — `100x ref`, читающий 29 справочников только когда стадия пайплайна их требует.
- **Активация:** триггер = текстовые фразы в user-сообщении («grind it», «while I sleep») или `/команда`; агент-специфичной активации нет — любой агент видит все 13.
- **Версионирование:** `metadata.version` в frontmatter (0.1.8) проштампован скриптом scripts/stamp-skills.mjs из package.json; `100x validate` падает на дрейфе — скиллы не могут разъехаться с CLI.
- **Зависимости скиллов:** только текстовые («follow the 100x-judge skill» в grind; router ссылается на mode-скиллы); нет формального графа зависимостей.
- **CLI vs SKILL.md:** чёткое разделение — SKILL.md = «когда/зачем» (ИИ-инструкция), CLI = «как точно» (детерминированный код); ни одна стадия не оставлена на интерпретацию, если её можно выполнить командой.
- **Изоляция безопасности:** скиллы не содержат исполняемого кода (skill-lint запрещает curl|sh-паттерны, zero-width/bidi-символы); shell-команды (`review.command`) — только в глобальном конфиге, «shell-команда в проектном файле выполнилась бы у любого, кто откроет проект» (lib/config.mjs:184-190); pinned deps с SHA-512 и `--ignore-scripts`.

**Сравнение с нативной системой скиллов OpenCode v2.5.1:** форматы совпадают (Anthropic-совместимый SKILL.md), каталоги пересекаются (`~/.config/opencode/skills` + `~/.agents/skills`), различия: (1) у 100x есть CLI-аккомпанемент, у OpenCode-скиллов нет конвенции «сопровождающего инструмента»; (2) у 100x версии проштампованы и lint'ятся, у OpenCode — нет механизма сверка версия-скилла↔инструмент; (3) у 100x единый shared-каталог на 23 приложения — фактически стандарт `~/.agents/skills`; (4) OpenCode умеет `metadata.autoinvoke`, у 100x frontmatter минимален намеренно. Вывод: **конвенция 100x переносима в OS без изменений** — OS имеет три несведённые скилл-модели (hardcoded-каталог 5 скиллов в skill-spec.ts:150-235, Dexie-таблица skills, markdown-папки `.opencode/skills`/`.superagents/skills`); паттерн 100x (frontmatter+stamp+validate) — кандидат на унификацию `[ПРЕДЛОЖЕНИЕ]`.

## 7. Мультиагентный workflow (PART 5)

**Реализовано ли сегодня 8 ролей ТЗ?** Частично [ФАКТ]:

```mermaid
flowchart TB
    subgraph S["100x сегодня (один агент + делегации)"]
        P["Planner / Architect = роутер 100x<br/>Stage 0-1: brief → risky-slice, model-факты в run.json"]
        B["Builder = тот же агент<br/>Stage 2-4: build/depth/polish ×3"]
        V["Verification = детерминированный CLI<br/>100x verify run/mutate + property-checker (без LLM)"]
        J["Independent Judge = второй процесс<br/>review-call: via command/harness/none<br/>findings.md → triage с evidence"]
        I["Integration = Stage 5 must-not-break<br/>(один прогон по всем склейкам)"]
        E["Evidence Manager = файлы<br/>decisions.tsv + verify/ledger.tsv + red/ + seal"]
        F["Final = 100x finish (гейты: полиш, судья,<br/>ledger holds, hero, asks закрыты)"]
        P --> B --> V
        B --> J
        J --> B
        V --> I --> F
        B --> E
        V --> E
        J --> E
    end
```

- **Planner/Architect** — не отдельные агенты: Stage 0–1 ведёт сам агент по инструкции роутера; архитектура = model-факты в run.json (title/pitch/moment/runCmd), не отдельная роль.
- **Builder** — основной агент; **небольшой блок** — да: явная дисциплина «risky-slice first», маленькие ходы.
- **Verification Agent** — им является **CLI, а не агент**: `100x verify`/`mutate` не вызывают LLM.
- **Independent Judge** — единственная настоящая «вторая роль»: отдельный процесс/сабагент, обязательно иная модель (sameModel-детект), отдельный brief, findings с severity, triage с evidence. В `via: harness` роль исполняет сабагент-инструмент хоста (в OpenCode — инструмент `subagent` с mode: subagent-агентом; глубина вложенности 1 — судья-агент не сможет плодить своих сабагентов, что и нужно).
- **Integration Agent** — не отдельный: Stage 5 «must-not-break» — единый прогон по склейкам одним агентом.
- **Evidence Manager** — не агент: файлы .100x/ + verify/ (decisions.tsv, ledger.tsv, history.tsv, red/) и HMAC-seal.
- **Final Agent** — не агент: `100x finish` — детерминированные гейты (см. §2/§3).

**Single- vs multi-agent:** 100x — single-builder + external-judge. Мультиагентность _осознанно минимальна_: NOTICE.md перечисляет НЕ взятое из pstack — «delegated implementation, swarm and arena panels, per-role subagent models». Режимы overnight (`--parallel N`) — несколько _процессов одного агента_ над разными брифами, не коллектив над одной задачей.

**Разные модели на роли через провайдеры OpenCode — да, работоспособно** [ФАКТ]: 100x конфигурируется ролями (`config role builder|review|fallback|quick|overnight --model <id>`), id в формате opencode `provider/model`, judge-путь `via: command` = `opencode run -m <model>`, `via: harness` = делегация в нативный сабагент. Требования: отличная от билдера модель судьи, доступность обеих в провайдерах сессии. В OS аналогичная структура уже есть: DEBATE_MODEL_PRIORITY-каскад per-role (debate-llm-caller.ts:215-407) — 8 ролей ТЗ маппятся на OS-роли debate/judge/evaluator + AGEMS-стадии research→design→development→**qa**→done (multi-agent-project-service.ts:25-50, qa-agent в DEFAULT_STAGE_AGENTS).

## 8. Модель данных верификации

Переносимая схема verdict-записи (объединяет ledger 100x с Dexie-контрактами OS) `[ПРЕДЛОЖЕНИЕ на основе ФАКТ-схем]`:

```ts
interface VerificationRecord {
  // 100x: verify/ledger.tsv → OS: Dexie append-only
  id: string; // '^[a-z0-9][a-z0-9-]*$' (verify.mjs:16,135)
  kind:
    | 'state'
    | 'transition'
    | 'precondition'
    | 'postcondition'
    | 'invariant'
    | 'liveness'
    | 'waived'; // verify.mjs:12
  property: string; // ≥12 симв. — сама проверяемая претензия
  covers: string[]; // пути файлов
  coversHash: string; // first16hex(sha256(Σ sorted: path+NUL+bytes+NUL)) (:68-75)
  ranHash: string; // хеш на момент прогона; sync требует ranHash==текущему (:219)
  command: string; // любая команда чекера (TLA+/pytest/node) — language-agnostic
  level: 'exhaustive' | 'bounded' | 'sampled'; // кросс-чек: BOUNDED-вывод для exhaustive = FAIL (:184)
  red: { path: string; digest: string; by: 'tool' | 'hand' }; // красный пруф + sha256-дайджест тела
  status: 'holds' | 'broken' | 'stale' | 'unchecked';
  checkedAt: string;
  commit: string;
  evidence: string[]; // для CapabilityTrustService.verify()
}
interface JudgeRecord {
  // 100x findings/triage → OS DebateVerdict/debateVerdicts
  findings: {
    id: string;
    severity: 'blocker' | 'major' | 'minor' | 'nit';
    claim: string;
    triage: 'accept' | 'reject' | 'defer';
    evidence: string;
  }[];
  judgeModel: string;
  selfReview: boolean; // sameModel-детект (models.mjs:4-14)
  verdict?: { conclusionType: string; confidence: number; reasoning: string };
}
```

Хранение в OS: append-only Dexie-таблица (EventLog-паттерн: checksum+prevSequence — event-recorder.ts:110-137), projection в Project Graph: узел `kind:'artifact'` + рёбра `evidence_for`/`evidence_against` на задачи/артефакты; trace-шаг `type:'verification'` (enum уже существует — schema-types.ts:296).

## 9. Сравнительная таблица технологий (PART 7)

| Система                                             | Класс                                   | Персистентность             | Судья                                     | Формальность                              | Отношение к 100x                                                                                                                         |
| --------------------------------------------------- | --------------------------------------- | --------------------------- | ----------------------------------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| **100x**                                            | скилл-дисциплина + детерминированный QC | TSV+git, HMAC-seal          | второй процесс, иная модель               | explicit-state MC + мутации + hash-ledger | —                                                                                                                                        |
| **OpenCode native** (v2.5.1)                        | агент-платформа: скиллы/сабагенты/MCP   | SQLite-сессии               | сабагент `subagent`                       | нет формальной верификации                | Хост для 100x; его ripgrep+AGENTS.md — уровень «понимания», не «доказательства»                                                          |
| **Claude Code subagents**                           | делегация контекстов                    | сессии Claude               | нет выделенного судьи                     | нет                                       | Источник конвенции SKILL.md; 100x добавляет именно gate'ы и evidence                                                                     |
| **Codex skills**                                    | SKILL.md-конвенция                      | —                           | нет                                       | нет                                       | Та же конвенция; 100x даёт кросс-харнес-версию с CLI-гейтами                                                                             |
| **SuperAgents OS debate engine**                    | мультиагентный LLM-арбитр               | debateVerdicts (Dexie), zod | judge/red-blue топологии, per-role модели | нет (LLM-вердикты)                        | **Комплементарен**: debate = судья-инфраструктура, 100x = детерминированная проверка + ledger; merge в §10B                              |
| **Agent-eval фреймворки** (бake-off, SWE-bench)     | бенчмарк-агенты                         | внешние                     | внешний скорер                            | нет                                       | 100x bakeoff (blind A/B, sign-test, controls, withhold-дисциплина) — готовый протокол для A/B скиллов                                    |
| **Property-based testing** (fast-check, Hypothesis) | random-проверки свойств                 | в тесте                     | нет                                       | sampled, не exhaustive                    | Пересекается с sampled-уровнем 100x; 100x добавляет exhaustive-режим и ledger                                                            |
| **Мутационные фреймворки** (Stryker)                | валидация тестов                        | отчёты                      | нет                                       | —                                         | lib/mutate.mjs — мини-Stryker (только JS/TS, 9 дефектов); Stryker мощнее, но не интегрирован в agent-workflow                            |
| **Model checking** (TLA+/TLC, Spin, Alloy)          | настоящая формальная верификация        | модели                      | нет                                       | exhaustive, temporal-логика               | Лидируют по выразительности; ledger 100x **уже способен записывать их прогоны** как строки (properties.md:35-36) — комплемент, не замена |

**Reuse / adapt / build:** **Reuse:** конвенция SKILL.md+~/.agents/skills, протокол judge-findings/triage, ledger-схема, bakeoff-протокол. **Adapt:** property-checker (порт в TS для OS), run/sync-гейт (события OS), мутационная дисциплина (JS-токенайзер → другие языки). **Build independently:** в OS — VerificationProjection, verdict-Dexie-таблица, мост задача→debate; в OpenCode — валидация `opencode run`-судьи.

## 10. План бенчмарков (PART 8)

**Статус честно: измеренных нами результатов нет — все числа ниже protocol, не результаты.** Единственные опубликованные данные 100x — self-bakeoff, и тот сам себя демотировал: прогон 2026-11-21 после обнаружения утечки меток (5 страниц с `unreviewed/mockup`) понижен с «ahead» (12–2, p=0.013) до «not shown» (7–2 из 9, p=0.18) [ФАКТ — эталон дисциплины]. README-слот под заголовок бенчмарка — пустой HTML-комментарий [ФАКТ].

**Дизайн (5 рук, по ТЗ):** R0 baseline OpenCode (AGENTS.md+инструменты); R1 OpenCode+100x-скиллы; R2 OpenCode+second-model review (судья без 100x-пайплайна); R3 OpenCode+только верификационный движок (verify/property-checker без скиллов); R4 100x полностью (скиллы+судья+верификация). **Задачи:** 12 реальных задач из 3 классов: (a) 6 «plant-bug» — в заранее сломанный код с известным дефектом; (b) 3 «greenfield-фича» с известными инвариантами; (c) 3 «refactor» с поведенческим сохранением. Модели фиксированы; порядок рандомизирован; judge ≠ builder. **Метрики:** баги найдены/пропущены (по эталонным дефектам), покрытие тестами (c8), verification coverage (доля изменённых строк с ledger-строкой — gaps() из verify.mjs:275-279), частота регрессий (после merge), токены (usage API), время, стоимость, **false confidence** = доля заявлений «готово/работает», не подтверждённых гейтами (finish-отказы как proxy), качество деливерабла (слепая оценка судьёй по рубрике). **Гипотезы [ТЕОРИЯ]:** R4>R3>R2>R0 по багам; R4 дороже по токенам/времени на задачу; false confidence в R4 минимальна. Отдельный тест дрейфа: правка 1/10/100 файлов → доля строк ledger, ставших stale (метрика run/sync-гейта). A/A-контроль — обязательный (bakeoff-дисциплина: 6 решающих пар, sign-test p<0.05, withhold при любых недостающих пруфах).

## 11. Роадмап (PART 9) — три сценария

**A. Установка и тест 100x в OpenCode Desktop, без SuperAgents OS** — сложность: **низкая**, 1–2 дня. Шаги: эксперимент §4 (worktree → install --also opencode → config roles → валидация judge-команды → A/B на 2-3 задачах → uninstall). Файлы: только `~/.agents/skills`, `~/.config/opencode/skills`, `~/.local/bin/100x`, `opencode.json` (при желании permissions для judge-процесса). Компоненты: Node 22, git. Риски: непроверенная `opencode run`-строка судьи (главный риск — переключить на via:harness); Windows — спроектирован, не CI-протестирован; версии judge-модели в провайдерах. Тестирование: doctor → 3 smoke-задачи. **Обратимость: полная** (uninstall ограничен MANIFEST). Зависимости: ни одной правки хостов.

**B. Извлечение переиспользуемых верификационных возможностей в SuperAgents OS** — сложность: **средняя**, 2–3 недели. Шаги: (1) порт property-checker.mjs → `src/kernel/services/verification/property-checker.ts` (замена process/console → DI-интерфейсы; ядро 580 строк); (2) верификационный ledger: Dexie-таблица verificationRecords (append-only, checksum+prevSequence по EventLog-паттерну) + computeCoversHash (Web Crypto sha256; файлы → из workspace-сервиса); (3) VerificationProjection (~120–180 строк по образцу project-graph-projection.ts:20-301): события `workspace:file:written`, `task:status:changed`, `task:work-product:added`, `debate:verdict:generated` → upsert узлов `evidence_for`; регистрация по образцу phase66-projects.ts:46-51; (4) мост качества: verdict JSON → `agemsTaskService.updateStatus(id,'VERIFIED','100x-verifier')` (illegal transition = бесплатный guard) + `capabilityTrustService.verify(...)`; (5) блок `[VERIFICATION STATUS]` в buildContext рядом с TRUST LEDGER (:293-300). Затрагиваемые файлы: новые services/verification/, один phase-файл, assistant-service.ts (+15 строк), GraphStudio/UniversalGraph (источник). Риски: квоты IndexedDB (10k-вершины с payload), race двух агентов над одним ledger (нужна optimistic-версия как в debate-persistence-manager.ts:155-170), перенос hash-формулы без ошибок (тест-паритет с TSV). Тестирование: юнит-паритет TS-порта против оригинала (95-мутантный эталон из strength-теста), e2e «правка кода → stale → re-run → VERIFIED». **Обратимость: высокая** (проекция выключаема, узлы удаляются по refType). Зависимости: Web Crypto, Dexie, EventBus; внешний CLI не нужен.

**C. Нативная мультиагентная верификационно-evidence-инфраструктура** — сложность: **высокая**, 2–3 месяца, по триггерам результатов A/B. Шаги: (1) роли = нативные сущности: VerificationAgent (порт движка как tool:exec-способность), Judge = debate judge-topology (НЕ новая подсистема), EvidenceManager = ledger-сервис с hash-цепочкой; (2) скилл-унификация OS: единый загрузчик SKILL.md (~/.agents/skills-паттерн 100x) вместо трёх разрозненных моделей скиллов; (3) качество как шлюз: ни одна задача не переходит в VERIFIED без covers_hash-актуального вердикта; judge ≠ builder (sameModel-детект); (4) cross-agent ledger: git-синхронизация TSV для CLI-агентов + Dexie для OS-агентов с общей схемой записи; (5) red-proof дисциплина: каждая проверка能力 должна иметь сохранённый красный прогон. Риски: сложность, двойные источники истины (TSV vs Dexie — решить конверсией на границе), производительность model checker в браузере (Web Worker + лимиты MAX_STATES), правила «verification events в EventLog» (сейчас cognitive/decision исключены — event-recorder.ts:227-230). Тестирование: сквозной прогон 8-ролей §7 на 12 задачах §10, нагрузка 100k записей ledger. **Обратимость: средняя** (сущности в DI, но данные накапливаются). Зависимости: A/B-результаты, debate engine, EventBus, Web Crypto.

## 12. Анализ безопасности

**Модель угроз 100x [ФАКТ, SECURITY.md:54-70]:** три атакующих — (1) пишущий текст (проект, PR, веб-страница, ответ модели) без права исполнения кода; (2) подменяющий пакет; (3) владелец/агент, ошибающийся. Вне модели: атакующий, уже исполняющий код владельца. **100x — не песочница**: judge/ledger-команды исполняются с правами владельца. Реализованные меры: quoted-text-фенсы с self-hash-маркерами (80 бит sha256 — цитата не может закрыть свой блок; lib/trust.mjs:11-22), глобальный-only конфиг для shell-команд (lib/config.mjs:184-190), аргументные массивы вместо shell-строк, канонические пути без записи через симлинки-листья, uninstall по MANIFEST+hash, watchdog-гейты (≤7 дней, один одновременно), credential- non-чтение, pins с SHA-512+--ignore-scripts, skill-lint (запрет zero-width/bidi, curl|sh), вход-фильтрация вывода чекера, HMAC-seal (осознанно: «останавливает выдуманные из удобства цифры; не останавливает того, кто читает код и подписывает файл намеренно» — seal.mjs:3-4).

**Для OpenCode-интеграции:** (1) судья — отдельный процесс с env-контрактом, имена моделей никогда не shell-quote'ся — проброс инъекций через имя модели закрыт; (2) findings судьи — это _текст из внешнего полупространства_: агент обязан триажить с evidence, фенсы не дают findings закрыть свой блок — но решения accept/reject остаются за ИИ (слабое звено); (3) риск: `review.command` глобален — при установке на shared-машине это привилегированная настройка; (4) бинарник 100x на PATH — точка supply-chain: ставить pinned-релиз с attestation-проверкой, не head.

**Для OS-порта:** (1) Web Crypto HMAC вместо node:crypto — эквивалентен; (2) verify-команды через code-runner-sidecar наследуют его конфайнмент (cwd `.code-runner/`, node-only, bounded 20s) — верификатор **не должен** получить более широкие права, чем sandbox; (3) capability-trust-лестница — готовый гейт для «verified»-способностей; (4) главное ограничение обоих миров: **машинная часть не детектит лгущего агента** — красные пруфы принимаются by hand, заметки свободны. Гарантии социальные, машина лишь делает ложь _дорогой и заметной_.

## 13. Ограничения и непроверенные заявления

1. **README «formally verified, production-ready code» — завышение**; docs сами себя понижают: «a pass is a proof for this model and these bounds» [ОГОВОРКА].
2. **Судья-команда для opencode и AGY не тестировалась авторами** («from memory of its docs», apps.md:128-134) — требует валидации до доверия.
3. **Windows/bunx/yarn dlx не запускались** (docs/install.md:99); npm-публикации нет (docs/install.md:55).
4. **decisions.tsv без цепочки хешей** — tamper-evidence только у tool-измеренных артефактов (seal), рукописные red-файлы неотличимы от настоящих (verify.mjs:113-115).
5. **Wrong-but-consistent spec проходит** (verification.md:142) — фундаментальная зависимость от авторства ИИ; values:/pinned: смягчают конкретные исторические формы, но выборочно и конечно.
6. **Дрейф счётчиков харнесов** (73 в заголовке docs/harnesses.md:5, 75 в README, 76 строк в apps.mjs); ~60 строк — из сторонней таблицы, не протестированы.
7. **Собственные бенчмарки 100x не показывают превосходства после коррекции** (7–2 из 9, p=0.18 «not shown») — нет оснований ожидать чуда; «предварительный» статус v0.1.8 и сжатая история коммитов не позволяют судить о зрелости процесса.
8. **Property-checker ограничен** конечными JSON-состояниями ~10⁵, фиксированные формы свойств, liveness только при exhaustive; мутации авто — только JS/TS.
9. **Zero-dependencies — для package.json**: Playwright и @cursor/sdk подгружаются pinned в рантайме (ограничение офлайн-истории).
10. **Concurrency: ledger переписывается целиком без блокировок** — параллельные агенты нуждаются в внешней сериализации (git).
11. Для OS: ArtifactVerifier-результаты не персистятся; 5-скилловый hardcoded каталог оторван от Dexie skills; verification-события сегодня исключены из hash-chained EventLog — при интеграции расширить фильтр осознанно.

## 14. Точные ссылки на источники

**Исследованные checkout'ы (клонированы 2026-12-12):**

- **100x:** `github.com/DeadInternetStudios/100x-engineer-skill` — HEAD `15bfc95` (PR #85 merge), v0.1.8, MIT, Node ≥22. Ключевые файлы: `package.json` (v0.1.8, bin, engines); `skills/100x/assets/property-checker.mjs:48-49,79-146,148-726` (модель/BFS/liveness: SCC :571-610, check :616-671, off-model `!` :382-416); `lib/verify.mjs:12-15,68-75,121-131,181-187,198-223` (ledger, hash, run/sync); `lib/mutate.mjs:114-155,244-321,518-614` (токенайзер, 9 дефектов, kill-критерии); `lib/review.mjs:449-499`, `lib/models.mjs:4-14` (судья, sameModel); `lib/trust.mjs:11-22` (фенсы); `lib/seal.mjs:3-4,11-66` (HMAC); `lib/decisions.mjs:3-37`; `lib/config.mjs:184-190` (глобальный-only shell); `lib/apps.mjs:24` (opencode row 5); `lib/install.mjs`, `lib/install-record.mjs` (MANIFEST); `lib/pins.mjs`; `lib/clock.mjs`; `lib/watchdog.mjs:13-16`; `lib/engine-drift.mjs:14-31`; `skills/100x/SKILL.md:1-146`; `skills/100x-judge/SKILL.md`; `skills/100x-grind/SKILL.md`; `skills/100x-setup/SKILL.md`; `skills/100x/references/properties.md:17-63`, `apps.md:13,58,128-134`, `decisions.md`, `unattended.md`, `principles.md`; `standalone/prove-it/SKILL.md`; `docs/verification.md:7,135-142,180-194`; `docs/harnesses.md:5,16,26-40,117`; `docs/install.md:32-45,55,99`; `docs/pipeline.md:24-45`; `docs/judge-agy.md:8-20`; `SECURITY.md:54-70`; `evals/PROTOCOL.md:87-93`; `NOTICE.md` (pstack origin); `test/property-checker-strength.test.mjs:1026-1039` (95/95), `test/verify.test.mjs`, `test/mutate.test.mjs`, `test/ledger-laws.test.mjs`; `verify/ledger.tsv`, `verify/red/` (~110 файлов), `verify/lifecycle.mjs`; `fuzz/` (7 таргетов), `.clusterfuzzlite/`; `.claude-plugin/marketplace.json`, `.plugin/plugin.json` (agent-plugins.org 1.0.0); `scripts/trust.mjs:8-38`, `scripts/stamp-skills.mjs:2-19`, `scripts/skill-lint.mjs`.
- **SuperAgents OS:** `github.com/egilyad/ai-os-new` v4.5.0 — `src/kernel/services/debate-runtime/debate-engine.ts:50-192`, `debate-state-machine.ts:10-71`, `debate-pipeline-builder.ts:492-598`, `debate-llm-caller.ts:215-407`, `debate-conclusion-engine.ts:590-607`; `src/kernel/contracts/debate-types.ts:13,60-70,169-180,248-260`; `src/kernel/services/dexie/schema-versions.ts:99-100,2804,2817-2820,2918-2920`; `src/kernel/types/agems-task.ts:7-17`; `src/kernel/services/task-state-machine.ts:3-25`; `agems-task-service.ts:66-96`; `verify-gate-service.ts:36-100`; `artifact-verifier/artifact-verifier-service.ts:72-224`; `capability-trust/capability-trust-service.ts:22-190`; `event-sourcing/event-recorder.ts:110-137,227-230`; `src/kernel/types/schema-types.ts:293-307,308-323,555-620`; `assistant/assistant-service.ts:160-324,293-300,333-367`; `assistant/assistant-action-registry.ts:20-145`; `skills/skill-spec.ts:43-70,150-235`; `skill-service.ts:77-212`; `agent-service.ts:28-37,585-594,662-701,916-919`; `sub-agent-service.ts:8,47-114`; `multi-agent-project-service.ts:25-50`; `src/kernel/types/multi-agent-types.ts:6,25,41-46`; `project-graph/project-graph-projection.ts:20-301`; `src/kernel/types/project-types.ts:150-203`; `project-graph-service.ts:38-79`; `src/kernel/types/trust-types.ts:60,91-115`; `trust/unified-provenance-bridge.ts:33-147`; `sandbox-service.ts:114-231`; `server/code-runner-sidecar.mjs:21-101`, `server/code-runner-policy.mjs:36-79`; `src/kernel/contracts/agent-permissions.ts:128-182`; `src/kernel/types/agems-approval.ts:1-49`; `graph/graph-service.ts:158-162,342`; `tool-pipeline/tool-approval-service.ts:33-131`; `workers/memory.worker.ts:14-180`; `trace-service.ts:45-150`; `src/kernel/services/project-workspace-service.ts:111`; `src/kernel/events/registry-groups/event-registry-group-8-deploy-bundle-phase-57-g4.ts:92-124`; `event-registry-group-1-session-binding.ts:835-838,1172-1201`; `src/kernel/service-registration/phase66-projects.ts:46-51`; `ExportImportPanel.tsx:23-30,50-260`; `TimeMachine`, `agems-audit-service.ts:7-18`, `agent-journal-service.ts:15,36`, `run-provenance-link-service.ts:7-78`; `src/kernel/types/agems-approval.ts`; `.opencode/command/{check,ci,pr}.md`.
- **OpenCode:** `github.com/sst/opencode` v2.5.1, commit `8847d617` (2026-12-11) — структура скиллов/агентов/сабагентов из предыдущего исследования этой же серии: `packages/core/src/skill/instructions.ts:18-34` (описания → промпт, тела по требованию), `config/plugin/skill-file.ts:11-16`, `tool/plugin/subagent.ts:17`, `schema/src/agent.ts:23-60`, `permission/policy.ts:75-134`, `mcp/client.ts`, `packages/desktop` (Electron, бандлит CLI).

**Разграничение:** все `файл:строка` — [ФАКТ] (код прочитан в этой сессии); понижение собственного бенчмарка 100x, «not a sandbox», «from memory of its docs», отсутствие npm — [ОГОВОРКА] (признания проекта); ожидания бенчмарков §10 — [ТЕОРИЯ]; компоненты A–G §5, схема §8, сценарии §11 — [ПРЕДЛОЖЕНИЕ]. Внешние бенчмарки SWE-bench/Memgraph и пр. — по веб-источникам без верификации кода. Ни одна строка кода 100x, OpenCode или SuperAgents OS не изменена.
