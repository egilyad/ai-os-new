# Pass 78 — Navigation Accessibility & Responsive Behavior

Status: proposal only. NAV-027 pending. Baseline: 6 workspaces, 28 tabs, 281 features.

## Source observations
`src/components/Layout/ResponsiveShell.tsx` documents mobile <768, tablet <1024, desktop otherwise, via useBreakpoint. `src/components/AppLayout.tsx` exposes menu opener for !isDesktop; tablet therefore currently uses drawer. Verify hook boundary behavior in implementation; do not introduce a competing breakpoint system.

## Proposed contract and checks
### breakpoints
Reuse ResponsiveShell: mobile <768, tablet 768–1023, desktop >=1024 CSS px. AppLayout currently uses !isDesktop for menu opener, so tablet currently uses drawer too.

### keyboard
Use native buttons for disclosure and links for navigation; Tab/Shift+Tab, Enter and Space as appropriate; visible focus.

### drawer
Propose Escape and backdrop dismissal, focus containment while modal, restore opener focus on dismissal; after navigation move focus to content appropriately.

### semantics
Label navigation landmark and icon controls; aria-expanded and aria-controls for disclosure; aria-current=page for current destination, not ancestors.

### contrast
Verify text contrast 4.5:1 (large text 3:1), non-text UI indicators 3:1; active state not color alone.

### reflow
Check 320 CSS px, 200% zoom and long translated labels; no clipped controls or horizontal page overflow caused by menu.

### motion
Respect prefers-reduced-motion; no essential information conveyed only by animation.

### touch
Provide comfortably sized targets; verify drawer scrolling and touch access to nested entries.

### history
Back/forward and deep links update active ownership without moving focus unexpectedly; preserve actual router behavior.

### compact
Accessible names and keyboard access to nested entries in compact mode; tooltips not sole access.

### verification
Proposed manual and automated checks only; test with keyboard, screen reader, zoom, reduced motion, and breakpoint boundaries 767/768/1023/1024.

## Scope
No new routes, workspaces or runtime edits. Keep dynamic plugins and existing URL behavior. Compact desktop and tablet alternatives require approval; current tablet behavior is drawer. WCAG targets are proposed acceptance criteria, not a compliance certification.

## Verification
Source inspection only. No accessibility, browser, build or runtime tests executed.
