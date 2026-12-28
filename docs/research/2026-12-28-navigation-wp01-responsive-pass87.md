# Pass 87 — responsive sidebar and CI

## Changes
- Desktop compact mode retains icon destinations and now exposes accessible labels and tooltips.
- Non-desktop drawer uses expanded presentation even if desktop compact preference is set.
- Workspace and tab search filtering and active-section reveal were introduced in Pass 86.

## CI snapshot
At inspection, CI for 4bc6fb85 was in progress: Windows Host Authority Build, Browser Sidecar Unit Tests, Security Audit and Presence Focused Tests succeeded; Type-check & Lint was still running. Skill checks succeeded. Earlier CI runs on f2e1cc8, 1637cd4 and b7b780b were cancelled by subsequent pushes; these are not passing builds.

The latest changes require a fresh CI result. No local build or browser interaction was performed. Mobile BottomNav remains unchanged; its shortcuts require separate canonical-route verification. No generated Wiki sync requirement was added.
