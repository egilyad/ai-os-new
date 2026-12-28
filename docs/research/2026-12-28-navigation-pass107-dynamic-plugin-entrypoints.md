# Navigation Pass 107 — Dynamic Plugin Entry Points

Date: 2026-12-28  
Branch: `main`

## Audit

The route layer already registers plugin panel URLs from `getPluginPanelRoutes()`, and the sidebar already reads the live navigation projection from `getNavigationSections()`. Two other entry points were still bound to the static snapshot `NAV_SECTIONS`:

- Command Palette omitted plugin-contributed panels entirely.
- The 404 recovery suggestions and its search omitted plugin panels, even though their deep links were registered and visible in the sidebar.

Dynamic plugin entries can also carry a direct `label` rather than a translation key, so entry points must honor that display label.

## Changes

- Command Palette now builds its navigation entries from `getNavigationSections()`, including dynamic plugin contributions.
- Its navigation snapshot is refreshed when the palette opens, so panels registered while it was closed can appear on the next opening.
- 404 suggestions and search use the same live navigation projection.
- Dynamic direct labels are displayed in both surfaces; canonical paths continue through `getNavigationItemPath()`.

## Validation boundary

The changes and documentation are committed to `main` and the exact commit was verified. No local test execution is claimed. GitHub Actions status is checked against the exact published commit.
