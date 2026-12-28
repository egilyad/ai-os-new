# Pass 89 — mobile navigation alignment

- AppLayout passes its existing feature flags to BottomNav.
- Mobile shortcuts omit disabled destinations, matching sidebar availability; labels truncate on narrow screens.
- Drawer remains the full workspace navigation; bottom bar remains a curated shortcut set. Tablet uses the drawer without the mobile bottom bar.

## Verification
Inspected AppLayout responsive conditions and sidebar feature flag handling. Changes committed as `97a03d5` and `ccc242c`. No browser interaction or local build performed. CI for the previous documentation commit was still running at inspection; a new run is required for these changes. No Wiki synchronization gate added.

Next: verify narrow viewport behavior and audit remaining navigation coverage before declaring the menu complete.
