# Six-Workspace Navigation Rollout, Migration & Reversibility Plan — Pass 39

Дата: 2026-12-28  
Ветка: `main`  
Статус: сводный план перехода; read-only; runtime-код не изменялся.

## 1. Назначение

Свести результаты Pass 1–38 в единый безопасный план перехода от текущей навигации SuperAgents OS к шести рабочим пространствам. Этот документ определяет последовательность, контрольные точки, совместимость, миграцию состояния и откат. Он не является разрешением на изменение runtime-кода.

Главное правило: **перестраивается навигационная проекция, а не сами функции и доменные системы**. Нельзя удалять, переименовывать или дублировать feature IDs, переносить доменные записи в UI-хранилище или менять lifecycle существующих объектов ради нового меню.

## 2. Зафиксированная целевая структура

Шесть верхнеуровневых пространств — единственные постоянные destinations:

| Workspace | Home feature | Features |
|---|---|---:|
| Workspace | dashboard | 32 |
| Cognitive Lab | synthesis | 131 |
| Agents | agents | 24 |
| Knowledge | knowledge | 18 |
| Engineering | project-os | 32 |
| Administration | keys | 44 |
| **Всего** | | **281** |

Итого: 28 навигационных вкладок; 58 техник остаются внутри одной searchable/filterable Technique Library, а не превращаются в отдельные пункты бокового меню.

### Вкладки

- Workspace: Overview; Assistant; Work; Tasks & Processes; Communication; Live & Voice.
- Cognitive Lab: Debate Studio; Reasoning & Epistemics; Research & Discovery; Strategy & Forecasting; Technique Library; Builder.
- Agents: Directory & Identity; Agent Runtime; Teams & Fleet; Ecosystem.
- Knowledge: Knowledge Library; Knowledge Graphs; Memory.
- Engineering: Architecture & Project; Observability; Reliability & SRE; Platform & Extensions.
- Administration: Providers & Models; Usage & Costs; Integrations & Plugins; Security & Governance; Settings & Data.

### Структурная сверка

Pass 33 подтверждает для inventory/layout:
- 281 feature ID в inventory;
- 281 назначение;
- 0 missing, 0 extra, 0 duplicates, 0 workspace mismatches;
- 6 workspaces и 28 tabs.

Это доказывает полноту распределения в манифесте, но не фактическую route reachability или реализацию всех функций.

## 3. Инварианты, которые не меняются при миграции

1. Все 281 feature IDs сохраняются без переименования.
2. Все существующие canonical routes, aliases, query parameters, redirects, nested routes, legacy routes и passport routes остаются совместимыми.
3. Старые ссылки должны открываться и приводить к канонической функции в новом shell.
4. Panel IDs и panel mappings остаются совместимыми; дополнительные aliases не создают вторые sidebar features.
5. 58 generated techniques остаются отдельными feature identities внутри Technique Library.
6. Component passports сохраняют собственные identity/status dimensions.
7. Plugin contributions остаются динамическими и учитываются отдельно от 281 static features.
8. Feature visibility, route reachability, implementation readiness, runtime availability и permission остаются разными измерениями.
9. Domain stores и domain lifecycle не меняются из-за закрытия/перемещения UI tab.
10. Workbench хранит typed refs и безопасные UI metadata, а не содержимое доменных объектов.
11. Search Center `/search` — глобальная shell utility, не седьмой workspace; регистрация ещё требует отдельного решения.
12. Wiki auto-sync не становится обязательным code PR gate.

## 4. Каноническое владение и cross-workspace links

Рекомендуемая ownership-модель Pass 33:
- Project object — Engineering; `projects` feature остаётся в Workspace как рабочая поверхность/launcher.
- ProjectTask и ProjectRun остаются в source-domain repositories; открываются из Workspace и Engineering по контексту.
- AgemsTask не смешивается с ProjectTask; AgentExecution не смешивается с ProjectRun.
- Agent identity, definition, roles и presence — Agents; вызов агента из Workspace/Cognitive Lab не создаёт вторую identity.
- Debate/research runs — Cognitive Lab; документы, evidence, reports и crystals — Knowledge.
- Knowledge graphs — Knowledge; project/architecture/runtime graphs — Engineering; argument graphs — Cognitive Lab.
- System health/runtime diagnostics — Engineering; provider health/SLA и provider/model config — Administration.
- Policies/approvals — Administration.
- Plugin object ownership — объявленная plugin domain metadata; fallback Administration / Integrations & Plugins только после явного утверждения.
- Provenance остаётся отдельным сервисом с typed source refs.

Cross-workspace link открывает объект у его canonical owner; не создаёт вторую запись и не меняет ownership.

## 5. Архитектурная форма миграции

Не создавать mutable mega-registry. Сформировать read-only Feature Descriptor projection из существующих authoritative sources:
- route registry — статическая навигация;
- panel map — feature/panel → lazy component;
- Component Registry — passport/evidence/status;
- PluginRegistry — manifest и lifecycle;
- PluginHost — runtime contributions;
- route builder/resolver — маршруты и compatibility;
- domain resolvers — typed object references;
- workspace manifest — только proposed ownership и tab placement.

Для каждого feature descriptor необходимы стабильный featureId, workspaceId, tabId, canonical route, panel key/alias, source registry, implementation/status references, availability resolver и compatibility metadata. Отсутствующее поле должно давать диагностируемое unknown/unassigned состояние, а не выдуманное значение.

## 6. Rollout: этапы и gates

### Phase 0 — Baseline freeze
- Сохранить версии Pass 20/21/33/34/35/36/37/38 manifests.
- Зафиксировать baseline current routes, panel mappings, redirects, nested/legacy routes, plugins, passports.
- Сгенерировать контрольный inventory checksum и machine-readable report.
- Не изменять текущий shell.

**Gate 0:** baseline воспроизводим; 281 IDs и route compatibility inventory подтверждены.

### Phase 1 — Read-only descriptor projection
- Построить projection из текущих источников.
- Сопоставить все 281 IDs с workspace/tab.
- Отдельно показать 290 panel mappings, 8 passports, 8 passport aliases и 3 extra panels согласно manifest semantics.
- Выявить unknown mappings, collisions и plugin contributions.
- Никаких изменений пользовательской навигации.

**Gate 1:** 281/281 exactly once; collisions = 0; все исключения перечислены и объяснены.

### Phase 2 — Route/resolver compatibility layer
- Добавить только проектируемую canonicalization/resolver прослойку после отдельного approval.
- Сохранить старые URLs и aliases.
- Dashboard `/` остаётся special route.
- Redirects используют replace; обычный переход и открытие объекта — push.
- Неизвестный/удалённый feature/object/plugin получает явный unavailable/recovery state, а не blank panel.
- Breadcrumbs и ownership читаются из descriptor metadata, не выводятся только из pathname.

**Gate 2:** все существующие маршруты разрешаются в прежний feature/panel; aliases/redirects проверены отдельно.

### Phase 3 — Six-workspace shell prototype
- Создать новый shell за feature flag.
- Показать шесть workspace destinations и 28 tabs.
- Существующий sidebar и текущая навигация остаются fallback.
- Использовать текущие panel components; не дублировать их реализацию.
- Desktop: постоянный workspace navigation + локальная tab rail.
- Mobile: компактный workspace switcher и доступный список tabs; не использовать прежний фиксированный BottomNav из пяти destinations как замену шести пространств.
- Search, breadcrumbs, alerts/approvals и assistant dock остаются shell-level utilities.

**Gate 3:** каждый workspace home открывается; tab switch не теряет текущую domain session; mobile/desktop работают; old shell доступен.

### Phase 4 — Deep links, history and search
- Зарегистрировать `/search` только после утверждения Search Center как global utility route.
- Search state по Pass 31: query/mode/filters/selected result; raw query не попадает в URL по умолчанию.
- Back/Forward восстанавливает предыдущее состояние; preview может быть адресуемым.
- Старые route URLs открывают feature в новом shell.
- Search/open/action повторно проверяют permissions.

**Gate 4:** direct URL, reload, Back/Forward, aliases и preview state проверены; никакой permission bypass.

### Phase 5 — Workbench persistence (отдельный capability slice)
- WorkbenchTab и WorkSession хранятся отдельно от SessionManager и domain stores.
- Dexie schema migration additive; текущая schema baseline из Pass 37 — version 46, проверить актуальную версию перед implementation.
- Persist safe refs/metadata, не содержимое чатов, дебатов, документов или credentials.
- Revision/CAS для WorkSession; BroadcastChannel/storage event только сигнал invalidation.
- Restore lazy; re-resolve plugin/object/permissions.
- Не выполнять автоматически tool actions, approvals, mutations или provider calls при restore.

**Gate 5:** старые базы мигрируют без потерь; recovery/corrupt-state/unknown-future-schema tests проходят; domain records неизменны.

### Phase 6 — Observability and QA
- L0 static contract; L1 unit; L2 integration; L3 browser E2E; L4 multi-window E2E; L5 redacted operational telemetry.
- На PR — быстрые contract checks и targeted route smoke tests.
- Полный generated route spine и multi-window suite — отдельный job/nightly по согласованному CI бюджету.
- Проверять реальную panel identity/landmark, не только non-empty body.
- Показывать знаменатели отдельно: 281 features, 290 panel mappings, 8 passports, dynamic plugins, route types, object resolvers.
- Никаких secret/query/content payloads в telemetry.
- Wiki generated sync не является code CI gate.

**Gate 6:** критические проверки зелёные; нет необъяснённых пропавших функций; evidence актуально и связано с commit.

### Phase 7 — Controlled activation
- Сначала opt-in/internal flag, затем ограниченный default cohort только после явного решения.
- Собирать локальные redacted aggregate diagnostics.
- Сравнивать старую и новую навигацию: reachability, errors, load time, route completion, restore success.
- Сохранять возможность мгновенно вернуть старый shell.
- Не удалять старые registry/route definitions до отдельного завершения compatibility window.

**Gate 7:** стабильность подтверждена заданным observation window; rollback drill успешно выполнен.

### Phase 8 — Legacy retirement (отдельное решение)
- Удалять только дублирующие presentation paths, не canonical feature IDs и не domain services.
- Сначала доказать, что старые routes/aliases имеют стабильные replacements и usage/compatibility policy.
- Старые deep links продолжают redirect.
- Любое удаление capability требует отдельного approval и inventory diff.

**Gate 8:** ноль потерянных features/routes; документация и тесты обновлены; решение о снятии legacy approved.

## 7. Модель отката

### Уровень A — UI rollback
- Выключить feature flag и вернуть прежний shell.
- Не менять domain stores, route IDs, panel IDs и domain sessions.
- Workbench metadata может остаться, но старый shell должен игнорировать её безопасно.

### Уровень B — Descriptor/route rollback
- Вернуть предыдущую версию workspace manifest/descriptor projection.
- Не откатывать schema, если она additive и совместима.
- Старые canonical routes продолжают работать.

### Уровень C — Workbench schema rollback
- Не выполнять destructive Dexie downgrade.
- При несовместимой новой версии отключить Workbench restore и открыть приложение по URL в safe mode.
- Сохранить неизвестные поля/записи; read-only recovery для future schema.
- Исправление выполняется forward migration после резервной копии/проверки.

### Уровень D — Data recovery
- Workbench не является владельцем domain data, поэтому rollback shell не должен откатывать чаты, проекты, задачи, crystals или документы.
- Восстановление domain records выполняется только их собственными механизмами и не включается в nav rollout.

## 8. Критерии немедленной остановки rollout

- Любой из 281 feature IDs отсутствует, продублирован или получил неверного owner.
- Старый canonical route открывает не ту функцию или перестал разрешаться.
- Permission/approval check обходится через Search, Workbench или deep link.
- Секреты или raw content попадают в diagnostics/URLs/Workbench metadata.
- Migration удаляет/перезаписывает неизвестные или доменные данные.
- Новый shell вызывает повторное выполнение action/tool при restore.
- Multi-window stale writer перезаписывает более новую WorkSession revision.
- Панель тихо исчезает из меню из-за collision/deduplication без diagnostics.
- Критические route/panel errors превышают baseline или нет работающего rollback.

## 9. Definition of Done

- 281/281 canonical feature IDs assigned exactly once.
- Шесть workspace и 28 tabs совпадают с утверждённым manifest.
- 58 techniques доступны через Technique Library.
- Все existing canonical routes, aliases, redirects, nested routes, legacy routes и passport routes совместимы.
- 290 panel mappings reconciled отдельно от feature count.
- 8 passports остаются самостоятельным readiness/evidence layer.
- Dynamic plugin features namespaced; owner/fallback и unavailable state определены.
- Project/task/run/agent/research/knowledge/provenance ownership не дублируется.
- Search Center и Workbench реализуются только по отдельным approved contracts.
- Dexie migrations additive; recovery не изменяет domain data.
- Back/Forward, reload, direct deep links и mobile/desktop проверены.
- Diagnostics redacted, permission-safe, с numerator/denominator/evidence.
- Old shell rollback проверен.
- Все code changes проходят targeted CI; Wiki sync не блокирует code PR.

## 10. Решения, которые остаются за владельцем проекта

Эти пункты нельзя считать утверждёнными только потому, что они рекомендованы аудитом:

1. Подтвердить Project canonical owner = Engineering, при этом `projects` остаётся Workspace feature surface.
2. Подтвердить, что ProjectTask/ProjectRun остаются в source-domain repositories и открываются из Workspace.
3. Подтвердить fallback для plugin без ownership metadata = Administration / Integrations & Plugins.
4. Подтвердить `/search` как global shell utility route.
5. Утвердить WorkSession autosave/checkpoint semantics и локальную v1 без cross-device sync.
6. Выбрать workspace switching behavior: last-active tab этого workspace (рекомендуется) либо home route.
7. Выбрать desktop shell arrangement и точное поведение mobile switcher.
8. Определить alerts/approvals layout и assistant dock default.
9. Утвердить PR/nightly E2E split и evidence freshness thresholds.
10. Разрешить Phase 1 implementation только после принятия read-only descriptor contract.

## 11. Следующий этап

**Pass 40 — Implementation Readiness & Approval Matrix.** Он должен превратить этот rollout plan в конкретные независимые work packages, определить какие решения уже приняты, какие требуют approval, какие prerequisites блокируют код, и какие файлы/тесты затрагиваются в каждом пакете. До явного согласования реализация остаётся запрещённой.
