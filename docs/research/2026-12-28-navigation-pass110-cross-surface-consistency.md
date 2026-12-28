# Navigation Pass 110 — cross-surface route consistency

Date: 2026-12-28

## Finding

The app-mounted command palette is `src/components/Common/CommandPalette.tsx`, not the richer standalone palette at `src/components/CommandPalette.tsx`. The mounted palette read only static `NAV_SECTIONS`, omitted live plugin panels, derived destinations from route IDs, and always prefixed destinations with a slash. This broke canonical paths such as the dashboard root (`/`), the component directory (`/components`), and dynamic plugin deep links (`/plugin/<panel-id>`). The richer palette subscribed to plugin changes but its memoized route list did not include the registry version in its dependencies. The 404 recovery lists had the same missing dependency for live registry updates while remaining on a 404 page.

## Change

- Mounted CommandPalette now reads `getNavigationSections()`, including currently registered plugin panels.
- Palette labels honor explicit dynamic labels; destinations use `getNavigationItemPath()` rather than deriving URLs from IDs.
- Absolute canonical paths are navigated unchanged, while legacy relative action targets remain supported.
- Both command-palette implementations rebuild navigation items when the plugin navigation version changes.
- 404 suggestions and filtered recovery results refresh when plugin panels are registered or unloaded.
- Added a regression test for canonical plugin panel destinations; existing tests already cover root and component-registry destinations.

## Mobile navigation

The bottom navigation remains an intentional curated five-shortcut surface (`dashboard`, `agents`, `tasks`, `chat-sessions`, `chat`). It resolves these IDs against the canonical registry on render and is not intended to enumerate every plugin panel. The full mobile drawer continues to use the live Sidebar projection and therefore remains the discovery surface for plugin routes.

## Verification

Source and regression test changes are committed to `main`. No local test execution is claimed. GitHub Actions status is checked against this exact commit separately; no passing result is claimed unless the workflow reports it.
