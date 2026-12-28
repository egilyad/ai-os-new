# Navigation Pass 113 — mobile and desktop navigation parity

Date: 2026-12-28  
Base: `4a255e0c7f2b0a28a55970918d6fe009c75a66a8`

## Audit

The mobile shell intentionally has two navigation surfaces:

- A five-item bottom bar for frequent destinations: Dashboard, Agents, Tasks, Chat Sessions, and Chat.
- The full responsive Sidebar drawer, which uses the same six-workspace navigation projection as desktop, including nested tabs and dynamically registered plugin panels.

The bottom bar resolves its destinations from the canonical route registry, uses the dashboard root path, applies feature flags, and marks the active destination. The full drawer is opened from the mobile header and closes after route selection; it also preserves keyboard focus and Escape handling.

The five shortcuts are a curated subset, not a replacement for the complete navigation tree. This distinction was implemented but lacked a direct regression test tying the two surfaces together.

## Change

Extended `src/navigation/mobile-navigation-shortcuts.test.ts` with integration coverage:

1. Every bottom-bar shortcut must also exist in the complete workspace navigation.
2. Dynamic plugin panels must remain visible in the full `additional` workspace.
3. Dynamic plugin panels must not silently expand the fixed five-item bottom-bar shortcut set.

No routes, labels, workspace ownership, shortcut order, or responsive behavior were changed.

## Verification

Tests were added but were not run in a local checkout. GitHub Actions status must be checked against the resulting commit. An absent workflow run is not evidence of a passing test.
