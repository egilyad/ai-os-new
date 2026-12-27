# Pass 79 — Navigation Menu Design Tokens

Status: proposal only. NAV-027 pending. Baseline: 6 workspaces, 28 tabs, 281 features.

## Palette
- paper: `#FAF9F5`
- surface: `#F4F2EC`
- ink: `#141413`
- accent: `#D97757`
- accentStrong: `#C96442`

## Proposed dimensions
- sidebarExpanded: 280px
- sidebarCompact: 64px
- drawerMax: 360px
- icon: 20px
- rowMin: 40px
- touchTargetMin: 44px

## Spacing and radius
- spacing.xs: 4px
- spacing.sm: 8px
- spacing.md: 12px
- spacing.lg: 16px
- spacing.xl: 24px
- radius.sm: 6px
- radius.md: 10px
- radius.lg: 16px

## Typography and motion
- Section label 11px, item 14px, workspace 15px as reference sizes; implement in scalable units.
- 150ms fast and 200ms normal transitions; respect reduced motion.

## Rules
- All numeric sizes are proposed CSS px except motion in ms; typography should use rem equivalents and respect user scaling.
- Workspace colors are provisional: Workspace terracotta, Cognitive Lab violet, Agents teal, Knowledge blue, Engineering ochre, Administration neutral.
- Active uses accent tint, text weight and leading indicator; focus uses separate visible outline; hover is not active.
- Verify contrast in all states, especially accent text; use darker accessible foreground where needed. Do not rely on color alone.
- Use existing theme tokens where equivalent; do not create a parallel theme or override explicit user theme choice.
- Reuse ResponsiveShell breakpoints; drawer width must fit narrow viewport; no fixed height clipping.
- All values proposal only; NAV-027 pending. No runtime changes.

## Acceptance
Check contrast, keyboard focus, touch targets, zoom, narrow viewport, compact rail and existing light/dark theme behavior before implementation approval. No new routes or workspace.

## Verification
Documentation only. No tests or contrast measurements executed.
