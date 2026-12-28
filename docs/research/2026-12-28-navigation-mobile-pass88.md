# Pass 88 — mobile shortcut registry integration

- BottomNav resolves the five existing shortcut IDs through getNavigationSections(), using the same labels and icons as the sidebar.
- Dashboard uses `/`; `/dashboard` remains recognized as active for the existing redirect. Other paths use the registry path or normalized ID.
- Existing mobile drawer and workspace grouping remain unchanged. No routes were added or removed.

## Verification
Inspected the canonical route definitions for dashboard, agents, tasks, chat-sessions and chat, and the route normalization helper. No interactive mobile test or local build was performed.

At inspection, implementation commit `d0657f407cc4ffd05b0aba00dfc3c0d1b6f7a02e` had CI pending, Skill checks queued and Draft release queued. This documentation commit triggers a separate run; it is not evidence of a passing build. No Wiki sync requirement was added.

Next: verify mobile drawer and bottom bar together on narrow viewports, then reconcile navigation coverage and CI.
