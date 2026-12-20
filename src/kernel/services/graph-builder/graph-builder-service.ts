import type { IEventBus } from '../../types/interfaces';
import type { IGraphBuilderService, GenerateGraphOptions } from '../../contracts/graph-builder';
import type { ILLMClientService } from '../../contracts/provider-adapter';
import type { GraphBuilderRepository } from '../../dal/graph-builder-repository';
import {
    CreateKnowledgeGraphInputSchema,
    KnowledgeGraphSchema,
    type CreateKnowledgeGraphInput,
    type KnowledgeGraph,
    type KnowledgeGraphFilter,
    type KnowledgeGraphLayout,
    type KnowledgeGraphStyle,
} from '../../contracts/graph/types';
import { EVENTS } from '../../events/event-registry';
import { genId } from '../../../utils/gen-id';

export interface IGraphBuilderService {
    create(input: CreateKnowledgeGraphInput): Promise<KnowledgeGraph>;
    generateFromPrompt(prompt: string, options?: GenerateGraphOptions): Promise<KnowledgeGraph>;
    get(id: string): Promise<KnowledgeGraph | undefined>;
    list(filter?: KnowledgeGraphFilter): Promise<KnowledgeGraph[]>;
    update(id: string, changes: Partial<KnowledgeGraph>): Promise<KnowledgeGraph | undefined>;
    delete(id: string): Promise<boolean>;
}

function parseModelJson(content: string): unknown {
    const trimmed = content.trim();
    const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
    return JSON.parse(fenced?.[1] ?? trimmed);
}

/** User-owned knowledge graph operations. Separate from workflow GraphService. */
export class GraphBuilderService implements IGraphBuilderService {
    constructor(
        private readonly deps: {
            repository: GraphBuilderRepository;
            eventBus: IEventBus;
            llm?: ILLMClientService;
            now?: () => number;
            createId?: (prefix: string) => string;
        },
    ) {}

    async init(): Promise<void> {}

    async destroy(): Promise<void> {}

    async create(input: CreateKnowledgeGraphInput): Promise<KnowledgeGraph> {
        const parsed = CreateKnowledgeGraphInputSchema.parse(input);
        const timestamp = (this.deps.now ?? Date.now)();
        const graph = KnowledgeGraphSchema.parse({
            ...parsed,
            id: (this.deps.createId ?? genId)('kgraph'),
            version: 1,
            createdAt: timestamp,
            updatedAt: timestamp,
        });
        const saved = await this.deps.repository.create(graph);
        this.deps.eventBus.emit(EVENTS.GRAPH_BUILDER_CREATED, {
            graphId: saved.id,
            title: saved.title,
            nodeCount: Object.keys(saved.nodes).length,
        });
        return saved;
    }

    async generateFromPrompt(prompt: string, options: GenerateGraphOptions = {}): Promise<KnowledgeGraph> {
        const normalized = prompt.trim();
        if (!normalized) throw new Error('GraphBuilder: prompt is required.');
        if (normalized.length > 8_000) throw new Error('GraphBuilder: prompt exceeds 8000 characters.');
        if (!this.deps.llm) throw new Error('GraphBuilder: LLM provider is not configured.');

        const requestId = (this.deps.createId ?? genId)('kgraph-request');
        this.deps.eventBus.emit(EVENTS.GRAPH_BUILDER_GENERATION_STARTED, {
            requestId,
            promptLength: normalized.length,
        });

        try {
            const response = await this.deps.llm.sendMessage(
                [
                    {
                        role: 'system',
                        content:
                            'Create a useful hierarchical knowledge graph from the user request. ' +
                            'Return only valid JSON with keys title, rootId, nodes, edges, tags. ' +
                            'nodes must be an object keyed by node id; each node has id, parentId, title, children. ' +
                            'The root node parentId must be null. Every child reference must identify a node. ' +
                            'Use concise labels, meaningful branches, and no markdown.',
                    },
                    { role: 'user', content: normalized },
                ],
                { temperature: 0.3, maxTokens: 3000, responseFormat: { type: 'json_object' } },
            );
            if (response.error) throw new Error(response.error);
            const generated = parseModelJson(response.content) as Record<string, unknown>;
            const rawNodes = generated.nodes;
            if (!rawNodes || typeof rawNodes !== 'object' || Array.isArray(rawNodes)) {
                throw new Error('GraphBuilder: generated nodes must be an object.');
            }
            const nodes = Object.fromEntries(
                Object.entries(rawNodes as Record<string, Record<string, unknown>>).map(([id, node]) => [
                    id,
                    {
                        ...node,
                        id: typeof node.id === 'string' ? node.id : id,
                        metadata: {
                            ...(node.metadata && typeof node.metadata === 'object' ? node.metadata : {}),
                            source: 'prompt',
                            createdBy: 'ai',
                        },
                    },
                ]),
            );
            const graph = await this.create({
                title: typeof generated.title === 'string' ? generated.title : normalized.slice(0, 120),
                rootId: typeof generated.rootId === 'string' ? generated.rootId : '',
                nodes: nodes as CreateKnowledgeGraphInput['nodes'],
                edges: Array.isArray(generated.edges) ? generated.edges as CreateKnowledgeGraphInput['edges'] : [],
                style: options.style ?? 'classic',
                layout: options.layout ?? 'hierarchical',
                sourceType: 'prompt',
                tags: options.tags ?? (Array.isArray(generated.tags) ? generated.tags.filter((x): x is string => typeof x === 'string') : []),
            });
            this.deps.eventBus.emit(EVENTS.GRAPH_BUILDER_GENERATION_COMPLETED, {
                requestId,
                graphId: graph.id,
                nodeCount: Object.keys(graph.nodes).length,
            });
            return graph;
        } catch (error) {
            const reason = error instanceof Error ? error.message : String(error);
            this.deps.eventBus.emit(EVENTS.GRAPH_BUILDER_GENERATION_FAILED, {
                requestId,
                reason: reason.slice(0, 500),
            });
            throw error;
        }
    }

    get(id: string): Promise<KnowledgeGraph | undefined> {
        return this.deps.repository.get(id);
    }

    list(filter: KnowledgeGraphFilter = {}): Promise<KnowledgeGraph[]> {
        return this.deps.repository.list(filter);
    }

    async update(id: string, changes: Partial<KnowledgeGraph>): Promise<KnowledgeGraph | undefined> {
        const updated = await this.deps.repository.update(id, changes);
        if (updated) {
            this.deps.eventBus.emit(EVENTS.GRAPH_BUILDER_UPDATED, {
                graphId: updated.id,
                version: updated.version,
                nodeCount: Object.keys(updated.nodes).length,
            });
        }
        return updated;
    }

    async delete(id: string): Promise<boolean> {
        const deleted = await this.deps.repository.delete(id);
        if (deleted) this.deps.eventBus.emit(EVENTS.GRAPH_BUILDER_DELETED, { graphId: id });
        return deleted;
    }
}
