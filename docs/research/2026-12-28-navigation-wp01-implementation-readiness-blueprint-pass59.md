# Pass59 — Navigation Implementation Readiness Blueprint

**Date:** 2026-12-28  
**Repository:** `egilyad/ai-os-new` · **Target:** `main` after separate approval  
**Status:** planning only; runtime implementation not approved

## 1. Purpose

This pass converts the Pass52–58 architecture and decision register into a phased implementation sequence with explicit dependencies, checks, gates, and rollback points. It does not authorize source changes.

## 2. Protected baseline

| Inventory | Required baseline |
|---|---:|
| Workspaces | 6 |
| Tabs | 28 |
| Canonical features | 281 |
| Techniques grouped in Technique Library | 58 |
| Passport routes | 8 |
| Redirects | 7 |
| Nested routes | 17 |
| Legacy direct routes | 2 |
| Plugin routes | Dynamic, separate from static count |

No feature may be removed, merged, or reassigned as part of navigation presentation work.

## 3. Source-grounded starting point

The following files were read from `main`; observations below describe current source, not desired final behavior:

- `src/App.tsx` — Mounts ResponsiveShell, AppLayout, Common/CommandPalette, and NotificationToasts. (blob `45ed590889f489fcf4c2ec8cfc55eb331b419e4e`)
- `src/components/AppLayout.tsx` — Owns current shell composition; imports Sidebar, BottomNav, AppRoutes, Breadcrumbs, useCommandPalette, and a lazy CommandPalette; activeTab currently derives from location.pathname.split('/')[1]. (blob `02600c9bb385379dbeedaa0e384dd0240e7d80ef`)
- `src/components/Sidebar.tsx` — Uses getNavigationSections(), local collapsed/pinned state, mobile drawer state supplied by AppLayout, and QuickAccess. (blob `43067ab78faf7508214450ffa4cdc9733f153f8d`)
- `src/components/Sidebar/QuickAccess.tsx` — Quick Access receives IDs and delegates navigation through onNavigate; current persisted data and path resolution need characterization before migration. (blob `b70bec253b3cb51b141d5ebbb38bcd89ad0d41fb`)
- `src/routes.tsx` — Builds React Router routes from NAV_SECTIONS/PANEL_COMPONENTS and includes passport and dynamic plugin route handling; not-found suggestions currently use static NAV_SECTIONS. (blob `e9ebeb242f6faed2dbd51ffbd69b9d25f046216d`)
- `src/components/CommandPalette.tsx` — One palette implementation with navigation items, recent storage, and service-backed dynamic entries. (blob `51c6d99ecffd2eef438cc291154fa1311b736db7`)
- `src/components/Common/CommandPalette.tsx` — A second palette implementation with its own Ctrl/Cmd+K listener and dynamic agent/session entries; actual simultaneous behavior must be tested, not assumed. (blob `55e5f1791719c48d4b4db3fa1bc7e8457bf4adf0`)
- `src/plugin-panels.tsx` — Dynamic plugin panel routes are sourced from PluginHost and use /plugin/{panelId}. (blob `8c190f0a6cecd3b2ba175260497e7d5c759946bd`)
- `package.json` — Scripts include test=vitest run, typecheck, lint, build, test:e2e, and dependency/circular checks; Node engine is >=22.3.0. (blob `8bdf53bc0d5c7294cd816f0e3a9d35f87aa9feca`)

Important characterization warning: AppLayout currently derives `activeTab` from the first pathname segment. The new resolver must replace this only after characterization tests exist. Two Command Palette source implementations exist; actual mount/listener interaction must be measured before consolidation. The not-found route currently draws suggestions from static navigation; plugin-aware suggestions are not assumed.

## 4. Phased implementation sequence

The phases below are sequential except where dependencies explicitly permit parallel test preparation. Every phase is independently reviewable; no phase silently authorizes the next.

### P0 — Decision and scope lock

**Goal:** Close the Pass58 implementation blockers before any runtime work.

**Depends on:** None

**Work:**
- Explicitly approve workspace entry behavior and every tab's navigation/grouping behavior (NAV-010, NAV-011).
- Resolve persistence policy (NAV-012); default remains no new persistence until decided.
- Approve desktop, tablet, and mobile presentation (NAV-013–016).
- Approve palette ownership, Quick Access placement, and plugin placement contract (NAV-017, NAV-018, NAV-020).
- Approve visual-detail tokens/motion and separately authorize implementation (NAV-026, NAV-027).

**Acceptance checks:**
- Every required decision has an explicit status and recorded rationale.
- No candidate destination is treated as approved by default.

**Rollback:** No runtime change exists to roll back; stop the work package if any blocker remains open.

**Gate:** Hard gate: no source-code implementation before P0 is complete.

### P1 — Baseline characterization and route inventory tests

**Goal:** Pin current behavior and route compatibility before introducing new navigation abstractions.

**Depends on:** P0

**Work:**
- Add/extend tests around NAV_SECTIONS/getNavigationSections, canonical IDs, paths, duplicate filtering, route aliases and special route classes.
- Capture all 281 canonical feature IDs and owners, 58 technique entries, 8 passport routes, redirects, nested routes, legacy direct routes, and dynamic plugin route behavior as test fixtures derived from source registries.
- Characterize AppLayout active navigation state, Sidebar selection, Quick Access navigation, Breadcrumbs, and current Command Palette mount/shortcut ownership.
- Test root `/`, workspace entry candidates, direct deep links, Back/Forward, query/hash, unknown routes, and route normalization.

**Acceptance checks:**
- Tests assert 6 workspaces, 28 tabs, 281 canonical features and 58 grouped techniques without copying an invented inventory.
- Route test fixture reconciles exactly with current source registries; no missing/duplicate canonical IDs.
- Characterization tests document existing quirks without silently changing them.

**Rollback:** Tests-only phase; revert only the new test commit if the characterization is incorrect.

**Gate:** P1 must be green before changing navigation source behavior.

### P2 — Read-only Navigation Descriptor projection

**Goal:** Create a typed presentation projection over existing specialized registries.

**Depends on:** P1

**Work:**
- Implement the approved descriptor contracts and pure projector in the Pass42–43 direction.
- Add narrowly scoped adapters for static navigation, techniques, passports, and dynamic plugin contributions.
- Keep the projector free of React components, route element imports, router history mutation, and domain runtime services.
- Validate stable feature identity, explicit path, workspace/tab ownership, route class, and provenance/source references; keep plugin descriptors separate from the 281 static baseline.

**Acceptance checks:**
- Pure unit tests cover deterministic projection, serialization, validation, missing owners, collisions and plugin absence/presence.
- Projector imports do not pull route components, React.lazy values, route element maps, or domain services.
- Snapshot counts and identity/path parity match the P1 baseline.

**Rollback:** Remove only the new descriptor/projection module and its tests; existing route registry remains untouched.

**Gate:** P2 is accepted only when descriptor output is a read-only view and source registries remain authoritative.

### P3 — Route Context Resolver and compatibility layer

**Goal:** Resolve current router location to a stable active workspace/tab/feature context.

**Depends on:** P2

**Work:**
- Implement the resolver against explicit registered route metadata, not pathname splitting or feature-ID-to-slug generation.
- Represent canonical feature, passport detail, redirect/alias, nested/legacy, plugin, root and not-found route classes explicitly.
- Resolve active workspace/tab/feature for direct loads and every router location change; preserve query/hash and existing history semantics.
- Add a canonical ID-to-route lookup for Quick Access and other ID-based shortcuts.

**Acceptance checks:**
- All P1 route fixtures resolve to expected route class and active context.
- Back/Forward, aliases, redirects, query/hash and dynamic plugin paths pass resolver and router integration tests.
- Unknown or ambiguous paths never select an unrelated workspace or fabricated destination.

**Rollback:** Keep the resolver isolated and unused by the shell until tests pass; revert its integration separately from its pure unit tests.

**Gate:** P3 must pass full route-compatibility tests before UI consumes it.

### P4 — Shared Navigation Shell and Desktop composition

**Goal:** Introduce the shared shell and first approved desktop hierarchy without changing feature destinations.

**Depends on:** P3

**Work:**
- Build NavigationShell composition and shared workspace/tab/feature navigation primitives from Pass54, adjusted only by P0 decisions.
- Integrate with AppLayout while preserving global error boundary, AlertLayer, ToolApprovalLayer, assistant ChatDock, onboarding, keyboard help, notification toasts, and FeatureOutlet.
- Use resolved route context as the sole source of active navigation state; do not duplicate the 281-feature manifest in UI components.
- Keep the current Sidebar available until parity and cutover approval; do not delete it in the same change that introduces the new shell.

**Acceptance checks:**
- Desktop visual and interaction tests cover all six workspaces and all approved tabs/features.
- Current route content remains unchanged when selecting the same canonical destination.
- Global utility surfaces remain mounted and operational; no domain-session state is moved into navigation.

**Rollback:** Revert the shell composition integration commit to restore the existing Sidebar composition; leave route registry and feature panels unchanged.

**Gate:** Desktop parity review before responsive expansion.

### P5 — Tablet and Mobile responsive surfaces

**Goal:** Expose the same navigation identity and destinations across viewport classes.

**Depends on:** P4

**Work:**
- Implement the approved tablet compact/overlay presentation and mobile Navigation Sheet interaction.
- Render the same descriptor and RouteContext model as desktop; viewport changes only presentation.
- Retain BottomNav as an approved secondary shortcut layer; do not change its destinations in this phase unless P0 explicitly approved that change.
- Verify focus handling, Escape, touch targets, scroll behavior, reduced motion, and close-after-navigation behavior.

**Acceptance checks:**
- Responsive tests verify same active route/context before and after viewport changes.
- Mobile can reach all 281 canonical features through the full navigation sheet, not only BottomNav.
- Keyboard, focus, accessible names, touch target and reduced-motion checks pass.

**Rollback:** Revert responsive shell adapters while preserving shared descriptors and resolver; restore existing mobile Sidebar/BottomNav behavior.

**Gate:** Tablet and mobile parity required before global cutover.

### P6 — Global utilities and shortcut integration

**Goal:** Integrate palette, Quick Access, breadcrumbs and dynamic plugin contributions under approved ownership rules.

**Depends on:** P3, P4, P5

**Work:**
- Consolidate or explicitly separate Command Palette implementations according to P0; first map actual mounts, listeners and responsibilities.
- Resolve Quick Access stored feature IDs through canonical ID-to-route lookup; preserve existing stored data during migration.
- Generate breadcrumbs from RouteContext metadata, including passport/plugin/legacy route handling.
- Render plugin contributions only from dynamic PluginHost data and approved placement metadata/fallback; never count them as canonical static features.
- Keep Search Center `/search` absent unless separately approved.

**Acceptance checks:**
- Exactly one intended keyboard shortcut owner is active if consolidation was approved; no duplicate global listener remains unintentionally.
- Existing Quick Access IDs resolve or produce a safe unavailable state; no raw ID is treated as a URL.
- Breadcrumbs and plugin contributions pass route-class and permission/availability tests.

**Rollback:** Disable only the affected utility integration and retain the prior utility component; preserve Quick Access storage keys/data.

**Gate:** No palette consolidation, plugin placement, persistence or Search Center behavior without corresponding P0 approval.

### P7 — Parity cutover, cleanup and release verification

**Goal:** Switch the application shell only after evidence demonstrates full compatibility.

**Depends on:** P4, P5, P6

**Work:**
- Run the complete navigation acceptance matrix and browser E2E at desktop, tablet and mobile sizes.
- Compare canonical route reachability and active context across old and new navigation before cutover.
- Perform the cutover in a separately reviewable commit; remove old Sidebar/palette code only after the new path is stable and no callers remain.
- Document release evidence, known limitations, and a tested revert procedure; do not make generated Wiki sync a PR gate.

**Acceptance checks:**
- 281/281 canonical routes remain reachable; 6/6 workspaces and 28/28 tabs behave as approved.
- 58 techniques remain grouped; 8 passports, redirects, nested/legacy routes and dynamic plugin routes remain reachable.
- Back/Forward, deep links, query/hash, keyboard, focus, responsive parity, global utilities and not-found behavior pass.
- `npm run typecheck`, `npm run lint`, `npm run build`, targeted `npm run test -- ...`, and `npm run test:e2e` pass as applicable.

**Rollback:** Revert the isolated shell cutover commit; retain old navigation until the revert is verified. Do not combine cleanup with initial cutover.

**Gate:** Rollout only after P7 evidence and explicit release approval.

## 5. Cross-phase test matrix

| Area | Required coverage |
|---|---|
| Manifest integrity | 6 workspaces, 28 tabs, 281 canonical feature IDs, 58 techniques; no missing/duplicate IDs; ownership/path parity. |
| Route classes | Root, canonical, aliases, redirects, nested, legacy, passport, dynamic plugin, not-found. |
| History and URL | Direct deep links, Back/Forward, query/hash preservation, replace redirects, refresh. |
| Context | Workspace/tab/feature selection derived from route metadata; no mismatch after route change or viewport resize. |
| Utilities | Palette shortcut ownership, Quick Access ID resolution, breadcrumbs, notifications/approvals, assistant dock. |
| Responsive/accessibility | Desktop/tablet/mobile parity, keyboard, focus restore, Escape, touch targets, reduced motion. |
| Safety/compatibility | No domain session mutation; no secret indexing; plugin availability/permissions remain source-owned. |

## 6. Repository verification commands

Use focused tests after each phase, then the full applicable checks before cutover. These commands are read from the current package scripts:
- **targetedTests:** `npm run test -- <specific-test-file-or-test-pattern>`
- **typecheck:** `npm run typecheck`
- **lint:** `npm run lint`
- **build:** `npm run build`
- **browserE2E:** `npm run test:e2e`
- **dependencyCheck:** `npm run check:deps`
- **circularKernelCheck:** `npm run check:circular-kernel`

The exact targeted test files must be selected from the tests added/changed in the implementation phase. This pass did not execute any of these commands.

## 7. Rollback and cutover policy

- **beforeCutover:** Keep old Sidebar and current route registry active; new descriptors/resolver can be independently reverted.
- **cutover:** Use a dedicated, isolated cutover commit after parity. Revert that commit to restore the old shell.
- **cleanup:** Remove old navigation code only in a later cleanup step after production stability and zero remaining references.
- **constraint:** Do not combine descriptor introduction, resolver integration, responsive rollout, and old-component deletion into one commit.

## 8. Hard constraints

- Do not begin P1 or any runtime work until the explicit P0 implementation blockers are closed.
- Use main as the target branch only after separate approval; this document does not create a branch or authorize commits.
- Keep the current Sidebar and route registry intact until new navigation reaches parity and cutover is separately approved.
- Do not introduce an unapproved feature flag, navigation persistence schema, /search route, plugin placement rule, or BottomNav destination change.
- Never derive route paths from feature IDs; use explicit registered route metadata.
- Keep the descriptor layer read-only and free of React route component imports and domain runtime dependencies.
- Keep static canonical features, passports, and dynamic plugin contributions as distinct route/identity classes.
- Do not unify specialized domain statuses or store navigation UI state inside domain sessions.
- Keep Wiki generated-document synchronization out of the PR/CI code gate.

## 9. Approval and readiness

Runtime implementation remains **not approved**. P0 must close all listed Pass58 decisions before implementation begins:
- `NAV-010`
- `NAV-011`
- `NAV-012`
- `NAV-013`
- `NAV-014`
- `NAV-015`
- `NAV-016`
- `NAV-017`
- `NAV-018`
- `NAV-020`
- `NAV-026`
- `NAV-027`

Rollout additionally requires the full acceptance evidence recorded under `NAV-028`. A readiness blueprint is not product approval.

## 10. Verification and scope

- Source files inspected: 9.
- Phases defined: 8.
- Source code unchanged; no branch, PR, or feature flag created.
- Tests, typecheck, lint, build, CI, and browser E2E were not run.
- Wiki generated-document synchronization is explicitly excluded from the PR/CI code gate.
