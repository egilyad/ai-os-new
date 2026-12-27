# Pass58 — Navigation Decision Register

**Date:** 2026-12-28  
**Repository:** `egilyad/ai-os-new` · **Branch:** `main`  
**Status:** consolidated register; documentation only

## 1. Purpose and status semantics

This register consolidates decisions and open questions from Pass52–57. It distinguishes reconciled baseline facts, architectural invariants, target requirements, unapproved proposals, and implementation gates. Repetition across documents does not constitute approval.

| Status | Meaning |
|---|---|
| `baseline-confirmed` | Reconciled inventory or explicit preserved scope; not a claim of runtime implementation. |
| `architecture-invariant` | A constraint that future implementation must preserve. |
| `target-structure-confirmed` | Agreed target hierarchy, with detailed presentation still open. |
| `design-direction-confirmed` | Design direction is established; exact tokens/layout still require implementation review. |
| `architecture-invariant-with-label-review` | Core data source rule established; presentation details remain open. |
| `target-requirement` | Acceptance requirement for future implementation. |
| `proposal-unapproved` | Candidate or design proposal; requires explicit approval. |
| `explicitly-not-approved` | Must not be implemented unless separately approved. |
| `not-approved` | Implementation gate remains closed. |
| `pending-implementation` | Verification has not been performed; becomes actionable after approval and implementation. |

## 2. Decision summary

| Measure | Count |
|---|---:|
| Total decision records | 28 |
| Baseline/invariant/target requirements | 14 |
| Unapproved or pending | 14 |

## 3. Decision register

### NAV-001 — Six workspaces / 28 tabs / 281 canonical features

- **Area:** Information architecture
- **Status:** `baseline-confirmed`
- **Implementation blocker:** No
- **Record:** Preserve the frozen six-workspace, 28-tab, 281-feature manifest without deleting, merging, or reassigning entries.
- **Evidence:** Pass47 matrix; Pass52–57 reconciliations

### NAV-002 — 58 techniques remain grouped

- **Area:** Information architecture
- **Status:** `baseline-confirmed`
- **Implementation blocker:** No
- **Record:** Keep all 58 generated techniques under Cognitive Lab → Technique Library; do not flatten into top-level workspace navigation.
- **Evidence:** Pass47; Pass52; Pass56

### NAV-003 — URL/router is authoritative

- **Area:** Route authority
- **Status:** `architecture-invariant`
- **Implementation blocker:** No
- **Record:** Resolve active workspace, tab, and feature from route metadata and current location; do not infer ownership from pathname segments.
- **Evidence:** Pass42–43; Pass53; Pass54; Pass55; Pass57

### NAV-004 — Preserve existing route classes

- **Area:** Route compatibility
- **Status:** `architecture-invariant`
- **Implementation blocker:** No
- **Record:** Retain canonical routes, aliases, redirects, nested and legacy routes, passports, and dynamic plugin routes with separate identity.
- **Evidence:** Pass50; Pass52; Pass53; Pass57

### NAV-005 — Navigation grouping does not redefine domain ownership

- **Area:** Ownership
- **Status:** `architecture-invariant`
- **Implementation blocker:** No
- **Record:** Keep project/task/run/agent/chat/debate and other domain ownership in their specialized registries; navigation is a read-only presentation projection.
- **Evidence:** Pass24–25; Pass32–34; Pass42–43; Pass54

### NAV-006 — Read-only descriptor projection

- **Area:** Feature descriptor
- **Status:** `architecture-invariant`
- **Implementation blocker:** No
- **Record:** Feature Descriptor is a projection of specialized registries, not a mutable mega-registry or new source of domain truth.
- **Evidence:** Pass42–43; Pass54

### NAV-007 — Global utilities stay outside six workspaces

- **Area:** Global utilities
- **Status:** `architecture-invariant`
- **Implementation blocker:** No
- **Record:** Palette, notifications/approvals, assistant, and Quick Access are cross-workspace utilities; Search Center remains future/unapproved.
- **Evidence:** Pass52; Pass54; Pass55

### NAV-008 — Workspace → tab → feature hierarchy

- **Area:** Visual hierarchy
- **Status:** `target-structure-confirmed`
- **Implementation blocker:** No
- **Record:** Present six peer workspaces, only active workspace tabs, and selected tab features; desktop/tablet/mobile share the same destinations.
- **Evidence:** Pass52; Pass55

### NAV-009 — Light default and warm-paper visual direction

- **Area:** Theme
- **Status:** `design-direction-confirmed`
- **Implementation blocker:** No
- **Record:** Retain light default and warm-paper/terracotta reference direction; Pass55 color values are design references, not applied theme changes.
- **Evidence:** User project preferences; Pass55

### NAV-010 — Six workspace entry destinations

- **Area:** Workspace entry
- **Status:** `proposal-unapproved`
- **Implementation blocker:** Yes
- **Record:** Pass56/57 list existing route references (/ , /synthesis, /agents, /knowledge, /project-os, /keys); final workspace-switch behavior still needs approval.
- **Evidence:** Pass52; Pass56; Pass57

### NAV-011 — 28 tab destination behaviors

- **Area:** Tab behavior
- **Status:** `proposal-unapproved`
- **Implementation blocker:** Yes
- **Record:** Pass56/57 candidate routes use first manifest feature only as a deterministic candidate. Decide per tab: explicit destination or grouping-only expander.
- **Evidence:** Pass53; Pass56; Pass57

### NAV-012 — Last workspace/tab/route restoration

- **Area:** Persistence
- **Status:** `proposal-unapproved`
- **Implementation blocker:** Yes
- **Record:** Pass57 proposes no implicit persistence. Decide later whether workspace switching always opens its primary route or restores a last valid destination; keep preference state separate from domain sessions.
- **Evidence:** Pass31; Pass36; Pass53; Pass57

### NAV-013 — Persistent rail vs compact selector/header

- **Area:** Desktop layout
- **Status:** `proposal-unapproved`
- **Implementation blocker:** Yes
- **Record:** Choose final desktop arrangement, rail width, collapsed behavior, and workspace/tab presentation.
- **Evidence:** Pass52; Pass54; Pass55

### NAV-014 — Tablet navigation mode

- **Area:** Tablet layout
- **Status:** `proposal-unapproved`
- **Implementation blocker:** Yes
- **Record:** Choose compact rail, overlay, or another responsive mode while preserving route context.
- **Evidence:** Pass55

### NAV-015 — Mobile accordion vs drill-in sheet

- **Area:** Mobile layout
- **Status:** `proposal-unapproved`
- **Implementation blocker:** Yes
- **Record:** Choose the navigation sheet interaction pattern; preserve same feature inventory and destinations as desktop.
- **Evidence:** Pass51; Pass54; Pass55

### NAV-016 — BottomShortcutBar membership

- **Area:** Mobile shortcuts
- **Status:** `proposal-unapproved`
- **Implementation blocker:** Yes
- **Record:** Decide the curated shortcut set; BottomShortcutBar remains secondary and never replaces the full navigation hierarchy.
- **Evidence:** Pass51; Pass52; Pass54; Pass55

### NAV-017 — Single canonical palette host and shortcut owner

- **Area:** Command palette
- **Status:** `proposal-unapproved`
- **Implementation blocker:** Yes
- **Record:** Target one global palette host/keyboard owner or explicitly separate roles; Pass51 detected two overlapping implementations, but runtime interaction was not tested.
- **Evidence:** Pass30; Pass51; Pass52; Pass53; Pass54; Pass55

### NAV-018 — Quick Access placement and behavior

- **Area:** Quick Access
- **Status:** `proposal-unapproved`
- **Implementation blocker:** Yes
- **Record:** Preserve pinned/recent canonical feature IDs and resolve through canonical ID-to-route mapping; choose visual placement and final limits/presentation.
- **Evidence:** Pass51; Pass54; Pass55

### NAV-019 — Breadcrumb hierarchy and metadata source

- **Area:** Breadcrumbs
- **Status:** `architecture-invariant-with-label-review`
- **Implementation blocker:** No
- **Record:** Build breadcrumbs from resolved route metadata, never pathname guessing; review final labels and whether all levels display on compact screens.
- **Evidence:** Pass36; Pass53; Pass54; Pass55

### NAV-020 — Plugin placement metadata and fallback

- **Area:** Plugins
- **Status:** `proposal-unapproved`
- **Implementation blocker:** Yes
- **Record:** Keep plugin routes dynamic and separate from the static 281 baseline; decide optional workspace/tab metadata and neutral Extensions fallback.
- **Evidence:** Pass34; Pass50; Pass51; Pass53; Pass54

### NAV-021 — Search Center /search

- **Area:** Search
- **Status:** `explicitly-not-approved`
- **Implementation blocker:** No
- **Record:** Do not add /search or a seventh workspace unless separately approved; global search remains a future utility concept.
- **Evidence:** Pass26; Pass30; Pass45; Pass52; Pass55

### NAV-022 — Registry and passports are catalogue context

- **Area:** Component Registry
- **Status:** `architecture-invariant`
- **Implementation blocker:** No
- **Record:** Component Registry/passport detail routes remain catalogue/documentation context, not additional canonical workspace features.
- **Evidence:** Pass18; Pass47; Pass50; Pass52; Pass56

### NAV-023 — Do not normalize readiness and availability

- **Area:** Feature status
- **Status:** `architecture-invariant`
- **Implementation blocker:** No
- **Record:** Menu visibility, feature flags, implementation readiness, runtime availability, passport status, and domain statuses remain distinct.
- **Evidence:** Pass25; Pass34; Pass42; Pass50; Pass55

### NAV-024 — Separate UI navigation state from domain sessions

- **Area:** Navigation state
- **Status:** `architecture-invariant`
- **Implementation blocker:** No
- **Record:** Workspace/tab/menu preferences must not reuse chat, debate, project, task, or agent execution session state; Workbench persistence remains a separate design.
- **Evidence:** Pass23; Pass32; Pass37; Pass53; Pass57

### NAV-025 — Keyboard, focus, touch, reduced motion

- **Area:** Accessibility
- **Status:** `target-requirement`
- **Implementation blocker:** No
- **Record:** Implement semantic controls, accessible names, predictable Escape/focus restoration, touch targets, contrast, and reduced-motion behavior.
- **Evidence:** Pass53; Pass55

### NAV-026 — Motion tokens, metadata density, semantic color mapping

- **Area:** Motion and visual detail
- **Status:** `proposal-unapproved`
- **Implementation blocker:** Yes
- **Record:** Choose animation durations, feature metadata density, category color mapping, and final semantic token mapping; do not hardcode theme changes in this pass.
- **Evidence:** Pass55

### NAV-027 — Approval gate for runtime changes

- **Area:** Implementation
- **Status:** `not-approved`
- **Implementation blocker:** Yes
- **Record:** All passes through Pass58 are documentation/design work. Runtime implementation requires separate explicit approval and a bounded file/test plan.
- **Evidence:** Pass40; Pass43; Pass54–57

### NAV-028 — Navigation acceptance and browser evidence

- **Area:** Verification
- **Status:** `pending-implementation`
- **Implementation blocker:** Yes
- **Record:** Before rollout, verify all 281 routes, 28 tab behaviors, deep links, Back/Forward, query/hash, redirects, passports, plugins, keyboard, and responsive context in tests/browser E2E.
- **Evidence:** Pass38; Pass53; Pass55; Pass57

## 4. Implementation gate

Runtime implementation is **not approved** by this register. The following decisions remain blockers for a coherent implementation scope:
- **NAV-010 — Six workspace entry destinations:** proposal-unapproved.
- **NAV-011 — 28 tab destination behaviors:** proposal-unapproved.
- **NAV-012 — Last workspace/tab/route restoration:** proposal-unapproved.
- **NAV-013 — Persistent rail vs compact selector/header:** proposal-unapproved.
- **NAV-014 — Tablet navigation mode:** proposal-unapproved.
- **NAV-015 — Mobile accordion vs drill-in sheet:** proposal-unapproved.
- **NAV-016 — BottomShortcutBar membership:** proposal-unapproved.
- **NAV-017 — Single canonical palette host and shortcut owner:** proposal-unapproved.
- **NAV-018 — Quick Access placement and behavior:** proposal-unapproved.
- **NAV-020 — Plugin placement metadata and fallback:** proposal-unapproved.
- **NAV-026 — Motion tokens, metadata density, semantic color mapping:** proposal-unapproved.
- **NAV-027 — Approval gate for runtime changes:** not-approved.

Implementation may be planned only after these decisions are explicitly resolved and a separate implementation approval is given. The register itself is not an approval form.

## 5. Rollout verification gate

- **NAV-028 — Navigation acceptance and browser evidence:** Before rollout, verify all 281 routes, 28 tab behaviors, deep links, Back/Forward, query/hash, redirects, passports, plugins, keyboard, and responsive context in tests/browser E2E.

## 6. Stable invariants

- Preserve all 281 canonical features, six workspaces, and 28 tabs.
- Keep 58 techniques grouped in Cognitive Lab > Technique Library.
- URL/router is authoritative for active navigation context.
- Use explicit registered paths; never derive paths from feature IDs.
- Keep plugin and passport routes outside the static 281 feature count.
- Keep /search unapproved.
- Do not merge specialized domain registries or status models.
- No runtime changes in Pass58.

## 7. Verification and scope

- Source documents read: Pass52, Pass53, Pass54, Pass55, Pass56, Pass57.
- Decision records: 28; unique IDs: 28.
- Source code unchanged. Tests, build, CI, and browser E2E were not run.
- No proposal was promoted to approved by this consolidation.
- Search Center `/search`, navigation persistence, final responsive layout, plugin placement, and palette consolidation remain unapproved.
