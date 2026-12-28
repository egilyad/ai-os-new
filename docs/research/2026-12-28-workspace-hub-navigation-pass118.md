# Workspace Hub navigation and Web/Mobile capability foundation — Pass 118

Date: 2026-12-28

## Current baseline

- The six-workspace Hub is rendered by the DashboardPanel and coexists with the existing dashboard widgets.
- Workspace and tab placement is already centralized in `src/navigation/workspace-placements.ts`; route metadata continues to come from the live route registry.
- The Hub previously duplicated six entry route IDs in its presentation array. This pass moves those entry destinations into the canonical placement records and projects them through the workspace adapter.
- Plugin navigation changes now explicitly invalidate memoized Hub projections.
- The latest CI run on the previous base commit had a successful TypeScript check but ESLint failed on five unnecessary hook dependencies in the two command palettes, Sidebar, and NotFound route. This pass repairs those dependency declarations while preserving plugin-navigation invalidation.

## Local/Desktop and Web/Mobile direction

SuperAgents OS is one product with two runtime profiles, not two independently maintained admin applications.

| Capability | Local/Desktop | Web/Mobile Admin |
|---|---|---|
| Browser-safe panels and admin navigation | Available | Available, responsive |
| Panels requiring Node.js, native host access, or local processes | Available when host requirements are met | Visible as informative unavailable cards |
| Unavailable panel explanation | Runtime requirements | Explicit 'local version only' status and requirements |
| Visual reference | Actual panel UI | Verified screenshots of the actual local panel, with clear preview labeling |

The Web/Mobile profile must not pretend that a Node-dependent panel is operational in a browser. It should preserve discoverability and explain the runtime boundary. A panel such as Debates must only be marked local-only after its actual runtime dependencies are audited; its label is not a substitute for evidence.

## Capability metadata to introduce in a later pass

A shared capability record should describe each panel's supported profiles and requirements, for example:

- `profiles: ['local', 'web']`
- `requirements: ['node-host']`
- `webFallback: 'local-only-preview'`
- `screenshotRef` pointing to a reviewed, versioned screenshot asset

This metadata should drive navigation badges, disabled states, explanatory cards, and mobile behavior from one source. Avoid scattered checks such as `if (isMobile)` or hardcoded panel-name lists.

## Scope and safety

This pass only establishes canonical workspace entry routes and records the Web/Mobile product direction. It does not claim that a Web/Mobile build exists, that every panel has been classified, or that any specific panel is Node-dependent without a dependency audit. Existing routes and the legacy dashboard remain intact.
