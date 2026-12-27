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

Current dashboard manages published Markdown files in Knowledge Inbox and Knowledge Vault. Local drafts can select a lifecycle status in their editor and retain it locally. Status updates are explicit user-confirmed writes, not automatic agent actions.
