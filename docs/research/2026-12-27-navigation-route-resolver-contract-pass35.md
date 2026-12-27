# Navigation reorganization — Pass 35: Route & Navigation Resolver Contract

Date: 2026-12-27
Branch inspected: `main`
Scope: read-only audit and proposed resolver contract. No runtime changes.

## Executive result

The current application has a working React Router route table, but no single canonical resolver that maps a URL to a stable feature identity, owner workspace/tab, renderer, and optional domain object. Routing is assembled from several sources:
- root dashboard special route;
- static `NAV_SECTIONS` and `PANEL_COMPONENTS`;
- component passport detail routes;
- plugin routes from PluginHost;
- explicit redirects;
- nested debate/diagnostics/services routes;
- legacy direct routes;
- catch-all NotFound.

This is functional but creates multiple places where route meaning is defined. The target should be a deterministic, read-only `RouteResolution` contract, with current route declarations remaining authoritative until parity tests are complete.

## 1. Verified current route behavior

### 1.1 Primary route generation

`src/routes.tsx`:
- `/` is a special DashboardWrapper route.
- Static routes are generated from `NAV_SECTIONS`.
- The `dashboard` item is excluded from generated routes.
- If a feature has neither a `PANEL_COMPONENTS[item.id]` entry nor `componentId`, route generation skips it.
- If a panel exists, it is rendered through PanelLoader/ErrorBoundary.
- If only `componentId` exists, route renders ComponentInfoPage.
- Component passport detail routes are separately generated as `/components/<passportId>`.
- Plugin routes are generated from `getPluginPanelRoutes()`.
- Explicit redirects, nested routes and legacy direct routes follow.

### 1.2 Important route families

Special:
- `/` → DashboardWrapper.

Redirects:
- `/dashboard` → `/`
- `/events` → `/timeline`
- `/message-search` → `/chat`
- `/chat-export` → `/chat`
- `/debate-runtime` → `/debate?mode=runtime`
- `/topic-suggester` → `/topics`
- `/debates/live` → `/debates/arena`

Nested direct routes:
- Debate: `/debates/arena`, `/debates/replay`, `/debates/tournament`, `/debates/history`, `/debates/analysis`, `/debates/graph`, `/debates/topics`.
- Diagnostics: `/diagnostics/logs`, `/diagnostics/health`, `/diagnostics/system`, `/diagnostics/traces`, `/diagnostics/memory`, `/diagnostics/aquarium`.
- Services: `/services/keys`, `/services/groups`, `/services/connectors`, `/services/mcp`.

Legacy direct routes:
- `/chat-admin`
- `/timeline`

Component passports:
- `/components/<componentId>`, generated for passports whose `statuses.menu !== 'hidden'`.

Plugin:
- `/plugin/<panelId>`, generated only for panels currently present in PluginHost.

Search:
- Pass 31 proposed `/search` as a global shell utility, but it is not registered in the inspected `routes.tsx`.

### 1.3 Stale route comment

A comment in `routes.tsx` describes `/events` as replaced by `/logs`; actual redirect sends `/events` to `/timeline`. Actual route behavior is authoritative. Record the comment mismatch for a later docs/code correction; do not change it during navigation planning.

## 2. Current resolver gaps

1. Route definitions are distributed between NAV_SECTIONS and manually authored Route elements.
2. Static route generation silently skips a feature if neither panel mapping nor component passport renderer exists.
3. `Panel(key)` fallback displays a plain "Panel not found" message, without canonical feature identity, owner, or recovery action.
4. Plugin routes are derived from currently registered panels only. Inactive/uninstalled/error plugin contributions do not have a durable route descriptor in this path.
5. Plugin paths use local panel ID, not plugin + contribution identity.
6. `normalizeAppRoute` trims whitespace and normalizes leading slash only; it does not resolve aliases, canonicalize segments, query parameters, or hash.
7. AppLayout navigation handlers independently add a slash; `NAVIGATE` event handling and Sidebar navigation each perform local normalization.
8. Breadcrumbs parse pathname segments heuristically against NAV_SECTIONS; they do not use route metadata, redirects, plugin descriptors or the six-workspace/tab ownership manifest.
9. NotFound suggestions use NAV_SECTIONS only, so plugin contributions are omitted; selected suggestions navigate to `/<item.id>` rather than the item's declared path.
10. Route query parameters are meaningful for some legacy routes (e.g. `/debate?mode=runtime`) but query schema is not described in a shared route contract.
11. No generic object route resolver or typed ObjectRef is integrated with Workbench yet.
12. Route table identity and Workbench tab identity remain separate and must stay separate.

## 3. Proposed RouteDefinitionV1

Conceptual read model:

```ts
type RouteKind =
  | 'feature'
  | 'workspace-home'
  | 'component-passport'
  | 'plugin-contribution'
  | 'object'
  | 'utility'
  | 'legacy';

type RendererKind =
  | 'panel'
  | 'dashboard'
  | 'component-passport'
  | 'plugin-frame'
  | 'object-resolver'
  | 'redirect'
  | 'not-found';

interface RouteDefinitionV1 {
  schema: 1;
  routeId: string;               // stable route identity
  canonicalPath: string;
  kind: RouteKind;
  renderer: RendererKind;
  featureId?: string;            // canonical feature owner, if applicable
  workspaceId?: string;
  tabId?: string;
  panelId?: string;
  componentPassportId?: string;
  pluginRef?: { pluginId: string; contributionId: string };
  aliases?: string[];
  querySchema?: Record<string, 'string' | 'enum' | 'boolean' | 'number'>;
  paramsSchema?: string[];
  accessPolicyRef?: string;      // pointer, never a permission grant
  availability: string;
  legacy?: boolean;
}
```

The route table must not store domain payloads, credentials, snippets or arbitrary serialized state.

## 4. Proposed RouteResolution result

A resolver should return a structured result, not a component or JSX element directly:

```ts
type RouteResolutionStatus =
  | 'resolved'
  | 'redirect'
  | 'not-found'
  | 'ambiguous'
  | 'unavailable'
  | 'permission-denied'
  | 'invalid-url';

interface RouteResolutionV1 {
  status: RouteResolutionStatus;
  canonicalPath?: string;
  routeId?: string;
  featureId?: string;
  workspaceId?: string;
  tabId?: string;
  renderer?: string;
  params?: Record<string, string>;
  safeQuery?: Record<string, string>;
  objectRef?: ObjectRefV1;
  redirectTo?: string;
  reasonCode?: string;
  availability?: string;
}
```

Resolution stages:
1. Parse URL with strict same-origin/in-app policy.
2. Normalize path syntax without changing case or decoding reserved separators incorrectly.
3. Match exact canonical route.
4. If not found, resolve a declared alias/redirect.
5. Validate and parse path params and query schema.
6. Resolve plugin availability and contribution identity, if applicable.
7. Resolve domain ObjectRef through the domain resolver, if applicable.
8. Re-check access policy before exposing metadata/content or opening the target.
9. Return canonical structured resolution.
10. Renderer consumes resolution; resolver does not execute actions.

## 5. Canonicalization rules

- Internal route is a path plus separately parsed query and hash.
- Query/hash never change feature identity.
- Preserve query parameters only when declared in route query schema.
- Unknown query keys should be ignored or preserved only by explicit route policy; never become object identity implicitly.
- Path segments are decoded individually; encoded slash/backslash and traversal-like segments are rejected.
- Normalize duplicate leading slashes and surrounding whitespace at entry boundaries, but do not silently lowercase IDs or alter case-sensitive object IDs.
- Trailing slash policy is consistent (canonical path has no trailing slash except root).
- Do not accept external/protocol-relative URLs as internal route targets.
- URL construction uses path-segment encoding, not string concatenation of untrusted IDs.
- Alias resolution is deterministic and bounded; redirect loops are validation errors.
- Canonicalization must be idempotent: canonicalize(canonicalize(url)) = canonicalize(url).

## 6. Alias and redirect semantics

Keep three separate concepts:
1. **Alias**: alternate address for the same feature; resolver can canonicalize it.
2. **Redirect**: explicit navigation transition, possibly preserving a safe query subset.
3. **Legacy route**: still-renderable historical path that remains addressable but is not a current navigation destination.

Rules:
- Aliases do not create additional features or Workbench tabs.
- Redirects are explicit and loop-checked.
- Legacy routes remain functional until a separately approved deprecation.
- Preserve the known seven redirects and 17 nested compatibility routes from Pass 20/33.
- Query preservation is allowlisted per route. For `/debate-runtime`, preserve `mode=runtime` as the declared transition.
- Redirects must not drop domain object IDs or safe filters when those are explicitly declared.
- Unknown or conflicting alias resolves to `ambiguous`, never "first match wins".

## 7. Object route and Workbench open contract

A route can represent a feature surface or a domain object. These identities must not be conflated.

Object route proposal:
- `/object/<domain>/<encoded-id>` as a possible generic deep-link form, only if approved later.
- Domain-specific canonical routes remain valid and preferred when they already exist.
- `ObjectRefV1` remains typed and domain-qualified; scoped entities (e.g. ProjectTask) include required parent scope.
- Object resolver returns safe title, canonical route, revision, availability, preview capability and owning workspace/tab.
- Workbench open request contains only ObjectRef + intent (open/preview/compare) + safe UI context.
- Resolver never duplicates source object payload into Workbench state.
- Reopen existing canonical tab by identity; do not create duplicate tabs unless explicit compare/duplicate intent.
- Deleted, stale or inaccessible objects produce stable unavailable/permission states, not silent redirect to home.
- Back/Forward restores route and selection state; it must re-resolve and re-authorize.

No generic object route is currently verified in source. This is a future contract, not a claim about existing routes.

## 8. Plugin route contract (from Pass 34)

- Canonical plugin route identity uses plugin ID + contribution ID.
- Proposed path: `/plugin/<encoded-plugin-id>/<encoded-contribution-id>`.
- Legacy `/plugin/<panelId>` resolves only if exactly one installed manifest owns that panel ID.
- If ambiguous, show conflict resolution state; never pick an arbitrary plugin.
- Inactive/error/uninstalled plugin contribution remains a known descriptor when its manifest is available in the catalog/registry; route resolves to honest unavailable state.
- Do not leak `entry` URL or runtime payload in breadcrumbs, search snippets, logs or Workbench metadata.
- Permission checks happen at open and action time; route resolution is not authorization.
- A plugin contribution must not claim a static canonical route or reserved prefix.

## 9. Renderer contract and error states

Every route declares one renderer kind:
- Dashboard: root special renderer.
- Panel: lazy local panel from panel map.
- Component passport: ComponentInfoPage, distinct from working panel.
- Plugin frame: sandboxed iframe, only after plugin and policy checks.
- Object resolver: typed domain adapter.
- Redirect: explicit route transition.
- Utility: global shell surface such as future Search Center.
- Not found: no matching descriptor.

Stable error states:
- `unknown-route`: no route descriptor.
- `missing-panel`: feature known but implementation mapping absent.
- `plugin-inactive`: contribution known, plugin inactive.
- `plugin-error`: activation/load failed.
- `plugin-uninstalled`: previously known contribution no longer installed.
- `object-deleted`: ref no longer resolves.
- `object-stale`: revision changed; reload/compare option.
- `permission-denied`: target exists but is not visible to current context.
- `ambiguous-alias`: multiple targets claim same alias.
- `invalid-url`: malformed or unsafe path/query.

The UI should preserve target identity and provide safe navigation back to owning workspace/tab. It must not display hidden object titles or plugin entry details.

## 10. Breadcrumb and NotFound contract

Breadcrumbs should consume resolved route metadata:
- workspace label;
- navigation tab label;
- feature label;
- object title only if metadata permission permits it.

Rules:
- No heuristic reconstruction from path segments.
- Plugin breadcrumb is plugin display name + contribution title, subject to safe metadata visibility.
- Passport route breadcrumb identifies Component Registry / component name.
- Legacy route breadcrumb points to canonical owner while preserving current URL until user navigates.
- NotFound suggestions use the same FeatureDescriptor projection as sidebar/search and navigate to declared canonicalPath, not `/<id>`.
- Search suggestions must honor feature availability and permissions.

## 11. Search Center and global utility routes

- `/search` remains a proposed global shell utility route, not a seventh workspace.
- Search query/filter state is separate from route identity.
- Raw query text should not be written to URL by default (Pass 31 privacy contract).
- Shareable search URLs serialize only explicitly approved safe filters.
- Search result opening delegates to feature/object resolver, then Workbench.
- Search can return partial source status without converting an unavailable adapter into a 404 route.

## 12. Acceptance tests

1. All current canonical feature routes resolve to the same renderer as before.
2. Root dashboard special route remains `/`.
3. All seven redirects preserve declared query semantics.
4. All 17 nested compatibility routes remain reachable.
5. Both legacy direct routes remain reachable.
6. All visible passport detail routes remain stable.
7. Plugin route includes plugin + contribution identity after migration.
8. Legacy plugin route resolves only when unambiguous.
9. Plugin inactive/error/uninstalled states are distinct and stable.
10. Missing panel mapping preserves feature descriptor and renders diagnostic fallback.
11. Alias collisions return ambiguous diagnostics.
12. Redirect loops are rejected.
13. Canonicalization is idempotent.
14. Encoded slash, backslash and traversal-like segments are rejected.
15. Query schema validates route-specific parameters.
16. Unknown query parameters cannot change object identity.
17. Object route requires domain-qualified ObjectRef and required scope.
18. Back/Forward re-resolves and re-authorizes.
19. Breadcrumbs use resolved metadata, not path heuristics.
20. NotFound uses canonical declared paths and includes dynamic feature descriptors when permitted.
21. No external/protocol-relative URL is accepted as internal navigation.
22. Hidden metadata does not leak through breadcrumbs, suggestions, counts or error states.
23. `/search` is global utility only and does not create a seventh workspace.
24. No route migration deletes source domain data or changes feature IDs.

## 13. Decisions requiring explicit approval

1. Adopt RouteDefinitionV1 + RouteResolutionV1 as the conceptual contract.
2. Adopt canonical plugin route `/plugin/<pluginId>/<contributionId>` with unambiguous legacy alias support.
3. Adopt resolver-driven breadcrumbs and NotFound suggestions.
4. Keep `/search` as a global shell utility route.
5. Decide later whether generic `/object/<domain>/<id>` links are needed; domain-specific routes remain preferred for now.

## Next recommended pass

Pass 36 — Navigation State & History Contract: browser Back/Forward, canonical route transitions, Workbench tab focus/reopen, search state, safe restoration and migration from existing navigation behavior.
