export interface DemoWikiArticle {
    id: string;
    title: string;
    summary: string;
    section: string;
    paragraphs: string[];
    bullets?: string[];
}

export const DEMO_WIKI_ARTICLES: readonly DemoWikiArticle[] = [
    {
        id: 'overview',
        title: 'What is SuperAgents OS?',
        summary: 'A local-first environment for exploring coordinated AI work and cognitive processes.',
        section: 'Getting started',
        paragraphs: [
            'SuperAgents OS is designed as a workspace for more than one conversational model. It brings agent identities, roles, knowledge tools, research workflows and system observability into one product environment.',
            'Its central idea is to make the process around AI work visible: how a task is framed, which perspectives are considered, what evidence is collected and how a result is organized.',
        ],
        bullets: ['A set of connected workspaces rather than a single chat window.', 'A focus on roles, collaboration and structured reasoning.', 'A local-first operational application, with a separate non-operational public explorer.'],
    },
    {
        id: 'workspaces',
        title: 'Six workspaces',
        summary: 'The public explorer groups the product map into six navigable areas.',
        section: 'Product map',
        paragraphs: [
            'The workspace map is an orientation layer. It groups related product areas so that the overall system can be explored without starting its local runtime.',
        ],
        bullets: ['Workspace — the central area for sessions and everyday work.', 'Cognitive Lab — reasoning, debates, research and experiments.', 'Agents — identities, roles, teams and coordination.', 'Knowledge — memory, Wiki and graph-oriented exploration.', 'Engineering — development and system observability.', 'Administration — configuration, governance, integrations and security.'],
    },
    {
        id: 'cognitive-processes',
        title: 'Cognitive processes',
        summary: 'A structured view of the stages around research and reasoning.',
        section: 'Concepts',
        paragraphs: [
            'A cognitive workflow can be understood as a sequence: frame a question, gather relevant information, examine alternative explanations, synthesize findings and review the result.',
            'Different roles can contribute distinct perspectives. The purpose is not to make every step automatic, but to make the reasoning process inspectable and easier to improve.',
        ],
        bullets: ['Question framing and decomposition.', 'Research and evidence collection.', 'Alternative viewpoints and critical review.', 'Synthesis, quality checks and organized outcomes.'],
    },
    {
        id: 'agent-identities',
        title: 'Agent identities and roles',
        summary: 'Separate an agent identity from the role it performs in a particular task.',
        section: 'Concepts',
        paragraphs: [
            'An agent identity describes a continuing participant in the system. A role describes the function or perspective that participant adopts for a task or workflow.',
            'Keeping these concepts distinct makes it possible to represent stable identity and task-specific behavior without treating them as the same thing.',
        ],
        bullets: ['Identity: who the agent is within the workspace.', 'Role: what perspective or responsibility is active.', 'Team: how multiple agents are grouped for a shared task.'],
    },
    {
        id: 'knowledge-and-provenance',
        title: 'Knowledge and provenance',
        summary: 'Knowledge is more useful when its origin and status remain visible.',
        section: 'Concepts',
        paragraphs: [
            'Knowledge work includes collecting information, organizing concepts and connecting related material. Provenance adds context about where a statement came from and whether it has been checked.',
            'A public product overview should not be confused with a live knowledge base: this explorer contains curated explanatory text, not a user’s private records or local database.',
        ],
        bullets: ['Distinguish source material from derived summaries.', 'Keep verification status separate from implementation status.', 'Make uncertainty and missing evidence explicit.'],
    },
    {
        id: 'public-demo-boundary',
        title: 'What the public demo does not do',
        summary: 'The public explorer is an informational interface, not a hosted copy of the local application.',
        section: 'Demo boundary',
        paragraphs: [
            'The public Demo is intentionally isolated from the operational application. It does not start local services, connect to AI providers, read local files, access real credentials or synchronize private application data.',
            'Some navigation entries therefore open an explanatory preview instead of mounting the corresponding operational panel. The full working application remains the local PC version.',
        ],
        bullets: ['No real API keys or provider requests.', 'No local Node processes, desktop bridge or filesystem access.', 'No personal records; only curated explanatory content.', 'Local-only features remain visible in navigation with an explanation.'],
    },
];

export function searchDemoWiki(query: string): DemoWikiArticle[] {
    const term = query.trim().toLocaleLowerCase();
    if (!term) return [...DEMO_WIKI_ARTICLES];
    return DEMO_WIKI_ARTICLES.filter((article) =>
        [article.title, article.summary, article.section, ...article.paragraphs, ...(article.bullets ?? [])]
            .join(' ')
            .toLocaleLowerCase()
            .includes(term),
    );
}
