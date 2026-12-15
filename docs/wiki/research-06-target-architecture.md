<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# 06 — TARGET ARCHITECTURE (предлагаемая)

> Раздел: **Планы и спецификации исследований** · Статус: documented · Теги: исследования, herdr, integration, superagents-os

Источники: `docs/research/sources/06_TARGET_ARCHITECTURE.md`

# 06 — TARGET ARCHITECTURE (предлагаемая)

## Общая схема (только реальное; полная спецификация в 07_SPEC)

```
SuperAgents OS (browser kernel + node sync-server)
├── UI Panels: TerminalsPanel (new), Agent Sessions view (extend)
├── Kernel services (new phase, e.g. phase112-herdr):
│   ├── HerdrRuntimeService     — lifecycle внешнего процесса `hc` (spawn/health/stop)
│   ├── HerdrClientService      — JSON-RPC через `hc connect` (child_process, line protocol)
│   ├── HerdrSessionService     — CRUD сессий, маппинг terminal ↔ ai-os agent/task
│   ├── HerdrEventBridge        — events.subscribe → EventBus (herdr:* события)
│   └── HerdrToolsService       — t-terminal инструменты для LLM-циклов + permission wiring
└── server/herdr-sidecar.mjs (optional, mirrors browser-sidecar pattern)
        │ spawn `hc connect` (autostarts core daemon)
        ▼
   herdr-core (hc) ── holder ── PTY sessions (claude/codex/shell/…)
```

## Связь
- **Команды**: kernel → HerdrClientService → JSON-RPC (terminal.run/send/wait/read/kill…).
- **События**: HerdrEventBridge слушает events.subscribe-стрим → нормализует в
  `herdr.session.status/finished/…` на EventBus → панели/сторы подписываются как обычно.
- **Состояния**: маппинг `terminal.status.state (idle/working/done/blocked/error)` →
  lifecycle ai-os-агента; `blocked` → запрос подтверждения (AgemsApprovalService);
  сессии-сироты (созданные вне ai-os) видны через terminal.list, не трогаются.
- **Ошибки**: стабильные kinds herdr (not_found/blocked/…) → доменные ошибки ai-os;
  реконнект `hc connect` с backoff; смерть core → автостарт (поведение самого hc).
- **Процессы**: sidecar-менеджмент по образцу scripts/sidecar-ctl.py + run-dev.mjs;
  изоляция HC_SESSION=superagents (отдельный state-каталог от пользовательского Herdr, если тот есть).
- **Безопасность**: каждый инструмент чтения (ls/get/read/events) — разрешение чтения;
  выполнение (run/send/exec/kill/file.*) — через tool-pipeline + approval (уже существующие
  механизмы ai-os); allowlist команд на первом этапе; никаких «тихих» spawn.

## Совместимость с принципами ai-os
Kernel→Services→Panels (сервисы в kernel, панели — тонкие), EventBus — шина (мост herdr→EventBus),
DI lazy registerFactory (новая фаза регистрации), модульность (интеграция = опциональная фаза;
отключение = отсутствие сервиса без последствий), разделение чтения/выполнения (read-only
инструменты vs execute-инструменты с approval).

---

## Связанные материалы

- [Herdr: серия интеграции рантайма](./research-hub-herdr.md)
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md)

[← Все материалы](./README.md)
