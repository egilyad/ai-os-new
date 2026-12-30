# RivalLabs inventory — 2026-12-30

Baseline: `29f00594e8a3de383ab2743af4d84b6ae7c9205e` (PR #69). Read-only inventory; no services or routes removed.

## Catalog coverage
`src/kernel/services/` contains 19 rivals-prefixed directories: rivals, rivals2–7, rivals9–20. No rivals8 directory was present. `src/data/rivals-catalog.ts` lists only four groups (rivals, rivals2, rivals3, rivals5), 12 entries. This is a curated partial catalog, not a complete service inventory. The catalog uses groupchatService while phase33 registers groupChatService; check consumers before changing identifiers.

## Registration
Registration files phase33–38 and phase40–52 contain rival-related registrations, including business, coding and research services. Registration proves a factory exists, not that a provider is connected or a workflow is functional. Directory names are historical; services may be reusable system capabilities rather than external integrations.

## Sampled implementation findings
- Chemist: optional LLM and knowledge retrieval; offline returns a labelled text fallback, not a generated answer.
- CogTeam: without LLM returns scripted role lines and stores them; with LLM makes one chat call, not independently executing four agents.
- Continue: offline autocomplete and chat return placeholder text; no external Continue runtime demonstrated.
- Codex: returns a proposed diff with applied=false; offline constructs a placeholder diff. Not a Codex CLI integration.
- Gemini CLI: optional LLM chat, fallback echoes input; no CLI execution demonstrated.
- Kilo: fanout uses optional LLM client; offline returns prompt-labelled placeholders. Provider routing and external Kilo integration require verification.

## Navigation
`src/navigation/sidebar-workspaces.ts` reconciles static and available registry entries and preserves unassigned items under additional. No navigation changes made. Six-section menu and route-level coverage still need a separate review.

## Next steps
1. Enumerate all registered services and map each to implementation, UI, tests, external dependencies and fallback behavior.
2. Distinguish local implementations, provider-backed adapters, prototypes, and unavailable features; do not infer readiness from registration.
3. Review user-visible placeholders and add regression tests before changing behavior.
4. Reconcile catalog coverage and identifiers without removing routes or legacy navigation.

This is a partial static review, not runtime verification. No deployment or merge.
