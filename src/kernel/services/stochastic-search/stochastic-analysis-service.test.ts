import { describe, expect, it } from 'vitest';
import {
    hasNegationMismatch,
    StochasticSearchAnalysisService,
} from './stochastic-analysis-service';
import { scoreCosinePairs } from '../../workers/stochastic-cosine.worker';
import type {
    StochasticFindingRecord,
    StochasticResearchRecord,
} from '../../contracts/stochastic-search';
import type {
    StochasticAnalysisConfigRecord,
    StochasticEmbeddingRecord,
    StochasticMergeGroupRecord,
    StochasticSimilarityPairRecord,
} from '../../contracts/stochastic-search-analysis';
import type { StochasticAnalysisStorage } from './stochastic-analysis-storage';
import type { StochasticFindingStorage } from './stochastic-finding-storage';
import { vi } from 'vitest';

const { getStoredResearch } = vi.hoisted(() => ({ getStoredResearch: vi.fn() }));
vi.mock('../database-service', () => ({
    getDexieDb: () => ({ stochasticResearches: { get: getStoredResearch } }),
}));

describe('stochastic-search semantic analysis', () => {
    it('keeps only top-k cosine neighbors above the threshold', () => {
        const pairs = scoreCosinePairs(
            [
                { id: 'a', vector: new Float32Array([1, 0]) },
                { id: 'b', vector: new Float32Array([0.99, 0.1]) },
                { id: 'c', vector: new Float32Array([0, 1]) },
            ],
            0.8,
            5,
        );
        expect(pairs).toHaveLength(1);
        expect(pairs[0]?.score).toBeGreaterThan(0.98);
    });

    it('routes mismatched negation and limitation words to the judge', () => {
        expect(hasNegationMismatch('сервис доступен', 'сервис не доступен')).toBe(true);
        expect(hasNegationMismatch('доступен только локально', 'доступен локально')).toBe(true);
        expect(hasNegationMismatch('не поддерживается', 'не работает')).toBe(false);
    });

    it('caches embeddings and merges high-confidence exact semantic matches', async () => {
        const research: StochasticResearchRecord = {
            id: 'research',
            title: 'Research',
            question: 'Question',
            provider: 'mock',
            model: 'mock-model',
            runCount: 2,
            concurrency: 2,
            temperature: 1,
            topP: 0.95,
            maxTokens: 100,
            status: 'completed',
            createdAt: 1,
            updatedAt: 1,
        };
        getStoredResearch.mockResolvedValue(research);
        const findings: StochasticFindingRecord[] = [
            {
                id: 'f1',
                researchId: 'research',
                analysisVersion: 1,
                runId: 'r1',
                sequence: 100001,
                verbatim: 'Alpha fact.',
                normalized: 'alpha fact',
                category: 'fact',
                qualifiers: null,
                sourceSegment: 0,
                sourceStart: 0,
                sourceEnd: 11,
                heuristic: false,
                createdAt: 1,
            },
            {
                id: 'f2',
                researchId: 'research',
                analysisVersion: 1,
                runId: 'r2',
                sequence: 200001,
                verbatim: 'Alpha fact.',
                normalized: 'alpha fact',
                category: 'fact',
                qualifiers: null,
                sourceSegment: 0,
                sourceStart: 0,
                sourceEnd: 11,
                heuristic: false,
                createdAt: 1,
            },
        ];
        const configs = new Map<string, StochasticAnalysisConfigRecord>();
        const vectors = new Map<string, StochasticEmbeddingRecord>();
        const pairs = new Map<string, StochasticSimilarityPairRecord>();
        const groups = new Map<string, StochasticMergeGroupRecord>();
        const stages = new Map<string, unknown>();
        const storage = {
            getFindings: async () => findings,
            putEmbeddings: async (records: StochasticEmbeddingRecord[]) => {
                for (const item of records) vectors.set(item.id, item);
                return records.length;
            },
            getConfig: async (_id: string, version: number) => configs.get(`research:${version}`),
            putConfig: async (item: StochasticAnalysisConfigRecord) => {
                configs.set(item.id, item);
                return item.id;
            },
            putSimilarityPairs: async (records: StochasticSimilarityPairRecord[]) => {
                for (const item of records) pairs.set(item.id, item);
                return records.length;
            },
            getSimilarityPairs: async () => [...pairs.values()],
            putMergeGroups: async (records: StochasticMergeGroupRecord[]) => {
                for (const item of records) groups.set(item.id, item);
                return records.length;
            },
            getMergeGroups: async () => [...groups.values()],
            putStage: async (item: { id: string }) => {
                stages.set(item.id, item);
                return item.id;
            },
            getContradictions: async () => [],
            getClusters: async () => [],
            getSyntheses: async () => [],
            getEmbeddings: async () => [...vectors.values()],
        } as unknown as StochasticAnalysisStorage;
        const findingStorage = { putFindings: vi.fn() } as unknown as StochasticFindingStorage;
        const embed = vi.fn(async (texts: string[]) => texts.map(() => [1, 0]));
        const chat = vi.fn();
        const service = new StochasticSearchAnalysisService(
            { chat } as never,
            { embed, describe: () => ({ model: 'mock-embedding' }) },
            { emit: vi.fn() } as never,
            storage,
            findingStorage,
        );
        vi.stubGlobal('Worker', undefined);
        try {
            await service.analyzeDuplicates('research');
            await service.analyzeDuplicates('research');
        } finally {
            vi.unstubAllGlobals();
        }
        expect(embed).toHaveBeenCalledTimes(1);
        expect(chat).not.toHaveBeenCalled();
        expect(
            [...groups.values()].find((item) => item.memberFindingIds.length === 2)
                ?.occurrenceCount,
        ).toBe(2);
    });
});
