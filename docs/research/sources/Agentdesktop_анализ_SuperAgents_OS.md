# Agentdesktop как инфраструктурный чертёж для SuperAgents OS

## Глубокое техническое исследование

> **Дата:** 10 декабря 2026 г.
> **Объект:** [agentdesktop-dev/agentdesktop](https://github.com/agentdesktop-dev/agentdesktop) — v0.8.1 (последний тег `git ls-remote`), workspace-версия 0.1.1, 204★, 42 форка, 269 коммитов; анонс 2026-09 (ссылка `/blog/2026/09/introducing-agentdesktop/` в README); коммиты 2026-12-09/10 — проекту ~3 месяца, релизы выходят часто (v0.5.0→v0.8.1 видны в тегах).
> **Лицензия:** Apache-2.0 (проверено, `LICENSE`).
> **Метод:** клон `--depth 50`, построчное чтение исходников (8 крейтов, ~71k строк Rust; 12 provider-модулей; 2 фронтенда), чтение `docs/device-identity.md` и `docs/threat-model.md`, JSON Schema конфигов, proto-контракт; сравнение с 8 системами, 6 из которых верифицированы из первых рук в этой сессии (клоны/WebFetch/API), 2 — из предыдущих отчётов серии. Уровни доверия: **факт** (проверено по коду) / **внешний факт** (со страниц GitHub) / **предположение** (помечено явно). Полное разделение — в §13.
> **Главный вопрос:** что SuperAgents OS может перенять у Agentdesktop, чтобы стать **универсальной операционной средой для AI-агентов, инструментов, skills, моделей и когнитивных сущностей**?
> **Короткий ответ:** Agentdesktop — это не ОС и не агентная среда, а **fleet-контроль-плоскость для AI-инструментов разработчика** (Rust-демоны + gRPC-контроллер): discovery инструментов, инвентаризация MCP/skills/локальных моделей, декларативная конфигурация с reconciliation, mTLS+OIDC device identity, short-lived gateway-креденшалы и LLM-прокси. Это ровно тот слой, которого в SuperAgents OS нет: ОС управляет агентами _внутри_ браузера, но не видит и не настраивает _внешние_ инструменты. Переносить стоит **паттерны** (Provider-трейт discovery, ReconcilePlan с dry-run, secret-free инвентарь, pairing+credential-helper, JSON-Schema-контракты), а не код: 43k строк Rust-демона не встраиваются в браузерную ОС. Рекомендация: **изучать и переносить избирательно** (детали §11–12).

---

## 1. Executive Summary

**Что такое Agentdesktop (факты).** Open-source (Apache-2.0) «visibility and control for AI tools across your desktop fleet» — контроль-плоскость над AI-инструментами разработчика: обнаруживает установленные инструменты (Claude Code, Claude Desktop, Codex, Cursor, GitHub Copilot, Grok, OpenCode, VS Code, Pi, Ollama), инвентаризует их MCP-серверы, skills и локальные модели, применяет tool-native конфигурацию и sandbox-политику, подключает каждое устройство к LLM-шлюзу с user+device identity. Позиционирование: слой **над MDM** — MDM остаётся для деплоя ПО и posture, Agentdesktop добавляет AI-tool-aware слой.

**Стек и масштаб.** Rust-workspace из 8 крейтов (~71k строк): `agent` (43.4k — демон: daemon, reconcile, 12 providers, llm_proxy, identity, oidc, secret_store), `controller` (18.7k — fleet-контроллер: axum+gRPC, SQLite/PostgreSQL, device CA, JWT-issuer), `core` (5.0k — общие модели/config/http/tls), `usage` (2.2k — токен/стоимость-метрики из agentgateway OTLP), `proto` (gRPC-контракт FleetAgent), `client` (0.2k), `agentdesktop` (CLI), `xtask`. Фронтенды: два Next.js-приложения (controller-web, desktop-web) + Storybook/Histoire. Тулчейн Rust 1.98, edition 2024. CI: ubuntu-2404 + windows-2025; деплой: Helm-чарт (Kubernetes + PostgreSQL) или Docker, SQLite для standalone.

**Пять находок, релевантных SuperAgents OS.**

1. **Discovery как плагин-архитектура.** `trait Provider { fn id(); async fn discover() -> Discovery; fn plan(ctx, config) -> ReconcilePlan }` — каждый инструмент (12 модулей в `provider/`) сам знает, как его найти (npm/electron/asar-манифесты, `~/.claude`, `~/.codex`, PATH) и как перевести декларативную политику в свой формат. Discovery-модель `core::model::Discovery{agents, model_runtimes}` — **секрет-фри**: MCP-серверы без headers/args/env, skills как YAML front matter, версия — 4 способами (`version_after_component`, `json_package_version`, `npm_package_version`, `electron_asar_version`). Это готовый чертёж **Agent Registry** для ОС.
2. **Reconciliation как продукт, а не скрипт.** `ReconcilePlan` (крейт agent): снимок «наблюдаемых» файлов перед изменением; действия `create/update/remove/conflict/unchanged`; **dry-run-отчёт** (`DryRunReport` с per-file action и reason); `apply()` с `ApplyStop`-типизацией точек отказа (Conflict / Observed / PrivateDir / Operation(i) / Registry(i,path)); идемпотентность через сравнение observed; atomic_write + приватные каталоги 0o700; Windows-реестр отдельным этапом **после** файловых операций. Тикающий `run_tick` с `revision`-защитой от гонок («an earlier apply never replaces a later one» — тест в tick.rs:159).
3. **Device identity уровня enterprise.** mTLS: приватный ключ устройства не покидает workstation, только CSR; сертификат от controller's device CA; DNS SAN `DEVICE_ID.device.agentdesktop.invalid`. Плюс OIDC access+refresh от IdP; `enrollment_nonce = base64url(SHA256(SPKI))` — привязывает браузерный sign-in к конкретному ключу устройства, refresh-токен не может записать устройство (функция в `proto/src/lib.rs:16` с комментарием-обоснованием). Секреты — OS keychain (macOS Keychain через `apple-native-keyring-store`, Linux keyring, Windows Credential Manager); `secret_store.rs` с идентичным API get/set/delete. Threat-model doc честно описывает границы доверия MDM > controller > gateway > user.
4. **LLM gateway без секретов на устройстве.** Loopback-прокси на демоне (`llm_proxy`): route-таблица с префиксами и pairing-значениями (`x-llm-token`), `CredentialCache` с single-flight (`flight()` mutex на ключ — защита от stampede), `path_escapes_base` (анти-траверс), `constant_time_eq`. Контроллер выпускает **short-lived JWT** (RSA, JWKS endpoint, claims: user/device/allowed-client, `exp` через `lifetime`); tools получают JWT через credential-helper или указатель на loopback-прокси. Провайдерские ключи остаются на шлюзе — устройство их не видит.
5. **Зрелость инженерной культуры.** 29 юнит-тестов внутри `plan.rs`, тесты в каждом provider (`testdata/`), `cargo deny`, clippy `-D warnings`, JSON Schema для конфигов + `make xtask schema` для регенерации, OpenSSF-подобный подход к ошибкам (закрытые множества причин `ControllerConnectionError` — «full error chain stays in daemon logs, never returned to the local API»). Для проекта 3-месячного возраста — выдающаяся дисциплина.

**Ограничения.** Single-user по дизайну; 204★ (ранняя стадия — API может меняться); Rust-стек непереносим в браузер напрямую; LLM-шлюз — это _agentgateway_ (внешний проект, судя по `usage`-крату «LLM token and cost usage reported by agentgateway»), а не встроенный роутер моделей; релизы не имеют published_at в API (страница GitHub не показывает даты релизов) — зрелость API не гарантирована.

**Вердикт для SuperAgents OS (§11–12).** Agentdesktop закрывает ровно тот слой, которого у ОС нет: **внешний контур управления инструментами** (discovery → inventory → declarative config → credential issuance → usage telemetry). Рекомендация: **Study + перенос избранных паттернов** (Provider-трейт, ReconcilePlan/dry-run, secret-free inventory, pairing-схема, schema-first контракты) + опционально **интеграция демона как внешнего MCP-источника** для desktop-флота, но **не** портирование Rust-кода в браузер и **не** замена существующих сервисов ОС. Дорожная карта — §12.

---

## 2. Архитектура (все пути верифицированы по коду)

### 2.1. Rust workspace и границы компонентов

```mermaid
flowchart TB
    subgraph WORKSTATION["Workstation (device)"]
        subgraph AGENT["crates/agent (43.4k строк) — device daemon"]
            DMN["daemon.rs: args→ResolvedDaemonArgs,<br/>state_dir, socket, reconcile_interval"]
            API["api.rs + cli.rs: локальный REST/CLI"]
            PROV["provider/ (12 модулей):<br/>claude_code, claude_desktop, codex, copilot,<br/>cursor, grok, opencode, pi, vscode, ollama,<br/>json_merge, metadata, shared"]
            REC["reconcile/: plan.rs, registry.rs (Windows)<br/>ReconcilePlan + DryRunReport + tick.rs"]
            LLP["llm_proxy/: routes.rs (pairing, loopback),<br/>cache.rs (single-flight CredentialCache)"]
            SEC["identity.rs, oidc.rs, enrollment.rs,<br/>gateway_oidc.rs, secret_store.rs (keychain/keyring),<br/>secure_fs.rs (0o700, atomic_write)"]
            IW["inventory_watch.rs: notify-debouncer<br/>на файлы инвентаря"]
            SUB["subscription.rs + subscription_oauth/:<br/>подписки провайдеров (BYO)"]
            WS["windows_security.rs: SDDL;<br/>bin/agentdesktop-service.rs: Windows service"]
            BIN2["bin/agentdesktop-headless.rs<br/>(Linux/WSL/VDI без desktop)"]
        end
        TOOLS["AI-инструменты разработчика:<br/>Claude Code, Codex, Cursor, Copilot,<br/>Grok, OpenCode, VS Code, Pi, Ollama"]
        APP["desktop-web (Next.js) + браузер<br/>OIDC sign-in"]
    end
    subgraph FLEET["crates/controller (18.7k строк) — fleet control plane"]
        GRPC["http_listener.rs + service.rs:<br/>gRPC FleetAgent (mTLS), axum management"]
        MGMT["management/: REST для админов<br/>(devices, конфиги, авторизация)"]
        DCA["device_ca.rs: выпуск и renew<br/>device-сертификатов"]
        JWT["gateway_jwt.rs: RSA JWT + JWKS,<br/>short-lived (lifetime, exp)"]
        OIDC2["oidc.rs: issuer/validation,<br/>DiscoveryDocument"]
        DB[("SQLite / PostgreSQL<br/>(sqlx, миграции _sqlite/_postgres)")]
        FL["fleet_limits.rs: limits-in-flight,<br/>heartbeat/message limits"]
        USAGE["usage.rs + crates/usage:<br/>OTLP от agentgateway, 90d rollups"]
        AUD["audit.rs: admin actions"]
    end
    IDP["OIDC IdP"]
    GW["LLM-шлюз (agentgateway):<br/>модели, биллинг, OTLP usage"]
    CW["controller-web (Next.js)<br/>helm/agentdesktop-controller (k8s+Postgres)"]

    APP -- "OIDC (PKCE, nonce=SHA256(SPKI))" --> IDP
    AGENT -- "EnrollDevice (CSR→cert)" --> DCA
    AGENT <-->|"gRPC Connect: Inventory, Hello,<br/>Heartbeat, Telemetry (mTLS+Bearer)"| GRPC
    GRPC --> DB
    MGMT --> DB
    JWT -- "JWKS" --> GW
    AGENT -- "GetLlmGatewayCredential<br/>(short-lived JWT)" --> JWT
    TOOLS -- "loopback llm_proxy (pairing,<br/>x-llm-token)" --> LLP
    LLP -- "upstream (route-pinned)" --> GW
    GW -- "OTLP usage (tokens, cost)" --> USAGE
    CW --> MGMT
```

### 2.2. Ключевые потоки данных (проверено)

1. **Discovery → Inventory.** `daemon.rs` тикает `inventoryInterval` (default 15m, JSON-Schema: «trades inventory freshness against local disk activity»): каждый `Provider::discover()` собирает `Discovery{agents: Vec<Agent{kind, executable, version, mcp_servers, skills}>, model_runtimes: Vec<ModelRuntime{kind, models}>}` → публикуется контроллеру через `Connect`-стрим (`Inventory` в `ControllerMessage`) и локальному API. `inventory_watch.rs` ставит notify-наблюдатели на каталоги обнаруженных конфигов — «Matches the window the controller uses for its own configuration watch».
2. **Policy → Reconcile.** Контроллер (или локальный файл) доставляет `DaemonConfig` (JSON Schema `schema/daemon-config.json`: controller, daemon, inventoryInterval, llmGateway, programSelection, programs, sandbox{filesystem.denied/writable, network.allowedDomains}). Тик `run_tick` → для каждого активного провайдера `plan(ctx, config)` → слияние в device-wide `ReconcilePlan` → `dry_run`-отчёт → `apply()` (или отказ при конфликте). `revision` в `TickStatus` не даёт старому apply перезаписать новый.
3. **Credentials → Tools.** Tool запрашивает креденшал у демона: (а) **credential-helper** (команда в конфиге инструмента вызывает демона) или (б) указатель на **loopback llm_proxy** (route с pairing-значением в `x-llm-token`; upstream-путь не может выйти за пределы route-pinned base — `path_escapes_base`). Демон получает от контроллера short-lived JWT (`GetLlmGatewayCredential`), кэширует до `Deadline` (single-flight). Провайдерские API-ключи не покидают шлюз.
4. **Usage → Controller.** `usage`-крат: «LLM token and cost usage reported by agentgateway» через OTLP; hourly rollups, 90 дней retention; `UsageBucket{input_tokens, output_tokens, cache_read/write, cost_nanos}`; SQLite/Postgres в контроллере.

### 2.3. Архитектурные паттерны, переносимые в SuperAgents OS

| Паттерн                        | Где в Agentdesktop                                                 | Чем ценен для ОС                                                                                                                 |
| ------------------------------ | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| Provider-трейт (discover/plan) | `provider/mod.rs:29`                                               | Единый интерфейс для «внешних миров» ОС: каждый интегрируемый инструмент приносит свои правила обнаружения и трансляции политики |
| Schema-first контракты         | `schema/*.json` + `make xtask schema`                              | Конфиги ОС — JSON Schema с версионированием и автодокументацией                                                                  |
| ReconcilePlan + DryRunReport   | `reconcile/plan.rs`                                                | Любое изменение состояния ОС — сначала план с диффом, потом apply; показываем в UI «что изменится»                               |
| Secret-free инвентарь          | `core/model.rs` (McpServer без headers/args; Skill = front matter) | Реестр ОС может хранить метаданные без секретов; секреты — только в keychain                                                     |
| Revision-защита от гонок       | `tick.rs:94` («out of apply order»)                                | Для EventBus-сервисов ОС: поздние изменения не затираются ранними                                                                |
| Закрытые множества ошибок      | `ControllerConnectionError` (5 причин)                             | UI не получает утечки путей/адресов; диагностика в логах                                                                         |
| Pairing-значения               | `llm_proxy/routes.rs` (`split_path_pairing`)                       | Разные инструменты — разные route-ключи к одному прокси; лёгкая изоляция                                                         |

---

## 3. Agent & Tool Discovery (раздел 2 ТЗ)

**Как обнаруживаются AI-инструменты (факты).** Трейт `Provider` (`provider/mod.rs:29-40`): `id()` → строка-вид агента; `discover()` → `Discovery`; `plan()` → `ReconcilePlan` (по умолчанию пустой — «Discovery-only providers leave configuration untouched»). 12 провайдеров: claude_code, claude_desktop, codex, copilot, cursor, grok, ollama, opencode, pi, vscode (+ meta: json_merge, metadata, shared). Обнаружение: поиск executable в PATH/home (`program_choice.rs`), версии — 4 стратегиями в `metadata.rs`: `version_after_component` (—version вывод), `json_package_version` (package.json рядом с лаунчером, сверка name), `npm_package_version` (npm-манифест), `electron_asar_version` (asar в packaged Electron-приложениях, сверка product_name).

**MCP-серверы и skills (факты).** `McpServer{name, transport: stdio|http|sse, command?, url?, enabled, source}` — «secret-free, tool-independent representation»; headers/args/env **намеренно опущены**. `Skill{path, front_matter}` — `discover_skills(roots)` ищет `SKILL.md`, парсит YAML front matter в `BTreeMap<String, Value>`; обход с защитой от циклов (`visited_directories` canonicalize). Источники корней: home-каталоги (children of parents), `current_dir_ancestors`.

**Локальные модели (факты).** `ModelRuntime{kind, models: Vec<LocalModel{name}>}`; провайдер Ollama (`provider/ollama/mod.rs:20`): `Discovery{agents: vec![], model_runtimes: discovery::discover()}` — только рантаймы, без «агентов»; версия из `/api/version` (модуль `discovery`).

**Может ли это стать универсальным Agent Registry? Да — и это главный переносимый актив.** Черты, которые делает Agentdesktop правильными: (1) реестр = метаданные без секретов; (2) каждое семейство инструментов описывает себя само (трейт), а не центральный код; (3) инвентарь обновляется событийно (file-watch) и периодически (tick); (4) модель данных расширяется без ломки (serde `skip_serializing_if`, `#[serde(default)]`). Для ОС это значит: `AgentRegistryService` с провайдерами «Claude Code (внешний)», «OpenCode (внешний)», «MCP-серверы ОС», «Skills ОС», «Ollama (локальный)», «LLMRegistry-модели» — единая схема `Entry{kind, version, capabilities, source, last_seen}` поверх Dexie.

---

## 4. Configuration Reconciliation (раздел 3 ТЗ)

**Desired vs actual (факты).** Desired = `DaemonConfig` (файл или controller-delivered policy; отдельные схемы для `daemon:` секции — «Not accepted in controller-delivered policy» — намеренно, чтобы контроллер не менял режим демона). Actual = содержимое конфиг-файлов инструментов. `plan()` строит `FileChange{path, contents|None, permissions}` + private-dirs (0o700 для секрет-носителей) + Windows registry-plans.

**Drift detection (факты).** `ReconcilePlan` хранит `observed: BTreeMap<PathBuf, Option<Vec<u8>>>` — снимок того, что было прочитано; `apply_tracked()` **перепроверяет все observed файлы перед записью**: «An observed file changed after planning; nothing was written» (`ApplyStop::Observed(path)`). Если файл изменился между планом и apply — весь план отменяется. Идемпотентность: действия создаются только если «writes or removes something that is not already so on disk» (`PlanSummary.changes`); существующее состояние → `unchanged`.

**Dry-run (факты).** `DryRunReport` в `reconcile/mod.rs:817`: список `DryRunChange` с `action ∈ {create, update, remove, unchanged, conflict}` (+ `inactive`-причины); `render()` для человека; `has_conflicts()`; комбинированный отчёт по всем программам.

**Безопасность и восстановление (факты).** `apply()` **потребляет** план («so it cannot accidentally be applied twice»); каждая запись атомарна (`secure_fs::atomic_write`), но «applying a multi-file plan is not a filesystem transaction» — честная документация ограничения; `ApplyStop` сообщает, где остановились («the ones before it were written»); реестр Windows применяется после файлов, и `ApplyStop::Registry(i, path)` сообщает индекс; «cleanup when disabled» — plan удаляет конфиги выключенных программ; `ReconcileContext::skip_unless` — провайдеры вне scope не читают/не чистят файлов (только inactive-статус).

**Конфликты (факты).** Конфликт = наблюдаемый файл не соответствует ни desired, ни «already so» (вне плана, но существует с другим содержимым) → план отказывается целиком: «A recorded conflict refused the whole plan before anything ran».

**Вывод по разделу ТЗ: да, это образцовый Configuration Management Service.** Для ОС паттерн ложится на «Kernel → Services → Panels»: сервис-конфигуратор, который для каждого интегрируемого объекта (внешний инструмент, MCP-сервер, skill) строит план изменений, показывает diff в панели (dry-run), применяет с перепроверкой и отменяется при конфликте. Идемпотентность + observed-снимок — прямо переносимы в TS.

---

## 5. MCP & Skills Ecosystem (раздел 4 ТЗ)

**Как управляются MCP и skills (факты).** Agentdesktop **не запускает** MCP-серверы — он их **инвентаризирует**: читает конфиги инструментов (`~/.claude.json`, `~/.codex/config.toml`, Cursor/Copilot settings), извлекает McpServer-описания (без секретов), агрегирует в `Discovery.agents[].mcp_servers`, пушит контроллеру; фильтрация в UI: «filter devices by status, platform, agent and tools» (коммит c5bb1c7, 2026-12-10). Skills — сканирование `SKILL.md` в домах инструментов; front matter — в инвентарь. Reconcile-сторона: `sandbox.filesystem.denied/writable`, `sandbox.network.allowedDomains` (schema) — транслируются в настройки инструментов через `plan()`.

**Единый реестр для ОС — предложение (дизайн, не факт).** На базе паттернов §3–4 — `RegistryEntry` с типами узлов: `agent` (внешний CLI или внутренний), `skill`, `tool`, `mcp_server`, `model` (провайдерский или локальный), `runtime` (Ollama/LLMRegistry). Ребра знаний: `provides_capability`, `depends_on`, `compatible_with`, `configured_by`, `discovers`, `secrets_ref` (без значений). Совместимость: `compatible_with` между версией entry и версией потребителя — как `PlanSummary` проверяет соответствие desired/actual. Разрешения: `sandbox.*`-подобные поля (denied/writable/allowedDomains) прямо в реестре, с UI-панелью. Граф знаний — естественная надстройка над Project Graph/Topic Graph ОС: узлы реестра связываются рёбрами с проектами (какие инструменты работают над каким проектом) и топиками (какие capabilities покрывают тему).

---

## 6. Security & Identity (раздел 5 ТЗ)

| Механизм          | Реализация (файл)                                                                                                                                                                                                     | Оценка переносимости в ОС                                                                                 |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Device identity   | Приватный ключ на устройстве, CSR → cert от device CA; DNS SAN `DEVICE_ID.device.agentdesktop.invalid`; `identity.rs` (Identity, StoredIdentity, keyring `dev.agentdesktop.device-tls-key`); `RenewDeviceCertificate` | Паттерн применим к «внешним узлам» ОС (device-флоту), в браузере ограничен WebCrypto                      |
| OIDC              | Демон — public client: сам говорит с IdP (PKCE); контроллер не видит verifier/code и не хранит refresh; `oidc.rs`, `gateway_oidc.rs`                                                                                  | Прямо переносим для веб-ОС: browser OIDC уже есть, паттерн «контроллер никогда не хранит refresh» — взять |
| Enrollment        | `enrollment_nonce = base64url(SHA256(SPKI))` (proto/lib.rs:16): ID-токен обязан нести хэш ключа CSR — токен из другой сессии или refresh не записывает устройство                                                     | Готовый рецепт против replay-атаки на привязку сессии к устройству                                        |
| Short-lived creds | `GatewayJwtIssuer.issue`: JWT RSA (RSA2048), `lifetime` → `exp`; JWKS endpoint (`/jwks`); claims user/device/allowed-client, `email_verified`                                                                         | Стандартный паттерн; для ОС — issuance сервис для внешних инструментов                                    |
| Token storage     | `secret_store.rs`: macOS Keychain (apple-native-keyring-store, домен по effective_uid), Linux keyring, Windows Credential Manager; идентификация по service+account                                                   | В ОС — WebCrypto/IndexedDB-шифрование; паттерн service+account удобен                                     |
| Sandbox policy    | `sandbox.filesystem.denied/writable`, `sandbox.network.allowedDomains` (пустое множество = нет сети)                                                                                                                  | Схема переносима в политики ОС для внешних CLI                                                            |
| Trust boundaries  | `docs/threat-model.md`: MDM (most trusted, change-controlled) > controller (trusted to manage tools, «within limits set locally» — open) > gateway (untrusted output) > user (trusted, not adversary)                 | Документ-образец: в ОС нужен такой же threat-model                                                        |
| Прочее            | `windows_security.rs: from_sddl` (SDDL → security descriptor); `secure_fs.rs: ensure_private_dir 0o700, atomic_write`; closed-set ошибок (`ControllerConnectionError` — 5 значений)                                   | Все три — прямые рецепты для ОС                                                                           |

**Практично для мульти-агентной среды:** short-lived JWT с allowed-client, nonce-привязка сессии к устройству, закрытые множества ошибок, secret-free инвентарь. **Непрактично внутри браузера:** mTLS-сертификаты (WebCrypto ограничен), ОС-keychain (нет доступа). Погранично: sandbox-политика — применима только к внешним процессам.

---

## 7. LLM Gateway (раздел 6 ТЗ)

**Разделение ответственности (факты).** Agentdesktop **не роутит модели сам**: демон — loopback-прокси и cached-креденшал-брокер; внешний **agentgateway** — фактический роутер моделей/биллинга (судя по `usage`-крату: «LLM token and cost usage reported by agentgateway» + OTLP logs в proto). `GetLlmGatewayCredential` → JWT от контроллера → прокси подставляет его в upstream-запросы; route-таблица: `ProxyRoute{prefix, upstream base, credential-механизм (x-llm-token)}`; VS Code Copilot — специальный CAPI-pass-through + WebSocket-tunnel; «Refuse `..` segments so a route cannot escape the upstream base it pins» (`path_escapes_base`); `resembles_route` — защита от prefix-confusion.

**Клиенты (факты).** 12 инструментов из §3; подключение — credential-helper-команда (Claude Code hook_command/session_hook_command, Codex, OpenCode plugin) **или** указатель на loopback-прокси (Copilot/VS Code chat models). `subscription.rs` — BYO-подписки провайдеров: tools отправляют подписочные токены на шлюз.

**Контроль доступа (факты).** Клеймы JWT: user+device+allowed-client (какой инструмент каким route пользуется); lifetime короткий; JWKS публичен для шлюза.

**OpenRouter / NVIDIA / локальные модели (оценка).** Архитектура не привязана к провайдеру: `LlmGatewayConfig` — URL+path (`responses_base_url` в shared.rs:76 — нормализация `/v1`), поэтому **OpenRouter и NVIDIA NIM совместимы по построению** (обе — OpenAI-совместимые base-URL); локальные модели — через Ollama (провайдер) прямо на устройстве, без шлюза. Подтверждено косвенно: schema LlmGatewayConfig не содержит вендор-полей. Прямых интеграций «OpenRouter/NVIDIA» в коде нет — это вывод из архитектуры, **не факт**.

**Для ОС:** текущая модель ОС — LLMRegistry с провайдерами; паттерн Agentdesktop добавляет (1) **allowed-client в креденшале** — каждое приложение/агент ОС получает токен с указанием, какими моделями может пользоваться; (2) **single-flight кэш** — против stampede при параллельных дебатах; (3) **usage-telemetry с cost_nanos** — панель стоимости по агентам. Роутер как таковой ОС не нужен (есть LLMRegistry) — нужен **issuance-слой** поверх него.

---

## 8. Desktop & Multi-OS (раздел 7 ТЗ)

| Пункт           | Факты (проверено)                                                                                                                                                                                                                                                     |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Платформы       | Linux (включая headless: RHEL 8, WSL, VDI — `bin/agentdesktop-headless.rs`), Windows (`bin/agentdesktop-service.rs`, CI-матрица windows-2025), macOS (Keychain, `apple-native-keyring-store`)                                                                         |
| Runtime         | Rust 1.98 (`rust-toolchain.toml`), edition 2024; бинари `agentdesktop` (CLI), `agentdesktop-service` (Windows service), `agentdesktop-headless` (Linux); frontend — Next.js (pnpm, Node 26.13→26.14 bookworm в Docker)                                                |
| Windows service | `windows_service` crate: `define_windows_service!`, dispatcher, ServiceControlHandler, ServiceState; SDDL (`windows_security.rs`) для ACL; реестр — через `reconcile/registry.rs` (RegistryKeyPlan), применяется после файлов                                         |
| Ресурсы         | Не документированы в репо (нет цифр CPU/RAM) — **предположение**: daemon-объём мал (Rust, no runtime), но замеров нет                                                                                                                                                 |
| Старые Win10    | Требование — не указано явно; toolchain 1.98 и edition 2024 накладывают нижнюю границу по поддержке Windows API, но **документального ответа нет**; headless-режим создан для RHEL 8/WSL/VDI (т.е. авторы мыслят про старые среды) — **предположение**, требует теста |
| Ограничения     | «3.13+ is not supported yet» — это про Open Notebook, НЕ про Agentdesktop (проверено: в agentdesktop нет Python). Ограничения agentdesktop: single-user, SQLite для standalone / Postgres для k8s, secrets в OS-keychain                                              |

**Вывод:** архитектура daemon+service спроектирована для корпоративного флота; для ОС важен паттерн **headless-режима** (один и тот же демон с/без UI) и **CI-матрицы с windows-runner**.

---

## 9. Сравнение с другими проектами

Сравнение честное: не форсируем. Agentdesktop — контроль-плоскость; OpenCode/Hermes/OpenClaw — агенты/ассистенты; Orca — оркестратор CLI-агентов; GBrain/Kompl/MegaMemory — память/знания; Archify — архитектурная визуализация. Прямой конкурент один — Orca (частично).

| Проект                                                   | Звёзды/Лицензия (проверено)                                              | Что это (проверено)                                                                                                                                            | Пересечение с Agentdesktop                                                                                                                 | Дополнение для SuperAgents OS                                                                  |
| -------------------------------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| **Agentdesktop**                                         | 204★ / Apache-2.0 / v0.8.1                                               | Fleet-контроль-плоскость: discovery, инвентарь, reconcile, gateway-креденшалы                                                                                  | —                                                                                                                                          | Внешний контур управления инструментами                                                        |
| **OpenCode** (anomalyco, ex-sst; redirect верифицирован) | 232k★ / 159k-star coding agent (веб 301→anomalyco)                       | Open-source coding agent (терминальный, MCP)                                                                                                                   | Агент-инструмент, которым Agentdesktop управляет; provider `opencode` в agent                                                              | ОС интегрирует как внешний инструмент через registry                                           |
| **Orca** (stablyai)                                      | 172k★ / MIT / «we ship daily»                                            | Fleet-оркестратор CLI-ботов (BYO-подписка): worktrees, cron-триггеры, Slack/Linear/GitHub, SOUL/MEMORY markdown, 30+ CLI-агентов                               | **Прямой конкурент**: тоже флот, но сверху (агенты как боты), Agentdesktop — снизу (инструменты как процессы)                              | Паттерны: markdown-память агентов; расписание/cron; «агенты управляют средой через тот же CLI» |
| **GBrain** (garrytan)                                    | 34k★ / MIT                                                               | «Opinionated OpenClaw/Hermes Agent Brain»: shared cited memory поверх markdown, PGLite (keyless local), typed graph из wikilinks+frontmatter, MCP/CLI          | Не пересекается (память vs контроль)                                                                                                       | Паттерн typed-graph из markdown — уже взят ОС в Wiki-Brain                                     |
| **Archify**                                              | 107k★ / Apache-2.0 / v3.3.5 (из серии отчётов)                           | Architecture-визуализация: JSON→HTML/SVG, code-analysis                                                                                                        | Не пересекается                                                                                                                            | Уже интегрируется в ОС отдельной линией                                                        |
| **Kompl** (tuirk)                                        | 100★ / Apache-2.0 / самоподдерживаемый LLM-wiki                          | Wiki пишет и обновляет сам себя из сохраняемого; DeepSeek+Gemini; MCP-server в комплекте                                                                       | Не пересекается                                                                                                                            | Паттерн self-maintaining wiki ≈ само-переписывающиеся wiki ОС                                  |
| **MegaMemory** (0xK3vin)                                 | 948★ / MIT                                                               | Persistent project knowledge graph для coding-агентов; MCP; in-process embeddings (MiniLM)                                                                     | Не пересекается                                                                                                                            | Паттерн per-project SQLite уже исследован в серии                                              |
| **Hermes** (NousResearch)                                | 270k★ / MIT (LICENSE проверен; API-поле NOASSERTION — ошибка GitHub API) | Self-improving агент: learning loop (skills из опыта), SOUL.md, Telegram/Discord/..., multi-model (OpenRouter/Portal/любой endpoint)                           | Гипотетически управляемый инструмент (CLI)                                                                                                 | Паттерн self-improving skills; закрытие learning-loop — ОС делает дебатами                     |
| **OpenClaw** (openclaw)                                  | 396k★ / MIT / fund 501(c)(3), 139k коммитов                              | Персональный AI-ассистент: gateway-демон (sessions/tools/events), 20+ каналов, plugin SDK + ClawHub, «trusted gateway, untrusted execution», Node 24.16+/26.1+ | Оба — «gateway-демон на устройстве», но Agentdesktop — для dev-инструментов в корпорации, OpenClaw — для личного ассистента в мессенджерах | Паттерн plugin SDK + marketplace (ClawHub) для ОС; sandbox-принцип                             |

**Комбинации:** Agentdesktop (внешний контур) + ОС (когнитивный слой) + GBrain/Kompl (долговременная память) — ортогональны и совместимы. Agentdesktop vs Orca — конкуренция за «слой управления», но разные объекты: процессы-инструменты vs агенты-боты.

---

## 10. Матрица интеграций A–H (раздел 8 ТЗ)

Для каждой: (реализация в Agentdesktop → файлы) / (переносимые концепции) / (адаптация для ОС) / сложность / зависимости / выгоды / риски. Сложность: ⚪ низкая (паттерн/документация), 🟡 средняя (новый сервис в ОС), 🔴 высокая (внешний процесс/инфраструктура).

| #   | Сервис ОС                               | Реализация в Agentdesktop (файлы)                                                                                                                                | Концепции → адаптация в ОС                                                                                                                                                 | Сложн.                                  | Зависимости                                     | Выгоды                                                                                        | Риски                                                                                         |
| --- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| A   | **Universal Agent Discovery**           | `Provider`-трейт + `metadata.rs` (4 стратегии версий) + `inventory_watch` + Ollama-рантаймы → `provider/mod.rs:29`, `provider/metadata.rs`, `inventory_watch.rs` | Трейт-провайдеры на TS поверх Dexie; `SKILL.md`-скан + `~/.claude.json`-парсер (в браузере — импорт файла, вне — через MCP-коннектор ОС); событийное обновление (EventBus) | 🟡                                      | Dexie, EventBus, существующие MCP-интеграции ОС | Единая картина «что установлено и какой версии» в панели; авто-обнаружение новых инструментов | Ложные срабатывания сканера; нужен whitelist путей                                            |
| B   | **MCP & Skills Registry**               | Secret-free `McpServer`/`Skill`-модели → `core/model.rs:39-72`                                                                                                   | Реестр записей `{kind, transport, enabled, source}` без секретов; связи с Project Graph; UI-панель реестра                                                                 | 🟡                                      | Dexie, панели                                   | Управление тем, какие MCP/skills подключены к каким проектам; анти-дубль                      | Модель без секретов требует отдельного хранилища ключей                                       |
| C   | **Config Reconciliation**               | `ReconcilePlan`/`DryRunReport`/`ApplyStop`/`tick+revision` → `reconcile/plan.rs`, `reconcile/mod.rs:817`, `tick.rs`                                              | Сервис-конфигуратор ОС: plan→dry-run-diff в UI→apply с observed-перепроверкой; идемпотентные операции; «consume plan» (однократность)                                      | 🟡                                      | Dexie, EventBus, панель diff                    | Любое изменение настроек ОС/интеграций — с превью и откатом; защита от гонок                  | Мультифайловые планы не транзакционны в браузере (IndexedDB — почти: можно в одну транзакцию) |
| D   | **Capability & Compatibility Registry** | `PlanSummary` (соответствие desired/actual) + `mcp_servers[].enabled` + `model_runtimes`                                                                         | Таблица совместимостей в Dexie: версия entry × версия потребителя; ребро `compatible_with` в реестре-графе                                                                 | ⚪-🟡                                   | как B                                           | Предупреждения «этот skill требует Ollama ≥X» до запуска                                      | Требует дисциплины версионирования в own-коде ОС                                              |
| E   | **Identity & Trust**                    | mTLS+OIDC, nonce=SHA256(SPKI), short-lived JWT (allowed-client), keychain (`identity.rs`, `gateway_jwt.rs`, `secret_store.rs`, proto/lib.rs:16)                  | Веб-ОС: WebCrypto-ключи, issuance-сервис токенов с allowed-client и коротким TTL; закрытые множества ошибок; threat-model doc                                              | 🟡                                      | WebCrypto, LLMRegistry                          | Токены per-agent/per-app; меньше риска утечки long-lived ключей                               | В браузере нет keychain — компромисс (шифрование в IndexedDB)                                 |
| F   | **Multi-provider Gateway**              | Loopback-прокси + CredentialCache single-flight + pairing + route-pinning → `llm_proxy/routes.rs`, `llm_proxy/cache.rs`                                          | issuance-слой поверх существующего LLMRegistry: токены с allowed-client; single-flight-кэш; usage/cost-телеметрия по агентам (cost_nanos-паттерн)                          | 🟡 (без прокси) / 🔴 (с внешним шлюзом) | LLMRegistry, EventBus                           | Панель стоимости дебатов; защита от stampede; fine-grained доступ агентов к моделям           | Внешний agentgateway — новая инфраструктура; в браузере прокси не нужен                       |
| G   | **Device & Environment Mgmt**           | Демон+Windows service+headless → `bin/agentdesktop-service.rs`, `bin/agentdesktop-headless.rs`, `windows_security.rs`                                            | Для ОС — не внутренний сервис, а **внешний узел**: коннектор ОС к демонам Agentdesktop на машинах пользователя (если они есть) через MCP                                   | 🔴                                      | Внешний процесс, сеть                           | Флот устройств с ОС в браузере + инструменты на хостах                                        | Двойная эксплуатация; single-user ограничение Agentdesktop                                    |
| H   | **Observability & Fleet**               | usage (OTLP, rollups 90d), audit, fleet_limits, ControllerConnectionStatus → `usage/`, `controller/audit.rs`, `controller/fleet_limits.rs`, `core/model.rs:81`   | Телеметрия ОС: собственный usage по каждому агенту/модели (input/output/cache/cost); «последний раз видели»-статусы (как last_seen_unix_seconds)                           | 🟡                                      | Dexie, EventBus                                 | Панель «здоровье флота» собственных агентов ОС; cost-анализ дебатов                           | Rollups в браузере — считаем в sql.js поверх IndexedDB                                        |

**Резюме матрицы:** A, B, C, D, E, H — переносимые паттерны (средняя сложность, browser-native); F — частично (issuance без прокси); G — только как внешняя интеграция. **Дублирование существующей инфраструктуры ОС не требуется ни в одной строке** — все интеграции ложатся на Dexie/EventBus/LLMRegistry/панели.

---

## 11. Что переносить / не переносить (стратегическая оценка)

**Переносить (паттерны, не код):**

1. **Provider-трейт + 4 стратегии версий + secret-free модели** → AgentRegistryService ОС (§3).
2. **ReconcilePlan/DryRunReport/ApplyStop + revision-защита** → ConfigManagementService ОС (§4).
3. **Nonce-привязка, short-lived allowed-client JWT, закрытые ошибки, threat-model** → IdentityService ОС (§6).
4. **Single-flight кэш + cost_nanos-телеметрия** → LLMRegistry-надстройка ОС (§7).
5. **JSON-Schema-first контракты** для всех конфигов ОС.
6. **Headless/daemon/service-паттерн** — если ОС выйдет за браузер (долгосрочно).

**Не переносить:**

1. **Rust-код в браузер** — 43k строк асинхронного демона непереносимы в TS без полного редизайна; паттерны переносимы, код — нет.
2. **gRPC/контроллер как обязательный слой** — у ОС нет флота устройств; EventBus уже покрывает внутренние события. Контроллер нужен только для сценария «флот рабочих станций» (G).
3. **mTLS-сертификаты внутри браузера** — WebCrypto-ограничения; достаточно токенов.
4. **Windows-реестр/SDDL** — вне браузера; актуально только при G-сценарии.
5. **Повторение discovery-механики для внутренних агентов ОС** — ОС знает своих агентов (kernel-инъекции); discovery нужен **только для внешних** инструментов.

**Что Agentdesktop делает лучше ОС сегодня:** внешний контур (обнаружение+конфиг+креденшалы для внешних CLI-инструментов), enterprise-identity, cost-telemetry per-tool.
**Что ОС делает лучше:** когнитивный слой (дебаты, синтез, Wiki-Brain, Project/Topic Graph), ин-браузерная работа без демонов, MCP-интеграции.
**Измеримая ценность интеграции:** если пользователи ОС работают с внешними CLI-агентами (Claude Code, OpenCode...) — registry+reconcile дают видимость и контроль; без этого сценария интеграция — «ещё один инструмент» (против цели ТЗ).

---

## 12. Дорожная карта (3 стадии, §10 ТЗ)

**Стадия 1 — немедленно (1–2 недели): паттерны без новой инфраструктуры.**

1. JSON-Schema для конфигов ОС (`schema/` в репо ОС + автодокументация) — по образцу `make xtask schema`.
2. `DryRunReport`-паттерн в сервисах, меняющих состояние: plan→diff→apply с observed-перепроверкой; revision-монотонность для EventBus-событий конфигурации.
3. Threat-model документ для ОС (`docs/threat-model.md` по образцу Agentdesktop).
4. Usage-телеметрия в LLMRegistry: input/output/cache-токены + cost на каждый вызов (cost_nanos-формат), агрегаты по агентам/дебатам.

**Стадия 2 — среднесрочно (3–6 недель): новые сервисы ОС.**

1. `AgentRegistryService` (A+B+D): Dexie-таблицы `entries{kind,version,capabilities,source,last_seen}`, `relations{compatible_with,depends_on}`; провайдеры: internal (агенты ОС), MCP (инструменты ОС), import (файл `~/.claude.json`/`SKILL.md` через upload); панель реестра с фильтрами по статусу/платформе/типу (паттерн UI-фильтра из коммита c5bb1c7).
2. `ConfigManagementService` (C): reconcile-цикл для настроек интеграций; dry-run-панель diff; идемпотентные миграторы Dexie-схем.
3. Token-issuance в LLMRegistry (E+F): per-agent токены с allowed-client и коротким TTL; single-flight; панель «стоимость дебатов» (H).
4. Связи реестра с Project/Topic Graph (§5): узлы реестра — в графе знаний; ребро `provides_capability` связывает инструменты с топиками.

**Стадия 3 — долгосрочно (по потребности, 2+ месяца): внешний контур.**

1. G-сценарий: коннектор ОС ↔ Agentdesktop-демон на машинах пользователя (MCP или REST к локальному API демона) — только если пользователи ОС реально держат флот рабочих станций с CLI-инструментами.
2. Issuance-совместимость с внешними LLM-шлюзами (agentgateway/OpenRouter/NVIDIA-совместимые base-URL) — по потребности в fine-grained контроле.
3. Канареечный тест «старых Windows 10» и headless-разворачивание — при выходе ОС за браузер.

**Принцип минимизации дублирования:** ни одна стадия не заменяет существующие сервисы ОС — все новые сервисы встраиваются в Kernel→Services→Panels и используют EventBus/Dexie/LLMRegistry/существующие MCP-интеграции. Замена стека (React/Vite/Dexie → Rust-демон) не предлагается — нет технических оснований.

---

## 13. Риски и нерешённые вопросы

| #   | Риск/вопрос                                                                                          | Статус                                          | Митигация                                                                 |
| --- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------- |
| 1   | Ранняя стадия Agentdesktop: 204★, 3 месяца, v0.8.1, «269 коммитов» — API нестабилен                  | факт (звёзды/теги/API)                          | Паттерны, не API-зависимость; пиновать тег при G-интеграции               |
| 2   | Single-user по дизайну; мультипользовательность не заявлена                                          | факт (threat-model: user trusted, не adversary) | Не использовать для команд до появления multi-user                        |
| 3   | Multi-file apply не транзакционен («honestly documented»)                                            | факт (docstring plan.rs:5-7)                    | Для ОС: IndexedDB-транзакции дают атомарность лучше, чем файловая система |
| 4   | Ресурсы демона не документированы; Win10-совместимость не заявлена                                   | пробел                                          | Собственные замеры; тест на целевых машинах                               |
| 5   | agentgateway — внешний компонент; его код не исследовался                                            | граница исследования                            | Отдельное исследование при F-полном/G-сценарии                            |
| 6   | В браузере нет keychain; токены в IndexedDB                                                          | ограничение платформы                           | WebCrypto + шифрование; короткий TTL снижает ущерб                        |
| 7   | Расхождение терминов: «agent» в Agentdesktop = инструмент (Claude Code), в ОС = когнитивная сущность | терминологический риск                          | В реестре ОС развести `external_tool` vs `cognitive_agent`                |
| 8   | Дата релизов не видна в API; CHANGELOG не проверен                                                   | пробел (не критично)                            | `git log` по тегам при интеграции                                         |
| 9   | Дублирование: не строить второй EventBus/второй реестр агентов рядом с kernel-инъекциями             | дисциплина                                      | Ревью каждой интеграции на «а это не дубль?» (вопрос из ТЗ)               |
| 10  | Компании-конкуренты: Orca (172k★) может поглотить нишу fleet-управления                              | рынок                                           | Для ОС это не критично: паттерны уже извлечены                            |

---

## 14. Первоисточники и точные пути (для проверки)

**Репозиторий:** https://github.com/agentdesktop-dev/agentdesktop (клон 2026-12-10, v0.8.1).

**Крейты и файлы (все проверены):**

- `crates/agent/src/provider/mod.rs:29` — трейт Provider; `:51` ReconcileContext.
- `crates/agent/src/provider/metadata.rs:82-122,175-219,305` — версии (component/json/npm/electron), discover_skills.
- `crates/agent/src/provider/{claude_code,claude_desktop,codex,copilot,cursor,grok,opencode,pi,vscode,ollama}/mod.rs` — 10 провайдеров + `shared.rs:73` (deep_merge, render_command, responses_base_url).
- `crates/agent/src/reconcile/plan.rs:16-96,178` — ReconcilePlan/apply/ApplyStop; `reconcile/mod.rs:817` — DryRunReport; `reconcile/registry.rs` — Windows-реестр.
- `crates/agent/src/tick.rs:22-159` — revision-защита («an earlier apply never replaces a later one», тест :159).
- `crates/agent/src/llm_proxy/routes.rs:7-224` — pairing, path_escapes_base, constant_time_eq; `llm_proxy/cache.rs:19-134` — CredentialCache single-flight.
- `crates/agent/src/{identity,oidc,enrollment,gateway_oidc,subscription,secret_store,secure_fs,windows_security}.rs`; `bin/agentdesktop-service.rs`; `bin/agentdesktop-headless.rs`; `daemon.rs:97` (reconcile_interval); `inventory_watch.rs`.
- `crates/proto/src/lib.rs:16` — enrollment_nonce (SHA256(SPKI)) с обоснованием; `proto/proto/fleet.proto` — контракт FleetAgent (GetLoginConfiguration, EnrollDevice, RenewDeviceCertificate, GetLlmGatewayCredential, GetDeviceUsage, AttachUser/DetachUser, Connect-стрим).
- `crates/core/src/model.rs:11-120` — Discovery/McpServer/Skill/Health/ControllerConnectionStatus; `config.rs`; `tls.rs`.
- `crates/controller/src/{device_ca,gateway_jwt,oidc,audit,fleet_limits,database,management}.rs`; `usage` — OTLP/rollups.
- `schema/daemon-config.json`, `schema/controller-config.json` (+ .md) — JSON Schema контракты.
- `docs/device-identity.md`, `docs/threat-model.md` — identity и threat-model.
- `deploy/helm/agentdesktop-controller` — k8s+PostgreSQL; `Dockerfile`, `Makefile`, `rust-toolchain.toml` (1.98), `.github/workflows/ci.yml` (windows-2025).
- `examples/enrollment/` — enrollment lab.

**Сравниваемые проекты (проверено в этой сессии):**

- Orca: https://github.com/stablyai/orca (172k★, MIT; WebFetch).
- GBrain: https://github.com/garrytan/gbrain (34k★, MIT; shallow-clone: PGLite, typed graph, wikilinks).
- Kompl: https://github.com/tuirk/Kompl (100★, Apache-2.0; shallow-clone: self-maintaining LLM-wiki, MCP).
- MegaMemory: https://github.com/0xK3vin/MegaMemory (948★, MIT; API + прошлая серия).
- Hermes: https://github.com/NousResearch/hermes-agent (270k★, MIT — LICENSE проверен; README: learning loop, SOUL.md, multi-model).
- OpenClaw: https://github.com/openclaw/openclaw (396k★, MIT, fund 501(c)(3); WebFetch: gateway-демон, ClawHub, 20+ каналов).
- OpenCode: https://github.com/sst/opencode → 301 → https://github.com/anomalyco/opencode (232k★; редирект и opencode.ai проверены).
- Archify: из серии отчётов (`download/Archify_анализ_SuperAgents_OS.md`, v3.3.5, Apache-2.0, 107k★).

### Разграничение фактов и предположений

- **Факты (из кода, High):** вся §2–8 архитектура (трейты, модели, схемы, proto, лимиты), размеры крейтов, тесты, toolchain, CI-матрица.
- **Внешние факты (GitHub-страницы, High-Medium):** звёзды/лицензии всех сравниваемых; описание OpenClaw/Orca/Hermes/GBrain/Kompl — из их README (заявления проектов, не аудит кода).
- **Предположения (Low, помечены в тексте):** потребление ресурсов; Win10-совместимость; OpenRouter/NVIDIA-совместимость (вывод из архитектуры); agentgateway как внешний роутер (по usage-крату).
- **Рекомендации (не факты):** §5 реестр-дизайн, §10 матрица, §11–12 — проектные предложения на основе фактов.
