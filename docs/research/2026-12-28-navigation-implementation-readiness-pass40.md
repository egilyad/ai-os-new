# Navigation Implementation Readiness & Approval Matrix — Pass 40

Дата: 2026-12-28  
Ветка: main  
Статус: подготовка реализации; read-only аудит; runtime-код не изменялся.

## 1. Итог

Pass 40 переводит Pass 39 rollout в независимые work packages с prerequisites, scope, likely touchpoints, тестами, рисками и approval gates.

**Вывод:** проект готов к подготовке первого read-only descriptor package, но не к полной миграции shell или Workbench. В текущем репозитории уже есть route registry, panel map, React Router, shell, preferences, Dexie migrations и E2E route spine. Не обнаружены подтверждённая реализация единого Feature Descriptor, шести workspace shell, Search Center route, generic Workbench tabs/sessions или Workbench persistence/CAS.

Не менять runtime до отдельного явного разрешения.

## 2. Базовые факты из исходников

| Существующая точка | Что есть | Следствие |
|---|---|---|
| src/route-registry.tsx | CORE/SYSTEM/CONTENT + Component Passport; dynamic plugin nav | Использовать как источник, не заменять сразу |
| src/routes.tsx | React Router, NAV_SECTIONS, PANEL_COMPONENTS, passport/plugin/legacy/redirect handling; fallback Panel-not-found | Compatibility layer должна сохранить все ветви |
| src/components/AppLayout.tsx | Sidebar, BottomNav, breadcrumbs, alerts, approvals, ChatDock, command palette, theme, event subscriptions | Shell migration изолировать от kernel/domain behavior |
| src/components/Layout/BottomNav.tsx | 5 fixed destinations | Не соответствует целевым 6 workspaces; менять только в новой shell surface |
| src/components/Layout/ResponsiveShell.tsx | Responsive layout hook/breakpoints | Повторно использовать после проверки |
| src/stores/uiPreferencesStore.ts | Zustand persist localStorage, schema version 4 | Не хранить здесь Workbench tab collection |
| src/kernel/services/dexie/schema-versions.ts | Centralized Dexie version definitions and upgrade callbacks | Workbench требует additive schema version и fixtures; перед кодом проверить актуальную версию |
| e2e/routes-a-flow.spec.ts | 11 маршрутов | Existing route spine |
| e2e/routes-b-flow.spec.ts | 12 маршрутов | Всего 23 проверяемых маршрута; assertion проверяет fallback marker и body text length |
| Pass 37 | CrossTabStateSync без Workbench invalidation; нет WorkSession CAS | Workbench persistence — отдельный пакет |
| Pass 38 | Generic diagnostics scopes system/session/provider; нет navigation diagnostics contract | Добавить отдельный слой после registry contract |

23 route E2E не означают, что все 281 feature IDs покрыты браузерными тестами. CI, Vitest и Playwright в этом Pass не запускались.

## 3. Work packages

### WP-00 — Baseline and manifest freeze
Статус: подготовлено документами Pass 20/21/33/39; перед implementation требуется повторно сверить актуальный main.

- Scope: зафиксировать 281 feature IDs, 28 tabs, 6 workspace counts, 290 panel mappings, passports, aliases, redirects, nested/legacy routes, dynamic plugin snapshot.
- Inputs: Pass 15/20/21/33/39 JSON; route-registry files; routes.tsx; route-imports.ts.
- Output: immutable baseline JSON + checksum + diff report.
- Tests: exact set equality, uniqueness, owner count, panel alias accounting.
- Gate: 281/281; zero unexplained missing/extra/duplicate; route inventory reproducible.

### WP-01 — Read-only Feature Descriptor projection
Статус: первый безопасный implementation candidate, но требует отдельного разрешения.

- Scope: derive descriptors from existing registries; не менять sidebar/routes.
- Likely touchpoints: src/types/routing, src/route-registry.tsx, src/route-registry-core.ts, src/route-registry-system.ts, src/route-registry-content.ts, src/route-imports.ts, new isolated descriptor module/tests.
- Descriptor не становится authoritative для plugin lifecycle, passport status, domain objects или permissions.
- Tests: static coverage 281; aliases/extra panels separately; dynamic plugin namespace/collision tests; no mutation of source registries.
- Gate: pure/read-only deterministic projection; no UI change; no feature disappears.
- Approval: explicit approval to implement WP-01.

### WP-02 — Route and compatibility resolver
Статус: specification ready; blocked by WP-01 contract and approval.

- Scope: canonical route metadata, alias resolution, redirects, legacy links, plugin unavailable route state, not-found diagnostics.
- Likely touchpoints: src/routes.tsx, src/shared/utils/normalize-app-route.ts, src/route-registry.tsx, plugin-panels module (verify exact path before editing), Breadcrumbs, route tests.
- Preserve / Dashboard special route and all current compatibility routes.
- Tests: canonical routes, alias/redirect matrix, plugin disabled/missing, unknown route, direct deep link, Back/Forward.
- Gate: all old URLs resolve to same intended feature/panel; no silent route omission.

### WP-03 — Six-workspace shell prototype
Статус: design ready; blocked by WP-01/02 and UI decisions.

- Scope: six persistent workspace destinations and 28 tabs; old shell behind fallback/feature flag.
- Likely touchpoints: src/components/AppLayout.tsx, Sidebar components, src/components/Layout/BottomNav.tsx, src/components/Layout/ResponsiveShell.tsx, new workspace shell components, i18n, styles/tokens.
- Reuse existing panel components. Do not rewrite feature panels.
- Preserve alerts, approvals, breadcrumbs, assistant dock, command palette and light theme default.
- Tests: six home destinations, tab ownership, desktop/mobile, keyboard, focus, screen reader, feature flag fallback.
- Gate: every feature reachable; no domain session reset; old shell instantly restorable.
- Approval: desktop composition, mobile switcher, workspace switch behavior, alert/approval layout, assistant dock default.

### WP-04 — Search Center global utility
Статус: architecture ready; route not registered in current audit; approval required.

- Scope: /search utility route, separate Quick Search and Full Search Center, state contract from Pass 30/31.
- Likely touchpoints: src/routes.tsx, src/components/AppLayout.tsx, CommandPalette, src/components/MessageSearchPanel.tsx, search adapters/index services.
- Search must not become seventh workspace or one giant index.
- Permission/redaction and index lifecycle contracts from Pass 27–29 are prerequisites.
- Tests: mode/filter/URL privacy, adapter partial failure, source permission, stale result revalidation, keyboard/mobile, no secret leakage.
- Gate: safe search, truthful partial coverage, no raw query in URL by default.
- Approval: /search as global shell utility and search state/history behavior.

### WP-05 — Workbench tabs and WorkSessions
Статус: not implemented in audited paths; separate later package.

- Scope: WorkbenchTab, WorkSession, revisions/CAS, Dexie repository, restore, cross-window invalidation.
- Likely touchpoints: new typed contracts/repository/service; src/kernel/services/dexie/schema-versions.ts; database registration; CrossTabStateSync; lock service only if needed; shell tab rail.
- Do not overload SessionManager or uiPreferencesStore. Do not copy domain payloads into Workbench.
- Tests: additive migration from old fixtures; recovery; corrupt/future schema; CAS conflict; multi-window; stale refs; permissions; no auto-replay of actions.
- Gate: confirmed revision recovery, no domain data mutation, safe fallback to current URL.
- Approval: autosave vs named checkpoints, local-only v1, tab identity/duplicate semantics.

### WP-06 — Navigation diagnostics and observability
Статус: contract defined in Pass 38; generic diagnostics exist, nav diagnostics absent.

- Scope: L0–L5 diagnostics, coverage dashboard, route/panel load failures, evidence freshness.
- Likely touchpoints: diagnostic contracts/state, logger/event bus, route resolver, ErrorBoundary, E2E report generation.
- Tests: redaction, denominator correctness, no hidden object leakage, evidence staleness, diagnostic failure must not break navigation.
- Gate: metrics separated by denominator: 281 features, 290 panel mappings, 8 passports, dynamic plugins, route types, object resolvers.
- Approval: Engineering/Observability placement, bounded local history, PR/nightly split and freshness thresholds.

### WP-07 — QA expansion and CI integration
Статус: existing 23-route E2E spine; expansion needed.

- Scope: static contract tests on PR, targeted route smoke, generated full route spine nightly/selected job, multi-window when WP-05 exists.
- Likely touchpoints: e2e/routes-a-flow.spec.ts, e2e/routes-b-flow.spec.ts, e2e/playwright.config.ts, Vitest config and route/registry tests.
- Upgrade E2E assertions from body text length to stable route/panel identity landmarks.
- Keep generated Wiki synchronization outside code CI gate.
- Gate: deterministic tests, explicit scope and evidence, no false green.
- Approval: CI cost split and critical gate policy.

### WP-08 — Controlled activation and rollback
Статус: blocked until WP-01..07 relevant gates pass.

- Scope: feature flag, opt-in validation, observation window, rollback drill, later default switch.
- Tests: old shell fallback, route compatibility, runtime errors, reload, state persistence, rollback.
- Gate: successful rollback rehearsal and no critical regression.
- Approval: explicit switch to new default shell.

### WP-09 — Legacy retirement
Статус: deliberately not ready; always separate approval.

- Scope: remove obsolete presentation paths only after compatibility window; never remove canonical feature IDs/domain capabilities as side effect.
- Gate: no lost feature/routes, replacement evidence, usage/compatibility decision.
- Approval: explicit removal approval.

## 4. Dependency graph

WP-00 Baseline → WP-01 Descriptor projection → WP-02 Route compatibility.

WP-02 then enables WP-03 Six-workspace shell and supports WP-04 Search Center. WP-01/WP-02 also enable WP-06 Diagnostics. WP-05 Workbench can proceed after the object/descriptor contract and shell integration point are stable. WP-07 QA expansion covers all relevant packages. WP-08 activation requires all in-scope gates and rollback drill. WP-09 retirement is separate.

WP-05 is not required to ship a read-only shell prototype; it is required before claiming durable multi-tab Workbench/session recovery. WP-04 requires search security/index prerequisites and explicit /search approval.

## 5. Approval matrix

| Decision | Recommendation | Status |
|---|---|---|
| Six workspace / 28 tabs / 281 features | Keep Pass 21/33 manifest | Proposed baseline; no runtime approval |
| Project object owner Engineering; projects feature in Workspace | Separate object owner from launcher | Pending |
| ProjectTask/ProjectRun remain source-domain owned | Yes | Pending confirmation |
| Plugin fallback Administration / Integrations & Plugins | Only if manifest lacks owner | Pending |
| Search Center /search global utility | Not seventh workspace | Pending |
| WorkSession local-only v1 | No cross-device sync | Pending |
| Autosave/checkpoints | Autosave safe UI metadata + optional named checkpoints candidate | Pending |
| Workspace switch behavior | Activate last-active tab, fallback home | Pending |
| Desktop/mobile composition | Six destinations; mobile compact switcher | Pending |
| Alerts/approvals + assistant dock | Keep global shell layers; exact placement open | Pending |
| Diagnostics | Engineering / Observability | Recommended |
| E2E/CI split | L0/L1 + targeted route checks on PR; full spine nightly | Recommended |
| New shell default | Only after gates and rollback drill | Not approved |
| Legacy retirement | Separate later approval | Not approved |

## 6. Risk and blast-radius classification

- Low: WP-00 baseline generation; WP-01 pure descriptor projection with no UI consumer.
- Medium: WP-02 route resolver; WP-06 diagnostics if isolated and non-blocking.
- High: WP-03 shell replacement; WP-04 search aggregation/permission boundary; WP-05 Dexie/CAS/cross-window persistence; WP-07 CI policy changes.
- Critical: destructive schema migration, domain repository migration, permission bypass, secret leakage, automatic action replay, deleting legacy route/feature without compatibility proof. These are prohibited without separate design and approval.

## 7. Recommended implementation order

1. Reconfirm WP-00 baseline against current main.
2. Obtain explicit approval for WP-01 only.
3. Implement and test read-only descriptor projection; publish generated report.
4. Review descriptor output before authorizing WP-02.
5. Implement route compatibility as isolated package.
6. Prototype shell behind flag; no default switch.
7. Add Search Center only after security prerequisites and approval.
8. Implement Workbench persistence as separate schema-backed package.
9. Add diagnostics and broader E2E/CI gates.
10. Run rollback drill; only then consider default activation.
11. Keep legacy retirement out of initial migration.

## 8. Definition of ready for first code package

- [ ] Current main baseline is re-fetched and diffed against Pass 39.
- [ ] All 281 feature IDs accounted for exactly once.
- [ ] Panel mappings, passport aliases, extra panels and plugins separately enumerated.
- [ ] Descriptor contract has stable field definitions and no write authority.
- [ ] Unit tests prove deterministic output and source registries remain unchanged.
- [ ] Scope excludes UI, routes, Dexie, plugin lifecycle and domain data.
- [ ] Rollback is reverting isolated module/tests/docs.
- [ ] User explicitly approves WP-01 implementation.

## 9. Not approved by this document

- No shell/sidebar/BottomNav change.
- No route or feature ID renaming/removal.
- No Workbench or Dexie schema changes.
- No Search Center route activation.
- No plugin lifecycle/registration changes.
- No domain ownership migration.
- No CI/Wiki policy modification.
- No default navigation switch.
- No legacy route retirement.

## 10. Next step

**Pass 41 — Descriptor Contract Finalization & Baseline Revalidation.** Produce exact FeatureDescriptor schema, field ownership/source mapping, deterministic merge rules, exception registry and baseline diff against current main. This remains read-only. After Pass 41, the first implementation request can be narrowly scoped to WP-01 and explicitly approved.
