# Pass65 — Navigation Approval & Implementation Scope

**Date:** 2026-12-28  
**Repository:** `egilyad/ai-os-new` · **Branch:** `main`  
**Status:** approval package prepared; no decisions silently approved; runtime implementation not approved

## 1. Purpose

Convert the Pass64 target architecture into a small, reviewable approval package. This pass identifies:
- the stable constraints that need no reopening;
- recommended decision bundles;
- the exact first implementation boundary;
- excluded work and hard safety gates;
- evidence required before expanding scope.

This is a planning and documentation pass only.

## 2. Baseline carried forward

Protected inventory:
- 6 workspaces, 28 tabs, 281 canonical features;
- 58 techniques grouped under Cognitive Lab → Библиотека техник;
- 8 passport routes, 7 redirects, 17 nested routes, 2 legacy direct routes;
- dynamic plugin routes remain outside the static 281-feature inventory.

Workspace counts reconcile to 281 features and 28 tabs. All existing routes, aliases, ownership, deep links, and domain behavior remain protected.

## 3. Decisions that are already architectural constraints

These are preserved constraints, not new approvals requested in Pass65:
- URL/router plus explicit route metadata is authoritative.
- Workspace → tab → feature is the navigation hierarchy.
- Feature Descriptor is read-only; specialized registries remain authoritative.
- Global utilities remain outside the six workspaces.
- The 58 techniques stay grouped.
- Passports and plugins retain separate route/identity classes.
- No feature-ID-to-URL generation.
- No synthetic tab routes or landing pages.
- No `/search`, seventh workspace, or unapproved persistence.
- Domain ownership, status models, and domain sessions remain separate.
- Light default and warm-paper visual direction remain the product foundation.
- Wiki generated-document synchronization is not a PR/CI code gate.

## 4. Recommended approval bundles

A bundle is a convenient review unit. It is not approved until the user explicitly confirms it.

### Bundle A — Navigation semantics (NAV-010, NAV-011, NAV-012)

Recommended:
1. Selecting a workspace opens its existing primary route reference:
   - Workspace `/`
   - Cognitive Lab `/synthesis`
   - Agents `/agents`
   - Knowledge `/knowledge`
   - Engineering `/project-os`
   - Administration `/keys`
2. Tabs select/expand their feature group; they do not navigate to synthetic routes.
3. Selecting a feature navigates through its exact registered path.
4. No last-workspace/tab/route persistence in v1. Transient menu state remains presentation-only.

Trade-off: switching workspace returns to its primary route, not the previous subpage. This avoids a second navigation source of truth.

### Bundle B — Responsive shell (NAV-013, NAV-014, NAV-015)

Recommended:
- Desktop: persistent six-workspace rail + contextual tab/feature pane + existing FeatureOutlet.
- Tablet: compact workspace selector + contextual overlay/panel.
- Mobile: full-height or near-full-height drill-in sheet, workspace → tabs → features.
- One shared destination model and route context across all viewports.

Dimensions, breakpoints, collapse details, and final visual spacing are subject to prototype review. Responsive presentation must not change route identity.

### Bundle C — Global utilities (NAV-017, NAV-018, NAV-020)

Recommended:
- One global Command Palette host and shortcut owner, but only after both existing implementations and their actual mounts/listeners are characterized.
- Quick Access remains a global utility storing canonical feature IDs resolved through explicit route mapping.
- Dynamic plugin contributions remain separate from static features; neutral Extensions fallback is preferred when no valid placement metadata exists.
- No plugin runtime redesign.

This bundle has a mandatory precondition: source and runtime mount/shortcut audit before consolidation or plugin contract changes.

### Bundle D — Visual and interaction details (NAV-026)

Recommended:
- Light warm-paper base: `#FAF9F5`, `#F4F2EC`, `#141413`.
- Restrained terracotta brand accent: `#D97757` / `#C96442`.
- Candidate workspace icons/accent colors from Pass64.
- Lucide icons, consistent squircle surfaces, subtle texture, restrained metadata.
- Candidate motion ranges from Pass62; reduced-motion support is mandatory.
- Workspace color is identity only, never a status indicator.

Final tokens, contrast, breakpoints, and timings require rendered prototype validation. Candidate values are not treated as approved implementation tokens.

### Bundle E — Implementation gate (NAV-027)

**Remains not approved.** A separate explicit user instruction must authorize a bounded implementation scope after the decision bundles are resolved. Merely continuing the audit does not approve code changes.

## 5. First implementation boundary — proposed, not authorized

The recommended first code slice is intentionally smaller than the full navigation replacement.

### Slice 1: characterization and read-only foundation

Allowed only after explicit implementation approval:
1. Add baseline characterization tests for the current navigation manifest and route classes.
2. Add a pure, read-only navigation descriptor projection over existing registries.
3. Add a pure route-context resolver using explicit route metadata.
4. Verify descriptor and resolver parity against current source registries and route behavior.

Expected logical areas (exact paths must be confirmed against current source before editing):
- navigation descriptor types/projector/validators;
- static navigation, techniques, passport, and plugin adapters;
- route-context resolver;
- focused unit and route characterization tests.

**Not included in Slice 1:** changing AppLayout/Sidebar, visual shell, mobile sheet, palette consolidation, Quick Access migration, plugin manifest changes, new persistence, or route additions.

Why this boundary: it creates the tested data and route foundation without disturbing the existing UI or feature panels. It also gives a clean rollback: remove the new projection/resolver modules and tests while the old shell remains active.

### Slice 2: desktop shell prototype

A later separate approval:
- compose the workspace rail, contextual pane, global utility row, and existing FeatureOutlet;
- keep the existing Sidebar available for parity comparison;
- do not remove old navigation code.

### Slice 3: tablet/mobile parity

A later separate approval:
- implement approved responsive surfaces;
- prove all 281 features remain reachable;
- verify keyboard, focus, touch, Escape, reduced motion, and route context.

### Slice 4: global utilities and cutover

A later separate approval:
- palette/Quick Access/plugin integration after audits;
- E2E parity and isolated shell cutover;
- remove old code only in a later cleanup after stability and zero remaining references.

No slice authorizes the next one automatically.

## 6. Explicit exclusions for the first implementation

- No changes to feature business logic or panel implementations.
- No changes to canonical feature IDs, ownership, or the 6/28/281 manifest.
- No new workspace, tab, or feature.
- No `/search` or synthetic routes.
- No route guessing or slug generation.
- No persistence schema or localStorage migration.
- No plugin runtime/permission redesign.
- No Command Palette consolidation.
- No Quick Access storage migration.
- No domain status/session model changes.
- No dark-by-default theme.
- No Sidebar deletion or one-commit replacement.
- No Wiki generated Markdown sync as a CI requirement.

## 7. Required implementation safeguards

Before any code edit:
- explicit approval of the selected bundle/slice;
- re-read the exact target source files from `main`;
- list exact files to create/change and files explicitly untouched;
- freeze a source-derived route/feature fixture;
- define tests and commands before editing;
- preserve current behavior until characterization tests pass;
- keep each phase isolated and reversible;
- report actual test/build/CI execution, never inferred success.

## 8. Acceptance gates

### Slice 1
- 6 workspaces, 28 tabs, 281 canonical features and 58 techniques reconcile exactly.
- No missing or duplicate canonical IDs.
- Descriptor projection is deterministic, read-only, and free of route component/domain runtime imports.
- Resolver uses explicit registered metadata and preserves route classes.
- Existing app UI and route behavior remain unchanged.
- Focused tests pass.

### Slice 2
- Desktop hierarchy is coherent and route-current state is accurate.
- Existing FeatureOutlet and global layers continue to function.
- Old Sidebar remains available until parity approval.

### Slice 3
- All 281 canonical features reachable across tablet/mobile.
- Same route context before/after viewport changes.
- Keyboard, focus, touch, contrast, and reduced-motion evidence recorded.

### Slice 4
- Palette shortcut ownership verified.
- Quick Access IDs resolve safely.
- Plugin routes remain dynamic and distinct.
- 281/281 parity, route classes, deep links, Back/Forward, query/hash and responsive E2E pass.
- Cutover and rollback are independently reviewable.

## 9. Decision status after Pass65

| ID | Recommendation | Pass65 status |
|---|---|---|
| NAV-010 | Existing primary route on workspace activation | Approval pending |
| NAV-011 | Tabs group; features navigate | Approval pending |
| NAV-012 | No navigation persistence in v1 | Approval pending |
| NAV-013 | Desktop three-zone shell | Approval pending |
| NAV-014 | Tablet compact selector + overlay | Approval pending |
| NAV-015 | Mobile drill-in sheet | Approval pending |
| NAV-016 | Bottom shortcuts secondary; membership deferred | Deferred |
| NAV-017 | One palette host after audit | Approval pending |
| NAV-018 | Quick Access global utility | Approval pending |
| NAV-020 | Dynamic plugins + neutral fallback candidate | Approval pending |
| NAV-026 | Visual/motion candidate set | Approval pending |
| NAV-027 | Runtime implementation | **Not approved** |

No status is promoted to approved by this document.

## 10. Verification and scope

- Inputs read from `main`: Pass58 decision register, Pass63 decision resolution, Pass64 final architecture (MD and JSON).
- Inventory arithmetic: 32+131+24+18+32+44 = 281; 6+6+4+3+4+5 = 28.
- Documentation only; runtime source unchanged.
- Tests, typecheck, lint, build, CI, and browser E2E were not run.
- Status: **approval package documented / user decisions pending / runtime implementation not approved**.
