import { z } from 'zod';

const CitationQuoteSchema = z.string().min(1).max(2_000);

/**
 * Source-specific, displayable citation coordinates.
 * Bounding boxes use normalized [x, y, width, height] values in the 0..1 range.
 */
const RichCitationLocationBaseSchema = z.discriminatedUnion('kind', [
    z.object({
        kind: z.literal('pdf_page'),
        page: z.number().int().positive(),
        quote: CitationQuoteSchema,
        bbox: z.tuple([
            z.number().min(0).max(1),
            z.number().min(0).max(1),
            z.number().min(0).max(1),
            z.number().min(0).max(1),
        ]).optional(),
    }),
    z.object({
        kind: z.literal('youtube_timestamp'),
        startSec: z.number().finite().min(0),
        endSec: z.number().finite().min(0).optional(),
        quote: CitationQuoteSchema,
    }),
    z.object({
        kind: z.literal('web_selector'),
        url: z.string().url().max(2_048),
        cssSelector: z.string().trim().min(1).max(500).optional(),
        quote: CitationQuoteSchema,
    }),
    z.object({
        kind: z.literal('text_offset'),
        startOffset: z.number().int().nonnegative(),
        endOffset: z.number().int().positive(),
        quote: CitationQuoteSchema,
    }),
]);

export const RichCitationLocationSchema = RichCitationLocationBaseSchema.superRefine((location, ctx) => {
    if (location.kind === 'pdf_page' && location.bbox) {
        const [x, y, width, height] = location.bbox;
        if (x + width > 1 || y + height > 1) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['bbox'],
                message: 'Normalized PDF evidence bounds must remain inside the page.',
            });
        }
    }
    if (location.kind === 'youtube_timestamp' &&
        location.endSec !== undefined && location.endSec < location.startSec) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['endSec'],
            message: 'Citation endSec must not precede startSec.',
        });
    }
    if (location.kind === 'web_selector') {
        try {
            if (new URL(location.url).protocol !== 'https:') throw new Error('https required');
        } catch {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['url'],
                message: 'Web citation URLs must be absolute HTTPS URLs.',
            });
        }
    }
    if (location.kind === 'text_offset' && location.endOffset <= location.startOffset) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['endOffset'],
            message: 'Citation endOffset must be greater than startOffset.',
        });
    }
});

export type RichCitationLocation = z.infer<typeof RichCitationLocationSchema>;

export function formatCitationLocation(location: RichCitationLocation): string {
    switch (location.kind) {
        case 'pdf_page':
            return 'p. ' + location.page;
        case 'youtube_timestamp': {
            const minutes = Math.floor(location.startSec / 60);
            const seconds = String(Math.floor(location.startSec % 60)).padStart(2, '0');
            return minutes + ':' + seconds;
        }
        case 'web_selector':
            return location.cssSelector
                ? location.url + ' (' + location.cssSelector + ')'
                : location.url;
        case 'text_offset':
            return 'chars ' + location.startOffset + '-' + location.endOffset;
    }
}
