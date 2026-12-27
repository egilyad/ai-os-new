# Component-backed navigation audit — pass 16

Date: 2026-12-27. Read-only audit; documentation only.

## Evidence inspected

- `src/route-registry-core.ts`
- `src/route-registry-system.ts`
- `src/route-registry-content.ts`
- `src/route-registry.tsx`
- `src/routes.tsx`
- `src/route-imports.ts`

## Confirmed correction

`builder` was provisionally assigned to Engineering based on its label and wrench icon. The actual component map assigns `PANEL_COMPONENTS.builder = CognitiveBuilder`. Its canonical owner is therefore **Cognitive Lab / cognitive-building**, not Engineering / developer-tools. The pass-15 JSON and Markdown ownership map have been corrected.

## Existing placement versus semantic ownership

- `memory` is currently listed in the system diagnostics section and maps to `MemoryPanel`. The proposed canonical owner remains Knowledge / memory; retain a contextual diagnostics link only if the panel's runtime-inspection functions justify it.
- `what-if` and `counterfactual` are currently listed in the diagnostics section but map to `WhatIfPanel` and `CounterfactualPanel`. Their proposed owner is Cognitive Lab / experiments; this is a deliberate semantic move, not a claim about current implementation.
- `sre` is an SRE agent panel, so Agents owns the agent identity/operation surface. Engineering may link to operational diagnostics without taking ownership.
- `model-explorer` maps to `ModelExplorerPanelLazy`; Administration / providers remains the canonical owner.
- `graph-workbench` maps to `GraphWorkbenchPanelLazy`; keep it in Engineering / observability. `graph-studio` and `universal-graph` map to separate components and remain Knowledge / graphs.
- `builder` is distinct from the general workspace builder concept: it is specifically CognitiveBuilder.

## Navigation and route architecture facts

- `src/route-registry.tsx` builds the current canonical navigation from core, system, content, component passport, and runtime plugin sections.
- `src/routes.tsx` renders route elements from `NAV_SECTIONS` and `PANEL_COMPONENTS`; dashboard is rendered separately at `/`.
- Missing component mappings are skipped in route generation unless an item has `componentId`, so ownership classification must not accidentally make an unmapped panel disappear.
- Existing nested aliases, redirects, legacy routes, and plugin routes are separately declared in `src/routes.tsx`; the 281-ID inventory is not a complete inventory of every URL alias or legacy route.
- Plugin panels are contributed at runtime and are not part of the fixed 281-ID count.

## Important coverage caveat

The 281-ID inventory counts the static navigation IDs, generated technique IDs, and component passport entry from pass 14. It does not prove coverage of every key in `PANEL_COMPONENTS`, every passport detail URL, every redirect/legacy route, or every plugin panel. Pass 17 must reconcile those sources separately and report:
1. nav ID without a component or componentId,
2. component-map key without a nav ID (possible orphan or intentionally internal),
3. route alias/redirect without a canonical inventory entry,
4. component passport detail routes,
5. dynamic plugin route and ownership fallback.

## Guardrails

No runtime code was changed. Do not rename/delete IDs, collapse components, or modify routes in this audit. Keep the six-workspace ownership proposal reversible and preserve lazy loading, experimental/status metadata, query strings, aliases, and deep links.
