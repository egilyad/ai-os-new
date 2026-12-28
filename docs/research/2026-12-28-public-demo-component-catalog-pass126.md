# Public Demo component catalog — Pass 126

Date: 2026-12-28  
Base commit: `23b6869e43d9e931cb35ed069f31123607ab711e`

## What changed

Added a Demo-owned, read-only Component Registry catalog for the existing `component-passport` directory entry. It presents eight curated component records with only:
- stable component ID and public name;
- short summary and broad category;
- lifecycle;
- the four independently maintained status dimensions (documentation, repository audit, implementation, menu).

The catalog does not import `component-registry/registry.ts`, selectors, operational Component Registry pages, Kernel services, providers, local storage, host bridge, or network clients. This is intentional: the source passports include engineering notes, source-attachment references, implementation paths, document references and other details that must not be shipped to the public Demo bundle.

## Data boundary

`src/demo-component-catalog.ts` is a manually curated static projection. It is not a live mirror and may only be refreshed after reviewing the source passport fields for public suitability. No purpose text, document links, Wiki slugs, source paths, store IDs, test paths, notes, relations, or user/runtime data are copied.

This is a special Demo informational view, not an operational route capability grant. The general `empty | synthetic` route data policy remains unchanged. All other routes remain fail-closed and show the local-only information screen.

## Tests

Added a focused test for the eight records, exact allowlisted object keys, absence of sensitive/internal reference patterns, and accurate implementation readiness (seven partial, one implemented).

## Safety and navigation

- Existing six workspaces and their navigation placement remain unchanged.
- The component passport directory opens the curated catalog.
- No operational panel is mounted.
- Desktop Sidebar, local routing, and local runtime are untouched.
- Public Demo remains non-operational and contains no real provider calls or credentials.
