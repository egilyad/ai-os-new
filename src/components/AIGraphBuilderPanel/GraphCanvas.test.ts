import { describe, expect, it } from 'vitest';
import type { KnowledgeGraph } from '../../kernel/contracts/graph/types';
import { buildGraphCanvasElements, buildGraphExportSvg } from './GraphCanvas';

const graph: KnowledgeGraph = {
    id: 'g1',
    title: 'Test graph',
    rootId: 'root',
    nodes: {
        root: { id: 'root', parentId: null, title: 'Root', children: ['child'] },
        child: { id: 'child', parentId: 'root', title: 'Child', children: [] },
        detached: { id: 'detached', parentId: null, title: 'Detached', children: [], position: { x: 40, y: 90 } },
    },
    edges: [
        { id: 'e1', source: 'root', target: 'child', type: 'hierarchy' },
        { id: 'orphan-edge', source: 'missing', target: 'child' },
    ],
    style: 'classic',
    layout: 'hierarchical',
    sourceType: 'prompt',
    version: 1,
    createdAt: 1,
    updatedAt: 1,
};


describe('buildGraphExportSvg', () => {
    it('exports the canvas layout with escaped and wrapped labels and edge labels', () => {
        const exportGraph: KnowledgeGraph = {
            ...graph,
            title: 'Export graph',
            nodes: {
                root: { ...graph.nodes.root!, title: 'Root & overview with a deliberately long title' },
                child: { ...graph.nodes.child!, title: 'Child <branch> with a longer descriptive title' },
                detached: graph.nodes.detached!,
            },
            edges: [{ id: 'labelled', source: 'root', target: 'child', type: 'hierarchy', label: 'supports & explains' }],
        };
        const svg = buildGraphExportSvg(exportGraph, 'child');
        expect(svg).toContain('<svg');
        expect(svg).toContain('Root &amp; overview');
        expect(svg).toContain('Child &lt;branch&gt;');
        expect(svg).toContain('<tspan');
        expect(svg).toContain('supports &amp; explains');
        expect(svg).toContain('stroke-width="3"');
    });

    it('uses the graph style and omits descendants hidden by collapsed branches', () => {
        const collapsed: KnowledgeGraph = {
            ...graph,
            style: 'outline',
            nodes: {
                ...graph.nodes,
                root: { ...graph.nodes.root!, style: { collapsed: true } },
            },
        };
        const svg = buildGraphExportSvg(collapsed);
        expect(svg).toContain('stroke-dasharray="5 4"');
        expect(svg).not.toContain('>Child<');
    });
});

describe('buildGraphCanvasElements', () => {
    it('maps knowledge nodes and valid edges into React Flow elements', () => {
        const result = buildGraphCanvasElements(graph);
        expect(result.nodes).toHaveLength(3);
        expect(result.edges).toHaveLength(1);
        expect(result.nodes.find((node) => node.id === 'root')?.position).toEqual({ x: 0, y: 0 });
        expect(result.nodes.find((node) => node.id === 'child')?.position).toEqual({ x: 260, y: 0 });
    });

    it('hides descendants of collapsed branches while retaining unrelated nodes', () => {
        const collapsedGraph = {
            ...graph,
            nodes: {
                ...graph.nodes,
                root: { ...graph.nodes.root!, style: { collapsed: true } },
            },
        };
        const result = buildGraphCanvasElements(collapsedGraph);
        expect(result.nodes.map((node) => node.id)).toEqual(['root', 'detached']);
        expect(result.edges).toHaveLength(0);
    });

    it('applies radial layout coordinates and sticky node styling', () => {
        const styledGraph = { ...graph, style: 'sticky' as const, layout: 'radial' as const };
        const result = buildGraphCanvasElements(styledGraph);
        const root = result.nodes.find((node) => node.id === 'root');
        const child = result.nodes.find((node) => node.id === 'child');
        expect(root?.position).toEqual({ x: 0, y: 0 });
        expect(child?.position.x).toBeCloseTo(250);
        expect(child?.position.y).toBeCloseTo(0);
        expect(child?.style?.background).toBe('var(--bg-secondary)');
        expect(child?.style?.boxShadow).toContain('rgba');
        const detached = result.nodes.find((node) => node.id === 'detached');
        expect(detached?.position.x).toBeCloseTo(160);
    });

    it('applies editorial typography and keeps saved manual coordinates', () => {
        const styledGraph = {
            ...graph,
            style: 'editorial' as const,
            layout: 'manual' as const,
        };
        const result = buildGraphCanvasElements(styledGraph);
        const detached = result.nodes.find((node) => node.id === 'detached');
        expect(detached?.position).toEqual({ x: 40, y: 90 });
        expect(detached?.style?.fontFamily).toBe('Georgia, serif');
    });

    it('preserves manual positions and marks the selected node', () => {
        const result = buildGraphCanvasElements({ ...graph, layout: 'manual' }, 'detached');
        const detached = result.nodes.find((node) => node.id === 'detached');
        expect(detached?.position).toEqual({ x: 40, y: 90 });
        expect(detached?.selected).toBe(true);
    });
});
