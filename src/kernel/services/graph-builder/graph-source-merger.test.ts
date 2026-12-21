import { describe, expect, it } from 'vitest';
import { mergeSourceIntoGraph } from './graph-source-merger';
import { KnowledgeGraphSchema, type CreateKnowledgeGraphInput, type KnowledgeGraph } from '../../contracts/graph/types';

function graph(overrides: Partial<KnowledgeGraph> = {}): KnowledgeGraph {
    return {
        id: 'kg-existing',
        title: 'AI systems',
        rootId: 'root',
        nodes: {
            root: {
                id: 'root', parentId: null, title: 'AI systems',
                content: 'A comprehensive map of autonomous AI systems and their core architecture.',
                children: ['agents'],
            },
            agents: {
                id: 'agents', parentId: 'root', title: 'Agents',
                content: 'Autonomous software agents perform tasks with tools and maintain context.',
                children: [],
                metadata: { source: 'prompt', createdBy: 'user' },
            },
        },
        edges: [{ id: 'edge-root-agents', source: 'root', target: 'agents', type: 'hierarchy' }],
        style: 'classic',
        layout: 'hierarchical',
        sourceType: 'prompt',
        version: 1,
        createdAt: 10,
        updatedAt: 10,
        ...overrides,
    };
}

function incoming(overrides: Partial<CreateKnowledgeGraphInput> = {}): CreateKnowledgeGraphInput {
    return {
        title: 'Imported AI systems',
        rootId: 'incoming-root',
        nodes: {
            'incoming-root': {
                id: 'incoming-root', parentId: null, title: 'AI systems',
                content: 'A comprehensive map of autonomous AI systems and their core architecture.',
                children: ['incoming-agents'],
                metadata: { source: 'url', createdBy: 'ai' },
            },
            'incoming-agents': {
                id: 'incoming-agents', parentId: 'incoming-root', title: ' agents ',
                content: 'Autonomous software agents perform tasks with tools and maintain context.',
                children: ['incoming-tools'],
                metadata: {
                    source: 'url',
                    createdBy: 'ai',
                    evidence: [{
                        id: 'evidence-1',
                        sourceId: 'source-1',
                        sourceRef: 'https://example.com/agents',
                        quote: 'Autonomous software agents perform tasks with tools.',
                        locator: { kind: 'text', startOffset: 0, endOffset: 49 },
                        location: { kind: 'text_offset', startOffset: 0, endOffset: 49, quote: 'Autonomous software agents perform tasks with tools.' },
                    }],
                },
            },
            'incoming-tools': {
                id: 'incoming-tools', parentId: 'incoming-agents', title: 'Tool execution',
                content: 'Tool execution allows an agent to call external capabilities under explicit permissions.',
                children: [],
                metadata: { source: 'url', createdBy: 'ai' },
            },
        },
        edges: [
            { id: 'in-edge-1', source: 'incoming-root', target: 'incoming-agents', type: 'hierarchy' },
            { id: 'in-edge-2', source: 'incoming-agents', target: 'incoming-tools', type: 'hierarchy' },
        ],
        sources: [{
            id: 'source-1',
            kind: 'url',
            sourceRef: 'https://example.com/agents',
            capturedAt: 20,
            extractedText: 'Autonomous software agents perform tasks with tools.',
        }],
        style: 'classic',
        layout: 'hierarchical',
        sourceType: 'url',
        sourceRef: 'https://example.com/agents',
        tags: ['agents'],
        ...overrides,
    };
}

describe('mergeSourceIntoGraph', () => {
    it('merges only strongly supported duplicates, remaps edges and preserves source evidence', () => {
        let sequence = 0;
        const result = mergeSourceIntoGraph(graph(), incoming(), {
            createId: (prefix) => prefix + '-' + (++sequence),
        });

        expect(result.mergedNodes).toBe(2);
        expect(result.addedNodes).toBe(1);
        expect(result.nodes.root.children).toContain('agents');
        const agent = result.nodes.agents!;
        expect(agent.metadata?.sourceIds).toContain('source-1');
        expect(agent.metadata?.evidence?.[0]).toMatchObject({
            sourceId: 'source-1',
            sourceRef: 'https://example.com/agents',
            quote: 'Autonomous software agents perform tasks with tools.',
        });
        expect(Object.values(result.nodes).find((node) => node.title === 'Tool execution')?.parentId).toBe('agents');
        expect(result.addedEdges).toBe(1);
        expect(result.sources).toHaveLength(1);

        expect(KnowledgeGraphSchema.parse({
            ...graph(),
            nodes: result.nodes,
            edges: result.edges,
            sources: result.sources,
            tags: result.tags,
            sourceType: 'mixed',
            version: 2,
            updatedAt: 20,
        })).toBeTruthy();
    });

    it('does not merge nodes on title equality alone', () => {
        const source = incoming({
            nodes: {
                'incoming-root': {
                    id: 'incoming-root', parentId: null, title: 'AI systems',
                    content: 'A comprehensive map of autonomous AI systems and their core architecture.',
                    children: ['incoming-agents'],
                },
                'incoming-agents': {
                    id: 'incoming-agents', parentId: 'incoming-root', title: 'Agents',
                    content: 'A different concept about human organizational structures and leadership.',
                    children: [],
                },
            },
            edges: [{ id: 'in-edge', source: 'incoming-root', target: 'incoming-agents', type: 'hierarchy' }],
            sources: [],
        });
        const result = mergeSourceIntoGraph(graph(), source, { createId: (prefix) => prefix + '-new' });

        expect(result.mergedNodes).toBe(1);
        expect(result.addedNodes).toBe(1);
        expect(Object.values(result.nodes).filter((node) => node.title.trim().toLowerCase() === 'agents')).toHaveLength(2);
    });

    it('preserves a second parent as a reference edge instead of reparenting a merged node', () => {
        const base = graph();
        const source = incoming({
            nodes: {
                'incoming-root': {
                    id: 'incoming-root', parentId: null, title: 'AI systems',
                    content: 'A comprehensive map of autonomous AI systems and their core architecture.',
                    children: ['research'],
                },
                research: {
                    id: 'research', parentId: 'incoming-root', title: 'Research',
                    content: 'Research methods and evidence gathering for autonomous systems.',
                    children: ['incoming-agents'],
                },
                'incoming-agents': {
                    id: 'incoming-agents', parentId: 'research', title: 'Agents',
                    content: 'Autonomous software agents perform tasks with tools and maintain context.',
                    children: [],
                },
            },
            edges: [
                { id: 'in-edge-1', source: 'incoming-root', target: 'research', type: 'hierarchy' },
                { id: 'in-edge-2', source: 'research', target: 'incoming-agents', type: 'hierarchy' },
            ],
            sources: [],
        });
        const result = mergeSourceIntoGraph(base, source, { createId: (prefix) => prefix + '-new' });

        expect(result.nodes.agents?.parentId).toBe('root');
        expect(result.edges).toContainEqual(expect.objectContaining({
            source: expect.stringMatching(/^source-node/),
            target: 'agents',
            type: 'reference',
        }));
        expect(result.addedReferences).toBe(1);
    });

    it('drops self-edges created when both endpoints resolve to the same existing node', () => {
        const source = incoming({
            nodes: {
                'incoming-root': {
                    id: 'incoming-root', parentId: null, title: 'AI systems',
                    content: 'A comprehensive map of autonomous AI systems and their core architecture.',
                    children: ['incoming-agents'],
                },
                'incoming-agents': {
                    id: 'incoming-agents', parentId: 'incoming-root', title: 'AI systems',
                    content: 'A comprehensive map of autonomous AI systems and their core architecture.',
                    children: [],
                },
            },
            edges: [{ id: 'self-edge', source: 'incoming-root', target: 'incoming-agents', type: 'relation' }],
            sources: [],
        });
        const result = mergeSourceIntoGraph(graph(), source, { createId: (prefix) => prefix + '-new' });
        expect(result.edges.some((edge) => edge.source === edge.target)).toBe(false);
    });
});
