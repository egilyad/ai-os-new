# Workbench tabs and work sessions — pass 23

Date: 2026-12-27. Audit and architecture proposal only; no runtime code changed.

## Three different kinds of tabs

1. **Navigation tab** — one of the 28 stable categories from pass21.
2. **Workbench tab** — one concrete open feature/object instance.
3. **Work Session** — a saved arrangement of open tabs and safe UI context.

A fourth concept already exists: **domain sessions** (chat and debate histories). They remain owned by their existing services.

## Current implementation audit

| Existing area | What exists today | What it does not provide |
|---|---|---|
| `LayoutContext` | Seven layout modes; global/per-route preference | Multiple open feature instances |
| `uiPreferencesStore` | Theme, layouts, pinned sidebar, recent commands and selected preferences | Workbench tabs and saved work sessions |
| `ChatDock` | Up to five chat docks | Durable multi-tool workspace; state is component-local |
| Dashboard `Desktop` | Quick launch and favorites in localStorage | Multi-panel tab manager |
| Chat store | Durable chat sessions with history, tags, folders, archive/pin and model/agent context | UI arrangement of open tools |
| SessionManager | Chat/debate domain sessions, links, status and archive | UI work-session lifecycle |
| Project store | Projects, tasks, runs, files and selected project | Open panel/tab state |
| WorkspaceService | Attached local filesystem directory and file access | Saved UI arrangements |

**Naming warning:** the existing “Workspace” domain means an attached local filesystem. Call the new saved arrangement a **Work Session** or **Workbench Session**, not simply Workspace.

## Proposed architecture: four layers

1. **Workspace navigation** — six workspaces and 28 navigation tabs; always available.
2. **Workbench tabs** — open feature/object instances; switch, pin, reorder and close.
3. **Work Sessions** — named snapshots of the open-tab arrangement and safe UI context.
4. **Domain sessions** — existing chat/debate/task/project data and lifecycle.

The workbench references domain objects by stable ID. It must never copy or own their histories.

## Opening and closing tools

- Open a feature/object: create a tab or focus the existing one.
- Reopen the same feature and object: focus the existing tab by default.
- Open another object of the same feature: create a separate tab.
- Duplicate intentionally: allow comparison or side-by-side inspection.
- Switch workspace: retain open tabs; destination workspace becomes active.
- Open a cross-workspace link: navigate to the canonical owner and focus/create its tab.
- Close a tab: close only the UI view, never the underlying object or domain session.

Use stable IDs, never array indices or display titles as identity. Each tab stores its canonical feature ID and route, owning workspace/tab, optional object ID, title snapshot, timestamps, pin/dirty state, availability and safe context reference.

## Persistence and recovery

Use a dedicated Dexie/IndexedDB repository through the existing repository abstraction. Do not grow the UI-preferences localStorage blob into a workbench database.

Persist only tab identity, canonical route, safe object references, active workspace/tab, order/pin metadata and supported layout references. Do not copy chat history, debate content, provider secrets, vault values or full panel payloads into a work-session snapshot.

Save after structural changes with debouncing. Restore the last active work session after reload. If a feature, plugin or object is missing, preserve a recoverable unavailable tab instead of silently substituting another destination. Version and migrate the snapshot schema.

## Tab strip and overload prevention

- Show approximately 6–8 tabs in the visible strip, depending on width.
- Put the rest in an overflow/switcher list.
- Group tabs by owning workspace.
- Do not impose a tiny hard limit on saved tabs.
- Lazy-load or suspend background panels where their lifecycle permits.
- Prevent accidental duplicates but support explicit comparison.
- Keep pinned tabs out of bulk-close operations by default.
- Maintain a bounded recently-closed list of metadata.
- Show an unsaved marker only if the panel reports reliable dirty state.

## Work Sessions

A Work Session is not a chat or debate session. It is a saved arrangement. It should support create/name, switch/restore, duplicate as an arrangement branch, autosaved last-session recovery, archive/delete metadata without deleting domain data, and safe metadata export/import.

Automatic named checkpoints and split view are candidates for later phases, not prerequisites for the first release.

## Mobile

Use a compact horizontal tab strip with overflow and a full-screen tab switcher grouped by workspace. Restore the active tab first and suspend background panels to protect memory. The Work Session switcher remains separate from the chat switcher. ChatDock becomes a full-screen chat convenience surface on mobile, not the global multi-tool container.

## Migration and safety rules

- Keep all 281 feature IDs and 28 navigation tabs unchanged.
- Preserve canonical paths, redirects and deep links.
- Closing a tab never deletes a domain object.
- Deleting a Work Session never deletes chat/debate/task/project/knowledge data.
- Missing panels remain recoverable.
- No secret or private payload enters UI snapshots.
- Defer split view until panel lifecycle and memory behavior are understood.

## Reversible rollout

1. Define WorkbenchTab and WorkSession metadata types.
2. Audit panel state/dirty-state/restoration capabilities.
3. Add repository/store and identity/recovery tests.
4. Prototype tab strip on existing routes behind a feature flag.
5. Add Work Session save/restore without changing domain sessions.
6. Add mobile switcher and suspension after performance tests.
7. Enable by default only after explicit approval.

## Open decisions

1. Global tab strip across all workspaces, or tabs filtered to the current workspace with a global switcher?
2. Manual named Work Sessions only, or automatic named checkpoints too?
3. Split view in the first workbench release, or deferred?
