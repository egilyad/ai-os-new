# Navigation migration — pass 5: route wiring

Scope: static source inspection on main, not a runtime test.

## Findings
- src/routes.tsx generates primary routes from NAV_SECTIONS. It skips dashboard (handled at /), and skips items without both a PANEL_COMPONENTS entry and a componentId.
- If a panel mapping is missing but componentId exists, the route renders ComponentInfoPage, not necessarily a functional panel.
- src/route-imports.ts contains PANEL_COMPONENTS and imports technique components separately. A preliminary textual comparison of 222 explicit registry IDs against object keys found dashboard absent (expected: root wrapper). This is not a complete runtime verification; spread technique mappings, aliases, dynamic plugins and path collisions need separate checks.
- /components/:id passport routes exclude hidden passports. Plugin routes are generated separately by getPluginPanelRoutes.
- Legacy redirects include /dashboard → /, /events → /timeline, /message-search and /chat-export → /chat, /debate-runtime → /debate?mode=runtime, /topic-suggester → /topics.
- Explicit aliases include /debates/*, /diagnostics/* and /services/*; /chat-admin and /timeline are accessible without sidebar entries. Preserve these independently of menu grouping.
- Unknown routes reach NotFound; Panel(key) has a missing-panel fallback. A mapped component does not prove its functionality or absence of stubs.

## Next verification
1. Resolve actual normalized paths, component mappings and aliases, including technique spreads.
2. Inspect panel implementations and lifecycle status for real vs planned functionality.
3. Check duplicate paths, flags, plugin registration and hidden passports.
4. Test deep links and back/forward after presentation-only migration.

No runtime changes, build or tests performed. No routes removed.
