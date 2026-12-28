# Navigation Pass 116 — hierarchical command palette search

Date: 2026-12-28  
Base: `01c2bca50e648afe2f79798c690640ebc05cd365`

## Audit

Both command-palette implementations searched navigation entries primarily by visible item label and ID. The workspace sidebar already supported searching workspace names, tab names, route IDs, and canonical paths, but the command palettes did not carry that hierarchy into their search corpus.

## Change

- Both command palettes now derive navigation entries from the same live workspace projection used by the sidebar.
- Search text includes the visible route label, route ID, canonical path, workspace label, and tab label.
- Result subtitles show the workspace and tab hierarchy.
- Dynamic plugin panels remain in the additional workspace projection and are searchable by their own labels and paths.
- Added focused tests for normalized hierarchical search text.

No route IDs, canonical destinations, or menu ordering were changed.

## Verification

Focused tests were added. No local execution is claimed. GitHub Actions status must be checked for this exact commit.
