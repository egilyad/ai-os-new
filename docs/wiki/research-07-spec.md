<!-- АВТОСГЕНЕРАЦИЯ: файл создан scripts/gen-wiki-docs.mjs из корпуса Wiki (src/components/WikiPanel). Не редактировать вручную. -->

# 07 — SPEC: интеграция SuperAgents OS ↔ herdr-core

> Раздел: **Планы и спецификации исследований** · Статус: documented · Теги: исследования, herdr, integration, superagents-os, roadmap

Источники: `docs/research/sources/07_SPEC.md`

# 07 — SPEC: интеграция SuperAgents OS ↔ herdr-core

**SPEC-ID:** HERDR-01 (совместимо с линейкой SPEC_01…SPEC_12 ai-os) · Статус: proposed · 2026-12-05

## 1. Цель
Дать SuperAgents OS возможность запускать, наблюдать и управлять внешними процессами и
coding-агентами в персистентных PTY-сессиях через herdr-core (`hc`), как опциональный модуль.

## 2. Контракты (все имена herdr — из schema/hc.openrpc.json v0.1.23; имена ai-os — существующие)

### 2.1 HerdrClientService (kernel, новая фаза регистрации)
```ts
interface HerdrClient {
  hello(): Promise<HerdrHello>;                      // hello → generation, version, methods
  call<M extends HerdrMethod>(m: M, p: HerdrParams[M]): Promise<HerdrResult[M]>;
  subscribe(f: HerdrEventFilter, h: (e: HerdrNotification) => void): Unsubscribe;
  dispose(): void;
}
```
Транспорт: child_process spawn `hc connect` (stdio, построчный JSON-RPC 2.0; framed НЕ нужен на
этапе 1 — attach-стримы опциональны). Автостарт: `hc connect` сам поднимает core (client.rs
connect_or_start). Требование к версии: hello.generation === 1; минимум методов как у herdr-app
(terminal.run/list/get/kill/label/read/send/wait, events.subscribe, doc.get/set).

### 2.2 События (мост в EventBus; имена по конвенции event-registry ai-os)
```
herdr:session:created   { terminal: HerdrTerminalRef }
herdr:session:status    { terminal, state, kind?, progress? }   // OSC 7501
herdr:session:turn      { terminal, turn }
herdr:session:finished  { terminal, reason, exitCode? }
herdr:session:lost      { terminal, reason }
herdr:runtime:connected / herdr:runtime:disconnected / herdr:runtime:error
```
HerdrNotification (из events.subscribe): `{seq, type: created|status|turn|finished|lost|removed|...,
terminal, data}` — нормализация 1:1.

### 2.3 Структуры
```ts
interface HerdrTerminal { address: string; name: string|null; state: 'live'|'finished';
  status: {state:'idle'|'working'|'done'|'blocked'|'error'; kind?:string; progress?:number} | null;
  argv: string[]; cwd: string; pid: number|null; parent: string|null; labels: Record<string,string>;
  turn: number; exitCode: number|null; reason: string|null; /* schema/README.md Terminal */ }
```

### 2.4 Инструменты (LLM-facing, через существующий tool-pipeline)
Read-only (разрешение «чтение»): `t-herdr-ls`, `t-herdr-get`, `t-herdr-read` (terminal.read).
Execute (approval-гейт AgemsApprovalService, по образцу существующих): `t-herdr-run`
(terminal.run + опц. шаблон), `t-herdr-send` (terminal.send; blocked→запрос подтверждения;
force = только после approval), `t-herdr-wait`, `t-herdr-kill`, `t-herdr-exec` (machine.exec).

### 2.5 Диапазоны и лимиты herdr (перенести в константы адаптера)
send: draft-wait ~3 c; read: экран+история; exec: ≤600 c, ≤16 паралл., stdout ≤8 МБ;
file.*: ≤8 МБ/вызов; doc: ≤1 МиБ; события heartbeat 15 c; kill: HUP→TERM→KILL.

## 3. Обработка ошибок
Стабильные kinds → доменные ошибки: not_found→HerdrNotFound; blocked→HerdrBlocked (требует
approval); unavailable→HerdrOffline (sidecar retry с backoff 1s/5s/30s, max 5); status_mismatch→
HerdrStatusMismatch (повтор с чтением статуса). Все ошибки логируются в run-history.

## 4. Безопасность (обязательные пункты)
1) Каждый вызов herdr эквивалентен shell от имени пользователя (docs/security.md) — все
execute-инструменты через approval; allowlist argv на этапе 1 (claude/codex/gemini/node/shell по
настройке). 2) HC_SESSION=superagents для изоляции от пользовательского Herdr. 3) Никаких file.*
инструментов на этапе 1 (поверхность атаки). 4) HOME/machine.add/Home-p2p — вне этапа 1.

## 5. Что НЕ менять в ai-os
EventBus/DI/фазы, существующие AGEMS-механизмы, существующие LLM-мосты; интеграция — строго
аддитивная фаза регистрации + опциональные панели; деградация без hc — сервис возвращает null
(registerFactory может возвращать null — P1-11B), UI скрывает панели.

---

## Связанные материалы

- [Herdr: серия интеграции рантайма](./research-hub-herdr.md)
- [Research Knowledge Map — тематическая карта исследований](./research-knowledge-map.md)

[← Все материалы](./README.md)
