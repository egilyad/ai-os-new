import { describe, expect, it, vi } from 'vitest';
import { computeAnomalies, computeFactCheck, computeSummary, extractClaims, searchSources } from './research-algorithms';
import type { ResearchClaim, ResearchSession, ResearchSource } from '../contracts/research-engine';
import type { ISourceAdapter } from '../contracts/research-adapter';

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


function factCheckSource(id: string, title: string): ResearchSource {
    return {
        id,
        title,
        url: `https://example.org/${title.toLowerCase().replace(/\s+/g, '-')}`,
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

describe('computeSummary evidence ranking', () => {
    it('does not let repeated source snippets dominate by repeating the same sentence', () => {
        const repeated = 'The regional survey measured household energy use across several seasons.';
        const independent = 'Independent measurements found substantial variation between the sampled regions.';
        const session = factCheckSession([{
            question: { id: 'q1', text: 'Compare household energy use', parentId: null, depth: 0, timestamp: 1 },
            sources: [
                { ...factCheckSource('s1', 'Study 1'), snippet: repeated },
                { ...factCheckSource('s2', 'Study 2'), snippet: repeated },
                { ...factCheckSource('s3', 'Study 3'), snippet: repeated },
                { ...factCheckSource('s4', 'Study 4'), snippet: independent },
            ],
            claims: [],
            synthesis: null,
            status: 'complete',
            startedAt: 1,
        }]);

        const result = computeSummary(session, 'extractive', 'brief');

        expect(result.summary).toContain(repeated);
        expect(result.sourceCount).toBe(4);
        expect(result.keyPoints[0]).toBe(repeated);
        expect(result.summary.split(repeated).length - 1).toBe(1);
    });

    it('deduplicates repeated sentences and excludes the research question from findings', () => {
        const finding = 'The final evaluation identified measurable improvements in system reliability.';
        const session = factCheckSession([{
            question: { id: 'q1', text: 'What improves system reliability in production?', parentId: null, depth: 0, timestamp: 1 },
            sources: [
                { ...factCheckSource('s1', 'Study 1'), snippet: `${finding} ${finding}` },
            ],
            claims: [],
            synthesis: {
                summary: finding,
                keyFindings: [finding],
                confidence: 0.8,
                gaps: [],
                newQuestions: [],
                timestamp: 1,
            },
            status: 'complete',
            startedAt: 1,
        }]);

        const result = computeSummary(session, 'hybrid', 'brief');

        expect(result.summary).toBe(finding);
        expect(result.keyPoints).toEqual([finding]);
        expect(result.summary).not.toContain('What improves system reliability');
    });

    it('keeps the generated summary within the selected word limit', () => {
        const longText = Array.from({ length: 30 }, (_, index) =>
            `Finding number ${index + 1} describes a distinct and independently recorded research outcome.`,
        ).join(' ');
        const session = factCheckSession([{
            question: { id: 'q1', text: 'Summarize the findings', parentId: null, depth: 0, timestamp: 1 },
            sources: [{ ...factCheckSource('s1', 'Long study'), snippet: longText }],
            claims: [],
            synthesis: null,
            status: 'complete',
            startedAt: 1,
        }]);

        const result = computeSummary(session, 'extractive', 'brief');

        expect(result.summary.split(/\s+/).filter(Boolean).length).toBeLessThanOrEqual(100);
    });
});


describe('searchSources cancellation propagation', () => {
    it('passes the caller AbortSignal through the registry and restricted fallback adapters', async () => {
        const controller = new AbortController();
        const fallbackSearch = vi.fn(async (_query: string, _config: unknown, signal?: AbortSignal) => {
            expect(signal).toBe(controller.signal);
            return [];
        });
        const restrictedAdapter = {
            isRestricted: true,
            search: fallbackSearch,
        } as unknown as ISourceAdapter;
        const searchAll = vi.fn(async (_query: string, _category?: undefined, signal?: AbortSignal) => {
            expect(signal).toBe(controller.signal);
            return new Map<string, ResearchSource[]>();
        });
        const registry = {
            searchAll,
            getAllAdapters: () => [restrictedAdapter],
            getConfig: () => ({ apiKeys: {}, enabledSources: [], rateLimits: {} }),
        };

        await searchSources('cancellation test', registry, controller.signal);

        expect(searchAll).toHaveBeenCalledOnce();
        expect(fallbackSearch).toHaveBeenCalledOnce();
    });

    it('does not start restricted fallback work after cancellation', async () => {
        const controller = new AbortController();
        controller.abort(new Error('cancelled'));
        const fallbackSearch = vi.fn();
        const registry = {
            searchAll: vi.fn(),
            getAllAdapters: () => [{
                isRestricted: true,
                search: fallbackSearch,
            } as unknown as ISourceAdapter],
            getConfig: () => ({ apiKeys: {}, enabledSources: [], rateLimits: {} }),
        };

        await expect(searchSources('cancelled query', registry, controller.signal)).rejects.toThrow('cancelled');
        expect(registry.searchAll).not.toHaveBeenCalled();
        expect(fallbackSearch).not.toHaveBeenCalled();
    });
});
