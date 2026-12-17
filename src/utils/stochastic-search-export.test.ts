import { describe, expect, it } from 'vitest';
import type {
    StochasticResearchRecord,
    StochasticRunRecord,
} from '../kernel/contracts/stochastic-search';
import {
    renderRawResearchMarkdown,
    renderResearchResultMarkdown,
} from './stochastic-search-export';
import type { StochasticFindingRecord } from '../kernel/contracts/stochastic-search';

const research: StochasticResearchRecord = {
    id: 'research-1',
    title: 'Test',
    question: 'Question',
    provider: 'mock',
    model: 'model',
    runCount: 1,
    concurrency: 1,
    temperature: 1,
    maxTokens: 100,
    status: 'completed',
    createdAt: 1,
    updatedAt: 1,
};

describe('renderRawResearchMarkdown', () => {
    it('keeps full original answers, metadata, errors, and run anchors', () => {
        const runs: StochasticRunRecord[] = [
            {
                id: 'r1',
                researchId: 'research-1',
                sequence: 1,
                status: 'completed',
                provider: 'mock',
                model: 'model',
                temperature: 1,
                maxTokens: 100,
                prompt: 'Question',
                answer: 'answer with ``` inside',
                attemptCount: 1,
                createdAt: 1,
                latencyMs: 12,
                tokens: 4,
            },
            {
                id: 'r2',
                researchId: 'research-1',
                sequence: 2,
                status: 'failed',
                provider: 'mock',
                model: 'model',
                temperature: 1,
                maxTokens: 100,
                prompt: 'Question',
                error: 'temporary error',
                attemptCount: 2,
                createdAt: 1,
            },
        ];
        const markdown = renderRawResearchMarkdown(research, runs);
        expect(markdown).toContain('## RUN-001');
        expect(markdown).toContain('answer with ``` inside');
        expect(markdown).toContain('temporary error');
        expect(markdown).toContain('**Токены:** 4');
    });
});

describe('renderResearchResultMarkdown', () => {
    it('is deterministic and contains all sections, provenance anchors, and a saturation curve', () => {
        const runs: StochasticRunRecord[] = [
            {
                id: 'r1',
                researchId: 'research-1',
                sequence: 1,
                status: 'completed',
                provider: 'mock',
                model: 'model',
                temperature: 1,
                maxTokens: 100,
                prompt: 'Question',
                answer: 'answer',
                attemptCount: 1,
                createdAt: 1,
            },
        ];
        const findings: StochasticFindingRecord[] = [
            {
                id: 'f1',
                researchId: 'research-1',
                analysisVersion: 1,
                runId: 'r1',
                sequence: 1,
                verbatim: 'A finding.',
                normalized: 'a finding',
                category: 'fact',
                qualifiers: null,
                sourceSegment: 0,
                sourceStart: 0,
                sourceEnd: 10,
                heuristic: false,
                createdAt: 1,
            },
        ];
        const input = {
            research,
            runs,
            findings,
            mergeGroups: [
                {
                    id: 'g1',
                    researchId: 'research-1',
                    analysisVersion: 1,
                    representativeId: 'f1',
                    memberFindingIds: ['f1'],
                    occurrenceCount: 1,
                    verbatimVariants: ['A finding.'],
                    differences: [],
                },
            ],
            contradictions: [],
            clusters: [
                {
                    id: 'c1',
                    researchId: 'research-1',
                    analysisVersion: 1,
                    label: 'finding',
                    memberFindingIds: ['f1'],
                    createdAt: 1,
                },
            ],
            similarityPairs: [],
        };
        const markdown = renderResearchResultMarkdown(input);
        expect(renderResearchResultMarkdown(input)).toBe(markdown);
        expect(markdown.match(/^## \d+\./gm)).toHaveLength(14);
        expect(markdown).toContain('<a id="F-001"></a>');
        expect(markdown).toContain('[RUN-001](raw_research.md#run-001)');
        expect(markdown).toContain('| RUN-001 | 1 | 1 |');
    });
});
