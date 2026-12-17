import { describe, expect, it, vi } from 'vitest';
import type { ILLMClientService } from '../../contracts/provider-adapter';
import type { IEventBus } from '../../types/interfaces';
import type {
    IStochasticSearchStorage,
    IStochasticFindingStorage,
    StochasticFindingRecord,
    StochasticResearchConfig,
    StochasticResearchRecord,
    StochasticRunRecord,
} from '../../contracts/stochastic-search';
import { StochasticSearchService } from './stochastic-search-service';

class MemoryStorage implements IStochasticSearchStorage {
    researches = new Map<string, StochasticResearchRecord>();
    runs = new Map<string, StochasticRunRecord>();

    async listResearches() {
        return [...this.researches.values()].sort((a, b) => b.updatedAt - a.updatedAt);
    }
    async getResearch(id: string) {
        return this.researches.get(id);
    }
    async getRuns(researchId: string) {
        return [...this.runs.values()]
            .filter((run) => run.researchId === researchId)
            .sort((a, b) => a.sequence - b.sequence);
    }
    async createResearch(research: StochasticResearchRecord, runs: StochasticRunRecord[]) {
        this.researches.set(research.id, research);
        for (const run of runs) this.runs.set(run.id, run);
    }
    async updateResearch(
        id: string,
        changes: Partial<Pick<StochasticResearchRecord, 'status' | 'updatedAt'>>,
    ) {
        const current = this.researches.get(id);
        if (current) this.researches.set(id, { ...current, ...changes });
    }
    async updateRun(
        id: string,
        changes: Partial<
            Pick<
                StochasticRunRecord,
                | 'status'
                | 'error'
                | 'attemptCount'
                | 'startedAt'
                | 'completedAt'
                | 'latencyMs'
                | 'tokens'
                | 'promptTokens'
                | 'completionTokens'
                | 'systemFingerprint'
                | 'finishReason'
                | 'answer'
                | 'answerHash'
                | 'extractionStatus'
                | 'extractionError'
            >
        >,
    ) {
        const current = this.runs.get(id);
        if (!current) throw new Error(`Missing run ${id}`);
        if (changes.answer !== undefined && current.answer !== undefined)
            throw new Error('Answer overwrite rejected');
        this.runs.set(id, { ...current, ...changes });
    }
}

class MemoryFindingStorage implements IStochasticFindingStorage {
    findings: StochasticFindingRecord[] = [];
    async getFindings(researchId: string, version: number) {
        return this.findings.filter(
            (item) => item.researchId === researchId && item.analysisVersion === version,
        );
    }
    async putFindings(findings: StochasticFindingRecord[]) {
        this.findings.push(...findings);
    }
}

const config: StochasticResearchConfig = {
    title: 'Research',
    question: 'Same question',
    provider: 'mock',
    model: 'mock-model',
    runCount: 5,
    concurrency: 2,
    temperature: 1,
    maxTokens: 200,
};

function makeService(chat: ILLMClientService['chat'], storage = new MemoryStorage()) {
    const llm = { chat } as ILLMClientService;
    const eventBus = { emit: vi.fn() } as unknown as IEventBus;
    return { service: new StochasticSearchService(llm, eventBus, storage), storage };
}

describe('StochasticSearchService', () => {
    it('creates independent runs with the same prompt and respects concurrency', async () => {
        let active = 0;
        let peak = 0;
        const prompts: string[] = [];
        const scopes: string[] = [];
        const sampling: Array<{ temperature?: number; topP?: number }> = [];
        const { service, storage } = makeService(async (messages, options) => {
            prompts.push(messages[0]?.content ?? '');
            scopes.push(options?.cacheScope?.sessionId ?? '');
            sampling.push({ temperature: options?.temperature, topP: options?.topP });
            active += 1;
            peak = Math.max(peak, active);
            await new Promise((resolve) => setTimeout(resolve, 5));
            active -= 1;
            return { content: `answer-${prompts.length}`, latency: 5, tokens: 3 };
        });

        const research = await service.createResearch(config);
        await service.runResearch(research.id);

        const runs = await storage.getRuns(research.id);
        expect(peak).toBe(2);
        expect(prompts).toEqual(Array.from({ length: 5 }, () => config.question));
        expect(new Set(scopes).size).toBe(5);
        expect(sampling).toEqual(Array.from({ length: 5 }, () => ({ temperature: 1, topP: 0.95 })));
        expect(runs.every((run) => run.status === 'completed' && run.answer)).toBe(true);
        expect(runs.every((run) => run.answerHash?.length === 64)).toBe(true);
        expect((await service.getResearch(research.id))?.status).toBe('completed');
    });

    it('rejects changes to a saved original answer', async () => {
        const { service, storage } = makeService(async () => ({
            content: 'original',
            latency: 1,
            tokens: 1,
        }));
        const research = await service.createResearch({ ...config, runCount: 1 });
        await storage.updateRun(`${research.id}:run:1`, { answer: 'original' });
        await expect(
            storage.updateRun(`${research.id}:run:1`, { answer: 'changed' }),
        ).rejects.toThrow('Answer overwrite rejected');
    });

    it('enforces the configured RPM window without changing prompt contents', async () => {
        vi.useFakeTimers();
        try {
            const chat = vi.fn<ILLMClientService['chat']>(async () => ({
                content: 'ok',
                latency: 1,
                tokens: 2,
            }));
            const { service } = makeService(chat);
            const research = await service.createResearch({
                ...config,
                runCount: 2,
                concurrency: 2,
                requestsPerMinute: 1,
            });
            const running = service.runResearch(research.id);
            await vi.waitFor(() => expect(chat).toHaveBeenCalledTimes(1));
            await vi.advanceTimersByTimeAsync(60000);
            await running;
            expect(chat).toHaveBeenCalledTimes(2);
            expect(chat.mock.calls[0]?.[0]).toEqual(chat.mock.calls[1]?.[0]);
        } finally {
            vi.useRealTimers();
        }
    });

    it('keeps individual failures and can stop then resume queued runs', async () => {
        let firstCall = true;
        let started!: () => void;
        const firstRunStarted = new Promise<void>((resolve) => {
            started = resolve;
        });
        const chat = vi.fn<ILLMClientService['chat']>(async (_messages, options) => {
            if (firstCall) {
                firstCall = false;
                started();
                return new Promise((_resolve, reject) => {
                    options?.signal?.addEventListener(
                        'abort',
                        () => reject(new DOMException('Aborted', 'AbortError')),
                        { once: true },
                    );
                });
            }
            if (chat.mock.calls.length === 2) throw new Error('provider unavailable');
            return { content: 'recovered answer', latency: 1, tokens: 2 };
        });
        const { service, storage } = makeService(chat);
        const research = await service.createResearch({ ...config, runCount: 3, concurrency: 1 });
        const runPromise = service.runResearch(research.id);
        await firstRunStarted;
        await service.stopResearch(research.id);
        await runPromise;
        expect((await service.getResearch(research.id))?.status).toBe('stopped');
        expect((await service.getRuns(research.id)).some((run) => run.status === 'queued')).toBe(
            true,
        );

        await service.resumeResearch(research.id);
        const runs = await storage.getRuns(research.id);
        expect(runs.filter((run) => run.status === 'completed')).toHaveLength(2);
        expect(runs.filter((run) => run.status === 'failed')).toHaveLength(1);
        expect((await service.getResearch(research.id))?.status).toBe('completed_with_errors');
    });

    it('extracts findings per successful run and preserves source provenance', async () => {
        const extractorResponse = JSON.stringify({
            findings: [
                {
                    verbatim: 'A result was observed.',
                    normalized: 'A result observed',
                    category: 'observation',
                    qualifiers: 'in the test',
                },
            ],
        });
        const llmChat = vi
            .fn<ILLMClientService['chat']>()
            .mockResolvedValueOnce({
                content: 'A result was observed.\n\n```ts\nconst x = 1;\n```',
                latency: 1,
                tokens: 8,
            })
            .mockResolvedValueOnce({ content: extractorResponse, latency: 1, tokens: 10 });
        const storage = new MemoryStorage();
        const findings = new MemoryFindingStorage();
        const eventBus = { emit: vi.fn() } as unknown as IEventBus;
        const service = new StochasticSearchService(
            { chat: llmChat } as unknown as ILLMClientService,
            eventBus,
            storage,
            findings,
        );
        const research = await service.createResearch({ ...config, runCount: 1, concurrency: 1 });
        await service.runResearch(research.id);
        await service.extractFindings(research.id);
        expect(findings.findings).toHaveLength(1);
        expect(findings.findings[0]).toMatchObject({
            verbatim: 'A result was observed.',
            runId: `${research.id}:run:1`,
            sourceStart: 0,
            heuristic: false,
        });
        expect(llmChat).toHaveBeenCalledTimes(2);
        expect((await storage.getRuns(research.id))[0]?.extractionStatus).toBe('completed');
    });

    it('rejects out-of-range settings before saving anything', async () => {
        const { service, storage } = makeService(async () => ({
            content: '',
            latency: 0,
            tokens: 0,
        }));
        await expect(service.createResearch({ ...config, runCount: 501 })).rejects.toThrow(
            'between 1 and 500',
        );
        expect(storage.researches.size).toBe(0);
    });
});
