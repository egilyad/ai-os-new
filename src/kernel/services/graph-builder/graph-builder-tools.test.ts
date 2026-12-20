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
    it('changes graph style and layout through validated enums', async () => {
        const persist = vi.fn(async (changes: Partial<KnowledgeGraph>) => ({ ...sample, ...changes, version: 2 }));
        const styled = await executeGraphBuilderTool(sample, 'set_style', { style: 'editorial' }, persist);
        expect(styled.graph.style).toBe('editorial');
        const laidOut = await executeGraphBuilderTool(styled.graph, 'set_layout', { layout: 'radial' }, persist);
        expect(laidOut.graph.layout).toBe('radial');
        await expect(executeGraphBuilderTool(sample, 'set_style', { style: 'unknown' }, persist)).rejects.toThrow('must be one of');
    });

    it('returns bounded subtree and structural summary without mutation', async () => {
        const persist = vi.fn();
        const subtree = await executeGraphBuilderTool(sample, 'get_subtree', { nodeId: 'a', maxDepth: 0 }, persist);
        const parsed = JSON.parse(subtree.message);
        expect(parsed.id).toBe('a');
        expect(parsed.children).toEqual([]);
        expect(parsed.truncated).toBe(true);
        const summary = JSON.parse((await executeGraphBuilderTool(sample, 'summarize_graph', {}, persist)).message);
        expect(summary).toMatchObject({ nodeCount: 3, edgeCount: 2, reachableNodeCount: 3, maxDepth: 2 });
        expect(persist).not.toHaveBeenCalled();
    });

    it('creates a new graph through the service callback', async () => {
        const createdGraph = { ...sample, id: 'g2', title: 'New graph', rootId: 'new-root', nodes: {
            'new-root': { id: 'new-root', parentId: null, title: 'New root', children: [] },
        }, edges: [], version: 1 };
        const createGraph = vi.fn(async () => createdGraph);
        const result = await executeGraphBuilderTool(sample, 'create_graph', {
            title: 'New graph', rootTitle: 'New root', style: 'sticky',
        }, vi.fn(), { createGraph });
        expect(createGraph).toHaveBeenCalledOnce();
        expect(result.graph.id).toBe('g2');
        expect(result.message).toContain('switched');
    });

    it('prepares Auto-Expand preview without persisting graph changes', async () => {
        const preview = { graphId: 'g1', baseVersion: 1, proposals: [], stepsPlanned: 0, nodesProposed: 0 };
        const persist = vi.fn();
        const previewAutoExpand = vi.fn(async () => preview);
        const result = await executeGraphBuilderTool(sample, 'auto_expand', { maxSteps: 99 }, persist, { previewAutoExpand });
        expect(previewAutoExpand).toHaveBeenCalledWith({ maxSteps: 5, maxDepth: 3, maxChildrenPerStep: 3 });
        expect(result.graph).toBe(sample);
        expect(result.message).toContain('PREVIEW_ONLY');
        expect(persist).not.toHaveBeenCalled();
    });

});
