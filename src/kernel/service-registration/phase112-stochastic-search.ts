import type { Phase } from './helpers';
import type { ILLMClientService } from '../contracts/provider-adapter';
import type { IEventBus } from '../types/interfaces';
import type { IEmbeddingPort } from '../contracts/parity';
import { StochasticSearchService } from '../services/stochastic-search/stochastic-search-service';
import { ProviderCapacityGate } from '../services/stochastic-search/provider-capacity-gate';
import { StochasticRunExecutor } from '../services/stochastic-search/stochastic-run-executor';
import { StochasticSearchAnalysisService } from '../services/stochastic-search/stochastic-analysis-service';

export const registerPhase112: Phase = ({ register }) => {
    register('providerCapacityGate', () => new ProviderCapacityGate());
    register(
        'stochasticRunExecutor',
        (container) =>
            new StochasticRunExecutor(
                container.get<ILLMClientService>('llmClientService'),
                container.get<ProviderCapacityGate>('providerCapacityGate'),
            ),
    );
    register(
        'stochasticSearchService',
        (container) =>
            new StochasticSearchService(
                container.get<ILLMClientService>('llmClientService'),
                container.get<IEventBus>('eventBus'),
                undefined,
                undefined,
                container.get<StochasticRunExecutor>('stochasticRunExecutor'),
            ),
    );
    register(
        'stochasticSearchAnalysisService',
        (container) =>
            new StochasticSearchAnalysisService(
                container.get<ILLMClientService>('llmClientService'),
                container.get<IEmbeddingPort>('embeddingService'),
                container.get<IEventBus>('eventBus'),
            ),
    );
};
