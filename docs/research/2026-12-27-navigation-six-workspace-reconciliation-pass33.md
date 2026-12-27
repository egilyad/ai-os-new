# Navigation reorganization — Pass 33: Six-workspace reconciliation and object-domain boundaries

Date: 2026-12-27
Branch inspected: `main`
Scope: read-only reconciliation of the 281-feature inventory, six-workspace layout, route manifest and Pass 32 object model. No runtime changes.

## Executive result

The six-workspace layout passes exact ID reconciliation:
- 281 route-inventory records.
- 281 assigned feature IDs.
- 0 missing IDs.
- 0 extra IDs.
- 0 duplicate assignments.
- 0 workspace-owner differences between Pass 15 inventory and Pass 21 layout.
- Exact counts: Workspace 32, Cognitive Lab 131, Agents 24, Knowledge 18, Engineering 32, Administration 44.
- 28 navigation tabs across six workspaces.

This proves structural completeness, not semantic correctness. A feature/navigation entry is not the same thing as a domain object. Pass 33 formalizes that distinction and records remaining ownership decisions.

## 1. Exact reconciliation

Compared:
- `docs/research/2026-12-27-navigation-route-inventory-pass15.json`
- `docs/research/2026-12-27-navigation-six-workspace-layout-pass21.json`
- `docs/research/2026-12-27-navigation-migration-manifest-pass20.json`
- Pass 32 canonical object model.

Result:

| Check | Result |
|---|---:|
| Inventory IDs | 281 |
| Layout assignments | 281 |
| Missing | 0 |
| Extra | 0 |
| Duplicate assignments | 0 |
| Workspace mismatches | 0 |
| Workspaces | 6 |
| Navigation tabs | 28 |

The 58 generated technique IDs remain grouped in Cognitive Lab / Technique Library; they are not promoted to 58 sidebar destinations.

## 2. Critical architectural distinction: four identity layers

The current planning documents need to keep four separate concepts explicit:

1. **Feature ID** — stable capability/navigation entry, e.g. `projects`, `project-os`, `debate`.
2. **Route identity** — canonical URL/path and compatibility aliases.
3. **Domain object identity** — typed `ObjectRefV1` for an actual project, task, run, agent, session, document, crystal, etc.
4. **Workbench tab identity** — a UI instance that opens either a feature or a domain object.

Consequences:
- A feature ID does not prove that its workspace owns every data object displayed by that panel.
- A route alias does not create a new feature or domain object.
- An object may be opened from several workspaces, but has one canonical domain owner.
- A Workbench tab is not a domain session and must not reuse chat/debate/project lifecycle IDs as its own identity.
- Not every one of the 281 features requires an ObjectResolver. Pure tools, dashboards, builders and settings panels are feature tabs; object resolvers are used for actual domain objects.

## 3. Workspace reconciliation

The Pass 21 ownership map is structurally accepted as the navigation baseline:

| Workspace | Home | Tabs | Feature IDs |
|---|---|---:|---:|
| Workspace | `dashboard` | 6 | 32 |
| Cognitive Lab | `synthesis` | 6 | 131 |
| Agents | `agents` | 4 | 24 |
| Knowledge | `knowledge` | 3 | 18 |
| Engineering | `project-os` | 4 | 32 |
| Administration | `keys` | 5 | 44 |

The navigation model must not be rebalanced merely to make domain ownership counts look uniform. The current counts describe feature destinations, not the number of domain entities.

## 4. Semantic boundaries and decisions

### 4.1 Projects: Workspace feature vs Engineering domain

Observed:
- `projects` is a Workspace feature under Work.
- `project-os` is an Engineering feature under Architecture & Project.
- Project domain records include Project, ProjectTask, ProjectRun, ProjectFile, ProjectArtifact and assignments.
- Pass 32 proposed Engineering as canonical owner for the Project container/build artifacts, while active work/task/run flows are visible from Workspace.

Decision proposed:
- Keep the `projects` feature in Workspace as the user-facing work launcher and active-work surface.
- Keep `project-os` in Engineering as architecture/system/project inspection.
- Canonical Project object owner: Engineering.
- ProjectTask and ProjectRun retain their own domain-qualified identities and native repositories. Their primary navigation surface can be Workspace when they represent active execution; engineering telemetry/inspection remains a cross-link.
- Do not duplicate project records or split the Project entity between two stores.
- Workspace may show recent/active projects through safe object references and resolver-backed cards.

Status: proposed boundary; requires explicit approval before implementation.

### 4.2 Tasks and runs

Observed feature IDs include `tasks`, `agent-tasks`, `runs`, `run-queue`, `issues`, and `scheduler`. These are feature surfaces, not a single task table.

Rules:
- `ProjectTask` and `AgemsTask` remain distinct domains even when their string IDs match.
- `ProjectRun` and `AgentExecution` remain distinct execution records.
- Queue/scheduler/workflow records are not automatically aliases of tasks.
- Workspace is the active execution surface; Agents owns agent identity/execution management; Engineering owns diagnostics and telemetry.
- Cross-links use typed refs; no implicit ID conversion or universal task repository.

### 4.3 Agents and presence

Rules:
- Agent definition, catalog entry, A2A agent card, runtime execution and presence are separate kinds.
- Agents owns canonical agent identity and fleet/runtime views.
- Workspace and Cognitive Lab can select/invoke agents without acquiring ownership.
- Engineering receives traces, logs and runtime diagnostics as related objects.
- Presence is transient state, not a replacement for agent lifecycle or execution status.

### 4.4 Cognitive Lab and Knowledge

Rules:
- `builder` is a cognitive-process builder in Cognitive Lab.
- `ai-graph-builder` is a knowledge graph-building surface in Knowledge; same word family does not imply duplicate feature identity.
- Research execution and hypothesis/debate workflows belong to Cognitive Lab.
- Durable reports, documents, evidence packages and crystals belong to Knowledge once stored as knowledge objects.
- A research result can remain linked to its originating run/debate through provenance; it is not copied into a second authoritative store.

### 4.5 Graph surfaces

Keep distinct:
- Knowledge graphs and graph documents: Knowledge.
- Project graph and architecture/dependency graph inspection: Engineering when project/system-scoped.
- Argument graphs: Cognitive Lab.
- Runtime/trace graphs: Engineering.
- Graph UI names do not determine object domain; resolver uses the actual typed ref.

### 4.6 Health and diagnostics

Observed:
- Engineering contains `health`, `system-health`, `docs-health`, diagnostics and runtime observability.
- Administration has the extra panel `health-sla`, described as provider metrics with readiness caveat.

Rules:
- System/runtime health and engineering diagnostics belong to Engineering.
- Provider availability, key/provider health, SLA and provider configuration belong to Administration.
- `health-sla` remains an extra panel disposition, not a new canonical feature ID in the 281 inventory.
- Do not merge provider health with system health into a single status source.

## 5. Routes, aliases, passports and panel map

The Pass 20 manifest reports:
- 281 canonical feature entries: 222 static, 58 generated techniques, 1 Component Registry entry.
- 232 explicit panel map keys and 58 generated technique mappings = 290 unique panel mappings.
- 10 panel-map keys outside the canonical 281 feature inventory.
- 8 component passport panel aliases.
- 3 extra panels: `model-distillation`, `deploy`, `health-sla`.
- 7 redirects, 17 nested compatibility routes, 2 legacy direct routes.
- Dashboard uses the special `/` renderer and has no ordinary `PANEL_COMPONENTS.dashboard` entry.
- Plugin routes are runtime-dependent.

Rules:
- Passport aliases point to the passport/panel implementation; they must not create duplicate sidebar entries.
- The eight passport detail routes remain distinct from the six-workspace top-level navigation.
- Extra panels retain explicit disposition and truthful readiness state.
- Dashboard remains the special home route.
- Redirects and nested routes preserve old links but do not add feature IDs.
- Panel-map keys are not a count of user-facing features.

### Plugin route caveat

The manifest says plugin navigation and plugin panel routes are discovered dynamically. The fallback owner `administration/plugins` is marked proposed/not yet enforced.

Required contract:
- Every plugin entry has stable plugin identity and panel identity, independent of its display label.
- Plugin navigation is assigned a workspace/tab by explicit plugin metadata.
- If metadata is absent, fallback to Administration / Integrations & Plugins is visible as a safe default and marked as fallback, not silently treated as the plugin's true domain owner.
- If PluginHost is unavailable during boot, do not silently discard known plugin routes; show an honest unavailable/loading state or preserve recoverable route identity.
- Uninstalling a plugin leaves a Workbench tab in an unavailable state, not remapped to another panel.
- Dynamic plugin routes are outside the fixed 281 count and require separate coverage metrics.

## 6. Search Center and Workbench placement

- Search Center is a global utility route, not a seventh workspace.
- Pass 31 found `/search` is not currently registered; it remains a future route proposal.
- Search results may contain feature results and domain-object results; those must use different identity types.
- Feature result opens canonical feature route/tab.
- Object result resolves ObjectRefV1 and opens the owning object's canonical route.
- Workbench tab collection is independent from domain chat/debate sessions.
- Workspace switcher remains exactly six destinations.
- Global Search and Workbench controls are shell utilities, not additional workspaces.

## 7. Resolver coverage classification

Not all 281 feature IDs need an ObjectResolver. Use two categories:

### Feature-only destinations
Examples: dashboard, assistant, builders, settings, configuration panels, technique library, search center, dashboards and tools. They resolve through the feature/route registry and may open feature tabs.

### Object-backed destinations
Examples: projects, project tasks/runs, agents/executions, chat/debate sessions, documents/wiki pages, crystals, knowledge graphs, plugins, provider records, approvals, provenance nodes. They require a typed ObjectRef and a domain-owned resolver when opening a particular object.

A feature can be a hybrid surface: it opens as a feature tab, then object rows within it open object tabs. Never encode an object ID into a feature ID.

## 8. Canonical ownership matrix (proposed)

| Object domain | Canonical owner | Cross-workspace access |
|---|---|---|
| Project container / build artifacts | Engineering | Workspace |
| Active task and execution queue | Workspace | Agents, Engineering |
| ProjectTask | Domain-owned project task repository; navigation by active workflow | Workspace, Engineering |
| AGEMS Task | AGEMS task domain; navigation by workflow | Workspace, Agents |
| ProjectRun | Project execution domain | Workspace, Engineering |
| Agent definition / identity | Agents | Workspace, Cognitive Lab, Knowledge |
| AgentExecution / presence | Agents | Workspace, Engineering |
| ChatSession | Workspace | Cognitive Lab when linked |
| DebateSession | Cognitive Lab | Workspace, Knowledge |
| Research run / hypothesis | Cognitive Lab | Knowledge, Engineering |
| Knowledge document / Wiki page | Knowledge | All relevant workspaces |
| Crystal / crystal version | Knowledge | Cognitive Lab |
| Knowledge graph | Knowledge | Cognitive Lab, Engineering |
| Project graph / architecture graph | Engineering | Knowledge where exported |
| Runtime event / trace | Engineering | Workspace, Agents, Administration |
| Provider / model configuration | Administration | All relevant workspaces |
| Provider health / SLA | Administration | Engineering |
| Policy / approval | Administration | Workspace, Agents, Engineering |
| Plugin configuration/permissions | Administration | Owning workspace surface |
| Plugin-defined object | Plugin's declared domain, otherwise explicit fallback | Depends on plugin contract |
| Provenance node | Provenance domain/service; ref points to source domain object | Knowledge, Cognitive Lab, Engineering |

This matrix defines navigation ownership and reference semantics; it does not mandate a new universal storage layer.

## 9. Issues found / risk register

| ID | Finding | Severity | Disposition |
|---|---|---|---|
| N33-01 | Structural coverage is exact, but does not prove semantic ownership | High | Keep four identity layers explicit |
| N33-02 | `projects` in Workspace vs Project container proposed in Engineering | High | Split feature surface from object owner |
| N33-03 | Task/run feature names span multiple domain models | High | Typed refs and native repositories |
| N33-04 | Plugin fallback owner is proposed but not enforced | Medium | Explicit metadata/fallback state |
| N33-05 | Extra panel keys are outside the canonical 281 | Medium | Preserve separate extra-panel registry |
| N33-06 | `health-sla` vs system health has separate domains | Medium | Administration vs Engineering split |
| N33-07 | Search Center `/search` is not registered | Medium | Future shell utility route |
| N33-08 | Passport aliases can be mistaken for duplicate features | Medium | Alias registry, no duplicate nav entry |
| N33-09 | Project graph, knowledge graph, argument graph and runtime graph share UI vocabulary | Medium | Resolve by typed object domain |

## 10. Acceptance criteria for future implementation

1. Six top-level workspaces remain exactly six.
2. The 281 canonical feature IDs remain present exactly once.
3. All 58 techniques remain in the Technique Library.
4. Feature IDs, route IDs, object refs and Workbench tab IDs are distinct types.
5. Project and ProjectTask/AGEMS task identity collisions are impossible.
6. Project container has one canonical owner; Workspace links do not duplicate storage.
7. Agent identity, execution and presence remain separate.
8. Research output handoff creates/link a Knowledge object without deleting its origin.
9. Graph types route to their owning domain.
10. Provider health and system health remain distinct.
11. Passport aliases and extra panel keys do not inflate canonical feature counts.
12. Plugin routes have explicit owner metadata or an honest fallback state.
13. Search Center is a global utility, not a seventh workspace.
14. Search object open rechecks resolver, permissions, revision and availability.
15. Workbench restores unavailable objects without deleting the tab or underlying data.
16. Old redirects and nested routes remain compatible.
17. No feature or object is silently dropped because a plugin or resolver is unavailable.
18. UI state never becomes a second source of truth for domain records.

## 11. Decisions requiring explicit approval

1. Confirm Project container canonical owner = Engineering while `projects` remains a Workspace feature surface.
2. Confirm ProjectTask and ProjectRun navigation can be opened from Workspace while their source repositories remain domain-owned.
3. Confirm plugin fallback to Administration / Integrations & Plugins when plugin owner metadata is absent.
4. Confirm Search Center as a global shell utility route `/search`, not a workspace.

No decision above is silently applied to runtime code in this pass.

## Next recommended pass

Pass 34 — feature registry and plugin ownership contract: reconcile static feature IDs, panel keys, passport aliases, dynamic plugin IDs and canonical route metadata into one read-only registry specification with explicit compatibility and fallback rules.
