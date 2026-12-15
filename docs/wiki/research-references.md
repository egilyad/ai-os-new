<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# References (все проверены 2026-12-05)

> Раздел: **Исследования и технологии** · Статус: documented · Теги: исследования, herdr, integration, superagents-os

Источники: `docs/research/sources/REFERENCES.md`

# References (все проверены 2026-12-05)

## Основные
- https://herdr.dev/ — сайт продукта (Herdr 2 desktop app)
- https://github.com/herdrdev/herdr-core — core (Rust); клон commit e7e842e, v0.1.23, Apache-2.0, 1.1k stars
- https://github.com/herdrdev/herdr-app — app (GPUI); клон commit a5b0c75, v0.1.20, Apache-2.0, 3.9k stars
- https://herdr.dev/tui/docs/agent-automation/ — документация TUI «Herdr 1.x»; ВНИМАНИЕ: команды
  (`herdr workspace create`, `agent start`, …) не существуют в публичных репозиториях — источник
  считать описанием недоступного продукта, не контрактом.
- https://github.com/egilyad/ai-os — 404 (приватен/удалён)
- https://github.com/egilyad/ai-os-new — фактический SuperAgents OS; клон commit 1e96f3d, v4.5.0, 2026-11-25

## Ключевые файлы исходников (цитируются в досье)
### herdr-core
- crates/herdr-core/src/{server.rs, holder.rs, client.rs, api/run.rs, status.rs, events.rs, kept.rs, resume.rs, exec.rs, input.rs, notes.rs, templates.rs, machines.rs, rpc.rs}
- crates/herdr-core/src/platform/windows_pty.rs (ConPTY + свой conpty.dll), windows_exec.rs (Job Objects)
- schema/hc.openrpc.json (39 методов), schema/README.md (connecting/framed/events/status)
- docs/security.md (модель доверия: OS-аккаунт; без аутентификации), README.md, AGENTS.md, SKILL.md
### herdr-app
- src/hc.rs (Core::connect: spawn `hc connect`, GENERATION=1, USES=9 методов — доказательство клиентского паттерна)
- src/core_bin.rs (поиск/установка hc), src/mirror_sync.rs (doc «herdr-app» CAS), defaults/AGENTS.md
### ai-os-new
- src/kernel/{container.ts, kernel.ts, bootstrap.ts, events/event-bus.ts, events/event-registry.ts}
- src/kernel/services/{agent-runtime/agent-runtime.ts, orchestrator/orchestrator-service.ts,
  sub-agent-service.ts, tool-executor.ts, ops/tool-approval-service.ts,
  browser/browser-use-service.ts, computer/sidecar-computer-executor.ts}
- server/{adapters.mjs (process-adapter node-only), code-runner-sidecar.mjs (unwired), sync-server.mjs}
- cli/tasks-mcp-server.mjs, e2e/opencode-task-cycle.spec.ts, docs/arhive-research/…/SPEC_01-12, PREP_00-02

## Релизы/дистрибутив (проверено curl)
- https://releases.herdr.dev/core/latest.json — v0.1.23, generation 1, 5 целей (linux x64/a64,
  macos x64/a64, windows x86_64) + SHA-256 (совпал при скачивании — эксперимент E0)
- https://releases.herdr.dev/core/install.sh (Linux/macOS; Windows — install.ps1 по README)

---

## Связанные материалы

- [Herdr: серия интеграции рантайма](./research-hub-herdr.md)
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md)

[← Все материалы](./README.md)
