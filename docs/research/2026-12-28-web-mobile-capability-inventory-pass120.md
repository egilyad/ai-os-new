# Web/Mobile capability inventory — Pass 120

Date: 2026-12-28
Base commit: 81aa37be75f48c9ad2c5cde2f021f9a2561678a6

## Audit scope

This pass inspects the current route registry, workspace placement metadata, route rendering, and application shell. It is an architecture inventory, not a claim that a public demo build already exists.

## Verified architecture facts

### Navigation and route coverage

- `src/route-registry.tsx` composes the static navigation catalog from Core, System, Content, and Component Passport sections.
- `getNavigationSections()` adds plugin-contributed panel routes and deduplicates IDs and normalized paths.
- `src/navigation/workspace-placements.ts` contains explicit placement records for the six workspaces and their tabs. The records distinguish static routes, generated techniques, and component passports; workspace entry route IDs are already represented as metadata.
- `src/navigation/sidebar-workspaces.ts` reconciles the static catalog and live plugin contributions into workspace projections, preserving unplaced/plugin entries under Additional.
- `src/routes.tsx` renders static registry routes, component passport detail routes, plugin-contributed routes, and compatibility redirects.
- `WorkspaceHub.tsx` uses the workspace projection and metadata entry route. It is currently rendered within Dashboard; it is not yet a separate application shell.

### Missing capability classification

- `src/types/routing.ts` RouteMeta currently has route identity, label, icon, color, lazy loading, feature flag, experimental/lifecycle status, component passport ID, and optional direct label. It does not declare runtime profile support, host requirements, data policy, demo fallback, or screenshot references.
- The placement model describes where a feature appears, not where it can execute. Placement must not be misused as a Local/Web compatibility signal.
- The route registry currently cannot safely tell a demo build whether a panel is browser-safe, needs Node.js, needs a local host bridge, or needs credentials.
- A lazy React import only postpones module loading; it does not establish that a panel's dependencies are safe for a public demo bundle.

### Current shell is operational/local-oriented

- `src/components/AppLayout.tsx` renders `Sidebar` unconditionally and includes local runtime integrations: settings service, group/key manager, event bus, assistant view service, chat hydration, tool approval layer, ChatDock, and onboarding.
- It also renders the old mobile menu trigger and BottomNav. Hiding only the desktop Sidebar would therefore not satisfy the Web/Mobile-only-new-Hub requirement.
- `src/routes.tsx` imports and mounts the existing panel components directly. A demo profile needs an explicit route-level capability resolver and fallback before these operational panels mount.
- `src/kernel/utils/demo-mode.ts` offers a mock API-key shape, but this helper alone does not isolate provider credentials, local storage, host APIs, or real execution paths.

## Initial capability inventory (evidence-based)

| Surface / group | Current evidence | Web/Mobile demo disposition |
|---|---|---|
| Workspace Hub and route catalog | Registry-driven navigation and placement metadata | Include as the primary demo navigation shell |
| Static panel routes | Mounted from `NAV_SECTIONS`; no runtime-capability field in RouteMeta | Unclassified until dependency and side-effect audit |
| Plugin-contributed panels | Added dynamically through PluginHost | Exclude execution by default; show metadata-only entries unless explicitly reviewed |
| Component passport details | Rendered from component registry passport records | Suitable for read-only catalog view, subject to checking data access |
| Dashboard widgets | Existing DashboardPanel contains operational content and the new Hub | Build a dedicated demo dashboard composition; do not reuse operational dashboard blindly |
| API/provider/key management | App shell reads group/key manager; demo key helper exists | No real key entry or provider execution; synthetic/read-only presentation only |
| Debate and cognitive panels | Present as ordinary static routes; placement alone does not establish Node requirement | Do not label all Debates local-only without inspecting their dependency graph |
| Local host / filesystem / process panels | App shell and services include host-facing integrations | Local-only fallback where a concrete host dependency is confirmed |

## Capability model required next

Each route should receive reviewed capability metadata separate from navigation placement:

- `profiles`: `local`, `demo`, or both.
- `requirements`: browser, Node.js process, local filesystem, local host bridge, provider credential, or other concrete capability.
- `demoPresentation`: `interactive-mock`, `read-only`, `empty-state`, or `local-only-info`.
- `demoDataPolicy`: empty or explicitly synthetic; never real user data.
- `screenshot`: optional repository asset captured from the actual local panel, with review/source notes.
- `reason`: concise explanation for local-only status.

The resolver must fail closed: missing metadata means the demo profile does not mount the operational panel. It should still show the route in the new Hub/navigation catalog with an explanatory screen.

## Security and packaging requirements

- Use a separate demo application composition root; do not initialize operational services in that root.
- Do not ship real user data, API keys, secrets, or credential-entry controls in the public demo bundle.
- Do not treat CSS hiding, disabled buttons, or a mock key object as a security boundary.
- Avoid persistent storage for credential-like fields in demo mode.
- Keep plugin panels disabled by default in demo mode.
- Add automated checks that inspect the demo bundle and assert that local operational adapters and credential flows are not reachable from the demo entry graph.

## Next implementation step

Create the shared capability contract and a fail-closed resolver, then classify a small verified pilot set. Do not make assumptions that all Debates panels require Node.js: inspect their actual imports and runtime service calls first. Once the contract is tested, use it to render local-only information cards and reviewed screenshots across the entire route catalog.

## Verification status

This pass made no application-code changes. It records only facts confirmed from the current source files. The CI run for the base commit was still in progress at the time of this audit; no result is inferred from an unfinished run.
