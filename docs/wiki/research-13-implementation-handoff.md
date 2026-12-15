<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# 13 — IMPLEMENTATION HANDOFF (пакет для Coding Agent)

> Раздел: **Планы и спецификации исследований** · Статус: documented · Теги: исследования, herdr, integration, superagents-os, roadmap

Источники: `docs/research/sources/13_IMPLEMENTATION_HANDOFF.md`

# 13 — IMPLEMENTATION HANDOFF (пакет для Coding Agent)

**Читай вместе с:** 07_SPEC.md (контракты), 09_FILE_CHANGE_PLAN.md (файлы), 08_ROADMAP.md (порядок).

## 1. Цель и обоснование
Добавить в SuperAgents OS опциональный модуль управления внешними PTY-сессиями и coding-агентами
через herdr-core. Обоснование: аудит (03) показал отсутствие в ai-os PTY/терминалов/запуска
внешних процессов (node-pty/xterm нет вообще; process-adapter — только `node` и выключен).
herdr-core — зрелый headless-runtime с публичным JSON-RPC API (39 методов, OpenRPC generation 1);
экспериментально подтверждено полное внешнее управление (18/19, experiments/).

## 2. Подтверждённые факты о herdr (кратко; полные — 01/02)
- Управление: JSON-RPC 2.0 построчно через child `hc connect` (stdin/stdout). `hc connect`
  сам автостартует core-демон. Проверено: hello, terminal.list/run/get/kill/read/send/wait,
  doc.get/set, rpc.discover, events.subscribe, exec, server.stop/start (E1–E10).
- Статусы агентов: OSC 7501 state=idle|working|done|blocked|error (+kind/progress); поля в
  terminal.get: status.state, state:'live'|'finished', reason, exit_code, turn.
- События: notifications `{"jsonrpc":"2.0","method":"event","params":{seq,type,terminal,data}}`.
- Ошибки: data.kind + exit codes (3 not_found, 9 blocked, …).
- Требование версии: hello.generation === 1; метод-сет из USES herdr-app (см. 2.1 SPEC).

## 3. Архитектурное решение
Вариант A+C+D (05): внешний runtime + адаптер в kernel + первичный use-case — терминальная
инфраструктура агентов. Схема — 06_TARGET_ARCHITECTURE.md.

## 4. Файлы ai-os, которые ИЗУЧИТЬ перед кодом (реально существующие, commit 1e96f3d)
- src/kernel/container.ts (registerFactory, null-фабрики)
- src/kernel/service-registration/helpers.ts + index.ts (паттерн фаз; последняя известная — phase111)
- src/kernel/events/event-bus.ts + event-registry.ts + registry-groups/ (паттерн групп событий)
- src/kernel/services/tool-executor.ts (реестр инструментов, permission-waterfall)
- src/kernel/services/ops/tool-approval-service.ts, tool-governance-service.ts
- src/kernel/services/browser/browser-use-service.ts + sidecar-computer-executor.ts (паттерн
  «kernel-сервис управляет внешним процессом по HTTP/stdio» — главный референс)
- src/kernel/services/sub-agent-service.ts, agent-execution-service.ts (существующие агентные
  механизмы — НЕ дублировать, см. пункт 13)
- e2e/opencode-task-cycle.spec.ts (паттерн e2e), src/components/DashboardPanel/LiveTerminalSection.tsx (что считать «терминалом» НЕ надо)
- scripts/sidecar-ctl.py (паттерн управления sidecar-процессом)

## 5. Новые файлы — см. 09_FILE_CHANGE_PLAN.md (полный список с ролями).
## 6. Изменения существующих — там же; строго аддитивно.
## 7. Контракты/события/структуры — 07_SPEC.md разделы 2.1–2.5.
## 8. Последовательность — этапы 0–7 из 08_IMPLEMENTATION_ROADMAP.md; этапы 0–3 безопасны, 4+ с approval.
## 9. Обработка ошибок — 07_SPEC.md раздел 3.
## 10. Безопасность — 07_SPEC.md раздел 4 (approval на всё execute; HC_SESSION=superagents;
     allowlist; file.*/machine.*/home.* не экспортировать; «hc = shell от имени пользователя»).
## 11. Тесты — 10_TEST_PLAN.md (unit: мок-процесс; интеграционные: сценарии T1–T6 = наши E-эксперименты;
     e2e: по образцу opencode-task-cycle).
## 12. Критерии приёмки — 11_ACCEPTANCE_CRITERIA.md (12 пунктов, включая деградацию без hc).
## 13. НЕЛЬЗЯ менять: EventBus/DI/фазы, AGEMS-стейт-машину, OrchestrationService/SubAgentService
     (агентные LLM-механизмы не заменяются herdr'ом — он только терминальная инфраструктура),
     debate-runtime, wiki-brain, sync-server. Интеграция обязана отключаться без следа.
## 14. Честные оговорки: точные имена последней фазы регистрации и структура route-registry
     сверить с кодом на момент старта (аудит 2026-11-25 мог устареть); имена ВСЕХ herdr-методов
     брать из schema/hc.openrpc.json установленной версии (rpc.discover), не из памяти.
     E9b (blocked-refusal) — code-verified, не sandbox-verified; Windows не проверена нами вживую.

---

## Связанные материалы

- [Herdr: серия интеграции рантайма](./research-hub-herdr.md)
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md)

[← Все материалы](./README.md)
