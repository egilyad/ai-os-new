# Public Demo engineering and governance boundary audit — Pass 129

Date: 2026-12-28  
Audited base: `67f8c029782ae8ce29f57defa52c9d0f68197d89`

## Scope

Reviewed representative Engineering, Knowledge Graph, Governance, Security and Administration panels to identify whether operational UI can be reused in the public Demo.

## Findings

### Approval and gateway controls

- `ApprovalsPanel` reads and writes a gateway URL and secret, calls gateway API endpoints, and submits approval decisions.
- It also imports the local AGEMS approval service.
- This is a live control surface, not a safe mock panel. Demo must not connect to a gateway, display real approvals, store gateway secrets or approve/reject tasks.

### Audit log

- `AuditLogView` imports `adminService`, `eventBus` and runtime event names from Kernel instances.
- It reads operational audit entries and subscribes to runtime notifications.
- Public Demo should show only explanatory content, never actual audit records or runtime events.

### Export / import

- `ExportImportPanel` dynamically imports Kernel instances and can export/import provider keys, update system settings and interact with the Crystal Vault.
- Even though the panel includes cryptographic export helpers, the panel itself is a privileged data portability workflow.
- It must remain local-only; no Demo export/import, file selection, key transfer or vault access.

### Governance and policy

- `GovernancePanel` imports the live governance service.
- `PolicyPanel` imports operational services from Kernel instances.
- `PolicyEditorPanel` uses the live debate policy engine and supports editing/saving policy rules.
- Demo may describe governance and policy concepts, but must not load live policies, edit rules or imply that public-demo actions are enforced.

### Graph and knowledge tools

- `GraphStudioPanel` imports project graph repositories, Wiki Brain Dexie, container services, project bootstrap data and agent identity services.
- `GraphWorkbenchPanel` imports router, budget and key services plus AGEMS task services; its graph includes key-related lenses.
- These are backed by local project/knowledge data and runtime capabilities. They cannot be reused as-is in a public browser demo.
- Any future graph preview must use a separate Demo-owned synthetic graph model and explicitly label it as sample data.

## Public Demo decisions

| Area | Demo presentation |
|---|---|
| Approvals / gateway | Local-only informational notice |
| Audit log | Explain the concept; no records or event subscriptions |
| Export / import | Local-only informational notice; no file/key operations |
| Governance / policies | Static explanation; no live policy state or editing |
| Graph Studio / Workbench | Static explanation or explicitly synthetic sample graph, never Dexie/project services |
| Security controls | Describe product boundary; no real approval or enforcement claims |

## Architecture rule

Do not import operational panels or Kernel instances into `DemoApp`. New Demo representations must be separately authored, use empty or synthetic data, and have no local persistence, provider requests, filesystem, gateway or host-bridge access.

The six workspaces and all navigation entries remain visible. Unsupported operational routes continue to resolve to the honest local-only notice.

## Verification

This pass records a source audit and policy decision. It does not claim runtime tests, browser validation or deployment. Existing desktop panels and the old Sidebar are unchanged.
