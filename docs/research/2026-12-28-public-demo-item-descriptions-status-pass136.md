# Public Demo item descriptions and status audit — Pass 136

Date: 2026-12-28  
Base commit: `e40b9f546f813a748123c90acd715e0dc76193ec`

## Finding

The Demo had complete navigation coverage, but most route cards displayed only a humanized route ID and a generic `Product area` label. The detail view also used one broad notice. That did not distinguish curated public content, disabled extension discovery, generated reasoning techniques and local-only operational panels.

The route registries provide navigation labels and IDs, but do not provide a consistently reviewed public description for all 282 entries. This pass does not manufacture feature-specific claims from IDs.

## Change

Added `src/navigation/demo-item-presentation.ts`, a small allowlist-style presentation classifier:

- `curated-read-only`: the Demo Wiki and curated Component Registry.
- `disabled-placeholder`: the extension catalog placeholder; no plugin discovery or activation.
- `local-only-info`: ordinary product routes and generated techniques; they remain informational previews and do not mount operational panels.

Every item receives a human-readable status and a conservative explanation. The same status is visible on route cards and in the detail preview. The existing capability resolver remains fail-closed and is still shown separately as the route review reason.

## Coverage

A unit test enumerates the complete built Demo navigation (282 unique entries including the plugin placeholder) and asserts that every item has a non-empty status label and explanation. Additional tests verify the three presentation classes.

## Known remaining work

Feature-specific descriptions for all individual routes still require a separate content review against their actual panel behavior. This pass deliberately uses truthful category-level descriptions rather than guessing. Component Registry statuses remain sourced from its curated eight-record public projection.

## Boundaries

No operational panel, provider integration, key storage, local filesystem, desktop bridge, Node process, private data or runtime plugin host is enabled. The legacy desktop Sidebar is unchanged.
