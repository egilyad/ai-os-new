# AgentTeams — коллаборативная мультиагентная среда: командная координация, жизненный цикл задач и интеграция с SuperAgents OS

**Технический исследовательский отчёт** · 2026-12-12 · русский · форматы: md + pdf
**Объект:** github.com/agentscope-ai/AgentTeams, клон HEAD `e5b4cc0` (2026-12-11), тег **v1.2.9** (2026-11-30), лицензия **Apache-2.0** (LICENSE:1-3). 1 784 файла, 29 МБ. Все ключевые факты проверены по исходному коду (пути `файл:строка` от корня репо); реализованное отделено от заявленного. Хarness-рантаймы (OpenClaw/QwenPaw/Hermes/DeepSeek/OpenHuman) — пустые git-сабмодули в этом клоне: их сторона видна через `shared/lib/`, `plugins/`, `manager/agent/` и тесты.

**Маркировка:** `[ФАКТ]` — проверено по коду; `[ОГОВОРКА]` — честно признано самим проектом; `[НЕ ВЕРИФ.КОНКУР]` — по общим знаниям без свежей проверки кода конкурентов (строка Archestra — `[ФАКТ-прошл.сессия]`, код проверялся в предыдущем исследовании); `[ПРЕДЛОЖЕНИЕ]` — рекомендация.

---

## 1. Executive Summary

1. **AgentTeams — это control plane для нескольких agent-runtime'ов, а не ещё один агентный фреймворк**: Go-контроллер в стиле Kubernetes (CRD Worker/Team/Human/Manager/Loop/ModelAccessTable) + LLM-«Менеджер» в контейнере + Matrix-фабрика комнат + MinIO как система записи + шлюз Higress. Сама логика агентов не реализуется — платформа оркестрирует подключаемые Harness-контейнеры: OpenClaw, QwenPaw (дefолт), Hermes, DeepSeek Harness (эксперим.), OpenHuman, Codex, Claude Code, Qoder, OpenCode (эксперим.) `[ФАКТ]`.
2. **Ключевой паттерн — «детерминированный control plane + вероятностный планировщик»**: все переходы состояний, права, идентичности и хранение enforced Go-кодом; а вот РЕШЕНИЯ (кого нанять, как разбить задачу, как собрать результат) принимает LLM-Менеджер через промпты+скиллы+CLI `agt`. Иерархия Manager → Team Leader → Worker реальна, динамична (команды создаются в рантайме) и структурно enforced канал-политиками `[ФАКТ]`.
3. **Лучший в исследованном нами классе — протокол жизненного цикла задачи**: единая таблица переходов `contracts/task-transitions.json` с зеркалами в Go и Python; **worker-lane** (исполнитель может довести задачу только до `submitted`); **reviewer ≠ submitter** с отклонением само-аппрува; **content-addressed сабмиссии** (sha256-артефакты, CAS/ETag-коммиты); `revision` — терминальный, доработка через lineage-замену; overlay `open→blocked→frozen` (поглощающее) для решений человека; чекпоинты с инвариантом «нельзя забывать» `[ФАКТ]`.
4. **Matrix — не «просто транспорт»**: это слой видимости/аудита/HITL (комнаты, @mention, read-receipts с доказательством коммита в рантайме-нативном чекпоинте, изоляция «Менеджер не пишет в комнату команды»), но **система записи — MinIO** (meta.json задач с If-Match, coordination outbox) `[ФАКТ]`.
5. **Zero-credential-модель зрелая**: реальные ключи LLM/API живут только в шлюзе Higress; воркеры получают consumer-токены; MinIO — per-worker IAM-политики с Deny на контроллерные объекты; скиллы проходят fail-closed сканирование при назначении (в K8s-режиме сканер не реализован и **fail-closed запрещает** — честно) `[ФАКТ]`.
6. **«One-click AI dev squad» (v1.2.9) — это Manager-скилл-процедура**, а не отдельный код: роли implementation/testing/acceptance — обычные Worker CR, «независимость приёмки» обеспечивается не промптом, а протоколом (reviewer≠submitter + worker-lane) `[ФАКТ]`.
7. **Найдены расхождения docs↔code**: «80 000+ скиллов skills.sh» — только обёртка поиска, установка менеджер-опосредована; Dashboard v1.4.4 — отдельный репозиторий, в-tree не верифицируется; changelog в-repo обрывается на v1.2.2; chart-дефолт `codex` при «primary» openclaw в доке архитектуры `[ФАКТ]`.
8. **Для SuperAgents OS переносимы 5 механизмов** без внешней инфраструктуры: (1) единая таблица переходов + один write-вход; (2) role-lane + независимая верификация; (3) content-addressed артефакты + CAS-записи; (4) attention-записи с эскалацией до frozen; (5) чекпоинт-журнал с verify-before-continue. Все ложатся на Dexie + EventBus `[ПРЕДЛОЖЕНИЕ]`.
9. **Matrix-подобный слой можно получить без Matrix**: для OS достаточно «комнат» как проекций EventBus (события с TTL-восстановлением, read-receipts как события подтверждения) — фабрика AgentTeams доказывает, что транспорт заменяем, пока durable-состояние отделено `[ПРЕДЛОЖЕНИЕ]`.
10. **Рекомендация — сценарий B**: переносить протокольные паттерны (машина состояний, lanes, attention) внутрь OS; сценарий A (AgentTeams как внешний runtime-менеджмент) имеет смысл только как живой референс на одной машине; C — преждевременен `[ПРЕДЛОЖЕНИЕ]`.

---

## 2. Что такое AgentTeams на самом деле

**По коду** `[ФАКТ]`: self-hosted платформа коллаборативной мультиагентной работы, выросшая из проекта HiClaw (анонс 2026-02-27, переименование завершено в v1.2.0-beta.1; CoPaw→QwenPaw в v1.2.1). Три равноправных слоя:

- **Декларативный control plane**: Go-контроллер (controller-runtime) с CRD `Worker` (types.go:197: модель, runtime, image, skills, mcpServers, state Running/Sleeping/Stopped, DeployMode Local/Remote/Edge), `Team` (:519: githubRepository, workerMembers с ролями team_leader|worker, ровно один лидер enforced), `Human` (:746: PermissionLevel 1/2/3, ModelAccess-гранты fail-closed, WorkspaceFileAccess), `Manager` (:944), `Loop` (:1061: cron|interval|event), `ModelAccessTable` (:913). REST-API на :8090 + CLI `agt`.
- **LLM-агенты в контейнерах**: Manager (QwenPaw-рантайм; «мозг» = SOUL.md/AGENTS.md + 18 скиллов + heartbeat-чеклист, выполняемый cron'ом), Team Leader (обычный Worker с ролью и leader-скиллами: DAG-планирование, accept/reject), Workers (harness-контейнеры). Все привилегированные операции — только через `agt` к API контроллера.
- **Инфраструктурная фабрика**: Tuwunel (Matrix-хоум-сервер) + Element Web; Higress AI-gateway (реальные ключи, consumer-токены, авторизация AI-роутов); MinIO (система записи: задачи, артефакты, coordination outbox, аудит, skills); embedded-режим — всё в ОДНОМ контейнере (Dockerfile.embedded: Higress all-in-one base + Tuwunel + MinIO + Element + controller + kube-apiserver/kine, supervisord-порядок запуска).

**Чем НЕ является**: не фреймворк агентов (нет своего цикла LLM); не SaaS (только self-hosted); не координатор произвольных внешних агентов (интеграция — через свои harness-образы, хотя внешние сущности типа «existing Tuwunel» поддерживаются); «Remote/Sandbox»-бэкенды — заготовка, не выставлена (changelog v1.2.0-beta.1.md:48-49) `[ФАКТ]`.

**Ответ на центральный вопрос ТЗ (runtime vs платформа управления рантаймами)**: AgentTeams — платформа управления несколькими рантаймами: контроллер владеет идентичностью (Matrix-юзер, креды, IAM-политики, комнаты), а рантайм — сменная деталь (`agt update worker --runtime hermes` — in-place переключение с переносом состояния, internal/controller/worker_runtime_handoff.go) `[ФАКТ]`.

---

## 3. Архитектурная схема

```mermaid
flowchart TB
    subgraph HUM["Люди"]
        ADM["Admin (Matrix SSO, L1)"]
        USR["Human CR (L2 команда / L3)"]
    end
    subgraph CP["Control Plane (Go-контроллер, REST :8090, CRD)"]
        RC["Reconciler'ы: Worker/Team/Human/Manager/Loop,<br/>spec-hash пересоздание, hot-apply, auto-sleep"]
        TS["Task-машина: create→plan→begin→submit→review→complete,<br/>worker-lane, CAS/ETag, чекпоинты, recovery"]
        GW["Higress-клиент: consumer+AI-роуты;<br/>реальные ключи LLM"]
        MX["Matrix-клиент: юзеры, комнаты, упоминания"]
        OSS["MinIO-клиент: бакеты, per-worker IAM, outbox"]
    end
    subgraph AG["Агентские контейнеры (pluggable Harness)"]
        MGR["Manager (QwenPaw):<br/>AGENTS.md+18 skills+heartbeat,<br/>детектирует простаивающих воркеров"]
        LDR["Team Leader (Worker role):<br/>DAG plan, delegate, accept/reject"]
        W1["Worker (OpenClaw)"]
        W2["Worker (QwenPaw/Codex/Hermes/...)"]
        TH["TeamHarness MCP-плагин<br/>(taskflow/message/filesync)"]
    end
    subgraph INF["Инфраструктура"]
        HIG["Higress Gateway<br/>(ключи провайдеров)"]
        TUW["Tuwunel Matrix<br/>+ Element Web"]
        MIN["MinIO / S3<br/>shared/, teams/, agents/, control/, audit/"]
        EXT["LLM-провайдеры, GitHub MCP, Nacos-скиллы"]
    end
    ADM -->|chat/@mention| TUW
    USR --> TUW
    TUW <-->|комнаты, receipts, steer| MGR & LDR & W1 & W2
    MGR -->|"agt CLI (единственный путь)"| TS
    LDR --> TH --> TS
    W1 & W2 -->|Bearer consumer-key| HIG
    HIG --> EXT
    CP --> MX --> TUW
    CP --> GW --> HIG
    CP --> OSS --> MIN
    TS --> MIN
    W1 & W2 -->|mc mirror (per-worker IAM)| MIN
```

**Обязательное vs опциональное** `[ФАКТ]`: обязательны контроллер, Manager (если ManagerEnabled), gateway, Matrix-сервер, storage; опциональны Team/Team Leader (задачи можно вести и вне команд), Dashboard (отдельный образ, порт 13000, в helm — только через `unifiedEntry.dashboardURL`), Loop-планировщик, авто-sleep, E2EE, external S3/OSS, «existing Tuwunel» (добавлено коммитом 835cb42 ПОСЛЕ тега v1.2.9).

**Поток задачи** `[ФАКТ]`: человек в комнате → Manager создаёт главную задачу (`shared/tasks/{id}/` meta.json+spec.md в MinIO, регистрация в state.json) → делегирует лидеру команды (`--delegated-to-team`) → лидер строит DAG (`dependsOn`), узлы авто-диспетчеризуются в per-execution комнаты → воркер `begin_task` → `submit_task` (sha256-артефакты, submissionId=hash(исполнение)) → лидер `review_task` accept/reject (нельзя самому себе) → `complete_task` требует ВСЕ узлы completed + verified final report, статус пишет только сервер → результат возвращается исходному запросителю по `reply_route`.

---

## 4. Manager–Worker–Team Leader (Часть 4 ТЗ)

**Manager** `[ФАКТ]` — LLM-агент в контейнере (QwenPaw дефолт; сам — CRD `Manager`, контроллер его создаёт и шлёт Welcome-онбординг в admin DM, manager_reconcile_welcome.go). Приём запросов: Matrix-комнаты и admin DM (wake-up только полный @mention; `NO_REPLY`-сентинел для молчания; правила секционирования истории — manager/agent/AGENTS.md:128-176). Разбиение сложных задач и выбор исполнителей — скилл-процедура `task-management` + `references/worker-selection.md:5-47`: (1) матчинг команды по имени/описанию → делегировать лидеру; (2) свободный воркер (find-worker.sh ранжирует по доступности/роли/скиллам); (3) импорт шаблона из Nacos/`agentteams-find-worker` или создать нового (`Option B`); (4) сам-исполнение только по явному приказу. Создание новых воркеров — да, через `agt create worker`. Мониторинг — HEARTBEAT.md-чеклист по cron: чтение state.json, ensure-ready контейнера, @mention-прогресс; командные задачи — пингуется ТОЛЬКО лидер («Never bypass the Leader»); простой воркеров → авто-остановка. Консолидация: обязан выкачать каталог задачи из MinIO, проверить, обновить meta.json, удалить из state.json, записать память, уведомить админа (AGENTS.md:68). Отказы: 30-минутное терпение к воркеру, эскалация админу, флаг failed.

**Worker** `[ФАКТ]`: capability = CR-спек (модель + subagentModel, runtime из 9 вариантов (types.go:251), образ, Skills/RemoteSkills, McpServers с approvals, env, ресурсы, IdleTimeout, OSS-тома). Своя модель у каждого — да (`model`, `modelProvider`, плюс ModelAccessTable fail-closed на уровне Human-грантов). Разные рантаймы — да, в одной команде могут сосуществовать. Независимые скиллы/MCP — да (`spec.skills`/`spec.mcpServers`). Изоляция окружения — контейнер/под на воркера; **НО** документировано честно: `worker-isolation.sh:34-36` — «это защита дефолтного пути, НЕ security-граница уровня ОС»; seccomp=unconfined для Codex-bwrap (docker.go:1198-1213) `[ОГОВОРКА]`. Замена без потери данных — да: durable-состояние (workspace `agents/<name>/`, задачи, runtime.yaml) в MinIO; смена рантайма — handoff-протокол с сохранением applied-hash; сон/пробуждение вместо удаления.

**Team Leader** `[ФАКТ]`: обычный Worker-контейнер с ролью (плагин teamharness: prompts/agent/leader.md; leader-скиллы: team-coordination, task-delegation, project-management с dag-execution.md). Координация: план работ, делегирование готовых узлов, ревью сабмиссий (`accept`/`reject` по submission-ID с бизнес-доказательством), завершение главной задачи по `main_task_ready`. **Лидер НЕ реализует работу сам, НЕ поллит, НЕ создаёт/не удаляет участников** (leader.md:6-8). Разделённый контекст: MinIO-пути `shared/tasks/{id}/` и `teams/{team}/shared/...`; гонки сериализуются `.processing`-маркерами (15-мин экспирация, task-coordination/SKILL.md:36-96). Конфликты/незавершённость: attention-записи → эскалация `decision_status`: простой 2 → `blocked`, 3 → `frozen` (поглощающее, выход только через approval доверенного человека) — transitions.py:355-463. Динамический состав — да: `agt create team --workers ...`, add/remove через `workerMembers`, team-реконсилер чистит stale-членов (team_controller.go:833-854).

**Вердикт по иерархии**: иерархическое делегирование **и динамический состав реальны и enforced** — team-воркеры могут писать только лидеру и админу (не менеджеру, teamChannelPolicy team_controller.go:933); leader-only скиллы; терминальный `revision`. Структуры создаются в рантайме LLM-решениями через декларативный API; протокол — детерминированный `[ФАКТ]`.

---

## 5. Жизненный цикл задач и машина состояний

**Три синхронные проекции одной машины** `[ФАКТ]`:

1. **Контракт** (золотая таблица): `plugins/teamharness/contracts/task-transitions.json:1-47` — состояния `planned, prepared, assigned, in_progress, submitted, completed, revision, blocked, cancelled`; терминальные — `completed, revision, blocked, cancelled`.
2. **Python write-side** (внутри агентов, TeamHarness MCP): `mcp/common/constants.py:20-32` + валидация `mcp/lifecycle/transitions.py:197-248` — табличная проверка, повторный вход в то же состояние = легальный no-op, терминальные неизменяемы, `IllegalTransitionError` + `SIG-MISMATCH`; жёстче на уровне действий (:251-285): ack требует from∈{assigned,in_progress}, submit — in_progress, accept — submitted. История с монотонным seq, кэп 50 записей (:288-338). Единый write-вход `_transition_task` (server.py) — пинится тестом.
3. **Go read/write-side** (контроллер): `internal/server/task_meta_commit.go:707-750` — идентичная таблица (parity-тестируется), + **`workerStatusLane` :754-770**: воркер может только →`in_progress` и →`submitted`; всё остальное (complete/revise/block/cancel/reopen) — зона решающей власти.

**Ответ на вопрос ТЗ «предотвращение ложного завершения»** `[ФАКТ]` — платформа структурно различает 4 уровня:

- «агент сгенерировал ответ» = НЕ состояние задачи вообще (чат-сообщение ≠ статус);
- «работа выполнена» = `submit_task`: канонический результат + иммутабельные артефакты, каждый content-addressed по sha256 и проверяется при сабмите; submissionId = sha256(team,task,generation,processID,instanceID,digest); blob — `PutObjectIfNoneMatchStrict`; meta.json — CAS `PutObjectIfMatchStrict` (task_submit.go:100-222);
- «независимо проверено» = `review_task`: **reviewer ≠ submitter** (`self_review_forbidden`, review.py:432; Go-отклонение self-approval rejectSelfApproval task_meta_commit.go:1025; close approval — только trusted-human роль :1037-1092); допустимы только SUCCESS/SUCCESS_WITH_NOTES;
- «принято ответственным лицом» = leader `accept` (требуется бизнес-обоснование) + серверный `complete_task` со verified final report; требуется все DAG-узлы completed с совпадающими исполнителями; **«task completion is server-owned»** (validateTaskCompletionCommit task_complete.go:305-317); плюс гейт `completionRequiresVerification` — блокирует завершение при незакрытой operation в состоянии `unknown` (coordination_retry.go:17-32).

**Rework вместо reopen**: `revision` терминален; отклонённая сабмиссия порождает replacement-исполнение с `rework_id`/`rework_of` lineage, предыдущие попытки сохраняются (task_rework.go:29-207). Отмена — из любого не-терминального состояния с причиной, результаты сохраняются.

**Overlay решений человека**: `decision_status ∈ {open, blocked, frozen, paused, spec_conflict}`; frozen поглощающее; классы r1..r6 (приёмка, отмена, делегирование, loop-ревью, жизненный цикл проекта, attention-эскалация) `[ФАКТ]`.

**Зависимости/DAG**: лидер подаёт `plan` с узлами `dependsOn`; контроллер нормализует, хранит task_plan, plan_type=dag, dispatch automatic (task_plan.go:85-260); готовые узлы авто-диспетчеризуются с per-execution комнатами; прямой planned-SUCCESS передаёт готовым downstream-воркерам (task_submit.go:202-207). Loops: plan_loop/record_loop_iteration, бюджет по тиру simple=3/standard=5/full=10, зеркало в Loop CRD с pause/resume `[ФАКТ]`.

**Чекпоинты и восстановление после падения воркера** `[ФАКТ]`: `checkpoint_task` пишет версию, completed_steps, remaining_steps, operation(id/state started→unknown→verified+evidence), digest-ы артефактов; валидатор (execution_checkpoint.go:21-101) требует: версия возрастает, completed-шаги и artifact-refs не забываются, незавершённая operation должна быть `verified` перед продолжением. Восстановление: воркер перерегистрируется → recovery-эндпоинты (task_recovery.go:86-375) перечисляют его задачи (сверхceded пропускаются), проверяют владение через `AGENTTEAMS_PROCESS_ID`+instance-identity, гейтят re-entry валидацией чекпоинта; completed-задача допускает только delivery-recovery. Общая библиотека shared/lib/task_recovery.py:32-171 + phase_recovery.py (RPC-ретраи без повторного входа в модель). Coordination outbox — bounded replays (2s backoff): «потерянный ответ не должен рестартовать более новый attempt» (coordination_retry.go:34-78). Гвард идентичности (HEAD e5b4cc0): при пересоздании MatrixUserID доставка durable-хэндоффов останавливается и surfaced, вместо автопереигрывания на новый аккаунт (coordination_transport.go:193-346).

**Персистентность**: НЕ в CRD-статусах — meta.json задач в объектном хранилище (`shared/tasks/{id}/meta.json`, `teams/{team}/shared/tasks/...`) с If-Match; события-зеркало `/events`; CRD-статусы несут только контейнерно-комнатные факты `[ФАКТ]`.

---

## 6. Автономные команды разработки (v1.2.9)

`[ФАКТ]` «One-click AI development squad» — Manager-скилл-процедура (plugins/teamharness/skills/manager/resource-management/SKILL.md:116-127), а не отдельный артефакт: резолвить отправителя Matrix в Human CR → назначить Team Admin; спросить `owner/repository` (валидация в CRD, types.go:532-535, resource_handler.go:801-1006); провести через secure-input UI для fine-grained GitHub-токена (никогда в чате); привязать GitHub-MCP к воркерам; `agt create team --leader-name ... --workers ...` с ролями implementation/testing/acceptance. **Независимость приёмки — структурная**: reviewer≠submitter + worker-lane, не промпт; лидер держит QA отдельно от имплементации и документацию параллельно QA при возможности (leader.md:31-33).

**GitHub-интеграция**: GitHub MCP через Higress (AGENTTEAMS_GITHUB_TOKEN); повторный Issues/PR-патруль — prompt-driven напоминания лидеру «каждый цикл проверяй bound GitHub MCP», read-only инструменты, чекпоинт последней успешной проверки (assistant_coordination.go:162-168).

**Coding CLI** `[ФАКТ]`: два уровня. (1) Воркеры-рантаймы: Codex/OpenCode/Qoder/Claude Code — полноценные Worker-образы (types.go:251; тесты codex_test.go, claudecode_test.go, qoder_test.go; opencode — экспериментальный values.yaml:338). (2) Делегирование CLI: скилл `coding-cli-management` запускает claude/gemini/qwen/**opencode** headless в workspace воркера (`opencode run --auto --dir`), с governance-флагами (--model, --allowed-tools, --approval-mode plan|yolo, --max-session-turns, --max-wall-time) и `.processing`-маркерами.

**Полный цикл Research→Spec→Implementation→Testing→Review→Acceptance→Documentation**: нет захардкоженного enum'а стадий — стадии = DAG-узлы, авторство лидера; Research/Spec — скилл-этапы плана (спеки привязываются к исходным сообщениям, inputId/relatedInputIds); Implementation/Testing — DAG-узлы на разных воркерах; Review = review_task; Acceptance = серверный complete с verified report; Documentation — узел параллельно QA. Требует внешнего: реального GitHub-токена, выбранной модели, живого LLM `[ФАКТ]`.

---

## 7. Коммуникация: Matrix

**Роли Matrix** `[ФАКТ]`: каждый воркер/менеджер — Matrix-юзер (AppService-регистрация с exclusive namespace `@.*:<domain>`; комментарий-предупреждение: as_token имперсонирует ВСЕХ локальных юзеров → AppService отключается при «existing» homeserver, appservice.go:14-28). Комнаты: personal `Worker: <name>` (power-levels: manager/admin/authority=100, worker=0; authority=лидер для командных), Team Room (менеджер НЕ приглашён — граница делегирования), Leader DM room, per-execution task-комнаты (roomflow).

**Доставка и надёжность** `[ФАКТ]`: read-receipts — кастомный event `com.agentteams.session_receipt` {received,read,completed} с SQLite-outbox у воркера; «read» публикуется ТОЛЬКО после нативного committed-input доказательства (scan_inputs по рантаймам: OpenClaw sqlite/jsonl, Hermes state.db, Codex bridge…): «упавший нативный чекпоинт не создаёт read» (agentteams_receipts.py:295). История: bounded backfill (≤50 строк/гэп, 2-мин дедлайн, Degraded-бюджеты), неподдерживаемые/зашифрованные события — карантин digest-only (worker_matrix_quarantine.go:15-39). Sync-токен персистится (sync.py:11-28) — long-poll после рестарта. Приложенные файлы — negotiation `group_steer_media` + E2EE-медиа.

**Transport или часть архитектуры?** Оба, но роль специфична: Matrix — транспорт уведомлений + поверхность видимости/аудита/HITL (комнаты = место человеческого вмешательства и наблюдения); **истина — в MinIO** (задачи CAS, coordination outbox, receipts-outbox) `[ФАКТ]`. Задание задачи идёт ЧЕРЕЗ Matrix (taskflow резолвит assignee→MXID, idempotent-retry по eventId; повторное делегирование другому = новая транзакция, taskflow.py:455-520), но durable-восстановление не зависит от доставки.

**Сравнение с альтернативами** `[ПРЕДЛОЖЕНИЕ на основе ФАКТ]`: vs внутренний EventBus — комнаты дают естественную многоканальность, human-facing UI из коробки (Element), федерацию и постоянную историю, но требуют homeserver и добавляют сетевой слой; vs прямые вызовы — асинхронность и выживание рестартов; vs общая задача-таблица — слабее для строгих состояний (AgentTeams и держит состояния в storage); vs очереди — нет retry-семантики из коробки, пришлось строить outbox поверх. **Можно ли без полного Matrix в локальной AI OS?** Да: воспроизвести концепцию «комнаты» как тонкую проекцию поверх EventBus (события `room.message`, `room.receipt` с outbox-гарантиями), оставив durable-истину в Dexie — архитектура AgentTeams это прямо допускает (контракт core не зависит от matrix-nio, core.py:7-9).

---

## 8. Skills, MCP и инструменты

`[ФАКТ]` **Формат**: SKILL.md с YAML-frontmatter (экосистема skills.sh/OpenClaw); имя = имя каталога. **Назначение**: `Worker.spec.skills` (built-in), `spec.remoteSkills` (Nacos `nacos://host:port/{ns}`, authType nacos|sts-agentteams|none, types.go:141-150); `Manager.spec.skills` («on-demand skills to enable»). **Доставка**: Manager→Worker push c валидацией, `mc mirror --overwrite --remove` exact-copy + верификация SKILL.md после зеркалирования (push-worker-skills.sh:37-63); remote — фетч из Nacos в OSS `agents/<worker>/skills/<name>/` (deployer.go:1496-1523); командный слой побеждает при конфликте имён (deployer.go:1029-1044). **Hot-reload**: без пересоздания контейнера, если рантайм репортит SkillHotReload (lifecycle_handler.go:416-422); QwenPaw ≥2.2.1 — enable/preload через собственный API воркера «без рестарта» (worker_skills.go:11-33).

**Двухэтапный скан контента** `[ФАКТ]`: скан ① при загрузке (best-effort), скан ② при материализации на воркере (обязателен, **fail-closed**); выполняется прогоном qwenpaw SkillScanner в контейнере; в K8s-режиме сканер не реализован и **запрещает назначение** (skillscan.go:1-38) — командные скиллы фактически docker-only сегодня. `[ОГОВОРКА]`

**Постоянно или динамически?** Декларативно-постоянно, доставляется динамически: spec — desired-state (реконвейрится каждый цикл), материализация — по требованию с гейтом; самообслуживания воркера НЕТ (установка опосредована Manager/Controller); discovery — обёртка `agentteams-find-skill.sh` (skills.sh | nacos), «80 000+» — маркетинговая цифра, в коде не верифицируется `[ФАКТ]`.

**MCP** `[ФАКТ]`: декларативно `MCPServer{Name,URL,Transport http|sse}` + `MCPApprovals{Tools,Mode}` на Worker/Manager/Team; трансляция в mcporter-servers.json; Bearer consumer-key инжектится ТОЛЬКО если URL-host совпадает с доверенным gateway-хостом (`IsTrustedMCPHost`, fail-closed, mcporter.go:14-70). Каталог: read-only `GET /api/v1/mcp-servers` (merge OSS-реестра `mcp-servers/<name>.json` + per-worker спеков; только identity/availability, «никогда URL-креды»; внешние URL «листуются и флагаются, никогда не применяются автоматически», mcp_handler.go:41-103). Комментарий CRD честен: «контроллер НЕ выполняет gateway-авторизацию для MCP-серверов — ответственность оператора шлюза» (types.go:115-119) `[ОГОВОРКА]`.

**Вердикт для модели общего реестра** `[ПРЕДЛОЖЕНИЕ]`: кодовая база реализует три разрозненных механизма: (1) OSS-реестры по типам артефактов, (2) CR-назначение как единственная «проводка», (3) внешний каталог через обёртку+Nacos+STS (`ai-registry`, скоупы `agentSpec/*|skill/*` — ближе всего к enterprise-реестру). Единого каталога возможностей (как в Archestra) НЕТ — поискового/discovery-слоя для инструментов в рантайме задачи нет; но двухгейтный скан и exact-copy-доставка — переносимые паттерны.

---

## 9. Безопасность и управление

`[ФАКТ]` **Границы доверия** (реализованные): Human (Matrix-SSO-токен → L1/L2/L3 через whoami, matrix_authenticator.go:17-40; TokenReview для SA-токенов) → Controller API (authorizer: L2-записи только своей команды, anti-probing 404) → Manager (свой consumer-ключ, storage `agents/*`+`manager/*`) → Team Leader (room power 100, coordination receipts) → Worker (скоупированный consumer-ключ, per-name MinIO IAM-политика, Deny на контроллерные объекты) → инструменты (mcporter-инжект только для gateway-хостов) → шлюз (реальные ключи). Плюс: MinIO IAM **Deny** на `agents/*/runtime/{runtime.yaml,state.json,matrix/*}` и task meta.json — воркер не может переписать собственную конфигурацию и статусы задач (minio_admin.go:191-314). Ревокация — consumer-модель шлюза без ротации upstream-ключей (provisioner.go:520-539). Аудит: структурная строка лога всегда + append-only дневной JSONL в storage с ETag-OCC, query-API со скоупом команды (audit.go:1-63).

**Credы**: реальные ключи только в chart-Secret (runtime-env.yaml) → шлюз; воркеры получают GatewayKey/MatrixPassword/MinIOPassword; cloud-режим — контроллер без длинноживущих ключей, credential-provider-сайдкар единственный держатель OIDC/AK-идентичности, минтит STS по требованию (credprovider/types.go:1-14).

**Слабости** (честно) `[ФАКТ]`/`[ОГОВОРКА]`: (1) изоляция воркера — «ограничивает радиус поражения, НЕ делает сторонние скиллы безопасными» (README:66) и «НЕ security-граница уровня ОС» (worker-isolation.sh:34-36); seccomp ослаблен для Codex; privileged неявных путей нет, но gVisor/Kata нет; (2) AppService namespace-риск имперсонации при shared-homeserver — документирован, режим отключается; (3) контроллер не делает MCP-авторизацию на шлюзе; (4) сканер скиллов в K8s не реализован (fail-closed); (5) helm-гейт AppService vs «Zero Configuration IM» — existing-режим ТРЕБУЕТ registrationToken/adminPassword (values.yaml:39-40) — маркетинг-упрощение. Реализованное vs рекомендованное: enforced — gateway key-auth+allowedConsumers, MinIO IAM, authorizer-матрица, Deny-стейтменты, fail-closed-скан; рекомендованное (деплой-практика) — приватная сеть, TLS на публичном origin, ограничительный AppService-regex.

---

## 10. Персистентное состояние, хранение и восстановление

`[ФАКТ]` **Разделение рантайма и идентичности** — центральный дизайн: воркер-контейнер одноразов (spec-hash-рекреация, worker_controller.go:906), а идентичность и данные живут снаружи: Matrix-аккаунт (пересоздаваемый, с гвардом идентичности при дрифте), MinIO-профиль (`agents/<name>/` workspace, скиллы, runtime.yaml от контроллера), задачи/артефакты в shared-дереве, креды в env-файлах `/data/worker-creds` или K8s-Secrets. In-place смена рантайма с переносом состояния (worker_runtime_handoff.go); сон/пробуждение сохраняет applied-hash. **Правило «не калечить при сбоях»**: транзиентная ошибка чтения OSS → инъекция конфигурации фейлится, а НЕ перезаписывает AGENTS.md/openclaw.json частичным документом («не читаемый существующий файл никогда не заменяется coordination-only документом», deployer.go, коммит 2b2aeb3).

**Бакеты/префиксы** `[ФАКТ]`: единый бакет `agentteams-storage`: `shared/{knowledge,tasks}/`, `teams/<t>/{skills,shared}/`, `agents/<name>/`, `agents/global/skills/`, `humans/<user>/{files,.trash}`, `control/coordination/{pending,completed}/`, `audit/<date>.jsonl`, `mcp-servers/`, `agentteams-config/`. Sync: mc-mirror с исключениями кредов и контроллерных конфигов (worker-file-sync.sh:20-58), manifest-порог 128; cloud — STS-обновление через контроллер (1ч, лениво).

**Восстановление/версионирование**: чекпоинты задач (§5), outbox с bounded replay, task-room архив (list/inspect/archive/restore/delete), migration-скрипты (migrate-task-hierarchy.py: legacy project JSON → главная задача+подзадачи), upgrade-флоу с kine-cold-backup и rollback (agentteams-upgrade.sh).

**Ответ для SuperAgents OS**: да — разделение «runtime-среда ↔ персистентная идентичность» напрямую переносимо на OS: Dexie-профиль агента (identity+skills+config) отделён от конкретного исполнителя (модель/провайдер/OpenCode-сессия), замена рантайма = handoff-протокол с гвардом «не перезаписывать при ошибках чтения» `[ПРЕДЛОЖЕНИЕ]`.

## 11. Observability и человеческий контроль

`[ФАКТ]` **Dashboard — отдельный репозиторий** (agentteams-group/agentteams-dashboard, ghcr-образ, порт 13000, в K8s — через `unifiedEntry.dashboardURL` / `/dashboard`); в-tree только пины версий: Makefile DASHBOARD_VERSION v1.4.1, тесты инсталлера — v1.4.3, README-News — v1.4.4 (парная к v1.2.9) — три разных цифры в репо, сами фичи Dashboard тут не верифицируются `[ОГОВОРКА]`. Возможности Dashboard (по docs/usage/dashboard.md:15-68): ассистент-диалоги с превью thinking/инструментов, команды, доска задач с pause/resume, attention-inbox (решения), asset-центр (модели/MCP/скиллы/файлы), Skill-ZIP→«дистрибуция на воркера», история проектов, чекпоинты/чаты воркеров, approvals-UI, Tracing-UI (Langfuse/AgentLoop, редакция секретов), voice-input.

**Контроллерные API наблюдения** `[ФАКТ]`: `/api/v1/traces`+`{traceId}` (OTLP→внешний Langfuse/AgentLoop, shared/lib/telemetry/at_telemetry.py, adapters per-runtime, opentelemetry 1.45.2); `/api/v1/observability/{config,test,apply}`; `/api/v1/projects/{id}/history|workflow`; attention-inbox `/api/v1/projects|teams/{id}/attention` (attention_team.go:25,103,138); task-room archive; worker-checkpoints proxy; approvals GET/PUT; coding-runs; `agt monitoring`+`agt logs` (логи контейнеров ≤1 MiB, GET-only); Prometheus: `agentteams_reconcile_{duration,total,errors_total}`, `cr_count`, http/upstream-метрики (metrics.go:148-258) + ServiceMonitor.

**Реконструкция «почему получилось/не получилось»** — да, послойно `[ФАКТ]`: история переходов задачи (seq, actor role:account) + чекпоинты + архив комнат + bounded Matrix-backfill + `scripts/export-debug-log.py` (сообщения+сессии с авто-редакцией PII). Честная оговорка доков: «отсутствие трейса — не доказательство отсутствия работы» (dashboard.md:68).

**Человеческие вмешательства**: представлены как (1) attention-записи (approval/decision/escalation) с решением, TTL-эскалацией и поглощающим frozen; (2) обычный чат/@mention в комнатах (Steer/Stop — v1.2.9: статусы `com.agentteams.execution` running/stopping/stopped/completed/failed, нативные пути на 6 харнессах, direct-conversation-control.md:33-58); (3) approvals-API воркеров. Аудит-метаданные: персистятся в JSONL + история задач; «аудируемые человеческие вмешательства» (заявка v1.2.3) — это attention/audit-события `[ФАКТ]`.

---

## 12. Аудит исходного кода (Часть 12 ТЗ)

`[ФАКТ]` **Структура**: корень = `agentteams-controller/` (Go: api/v1beta1/types.go — CRD-типы; cmd/{controller,agt}; internal/{controller,server,service,backend,matrix,oss,gateway,audit,skillscan,auth,metrics,executor,credprovider,accessresolver,agentconfig,config,initializer}; 378 _\_test.go, envtest-интеграция), `manager/` (образ+`agent/` промпты/скиллы: AGENTS.md, SOUL.md, HEARTBEAT.md, 18 skills; `src/agentteams_manager/` Python-инструменты message/taskflow/projectflow/filesync), `plugins/` (teamharness — канонический Task-протокол: mcp/server.py, lifecycle/, contracts/task-transitions.json; agentteams-matrix — runtime-нейтральное ядро; schemas/plugin.schema.json), `shared/lib/` (~45 Python/shell-файлов, инжектятся во все образы: Matrix-мосты, task_recovery, receipts, telemetry), `helm/agentteams/` (чарт 1.1.1, единственный сабчарт higress 2.2.5, CRDs), `install/` (тесты инсталлера — сам инсталлер в отдельном website-репо), `tests/` (42 номерных e2e-сценария + ~28 check-_.sh/ps1 + Python-сьюты), `examples/`, `docs/` (+zh-cn), `changelog/` (v1.0.1–v1.2.2), `blog/`, `spike/` (time-boxed эксперимент QwenPaw middleware-инъекции), `migrate/`, `hack/`.

**Ключевые реализации с file:line** (сокращённо; полный список в §19): CRD — api/v1beta1/types.go:197 (Worker), :519 (Team), :746 (Human), :944 (Manager), :1061 (Loop), :913 (ModelAccessTable). Worker-реконсилер — internal/controller/worker_controller.go:117 (Reconcile), :906 (spec-hash). Team — team_controller.go:73, :303, :933 (teamChannelPolicy — менеджер исключён из командных комнат), :833 (stale-cleanup). Задачи — internal/server/task_meta_commit.go:707-770 (таблица переходов+worker-lane), task_submit.go:100-222 (sha256/CAS), task_review.go:46-290 (reviewer≠submitter), task_complete.go:59-317 (server-owned completion), task_rework.go:29-207, execution_checkpoint.go:21-101, task_recovery.go:86-375, coordination_transport.go:193-346 (identity-drift), coordination_retry.go:17-78. Matrix — internal/matrix/client.go (TuwunelClient), appservice.go:14-56, provisioner.go:329-1051 (юзеры/комнаты/power-levels). Skills — internal/service/deployer.go:923-1023 (PushOnDemandSkills), worker_skills.go:11-33 (hot), skillscan.go (fail-closed, K8s не реализован). MCP — internal/agentconfig/mcporter.go:14-70 (trusted-host Bearer), server/mcp_handler.go:41-103 (каталог). Storage — internal/oss/minio.go, minio_admin.go:191-314 (IAM+Deny). Gateway — internal/gateway/higress.go:42-830 (consumers/AI-роуты/провайдеры). Auth — internal/auth/matrix_authenticator.go:17-40, authorizer.go. Аудит — internal/audit/audit.go:1-63. CLI — cmd/agt/ (~60 команд: task create|plan|begin|submit|review|rework|complete|cancel, project pause|resume|replan, worker wake|sleep|wait-ready, tracing, monitoring, logs, llm-preflight, prompt, skill publish, gateway, rotate). Manager-«мозг» — manager/agent/AGENTS.md:68,128-176; HEARTBEAT.md:1-192; skills/task-management/references/{worker-selection.md:5-47, finite-tasks.md:17-70}. TeamHarness — plugins/teamharness/mcp/lifecycle/transitions.py:197-248, review.py:352-433, mcp/common/constants.py:20-56, contracts/task-transitions.json:1-47.

**Тесты** `[ФАКТ]`: 378 Go-файлов (unit + envtest-интеграция: worker/team/manager/leader-election), 42 e2e-сценария через живой Matrix-API (CI-матрица 7 джоб: QwenPaw дефолт + ci:harness-* метки), 20 pytest-файлов matrix-channel (steering/receipts/E2EE/recovery), oracle-сертификация task-протокола (business_oracle.py), ~28 контрактов инсталлера (+PS1). Честно: e2e зависят от живого LLM с acknowledgement-PASS (задокументированная флакистория, tests/README.md:118-127); DeepSeek/Codex-тесты — на детерминированных fixtures, не живых моделях; нагрузочных тестов нет; K8s-покрытие тоньше embedded.

**Deployment** `[ФАКТ]`: два режима. (1) Embedded (дефолт инсталлера): ОДИН контейнер контроллера (Higress 2.2.5 all-in-one + Tuwunel 2.0.0 + MinIO + Element Web + kube-apiserver/kine + agt; supervisord-приоритеты minio 50→tuwunel 100→higress 200-600→element 650→mirror 700→controller 750; JVM -Xmx256m, GATEWAY_CONCURRENCY=2) + контейнер Manager + контейнеры Worker'ов + опц. Dashboard. (2) Helm/K8s: higress-сабчарт, Tuwunel/MinIO StatefulSet+PVC, controller Deployment; провайдер-матрица matrix tuwunel(managed|existing — existing добавлен ПОСЛЕ тега v1.2.9, коммит 835cb42), gateway higress|ai-gateway, storage minio|oss|s3; external S3-endpoints в embedded — коммит 196cffe. Sandbox/Remote — заготовка, не выставлена.

---

## 13. Версии и история разработки

`[ФАКТ]` **Линия**: v1.2.9 (2026-11-30) — актуальный стабильный релиз; HEAD e5b4cc0 (2026-12-11) — пост-релизные фиксы (#1818 durable handoffs, #1848 existing Tuwunel, #1850 worker-config preservation). **История переименований**: HiClaw (анонс 2026-02-27, «OpenClaw, evolved») → AgentTeams (v1.2.0-beta.1, жёсткое отсечение в v1.2.0); CoPaw (v1.0.4, ~1/5 памяти OpenClaw) → QwenPaw (v1.2.1, copaw — compat-алиас). **Вехи**: v1.0.9 — декларативные CRD + Nacos-маркетплейс; v1.1.0 — K8s-native control plane + Hermes + CLI (hiclaw) + сжатие образа на 1.7 ГБ; v1.1.1 — декларативный MCP (breaking); v1.1.2 — reconcile-метрики + graceful shutdown; v1.2.0-beta.1 — платформа плагинов + TeamHarness + AppService/SSO + preflight + OpenHuman preview; v1.2.0 — финальные контракты Team/Worker; v1.2.2 — доставка скиллов Manager→Worker; v1.2.3 — project-API + история + чекпоинты QwenPaw + Windows AppService-фикс; v1.2.4 — task-state history + экспериментальный DeepSeek Harness; v1.2.6 — pause/resume + attention-inbox; v1.2.7 — one-command startup, Manager переиспользует образы харнессов; v1.2.8 — runtime-диагностика, архив комнат, recovery на шести харнессах; v1.2.9 — dev-squad, native Steer, unified approvals, read-receipts, unified AGENTS.md, proactive reminders.

**Стабильно vs экспериментально vs deprecated** `[ФАКТ]`: стабильно — QwenPaw (дефолт), контроллер, TeamHarness task/v1-протокол, чекпоинты, tracing, Loop; chart-дефолт worker-рантайма — codex (values.yaml:341), но local-инсталлер — qwenpaw (легко спутать); поддерживаемые — OpenClaw (legacy, «не рекомендуется», последний совместимый v1.2.8), Hermes, OpenHuman, Claude Code; экспериментальные — DeepSeek Harness, **OpenCode** («set an explicitly built candidate», values.yaml:338-339), Qoder (только runtime-константа); deprecated — CoPaw (upgrade-gate hook в helm), Remote/Sandbox-бэкенды (не выставлены).

**Расхождения релиз-нотов ↔ кода** `[ФАКТ]`: changelog/ обрывается на v1.2.2 (v1.2.3–v1.2.9 — только GitHub-ссылки); Dashboard-версии расходятся (v1.4.1 Makefile / v1.4.3 тесты / v1.4.4 README-News); «80 000+ скиллов» и «reduces memory usage» — не верифицируются в этом репо (носятся harness-пинами #1849); в-repo нет ни install.sh, ни Dashboard-кода, ни harness-тел — всё в 8+ сателлитных репо agentteams-group.

---

## 14. Сравнение с другими платформами

⚠️ Строка AgentTeams и строка Archestra — по проверенному коду (Archestra — `[ФАКТ-прошл.сессия]`); остальные — `[НЕ ВЕРИФ.КОНКУР]]` без вскрытия их кода в этой сессии. Каждый проект занимает СВОЙ слой — они решают разные задачи.

| Критерий                       | AgentTeams `[ФАКТ]`                                | Archestra `[ФАКТ-прошл.сессия]`               | Mastra       | CrewAI           | LangGraph        | MS Agent Framework   | OpenAI Agents SDK | Pydantic AI     | OpenCode         | Hermes/OpenClaw |
| ------------------------------ | -------------------------------------------------- | --------------------------------------------- | ------------ | ---------------- | ---------------- | -------------------- | ----------------- | --------------- | ---------------- | --------------- |
| Слой                           | **control plane над рантаймами**                   | secure-платформа (proxy+MCP+runtime+RAG)      | TS-фреймворк | python-фреймворк | граф-движок      | enterprise-фреймворк | client-SDK        | typed-фреймворк | coding-CLI/агент | agent-рантаймы  |
| 1. Жизненный цикл агентов      | CRD-декларативный (создание→сон→handoff→рекреация) | БД-строки+триггеры, durable-runs              | код          | код              | код              | код                  | код               | код             | своя             | своя            |
| 2. Иерархическое делегирование | **Manager→Leader→Worker, enforced**                | LLM-делегирование depth-5, без иерархии ролей | workflow     | crew-роли        | граф             | workflows            | handoffs          | ограничено      | нет              | нет             |
| 3. Динамические команды        | **да, в рантайме через CRD+LLM**                   | нет команд                                    | нет          | частично         | нет              | нет                  | нет               | нет             | нет              | нет             |
| 4. Машина состояний задач      | **9 состояний, контракт+2 зеркала, worker-lane**   | нет задачи-машины (runs)                      | нет          | базовая          | **checkpoints**  | нет                  | нет               | нет             | нет              | нет             |
| 5. Persistent execution        | MinIO CAS + outbox                                 | Postgres+reconciler                           | workflows    | нет              | **checkpointer** | Durable              | нет               | нет             | сессии           | сессии          |
| 6. Чекпоинты/recovery          | **versioned, verify-before-continue**              | runs+transcript-продолжение                   | нет          | нет              | **сильнейшие**   | нет                  | нет               | нет             | нет              | нет             |
| 7. HITL                        | attention-записи, frozen, Steer/Stop, approvals    | ask_user+OpenAPPA-approval                    | interrupts   | human_input      | interrupts       | нет                  | нет               | нет             | approval-режимы  | ограничено      |
| 8. Skills                      | SKILL.md, 2-гейтный скан, Nacos+STS, hot-reload    | SKILL.md+digest+marketplace                   | нет          | нет              | нет              | нет                  | нет               | нет             | встроенные       | встроенные      |
| 9. MCP                         | декларативный CRD+gateway-инжект                   | **полный шлюз+реестр**                        | клиент       | клиент           | клиент           | клиент               | клиент            | клиент          | клиент           | клиент          |
| 10. Независимость рантайма     | **ядро архитектуры (9 рантаймов, handoff)**        | частично (CLI-образы в подах)                 | —            | —                | —                | —                    | —                 | —               | сам рантайм      | сами рантаймы   |
| 11. Коммуникации               | **Matrix-комнаты + receipts**                      | SSE-чат+A2A                                   | in-proc      | in-proc          | in-proc          | in-proc              | in-proc           | in-proc         | CLI/терминал     | CLI/терминал    |
| 12. Безопасность               | consumer-токены, IAM-Deny, честные оговорки        | **RBAC+OpenAPPA enterprise-grade**            | нет          | нет              | нет              | частично             | нет               | нет             | ограниченная     | ограниченная    |
| 13. Observability              | OTLP→Langfuse, Prometheus, аудит-JSONL             | **OTel+waterfall+metering**                   | базовая      | базовая          | **LangSmith**    | OTel                 | трейсы            | Logfire         | логи             | логи            |
| 14. Сложность развёртывания    | средняя+ (1 контейнер embedded)                    | средняя (Postgres обязателен)                 | низкая       | низкая           | низкая           | средняя              | низкая            | низкая          | низкая           | низкая          |
| 15. Расширяемость              | плагины+harness-контракты                          | форк (нет SDK)                                | **код**      | код              | код              | код                  | код               | код             | конфиг           | конфиг          |

**Уникальный слой AgentTeams**: единственный в выборке, кто управляет НЕ СВОИМИ агентами, а чужими рантаймами как ресурсами, с полной задачной протокольной надстройкой. Archestra сильнее в MCP/глобальном governance/observability; AgentTeams — в задаче-протоколе, иерархии и runtime-независимости; LangGraph — в шаг-чекпоинтах графа; OpenCode/Hermes/OpenClaw — сами являются теми рантаймами, которыми AgentTeams управляет `[ПРЕДЛОЖЕНИЕ-синтез]`.

---

## 15. Возможности интеграции для SuperAgents OS

Все рекомендации — в существующем стеке (Kernel→Services→Panels, EventBus, Dexie, DI, Zustand); **ни одна не требует Matrix/MinIO/K8s/серверов** — переносятся механики, не инфраструктура `[ПРЕДЛОЖЕНИЕ]`.

**A. Agent Teams** — да: Team как Dexie-сущность {id, name, members[role], leaderId, channelPolicy, lifecycle}. Механизм AgentTeams: Team CR + teamChannelPolicy + leader-скиллы (team_controller.go:933). В OS: TeamService поверх agent-management; EventBus-канал-политика «воркер команды пишет только лидеру и владельцу». Проверка: команда из 3 агентов решает задачу с изолированной дискуссией. Приоритет: **высокий**.

**B. Manager и Team Leader** — да, эволюция Assistant Service: ассистент уже координирует — добавить иерархию Manager(ассистент)→Leader(агент-координатор)→Workers. Механизм: manager/agent/worker-selection.md:5-47 (порядок: команда→свободный→создать→себя) + leader-протокол (не реализует сам, не поллит). В OS: делегирование через существующий sub-agent-механизм + leader-роль в Agent Management; разные Manager = разные проекты (Project-scoped ассистент-конфигурации). Проверка: ассистент выбирает между «передать лидеру команды» и «нанять агента» по явному дереву решений. Приоритет: **высокий**.

**C. Машина состояний задач** — самый ценный перенос `[ПРЕДЛОЖЕНИЕ]`. Проекция для OS:

```mermaid
stateDiagram-v2
    [*] --> planned: create (Manager/человек)
    planned --> prepared: подготовка (аттачменты, спека)
    prepared --> assigned: делегирование (leader/agent)
    assigned --> in_progress: begin (исполнитель)
    in_progress --> submitted: submit (sha256-артефакты)
    assigned --> in_progress: ack
    submitted --> completed: accept (reviewer≠submitter)
    submitted --> revision: reject (rework-lineage)
    prepared --> blocked: attention-стойл 2
    blocked --> frozen: стойл 3 (поглощающее)
    frozen --> in_progress: unfreeze (человеческий approval)
    planned --> cancelled: cancel (причина)
    completed --> [*]
    revision --> [*]
    cancelled --> [*]
```

Механизм: contracts/task-transitions.json + transitions.py:197-285 + worker-lane (task_meta_commit.go:754-770). В OS: TaskStateMachineService — единая таблица переходов как константа + ОДИН write-вход с EventBus-событиями `task.transition`; история (seq, actor) в Dexie; role-lane: агент-исполнитель не может записать ничего кроме in_progress/submitted. Изменения: расширить существующую задачную модель OS; verifier-агент отделён. Проверка: IllegalTransitionError на прыжке planned→submitted; acceptance требует reviewer≠submitter. Приоритет: **высокий**.

**D. Независимая верификация** — да: (1) worker-lane гарантирует «сгенерированное ≠ завершённое»; (2) reviewer≠submitter через agent-id; (3) accept с обязательным evidence-полем; (4) Testing/Review агенты OS получают роль verifier с собственным инструментарием (t-search/t-code контекстно ограничены). Механизм: review.py:432 + rejectSelfApproval (task_meta_commit.go:1025). Проверка: попытка самоприёмки отклонена; задача без верификации не переходит в completed. Приоритет: **высокий**.

**E. Общий Skills Registry** — гибрид выводов обоих исследований: реестр Archestra (search_tools/run_tool, digest, progressive loading) + дистрибуция AgentTeams (exact-copy-доставка, 2-гейтный скан, hot-reload). Механизм AgentTeams: deployer.go:923-1023 + skillscan fail-closed. В OS: назначение скилла = запись гранта, материализация по требованию, скан содержимого при активации. Приоритет: **средний** (основа уже спроектирована в отчёте по Archestra).

**F. Персистентная идентичность агента** — да: профиль агента (identity/skills/config/память) в Dexie; исполнитель (модель/провайдер/OpenCode-сессия) — сменный; handoff с гвардом «не перезаписывать при ошибках чтения» и identity-drift-гвардом для очередей доставки. Механизм: worker_runtime_handoff.go + deployer 2b2aeb3 + coordination_transport.go:193-346. Проверка: смена модели агента не теряет историю/навыки. Приоритет: **средний**.

**G. Human-in-the-loop** — attention-записи как first-class сущности: {taskId, kind: approval|decision|escalation, requestedBy, status, ttl-счётчик}; стойл-эскалация open→blocked→frozen; unfreeze только человеком; pause/resume как API над машиной задач; Steer-лента в Assistant Panel. Проверка: невостребованная attention через N тиков блокирует задачу. Приоритет: **высокий**.

**H. Графовая интеграция** — модель: узлы `Team, Agent, Task, Decision, Artifact, Skill, Run`; рёбра: `member_of(Team,Agent,role)`, `delegated(Manager→Task)`, `assigned(Task,Agent)`, `depends_on(Task,Task)`, `verified_by(Task,Agent≠executor)`, `produced(Task,Artifact)`, `raised(Task,Decision)`, `used(Agent,Skill)`. Это даёт Project Graph: команды→задачи→артефакты→решения; Topic Graph: темы спек→узлы DAG. Механизм-основа: DAG task_plan + rework-lineage + attention-история. Проверка: клик по задаче в графе показывает линию делегирования, верификатора и все rework-поколения. Приоритет: **средний**.

**Чего НЕ переносить**: embedded-моноконтейнер, MinIO, Tuwunel, Higress, Nacos, CRD/K8s — все решаемые в OS проблемы уже покрыты Dexie/EventBus/Web Crypto; перенос был бы дублированием `[ПРЕДЛОЖЕНИЕ]`.

---

## 16. Пять практических архитектурных экспериментов

1. **E1: Протокол задач в OS** (цель: строгий жизненный цикл; гипотеза: таблица переходов + единый write-вход снижают «самообман» агентов; компоненты: TaskStateMachineService, EventBus, Dexie-миграция; интерфейс: `transition(taskId, action, actor, evidence)`; события: `task.transition.valid/illegal`; данные: tasks, task_history{seq,actor,from,to}; тесты: нелегальные переходы→ошибка, самоприёмка→отказ, история монотонна; успех: 20 кейсов зелёные; сложность: **низкая**, 2-3 дня; риски: конфликт с существующими статусами — решение: legacy-статусы маппятся в 9 состояний).
2. **E2: Независимая верификация** (гипотеза: reviewer≠submitter + evidence-поле повышают качество принятых результатов; компоненты: verifier-роль в Agent Management; поток: задача→submit→verifier-агент с изолированным контекстом→accept/reject с причиной→reject порождает rework-задачу с lineage; тест: имплементатор не может сам принять; успех: A/B на 10 задачах — доля принятых с дефектами ниже; сложность: **низкая-средняя**, 3-4 дня; риски: стоимость двойного LLM-прогона — решение: верификация только для задач выше порога сложности).
3. **E3: Attention-inbox с эскалацией** (гипотеза: TTL-эскалация open→blocked→frozen исключает вечные зависания; компоненты: AttentionService, UI-лента в Assistant Panel; данные: attention{taskId,kind,requestedBy,stallCount,status}; события: тик-сканер EventBus; тест: 2 невостребованных тика→blocked, 3→frozen, unfreeze только человеком; успех: ни одной зависшей задачи >2 циклов; сложность: **низкая**, 2 дня; риски: шум — решение: пороговые и настраиваемые TTL).
4. **E4: Content-addressed артефакты + чекпоинты** (гипотеза: sha256-артефакты + versioned-чекпоинты дают восстановление после сбоя вкладки/сессии; компоненты: ArtifactStore (Dexie+BLOB, digest-ключи), checkpoint-запись в run-журнал; инварианты: версия растёт, completed-шаги не забываются, незавершённая операция требует verify; тест: kill-вкладки mid-задача→resume с последнего чекпоинта; успех: ни одного потерянного шага; сложность: **средняя**, 4-5 дней; риски: размер BLOB — решение: digest-дедупликация).
5. **E5: Комнаты-проекции EventBus** (гипотеза: «комнаты» как тонкий слой над EventBus дают human-facing наблюдаемость без Matrix; компоненты: RoomService {members, топология leader-only}, read-receipt-события по образцу agentteams_receipts (receipt только после committed-доказательства); тест: воркер команды не видит менеджерский канал; receipt не публикуется без коммита; успех: дебаты 3 агентов наблюдаемы и восстанавливаемы из лога; сложность: **средняя**, 3-4 дня; риски: дублирование EventBus-логики — решение: комнаты = только маршрутизация+история, не транспорт).
   **Требуют внешних контейнеров**: только сравнительный live-стенд AgentTeams (docker embedded, 4 ГБ RAM) для проверки гипотез E1/E2 на реальной платформе — опционально, не блокирует эксперименты.

---

## 17. Развёртывание и требования к оборудованию

`[ФАКТ]` **Официальные требования** (только как записано): 2 CPU + 4 ГБ RAM минимум, 4 ядра + 8 ГБ рекомендуется (README.md:70-72); диск 10 ГБ минимум (docs/usage/deployment/local.md:46-53); K8s-оценка «не менее 4 ядер, 8 GiB, 20 GiB» (kubernetes.md:45); Windows: Win10 1903+/Win11, **WSL2 обязателен**, Docker Desktop 4.20+, PowerShell 7+ рекомендован, «Windows в VM не поддерживается» (windows.md:48-52); per-worker память: «OpenClaw ~500 МБ, QwenPaw ~150 МБ» (windows.md:62 — док-заявка, в-repo не enforced `[ОГОВОРКА]`). **Практические оценки из конфигов** (не выдумываю, читаю): embedded JVM -Xmx256m, GATEWAY_CONCURRENCY=2, supervisord-порядок; helm requests: tuwunel 100m/256Mi, minio 250m/512Mi, controller 100m/256Mi, manager 500m/1Gi, worker 100m/256Mi. **Вывод для «скромного Windows-ПК»**: заявленный минимум 2×4 ГБ формально допускает оценку, но с Manager+2 воркерами реалистичнее 4×8 ГБ; WSL2 обязателен, VM-в-VM — нет; для спокойной оценки лучше удалённая машина с 8 ГБ. Инсталлер — в отдельном website-репо (в-repo только контракт-тесты). Сеть: наружу — только Higress-шлюз; LLM-провайдер обязательный (preflight-джоб `agt llm-preflight` в helm валидирует ключ ДО деплоя). Локально vs удалённо: embedded-режим локален (kine-SQLite вместо etcd); K8s-режим — тот же чарт на внешний кластер.

---

## 18. Итоговая рекомендация

**Стратегия A — AgentTeams как внешний слой управления рантаймами** `[ПРЕДЛОЖЕНИЕ]`: преимущества — готовый контроль-плейн с задачным протоколом и HITL из коробки, Apache-2.0, embedded-один-контейнер; недостатки — Matrix+MinIO+Higress как обязательная внешняя инфраструктура (плоское дублирование с EventBus/Dexie OS), LLM-Manager требует живого провайдера и токенов, K8s-режим с дырами (скилл-скан fail-closed нереализован); зависимости — Docker/WSL2, LLM-API; сложность интеграции — средняя (REST/agt), но модель данных чужая; владение данными — в MinIO платформы, вне OS; риски дублирования — **высокие** (свои команды+задачи против их CRD). Оценка: имеет смысл ТОЛЬКО как живой референс/песочница на одной машине.

**Стратегия B — заимствовать паттерны внутрь OS**: преимущества — протокол (машина состояний, lanes, attention, чекпоинты, content-addressing) переносим без серверов и лицензионной нагрузки, каждая идея автономно тестируема (E1–E5), сохраняется независимость и браузерная природа OS; недостатки — это ре-имплементация механик, не реюз кода (Go/Python против TS); зависимости — ноль внешних; сложность — средняя, инкрементальная; данные — полностью в Dexie OS; security — улучшается (worker-lane, verify-before-continue); дублирования — нет; поддерживаемость — высокая (каждый паттерн ~100-300 строк TS).

**Стратегия C — гибрид**: OS как когнитивно-знаков слой, AgentTeams как внешний исполнитель команд — потребует A2A-подобного моста, двойной модели задач и синхронизации двух систем записи; сложность высокая, выигрыш неочевиден до завершения B-ядра.

**Рекомендация: B** `[ПРЕДЛОЖЕНИЕ]`. Обоснование: уникальная ценность AgentTeams — не инфраструктура (она заменима EventBus/Dexie/Web Crypto), а **протокол ответственности**: разделение «исполнил/проверил/принял», терминальный revision с lineage, поглощающий frozen, чекпоинт-инварианты и identity-гварды. Это чистая механика, ложащаяся на TS без внешних зависимостей. Порядок: E1 (машина состояний) → E2 (верификация) → E3 (attention) → E4 (артефакты/чекпоинты) → E5 (комнаты) → затем TeamService (A) и графовая модель (H); live-стенд AgentTeams — опционально, для калибровки UX-решений (Dashboard-концепции доски задач и attention-inbox).

---

## 19. Таблица ссылок на исходный код

`[ФАКТ]` Пути от корня `AgentTeams/`. **CRD/Контроллер**: api/v1beta1/types.go:197 (Worker), :251 (runtime-enum), :333-370 (тома), :456-498 (статус), :519-600 (Team), :630-647 (admin/assistantRecipient), :746-908 (Human, ModelAccess), :913 (ModelAccessTable), :944-1021 (Manager), :1061 (Loop); internal/controller/worker_controller.go:117,202,657,906; worker_hot_apply.go; team_controller.go:73,303,833,933,1175; human_controller.go; manager_controller.go; manager_reconcile_welcome.go; member_reconcile.go; auto_sleep_controller.go:16-95; worker_runtime_handoff.go; app/app.go:643-740. **Задачи**: internal/server/task_meta_commit.go:707-770,777-843,1025-1092; task_create.go:27-234; task_plan.go:85-260; task_begin_cmd.go; task_submit.go:100-222; task_review.go:46-290; task_complete.go:59-317; task_rework.go:29-207; task_recovery.go:86-375; execution_checkpoint.go:21-101; coordination_outbox.go:19-20; coordination_retry.go:17-78; coordination_transport.go:193-346; coordination_phase.go:39-45; loop_handler.go:30-231; http.go (≈214 роутов, :109-125,181,371-376,607-612); attention_team.go:25,103,138; mcp_handler.go:41-103; observability_config.go:31-289. **TeamHarness**: plugins/teamharness/contracts/task-transitions.json:1-47; mcp/common/constants.py:20-56; mcp/lifecycle/transitions.py:197-248,251-285,288-338,341-497; mcp/lifecycle/review.py:352-433; mcp/server.py; mcp/lifecycle/taskflow.py:455-520; mcp/room/rooms.py; plugin.yaml; prompts/agent/leader.md:1-70; skills/manager/resource-management/SKILL.md:116-127. **Manager-агент**: manager/agent/AGENTS.md:34-109,128-176; SOUL.md; HEARTBEAT.md:1-192; skills/task-management/SKILL.md + references/worker-selection.md:5-47,finite-tasks.md:17-70; skills/task-coordination/SKILL.md:36-96; skills/coding-cli-management/SKILL.md:1-132; skills/{team,worker,human,project,mcp-server,git-delegation,model-switch,channel,observability,file-sync}-management; team-leader-agent/SOUL.md.tmpl; src/agentteams_manager/agentteams_manager/tools/{message,taskflow,projectflow,filesync}.py; README.md:12-18,90. **Matrix**: internal/matrix/client.go:366-1392; appservice.go:14-103; internal/service/provisioner.go:329-548,865-1051; worker_matrix_state.go; worker_matrix_backfill.go:12-15; worker_matrix_quarantine.go:15-39; plugins/agentteams-matrix/core/{core.py:7-9,sync.py:11-28,media.py:158-162}; contract.yaml:7-9; shared/lib/agentteams_receipts.py:16-295; shared/lib/group_matrix.py:60-226; shared/lib/qwenpaw_task_assignment.py:14-51. **Skills/MCP/Gateway/Storage**: internal/service/deployer.go:923-1023,1029-1044,1496-1555; internal/server/worker_skills.go:11-33; internal/skillscan/skillscan.go:1-38; internal/agentconfig/mcporter.go:14-70; internal/gateway/higress.go:42-830; aigateway.go:14-53; internal/oss/minio.go; minio_admin.go:191-314; internal/initializer/initializer.go:189-205; internal/executor/nacos_ai_service.go:72; nacos_credential.go:27,175; internal/credprovider/types.go:1-14; internal/accessresolver/resolver.go:340-366. **Auth/Audit/Metrics**: internal/auth/matrix_authenticator.go:17-40; authenticator.go:123; authorizer.go:232; internal/audit/audit.go:1-63; internal/metrics/metrics.go:148-258; shared/lib/telemetry/at_telemetry.py; at_runtime_adapters.py. **CLI/Deploy**: cmd/agt/ (main.go:33-53; task__.go; project_cmd.go; worker_cmd.go:32-252; tracing_query.go:18-155; monitoring.go:23-99; llm_preflight.go:79; rotate_cmd.go); cmd/controller/main.go:19-75; Dockerfile.embedded; supervisord.embedded.conf:11-126; internal/backend/{registry.go:27-37,interface.go:36-46,docker.go:1138-1213,sandbox.go}; helm/agentteams/{Chart.yaml:25-27,values.yaml:34-141,213-219,232-248,296-362,templates/{secrets/runtime-env.yaml,controller/{rbac.yaml:3-85,deployment.yaml:61-62,servicemonitor.yaml},preflight/llm-job.yaml,matrix/,storage/,element-web/,hook/legacy-copaw-upgrade-gate.yaml}}; install/{README.md:10-258,agentteams-upgrade.sh,agentteams-dashboard-tests.sh:101}; Makefile:87,915-944; .gitmodules:1-15; .github/workflows/{test-controller.yml:117-132,publish-harnesses.yml:59-157}. **Тесты**: tests/ (42 test-NN-_.sh, README.md:11-77,118-127, runtime_recovery_e2e.py, test_task_recovery*.py, task-protocol/{business_oracle.py,protocol_verdict.py}); agentteams-controller/test/integration/controller/; manager/tests/; plugins/tests/agentteams-matrix-channel/ (20 файлов); shared/tests/; spike/{test_t0_spike.py,spike-report.md}. **Docs**: docs/design/{architecture.md,k8s-native-orchestration.md,harness-integration-guide.md:10-45,direct-conversation-control.md:33-58,teamharness/project-task-runtime-design.md:31-70,team-skills.md,task-tracing-analysis.md:13,audit-events-api.md,human-file-area.md,matrix-history-recovery.md:5-17,storage-external-s3-backend.md}; docs/usage/{dashboard.md:5-68,deployment/{local.md:13-53,222,350,kubernetes.md:45-120,windows.md:48-71},runtime-diagnosis.md,runtime-logging.md,project-workflow-api.md}; changelog/v1.0.1→v1.2.2; blog/agentteams-announcement.md:1-25; README.md:25-66,70-84,98-108,194,303-308,383-390,436.

---

## 20. Первоисточники

`[ФАКТ]` **Исследованный checkout**: github.com/agentscope-ai/AgentTeams, HEAD `e5b4cc0` (2026-12-11), тег v1.2.9 (2026-11-30), Apache-2.0; клон в /home/z/my-project/repo-agentteams/AgentTeams (клон неглубокий: 50 коммитов, история до-v1.2.9 восстановлена по changelog/ + README News + blog/). **В-repo**: README.{md,zh-CN,ja-JP}.md; LICENSE; Makefile; AGENTS.md (28 КБ, гайд контрибьютора — отличать от per-agent workspace AGENTS.md); changelog/v1.0.1–v1.2.2; blog/ (анонс HiClaw 2026-02-27, релизные посты); docs/ (usage, design, development, zh-cn); vex — отсутствует; NOTICE — отсутствует. **Внешние, упомянутые кодом/доками** (в этой сессии не вскрывались): сателлитные репо agentteams-group (agentteams-dashboard, harness-{openclaw,qwenpaw,hermes,deepseek,openhuman,codex,claudecode}, agentteams-group.github.io — инсталлер); skills.sh; openappa — неприменимо; Nacos (ai-registry, sts-agentteams); Higress 2.2.5; Tuwunel 2.0.0; MinIO 20260216; Element Web 20260216; Langfuse/AgentLoop (трейсинг); Matrix-протокол; opentelemetry-sdk 1.45.2; aliyun AgentLoop. **Конкурентные строки §14** — Archestra по проверенному коду прошлой сессии (отчёт Archestra_Agent_Orchestration_Research_for_SuperAgents_OS.md), остальные `[НЕ ВЕРИФ.КОНКУР]`. Бенчмарков и цифр производительности в отчёте нет — в проверенных источниках их нет; все цифры — либо официальные док-заявки (помечены), либо конфиг-значения с file:line.

**Разграничение честности**: `[ФАКТ]` — код этой сессии; `[ОГОВОРКА]` — признания самого проекта; `[НЕ ВЕРИФ.КОНКУР]` — без проверки кода; `[ПРЕДЛОЖЕНИЕ]` — авторские рекомендации. Хarness-сабмодули (OpenClaw/QwenPaw/Hermes/DeepSeek/OpenHuman) в клоне пусты — все утверждения об их внутренностях даны только по зеркалам shared/lib/, plugins/, manager/agent/ и тестам. Ни один байт AgentTeams не модифицировался; отчёт и выводы не зависят от невскрытых сателлитных репозиториев.
