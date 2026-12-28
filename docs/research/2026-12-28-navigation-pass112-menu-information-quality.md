# Navigation Pass 112 — main-menu information quality

Date: 2026-12-28  
Base: `132e165b7c024bb780daf2e3bf3a6d783707e6e7`

## Audit

The six-workspace / 28-tab hierarchy is complete and its labels are present in English and Russian. The placement snapshot contains 281 records: 222 static routes, 58 generated technique entries, and one component-registry directory entry.

The largest navigation tabs are concentrated in the Cognitive Lab and Engineering workspaces:

| Workspace / tab | Entries |
| --- | ---: |
| Cognitive Lab / Technique library | 58 generated techniques |
| Cognitive Lab / Reasoning and epistemics | 30 |
| Cognitive Lab / Research and discovery | 21 |
| Cognitive Lab / Debates and synthesis | 17 |
| Engineering / Observability | 17 |

The sidebar already supports collapsing tabs and persists the user's selection. However, a fresh install initialized the collapsed-tab preference as an empty set, expanding all five large catalogs immediately. This made the initial menu unnecessarily long despite the existing grouping.

## Change

- Added first-run defaults that collapse the five largest navigation tabs.
- Preserved the existing preference contract: once a user has an explicit stored value (including an empty set), it takes precedence over defaults.
- Kept every route reachable; users can expand any tab and search/navigation behavior is unchanged.
- Added tests for fresh-install defaults and explicit user override, while retaining existing persistence and malformed-storage coverage.

## Scope and non-goals

No routes, workspace ownership, labels, URLs, feature flags, or mobile shortcut order were changed. This pass reduces initial visual density without hiding capabilities or making speculative information-architecture renames.

## Verification

Source-level tests were added but were not run in a local checkout. GitHub Actions status must be checked against the resulting commit; absence of a workflow run is not evidence of a passing test.
