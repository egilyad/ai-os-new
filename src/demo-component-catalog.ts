export type DemoComponentStatus = 'missing' | 'research' | 'draft' | 'spec-ready' | 'approved' | 'superseded' | 'not-started' | 'in-progress' | 'completed' | 'stale' | 'planned' | 'partially-implemented' | 'implemented' | 'verified' | 'blocked' | 'hidden' | 'visible';

export interface DemoComponentRecord {
    id: string;
    name: string;
    summary: string;
    category: string;
    lifecycle: 'proposed' | 'active' | 'paused' | 'deprecated';
    statuses: {
        documentation: DemoComponentStatus;
        repositoryAudit: DemoComponentStatus;
        implementation: DemoComponentStatus;
        menu: DemoComponentStatus;
    };
}

/**
 * Curated public projection. Keep this file independent from component-registry/registry:
 * importing the full passports would ship internal notes, document references and source paths.
 * Refresh entries only after reviewing the source passport for public-safe fields.
 */
export const DEMO_COMPONENT_CATALOG: readonly DemoComponentRecord[] = [
    { id: 'stochastic-exclusion-search', name: 'Stochastic Exclusion Search (SES)', summary: 'Sequential search that excludes concepts already captured in persisted prior results.', category: 'Cognitive research', lifecycle: 'proposed', statuses: { documentation: 'draft', repositoryAudit: 'completed', implementation: 'partially-implemented', menu: 'visible' } },
    { id: 'role-stochastic-search', name: 'Role Stochastic Search', summary: 'Stochastic search workflow operating over the existing role system.', category: 'Cognitive research', lifecycle: 'proposed', statuses: { documentation: 'draft', repositoryAudit: 'completed', implementation: 'partially-implemented', menu: 'visible' } },
    { id: 'concept-blending', name: 'Concept Blending', summary: 'Combines concepts into candidate blends and supports their evaluation.', category: 'Cognitive tools', lifecycle: 'active', statuses: { documentation: 'draft', repositoryAudit: 'completed', implementation: 'partially-implemented', menu: 'visible' } },
    { id: 'knowledge-gap-discovery', name: 'Knowledge Gap Discovery (KGD)', summary: 'Diagnoses coverage gaps in an existing knowledge corpus.', category: 'Knowledge engineering', lifecycle: 'proposed', statuses: { documentation: 'draft', repositoryAudit: 'completed', implementation: 'partially-implemented', menu: 'visible' } },
    { id: 'enriched-knowledge', name: 'Enriched Knowledge (EK)', summary: 'Performs directed enrichment of user-approved knowledge gaps.', category: 'Knowledge engineering', lifecycle: 'proposed', statuses: { documentation: 'draft', repositoryAudit: 'completed', implementation: 'partially-implemented', menu: 'visible' } },
    { id: 'topic-research-system', name: 'Topic Research System', summary: 'Structured topic research using profiling, question grids, and coverage analysis.', category: 'Topic intelligence', lifecycle: 'proposed', statuses: { documentation: 'research', repositoryAudit: 'completed', implementation: 'partially-implemented', menu: 'visible' } },
    { id: 'agent-presence-system', name: 'Agent Presence System', summary: 'Models agent availability and presence lifecycle across the OS.', category: 'Agent experience', lifecycle: 'proposed', statuses: { documentation: 'research', repositoryAudit: 'completed', implementation: 'partially-implemented', menu: 'visible' } },
    { id: 'ai-graph-builder', name: 'AI Graph Builder', summary: 'Builds and extends user-owned knowledge and mind-map graphs through an AI chat and visual canvas.', category: 'Knowledge engineering', lifecycle: 'active', statuses: { documentation: 'spec-ready', repositoryAudit: 'completed', implementation: 'implemented', menu: 'visible' } },
];
