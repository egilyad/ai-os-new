# Navigation Descriptor Contract & Baseline Revalidation — Pass 41

Дата: 2026-12-28  
Репозиторий: egilyad/ai-os-new  
Ветка: main  
Статус: read-only; контракт предложен; runtime не изменялся.

## 1. Результат повторной сверки main

Текущий main указывает на commit a26bc32a68fd210fd8e78d1b576ac24bd4b882a0 (Pass 40 JSON).

Проверены актуальные исходники: route-registry-core.ts, route-registry-system.ts, route-registry-content.ts, route-registry.tsx, route-imports.ts, technique-panels-bundle.tsx, component-registry/registry.ts, types/routing.ts, Pass 20 manifest и Pass 39 manifest.

| Слой | Pass 39 / Pass 20 | Текущий main | Результат |
|---|---:|---:|---|
| Static nav features | 222 | 222 | Совпадает |
| Generated techniques | 58 | 58 | Совпадает |
| Component Registry nav entry | 1 | 1 | Совпадает |
| Canonical feature inventory | 281 | 281 | Совпадает |
| Explicit PANEL_COMPONENTS keys | 232 | 232 | Совпадает |
| Generated technique panel mappings | 58 | 58 | Совпадает |
| Unique panel mappings | 290 | 290 | Совпадает |
| Component passports | 8 | 8 | Совпадает |
| Workspaces | 6 | 6 | Совпадает |
| Tabs | 28 | 28 | Совпадает |

Проверка ID:
- 222 static nav IDs извлечены из трёх исходных route registry files; дубликатов нет.
- Сверка static IDs с Pass 20 manifest: missing = 0, unexpected = 0.
- 58 technique IDs извлечены из TECHNIQUE_PANEL_COMPONENTS; дубликатов нет.
- Сверка technique IDs с Pass 20 manifest: missing = 0, unexpected = 0.
- 232 explicit panel keys извлечены из PANEL_COMPONENTS; все уникальны.
- TECHNIQUE_PANEL_COMPONENTS подключён spread-ом отдельно: ещё 58 mapping keys.
- В Component Registry ровно 8 passport records, совпадают с Pass 20 manifest.

**Итог:** baseline Pass 39 подтверждён по проверенным структурным слоям на текущем main. Расхождений по 281 canonical IDs и 290 panel mappings не обнаружено.

Ограничение: это статическая проверка исходников и manifests. Она не доказывает runtime reachability всех маршрутов, успешность lazy imports, корректность plugin lifecycle или фактическую готовность всех функций. CI/Playwright/Vitest не запускались.

### Source fingerprints

| Файл | Blob SHA |
|---|---|
| src/route-registry-core.ts | 10fe24f33fbc976411add41ffd4a6a1741e33b7e |
| src/route-registry-system.ts | 5b61fb719e570c1a00df3effb66a39acbbcce765 |
| src/route-registry-content.ts | 7aa398437258a42dbed4c7b1f5865633b57561cd |
| src/route-registry.tsx | d1aff5fb6c2a7ac749920502ee5b9e404c4d6cf9 |
| src/route-imports.ts | 1953913ec88d418b962fc068745034629259c27b |
| src/components/TechniquePanels/technique-panels-bundle.tsx | b5e11768af4a6ed099f1b51ea64f1a9be8dcf347 |
| src/component-registry/registry.ts | 559eb26339a4217284f1ed10bf616b0a4284c64d |
| src/types/routing.ts | e66c188215f1e8d00df1e8d0b9a8f15ebaeb2bb5ef |
| Pass 20 manifest | 55764221efe597edcb8b3705da2e41ae0704c66b |
| Pass 39 manifest | 42d953f23adb09b88ac9b970b2736548dc1a9edb |

## 2. Зачем нужен Descriptor Contract

Сегодня навигация собирается из нескольких специализированных источников:
1. Route registry: статические пункты, label keys, paths, icons, colors, flags.
2. Panel map: связь panel key → React component.
3. Technique panel bundle: generated technique panel mappings.
4. Component Registry: паспорта компонентов и независимые статусы документации/аудита/реализации/меню.
5. PluginHost: динамические plugin panel contributions.
6. Routes: специальные renderer, redirects, aliases, nested и legacy routes.

**Feature Descriptor — read-only проекция этих источников, а не новый главный реестр.** Он не заменяет и не мутирует исходные реестры.

## 3. Три контракта, которые нельзя смешивать

### A. FeatureDescriptorV1 — идентичность и навигационная классификация функции

Описывает одну canonical feature: stable feature ID; kind/source; canonical route reference; workspace/tab assignment; presentation metadata references; runtime/panel binding references; optional links to component passport; source provenance and validation diagnostics.

### B. PanelBindingDescriptorV1 — связь feature и renderer

Описывает panel key, binding kind (canonical, generated-technique, passport alias, auxiliary panel), target feature ID если он существует, source file/map и symbolic component key.

Panel key не становится feature ID автоматически. Passport aliases и auxiliary panels не создают новые canonical features.

### C. RouteCompatibilityDescriptorV1 — URL compatibility

Описывает canonical route, alias, redirect, nested route, legacy route, special renderer и plugin route.

Redirect не является feature. Один feature может иметь несколько route records. Существующий URL не переписывается ради совпадения с новым workspace.

## 4. Предлагаемая схема FeatureDescriptorV1

| Поле | Тип / смысл | Источник и правило |
|---|---|---|
| schemaVersion | literal 1 | Контракт |
| featureId | stable string | Существующий canonical nav ID; не переименовывать |
| kind | static-feature / generated-technique / component-registry-entry / plugin-contribution | По происхождению записи |
| source.registry | registry identifier | Название реального источника |
| source.file | repository-relative path | Исходный файл |
| source.key | original key/ID | Исходный ключ без нормализации |
| workspace.id | один из 6 workspace IDs | Pass 21/39 manifest; пока proposed assignment |
| workspace.assignmentStatus | proposed / approved | Не выдавать проектное предложение за утверждённый domain owner |
| tab.id | один из 28 tab IDs | Pass 21/39 manifest |
| route.canonicalPath | optional string | Фактический route path; dashboard / — special renderer |
| route.compatibilityRefs | array of route-record IDs | Отдельный route compatibility layer |
| presentation.labelKey | optional translation key | Из RouteMeta |
| presentation.label | optional fallback label | Только если исходник задаёт |
| presentation.iconRef | optional symbolic ref | Нельзя сериализовать ReactNode |
| presentation.colorToken | optional token/ref | Не переносить произвольный runtime CSS object |
| presentation.experimental | optional boolean | Только явное source value |
| presentation.declaredStatus | live / beta / planned | Только RouteMeta.status; не implementation status |
| runtime.panelBindings | array of binding IDs | Ссылки, не React component instances |
| runtime.lazy | optional boolean | Только source value |
| runtime.featureFlag | optional flag ID | Только source value |
| componentPassportRef | optional ComponentId | Ссылка на паспорт; не копировать его lifecycle/status |
| provenance.observedAt | timestamp | Время построения snapshot |
| provenance.sourceFingerprints | source file/blob hashes | Для воспроизводимости |
| diagnostics | typed diagnostic refs | Collision, missing mapping, invalid owner, unresolved path |

### Обязательные инварианты
- featureId immutable and unique within canonical feature inventory.
- Workspace assignment — ровно один canonical workspace для feature; assignment source и approval status должны быть явными.
- Domain object owner не выводится из workspace assignment.
- FeatureDescriptor не содержит React component, ReactNode, runtime service instance или mutable domain object.
- Отсутствующее поле остаётся отсутствующим; нельзя придумывать defaults.
- Неизвестные значения сохраняются как diagnostics, а не молча отбрасываются.
- Сборка descriptor не выполняет регистрацию, навигацию, импорт panel chunks или plugin activation.

## 5. Правила источников и объединения

| Данные | Авторитетный источник |
|---|---|
| Canonical feature ID / nav label / nav path / nav grouping | Route registry |
| Panel key → renderer mapping | PANEL_COMPONENTS + TECHNIQUE_PANEL_COMPONENTS |
| Component passport and independent status dimensions | COMPONENT_REGISTRY |
| Plugin panel contribution and runtime availability | PluginHost / plugin manifest |
| Redirects, nested paths, legacy paths, special renderers | routes.tsx |
| Six-workspace and 28-tab assignment | Reviewed navigation manifest |
| Domain object state / permission / availability | Owning domain service; never descriptor snapshot |

### Deterministic projection
1. Read static registry sections in declared order.
2. Add Component Registry nav entry as its own canonical feature.
3. Add generated technique features from technique catalog in stable source order.
4. Join panel bindings by explicit key only; no fuzzy name matching.
5. Attach passport refs only through explicit ComponentId / declared mapping.
6. Add plugin contributions as a separate dynamic collection; never mix their count into static 281.
7. Attach route compatibility records separately.
8. Emit diagnostics for duplicate IDs, duplicate paths, unresolved panel keys, missing route mappings and ownership gaps.
9. Sort only where contract explicitly says sorted; otherwise preserve source order.

**Critical:** do not reproduce current getNavigationSections() silent duplicate filtering as descriptor merge policy. A collision must remain visible in diagnostics and fail validation when it affects canonical identity or route resolution.

## 6. Panel binding exceptions

Pass 20 manifest records:
- 290 unique panel mappings = 232 explicit keys + 58 generated technique mappings.
- 10 panel-map keys outside canonical 281 inventory.
- 8 passport aliases.
- 3 auxiliary panel keys; counts overlap in manifest accounting and must not be summed as disjoint sets.

Known passport alias pattern includes component-stochastic-exclusion-search, component-role-stochastic-search, component-concept-blending, component-knowledge-gap-discovery, component-enriched-knowledge, component-topic-research-system, component-agent-presence-system and component-ai-graph-builder. They point to passport-related panels and are not extra canonical nav features.

Three auxiliary panel keys recorded in Pass 19/20:
- model-distillation — Cognitive Lab / Model Experiments proposal; simulated/mock behavior.
- deploy — Engineering / Deployment & Release proposal; default mock panel; separate local bundle capability remains distinct.
- health-sla — Administration / Provider Health SLA proposal; health source exists but old mock annotation requires reconciliation.

These auxiliary panels must be represented as auxiliary panel bindings, not silently promoted into 281 feature inventory. Their workspace/tab placement remains proposed unless explicitly approved.

## 7. Plugin contract and unresolved namespace risk

Current route registry creates nav IDs as plugin:<panelId>; plugin route path is /plugin/<panelId>. Plugin panel entries are read from PluginHost at runtime. Plugin navigation is dynamic and not part of static 281.

Descriptor requirements:
- record plugin contribution as dynamic, source-qualified metadata;
- preserve existing nav ID and URL compatibility;
- record plugin identity separately from panel identity when source metadata exposes it;
- report panel-ID collisions and missing plugin ownership;
- never invent plugin owner or fallback assignment;
- do not change PluginHost, plugin manifest or route format in this pass.

The current panel-ID-only route namespace remains a known design risk. Namespace migration, if needed, is a separate compatibility package and requires approval.

## 8. Status and readiness separation

Do not compress these fields into one status:
- RouteMeta.status: live / beta / planned.
- RouteMeta.experimental: experimental presentation marker.
- Component Registry lifecycle: proposed / active / paused / deprecated.
- Component Registry documentation, repository audit, implementation and menu statuses.
- Runtime availability, plugin activation, permissions and feature flags.

Descriptor may link to these source dimensions or include clearly labeled snapshots. It must never infer:
- implemented from menu visible;
- approved from documented;
- available from route registered;
- accessible from feature listed;
- human-approved from a crystal/status label;
- domain ownership from workspace assignment.

## 9. Workspace assignment baseline

| Workspace | Features | Home | Tabs |
|---|---:|---|---:|
| Workspace | 32 | dashboard | 6 |
| Cognitive Lab | 131 | synthesis | 6 |
| Agents | 24 | agents | 4 |
| Knowledge | 18 | knowledge | 3 |
| Engineering | 32 | project-os | 4 |
| Administration | 44 | keys | 5 |
| **Total** | **281** | **6 homes** | **28** |

Assignments are navigation ownership proposals, not permission boundaries and not domain object ownership.

## 10. Validation and failure behavior

### L0 static validation
- feature IDs unique;
- exact 281 canonical coverage;
- 222 + 58 + 1 composition;
- 290 panel mapping count;
- aliases/extras separated;
- workspace counts and 28 tabs match;
- all referenced source files and source keys exist;
- no unknown workspace/tab.

### L1 unit tests for projection (future implementation)
- same inputs → byte-stable normalized output;
- source registries unchanged before/after projection;
- collision yields diagnostic, never silent drop;
- missing panel mapping does not hide feature;
- panel alias does not create canonical feature;
- generated technique identity stable;
- plugin contribution is separate and can be absent during early boot;
- component passport status remains independent;
- dashboard special renderer is explicit;
- unknown status preserved as unknown diagnostic.

### Failure policy
- Canonical ID collision: fail validation.
- Duplicate route path: fail route projection or require explicit alias/redirect classification.
- Missing panel mapping: retain feature descriptor with unavailable/unresolved binding diagnostic; never silently omit.
- PluginHost unavailable at early boot: empty dynamic plugin snapshot plus source-unavailable diagnostic, not a false claim that no plugins exist.
- Missing optional presentation field: omit it.
- Invalid workspace/tab assignment: mark assignment unresolved and block shell activation for that feature.

## 11. Implementation boundary for WP-01

If separately approved, WP-01 may add only:
- typed descriptor contracts;
- pure read-only projection module;
- deterministic validation/diagnostic functions;
- focused unit tests;
- generated baseline report.

It must not change:
- NAV_SECTIONS or getNavigationSections behavior;
- PANEL_COMPONENTS or technique bundle;
- routes, redirects, aliases or URL format;
- Sidebar, BottomNav, AppLayout or visual shell;
- PluginHost lifecycle;
- Component Registry data or passport status;
- Dexie schema, preferences or domain repositories;
- CI/Wiki synchronization policy.

Rollback: remove the isolated descriptor module, tests and generated report. No data migration is involved.

## 12. Decision and next step

**Pass 41 confirms the structural baseline and finalizes the proposed descriptor boundary.** It does not approve runtime implementation.

Next: **Pass 42 — Descriptor Projection Implementation Specification & Test Vectors (read-only)**. Convert this contract into exact TypeScript interface draft, deterministic example records for static feature / technique / passport alias / auxiliary panel / plugin contribution / dashboard special renderer, and explicit expected diagnostics. Then present WP-01 for a narrowly scoped approval before any code change.
