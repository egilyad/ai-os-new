<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# 00 — OVERVIEW: Herdr (технологическая карточка-обзор)

> Раздел: **Исследования и технологии** · Статус: documented · Теги: исследования, herdr, integration, superagents-os

Источники: `docs/research/sources/00_OVERVIEW.md`

# 00 — OVERVIEW: Herdr (технологическая карточка-обзор)

**Дата исследования:** 2026-12-05 · **Статус:** завершено (аудит кода + sandbox-эксперименты)

## Что такое Herdr

Herdr — это экосистема из двух продуктов для запуска coding-агентов в персистентных терминалах:

| Компонент | Что это | Язык | Версия/commit | Лицензия |
|---|---|---|---|---|
| **herdr-core** (`hc`) | Headless-рантайм: демон, который владеет PTY-сессиями, переживает отключения и управляется по JSON-RPC | Rust 98% | 0.1.23, commit `e7e842e` (2026-12-05) | Apache-2.0 |
| **herdr-app** | Нативный GUI-клиент (GPUI, экосистема Zed) —spaces/tabs/panes, моды на QuickJS | Rust 85% + JS/TS | 0.1.20, commit `a5b0c75` (2026-12-04) | Apache-2.0 |

Ключевой факт архитектуры: **herdr-app не встраивает herdr-core** — он подключается к нему как
любой внешний клиент через публичный JSON-RPC API (`hc connect`, 14 методов + events + attach).
Это напрямую доказывает: любой другой «клиент» (например, SuperAgents OS) может управлять
herdr-core без herdr-app. [Источники: herdr-app/src/hc.rs (`Core::connect`, `USES`), herdr-app/src/core_bin.rs, herdr-core/schema/README.md]

## Ключевые возможности herdr-core (подтверждено кодом и экспериментами)

1. **Персистентные PTY-сессии**: программы живут в отдельном процессе-«holder», переживают
   краш/рестарт core, отключение клиента, закрытие UI. Recovery «kept»-сессий + протокол
   OSC 7577 (программа сама сообщает, как её перезапустить).
2. **39 JSON-RPC методов** (OpenRPC-схема, protocol generation 1, «API only grows»):
   `terminal.run/list/get/kill/read/send/wait/keys/interrupt/attach/put`, `machine.exec`,
   `file.read/write/edit`, `doc.get/set` (KV-хранилище с optimistic concurrency),
   `events.subscribe`, `machine.*`, `home.*`, `server.*`, `rpc.discover`.
3. **OSC 7501 Program Status Protocol**: агент в терминале сам сообщает состояние
   (`idle/working/done/blocked/error`, kind `permission/question/auth`, progress 0–100).
   Никакого скрейпинга экрана и распознавания «брендов» агентов.
4. **Агент-к-агенту**: родительская сессия (`$HC_TERMINAL_ID`) запускает детей (`parent`,
   `hc run --outlive-parent`), дети отвечают `hc send <parent>`; notes с тегами `<hc from=...>`;
   `hc wait --children any|all`.
5. **Мульти-машины**: SSH-цели и произвольные транспорты `--via` (`wsl.exe`, `fly ssh console`);
   «Home» — p2p-сеть на iroh/QUIC. Запуск агентов на удалённых машинах с зеркалированием состояния.
6. **Windows — первоклассная платформа**: ConPTY (+ собственный conpty.dll, т.к. системный теряет
   input-последовательности), Job Objects, named pipes, 811 строк e2e-тестов, релиз windows-x86_64.
7. **Headless by design**: демон без UI, headless-размер терминала 200×120, `--json` на всех командах.

## Экспериментальная верификация (Linux sandbox)

18/19 проверок прошли на реальном бинарнике 0.1.23: headless-запуск, JSON-RPC через `hc connect`,
создание сессии, статус через OSC 7501 (idle→working→done), отправка задачи, ожидание, чтение
результата, события, обработка ошибок, kill, lifecycle демона. Подробно: `experiments/EXPERIMENT_LOG.md`.

## Ключевые ограничения

- **Нет аутентификации** на локальном API: граница доверия = учётная запись ОС (docs/security.md).
  Любой процесс пользователя может управлять всеми терминалами.
- **API в статусе preview** (0.x, generation 1); проект молодой (активная разработка с ~окт 2026,
  релизы ~3 раза в неделю, основной мейнтейнер один).
- Сборка из исходников требует Rust 1.95 + Zig 0.16 + submodule Ghostty (prebuilt-бинарники снимают проблему).
- Дистрибутив Windows: per-user PowerShell-инсталлятор без криптографической подписи (только SHA-256 checksum).

## Вердикт одной строкой

Herdr-core — это готовый **внешний runtime для терминальных сессий и coding-агентов** с публичным,
документированным, версионируемым API; SuperAgents OS не имеет ни PTY, ни управления внешними
процессами — интеграция через адаптер (вариант C+D) закрывает реальный пробел.
Подробнее: `05_INTEGRATION_ANALYSIS.md`, `13_IMPLEMENTATION_HANDOFF.md`.

---

## Связанные материалы

- [Herdr: серия интеграции рантайма](./research-hub-herdr.md)
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md)

[← Все материалы](./README.md)
