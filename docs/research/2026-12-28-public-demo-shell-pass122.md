# Public Web/Mobile Demo shell — Pass 122

Date: 2026-12-28
Base commit: 61208ee52a0c70570fadec64b23a4257d34bc350

## Implemented

- Added a dedicated `demo.html` document and `src/demo-main.tsx` entry point.
- Added a separate `DemoApp` that uses only React, Lucide, the static workspace-placement catalog, and the pure route-capability resolver.
- Added a static demo navigation projection from `NAVIGATION_PLACEMENTS`, preserving workspace/tab/item structure without importing the operational route registry or plugin host.
- Added a responsive six-workspace explorer with workspace cards, tab navigation, search, and informational route pages.
- Every route currently resolves to an explanatory non-operational preview because the reviewed capability registry is intentionally empty.
- Added a dedicated warm-paper stylesheet and explicit light theme.
- Configured Vite to build both the existing local application and the separate demo document.

## Isolation properties

The demo entry does not import `main.tsx`, `App.tsx`, `AppLayout`, `AppRoutes`, `kernel/runtime`, `kernel/instances`, provider adapters, local storage services, tool approvals, or the legacy Sidebar. It does not initialize the Kernel, make provider calls, read local files, accept credentials, or mount operational panels.

The existing local application entry and desktop navigation are unchanged. This does not replace or remove the old desktop Sidebar.

## Deliberate limits

This pass is a navigable product explorer, not an operational web port. Individual panels remain informational until each one is separately audited and explicitly granted a safe demo capability. No screenshots are fabricated; screenshot support remains a future per-route content addition.

The placement catalog represents the existing workspace taxonomy. Entries that are not assigned to one of the six workspace placements are not silently invented or misclassified in this pass.

## Tests and verification

Added focused unit tests for the pure navigation projection. The remote GitHub edit workflow does not execute the Vite build or Vitest locally; CI must be checked against this exact commit after push.
