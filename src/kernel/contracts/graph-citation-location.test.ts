import { describe, expect, it } from 'vitest';
import { formatCitationLocation, RichCitationLocationSchema } from './graph-citation-location';
import { KnowledgeGraphSchema } from './graph/types';

describe('RichCitationLocation', () => {
    it('formats PDF, YouTube, web and text locations', () => {
        expect(formatCitationLocation({ kind: 'pdf_page', page: 4, quote: 'Evidence' })).toBe('p. 4');
        expect(formatCitationLocation({ kind: 'youtube_timestamp', startSec: 125.9, quote: 'Evidence' })).toBe('2:05');
        expect(formatCitationLocation({ kind: 'web_selector', url: 'https://example.com/article', cssSelector: 'main p:nth-of-type(2)', quote: 'Evidence' }))
            .toBe('https://example.com/article (main p:nth-of-type(2))');
        expect(formatCitationLocation({ kind: 'text_offset', startOffset: 10, endOffset: 20, quote: 'Evidence' }))
            .toBe('chars 10-20');
    });

    it('binds rich web citations to the exact evidence quote and source origin', () => {
        const graph = {
            id: 'kg-1',
            title: 'Research',
            rootId: 'root',
            nodes: {
                root: {
                    id: 'root', parentId: null, title: 'Research', children: [],
                    metadata: {
                        evidence: [{
                            id: 'ev-1',
                            sourceId: 'src-1',
                            sourceRef: 'https://example.com/article',
                            quote: 'Exact evidence.',
                            locator: { kind: 'text', startOffset: 0, endOffset: 15 },
                            location: {
                                kind: 'web_selector',
                                url: 'https://example.com/article',
                                cssSelector: 'main p',
                                quote: 'Exact evidence.',
                            },
                        }],
                    },
                },
            },
            edges: [],
            sources: [{
                id: 'src-1',
                kind: 'url',
                sourceRef: 'https://example.com/article',
                capturedAt: 1,
                extractedText: 'Exact evidence.',
            }],
            style: 'classic',
            layout: 'hierarchical',
            sourceType: 'url',
            version: 1,
            createdAt: 1,
            updatedAt: 1,
        };

        expect(KnowledgeGraphSchema.safeParse(graph).success).toBe(true);
        const crossOrigin = structuredClone(graph);
        crossOrigin.nodes.root.metadata.evidence[0].location.url = 'https://other.example/article';
        expect(KnowledgeGraphSchema.safeParse(crossOrigin).success).toBe(false);
        const mismatchedQuote = structuredClone(graph);
        mismatchedQuote.nodes.root.metadata.evidence[0].location.quote = 'A different quote.';
        expect(KnowledgeGraphSchema.safeParse(mismatchedQuote).success).toBe(false);
    });

    it('rejects invalid page bounds, timestamp ranges, web protocols and text spans', () => {
        expect(RichCitationLocationSchema.safeParse({
            kind: 'pdf_page', page: 1, quote: 'Evidence', bbox: [0.8, 0.8, 0.4, 0.4],
        }).success).toBe(false);
        expect(RichCitationLocationSchema.safeParse({
            kind: 'youtube_timestamp', startSec: 30, endSec: 10, quote: 'Evidence',
        }).success).toBe(false);
        expect(RichCitationLocationSchema.safeParse({
            kind: 'web_selector', url: 'http://example.com', quote: 'Evidence',
        }).success).toBe(false);
        expect(RichCitationLocationSchema.safeParse({
            kind: 'text_offset', startOffset: 20, endOffset: 10, quote: 'Evidence',
        }).success).toBe(false);
    });
});
