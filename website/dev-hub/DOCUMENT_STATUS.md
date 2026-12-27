# Universal Document Status

UI: https://egilyad.github.io/ai-os-new/website/dev-hub/document-status.html  
Registry: `website/dev-hub/document-statuses.json`

## Purpose

A shared lifecycle field for knowledge artifacts. It is independent from document type/category, Inbox moderation state, Work Queue task state, and Agent Review verdict. These dimensions must never be silently mapped onto each other.

## Statuses

| ID | Label | Meaning |
|---|---|---|
| `new` | Новый | Material arrived and has not been reviewed yet. |
| `viewed` | Просмотрен | Material has been opened/read. |
| `analyzing` | Анализируется | Content is being studied or evaluated. |
| `in_development` | В разработке | Material is actively used in implementation. |
| `in_review` | На проверке | Awaiting a review or confirmation. |
| `current` | Актуален | Considered valid and currently applicable. |
| `needs_update` | Требует обновления | Needs revision or additional information. |
| `blocked` | Заблокирован | Work is temporarily blocked. |
| `outdated` | Устарел | No longer reflects the current state. |
| `archived` | Архивирован | Kept for reference, not active. |

Statuses are flexible working states, not a mandatory linear workflow.

## Metadata

Markdown frontmatter may include `lifecycleStatus` (default `new`), `lifecycleUpdatedAt` (ISO 8601), `lifecycleNote`, and `statusHistory[]` with `from`, `to`, `changedAt`, `changedBy`, and `note`. Legacy records without lifecycle metadata are interpreted as `new`.

The status page updates public Markdown records in Inbox and Vault using GitHub Contents API, current blob SHA, and explicit token entry. A SHA conflict stops the update. Token is held only in page memory.

## Separation of concerns

- Inbox `state` remains moderation/intake state (`new/review/accepted/rejected`).
- Work Queue `status` remains task execution state.
- Agent Review `verdict` remains review decision.
- `lifecycleStatus` describes the document itself.

Agent Intake v1 accepts optional `lifecycleStatus`; older payloads remain valid and default to `new`.

## Scope

Current dashboard manages published Markdown files in Knowledge Inbox, Knowledge Vault, the initiative register (`website/dev-hub/initiatives/`), and research/decision records (`website/dev-hub/records/`). Files that already use the JSON frontmatter retain their metadata. Plain Markdown files are displayed with a derived title and author where available; when a lifecycle status is first saved, a JSON frontmatter block is added and the original Markdown body is preserved. Local drafts can select a lifecycle status in their editor and retain it locally. Status updates are explicit user-confirmed writes, not automatic agent actions.

## Collection registry

The scanner is driven by `website/dev-hub/document-collections.json`. Each enabled collection declares a stable ID, display label, repository-relative path, and storage strategy:

- `frontmatter`: lifecycle metadata is stored in the document's JSON frontmatter (existing Dev Hub collections).
- `sidecar`: lifecycle metadata is stored in `website/dev-hub/document-status-records.json`, keyed by the repository-relative document path. The source Markdown is never rewritten.

Enabled collections:

| Collection | Repository path | Storage |
|---|---|---|
| Knowledge Inbox | `website/dev-hub/inbox/` | frontmatter |
| Knowledge Vault | `website/dev-hub/library/` | frontmatter |
| Initiatives | `website/dev-hub/initiatives/` | frontmatter |
| Research Records | `website/dev-hub/records/` | frontmatter |
| Project Roadmaps | `docs/roadmaps/` | sidecar |
| Research Library | `docs/research/sources/` | sidecar |
| Audit Waves | `docs/audits/waves/` | sidecar |
| Research Index | `docs/research/` | sidecar |
| Wiki Documentation | `docs/wiki/` | sidecar |

The manager loads only explicitly registered directories; it does not recursively crawl the repository. The GitHub Wiki Markdown mirror under `docs/wiki/` is enabled as a sidecar-only collection: the manager lists its Markdown files and stores lifecycle metadata in the separate status records file. It never rewrites Wiki source files. Arbitrary repository Markdown outside registered paths remains out of scope.
