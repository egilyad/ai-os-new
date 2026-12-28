# Navigation Pass 91 — Responsive Behavior and Active Route

Date: 2026-12-28  
Branch: `main`  
Implementation commits:
- `3d0621573e8d44a5732b3919f2171f8f7c4ac2dd` — mobile shortcut active state follows nested routes
- `4125e41ac2c0272cf0414b55d8c4a1e0be7d4031` — route active matcher
- `a2a7d0defdf7e264b7bf20d1313a529bc10ffa26` — matcher tests

## Responsive shell audit

- Breakpoints are centralized in `useBreakpoint`: mobile below 768px, tablet from 768px to below 1024px, desktop at 1024px and above.
- Desktop uses the persistent sidebar.
- Tablet uses the drawer sidebar and the header menu control; the mobile-only bottom bar is not shown.
- Mobile uses the drawer sidebar plus the five-item bottom shortcut bar.
- The drawer has an overlay close target and a dedicated close control.
- The active sidebar workspace section is revealed when the current route changes.
- Feature-flagged shortcuts are filtered from the bottom bar; disabled entries remain visibly disabled in the sidebar.

## Issue fixed

The bottom navigation previously marked an item active only for an exact pathname match. Nested pages such as `/chat/sessions/42` therefore lost the active state for the `/chat` shortcut. Added `isNavigationPathActive`, which matches the exact route and descendants at a path-segment boundary. The root route is deliberately excluded from descendant matching, and sibling prefixes such as `/chat-sessions` do not match `/chat`.

Unit coverage added for exact matches, nested matches, sibling-prefix rejection, and root handling.

## Validation status

The new test file and component update are committed. GitHub Actions had not yet returned a push run for the final test commit at the time this note was written; no passing test or build result is claimed here. This was a source-level responsive audit, not a visual device/browser run.
