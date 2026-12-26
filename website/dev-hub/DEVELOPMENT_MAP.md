# SuperAgents OS — Current Development Map

> Public working map. Updated: 2026-12-26. The canonical component statuses live in `src/component-registry/registry.ts`; the Dev Hub JSON is a read-only publishing snapshot.

## Current focus

1. **Component Registry integrity** — keep each passport's documentation, repository audit, implementation and menu status independent. Never mark a component verified without passing its declared checks.
2. **Close existing components in place** — continue SES, Role Stochastic Search, Concept Blending, KGD, EK, Topic Research System and Agent Presence System from their current implementation seams. Do not scaffold duplicates.
3. **Cognitive differentiation** — make identity boundaries, role activation, evidence provenance, memory and multi-agent coordination observable and testable rather than merely adding more chat surfaces.
4. **Browser capability** — consolidate browser session lifecycle, approval gates, live takeover and provenance within the Assistant runtime.
5. **Release reliability** — keep CI focused on code, types, tests, security and build output. Generated Wiki mirrors are documentation artifacts, not a substitute for code validation.

## Component status snapshot

| Component | Implementation | Documentation | Repository audit | Menu |
|---|---|---|---|---|
| SES | Partially implemented | Draft | Completed | Visible |
| Role Stochastic Search | Partially implemented | Draft | Completed | Visible |
| Concept Blending | Partially implemented | Draft | Completed | Visible |
| Knowledge Gap Discovery | Partially implemented | Draft | Completed | Visible |
| Enriched Knowledge | Partially implemented | Draft | Completed | Visible |
| Topic Research System | Partially implemented | Research | Completed | Visible |
| Agent Presence System | Partially implemented | Research | Completed | Visible |
| AI Graph Builder | Implemented | Spec ready | Completed | Visible |

These values are a snapshot of the canonical registry at the date above, not a claim that all end-to-end acceptance checks have passed.

## Evidence model

The public Component Registry now exposes direct links to each passport's panel source and representative tests; linked repository-audit documents are shown where the passport contains them. The canonical passport in `src/component-registry/registry.ts` remains authoritative and contains the complete `testPaths` list. The public `website/dev-hub/data/components.json` is a display snapshot, not an independent source of truth.

A status change must be backed by a concrete artifact: source path, focused test, integration/E2E run, CI run, or a dated audit record. A panel link proves that a UI entry point exists; it does not by itself prove end-to-end completion. A unit test proves only the behavior covered by that test. Keep implementation, documentation, repository-audit and menu statuses independent.

## Operating rules

- Work directly on `main` after the consolidated integration.
- One task should have a clear scope, evidence, tests and a documentation update.
- Update the component passport when implementation evidence changes.
- Keep public progress factual: distinguish proposed, partially implemented, implemented and verified.
- Do not turn historical roadmap recommendations into current facts without checking the code.
- Keep secrets out of the public repository: API keys, access tokens, passwords and private credentials must never be committed.

## Useful entry points

- [Component Registry source](../../src/component-registry/registry.ts)
- [Component Registry types](../../src/component-registry/types.ts)
- [Roadmap index](../roadmaps/ROADMAP_00_INDEX.md)
- [Project Wiki source](../wiki/README.md)
- [GitHub Actions](https://github.com/egilyad/ai-os-new/actions)
