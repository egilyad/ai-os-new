# WP-01 Route Compatibility Source Trace & Reconciliation — Pass 45

Дата: 2026-12-28  
Ветка: `main`  
Статус: read-only source trace; документация-only; runtime не изменялся.

## 1. Цель и границы

Проверить фактический источник маршрутов SuperAgents OS и связать его с уже зафиксированными инвентарями функций, panel bindings и Component Registry passports. Этот проход не меняет URL, route registry, panel map, PluginHost, меню или shell.

Базовые контрольные величины из Pass 39/42/44:
- 281 canonical feature IDs: 222 static + 58 generated techniques + 1 Component Registry nav entry;
- 290 уникальных panel keys: 232 explicit + 58 technique mappings;
- 8 component passports;
- 6 workspace / 28 tabs — целевая, пока proposed, раскладка.

Эти числа являются унаследованными проверенными baseline, а не результатом повторного исполнения приложения в этом проходе.

## 2. Фактическая цепочка источников

1. `src/route-registry-core.ts` экспортирует `CORE_SECTIONS`; в него включён `TECHNIQUE_NAV_ITEMS` из `technique-panels-bundle.tsx`.
2. `src/route-registry-system.ts` экспортирует `SYSTEM_SECTIONS`.
3. `src/route-registry-content.ts` экспортирует `CONTENT_SECTIONS`.
4. `src/route-registry.tsx` объединяет три массива и отдельный `COMPONENT_PASSPORT_SECTION` с nav item `component-registry` и путём `/components`, формируя `NAV_SECTIONS`.
5. `src/routes.tsx` строит основные маршруты непосредственно из `NAV_SECTIONS`, а не из `getNavigationSections()`.
6. `src/route-imports.ts` предоставляет `PANEL_COMPONENTS`; technique mappings приходят из `TECHNIQUE_PANEL_COMPONENTS`.
7. Отдельно `routes.tsx` добавляет паспортные detail routes, динамические plugin routes, redirects, nested routes, legacy routes и catch-all.

Важно: `NAV_SECTIONS` — статический массив. Plugin contributions не входят в него; они читаются отдельно из PluginHost.

## 3. Правило регистрации основного маршрута

Для каждого nav item, кроме `dashboard`, текущий builder выполняет:

- `Component = PANEL_COMPONENTS[item.id]`;
- если нет ни `Component`, ни `item.componentId`, route пропускается;
- путь вычисляется как `normalizeAppRoute(item.path ?? item.id)`;
- если есть panel component, он рендерится напрямую/через PanelLoader согласно `item.lazy`;
- если panel component отсутствует, но есть `componentId`, открывается `ComponentInfoPage` соответствующего паспорта.

Следствия:
- nav item сам по себе не гарантирует URL reachability;
- feature ID, panel key и component passport ID — независимые идентичности;
- для passport-backed nav item route path может быть основан на nav item ID, тогда как passport detail route использует passport ID;
- dashboard исключён из общего цикла и обслуживается отдельным root route `/`.

## 4. Канонические и специальные маршруты

### Root / dashboard

- `/` → `DashboardWrapper` → `DashboardPanel`.
- В `PANEL_COMPONENTS` не требуется ключ `dashboard`; это документированное специальное исключение.
- `/dashboard` → `/` с `replace`.

### Основные registry routes

Для остальных статических nav items route path строится из явного `item.path`, если он задан, иначе из `item.id`; затем применяется только `normalizeAppRoute`.

Нормализатор в `src/shared/utils/normalize-app-route.ts`:
- удаляет пробелы по краям;
- убирает ведущие слеши и добавляет ровно один ведущий слеш;
- пустая строка становится `/`.

Он НЕ реализует:
- удаление trailing slash;
- регистронезависимость;
- декодирование/кодирование сегментов;
- обработку query/hash;
- alias/redirect resolution;
- проверку уникальности путей.

### Component Registry и passports

- `/components` → nav item `component-registry`.
- `/components/{passport.id}` → `ComponentInfoPage(componentId)`, только для passport с `statuses.menu !== 'hidden'`.
- Эти detail routes создаются из `listComponentPassports()`, отдельно от основного nav route loop.
- Pass44 зафиксировал 8 passport aliases среди panel keys. Alias key не должен становиться новой canonical feature только из-за наличия в panel map.

## 5. Redirects — фактическая таблица

| Source | Target | Поведение |
|---|---|---|
| `/dashboard` | `/` | Navigate replace |
| `/events` | `/timeline` | Navigate replace |
| `/message-search` | `/chat` | Navigate replace |
| `/chat-export` | `/chat` | Navigate replace |
| `/debate-runtime` | `/debate?mode=runtime` | Navigate replace |
| `/topic-suggester` | `/topics` | Navigate replace |
| `/debates/live` | `/debates/arena` | Navigate replace |

Итого: 7 redirect records. Redirects не являются canonical features и не должны увеличивать feature count.

Особенность query: `/debate-runtime` задаёт фиксированный `mode=runtime`. В коде нет общего механизма переноса произвольных query params с исходного URL на target.

## 6. Nested compatibility routes

| Path | Target renderer / panel | Тип |
|---|---|---|
| `/debates/arena` | panel key `debate` | nested |
| `/debates/replay` | `debate-replay` | nested |
| `/debates/tournament` | `debate-tournament` | nested |
| `/debates/history` | `debate-history` | nested |
| `/debates/analysis` | `debate-analysis` | nested |
| `/debates/graph` | `argument-graph` | nested |
| `/debates/topics` | `topics` | nested |
| `/diagnostics/logs` | `logs` | nested |
| `/diagnostics/health` | `health` | nested |
| `/diagnostics/system` | `system-health` | nested |
| `/diagnostics/traces` | `debugger` | nested |
| `/diagnostics/memory` | `memory` | nested |
| `/diagnostics/aquarium` | `aquarium` | nested |
| `/services/keys` | direct `ProviderManager` lazy component | nested |
| `/services/groups` | direct `GroupsPanel` lazy component | nested |
| `/services/connectors` | direct `ConnectorsPanel` lazy component | nested |
| `/services/mcp` | direct `MCPPanel` lazy component | nested |

Итого: 17 nested path records, включая отдельный redirect `/debates/live` в общей compatibility inventory.

Эти пути не создают новые feature IDs. Некоторые используют `Panel(key)`, другие напрямую рендерят lazy components; значит route→panel mapping нельзя выводить только из `PANEL_COMPONENTS`.

## 7. Legacy direct routes

- `/chat-admin` → `ChatAdminPanel`, отдельный admin/deep-link route без nav entry.
- `/timeline` → `EventsTimeline`, отдельный direct route.

`/events` фактически redirect'ит на `/timeline`. В комментарии в начале `routes.tsx` написано, что `/events` заменён на `/logs`, однако реальный JSX redirect ведёт на `/timeline`. Это документальная несогласованность; source of truth для поведения — JSX route declaration, не комментарий.

Итого: 2 legacy direct routes.

## 8. Plugin routes

- `getPluginNavSections()` получает панели из `pluginHost.listPanels()`.
- Nav ID: `plugin:{panelId}`.
- Path: `/plugin/{panelId}`, через `pluginPanelPath`.
- `getPluginPanelRoutes()` отдельно читает тот же PluginHost snapshot и формирует React Router routes.
- Renderer получает panel по ID через `pluginHost.getPanel()` и показывает sandboxed iframe (`sandbox="allow-scripts"`).

Pass44 установил, что встроенный `PluginLoader.load()` не вызывает `PluginHost.registerPanels()`, а его host contract не содержит этот метод. Поэтому route/nav surface существует для фактически зарегистрированных PluginHost panels, но manifest contribution не гарантирует появления route через встроенный loader. Это отдельный lifecycle integration gap, не основание синтезировать plugin routes из manifest.

Дополнительный риск: `getNavigationSections()` фильтрует дубликаты ID/path для навигационного представления, но `AppRoutes` использует напрямую `NAV_SECTIONS` и отдельно регистрирует plugin routes. Следовательно, фильтр навигации не является route collision guard.

## 9. Расхождения и риски для будущего resolver

1. **Два разных потребителя registry:** меню может использовать `getNavigationSections()`, а router — `NAV_SECTIONS` напрямую. Они не гарантированно получают одинаковый deduplicated set.
2. **Условная route reachability:** item без panel key и без componentId пропускается без явного diagnostic в builder.
3. **Молчаливое удаление дублей в navigation projection:** duplicate ID/path фильтруется через `return false`; причина не экспортируется как diagnostic.
4. **Неполная нормализация:** trailing slash, case, query/hash и URL encoding не нормализуются.
5. **Разные способы рендера:** основной route loop использует `PANEL_COMPONENTS`/passport fallback; nested routes местами используют `Panel(key)`, местами direct lazy components.
6. **Plugin lifecycle gap:** manifest panels не подключаются встроенным PluginLoader к PluginHost (Pass44).
7. **Комментарий /events stale:** комментарий говорит о замене на `/logs`, фактический redirect ведёт на `/timeline`.
8. **Passport route availability зависит от menu status:** `statuses.menu === 'hidden'` убирает detail URL, независимо от других passport status dimensions.
9. **Search route отсутствует:** `/search` не объявлен в текущем `AppRoutes`; global search сейчас не эквивалентна отдельному route.

## 10. Reconciliation model: не объединять identity layers

Каждая запись compatibility должна явно ссылаться на target, не выводя его по совпадению строк:

- canonical feature ID;
- canonical route path / route record;
- panel key (или direct renderer ref);
- passport ID;
- plugin ID + plugin panel ID.

Один feature может иметь несколько compatibility paths; один panel может обслуживаться несколькими route records; passport detail URL — отдельный route record, а не новая feature; redirects — route records без feature creation; plugin contributions — отдельная динамическая коллекция.

Для будущего descriptor projection рекомендуются явные route kinds: `canonical`, `redirect`, `nested`, `legacy`, `passport-detail`, `plugin`, `special-renderer`. Для nested direct lazy components нужен symbolic renderer ref, а не выдуманный panel key.

## 11. Контрольная инвентаризация

| Категория | Количество / статус |
|---|---:|
| Canonical features | 281 (baseline Pass39/42) |
| Static features | 222 |
| Generated techniques | 58 |
| Component Registry nav entry | 1 |
| Unique panel mappings | 290 (Pass44) |
| Component passports | 8 |
| Redirect records | 7 |
| Nested compatibility paths | 17 |
| Legacy direct paths | 2 |
| Plugin paths | dynamic; count only from PluginHost snapshot |
| Root special route | 1 (`/`) |
| `/search` | absent |

Число 17 для nested compatibility включает path `/debates/live`, который технически реализован как redirect; поэтому в типизированном route inventory его следует классифицировать как `redirect` с nested path namespace, а не как panel route.

## 12. Verification & implementation boundary

Проверено чтением файлов `main`:
- `src/routes.tsx`;
- `src/route-registry.tsx`;
- `src/route-registry-core.ts`;
- `src/route-registry-system.ts`;
- `src/route-registry-content.ts`;
- `src/route-imports.ts`;
- `src/plugin-panels.tsx`;
- `src/shared/utils/normalize-app-route.ts`;
- `src/types/routing.ts`;
- `src/components/TechniquePanels/technique-panels-bundle.tsx`;
- Pass39/42/44 baseline documents.

Не выполнялись: unit tests, build, browser navigation, E2E, CI. Источник прочитан статически; фактическая работа роутера в браузере этим проходом не подтверждена.

Runtime files changed: no. Tests/build/CI: not run.  
Документы Pass45 — аудит, не approval на реализацию.

## 13. Рекомендуемый следующий проход

**Pass46 — WP-01 Route-to-Feature Coverage Matrix (read-only):** сформировать machine-readable таблицу всех canonical feature IDs и route records с отдельными колонками route kind, resolved path, renderer kind, panel key/direct renderer, passport ref и diagnostics. Особо проверить все условия, при которых основной builder пропускает nav item; не назначать missing routes автоматически и не менять код.

