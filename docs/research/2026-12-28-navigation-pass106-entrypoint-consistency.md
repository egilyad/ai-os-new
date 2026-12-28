# Navigation Pass 106 — Entrypoint Consistency

Date: 2026-12-28  
Branch: `main`

## Audit

Compared navigation destinations across the Sidebar, mobile drawer, Quick Access, and Command Palette.

- Sidebar and mobile drawer dispatch the registered navigation path.
- Command Palette persists recent destinations as URL strings in `mavis:palette:recent`.
- Quick Access previously treated those persisted URL strings as route IDs when resolving them against the live route map. This made Command Palette recents invisible in Quick Access even though the storage event and refresh logic worked.
- Pinned destinations are stored as route IDs, so the resolver must continue to accept IDs as well as canonical URLs.

## Changes

- Updated Quick Access route resolution to accept either a route ID or its canonical path, resolve both to the same live route, and deduplicate by route ID.
- Filtered the currently active route after resolution, so URL-backed recents are compared using their resolved ID.
- Added regression coverage for ID resolution, URL resolution, stale entries, and duplicate ID/URL representations.

## Validation boundary

Source changes and commit publication are verified on `main`. No local test execution is claimed. GitHub Actions status is checked against the exact published commit.
