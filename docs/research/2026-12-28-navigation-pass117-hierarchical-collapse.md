# Navigation pass 117 — hierarchical collapse defaults

Date: 2026-12-28

## User-visible requirement
The six primary workspaces must be individually collapsible. On a fresh entry, every workspace and every nested navigation section starts collapsed. A click expands only the selected level; a second click collapses it. Search may reveal matching navigation items temporarily without rewriting the user's saved collapse preferences.

## Implementation
- Added independent persisted collapse state for workspace groups.
- Converted each workspace heading into an accessible button with an expanded state and controlled content region.
- Nested section groups also default to collapsed; clicking one workspace or section does not expand its siblings.
- Removed automatic expansion of the current route on navigation so the user's collapsed state is respected.
- Kept the existing route registry, Sidebar component, quick access, navigation callbacks, compact rail and mobile drawer. No legacy navigation source was deleted.
- Versioned the nested-section preference key so earlier expanded-state values cannot force the new menu open on first load.

## Verification
Focused persistence tests were extended for workspace-level state and first-entry defaults. CI and browser verification are pending for the resulting commit. This pass does not claim the visual overlap is resolved until the user confirms the desktop admin view.
