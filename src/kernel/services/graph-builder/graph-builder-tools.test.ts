import { describe, expect, it, vi } from 'vitest';
import type { KnowledgeGraph } from '../../contracts/graph/types';
import { executeGraphBuilderTool } from './graph-builder-tools';

const sample: KnowledgeGraph = {
    id: 'g1', title: 'Root', rootId: 'root',
    nodes: {
        root: { id: 'root', parentId: null, title: 'Root', children: ['a'] },
        a: { id: 'a', parentId: 'root', title: 'A', children: ['b'] },
        b: { id: 'b', parentId: 'a', title: 'B', children: [] },
    },
    edges: [
        { id: 'e1', source: 'root', target: 'a', type: 'hierarchy' },
        { id: 'e2', source: 'a', target: 'b', type: 'hierarchy' },
    ],
    style: 'classic', layout: 'hierarchical', sourceType: 'prompt',
    version: 1, createdAt: 1, updatedAt: 1,
};

describe('GraphBuilder AI tools', () => {
    it('adds a child and persists the complete graph mutation', async () => {
        const persist = vi.fn(async (changes: Partial<KnowledgeGraph>) => ({ ...sample, ...changes, version: 2 }));
        const result = await executeGraphBuilderTool(sample, 'add_node', { parentId: 'a', title: 'New topic' }, persist);
        expect(Object.values(result.graph.nodes).some((node) => node.title === 'New topic')).toBe(true);
        expect(result.graph.nodes.a?.children).toHaveLength(2);
        expect(result.graph.edges).toHaveLength(3);
        expect(persist).toHaveBeenCalledOnce();
    });

    it('expands a node with bounded child count', async () => {
        const persist = vi.fn(async (changes: Partial<KnowledgeGraph>) => ({ ...sample, ...changes, version: 2 }));
        const result = await executeGraphBuilderTool(sample, 'expand_node', {
            nodeId: 'b', children: [{ title: 'B1' }, { title: 'B2' }],
        }, persist);
        expect(result.graph.nodes.b?.children).toHaveLength(2);
    });

    it('updates node content and title', async () => {
        const persist = vi.fn(async (changes: Partial<KnowledgeGraph>) => ({ ...sample, ...changes, version: 2 }));
        const result = await executeGraphBuilderTool(sample, 'update_node', {
            nodeId: 'a', title: 'Renamed', content: 'Notes',
        }, persist);
        expect(result.graph.nodes.a).toMatchObject({ title: 'Renamed', content: 'Notes' });
    });

    it('deletes a subtree and its edges, but protects the root', async () => {
        const persist = vi.fn(async (changes: Partial<KnowledgeGraph>) => ({ ...sample, ...changes, version: 2 }));
        const result = await executeGraphBuilderTool(sample, 'delete_node', { nodeId: 'a' }, persist);
        expect(result.graph.nodes).not.toHaveProperty('a');
        expect(result.graph.nodes).not.toHaveProperty('b');
        expect(result.graph.edges).toHaveLength(0);
        await expect(executeGraphBuilderTool(sample, 'delete_node', { nodeId: 'root' }, persist)).rejects.toThrow('root node');
    });

    it('reorganizes nodes and rejects cycles', async () => {
        const persist = vi.fn(async (changes: Partial<KnowledgeGraph>) => ({ ...sample, ...changes, version: 2 }));
        const result = await executeGraphBuilderTool(sample, 'reorganize', { nodeId: 'b', newParentId: 'root' }, persist);
        expect(result.graph.nodes.root?.children).toContain('b');
        expect(result.graph.nodes.a?.children).not.toContain('b');
        await expect(executeGraphBuilderTool(sample, 'reorganize', { nodeId: 'a', newParentId: 'b' }, persist)).rejects.toThrow('cycle');
    });

    it('returns a read-only outline and rejects unknown tools', async () => {
        const persist = vi.fn();
        const result = await executeGraphBuilderTool(sample, 'list_nodes', {}, persist);
        expect(JSON.parse(result.message)).toHaveLength(3);
        expect(persist).not.toHaveBeenCalled();
        await expect(executeGraphBuilderTool(sample, 'drop_database', {}, persist)).rejects.toThrow('Unknown graph tool');
    });
});
