# Pass63 — Navigation Decision Resolution Blueprint

**Date:** 2026-12-28  
**Repository:** `egilyad/ai-os-new` · **Branch:** `main`  
**Status:** consolidated recommendation set; pending explicit approval; documentation only

## 1. Purpose

Bring the open navigation decisions from Pass58–62 into one resolution blueprint. For each open decision this document records:
- the question that must be answered;
- a recommended default that best fits the existing architecture and the new main-menu composition;
- consequences and safeguards;
- whether the decision can be considered resolved from existing evidence.

A recommendation is not an approval. No open decision is silently promoted to approved, and this document does not authorize runtime changes.

## 2. Protected baseline

| Item | Preserved scope |
|---|---:|
| Peer workspaces | 6 |
| Tabs | 28 |
| Canonical features | 281 |
| Grouped techniques | 58 |
| Passport routes | 8 |
| Redirects | 7 |
| Nested routes | 17 |
| Legacy direct routes | 2 |
| Plugin routes | Dynamic; separate from static feature count |

Workspace feature totals remain Workspace 32, Cognitive Lab 131, Agents 24, Knowledge 18, Engineering 32, Administration 44. No feature, tab, workspace, route, or ownership is added, removed, merged, or reassigned.

## 3. Recommended decision set

### NAV-010 — Workspace entry destinations

**Recommended default:** selecting a workspace opens its existing primary route reference:
- Workspace `/`
- Cognitive Lab `/synthesis`
- Agents `/agents`
- Knowledge `/knowledge`
- Engineering `/project-os`
- Administration `/keys`

**Interaction:** activation is explicit click/tap/keyboard only; hover previews but never navigates. The current route remains the authority after navigation. These are existing route references, not newly created routes.

**Why:** predictable workspace switching with no new persistence or hidden destination state.

**Trade-off:** users return to the workspace's primary destination rather than their previous subpage. Last-route restoration remains a separate decision under NAV-012.

**Status:** recommendation only; requires explicit decision.

### NAV-011 — Tab destination behavior

**Recommended default:** tabs are contextual group selectors, not synthetic route destinations. Selecting a tab expands/selects its feature group. The feature row itself is the navigation link to the exact registered feature path.

**Rules:**
- Do not create tab URLs or infer paths from tab IDs.
- When a route resolves to a feature, derive its owning tab from canonical descriptor metadata.
- A selected tab may be expanded while the current route belongs to another tab only when the user is browsing the menu; visually distinguish browsed/expanded from route-current.
- On route changes, route-current context is recomputed from metadata.

**Why:** prevents invented landing pages and avoids assigning arbitrary first-feature routes to tabs.

**Trade-off:** tabs do not themselves open a page. The feature list is the destination catalogue.

**Status:** recommendation only; requires explicit decision.

### NAV-012 — Last workspace/tab/route restoration

**Recommended default:** no persistence in v1. A workspace selection opens its primary route. Transient expansion and sheet state are session-local UI state and reset when the navigation surface closes or the application reloads.

**Why:** avoids adding a second source of navigation truth and avoids conflating UI preferences with domain sessions.

**Future-compatible note:** restoration can be considered later as a separate, versioned preference without changing route authority.

**Status:** recommended defer/no persistence; requires explicit decision before any storage work.

### NAV-013 — Desktop composition

**Recommended default:** three-zone composition:
1. narrow persistent workspace rail with six peer selectors;
2. contextual pane containing active workspace tabs and selected/browsed tab features;
3. main content surface with the existing FeatureOutlet.

A global utility/header row carries breadcrumbs and cross-workspace tools. Do not duplicate workspace switching in the header.

**Collapse:** allow contextual pane collapse only if the full feature catalogue remains discoverable and accessible; collapsed workspace rail must retain accessible labels/tooltips. Exact widths and persistence remain a visual implementation decision.

**Why:** strongest expression of workspace → tab → feature without turning the main content into a navigation dashboard.

**Status:** recommended composition; dimensions and collapse details require design approval.

### NAV-014 — Tablet mode

**Recommended default:** compact persistent workspace selector plus contextual overlay/panel for tabs and features. The overlay is opened intentionally and preserves route context.

**Why:** retains first-level workspace orientation while protecting the main content width.

**Fallback:** at narrower tablet widths, the selector may become a compact header control, provided the same hierarchy and route semantics remain.

**Status:** recommended; breakpoint and exact presentation require visual validation.

### NAV-015 — Mobile navigation pattern

**Recommended default:** full-height or near-full-height drill-in sheet:
- level 1: six workspaces;
- level 2: tabs of the selected workspace;
- level 3: features of the selected tab;
- visible back and close controls;
- destination activation closes the sheet after successful route resolution.

**Why:** 281 features and 28 tabs require progressive disclosure on a narrow screen; drill-in avoids a long accordion and keeps context legible.

**Safeguards:** same destinations as desktop; no content is hidden from the full navigation; Back/Escape and focus restoration follow platform capability; dismissing the sheet without choosing a destination preserves the current route.

**Status:** recommended; requires explicit decision.

### NAV-016 — Bottom shortcut membership

**Recommended default:** retain BottomNav/BottomShortcutBar as a small secondary shortcut layer only. Do not duplicate all six workspaces or attempt to mirror the 28-tab catalogue.

**Candidate membership policy:** only stable, high-frequency destinations already present in the existing product may be considered. Do not hardcode a new list in this pass. Any final members must resolve through canonical feature IDs and explicit route mappings.

**Status:** defer exact membership; full navigation remains the source for all destinations.

### NAV-017 — Command Palette host and shortcut

**Recommended default:** one canonical global host and one keyboard shortcut owner. Keep specialized search panels (for example, message, knowledge, memory, wiki) as domain-specific search surfaces, not competing global palettes.

**Before implementation:** audit both existing CommandPalette implementations and actual mount/shortcut behavior; consolidate only after preserving unique capabilities and approval.

**Why:** avoids duplicate overlays, duplicate keyboard listeners, and inconsistent search results.

**Status:** target direction recommended; runtime consolidation blocked pending audit and approval.

### NAV-018 — Quick Access

**Recommended default:** place Quick Access in the global utility layer, accessible independently of workspace selection. It is a personal shortcut collection, not a seventh workspace or a new feature taxonomy.

**Data contract:** retain canonical feature IDs; resolve destinations only through the canonical ID-to-route mapping. Never persist raw generated URLs as identity.

**Presentation:** compact pinned/recent section in the contextual pane or a utility popover; do not show both simultaneously by default. Final placement and limits remain open.

**Status:** placement direction recommended; exact presentation and limits require decision.

### NAV-020 — Plugin placement and fallback

**Recommended default:** preserve dynamic plugin routes outside the static 281-feature inventory. Permit optional plugin navigation metadata for preferred workspace/tab placement, but treat it as presentation metadata only.

**Fallback:** when no valid placement metadata exists, show the plugin under a neutral Extensions grouping in the global utility/contextual area; do not silently assign it to a core workspace or alter core ownership.

**Validation:** reject collisions with canonical feature IDs and route identities; plugin route remains under its existing namespace and compatibility rules.

**Status:** recommendation only; requires plugin contract review and explicit decision.

### NAV-026 — Motion, metadata density, semantic color

**Recommended default motion:** carry Pass62 candidate ranges forward for prototype validation:
- hover/pressed: 100–140 ms;
- workspace marker: 140–180 ms;
- tab disclosure: 160–200 ms;
- contextual pane: 180–220 ms;
- mobile sheet: 220–280 ms;
- tooltip delay: 250–350 ms.

Prefer opacity/transform; avoid bounce, overshoot, large staggered lists, and layout shifts. Respect reduced motion.

**Recommended metadata density:** show feature title as primary; show category/short description only when it materially helps distinguish destinations. Do not add readiness/availability badges to every menu row.

**Recommended semantic color:** warm-paper/terracotta remains the product foundation. Workspace accents are small identity cues only; feature category colors are restrained and never encode readiness, security, availability, or implementation state.

**Status:** candidate tokens and rules only; requires visual and accessibility validation.

### NAV-027 — Runtime implementation approval

**Decision:** remains closed. No runtime implementation is approved by Pass63.

**Required before code changes:**
1. explicit user approval of a bounded implementation scope;
2. list of files/components to change;
3. source-of-truth and route compatibility plan;
4. tests to add/run, including route and responsive coverage;
5. explicit statement of excluded work (for example /search, persistence, new workspace, plugin runtime redesign);
6. rollback/feature-flag strategy where appropriate.

**Status:** not approved; hard gate.

## 4. Stable decisions and non-goals

These are not reopened by Pass63:
- six workspaces, 28 tabs, 281 canonical features;
- 58 techniques remain grouped under Cognitive Lab → Библиотека техник;
- URL/router plus explicit route metadata is authoritative;
- explicit registered paths only; never derive URLs from feature IDs;
- global utilities remain outside the six workspaces;
- Feature Descriptor remains a read-only projection, not a mutable mega-registry;
- domain ownership and specialized status models remain separate;
- Component Registry/passports remain catalogue context;
- `/search` and a seventh workspace remain explicitly unapproved;
- no synthetic landing routes;
- no new persistence without a separate decision;
- Wiki generated-file auto-sync is not a PR code gate.

## 5. Resolution status matrix

| Decision | Recommended outcome | Can be marked approved from this pass? |
|---|---|---|
| NAV-010 | Existing primary route on workspace activation | No |
| NAV-011 | Tab expands/selects group; feature navigates | No |
| NAV-012 | No persistence in v1 | No |
| NAV-013 | Persistent rail + contextual pane + content | No |
| NAV-014 | Compact selector + contextual overlay | No |
| NAV-015 | Mobile drill-in sheet | No |
| NAV-016 | Secondary shortcuts only; exact members deferred | No |
| NAV-017 | One global palette host after audit | No |
| NAV-018 | Quick Access in global utility layer | No |
| NAV-020 | Optional placement metadata + neutral fallback | No |
| NAV-026 | Pass62 motion candidates + restrained metadata/color | No |
| NAV-027 | Runtime gate remains closed | Yes — closed/not-approved |

Pass63 resolves the recommendation set, not the user's approval decisions. The decision register should only be updated to approved after explicit user confirmation of each applicable item or a clearly scoped bundle.

## 6. Implementation sequence after approval

1. **Decision lock:** record which recommendations are approved, modified, or deferred.
2. **Baseline protection:** freeze the canonical 281-feature manifest and route inventory; add characterization tests before UI changes.
3. **Route context:** implement/verify read-only route context resolution using explicit metadata.
4. **Descriptor projection:** expose workspace/tab/feature descriptors without replacing specialized registries.
5. **Desktop shell:** build the workspace rail, contextual pane, global utility row, and existing FeatureOutlet composition.
6. **Tablet/mobile:** apply responsive presentation without changing destinations or ownership.
7. **Global utilities:** consolidate palette host only after source audit; integrate Quick Access and plugin fallback only within approved scope.
8. **Acceptance verification:** route coverage, deep links, Back/Forward, query/hash, redirects, passports, plugins, keyboard/focus, reduced motion, and responsive browser E2E.
9. **Rollout:** controlled release/rollback, then remove obsolete navigation UI only after parity evidence.

This sequence is planning guidance; it does not authorize starting step 2 or editing source.

## 7. Acceptance criteria for the final menu

- One coherent navigation system across desktop, tablet, and mobile.
- Six peer workspaces → active workspace tabs → selected tab features.
- Global utilities remain clearly separate.
- All 281 features remain reachable exactly once in the canonical navigation projection.
- All 58 techniques remain grouped.
- URL/router remains authoritative for active route state.
- No generated tab routes, guessed paths, synthetic landing pages, or implicit persistence.
- Dynamic plugin and passport routes preserve separate identities.
- Accessible keyboard, touch, focus, screen-reader, contrast, and reduced-motion behavior.
- No readiness, security, availability, or domain status is collapsed into workspace color or generic menu status.
- Runtime changes occur only after explicit approval.

## 8. Verification and scope

- Inputs read from `main`: Pass58 decision register, Pass60 main-menu composition, Pass62 interaction/motion blueprint.
- Inventory baseline carried forward: 6 workspaces, 28 tabs, 281 canonical features, 58 grouped techniques.
- This pass consolidates recommendations; it does not approve them.
- No runtime source changed.
- Tests, typecheck, lint, build, CI, and browser E2E were not run.
- Status remains **recommendations documented / approval pending / runtime implementation not approved**.
