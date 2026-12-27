# Component passport and extra panel disposition — pass 18

Date: 2026-12-27. Read-only audit; documentation only.

## Sources inspected on main

- `src/component-registry/registry.ts`
- `src/component-registry/selectors.ts`
- `src/component-registry/types.ts`
- `src/route-registry.tsx`
- `src/route-imports.ts`
- `src/routes.tsx`
- Route inventory pass 15

## 1. Component Registry is its own navigation layer

The registry declares exactly eight passports. Each currently has `statuses.menu: 'visible'`. The route layer independently generates a detail route for every passport whose menu status is not hidden:

`/components/{passport.id}`

The passports are:
| Passport ID | Category | Implementation status | Menu status |
|---|---|---|---|
| `stochastic-exclusion-search` | cognitive-research | partially-implemented | visible |
| `role-stochastic-search` | cognitive-research | partially-implemented | visible |
| `concept-blending` | cognitive-tools | partially-implemented | visible |
| `knowledge-gap-discovery` | knowledge-engineering | partially-implemented | visible |
| `enriched-knowledge` | knowledge-engineering | partially-implemented | visible |
| `topic-research-system` | topic-intelligence | partially-implemented | visible |
| `agent-presence-system` | agent-experience | partially-implemented | visible |
| `ai-graph-builder` | cognitive-research | implemented | visible |

Important distinction: `statuses.menu` controls whether the passport detail route is generated. It does not itself establish that the component should become a top-level sidebar entry. The passport detail page and the component's working panel are separate destinations.

## 2. Component-prefixed panel keys

The explicit panel map includes component-prefixed keys that point to the working panels. They are compatibility/identity keys for panel resolution, not canonical passport IDs and not URL paths by themselves.

The corresponding canonical passport IDs are the eight listed above. The panel map also contains canonical panel IDs for some of these components (for example SES, Role Stochastic Search, Knowledge Gap Discovery and AI Graph Builder). Other passports use their component-prefixed key to resolve the panel. Do not create duplicate menu entries from both forms.

The prior pass-17 list of seven prefixed aliases was incomplete: `component-enriched-knowledge` is also present in `PANEL_COMPONENTS`. The corrected count is eight component-prefixed passport panel keys.

## 3. Additional panel keys outside the 281-ID inventory

These keys are present in `PANEL_COMPONENTS`, but are not among the 281 inventory IDs and are not any of the eight component passport IDs:

| Panel key | Component mapping | Current disposition |
|---|---|---|
| `model-distillation` | `DistillationPanelLazy` | Unclassified extra panel; requires reachability/feature-owner audit |
| `deploy` | `DeployPanelLazy` | Unclassified extra panel; requires reachability/feature-owner audit |
| `health-sla` | `HealthSlaPanelLazy` | Unclassified extra panel; requires reachability/feature-owner audit |

The inspected navigation source files do not declare these as ordinary nav item IDs, and the component passport registry does not declare them as passports. Their presence in the panel map alone is insufficient to conclude they are dead, legacy, intentionally hidden, or directly routable. The next code-usage/reachability pass must inspect imports and references across the repository before assigning a final disposition.

## 4. Architecture implications

Keep these concepts distinct in the future manifest:
1. **Feature/panel identity** — stable panel ID and component resolver.
2. **Component passport** — registry identity, status dimensions, evidence and relationships.
3. **Navigation entry** — optional visible placement under one of six workspaces.
4. **URL route** — canonical path and compatibility aliases.

Do not assume a passport creates a top-level navigation item. Do not infer implementation readiness from menu visibility. Do not treat a component-prefixed panel key as a separate feature.

## 5. Corrected findings from pass 17

- The passport count is eight; the pass-15 inventory includes only the Component Registry section entry, not every passport detail route.
- There are eight component-prefixed passport panel keys, not seven.
- The three additional panel keys remain unresolved pending a repository-wide usage/reachability check.
- Passport detail URLs are generated dynamically from the registry and must be included in route tests.

## Next pass — pass 19

Trace all usages and route reachability for `model-distillation`, `deploy`, and `health-sla`; inspect component passport-to-panel resolution for all eight passports; then classify each as canonical panel, passport-only route, compatibility alias, hidden/internal panel, legacy route, or genuinely unreferenced mapping. No runtime changes are authorized by this audit.
