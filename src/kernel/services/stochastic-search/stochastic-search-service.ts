import type { ILLMClientService } from '../../contracts/provider-adapter';
import type {
    IStochasticSearchService,
    StochasticResearchConfig,
    StochasticResearchRecord,
    StochasticRunRecord,
    IStochasticSearchStorage,
} from '../../contracts/stochastic-search';
import type { IEventBus } from '../../types/interfaces';
import type { ITransaction } from '../../contracts/transaction';
import { EVENTS } from '../../events/event-names';
import { StochasticSearchStorage } from './stochastic-search-storage';
import { StochasticFindingStorage } from './stochastic-finding-storage';
import { FindingExtractionError, FindingExtractor } from './finding-extractor';
import type { StochasticFindingRecord } from '../../contracts/stochastic-search';

const MAX_QUESTION_LENGTH = 4000;

async function hashAnswer(answer: string): Promise<string> {
    const bytes = new TextEncoder().encode(answer);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), (part) => part.toString(16).padStart(2, '0')).join(
        '',
    );
}

interface ActiveResearch {
    stopRequested: boolean;
    controllers: Set<AbortController>;
    completion: Promise<void>;
}

interface RateWindow {
    requestTimes: number[];
    tokenReservations: Array<{ at: number; count: number }>;
    requestsPerMinute: number;
    tokensPerMinute: number;
}

export class StochasticSearchService implements IStochasticSearchService {
    private readonly active = new Map<string, ActiveResearch>();
    private readonly rateWindows = new Map<string, RateWindow>();

    constructor(
        private readonly llm: ILLMClientService,
        private readonly eventBus: IEventBus,
        private readonly storage: IStochasticSearchStorage = new StochasticSearchStorage(),
        private readonly findingStorage = new StochasticFindingStorage(),
    ) {}

    destroy(): void {
        for (const active of this.active.values()) {
            active.stopRequested = true;
            for (const controller of active.controllers) controller.abort();
        }
        this.rateWindows.clear();
    }

    listResearches(): Promise<StochasticResearchRecord[]> {
        return this.storage.listResearches();
    }

    getResearch(id: string): Promise<StochasticResearchRecord | undefined> {
        return this.storage.getResearch(id);
    }

    getRuns(researchId: string): Promise<StochasticRunRecord[]> {
        return this.storage.getRuns(researchId);
    }

    isResearchActive(id: string): boolean {
        return this.active.has(id);
    }

    getFindings(researchId: string, analysisVersion = 1): Promise<StochasticFindingRecord[]> {
        return this.findingStorage.getFindings(researchId, analysisVersion);
    }

    async extractFindings(id: string, tx?: ITransaction): Promise<void> {
        if (tx) {
            tx.deferPersist(() => this.extractFindings(id));
            return;
        }
        const research = await this.storage.getResearch(id);
        if (!research) throw new Error(`Research not found: ${id}`);
        const extractor = new FindingExtractor(this.llm);
        const runs = await this.storage.getRuns(id);
        for (const run of runs) {
            if (run.status !== 'completed' || !run.answer || run.extractionStatus === 'completed')
                continue;
            await this.storage.updateRun(run.id, {
                extractionStatus: 'running',
                extractionError: undefined,
            });
            this.emitUpdated(id);
            try {
                const findings = await extractor.extract({
                    researchId: id,
                    analysisVersion: 1,
                    run,
                    provider: research.provider,
                    model: research.model,
                });
                await this.findingStorage.putFindings(findings);
                await this.storage.updateRun(run.id, { extractionStatus: 'completed' });
            } catch (error) {
                if (error instanceof FindingExtractionError && error.findings.length) {
                    await this.findingStorage.putFindings(error.findings);
                }
                await this.storage.updateRun(run.id, {
                    extractionStatus:
                        error instanceof FindingExtractionError && error.truncated
                            ? 'truncated'
                            : 'failed',
                    extractionError: this.errorMessage(error),
                });
            }
            this.emitUpdated(id);
        }
    }

    async createResearch(
        config: StochasticResearchConfig,
        tx?: ITransaction,
    ): Promise<StochasticResearchRecord> {
        const question = config.question.trim();
        if (!question) throw new Error('Research question is required');
        if (question.length > MAX_QUESTION_LENGTH) {
            throw new Error(`Research question must be ${MAX_QUESTION_LENGTH} characters or fewer`);
        }
        if (!config.provider.trim() || !config.model.trim()) {
            throw new Error('A provider and model are required');
        }
        if (!Number.isInteger(config.runCount) || config.runCount < 1 || config.runCount > 500) {
            throw new Error('Run count must be between 1 and 500');
        }
        if (
            !Number.isInteger(config.concurrency) ||
            config.concurrency < 1 ||
            config.concurrency > 10
        ) {
            throw new Error('Concurrency must be between 1 and 10');
        }
        if (
            !Number.isFinite(config.temperature) ||
            config.temperature < 0 ||
            config.temperature > 2
        ) {
            throw new Error('Temperature must be between 0 and 2');
        }
        if (
            config.topP !== undefined &&
            (!Number.isFinite(config.topP) || config.topP <= 0 || config.topP > 1)
        )
            throw new Error('top_p must be greater than 0 and at most 1');
        if (!Number.isInteger(config.maxTokens) || config.maxTokens < 1) {
            throw new Error('Maximum output tokens must be a positive integer');
        }
        if (
            config.requestsPerMinute !== undefined &&
            (!Number.isInteger(config.requestsPerMinute) || config.requestsPerMinute < 1)
        )
            throw new Error('RPM limit must be a positive integer.');
        if (
            config.tokensPerMinute !== undefined &&
            (!Number.isInteger(config.tokensPerMinute) || config.tokensPerMinute < 1)
        )
            throw new Error('TPM limit must be a positive integer.');
        for (const price of [config.inputPricePerMillion, config.outputPricePerMillion])
            if (price !== undefined && (!Number.isFinite(price) || price < 0))
                throw new Error('Token prices must be non-negative numbers.');

        const now = Date.now();
        const id = globalThis.crypto.randomUUID();
        const research: StochasticResearchRecord = {
            ...config,
            topP: config.topP ?? 0.95,
            requestsPerMinute: config.requestsPerMinute ?? 60,
            tokensPerMinute: config.tokensPerMinute ?? 60000,
            inputPricePerMillion: config.inputPricePerMillion ?? 0,
            outputPricePerMillion: config.outputPricePerMillion ?? 0,
            pricingUpdatedAt: Date.now(),
            title: config.title.trim() || question.slice(0, 80),
            question,
            id,
            status: 'created',
            createdAt: now,
            updatedAt: now,
        };
        const runs: StochasticRunRecord[] = Array.from({ length: config.runCount }, (_, index) => {
            const sequence = index + 1;
            return {
                id: `${id}:run:${sequence}`,
                researchId: id,
                sequence,
                status: 'queued',
                provider: config.provider,
                model: config.model,
                temperature: config.temperature,
                topP: config.topP ?? 0.95,
                maxTokens: config.maxTokens,
                prompt: question,
                attemptCount: 0,
                createdAt: now,
            };
        });
        if (tx) {
            tx.deferPersist(async () => {
                await this.storage.createResearch(research, runs);
                this.emitUpdated(id);
            });
        } else {
            await this.storage.createResearch(research, runs);
            this.emitUpdated(id);
        }
        return research;
    }

    runResearch(id: string, tx?: ITransaction): Promise<void> {
        if (tx) {
            tx.deferPersist(() => this.runResearch(id));
            return Promise.resolve();
        }
        const existing = this.active.get(id);
        if (existing) return existing.completion;
        const active: ActiveResearch = {
            stopRequested: false,
            controllers: new Set(),
            completion: Promise.resolve(),
        };
        active.completion = this.executeResearch(id, active).finally(() => {
            this.active.delete(id);
        });
        this.active.set(id, active);
        return active.completion;
    }

    async resumeResearch(id: string, tx?: ITransaction): Promise<void> {
        if (tx) {
            tx.deferPersist(() => this.resumeResearch(id));
            return;
        }
        const runs = await this.storage.getRuns(id);
        for (const run of runs) {
            if (run.status === 'running' || run.status === 'failed') {
                await this.storage.updateRun(run.id, {
                    status: 'queued',
                    error: undefined,
                });
            }
        }
        await this.runResearch(id);
    }

    async stopResearch(id: string, tx?: ITransaction): Promise<void> {
        if (tx) {
            tx.deferPersist(() => this.stopResearch(id));
            return;
        }
        const active = this.active.get(id);
        if (!active) {
            await this.storage.updateResearch(id, { status: 'stopped', updatedAt: Date.now() });
            this.emitUpdated(id);
            return;
        }
        active.stopRequested = true;
        for (const controller of active.controllers) controller.abort();
        await this.storage.updateResearch(id, { status: 'stopping', updatedAt: Date.now() });
        this.emitUpdated(id);
        await active.completion;
    }

    private async executeResearch(id: string, active: ActiveResearch): Promise<void> {
        const research = await this.storage.getResearch(id);
        if (!research) throw new Error(`Research not found: ${id}`);
        const runs = await this.storage.getRuns(id);
        // A browser reload can leave an in-flight record behind. It is safe to
        // queue it again because the model response is stored only on success.
        for (const run of runs) {
            if (run.status === 'running') {
                await this.storage.updateRun(run.id, { status: 'queued' });
            }
        }
        await this.storage.updateResearch(id, { status: 'running', updatedAt: Date.now() });
        this.emitUpdated(id);

        let cursor = 0;
        const workers = Array.from(
            { length: Math.min(research.concurrency, runs.length) },
            async () => {
                while (!active.stopRequested) {
                    const run = runs[cursor++];
                    if (!run) return;
                    if (run.status === 'completed') continue;
                    const controller = new AbortController();
                    active.controllers.add(controller);
                    await this.storage.updateRun(run.id, {
                        status: 'running',
                        error: undefined,
                        attemptCount: run.attemptCount + 1,
                        startedAt: Date.now(),
                    });
                    this.emitUpdated(id);
                    try {
                        await this.waitForProviderCapacity(research, controller.signal);
                        const response = await this.llm.chat(
                            [{ role: 'user', content: research.question }],
                            {
                                provider: research.provider,
                                model: research.model,
                                ...(research.provider.toLowerCase() === 'anthropic'
                                    ? { topP: research.topP ?? 0.95 }
                                    : {
                                          temperature: research.temperature,
                                          topP: research.topP ?? 0.95,
                                      }),
                                maxTokens: research.maxTokens,
                                signal: controller.signal,
                                priority: 'low',
                                cacheScope: { sessionId: run.id, role: 'stochastic-search' },
                            },
                        );
                        if (response.error) throw new Error(response.error);
                        await this.storage.updateRun(run.id, {
                            status: 'completed',
                            answer: response.content,
                            answerHash: await hashAnswer(response.content),
                            completedAt: Date.now(),
                            latencyMs: response.latency,
                            tokens: response.tokens,
                            promptTokens: response.usage?.promptTokens,
                            completionTokens: response.usage?.completionTokens,
                            systemFingerprint: response.systemFingerprint,
                            finishReason: response.finishReason,
                        });
                    } catch (error) {
                        const stopped = active.stopRequested || controller.signal.aborted;
                        await this.storage.updateRun(run.id, {
                            status: stopped ? 'queued' : 'failed',
                            error: stopped ? undefined : this.errorMessage(error),
                            completedAt: stopped ? undefined : Date.now(),
                        });
                    } finally {
                        active.controllers.delete(controller);
                        this.emitUpdated(id);
                    }
                }
            },
        );

        await Promise.all(workers);
        const latest = await this.storage.getRuns(id);
        const status = active.stopRequested
            ? 'stopped'
            : latest.some((run) => run.status === 'queued' || run.status === 'running')
              ? 'stopped'
              : latest.some((run) => run.status === 'failed')
                ? 'completed_with_errors'
                : 'completed';
        await this.storage.updateResearch(id, { status, updatedAt: Date.now() });
        this.emitUpdated(id);
    }

    private errorMessage(error: unknown): string {
        return error instanceof Error ? error.message : String(error);
    }

    private async waitForProviderCapacity(
        research: StochasticResearchRecord,
        signal: AbortSignal,
    ): Promise<void> {
        const requestsPerMinute = research.requestsPerMinute ?? 60;
        const tokensPerMinute = research.tokensPerMinute ?? 60000;
        const estimatedTokens = Math.ceil(research.question.length / 4) + research.maxTokens;
        if (estimatedTokens > tokensPerMinute)
            throw new Error('The per-run token estimate exceeds the configured TPM limit.');
        const key = `${research.provider}:${research.model}`;
        let window = this.rateWindows.get(key);
        if (!window) {
            window = {
                requestTimes: [],
                tokenReservations: [],
                requestsPerMinute,
                tokensPerMinute,
            };
            this.rateWindows.set(key, window);
        }
        window.requestsPerMinute = Math.min(window.requestsPerMinute, requestsPerMinute);
        window.tokensPerMinute = Math.min(window.tokensPerMinute, tokensPerMinute);
        while (true) {
            if (signal.aborted)
                throw new DOMException('Rate limited request was aborted', 'AbortError');
            const now = Date.now();
            window.requestTimes = window.requestTimes.filter((at) => now - at < 60000);
            window.tokenReservations = window.tokenReservations.filter(
                (item) => now - item.at < 60000,
            );
            const usedTokens = window.tokenReservations.reduce((sum, item) => sum + item.count, 0);
            const requestBlocked =
                window.requestsPerMinute > 0 &&
                window.requestTimes.length >= window.requestsPerMinute;
            const tokensBlocked =
                window.tokensPerMinute > 0 && usedTokens + estimatedTokens > window.tokensPerMinute;
            if (!requestBlocked && !tokensBlocked) {
                window.requestTimes.push(now);
                window.tokenReservations.push({ at: now, count: estimatedTokens });
                return;
            }
            let waitMs = 0;
            if (requestBlocked)
                waitMs = Math.max(waitMs, (window.requestTimes[0] ?? now) + 60000 - now);
            if (tokensBlocked) {
                let overage = usedTokens + estimatedTokens - window.tokensPerMinute;
                for (const reservation of window.tokenReservations) {
                    overage -= reservation.count;
                    if (overage <= 0) {
                        waitMs = Math.max(waitMs, reservation.at + 60000 - now);
                        break;
                    }
                }
            }
            await new Promise<void>((resolve, reject) => {
                const timer = setTimeout(
                    () => {
                        signal.removeEventListener('abort', abort);
                        resolve();
                    },
                    Math.max(10, waitMs),
                );
                const abort = () => {
                    clearTimeout(timer);
                    signal.removeEventListener('abort', abort);
                    reject(new DOMException('Rate limited request was aborted', 'AbortError'));
                };
                signal.addEventListener('abort', abort, { once: true });
            });
        }
    }

    private emitUpdated(researchId: string): void {
        this.eventBus.emit(EVENTS.STOCHASTIC_SEARCH_UPDATED, { researchId });
    }
}
