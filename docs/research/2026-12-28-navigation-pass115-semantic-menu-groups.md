# Navigation Pass 115 — semantic workspace and tab groups

Date: 2026-12-28  
Base: `73376d991043b55491308873bbe03a15ed68d5a3`

## Audit

The navigation projection already preserves the six-workspace taxonomy and the fixed tab placement snapshot. The visual workspace headings were plain `div` elements, however, and collapsible tab buttons did not identify the content they controlled. Their route lists were conditionally mounted, so assistive technology had no stable target for a collapsed tab.

## Change

- Exposed each workspace as a labelled ARIA group while keeping its visible heading unchanged.
- Exposed each tab's route list as a labelled group.
- Connected each tab toggle to its route list with `aria-controls`.
- Kept the controlled element mounted and used the native `hidden` attribute when collapsed, so the control relationship remains valid.
- Made `aria-expanded` reflect the actual visible state, including search results.
- Added a stable, selector-safe ID helper and focused tests.

No workspace, tab, route, label, or ordering changes were made.

## Verification

Focused helper tests were added. No local test execution is claimed. GitHub Actions must be checked for this exact commit; an absent run is not a passing result.
