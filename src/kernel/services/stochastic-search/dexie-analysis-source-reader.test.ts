import { beforeEach, describe, expect, it, vi } from 'vitest';

const { get } = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('../database-service', () => ({
    getDexieDb: () => ({ stochasticResearches: { get } }),
}));

import { DexieStochasticAnalysisSourceReader } from './dexie-analysis-source-reader';

describe('DexieStochasticAnalysisSourceReader', () => {
    beforeEach(() => {
        get.mockReset();
    });

    it('projects existing research metadata into the generic analysis source contract', async () => {
        get.mockResolvedValue({
            id: 'research-1',
            provider: 'openai',
            model: 'model-a',
            question: 'ignored',
            runCount: 5,
        });
        const reader = new DexieStochasticAnalysisSourceReader();

        await expect(reader.getSource('research-1')).resolves.toEqual({
            id: 'research-1',
            provider: 'openai',
            model: 'model-a',
        });
        expect(get).toHaveBeenCalledWith('research-1');
    });

    it('returns undefined when the source research does not exist', async () => {
        get.mockResolvedValue(undefined);
        const reader = new DexieStochasticAnalysisSourceReader();

        await expect(reader.getSource('missing')).resolves.toBeUndefined();
    });
});
