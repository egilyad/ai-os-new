# Public Demo Wiki — Pass 127

Date: 2026-12-28  
Base commit: `196b81eb76a4f2998c86f4589e57476b410bd38c`

## Audit findings

The operational Wiki is not safe to mount in the public Demo:
- `WikiPanel.tsx` imports `NAV_SECTIONS` from the runtime route registry.
- It merges the static corpus with user-authored articles and exposes an article editor.
- `wiki-user-articles.ts` reads and writes `localStorage`.
- `wiki-catalog.ts` imports generated inventories, route maps, development history and system metadata.
- The full corpus contains implementation paths, operational setup instructions, internal audit details and generated repository inventories.

## Implementation

Added a separate Demo-owned Wiki corpus in `src/demo-wiki.ts` with six short, explanatory articles:
- product overview;
- six workspaces;
- cognitive processes;
- agent identities and roles;
- knowledge and provenance;
- public Demo boundary.

The Demo Wiki supports local in-memory search and article selection. It has no editor, persistence, runtime imports, generated catalog imports, provider connections or local data access. The existing Wiki route remains visible and opens this read-only public presentation.

## Tests

Added focused tests for corpus presence, unique IDs, content search, empty-query behavior and absence of runtime-path/credential/local-storage markers.

## Safety boundary

This is a curated public explainer, not a mirror of the operational Wiki and not a copy of user-authored content. The operational Wiki and desktop navigation remain unchanged. The Demo remains non-operational.
