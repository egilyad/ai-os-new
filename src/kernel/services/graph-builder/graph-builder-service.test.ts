import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GraphBuilderService } from './graph-builder-service';
import { KnowledgeGraphSchema, type KnowledgeGraph } from '../../contracts/graph/types';

function sampleGraph(overrides: Partial<KnowledgeGraph> = {}): KnowledgeGraph {
    return {
        id: 'kg-1',
        title: 'AI systems',
        rootId: 'root',
        nodes: {
            root: {
                id: 'root',
                parentId: null,
                title: 'AI systems',
                children: ['agents'],
            },
            agents: {
                id: 'agents',
                parentId: 'root',
                title: 'Agents',
                children: [],
            },
        },
        edges: [{ id: 'e1', source: 'root', target: 'agents', type: 'hierarchy' }],
        style: 'classic',
        layout: 'hierarchical',
        sourceType: 'prompt',
        version: 1,
        createdAt: 100,
        updatedAt: 100,
        ...overrides,
    };
}

describe('GraphBuilderService', () => {
    let rows: KnowledgeGraph[];
    let emit: ReturnType<typeof vi.fn>;
    let service: GraphBuilderService;
    let repository: {
        create: ReturnType<typeof vi.fn>;
        get: ReturnType<typeof vi.fn>;
        list: ReturnType<typeof vi.fn>;
        update: ReturnType<typeof vi.fn>;
        delete: ReturnType<typeof vi.fn>;
        listVersions: ReturnType<typeof vi.fn>;
        restoreVersion: ReturnType<typeof vi.fn>;
    };

    beforeEach(() => {
        rows = [];
        emit = vi.fn();
        repository = {
            create: vi.fn(async (graph: KnowledgeGraph) => {
                rows.push(graph);
                return graph;
            }),
            get: vi.fn(async (id: string) => rows.find((row) => row.id === id)),
            list: vi.fn(async () => rows),
            update: vi.fn(async (id: string, changes: Partial<KnowledgeGraph>) => {
                const current = rows.find((row) => row.id === id);
                if (!current) return undefined;
                const next = { ...current, ...changes, version: current.version + 1 };
                rows = rows.map((row) => row.id === id ? next : row);
                return next;
            }),
            delete: vi.fn(async (id: string) => {
                const before = rows.length;
                rows = rows.filter((row) => row.id !== id);
                return rows.length !== before;
            }),
            listVersions: vi.fn(async () => []),
            restoreVersion: vi.fn(async () => undefined),
        };
        service = new GraphBuilderService({
            repository: repository as never,
            eventBus: { emit } as never,
            now: () => 1234,
            createId: (prefix) => `${prefix}-test`,
        });
    });

    it('validates PDF page evidence against the exact persisted page snapshot', () => {
        const pageText = 'This page contains a verifiable statement about graph provenance.';
        const quote = 'verifiable statement about graph provenance.';
        const startOffset = pageText.indexOf(quote);
        const graph = sampleGraph({
            sources: [{
                id: 'pdf-source',
                kind: 'pdf',
                sourceRef: 'research.pdf',
                capturedAt: 1,
                pages: [{ pageNumber: 3, text: pageText }],
            }],
            nodes: {
                root: {
                    id: 'root', parentId: null, title: 'AI systems', children: ['agents'],
                    metadata: {
                        source: 'pdf',
                        sourceRef: 'research.pdf',
                        evidence: [{
                            id: 'pdf-evidence',
                            sourceId: 'pdf-source',
                            sourceRef: 'research.pdf',
                            quote,
                            locator: { kind: 'pdf_page', pageNumber: 3, startOffset, endOffset: startOffset + quote.length },
                        }],
                    },
                },
                agents: { id: 'agents', parentId: 'root', title: 'Agents', children: [] },
            },
        });

        expect(KnowledgeGraphSchema.parse(graph).nodes.root.metadata?.evidence?.[0].locator).toEqual({
            kind: 'pdf_page', pageNumber: 3, startOffset, endOffset: startOffset + quote.length,
        });
        expect(() => KnowledgeGraphSchema.parse({
            ...graph,
            sources: [{ ...graph.sources![0], pages: [{ pageNumber: 4, text: pageText }] }],
        })).toThrow();
    });

    it('rejects duplicate PDF page numbers and page snapshots on non-PDF sources', () => {
        const base = sampleGraph();
        const pdfSource = {
            id: 'pdf-source', kind: 'pdf' as const, sourceRef: 'research.pdf', capturedAt: 1,
            pages: [{ pageNumber: 1, text: 'One.' }, { pageNumber: 1, text: 'Duplicate.' }],
        };
        expect(() => KnowledgeGraphSchema.parse({ ...base, sources: [pdfSource] })).toThrow();
        expect(() => KnowledgeGraphSchema.parse({
            ...base,
            sources: [{ ...pdfSource, kind: 'url' as const, pages: [{ pageNumber: 1, text: 'One.' }] }],
        })).toThrow();
    });

    it('creates validated graphs and emits a created event', async () => {
        const graph = await service.create({
            title: 'AI systems',
            rootId: 'root',
            nodes: { root: { id: 'root', parentId: null, title: 'Root', children: [] } },
            edges: [],
            style: 'classic',
            layout: 'hierarchical',
            sourceType: 'prompt',
        });
        expect(graph.id).toBe('kgraph-test');
        expect(graph.version).toBe(1);
        expect(graph.createdAt).toBe(1234);
        expect(emit).toHaveBeenCalledWith(expect.any(String), {
            graphId: graph.id,
            title: graph.title,
            nodeCount: 1,
        });
    });

    it('rejects a graph whose root node is missing', async () => {
        await expect(service.create({
            title: 'Invalid',
            rootId: 'missing',
            nodes: {},
            edges: [],
            style: 'classic',
            layout: 'hierarchical',
            sourceType: 'prompt',
        })).rejects.toThrow();
        expect(repository.create).not.toHaveBeenCalled();
    });

    it('generates and persists a graph from a prompt using the configured provider', async () => {
        const llm = {
            sendMessage: vi.fn(async () => ({
                content: JSON.stringify({
                    title: 'AI systems',
                    rootId: 'root',
                    nodes: {
                        root: { id: 'root', parentId: null, title: 'AI systems', children: ['agents'] },
                        agents: { id: 'agents', parentId: 'root', title: 'Agents', children: [] },
                    },
                    edges: [{ id: 'e1', source: 'root', target: 'agents', type: 'hierarchy' }],
                    tags: ['ai'],
                }),
                latency: 10,
                tokens: 100,
            })),
        };
        service = new GraphBuilderService({
            repository: repository as never,
            eventBus: { emit } as never,
            llm: llm as never,
            createId: (prefix) => `${prefix}-test`,
            now: () => 2000,
        });
        const graph = await service.generateFromPrompt('Map the AI ecosystem.');
        expect(llm.sendMessage).toHaveBeenCalledOnce();
        expect(graph.title).toBe('AI systems');
        expect(graph.sourceType).toBe('prompt');
        expect(graph.nodes.agents.metadata).toMatchObject({ source: 'prompt', createdBy: 'ai' });
        expect(repository.create).toHaveBeenCalledOnce();
    });

    it('emits a failed generation event when the provider returns invalid graph JSON', async () => {
        service = new GraphBuilderService({
            repository: repository as never,
            eventBus: { emit } as never,
            llm: { sendMessage: vi.fn(async () => ({ content: '{bad json', latency: 1, tokens: 1 })) } as never,
            createId: (prefix) => `${prefix}-test`,
        });
        await expect(service.generateFromPrompt('Build a graph')).rejects.toThrow();
        expect(emit).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
            requestId: 'kgraph-request-test',
        }));
    });

    it('rejects blank prompts and missing provider configuration', async () => {
        await expect(service.generateFromPrompt('   ')).rejects.toThrow('prompt is required');
        await expect(service.generateFromPrompt('Build a graph')).rejects.toThrow('LLM provider is not configured');
    });

    it('delegates update and delete and emits only successful mutations', async () => {
        rows.push(sampleGraph());
        const updated = await service.update('kg-1', { title: 'Updated' });
        expect(updated?.title).toBe('Updated');
        await expect(service.delete('missing')).resolves.toBe(false);
        expect(await service.delete('kg-1')).toBe(true);
        expect(emit).toHaveBeenCalledTimes(2);
    });
    it('lists graph history and emits a typed event after restoring a snapshot', async () => {
        const restored = sampleGraph({ title: 'Restored snapshot', version: 4 });
        repository.restoreVersion.mockResolvedValue(restored);
        repository.listVersions.mockResolvedValue([{ id: 'kg-1::v2', graphId: 'kg-1', version: 2, snapshot: sampleGraph(), createdAt: 200 }]);
        service = new GraphBuilderService({ repository: repository as never, eventBus: { emit } as never });
        const versions = await service.listVersions('kg-1');
        expect(versions).toHaveLength(1);
        const result = await service.restoreVersion('kg-1', 2);
        expect(result?.title).toBe('Restored snapshot');
        expect(emit).toHaveBeenCalledWith(expect.any(String), {
            graphId: 'kg-1', version: 4, restoredFromVersion: 2,
        });
    });

    it('indexes graph nodes into Memory Mesh with graph, node and version tags', async () => {
        rows.push(sampleGraph({ sourceRef: 'https://example.com/ai-systems' }));
        const memories: Array<Record<string, unknown>> = [];
        const memory = {
            storeBatch: vi.fn(async (entries: Array<Record<string, unknown>>) => {
                entries.forEach((entry, index) => memories.push({ ...entry, id: 'memory-' + index }));
            }),
            getMemories: vi.fn(() => memories),
        };
        service = new GraphBuilderService({
            repository: repository as never,
            eventBus: { emit } as never,
            memory: memory as never,
        });
        const result = await service.indexInMemory('kg-1');
        expect(result).toEqual({ graphId: 'kg-1', indexed: 2, version: 1 });
        expect(memory.storeBatch).toHaveBeenCalledOnce();
        expect(memory.storeBatch.mock.calls[0][0][1]).toMatchObject({
            content: expect.stringContaining('Path: AI systems > Agents'),
            metadata: {
                source: 'fact',
                type: 'knowledge_graph_node',
                collection: 'rag_sources',
                tags: {
                    labels: expect.arrayContaining(['graph-builder', 'graph:kg-1', 'node:agents', 'graph-version:1']),
                    category: 'knowledge_graph',
                    domain: 'ai_graph_builder',
                },
            },
        });
        expect(emit).toHaveBeenCalledWith(expect.any(String), {
            graphId: 'kg-1', version: 1, nodesIndexed: 2,
        });
    });

    it('requires Memory Mesh to be available before indexing', async () => {
        await expect(service.indexInMemory('kg-1')).rejects.toThrow('Memory Mesh service is unavailable');
    });

    it('exports the complete graph as JSON and a source-aware Markdown outline', async () => {
        const graph = sampleGraph({
            title: 'AI *systems*',
            sourceRef: 'https://example.com/source',
            nodes: {
                root: {
                    id: 'root', parentId: null, title: 'AI *systems*', children: ['agents'],
                    content: 'Overview\nSecond line',
                    metadata: { source: 'url', sourceRef: 'https://example.com/source', createdBy: 'ai' },
                },
                agents: {
                    id: 'agents', parentId: 'root', title: 'Agents', children: [],
                    content: 'Agent notes',
                    metadata: { source: 'url', sourceRef: 'https://example.com/source#agents', createdBy: 'ai' },
                },
            },
        });
        rows.push(graph);
        service = new GraphBuilderService({ repository: repository as never, eventBus: { emit } as never });
        const json = await service.exportJSON('kg-1');
        expect(JSON.parse(json)).toEqual(graph);
        const markdown = await service.exportMarkdown('kg-1');
        expect(markdown).toContain('# AI *systems*');
        expect(markdown).toContain('Source: https://example.com/source');
        expect(markdown).toContain('AI \\*systems\\*');
        expect(markdown).toContain('Overview\n  Second line');
        expect(markdown).toContain('https://example.com/source#agents');
        expect(markdown).toContain('**Agents**');
        expect(emit).toHaveBeenCalledWith(expect.any(String), { graphId: 'kg-1', format: 'json' });
        expect(emit).toHaveBeenCalledWith(expect.any(String), { graphId: 'kg-1', format: 'markdown' });
        await service.requestExport('kg-1', 'png');
        expect(emit).toHaveBeenCalledWith(expect.any(String), { graphId: 'kg-1', format: 'png' });
    });

    it('rejects exports for a missing graph', async () => {
        await expect(service.exportJSON('missing')).rejects.toThrow('graph not found');
        await expect(service.exportMarkdown('missing')).rejects.toThrow('graph not found');
    });

    it('auto-expands leaf branches within configured limits and emits lifecycle events', async () => {
        rows.push(sampleGraph());
        let sequence = 0;
        const llm = {
            sendMessage: vi.fn(async () => ({
                content: JSON.stringify({ rationale: 'Adds useful subtopics.', children: [{ title: 'Planning' }, { title: 'Evaluation' }, { title: 'Ignored third' }] }),
                latency: 5, tokens: 30,
            })),
        };
        service = new GraphBuilderService({
            repository: repository as never, eventBus: { emit } as never, llm: llm as never,
            createId: (prefix) => `${prefix}-${++sequence}`,
        });
        const result = await service.autoExpand('kg-1', { maxSteps: 1, maxDepth: 2, maxChildrenPerStep: 2 });
        expect(result).toMatchObject({ graphId: 'kg-1', stepsCompleted: 1, nodesAdded: 2, stopped: false });
        const updated = await service.get('kg-1');
        expect(updated?.nodes.agents.children).toHaveLength(2);
        expect(Object.values(updated!.nodes).filter((node) => node.metadata?.source === 'auto')).toHaveLength(2);
        expect(emit).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ graphId: 'kg-1', maxSteps: 1, maxDepth: 2 }));
        expect(emit).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ graphId: 'kg-1', step: 1, added: 2 }));
        expect(emit).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ graphId: 'kg-1', status: 'completed', stepsCompleted: 1, nodesAdded: 2 }));
    });


    it('creates a non-persistent preview, accepts it as one batch, and undoes only that batch', async () => {
        rows.push(sampleGraph());
        let sequence = 0;
        const llm = {
            sendMessage: vi.fn(async () => ({
                content: JSON.stringify({ rationale: 'Break the topic down.', children: [{ title: 'Planning' }, { title: 'Evaluation' }] }),
                latency: 2, tokens: 10,
            })),
        };
        service = new GraphBuilderService({
            repository: repository as never, eventBus: { emit } as never, llm: llm as never,
            createId: (prefix) => prefix + '-' + (++sequence),
        });
        const preview = await service.previewAutoExpand('kg-1', { maxSteps: 1, maxDepth: 2, maxChildrenPerStep: 2 });
        expect(preview).toMatchObject({ graphId: 'kg-1', baseVersion: 1, stepsPlanned: 1, nodesProposed: 2 });
        expect(Object.keys((await service.get('kg-1'))!.nodes)).toHaveLength(2);
        expect(repository.update).not.toHaveBeenCalled();
        expect(emit).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
            graphId: 'kg-1', baseVersion: 1, stepsPlanned: 1, nodesProposed: 2,
        }));

        const accepted = await service.acceptAutoExpand(preview);
        expect(accepted.nodesAdded).toBe(2);
        expect(accepted.graph.version).toBe(2);
        expect(Object.keys(accepted.graph.nodes)).toHaveLength(4);
        expect(emit).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
            graphId: 'kg-1', version: 2, nodesAdded: 2, undoToken: accepted.undoToken,
        }));

        const generatedId = Object.keys(accepted.graph.nodes).find((nodeId) => nodeId !== 'root' && nodeId !== 'agents')!;
        const editedNodes = {
            ...accepted.graph.nodes,
            [generatedId]: { ...accepted.graph.nodes[generatedId], title: 'Manually refined topic' },
        };
        const withUnrelatedEdit = await service.update('kg-1', {
            title: 'Renamed while keeping generated topics',
            tags: ['unrelated-edit'],
            nodes: editedNodes,
        });
        expect(withUnrelatedEdit?.title).toBe('Renamed while keeping generated topics');
        const undone = await service.undoAutoExpand('kg-1', accepted.undoToken);
        expect(undone?.title).toBe('Renamed while keeping generated topics');
        expect(undone?.tags).toEqual(['unrelated-edit']);
        expect(undone?.nodes[generatedId]?.title).toBe('Manually refined topic');
        expect(Object.keys(undone!.nodes)).toHaveLength(3);
        expect(undone?.nodes.agents.children).toEqual([generatedId]);
        expect(undone?.edges).toHaveLength(2);
        expect(emit).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
            graphId: 'kg-1', version: undone?.version, nodesRemoved: 1, undoToken: accepted.undoToken,
        }));
        await expect(service.undoAutoExpand('kg-1', accepted.undoToken)).rejects.toThrow('invalid or already used');
    });

    it('rejects accepting a preview when the graph version has changed', async () => {
        rows.push(sampleGraph());
        const llm = {
            sendMessage: vi.fn(async () => ({
                content: JSON.stringify({ children: [{ title: 'Planning' }] }), latency: 1, tokens: 1,
            })),
        };
        service = new GraphBuilderService({ repository: repository as never, eventBus: { emit } as never, llm: llm as never });
        const preview = await service.previewAutoExpand('kg-1', { maxSteps: 1 });
        await service.update('kg-1', { title: 'Changed after preview' });
        await expect(service.acceptAutoExpand(preview)).rejects.toThrow('graph changed after preview');
        expect(Object.keys((await service.get('kg-1'))!.nodes)).toHaveLength(2);
    });


    it('ingests a URL through the read-only browser extractor and records provenance', async () => {
        const browser = { execute: vi.fn(async () => ({ ok: true, stdout: 'Key idea: graph systems preserve provenance.' })) };
        const llm = {
            chat: vi.fn(async () => ({
                content: JSON.stringify({
                    title: 'Graph systems', rootId: 'root',
                    nodes: { root: { id: 'root', parentId: null, title: 'Graph systems', children: ['provenance'] }, provenance: { id: 'provenance', parentId: 'root', title: 'Provenance', children: [], evidenceQuote: 'Key idea: graph systems preserve provenance.' } },
                    edges: [{ id: 'e1', source: 'root', target: 'provenance', type: 'hierarchy' }],
                }),
                latency: 1, tokens: 10,
            })),
        };
        service = new GraphBuilderService({ repository: repository as never, eventBus: { emit } as never, llm: llm as never, sourceBrowser: browser });
        const graph = await service.generateFromSource({ kind: 'url', url: 'https://example.com/article', sourceRef: 'https://example.com/article' });
        expect(browser.execute).toHaveBeenCalledOnce();
        expect(llm.chat).toHaveBeenCalledOnce();
        expect(graph.sourceType).toBe('url');
        expect(graph.sourceRef).toBe('https://example.com/article');
        expect(graph.nodes.provenance.metadata).toMatchObject({ source: 'url', sourceRef: 'https://example.com/article', createdBy: 'ai', evidence: [{ quote: 'Key idea: graph systems preserve provenance.', sourceRef: 'https://example.com/article', locator: { kind: 'text', startOffset: 0, endOffset: 44 } }] });
        expect(graph.nodes.provenance.metadata?.evidence?.[0].location).toEqual({
            kind: 'text_offset', startOffset: 0, endOffset: 44, quote: 'Key idea: graph systems preserve provenance.',
        });
        expect(graph.sources).toEqual([expect.objectContaining({ kind: 'url', sourceRef: 'https://example.com/article', extractedText: 'Key idea: graph systems preserve provenance.' })]);
        expect(graph.nodes.provenance.metadata?.evidence?.[0].sourceId).toBe(graph.sources?.[0].id);
        expect(emit).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ kind: 'url', graphId: graph.id, nodeCount: 2 }));
    });

    it('does not turn a model-invented quote into source evidence', async () => {
        const browser = { execute: vi.fn(async () => ({ ok: true, stdout: 'Only the original source sentence exists.' })) };
        const llm = { chat: vi.fn(async () => ({
            content: JSON.stringify({
                title: 'Research', rootId: 'root',
                nodes: { root: { id: 'root', parentId: null, title: 'Research', children: [], evidenceQuote: 'This invented sentence is not in the source.', metadata: { evidence: [{ id: 'fake', sourceId: 'fake-source', sourceRef: 'https://attacker.example', quote: 'Fabricated citation.', locator: { kind: 'text', startOffset: 0, endOffset: 20 } }] } } },
                edges: [],
            }), latency: 1, tokens: 10,
        })) };
        service = new GraphBuilderService({ repository: repository as never, eventBus: { emit } as never, llm: llm as never, sourceBrowser: browser });
        const graph = await service.generateFromSource({ kind: 'url', url: 'https://example.com/research', sourceRef: 'https://example.com/research' });
        expect(graph.nodes.root.metadata?.evidence).toBeUndefined();
        expect(graph.sources?.[0].extractedText).toBe('Only the original source sentence exists.');
    });

    it('rejects evidence whose quote or offsets do not match the persisted source snapshot', () => {
        const graph = sampleGraph({
            sources: [{ id: 'source-1', kind: 'url', sourceRef: 'https://example.com', capturedAt: 100, extractedText: 'Exact evidence.' }],
            nodes: {
                root: { id: 'root', parentId: null, title: 'AI systems', children: ['agents'] },
                agents: { id: 'agents', parentId: 'root', title: 'Agents', children: [], metadata: { source: 'url', sourceRef: 'https://example.com', evidence: [{ id: 'ev-1', sourceId: 'source-1', sourceRef: 'https://example.com', quote: 'Exact evidence.', locator: { kind: 'text', startOffset: 1, endOffset: 16 } }] } },
            },
        });
        expect(KnowledgeGraphSchema.safeParse(graph).success).toBe(false);
    });

    it('merges an imported source branch into the selected graph without creating a second graph', async () => {
        rows.push(sampleGraph());
        const browser = { execute: vi.fn(async () => ({ ok: true, stdout: 'Source material about graph provenance.' })) };
        const llm = {
            chat: vi.fn(async () => ({
                content: JSON.stringify({
                    title: 'Imported research', rootId: 'source-root',
                    nodes: {
                        'source-root': { id: 'source-root', parentId: null, title: 'Imported research', children: ['source-child'] },
                        'source-child': { id: 'source-child', parentId: 'source-root', title: 'Evidence tracking', children: [], evidenceQuote: 'Source material about graph provenance.' },
                    },
                    edges: [{ id: 'incoming-edge', source: 'source-root', target: 'source-child', type: 'hierarchy' }],
                }),
                latency: 1, tokens: 10,
            })),
        };
        let id = 0;
        service = new GraphBuilderService({
            repository: repository as never, eventBus: { emit } as never, llm: llm as never, sourceBrowser: browser,
            createId: (prefix) => prefix + '-merge-' + (++id),
        });
        const merged = await service.generateFromSource({
            kind: 'url', url: 'https://example.com/research', sourceRef: 'https://example.com/research', targetGraphId: 'kg-1',
        });
        expect(merged.id).toBe('kg-1');
        expect(merged.sourceType).toBe('mixed');
        expect(merged.nodes.root.children).toHaveLength(2);
        expect(Object.keys(merged.nodes)).toHaveLength(4);
        const importedRootId = merged.nodes.root.children[1];
        expect(merged.nodes[importedRootId]).toMatchObject({ title: 'Imported research', parentId: 'root', metadata: { source: 'url', sourceRef: 'https://example.com/research' } });
        const importedChildId = merged.nodes[importedRootId].children[0];
        expect(merged.nodes[importedChildId].metadata?.evidence?.[0]).toMatchObject({ quote: 'Source material about graph provenance.', sourceRef: 'https://example.com/research', locator: { kind: 'text', startOffset: 0, endOffset: 39 } });
        expect(merged.sources?.[0].extractedText).toBe('Source material about graph provenance.');
        expect(repository.create).not.toHaveBeenCalled();
        expect(repository.update).toHaveBeenCalledOnce();
        expect(emit).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
            targetGraphId: 'kg-1', sourceKind: 'url', sourceRef: 'https://example.com/research', version: 2, nodesAdded: 2,
        }));
    });

    it('rejects a missing merge target before extracting or generating source content', async () => {
        const browser = { execute: vi.fn() };
        const llm = { chat: vi.fn() };
        service = new GraphBuilderService({ repository: repository as never, eventBus: { emit } as never, llm: llm as never, sourceBrowser: browser });
        await expect(service.generateFromSource({
            kind: 'url', url: 'https://example.com/research', sourceRef: 'https://example.com/research', targetGraphId: 'missing-graph',
        })).rejects.toThrow('merge target graph was not found');
        expect(browser.execute).not.toHaveBeenCalled();
        expect(llm.chat).not.toHaveBeenCalled();
        expect(repository.create).not.toHaveBeenCalled();
    });

    it('extracts page text and creates verified PDF page evidence while retaining Gemini multimodal input', async () => {
        const pageText = 'PDF evidence must be an exact quote from the extracted page.';
        const quote = 'an exact quote from the extracted page.';
        const pdfExtractor = vi.fn(async () => [{ pageNumber: 2, text: pageText }]);
        const llm = {
            chat: vi.fn(async () => ({
                content: JSON.stringify({
                    title: 'PDF concepts', rootId: 'root',
                    nodes: { root: { id: 'root', parentId: null, title: 'PDF concepts', children: [], evidenceQuote: quote } },
                    edges: [],
                }),
                latency: 1, tokens: 10,
            })),
        };
        service = new GraphBuilderService({
            repository: repository as never, eventBus: { emit } as never, llm: llm as never, pdfExtractor,
        });
        const graph = await service.generateFromSource({
            kind: 'pdf', sourceRef: 'research.pdf', title: 'Research PDF',
            mimeType: 'application/pdf', dataB64: 'JVBERi0xLjQ=',
        });
        expect(pdfExtractor).toHaveBeenCalledWith('JVBERi0xLjQ=', undefined);
        expect(llm.chat).toHaveBeenCalledWith(
            expect.arrayContaining([expect.objectContaining({
                inlineData: [{ mimeType: 'application/pdf', data: 'JVBERi0xLjQ=' }],
                content: expect.stringContaining('[PDF page 2]'),
            })]),
            expect.objectContaining({ provider: 'gemini', responseFormat: { type: 'json_object' } }),
        );
        expect(graph.sourceType).toBe('pdf');
        expect(graph.nodes.root.metadata).toMatchObject({
            source: 'pdf', sourceRef: 'research.pdf', createdBy: 'ai',
            evidence: [{
                quote,
                sourceRef: 'research.pdf',
                locator: { kind: 'pdf_page', pageNumber: 2, startOffset: pageText.indexOf(quote), endOffset: pageText.indexOf(quote) + quote.length },
            }],
        });
        expect(graph.nodes.root.metadata?.evidence?.[0].location).toEqual({
            kind: 'pdf_page', page: 2, quote,
        });
        expect(graph.sources?.[0]).toMatchObject({
            kind: 'pdf', sourceRef: 'research.pdf', pages: [{ pageNumber: 2, text: pageText }],
        });
        expect(graph.sources?.[0].extractedText).toBeUndefined();
    });


    it('does not create PDF page evidence for a model-invented quote', async () => {
        const pdfExtractor = vi.fn(async () => [{ pageNumber: 1, text: 'Only this exact sentence exists in the PDF text layer.' }]);
        const llm = {
            chat: vi.fn(async () => ({
                content: JSON.stringify({
                    title: 'PDF concepts', rootId: 'root',
                    nodes: { root: { id: 'root', parentId: null, title: 'PDF concepts', children: [], evidenceQuote: 'This fabricated sentence is not in the PDF.' } },
                    edges: [],
                }),
                latency: 1, tokens: 10,
            })),
        };
        service = new GraphBuilderService({
            repository: repository as never, eventBus: { emit } as never, llm: llm as never, pdfExtractor,
        });

        const graph = await service.generateFromSource({
            kind: 'pdf', sourceRef: 'research.pdf', mimeType: 'application/pdf', dataB64: 'JVBERi0xLjQ=',
        });

        expect(graph.sources?.[0].pages).toEqual([{ pageNumber: 1, text: 'Only this exact sentence exists in the PDF text layer.' }]);
        expect(graph.nodes.root.metadata?.evidence).toBeUndefined();
    });

    it('ingests a YouTube transcript only when the browser extractor returns usable captions', async () => {
        const browser = { execute: vi.fn(async () => ({ ok: true, stdout: 'Video title: Agent systems\\nTranscript: Agents coordinate through explicit messages.' })) };
        const llm = {
            chat: vi.fn(async () => ({
                content: JSON.stringify({
                    title: 'Agent systems', rootId: 'root',
                    nodes: { root: { id: 'root', parentId: null, title: 'Agent systems', children: [] } },
                    edges: [],
                }),
                latency: 1, tokens: 10,
            })),
        };
        service = new GraphBuilderService({ repository: repository as never, eventBus: { emit } as never, llm: llm as never, sourceBrowser: browser });
        const graph = await service.generateFromSource({
            kind: 'youtube', sourceRef: 'https://youtu.be/abc123', url: 'https://youtu.be/abc123',
        });
        expect(graph.sourceType).toBe('youtube');
        expect(graph.sourceRef).toBe('https://youtu.be/abc123');
        expect(browser.execute).toHaveBeenCalledOnce();
    });

    it('ingests image bytes through Gemini vision inlineData', async () => {
        const llm = {
            chat: vi.fn(async () => ({
                content: JSON.stringify({
                    title: 'Image concepts', rootId: 'root',
                    nodes: { root: { id: 'root', parentId: null, title: 'Image concepts', children: [] } },
                    edges: [],
                }),
                latency: 1, tokens: 10,
            })),
        };
        service = new GraphBuilderService({ repository: repository as never, eventBus: { emit } as never, llm: llm as never });
        const graph = await service.generateFromSource({
            kind: 'image', sourceRef: 'diagram.png', mimeType: 'image/png', dataB64: 'iVBORw0KGgo=',
        });
        expect(llm.chat).toHaveBeenCalledWith(
            expect.arrayContaining([expect.objectContaining({ inlineData: [{ mimeType: 'image/png', data: 'iVBORw0KGgo=' }] })]),
            expect.objectContaining({ provider: 'gemini' }),
        );
        expect(graph.sourceType).toBe('image');
    });

    it('rejects private URLs and invalid image MIME types before invoking extractors', async () => {
        const browser = { execute: vi.fn() };
        const llm = { chat: vi.fn() };
        service = new GraphBuilderService({ repository: repository as never, eventBus: { emit } as never, llm: llm as never, sourceBrowser: browser });
        await expect(service.generateFromSource({ kind: 'url', sourceRef: 'https://127.0.0.1/admin', url: 'https://127.0.0.1/admin' })).rejects.toThrow('public HTTPS');
        await expect(service.generateFromSource({ kind: 'image', sourceRef: 'photo.bmp', mimeType: 'image/bmp', dataB64: 'YWJj' })).rejects.toThrow('supported image types');
        expect(browser.execute).not.toHaveBeenCalled();
        expect(llm.chat).not.toHaveBeenCalled();
    });

    it('stops auto-expand before making an LLM call when its signal is aborted', async () => {
        rows.push(sampleGraph());
        const controller = new AbortController();
        controller.abort();
        const llm = { sendMessage: vi.fn() };
        service = new GraphBuilderService({ repository: repository as never, eventBus: { emit } as never, llm: llm as never });
        const result = await service.autoExpand('kg-1', { signal: controller.signal });
        expect(result).toMatchObject({ stepsCompleted: 0, nodesAdded: 0, stopped: true });
        expect(llm.sendMessage).not.toHaveBeenCalled();
        expect(emit).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ status: 'stopped' }));
    });

    it('does not persist a provider response when Stop is requested in flight', async () => {
        rows.push(sampleGraph());
        const controller = new AbortController();
        const llm = {
            sendMessage: vi.fn(async () => {
                controller.abort();
                return { content: JSON.stringify({ children: [{ title: 'Should not be saved' }] }), latency: 1, tokens: 1 };
            }),
        };
        service = new GraphBuilderService({ repository: repository as never, eventBus: { emit } as never, llm: llm as never });
        const result = await service.autoExpand('kg-1', { signal: controller.signal });
        expect(result.stopped).toBe(true);
        expect(Object.keys((await service.get('kg-1'))!.nodes)).toHaveLength(2);
        expect(emit).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ status: 'stopped', nodesAdded: 0 }));
    });

    it('does not expand nodes at or beyond the configured depth', async () => {
        rows.push(sampleGraph());
        const llm = { sendMessage: vi.fn() };
        service = new GraphBuilderService({ repository: repository as never, eventBus: { emit } as never, llm: llm as never });
        const result = await service.autoExpand('kg-1', { maxDepth: 1 });
        expect(result.stepsCompleted).toBe(0);
        expect(llm.sendMessage).not.toHaveBeenCalled();
    });

});
