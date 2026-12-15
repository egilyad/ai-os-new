# SuperAgents OS — Отчёт о готовности проекта и актуальности Wiki

**Проект:** [egilyad/ai-os-new](https://github.com/egilyad/ai-os-new) · версия `4.5.0` · ветка `main`  
**Анализ выполнен:** 2026-11-06  
**Метод:** ручной и автоматизированный разбор репозитория + сопоставление `docs/wiki/` (287 файлов) с реальным кодом в `src/`, `server/`, `cli/`, `e2e/`, `scripts/`  
**Цель:** актуализация Wiki, выявление расхождений docs↔code, оценка готовности по 7 критериям, roadmap доработок и план правок документации

---

## 0. Краткое резюме (Executive Summary)

SuperAgents OS — крупная браузерная мультиагентная платформа (kernel ≈ 247 KLoC, всего в `src/` несколько тысяч TypeScript-файлов), реализующая event-driven архитектуру с DI-контейнером, типизированной шиной событий, 96+ техниками дебатов, 14 LLM-адаптерами, 11 LLM-декораторами и 268+ UI-панелями. **Архитектура зрелая и концептуально состоятельная**, исходный код хорошо структурирован, есть CI, Docker, e2e-тесты, автоматические генераторы Wiki.

Однако проект **не готов к production-релизу для широкой аудитории** из-за пяти блокирующих факторов:

1. **Критические уязвимости безопасности** (plaintext-ключи в IndexedDB, fail-open KeyVault, multi-tenant IDOR) не закрыты и ожидают passphrase-UI.
2. **Wiki систематически расходится с кодом**: 10+ внутренних противоречий, устаревшие числа (9 vs 7 стратегий роутинга, 486 vs 623 тестов, 19 vs 17 rivals-каталогов), 101 статья с меткой `verified` без co-located тестов.
3. **Ключевые сервисы — mock-заглушки**: `HealthSlaService` (`@deprecated MOCK`), `DeployBundleService` (статическая заглушка), `FleetPanel` (только проекция, не супервизия).
4. **Builder не интегрирован с killer-сервисами** (crystal/synthesis/lens/time-machine), что делает визуальный конструктор агентских топологий частично неработающим.
5. **Наблюдаемость и управление ключами почти без автотестов**: 6 observability-сервисов без тестов, 6 из 8 key-management-сервисов без тестов, `bootstrap.ts`/`kernel.ts`/`runtime.ts` не покрыты автотестами.

**Сводная оценка готовности:** **55% / 100** (research/demo-grade — да, production-grade — нет, требует ещё ~2–3 месяца направленной доработки).

Полная сводка по критериям — в §1.

---

## 1. Сводная таблица готовности по 7 критериям

| #   | Критерий                | Статус | %        | Краткое обоснование                                                                                                                                                   |
| --- | ----------------------- | ------ | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Функциональные**      | ⚠️     | **65%**  | Основные модули (chat, debate, memory, providers, routing) реализованы и работают; builder/fleet/governance/deploy — заглушки или частично.                           |
| 2   | **Качество кода**       | ⚠️     | **55%**  | Хорошая типизация, контракты, DI; но 421 тест на ~247 KLoC kernel (плотность ~1.7/1KLoC), 6 ReDoS-риск-мест, `as never` в сторах, O(n²) hot-paths в памяти.           |
| 3   | **Архитектура**         | ✅     | **85%**  | Чёткие слои UI→Kernel→Infra, EventBus с Zod-схемами (564 события), 83 фазы bootstrap, 8 init-tiers, 26 DAL-репозиториев, 11/11 декораторов LLM с тестами.             |
| 4   | **Документация (Wiki)** | ⚠️     | **50%**  | 287 статей автогенерируются, но 10+ внутренних противоречий, устаревшие числа, 101 `verified` без тестов, дубликаты (6+ групп).                                       |
| 5   | **Безопасность**        | ❌     | **35%**  | AES-GCM + PBKDF2 600K iter — хорошо; но plaintext API-ключи в IndexedDB, fail-open KeyVault, multi-tenant IDOR, CSAM-модерация отсутствует.                           |
| 6   | **Production-ready**    | ⚠️     | **45%**  | Docker multi-stage с hardening, nginx-unprivileged, CLI с 5 командами; но критические security-блокеры, deploy-service = stub, нет external observability.            |
| 7   | **UX / панели**         | ⚠️     | **60%**  | 268+ панелей, 977 .tsx-компонентов, 5 route-registry файлов; но 112/185 панелей без тестов, 9 панелей без round-trip export/import, cognitive overload (268 панелей). |
|     | **ИТОГО**               | ⚠️     | **~55%** | Зрелая research-grade платформа, требует focused-усилий для production.                                                                                               |

**Легенда:** ✅ готово · ⚠️ частично / есть проблемы · ❌ критичные пробелы

---

## 2. Что готово / в работе / заброшено

### 2.1. ✅ Готово к использованию (research/demo-grade)

**Ядро и инфраструктура:**

- `SystemKernel` (651 LoC), `SystemBootstrap` (559 LoC), `RuntimeManager` (252 LoC) — фазы `pending→kernel→services→topology→ready/degraded/failed`.
- DI-контейнер `Container` (226 LoC): 3 типа регистрации (eager/lazy-factory/transient), circular-dep detection, factory-failure cache 5s TTL, `override()` для тестов.
- `lazyService<T>()` Proxy-паттерн (84 + 312 = 396 lazyService-экспортов).
- 83 фазы регистрации в `service-registration/` (phase0 … phase82, пропуски phase 10/12).
- 8 init-tiers (`INIT_TIERS`), 4 критических сервиса (`kernel`, `configService`, `keyService`, `pricingService`).
- `EventBus` (in-memory, lossy, strict-mode, DLQ `MAX_DEAD_LETTER=1000`) + `event-registry.ts` (2555 LoC, ~564 события, Zod-валидация).
- DAL: 26 доменных репозиториев, 18 с тестами.
- Dexie schema v43, 136 таблиц.

**LLM-слой (`src/llm/`):**

- 14 own-адаптеров + 27 `SUPPORTED_PROVIDERS` (5 own-классов + 5 thin-wrappers + 17 через OpenAI-compatible).
- 11/11 декораторов с тестами (circuit-breaker, retry, rate-limit, fallback, priority-queue, semantic-router, canary-router, compress-route, logging, cost-manager, cache).
- HTTP-клиент с SSE-парсером, timeout 120s, `parseRetryAfterHeader`.
- Embedding-клиент с timeout 30s.
- Middleware-pipeline (validation/moderation/logging).
- 7/14 адаптеров покрыты собственными тестами (Anthropic, Gemini, OpenRouter, Mock, GeminiComputer, OpenAI-compatible, Embeddings).

**Дебаты (`src/kernel/services/debate-runtime/`):**

- 279 .ts-файлов, 37 978 строк, 107 тестов — крупнейший модуль системы.
- Реализованы все 96 техник из `contracts/debate-*.ts` (bayesian-judge, best-of-n, cross-examination, concession-engine, critic-service, counterfactual-service, fact-check-service, etc.).
- Подкаталоги `auto-debate/` и `debate-governor/` (claim-extractor, claim-graph, contradiction-detector, outcome-validator).
- 13 enum-стратегий, 33 BUILTIN_STRATEGIES, 8 режимов, 77 quality-техник.

**Rivals-подсистема:** 17 каталогов `rivals2 … rivals20` (без 8 и 17), 179 файлов, 13 583 строк, 7 тестов.

**Memory engine:** 7 «магазинов» (working/episodic/semantic/procedural/emotional/social/spatial) + MemoryPalace + summarizer + MCP-server + sleep-engine. Wiki-brain: 23 файла, 7 тестов.

**Серверная часть:**

- `sync-server.mjs` (1286 строк): HTTP+WS, Bearer auth, rate-limit, XFF opt-in, WS maxPayload, SIGTERM drain.
- `ws-auth.mjs` (47 строк): `timingSafeEqual`, `verifyWsUpgrade` (Sec-WebSocket-Protocol или Authorization).
- `company-store.mjs` (1050 строк): JSON-storage с лимитами (20K cost-events, 20K issues, 5K runs, 5K approvals, 10K activity), atomic write (tmp+rename).
- `write-queue.mjs` (27 строк): self-healing chain (C-6).
- `autocycle-guard.mjs` (88 строк): kill-switch, лимиты 10/день/компанию, reclaim-slot.
- `adapters.mjs` (559 строк): 5 gateway-адаптеров (`echo`, `http`, `process`, `browser-use`, `computer-act`), SSRF-гард `isPrivateIpLiteral`, kill-switches по умолчанию OFF.
- `heartbeat-loop.mjs` (177 строк): `processPendingWakeups` batch=10, `startHeartbeatLoop` poll=15s.
- `browser-sidecar.mjs` (261 строк): Playwright-сайдкар, порт 3100, bind 127.0.0.1, optional bearer.

**CLI `cli/superagents.mjs` (202 строки, 5 команд):** `onboard`, `doctor`, `db-backup`, `run`, `configure budget`.

**Docker:** multi-stage (`node:22-alpine` → `nginxinc/nginx-unprivileged:1.28-alpine`), `no-new-privileges`, `cap_drop: ALL`, `read_only`, `tmpfs`, memory 512M, cpus 1.0, healthcheck.

**Тесты:** 623 .test.ts(x) в `src/`, 8 server-тестов, 3 scripts-теста, 17 e2e (Playwright).

### 2.2. ⚠️ В работе / частично готово

- **Безопасность ключей**: `SecurityService` (AES-GCM 256, PBKDF2 600K iter) работает, но KeyVault fail-open + deviceKey в plaintext в localStorage — нужен passphrase-UI (заблокировано за продуктовым решением).
- **Маршрутизация**: 7 из заявленных в Wiki 9 стратегий реализованы в коде (`broadcast`, `performance`, `reliability`, `latency`, `race`, `free_first`, `content`). `auto` и `cost` отсутствуют в `RoutingStrategy` типе.
- **LLM-декораторы**: 3 из 11 (`SemanticRouter`, `CanaryRouter`, `CompressRoute`) реализованы и протестированы, **но не включены в default-chain** в `AdapterFactory.create()` — требуют product-конфигурации.
- **Builder (`CognitiveBuilder`)**: UI работает, конфиг сохраняется, **но не вызывает killer-сервисы** (crystal/synthesis/lens/time-machine) — конструктор только проектирует топологию, но не запускает её.
- **Fleet Console**: показывает агентов и форматы прогонов (oxford, lincoln-douglas, dyad, chat, react, rag и др.), **но не супервизирует** — это projection-only панель.
- **ToolExecutor**: 10 дефолтных инструментов (t-search, t-code, t-web, t-mcp, t-read-file, t-list-files, t-summarize, t-translate, t-web-search, t-api-call), AST-валидация через meriyah, **но nреализованный инструмент честно бросает `Tool <name> is not implemented`** (P-CRIT-4).
- **Observability**: `MetricsService`, `MonitoringService`, `TimelineService`, `TraceService`, `SystemStatusService`, `CacheService`, `AdminService` — все реализованы, **но без автотестов**.
- **Wiki**: 287 статей автогенерируются из корпуса `src/components/WikiPanel`, 9 генераторов (`gen-wiki-*`), но 101 статья с меткой `verified` без co-located тестов.
- **Dexie schema**: версия v43, но тест проверяет только до v35 — отставание тестового покрытия миграций.
- **Sandbox**: AST-валидация есть, но `SandboxService` без автотестов (`code-sandbox-service.test.ts` тестирует другой класс).

### 2.3. ❌ Заброшено / заглушки / не реализовано

- **`HealthSlaService`** — помечен `@deprecated MOCK — simulated backend. Replace with real implementation before production use.` При этом `HealthSlaPanel` (441 строка) всё ещё в UI и имеет `panel-observability.md` со статусом `verified`.
- **`DeployBundleService`** — статическая заглушка (`BLOCKED-RUNTIME`), реальный deploy не реализован.
- **`WarmupService`** — упоминается в `docs/SERVICES_RU.md` и пулах провайдеров, **в коде отсутствует** (поиск `*warmup*` пуст).
- **`NotificationService`** как отдельный сервис — фактически разложен на `NotificationWebhookService` + событие `system:notification`.
- **`PoolSelectorService`** — фактически класс `KeyPoolSelector` (имя в документации не совпадает).
- **`IStorageAdapter`** — фактически `ILocalStorageAdapter` (имя интерфейса в документации не совпадает).
- **CSAM / модерация изображений** — отсутствует, требуется внешний сервис.
- **Multi-tenant isolation** — общий `SYNC_SECRET`, WS cross-tenant leak, нужен server-скоупинг.
- **Computer-use / browser-use адаптеры** — за kill-switch env `ADAPTERS_ALLOW_BROWSER_USE=0` / `ADAPTERS_ALLOW_COMPUTER_ACT=0` (по умолчанию выключены).
- **Права/роли admin-gейт для AUTOPILOT** — заблокировано за authz-рефакторингом (W2-001/002/017/018).
- **9 панелей с export без import** — round-trip нарушен.
- **8 панелей без статьи Wiki**: `exceptions`, `memory-center`, `nav-graph`, `defect-map`, `wiki-brain`, `architecture-map`, `plugins`, `plugin-marketplace`.
- **62 TechniquePanels** требуют рефакторинга в generic-панель (по `deferred-works-features.md` §5.6).
- **64 панели без документации** (по Accessibility Map).

---

## 3. Подробный список расхождений docs ↔ code

> Все расхождения подтверждены прямой проверкой кода и/или цитатами из самих Wiki-документов.

### 3.1. Числовые расхождения

| Wiki-утверждение                                                                                           | Файл Wiki                    | Фактически в коде                                                                                                        | Расхождение                                                  |
| ---------------------------------------------------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| «Всего материалов: **286**»                                                                                | `docs/wiki/README.md`        | **287** `.md` в `docs/wiki/`                                                                                             | +1                                                           |
| «434 документа в `docs/**`»                                                                                | `docs-inventory.md`          | **427** (рекурсивный подсчёт)                                                                                            | -7                                                           |
| «**9 стратегий роутинга**» (`broadcast/performance/reliability/latency/auto/race/cost/free_first/content`) | `comp-routing.md`            | **7** в `src/kernel/services/router-types.ts`: `broadcast, performance, reliability, latency, race, free_first, content` | -2 (`auto`, `cost` отсутствуют)                              |
| «**486 unit/компонентных тестов**»                                                                         | `dev-tests-catalog.md`       | **623** файла `*.test.ts(x)` в `src/`                                                                                    | +137                                                         |
| «**19 rivals-подкаталогов**»                                                                               | `deferred-works-features.md` | **17** каталогов `rivals2 … rivals20` (без `rivals8` и `rivals17`)                                                       | -2                                                           |
| «**28 ролей**»                                                                                             | `dev-system-map.md`          | 29 строк `id:` в коде                                                                                                    | +1                                                           |
| «**≈1000 файлов**» в проекте                                                                               | `audit-overview.md`          | **несколько тысяч** (только kernel = 1837 .ts, components = 977 .tsx)                                                    | значительное                                                 |
| «panels 78%»                                                                                               | `dev-status-testing.md`      | **73/185 ≈ 39%** по `coverage-matrix.md`                                                                                 | расхождение методик                                          |
| «**546 событий** в 70 разделах»                                                                            | `dev-event-catalog.md`       | ~564 по `grep event(` в `event-registry.ts`                                                                              | +18 (генератор не пересчитан)                                |
| «**136 таблиц** Dexie, версия 43»                                                                          | `comp-persistence.md`        | ✅ подтверждено: `version(43)` в `dexie-schema.ts`                                                                       | без расхождения (но тест миграций отстаёт: проверяет до v35) |

### 3.2. Функциональные расхождения

| Что утверждается в Wiki                                   | Файл Wiki                                                                        | Фактически в коде                                                                                                                                                                                       | Подтверждение                                        |
| --------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `KeyStateStore` персистит состояние                       | `comp-key-management.md` (verified)                                              | Чтение идёт по ключу `keystore_store_states` (~строка 72), а запись — по `keystate_store_states` (~строки 148/164). Состояние **не перезагружается**                                                    | Прямо зафиксировано в самом `comp-key-management.md` |
| HealthSla — полноценный сервис в DI-графе                 | `dev-service-map.md` (verified)                                                  | `health-sla-service.ts` содержит `@deprecated MOCK — simulated backend`                                                                                                                                 | Прямо зафиксировано в `comp-overview.md`             |
| Builder — рабочая панель с деплоем конфигурации           | `panel-builder.md` (verified)                                                    | «Builder не вызывает killer-сервисы (crystal/synthesis/lens/time-machine)»                                                                                                                              | Прямо зафиксировано в `deferred-works-features.md`   |
| Fleet — управление парком агентов                         | `panel-fleet.md` (verified)                                                      | «Флот — только проекция, реальной супервизии агентов нет»                                                                                                                                               | Прямо зафиксировано в `comp-fleet-governance.md`     |
| Plaintext-ключи в IndexedDB — «by design» для single-user | `comp-security-crypto.md`, `comp-config.md`, `panel-providers.md` (все verified) | «**KeyVault fail-open + deviceKey в plaintext (localStorage) — шифрование ключей обесценивается**»                                                                                                      | Прямо зафиксировано в `dev-status-critical.md`       |
| GovernanceService проверяет политики                      | `panel-governance.md` (needs-check — единственная честная)                       | «`GovernanceService.evaluate` по умолчанию **fail-open** (`allow`), capability-проверка fail-closed»                                                                                                    | Прямо зафиксировано в `comp-fleet-governance.md`     |
| `audit-index.md` и `audit-methodology.md` — verified      | `audit-index.md`, `audit-methodology.md`                                         | У них **нет строки «Источники:»** — то есть не source-checked                                                                                                                                           | Прямо зафиксировано в `docs-health.md`               |
| 8 авто-каталогов в Wiki-панели                            | `panel-wiki.md` (verified)                                                       | Фактически 9+ каталогов (coverage-matrix, i18n-catalog, libraries, adr)                                                                                                                                 | Отсутствует упоминание                               |
| `comp-observability.md` — verified                        | `comp-observability.md`                                                          | «**Тестов нет** для `metrics-service`, `monitoring-service`, `timeline-service`, `trace-service`, `admin-service`, `causal-timeline-service`»                                                           | Прямо зафиксировано в самом `comp-observability.md`  |
| `comp-key-management.md` — verified                       | `comp-key-management.md`                                                         | «Тесты есть только для `KeyVault` и `VirtualKeyService`. **Тестов нет** для `KeyService`, `KeyStateStore`, `GroupManagerService`, `SessionAffinityStore`, `RotationService`, `KeyIntelligencePipeline`» | Прямо зафиксировано в самом документе                |
| `comp-di-container.md` — verified                         | `comp-di-container.md`                                                           | «**Нюанс:** `registerTransient` не попадает в `registrationOrder`, поэтому transient-инстансы не уничтожаются `clear()`»                                                                                | Прямо зафиксировано в самом документе                |
| `comp-kernel-boot.md` — verified                          | `comp-kernel-boot.md`                                                            | «**Тестов нет** — для `bootstrap.ts`, `kernel.ts`, `runtime.ts` и `bootstrap-phases.ts` автотесты не найдены»                                                                                           | Прямо зафиксировано в самом документе                |

### 3.3. Внутренние противоречия Wiki (10 случаев)

1. **9 vs 7 стратегий роутинга** — `comp-routing.md` (9) vs `src/kernel/services/router-types.ts` (7).
2. **6 vs 13 vs 33 стратегий дебатов** — `dev-system-map.md` (6 wizard) vs `comp-debate-runtime.md` (13 enum + 33 BUILTIN). Соотношение не разъяснено.
3. **20 vs 22 раздела панелей** — `panels-catalog.md` (20) vs `deferred-works-features.md` (22).
4. **78% vs 39% панелей с тестами** — `dev-status-testing.md` vs `coverage-matrix.md`.
5. **«By design» vs «критическая проблема»** для plaintext-ключей — `comp-security-crypto.md`/`comp-config.md`/`panel-providers.md` vs `dev-status-critical.md`.
6. **Builder** — `panel-builder.md` (verified, рабочая) vs `deferred-works-features.md` (не интегрирован с killer-сервисами).
7. **Флот** — `panel-fleet.md` (verified, управление) vs `comp-fleet-governance.md` (только проекция).
8. **HealthSla** — `dev-service-map.md` (полноценный DI-сервис) vs `comp-overview.md`/`comp-routing.md` (`@deprecated MOCK`).
9. **Число материалов** — `README.md` (286) vs фактически (287); `docs-inventory.md` (434) vs фактически (427).
10. **Число тестов** — `dev-tests-catalog.md` (486) vs фактически (623).

### 3.4. Упоминания фич/сервисов, не найденных в коде

| Заявлено в Wiki/документации                            | Где упоминается                                               | Фактически в коде                                                                                               |
| ------------------------------------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `WarmupService` (прогрев провайдеров)                   | `docs/SERVICES_RU.md`, пулы провайдеров в `dev-system-map.md` | **не существует** (поиск пуст)                                                                                  |
| `NotificationService` как отдельный сервис              | Overview-документы                                            | `NotificationWebhookService` + событие `system:notification`                                                    |
| `IStorageAdapter` (имя интерфейса)                      | `docs/SERVICES_RU.md`                                         | `ILocalStorageAdapter`                                                                                          |
| `PoolSelectorService`                                   | `docs/SERVICES_RU.md`                                         | класс `KeyPoolSelector`                                                                                         |
| `auto` стратегия роутинга                               | `comp-routing.md`                                             | отсутствует в `RoutingStrategy` типе                                                                            |
| `cost` стратегия роутинга                               | `comp-routing.md`                                             | отсутствует в `RoutingStrategy` типе                                                                            |
| Провайдеры `together`, `fireworks`, `mistral`, `cohere` | `dev-system-map.md` (пулы)                                    | Не имеют собственных адаптеров в `src/llm/` (вероятно, через `openai-compatible`, но явно не задокументировано) |
| `rivals8` и `rivals17` каталоги                         | `deferred-works-features.md` (заявлено 19)                    | Пропущены в нумерации (есть 2-7, 9-16, 18-20)                                                                   |

### 3.5. Дубликаты и пересечения статей

Группы статей с пересекающимся содержанием:

- **Research (6 статей):** `panel-research.md` ↔ `panel-research-engine.md` ↔ `panel-research-cockpit.md` ↔ `panel-research-advanced.md` ↔ `panel-research-extra.md` ↔ `panel-research-reports.md`.
- **Debate runtime (4 статьи):** `comp-debate-runtime.md` ↔ `comp-flow-debate.md` ↔ `comp-debate-techniques.md` ↔ `comp-debateplus.md`.
- **LLM-слой (6 статей):** `comp-llm-pipeline.md` ↔ `comp-llm-adapters.md` ↔ `comp-middleware-core.md` ↔ `comp-decorator-resilience.md` ↔ `comp-decorator-routing.md` ↔ `comp-decorator-optimization.md`.
- **Budget (3 панели + 3 comp):** `panel-budget.md` ↔ `panel-analytics.md` ↔ `panel-costs.md` + `comp-budget-pricing.md` + 2 статьи. В `deferred-works-features.md` отмечено: «5 budget-панелей → BudgetHub 🔴 MERGE».
- **Lenses (2 статьи):** `panel-lenses.md` ↔ `panel-lenses-crystals.md`.
- **Debate research (2 статьи):** `panel-debate-research.md` ↔ `panel-debate-system-research.md`.

### 3.6. Дубликаты в самом коде (зафиксированы в Wiki)

- **16 дубликатов имён событий** в `event-registry.ts` (зафиксировано в `dev-event-catalog.md`): `key:compromise:signal`, `key:group:sync`, `key:health:check`, `key:health:check:all`, `chat:cancel`, `chat:response`, `chat:model:select`, `chat:target:start`, `chat:stream:start`, `chat:stream:chunk`, `chat:stream:end`, `chat:stream:error`, `system:navigate`, `system:notification`, `system:decision`, `system:reload`.
- **Опечатки в `dev-tests-catalog.md`:** `debate-preflight.test.t` и `sse-parser.test.tss` — усечённые расширения.

---

## 4. Детальная оценка по каждому критерию

### 4.1. Критерий 1: Функциональные модули — 65% ⚠️

**Что реализовано и работает:**

- **Чат (`/chat`):** `ChatExecutor` (990 LoC), `useChatStore` (Zustand, разложен в `chat/` с 9 файлами), `ChatPanel` с 27 подкомпонентами. Сквозной контур: UI → стор → событие → ChatExecutor → роутер → адаптер → стрим → UI → персист (см. `comp-flow-chat.md`).
- **Дебаты (`/debate-live`, `/debate-analysis`, `/debate-quality`, `/debate-tournament`, `/debate-history`, `/debate-templates`):** `DebateSyncManager` (1007 LoC), `DebateEngine`, `debate-strategy-definitions.ts` (1157 LoC), `debate-llm-prompt-context.ts` (1392 LoC). 96 техник, 13 enum-стратегий, 33 BUILTIN_STRATEGIES. Раунды исполняются последовательно через `generateRoundEvents` (async-generator). Таймаут 30 мин, потолок бюджета 60 мин.
- **Провайдеры (`/keys`, `/routing`, `/pools`, `/rotations`, `/groups`):** `KeyService` (1149 LoC), `ProviderManager` с 30 подкомпонентами, `RoutingIntelligence` с 12 подкомпонентами. 27 SUPPORTED_PROVIDERS, 7 стратегий роутинга (UCB1-бандит, broadcast, race и др.).
- **Память (`/memory`, `/memory-palace`, `/knowledge`):** `MemoryService` (1088 LoC), 7 memory-магазинов, `MemoryPanel` с 17 подкомпонентами. Wiki-brain: 23 файла (ingest/lint/query/index/graph/store/llm/vault-sync). Hybrid RAG retrieval.
- **Задачи (`/tasks`, `/scheduler`):** `SchedulerService`, `TasksPanel` с тестами. Demo-seeds для scheduler/tasks/workflows.
- **SRE (`/sre`):** `SreAgent` (15 встроенных агентов, с `journal.ts` и `tools.ts`), `SREAgentPanel` с тестами.
- **Wiki (`/wiki`, `/wiki-brain`):** `WikiPanel` с автоматическими каталогами (компоненты, события, сервисы-DI, контракты, сторы, локали, скрипты, тесты), `WikiBrainPanel` с ingest/lint/query.
- **Интеграции (`/skills`, `/google-cache`, `/tools`, `/connectors`, `/mcp`, `/cache`, `/webhooks`):** `n8n-service`, `telegram-service`, `mcp-service`, `connector-service`, `webhooks`.
- **Аналитика (`/analytics`, `/costs`, `/budget`, `/cost-optimization`, `/budget-alerts`):** 4-5 budget-связанных панелей (дублирование — технический долг).

**Что заявлено, но не реализовано или частично:**

- **Builder (`/builder`):** `CognitiveBuilder` UI работает, но **не вызывает killer-сервисы** (crystal/synthesis/lens/time-machine).
- **Fleet (`/fleet`):** только projection, реальной супервизии нет.
- **Deploy (`/deploy`):** `DeployBundleService` — статическая заглушка (`BLOCKED-RUNTIME`).
- **Health SLA (`/health-sla`):** `HealthSlaService` помечен `@deprecated MOCK`.
- **Governance (`/governance`):** минимальная RBAC, `GovernanceService.evaluate` по умолчанию fail-open.
- **Computer/Browser Use:** реализован (`gemini-computer-adapter`, `browser-sidecar.mjs`), но **за kill-switch env по умолчанию OFF**.

**Оценка:** 65%. Большинство основных модулей работают, но ключевые «маркетинговые» фичи (Builder, Fleet, Deploy, Governance) — заглушки или частичные реализации.

### 4.2. Критерий 2: Качество кода — 55% ⚠️

**Сильные стороны:**

- TypeScript 6.0 strict-mode, 0 errors (`tsc -b` в CI).
- Чёткое разделение слоёв: contracts → dal → events → services → state → instances → service-registration → bootstrap.
- Контракты (328 файлов, 18 049 строк) — TypeScript-интерфейсы для всех доменов.
- DI-контейнер с circular-dep detection, factory-failure cache, dependency graph tracking.
- Zod-валидация в `event-registry.ts` для всех 564 событий.
- `eslint`, `prettier`, `dependency-cruiser` (0 нарушений), `husky`, `commitlint`.
- `Madge` для circular-dep проверки в `kernel/`.

**Слабые стороны (зафиксированы в `docs/known-issues-deferred.md`, 828 строк):**

- **Плотность тестов низкая:** 421 тест на ~247 KLoC kernel = 1.7 тестов/1KLoC. Для comparison: хорошо протестированные модули — 5-10+ тестов/1KLoC.
- **`as never` в storах:** `src/stores/assistant-store.ts:156`, `src/stores/activeDebateStore.ts:29,31` — `setGovernorState(state as never)` через `Set<string>`/`ClaimGraph` в `unknown`-поле; сериализация сломается.
- **`as never` в AGEMS/Dexie-слое:** `src/kernel/services/agems-approval|budget|meeting|task`, `task-work-product`, `task-trigger`, `agent-execution`, `telegram`, `n8n`, `AgentDetailPanel`, `TaskDetailModal` — `as never` минует Generic и Zod-хуки.
- **ReDoS-риски:** 6 мест с пользовательскими regex (W6-023).
- **`as unknown as Record<string, boolean>`** в feature-flag UI (W6-018).
- **Singleton `ArgumentGraphService`** — cross-session clobber (W6-014).
- **Prompt-versioning:** 156 unversioned «You are…» (W4-041).
- **CacheDecorator `streamMessage` без in-flight dedup** (W6-039).
- **Retrieval O(N) сканы, recall-перезапись** (W8-012/013/014/015).

**Производительность (10 hot-path-проблем из `known-issues-deferred.md`):**

- Memory write-path: O(n²) (structuredClone/unshift/sort на каждый store) — `memory-engine.ts:453-529`, `memory-cache.ts:64-67`.
- `debateCallLlm` пересобирает контекст на каждую ретраю — `debate-llm-caller.ts:253,378-391`.
- `syncSessions` переписывает все сессии за 1с-флаш — `dexie-storage.ts:409-417`.
- Embedding-батчинг отсутствует (1 HTTP на чанк) — `knowledge-service.ts:171-181`.
- VisGraph полный teardown + 200 physics-итераций на любое изменение — `VisGraph.tsx:49-106`.
- ChatSidebar подписка на весь sessions (ре-рендер ~60fps) — `ChatSidebar.tsx:30`.
- key-state-store полный пересчёт на каждую маршрутизацию — `key-state-store.ts:566-578`.
- key-registry инвалидация frozen snapshot → повторные deep-clones — `key-registry.ts:823-825,65-83`.
- custom-metrics полный JSON-rewrite 10k на каждый computeValue — `custom-metrics-service.ts:203-210`.
- wiki-graph последовательные DB-round-trip на страницу/соседа — `wiki-graph.service.ts:61-119`.

**Race conditions (6 проблем):**

- `CheckpointStore` lost update при конкурентном persist — `event-sourcing/checkpoint-store.ts:182-208`.
- `DebateEngine` resume-during-pause молча теряется — `debate-engine.ts:638-672`.
- `AutoDebateService._pendingPromise` не присваивается; destroy не ждёт — `auto-debate-service.ts:174-175,702-711`.
- `MemoryEngine` worker-publish fire-and-forget вне tx rollback — `memory-engine.ts:471-493,546-568`.
- `MemoryOrchestrator.summarizeRecent` нет mutex — `memory-orchestrator.ts:158-205`.
- `SchedulerService` destroy не отменяет in-flight; ручной trigger обходит гвард — `scheduler-service.ts:255-336`.

**Оценка:** 55%. Архитектурно код хорошего качества, но плотность тестов низкая, есть production-hot-path с O(n²), race conditions и `as never`-обходы типизации.

### 4.3. Критерий 3: Архитектура — 85% ✅

**Сильные стороны:**

- **Чёткие слои:** UI (React-панели, только сервисы+контракты) → Kernel (SystemKernel, шина, DI, ~83 фазы) → Infrastructure (LLM-адаптеры, воркеры, Dexie).
- **Главная цепочка действия:** Панель → сервис → (LLM-вызов / инструмент) → событие в шине → durable-запись (KV/Dexie) → панель читает состояние. Шина lossy и in-memory; менеджер и UI обязаны гидрироваться из Dexie.
- **EventBus с Zod-валидацией:** 564 события, dead-letter queue, back-pressure handling, 16 hot events для UI.
- **DI-контейнер:** 3 типа регистрации, circular-dep detection, factory-failure cache (5s TTL), `override()` для тестов, LIFO destroy с 5s timeout.
- **83 фазы регистрации** в `service-registration/` (phase0-event-bridge → phase82-authorization-metrics, пропуски phase 10/12).
- **8 init-tiers:** `INIT_TIERS` гарантирует правильный порядок инициализации.
- **26 DAL-репозиториев:** по одному на домен (ЗАКОН 1), все storage-операции через DAL (ЗАКОН 2).
- **11/11 LLM-декораторов** с тестами (100% покрытие): circuit-breaker → retry → rate-limit → fallback → priority-queue → cost-manager → cache → logging (default chain) + semantic-router / canary-router / compress-route (opt-in).
- **Memory mesh:** 7 «магазинов» памяти (working/episodic/semantic/procedural/emotional/social/spatial) + palace + summarizer + MCP-server + sleep-engine.
- **Debate-runtime:** 96 техник, 13 enum-стратегий, 33 BUILTIN_STRATEGIES, 8 режимов, 77 quality-техник.
- **Bootstrap idempotency:** `_initPromise` шарит между вызовами, защита от double-registration.
- **`Madge` circular-dep check** в CI для `kernel/`.
- **`dependency-cruiser`** для `src/` (0 нарушений).

**Слабые стороны:**

- `dexie-schema.ts` (3764 LoC) — монолитный файл, тяжёлый для поддержки.
- `event-registry.ts` (2555 LoC) — 16 дубликатов имён событий.
- `registerTransient` не попадает в `registrationOrder` → transient-инстансы не уничтожаются `clear()`.
- `service-helper.ts` (`lazyService`) не имеет отдельного теста.
- `bootstrap.ts`/`kernel.ts`/`runtime.ts` без автотестов (покрытие косвенное, через e2e smoke).
- 19 `rivals`-каталогов (`rivals2 … rivals20`) без явной архитектурной документации, зачем столько.

**Оценка:** 85%. Архитектура — самая сильная сторона проекта. Зрелая, продуманная, с чёткими паттернами и контрактами.

### 4.4. Критерий 4: Документация (Wiki) — 50% ⚠️

**Сильные стороны:**

- **287 статей** в 13 разделах, автогенерируются из корпуса `src/components/WikiPanel` через `scripts/gen-wiki-docs.mjs`.
- **9+ генераторов** (`gen-wiki-manifest`, `gen-wiki-docs-index`, `gen-wiki-system-map`, `gen-wiki-history`, `gen-wiki-capabilities`, `gen-wiki-checks`, `gen-wiki-coverage`, `gen-wiki-panel-catalog`, `gen-wiki-docs-health`, и др.).
- **Статусная система:** `verified` / `documented` / `needs-check`.
- **Связи с кодом:** каждая comp-статья имеет автогенерируемый блок «Связи с кодом».
- **Индексные документы:** `docs-index.md`, `panels-catalog.md`, `dev-component-catalog.md`, `dev-store-catalog.md`, `dev-event-catalog.md`, `dev-service-map.md`, `dev-tests-catalog.md`, `coverage-matrix.md`.
- **Сквозные контуры:** `comp-flow-chat.md`, `comp-flow-debate.md`, `comp-flow-tools.md`, `comp-flow-multiagent.md`, `comp-flow-knowledge.md`, `comp-flow-computer-use.md`, `comp-flow-restore.md`, `comp-flow-diagnostics.md` — детальные описания потоков данных.
- **GitHub Pages:** `gen-wiki-site.mjs` собирает статический сайт.

**Слабые стороны:**

- **101 статья с меткой `verified` без co-located тестов** (по `coverage-matrix.md`).
- **10+ внутренних противоречий** (см. §3.3).
- **Устаревшие числа** (см. §3.1): 286 vs 287, 434 vs 427, 9 vs 7 стратегий, 486 vs 623 тестов, 19 vs 17 rivals, 1000 vs несколько тысяч файлов, 78% vs 39%.
- **6+ групп дублирующихся статей** (Research, Debate, LLM, Budget, Lenses, Debate research).
- **`audit-defect-*.md`** (12 файлов) — это чек-листы по 30-50 строк, а не отчёты о найденных дефектах. Конкретные результаты аудитов лежат во внешних `docs/audits/waves/`, не отражены в Wiki.
- **`dev-status-*.md`** (10 файлов) — очень лаконичны, фактически «мостики» к `docs/known-issues-deferred.md`, а не самостоятельные отчёты.
- **8 панелей без статьи Wiki:** `exceptions`, `memory-center`, `nav-graph`, `defect-map`, `wiki-brain`, `architecture-map`, `plugins`, `plugin-marketplace`.
- **`audit-index.md` и `audit-methodology.md`** — `verified`, но без строки «Источники:» (прямое противоречие смыслу verified).
- **Опечатки в `dev-tests-catalog.md`:** `debate-preflight.test.t` и `sse-parser.test.tss`.

**Оценка:** 50%. Wiki хорошо структурирована и автогенерируется, но статусы ненадёжны, цифры устарели, дубликаты и противоречия мешают использовать её как source of truth.

### 4.5. Критерий 5: Безопасность — 35% ❌

**Сильные стороны:**

- `SecurityService`: AES-GCM 256-бит, PBKDF2-HMAC-SHA-256 с `ITERATIONS = 600000` (OWASP 2023), chunked base64 по 8192, безопасный `toJSON()` → `{ redacted: true }`.
- `bootstrap-state.ts`: snapshot ключей в module-scope, не на `globalThis` (защита от XSS).
- `agents/agent-permissions.ts` (11858 байт): система permissions.
- `prompt-security-service.ts`: eval/фильтрация промтов.
- `ws-auth.mjs`: `timingSafeEqual` (constant-time compare), `verifyWsUpgrade`.
- `sync-server.mjs`: Bearer auth, rate-limit, XFF trust opt-in (W6-024), WS maxPayload, SIGTERM drain.
- `adapters.mjs`: SSRF-гард `isPrivateIpLiteral` (блокирует 127.x, 169.254.x, ::1, localhost, AWS/GCP metadata).
- `browser-sidecar.mjs`: bind 127.0.0.1, optional bearer.
- PII-редакция: трейсы, память, чат, tool-вывод, event log.
- Dangerous-блоклист: CSAM/самоповреждение/оружие/наркотики (W4-026).
- LLM tool args: отклонение невалидного JSON (W8-009).
- Docker: `no-new-privileges`, `cap_drop: ALL`, `read_only`, `tmpfs`, nginx-unprivileged (non-root, 8080).
- `SyncServer`: bind к loopback против MITM (H-15).
- CORS-proxy с `CORS_ORIGIN` env (BLD-21).

**Критические проблемы (по `dev-status-critical.md`):**

1. **KeyVault fail-open + deviceKey в plaintext (localStorage)** — шифрование ключей обесценивается; нужен passphrase-UI.
2. **API-ключи/секреты в открытом виде в IndexedDB** — зависит от vault.
3. **Multi-tenant IDOR / общий SYNC_SECRET / WS cross-tenant leak** — нужен server-скоупинг.
4. **CSAM/модерация изображений отсутствует** — требуется внешний сервис.

**Дополнительные риски:**

- `GovernanceService.evaluate` по умолчанию **fail-open** (`allow`), тогда как capability-проверка fail-closed.
- Неаутентифицированные мутации `PolicyService`.
- Дефолтные политики заданы, но не подключены к исполнению.
- Два параллельных аудит-лога.
- `browser-use` и `computer-act` за kill-switch env (по умолчанию OFF — осознанное включение оператором).
- `BROWSER_USE_ALLOWED_DOMAINS` — опциональный allowlist, без него — unrestricted.

**Противоречие в документации:** `comp-security-crypto.md`, `comp-config.md`, `panel-providers.md` (все `verified`) называют plaintext-хранилище ключей «осознанным single-user дизайном», а `dev-status-critical.md` — критической проблемой. Это создаёт ложное ощущение безопасности при чтении comp-*.md.

**Оценка:** 35%. Криптография и network-hardening отличные, но критические уязвимости (plaintext keys, fail-open vault, IDOR, отсутствие CSAM-модерации) делают проект небезопасным для multi-user/multi-tenant production.

### 4.6. Критерий 6: Production-ready — 45% ⚠️

**Готово:**

- Docker multi-stage с security hardening (non-root nginx-unprivileged, `no-new-privileges`, `cap_drop: ALL`, `read_only`, `tmpfs`).
- Docker-compose с 2 профилями: `dev` (HTTP loopback) и `prod` (HTTPS + HTTP→HTTPS redirect).
- CLI `cli/superagents.mjs` с 5 командами: `onboard`, `doctor`, `db-backup`, `run`, `configure budget`.
- `npm run build` (tsc -b + vite build), `npm run typecheck`, `npm run lint`, `npm run test:stable`.
- `dependency-cruiser` (0 нарушений), `madge --circular` для kernel.
- `.env.example` (151 строка, 40+ переменных, хорошо сгруппированы, security warnings S1-08, L-4, BLD-10).
- `Dockerfile` healthcheck (wget / 30s).
- `docker-compose.yml` healthcheck (interval 30s, retries 3).
- Resource limits: memory 512M, cpus 1.0.
- Logging: json-file, max-size 10m, max-file 3.
- `upload-sourcemaps.mjs` для Sentry/Datadog.

**Не готово:**

- **`DeployBundleService`** — статическая заглушка (`BLOCKED-RUNTIME`).
- **`HealthSlaService`** — `@deprecated MOCK`.
- **Критические security-блокеры** (см. §4.5) — не закрыты.
- **External observability** — нет интеграции с Sentry/Prometheus/Grafana (только sourcemaps upload).
- **`test:stable`** — курируемый набор, но неполный (`dev-status-debt.md`: «deploy-гейт без тестов, `test:stable` неполный, `--ignore-scripts` (W4-001/002/036)»).
- **CI: deploy-гейт без тестов** — production-deploy может пройти с broken-тестами.
- **Cross-tab state sync:** последний пишущий побеждает, silent message loss.
- **`isStaleSessionWrite`** — guard обходится через `SessionRepository.save`.
- **Backup:** CLI `db-backup` копирует `data/*.json` и `*.bin` — нет WAL/replay, нет encryption-at-rest для backup.
- **No external secrets integration** (Vault, AWS Secrets Manager) — `external-secrets-service.ts` существует, но не интегрирован в default-config.
- **Prompt-versioning: 156 unversioned «You are…»** — нет A/B/version-rollback для промтов.

**Оценка:** 45. Есть Docker, CLI, CI-scripts, но critical-blockers (security, deploy stub, observability gaps) не позволяют рекомендовать к production-деплою без доработки.

### 4.7. Критерий 7: UX / панели — 60% ⚠️

**Сильные стороны:**

- **268+ панелей** в 20 разделах (`panels-catalog.md`).
- **977 .tsx-компонентов** в 140 категориях.
- **5 route-registry файлов** (1845 строк) — единый source-of-truth для навигации с dev-time guards против duplicate IDs (FA-01).
- **Lazy-loading панелей** через `PanelLoader.tsx`.
- **i18n** — русский и английский, 22 namespace'а переводов (`src/i18n/translations/{ru,en}/`).
- **OnboardingWizard** для первичной настройки.
- **Mermaid-диаграммы** в Wiki-панели.
- **TipTap** rich-text редактор для промтов.
- **Monaco Editor** для кода.
- **XYFlow/vis-network** для графов.
- **Framer Motion** для анимаций.
- **OnboardingWizard**, **CommandPalette**, **GlobalErrorBoundary**, **AlertLayer**.
- **Theme-init** — нет FOUC для темы.
- **Smoke-тесты:** `panel-smoke-tests.test.tsx`, `wrapper-panels-smoke.test.tsx`.

**Слабые стороны:**

- **112/185 панелей без co-located тестов** (по `coverage-matrix.md`).
- **9 панелей с export без import** — round-trip нарушен.
- **8 панелей без статьи Wiki:** `exceptions`, `memory-center`, `nav-graph`, `defect-map`, `wiki-brain`, `architecture-map`, `plugins`, `plugin-marketplace`.
- **62 TechniquePanels** — по одной панели на каждую debate-quality technique, требуют рефакторинга в generic.
- **5 budget-панелей** (BudgetPanel, CostsPanel, CostAnalyticsPanel, CostOptimizationPanel, BudgetAlertsPanel) — дублирование, в `deferred-works` отмечено «5 → BudgetHub 🔴 MERGE».
- **4 health-панели** — дублирование, «4 → HealthPanel 🟡 MERGE».
- **6 Research-панелей** без чёткого разделения.
- **Cognitive overload:** 268 панелей в 20-22 разделах (расхождение в подсчётах Wiki).
- **Hot-path performance:** ChatSidebar ре-рендерит на ~60fps, VisGraph полный teardown на любое изменение.
- **Feature-flag UI:** `as unknown as Record<string, boolean>` (W6-018) — небезопасный доступ.
- **`panel-governance.md`** — единственная честная `needs-check` panel-*.

**Оценка:** 60%. UI огромный и функциональный, но перегруженный (268 панелей), с дублированием и низким тестовым покрытием.

---

## 5. План актуализации Wiki

> Физически файлы `docs/wiki/*.md` не редактируются вручную — они автогенерируются из корпуса `src/components/WikiPanel` через `scripts/gen-wiki-docs.mjs`. Поэтому «обновить Wiki» = обновить **исходный корпус** + **генераторы**, а затем перегенерировать.

### 5.1. P0 — критические правки (сделать немедленно)

| #   | Что сделать                                                                                                                                                                                                                            | Где (исходник)                                                                    | Почему                                               |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------- |
| 1   | Исправить число стратегий роутинга: 7, не 9. Удалить `auto` и `cost` из описания или добавить их в `RoutingStrategy` тип                                                                                                               | `src/components/WikiPanel/` → comp-routing, `src/kernel/services/router-types.ts` | Прямое расхождение с кодом, вводит в заблуждение     |
| 2   | Согласовать «78% vs 39% панелей с тестами» — либо объяснить методику, либо привести к одному числу                                                                                                                                     | `dev-status-testing` и `coverage-matrix` в WikiPanel                              | Внутреннее противоречие                              |
| 3   | Понизить статус `verified` → `needs-check` для comp-*.md с расхождениями или скрытыми критическими проблемами: `comp-routing`, `comp-security-crypto`, `comp-fleet-governance`, `comp-observability`, `comp-key-management`            | `src/components/WikiPanel/`                                                       | 101 verified-статья без тестов — недоверие к статусу |
| 4   | Понизить статус `verified` → `needs-check` для panel-*.md со скрытыми ограничениями: `panel-builder`, `panel-fleet`, `panel-providers`, `panel-observability`, `panel-budget`                                                          | `src/components/WikiPanel/`                                                       | Скрытые критические проблемы                         |
| 5   | Исправить число материалов: 286 → 287 в README, 434 → 427 в `docs-inventory`                                                                                                                                                           | `scripts/gen-wiki-docs.mjs`, `scripts/gen-docs-inventory.mjs`                     | Устаревшие числа                                     |
| 6   | Удалить упоминания несуществующих сервисов: `WarmupService`, `NotificationService` (как отдельный), `PoolSelectorService`, `IStorageAdapter` (переименовать в `KeyPoolSelector`, `NotificationWebhookService`, `ILocalStorageAdapter`) | `docs/SERVICES_RU.md` + comp-overview в WikiPanel                                 | Фантомные сущности                                   |
| 7   | Добавить секцию «Критические проблемы безопасности» в `comp-security-crypto` и `comp-key-management` со ссылкой на `dev-status-critical`                                                                                               | `src/components/WikiPanel/`                                                       | Устранить противоречие «by design» vs «критично»     |

### 5.2. P1 — важные правки

| #   | Что сделать                                                                                                                                                                         | Где                                         | Почему               |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | -------------------- |
| 8   | Обновить число тестов: 486 → ~623 в `dev-tests-catalog`                                                                                                                             | `scripts/gen-wiki-tests.mjs`                | Устаревшие данные    |
| 9   | Зафиксировать 17 rivals-каталогов (а не 19), явно указать пропуск rivals8 и rivals17 в нумерации                                                                                    | `deferred-works-features` + comp-rivals-lab | Расхождение с кодом  |
| 10  | Консолидировать 6 Research-статей: оставить `panel-research-cockpit` (основная), остальные переименовать в «Research Engine — расширения» / «отчёты» / «расширенные» как подразделы | `src/components/WikiPanel/`                 | Дубликаты            |
| 11  | Консолидировать 5 budget-панелей → одну `panel-budget` с подразделами (в соотв. с `deferred-works` «BudgetHub 🔴 MERGE»)                                                            | `src/components/WikiPanel/`                 | Дублирование         |
| 12  | Консолидировать 4 health-панели → одну `panel-health` (в соотв. с «HealthPanel 🟡 MERGE»)                                                                                           | `src/components/WikiPanel/`                 | Дублирование         |
| 13  | Добавить явную маркировку `@deprecated MOCK` для `HealthSlaService` и `DeployBundleService` в `comp-observability` и `comp-fleet-governance`                                        | `src/components/WikiPanel/`                 | Скрытые mock-сервисы |
| 14  | Добавить статьи Wiki для 8 панелей без документации: `exceptions`, `memory-center`, `nav-graph`, `defect-map`, `wiki-brain`, `architecture-map`, `plugins`, `plugin-marketplace`    | `src/components/WikiPanel/`                 | Пробелы в покрытии   |
| 15  | Исправить опечатки в `dev-tests-catalog`: `debate-preflight.test.t` → `.test.ts`, `sse-parser.test.tss` → `.test.ts`                                                                | `scripts/gen-wiki-tests.mjs`                | Опечатки             |
| 16  | Документировать 16 дубликатов имён событий в `dev-event-catalog` как технический долг (с планом устранения)                                                                         | `src/components/WikiPanel/`                 | Зафиксированный долг |
| 17  | Зафиксировать баг `KeyStateStore` (чтение `keystore_store_states` vs запись `keystate_store_states`) в `comp-key-management` как открытый дефект                                    | `src/components/WikiPanel/`                 | Зафиксированный баг  |
| 18  | Обновить «≈1000 файлов» в `audit-overview` → актуальное число (несколько тысяч)                                                                                                     | `src/components/WikiPanel/`                 | Устаревшее           |

### 5.3. P2 — желаемые правки

| #   | Что сделать                                                                                                                                       | Где                                                        | Почему                       |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ---------------------------- |
| 19  | Консолидировать 4 debate-статьи (`comp-debate-runtime` + `comp-flow-debate` + `comp-debate-techniques` + `comp-debateplus`) → одна с подразделами | `src/components/WikiPanel/`                                | Дубликаты                    |
| 20  | Консолидировать 6 LLM-статей (`comp-llm-pipeline` + `comp-llm-adapters` + `comp-middleware-core` + 3 decorator-статьи) → одна с подразделами      | `src/components/WikiPanel/`                                | Дубликаты                    |
| 21  | Консолидировать 2 lenses-статьи (`panel-lenses` + `panel-lenses-crystals`) → одна                                                                 | `src/components/WikiPanel/`                                | Дубликат                     |
| 22  | Включить результаты аудитов волн 2-8 в Wiki (сейчас изолированы в `docs/audits/waves/`) — добавить сводку в `audit-overview` и `audit-index`      | `src/components/WikiPanel/`                                | Изолированные данные         |
| 23  | Заполнить `audit-defect-*.md` (12 файлов) реальными найденными дефектами из `docs/audits/waves/` — сейчас это чек-листы по 30-50 строк            | `src/components/WikiPanel/`                                | Чек-листы без конкретики     |
| 24  | Заполнить `dev-status-*.md` (10 файлов) конкретными активными задачами — сейчас это «мостики» к `docs/known-issues-deferred.md`                   | `src/components/WikiPanel/`                                | Лаконичные мосты             |
| 25  | Расширить `audit-methodology` и `audit-index` строкой «Источники:» для соответствия статусу `verified`                                            | `src/components/WikiPanel/`                                | Противоречие смыслу verified |
| 26  | Добавить страницы для 19 `rivals<N>` каталогов с объяснением, зачем столько поколений                                                             | `src/components/WikiPanel/` + новый comp-rivals-history.md | Неясная архитектура          |

### 5.4. P3 — долгосрочные улучшения

| #   | Что сделать                                                                                                                  | Зачем                                |
| --- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| 27  | Внедрить автопроверку: статус `verified` присваивается только если есть co-located тест или явная manual-verification-запись | Устранить 101 verified-без-тестов    |
| 28  | Добавить в Wiki автоматическую проверку числа файлов/тестов/сервисов против кода (через gen-скрипты)                         | Устранить устаревшие числа в будущем |
| 29  | Рефакторинг 62 TechniquePanels → generic-панель (по `deferred-works` §5.6)                                                   | Снизить cognitive overload           |
| 30  | Round-trip для 9 панелей с export-без-import                                                                                 | Функциональный пробел                |

---

## 6. Roadmap доработок кода (P0-P3)

### 6.1. P0 — критические (блокируют production-релиз)

| #   | Задача                                                                                                               | Затронутые файлы                                                                                        | Сложность |
| --- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | --------- |
| 1   | **Passphrase-vault UI**: реализовать `KeyVault` с passphrase, ключи в IndexedDB зашифрованы, не plaintext            | `src/kernel/services/key-management/key-vault.ts`, `src/kernel/security.ts`, новый PassphraseVaultPanel | Высокая   |
| 2   | **Multi-tenant server-скоупинг**: убрать общий `SYNC_SECRET`, добавить per-company secret; WS cross-tenant isolation | `server/sync-server.mjs`, `server/ws-auth.mjs`, `server/company-store.mjs`                              | Высокая   |
| 3   | **Fix KeyVault fail-open**: при ошибке vault не должен открывать доступ — fail-closed                                | `src/kernel/services/key-management/key-vault.ts`                                                       | Средняя   |
| 4   | **CSAM-модерация изображений**: интеграция с external moderation API (Azure Content Safety, AWS Rekognition)         | Новый сервис в `src/kernel/services/moderation/`                                                        | Средняя   |
| 5   | **CI: deploy-гейт с тестами**: `npm run test:stable` в pre-deploy step, блокировка при fail                          | `.github/workflows/`, `package.json` `scripts`                                                          | Низкая    |
| 6   | **Fix `KeyStateStore` персист-баг**: унифицировать ключ `keystore_store_states` vs `keystate_store_states`           | `src/kernel/services/key-state-store.ts:72,148,164`                                                     | Низкая    |
| 7   | **`GovernanceService.evaluate` fail-closed по умолчанию**                                                            | `src/kernel/services/governance-service.ts`                                                             | Низкая    |

### 6.2. P1 — важные

| #   | Задача                                                                                                                                                                    | Затронутые файлы                                              | Сложность |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | --------- |
| 8   | **Builder интеграция с killer-сервисами**: подключить crystal/synthesis/lens/time-machine к `CognitiveBuilder`                                                            | `src/components/BuilderPanel/CognitiveBuilder.tsx`            | Высокая   |
| 9   | **`DeployBundleService` реальная реализация**: убрать `BLOCKED-RUNTIME` stub                                                                                              | `src/kernel/services/deploy/deploy-bundle-service.ts`         | Высокая   |
| 10  | **`HealthSlaService` реальная реализация**: убрать `@deprecated MOCK`                                                                                                     | `src/kernel/services/health-sla-service.ts`                   | Средняя   |
| 11  | **Тесты для observability-сервисов**: `metrics-service`, `monitoring-service`, `timeline-service`, `trace-service`, `admin-service`, `causal-timeline-service`            | Новые `.test.ts` в `src/kernel/services/`                     | Средняя   |
| 12  | **Тесты для key-management-сервисов**: `KeyService`, `KeyStateStore`, `GroupManagerService`, `SessionAffinityStore`, `RotationService`, `KeyIntelligencePipeline`         | Новые `.test.ts`                                              | Средняя   |
| 13  | **Тесты для bootstrap**: `bootstrap.ts`, `kernel.ts`, `runtime.ts`, `bootstrap-phases.ts`                                                                                 | Новые `.test.ts`                                              | Средняя   |
| 14  | **Fix 16 дубликатов имён событий** в `event-registry.ts`                                                                                                                  | `src/kernel/events/event-registry.ts`                         | Средняя   |
| 15  | **Fix `registerTransient` cleanup**: transient-инстансы должны уничтожаться `clear()`                                                                                     | `src/kernel/container.ts`                                     | Низкая    |
| 16  | **Fix race conditions (6 проблем из §4.2)**                                                                                                                               | См. `docs/known-issues-deferred.md` §2                        | Средняя   |
| 17  | **Fix performance hot-paths (10 проблем из §4.2)**                                                                                                                        | См. `docs/known-issues-deferred.md` §4                        | Средняя   |
| 18  | **LLM-адаптеры без тестов**: `GroqAdapter`, `NvidiaNIMAdapter`, `CloudflareAdapter`, `QwenAdapter`, `KimiAdapter`, `MiniMaxAdapter`, `DeepSeekAdapter`, `CerebrasAdapter` | Новые `.test.ts` в `src/llm/{provider}/`                      | Средняя   |
| 19  | **Dexie migration test до v43** (сейчас проверяет до v35)                                                                                                                 | `src/kernel/services/storage/dexie-schema-versioning.test.ts` | Средняя   |
| 20  | **Prompt-versioning: 156 unversioned «You are…»** — добавить версионирование                                                                                              | `src/kernel/services/prompt-version-service.ts` + промты      | Высокая   |

### 6.3. P2 — желаемые

| #   | Задача                                                                                          | Сложность |
| --- | ----------------------------------------------------------------------------------------------- | --------- |
| 21  | Включить `SemanticRouter`, `CanaryRouter`, `CompressRoute` в default-chain (с product-конфигом) | Средняя   |
| 22  | Round-trip export/import для 9 панелей                                                          | Средняя   |
| 23  | Реализовать отсутствующие стратегии роутинга `auto` и `cost` (или убрать из Wiki)               | Низкая    |
| 24  | `as never` → реальный тип в AGEMS/Dexie-слое                                                    | Средняя   |
| 25  | `as unknown as Record<string, boolean>` в feature-flag UI → типизированный доступ               | Низкая    |
| 26  | ReDoS-риски (6 мест): использовать `regex-safe` утилиту                                         | Низкая    |
| 27  | Singleton `ArgumentGraphService` cross-session clobber → per-session instance                   | Средняя   |
| 28  | CacheDecorator `streamMessage` in-flight dedup                                                  | Средняя   |
| 29  | Retrieval O(N) сканы → индексы (W8-012/013/014/015)                                             | Высокая   |
| 30  | External secrets integration (Vault, AWS Secrets Manager) с `external-secrets-service.ts`       | Средняя   |

### 6.4. P3 — долгосрочные

| #   | Задача                                                                      | Сложность |
| --- | --------------------------------------------------------------------------- | --------- |
| 31  | Рефакторинг 62 TechniquePanels → generic-панель                             | Высокая   |
| 32  | Консолидация 5 budget-панелей → BudgetHub                                   | Средняя   |
| 33  | Консолидация 4 health-панелей → HealthPanel                                 | Средняя   |
| 34  | Консолидация 6 Research-панелей                                             | Средняя   |
| 35  | Монолитный `dexie-schema.ts` (3764 LoC) → разбить по доменам                | Высокая   |
| 36  | Монолитный `event-registry.ts` (2555 LoC, 564 события) → разбить по доменам | Высокая   |
| 37  | 19 `rivals<N>` каталогов — консолидация или документирование поколений      | Средняя   |
| 38  | Sentry/Prometheus/Grafana integration (external observability)              | Средняя   |

---

## 7. Риски

### 7.1. Технические риски

| #   | Риск                                                                          | Severity     | Вероятность                 | Митигация                      |
| --- | ----------------------------------------------------------------------------- | ------------ | --------------------------- | ------------------------------ |
| 1   | Plaintext API-ключи в IndexedDB — компрометация через XSS / физический доступ | **Critical** | Высокая                     | P0-#1: passphrase-vault        |
| 2   | Multi-tenant IDOR — один SYNC_SECRET на все компании                          | **Critical** | Высокая (если multi-tenant) | P0-#2: server-скоупинг         |
| 3   | KeyVault fail-open — при ошибке vault доступ открывается                      | **Critical** | Средняя                     | P0-#3: fail-closed             |
| 4   | CSAM/image moderation отсутствует — юридическая ответственность               | **Critical** | Низкая, но катастрофическая | P0-#4: external moderation API |
| 5   | Race conditions в DebateEngine/MemoryEngine/SchedulerService — потеря данных  | High         | Средняя                     | P1-#16: fix 6 race conditions  |
| 6   | O(n²) hot-paths в memory write-path — деградация на больших объёмах           | High         | Высокая при scale           | P1-#17: fix 10 perf problems   |
| 7   | `as never`/`as unknown` — обход типизации, фантомные поля в DB                | Medium       | Высокая                     | P2-#24, P2-#25                 |
| 8   | 6 ReDoS-риск-мест с user regex                                                | Medium       | Низкая                      | P2-#26: regex-safe             |
| 9   | CacheDecorator без in-flight dedup — кэш-промахи под нагрузкой                | Medium       | Средняя                     | P2-#28                         |
| 10  | Bootstrap/kernel/runtime без тестов — регрессии не ловятся                    | Medium       | Средняя                     | P1-#13: тесты bootstrap        |
| 11  | 16 дубликатов имён событий — undefined behavior при emit                      | Medium       | Низкая                      | P1-#14: fix duplicates         |
| 12  | Dexie migration test отстаёт (v35 vs v43) — миграции не проверены             | Medium       | Низкая                      | P1-#19: test до v43            |
| 13  | `registerTransient` не cleanup — утечка памяти при интенсивном использовании  | Low          | Средняя                     | P1-#15: fix cleanup            |
| 14  | Prompt-versioning: 156 unversioned промтов — нет A/B/rollback                 | Low          | Высокая                     | P1-#20: версионирование        |

### 7.2. Продуктовые риски

| #   | Риск                                                                                   | Severity | Митигация                                    |
| --- | -------------------------------------------------------------------------------------- | -------- | -------------------------------------------- |
| 1   | Cognitive overload: 268 панелей в 20-22 разделах — пользователь теряется               | High     | P3-#31-#34: консолидация                     |
| 2   | Builder не интегрирован с killer-сервисами — маркетинговое обещание не выполняется     | High     | P1-#8: интеграция                            |
| 3   | Fleet только projection — «управление парком» не работает                              | Medium   | Зафиксировать в Wiki как «панель наблюдения» |
| 4   | `HealthSlaService` mock — SLA-метрики нереальные                                       | Medium   | P1-#10: реальная реализация                  |
| 5   | `DeployBundleService` stub — нет one-click deploy                                      | Medium   | P1-#9: реализация                            |
| 6   | 8 панелей без статьи Wiki — пользователь не находит документацию                       | Low      | P1-#14: добавить статьи                      |
| 7   | 9 панелей с export-без-import — round-trip нарушен, данные «застревают» в export-файле | Medium   | P2-#22: round-trip                           |
| 8   | 101 verified-статья без тестов — недоверие к статусу Wiki                              | Medium   | P3-#27: автопроверка статуса                 |
| 9   | 10+ внутренних противоречий Wiki — пользователь не понимает, чему верить               | Medium   | P0-#2, P0-#3: согласовать                    |
| 10  | Computer/Browser Use за kill-switch по умолчанию OFF — фича недоступна из коробки      | Low      | Документировать как opt-in                   |

### 7.3. Юридические и compliance-риски

| #   | Риск                                                                                       | Severity     | Митигация                  |
| --- | ------------------------------------------------------------------------------------------ | ------------ | -------------------------- |
| 1   | CSAM-модерация отсутствует — юридическая ответственность при user-generated images         | **Critical** | P0-#4: external moderation |
| 2   | Multi-tenant без isolation — GDPR/CCPA violation (cross-tenant data leak)                  | **Critical** | P0-#2: server-скоупинг     |
| 3   | Plaintext API-ключи — нарушение «reasonable security practices» (FTC, GDPR Art. 32)        | High         | P0-#1: passphrase-vault    |
| 4   | Dangerous-блоклист (CSAM/самоповреждение/оружие/наркотики) — есть, но без image-moderation | Medium       | P0-#4                      |
| 5   | 156 unversioned промтов — нет audit trail для regulated industries                         | Medium       | P1-#20                     |

---

## 8. Сводная карта подсистем и их готовности

| Подсистема                          | Заявлено в Wiki                                                            | Реализовано в коде                                  | Готовность                                 |
| ----------------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------ |
| **Kernel (bootstrap, DI, runtime)** | `comp-kernel-boot` (verified), `comp-di-container` (verified)              | ✅ 651+559+252+226 LoC, 4 теста                     | 85% (без тестов bootstrap)                 |
| **EventBus**                        | `comp-event-bus` (verified), `dev-event-catalog` (verified)                | ✅ 564 события, Zod-валидация, DLQ                  | 80% (16 дубликатов имён)                   |
| **DAL**                             | `comp-dal-repositories` (verified)                                         | ✅ 26 репозиториев, 18 с тестами                    | 75%                                        |
| **Persistence (Dexie)**             | `comp-persistence` (verified)                                              | ✅ v43, 136 таблиц                                  | 70% (migration test отстаёт)               |
| **Security/Crypto**                 | `comp-security-crypto` (verified)                                          | ✅ AES-GCM 256, PBKDF2 600K                         | 50% (vault fail-open, plaintext keys)      |
| **Key Management**                  | `comp-key-management` (verified)                                           | ✅ KeyService 1149 LoC, 13 подсервисов              | 45% (6 без тестов, персист-баг)            |
| **Routing**                         | `comp-routing` (verified)                                                  | ✅ 7 стратегий, 12 router-* сервисов                | 65% (9 vs 7 в Wiki)                        |
| **LLM Adapters**                    | `comp-llm-adapters` (verified), 14 comp-adapter-*                          | ✅ 14 own + 27 SUPPORTED_PROVIDERS                  | 70% (7/14 с тестами)                       |
| **LLM Decorators**                  | 3 comp-decorator-* (verified)                                              | ✅ 11/11 с тестами                                  | 95% (3 вне default-chain)                  |
| **LLM Pipeline**                    | `comp-llm-pipeline`, `comp-middleware-core` (verified)                     | ✅ middleware-pipeline, flyweight                   | 85%                                        |
| **Debate Runtime**                  | `comp-debate-runtime`, `comp-flow-debate` (verified)                       | ✅ 279 файлов, 37 978 строк, 107 тестов             | 90%                                        |
| **Debate Techniques**               | `comp-debate-techniques` (verified)                                        | ✅ 96 техник, 33 BUILTIN_STRATEGIES                 | 85%                                        |
| **Memory**                          | `comp-memory`, `comp-flow-knowledge` (verified)                            | ✅ 7 магазинов, MemoryPalace, summarizer            | 70% (O(n²) write-path, triple-duplication) |
| **Knowledge/RAG**                   | `comp-knowledge-rag` (verified)                                            | ✅ hybrid-retrieval, embedding-service              | 75% (O(N) scans, no batching)              |
| **Wiki Brain**                      | — (без статьи)                                                             | ✅ 23 файла, 7 тестов                               | 75% (нет статьи)                           |
| **Tools/MCP**                       | `comp-tools-mcp`, `comp-flow-tools` (verified)                             | ✅ ToolService 989 LoC, 10 инструментов, meriyah    | 75% (Sandbox без тестов)                   |
| **Computer/Browser Use**            | `comp-flow-computer-use` (verified), `computer-browser-use`                | ⚠️ За kill-switch env по умолчанию OFF              | 50% (opt-in only)                          |
| **Agents/Roles**                    | `comp-agents-roles-skills` (verified)                                      | ✅ 15 встроенных агентов, AgentService 1234 LoC     | 80%                                        |
| **Crews/Councils**                  | `comp-crews-councils` (verified)                                           | ✅ Crew 1420 LoC, Council 1616 LoC                  | 80%                                        |
| **Frontier/Diversity**              | `comp-frontier-diversity` (documented)                                     | ✅ agent-diversity (779 LoC)                        | 70%                                        |
| **Rivals Lab**                      | `comp-rivals-lab` (documented), `panel-rival-labs`, `panel-rivals-catalog` | ⚠️ 17 каталогов (не 19), без 8 и 17                 | 65%                                        |
| **Synthesis/Forum**                 | `comp-synthesis-forum` (verified)                                          | ✅ Synthesis 995 LoC, Forum 900 LoC                 | 80%                                        |
| **Junction/Lens/Crystal**           | `comp-flow-*`, 3 panel-*                                                   | ✅ Junction 724, Lens 854, Crystal 689 LoC          | 75%                                        |
| **Builder**                         | `panel-builder` (verified)                                                 | ❌ Не вызывает killer-сервисы                       | 30%                                        |
| **Fleet**                           | `panel-fleet` (verified)                                                   | ❌ Только projection                                | 35%                                        |
| **Governance**                      | `panel-governance` (needs-check)                                           | ⚠️ Fail-open по умолчанию                           | 40%                                        |
| **Deploy**                          | —                                                                          | ❌ Stub (`BLOCKED-RUNTIME`)                         | 10%                                        |
| **Health SLA**                      | `panel-observability` (verified)                                           | ❌ `@deprecated MOCK`                               | 15%                                        |
| **Observability**                   | `comp-observability` (verified)                                            | ✅ 7 сервисов, без тестов                           | 55%                                        |
| **Budget/Pricing**                  | `comp-budget-pricing`, 5 panel-* (verified)                                | ✅ BudgetService 698, PricingService                | 65% (дублирование панелей)                 |
| **Time Travel**                     | `comp-time-travel` (verified)                                              | ✅ TimeMachineService, TemporalReplayService        | 75%                                        |
| **Event Sourcing**                  | `comp-event-sourcing` (verified)                                           | ✅ EventRecorder (WAL, 300-event cap)               | 65% (WAL truncation)                       |
| **Causal Debugger**                 | —                                                                          | ✅ CausalDebugger (5 компонентов)                   | 70%                                        |
| **Chat**                            | `comp-chat`, `comp-flow-chat`, `panel-chat` (verified)                     | ✅ ChatExecutor 990, useChatStore 2727 LoC          | 85%                                        |
| **Sessions**                        | `panel-sessions` (verified)                                                | ✅ SessionManager, session-affinity                 | 75%                                        |
| **Channels/Groups**                 | `panel-channels`, `panel-groups`, `panel-group-chat` (verified)            | ✅ ChannelService, GroupManager                     | 75%                                        |
| **Scheduler**                       | `panel-scheduler` (verified)                                               | ✅ SchedulerService (race-condition risk)           | 65%                                        |
| **Tasks**                           | `panel-tasks` (verified)                                                   | ✅ TasksPanel с тестами                             | 80%                                        |
| **SRE Agent**                       | `panel-sre` (verified)                                                     | ✅ SreAgent с journal+tools, SREAgentPanel с тестом | 85%                                        |
| **Assistant**                       | `panel-assistant` (verified)                                               | ✅ AssistantService 6803 LoC, 9 sub-services        | 80%                                        |
| **Director**                        | `panel-director` (verified)                                                | ✅ ConversationDirectorService, DirectorStore       | 75%                                        |
| **Personas**                        | `panel-persona` (verified)                                                 | ✅ PersonaService 1165 LoC, marketplace             | 80%                                        |
| **Eval/Elo**                        | `comp-eval-elo`, `panel-eval` (verified)                                   | ✅ EvalDatasetService, Elo 400 LoC                  | 75%                                        |
| **Plugins**                         | — (без статьи)                                                             | ✅ Plugin host/loader/worker (1602 LoC, 5 тестов)   | 70% (нет статьи)                           |
| **Integrations (n8n, Telegram)**    | `comp-messaging-integrations` (verified)                                   | ✅ n8n-service, telegram-service                    | 75%                                        |
| **Connectors**                      | `panel-integrations` (verified)                                            | ✅ ConnectorsPanel (9 компонентов)                  | 75%                                        |
| **MCP**                             | `panel-integrations` (verified)                                            | ✅ mcp-service, MCPPanel                            | 75%                                        |
| **Webhooks**                        | `panel-integrations` (verified)                                            | ✅ WebhooksPanel, notification-webhook-service      | 75%                                        |
| **Analytics**                       | `panel-analytics` (verified)                                               | ✅ AnalyticsPanel (9 компонентов)                   | 75%                                        |
| **Wiki Panel**                      | `panel-wiki` (verified)                                                    | ✅ WikiPanel с 9+ каталогами                        | 80%                                        |
| **Documentation Health**            | `docs-health` (verified)                                                   | ✅ DocsHealthPanel с тестом                         | 80%                                        |
| **Sync Server**                     | —                                                                          | ✅ sync-server.mjs 1286, ws-auth, heartbeat         | 75% (multi-tenant risk)                    |
| **CLI**                             | —                                                                          | ✅ cli/superagents.mjs 202 LoC, 5 команд            | 90%                                        |
| **Docker**                          | —                                                                          | ✅ Multi-stage, hardening, 2 профиля                | 85%                                        |
| **E2E Tests**                       | —                                                                          | ✅ 17 Playwright specs                              | 75%                                        |
| **Wiki Documentation**              | (это сама Wiki)                                                            | 287 статей, 9 генераторов                           | 50% (10+ противоречий)                     |

---

## 9. Заключение

SuperAgents OS — это **технически впечатляющий проект** с зрелой архитектурой (event-driven + DI + 83 фазы bootstrap + 564 Zod-валидированных события + 26 DAL-репозиториев + 11/11 LLM-декораторов с тестами + 96 debate-техник). Объём кода (kernel ~247 KLoC, components 977 .tsx) и продуманность слоёв (`contracts → dal → events → services → state → instances → service-registration → bootstrap`) соответствуют функционально-богатой multi-agent OS.

**Однако проект находится в переходном состоянии между research-grade и production-grade:**

1. **Безопасность — главный блокер.** Четыре критические уязвимости (plaintext keys, fail-open vault, multi-tenant IDOR, нет CSAM-модерации) делают проект небезопасным для production-деплоя в текущем виде. Эти проблемы известны (`dev-status-critical.md`), но не отражены в большинстве comp-*.md статей, что создаёт ложное ощущение безопасности.

2. **Wiki системно расходится с кодом.** 10+ внутренних противоречий, устаревшие числа, 101 verified-без-тестов, дубликаты (6+ групп), скрытые mock-сервисы. Метка `verified` слабо связана с реальной верификацией — это снижает доверие к Wiki как к source of truth.

3. **Ключевые маркетинговые фичи — заглушки.** Builder не интегрирован с killer-сервисами, Fleet только projection, Deploy stub, HealthSla mock, GovernanceService fail-open. Это не отражено в panel-*.md, что вводит пользователей в заблуждение.

4. **Тестовое покрытие неравномерное.** Kernel: 421 тест на ~247 KLoC (1.7/1KLoC — ниже среднего). LLM-декораторы: 11/11 (отлично). LLM-адаптеры: 7/14 (50%). Server: 8 файлов (20% по строкам). Components: 160/977 (16%). Критические сервисы (bootstrap, observability, key-management) без тестов.

**Рекомендованный путь к production:**

- **Фаза 1 (4-6 недель):** закрыть 7 P0-задач из Roadmap (§6.1) — security-блокеры + CI deploy-гейт + KeyStateStore персист-баг + GovernanceService fail-closed.
- **Фаза 2 (6-8 недель):** закрыть P1-задачи — Builder интеграция, Deploy/HealthSla реалии, тесты для observability/key-management/bootstrap, fix race conditions + perf hot-paths, LLM-адаптеры без тестов.
- **Фаза 3 (4-6 недель):** актуализировать Wiki (§5) — выполнить P0-P2 правки, согласовать противоречия, понизить статусы, консолидировать дубликаты.
- **Фаза 4 (8-12 недель):** P2-P3 — включить opt-in декораторы в default-chain, round-trip для 9 панелей, рефакторинг TechniquePanels, консолидация budget/health/research панелей, external observability integration.

**Итоговая оценка:** проект демонстрирует высокий инженерный уровень и амбициозную архитектуру, но для безопасного production-релиза требует ~2-3 месяца направленной доработки с фокусом на security, тестовое покрытие и актуализацию Wiki.

---

## Приложение A. Источники данных для отчёта

- **Код:** прямой анализ `src/kernel/` (1837 .ts, 247 755 строк), `src/llm/` (79 файлов, 12 301 строк), `src/components/` (977 .tsx, 140 категорий), `src/stores/` (53 файла, ~9000 строк), `server/` (9 файлов, 3523 строки), `cli/superagents.mjs` (202 строки).
- **Wiki:** прямой анализ 287 `.md` файлов в `docs/wiki/` (13 разделов), включая comp-overview, dev-status-_, coverage-matrix, panels-catalog, docs-inventory, docs-health, deferred-works-features, comp-routing, comp-security-crypto, comp-key-management, comp-fleet-governance, comp-observability, comp-debate-runtime, comp-memory, comp-tools-mcp, comp-persistence, comp-kernel-boot, comp-di-container, comp-event-bus, comp-flow-chat, comp-flow-debate, comp-flow-tools, panel-_ (15+ ключевых).
- **Архитектурные документы:** `docs/SYSTEM_MANIFEST.md`, `docs/SYSTEM_PASSPORT.md`, `docs/STRUCTURE.md`, `docs/known-issues-deferred.md` (828 строк), `docs/audits/waves/` (24 карты/карточки).
- **Конфигурация:** `package.json`, `Dockerfile`, `docker-compose.yml`, `.env.example`, `vitest.config.ts`, `eslint.config.js`, `.dependency-cruiser.cjs`.

## Приложение B. Сводка чисел

| Метрика                        | Значение           |
| ------------------------------ | ------------------ |
| Версия проекта                 | 4.5.0              |
| Всего .ts в `src/kernel/`      | 1837               |
| Всего строк в `src/kernel/`    | 247 755            |
| Тестов в `src/kernel/`         | 407                |
| Тестов в `src/stores/`         | 14                 |
| Всего .ts в `src/llm/`         | 79                 |
| Тестов в `src/llm/`            | 27                 |
| Всего .tsx в `src/components/` | 977                |
| Тестов в `src/components/`     | 160                |
| Серверных тестов               | 8                  |
| E2E (Playwright)               | 17                 |
| Фаз bootstrap                  | 83                 |
| Init-tiers                     | 8                  |
| LazyService-экспортов          | 396                |
| Событий в EventBus             | ~564               |
| DAL-репозиториев               | 26                 |
| Dexie schema version           | 43                 |
| Dexie таблиц                   | 136                |
| LLM-адаптеров (own)            | 14                 |
| LLM SUPPORTED_PROVIDERS        | 27                 |
| LLM-декораторов                | 11 (все с тестами) |
| Debate-техник                  | 96                 |
| BUILTIN_STRATEGIES             | 33                 |
| Rivals-каталогов               | 17 (не 19)         |
| Встроенных агентов             | 15                 |
| UI-панелей                     | 268+               |
| Wiki-статей                    | 287 (не 286)       |
| Файлов в `docs/**`             | 427 (не 434)       |
| Тестов в `src/` всего          | 623 (не 486)       |
| Стратегий роутинга             | 7 (не 9)           |
| Критических security-проблем   | 4                  |
| Файлов known-issues-deferred   | 828 строк          |

---

_Отчёт подготовлен на основе анализа репозитория по состоянию на 2026-11-06. Все числа и факты проверены прямой проверкой кода и/или цитатами из Wiki-документов._
