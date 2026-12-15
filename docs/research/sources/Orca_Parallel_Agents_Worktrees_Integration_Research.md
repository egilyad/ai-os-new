# Deep Technical Research: Orca — Parallel Coding Agents, Workspaces и Git Worktrees → интеграция в SuperAgents OS

**Дата:** 2026-12-10 · **Объект исследования:** Orca (`stablyai/orca`) · **Целевая система интеграции:** SuperAgents OS (`egilyad/ai-os-new`, v4.5.0) · **Язык:** русский
**Метод:** клон обоих репозиториев + два исследовательских агента (построчная верификация исходников) + **практические git-worktree-эксперименты в песочнице** (две лаборатории, скрипты `scripts/worktree_lab.sh`, `scripts/worktree_lab2.sh`) + официальная документация OpenCode CLI. Все факты Orca и SuperAgents OS помечены ссылками `файл:строка`; результаты экспериментов помечены **[LAB]**; неподтверждённое помечено **[UNVERIFIED]**; предложения помечены **[ПРЕДЛОЖЕНИЕ]**.

> **Уточнение по репозиторию (как и в предыдущем отчёте):** ссылка в ТЗ `donikgilyad-a11y/ai-os-new-main` ведёт на «Gridpost» (клиент соцсетей). Настоящий SuperAgents OS — `github.com/egilyad/ai-os-new` (v4.5.0). Исследование выполнено по нему; профиль окружения взят из его же `OPENCODE_PROFILE.md`.

---

## 1. Executive Summary

**Orca идентифицирована точно:** `github.com/stablyai/orca`, v1.4.214, MIT, «Next-gen IDE for parallel agentic development» — Agent Development Environment (ADE) на Electron 45 + React 19 + xterm.js/node-pty + Rust-нативке, с мобильным компаньоном (WebSocket RPC) и облачным реле (X25519). Это НЕ экранная читалка GNOME Orca, НЕ Orca DEX и НЕ Samba-форк. Анализ выполнен по исходникам (~44 458 файлов), а не по README.

**Главный вывод:** Orca решает задачу «много CLI-агентов параллельно» на **нативном десктопе**: каждому агенту — свой настоящий PTY-терминал в собственном `git worktree`, а координация — это poll-loop «Coordinator» + SQLite-база задач с DAG-зависимостями, где **worker-агенты сами отчитываются через CLI** (`orca orchestration send`). Ключевые инженерные жемчужины Orca: двухфазная блокировка создания worktree, трэш-переименование вместо rm, защита main/master от удаления, circuit breaker на 3 неудачных dispatch, «слишком старая база — не диспетчеризуем» (stale-base-refused).

**SuperAgents OS не хватает ровно трёх вещей** (проверено кодом): (1) **git вообще отсутствует** — ни isomorphic-git, ни simple-git, ни nodegit; «worktree» упоминается только в демо-данных; (2) **терминалов нет** — ни xterm, ни PTY, внешние CLI-агенты не запускаются (адаптеры `server/adapters.mjs` — это HTTP/spawn-обёртки, по умолчанию только `node`); (3) **нет привязки задача→ветка→папка** — AGEMS-таски имеют row-locks (`claim/release`, TTL 60с), но каждый агент работает в общем VFS.

**Рекомендация (MVP):** не переносить Electron/PTY-стек Orca (несовместим с браузерной SuperAgents OS и железом: AMD E-350, 2×1.6 ГГц, 11.6 ГБ RAM — OPENCODE_PROFILE.md), а взять **семантику**: `WorktreeManager` как новый Service на стороне **Node-сайдкара** (где git реально доступен), привязка `agemsTask.id → worktree/branch`, диспетчеризация через существующий `cli/tasks-mcp-server.mjs` (OpenCode уже умеет `task_next/task_claim/task_set_status`), и интеграция изменений через **человека-в-цикле** (как в Orca: авто-merge нет, только diff-review + annotate + handback). Полный стек: Phase 1–7 (§10), MVP = Phase 1–2.

**Честное предупреждение по железу:** 4 параллельных CLI-агента на E-350 — это 4 процесса Node/Electron + LLM-опрос; RAM ~11.6 ГБ позволит 2–3 лёгких сессии OpenCode одновременно (не CLI-хромых Claude/Codex). Вариант C (десятки агентов) на текущем железе нереализуем — нужен `orca serve`-подобный VPS или сайдкар на более сильной машине. Это ограничение зафиксировано в §13.

---

## 2. Идентификация и реальная архитектура Orca

### 2.1 Точная идентификация

| Атрибут     | Значение                                        | Доказательство                                              |
| ----------- | ----------------------------------------------- | ----------------------------------------------------------- |
| Репозиторий | `github.com/stablyai/orca`                      | клон от 2026-12-10                                          |
| Версия      | 1.4.214                                         | `package.json:2-4` (`"name":"orca"`, `"version":"1.4.214"`) |
| Слоган      | «Next-gen IDE for parallel agentic development» | `package.json:4` description                                |
| Лицензия    | MIT                                             | `LICENSE`, badge `README.md:8`                              |
| Сайт        | orca.dev; docs в repo `docs/site/content/docs/` | поиск 2026-12-10                                            |
| Бинарники   | `orca`, `orca-dev` → `./out/cli/index.js`       | `package.json:7-10`                                         |
| Node        | 24 (engine), pnpm 12.18.0                       | `package.json:424-427`                                      |

**Не путать с:** GNOME Orca (скринридер), Orca DEX (Solana), Orca Samba-форк, wakii-dev/wakii (форк с ADE-описанием Orca в README — это переименование того же проекта, не отдельная система).

### 2.2 Стек и монорепо

- **Electron 45.6.1 + electron-vite 6 + React 19 + Tailwind 4 + Zustand + Monaco** (`package.json:327,330,362,385,398`). Не Tauri.
- **xterm.js 6.1.0-beta** (+headless, WebGL, serialize, search) (`package.json:308-317`); **node-pty 1.1.0** (патченный, `pnpm-workspace.yaml:131`) с **Rust PTY-хостом** `native/orca-terminal-host` как primary (`src/main/pty/rust-pty-host/pty-backend.ts:285-302`).
- **@anthropic-ai/claude-agent-sdk 0.3.330** (`package.json:246`), ssh2, ws, tweetnacl, zod.
- `native/` — 22 подпроекта (Rust + C++/ObjC): PTY-хост, computer-use для macos/linux/windows, sidecar, journal-file-lock и др.
- Монорепо pnpm: `native/*`, `src/packages/*` (только `@orca/process-host`); `mobile/` и `cloud/` — отдельные workspace (`pnpm-workspace.yaml:1-9`).
- История разработки: судя по схеме миграций БД v2→v55 (`src/main/runtime/orchestration/db/schema/migrate-v*.ts`) — проект прошёл ~55 миграций оркестрации; CLI-команда `orca orchestration run` уже retired (`docs/.../cli/orchestration.mdx:18-22`) — т.е. оркестрация переведена с «run-скриптов» на сессионную модель Coordinator.

### 2.3 Концепция: Chat-or-Terminal duality

Orca запускает ~44 agent-CLI (`src/shared/agent-launch/catalog/tui-agent.ts:1-48`: claude, claude-agent-teams, codex, **opencode, opencode2**, gemini, grok, droid, kimi, qwen-code, zcode и др.) в трёх режимах:

1. **TUI в PTY** — «как есть», в настоящем терминале; статус читается из потока (OSC 7501 + hooks);
2. **Structured Chat** — через нативные транспорты: Claude через `claude-agent-sdk` stream-json (`src/main/claude/claude-stream-json-connection.ts:37,107-132`), Codex через `codex app-server` JSON-RPC (`src/main/codex/app-server/codex-app-server-relay.ts:231`), ~20 агентов через **ACP (Agent Client Protocol)** stdio JSON-RPC (`src/main/acp/transport/acp-json-rpc-peer.ts`);
3. **Managed CLI** — собственные копии агентных CLI для хостов без пользовательских (`MANAGED_AGENT_CLI_IDS` `src/main/managed-agent-cli/managed-agent-cli-registry.ts:29-45`; `OPENCODE_MINIMUM_VERSIONS` в `src/main/acp/launch/acp-minimum-versions.ts`).

**Статус агентов — 4 канала** (`src/main/agent-hooks/README.md`): (1) hooks — пер-агентные плагины, POST на loopback `AgentHookServer` (`src/main/agent-hooks/server/agent-hook-server.ts:16`, порт через `ORCA_AGENT_HOOK_PORT`); (2) OSC 7501 «Program Status Protocol» прямо из PTY-потока; (3) headless-xterm эмуляция в демоне (`src/main/daemon/emulation/headless-emulator.ts:3-5`); (4) discovery транскриптов агентов (`.jsonl`, Codex `.jsonl.zst` — `src/main/native-chat/session-file-resolver.ts`, `transcript-watch-engine.ts`).

**Ключевой архитектурный факт — терминальный демон:** все PTY принадлежат **отдельному daemon-процессу** (`src/main/daemon/daemon-entry.ts:6`), который переживает закрытие/крэш приложения; при запуске приложение «тёплое» переподключается (`session-handover-state.ts:20-49`, LZ4-чекпоинты эмулятора `suspended-emulator-checkpoint.ts:17-31`). Именно так агенты продолжают работать, пока приложение закрыто.

### 2.4 Координация: Coordinator + orchestration.db

- **SQLite `orchestration.db`** на `node:sqlite` (`DatabaseSync`) — без better-sqlite3/drizzle/prisma (`src/main/sqlite/sync-database.ts:3,38-42`; `src/main/runtime/orchestration/db/orchestration-db.ts:40-113`; прагмы WAL, busy_timeout 5000).
- **Таблицы** (`create-graph-tables-sql.ts:152-171`, `create-core-tables-sql.ts:5-252`): `runs`, `tasks` (`id, run_id, parent_id, spec, status ∈ {pending, ready, dispatched, completed, failed, blocked}, deps TEXT(JSON-DAG), result, …` + provenance), `messages`, `deliveries`, `worker_dispatches`, `decision_gates`, `coordinator_runs`, `dispatch_contexts` и др.
- **Coordinator — state machine** (`src/main/runtime/orchestration/coordinator/coordinator.ts:39`): `decomposing→dispatching→monitoring→merging→done`; poll-loop **2000 мс**, `MAX_CONCURRENT_DEFAULT = 4` (`:36-37`); tick = mailbox → escalations → gates → dispatch → convergence (`:164-170`).
- **Диспетчеризация** — это **ввод преамбулы в терминал воркера** (`sendAgentTurn`, `coordinator-task-dispatch.ts:147-152`); воркер узнаёт task-id/dispatch-id/coordinator-address из текста и **сам** репортит `orca orchestration send --type worker_done --outcome succeeded|failed` (док `cli/orchestration.mdx:70-81`; валидация `lifecycle-reconciliation.ts:173-254`). Это «контракт на доверии + проверка владения»: unknown task/dispatch/owner → reject.
- **Групповые адреса** `@all @idle @claude @codex @opencode @worktree:<id>` (`group-addressing.ts:56-60`); decision gates, escalations; **circuit breaker: 3 неудачных dispatch → circuit_broken** (`dispatch-circuit-breaker.ts:1`, `worker-dispatch-outcome.ts:98`).
- **Stale-base guard:** воркер не получает задачу, если его worktree отстал от базы больше порога (DISPATCH_STALE_THRESHOLD) → `stale-base-refused` (`coordinator-task-dispatch.ts:87-91`).
- **Decomposition НЕ реализована в коде** — `decompose()` кидает «Tasks must be pre-created until decomposition is implemented» (`coordinator.ts:152-162`); разложение делает сам координатор-агент через CLI `orchestration.taskCreate`. **Важно:** это значит, что «интеллект» декомпозиции в Orca — это LLM, а не код; инфраструктура — только транспорт/учёт/охрана.

### 2.5 Работа с Git в Orca (главное для нас)

- **Создание worktree — двухфазное и заблокированное:** сначала `git worktree add --detach --no-checkout <lock-args> <path> <base>`, затем `git worktree add --lock --reason initializing` (`worktree-preparation-add.ts:84,109-115`); при смерти создания — авто `unlock` (`died-worktree-add-lock.ts:22-33`). Ветка: `--no-track -b <branch>` от pinned base OID (`worktree-add.ts:251-267`), `push.autoSetupRemote=true` (`:121-150`), база фиксируется в `branch.<name>.base` через `git config --local` (`:94-119`).
- **Именование:** морские существа (`marine-creatures.ts:5-8`, 278 имён) — «Nautilus», «Seahorse»…; «retired names» не переиспользуются, чтобы не утечь разговоры предыдущего агента (`retired-name-registry.ts`, `retired-worktree-name-persistence.ts:20`).
- **Листинг:** `git worktree list --porcelain -z` + кэш по generation-counter (`worktree-list-reader.ts:207,219`, `worktree-scan-cache.ts:16,74`).
- **Удаление — трэш, не rm:** `git worktree remove [--force]` + доказательство сиротства (gitdir-identity, marker, home-guard `CLIENT_REMOVAL_HOME`) → `renameDirectoryToWorktreeTrash` (`local-orphaned-worktree-cleanup.ts:23-66`, `worktree-trash.ts`); очередь удаления **2 слота** (`worktree-delete-limit.ts:6-9`); восстановление потерянного gitlink (`worktree-removal.ts:170-179`, `worktree-preparation-gitlink.ts:11-31`).
- **Защита дефолтной ветви:** `isProtectedDefaultBranch` — fail-closed на `main`, `master`, `init.defaultBranch`, remote HEAD (`verified-merged-branch-guard.ts:31-44`); удаление ветки — только при точном совпадении имени + полного OID (`verifiedMergedBranchMatches`).
- **Seeding:** `.worktreeinclude` — gitignored-пути копируются в новый worktree (≤1000 entries, 256 KiB; `worktree-include-file.ts:6-10`); shared directories через APFS-clone/symlink (`worktree-shared-directories.ts`, конфиг `orca.yaml worktree.sharedDirectories`).
- **Метаданные worktree** — `WorktreeMeta` (`meta-types.ts:28-126`): `instanceId` (иммутабельный, отвергает stale-lineage при переиспользовании пути!), `projectId`, `hostId`, `displayName`, связка PR/issue (GitHub/Linear/GitLab/Bitbucket/Azure/Gitea), `isArchived`, `archivedCheckout`, `preserveBranchOnDelete`, `pushTarget`, `diffComments` (аннотации ревью!), `botOwner`, `cliProvenance`, `priorWorktreeIds`. Хранение: legacy `orca-data.json` → profile-state SQLite с document/version/revision-хэшированием (`user-data-path.ts:14`, `profile-state-documents.ts:16-50`).
- **Checkout параллелится:** `-c checkout.workers=4` (`checkout-workers-git-args.ts:9-12`).

### 2.6 Интеграция с OpenCode (важно для §6)

Orca рассматривает OpenCode как **агента первого класса**: id `opencode`/`opencode2` (`tui-agent.ts:8-9`); модуль `src/main/opencode/` (~20 файлов): PTY-подготовка с `OPENCODE_STARTUP_PROMPT_*` env (SHA256+nonce intent-keys, `opencode-pty-launch.ts:33-90`), **status-hooks, записываемые прямо в плагин-папку OpenCode** (`writeOpenCodePluginConfig` атомарно пишет canonical/overlay plugin JS, `status-hooks/opencode-plugin-config-writer.ts:22-40`), «shared private OpenCode server» для headless-режима (`opencode-private-server.ts:29-45`), корреляция транскриптов (`transcripts/`), чтение слоёв `opencode.json` + `.opencode/agent|agents|mode|modes` («OpenCode 2.x читает всех предков», `agent-project-model-override.ts:69-79`). Корневой `opencode.json` в репо Orca — это **dogfood-конфиг для самого OpenCode-агента, работающего над репо Orca** (permission-политика + кастомный LSP + MCP `orca-component-fixtures`).

### 2.7 Мобильность и облако (кратко)

Мобильный компаньон (Expo/React Native) подключается к десктопу по **WebSocket RPC на порт 6768** с QR-пейрингом (`runtime-rpc-pairing-types.ts:23`, `mobile/README.md:5-6,72-82`). Облачный relay: телефон и десктоп **не соединяются напрямую**, оба dial-out в relay-ячейку, director назначает хосты (`cloud/apps/relay/README.md:1-6`); X25519-ключи, 24-часовые сессии, push-шлюз (APNs/FCM). `orcad` — headless Node-сервер того же рантайма для `orca serve` (~60 МБ бандл, `docs/.../remote-servers.mdx:202`).

## 3. Git Worktrees — глубокий технический анализ (механика + [LAB]-эксперименты)

### 3.1 Как worktree устроен «под капотом»

Один репозиторий = одна объектная база (`.git/objects`, packfiles) + **многие рабочие каталоги**. `git worktree add ../wt-x -b agent/x` создаёт: (а) каталог `../wt-x` с полноценным checkout; (б) файл-указатель `../wt-x/.git` (gitlink) → `proj/.git/worktrees/wt-x/` (свой `HEAD`, `index`, `MERGE_HEAD` и пр.); (в) ветку `agent/x`. Состояние index/HEAD у каждого worktree **своё** — поэтому два агента могут одновременно делать `git add`/`commit` в одной объектной базе без блокировок. Общие — объекты и конфиг (потому Orca хранит `branch.<name>.base` в local config — это дёшево и атомарно). Проверено [LAB-1]: porcelain-листинг показывает отдельный `HEAD` и ветку на каждый worktree.

### 3.2 Проверенные экспериментом механики (скрипты `scripts/worktree_lab*.sh`)

**[LAB-1] Сценарий A — четыре агента (Wiki-Brain, Graph Engine, AssistantPanel, tests).** Четыре worktree от одного base-коммита, четыре ветки `agent/*`, правки **разных файлов** у трёх агентов и **одного и того же** `src/app.ts` у двух:

- Все 4 `worktree add` прошли мгновенно; параллельные коммиты — без единого конфликта (index изолирован).
- **Интеграция (E-1):** последовательный merge `agent/wiki-brain` и `agent/graph-engine` в main — clean; но `agent/assistant-panel`, правивший тот же файл, что и wiki-brain (обе правки — append в конец) — **реальный CONFLICT (content) в `src/app.ts`**. Вывод: изоляция работы ≠ изоляция интеграции; конфликт при merge неизбежен, когда две ветки трогают одни и те же строки. Merge-конфликт **останавливает** серию: пока `MERGE_HEAD` не закрыт, следующий `git merge` падает («Merging is not possible because you have unmerged files»).
- Разрешение: перезапись файла → `git add` → commit «resolve conflict» — обычный путь; после этого история main содержит все изменения («проверка: все 4 изменения вошли в main» — grep подтвердил).

**[LAB-1] Сценарий D — аварийная смерть агента.** В `wt-wiki-brain` остались незакоммиченные изменения, «агент умер»: `git status --porcelain` показывает `M src/app.ts`; **файлы физически в worktree сохранены, ветка жива**. Recovery: `git add -A && git commit -m "wip: recovered from crashed agent"` — изменения в истории, ничего не потеряно. Это подтверждает стратегию Orca: **worktree — единица сохранности**; пока каталог существует, работа агента не пропадает даже без коммита.

**[LAB-2] Stale-base.** Ветка `agent/z` от старого base, main ушёл на 2 коммита: `git merge main` внутри worktree агента дал **конфликт** (обе стороны перезаписали одну строку `f.txt`). Вывод: stale-base нужно ловить **до** диспетчеризации (как `stale-base-refused` в Orca) или сливать в обратную сторону с стратегией `rebase`/`ort` + ручным review.

**[LAB-2] Dirty-removal.** `git worktree remove ../wt-z` без `--force` — **fatal: contains modified or untracked files, use --force** (файл остался на месте — git защищает). С `--force` — каталог удалён, **dirty-изменения утрачены**. Именно поэтому Orca делает trash-переименование вместо прямого удаления и требует доказательства сиротства (`local-orphaned-worktree-cleanup.ts:23-66`).

**[LAB-2] MERGE_HEAD не блокирует новые worktree.** Вопреки моему первому прогону (там была ошибка аргументов в самом скрипте — зафиксировано честно), `git worktree add` **успешно создаёт** новый worktree, пока main находится в состоянии незавершённого merge. Значит: интеграционный конфликт в main не мешает диспетчеризации новых задач — это упрощает архитектуру (не нужен глобальный «integration lock»).

### 3.3 Сценарий «A/B/C/D» из ТЗ: полный жизненный цикл

Постановка: главный план (OrchestratorService в SuperAgents OS уже умеет иерархическое планирование) раскладывает эпик на 4 задачи → `Task Isolation` создаёт пары: `{taskId_A, branch agent/wiki-brain, ../wt-wiki-brain}` и т.д.:

- **D (тесты)** может стартовать от base, если его задача — анализ, а не правки; или зависит (`deps[]`) от A/B/C.
- Каждый агент коммитится в свою ветку; `Agent Activity Monitor` следит за: жив ли процесс, staleness (`rev-list --count HEAD..main`), числом коммитов, диффом.
- **Завершение → Integration:** (1) собрать `merge_ready` от всех; (2) прогнать тесты каждой ветки (sidecar); (3) merge в топологическом порядке зависимостей (сначала независимые, потом зависимые с rebase); (4) конфликты — не авто-фикс, а **очередь на ревью**: генерация diff-конфликтов + делегирование агенту-интегратору (или человеку) через существующий механизм approvals SuperAgents OS; (5) защита: `main`/`master` — protected (паттерн `verified-merged-branch-guard.ts:31-44`), force-push/push --force запрещены политикой (уже есть в `opencode.jsonc:21-23`: `git reset --hard*`, `git clean*`, `git push --force*` → deny).
- **Откат:** `git worktree remove` (трэш) + `git branch -D` только после verified-merge; `WorktreeMeta.preserveBranchOnDelete` — опция «оставить ветку».

### 3.4 Чего worktree НЕ даёт (важно не переоценивать)

- Не изолирует **файлы вне repo** (node_modules, глобальные конфиги) — Orca решает `.worktreeinclude`/shared dirs; нам для JS-проектов нужно решать `node_modules` (npm install на каждую ветку — дорого на E-350; см. §13).
- Не решает **семантические** конфликты (обе ветки меняют разные строки, но ломают друг друга) — только тестами.
- Не защищает от агента, который внутри своего worktree делает `git push --force` на общую remote — нужна permission-политика (уже есть в opencode.jsonc, расширить для sidecar).

---

## 4. Сравнение Orca ↔ SuperAgents OS (по исходникам обеих)

### 4.1 As-is SuperAgents OS (агентно-исполнительный слой, проверено)

- **AGEMS-таски:** 10 статусов, state-machine (`task-state-machine.ts:3-14`), `claim(id, workerId, ttlMs)` row-lock в `rw!`-транзакции Dexie (`task-repository.ts:78-97`, TTL 60с), sweeper каждые 60с (expired-locks → PENDING; FAILED → retry с backoff `60s*2^n` ≤3, `task-lock-sweeper-service.ts:31-79`), Kanban-UI (`TasksPanel`), история статусов, work products, triggers. **Это зрелая задача-система** — она и есть «Task Isolation»-фундамент.
- **Параллелизм:** OrchestrationService `maxConcurrency=3` (`orchestration-service.ts:116`), ExecutionQueue с 5 приоритет-тирами и cap 10 000 (`execution-queue.ts:11,59-63`), SubAgentService `MAX_CONCURRENT_SUB_AGENTS=16` (`sub-agent-service.ts:8,62-65`), группы `parallel/sequential/pipeline/consensus/debate` без внутри-группового cap (`agent-service.ts:1116-1185`).
- **Код-выполнение:** sandbox — meriyah AST-интерпретатор в Worker (CSP-safe, FORBIDDEN_IDENTIFIERS, `sandbox-interpreter.ts:15-61`), `t-code` исполняет **код самого инструмента**, не агента (`tool-executor.ts:255-265,647-652`); sidecar `code-runner-sidecar.mjs` — **только `node`**, cwd `.code-runner`, `MAX_CONCURRENT=2`, loopback :3102; browser-sidecar Playwright :3100.
- **Файлы:** FSAA `WorkspaceService` — **read-only** (`attachDirectory`, permission `'read'`; контракт `workspace.ts:35-41` = listTree/readFile/search/grep); единственная запись на реальный диск — wiki-vault export (`wiki-vault-sync.service.ts:225-234`); VFS `ProjectWorkspaceService` — Dexie-виртуалки с undo-историей на 100 версий.
- **OpenCode-контуры (уже есть!):** `OpenCodeAgent` (persona `agent-opencode`, инструменты `['t-read-file','t-list-files','t-code','t-web-search','t-mcp']`, `permissionMode:'workspace'`, `toolProfile:'coding'`), `tasks-sync.ts` (снапшот AGEMS → sync-server REST), `cli/tasks-mcp-server.mjs` — **stdio MCP с 8 инструментами** `task_list/get/create/next/claim/release/set_status/delete` (это и есть контракт внешнего исполнителя!), e2e-тест `opencode-task-cycle.spec.ts` (create→next→claim→set-status→release).
- **Отсутствует (проверено grep по deps/src/server/cli):** git-клиент, xterm/PTY/терминалы, `worktree`-код; WS/SSE-консьюмер в браузере **[UNVERIFIED]** (серверные каналы есть, браузерный потребитель не найден); `t-read-file`/`t-list-files` определены в каталоге, но ветка исполнения — `NOT_IMPLEMENTED` (`tool-executor.ts:677-685`) — их реализует делегирование runner-namespace (`workspace.read`).

### 4.2 Сравнительная таблица

| Функция                           | Orca (доказательство)                                                    | SuperAgents OS (доказательство)                                          | Возможность интеграции                                                    |
| --------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| Параллельные агенты               | ✅ любое число PTY; Coordinator `MAX_CONCURRENT=4` (`coordinator.ts:37`) | 🟡 LLM-агенты: 3/16; внешние CLI — нет                                   | **[ПРЕДЛОЖЕНИЕ]** сайдкар-менеджер процессов                              |
| Изолированное workspace на задачу | ✅ worktree per task, двухфазный lock (`worktree-preparation-add.ts:84`) | ❌ общий VFS; FSAA read-only                                             | **[ПРЕДЛОЖЕНИЕ]** WorktreeManager в сайдкаре (Phase 1)                    |
| Git-операции                      | ✅ add/remove/list/config, `-c checkout.workers=4`, gitlink-recovery     | ❌ git отсутствует полностью                                             | isomorphic-git в браузере невозможен для clone; **simple-git в сайдкаре** |
| Терминалы                         | ✅ xterm + Rust PTY + daemon-выживание                                   | ❌ нет                                                                   | ❌ в браузере; 🟡 через внешние терминалы (Phase 3, OpenCode CLI)         |
| Привязка задача→агент→ветка→папка | ✅ dispatch_context + WorktreeMeta.instanceId                            | 🟡 claim/release row-locks, но без веток/папок                           | **[ПРЕДЛОЖЕНИЕ]** расширить AgemsTask + dispatch-контракт                 |
| Статус/health агентов             | ✅ 4 канала (hooks/OSC/headless/transcripts)                             | 🟡 только внутренние `tool:execution:*`                                  | MVP: exit-code + heartbeat, без PTY-парсинга                              |
| Оркестрация задач                 | ✅ DAG `deps[]`, gates, escalations, circuit breaker 3                   | ✅ уже сильнее для LLM-задач (topologies, debate); DAG на AGEMS нет → 🟡 | ➕ добавить `dependsOn[]` в AgemsTask (дёшево)                            |
| Декомпозиция                      | 🟡 не реализована в коде (`coordinator.ts:152` throw)                    | ✅ OrchestratorService (level-by-level планы)                            | наш сильнее; Orca-транспорт не нужен                                      |
| Merge/конфликты                   | 🟡 merge_ready + human review UI + diffComments; авто-merge нет          | ❌ нет git → нет merge                                                   | Phase 5: integration-manager (sidecar git + approvals)                    |
| Recovery после крэша              | ✅ daemon + handover + trash + recovery-commit                           | 🟡 sweeper вернёт таск в PENDING; работа VFS-агента теряется             | worktree сохраняет работу [LAB-1 D]                                       |
| Удаление с защитой                | ✅ trash-rename, 2-слот очередь, proof-of-orphan                         | ❌                                                                       | паттерн в Phase 1                                                         |
| Защита main                       | ✅ isProtectedDefaultBranch fail-closed                                  | 🟡 policy в opencode.jsonc (для OpenCode)                                | расширить на sidecar-исполнение                                           |
| Мобильность/мониторинг            | ✅ WS RPC 6768, fleet-projection                                         | ❌ (web-панели достаточно)                                               | ⛔ вне MVP                                                                |
| SQLite-хранение оркестрации       | ✅ node:sqlite WAL                                                       | 🟡 Dexie (браузер) + tasks.json (сервер)                                 | ⛔ не дублировать: AGEMS = единый источник                                |
| Знания/дебаты/графы               | ❌                                                                       | ✅ Wiki-Brain, Debate 33 стратегии, Project/Topic Graph                  | наш фундамент для «осмысленного» dispatch                                 |

**Вывод из таблицы:** Orca и SuperAgents OS почти **не пересекаются** по сильным сторонам: Orca — «руки» (нативные процессы, git, терминалы), SuperAgents OS — «мозг» (знания, дебаты, планирование, AGEMS). Это идеальная позиция для интеграции без дублирования: не переносим Debate Engine и не создаём вторую задачу-систему — берём у Orca механику изоляции рабочих пространств и дисциплину жизненного цикла.

## 5. Архитектура интеграции: Parallel Agent Workspace Manager

**Принцип:** SuperAgents OS — мозг (Kernel, AGEMS, Debate, Wiki-Brain, Graph), сайдкар — руки (git, процессы, терминалы), OpenCode CLI — исполнитель. Ни второго Kernel, ни второго EventBus, ни второй задачу-системы не создаём; всё новое — это Services + таблицы Dexie + события + один новый sidecar-модуль.

```mermaid
flowchart TB
    subgraph BROWSER["SuperAgents OS (браузер, неизменное ядро)"]
        AGEMS["AGEMS TaskService<br/>claim/release row-locks"]
        ORCH["OrchestratorService<br/>план → задачи"]
        NEW1["WorkspacesPanel (новый UI)"]
        NEW2["WorkspaceService (новый, браузерный фасад)"]
        EB["EventBus (единственный)"]
        PROJ["ProjectService / ProjectWorkspaceService VFS"]
    end
    subgraph SIDECAR["server/worktree-sidecar.mjs (новый, Node 24, simple-git)"]
        WM["WorktreeManager<br/>add/remove/list/lock/trash"]
        SM["AgentSessionManager<br/>spawn/kill/health"]
        CIM["ChangeIntegrationManager<br/>merge/status/diff/conflicts"]
        AM["ActivityMonitor<br/>heartbeat, staleness, commit-count"]
    end
    subgraph EXEC["Исполнители"]
        OC1["OpenCode CLI #1<br/>cwd wt-A"]
        OC2["OpenCode CLI #2<br/>cwd wt-B"]
        OCN["OpenCode CLI #N<br/>cwd wt-N"]
    end
    subgraph FS["Файловая система (Windows 10)"]
        REPO["proj/.git (общие объекты)"]
        WTA["wt-agent-nautilus"]
        WTB["wt-agent-seahorse"]
        WTZ["..."]
    end
    ORCH -->|"task:created"| AGEMS
    AGEMS -->|"задача + workspaceRequest"| NEW2
    NEW2 -->|"HTTP :3103"| WM
    WM -->|"git worktree add"| FS
    SM -->|"spawn opencode run (cwd=worktree)"| EXEC
    OC1 & OC2 & OCN <-->|"читают/пишут"| FS
    EXEC -->|"task_claim/set_status через tasks-mcp"| AGEMS
    AM -->|"events :3103 → EventBus"| EB
    CIM -->|"merge_ready / conflict"| EB
    EB --> NEW1
    PROJ -.->|"seed файлов в worktree (опция)"| WM
```

### 5.1 Компоненты (назначение, интерфейс, события, роль Kernel)

**WorktreeManager** (sidecar; ядро Phase 1). Назначение: безопасное создание/удаление/листинг worktree для проекта. Реализация поверх **simple-git** (или raw spawn `git`, как Orca — надёжнее для фич git 2.25+). Заимствования из Orca [файл:строка]: двухфазный lock-add (`worktree-preparation-add.ts:84,109-115`), `--no-track -b agent/<имя>` от pinned base (`worktree-add.ts:251-267`), naming с ретирадой имён (`marine-creatures.ts`, `retired-name-registry.ts`), trash-удаление (`worktree-trash.ts`), защита main/master (`verified-merged-branch-guard.ts:31-44`), очередь удаления ≤2 (`worktree-delete-limit.ts:6-9`).

```typescript
// shared/contracts/worktree.ts (новый контракт, браузер + sidecar)
export interface WorktreeSpec {
  taskId: string; // привязка к AGEMS
  projectId: string;
  baseRef: string; // 'main' | OID
  name?: string; // иначе морское существо
  includePaths?: string[]; // аналог .worktreeinclude
}
export interface WorktreeState {
  id: string;
  path: string;
  branch: string;
  base: string;
  status: 'creating' | 'ready' | 'busy' | 'dirty' | 'locked' | 'trashed';
  instanceId: string; // как WorktreeMeta.instanceId у Orca — анти-stale-lineage
  behindMain: number;
  dirtyFiles: number;
  lastCommitAt: string;
}
export interface WorktreeManagerApi {
  create(spec: WorktreeSpec): Promise<WorktreeState>;
  list(projectId: string): Promise<WorktreeState[]>;
  remove(
    id: string,
    opts: { force?: boolean; preserveBranch?: boolean },
  ): Promise<void>;
  lock(id: string, reason: string): Promise<void>; // git worktree lock
  unlock(id: string): Promise<void>;
}
```

**AgentSessionManager** (sidecar; Phase 3). Назначение: жизненный цикл внешнего исполнителя в worktree. Никаких PTY (нет в браузере и не нужно для OpenCode): MVP — `opencode run` non-interactive; захват вывода — stdout/exit-code; heartbeat — по процессу. Паттерн из Orca — «контракт воркера»: исполнитель узнаёт task-id из преамбулы и **сам** репортит статусы через **существующий** `cli/tasks-mcp-server.mjs` (`task_set_status`), а мы лишь проверяем владение dispatch-контекстом (`lifecycle-reconciliation.ts:173-254` — паттерн; у нас проверка = lockedBy).

```typescript
export interface AgentSessionApi {
  start(req: {
    worktreeId: string;
    taskId: string;
    agentId: string;
    command: string;
    args: string[];
    cwd: string;
    startupPromptEnv?: Record<string, string>;
  }): Promise<{ sessionId: string; pid: number }>;
  stop(sessionId: string, signal?: 'SIGTERM' | 'SIGKILL'): Promise<void>;
  health(
    sessionId: string,
  ): Promise<{ alive: boolean; cpu?: number; mem?: number; uptimeMs: number }>;
  list(projectId: string): Promise<SessionInfo[]>;
}
```

**ChangeIntegrationManager** (sidecar; Phase 5). Назначение: merge-дисциплина. Порядок: merge по DAG-зависимостям → конфликт = не авто-фикс, а **событие + очередь на ревью** (human-in-the-loop через существующие approval-запросы SuperAgents OS). Circuit breaker 3 (паттерн `dispatch-circuit-breaker.ts`), stale-base-refused до диспетчеризации (`coordinator-task-dispatch.ts:87-91`).

```typescript
export interface IntegrationApi {
  status(taskIds: string[]): Promise<TaskMergeStatus[]>; // behindMain, конфликт-прогноз
  merge(
    taskId: string,
    opts: { noFf: boolean; strategy?: 'ort' | 'ours' | 'theirs' },
  ): Promise<MergeResult>;
  diffPreview(taskId: string): Promise<FileDiff[]>; // для ревью-панели
  conflicts(taskId: string): Promise<ConflictHunk[]>; // hunks для делегирования агенту-интегратору
}
```

**Agent Activity Monitor** (sidecar→EventBus; Phase 6). heartbeat 15с (как `heartbeat-loop.mjs`), метрики: alive, staleness (`behindMain`), commits, dirtyFiles; zombie-детект (процесс мёртв, таск IN_PROGRESS > TTL) → авто-release claim + событие. **Без** второго монитор-канала: те же события EventBus.

### 5.2 Браузерные расширения (новые Services + Panel)

`WorkspaceService` (браузерный фасад над `:3103`, `registerFactory` в новой фазе `phase113-workspaces`): кэш WorktreeState, подписки на события; **запись в таблицу Dexie** `workspaces: 'id, projectId, taskId, branch, status, instanceId, updatedAt'` (v46). Расширение AGEMS: `AgemsTask + worktreeId?, dependsOn?: string[]` (v46 миграция) — DAG для порядка merge. Panel `WorkspacesPanel`: карточки worktree (имя-животное, ветка, behind, dirty, кнопки lock/trash/merge), статус сессии, diff-превью; события кликают в существующие сервисы.

### 5.3 Новые EventBus-события (в существующий event-registry)

```
workspace:worktree:created    { worktreeId, taskId, branch }
workspace:worktree:removed   { worktreeId, trashedTo? }
workspace:session:started    { sessionId, worktreeId, taskId, pid }
workspace:session:exited     { sessionId, code, durationMs }   // + autopsy: dirty?
workspace:health:heartbeat   { sessionId, alive, behindMain, commits, dirtyFiles }
workspace:integration:merge_ready      { taskId, branch }
workspace:integration:conflict { taskId, files, hunks }        // → очередь approvals
workspace:integration:merged  { taskId, intoRef, commitSha }
workspace:alert:stale_base    { taskId, behindMain }
```

### 5.4 Почему sidecar, а не isomorphic-git в браузере

[LAB] и здравый смысл: агенты-исполнители (OpenCode CLI) — **нативные процессы**, они физически работают в файловой системе; браузер не может дать им cwd. Значит, единая точка правды о worktree должна быть там же, где процессы — в Node-сайдкаре (у нас уже есть паттерн sidecar: `browser-sidecar.mjs` :3100, `code-runner-sidecar.mjs` :3102 — новый `worktree-sidecar.mjs` :3103 встраивается в семейство). Браузерный SuperAgents OS управляет через HTTP (как `gatewayApi.ts` уже делает :3001) и рисует состояние. isomorphic-git остаётся из прошлого отчёта только для **wiki-vault-истории** (нерепозиторные знания), не для coding-агентов.

---

## 6. Интеграция с OpenCode Desktop (окружение подтверждено из OPENCODE_PROFILE.md)

**Факты среды (первоисточник — репозиторий SuperAgents OS):** OpenCode Desktop **1.19.4 (V1)**, Electron 42.3.3, Node 24.20.0, Windows 10 Education 19045, PowerShell 5.1 (**`&&` не работает**; `cmd1; if ($?) { cmd2 }`), **AMD E-350 2×1.6 ГГц, 11.6 ГБ RAM**, C: 34.5 ГБ / D: 121 ГБ свободно; `npm run typecheck` локально виснет >180с (тяжёлое — в GitHub Actions); **bun сломан** (использовать `node ./node_modules/...` напрямую; `npm.cmd` вместо `npm.ps1`). OpenCode подключён к Mercury-3 (Inception).

**Подтверждённые возможности OpenCode (док opencode.ai/docs/cli, 2026-12-10):**

- **Мультиинстанс:** каждый клиент OpenCode подключается к **одному shared background server** на пользователя («owns sessions, configuration, integrations, permissions, tool execution»); `opencode --standalone` — приватный изолированный сервер; `opencode --server <url>` — подключение к конкретному серверу; `opencode run "..."` — неинтерактивный прогон для скриптов/CI; `opencode service set disabled true` — отключить общий сервис.
- **MCP:** существующая интеграция SuperAgents OS уже работает: `opencode.jsonc` подключает `aios-tasks` MCP (`node ./cli/tasks-mcp-server.mjs` → sync-server :3001) с 8 инструментами claim/release; e2e `opencode-task-cycle.spec.ts` подтверждает полный цикл.
- **Сессии/данные:** SQLite БД (`opencode debug paths db`), данные не удаляются при uninstall.

**Выводы для архитектуры [ПРЕДЛОЖЕНИЕ на подтверждённых фактах]:**

1. **Worktree per OpenCode-инстанс:** `opencode <dir>` принимает каталог проекта → можно запустить `opencode run` с cwd = конкретный worktree. Каждый `opencode run` — отдельная сессия; параллельные сессии возможны (каждая — свой процесс), **но** все подключаются к одному shared server — значит, возможны contention на permissions/интеграциях; при параллельной работе предпочтителен `--standalone` per instance (док подтверждает флаг) — **[UNVERIFIED на практике]**: требует теста на целевой машине (гипотеза: 2–3 инстанса; имена-животные в названиях worktree помогут различать сессии в UI).
2. **Контракт задач:** не меняем `tasks-mcp-server.mjs` — он уже идеальный «worker contract» (как `orca orchestration send` у Orca, только через MCP). Добавляем **два** инструмента: `task_attach_worktree {taskId}` (записать worktreeId в таск, анти-двойного-исполнения) и `task_report_artifact {taskId, files[]}` (manifest изменений для integration).
3. **Ограничения железа (честно):** E-350 не вытянет несколько Electron-инстансов Desktop; MVP должен опираться на **CLI `opencode run`** (легче), не на GUI Desktop; 2 одновременных процесса — разумный стартовый cap (сайдкар-конфиг `MAX_AGENT_SESSIONS=2`, расширение до 4 — только после замеров RAM).
4. **PowerShell 5.1:** sidecar — Node, не shell — защищает от `&&`-проблем; все git-вызовы через simple-git/child_process с `shell:false` (как `adapters.mjs:210-216` уже делает).
5. **Управление процессами из браузера:** невозможно напрямую; через sidecar `AgentSessionManager` (spawn/detach, pid-таблица, kill-дерево на Windows через `taskkill /T` — паттерн job-объектов Orca `windows-pty-job.ts` **[UNVERIFIED для Node]**; надёжнее хранить pid и убивать по дереву).

## 7. Сценарии использования (трассировка по реальным механизмам)

### Сценарий A — четыре параллельных агента (репетиция [LAB-1])

0. Пользователь в `AssistantPanel`: «Оптимизируй Wiki-Brain, Graph Engine и AssistantPanel, проверь интеграционные тесты». `OrchestratorService` строит план → 4 AGEMS-таска (`task:created`).
1. `WorkspaceService` (браузер) → sidecar: 4× `WorktreeManager.create({taskId, baseRef:'main'})` → `git worktree add --no-track -b agent/wiki-brain ...` (двухфазный lock, [LAB-1]: все 4 создаются за секунды) → события `worktree:created` → карточки в `WorkspacesPanel` (Nautilus, Seahorse, Dolphin, Orca… шутка названий — паттерн Orca).
2. `AgentSessionManager.start` ×4: `opencode run --standalone "<task prompt + task-id>"` с cwd соответствующего worktree; startup-prompt содержит task-id (паттерн `OPENCODE_STARTUP_PROMPT_*` у Orca — env-передача, `opencode-pty-launch.ts:33-90`).
3. Каждый агент работает **только в своём каталоге** (OpenCode permission `edit/write/apply_patch: allow` внутри cwd); сам делает `task_claim` (row-lock, TTL 60с) и по завершении `task_set_status COMPLETED` + `task_report_artifact`.
4. Monitor шлёт heartbeat: behindMain, commits, dirtyFiles — виден в панели.
5. Все 4 `merge_ready` → `ChangeIntegrationManager`: merge в порядке DAG (A,B,C параллельно сделали разные файлы → [LAB-1] wiki-brain и graph-engine слились clean; assistant-panel **конфликтовал** с wiki-brain по `src/app.ts`) → событие `integration:conflict` → approval-очередь SuperAgents OS → человек (или debate-агент) выбирает разрешение → merge-коммит → `worktree:removed` (trash) → `TasksPanel` показывает COMPLETED у всех четырёх.

### Сценарий B — исследование → план → реализация → тесты

Тот же конвейер, но DAG: `dependsOn`: research → {architecture, plan} → implementation → testing. Research-агенту worktree не нужен (read-only задача, t-search/t-web); implementation получает worktree; testing — worktree от **результата** implementation (base = merge-коммит). Знания research-агента автоматически попадают в Wiki-Brain (существующий `WikiIngestService`/`DebateKnowledgeSyncService`) — то, чего нет у Orca вообще.

### Сценарий C — Debate → Coding

`DebateEngine` (33 стратегии, существующий) обсуждает архитектуру → `SynthesisEngineService` кристаллизует решение → новый шаг: `AGEMS`-таски создаются **из кристалла** (proposal: сервис `crystalToTasks`, ~80 строк, EventBus `synthesis:crystal:stored` уже существует — слушатель в новой фазе) → далее Сценарий A. Это уникальное преимущество SuperAgents OS: у Orca диспетчеризация текстовая, у нас — знаниевая.

### Сценарий D — восстановление после сбоя [LAB-1 D]

Агент умер (процесс убит, свет, OOM). Monitor: heartbeat пропал + process-death (exit без worker_done — паттерн `worker-exit-observation.ts:17-40`). Действия: (1) worktree **не удаляется** — в нём физически сохранены все правки [LAB-1 D: `git status` показал M, recovery-commit сохранил работу]; (2) sidecar делает `git add -A && git commit -m "wip: agent crash recovery <taskId>"` в ветку агента; (3) sweeper (уже существует, 60с) возвращает таск в PENDING; (4) при перезапуске задачи агент получает **тот же worktree** (match по instanceId) и продолжает; (5) если задача отменена — worktree уходит в trash с recoverable-меткой 72ч.

### Сценарий E — интеграция изменений [LAB-1 E-1/E-2, LAB-2]

1. Собрать merge_ready от всех веток. 2. Прогнать тесты каждой ветки до merge (sidecar `node` runner; на E-350 — только affected-tests, полный CI — GitHub Actions, по профилю). 3. Merge в DAG-порядке; **перед каждым merge** stale-check: behindMain > threshold → сначала `git merge main` в ветке агента [LAB-2: может дать конфликт → тоже в очередь ревью]. 4. Конфликт → `integration:conflict` + hunks; опции: авто-предложение LLM-агенту-интегратору («прими сторону B, вот причина») или человек. 5. После всех merge — smoke-тест main → `integration:merged`. 6. Force-политики: `git push --force`/`reset --hard`/`clean` — deny (уже в opencode.jsonc:21-25; добавить те же deny в sidecar-политику).

## 8. Безопасность и надёжность (паттерны Orca → наши)

| Угроза                                     | Механизм (источник паттерна)                                                                                                                                                               |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Случайное удаление работы агента           | trash-rename вместо rm (`worktree-trash.ts`); dirty-worktree: remove без force запрещён git'ом [LAB-2]; UI-подтверждение + `preserveBranchOnDelete`                                        |
| Удаление/порча main                        | `isProtectedDefaultBranch` fail-closed (`verified-merged-branch-guard.ts:31-44`); branch-delete только при verified merge (имя+полный OID); merge в main — только через IntegrationManager |
| Двойное исполнение одной задачи            | AGEMS row-locks уже есть (`claim` 409-семантика, TTL 60с) + `task_attach_worktree` (нов. MCP-инструмент)                                                                                   |
| Подмена отчёта воркером                    | проверка владения dispatch (паттерн `lifecycle-reconciliation.ts:173-254`): reporter ≠ owner claim → reject                                                                                |
| Агент правит чужой worktree                | cwd принудительно свой (spawn cwd, как `adapters.mjs:211`); OpenCode permission-scoped на cwd; sidecar не принимает пути извне allowlist                                                   |
| Скрытая поломка после merge                | обязательный тест-этап + stale-base-check перед диспетчеризацией (`stale-base-refused`, `coordinator-task-dispatch.ts:87-91`)                                                              |
| Зомби-процессы                             | pid-таблица + kill-tree + zombie-детект (exit без статуса); за Orca — `processDeathCertified` только по OS-подтверждению                                                                   |
| Потеря при крэше приложения SuperAgents OS | сайдкар-процессы живут своей жизнью (как daemon Orca); браузер переподключается и читает pid-таблицу + статусы из AGEMS                                                                    |
| Журналирование                             | `taskStatusHistory` (есть) + новые события workspace:* в eventLog (аудит-цепочка уже hash-chained)                                                                                         |
| Опасные действия                           | approvals-механизм (есть) на: force-удаление worktree, merge-conflict resolution, delete branch                                                                                            |

**Механизмы предотвращения потери кода (главный вопрос ТЗ §8):** (1) работа всегда коммитится в ветку агента (sidecar делает периодический `auto-commit wip` каждые N минут — паттерн «дежурного коммита»); (2) удаление — только trash; (3) dirty-worktree не удаляется без подтверждения; (4) у каждой ветки — `branch.<name>.base` в git config (трассировка происхождения, паттерн `worktree-add.ts:94-119`); (5) `WorktreeState.instanceId` отвергает коллизии при переиспользовании путей (`meta-types.ts:30` — Orca так чинит stale-lineage).

## 9. Варианты интеграции

**Вариант A — минимальный (Worktree MVP, ~1–2 недели).** `worktree-sidecar.mjs` (:3103): create/list/remove/lock + trash + naming; контракт `WorktreeManagerApi`; Dexie v46 `workspaces`; 3 события; UI-таблица в ProjectsPanel (не отдельная панель). Исполнение — ручное: пользователь сам открывает worktree в OpenCode Desktop и работает; SuperAgents OS ведёт учёт. Зависимости: `simple-git` (или raw git, zero-dep). Сложность: низкая. Риски: конфликт имён веток (решается instanceId). Память: +30–60 МБ на sidecar. Результат: базовая дисциплина worktree + визуальный учёт.

**Вариант B — расширенный (~4–6 недель).** + `AgentSessionManager` (spawn/kill/health `opencode run --standalone`), heartbeat-монитор, `task_attach_worktree`/`task_report_artifact` MCP, auto-commit wip, crash-recovery (Сценарий D), `WorkspacesPanel` с карточками и diff-превью, DAG `dependsOn` в AGEMS. Сложность: средняя. Затрагивает: `kernel/service-registration` (новая фаза), `cli/tasks-mcp-server.mjs` (+2 инструмента), `server/` (+1 sidecar), Dexie v46, `tool-executor` (не меняем t-* инструменты — только sidecar API). Риски: стабильность OpenCode CLI на Windows 10 [UNVERIFIED до теста]; RAM-бюджет 2 сессий. Результат: Сценарии A, B, D работают.

**Вариант C — полноценная мультиагентная coding-инфраструктура (~2–3 мес).** + `ChangeIntegrationManager` (merge-очередь, конфликт-hunks, approval-мост, circuit breaker 3, stale-base), Debate→Tasks мост (Сценарий C), интеграция с Project Graph (узлы worktree/branch в проекции — события `worktree:created` добавляются в `project-graph-projection.ts:249-273`), e2e-тесты, опционально: remote executor (сайдкар на более сильной машине, HTTP-транспорт — как `orca serve`, но наш стек). Сложность: высокая. Риски: merge-automation требует дисциплины тестов; чужие рантаймы. Результат: полный цикл A–E.

## 10. Roadmap (фазы с файлами из реального репо)

**Phase 1 — Git Worktree Infrastructure.** Задачи: контракт `src/kernel/contracts/worktree.ts`; `server/worktree-sidecar.mjs` (+ `server/worktree-policy.mjs`: protected-branches, trash, naming); фаза `src/kernel/service-registration/phase113-workspaces.ts`; Dexie v46 (`src/kernel/services/dexie/schema-versions.ts` — добавить `workspaces`); события в `src/kernel/events/registry-groups/`. Критерии: create/remove/lock из браузера через REST; dirty-removal блокируется; trash-каталог. Тесты: `server/tests/worktree-sidecar.test.mjs` (по конвенции существующих `node --test`-сьютов).
**Phase 2 — Workspace Manager.** `src/kernel/services/workspace-service.ts` (фасад, lazy handle по образцу `src/kernel/instances/`); UI-вкладка в `src/components/ProjectsPanel/`; расширение `AgemsTask` (`src/kernel/types/agems-task.ts`: `worktreeId?`, `dependsOn?`). Критерий: таск привязывается к worktree в UI и в БД.
**Phase 3 — Parallel Agent Sessions.** `AgentSessionManager` в sidecar; startup-prompt env; pid-таблица `data/sessions.json` (по образцу `company-store.mjs`); zombie-детект; `MAX_AGENT_SESSIONS=2` (E-350!). Критерий: 2 параллельных `opencode run` в 2 worktree, статусы в панели.
**Phase 4 — Task Assignment & Coordination.** `task_attach_worktree`/`task_report_artifact` в `cli/tasks-mcp-server.mjs`; dispatcher-мост: подписка на `task:claimed` с worktreeId → старт сессии (расширение `task-executor-dispatcher.ts:33-93`); DAG-порядок. Критерий: полный цикл Сценария A без ручных шагов.
**Phase 5 — Change Integration & Conflict Detection.** `ChangeIntegrationManager`; merge-очередь; `integration:*` события; approval-мост в `agems-approval-service.ts`; stale-base-check. Критерий: Сценарий E, включая конфликт-очередь [LAB-1 E-2].
**Phase 6 — Testing, Recovery & Monitoring.** heartbeat (:3103→EventBus); crash-recovery (Сценарий D); e2e (Playwright, по образцу `e2e/opencode-task-cycle.spec.ts`); мониторинг в WorkspacesPanel. Критерий: kill -9 агента → задача возвращена, работа в ветке.
**Phase 7 — Integration с Debate Engine, Wiki-Brain, Project Graph.** `crystalToTasks` (Сценарий C); `WIKI_PAGE_WRITTEN`-подобная проекция для `worktree:created/merged` в `project-graph-projection.ts`; знания интеграционных ревью → Wiki-Brain (`DebateKnowledgeSyncService`-паттерн). Критерий: дебат порождает задачи, задачи — граф.

**Оценка суммарно:** A (Phase 1–2) → 1–2 недели; B (+3–4) → 4–6 недель; C (+5–7) → 2–3 месяца. Зависимости: 1 npm-пакет (`simple-git`) в server-part (браузерный bundle не трогаем); Node 24 уже в профиле.

## 11. Ограничения реализации (соблюдены)

Стек не меняем: React 19 + Vite 8 + TS + Zustand + Dexie/IndexedDB (новые таблицы, v46); ни PostgreSQL, ни NestJS, ни Prisma, ни Redis, ни Socket.io, ни BullMQ — sidecar на чистом Node `.mjs` по существующему паттерну (`sync-server.mjs`, `browser-sidecar.mjs`); Agent Engine не переписываем — `InvocationEngineService`/`TaskExecutorDispatcher` получают только новый ветвящийся обработчик; второй задачи-системы нет — AGEMS остаётся единственной (Orca-таблицы tasks/runs НЕ переносим); Windows 10 + слабое железо: процессный cap 2, всё тяжёлое в CI (OPENCODE_PROFILE.md), PowerShell-совместимость (shell:false, npm.cmd). Повторное использование: row-locks, sweeper, approvals, eventLog, tasks-mcp, gatewayApi, sidecar-паттерн — всё существующее.

## 12. Риски и ограничения

1. **Железо (критично):** E-350 2×1.6 ГГц —spawn 4 процессов OpenCode нереалистичен; cap 2; полный typecheck/тесты — только CI. Вариант C на этой машине ограничен 2 агентами; масштабирование — remote-сайдкар (но это вне браузера, HTTP — тот же паттерн, что у sync-server).
2. **OpenCode Desktop 1.19.4 (V1) vs CLI:** доказанных API для программного управления GUI-сессиями нет; MVP строим на `opencode run` (док подтверждает), GUI-параллель — вручную. `--standalone`-изоляция параллельных сессий [UNVERIFIED] — первый эксперимент при реализации.
3. **Merge-автоматизация:** [LAB-1] показал конфликт даже при «простых» append-правках; авто-резолюция без человека/дебата опасна — поэтому approval-мост обязателен (осознанное усложнение, а не упрощение).
4. **Windows-специфика:** gitlink-файлы, пути с пробелами (`Desktop\New folder` в профиле!), kill-дерево процессов — покрыть тестами; PowerShell 5.1 — sidecar не зависит.
5. **Дисциплина имён веток:** `agent/<creature>-<taskIdSuffix>` — чтобы не коллизировать с пользовательскими ветками; retired-имена хранить в Dexie.
6. **Не дублировать Orca-оркестрацию:** сообщения `worker_done` и mailbox НЕ переносим — у нас AGEMS + MCP-инструменты уже дают тот же контракт с меньшей поверхностью.
7. **Сайдкар-одиночка:** весь git — в одном Node-процессе (последовательные git-вызовы, 2-слотные очереди — паттерн Orca) — избегаем race'ов на `.git`.

## 13. MVP-рекомендация (прямой ответ на «что я считаю самым важным»)

**MVP = Phase 1–2 (Вариант A): один надёжный Worktree Manager.** Это фундамент: он не требует ни OpenCode-автоматизации, ни merge-двигателя, даёт немедленную пользу (изолированные каталоги для ручной работы в OpenCode Desktop + учёт в SuperAgents OS) и не создаёт рисков. Дальше — по измерениям: если 2 сессии стабильны → Phase 3–4 (B); когда появится конфликт-болевая точка → Phase 5–7 (C). **Ключевая метрика MVP:** «четыре задачи — четыре ветки — ноль перезаписей» — ровно то, что [LAB-1] доказал технически достижимым на голом git.

## 14. Источники

- **Orca:** клон `github.com/stablyai/orca` @ v1.4.214 (2026-12-10) — все `файл:строка` в тексте; сайт orca.dev; доки `docs/site/content/docs/{model/worktrees,cli/orchestration,model/session-restore,agents/native-chat}.mdx`.
- **SuperAgents OS:** клон `github.com/egilyad/ai-os-new` @ v4.5.0 — `файл:строка`; `OPENCODE_PROFILE.md`, `opencode.jsonc`, `cli/tasks-mcp-server.mjs`, `server/*.mjs`.
- **OpenCode:** `opencode.ai/docs/cli` (shared background server, `--standalone`, `opencode run`, `debug paths`) — WebFetch 2026-12-10.
- **Git worktree:** практические эксперименты [LAB-1]/[LAB-2], скрипты сохранены: `scripts/worktree_lab.sh`, `scripts/worktree_lab2.sh`; официальный формат `git worktree list --porcelain` подтверждён прогоном.
- **Смежные (контекст, не основа):** обзоры ADE-инструментов 2026 (aihubmix, nimbalyst, gitkraken) — только для кросс-проверки идентификации Orca.

### Разделение фактов (по требованию ТЗ)

- **Подтверждённые факты:** всё с `файл:строка`; всё [LAB]; возможности OpenCode CLI по докам.
- **Архитектурные предложения:** всё `[ПРЕДЛОЖЕНИЕ]`/Phase-план: WorktreeManager/SessionManager/IntegrationManager/Monitor, sidecar :3103, Dexie v46, MCP-расширение, crystalToTasks.
- **Предположения [UNVERIFIED]:** стабильность 2 параллельных `opencode run --standalone` на Windows 10/E-350; семантика `--standalone` в V1.19.4; kill-tree-надёжность на Windows; WS/SSE-консьюмер в браузере SuperAgents OS.
