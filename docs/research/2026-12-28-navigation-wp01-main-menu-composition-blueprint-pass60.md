# Pass60 — Main Menu Composition Blueprint

**Date:** 2026-12-28  
**Repository:** `egilyad/ai-os-new` · **Branch:** `main`  
**Status:** composition proposal; not approved for runtime implementation

## 1. Design objective

Define the main menu as one coherent navigation system rather than a collection of unrelated sidebars, launchers, and mobile shortcuts. The same hierarchy and route context must be shared across Desktop, Tablet, and Mobile.

## 2. Protected inventory

| Layer | Count |
|---|---:|
| Workspaces | 6 |
| Tabs | 28 |
| Canonical features | 281 |
| Techniques grouped under Technique Library | 58 |
| Passport routes | 8 |
| Redirects | 7 |
| Nested routes | 17 |
| Legacy direct routes | 2 |
| Plugin routes | Dynamic; outside the static 281 |

### Workspace composition

#### Workspace — 32 features

Existing primary route reference: `/` (reference only; switch behavior not approved).

| Tab | Features |
|---|---:|
| Обзор | 1 |
| Ассистент | 1 |
| Работа | 9 |
| Задачи и процессы | 10 |
| Коммуникации | 9 |
| Live и голос | 2 |

#### Cognitive Lab — 131 features

Existing primary route reference: `/synthesis` (reference only; switch behavior not approved).

| Tab | Features |
|---|---:|
| Дебаты и синтез | 17 |
| Рассуждение и эпистемика | 30 |
| Исследования и открытия | 21 |
| Стратегия и прогнозирование | 4 |
| Библиотека техник | 58 |
| Конструктор | 1 |

#### Agents — 24 features

Existing primary route reference: `/agents` (reference only; switch behavior not approved).

| Tab | Features |
|---|---:|
| Каталог и идентичность | 6 |
| Работа агентов | 6 |
| Команды и флот | 9 |
| Экосистема | 3 |

#### Knowledge — 18 features

Existing primary route reference: `/knowledge` (reference only; switch behavior not approved).

| Tab | Features |
|---|---:|
| База знаний | 6 |
| Графы знаний | 7 |
| Память | 5 |

#### Engineering — 32 features

Existing primary route reference: `/project-os` (reference only; switch behavior not approved).

| Tab | Features |
|---|---:|
| Архитектура и проект | 8 |
| Наблюдаемость | 17 |
| Надёжность и SRE | 3 |
| Платформа и расширения | 4 |

#### Administration — 44 features

Existing primary route reference: `/keys` (reference only; switch behavior not approved).

| Tab | Features |
|---|---:|
| Провайдеры и модели | 15 |
| Использование и расходы | 8 |
| Интеграции и плагины | 7 |
| Безопасность и управление | 8 |
| Настройки и данные | 6 |

## 3. Main menu hierarchy

1. **Workspace layer:** six peer-level workspaces; no feature list at this level.
2. **Tab layer:** only tabs belonging to the active workspace.
3. **Feature layer:** only canonical features belonging to the selected tab.
4. **Global utility layer:** Command Palette, Notifications/Approvals, Assistant entry, and Quick Access, separate from workspace ownership.

The hierarchy is a target composition, not a new route tree. No synthetic overview routes are introduced.

## 4. Recommended composition candidate

### Desktop — proposed, not approved

- Brand and product identity at the top of the primary navigation rail.
- Six compact workspace selectors in a persistent first-level rail; active workspace has a clear selected treatment and accessible text label.
- A contextual navigation pane displays the active workspace title, its tabs, and the selected tab's feature list.
- A global header row contains breadcrumbs and cross-workspace utilities; it does not duplicate workspace selection.
- The main FeatureOutlet remains the dominant content surface and is not squeezed into a dashboard of navigation cards.

**Layout candidate:** Three visual zones: narrow workspace rail, contextual tab/feature pane, main content area; global utility row above content.

**Open:** Rail/pane collapse behavior and dimensions remain open design decisions.

### Tablet — proposed, not approved

- Keep active workspace identity visible in a compact header/rail.
- Open tabs and features in a contextual overlay or compact navigation surface.
- Keep the global utility entry points reachable without covering the primary content persistently.
- Preserve the exact route context when the navigation surface opens, closes, or viewport changes.

**Open:** Compact persistent rail versus overlay navigation remains unresolved (NAV-014).

### Mobile — proposed, not approved

- Use a full-height or near-full-height navigation sheet launched from a visible menu control.
- Present workspaces first; selecting one reveals only its tabs; selecting a tab reveals its feature list.
- Provide a clear back path within the sheet and a clear close action; after navigation, close the sheet without losing URL state.
- Keep global utilities in a distinct area of the sheet or app header.
- Retain the existing BottomNav only as a secondary shortcut layer; it is not the complete navigation catalogue.

**Open:** Drill-in hierarchy versus accordion remains unresolved (NAV-015); BottomNav membership remains unresolved (NAV-016).

## 5. Visual language

The visual direction retains a light default and warm-paper/terracotta reference palette. These are semantic design references, not a theme implementation:
| Token | Reference |
|---|---|
| `canvas` | `#FAF9F5` |
| `secondarySurface` | `#F4F2EC` |
| `primaryInk` | `#141413` |
| `accent` | `#D97757` |
| `accentStrong` | `#C96442` |
- Squircle-like workspace tiles and icon surfaces
- Lucide icon family with consistent stroke and optical sizing
- Distinct but restrained category accents
- Clear typographic hierarchy and generous grouping
- Subtle texture only if contrast and performance remain acceptable

Color must never be the only carrier of meaning. Readiness, availability, flags, passport state, and plugin state remain distinct.

## 6. Global utilities

| Utility | Placement | Status |
|---|---|---|
| Command Palette | global utility | single host is a target proposal; consolidation unapproved |
| Notifications and approvals | global utility | global entry; exact grouping/layout open |
| Assistant | global utility | entry point only; ChatDock remains separate |
| Quick Access | personal shortcuts | placement and presentation unapproved; IDs resolve through canonical route mapping |
| Search Center | future only | /search explicitly not approved |

## 7. Navigation and route rules

- **routeAuthority:** Current URL/router location and explicit route metadata determine active workspace, tab, and feature.
- **workspaceDestination:** Existing primary route references only; actual switch behavior awaits NAV-010.
- **tabDestination:** No implicit tab URL. Each tab requires explicit approved destination or grouping-only behavior under NAV-011.
- **featureDestination:** Use existing registered path from canonical descriptor; never construct a URL from feature ID.
- **backForward:** Browser history changes update all active states from route resolution.
- **queryHash:** Preserve according to existing route compatibility.
- **persistence:** No last-workspace/tab/route persistence introduced; NAV-012 remains open.
- **viewport:** Responsive changes presentation only; route context remains unchanged.

## 8. Content and preservation rules

- Show all six workspaces as peer-level choices.
- Show only the active workspace's tabs in the contextual navigator.
- Show only the selected tab's canonical features in the feature list.
- Keep all 281 canonical feature IDs exactly once across the full navigation descriptor.
- Keep all 58 techniques grouped under Cognitive Lab → Библиотека техник.
- Keep Component Registry/passport routes in catalogue/documentation context, outside the 281 feature count.
- Keep dynamic plugin entries separate from the static canonical inventory; placement metadata/fallback remains unapproved.
- Do not introduce synthetic overview pages, new routes, a seventh workspace, or /search.

## 9. Decisions still open

- `NAV-010`
- `NAV-011`
- `NAV-012`
- `NAV-013`
- `NAV-014`
- `NAV-015`
- `NAV-016`
- `NAV-017`
- `NAV-018`
- `NAV-020`
- `NAV-026`
- `NAV-027`

These are not closed by Pass60. In particular, exact workspace-switch behavior, tab selection behavior, responsive presentation choice, utility placement, and implementation approval remain unresolved.

## 10. Acceptance criteria

- Desktop, tablet, and mobile present the same six workspaces, 28 tabs, and 281 canonical features.
- At any time, visible tab and feature lists are scoped to the active workspace and selected tab.
- All active states are derived from route metadata, not local guessed path state.
- All canonical features remain reachable and each appears exactly once in the canonical descriptor.
- All 58 techniques remain grouped.
- Global utilities are visually separate from the six workspace destinations.
- Mobile bottom shortcuts do not replace the full navigation sheet.
- Viewport resize and sheet open/close do not change route identity.
- Keyboard, focus, accessible names, touch targets, contrast, and reduced motion meet Pass55 requirements.

## 11. Scope and verification

- Source passes reviewed: Pass54–59.
- Six workspace summaries and all 28 tab counts are reconciled to Pass56.
- Feature totals reconcile to 281; the 58 techniques remain grouped.
- No runtime source changed. Tests, build, CI, and browser E2E were not run.
- No new route, synthetic landing page, persistence, Search Center, or BottomNav change is authorized.
