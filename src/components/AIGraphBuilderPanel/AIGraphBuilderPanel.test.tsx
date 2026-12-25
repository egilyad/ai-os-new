import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { graphBuilderService } from '../../kernel/instances/services-extras';
import type { AutoExpandPreview, GraphSourceInput } from '../../kernel/contracts/graph-builder';
import type { CreateKnowledgeGraphInput, KnowledgeGraph, KnowledgeGraphVersion } from '../../kernel/contracts/graph/types';

const { state } = vi.hoisted(() => ({ state: { graphs: [] as KnowledgeGraph[] } }));

vi.mock('../../kernel/instances/services-extras', () => ({
    graphBuilderService: {
        list: vi.fn(async () => state.graphs),
        get: vi.fn(async (id: string) => state.graphs.find((item) => item.id === id)),
        previewAutoExpand: vi.fn(async (id: string) => {
            const graph = state.graphs.find((item) => item.id === id);
            const rootId = graph?.rootId ?? 'root';
            return {
                graphId: id, baseVersion: graph?.version ?? 1, stepsPlanned: 1, nodesProposed: 2,
                proposals: [{ parentNodeId: rootId, parentTitle: graph?.nodes[rootId]?.title ?? 'New knowledge graph', rationale: 'test', children: [{ title: 'Planning' }, { title: 'Evaluation' }] }],
            };
        }),
        acceptAutoExpand: vi.fn(async (preview: AutoExpandPreview) => {
            const graph = state.graphs.find((item) => item.id === preview.graphId);
            if (!graph) throw new Error('Graph not found for auto-expand.');
            const updated: KnowledgeGraph = {
                ...graph,
                version: graph.version + 1,
                nodes: {
                    ...graph.nodes,
                    [graph.rootId]: { ...graph.nodes[graph.rootId]!, children: ['auto-1', 'auto-2'] },
                    'auto-1': { id: 'auto-1', parentId: graph.rootId, title: 'Planning', children: [], metadata: { source: 'auto', createdBy: 'ai' } },
                    'auto-2': { id: 'auto-2', parentId: graph.rootId, title: 'Evaluation', children: [], metadata: { source: 'auto', createdBy: 'ai' } },
                },
                edges: [{ id: 'edge-1', source: graph.rootId, target: 'auto-1', type: 'hierarchy' }, { id: 'edge-2', source: graph.rootId, target: 'auto-2', type: 'hierarchy' }],
            };
            state.graphs[0] = updated;
            return { graph: updated, undoToken: 'undo-1', nodesAdded: 2 };
        }),
        undoAutoExpand: vi.fn(async (id: string) => {
            const graph = state.graphs.find((item) => item.id === id);
            if (!graph) throw new Error('Graph not found for undo.');
            const updated: KnowledgeGraph = {
                ...graph,
                version: graph.version + 1,
                nodes: { [graph.rootId]: { ...graph.nodes[graph.rootId]!, children: [] } },
                edges: [],
            };
            state.graphs[0] = updated;
            return updated;
        }),
        create: vi.fn(async (input: CreateKnowledgeGraphInput) => {
            const timestamp = Date.now();
            const graph: KnowledgeGraph = {
                ...input,
                id: 'graph-test',
                version: 1,
                createdAt: timestamp,
                updatedAt: timestamp,
            };
            state.graphs.push(graph);
            return graph;
        }),
        generateFromPrompt: vi.fn(),
        exportJSON: vi.fn(async () => '{"title":"export"}'),
        exportMarkdown: vi.fn(async () => '# export'),
        requestExport: vi.fn(async () => {}),
        indexInMemory: vi.fn(async (id: string) => ({ graphId: id, indexed: 1, version: 1 })),
        listVersions: vi.fn(async (id: string) => {
            const graph = state.graphs.find((item) => item.id === id);
            return graph ? [{ id: id + '::v' + graph.version, graphId: id, version: graph.version, snapshot: graph, createdAt: graph.updatedAt }] : [];
        }),
        restoreVersion: vi.fn(async (id: string, version: number) => {
            const graph = state.graphs.find((item) => item.id === id);
            if (!graph) return undefined;
            const updated = { ...graph, title: 'Restored version ' + version, version: graph.version + 1 };
            state.graphs[0] = updated;
            return updated;
        }),
        generateFromSource: vi.fn(async (input: GraphSourceInput) => {
            const timestamp = Date.now();
            const rootId = 'source-root';
            const graph: KnowledgeGraph = {
                id: 'source-graph',
                title: input.title ?? 'Imported source graph',
                rootId,
                nodes: { [rootId]: { id: rootId, parentId: null, title: 'Imported source graph', children: [], metadata: { source: input.kind, createdBy: 'ai' } } },
                edges: [],
                style: 'classic',
                layout: 'hierarchical',
                sourceType: input.kind,
                sourceRef: input.sourceRef,
                version: 1,
                createdAt: timestamp,
                updatedAt: timestamp,
            };
            state.graphs.push(graph);
            return graph;
        }),
        update: vi.fn(async (id: string, changes: Partial<KnowledgeGraph>) => {
            const index = state.graphs.findIndex((item) => item.id === id);
            if (index < 0) return undefined;
            state.graphs[index] = {
                ...state.graphs[index],
                ...changes,
                version: state.graphs[index].version + 1,
                updatedAt: Date.now(),
            };
            return state.graphs[index];
        }),
        delete: vi.fn(async (id: string) => {
            const before = state.graphs.length;
            state.graphs = state.graphs.filter((item) => item.id !== id);
            return state.graphs.length < before;
        }),
    },
}));

import AIGraphBuilderPanel from './AIGraphBuilderPanel';

async function createNewGraph() {
    const button = await screen.findByRole('button', { name: /New graph/ });
    await waitFor(() => expect(button.hasAttribute('disabled')).toBe(false));
    fireEvent.click(button);
    await waitFor(() => expect(screen.getAllByText('New knowledge graph').length).toBeGreaterThan(0));
}

describe('AIGraphBuilderPanel', () => {
    beforeEach(() => {
        state.graphs = [];
        vi.clearAllMocks();
        vi.stubGlobal('ResizeObserver', class {
            observe() {}
            unobserve() {}
            disconnect() {}
        });
    });

    afterEach(() => {
        cleanup();
        vi.unstubAllGlobals();
    });

    it('creates a local graph and renders its outline', async () => {
        render(<AIGraphBuilderPanel />);

        await waitFor(() => expect(screen.getByText(/No graphs yet/)).toBeTruthy());
        fireEvent.click(screen.getByRole('button', { name: /New graph/ }));

        await waitFor(() => expect(screen.getAllByText('New knowledge graph').length).toBeGreaterThan(0));
        expect(screen.getByRole('tree', { name: 'Knowledge graph outline' })).toBeTruthy();
        expect(screen.getByRole('region', { name: 'Visual graph editor' })).toBeTruthy();
    });

    it('creates a graph from a URL source through the source controls', async () => {
        render(<AIGraphBuilderPanel />);
        fireEvent.change(await screen.findByRole('textbox', { name: 'Source URL' }), {
            target: { value: 'https://example.com/article' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Build graph' }));
        await waitFor(() => expect(screen.getAllByText('Imported source graph')[0]).toBeTruthy());
        expect(screen.getByRole('tree', { name: 'Knowledge graph outline' })).toBeTruthy();
    });

    it('can request that an imported source be merged into the active graph', async () => {
        render(<AIGraphBuilderPanel />);
        await createNewGraph();
        fireEvent.change(screen.getByRole('textbox', { name: 'Source URL' }), {
            target: { value: 'https://example.com/second-source' },
        });
        fireEvent.click(screen.getByRole('checkbox', { name: 'Merge into current graph' }));
        fireEvent.click(screen.getByRole('button', { name: 'Build graph' }));
        await waitFor(() => expect(graphBuilderService.generateFromSource).toHaveBeenCalledOnce());
        expect(vi.mocked(graphBuilderService.generateFromSource).mock.calls[0][0]).toMatchObject({
            kind: 'url', sourceRef: 'https://example.com/second-source', targetGraphId: 'graph-test',
        });
    });

    it('selects YouTube mode and sends the video URL as a source', async () => {
        render(<AIGraphBuilderPanel />);
        fireEvent.change(screen.getByRole('combobox', { name: 'Source type' }), { target: { value: 'youtube' } });
        fireEvent.change(screen.getByRole('textbox', { name: 'Source URL' }), {
            target: { value: 'https://youtu.be/abc123' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Build graph' }));
        await waitFor(() => expect(graphBuilderService.generateFromSource).toHaveBeenCalledOnce());
        expect(vi.mocked(graphBuilderService.generateFromSource).mock.calls[0][0]).toMatchObject({
            kind: 'youtube', sourceRef: 'https://youtu.be/abc123', url: 'https://youtu.be/abc123',
        });
    });

    it('imports a PDF file and forwards its bytes to source ingestion', async () => {
        render(<AIGraphBuilderPanel />);
        fireEvent.change(screen.getByRole('combobox', { name: 'Source type' }), { target: { value: 'pdf' } });
        const file = new File(['%PDF-1.4'], 'research.pdf', { type: 'application/pdf' });
        fireEvent.change(screen.getByLabelText('Source file'), { target: { files: [file] } });
        fireEvent.click(screen.getByRole('button', { name: 'Build graph' }));
        await waitFor(() => expect(graphBuilderService.generateFromSource).toHaveBeenCalledOnce());
        const input = vi.mocked(graphBuilderService.generateFromSource).mock.calls[0][0];
        expect(input).toMatchObject({ kind: 'pdf' as const, sourceRef: 'research.pdf', mimeType: 'application/pdf' });
        expect(input.dataB64).toBeTruthy();
        expect(screen.getAllByText('Imported source graph').length).toBeGreaterThan(0);
    });

    it('imports an image file using its detected MIME type', async () => {
        render(<AIGraphBuilderPanel />);
        fireEvent.change(screen.getByRole('combobox', { name: 'Source type' }), { target: { value: 'image' } });
        const file = new File(['image-bytes'], 'diagram.png', { type: 'image/png' });
        fireEvent.change(screen.getByLabelText('Source file'), { target: { files: [file] } });
        fireEvent.click(screen.getByRole('button', { name: 'Build graph' }));
        await waitFor(() => expect(graphBuilderService.generateFromSource).toHaveBeenCalledOnce());
        expect(vi.mocked(graphBuilderService.generateFromSource).mock.calls[0][0]).toMatchObject({
            kind: 'image', sourceRef: 'diagram.png', mimeType: 'image/png',
        });
    });

    it('adds a child node and saves edits to the selected node', async () => {
        render(<AIGraphBuilderPanel />);
        await createNewGraph();

        const addChild = await screen.findByRole('button', { name: 'Add child to New knowledge graph' });
        fireEvent.click(addChild);
        await waitFor(() => expect(screen.getAllByText('New topic').length).toBeGreaterThan(0));

        fireEvent.change(screen.getByRole('textbox', { name: 'Node title' }), {
            target: { value: 'Research branch' },
        });
        fireEvent.change(screen.getByRole('textbox', { name: 'Node notes' }), {
            target: { value: 'A note about this branch.' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Save node' }));

        await waitFor(() => expect(state.graphs[0].nodes[Object.keys(state.graphs[0].nodes)[1]].title).toBe('Research branch'));
        expect(state.graphs[0].nodes[Object.keys(state.graphs[0].nodes)[1]].content).toBe('A note about this branch.');
    });
    it('shows exact source evidence in the selected node inspector', async () => {
        const graph: KnowledgeGraph = {
            id: 'evidence-graph', title: 'Evidence graph', rootId: 'root',
            nodes: { root: { id: 'root', parentId: null, title: 'Evidence graph', children: [], metadata: { source: 'url' as const, sourceRef: 'https://example.com/evidence', evidence: [{ id: 'ev-1', sourceId: 'source-1', sourceRef: 'https://example.com/evidence', quote: 'A directly supported statement.', locator: { kind: 'text', startOffset: 0, endOffset: 31 } }] } } },
            edges: [], sources: [{ id: 'source-1', kind: 'url' as const, sourceRef: 'https://example.com/evidence', capturedAt: 1, extractedText: 'A directly supported statement.' }],
            style: 'classic', layout: 'hierarchical', sourceType: 'url', version: 1, createdAt: 1, updatedAt: 1,
        };
        state.graphs = [graph];
        render(<AIGraphBuilderPanel />);
        expect(await screen.findByLabelText('Source evidence')).toBeTruthy();
        expect(screen.getAllByText('A directly supported statement.')).toHaveLength(2);
        expect(screen.getByText('Text offsets: 0–31')).toBeTruthy();
        expect(screen.getByRole('link', { name: 'Open source' }).getAttribute('href')).toBe('https://example.com/evidence');
    });

    it('shows PDF page number and page-relative offsets in the evidence viewer', async () => {
        const quote = 'Verified PDF sentence.';
        const pageText = 'Intro. ' + quote + ' Closing.';
        const startOffset = pageText.indexOf(quote);
        const graph: KnowledgeGraph = {
            id: 'pdf-evidence-graph', title: 'PDF evidence graph', rootId: 'root',
            nodes: {
                root: {
                    id: 'root', parentId: null, title: 'PDF evidence graph', children: [],
                    metadata: {
                        source: 'pdf' as const, sourceRef: 'research.pdf',
                        evidence: [{
                            id: 'pdf-ev-1', sourceId: 'pdf-source-1', sourceRef: 'research.pdf', quote,
                            locator: { kind: 'pdf_page', pageNumber: 4, startOffset, endOffset: startOffset + quote.length },
                        }],
                    },
                },
            },
            edges: [],
            sources: [{ id: 'pdf-source-1', kind: 'pdf', sourceRef: 'research.pdf', capturedAt: 1, pages: [{ pageNumber: 4, text: pageText }] }],
            style: 'classic', layout: 'hierarchical', sourceType: 'pdf', version: 1, createdAt: 1, updatedAt: 1,
        };
        state.graphs = [graph];
        render(<AIGraphBuilderPanel />);
        expect(await screen.findByLabelText('Source evidence')).toBeTruthy();
        expect(screen.getByText(quote)).toBeTruthy();
        expect(screen.getByText('PDF page 4 · page offsets: ' + startOffset + '–' + (startOffset + quote.length))).toBeTruthy();
        fireEvent.click(screen.getByText('Show source context'));
        expect(screen.getByText(pageText)).toBeTruthy();
    });

    it('shows saved graph versions and restores an earlier snapshot', async () => {
        const current: KnowledgeGraph = {
            id: 'history-graph', title: 'Current graph', rootId: 'root',
            nodes: { root: { id: 'root', parentId: null, title: 'Current graph', children: [] } },
            edges: [], style: 'classic', layout: 'hierarchical', sourceType: 'prompt',
            version: 2, createdAt: 1, updatedAt: 2,
        };
        state.graphs = [current];
        vi.mocked(graphBuilderService.listVersions).mockResolvedValueOnce([
            { id: 'history-graph::v2', graphId: 'history-graph', version: 2, snapshot: current, createdAt: 2 },
            { id: 'history-graph::v1', graphId: 'history-graph', version: 1, snapshot: { ...current, version: 1, title: 'Original graph' }, createdAt: 1 },
        ] as unknown as KnowledgeGraphVersion[]);
        render(<AIGraphBuilderPanel />);
        fireEvent.click(await screen.findByText(/Version history/));
        expect(await screen.findByText(/Original graph/)).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Restore version 1' }));
        await waitFor(() => expect(state.graphs[0].title).toBe('Restored version 1'));
        expect(graphBuilderService.restoreVersion).toHaveBeenCalledWith('history-graph', 1);
    });

    it('offers explicit indexing of the selected graph into Memory Mesh', async () => {
        render(<AIGraphBuilderPanel />);
        await createNewGraph();
        fireEvent.click(await screen.findByRole('button', { name: 'Index to Memory' }));
        await waitFor(() => expect(screen.getByText(/Memory Mesh · indexed 1 of 1 nodes/)).toBeTruthy());
        expect(graphBuilderService.indexInMemory).toHaveBeenCalledWith('graph-test');
    });

    it('persists graph style and layout selections', async () => {
        render(<AIGraphBuilderPanel />);
        await createNewGraph();
        fireEvent.change(await screen.findByRole('combobox', { name: 'Graph style' }), { target: { value: 'sticky' } });
        await waitFor(() => expect(state.graphs[0].style).toBe('sticky'));
        fireEvent.change(screen.getByRole('combobox', { name: 'Graph layout' }), { target: { value: 'radial' } });
        await waitFor(() => expect(state.graphs[0].layout).toBe('radial'));
    });

    it('previews auto-expand changes before accepting and supports undo', async () => {
        render(<AIGraphBuilderPanel />);
        await createNewGraph();
        fireEvent.click(await screen.findByRole('button', { name: /Auto-Expand/ }));
        expect(await screen.findByLabelText('Auto-Expand preview')).toBeTruthy();
        expect(screen.getByText('Planning')).toBeTruthy();
        expect(state.graphs[0].nodes[state.graphs[0].rootId].children).toEqual([]);
        fireEvent.click(screen.getByRole('button', { name: 'Accept all' }));
        await waitFor(() => expect(state.graphs[0].nodes[state.graphs[0].rootId].children).toHaveLength(2));
        fireEvent.click(screen.getByRole('button', { name: 'Undo last' }));
        await waitFor(() => expect(state.graphs[0].nodes[state.graphs[0].rootId].children).toHaveLength(0));
    });

    it('downloads JSON and Markdown exports for the selected graph', async () => {
        render(<AIGraphBuilderPanel />);
        await createNewGraph();

        fireEvent.click(screen.getByRole('button', { name: 'Export JSON' }));
        await waitFor(() => expect(graphBuilderService.exportJSON).toHaveBeenCalledWith('graph-test'));

        fireEvent.click(screen.getByRole('button', { name: 'Export Markdown' }));
        await waitFor(() => expect(graphBuilderService.exportMarkdown).toHaveBeenCalledWith('graph-test'));
    });

    it('requests PNG export and renders a downloadable image snapshot', async () => {
        const createObjectURL = vi.fn(() => 'blob:graph-export');
        const revokeObjectURL = vi.fn();
        vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });
        vi.stubGlobal('Image', class {
            onload: (() => void) | null = null;
            onerror: (() => void) | null = null;
            naturalWidth = 640;
            naturalHeight = 420;
            width = 640;
            height = 420;
            set src(_value: string) { this.onload?.(); }
        });
        const context = { fillStyle: '', fillRect: vi.fn(), drawImage: vi.fn() };
        vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never);
        vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => {
            callback(new Blob(['png'], { type: 'image/png' }));
        });
        const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

        render(<AIGraphBuilderPanel />);
        await createNewGraph();
        fireEvent.click(screen.getByRole('button', { name: 'Export PNG' }));

        await waitFor(() => expect(graphBuilderService.requestExport).toHaveBeenCalledWith('graph-test', 'png'));
        await waitFor(() => expect(click).toHaveBeenCalled());
        expect(createObjectURL).toHaveBeenCalled();
        expect(context.drawImage).toHaveBeenCalled();
        expect(revokeObjectURL).toHaveBeenCalled();
    });

});
