import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    researchGet: vi.fn(),
    researchToArray: vi.fn(),
    stochasticRunToArray: vi.fn(),
    roleExperimentGet: vi.fn(),
    roleExperimentToArray: vi.fn(),
    roleRunToArray: vi.fn(),
}));

vi.mock('../database-service', () => ({
    getDexieDb: () => ({
        stochasticResearches: {
            get: mocks.researchGet,
            toArray: mocks.researchToArray,
        },
        stochasticRuns: {
            where: (index: string) => ({
                equals: (id: string) => ({
                    toArray: () => mocks.stochasticRunToArray(index, id),
                    sortBy: () => mocks.stochasticRunToArray(index, id),
                }),
            }),
        },
        roleExperiments: {
            get: mocks.roleExperimentGet,
            toArray: mocks.roleExperimentToArray,
        },
        roleRuns: {
            where: (index: string) => ({
                equals: (id: string) => ({
                    toArray: () => mocks.roleRunToArray(index, id),
                    sortBy: () => mocks.roleRunToArray(index, id),
                }),
            }),
        },
    }),
}));

import { DexieStochasticAnalysisSourceReader } from './dexie-analysis-source-reader';

const research = {
    id: 'research-1',
    title: 'Stochastic Search sample',
    question: 'Find distinct architecture ideas',
    provider: 'openai',
    model: 'model-a',
    runCount: 2,
    concurrency: 1,
    temperature: 0.2,
    maxTokens: 512,
    status: 'completed',
    createdAt: 1_000,
    updatedAt: 2_000,
};

const stochasticRuns = [
    {
        id: 'research-1:run:1', researchId: 'research-1', sequence: 1, status: 'completed',
        provider: 'openai', model: 'model-a', temperature: 0.2, maxTokens: 512,
        prompt: 'first prompt', answer: 'first answer', attemptCount: 1, createdAt: 1_100,
    },
    {
        id: 'research-1:run:2', researchId: 'research-1', sequence: 2, status: 'failed',
        provider: 'openai', model: 'model-a', temperature: 0.2, maxTokens: 512,
        prompt: 'second prompt', error: 'provider unavailable', attemptCount: 2, createdAt: 1_200,
    },
];

const experiment = {
    experimentId: 'experiment-1',
    createdAt: '2026-12-20T10:00:00.000Z',
    status: 'completed',
    config: {
        agentId: 'agent-1', modelId: 'model-b', providerId: 'anthropic',
        query: 'Compare role perspectives', roleIds: ['role-a', 'role-b'], totalRuns: 1,
        scheduleMode: 'round_robin',
        generation: { maxOutputTokens: 512 },
        runner: { concurrency: 1, rpmLimit: 60, tpmLimit: 60000 },
        budget: { maxTotalTokens: 10000 },
    },
    scheduleSnapshot: { slots: [{ slotSeq: 1, roleId: 'role-a' }], builtFrom: { roleIds: ['role-a'], totalRuns: 1, scheduleMode: 'round_robin' }, configHash: 'hash' },
    roleInstructions: [],
    roleDriftDecisions: [],
    analysisVersion: 1,
};

const roleRuns = [{
    runId: 'experiment-1:slot:1', experimentId: 'experiment-1', slotSeq: 1,
    roleId: 'role-a', roleName: 'Researcher', rolePromptHash: 'role-hash',
    agentId: 'agent-1', modelId: 'model-b', providerId: 'anthropic',
    query: 'Compare role perspectives', promptSent: '[{"role":"user","content":"Compare"}]',
    generationParams: { maxOutputTokens: 512 }, answer: 'A role-specific answer',
    status: 'succeeded', retryCount: 0, manualRerun: false,
    startedAt: '2026-12-20T10:01:00.000Z', finishedAt: '2026-12-20T10:01:03.000Z',
}];

describe('DexieStochasticAnalysisSourceReader', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.researchGet.mockResolvedValue(research);
        mocks.researchToArray.mockResolvedValue([research]);
        mocks.stochasticRunToArray.mockImplementation((index: string, id: string) =>
            index === 'researchId' && id === 'research-1' ? stochasticRuns : []);
        mocks.roleExperimentGet.mockResolvedValue(experiment);
        mocks.roleExperimentToArray.mockResolvedValue([experiment]);
        mocks.roleRunToArray.mockImplementation((index: string, id: string) =>
            index === 'experimentId' && id === 'experiment-1' ? roleRuns : []);
    });

    it('preserves the legacy stochastic source metadata reader', async () => {
        const reader = new DexieStochasticAnalysisSourceReader();
        await expect(reader.getSource('research-1')).resolves.toEqual({
            id: 'research-1',
            provider: 'openai',
            model: 'model-a',
        });
        expect(mocks.researchGet).toHaveBeenCalledWith('research-1');
    });

    it('lists stochastic and role experiment datasets without creating synthetic records', async () => {
        const reader = new DexieStochasticAnalysisSourceReader();
        const datasets = await reader.listDatasets();

        expect(datasets.map((item) => item.datasetId)).toEqual([
            'stochastic-search:research-1',
            'role-experiment:experiment-1',
        ]);
        expect(datasets[0]).toMatchObject({
            sourceKind: 'stochastic-search',
            totalItems: 2,
            acceptedItems: 1,
            metadata: { provider: 'openai', model: 'model-a' },
        });
        expect(datasets[1]).toMatchObject({
            sourceKind: 'role-experiment',
            totalItems: 1,
            acceptedItems: 1,
            metadata: { provider: 'anthropic', model: 'model-b', agentId: 'agent-1' },
        });
    });

    it('maps persisted stochastic runs to accepted/error dataset items and filters by status', async () => {
        const reader = new DexieStochasticAnalysisSourceReader();
        const items = await reader.readItems('stochastic-search:research-1');

        expect(items).toHaveLength(2);
        expect(items[0]).toMatchObject({
            itemId: 'research-1:run:1',
            status: 'accepted',
            outputText: 'first answer',
            attemptIndex: 1,
        });
        expect(items[1]).toMatchObject({
            itemId: 'research-1:run:2',
            status: 'error',
            outputText: '',
            rejectionReason: 'provider unavailable',
        });
        await expect(reader.readItems('stochastic-search:research-1', { statuses: ['error'] }))
            .resolves.toHaveLength(1);
    });

    it('maps role experiment runs and rejects unknown dataset identifiers', async () => {
        const reader = new DexieStochasticAnalysisSourceReader();
        const items = await reader.readItems('role-experiment:experiment-1');

        expect(items).toHaveLength(1);
        expect(items[0]).toMatchObject({
            itemId: 'experiment-1:slot:1',
            status: 'accepted',
            outputText: 'A role-specific answer',
            tags: ['role:Researcher', 'agent:agent-1'],
        });
        await expect(reader.getDatasetMeta('missing:dataset')).resolves.toBeNull();
        await expect(reader.readItems('missing:dataset')).rejects.toThrow('Unsupported analysis dataset');
    });
});
