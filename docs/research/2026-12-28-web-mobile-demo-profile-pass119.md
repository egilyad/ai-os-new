# Web/Mobile demo profile architecture audit — Pass 119

Date: 2026-12-28
Base commit: c7a3e372fa0272b7089e63ebec18cf9bc7f61975

## Product decision

SuperAgents OS has two presentation/runtime profiles:

- **Local Desktop** is the only operational profile. It owns real user data, provider credentials, local Node.js processes, filesystem access, host integrations, and real execution.
- **Web/Mobile Demo** is a public, demonstration-only view of the whole OS. It may use empty states or clearly labeled synthetic demo data. It must never load, accept, persist, or transmit real API keys, credentials, or local working data. It exists for exploring the product, navigation, planning, and demonstrating UI.

This does not require cloud synchronization, a production backend, or a second independent product implementation.

## Navigation policy

- Local Desktop keeps both the new Workspace Hub and the legacy Sidebar until the user has practically checked the new navigation on their computer and explicitly approves removal.
- Web/Mobile uses only the new Workspace Hub. The legacy Sidebar and its mobile drawer must not be rendered in this profile.
- All six workspaces and their route catalog remain discoverable in Web/Mobile.
- A panel that requires a local host capability remains visible, but opens an informative local-only screen with requirements and a verified screenshot of the actual local panel. A screenshot is a reference, not an interactive implementation.

## Current code findings

1. `src/components/AppLayout.tsx` currently imports and renders `Sidebar` unconditionally. It also renders the legacy `MobileMenuTrigger` and `BottomNav`; therefore the current responsive shell is not yet the requested Web/Mobile navigation.
2. The same AppLayout imports local runtime services and host-facing layers (settings, group/key manager, event bus, assistant view service, tool approval, ChatDock, onboarding, and command palette). Merely hiding Sidebar is insufficient to create a safe demo profile.
3. `src/kernel/utils/demo-mode.ts` provides a mock API-key helper, but this is not a complete isolation boundary. A demo key object must not be treated as proof that real key-management or provider execution paths are unreachable.
4. `src/components/DashboardPanel/WorkspaceHub.tsx` is the current six-workspace entry surface. It can be reused as the Web/Mobile navigation foundation, but it currently sits inside the existing Dashboard rather than acting as a distinct application shell.
5. Vite currently builds one app profile by default. The existing build configuration does not yet establish a separate demo-only entry/runtime boundary.

## Required architecture before enabling public Web/Mobile

- Introduce an explicit build-time runtime profile (for example `local` and `demo`), with a fail-closed default for public deployment.
- Make the demo shell a separate composition boundary. Do not initialize local key managers, host bridges, secret stores, local process adapters, or operational tool-approval flows in demo mode.
- Use the same route/workspace registry, but resolve panel availability through shared capability metadata rather than scattered device checks or panel-name lists.
- Define capability metadata for each panel: supported profiles, required capabilities, Web fallback type, explanatory copy, and optional reviewed screenshot asset.
- In demo mode, provider/key settings must be absent or read-only synthetic examples. No real credential input, local storage of credentials, provider calls, or secrets in the client bundle.
- Keep demo data explicitly synthetic and visually labeled. Empty state is preferable where synthetic data could be mistaken for real project state.
- Responsive behavior must be designed for phone and tablet widths, not merely shrink the desktop shell.

## Safe implementation sequence

1. Inventory runtime imports and classify panels by actual dependencies; do not assume Debates or any other panel is local-only without evidence.
2. Define and test capability metadata against the existing route registry.
3. Build a dedicated demo shell using the new Hub and shared route registry, without importing the local operational shell.
4. Add local-only information screens and screenshot references for panels whose dependencies are verified.
5. Add a dedicated public demo build/deployment configuration and tests that assert secrets, key-entry controls, and local host adapters are absent.
6. Validate Desktop separately: both menus remain available until the user's explicit approval to remove the old one.

## Verification status

At the time of this audit, the GitHub Actions run for base commit `c7a3e372fa0272b7089e63ebec18cf9bc7f61975` reports Type-check & Lint, Build, Unit Tests, Browser Sidecar, Security Audit, Presence, Dependency Graph, and Coverage as successful. One sharded job, `Full Unit Tests (components-a)`, failed. The available job summary did not expose the failing test output, so the cause remains unclassified and must not be guessed.

This document records the architecture and verified code findings only. It does not claim that a Web/Mobile demo build has been implemented.
