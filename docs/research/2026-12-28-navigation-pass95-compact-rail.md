# Navigation Pass 95 — Compact Rail and Touch Targets

Date: 2026-12-28  
Branch: `main`

## Compact desktop rail

The collapsed desktop sidebar continues to expose the complete route set as icon-only targets; this avoids hiding functionality behind an extra navigation layer. Each icon now carries the complete translated hierarchy in its tooltip and accessible name: workspace, tab, then route. Workspace and tab IDs are also exposed as data attributes for reliable UI-level inspection.

The compact rail now centers its icon targets, gives each a 44×44 minimum hit area, keeps the active route's workspace color visible, and adds a keyboard-visible focus outline.

## Responsive behavior

The compact-only sizing is scoped to `.sidebar.collapsed`; mobile/tablet drawer behavior and its existing focus trap remain unchanged. The CSS fallback at widths below 1024px prevents compact alignment from affecting a drawer if the layout state changes during a resize.

## Automated coverage

- Added unit tests for complete compact hierarchy labels.
- Existing workspace, search, quick-access, and persistence tests remain in place.

## Scope

No routes, workspace IDs, tab assignments, feature flags, or mobile bottom-navigation entries changed. This pass improves the compact presentation without introducing a second hidden navigation model.
