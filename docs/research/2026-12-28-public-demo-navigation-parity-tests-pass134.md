# Public Demo navigation parity tests — Pass 134

Date: 2026-12-28  
Implementation base: `8966c6cfaa23484c2f6b6a788b38793c4c546620`

## Change

Added `src/navigation/demo-navigation-completeness.test.ts`. The test compares the Demo placement snapshot against the canonical source inventories directly, without importing the aggregate runtime route registry into the Demo application.

It imports the three source registries in the test only:
- `CORE_SECTIONS`
- `SYSTEM_SECTIONS`
- `CONTENT_SECTIONS`

Generated techniques are checked against `TECHNIQUE_NAV_ITEMS`; component passport identities are checked against the live passport selector and the Demo-owned public projection.

## Automated assertions

1. All 222 canonical static route IDs are present in placements exactly once.
2. All 58 generated technique IDs are present exactly once.
3. The component directory placement is exactly `component-registry`.
4. All eight live component passport IDs match the eight curated public Demo records.
5. The Demo exposes the six expected workspaces in stable order.
6. The final Demo navigation contains exactly 282 unique items: 281 fixed placement entries plus the disabled `plugin:catalog` placeholder.

## Security and architecture boundary

The test imports route source modules only as test dependencies. `DemoApp` and `demo-navigation.ts` remain isolated from the operational route aggregator, PluginHost, Kernel, provider adapters and host services. The public component catalog remains an explicit allowlisted projection; full passport objects are not rendered by Demo.

Live plugin routes are intentionally not included. They remain available to the local Desktop runtime and are represented in Demo by a disabled catalog placeholder.

## Verification status

The test and documentation were committed to `main`. A GitHub Actions run is required to establish whether the new assertions pass in CI; this record does not claim a local test execution or a green CI result.
