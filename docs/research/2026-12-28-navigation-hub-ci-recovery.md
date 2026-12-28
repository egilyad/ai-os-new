# Navigation Hub CI recovery — 2026-12-28

## Verified baseline

The `main` head before this repair was `78ebf731b040aab2f2cfd769ce8053333b33ce44`. Its GitHub Actions CI run (4416) failed in the TypeScript type-check step, before ESLint, unit tests, build, or deployment could run. Browser Sidecar Unit Tests, Security Audit, Windows Host Authority Build, and Presence Focused Tests passed.

## TypeScript failures found in the CI log

- `Sidebar.tsx`: missing import for the already-used `isNavigationPathActive` helper.
- `Sidebar.tsx`: focus-trap array indexing was not narrowed under strict indexed access.
- `MobileMenuTrigger.test.tsx`: unused default React import.
- `mobile-navigation-shortcuts.test.ts`: used an invalid feature flag literal instead of a declared `FeatureFlag`.

## Repair

- Import the canonical navigation path helper.
- Guard both focus-trap boundary elements before calling `focus()`.
- Remove the unused React import.
- Use `FEATURE_FLAGS.EXPERIMENTAL_VISUALS` in the fixture.

## Scope and verification

These errors were surfaced by the CI run for the Hub commit, but they are in shared navigation/test code and are not evidence that the new Hub itself caused them. The Hub test suite and the rest of CI were skipped because type-check failed first. The follow-up CI run is the source of truth for whether this repair is complete.
