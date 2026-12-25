import { z } from 'zod';
import { RichCitationLocationSchema } from '../graph-citation-location';

export const GraphNodeSourceSchema = z.enum([
    'prompt',
    'youtube',
    'url',
    'pdf',
    'image',
    'chat',
    'auto',
]);

export const GraphSourcePageSchema = z.object({
    pageNumber: z.number().int().positive(),
    text: z.string().max(50_000),
});

export const KnowledgeGraphSourceSchema = z.object({
    id: z.string().min(1),
    kind: z.enum(['youtube', 'url', 'pdf', 'image']),
    sourceRef: z.string().min(1).max(2048),
    title: z.string().max(500).optional(),
    capturedAt: z.number().int().nonnegative(),
    extractedText: z.string().max(50_000).optional(),
    /** Page-indexed text snapshots are populated only by a page-aware PDF extractor. */
    pages: z.array(GraphSourcePageSchema).max(500).optional(),
}).superRefine((source, ctx) => {
    const pages = source.pages ?? [];
    const seen = new Set<number>();
    let totalTextLength = 0;
    pages.forEach((page, index) => {
        if (seen.has(page.pageNumber)) {
            ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['pages', index, 'pageNumber'], message: 'PDF page numbers must be unique within a source snapshot.' });
        }
        seen.add(page.pageNumber);
        totalTextLength += page.text.length;
    });
    if (totalTextLength > 50_000) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['pages'], message: 'Combined PDF page text must not exceed 50,000 characters.' });
    }
    if (pages.length && source.kind !== 'pdf') {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['pages'], message: 'Page-indexed text snapshots are supported only for PDF sources.' });
    }
});

export const GraphEvidenceLocatorSchema = z.discriminatedUnion('kind', [
    z.object({
        kind: z.literal('text'),
        startOffset: z.number().int().nonnegative(),
        endOffset: z.number().int().positive(),
    }),
    z.object({
        kind: z.literal('pdf_page'),
        pageNumber: z.number().int().positive(),
        startOffset: z.number().int().nonnegative(),
        endOffset: z.number().int().positive(),
    }),
]).refine((locator) => locator.endOffset > locator.startOffset, {
    message: 'Evidence endOffset must be greater than startOffset.',
});

export const GraphEvidenceSchema = z.object({
    id: z.string().min(1),
    sourceId: z.string().min(1),
    sourceRef: z.string().min(1).max(2048),
    quote: z.string().min(1).max(2000),
    locator: GraphEvidenceLocatorSchema,
    /** Optional modality-aware citation coordinates; absent on legacy evidence. */
    location: RichCitationLocationSchema.optional(),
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
        /** Source snapshot IDs contributing to this node after graph merges. */
        sourceIds: z.array(z.string().min(1)).max(200).optional(),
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
    sources: z.array(KnowledgeGraphSourceSchema).optional(),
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
            const locator = evidence.locator;
            const pageSnapshot = locator.kind === 'pdf_page'
                ? source.pages?.find((page) => page.pageNumber === locator.pageNumber)
                : undefined;
            const evidenceText = locator.kind === 'pdf_page' ? pageSnapshot?.text : source.extractedText;
            if (locator.kind === 'pdf_page' && source.kind !== 'pdf') {
                ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['nodes', nodeId, 'metadata', 'evidence', evidenceIndex, 'locator'], message: 'PDF page evidence must reference a PDF source.' });
            }
            if (locator.kind === 'pdf_page' && !pageSnapshot) {
                ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['nodes', nodeId, 'metadata', 'evidence', evidenceIndex, 'locator', 'pageNumber'], message: 'Evidence must reference a page in the persisted PDF source snapshot.' });
            }
            if (!evidenceText || locator.endOffset > evidenceText.length ||
                evidenceText.slice(locator.startOffset, locator.endOffset) !== evidence.quote) {
                ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['nodes', nodeId, 'metadata', 'evidence', evidenceIndex, 'locator'], message: 'Evidence quote and offsets must match the persisted source text snapshot.' });
            }
            const location = evidence.location;
            if (location) {
                if (location.quote !== evidence.quote) {
                    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['nodes', nodeId, 'metadata', 'evidence', evidenceIndex, 'location', 'quote'], message: 'Rich citation quote must match the canonical evidence quote.' });
                }
                if (location.kind === 'pdf_page' &&
                    (source.kind !== 'pdf' || locator.kind !== 'pdf_page' || location.page !== locator.pageNumber)) {
                    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['nodes', nodeId, 'metadata', 'evidence', evidenceIndex, 'location'], message: 'PDF citation location must match the verified PDF page locator.' });
                }
                if (location.kind === 'youtube_timestamp' && source.kind !== 'youtube') {
                    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['nodes', nodeId, 'metadata', 'evidence', evidenceIndex, 'location'], message: 'YouTube timestamps must reference a YouTube source.' });
                }
                if (location.kind === 'web_selector') {
                    const sameOrigin = (() => {
                        try {
                            return source.kind === 'url' &&
                                new URL(location.url).origin === new URL(source.sourceRef).origin;
                        } catch {
                            return false;
                        }
                    })();
                    if (!sameOrigin) {
                        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['nodes', nodeId, 'metadata', 'evidence', evidenceIndex, 'location', 'url'], message: 'Web selector citation must remain on the source URL origin.' });
                    }
                }
                if (location.kind === 'text_offset' &&
                    (locator.kind !== 'text' || source.kind === 'pdf' ||
                        location.startOffset !== locator.startOffset ||
                        location.endOffset !== locator.endOffset)) {
                    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['nodes', nodeId, 'metadata', 'evidence', evidenceIndex, 'location'], message: 'Text citation offsets must match the verified text locator.' });
                }
            }
        }
    }
});

export type GraphNodeSource = z.infer<typeof GraphNodeSourceSchema>;
export type GraphEvidence = z.infer<typeof GraphEvidenceSchema>;
export type GraphEvidenceLocator = z.infer<typeof GraphEvidenceLocatorSchema>;
export type GraphSourcePage = z.infer<typeof GraphSourcePageSchema>;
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
