# RivalLabs and Rivals navigation inventory

**Audit date:** 2026-12-30  
**Repository baseline inspected:** `main` at `bdd3a118a5dc40a49f3666990743262be206221f`  
**Scope:** static inventory only. No source folders, services, routes, or navigation entries were deleted or moved.

## Verified inventory

The recursive repository tree contains **19** directories under `src/kernel/services/rivals*`:

| Directory | Files | Tests inside directory |
|---|---:|---:|
| rivals | 21 | 7 |
| rivals2 | 10 | 0 |
| rivals3 | 10 | 0 |
| rivals4 | 11 | 0 |
| rivals5 | 10 | 0 |
| rivals6 | 10 | 0 |
| rivals7 | 10 | 0 |
| rivals9 | 4 | 0 |
| rivals10 | 10 | 0 |
| rivals11 | 9 | 0 |
| rivals12 | 10 | 0 |
| rivals13 | 3 | 0 |
| rivals14 | 8 | 0 |
| rivals15 | 10 | 0 |
| rivals16 | 10 | 0 |
| rivals17 | 10 | 0 |
| rivals18 | 10 | 0 |
| rivals19 | 11 | 0 |
| rivals20 | 4 | 1 |
| **Total** | **181** | **8** |

There is no `rivals8` directory in this tree. This is an observed numbering gap, not evidence that a directory should be recreated.

## Three distinct UI surfaces

- **Rival Labs** (`/rival-labs`, `RivalLabsPanel`): an interactive, phase-based probe surface. `rivalLabsConfig.ts` declares phases G–Z and binds cards to lazy service proxies and representative methods. A card can invoke the configured method; this is not merely a static catalog.
- **Rivals Catalog** (`/rivals-catalog`, `RivalsCatalogPanel`): a static searchable catalog backed by `src/data/rivals-catalog.ts`. The current catalog source contains four groups (`rivals`, `rivals2`, `rivals3`, `rivals5`) and twelve service entries. It is therefore not a complete inventory of all 19 service directories.
- **RivalsHub** (`src/components/RivalsHub/RivalsHub.tsx`): an operational UI for autonomy loops, group chats, SOPs, run queue, toolkits, memory blocks and dyads. It has a component test suite, but the inspected navigation/route registries do not register it as a standalone panel. The earlier dead-code audit also records it as an orphan candidate. Keep it intact pending a deliberate product/navigation decision.

## Test and verification observations

- Service-directory-local tests: 7 in `rivals/`, 1 in `rivals20/`, none in the other 17 directories.
- Separate UI tests exist for Rival Labs, Rivals Catalog and RivalsHub.
- The presence or absence of a colocated test does not by itself prove a service is dead, live, safe, or unused. The directory count is a structural inventory, not a runtime health score.
- Rival Labs dynamically dispatches configured method names through service proxies. Each card's configured method and argument mapping should be validated against the actual service contract before treating the card as a reliable end-to-end integration.
- The static catalog's 12 entries must not be described as all services across the 19 directories.

## Navigation status

The route registry and route imports contain separate registered entries for `rival-labs` and `rivals-catalog`; their Wiki pages and navigation labels also exist. No corresponding standalone route registration was found for `RivalsHub` in the inspected route/navigation sources.

## Recommended next audit steps

1. Build a generated, read-only inventory mapping every service file to its exported class/function, DI registration, consumers, tests and route exposure.
2. Compare every Rival Labs card (`key`, service proxy, method, argument mapper) with the target service implementation; classify each as verified, partial, stale or unresolved.
3. Decide whether the static catalog should remain a deliberately small curated index or become a generated complete index. Do not silently label it complete in its current form.
4. Decide the intended status of RivalsHub (standalone panel, embedded sub-view, or archived/orphaned component) before changing navigation.
5. Add focused tests for high-value service contracts and each verified card execution path; do not create empty tests solely to increase coverage.

## Safety and scope decision

**No cleanup or deletion is approved by this inventory.** Preserve all 19 directories, the two registered routes, and RivalsHub until ownership, dependencies, and intended product behavior are established.
