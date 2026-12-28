# Navigation Pass 111 — main menu information architecture

Date: 2026-12-28

## Audit baseline

- Six ordered workspaces: Workspace, Cognitive Lab, Agents, Knowledge, Engineering, Administration.
- Twenty-eight tabs, with English and Russian labels checked by the integration suite.
- 281 placement records: 222 static routes, 58 generated techniques, and one component-registry directory entry.
- Placement validation protects duplicate feature IDs and misplaced generated techniques. Workspace integration checks that all static route IDs appear exactly once and that placement paths match canonical route paths.
- Dynamic plugin routes remain additive in the Additional workspace; they do not alter the fixed six-workspace taxonomy.
- Mobile bottom navigation is deliberately a five-shortcut surface; the full mobile drawer remains the place to browse the complete navigation.

## Gap and change

The five mobile shortcuts were selected inline inside `BottomNav`, so their existence, order, feature-flag behavior, and destination paths had no focused regression suite. The component also repeated route-path normalization instead of using the shared canonical path resolver.

- Extracted the curated shortcut IDs and resolver to `src/navigation/mobile-navigation-shortcuts.ts`.
- `BottomNav` now uses the shared resolver and `getNavigationItemPath()`.
- Added tests that assert all five shortcuts exist exactly once in canonical order, their destinations are `/`, `/agents`, `/tasks`, `/chat-sessions`, and `/chat`, feature flags omit only the disabled item, and missing registry entries are safely skipped.

## Scope

No change to the six-workspace taxonomy, 28-tab order, or the curated mobile shortcut set. This pass makes the existing structure explicit and regression-tested rather than redesigning it.

## Verification

Changes are committed to `main` and the exact commit is verified. No local test execution is claimed. GitHub Actions status is checked against this commit; passing CI is not claimed unless the workflow reports success.
