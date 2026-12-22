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

import { computeAnomalies, computeFactCheck } from './research-algorithms';
import type { ResearchSession, ResearchSource, ResearchClaim } from '../contracts/research-engine';

function factCheckSource(id: string, title: string): ResearchSource {
    return {
        id,
        title,
        url: `https://example.org/${title.toLowerCase().replace(/\\s+/g, '-')}`,
        snippet: `Evidence record for ${title}.`,
        category: 'academic',
        sourceType: 'arxiv',
        relevanceScore: 0.99,
        timestamp: 1,
    };
}

function factCheckClaim(
    id: string,
    sourceId: string,
    contradictions: string[] = [],
    text = 'The research finding is accurate and reliable.',
): ResearchClaim {
    return { id, text, sourceId, confidence: 0.99, contradictions, timestamp: 1 };
}

function factCheckSession(
    loops: ResearchSession['loops'],
): ResearchSession {
    return {
        id: 'fact-check-regression',
        title: 'Fact check regression',
        initialQuestion: 'Check evidence attribution',
        loops,
        status: 'complete',
        createdAt: 1,
        updatedAt: 1,
    };
}

describe('computeFactCheck evidence attribution', () => {
    it('does not treat high extractor confidence or similar text as supporting evidence', () => {
        const claim = factCheckClaim('claim-a', 'source-a');
        const similarClaim = factCheckClaim(
            'claim-b',
            'source-b',
            [],
            'The research finding is accurate and reliable in every respect.',
        );
        const session = factCheckSession([{
            question: { id: 'q1', text: 'Check', parentId: null, depth: 0, timestamp: 1 },
            sources: [factCheckSource('source-a', 'Study A'), factCheckSource('source-b', 'Study B')],
            claims: [claim, similarClaim],
            synthesis: null,
            status: 'complete',
            startedAt: 1,
        }]);

        const result = computeFactCheck(session);

        expect(result.checks).toHaveLength(2);
        expect(result.checks.every((check) => check.status === 'unverifiable')).toBe(true);
        expect(result.checks.every((check) => check.supportingSources.length === 0)).toBe(true);
        expect(result.checks.every((check) => check.confidence === 0)).toBe(true);
        expect(result.overallAccuracy).toBe(0);
        expect(result.verifiedCount).toBe(0);
    });

    it('does not resolve a contradiction through a source in another loop with a colliding ID', () => {
        const target = factCheckClaim('claim-target', 'shared-source');
        const unrelated = factCheckClaim('claim-unrelated', 'shared-source');
        const session = factCheckSession([
            {
                question: { id: 'q1', text: 'First loop', parentId: null, depth: 0, timestamp: 1 },
                sources: [factCheckSource('shared-source', 'First loop source')],
                claims: [factCheckClaim('claim-main', 'main-source', ['claim-target'])],
                synthesis: null,
                status: 'complete',
                startedAt: 1,
            },
            {
                question: { id: 'q2', text: 'Second loop', parentId: 'q1', depth: 1, timestamp: 2 },
                sources: [factCheckSource('shared-source', 'Second loop source')],
                claims: [target, unrelated],
                synthesis: null,
                status: 'complete',
                startedAt: 2,
            },
        ]);

        const result = computeFactCheck(session);
        const mainCheck = result.checks.find((check) => check.claim.includes('research finding'));

        expect(mainCheck?.status).toBe('unverifiable');
        expect(mainCheck?.contradictingSources).toEqual([]);
    });

    it('marks a claim contradicted only when its linked claim resolves to another source in the same loop', () => {
        const session = factCheckSession([{
            question: { id: 'q1', text: 'Check', parentId: null, depth: 0, timestamp: 1 },
            sources: [factCheckSource('source-a', 'Study A'), factCheckSource('source-b', 'Study B')],
            claims: [
                factCheckClaim('claim-a', 'source-a', ['claim-b']),
                factCheckClaim('claim-b', 'source-b'),
            ],
            synthesis: null,
            status: 'complete',
            startedAt: 1,
        }]);

        const result = computeFactCheck(session);
        const mainCheck = result.checks.find((check) => check.claim === 'The research finding is accurate and reliable.');

        expect(mainCheck?.status).toBe('contradicted');
        expect(mainCheck?.contradictingSources).toHaveLength(1);
        expect(mainCheck?.contradictingSources[0]?.id).toBe('source-b');
        expect(mainCheck?.supportingSources).toEqual([]);
    });
    it('does not choose an arbitrary source when a contradiction source ID is duplicated within a loop', () => {
        const session = factCheckSession([{
            question: { id: 'q1', text: 'Check', parentId: null, depth: 0, timestamp: 1 },
            sources: [
                factCheckSource('source-a', 'Study A'),
                factCheckSource('shared-source', 'Study B'),
                factCheckSource('shared-source', 'Study C'),
            ],
            claims: [
                factCheckClaim('claim-a', 'source-a', ['claim-b']),
                factCheckClaim('claim-b', 'shared-source'),
            ],
            synthesis: null,
            status: 'complete',
            startedAt: 1,
        }]);

        const result = computeFactCheck(session);
        const mainCheck = result.checks[0];

        expect(mainCheck?.status).toBe('unverifiable');
        expect(mainCheck?.contradictingSources).toEqual([]);
    });

});

describe('computeAnomalies evidence attribution', () => {
    it('does not create contradiction anomalies from references in another loop', () => {
        const session = factCheckSession([
            {
                question: { id: 'q1', text: 'First loop', parentId: null, depth: 0, timestamp: 1 },
                sources: [factCheckSource('source-a', 'Study A')],
                claims: [factCheckClaim('claim-a', 'source-a', ['claim-b'])],
                synthesis: null,
                status: 'complete',
                startedAt: 1,
            },
            {
                question: { id: 'q2', text: 'Second loop', parentId: 'q1', depth: 1, timestamp: 2 },
                sources: [factCheckSource('source-b', 'Study B')],
                claims: [factCheckClaim('claim-b', 'source-b')],
                synthesis: null,
                status: 'complete',
                startedAt: 2,
            },
        ]);

        const result = computeAnomalies(session);

        expect(result.anomalies.filter((anomaly) => anomaly.type === 'contradiction')).toEqual([]);
    });

    it('reports one contradiction for a reciprocal pair with unique distinct sources', () => {
        const session = factCheckSession([{
            question: { id: 'q1', text: 'Check', parentId: null, depth: 0, timestamp: 1 },
            sources: [factCheckSource('source-a', 'Study A'), factCheckSource('source-b', 'Study B')],
            claims: [
                factCheckClaim('claim-a', 'source-a', ['claim-b']),
                factCheckClaim('claim-b', 'source-b', ['claim-a']),
            ],
            synthesis: null,
            status: 'complete',
            startedAt: 1,
        }]);

        const result = computeAnomalies(session);
        const contradictions = result.anomalies.filter((anomaly) => anomaly.type === 'contradiction');

        expect(contradictions).toHaveLength(1);
        expect(contradictions[0]?.sources).toEqual(['source-a', 'source-b']);
        expect(contradictions[0]?.affectedClaims).toEqual(['claim-a', 'claim-b']);
        expect(result.warningCount).toBe(2); // contradiction plus the low-data warning
    });

    it('does not attach an outdated source to claims from another loop with the same source ID', () => {
        const session = factCheckSession([
            {
                question: { id: 'q1', text: 'First loop', parentId: null, depth: 0, timestamp: 1 },
                sources: [
                    factCheckSource('old-a', 'Old A'),
                    factCheckSource('old-b', 'Old B'),
                    factCheckSource('old-c', 'Old C'),
                ],
                claims: [
                    factCheckClaim('old-claim-a', 'old-a'),
                    factCheckClaim('old-claim-b', 'old-b'),
                    factCheckClaim('old-claim-c', 'old-c'),
                ],
                synthesis: null,
                status: 'complete',
                startedAt: 1,
            },
            {
                question: { id: 'q2', text: 'Second loop', parentId: 'q1', depth: 1, timestamp: 2 },
                sources: [factCheckSource('old-a', 'New A')],
                claims: [factCheckClaim('new-claim', 'old-a')],
                synthesis: null,
                status: 'complete',
                startedAt: 2,
            },
        ]);

        const result = computeAnomalies(session);
        const outdated = result.anomalies.find((anomaly) => anomaly.type === 'outdated_info');

        expect(outdated?.affectedClaims).toEqual(['old-claim-a', 'old-claim-b', 'old-claim-c']);
        expect(outdated?.affectedClaims).not.toContain('new-claim');
    });
});
