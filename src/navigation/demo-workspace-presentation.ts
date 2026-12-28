import type { DemoNavigationWorkspace } from './demo-navigation';

export interface DemoWorkspacePresentation {
    label: string;
    description: string;
}

export const DEMO_WORKSPACE_PRESENTATION: Record<string, DemoWorkspacePresentation> = {
    workspace: { label: 'Workspace', description: 'The main work surface for the assistant, projects, tasks, sessions, communication and live interaction.' },
    'cognitive-lab': { label: 'Cognitive Lab', description: 'A laboratory for structured reasoning, debate, evidence evaluation, research, forecasting and reusable thinking techniques.' },
    agents: { label: 'Agents', description: 'The agent directory and identity model, individual agent operations, teams and the surrounding agent ecosystem.' },
    knowledge: { label: 'Knowledge', description: 'Knowledge libraries, connected knowledge graphs and memory-related product areas.' },
    engineering: { label: 'Engineering', description: 'Project architecture, development surfaces, runtime observability, reliability and platform extensions.' },
    administration: { label: 'Administration', description: 'Provider and model configuration areas, usage views, integrations, security, governance and application settings.' },
};

const TAB_DESCRIPTIONS: Record<string, string> = {
    'workspace.home': 'A starting point for the product overview and its main dashboard.',
    'workspace.assistant': 'The assistant workspace entry and its conversational work surface.',
    'workspace.work': 'Project-oriented work surfaces, tools, files, editors and supporting utilities.',
    'workspace.execution': 'Task planning, scheduling, queues, workflows and execution tracking.',
    'workspace.communication': 'Chats, rooms, channels, sessions and collaboration spaces.',
    'workspace.voice-live': 'Voice input and live conversational interaction areas.',
    'cognitive-lab.debate-studio': 'Debate sessions, synthesis, argument structures, replay, analysis and debate management.',
    'cognitive-lab.reasoning': 'Reasoning quality, epistemic checks, bias analysis, justification and counterfactual exploration.',
    'cognitive-lab.research': 'Research workflows, discovery, hypothesis work, experiments and research outputs.',
    'cognitive-lab.strategy': 'Forecasting, planning and comparison of strategic outcomes.',
    'cognitive-lab.techniques': 'A catalog of named reasoning and debate techniques; entries are informational in this public demo.',
    'cognitive-lab.builder': 'Builder-oriented surfaces for composing and configuring cognitive workflows.',
    'agents.directory': 'Agent catalog, identity, roles and individual agent profiles.',
    'agents.runtime': 'Agent activity and operational lifecycle areas; live runtime controls remain local.',
    'agents.teams': 'Team structures, coordination and multi-agent group organization.',
    'agents.ecosystem': 'Agent ecosystem and related discovery or integration surfaces.',
    'knowledge.library': 'Knowledge collections, articles, references and library-oriented tools.',
    'knowledge.graphs': 'Graph-based views of entities, concepts and their relationships.',
    'knowledge.memory': 'Memory organization, review, transfer and related memory systems.',
    'engineering.architecture': 'Project structure, architecture references and development tooling.',
    'engineering.observability': 'Logs, diagnostics and visibility into application activity.',
    'engineering.reliability': 'Reliability, health and service-operation areas.',
    'engineering.platform': 'Platform capabilities, extension points and development infrastructure.',
    'administration.providers': 'Provider and model catalogs, configuration and routing-related areas; no live credentials are used in this demo.',
    'administration.usage': 'Usage, limits and cost-oriented views; this demo contains no account usage data.',
    'administration.integrations': 'Integration and extension entry points; plugin discovery and activation are disabled here.',
    'administration.security': 'Security, approvals, policies, governance and audit-oriented areas; no live controls are exposed.',
    'administration.settings': 'Application settings, configuration and data-management areas; changes are not applied from this demo.',
};

export function getDemoWorkspacePresentation(workspaceId: string): DemoWorkspacePresentation {
    return DEMO_WORKSPACE_PRESENTATION[workspaceId] ?? {
        label: workspaceId,
        description: 'Explore this area of SuperAgents OS.',
    };
}

export function getDemoTabDescription(workspaceId: string, tabId: string): string {
    return TAB_DESCRIPTIONS[workspaceId + '.' + tabId] ?? 'A grouped set of related product areas. Individual entries are informational previews in this public demo.';
}

export function validateDemoWorkspacePresentation(workspaces: readonly DemoNavigationWorkspace[]): string[] {
    const issues: string[] = [];
    for (const workspace of workspaces) {
        const metadata = DEMO_WORKSPACE_PRESENTATION[workspace.id];
        if (!metadata?.label.trim() || !metadata?.description.trim()) issues.push('Missing workspace presentation: ' + workspace.id);
        for (const tab of workspace.tabs) {
            if (!TAB_DESCRIPTIONS[workspace.id + '.' + tab.id]?.trim()) issues.push('Missing tab description: ' + workspace.id + '.' + tab.id);
        }
    }
    return issues;
}
