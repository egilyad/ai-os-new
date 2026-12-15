# 02 — CAPABILITIES MAP: herdr-core (реальные возможности)

Всё ниже подтверждено исходным кодом (пути — относительно herdr-core) и/или экспериментами
(E-номера = experiments/EXPERIMENT_LOG.md).

## Runtime сессий

| Возможность                            | Механизм                                          | Источник            | Проверено |
| -------------------------------------- | ------------------------------------------------- | ------------------- | --------- |
| Запуск программы/агента в PTY          | `terminal.run` / `hc run [--bg] --name N -- argv` | api/run.rs          | E4        |
| Фоновые headless-сессии                | держатся holder'ом, размер 200×120                | config.rs:61        | E1, E4    |
| Персистентность после закрытия клиента | viewer опционален                                 | server.rs, relay.rs | E1        |
| Восстановление после краша core        | holder перезапускает core                         | holder.rs:459       | E10d      |
| Kept-сессии + авторесюм (OSC 7577)     | kept.rs, resume.rs                                | [F]                 |
| Kill с эскалацией сигналов             | runtime.rs:476-515                                | E10b                |
| Дочерние сессии, outlive-parent        | parent/caller, api/run.rs:123                     | [F]                 |
| Терминал-less exec                     | machine.exec (sweep, ≤600 c)                      | exec.rs             | E10a      |
| Чтение экрана+истории                  | terminal.read (screen/history/stitched)           | [F]                 | E7b       |
| Отправка ввода                         | terminal.send (draft-guard, blocked-guard)        | input.rs            | E6        |
| Named keys / interrupt                 | terminal.keys/interrupt                           | keys.rs             | [F]       |
| Attach-стрим (байтовый)                | framed mode, channel                              | viewers.rs          | [F]       |
| Файлы                                  | file.read/write/edit (8 МБ/64 МБ caps)            | files.rs            | [F]       |
| KV-документы                           | doc.get/set (CAS, ≤1 МиБ, события doc)            | [F]                 | E3        |
| События в реальном времени             | events.subscribe (12 типов + heartbeat)           | events.rs           | E8        |
| Шаблоны запуска агентов                | templates (MD frontmatter)                        | templates.rs        | [F]       |

## Статусы агентов (OSC 7501)

state=idle|working|done|blocked|error; kind=permission|question|auth; progress 0-100; id/app/title/message.
Только самоотчёт программы; никаких эвристик по экрану. Проверено E5/E7c (idle→working→done).

## Машины/сеть

SSH-цели; `--via` произвольный транспорт (wsl.exe, fly); `--on` исполнение на удалённой машине;
Home p2p (iroh/QUIC, post-quantum). [F]

## Интерфейсы

CLI `hc` (все команды скриптабельны, JSON при пайпе, стабильные exit codes), JSON-RPC по socket,
`hc connect` (stdin/stdout мост), OpenRPC-схема (`hc schema` / `rpc.discover`). TCP — нет.

## Чего НЕТ (важно для ожиданий)

- Нет управления «агентами» как сущностями — только терминалы + их самоотчёт статуса; агент = процесс в терминале, сообщающий OSC 7501.
- Нет планировщика задач, очередей приоритетов, retry-политик для задач (только retry kept-сессий).
- Нет аутентификации/авторизации на локальном API; нет sandboxing.
- Нет API для «структуры задачи» — только текстовый ввод/вывод терминала.
- Нет метрик ресурсопотребления (CPU/RAM) терминалов.
