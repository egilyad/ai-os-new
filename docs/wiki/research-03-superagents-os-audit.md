<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# 03 — SUPERAGENTS OS AUDIT (ai-os-new v4.5.0, commit 1e96f3d, 2026-11-25)

> Раздел: **Аудиты проекта** · Статус: documented · Теги: исследования, herdr, integration, superagents-os, project-audit

Источники: `docs/research/sources/03_SUPERAGENTS_OS_AUDIT.md`

# 03 — SUPERAGENTS OS AUDIT (ai-os-new v4.5.0, commit 1e96f3d, 2026-11-25)

Репозиторий: github.com/egilyad/ai-os-new (старый `egilyad/ai-os` → 404; найден как единственный
публичный репо профиля «ai os multiagents local»). Аудит по исходному коду, не по README.

## Слои
- **Kernel → Services → Panels** (src/kernel/contracts — 364 контракта; src/kernel/services — 885 файлов):
  `SystemKernel` (kernel.ts) — провайдер-репутации/SLA; `Container` (container.ts) с ленивыми
  `registerFactory`, override, dependency-graph; регистрация фазами (service-registration/phase0…phase111);
  bootstrap.ts + runtime.ts (RuntimeManager).
- **EventBus** (events/event-bus.ts, 549 строк): in-process pub/sub, Zod-валидация, backpressure,
  dead-letter; event-registry.ts (581 событие). Только внутри браузерного контекста.
- **Состояние**: Dexie (IndexedDB) — основное хранилище; Zustand (44 stores) — UI.
- **server/**: plain-node sidecars — sync-server.mjs (HTTP :3001 + WS/SSE, токен SYNC_SECRET),
  code-runner-sidecar (:3102, **не подключён к продукту**), browser-sidecar (:3100, подключён),
  tasks-router, heartbeat-loop, adapters.mjs (process-adapter: только `node`, ВЫКЛ по умолчанию).
- **cli/**: superagents.mjs (ops), tasks-mcp-server.mjs (stdio MCP для внешних агентов — AGEMS board).

## Agent Runtime / Orchestration (существующее)
- AgentRuntime (services/agent-runtime/agent-runtime.ts) на runToolLoop; фассады Crew/Council/Forum.
- OrchestrationService (orchestrator/orchestrator-service.ts): LLM-DAG планирование, MAX_CONCURRENCY=3,
  отмена, история, метрики; + старый orchestration-service.ts (ExecutionQueue).
- SubAgentService (sub-agent-service.ts): LLM-субагенты, ≤16 параллельно, изолированный cacheScope.
- AgentService (agent-service.ts): топологии, spawn, lifecycle-переходы (Dexie-строки, НЕ процессы).
- LLM: src/llm/ (27 провайдеров, декораторы circuit-breaker/retry/fallback/cache) + llm-bridge/
  (llm-task-executor.ts: Crew/Council/Graph/Frontier/Persona адаптеры).

## Debates/Council/Forum/Room
debate-runtime/ (277 файлов): DebateEngine, DebateOrchestrator, per-participant LLM executor с
бюджетами; council/ поверх debate-runtime; forum-service; RoomPanel — invocation UI.

## Wiki-Brain / память / графы
wiki-brain/ (+ встроенный MCP-сервер), memory/ (episodic/semantic/procedural/…+MCP), project-graph/,
graph/ + панели UniversalGraph/GraphStudio (@xyflow, vis-network).

## Tools/Skills/MCP
ToolService (tool-executor.ts): 10 встроенных инструментов (t-code — AST-sandbox JS, t-web,
t-mcp, workspace_file_* на Dexie…), permission-waterfall (tool-pipeline + permission-middleware),
approval-сервисы. MCP: mcp-service.ts (клиент удалённых + in-process local servers), skills —
SKILL.md (Hermes-формат), sync-agent-skills.

## КРИТИЧЕСКИЙ РАЗДЕЛ: внешние процессы/терминалы — чего НЕТ
Полный grep spawn/exec/child_process/node-pty/xterm/terminal по src/server/cli:
1. **PTY/интерактивные терминалы — ОТСУТСТВУЮТ** (node-pty/xterm не в зависимостях вообще).
2. **Долгоживущие внешние процессы — ОТСУТСТВУЮТ** (все существующие пути: таймауты 60-120 c,
   SIGKILL, интерактивные команды в blocklist — vim, tail -f, top).
3. **Запуск внешних coding-агентов (claude/codex CLI) — ОТСУТСТВУЕТ**; паттерн инверсный:
   внешний агент (OpenCode) подключается сам через tasks-mcp-server + /api/tasks.
4. **Единственные child_process в рантайме**: adapters.mjs process-adapter (только `node`,
   ADAPTERS_ALLOW_PROCESS=1, выкл) и code-runner-sidecar (только `node`, не подключён к UI).
5. LiveTerminalSection.tsx — «терминал» = список внутренних событий EventBus, не процессов.
6. Computer-use: LLM печатает в браузерную страницу через sidecar, с HITL-approval шлюзом.

Вывод: пробел реален — управление терминальными сессиями и внешними процессами как класс
возможностей в SuperAgents OS отсутствует by design (security-hardened); это именно поверхность,
которую закрывает herdr-core.

## Документационные конвенции
docs/arhive-research/новое/New folder/: PREP_00-02, SPEC_01-12; «иследования/» (29 номерных
файлов 00_ИНДЕКС…29_вики-генерация.md, рус.). Новые research-досье совместимы с этим стилем:
номерной префикс + индекс; language policy из docs/entity-model.json. ВНИМАНИЕ: правило AGENTS.md
требует перегенерации wiki-артефактов после изменений в docs/ — досье сохранено ОТДЕЛЬНО
(download/technology-research/herdr/), чтобы не задеть CI целевого репо (мы его не меняем).

---

## Связанные материалы

- [Herdr: серия интеграции рантайма](./research-hub-herdr.md)
- [Аудиты SuperAgents OS и состояние проекта](./research-hub-project-audits.md)
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md)

[← Все материалы](./README.md)
