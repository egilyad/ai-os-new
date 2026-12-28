# Navigation Pass 114 — mobile touch targets and drawer semantics

Date: 2026-12-28  
Base: `8f3b005f1846ed98ea97d1360c7768f9b8601e87`

## Audit

The five-item bottom navigation already provides 44px minimum button height and truncates long labels without allowing them to expand beyond each item. The responsive layout stylesheet also provides a general 44px minimum for mobile controls.

The mobile drawer already traps keyboard focus, closes on Escape, and restores focus to its trigger. Two details were weaker than the intended accessibility contract: the menu trigger depended on the broad responsive CSS selector for its hit area and did not expose its expanded state or controlled drawer relationship. The drawer also used a fixed `100vh` height, which can be inaccurate when mobile browser chrome changes the visual viewport.

## Change

- Extracted the mobile menu trigger into a small independently tested component.
- Set an explicit 44×44px touch target and `touch-action: manipulation`.
- Added `aria-expanded` and `aria-controls`, connected to a stable drawer ID.
- Applied the same stable ID to the Sidebar drawer.
- Switched the mobile drawer to dynamic viewport height and included the bottom safe-area inset.
- Made the drawer close control an explicit 44×44px target.

No bottom-navigation destinations, ordering, labels, or workspace structure changed.

## Verification

Added focused component tests for the trigger dimensions, ARIA relationship/state, and activation callback. Tests were not run in a local checkout; GitHub Actions status must be checked against the resulting commit. An absent workflow run is not evidence of a passing test.
