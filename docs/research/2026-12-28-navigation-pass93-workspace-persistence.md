# Navigation Pass 93 — Workspace Integration and Persistence

Date: 2026-12-28  
Branch: `main`

## Architecture verified

The six workspace headings are navigation groupings, not independent routes. Navigation happens through their 28 tabs and the existing route items. This keeps the canonical React Router paths unchanged.

The six workspace IDs are:
- `workspace`
- `cognitive-lab`
- `agents`
- `knowledge`
- `engineering`
- `administration`

All six have English and Russian labels. The 28 tab IDs also have both translations.

## Persistence

The sidebar persists pinned route IDs under `mavis:sidebar:pinned` and collapsed tab IDs under `mavis:collapsedSections`. Since tab IDs include the workspace ID, collapsed state is distinct across workspaces.

Hardened the storage readers so malformed JSON, incompatible object-shaped values, and non-string array entries cannot leak into React state. Invalid values now safely fall back to an empty list/set.

## Automated coverage added

- Persistence round-trip for pinned entries.
- Persistence round-trip for collapsed tabs across all six workspaces.
- Recovery from malformed/incompatible stored values.
- Filtering of invalid non-string values.
- Six workspace IDs and localized labels.
- 28 translated tab placements.
- Every canonical route appears exactly once in the rendered workspace projection.

## Scope

No new workspace routes were introduced. No navigation route, feature flag, plugin registration, or kernel behavior was changed.
