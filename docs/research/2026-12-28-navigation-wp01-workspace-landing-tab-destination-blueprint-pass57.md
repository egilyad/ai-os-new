# Pass57 — Workspace Landing & Tab Destination Blueprint

**Date:** 2026-12-28  
**Repository:** `egilyad/ai-os-new` · **Branch:** `main`  
**Status:** proposed destination policy; not approved or implemented

## 1. Purpose

Pass56 fixed the six-workspace/28-tab/281-feature structure. Pass57 defines how workspace and tab selections could resolve to existing destinations without inventing routes or silently changing domain state.

## 2. Core navigation rule

**The URL is authoritative.** Selecting a workspace or tab may navigate only to an explicit existing route. Direct links, browser Back/Forward, query/hash, aliases, redirects, nested routes, legacy routes, passports, and plugin routes retain their existing compatibility behavior.

## 3. Proposed workspace entry destinations

| Workspace | Existing route reference | Entry feature | Status |
|---|---|---|---|
| Workspace | `/` | `dashboard` | Proposed, not approved |
| Cognitive Lab | `/synthesis` | `synthesis` | Proposed, not approved |
| Agents | `/agents` | `agents` | Proposed, not approved |
| Knowledge | `/knowledge` | `knowledge` | Proposed, not approved |
| Engineering | `/project-os` | `project-os` | Proposed, not approved |
| Administration | `/keys` | `keys` | Proposed, not approved |

These are references to current manifest routes, not newly created overview pages. Workspace switching to these destinations is a proposal, not an implementation decision.

## 4. Proposed tab destinations

Each candidate below points to the first feature in the frozen Pass47 manifest order. This is a deterministic candidate-generation rule only; it is not evidence that the feature is the best landing screen. Every row requires review before implementation.

### Workspace

| Tab | Candidate existing route | Feature ID | Features |
|---|---|---|---:|
| Обзор | `/` | `dashboard` | 1 |
| Ассистент | `/assistant` | `assistant` | 1 |
| Работа | `/director` | `director` | 9 |
| Задачи и процессы | `/scheduler` | `scheduler` | 10 |
| Коммуникации | `/forum` | `forum` | 9 |
| Live и голос | `/gemini-live` | `gemini-live` | 2 |

### Cognitive Lab

| Tab | Candidate existing route | Feature ID | Features |
|---|---|---|---:|
| Дебаты и синтез | `/synthesis` | `synthesis` | 17 |
| Рассуждение и эпистемика | `/experimental` | `experimental` | 30 |
| Исследования и открытия | `/knowledge-generator` | `knowledge-generator` | 21 |
| Стратегия и прогнозирование | `/outcome-forecaster` | `outcome-forecaster` | 4 |
| Библиотека техник | `/cross-examination` | `cross-examination` | 58 |
| Конструктор | `/builder` | `builder` | 1 |

### Agents

| Tab | Candidate existing route | Feature ID | Features |
|---|---|---|---:|
| Каталог и идентичность | `/agents` | `agents` | 6 |
| Работа агентов | `/autonomy` | `autonomy` | 6 |
| Команды и флот | `/roles-consortia` | `roles-consortia` | 9 |
| Экосистема | `/agent-marketplace` | `agent-marketplace` | 3 |

### Knowledge

| Tab | Candidate existing route | Feature ID | Features |
|---|---|---|---:|
| База знаний | `/knowledge` | `knowledge` | 6 |
| Графы знаний | `/ai-graph-builder` | `ai-graph-builder` | 7 |
| Память | `/memory-center` | `memory-center` | 5 |

### Engineering

| Tab | Candidate existing route | Feature ID | Features |
|---|---|---|---:|
| Архитектура и проект | `/project-os` | `project-os` | 8 |
| Наблюдаемость | `/graph-workbench` | `graph-workbench` | 17 |
| Надёжность и SRE | `/lenses` | `lenses` | 3 |
| Платформа и расширения | `/cache` | `cache` | 4 |

### Administration

| Tab | Candidate existing route | Feature ID | Features |
|---|---|---|---:|
| Провайдеры и модели | `/keys` | `keys` | 15 |
| Использование и расходы | `/analytics` | `analytics` | 8 |
| Интеграции и плагины | `/template-sharing` | `template-sharing` | 7 |
| Безопасность и управление | `/guardians` | `guardians` | 8 |
| Настройки и данные | `/settings` | `settings` | 6 |

## 5. Interaction behavior proposal

1. **Workspace switch:** navigate to the workspace's explicit existing primary route reference. No implicit last-visited route restoration in this pass.
2. **Tab select:** navigate to the tab's explicitly declared candidate route only after that mapping is approved. If the tab is ultimately a grouping-only control, it expands/collapses without changing the URL.
3. **Feature select:** navigate to its exact canonical path from the manifest; never generate a path from an ID.
4. **Deep link:** resolve the active workspace, tab, and feature directly from the current URL, even if the menu has never been opened.
5. **Back/Forward:** recompute active navigation state from router location.
6. **Query/hash:** preserve them under existing route compatibility rules.
7. **Responsive changes:** desktop/tablet/mobile alter presentation, not route or selection.
8. **Unsaved work:** generic navigation does not own domain save/discard behavior; feature/domain guards remain authoritative.

## 6. State and persistence boundaries

- No `lastWorkspace`, `lastTab`, or `lastRoute` persistence is introduced.
- Navigation UI state remains distinct from chat/debate/project/task/agent-execution sessions.
- Workbench session persistence is outside this pass.
- Feature readiness, menu visibility, feature flags, and runtime availability remain separate.

## 7. Special cases

- **58 techniques:** remain grouped under Cognitive Lab → Библиотека техник.
- **Component Registry:** remains catalogue/passport context within Engineering; detail routes do not increase the canonical feature count.
- **Plugins:** dynamic routes remain outside the 281 static features; preserve plugin-specific route identity.
- **Search Center:** `/search` remains unapproved and is not introduced.
- **Redirects, aliases, nested/legacy routes:** retain existing compatibility semantics.

## 8. Acceptance criteria

- [ ] Workspace selection uses only an existing explicitly registered route.
- [ ] Tab selection uses an explicit destination mapping, never a derived slug.
- [ ] Direct deep links reconstruct the same active navigation context.
- [ ] Back/Forward updates selected workspace, tab, and feature from route resolution.
- [ ] Query and hash are preserved according to existing route compatibility.
- [ ] No viewport change resets route or active context.
- [ ] No implicit persistence of last workspace/tab/route is added.
- [ ] No unsaved domain state is silently discarded by navigation shell.
- [ ] All 281 canonical features remain reachable in the navigation manifest.

## 9. Open decisions

- Approve or change the six workspace entry destinations.
- Approve or change the 28 tab destination candidates.
- Decide whether selecting a workspace should always open its primary route or restore a last valid route in a later, separately designed preference layer.
- Decide whether tabs are navigation destinations or grouping-only expanders where multiple tools exist.
- Define unsaved-work guards per feature/domain, not in the generic navigation shell.
- Approve implementation separately.

## 10. Reconciliation and verification

- Workspaces: 6
- Tabs: 28
- Canonical features: 281
- Missing IDs: 0
- Duplicate IDs: 0

**Source code unchanged.** Tests, build, CI, and browser E2E were not run. This is a documentation-only proposal; no route, persistence, or runtime behavior is approved by this pass.
