# Navigation WP01 — Pass 81: Implementation Blueprint

Status: documentation blueprint; runtime changes not applied. NAV-027 remains the explicit runtime approval gate. Baseline: main, 2026-12-28.

## Scope
Six workspaces, 28 tabs and 281 features from the prior mapping. These are presentation and ownership groupings, not new routes. Preserve existing URLs, query/hash, browser history, redirects, feature flags and plugin contributions. No seventh workspace or last-route persistence.

## File-level plan
1. `src/route-registry.tsx`: keep canonical route metadata and plugin registration; add a separate pure navigation projection only after approval. Preserve getNavigationSections deduplication and plugin host early-boot fallback. /components remains the component passport route.
2. Proposed `src/navigation/workspace-descriptors.ts`: typed workspace/tab descriptors referencing existing route IDs; reuse existing translations and icons where possible. Validate duplicate ownership, missing references and orphaned routes. Do not synthesize routes for unresolved /chat-admin or /timeline.
3. Proposed `src/navigation/navigation-projection.ts`: pure projection from registry, flags and location; retain disabled/planned states and plugin section; no kernel initialization or storage writes.
4. `src/components/Sidebar.tsx`: render workspace navigation using projection; retain QuickAccess, search, pin/collapse persistence, badges, existing logo and mobile close behavior. Use semantic buttons and aria-current/expanded; search expands matches without altering saved collapse state.
5. `src/components/AppLayout.tsx`: integrate selection and navigation without changing route ownership, NAVIGATE event handling, command palette, assistant view synchronization or theme initialization. Resolve nested routes by canonical match rather than first segment only, with compatibility tests.
6. `src/components/Layout/BottomNav.tsx` and `src/components/Layout/ResponsiveShell.tsx`: preserve responsive shell; mobile drawer and bottom navigation use the same projection, with focus return and Escape handling. Mobile <768, tablet 768–1023, desktop >=1024.
7. `src/navigation-visuals.ts` and existing styles: reuse section visuals and theme variables; proposed 280px expanded sidebar, 64px compact, drawer max 360px, 20px icons, 40px rows / 44px touch targets. Warm light default; preserve explicit user theme selection.
8. Existing i18n dictionaries: add workspace labels and accessible names in supported languages, no hard-coded translated labels.

## Dependency order
A. Descriptor types and validation tests; B. pure projection and route matching; C. desktop sidebar; D. mobile and keyboard behavior; E. integration tests and visual review. Each step independently reversible; no route migrations in this scope.

## Verification
Cover all 20 scenarios from Pass 74, including deep links, query/hash, back/forward, feature flags, plugin late registration, search, pinned items, collapsed state, keyboard focus, mobile drawer, theme and existing /components route. Run existing typecheck, lint and relevant tests using repository scripts; record actual results separately. Do not make generated Wiki synchronization a runtime acceptance gate.

## Gate
NAV-027: request explicit approval before modifying runtime files. This blueprint is not evidence of implementation or executed tests. Documentation and code changes must be distinguished in the implementation report.
