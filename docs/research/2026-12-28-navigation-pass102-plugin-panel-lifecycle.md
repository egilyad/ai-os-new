# Navigation Pass 102 — Dynamic Plugin Panel Lifecycle

Date: 2026-12-28  
Branch: `main`

## Audit finding

The route layer already exposes live plugin panel routes through `getPluginPanelRoutes()`, backed by `pluginHost.listPanels()`. The host implements panel registration and cleanup. However, `PluginLoader.load()` registered tools, subscriptions, MCP servers, and services but never called `registerPanels()`. As a result, a panel declared in a valid plugin manifest could not enter the live panel registry through the normal load lifecycle, so its `/plugin/<panel-id>` route was never produced.

## Changes

- Added `registerPanels(manifest)` to the PluginLoader host port and invoke it during plugin loading.
- Extended loader unit coverage to assert panel registration is part of the load lifecycle.
- Extended the plugin integration test with a contributed panel and verified it is removed during unload. Existing `unregisterAll()` already removes panels, so no duplicate cleanup path was introduced.

## Scope and validation

This pass changes only the plugin panel lifecycle. It does not alter route naming, plugin permissions, iframe sandbox settings, static navigation, or component passports. GitHub Actions status is checked against the resulting commit; no test pass is claimed unless the exact commit's workflows report success.
