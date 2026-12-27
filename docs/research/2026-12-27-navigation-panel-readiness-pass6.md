# Navigation migration — pass 6: panel readiness

Static source inspection on main. No runtime tests, no code changes.

## Passport inventory

Source: src/component-registry/registry.ts. Implementation status is independent of menu visibility, lifecycle and documentation status (see types.ts).

| Component | Passport implementation |
|---|---|
| AI Graph Builder | implemented |
| Stochastic Exclusion Search | partially-implemented |
| Role Stochastic Search | partially-implemented |
| Concept Blending | partially-implemented |
| Knowledge Gap Discovery | partially-implemented |
| Enriched Knowledge | partially-implemented |
| Topic Research System | partially-implemented |
| Agent Presence System | partially-implemented |

These are existing passport assertions, not fresh verification. AI Graph Builder is not automatically verified. Partial does not mean stub.

## Source spot checks

- AIGraphBuilderPanel: 812 lines; graph state, source input, auto-expansion preview and undo state. Inspect actual service calls and tests before declaring end-to-end readiness.
- StochasticExclusionSearchPanel: 504 lines; session selection, provider/model controls and execution limits. Passport links SES services, contracts and tests. Partial status retained.
- ConceptBlenderPanel: 515 lines; debate and standalone views, blend generation and deadlock state. Existing implementation, not a placeholder; passport retains partial status.
- PresencePanel: 140 lines; external-store subscription and filters. UI presence alone does not establish end-to-end readiness.

Line counts are source observations, not quality metrics. Other four panels have not been independently inspected in this pass.

## Migration policy

Keep existing routes and component identities. Move navigation presentation only; do not delete, rewrite or mark components verified based on menu placement. Experimental flags are not proof of a stub. Passport-only fallback must be distinguished from a working panel. Runtime plugins require separate inventory.

## Next pass

Inspect panel mappings and service dependencies for remaining navigation entries, record functional / experimental / placeholder / passport-only evidence per entry. Separate unknown from verified. Check duplicate paths and preserve legacy aliases. Verify with targeted tests before changing readiness statuses.
