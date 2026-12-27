# Pass72 — Navigation Descriptor Contract & Ownership Review

**Status:** documentation proposal only; runtime not approved.

## Registry discrepancy resolved at source level
`src/route-registry.tsx:12–24` declares feature `component-registry` at `/components`. Pass56's `/component-registry` is not supported by that declaration. No redirect/alias for the latter was established. Retain both historical values in Pass71; use the registered path as the candidate for the descriptor, pending runtime verification. Engineering → architecture remains the proposed presentation owner.

## Descriptor contract
- Feature identity, workspace/tab placement, registered path, panel binding and optional passport identity are separate fields.
- Read-only projection from specialized registries; no mutable mega-registry.
- Route compatibility records are separate from feature rows. Router location is authoritative.
- No URL derivation from IDs. Preserve existing redirects and query/hash behavior; verify actual behavior before cutover.
- Unknown routes do not acquire guessed ownership. Dynamic plugins remain outside the static inventory.

## Nested route context candidates
Panel targets below are read from `src/routes.tsx`; ownership is proposed from Pass71, not runtime-verified.
| Route | Panel target | Candidate workspace / tab |
|---|---|---|
| `/debates/arena` | `debate` | cognitive-lab / debate-studio |
| `/debates/replay` | `debate-replay` | cognitive-lab / debate-studio |
| `/debates/tournament` | `debate-tournament` | cognitive-lab / debate-studio |
| `/debates/history` | `debate-history` | cognitive-lab / debate-studio |
| `/debates/analysis` | `debate-analysis` | cognitive-lab / debate-studio |
| `/debates/graph` | `argument-graph` | cognitive-lab / debate-studio |
| `/debates/topics` | `topics` | cognitive-lab / debate-studio |
| `/diagnostics/logs` | `logs` | engineering / observability |
| `/diagnostics/health` | `health` | engineering / observability |
| `/diagnostics/system` | `system-health` | engineering / observability |
| `/diagnostics/traces` | `debugger` | engineering / observability |
| `/diagnostics/memory` | `memory` | knowledge / memory |
| `/diagnostics/aquarium` | `aquarium` | workspace / work |
| `/services/keys` | `keys` | administration / providers |
| `/services/groups` | `groups` | administration / providers |
| `/services/connectors` | `connectors` | administration / integrations |
| `/services/mcp` | `mcp` | administration / integrations |

## Legacy and redirects
`/chat-admin` and `/timeline` are direct legacy routes; ownership remains unresolved. Do not infer it from path prefixes.
- `/dashboard` → `/`
- `/events` → `/timeline`
- `/message-search` → `/chat`
- `/chat-export` → `/chat`
- `/debate-runtime` → `/debate?mode=runtime`
- `/topic-suggester` → `/topics`
- `/debates/live` → `/debates/arena`

Passport detail routes remain separate from the catalogue entry and canonical features. Plugin routes remain dynamic. Eight passports do not add eight features.

## Boundaries and verification
Pass71 inventory remains 281 features, 28 tabs, six workspaces. The table is a proposed context mapping, not proof of equivalent behavior between panels or routes. No runtime source changes; no tests, typecheck, lint, build, CI or E2E run. NAV-027 remains not approved.

Inputs: Pass71 JSON `d4c60fec024c58b53c39c46afc05a909f31c4478`; routes `e9ebeb242f6faed2dbd51ffbd69b9d25f046216d`; registry `d1aff5fb6c2a7ac749920502ee5b9e404c4d6cf9`.
