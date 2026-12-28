# Navigation Pass 96 — Active Route Semantics

Date: 2026-12-28  
Branch: `main`

## Finding

The mobile bottom navigation used the shared path-aware active-route helper, including nested destinations. The main sidebar still used exact pathname equality for visual highlighting, and its `aria-current` state only followed the route ID. On nested pages, the two navigation surfaces could therefore disagree.

## Change

- Reused `isNavigationPathActive` in the main sidebar for visual active state.
- Set `aria-current="page"` when either the active route ID matches or the current pathname is the target route or a nested destination.
- Kept route IDs, canonical paths, workspace placement, and bottom-navigation shortcuts unchanged.

## Verification

The shared helper already has unit coverage for exact paths, nested paths, sibling-prefix false positives, and root-path behavior. GitHub Actions results are tracked against this exact commit; no local browser/device run is claimed.
