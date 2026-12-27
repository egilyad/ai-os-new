# Descriptor Projection Specification & Test Vectors — Pass 42

Дата: 2026-12-28  
Репозиторий: egilyad/ai-os-new  
Ветка: main  
Статус: спецификация и тестовые векторы; read-only; runtime-код не менялся.

## 1. Назначение

Pass 41 закрепил три независимых DTO-контракта: Feature Descriptor, Panel Binding и Route Compatibility. Pass 42 переводит их в конкретную TypeScript-форму и определяет тестовые векторы, по которым WP-01 можно будет реализовать изолированно.

Это не новая навигация и не новый mutable registry. Проекция собирает read-only представление существующих источников. Она не регистрирует панели, не импортирует lazy chunks, не меняет маршруты, не включает плагины и не управляет доступом.

## 2. Проверенная форма исходного RouteMeta

Текущий src/types/routing.ts определяет RouteMeta:
- обязательные: id, labelKey, icon, color;
- необязательные: path, lazy, featureFlag, experimental, status ('live' | 'beta' | 'planned'), componentId, label.

Важно:
- icon — ReactNode; в DTO он не переносится. Допускается только безопасная строковая ссылка на иконку, если отдельный явный mapper умеет её получить.
- color — строка, часто CSS token или literal. В первой версии сохраняем как sourceColor string либо нормализуем только известные токены; не вычисляем CSS.
- featureFlag — тип FeatureFlag. В DTO переносится стабильный ID/строковое значение только после проверки реального типа; сам объект/функция не сериализуется.
- status — статус отображения маршрута, не статус реализации.
- componentId — явная связь с Component Passport.
- path отсутствует у части записей; его нельзя выдумывать из ID без подтверждения route builder.

## 3. Предлагаемые TypeScript-типы

Ниже контрактные типы для будущего изолированного модуля. Они намеренно не импортируют React, RouteMeta, ComponentPassport или сервисы приложения. При реализации допустимы локальные branded aliases, но публичный JSON DTO должен оставаться сериализуемым.

~~~ts
export type WorkspaceId =
  | 'workspace'
  | 'cognitive-lab'
  | 'agents'
  | 'knowledge'
  | 'engineering'
  | 'administration';

export type WorkspaceAssignmentStatus = 'proposed' | 'approved';

export type FeatureKind =
  | 'static-feature'
  | 'generated-technique'
  | 'component-registry-entry'
  | 'plugin-contribution';

export interface SourceRefV1 {
  registry: string;
  file: string;
  key: string;
  fingerprint?: string;
}

export interface WorkspacePlacementV1 {
  id: WorkspaceId;
  tabId: string;
  assignmentStatus: WorkspaceAssignmentStatus;
  assignmentSource: string;
}

export interface FeaturePresentationV1 {
  labelKey?: string;
  label?: string;
  iconRef?: string;
  sourceColor?: string;
  colorToken?: string;
  experimental?: boolean;
  declaredStatus?: 'live' | 'beta' | 'planned';
}

export interface FeatureRuntimeV1 {
  panelBindingIds: string[];
  lazy?: boolean;
  featureFlagId?: string;
}

export interface FeatureRouteV1 {
  canonicalPath?: string;
  compatibilityRefs: string[];
  rendererKind?: 'panel' | 'dashboard' | 'special';
}

export interface FeatureDescriptorV1 {
  schemaVersion: 1;
  featureId: string;
  kind: Exclude<FeatureKind, 'plugin-contribution'>;
  source: SourceRefV1;
  workspace: WorkspacePlacementV1;
  route: FeatureRouteV1;
  presentation: FeaturePresentationV1;
  runtime: FeatureRuntimeV1;
  componentPassportRef?: string;
  diagnostics: DiagnosticRefV1[];
}

export interface PluginFeatureDescriptorV1 {
  schemaVersion: 1;
  featureId: string;
  kind: 'plugin-contribution';
  source: SourceRefV1;
  plugin: {
    pluginId?: string;
    panelId: string;
    currentNavId: string;
    currentPath: string;
  };
  workspace?: WorkspacePlacementV1;
  route: FeatureRouteV1;
  presentation: FeaturePresentationV1;
  runtime: FeatureRuntimeV1;
  diagnostics: DiagnosticRefV1[];
}

export type AnyFeatureDescriptorV1 =
  | FeatureDescriptorV1
  | PluginFeatureDescriptorV1;

export type PanelBindingKindV1 =
  | 'canonical'
  | 'generated-technique'
  | 'passport-alias'
  | 'auxiliary-panel';

export interface PanelBindingDescriptorV1 {
  schemaVersion: 1;
  bindingId: string;
  panelKey: string;
  bindingKind: PanelBindingKindV1;
  source: SourceRefV1;
  targetFeatureId?: string;
  componentRef: string;
}

export type RouteRecordKindV1 =
  | 'canonical'
  | 'alias'
  | 'redirect'
  | 'nested'
  | 'legacy'
  | 'special-renderer'
  | 'plugin';

export interface RouteCompatibilityDescriptorV1 {
  schemaVersion: 1;
  routeRecordId: string;
  kind: RouteRecordKindV1;
  path: string;
  targetFeatureId?: string;
  targetPath?: string;
  replace?: boolean;
  source: SourceRefV1;
}

export type DiagnosticSeverity = 'info' | 'warning' | 'error' | 'fatal';

export type DiagnosticCode =
  | 'DUPLICATE_FEATURE_ID'
  | 'DUPLICATE_ROUTE_PATH'
  | 'MISSING_PANEL_BINDING'
  | 'UNRESOLVED_PANEL_TARGET'
  | 'UNKNOWN_WORKSPACE'
  | 'UNKNOWN_TAB'
  | 'MISSING_ROUTE'
  | 'PLUGIN_SOURCE_UNAVAILABLE'
  | 'PLUGIN_PANEL_COLLISION'
  | 'PASSPORT_REFERENCE_UNRESOLVED'
  | 'UNSUPPORTED_SOURCE_VALUE';

export interface DiagnosticRefV1 {
  code: DiagnosticCode;
  severity: DiagnosticSeverity;
  sourceRef?: string;
  subjectId?: string;
  messageKey: string;
}

export interface DescriptorSnapshotV1 {
  schemaVersion: 1;
  snapshotId: string;
  generatedAt: string;
  staticFeatures: FeatureDescriptorV1[];
  pluginFeatures: PluginFeatureDescriptorV1[];
  panelBindings: PanelBindingDescriptorV1[];
  routeRecords: RouteCompatibilityDescriptorV1[];
  diagnostics: DiagnosticRefV1[];
  sourceFingerprints: Record<string, string>;
}
~~~

### Типовые ограничения
- FeatureDescriptorV1.kind не включает plugin: статический и динамический наборы разделены типом и коллекцией.
- Plugin contribution имеет отдельный контракт и может не иметь workspace placement, пока ownership не подтверждён.
- featureId не создаётся из panelKey автоматически.
- componentRef и iconRef — строки-ссылки, не runtime instances.
- В первой версии tabId остаётся string, пока единый версионируемый список 28 tab IDs не оформлен как экспортируемый контракт. L0 validation всё равно проверяет его по manifest.
- generatedAt не входит в fingerprint детерминированного содержимого: для сравнения snapshot используется нормализованный payload без временных меток.

## 4. Канонические test vectors

Примеры ниже — ожидаемые формы для тестов. Значения workspace/tab берутся из Pass 39; поскольку assignment ещё не утверждён как runtime-конфигурация, все workspace placements имеют assignmentStatus: proposed.

### TV-01 — обычная статическая функция

Вход: RouteMeta assistant из CORE_SECTIONS.

Ожидаемый feature:
- featureId = assistant;
- kind = static-feature;
- source registry = core route registry;
- workspace = workspace / Assistant;
- lazy отсутствует, потому что в source record он не задан;
- panel binding присоединяется только по явному panel key;
- отсутствующее path не генерируется из ID.

Проверки: feature присутствует в staticFeatures; source RouteMeta не мутирован; никакие defaults не добавлены.

### TV-02 — Dashboard special renderer

Вход: RouteMeta dashboard, специальный root route.

Ожидаемое:
- featureId = dashboard;
- workspace = workspace / Overview;
- route canonicalPath = /;
- rendererKind = dashboard;
- panel binding может отсутствовать, так как Dashboard не обязан иметь PANEL_COMPONENTS.dashboard;
- отсутствие обычного panel mapping не является ошибкой для rendererKind=dashboard.

Проверки: dashboard остаётся canonical feature; root route не создаёт вторую feature; /dashboard redirect хранится отдельной RouteCompatibility записью, не как feature.

### TV-03 — generated technique

Вход: cross-examination из TECHNIQUE_NAV_ITEMS и TECHNIQUE_PANEL_COMPONENTS.

Ожидаемое:
- featureId = cross-examination;
- kind = generated-technique;
- source registry = technique catalog;
- panel binding kind = generated-technique;
- componentRef = symbolic TechniquePanel factory reference;
- категория P0 — метаданные technique catalog, не workspace/tab identity;
- workspace = cognitive-lab / Technique Library.

Проверки: один feature ID, один canonical feature record; panel mapping присоединяется по exact key; 58 техник остаются 58 отдельными features; lazy true сохраняется только если подтверждён source record.

### TV-04 — Component Passport и alias панели

Вход: Component Passport stochastic-exclusion-search; panel alias component-stochastic-exclusion-search.

Ожидаемое:
- canonical feature identity не создаётся из alias;
- passport alias binding имеет kind = passport-alias;
- targetFeatureId ссылается на canonical SES feature только если явная route/registry связь доказана;
- componentPassportRef = stochastic-exclusion-search только при наличии explicit componentId mapping;
- статусы documentation/repositoryAudit/implementation/menu остаются отдельными source dimensions.

Проверки: alias не увеличивает canonical count 281; passport record не дублируется; unresolved target создаёт diagnostic, а не догадку.

### TV-05 — auxiliary panel

Вход: panel key model-distillation (также отдельные векторы для deploy и health-sla).

Ожидаемое:
- PanelBindingDescriptorV1.bindingKind = auxiliary-panel;
- targetFeatureId отсутствует, если canonical feature не существует;
- auxiliary panel не включается в staticFeatures автоматически;
- placement может быть предложен в отдельном mapping proposal, но не становится approved;
- readiness/MOCK состояние берётся из фактического источника, а не выводится из наличия panel mapping.

Проверки: canonical feature count остаётся 281; auxiliary binding учитывается отдельно; три auxiliary key не суммируются с 8 passport aliases как взаимоисключающие множества без проверки overlap.

### TV-06 — plugin contribution

Вход: fixture-плагин с pluginId fixture.notes, panelId notes. Это синтетический тестовый объект, не утверждение о существующем установленном плагине.

Ожидаемое:
- plugin feature попадает только в pluginFeatures;
- сохраняются currentNavId = plugin:notes и currentPath = /plugin/notes;
- source-qualified identity формируется только при наличии pluginId; без него collision diagnostic;
- workspace placement optional, пока ownership не определён;
- PluginHost unavailable даёт PLUGIN_SOURCE_UNAVAILABLE, а не вывод «плагинов нет».

Проверки: staticFeatures остаётся 281; dynamic count не смешивается со статическим; panelId collision обнаруживается до shell activation; permission/availability проверяются при открытии отдельно от descriptor.

### TV-07 — redirect и legacy route

Вход: /dashboard → / и /chat-export → /chat из compatibility inventory.

Ожидаемое:
- две отдельные route records kind=redirect;
- redirect не становится feature;
- targetPath canonical;
- preserve replace semantics из реального route declaration;
- canonical feature остается одна на целевой ID.

Проверки: route record count не меняет feature count; маршрут не теряет query params/hash, если они предусмотрены текущим router behavior; redirect cycles и ambiguous target дают error diagnostics.

## 5. Набор негативных векторов

| ID | Повреждение входа | Ожидаемый результат |
|---|---|---|
| NEG-01 | Два static feature с одним ID | FATAL DUPLICATE_FEATURE_ID; snapshot не проходит validation |
| NEG-02 | Два canonical route с одним path | ERROR DUPLICATE_ROUTE_PATH; alias/redirect классификация должна быть явной |
| NEG-03 | Feature без panel binding, rendererKind=panel | WARNING MISSING_PANEL_BINDING; feature остаётся в snapshot |
| NEG-04 | Feature без panel binding, rendererKind=dashboard | Нет ошибки missing panel |
| NEG-05 | Alias panel не имеет доказанного target | WARNING UNRESOLVED_PANEL_TARGET; не создавать feature |
| NEG-06 | Workspace ID вне шести допустимых | ERROR UNKNOWN_WORKSPACE |
| NEG-07 | Tab ID не найден в 28 tabs | ERROR UNKNOWN_TAB |
| NEG-08 | PluginHost недоступен при ранней загрузке | WARNING PLUGIN_SOURCE_UNAVAILABLE; статическая часть остаётся валидной |
| NEG-09 | Два plugin используют один panelId | ERROR PLUGIN_PANEL_COLLISION; не выбирать победителя по порядку |
| NEG-10 | Passport ref не найден | WARNING PASSPORT_REFERENCE_UNRESOLVED; не удалять feature |
| NEG-11 | Неизвестный RouteMeta.status | WARNING UNSUPPORTED_SOURCE_VALUE; сохранить raw value в diagnostic metadata |
| NEG-12 | Нет optional label/icon/color | Поле отсутствует, не подставлять фиктивное значение |

## 6. Pure projection API

Предлагаемый API модуля:

~~~ts
export interface DescriptorProjectionInput {
  routeSections: readonly NavSection[];
  panelBindings: Readonly<Record<string, unknown>>;
  techniqueItems: readonly RouteMeta[];
  techniquePanelKeys: readonly string[];
  passports: Readonly<Record<string, ComponentPassport>>;
  routeRecords: readonly RouteCompatibilityDescriptorV1[];
  workspaceAssignments: Readonly<Record<string, WorkspacePlacementV1>>;
  pluginSnapshot:
    | { status: 'available'; entries: readonly PluginContributionInput[] }
    | { status: 'unavailable'; reason: string };
}

export function projectFeatureDescriptors(
  input: DescriptorProjectionInput,
): DescriptorSnapshotV1;

export function validateDescriptorSnapshot(
  snapshot: DescriptorSnapshotV1,
): readonly DiagnosticRefV1[];

export function normalizeDescriptorSnapshot(
  snapshot: DescriptorSnapshotV1,
): Omit<DescriptorSnapshotV1, 'generatedAt' | 'snapshotId'>;
~~~

Implementation notes:
- API above is specification, not existing code.
- unknown panel values are accepted only at adapter boundary; descriptor output never contains them.
- Adapter must not invoke a component, React.lazy payload, dynamic import or PluginHost activation.
- Projection accepts snapshots/arrays so unit tests do not need application bootstrap or browser globals.
- If source data cannot be read without side effects, adapter must be isolated and explicitly tested; pure projector remains independent.

## 7. Test plan and acceptance criteria

### Unit tests
1. Exact static coverage: 222 static IDs.
2. Exact generated technique coverage: 58 IDs.
3. Component Registry nav entry: 1.
4. Canonical total: 281.
5. Explicit panel keys: 232; generated technique panel mappings: 58; total unique mappings: 290.
6. Passport count and IDs: 8.
7. No duplicate canonical feature IDs.
8. Source input objects remain deeply unchanged.
9. Deterministic normalized snapshot for identical inputs.
10. Missing optional source fields remain missing.
11. Dashboard special renderer does not require panel map entry.
12. Alias and auxiliary bindings never inflate canonical feature count.
13. Plugin snapshot unavailable does not invalidate static descriptors.
14. Plugin collisions never silently select a winner.
15. Unknown status/workspace/tab produce explicit diagnostics.
16. Route redirect records remain separate from features.
17. No React component/function/symbol/DOM object appears in serialized DTO.
18. Descriptor serialization round-trip preserves all defined scalar and array values.

### Acceptance gates
- Gate A: typecheck for isolated descriptor module.
- Gate B: focused unit tests pass.
- Gate C: generated report shows 281/281, 290 mappings and all exceptions.
- Gate D: source fingerprints match reviewed baseline or report a deliberate baseline refresh.
- Gate E: no diff in route registries, panel map, Component Registry, routes, UI shell, plugin lifecycle, Dexie or preferences.

No CI, Vitest, Playwright or build was run during Pass 42. These are future acceptance checks, not claimed results.

## 8. File boundary for WP-01

Expected new files only (exact directory/name to be finalized after approval):
- src/navigation-descriptors/types.ts
- src/navigation-descriptors/projector.ts
- src/navigation-descriptors/validators.ts
- src/navigation-descriptors/adapters/*
- focused *.test.ts files alongside module
- generated baseline report under docs/research/

Do not edit:
- src/types/routing.ts in first implementation slice;
- route registry files;
- src/route-imports.ts;
- src/routes.tsx;
- Component Registry records;
- PluginHost / PluginRegistry;
- AppLayout / Sidebar / BottomNav;
- Dexie schemas, preferences, domain stores;
- CI and Wiki synchronization configuration.

The exact source adapter seam is a prerequisite: verify how route records and plugin contributions can be read without triggering runtime registration or lazy imports. If not safely possible, WP-01 first slice consumes frozen typed snapshots and leaves adapters for a later subtask.

## 9. Risks and rollback

| Risk | Mitigation |
|---|---|
| React runtime values leak into JSON DTO | Explicit scalar mapper and serialization test |
| Static and plugin counts become mixed | Separate collections and discriminated union |
| Alias becomes new feature | Panel binding kind and no implicit identity |
| Incomplete plugin snapshot mistaken for empty | Source availability state + diagnostic |
| Stale workspace map | Manifest fingerprint + validation |
| Descriptor code accidentally mutates source registry | deep-freeze test fixture + deep equality before/after |
| Route source extraction has side effects | snapshot adapter seam; no app bootstrap in pure projector |

Rollback: delete only isolated descriptor module, tests and generated report. No migration or runtime navigation change exists in this slice.

## 10. Approval boundary and next step

Pass 42 supplies the implementation-ready specification and tests. It does not approve WP-01 implementation.

Before implementation, one narrow approval is required for:
- adding the isolated src/navigation-descriptors/ module and focused tests;
- no behavior changes, no UI changes, no route changes, no schema changes;
- no modifications to existing registries;
- stop immediately if source adapter requires changes outside the approved boundary.

Next: **Pass 43 — WP-01 Preflight: Source Adapter Feasibility & Exact File Plan (read-only)**. It will verify how to read route metadata, panel keys, passport references and plugin snapshots without invoking components or changing application behavior, then present the final minimal implementation diff for approval.
