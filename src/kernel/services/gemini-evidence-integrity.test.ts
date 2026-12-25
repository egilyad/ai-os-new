import { describe, expect, it } from 'vitest';
import type {
    GeminiAnomalyResult,
    GeminiClaimAnalysis,
    GeminiResearchTension,
} from '../contracts/gemini-research';
import { buildGeminiEvidenceIntegrityReport } from './gemini-evidence-integrity';

describe('buildGeminiEvidenceIntegrityReport', () => {
    it('deduplicates the same URL across fact-check, tensions and anomalies while retaining provenance', () => {
        const claims: GeminiClaimAnalysis[] = [{
            claimId: 'claim-1',
            claim: 'A measured improvement was reported.',
            assessment: 'supported',
            confidence: 0.72,
            reasoning: 'One retrieved record supports the claim.',
            evidenceMode: 'retrieved_context',
            evidence: [{
                evidenceId: 'E1',
                title: 'Study A',
                uri: 'https://example.org/paper/1',
                snippet: 'The measured outcome improved.',
                relevanceScore: 0.9,
                sourceType: 'arxiv',
                retrievedAt: 100,
                corroboration: 'not_independently_verified',
            }],
        }];
        const tensions: GeminiResearchTension[] = [{
            topic: 'Effectiveness',
            description: 'Studies report different outcomes.',
            status: 'unresolved',
            unresolvedQuestions: ['Were the populations comparable?'],
            positions: [{
                label: 'Positive',
                summary: 'An improvement was reported.',
                evidence: [{
                    evidenceId: 'R1',
                    source: {
                        title: 'Study A duplicate',
                        uri: 'https://EXAMPLE.org/paper/1/',
                        snippet: 'Same record with a trailing slash.',
                        relevanceScore: 0.8,
                        sourceType: 'arxiv',
                        retrievedAt: 101,
                        corroboration: 'not_independently_verified',
                    },
                }],
            }],
        }];
        const anomalies: GeminiAnomalyResult = {
            status: 'complete',
            anomalies: [{
                type: 'contradiction',
                severity: 'warning',
                evidenceBasis: 'observed',
                description: 'A session note records a competing result.',
                evidence: [{
                    evidenceId: 'S1',
                    source: {
                        title: 'Study A',
                        uri: 'https://example.org/paper/1',
                        snippet: 'Same paper from anomaly context.',
                        relevanceScore: 0.7,
                        sourceType: 'arxiv',
                        retrievedAt: 102,
                        corroboration: 'not_independently_verified',
                    },
                }],
                affectedClaims: [{ claimId: 'claim-1', text: 'A measured improvement was reported.' }],
                unresolvedQuestions: [],
                recommendation: 'Compare methods.',
            }],
        };

        const report = buildGeminiEvidenceIntegrityReport(claims, anomalies, tensions);

        expect(report.status).toBe('complete');
        expect(report.evidence).toHaveLength(1);
        expect(report.evidence[0]?.integrityId).toBe('EI1');
        expect(report.evidence[0]?.references).toEqual(expect.arrayContaining([
            { surface: 'fact_check', referenceId: 'claim-1:E1' },
            { surface: 'tension', referenceId: 'R1' },
            { surface: 'anomaly', referenceId: 'S1' },
        ]));
        expect(report.claims[0]?.integrityEvidenceIds).toEqual(['EI1']);
        expect(report.tensions[0]?.positions[0]?.integrityEvidenceIds).toEqual(['EI1']);
        expect(report.anomalies[0]?.integrityEvidenceIds).toEqual(['EI1']);
    });

    it('does not merge distinct case-sensitive paths and rejects unsafe URLs', () => {
        const claims: GeminiClaimAnalysis[] = [{
            claimId: 'claim-2',
            claim: 'Two separate paths.',
            assessment: 'partially_supported',
            confidence: 0.4,
            reasoning: 'Two records.',
            evidenceMode: 'retrieved_context',
            evidence: [
                {
                    evidenceId: 'E1',
                    title: 'Upper path',
                    uri: 'https://example.org/Study',
                    snippet: 'Upper-case path.',
                    relevanceScore: 0.8,
                    sourceType: 'arxiv',
                    retrievedAt: 100,
                    corroboration: 'not_independently_verified',
                },
                {
                    evidenceId: 'E2',
                    title: 'Unsafe scheme',
                    uri: 'javascript:alert(1)',
                    snippet: 'Must be excluded.',
                    relevanceScore: 0.8,
                    sourceType: 'web',
                    retrievedAt: 100,
                    corroboration: 'not_independently_verified',
                },
                {
                    evidenceId: 'E3',
                    title: 'Lower path',
                    uri: 'https://example.org/study',
                    snippet: 'Lower-case path.',
                    relevanceScore: 0.8,
                    sourceType: 'arxiv',
                    retrievedAt: 100,
                    corroboration: 'not_independently_verified',
                },
            ],
        }];
        const anomalies: GeminiAnomalyResult = { status: 'complete', anomalies: [] };

        const report = buildGeminiEvidenceIntegrityReport(claims, anomalies);

        expect(report.evidence).toHaveLength(2);
        expect(report.claims[0]?.integrityEvidenceIds).toHaveLength(2);
    });

    it('keeps an inconclusive anomaly scan from becoming a complete integrity report', () => {
        const report = buildGeminiEvidenceIntegrityReport([], {
            status: 'inconclusive',
            anomalies: [],
        });

        expect(report.status).toBe('inconclusive');
        expect(report.evidence).toEqual([]);
    });

    it('reports retrieval-record age separately from publication age and keeps model confidence distinct', () => {
        const asOf = Date.UTC(2026, 11, 21);
        const claims: GeminiClaimAnalysis[] = [{
            claimId: 'claim-lifecycle',
            claim: 'Three records were retrieved.',
            assessment: 'supported',
            confidence: 0.91,
            reasoning: 'Model assessment.',
            evidenceMode: 'retrieved_context',
            evidence: [
                { evidenceId: 'E1', title: 'Record one', uri: 'https://www.example.org/paper/one', snippet: 'First.', relevanceScore: 0.8, sourceType: 'arxiv', retrievedAt: asOf - 2 * 86_400_000, corroboration: 'not_independently_verified' },
                { evidenceId: 'E2', title: 'Record two', uri: 'https://example.org/paper/two', snippet: 'Second.', relevanceScore: 0.8, sourceType: 'arxiv', retrievedAt: asOf - 20 * 86_400_000, corroboration: 'not_independently_verified' },
                { evidenceId: 'E3', title: 'Record three', uri: 'https://another.example.net/paper/three', snippet: 'Third.', relevanceScore: 0.8, sourceType: 'crossref', retrievedAt: asOf - 60 * 86_400_000, corroboration: 'not_independently_verified' },
            ],
        }];

        const report = buildGeminiEvidenceIntegrityReport(claims, { status: 'complete', anomalies: [] }, [], asOf);

        expect(report.evidence.map((item) => item.ageDays)).toEqual([2, 20, 60]);
        expect(report.evidence.map((item) => item.freshness)).toEqual(['fresh', 'recent', 'stale']);
        expect(report.evidence[0]?.sourceClusterId).toBe(report.evidence[1]?.sourceClusterId);
        expect(report.evidence[0]?.sourceClusterReason).toBe('domain');
        expect(report.evidence[2]?.sourceClusterId).not.toBe(report.evidence[0]?.sourceClusterId);
        expect(report.claims[0]?.confidence).toBe(0.91);
        expect(report.claims[0]?.evidenceContext).toEqual({
            citedSourceCount: 3,
            distinctDomainCount: 2,
            sourceDiversity: 'multiple_domains_unverified',
            freshness: 'fresh',
        });
    });

    it('marks missing retrieval timestamps as unknown rather than fresh', () => {
        const claims: GeminiClaimAnalysis[] = [{
            claimId: 'claim-unknown-age',
            claim: 'Timestamp is missing.',
            assessment: 'unverifiable',
            confidence: 0,
            reasoning: 'No timestamp metadata.',
            evidenceMode: 'retrieved_context',
            evidence: [{
                evidenceId: 'E1',
                title: 'Untimestamped record',
                uri: 'https://example.org/untimestamped',
                snippet: 'No timestamp.',
                relevanceScore: 0.5,
                sourceType: 'web',
                retrievedAt: 0,
                corroboration: 'not_independently_verified',
            }],
        }];

        const report = buildGeminiEvidenceIntegrityReport(claims, { status: 'complete', anomalies: [] }, [], Date.UTC(2026, 11, 21));

        expect(report.evidence[0]?.ageDays).toBeNull();
        expect(report.evidence[0]?.freshness).toBe('unknown');
        expect(report.claims[0]?.evidenceContext.freshness).toBe('unknown');
    });

});
