# Public Demo browser, host, portability and diagnostics boundary audit — Pass 132

Date: 2026-12-28  
Audited base: `fecc058fc279f29fa41a42d8c85c3c4782e080a5`

## Scope

Reviewed browser-use and computer-use execution services, browser session persistence, Portability, Logs and System Health panels.

## Findings

### Browser and computer-use execution

- BrowserUseService supports direct Playwright sidecar and gateway execution paths. It resolves sidecar/gateway URLs, gateway secret and company identity from runtime configuration and local storage.
- SidecarComputerExecutor supports direct local sidecar execution and gateway-backed execution; its configuration reads local storage and secret storage.
- ComputerUseLoopService can call an LLM, route actions to an injected executor and coordinate human approval tickets.
- BrowserHarnessService applies action schemas and policy but is still an operational service wired to the computer service and data-access layer.
- BrowserSessionRegistry persists browser session state through Dexie/IndexedDB.
- These are privileged host/browser capabilities. Demo must never start a browser session, invoke a sidecar, call a gateway, request an LLM action, read local browser state or access the user's session registry.

### Portability

- PortabilityPanel stores gateway URL in localStorage and gateway secret through secret storage.
- It exposes gateway-backed import/export operations and download behavior.
- This is a real integration boundary. Demo may describe portability concepts, but must not read or write gateway settings, secrets, export user data or import snapshots.

### Logs

- LogsPanel imports the live root logger, event bus and runtime event names.
- It polls operational log entries, supports filtering and clearing, and can export log data.
- Logs may expose local paths, runtime state, provider or user data. Demo must use no live logger or event stream; at most show synthetic sample rows.

### System health

- SystemHealthPanel reads the live system status store and current time.
- Dashboard SystemHealthPanel imports runtime tier limits from Kernel instances.
- Demo should show a static capability explanation or explicitly synthetic health illustration, not actual machine status, usage or local environment details.

## Public Demo policy

| Area | Allowed presentation |
|---|---|
| Browser / sidecar | Local-only informational notice; no browser execution |
| Computer use / approvals | Explain approval boundary; no LLM or action execution |
| Browser sessions | No session registry or IndexedDB access |
| Portability / gateway | Informational explanation; no secrets, gateway calls or transfer |
| Logs | Synthetic sample only; no logger, events, clear or export |
| System health | Static or synthetic sample; no host metrics or runtime limits |

## Architecture rule

Keep all operational services and panels in the local Desktop runtime. The public Demo remains a separate, non-operational product explorer. Do not import browser/computer executors, Kernel instances, secret storage, local persistence, gateway adapters, event streams or host bridges into Demo.

The desktop Sidebar and all existing local functionality remain unchanged. Unsupported routes remain visible and fail closed in Demo.

## Verification

This pass is a source audit and documentation record only. It does not claim browser runtime validation, a green CI run or a deployed Pages build.
