# Navigation Observability, Diagnostics & Acceptance Test Strategy — Pass 38

Дата: 2026-12-27. Ветка: main. Режим: read-only аудит; runtime-код не изменялся.

## 1. Цель и модель полноты

Проверки должны различать:
- feature зарегистрирован;
- canonical route разрешается;
- panel implementation существует;
- lazy panel загружается;
- пользователь может открыть её с текущими правами;
- runtime availability отражена честно;
- deep link и Workbench восстанавливаются;
- проверка имеет актуальное тестовое evidence.

Наличие записи в меню не доказывает реализацию или проверенность функции.

## 2. Проверенные механизмы

| Область | Факт в main | Ограничение |
|---|---|---|
| Static navigation | route-registry объединяет CORE, SYSTEM, CONTENT и Component Registry sections | Это навигационный каталог, не единый реестр feature/route/panel/status |
| Plugin navigation | getPluginNavSections читает pluginHost.listPanels, создаёт ID plugin:<panelId> и plugin path | Динамические плагины добавляются отдельно; ownership и runtime status не представлены полным диагностическим контрактом |
| Duplicate guard | DEV проверяет дубли static nav IDs; getNavigationSections фильтрует повторные IDs/paths | Silent filtering может скрыть коллизию; нужен диагностический отчёт |
| Component passports | validateComponentRegistry проверяет key/id, обязательные поля, duplicate document IDs, relations и даты | Не проверяет route, panel key, lazy import, workspace ownership или E2E reachability |
| Route E2E | routes-a-flow и routes-b-flow проверяют 23 выбранных маршрута | Это не покрытие 281 feature IDs |
| Playwright | Preview server 5199, sync server 3001, retries=1, timeout=180s | Нужен быстрый contract слой до браузерных тестов |
| Vitest | jsdom; src/**/*.test.ts(x); coverage для ограниченного набора директорий | Coverage threshold не измеряет полноту навигации |
| Assistant navigation | Unit tests проверяют confirmation, timeout, unknown ID и destroy | Не проверяет всю цепочку route resolution |
| Diagnostics | IDiagnosticService имеет system/session/provider scopes | Navigation и Workbench diagnostics не включены в контракт |
| Router tests | Есть scoring/fallback/rules/latency tests | Это model/LLM routing; нельзя смешивать с UI route registry |

## 3. Ключевой вывод

Нужны независимые показатели catalog completeness, route reachability, panel loadability, runtime availability, permission-safe openability и test evidence. Один зелёный статус будет вводить в заблуждение.

Текущие E2E route spine — полезная основа, но 23 маршрута не равны покрытию 281 feature IDs. Passport validator не является route validator.

## 4. Navigation Diagnostics Model

Каждая проверка содержит:
- checkId, subjectRef, checkType;
- result: pass / fail / warning / skipped / not_applicable;
- severity: info / low / medium / high / critical;
- source: registry/static route/plugin/passport/e2e;
- evidenceRef: test ID, route, commit или workflow URL без секретов;
- observedAt, durationMs, appVersion, registrySchemaVersion;
- workspaceId, navigationTabId, reasonCode;
- безопасное краткое сообщение.

Запрещено записывать API keys, сырые сообщения, query content, tool inputs, секретные URL-параметры и приватные snippets.

## 5. Раздельные метрики

### Каталог и ownership
- total canonical features;
- assigned exactly once;
- missing/duplicate/unknown workspace ownership;
- unowned panel keys;
- alias collisions;
- plugin namespace collisions;
- dynamic contributions pending/unavailable.

### Route reachability
- canonical route resolves;
- aliases resolve to canonical route;
- redirects use correct replace semantics;
- deep link survives reload;
- unknown route reaches NotFound/recovery, not blank screen;
- legacy route remains compatible.

### Panel implementation
- panel key mapped;
- lazy import resolves;
- render boundary succeeds;
- no Panel-not-found fallback;
- passport reference resolves when required.

### Runtime availability
- available / experimental / mock / local-only / provider-pending / plugin-disabled / permission-denied / unavailable;
- status comes from authoritative runtime/service, not menu presence;
- availability does not rewrite implementation readiness.

### Workbench recovery
- tab metadata persists;
- last confirmed revision restores;
- duplicate tabs prevented;
- unavailable refs recover safely;
- cross-window revision reconciles;
- domain objects remain untouched.

### Evidence and quality
- unit/contract test exists and passes;
- route E2E exists and passes;
- recovery/multi-window test exists and passes where applicable;
- last verified commit and timestamp;
- stale evidence age.

## 6. Coverage denominators

Keep separate denominators:
1. 281 canonical feature IDs — each feature counted once.
2. 290 unique panel mappings — implementation keys, not user-facing feature count.
3. 8 component passports — independent readiness layer.
4. Plugin contributions — runtime-dependent, separately counted.
5. Routes — canonical paths, aliases, redirects, nested/legacy routes tracked separately.
6. Workbench object refs — only object-backed destinations require ObjectResolver.

Never calculate a single “OS readiness percentage” by adding these denominators.

## 7. Diagnostic levels

- L0 Static contract: IDs, ownership, aliases, route/panel references, collisions.
- L1 Unit/contract: resolver, normalization, status projection, permissions, plugin fallback.
- L2 Integration: lazy import, router + panel mapping, IndexedDB persistence/migration.
- L3 Browser E2E: direct URL, workspace switch, reload, Back/Forward, error recovery.
- L4 Multi-window E2E: concurrent tabs, CAS conflicts, invalidation, sleep/resume.
- L5 Operational telemetry: opt-in, redacted aggregates, local-first by default; no raw queries or secrets.

Fast L0/L1 checks should run on every PR. Expensive L3/L4 suites may be split into targeted CI jobs/nightly runs. Generated Wiki synchronization must not become a code CI gate.

## 8. Acceptance dashboard

1. Feature inventory: expected 281; assigned once; missing/extra/duplicates.
2. Six-workspace distribution and tab ownership.
3. Route registry: canonical, alias, redirect, legacy, dynamic plugin counts.
4. Panel map: mapped/unmapped and lazy-load pass/fail.
5. Passport: 8 expected records and independent readiness dimensions.
6. Plugin contributions: namespaced IDs, owner metadata, disabled/unavailable states.
7. Search Center /search: registered/not registered and permission-safe state.
8. Workbench: schema, persistence, recovery, CAS and cross-tab coverage.
9. Tests: unit, integration, E2E counts and last green commit.
10. Diagnostics: open critical/high issues and evidence freshness.

Every metric shows numerator, denominator, skipped/not-applicable count, timestamp and evidence. 100% is valid only for an explicitly stated scope.

## 9. Severity

- Critical: wrong-feature collision, permission bypass, secret leakage, destructive migration/data loss.
- High: canonical route cannot open, feature silently disappears, required panel lazy-load fails, stale writer overwrites newer revision.
- Medium: alias/breadcrumb inconsistency, disabled plugin gives blank state, recovery loses safe UI context.
- Low: stale evidence, icon/label mismatch, non-blocking layout discrepancy.
- Info: experimental/mock/local-only/provider-pending/plugin-disabled when clearly represented.

Diagnostic status never replaces native implementation, validation, approval, epistemic, availability or freshness dimensions.

## 10. Test strategy

1. Static contract: all 281 canonical feature IDs assigned exactly once across six workspaces.
2. Panel map reconciliation; extras and aliases separately reported.
3. Route registry: every canonical route resolves to intended feature/panel.
4. Alias/redirect matrix.
5. Plugin namespace collision rejection and disabled-state retention.
6. Passport-to-component/panel integration.
7. Lazy import smoke test for mapped panels.
8. Generated route-spine E2E coverage, split for CI cost.
9. Route-specific landmark or stable panel identity assertion, not body text length alone.
10. Back/Forward and popstate semantics.
11. Reload/deep-link restoration.
12. Workbench recovery and duplicate prevention.
13. Multi-window CAS, invalidation and fencing.
14. Permission revocation between search and open.
15. Failure injection: lazy chunk, IndexedDB, disabled plugin, deleted object.
16. Diagnostic redaction.
17. Stale evidence cannot be presented as current pass.
18. Old-schema migration fixtures.

## 11. Rollout plan (not implementation approval)

1. Read-only reconciliation report from current registries.
2. L0 static contract checks.
3. Generate route test manifest from canonical registry.
4. L1 resolver/plugin ownership tests.
5. Add stable panel landmarks for E2E.
6. L2 lazy import and IndexedDB checks.
7. L3 reload/Back/Forward/workspace tests.
8. L4 multi-window tests when Workbench persistence exists.
9. Redacted local diagnostics dashboard.
10. Gate only stable critical contracts; keep expensive suites separate.
11. Keep Wiki generation/sync outside code PR gate.
12. Enable new shell only after baseline comparison and explicit approval.

## 12. Acceptance criteria

- [ ] 281 feature IDs have one canonical owner; zero missing/extra/duplicates.
- [ ] Panel mappings and aliases measured separately from feature count.
- [ ] Plugin contributions separately counted and collision-tested.
- [ ] Every canonical route tested against intended feature/panel.
- [ ] Redirects/aliases tested independently.
- [ ] E2E assertions identify actual panel.
- [ ] Passport status is not mistaken for route reachability.
- [ ] Experimental/mock/local-only states remain truthful.
- [ ] Workbench metrics are not marked passed before implementation/tests exist.
- [ ] Diagnostics are redacted and permission-safe.
- [ ] Metrics show numerator, denominator, skipped scope, timestamp and evidence.
- [ ] Code CI does not depend on generated Wiki synchronization.

## 13. Open decisions

1. Navigation Diagnostics placement: Engineering / Observability recommended.
2. Bounded local diagnostic history or latest snapshot only.
3. PR versus nightly route E2E split: static contract + targeted routes on PR; full generated spine nightly recommended.
4. Plugin fixture failures block CI only when plugin fixture is in tested scope.
5. Evidence freshness thresholds set after baseline observation.

## 14. Audit limitations

Reviewed route registry, component passport validation/registry/selectors, 23 route-spine E2E tests, Playwright/Vitest config, assistant navigation tests and generic diagnostic contracts. Full CI and browser E2E were not run. This document does not claim all 281 features are already tested.
