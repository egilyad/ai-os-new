# Navigation reorganization — Pass 31: Search State, URL and Workbench Integration

Date: 2026-12-27
Branch inspected: `main`
Scope: read-only architecture audit and proposal. No runtime/UI changes.

## Executive result

The current application has durable domain sessions and per-route layout preferences, but no general-purpose Workbench tab/session model was found in the inspected `main` source.

Verified foundations:
- React Router owns canonical route navigation; `routes.tsx` builds primary routes from NAV_SECTIONS and adds passport, plugin, alias, legacy and redirect routes.
- `normalizeAppRoute` normalizes paths only; it does not canonicalize query parameters or object identity.
- `uiPreferencesStore` persists layout/theme/sidebar preferences in Zustand local storage, with a versioned migration (v4). It is not an appropriate store for a growing workbench tab collection or search result payloads.
- Dexie already provides a local durable database and typed domain tables (chat sessions, debate sessions, projects, tasks, runs, etc.).
- Chat sessions persist independently and the active chat ID is stored separately; debate/chat domain lifecycle belongs to SessionManager, not UI tab state.
- ChatDock supports up to five temporary docks, but its open/dock state is component-local and is not a general Workbench.
- No generic WorkbenchTab / WorkSession model or generic multi-tab Workbench implementation was found in the inspected source tree.
- Search panels currently keep query and filters in local component state; MessageSearchPanel does not serialize its filter state to the URL.

Conclusion: build Search Center state as a distinct, versioned UI state model. Use the URL for safe, shareable search state and browser history transitions; use a future Dexie-backed Workbench repository for tab/session arrangements. Never overload ChatSession, SessionManager, ProjectTask, or uiPreferencesStore.

## 1. Current route and history model

### Route ownership
File: `src/routes.tsx`

- `/` is the dashboard special route.
- Primary routes are generated from NAV_SECTIONS and PANEL_COMPONENTS.
- Component passports use `/components/:id`.
- Plugin routes are contributed separately.
- Nested aliases include debates, diagnostics and services.
- Legacy and redirect routes are explicit and must remain compatible.
- `/search` is not currently a registered Search Center route in the inspected route declarations.

### Route normalization
File: `src/shared/utils/normalize-app-route.ts`

- Only trims whitespace and normalizes to one leading slash.
- It does not resolve aliases, query schemas, workspace ownership, object refs or tab identity.

### Browser history
React Router navigation is already the application navigation mechanism. Proposed Search Center behavior should use router navigation semantics (push vs replace), not direct writes to `window.history` that bypass the router.

## 2. Existing persistence boundaries

### UI preferences
File: `src/stores/uiPreferencesStore.ts`

- Zustand persist key: `super-agents-ui-prefs`.
- Version 4 migrations.
- Stores theme, global/per-route layout, collapsed sections, pinned sidebar, recent commands and a few chat/debate display preferences.
- Persists only a deliberate partialized subset.
- Appropriate for small preferences; not for large, frequently-mutated collections of workbench tabs, previews or search results.

### Domain sessions
- ChatSession is a durable conversation object with history, timestamps, tags, provider/model/agent context and archive/pin metadata.
- Active chat session ID is separately persisted through BucketStorageAdapter.
- SessionManager handles chat/debate domain session create/load/save/pause/resume/archive/delete/link.
- Debate snapshots and chat sessions have domain lifecycle and data semantics.
- These are not UI tab records.

### Dexie
File: `src/kernel/services/dexie-schema.ts`

- SuperAgentsDB already exposes typed tables for sessions, debate sessions, projects, projectTasks, projectRuns and many other domain records.
- Database schema versions are defined in the separate `src/kernel/services/dexie/schema-versions` module.
- A dedicated Workbench table/repository is a plausible future additive design, but requires a separate schema migration and audit; no table should be added in this pass.

### ChatDock
File: `src/components/ChatDock/ChatDock.tsx`

- Up to five dock entries.
- Dock visibility, minimized state and unread count are local component state.
- This is a temporary multi-chat convenience surface, not a durable tab/work-session manager.
- Keep ChatDock separate from Search Center and Workbench.

## 3. Search state model

Proposed versioned state:

```ts
type SearchMode = 'all' | 'navigation' | 'objects' | 'content' | 'actions';

interface SearchStateV1 {
  version: 1;
  query: string;
  mode: SearchMode;
  filters: {
    workspaces?: string[];
    kinds?: string[];
    sources?: string[];
    status?: Record<string, string[]>;
    freshness?: string[];
    from?: string;
    to?: string;
  };
  sort: 'relevance' | 'recent' | 'title';
  selectedResultRef?: string;
  previewOpen?: boolean;
}
```

This is a conceptual contract, not code committed to the application.

Rules:
- Keep the query as user input; do not rewrite it silently when serializing.
- Canonicalize mode, filter key order, set-like filter values and date representation.
- Drop unknown fields on decode while recording an internal compatibility diagnostic.
- Validate maximum query length, filter count, allowed enums and date bounds.
- Do not serialize result payloads, snippets, permissions, provider data or secret-bearing fields.
- selectedResultRef may be serialized only if the object reference is safe to disclose and authorized; otherwise keep selection ephemeral.
- Preview state is a UI hint, not authorization to load content.

## 4. URL contract

Proposed route: `/search`.

Safe query parameter vocabulary:
- `q`: search text, only when user explicitly permits URL persistence/shareability.
- `mode`: all/navigation/objects/content/actions.
- `ws`: repeated workspace slug.
- `kind`: repeated object kind.
- `source`: repeated adapter/source.
- `status`: repeated encoded type-qualified status filter.
- `freshness`: repeated freshness value.
- `from`, `to`: ISO date values.
- `sort`: relevance/recent/title.
- `ref`: optional selected result reference, only when safe and authorized.

Security/privacy default:
- Raw query text can contain private information and URLs can be retained in browser history, bookmarks, logs, screenshots and sync.
- Therefore default behavior should keep free-text query in in-memory Search Center state and omit it from the URL.
- Provide an explicit “Copy shareable search link” action that serializes only safe fields. Warn/confirm before including raw query text.
- Filters can be URL-persisted when they do not reveal hidden object existence or sensitive metadata.
- Do not place message content, document excerpts, tokens, credentials or arbitrary object payloads in URLs.
- If a result ref is sensitive, use an opaque safe route token or omit it; never encode a secret-bearing identifier.

## 5. Push vs replace history rules

Use React Router navigation and a documented policy:

| User action | History behavior |
|---|---|
| Open Search Center from another workspace | push `/search` |
| Type/debounce query | no history entry by default |
| Explicitly submit a new search | replace current search entry or push only when it represents a deliberate new search checkpoint |
| Change filters repeatedly | replace current search entry |
| Open a result preview | push a preview state/route so Back returns to the exact result list |
| Close preview with Back | browser Back restores search state and scroll |
| Open result as a Workbench tab | push canonical object route or update Workbench selection; preserve Search Center tab/session |
| Switch workspace | push canonical workspace route; preserve search state in the Workbench tab/session, not in a global mutable singleton |
| Clear query/filters | replace current search URL/state; do not create a long chain of keystroke history |
| Copy shareable link | no navigation side effect |

Avoid using `replace` for every action: preview and object navigation need a meaningful Back path. Avoid pushing every keystroke/filter toggle: browser history must remain usable.

## 6. Deep-link and canonical object route contract

Every searchable object adapter must return:
- domain-qualified stable ref;
- canonical route resolver;
- workspace and tab owner;
- safe display title;
- current source revision;
- availability and permission projection;
- optional safe preview route/state.

Rules:
1. Search result identity is not the URL path. A canonical object ref resolves through a domain-owned resolver.
2. Route aliases must resolve to one canonical route for Workbench identity, but old URLs remain valid.
3. Unknown/deleted objects show a recoverable unavailable state; never silently redirect to an unrelated default.
4. Permission changes between search and open are rechecked at open time.
5. Route resolver must not infer object identity from a display title.
6. Object IDs are domain-qualified; chat session ID and debate session ID namespaces must not collide.
7. Plugin-contributed results require a registered route resolver and a safe unavailable fallback when plugin is disabled/uninstalled.

## 7. Workbench integration

Pass 23 proposed a general WorkbenchTab and WorkSession model. Pass 31 makes the boundary explicit.

### WorkbenchTab (proposal)
- stable UI tab ID;
- canonical feature ID / canonical route;
- workspace and navigation tab;
- object type and domain-qualified object ID;
- safe title/icon metadata;
- opened/last-focused timestamps;
- pinned/dirty state;
- availability state;
- optional safe context reference.

### WorkSession (proposal)
- stable ID, title, created/updated timestamps;
- ordered WorkbenchTab IDs;
- active tab ID;
- active workspace;
- version and migration metadata;
- optional explicitly saved checkpoint name.

### Open/focus rules
- Opening the same canonical feature + same object ref focuses the existing tab by default.
- “Open duplicate for comparison” is an explicit action and receives a distinct tab identity.
- Search result open in current mode should offer/perform a canonical object open; Workbench decides whether to focus existing tab or create a new one.
- Closing a Workbench tab never deletes the underlying chat, debate, task, project, document or agent.
- Deleting a WorkSession never deletes domain records.
- If plugin/object disappears, preserve tab metadata and show unavailable state with a safe recovery route.
- Workbench should keep Search Center as a tab when navigating to an object, enabling Back-to-search without depending only on browser history.

### Persistence
- Dedicated Dexie repository/table, separate from domain session tables.
- Persist metadata and references only; never duplicate domain content or secrets.
- Use versioned schema and migration tests.
- Debounced writes after open/close/reorder/focus.
- Restore active tab first; lazily restore remaining tabs.
- Do not persist ephemeral preview payloads or raw search result arrays.
- Coordinate multi-tab browser updates through an explicit cross-tab invalidation contract; IndexedDB remains source of truth.

## 8. Saved searches and privacy

Saved search is a separate user-owned object, not the same as browser history or a WorkSession.

Proposed policy:
- No automatic saved-search creation.
- Explicit save action with user-provided title.
- By default save mode, safe filters and optional query only after a clear privacy choice.
- Saved search contains no result snapshots, snippets, object permissions or secrets.
- On open, re-run against current indexes and permissions; never replay stale authorization.
- Search history and saved searches have separate clear/delete semantics.
- Do not sync saved searches to external services in this phase.

## 9. Restoration and failure handling

- Refresh on `/search`: restore safe URL filters/mode; query restored only if explicitly shareable.
- Browser Back from preview: restore exact result state and scroll position.
- Browser Forward: reopen the preview only after re-resolving the object and rechecking permission.
- App restart: restore WorkSession metadata from Dexie, not full result arrays.
- Missing object: retain tab with unavailable state; offer close or route to owning workspace.
- Schema migration failure: keep prior session data intact; fall back to a clean Workbench session with diagnostics.
- Corrupt URL: ignore invalid fields, retain valid fields and show a non-blocking notice.
- Offline: restore local safe metadata and local results; mark unavailable adapters honestly.

## 10. Implementation sequence (reversible)

1. Define route resolver and SearchStateV1 types without runtime integration.
2. Add unit tests for URL parse/serialize round-trip, canonical ordering, malformed/oversized input and sensitive-field exclusion.
3. Register `/search` behind a feature flag; no changes to existing feature routes.
4. Implement ephemeral search state and router-safe push/replace behavior.
5. Add result preview route/state with Back/Forward tests.
6. Add WorkbenchTab repository as a new Dexie schema version only after migration review.
7. Add WorkSession save/restore and cross-tab consistency tests.
8. Connect search result opening to canonical resolver and Workbench identity.
9. Add saved searches only after privacy and deletion semantics are approved.
10. Migrate the default navigation entry only after acceptance tests; keep legacy routes operational.

## 11. Acceptance criteria

- Search URL contract is versioned and validates all inputs.
- Raw query text is not placed in URLs by default.
- Search filters do not reveal hidden records through counts or facets.
- Back from preview restores the same search, filters and scroll position.
- Forward re-resolves and reauthorizes the selected object.
- Typing does not flood browser history.
- Canonical aliases map to one Workbench identity while old URLs remain functional.
- Workbench tabs are distinct from domain sessions.
- Closing a tab never deletes its domain object.
- WorkSession persistence stores safe metadata/references only.
- Search result payloads and snippets are never persisted as Workbench state.
- Missing plugins/objects recover to an honest unavailable state.
- Existing ChatDock, chat sessions and debate sessions remain independent.
- Six workspace routes and ownership remain unchanged.
- No runtime changes are included in this pass.

## Relationship to previous passes

- Pass 21: six workspaces and 28 tabs.
- Pass 23: WorkbenchTab and WorkSession proposal.
- Pass 26: SearchResult envelope and four search modes.
- Pass 27: index freshness and lifecycle.
- Pass 29: search security and authorization.
- Pass 30: Search Center interaction model.
- Pass 31: URL/deep-link state, browser history and Workbench integration.

## Next recommended pass

Pass 32 — Search and Workbench data model reconciliation: canonical object refs, tab identity, workspace ownership, adapter resolver registry, Dexie schema migration boundaries and cross-tab synchronization.
