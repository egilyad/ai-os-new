# Public Demo duplicate catalogue key fix — Pass 143

Date: 2026-12-28
Base commit: `40abe12ad95623801331c1d842e279e6184342a1`

## Finding

The CI TypeScript check failed with TS1117 at `src/navigation/demo-item-presentation.ts:81`: the `research-cockpit` property was declared twice in `CURATED_ITEM_DETAILS`.

The catalogue contained 78 property declarations but 77 unique IDs. The duplicate meant the second description silently shadowed the first in JavaScript semantics, while TypeScript correctly rejected the object literal.

## Fix

- Consolidate both descriptions into one `research-cockpit` entry.
- Preserve the intended feature coverage and the catalogue's 77 unique IDs.
- Keep the existing test expectation of 77 reviewed IDs; no route or navigation behavior changes.

## Verification

The source-level duplicate is removed. CI and Pages must be rerun on this commit; no local test or browser execution is claimed.
