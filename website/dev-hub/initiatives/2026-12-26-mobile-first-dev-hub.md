# Initiative: Mobile-first Dev Hub experience

- Date: 2026-12-26
- Status: researching
- Initiative ID: INIT-2026-0001
- Related components: cross-cutting
- Base commit: 7520e4c7445f26db3959c074c518785ff5160cc6
- Evidence level: E1

## Objective

Make the public SuperAgents OS Dev Hub practical to use on a phone, not merely technically responsive.

## Scope

- Keep the light warm-paper visual system and shared SuperAgents mark.
- Use single-column content layouts on narrow screens.
- Make navigation and filters touch-friendly, with no page-level horizontal overflow.
- Keep text readable, links easy to tap, and metadata wrapped rather than clipped.
- Preserve the desktop layout and existing public routes.
- Apply the same mobile rules to the initiative registry and future Dev Hub sections.

## Acceptance criteria

- At 360px viewport width, the page has no horizontal page overflow.
- Main content, cards and controls fit the viewport.
- Interactive controls have comfortable touch targets (approximately 44px minimum height).
- Search and filters remain usable on narrow screens.
- Desktop layout remains multi-column where space permits.
- Mobile checks are recorded separately from desktop checks.

## Current evidence

- Existing Dev Hub landing page uses a horizontal scrolling navigation row below 900px.
- Existing Component Status page already switches cards and record feed to one column below 700px, but the compact navigation row can still become crowded.
- This initiative creates a dedicated, searchable public register so scope, status and acceptance criteria remain visible.

## Validation

Initial source inspection only. No device/browser runtime test has been performed yet.

## Follow-up

1. Add the public initiative register and link it from the Dev Hub landing page.
2. Validate responsive behavior at 360px, 390px and desktop widths.
3. Apply any shared mobile fixes discovered to the landing page, component status and records pages.
