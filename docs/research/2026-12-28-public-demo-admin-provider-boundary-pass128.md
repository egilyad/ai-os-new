# Public Demo Administration and provider boundary audit — Pass 128

Date: 2026-12-28  
Audited base: `f3c74f508672081ddbeea30de0d86657a9808c5d`

## Scope

Reviewed navigation placements and representative implementations for provider/key management, settings, plugin management, plugin marketplace, and dynamic plugin panels.

## Findings

### Provider and credential surfaces are local-runtime features

- The operational Settings panel imports `keyService`, `settingsService`, `externalSecretsService`, `configService`, `CONFIG`, and `NAV_SECTIONS` from runtime modules.
- Settings includes API-key management and a vault settings modal. It also reads backend status and webhook configuration.
- Provider Manager accepts actual API-key records, supports adding provider keys, health checks, model discovery, routing configuration, and provider profiles.
- The provider/key navigation group includes keys, Google Studio/cache, pools, groups, key notes, rotations, routing, provider dashboard, model explorer, provider marketplace, and provider-specific integrations.

These panels must not be imported into the public Demo. The public shell should not display real key state, provider availability, health, usage, or routing settings. Keep their navigation entries visible and use the existing fail-closed informational notice.

### Plugin management is runtime-bound

- `PluginManagerPanel` imports `pluginRegistry`, `pluginLoader`, `eventBus`, and `EVENTS` from `kernel/instances`; it can activate/deactivate plugins.
- `PluginMarketplacePanel` also imports the runtime registry and loader and checks installed plugins.
- `plugin-panels.tsx` imports `pluginHost`, discovers contributed panels dynamically, and mounts them through `PanelLoader`.
- The marketplace catalog is a typed list of plugin entries, but its operational panel is not a safe Demo entry point. Dynamic plugin discovery must remain excluded.

The public Demo may explain the extension concept using static editorial content, but it must not install, activate, enumerate or execute plugins.

### Settings are not a safe reusable presentation component

Even apparently visual settings subpanels are mounted through a parent that owns runtime services and provider state. The Appearance tab also uses storage helpers. Do not reuse operational SettingsPanel or its tab components in Demo.

## Demo policy

| Area | Public Demo behavior |
|---|---|
| API keys / vault / secrets | Informational local-only notice; never show or accept credentials |
| Provider setup / health / routing | Informational local-only notice; no live provider state |
| Model discovery / provider marketplace | No network discovery; static concept explanation only if added separately |
| Plugin manager / marketplace | No install, activation, registry or loader access |
| Dynamic plugin panels | Excluded; no PluginHost import |
| General settings | Static explanation only; no persistence or runtime settings writes |
| Security / approvals | Explain local-only boundary; never simulate real approvals |

## Verification status

This pass is a source audit and documentation update. It does not claim a browser-level runtime test or a deployment. The Demo remains isolated from operational `AppLayout`, Kernel instances, provider adapters, key services, plugin host and old Sidebar.

## Next step

Continue reviewing Administration and Engineering routes for local-only dependencies. Only add new Demo-owned static explanations where they improve public understanding; otherwise retain the visible, honest informational notice.
