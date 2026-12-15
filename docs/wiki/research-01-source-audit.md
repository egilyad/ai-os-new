<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# 01 — SOURCE AUDIT: Herdr (herdr-core + herdr-app)

> Раздел: **Аудиты проекта** · Статус: documented · Теги: исследования, herdr, integration, superagents-os, project-audit

Источники: `docs/research/sources/01_SOURCE_AUDIT.md`

# 01 — SOURCE AUDIT: Herdr (herdr-core + herdr-app)

Дата: 2026-12-05. Метод: клонирование репозиториев, чтение исходного кода (не только README),
плюс эксперименты на реальном бинарнике (см. experiments/).
Обозначения: [F] = факт из кода; [I] = вывод из анализа; [U] = неизвестно.

## 1. herdr-core (commit e7e842e, v0.1.23, Rust, Apache-2.0)

### Архитектура: три процесса
- **core** (`server::serve`, `crates/herdr-core/src/server.rs:59-129`): демон на Unix socket /
  Windows named pipe; владеет состоянием (реестр терминалов, экраны, события, машины).
- **holder** (`holder.rs:92-133`): отдельный процесс, родитель всех PTY; переживает краш core и
  **перезапускает его сам** (`supervise`, holder.rs:459-486); хранит ~1 МБ хвоста вывода на терминал.
- **client** (`hc` CLI): одно соединение на команду; автостартует core при отсутствии
  (`client.rs:77-99 connect_or_start`).

### Жизненный цикл сессии [F]
`terminal.run` → валидация → `Core::ensure_holder` (spawn `hc hold`) → `Registry::create`
(terminals.rs:246-324) → экран ghostty-vt → env (HC_TERMINAL_ID, HC_SCOPE, HC_TERMINAL_SOCKET) →
SPAWN-фрейм holder'у → PTY spawn (Unix openpty / Windows ConPTY) → OUTPUT-фреймы → core ведёт
VT-экран, парсит OSC 7501, трекает foreground-процесс. Завершение: reap → EXITED → reason
(`exited/killed/server_stop/host_shutdown/holder_lost/stopped_by_restart/signaled`) → снимок
экрана → события `finished`/`lost` → note родителю. Kill: SIGHUP(500ms)→SIGTERM(500ms)→SIGKILL(2s).

### Kept-сессии и resume [F]
`--keep`/`terminal.keep`: терминал восстанавливается на месте после потери (holder death, core stop,
reboot) — запускается свежий shell (команда НЕ перезапускается), ЛИБО программа сама оставляет
recipe по OSC 7577 (argv+cwd, HMAC-токен на PTY) → реланч через `hc __resume`. Retry backoff
1.5→3→6→12→30→60 c. Персистентность: `$XDG_STATE_HOME/herdr-core/<session>/` (Windows
`%LOCALAPPDATA%\herdr-core\<session>\`): terminals.json, core.json, machines.json, docs.json,
screens/*.snap. `HC_SESSION` даёт изолированные инстансы core. Обновление бинарника не убивает
терминалы (handover, runtime.rs:585-620) — подтверждается CI-джобой upgrade-from-last-release.

### RPC API (главное для интеграции) [F]
- Транспорт: JSON-RPC 2.0 построчно по Unix socket/named pipe; `hello {framed:true}` включает
  framed-режим (attach-стримы, чанковые put). `hc connect` — тот же протокол через stdin/stdout
  (для `ssh box hc connect`). TCP-листенера нет.
- **39 методов** (schema/hc.openrpc.json; `rpc.discover` возвращает схему из живого core —
  проверено экспериментом E3): hello; server.status/stop/restart; terminal.run/list/get/kill/rm/
  keep/label/read/send/wait/keys/interrupt/attach/put(+chunked); machine.exec/add/list/connect/
  rename/rm; file.read/write/edit; doc.get/set; events.subscribe; home.*; templates.list;
  rpc.discover.
- Стабильные error kinds (rpc.rs:6-70) с кодами выхода: usage=2, not_found=3, machine_unknown=4,
  unavailable=5, invalid_params=6, needs_target=7, config=8, blocked=9, status_mismatch=10,
  finished=11, cancelled=130. [F, E9a подтверждён]
- Совместимость: «preview (generation 1)», «The API only grows», released.openrpc.json + тест,
  падающий на breaking change.
- terminal.read → {text, complete, how: screen|history|stitched}; terminal.send → paste+Enter с
  защитой черновика человека (~3 c тишины), отказ при status=blocked без force, compare-and-send
  `--if idle|working`; terminal.wait — событийный, без поллинга (children any|all, output-match,
  timeout как check-in); machine.exec — terminal-less exec (≤600 c, ≤16 параллельно, sweep всего
  запущенного); doc.get/set — KV ≤1 МиБ с optimistic concurrency + события `doc` — готовый
  стор для оркестратора [E3 проверено: doc.set/doc.get roundtrip].

### OSC 7501 (Program Status Protocol) [F]
Формат: `ESC ]7501; state=idle|working|done|blocked|error [;kind=permission|question|auth]
[;progress=0-100] [;id=...] [;app=...] [;title=...] [;message=...] ST`. Парсинг в vendored
ghostty-vt (`on_program_status`), применение в `status.rs:98-127`. Состояния агента не
угадываются по экрану; turn-счётчик инкрементируется при каждом уходе из working. Запрос
`OSC 7501;?` — core отвечает. [Эксперимент E5/E7c: idle→working→done отслежено end-to-end]

### События [F, E8]
`events.subscribe {terminal?, children_of?, labels[], docs[]}` → snapshot {seq, terminals[]} +
упорядоченные notification-строки; типы: created/lost/restarted/keep/finished/removed/status/
turn/title/labels/size/foreground/doc + heartbeat 15 c + missed-ресинк.

### Машины и Home [F]
machine.add: SSH-цель или `--via <любая команда-транспорт>`; `terminal.run --on`,
`machine.exec --on`, `file.* --on` исполняются на удалённой машине; зеркалирование удалённых
терминалов в локальный state. Home: отдельный сервис, p2p на iroh 1.5 (QUIC, post-quantum
X25519MLKEM768), приватный порт 7501/TCP+QUIC, инвайты одноразовые, политики inbound/outbound.

### Безопасность [F, docs/security.md]
Локальный API **без аутентификации**: «Anyone who can connect to its API can run commands, read
and change files, and control its terminals»; доверие = учётная запись ОС (socket dir 0700;
Windows named pipe + integrity label). Core не sandbox и не permission-broker. Для интеграции:
каждый вызов hc = shell от имени пользователя; подтверждения опасных действий должны жить на
стороне SuperAgents OS (у неё уже есть AgemsApprovalService / tool-approval-service).

### Windows [F]
Первый класс: platform/windows*.rs (877+388+204 строк и др.), ConPTY через CreatePseudoConsole
+ собственный conpty.dll («Windows' own drops input escape sequences»), Job Objects для sweep,
tests/windows.rs (811 строк, реальные cmd/PowerShell e2e), CI windows-2022, релиз windows-x86_64.

### Зрелость [F]
427 пакетов в Cargo.lock; 56 696 строк Rust; 811 тест-функций;(suite'ы m0–m7, keep, resume, exec,
files, machines, remote, reconnect, persistence, stitch, upgrade, home/*, windows); cargo-deny
(RustSec + лицензии); THIRD-PARTY-NOTICES 4.1 МБ. Релизы: 0.1.22 (2026-11-22), 0.1.23 (2026-12-01)
— активная разработка одним мейнтейнером (Can/ogulcancelik) + комьюнити PR. herdr-core 1.1k звёзд.

## 2. herdr-app (commit a5b0c75, v0.1.20)

### Стек и связь с core [F]
GPUI (Zed) GPU-рендеринг; QuickJS-JIT для модов (crates/herdr-shell, 84 580 строк); ghostty-vt
через crates/ghostty-sys; сборка Rust 1.95 + Zig 0.16. **herdr-core не является зависимостью** —
app находит бинарник `hc`, спавнит `hc connect` и говорит по публичному протоколу
(src/hc.rs:367-493 Core::connect; USES = 9 обязательных методов: terminal.run/list/kill/label/
attach/keep, doc.get/set, events.subscribe). Версионные ворота: GENERATION=1, core ≥ 0.1.11
(distribution/core-version). Установка core при отсутствии: официальный install.sh/install.ps1
через releases.herdr.dev.

### Что значит для интеграции [I]
App сам и есть «референс-клиент» — доказательство, что клиентская часть интеграции SuperAgents OS
не требует ничего приватного. Window-state app хранит в core через публичный doc «herdr-app»
(CAS); чужие терминалы «усыновляются» публичными label'ами `herdr.space=<id>`/`herdr.tab=<id>`.
Телефонное приложение — третий клиент того же API (CHANGELOG).

### Моды/лейауты [F]
Моды = доверенный JS (QuickJS) с полным API `herdr` (spaces/agents/terminals/run/exec/hc/fs),
hot-reload; лейауты = JSON-деревья (block/row/column/stack). 24 мода + 3 лейаута в поставке;
API залочен двумя гейтами (tests/api_lock.rs + api/released/). Счётчики «902 мода/452 лейаута» —
числа с сайта herdr.dev, в репозиториях не подтверждаются [U].

### Дисклеймер по CLI из ТЗ [F]
Команды вида `herdr workspace create`, `pane send-text`, `agent start/prompt/wait/get/rename`
**не существуют** ни в herdr-core, ни в herdr-app (проверен весь код обоих репозиториев).
Реальные пространства имён: `hc <run|send|wait|read|...>` (herdr-core) и `herdr-app do
<space.new|tab.new|pane.split|...>` (app). Документация herdr.dev/tui/docs/agent-automation/
описывает, вероятно, TUI-продукт «Herdr 1.x», чей исходный код публично недоступен [U] —
для интеграции эти команды использовать нельзя, опираться только на `hc` CLI и OpenRPC-схему.

## 3. Сводка проверяемых артефактов

| Утверждение | Источник | Статус |
|---|---|---|
| Headless-демон, внешнее управление | server.rs, client.rs + эксперименты E1–E8 | [F] |
| 39 методов JSON-RPC + OpenRPC | schema/hc.openrpc.json + E3 rpc.discover | [F] |
| OSC 7501 статусы агентов | status.rs, ghostty-vt + E5/E7c | [F] |
| Сессии переживают рестарт core | holder.rs, tests/keep.rs, upgrade-джоба CI | [F] (sandbox: kill/stop/start — E10) |
| Windows/ConPTY первый класс | platform/windows_pty.rs, tests/windows.rs | [F] (sandbox-тест — нет, Linux-only) |
| Нет локальной аутентификации | docs/security.md | [F] |
| Любой клиент может заменить herdr-app | src/hc.rs app (сам — чистый клиент) | [F] |

---

## Связанные материалы

- [Herdr: серия интеграции рантайма](./research-hub-herdr.md)
- [Аудиты SuperAgents OS и состояние проекта](./research-hub-project-audits.md)
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md)

[← Все материалы](./README.md)
