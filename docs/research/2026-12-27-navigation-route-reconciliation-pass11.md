# Navigation audit — pass 11: route/component reconciliation

Date 2026-12-27. Read-only code inspection; documentation only.

## Findings
Compared literal IDs in the three route registries with explicit keys in PANEL_COMPONENTS (src/route-imports.ts). 222 literal unique IDs, 232 explicit component-map keys; dashboard is the only literal ID absent from the map. The map comment says dashboard is handled manually for onNavigate; verify its actual rendering path before treating it as orphan. Counts exclude spread-generated technique navigation, the separately defined component-registry navigation entry, and dynamic plugin panels. This is not a complete runtime reachability test.

Extra explicit map keys relative to the three literal registries: component-registry, component-stochastic-exclusion-search, component-role-stochastic-search, component-concept-blending, component-knowledge-gap-discovery, component-enriched-knowledge, component-topic-research-system, component-agent-presence-system, component-ai-graph-builder, model-distillation, deploy, health-sla. component-registry is registered separately in src/route-registry.tsx. Other extras need reachability checks through component passports and internal links; do not delete.

## Shared component mappings
- presence / component-agent-presence-system
- ai-graph-builder / component-ai-graph-builder
- concept-blender / component-concept-blending
- topic-research / component-topic-research-system
- knowledge-gap-discovery / component-knowledge-gap-discovery
- stochastic-exclusion-search / component-stochastic-exclusion-search
- role-stochastic-search / component-role-stochastic-search
These share the same lazy component reference, not necessarily identical navigation semantics. Preserve aliases and inspect query parameters and callers before canonicalizing.

## Technique library
src/components/TechniquePanels/technique-panels-bundle.tsx exports TECHNIQUE_PANEL_COMPONENTS and TECHNIQUE_NAV_ITEMS. Techniques use a generic TechniquePanel with techniqueId and category P0/P1/P2. Strong candidate for a Cognitive Lab technique library with category filters and direct links to individual techniques, rather than dozens of sidebar items. Preserve each technique ID and lazy loading. Count the generated entries separately; static literal inventory is incomplete.

## Navigation infrastructure
src/route-registry.tsx combines CORE_SECTIONS, SYSTEM_SECTIONS, CONTENT_SECTIONS and a separately defined component passport section. getPluginNavSections adds plugin panels dynamically with plugin:<id> IDs and pluginPanelPath; getNavigationSections filters duplicate IDs and normalized paths. Development guard checks duplicate static IDs. Preserve plugin contributions and the shared sidebar/desktop/navigation graph contract.

## Next implementation design
1. Generate a read-only inventory of all static, spread, special and dynamic routes with component, path, status and owner.
2. Verify dashboard special handling, component passport links, and extra map keys; distinguish hidden but reachable from genuinely orphaned.
3. Resolve ownership ambiguities from pass 10, including model-explorer and graph-studio, by inspecting behavior.
4. Design six parent workspaces with nested tabs, preserving old route IDs, URLs, query parameters, lazy loading, error boundaries and plugin routes.
5. Test route coverage, deep links, duplicate paths, desktop/sidebar parity and plugin registration before switching the default menu.
No runtime changes or tests performed in this pass.
