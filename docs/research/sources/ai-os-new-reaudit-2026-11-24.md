# Re-audit ai-os-new — 2026-11-24

- Путь: `C:\Users\deda donik\Desktop\projects\myproject25112026\ai-os-new-main`
- Git: —
- Проверок: 24 · исправлено: 7 · открыто: 13 · смешано: 4 · неясно: 0
- Закрыто относительно базы: 7 · регрессов: 0 · осталось не закрытых: 17
- База: `C:\Users\deda donik\Desktop\opencode-boost\brain\reports\reaudit-baseline-ai-os-new.json`

## Динамика относительно базы

### Закрыто

- P0-1 [P0] Permission middleware fail-open без agentId — было `open`, стало `fixed`
- P0-2 [P0] Code-runner: произвольный node/npm/npx + полный env — было `open`, стало `fixed`
- P0-4 [P0] HTTP REST gateway без tenant-scope — было `open`, стало `fixed`
- P0-8 [P0] AUTOPILOT без admin-гейта — было `uncertain`, стало `fixed`
- P1-1 [P1] Clean-shutdown флаг не пишется в destroy() — было `open`, стало `fixed`
- P1-4 [P1] EventBus backpressure эмитит событие реентрантно — было `open`, стало `fixed`
- P1-5 [P1] CacheService pendingSet не очищается /perpetual stale/ — было `open`, стало `fixed`

### Регрессы

- Нет

### Осталось открытым

- P0-3 [P0] Python browser-use sidecar: SSRF/loopback/RFC1918
- P0-5 [P0] Chat cross-tab lock fail-open
- P0-6 [P0] Нет fencing token в distributed lock
- P0-7 [P0] Governance/agent/crew мутации без authz
- P0-9 [P0] Токены/секреты в localStorage
- P1-2 [P1] Два DLQ не связаны /EventBus → IDeadLetterQueue/
- P1-3 [P1] WAL EventRecorder без проверки checksum
- P1-6 [P1] BatchProcessor: parallel runJob + timeout без abort
- P1-7 [P1] _initialized = true до await в init()
- P1-8 [P1] Zod-хуки покрывают только ~23 из 131 таблицы
- P1-9 [P1] Hard-stop бюджета in-memory и сбрасывается
- P1-10 [P1] SnapshotService.startReplay портит живое состояние
- P1-11 [P1] Per-tab rate-limit бакеты
- P1-12 [P1] Groq обходит LLM-стек через SDK
- P2-1 [P2] SSE без Last-Event-ID/resume
- P2-2 [P2] clearAllData чистит только 16/131 таблиц
- P2-3 [P2] Unhandled promise в memory worker

## Статус проверок

| Статус | Приоритет | ID    | Проверка                                               | Свидетельство                                                                                                                      |
| ------ | --------- | ----- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| fixed  | P0        | P0-1  | Permission middleware fail-open без agentId            | FIX permission-middleware.ts:64: if (!ctx.agentId && !authzAllowed) {                                                              |
| fixed  | P0        | P0-2  | Code-runner: произвольный node/npm/npx + полный env    | FIX server/code-runner-sidecar.mjs:35: const ALLOWED = new Map([['node', process.execPath]]);                                      |
| open   | P0        | P0-3  | Python browser-use sidecar: SSRF/loopback/RFC1918      | OPEN docker/browser-use-sidecar/server.py:132: return None # loopback/RFC1918 разрешены: sidecar в docker-сети, dev — на localhost |
| fixed  | P0        | P0-4  | HTTP REST gateway без tenant-scope                     | OPEN server/sync-server.mjs:1037: const approvalDecideRoute = pathname.match(/^\/api\/approvals\/([^/]+)\/decide$/);               |
| open   | P0        | P0-5  | Chat cross-tab lock fail-open                          | OPEN chat-send-message.ts:62: if (!lockResult.lock) {                                                                              |
| open   | P0        | P0-6  | Нет fencing token в distributed lock                   | OPEN cross-tab-lock-service.ts:25: ): { ownerId: string; acquiredAt: number; ttl: number; heartbeatAt: number } \| null {          |
| mixed  | P0        | P0-7  | Governance/agent/crew мутации без authz                | OPEN trust/governance-service.ts:73: async grantCapability(                                                                        |
| fixed  | P0        | P0-8  | AUTOPILOT без admin-гейта                              | OPEN agems-approval-service.ts:19: if (preset === 'AUTOPILOT' && callerRole !== 'admin') {                                         |
| mixed  | P0        | P0-9  | Токены/секреты в localStorage                          | OPEN browser-use-service.ts:88: const token = localStorage.getItem('browserUse.token');                                            |
| fixed  | P1        | P1-1  | Clean-shutdown флаг не пишется в destroy()             | FIX database-service.ts:294: ssrSafeStorage.setItem(DatabaseService.CLEAN_SHUTDOWN_KEY, new Date().toISOString());                 |
| mixed  | P1        | P1-2  | Два DLQ не связаны /EventBus → IDeadLetterQueue/       | OPEN event-bus.ts:275: this.pushDeadLetter(eventStr, data, 'strict-validation');                                                   |
| open   | P1        | P1-3  | WAL EventRecorder без проверки checksum                | OPEN event-recorder.ts:167: const walKey = 'event-recorder:wal';                                                                   |
| fixed  | P1        | P1-4  | EventBus backpressure эмитит событие реентрантно       | OPEN event-bus.ts:412: this.emit(EVENTS.EVENTBUS_BACKPRESSURE, {                                                                   |
| fixed  | P1        | P1-5  | CacheService pendingSet не очищается /perpetual stale/ | OPEN cache-service.ts:115: const wasExplicitlySet = this.pendingSet.has(key);                                                      |
| mixed  | P1        | P1-6  | BatchProcessor: parallel runJob + timeout без abort    | OPEN batch-processor-service.ts:48: private currentAbort: AbortController \| null = null;                                          |
| open   | P1        | P1-7  | _initialized = true до await в init()                  | OPEN key-management/key-service.ts:114: this._initialized = true;                                                                  |
| open   | P1        | P1-8  | Zod-хуки покрывают только ~23 из 131 таблицы           | OPEN schema-hooks.ts:136: db.memories.hook('updating', (mods, _primKey, obj) => {                                                  |
| open   | P1        | P1-9  | Hard-stop бюджета in-memory и сбрасывается             | OPEN llm/decorators/cost-manager.ts:3: * NO server persistence — this is not the spend ledger.                                     |
| open   | P1        | P1-10 | SnapshotService.startReplay портит живое состояние     | OPEN snapshot-service.ts:445: startReplay(): boolean {                                                                             |
| open   | P1        | P1-11 | Per-tab rate-limit бакеты                              | OPEN rate-limit-decorator.ts:29: #global: TokenBucket;                                                                             |
| open   | P1        | P1-12 | Groq обходит LLM-стек через SDK                        | OPEN groq-adapter.ts:1: import Groq from 'groq-sdk';                                                                               |
| open   | P2        | P2-1  | SSE без Last-Event-ID/resume                           | OPEN sync-server.mjs:390: 'Content-Type': 'text/event-stream',                                                                     |
| open   | P2        | P2-2  | clearAllData чистит только 16/131 таблиц               | OPEN key-management/key-service.ts:907: async clearAllData(): Promise<void> {                                                      |
| open   | P2        | P2-3  | Unhandled promise в memory worker                      | OPEN memory.worker.ts:68: if (db) void oramaRemove(db as AnyOrama, entry.id);                                                      |

## Ручная верификация (авторитетный вердикт)

Три независимых read-only прохода перечитали исходники свежей копии. Статический скрипт после обновления паттернов показывает 7 fixed / 4 mixed / 13 open, но ручной вердикт точнее: **FIXED 6, PARTIAL 8, OPEN 10**. Единственное расхождение в статусе — P0-8: скрипт видит `assertPresetAllowed`, но в продакшн-вызовах не передаётся `callerRole`.

| ID    | Вердикт | Ключевое доказательство                                                                                                                                          |
| ----- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P0-1  | FIXED   | `permission-middleware.ts:47-72`, `authzAllowed` только при `effect==='allow'`; `phase76-agent-permissions.ts:42,44`; default-deny в AuthorizationService        |
| P0-2  | FIXED   | `code-runner-sidecar.mjs:33-53` — только `node→process.execPath`, `CHILD_ENV` из `ENV_ALLOWLIST`; `:90-101` `shell:false`, `env: CHILD_ENV`                      |
| P0-3  | PARTIAL | `server.py:120-137` блокирует только metadata/169.254, комментарий разрешает loopback/RFC1918; allowlist не передаётся агенту `:301-305`                         |
| P0-4  | FIXED   | `sync-server.mjs:1037-1056` — `canAccessCompany(...)` → 403 до `decideApproval`                                                                                  |
| P0-5  | OPEN    | `chat-send-message.ts:61-70` — при отсутствии locks только warning и продолжение                                                                                 |
| P0-6  | OPEN    | `cross-tab-lock-service.ts:185-247`, `contracts/cross-tab-lock.ts:13-19` — fencing token отсутствует                                                             |
| P0-7  | PARTIAL | `trust/governance-service.ts` защищён `assertCanManage`; `agent-service.ts:662,706,720,795,924,1095` и `crew-service.ts` — без authz                             |
| P0-8  | PARTIAL | `agems-approval-service.ts:18-22` fail-closed, но `AgentsPanel/AgentDetailPanel.tsx:522,565,586,618` не передают `callerRole`                                    |
| P0-9  | PARTIAL | `gatewaySecretStorage.ts:4-31` мигрировал 7 панелей в sessionStorage; `browser-use-service.ts:88,92` и `sidecar-computer-executor.ts:53,57` всё ещё localStorage |
| P1-1  | FIXED   | `database-service.ts:288-298` — `destroy()` пишет `CLEAN_SHUTDOWN_KEY`                                                                                           |
| P1-2  | PARTIAL | `event-bus.ts:80-84,333-349`, `phase1-foundation.ts:284` — DLQ подключён, но re-driver сознательно не сделан                                                     |
| P1-3  | PARTIAL | `event-recorder.ts:166-193,498-508` — WAL без checksum; проверка есть только в `importLog` `:432-453`                                                            |
| P1-4  | FIXED   | `event-bus.ts:467-503`, `:386-400`, `:405-450` — defer-очередь и `hotEmitDepth` убирают реентрантность                                                           |
| P1-5  | FIXED   | `cache-service.ts:115-117` и др. — `pendingSet.delete` после успеха                                                                                              |
| P1-6  | PARTIAL | `batch-processor-service.ts:117-118,151` — AbortController есть; `:213-220` timeout без abort, `:48` общий `currentAbort`                                        |
| P1-7  | OPEN    | `key-management/key-service.ts:112-117`, `dead-letter-queue-service.ts:25-33` — флаг до await                                                                    |
| P1-8  | OPEN    | `schema-hooks.ts:136…398` — 23 таблицы из ~131; покрытие не выросло                                                                                              |
| P1-9  | PARTIAL | `llm/decorators/cost-manager.ts` in-memory; но персистентный hard-stop есть в `agems-budget-service.ts` и `sync-server.mjs:437-441`                              |
| P1-10 | OPEN    | `snapshot-service.ts:285-336,445-476` — live state не сохраняется перед replay                                                                                   |
| P1-11 | OPEN    | `rate-limit-decorator.ts:29-30,130-177` — per-tab buckets                                                                                                        |
| P1-12 | OPEN    | `groq-adapter.ts:1,44,76,151` — `groq-sdk` в обход LLM-стека                                                                                                     |
| P2-1  | OPEN    | `sync-server.mjs:384-398` — SSE без `Last-Event-ID`/`id:`                                                                                                        |
| P2-2  | OPEN    | `key-management/key-service.ts:907-936` — 16 таблиц из ~131                                                                                                      |
| P2-3  | OPEN    | `memory.worker.ts:68,177` — по-прежнему `void oramaRemove` без handlers                                                                                          |

## Ограничения

- Это статическая проверка по регулярным выражениям и присутствию файлов. Она не запускает проект, не выполняет тесты и не доказывает отсутствие уязвимости.
- Статус `mixed`/`uncertain`/`missing` означает, что код переписан или файл переименован — нужен ручной осмотр.
- Проверки `manual` требуют чтения кода; новые виды дефектов автоматически не обнаруживаются.
- Секреты в отчёт не копируются: значения заменяются на `[REDACTED]`.

## Связанные отчёты

- `brain/reports/ai-os-new-deep-audit.md` — 45 находок, приоритеты P0–P2.
- `brain/reports/ai-os-new-matrix-audit.md` — 39 классов матрицы, топ-10 и коррекции шпаргалки.
- `brain/reports/ai-os-new-security-debt.md`, `ai-os-new-debates.md`.
