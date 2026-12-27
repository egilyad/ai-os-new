# Pass52 — Main Navigation Information Architecture and Menu Hierarchy Blueprint

- Date: 2026-12-28
- Repository: `egilyad/ai-os-new`
- Branch: `main`
- Status: design blueprint; not implemented
- Runtime changes: none

## 1. Non-negotiable invariants

- **281 canonical features**
- **6 workspaces**
- **28 tabs**
- Zero feature loss; no feature merges or removals.
- Preserve all canonical feature IDs and existing URLs.
- Preserve 8 passport detail routes, 7 redirects, 17 nested routes, 2 legacy direct routes, and dynamic plugin routes under `/plugin/{panelId}`.

The six-workspace assignment and 28-tab grouping are the Pass47 reconciled proposal. They are not yet the live application shell.

## 2. Proposed navigation hierarchy

```
SuperAgents OS
├── Workspace switcher (6 workspaces)
│   └── Active workspace
│       ├── Workspace tabs (28 across all workspaces)
│       │   └── Canonical features (281 total)
│       └── Contextual links (secondary entry points)
├── Global utilities (not workspace-owned)
│   ├── Command / navigation palette
│   ├── Notifications and approvals
│   ├── Assistant access / ChatDock
│   ├── Quick Access (pinned + recent)
│   └── Search Center (proposed; /search not registered)
├── Component Registry and passports (documentation layer)
├── Plugin contributions (dynamic extension layer)
└── Compatibility routes (router layer; not menu ownership)
```

**Ownership rule:** every canonical feature has one primary workspace and one primary tab. It may be linked from many contextual surfaces, but those links do not create additional owners.

## 3. Six workspaces and 28 tabs

### Workspace — 32 функций

Единое рабочее пространство: обзор, ассистент, работа, выполнение, коммуникации и голос

| Вкладка | Функций |
|---|---:|
| Обзор (`home`) | 1 |
| Ассистент (`assistant`) | 1 |
| Работа (`work`) | 9 |
| Задачи и процессы (`execution`) | 10 |
| Коммуникации (`communication`) | 9 |
| Live и голос (`voice-live`) | 2 |


### Cognitive Lab — 131 функций

Исследовательское и когнитивное ядро: дебаты, рассуждение, исследования, стратегия, техники и конструктор

| Вкладка | Функций |
|---|---:|
| Дебаты и синтез (`debate-studio`) | 17 |
| Рассуждение и эпистемика (`reasoning`) | 30 |
| Исследования и открытия (`research`) | 21 |
| Стратегия и прогнозирование (`strategy`) | 4 |
| Библиотека техник (`techniques`) | 58 |
| Конструктор (`builder`) | 1 |


### Agents — 24 функций

Каталог агентов, идентичность, runtime, команды и экосистема

| Вкладка | Функций |
|---|---:|
| Каталог и идентичность (`directory`) | 6 |
| Работа агентов (`runtime`) | 6 |
| Команды и флот (`teams`) | 9 |
| Экосистема (`ecosystem`) | 3 |


### Knowledge — 18 функций

База знаний, графы, память и provenance

| Вкладка | Функций |
|---|---:|
| База знаний (`library`) | 6 |
| Графы знаний (`graphs`) | 7 |
| Память (`memory`) | 5 |


### Engineering — 32 функций

Архитектура проекта, наблюдаемость, надёжность, платформа и расширения

| Вкладка | Функций |
|---|---:|
| Архитектура и проект (`architecture`) | 8 |
| Наблюдаемость (`observability`) | 17 |
| Надёжность и SRE (`reliability`) | 3 |
| Платформа и расширения (`platform`) | 4 |


### Administration — 44 функций

Провайдеры, расходы, интеграции, безопасность и настройки

| Вкладка | Функций |
|---|---:|
| Провайдеры и модели (`providers`) | 15 |
| Использование и расходы (`usage`) | 8 |
| Интеграции и плагины (`integrations`) | 7 |
| Безопасность и управление (`security`) | 8 |
| Настройки и данные (`settings`) | 6 |


## 4. Global layer — outside the six workspaces

| Utility | Target role | Current evidence / decision |
|---|---|---|
| Command / navigation palette | One global entry point for navigation and actions | Two overlapping implementations exist; consolidation is not approved yet |
| Search Center | Cross-source search across indexed domains | `/search` is not currently registered; adding it remains unapproved |
| Notifications / approvals | Global operational attention layer | Existing AlertLayer and ToolApprovalLayer are mounted in AppLayout |
| Assistant access | Persistent access to assistant | ChatDock is mounted globally in AppLayout |
| Quick Access | Pinned and recent feature shortcuts | Existing user-local state; does not own features |
| Breadcrumbs | Show current location and parent context | Existing pathname-based component; should reflect workspace/tab hierarchy after rollout |

Search Center is a global utility, **not a seventh workspace**. It is not included in the 281 canonical feature count and no new route is authorized by this blueprint.

## 5. Responsive behavior

### Desktop

- A persistent workspace switcher exposes the six workspaces.
- Selecting a workspace reveals only its own tabs.
- Selecting a tab reveals its canonical features.
- Global utilities remain reachable regardless of active workspace.
- Quick Access remains separate from the canonical hierarchy.

### Mobile

- Provide a workspace selector and a dedicated tab list/drawer.
- Keep BottomNav as a compact shortcut surface, not as the only navigation.
- Do not reduce the canonical feature inventory on mobile; use progressive disclosure.
- Preserve direct links and route behavior across viewport changes.

These are target interaction principles, not current implementation claims.

## 6. Secondary surfaces and ownership boundaries

| Surface | Owns features? | Purpose |
|---|---:|---|
| Workspace + tab | Yes — sole primary owner | Canonical placement |
| Contextual links | No | Related navigation from domain panels |
| Quick Access | No | User-pinned/recent shortcuts |
| Command Palette | No | Global discovery and actions |
| Breadcrumbs | No | Location context |
| Component Registry / passports | No additional feature ownership | Component documentation and status |
| Plugin area | Plugin-owned only | Dynamic contributed panels |
| Direct URL / redirect / nested route | No | Deep-link and compatibility |
| Dashboard cards | No | Contextual launch points |

## 7. Route and identity preservation

- Keep all 281 canonical IDs and their existing paths.
- Keep Dashboard's special root path `/`.
- Keep 8 passport detail URLs under `/components/{passportId}`.
- Keep all 7 redirects, 17 nested routes and 2 legacy direct routes.
- Keep dynamic plugin routes under `/plugin/{panelId}`.
- Do not derive feature IDs from panel keys, labels, workspace IDs, or passport IDs.
- Do not treat menu visibility as proof of route reachability or implementation readiness.

## 8. Decisions intentionally left open

1. Final desktop arrangement: persistent rail versus expandable workspace selector.
2. Whether workspace tabs appear horizontally, in a secondary sidebar, or adapt between both.
3. Whether Search Center `/search` is approved.
4. Whether the two CommandPalette implementations are consolidated or given explicitly different roles.
5. Plugin placement metadata and fallback area.
6. Persistence policy for active workspace/tab UI state.
7. Which shortcuts belong in the mobile BottomNav.

No default is silently selected for these decisions.

## 9. Readiness and next step

The blueprint is complete as an information architecture proposal and retains all 281 feature assignments. It does not yet define final visual styling, component contracts, or implementation sequencing.

**Suggested next pass:** Pass53 — Menu Interaction Model and Navigation State Contract. Define workspace switching, tab selection, deep-link resolution, browser back/forward, responsive disclosure, keyboard access, and active-state rules before implementation planning.

## 10. Verification boundary

- Reused the complete Pass47 manifest and Pass50/Pass51 evidence from `main`.
- All 281 feature IDs remain represented in the companion JSON, grouped under the 28 tabs.
- Runtime/source code unchanged.
- Tests, build, CI, and browser E2E were not run.
