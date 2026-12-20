import type { ILifecycle } from './lifecycle';
import type {
    CreateKnowledgeGraphInput,
    KnowledgeGraph,
    KnowledgeGraphFilter,
} from './graph/types';
import type { KnowledgeGraphLayout, KnowledgeGraphStyle } from './graph/types';

export interface GenerateGraphOptions {
    style?: KnowledgeGraphStyle;
    layout?: KnowledgeGraphLayout;
    tags?: string[];
}

export type GraphSourceKind = 'youtube' | 'url' | 'pdf' | 'image';

export interface GraphSourceInput {
    kind: GraphSourceKind;
    sourceRef: string;
    title?: string;
    url?: string;
    mimeType?: string;
    /** Raw base64 payload without a data: URL prefix. Used for PDF/image sources. */
    dataB64?: string;
    signal?: AbortSignal;
}

export interface AutoExpandOptions {
    maxSteps?: number;
    maxDepth?: number;
    maxChildrenPerStep?: number;
    signal?: AbortSignal;
    onStep?: (step: { step: number; nodeId: string; nodeTitle: string; added: number; rationale: string }) => void;
}

export interface AutoExpandResult {
    graphId: string;
    stepsCompleted: number;
    nodesAdded: number;
    stopped: boolean;
}

export interface AutoExpandProposal {
    parentNodeId: string;
    parentTitle: string;
    rationale: string;
    children: Array<{ title: string; content?: string }>;
}

export interface AutoExpandPreview {
    graphId: string;
    baseVersion: number;
    proposals: AutoExpandProposal[];
    stepsPlanned: number;
    nodesProposed: number;
}

export interface AutoExpandAcceptResult {
    graph: KnowledgeGraph;
    undoToken: string;
    nodesAdded: number;
}

export interface IGraphBuilderService extends ILifecycle {
    create(input: CreateKnowledgeGraphInput): Promise<KnowledgeGraph>;
    generateFromPrompt(prompt: string, options?: GenerateGraphOptions): Promise<KnowledgeGraph>;
    generateFromSource(input: GraphSourceInput): Promise<KnowledgeGraph>;
    get(id: string): Promise<KnowledgeGraph | undefined>;
    list(filter?: KnowledgeGraphFilter): Promise<KnowledgeGraph[]>;
    update(id: string, changes: Partial<KnowledgeGraph>): Promise<KnowledgeGraph | undefined>;
    delete(id: string): Promise<boolean>;
    previewAutoExpand(id: string, options?: Omit<AutoExpandOptions, 'onStep'>): Promise<AutoExpandPreview>;
    acceptAutoExpand(preview: AutoExpandPreview): Promise<AutoExpandAcceptResult>;
    undoAutoExpand(graphId: string, undoToken: string): Promise<KnowledgeGraph | undefined>;
    autoExpand(id: string, options?: AutoExpandOptions): Promise<AutoExpandResult>;
}
