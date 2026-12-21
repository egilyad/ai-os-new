import { z } from 'zod';
import type { ILifecycle } from './lifecycle';
import type {
    CreateKnowledgeGraphInput,
    KnowledgeGraph,
    KnowledgeGraphFilter,
    KnowledgeGraphVersion,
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
    /** Merge the generated source branch into an existing user graph instead of creating a new graph. */
    targetGraphId?: string;
}

export const GraphSourceInputSchema = z.object({
    kind: z.enum(['youtube', 'url', 'pdf', 'image']),
    sourceRef: z.string().trim().min(1).max(2048),
    title: z.string().trim().max(200).optional(),
    url: z.string().url().max(2048).optional(),
    mimeType: z.string().max(100).optional(),
    dataB64: z.string().max(28_000_000).optional(),
    targetGraphId: z.string().trim().min(1).optional(),
}).superRefine((input, ctx) => {
    if ((input.kind === 'url' || input.kind === 'youtube') && !input.url) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['url'], message: 'URL sources require a valid URL.' });
    }
    if ((input.kind === 'pdf' || input.kind === 'image') && (!input.mimeType || !input.dataB64)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['dataB64'], message: 'File sources require a MIME type and base64 payload.' });
    }
});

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
    /** Merge a generated source graph into a user-owned graph with provenance and version history. */
    mergeSourceIntoGraph(graphId: string, incoming: CreateKnowledgeGraphInput & { sourceType: GraphSourceKind; sourceRef: string }): Promise<KnowledgeGraph>;
    get(id: string): Promise<KnowledgeGraph | undefined>;
    list(filter?: KnowledgeGraphFilter): Promise<KnowledgeGraph[]>;
    update(id: string, changes: Partial<KnowledgeGraph>): Promise<KnowledgeGraph | undefined>;
    delete(id: string): Promise<boolean>;
    previewAutoExpand(id: string, options?: Omit<AutoExpandOptions, 'onStep'>): Promise<AutoExpandPreview>;
    acceptAutoExpand(preview: AutoExpandPreview): Promise<AutoExpandAcceptResult>;
    undoAutoExpand(graphId: string, undoToken: string): Promise<KnowledgeGraph | undefined>;
    exportJSON(id: string): Promise<string>;
    exportMarkdown(id: string): Promise<string>;
    requestExport(id: string, format: 'json' | 'markdown' | 'png'): Promise<void>;
    indexInMemory(id: string): Promise<{ graphId: string; indexed: number; version: number }>;
    listVersions(id: string): Promise<KnowledgeGraphVersion[]>;
    restoreVersion(id: string, version: number): Promise<KnowledgeGraph | undefined>;
    autoExpand(id: string, options?: AutoExpandOptions): Promise<AutoExpandResult>;
}
