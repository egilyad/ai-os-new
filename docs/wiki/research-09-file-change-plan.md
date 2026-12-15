<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# 09 — FILE CHANGE PLAN (предполагаемые изменения SuperAgents OS)

> Раздел: **Планы и спецификации исследований** · Статус: documented · Теги: исследования, herdr, integration, superagents-os, roadmap

Источники: `docs/research/sources/09_FILE_CHANGE_PLAN.md`

# 09 — FILE CHANGE PLAN (предполагаемые изменения SuperAgents OS)

Все пути — относительно корня ai-os-new. Новые файлы помечены [NEW]; изменения существующих —
минимальные точки встраивания (существующие интерфейсы подтверждены аудитом commit 1e96f3d).

## Новые файлы
```
src/kernel/contracts/herdr/           [NEW] типы: HerdrClient, HerdrTerminal, HerdrNotification,
                                                HerdrMethod union (из OpenRPC v0.1.23)
src/kernel/services/herdr/herdr-client-service.ts        [NEW] JSON-RPC over `hc connect`
src/kernel/services/herdr/herdr-event-bridge.ts          [NEW] events.subscribe → EventBus
src/kernel/services/herdr/herdr-session-service.ts       [NEW] маппинг terminal ↔ agent/task
src/kernel/services/herdr/herdr-tools.ts                 [NEW] t-herdr-* инструменты
src/kernel/service-registration/phase112-herdr.ts        [NEW] registerFactory-фаза (номер уточнить
                                                        по последней существующей фазе на момент impl)
src/kernel/events/registry-groups/herdr-events.ts        [NEW] herdr:* имена событий + Zod-схемы
src/components/TerminalsPanel/                            [NEW] панель сессий
scripts/vendor-herdr.mjs                                  [NEW] загрузка бинарника hc по SHA-256
e2e/herdr-session-cycle.spec.ts                           [NEW] e2e по образцу opencode-task-cycle.spec.ts
```
## Изменения существующих (точки встраивания, подтверждённые кодом)
```
src/kernel/service-registration/index.ts      — регистрация новой фазы (паттерн phase0…phase111)
src/kernel/events/event-registry.ts           — реэкспорт группы herdr-событий (паттерн registry-groups/)
src/kernel/services/tool-executor.ts          — регистрация t-herdr-* в реестре инструментов
src/kernel/services/ops/tool-approval-service.ts — правила approval для execute-инструментов
src/routes.tsx / route-registry-*.ts(x)       — маршрут панели Terminals (ленивый, как остальные)
package.json                                   — script "vendor:herdr"; НЕ добавлять зависимости
                                               (node-pty/xterm не нужны — весь PTY в hc)
```
## Что НЕ трогаем
OrchestrationService, SubAgentService, debate-runtime, wiki-brain, memory, mcp-service,
AGEMS-стейт-машина, sync-server (sidecar остаётся опциональным и выносится в server/ только если
понадобится attach-стрим на этапе 7).

ПРИМЕЧАНИЕ: точное имя последней фазы и структура route-registry на момент реализации сверить с
актуальным кодом (аудит от 2026-11-25); ничего не выдумывать — см. 13_IMPLEMENTATION_HANDOFF.

---

## Связанные материалы

- [Herdr: серия интеграции рантайма](./research-hub-herdr.md)
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md)

[← Все материалы](./README.md)
