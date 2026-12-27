# Pass 73 — Route Context Resolution & Navigation Compatibility Rules

**Status:** proposal only. NAV-027 not approved. No runtime changes.

## Baseline
6 workspaces, 28 tabs, 281 features. Plugins remain dynamic and outside the static inventory. Pass71 owns the proposed placement map; Pass72 records source discrepancies and nested route candidates.

## Resolution contract
The router location is authoritative. Project a read-only context: pathname, search, hash, route kind, optional feature/workspace/tab/panel/passport/plugin IDs, and diagnostics. Missing ownership is null, not guessed. IDs are not URLs. Keep feature, panel and passport identities distinct.

## Resolution rules
- **primary:** Resolve registered route using router matching semantics; project feature ownership from descriptor.
- **redirect:** Let router perform existing redirect; resolve resulting location. Record source separately only if observed.
- **nested:** Use explicit Pass72 route-to-panel mapping; ambiguous ownership remains unresolved.
- **passport:** Resolve passport ID through passport registry; do not treat detail as a new feature.
- **plugin:** Resolve dynamic panel ID through plugin registry; missing plugin remains unavailable.
- **legacy:** Keep chat-admin and timeline reachable; ownership unresolved pending decision.
- **unknown:** Use existing not-found behavior; never infer ownership from path prefix.

## Compatibility
Use actual router matching and redirects, not prefix heuristics. Resolve the final location after a redirect; do not independently navigate from the menu resolver. Existing redirect query/hash behavior must be checked, not assumed preserved. Browser history remains router-owned. No new aliases, /search, seventh workspace or last-route persistence.

Visibility, reachability, readiness, feature flags and runtime availability are independent. A hidden menu entry does not imply an inaccessible route. Plugin resolution is dynamic; a missing plugin is not a static feature.

## Unresolved
Ownership of /chat-admin and /timeline remains open. /events redirects to /timeline. /components is the registered component-registry path; /component-registry is not an established alias. Nested ownership candidates are in Pass72, not proof of runtime equivalence.

## Verification plan (not executed)
- Primary route and direct deep link
- Redirect including /debate-runtime?mode=runtime
- Nested /diagnostics/memory ownership
- Passport detail and unknown passport
- Installed and missing plugin
- Legacy /timeline and /chat-admin
- Unknown path and browser back/forward
- Query/hash and redirect behavior

## Boundary
Documentation only. No tests, typecheck, lint, build, CI or E2E run. Implementation requires explicit NAV-027 approval.
