# Pass 74 — Navigation Resolver Test Matrix

**Status:** proposed; all cases NOT RUN. NAV-027 pending. Documentation only.

## Baseline
6 workspaces, 28 tabs, 281 features. Dynamic plugins excluded. Ownership is proposed, not runtime verified.

## Test matrix
| ID | Group | Input | Expected / verification |
|---|---|---|---|
| N74-01 | primary | /components | Engineering / architecture candidate; registered feature identity, not guessed URL |
| N74-02 | deep-link | /diagnostics/memory | Knowledge / memory candidate; direct load |
| N74-03 | nested | /debates/arena | Cognitive Lab / debate-studio candidate |
| N74-04 | redirect | /dashboard | Router redirects to /; resolve destination |
| N74-05 | redirect | /debate-runtime | Router redirects to /debate?mode=runtime; inspect actual query/hash |
| N74-06 | redirect | /debates/live | Router redirects to /debates/arena |
| N74-07 | redirect | /events | Router redirects to /timeline; ownership unresolved |
| N74-08 | passport | /components/{passport.id} | Resolve existing passport; no extra static feature |
| N74-09 | passport | unknown passport ID | No fabricated owner; observe existing fallback |
| N74-10 | plugin | /plugin/{panelId} | Installed plugin resolved dynamically |
| N74-11 | plugin | missing plugin ID | No fabricated static feature; observe existing fallback |
| N74-12 | legacy | /chat-admin | Reachable legacy route; owner unresolved |
| N74-13 | legacy | /timeline | Reachable legacy route; owner unresolved |
| N74-14 | unknown | unregistered path | Existing 404; no inferred owner |
| N74-15 | history | back/forward | Active context follows router location |
| N74-16 | visibility | hidden menu entry | Visibility independent of reachability and readiness |
| N74-17 | url-state | query and hash on direct and redirected routes | Match actual router behavior; no preservation assumption |
| N74-18 | flags | disabled flag or unavailable runtime | Report separately from ownership and visibility |
| N74-19 | inventory | static projection | 6 workspaces, 28 tabs, 281 features; plugins excluded |
| N74-20 | identity | feature/panel/passport IDs | Keep identities distinct; no URL synthesis |

## Test layers
- Unit: pure resolver, identity separation, unknown ownership and independent status fields.
- Integration: actual router matching, redirect destinations, registry and plugin adapters.
- E2E: direct links, browser history, menu active state, query/hash and legacy compatibility.

## Acceptance boundary
Compare against existing router behavior before changing it. Do not assume query/hash survive redirects. No synthetic routes, /search, seventh workspace or last-route persistence. Legacy ownership remains unresolved. Feature flags and runtime availability are independent of menu visibility.

## Verification
No tests, typecheck, lint, build or CI executed. All cases are planned, not passing results. Implementation requires explicit NAV-027 approval.

Inputs: Pass71 inventory, Pass72 ownership review, Pass73 compatibility rules.
