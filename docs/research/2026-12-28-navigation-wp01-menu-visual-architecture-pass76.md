# Pass 76 — Navigation Menu Visual Architecture

Status: proposal only. NAV-027 pending. No runtime changes.

## Baseline
6 workspaces, 28 tabs, 281 features; dynamic plugins outside static counts. Inputs: Passes 71–75.

## Source observations
- `src/components/Sidebar.tsx`: existing logo uses `superagents-mark.svg`; sidebar includes search, QuickAccess, navigation sections and mobile overlay. Collapsed sections are persisted today.
- `src/components/AppLayout.tsx`: responsive shell, sidebar and command palette; activeTab currently derives from first URL segment. This is not a complete ownership resolver.
- Preserve existing router behavior; visual redesign is not a route migration.

## Visual contract
### shell
Desktop sidebar with logo header, search, quick access, workspace navigation and runtime status footer; scroll navigation independently.

### hierarchy
Workspace > tab > feature; use indentation and typography, not extra routes. Workspace expansion is separate from navigation.

### active
Mark resolved active entry and ancestor workspace/tab; distinguish hover, focus, active and disabled states. Unknown owner has no invented highlight.

### palette
Light default, warm paper #FAF9F5, surface #F4F2EC, ink #141413, terracotta #D97757 or #C96442; workspace accents supplementary, not sole indicators.

### icons
Lucide icons, consistent size and alignment; existing superagents-mark.svg from admin; labels remain visible in expanded mode.

### compact
Collapsed desktop rail needs accessible names and tooltips; provide a way to reveal workspace entries without changing route.

### mobile
Same hierarchy in dismissible drawer; close on navigation, restore focus, support Escape and scroll long lists. Use existing responsive shell as baseline; breakpoint pending.

### controls
Search and quick access remain distinct from workspace hierarchy; keep runtime status and settings discoverable without duplicating navigation ownership.

### accessibility
Keyboard-operable buttons and links, visible focus, aria-expanded and current page, adequate contrast and reduced motion; test with zoom and narrow screens.

### scope
Proposal only; no runtime edits, no new routes, no seventh workspace; plugins dynamic and outside static counts.

## Proposed layout
Logo and collapse control → search → pinned quick access → workspace groups → status. Navigation area scrolls independently. Workspace, tab and feature levels use consistent spacing and Lucide icons. Active route and ancestors are marked by the resolver; hover and keyboard focus remain distinct.

## Open decisions
- Exact breakpoint and compact rail behavior
- Multiple expanded workspaces versus accordion
- Final accent mapping and contrast verification
- Legacy route ownership

## Acceptance
- Light default and existing OS logo; workspace accents never replace labels.
- Desktop, compact rail and mobile drawer expose the same eligible destinations.
- Direct links and back/forward update active state; unknown ownership is not fabricated.
- Keyboard, focus restoration, contrast, reduced motion and narrow-screen checks remain to be executed.
- No new routes or workspace; no runtime changes before approval.

## Verification
Documentation only. Tests not executed.
