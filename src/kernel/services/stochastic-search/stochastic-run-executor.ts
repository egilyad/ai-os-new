import type {
    AdapterMessage,
    ILLMClientChatOptions,
    ILLMClientService,
} from '../../contracts/provider-adapter';
import { ProviderCapacityGate } from './provider-capacity-gate';

export interface StochasticRunRequest {
    messages: AdapterMessage[];
    provider: string;
    model: string;
    estimatedTokens: number;
    requestsPerMinute: number;
    tokensPerMinute: number;
    signal: AbortSignal;
    options?: Omit<ILLMClientChatOptions, 'provider' | 'model' | 'signal'>;
}

/**
 * Shared dynamic-message execution seam for stochastic components.
 * Orchestration, retries, persistence and run scheduling remain owned by each
 * component; this executor centralizes capacity reservation and the provider
 * call without imposing one component's prompt semantics on another.
 */
export class StochasticRunExecutor {
    constructor(
        private readonly llm: ILLMClientService,
        private readonly capacityGate: ProviderCapacityGate,
    ) {}

    async execute(request: StochasticRunRequest) {
        await this.capacityGate.reserve(
            {
                provider: request.provider,
                model: request.model,
                estimatedTokens: request.estimatedTokens,
                requestsPerMinute: request.requestsPerMinute,
                tokensPerMinute: request.tokensPerMinute,
            },
            request.signal,
        );

        const response = await this.llm.chat(request.messages, {
            ...request.options,
            provider: request.provider,
            model: request.model,
            signal: request.signal,
        });
        if (response.error) {
            throw new Error(response.error);
        }
        return response;
    }
}
