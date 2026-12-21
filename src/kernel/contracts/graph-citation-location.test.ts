import { describe, expect, it } from 'vitest';
import { formatCitationLocation, RichCitationLocationSchema } from './graph-citation-location';

describe('RichCitationLocation', () => {
    it('formats PDF, YouTube, web and text locations', () => {
        expect(formatCitationLocation({ kind: 'pdf_page', page: 4, quote: 'Evidence' })).toBe('p. 4');
        expect(formatCitationLocation({ kind: 'youtube_timestamp', startSec: 125.9, quote: 'Evidence' })).toBe('2:05');
        expect(formatCitationLocation({ kind: 'web_selector', url: 'https://example.com/article', cssSelector: 'main p:nth-of-type(2)', quote: 'Evidence' }))
            .toBe('https://example.com/article (main p:nth-of-type(2))');
        expect(formatCitationLocation({ kind: 'text_offset', startOffset: 10, endOffset: 20, quote: 'Evidence' }))
            .toBe('chars 10-20');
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
