# Navigation Pass 97 — Responsive Section Continuity

Date: 2026-12-28  
Branch: `main`

## Finding

Pass 96 aligned active-route highlighting across desktop and mobile, but the sidebar's section auto-reveal logic still compared the pathname using exact equality. A nested destination could be highlighted as active while its owning tab remained collapsed.

## Change

- Added `findActiveNavigationSectionId`, a pure resolver that identifies the owning workspace tab by route ID or canonical path.
- The resolver uses the same nested-path semantics as active-route highlighting.
- The sidebar now uses this resolver before restoring the active section, so deep links reveal the correct tab.
- Added tests for exact paths, nested destinations, route-ID fallback, and unknown routes.

## Responsive and persistence audit

- The six workspace/tab collapse states remain stored by stable workspace-tab IDs, not by viewport position.
- Switching between desktop, tablet, and mobile does not rewrite these stored section IDs.
- The existing desktop compact state remains presentation-only; tablet/mobile drawer presentation does not change the persisted workspace-tab state.

## Scope

No route definitions, workspace assignments, or shortcut destinations changed. This pass closes the mismatch between active-route state and section expansion for nested routes.
