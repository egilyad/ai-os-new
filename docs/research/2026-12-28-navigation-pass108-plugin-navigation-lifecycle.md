# Navigation Pass 108 — dynamic plugin navigation lifecycle

Date: 2026-12-28

## Finding

Plugin panel registration and cleanup changed the PluginHost panel map, and the route registry, Sidebar, Command Palette, and 404 recovery read that map. However, those readers had no subscription to panel-map mutations. Loading or unloading a plugin while the shell remained mounted could leave visible navigation and the React Router route table stale until an unrelated render.

## Change

- Added a versioned navigation snapshot and subscription API to PluginHost.
- Panel registration emits only when effective panel data changes; identical re-registration is a no-op.
- Panel removal and host destruction notify subscribers when the panel set changes.
- Added usePluginNavigationVersion using React useSyncExternalStore.
- Wired Sidebar, Command Palette, and AppRoutes to the same live panel-registry signal. The 404 recovery component refreshes through its AppRoutes parent.
- Added unit and loader integration coverage for registration, idempotent registration, unload, and subscriber cleanup.

## Verification

Source changes and tests are committed to main. GitHub Actions status is checked separately for this exact commit; no test pass is claimed unless the workflow reports success.

## Scope

This pass changes navigation reactivity only. It does not alter plugin permissions, route naming, panel rendering sandbox policy, or the plugin manifest schema.
