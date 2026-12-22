import { describe, expect, it } from 'vitest';
import { extractClaims } from './research-algorithms';
import type { ResearchSource } from '../contracts/research-engine';

describe('extractClaims', () => {
    it('does not classify lexically similar claims as contradictions', () => {
        const sources: ResearchSource[] = [
            {
                id: 'source-a',
                title: 'Study A',
                url: 'https://example.org/study-a',
                snippet: 'The treatment improves patient recovery outcomes significantly.',
                category: 'academic',
                sourceType: 'arxiv',
                relevanceScore: 0.9,
                timestamp: 1,
            },
            {
                id: 'source-b',
                title: 'Study B',
                url: 'https://example.org/study-b',
                snippet: 'The treatment improves patient recovery outcomes modestly.',
                category: 'academic',
                sourceType: 'pubmed',
                relevanceScore: 0.9,
                timestamp: 2,
            },
        ];

        const claims = extractClaims(sources, 'Does the treatment improve recovery?');

        expect(claims).toHaveLength(2);
        expect(claims.every((claim) => claim.contradictions.length === 0)).toBe(true);
    });
});
