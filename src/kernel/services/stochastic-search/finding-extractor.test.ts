import { describe, expect, it, vi } from 'vitest';
import type { ILLMClientService } from '../../contracts/provider-adapter';
import type { StochasticRunRecord } from '../../contracts/stochastic-search';
import { FindingExtractionError, FindingExtractor, segmentAnswer } from './finding-extractor';

const run: StochasticRunRecord = {
    id: 'research:run:1',
    researchId: 'research',
    sequence: 1,
    status: 'completed',
    provider: 'mock',
    model: 'mock-model',
    temperature: 1,
    maxTokens: 100,
    prompt: 'Question',
    answer: 'Source sentence.\n\n```ts\nconst value = 1;\n```',
    attemptCount: 1,
    createdAt: 1,
};

describe('FindingExtractor', () => {
    it('keeps code and Markdown table blocks opaque during segmentation', () => {
        const segments = segmentAnswer(
            'Claim.\n\n```js\nconst x = 1;\n```\n\n| A | B |\n|---|---|\n| 1 | 2 |',
        );
        expect(segments.filter((item) => item.opaque).map((item) => item.text)).toHaveLength(2);
        expect(segments.filter((item) => !item.opaque).map((item) => item.text)).toEqual([
            'Claim.',
        ]);
    });

    it('uses local source text as a provenance-safe fallback after invalid verbatim output', async () => {
        const chat = vi.fn<ILLMClientService['chat']>(async () => ({
            content: JSON.stringify({
                findings: [
                    {
                        verbatim: 'A fabricated statement.',
                        normalized: 'fabricated',
                        category: 'fact',
                        qualifiers: null,
                    },
                ],
            }),
            latency: 1,
            tokens: 5,
        }));
        const extractor = new FindingExtractor({ chat } as unknown as ILLMClientService);
        let thrown: unknown;
        try {
            await extractor.extract({
                researchId: 'research',
                analysisVersion: 1,
                run,
                provider: 'mock',
                model: 'mock-model',
            });
        } catch (error) {
            thrown = error;
        }
        expect(thrown).toBeInstanceOf(FindingExtractionError);
        expect(thrown).toMatchObject({
            findings: [{ verbatim: 'Source sentence.', heuristic: true, sourceStart: 0 }],
        });
        expect(chat).toHaveBeenCalledTimes(2);
    });
});
