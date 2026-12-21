import type { Phase } from './helpers';
import type { ILLMClientService } from '../contracts/provider-adapter';
import type { IEventBus } from '../types/interfaces';
import type { IEmbeddingPort } from '../contracts/parity';
import { StochasticSearchService } from '../services/stochastic-search/stochastic-search-service';
import { ProviderCapacityGate } from '../services/stochastic-search/provider-capacity-gate';
import { StochasticRunExecutor } from '../services/stochastic-search/stochastic-run-executor';
import { StochasticSearchAnalysisService } from '../services/stochastic-search/stochastic-analysis-service';
import { DexieStochasticAnalysisSourceReader } from '../services/stochastic-search/dexie-analysis-source-reader';
import type { SesSessionStore } from '../contracts/ses';
import type { AnalysisDatasetPort } from '../contracts/stochastic-analysis-dataset-port';
import type { IStochasticAnalysisSourceReader } from '../contracts/stochastic-analysis-source';
import { DexieSesSessionStore } from '../services/ses/dexie-ses-session-store';
import { SesSessionService } from '../services/ses/ses-session-service';
import { StochasticSesIterationExecutor } from '../services/ses/stochastic-ses-iteration-executor';

export const registerPhase112: Phase = ({ register }) => {
    register('providerCapacityGate', () => new ProviderCapacityGate());
    register('analysisDatasetPort', () => new DexieStochasticAnalysisSourceReader());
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
                undefined,
                undefined,
                container.get<AnalysisDatasetPort & IStochasticAnalysisSourceReader>('analysisDatasetPort'),
            ),
    );

    register('sesSessionStore', () => new DexieSesSessionStore());
    register(
        'sesSessionService',
        (container) =>
            new SesSessionService(
                container.get<SesSessionStore>('sesSessionStore'),
                (session) =>
                    new StochasticSesIterationExecutor(
                        container.get<StochasticRunExecutor>('stochasticRunExecutor'),
                        { ...session.execution, sessionId: session.id },
                    ),
                undefined,
                container.get<AnalysisDatasetPort>('analysisDatasetPort'),
            ),
    );
};
