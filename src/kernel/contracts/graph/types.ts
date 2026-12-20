import { z } from 'zod';

export const GraphNodeSourceSchema = z.enum([
    'prompt',
    'youtube',
    'url',
    'pdf',
    'image',
    'chat',
    'auto',
]);

export const KnowledgeGraphSourceSchema = z.object({
    id: z.string().min(1),
    kind: z.enum(['youtube', 'url', 'pdf', 'image']),
    sourceRef: z.string().min(1).max(2048),
    title: z.string().max(500).optional(),
    capturedAt: z.number().int().nonnegative(),
    extractedText: z.string().max(50_000).optional(),
});

export const GraphEvidenceSchema = z.object({
    id: z.string().min(1),
    sourceId: z.string().min(1),
    sourceRef: z.string().min(1).max(2048),
    quote: z.string().min(1).max(2000),
    locator: z.object({
        kind: z.literal('text'),
        startOffset: z.number().int().nonnegative(),
        endOffset: z.number().int().positive(),
    }).refine((locator) => locator.endOffset > locator.startOffset, {
        message: 'Evidence endOffset must be greater than startOffset.',
    }),
});

export const GraphNodeSchema = z.object({
    id: z.string().min(1),
    parentId: z.string().min(1).nullable(),
    title: z.string().min(1),
    content: z.string().optional(),
    children: z.array(z.string()),
    position: z.object({ x: z.number().finite(), y: z.number().finite() }).optional(),
    style: z.object({
        color: z.string().optional(),
        icon: z.string().optional(),
        collapsed: z.boolean().optional(),
    }).optional(),
    metadata: z.object({
        source: GraphNodeSourceSchema.optional(),
        sourceRef: z.string().max(2048).optional(),
        evidence: z.array(GraphEvidenceSchema).max(20).optional(),
        confidence: z.number().min(0).max(1).optional(),
        tags: z.array(z.string()).optional(),
        images: z.array(z.string()).optional(),
        createdBy: z.enum(['user', 'ai']).optional(),
    }).optional(),
});

export const GraphEdgeSchema = z.object({
    id: z.string().min(1),
    source: z.string().min(1),
    target: z.string().min(1),
    label: z.string().optional(),
    type: z.enum(['hierarchy', 'relation', 'reference']).optional(),
});

export const KnowledgeGraphStyleSchema = z.enum([
    'classic',
    'outline',
    'sticky',
    'editorial',
]);
export const KnowledgeGraphLayoutSchema = z.enum([
    'radial',
    'hierarchical',
    'force',
    'manual',
]);
export const KnowledgeGraphSourceTypeSchema = z.enum([
    'prompt',
    'youtube',
    'url',
    'pdf',
    'image',
    'chat',
    'mixed',
]);

const KnowledgeGraphBaseSchema = z.object({
    id: z.string().min(1),
    title: z.string().min(1),
    rootId: z.string().min(1),
    nodes: z.record(z.string(), GraphNodeSchema),
    edges: z.array(GraphEdgeSchema),
    sources: z.array(KnowledgeGraphSourceSchema).max(100).optional(),
    style: KnowledgeGraphStyleSchema,
    layout: KnowledgeGraphLayoutSchema,
    sourceType: KnowledgeGraphSourceTypeSchema,
    sourceRef: z.string().optional(),
    version: z.number().int().positive(),
    createdAt: z.number().int().nonnegative(),
    updatedAt: z.number().int().nonnegative(),
    tags: z.array(z.string()).optional(),
});

export const KnowledgeGraphSchema = KnowledgeGraphBaseSchema.superRefine((graph, ctx) => {
    if (!graph.nodes[graph.rootId]) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['rootId'], message: 'Root node must exist in nodes.' });
    }
    const sources = new Map((graph.sources ?? []).map((source) => [source.id, source]));
    for (const [nodeId, node] of Object.entries(graph.nodes)) {
        for (const [evidenceIndex, evidence] of (node.metadata?.evidence ?? []).entries()) {
            const source = sources.get(evidence.sourceId);
            if (!source) {
                ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['nodes', nodeId, 'metadata', 'evidence', evidenceIndex, 'sourceId'], message: 'Evidence must reference a source snapshot in this graph.' });
                continue;
            }
            if (source.sourceRef !== evidence.sourceRef) {
                ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['nodes', nodeId, 'metadata', 'evidence', evidenceIndex, 'sourceRef'], message: 'Evidence sourceRef must match its source snapshot.' });
            }
            if (!source.extractedText || evidence.locator.endOffset > source.extractedText.length ||
                source.extractedText.slice(evidence.locator.startOffset, evidence.locator.endOffset) !== evidence.quote) {
                ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['nodes', nodeId, 'metadata', 'evidence', evidenceIndex, 'locator'], message: 'Evidence quote and offsets must match the persisted extracted-text snapshot.' });
            }
        }
    }
});

export type GraphNodeSource = z.infer<typeof GraphNodeSourceSchema>;
export type GraphEvidence = z.infer<typeof GraphEvidenceSchema>;
export type KnowledgeGraphSource = z.infer<typeof KnowledgeGraphSourceSchema>;
export type GraphNode = z.infer<typeof GraphNodeSchema>;
export type GraphEdge = z.infer<typeof GraphEdgeSchema>;
export type KnowledgeGraphStyle = z.infer<typeof KnowledgeGraphStyleSchema>;
export type KnowledgeGraphLayout = z.infer<typeof KnowledgeGraphLayoutSchema>;
export type KnowledgeGraphSourceType = z.infer<typeof KnowledgeGraphSourceTypeSchema>;
export type KnowledgeGraph = z.infer<typeof KnowledgeGraphSchema>;

export const KnowledgeGraphVersionSchema = z.object({
    id: z.string().min(1),
    graphId: z.string().min(1),
    version: z.number().int().positive(),
    snapshot: KnowledgeGraphSchema,
    createdAt: z.number().int().nonnegative(),
});

export type KnowledgeGraphVersion = z.infer<typeof KnowledgeGraphVersionSchema>;


export const CreateKnowledgeGraphInputSchema = KnowledgeGraphBaseSchema.omit({
    id: true,
    version: true,
    createdAt: true,
    updatedAt: true,
});

export type CreateKnowledgeGraphInput = z.infer<typeof CreateKnowledgeGraphInputSchema>;
export type KnowledgeGraphFilter = {
    sourceType?: KnowledgeGraphSourceType;
    tags?: string[];
};
