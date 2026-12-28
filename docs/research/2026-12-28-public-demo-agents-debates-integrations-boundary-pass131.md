# Public Demo agents, debates, builders and integrations boundary audit — Pass 131

Date: 2026-12-28  
Audited base: `7a4c207eafa875ad619f8a55ba9940f1f4bf3e2e`

## Scope

Reviewed representative Agent Workspace, Agent Marketplace, Cognitive Builder, Debate, Debate Replay, Component Registry, MCP and Plugin Manager implementations.

## Findings

### Agents and roles

- `AgentsPanelContainer` imports the live orchestrator, agent/version/tool/role services, key store and event bus.
- It reads live topology and agent statistics and can spawn, update, pause, resume, reset or delete agents.
- `AgentMarketplacePanel` is backed by the live agent marketplace service.
- Agent profiles, role definitions, lifecycle state, capabilities and activity must not be read from the user's local runtime in public Demo.
- Demo may show curated synthetic agent/role cards and explain lifecycle states. No spawn, activation, tool access or real agent execution.

### Cognitive Builder

- `CognitiveBuilder` imports the orchestrator, tool service, key store, database and event bus.
- It can mount a topology and access runtime tools.
- Public Demo must not mount the operational builder or save/execute a topology. A separate read-only illustration may use a fixed synthetic graph.

### Debate and replay

- `DebatePanel` uses debate, human-vote, hypothesis and auto-debate services, orchestrator state, chat store and event subscriptions.
- `DebateReplayPanel` reads the live debate engine.
- Debate history, arguments, votes, verdicts and replays may contain user data or trigger model-backed work.
- Demo may provide a static synthetic round-table example with clearly labeled sample participants, sample arguments and sample verdict. No live debate, model calls, user history or replay engine.

### Component Registry

- `ComponentRegistryPage` reads through the passport selector and is substantially more isolated than operational panels.
- `ComponentInfoPage` also links to Wiki articles and renders complete passport objects. The source registry contains engineering notes, paths and historical verification details.
- Continue using the separately curated Demo-owned component catalog introduced in Pass 126. Do not import full passport objects or operational registry pages into Demo.

### MCP and plugins

- `MCPPanel` uses the live MCP service and can connect/disconnect servers, inspect tools/resources and remove servers.
- `PluginManagerPanel` uses the runtime plugin registry and loader, subscribes to plugin lifecycle events, activates/deactivates/unloads plugins and loads manifests.
- These are local runtime integration controls. Demo must show descriptive, non-operational explanations only; no server endpoints, manifests, credentials, tools/resources, connection state or plugin activation.
- Static marketplace/catalog metadata must not be presented as installed or connected integrations.

## Public Demo policy

| Area | Allowed presentation |
|---|---|
| Agents / roles | Synthetic cards and role descriptions; no runtime lifecycle actions |
| Agent marketplace | Static explanatory catalog; no install or activation |
| Cognitive Builder | Fixed synthetic topology preview; no save or execute |
| Debate / replay | Static synthetic example; no live sessions or history |
| Component Registry | Curated Demo-owned passport projection only |
| MCP | Local-only informational notice |
| Plugin Manager / Marketplace | Informational catalog; no load, install, activate or connect |

## Architecture rule

Do not import the audited operational panels or Kernel-backed services into `DemoApp`. Interactive demonstrations must be separate Demo-owned components backed only by in-memory synthetic data, with no persistence, network access, provider calls or host bridge.

All navigation entries remain visible and unsupported routes remain fail-closed. The local Desktop application and old Sidebar are unchanged.

## Verification

This is a source audit and policy record. It does not claim runtime browser tests, full CI success or deployment.
