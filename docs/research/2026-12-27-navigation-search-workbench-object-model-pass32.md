# Navigation reorganization — Pass 32: Search / Workbench Canonical Object Model

Date: 2026-12-27
Branch inspected: `main`
Scope: read-only data-model audit and architecture proposal. No runtime changes.

## Executive result

The current code has several mature domain models and storage boundaries, but no shared canonical object-reference contract for Search Center and Workbench.

Verified findings:
- Project entities use string IDs; `ProjectTask` is scoped by `projectId`, while `AgemsTask` is a separate global-ish task model with optional `projectId`.
- Project runs have `id`, `taskId`, `projectId`, `agentId`; agent executions have a different record shape and may have optional IDs.
- Agent core identity is represented by `AgemsAgentCore.id`; additional relations live in separate tables.
- Chat and debate records have separate tables and separate store contracts, but SessionManager projects them into a shared `SessionMeta` with `type: chat | debate`. This shared metadata is not a universal object identity.
- Crystals use `crystalId + version`; their identity must distinguish a logical crystal from a specific immutable version.
- Provenance nodes have their own generated IDs and optional string `ref`; no stable typed lookup contract is exposed in the inspected service.
- Dexie already has many domain stores. Schema versions are complete snapshots, and the current latest definition is extended additively by a derived next version for stochastic/role/knowledge graph tables.
- CrossTabStateSync uses BroadcastChannel with localStorage fallback, but its message union is focused on provider/system/debate/chat/session updates; no generic object/workbench invalidation event is present.
- No generic WorkbenchTab, WorkSession, canonical ObjectRef or resolver registry was found in the inspected source.

Conclusion: add a small identity-and-navigation layer, not a universal entity database. Domain repositories remain authoritative; Search and Workbench store references/projections only.

## 1. Domain identity inventory

| Domain object | Existing identity | Important qualification |
|---|---|---|
| Project | `Project.id` | Project-owned container |
| Project task | `ProjectTask.id` | Must include `projectId` in ref; separate from AGEMS task |
| AGEMS task | `AgemsTask.id` | Separate task aggregate; may optionally point to project |
| Project run | `ProjectRun.id` | Related task/project/agent |
| Agent execution | `AgentExecution.id?` | Optional ID; normalize only after verifying persisted records |
| Agent core | `AgemsAgentCore.id` | Identity/config separate from execution and presence |
| Chat session | `ChatSession.id` | Contains conversation history; never copy payload into Workbench |
| Debate session | `DebateSessionRecord.id` | Separate storage and lifecycle from chat |
| Session projection | `SessionMeta.id + type` | Type qualifier required; do not use bare ID |
| Crystal logical object | `crystalId` | Versioned identity |
| Crystal version | `crystalId + version` | Specific immutable revision |
| Knowledge graph | `KnowledgeGraph.id` | Separate from ProjectGraph |
| Project graph node | `projectId + id` | Scoped to project graph |
| Provenance node | `ProvenanceNode.id` | Optional ref is not guaranteed unique/canonical |
| Handoff | `HandoffRecord.id` | External target and context are not identity |
| Plugin/extension | domain-defined manifest ID | Resolver must be plugin-aware and safely unavailable |

## 2. Collision and ambiguity risks

1. `ProjectTask.id` and `AgemsTask.id` are separate namespaces. A matching string must not cause collision.
2. Chat and debate session IDs can overlap; SessionManager's `SessionMeta` needs the `type` discriminator in any reference.
3. Agent core, agent catalog card, A2A agent, and agent execution are different object kinds, even when IDs or names align.
4. `ProjectGraphNode.id` is scoped by `projectId`; `refType/refId` are optional external references, not guaranteed canonical.
5. A Crystal is a logical version chain; `crystalId` alone opens latest/current semantics, while a specific version ref must be immutable.
6. Provenance node IDs identify graph nodes, not necessarily the domain object itself.
7. Display names, slugs and titles are mutable and must never be used as primary identity.

## 3. Proposed canonical reference

Conceptual TypeScript contract:

```ts
type ObjectDomain =
  | 'project' | 'project-task' | 'agems-task' | 'project-run'
  | 'agent' | 'agent-execution'
  | 'chat-session' | 'debate-session'
  | 'crystal' | 'crystal-version'
  | 'knowledge-graph' | 'project-graph-node'
  | 'provenance-node' | 'handoff' | 'plugin-object';

interface ObjectRefV1 {
  schema: 1;
  domain: ObjectDomain;
  id: string;
  scope?: { projectId?: string };
  revision?: string | number;
}
```

Rules:
- Ref identity is the tuple `schema + domain + scope + id + revision` (revision participates only for immutable/version-specific objects).
- IDs are opaque strings; never parse semantic meaning from them.
- Project-scoped entities require project scope even if their current ID appears globally unique.
- Domain-specific IDs are never silently coerced across domains.
- Use a single stable serializer/parser and round-trip tests. Do not hand-concatenate refs in UI code.
- A ref is a locator, not proof of existence, permission or freshness.
- No raw payload, title, path, secret or access token is allowed in the ref.
- A canonical ref may be safe to store in a Workbench record but still requires authorization when resolved.

## 4. Logical identity vs revision

Separate three concepts:
- Logical object ref: points to the evolving domain object (e.g. a project, agent, chat session).
- Immutable revision ref: points to a specific version (e.g. crystal version or agent config revision).
- Observed source revision: freshness token used to reject stale search results; not necessarily a navigable identity.

Rules:
- Search results carry logical ref plus observed source revision.
- Open normally resolves the logical object's current authoritative state.
- “Open this exact version” is explicit and uses immutable revision ref.
- Workbench tab identity defaults to logical ref; explicit compare/version action may create a second tab keyed by immutable revision.
- A deleted object remains a stale/unavailable ref; never recycle the same canonical ref for a different object.

## 5. Resolver registry

Proposed domain-owned resolver contract:

```ts
interface ObjectResolver<TPreview = unknown> {
  domain: ObjectDomain;
  resolve(ref: ObjectRefV1): Promise<ResolvedObject<TPreview>>;
  canonicalRoute(ref: ObjectRefV1): string | null;
  safePreview(ref: ObjectRefV1): Promise<TPreview | null>;
  getRevision(ref: ObjectRefV1): Promise<string | number | null>;
}
```

Resolved states:
- `available`
- `missing`
- `permission_denied`
- `unsupported_version`
- `temporarily_unavailable`
- `plugin_unavailable`

Rules:
- One resolver per domain, registered through DI/factory, no direct Dexie access from React components.
- Resolver validates domain and required scope before repository lookup.
- Resolver returns safe metadata only; content preview is a separately authorized capability.
- Route generation is domain-owned; Search Center does not build paths from IDs.
- Resolver rechecks permissions and revision when opening, previewing, exporting or executing actions.
- Missing plugin or unsupported version returns an explicit unavailable state, not a fallback to an unrelated route.
- Avoid a generic resolver that queries all Dexie tables or scans all stores.

## 6. Workspace ownership projection

Workspace ownership is navigation metadata, not domain ownership. A single object has:
- authoritative domain owner;
- primary workspace/tab destination;
- optional related workspace links.

Proposed canonical owner mapping:
- Workspace: chat sessions, tasks/runs and active work execution.
- Cognitive Lab: debates, synthesis/reasoning experiments and cognitive artifacts that belong to reasoning workflows.
- Agents: agent definitions, identities, executions, teams and fleet objects.
- Knowledge: documents, memory, crystals and knowledge graphs.
- Engineering: projects, project runs, diagnostics, traces and developer infrastructure.
- Administration: providers, models, plugins, keys, permissions, approvals and settings.

Important exceptions and rules:
- Project and project task ownership require an explicit decision between Workspace and Engineering when they appear in both execution and engineering contexts. For this proposal, project container/build artifacts route to Engineering; active task/run execution may be cross-linked from Workspace but does not acquire a second owner.
- Chat sessions belong to Workspace even if linked to a debate; debate remains Cognitive Lab.
- Agent execution is owned by Agents, with telemetry links into Engineering.
- Crystal logical objects belong to Knowledge; their validation debate links to Cognitive Lab.
- One canonical owner only. Cross-workspace visibility is a link, not a duplicate object.
- The mapping is a proposal for navigation ownership and must be reconciled with the 281-feature manifest before implementation.

## 7. Workbench tab identity and storage

Proposed identity:
- Feature tab: `featureId + canonicalRoute`.
- Object tab: `ObjectRefV1` plus optional immutable revision.
- Same logical object opens/focuses existing tab by default.
- A duplicate is explicit and must carry compare intent or a distinct immutable revision.
- Tab title/icon/workspace are cached presentation metadata, refreshed from resolver when possible.
- Tabs persist refs, never full domain payloads.

Proposed Workbench records:
- `WorkbenchTab`: stable tab ID, identity key, feature ID or object ref, workspace/tab owner, safe title/icon, opened/focused timestamps, pinned/dirty flags, availability and schema version.
- `WorkSession`: ID, title, ordered tab IDs, active tab, active workspace, created/updated times, version.
- Repository: dedicated Dexie stores; no mutation to chat/debate/project tables.
- Additive migration only after exact current latest Dexie version and migration-chain tests are confirmed.
- Do not store search result arrays, snippets, full documents, chat history, secrets, permission decisions or provider credentials.
- WorkSession deletion removes only UI arrangement metadata.

## 8. Cross-tab synchronization

Current CrossTabStateSync:
- BroadcastChannel `provider-state-sync` with localStorage storage-event fallback.
- Heartbeat and periodic sync request.
- Echo-loop guard for relayed messages.
- Existing event types include provider/system/debate/chat-session updates.
- No generic Workbench/Search object invalidation contract.

Proposed message envelope:
- event ID;
- source tab ID;
- domain;
- operation: `upsert | remove | invalidate`;
- canonical ObjectRef;
- source revision;
- timestamp;
- schema version.

Rules:
- IndexedDB/Dexie remains source of truth; BroadcastChannel is notification only.
- Broadcast minimal refs/revisions, never content, snippets, secrets, credentials or full objects.
- Receiver reloads from authoritative repository and rechecks permissions.
- Use monotonic revisions/tombstones to prevent stale resurrection.
- Ignore duplicate event IDs and self-originated messages.
- Storage fallback must use the same validation and size limits.
- Workbench arrangement updates and domain-object updates are separate event scopes.
- Search indexes have their own lifecycle events from Pass 27; don't conflate tab synchronization with search-index synchronization.
- Do not use broadcast as a lock; existing distributed lock service remains separate.

## 9. Dexie migration boundary

Current `SuperAgentsDB` has typed domain stores and `DEXIE_VERSION_DEFS` declares full schemas. The latest schema definition is extended additively by a derived next version for additional research/role/knowledge-graph stores.

Before adding Workbench:
1. Re-read exact latest version number and generated schema composition at implementation time.
2. Add only Workbench UI stores; no domain tables are duplicated.
3. Include stores in complete schema snapshot, not only a partial delta.
4. Use additive migration with safe defaults and no destructive transforms.
5. Validate migration chain and fresh-install parity.
6. Test upgrade from every supported previous schema version.
7. Test interrupted migration/reopen and malformed legacy Workbench records.
8. Keep old app versions safe: unknown stores ignored; no shared-record destructive rewrite.
9. Add export/import policy for UI state separately from domain exports.

No schema change is authorized or made in Pass 32.

## 10. Required tests

- Same ID across two domains yields different refs.
- ProjectTask ref requires project scope.
- Chat and debate same ID remain distinct.
- Crystal logical ref resolves latest; crystal-version ref resolves exact version.
- Unknown domain and malformed ref rejected.
- Mutable title/slug changes do not change ref.
- Missing/deleted object returns unavailable.
- Permission revoked after search prevents preview/open.
- Plugin uninstalled leaves recoverable unavailable tab.
- Same logical ref focuses existing tab; explicit duplicate remains distinct.
- Closing tab does not delete domain object.
- WorkSession deletion does not delete domain records.
- Cross-tab message contains no payload/content/secrets.
- Duplicate/out-of-order broadcasts are idempotent.
- Search-index invalidation and Workbench updates remain separate.
- Dexie migration fresh install and upgrade path parity.
- Unknown schema version is safely rejected/recovered.

## 11. Reversible implementation sequence

1. Finalize ObjectRefV1 and serializer tests only.
2. Build resolver registry interfaces with no UI integration.
3. Add read-only resolvers for two low-risk domains (e.g. project and agent) and verify policy.
4. Extend resolver coverage domain by domain.
5. Reconcile workspace ownership against Pass 21's 281-ID manifest.
6. Define WorkbenchTab/WorkSession metadata contracts.
7. Add dedicated Dexie stores in a reviewed additive migration.
8. Add cross-tab ref/revision invalidation messages.
9. Connect Search result open to resolver and Workbench.
10. Enable feature flag only after migration, authorization, recovery and compatibility tests pass.

## 12. Decisions still requiring explicit approval

- Whether project containers belong primarily to Engineering (recommended) while active tasks/runs remain Workspace-linked.
- Whether Crystal version refs open read-only snapshots or version-diff views by default.
- Whether WorkSession autosave is always on or requires named checkpoints.
- Whether cross-device sync is out of scope for the local-first Workbench v1 (recommended: yes).

## Relationship to previous passes

- Pass 21: six workspace ownership.
- Pass 23: WorkbenchTab / WorkSession proposal.
- Pass 24: provenance and cross-domain handoffs.
- Pass 25: independent status dimensions.
- Pass 26–30: search contracts, lifecycle, ranking, security and UX.
- Pass 31: URL and Workbench integration.
- Pass 32: canonical refs, resolver registry, Dexie and cross-tab boundaries.

## Next recommended pass

Pass 33 — Workspace ownership conflict resolution and full 281-feature reconciliation against canonical object domains and resolver coverage.
