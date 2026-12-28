# Navigation Pass 92 — Keyboard and Drawer Accessibility

Date: 2026-12-28  
Branch: `main`  
Implementation HEAD: `d7d493a0c78bc6f25b53a9eb30afcccdf30692b3`

## Changes

- Collapsible sidebar section headers are native `button type="button"` controls. Native Enter/Space activation replaces a custom `div role="button"` keyboard implementation; `aria-expanded` remains synchronized with collapsed/search state.
- The global `?` shortcut ignores default-prevented events, modifier combinations, and editable targets: inputs, textareas, selects, contenteditable elements, and `role="textbox"`. It prevents the browser's default action when it opens/closes the shortcuts modal.
- The mobile/tablet navigation drawer is exposed as a modal dialog only while open, with an accessible label.
- Opening the drawer moves focus to its first visible focusable control.
- Tab and Shift+Tab cycle focus within the drawer, including recovery if focus was moved outside programmatically.
- Escape closes the drawer.
- Closing the drawer restores focus to the menu trigger. The trigger has a stable data attribute; the close callback is memoized so drawer focus management does not restart on unrelated AppLayout renders.

## Existing behavior retained

- Desktop keeps the persistent sidebar and does not activate drawer focus management.
- The mobile bottom navigation remains limited to its five canonical shortcuts.
- Workspace and section collapse preferences continue using the existing safe storage helpers.
- No route definitions, feature flags, or kernel services were changed.

## Validation

- Source-level review completed for the changed handlers and dialog semantics.
- No browser/device interaction test has been run in this pass.
- GitHub Actions for the final HEAD should be checked before calling this pass green; no CI success is claimed in this document.
