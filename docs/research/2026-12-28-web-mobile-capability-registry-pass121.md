# Web/Mobile route capability registry — Pass 121

Date: 2026-12-28
Base commit: a835598ac49eacde11d628ce6cee6423421d3e6c

## Scope

This pass adds the first shared capability contract and a pure, fail-closed resolver. It does not create or claim a public demo build, and it does not yet change route mounting or the application shell.

## Added contract

- Runtime profiles: `local` and `demo`.
- Route requirements: browser, Node process, local filesystem, local host bridge, and provider credentials.
- Demo presentations: interactive mock, read-only, empty state, or local-only information.
- Demo data policy: empty or explicitly synthetic.
- Optional explanation and screenshot reference for local-only routes.

The registry is intentionally empty. No panel has been granted demo execution permission without a dependency and side-effect audit.

## Resolver behavior

- Local profile preserves current operational route behavior, including routes not yet classified.
- Demo profile denies every unclassified route and returns an explanatory local-only information decision.
- Plugin routes are denied by default; an explicit reviewed registry entry is required.
- Demo routes are denied if they require anything beyond browser capability, are marked local-only, or lack an approved empty/synthetic data policy.
- The resolver is pure and has no storage, provider, filesystem, or host-service access.

## Tests added

The focused Vitest suite covers local compatibility, unknown-route denial, reviewed browser-only access, plugin default-deny, host/process/credential requirement denial, local-only presentation, and invalid data policy.

## Integration boundary

This is a foundational contract only. `AppLayout` still initializes local-oriented services and renders the legacy navigation; `AppRoutes` still mounts operational panels. The next implementation must create a separate demo composition root and route fallback before this resolver can be treated as an end-to-end public-demo boundary. The old desktop Sidebar remains untouched.

## Verification

The focused test file is committed but has not been executed in this remote-edit workflow. GitHub Actions results are reported separately and must match this exact commit before being called green.
