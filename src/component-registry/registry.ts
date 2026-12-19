import type { ComponentPassport } from './types';

/**
 * Canonical list of component passports.
 *
 * Keep this registry limited to component identity, relationships, evidence
 * references, and lifecycle statuses. Route metadata remains in route-registry;
 * Wiki document metadata remains in the documentation catalog.
 *
 * Initial entries are deliberately conservative: unverified Wiki slugs and
 * source paths are omitted rather than guessed. Reconcile document metadata
 * against the source specifications before marking documentation approved.
 */
export const COMPONENT_REGISTRY: Readonly<Record<string, ComponentPassport>> = {
  'stochastic-exclusion-search': {
    id: 'stochastic-exclusion-search',
    name: 'Stochastic Exclusion Search (SES)',
    summary: 'Sequential search that excludes concepts already captured in persisted prior results.',
    purpose:
      'Explore candidate ideas across repeated model runs while accumulating exclusions only from results that were actually persisted. The exact behavior and boundaries must be reconciled with the engineering specification.',
    category: 'cognitive-research',
    lifecycle: 'proposed',
    statuses: {
      documentation: 'draft',
      repositoryAudit: 'in-progress',
      implementation: 'planned',
      menu: 'planned',
    },
    documents: [
      {
        id: 'ses-engineering-spec',
        kind: 'engineering-spec',
        title: 'STOCHASTIC_EXCLUSION_SEARCH_ENGINEERING_SPEC_RU.md',
        language: 'ru',
        status: 'draft',
        isPrimary: true,
        notes: 'Source filename known from the supplied document set; Wiki mapping not yet verified.',
      },
    ],
    relations: [],
    implementation: {},
    tags: ['stochastic-search', 'novelty', 'exclusion'],
    notes: [
      'Existing Stochastic Search is related infrastructure, not proof that persisted-result exclusion is implemented.',
      'Confirm the exact exclusion and novelty-gate contracts against the complete specification.',
    ],
  },

  'role-stochastic-search': {
    id: 'role-stochastic-search',
    name: 'Role Stochastic Search',
    summary: 'Stochastic search workflow operating over the existing role system.',
    purpose:
      'Use role configurations as a search dimension while preserving the existing role library and role infrastructure. This passport represents a distinct capability, not a replacement for the Roles panel.',
    category: 'cognitive-research',
    lifecycle: 'proposed',
    statuses: {
      documentation: 'draft',
      repositoryAudit: 'in-progress',
      implementation: 'planned',
      menu: 'planned',
    },
    documents: [
      {
        id: 'role-stochastic-search-spec',
        kind: 'engineering-spec',
        title: 'ROLE_STOCHASTIC_SEARCH_ENGINEERING_SPEC_RU.md',
        language: 'ru',
        status: 'draft',
        isPrimary: true,
        notes: 'Source filename known from the supplied document set; Wiki mapping not yet verified.',
      },
    ],
    relations: [],
    implementation: {},
    tags: ['roles', 'stochastic-search'],
    notes: [
      'Existing role infrastructure should be reused; do not create a duplicate role library.',
      'The final panel-versus-feature placement remains subject to specification review.',
    ],
  },

  'concept-blending': {
    id: 'concept-blending',
    name: 'Concept Blending',
    summary: 'Combines concepts into candidate blends and supports their evaluation.',
    purpose:
      'Provide a reusable concept-blending capability integrated with the existing SuperAgents OS component architecture. The current repository already contains a ConceptBlenderPanel; this registry entry must not create a duplicate panel or service.',
    category: 'cognitive-tools',
    lifecycle: 'active',
    statuses: {
      documentation: 'draft',
      repositoryAudit: 'in-progress',
      implementation: 'partially-implemented',
      menu: 'visible',
    },
    documents: [
      {
        id: 'concept-blending-implementation-spec',
        kind: 'implementation-spec',
        title: 'CONCEPT_BLENDING_IMPLEMENTATION_SPEC_RU.md',
        language: 'ru',
        status: 'draft',
        isPrimary: true,
        notes: 'Draft implementation specification; reconcile acceptance criteria with current code.',
      },
      {
        id: 'concept-blending-repository-audit',
        kind: 'repository-audit',
        title: 'CONCEPT_BLENDING_REPOSITORY_AUDIT_RU.md',
        language: 'ru',
        status: 'draft',
        notes: 'The supplied audit predates the current repository review and must be refreshed.',
      },
    ],
    relations: [],
    implementation: {
      panelId: 'concept-blender',
      panelPath: 'src/components/ConceptBlenderPanel/ConceptBlenderPanel.tsx',
    },
    tags: ['concepts', 'creativity', 'blending'],
    notes: [
      'Panel presence is confirmed; complete specification-level parity and test coverage are not yet verified.',
      'The panel ID and service/test references must be checked against the current route and service registries before adding further links.',
    ],
  },

  'knowledge-gap-discovery': {
    id: 'knowledge-gap-discovery',
    name: 'Knowledge Gap Discovery (KGD)',
    summary: 'Diagnoses coverage gaps in an existing knowledge corpus.',
    purpose:
      'Analyze the available corpus, construct a coverage view, and identify evidence-backed knowledge gaps. KGD is a diagnostic capability; it is not ordinary retrieval and does not generate answers to fill gaps.',
    category: 'knowledge-engineering',
    lifecycle: 'proposed',
    statuses: {
      documentation: 'draft',
      repositoryAudit: 'in-progress',
      implementation: 'planned',
      menu: 'planned',
    },
    documents: [
      {
        id: 'kgd-engineering-spec',
        kind: 'engineering-spec',
        title: 'KNOWLEDGE_GAP_DISCOVERY_ENRICHED_KNOWLEDGE_ENGINEERING_SPEC_RU.md',
        language: 'ru',
        status: 'draft',
        isPrimary: true,
        notes: 'Umbrella specification filename from the supplied document set.',
      },
      {
        id: 'kgd-architecture',
        kind: 'architecture',
        title: 'KGD_EK_ARCHITECTURE.md',
        language: 'en',
        status: 'draft',
      },
      {
        id: 'kgd-coverage',
        kind: 'coverage',
        title: 'KGD_EK_COVERAGE_AND_COMPLETENESS.md',
        language: 'en',
        status: 'draft',
      },
      {
        id: 'kgd-data-model',
        kind: 'data-model',
        title: 'KGD_EK_DATA_MODEL.md',
        language: 'en',
        status: 'draft',
      },
    ],
    relations: [
      {
        targetId: 'enriched-knowledge',
        kind: 'related-to',
        reason: 'KGD identifies and validates gaps that EK may subsequently enrich.',
      },
    ],
    implementation: {},
    tags: ['knowledge', 'coverage', 'gap-analysis'],
    notes: [
      'Do not equate existing KnowledgePanel or generic coverage documentation with an operational KGD implementation.',
      'Keep KGD read/diagnostic responsibilities separate from EK enrichment writes.',
    ],
  },

  'enriched-knowledge': {
    id: 'enriched-knowledge',
    name: 'Enriched Knowledge (EK)',
    summary: 'Performs directed enrichment of user-approved knowledge gaps.',
    purpose:
      'Retrieve and enrich knowledge for explicitly approved gaps, retaining source provenance, trust information, and contradiction signals. Enrichment must preserve the user approval gate described in the source specifications.',
    category: 'knowledge-engineering',
    lifecycle: 'proposed',
    statuses: {
      documentation: 'draft',
      repositoryAudit: 'in-progress',
      implementation: 'planned',
      menu: 'planned',
    },
    documents: [
      {
        id: 'ek-engineering-spec',
        kind: 'engineering-spec',
        title: 'KNOWLEDGE_GAP_DISCOVERY_ENRICHED_KNOWLEDGE_ENGINEERING_SPEC_RU.md',
        language: 'ru',
        status: 'draft',
        isPrimary: true,
      },
      {
        id: 'ek-implementation-spec',
        kind: 'implementation-spec',
        title: 'KGD_EK_IMPLEMENTATION_SPEC.md',
        language: 'en',
        status: 'draft',
      },
      {
        id: 'ek-events-contracts',
        kind: 'events-contracts',
        title: 'KGD_EK_EVENTS_AND_CONTRACTS.md',
        language: 'en',
        status: 'draft',
      },
      {
        id: 'ek-execution-plan',
        kind: 'execution-plan',
        title: 'KGD_EK_EXECUTION_PLAN.md',
        language: 'en',
        status: 'draft',
      },
      {
        id: 'ek-testing-spec',
        kind: 'testing-spec',
        title: 'KGD_EK_TESTING_SPEC.md',
        language: 'en',
        status: 'draft',
      },
      {
        id: 'ek-open-questions',
        kind: 'open-questions',
        title: 'KGD_EK_OPEN_QUESTIONS.md',
        language: 'en',
        status: 'draft',
      },
    ],
    relations: [
      {
        targetId: 'knowledge-gap-discovery',
        kind: 'uses',
        reason: 'EK consumes approved gaps discovered and validated by KGD.',
      },
    ],
    implementation: {},
    tags: ['knowledge', 'retrieval', 'enrichment'],
    notes: [
      'Do not implement as a generic web search or an automatic unreviewed corpus writer.',
      'The shared orchestration contract and exact approval boundary must be checked against all source documents.',
    ],
  },

  'topic-research-system': {
    id: 'topic-research-system',
    name: 'Topic Research System',
    summary: 'Structured topic research using profiling, question grids, and coverage analysis.',
    purpose:
      'Coordinate Topic Profiler, Question Grid Runner, and Coverage Matrix as a topic-research workflow. This is distinct from Topic Graph, which represents topic relationships.',
    category: 'topic-intelligence',
    lifecycle: 'proposed',
    statuses: {
      documentation: 'research',
      repositoryAudit: 'in-progress',
      implementation: 'planned',
      menu: 'planned',
    },
    documents: [
      {
        id: 'topic-research-prespec',
        kind: 'research',
        title: 'TOPIC_RESEARCH_SYSTEM_PRE_SPEC_RU.md',
        language: 'ru',
        status: 'research',
        isPrimary: true,
      },
      {
        id: 'topic-profiler-audit',
        kind: 'repository-audit',
        title: 'TOPIC_PROFILER_REPOSITORY_AUDIT_RU.md',
        language: 'ru',
        status: 'draft',
      },
      {
        id: 'question-grid-coverage-research',
        kind: 'research',
        title: 'QUESTION_GRID_COVERAGE_RESEARCH_RU.md',
        language: 'ru',
        status: 'research',
      },
    ],
    relations: [],
    implementation: {},
    tags: ['topics', 'research', 'question-grid', 'coverage'],
    notes: [
      'Existing Topic Graph and Topic Suggester are adjacent infrastructure, not proof that the complete Topic Research workflow exists.',
      'The audit document must be checked to distinguish corpus analysis from source-code audit.',
    ],
  },

  'agent-presence-system': {
    id: 'agent-presence-system',
    name: 'Agent Presence System',
    summary: 'Models agent availability and presence lifecycle across the OS.',
    purpose:
      'Extend existing agent identity, avatar, and status foundations into a coherent presence capability. The precise lifecycle and event model remain subject to review of the research document and repository.',
    category: 'agent-experience',
    lifecycle: 'proposed',
    statuses: {
      documentation: 'research',
      repositoryAudit: 'in-progress',
      implementation: 'planned',
      menu: 'planned',
    },
    documents: [
      {
        id: 'agent-presence-research',
        kind: 'research',
        title: 'AGENT_PRESENCE_SYSTEM_RESEARCH_RU.md',
        language: 'ru',
        status: 'research',
        isPrimary: true,
      },
    ],
    relations: [],
    implementation: {
      servicePaths: ['src/kernel/services/agent-avatar-service.ts'],
    },
    tags: ['agents', 'presence', 'identity', 'availability'],
    notes: [
      'Avatar and identity/status foundation exists; a complete presence lifecycle is not confirmed.',
      'Current implementation references are evidence of adjacent building blocks, not proof of the full system.',
      'Existing UI building block: src/components/AgentsPanel/AgentAvatar.tsx (not registered here as a standalone panel).'
    ],
  },
};
