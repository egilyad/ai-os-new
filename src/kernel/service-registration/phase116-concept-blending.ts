/** Phase 116 — Concept Blending pipeline, structured LLM adapter and Dexie checkpoints. */
import type { Phase } from './helpers';
import type {
    ConceptBlendingLlmPort,
    ConceptBlendingSessionStore,
} from '../contracts/concept-blending-pipeline';
import type { StochasticRunExecutor } from '../services/stochastic-search/stochastic-run-executor';
import { ConceptBlendingLlmAdapter } from '../services/concept-blending/concept-blending-llm-adapter';
import { ConceptBlendingPipeline } from '../services/concept-blending/concept-blending-pipeline';
import { DexieConceptBlendingSessionStore } from '../services/concept-blending/dexie-concept-blending-session-store';
import { ConceptBlendingSessionService } from '../services/concept-blending/concept-blending-session-service';

export const registerPhase116: Phase = ({ register }) => {
    register('conceptBlendingSessionStore', () => new DexieConceptBlendingSessionStore());
    register('conceptBlendingLlmAdapter', (container) =>
        new ConceptBlendingLlmAdapter(container.get<StochasticRunExecutor>('stochasticRunExecutor')),
    );
    register('conceptBlendingPipeline', (container) =>
        new ConceptBlendingPipeline(container.get<ConceptBlendingLlmPort>('conceptBlendingLlmAdapter')),
    );
    register('conceptBlendingService', (container) =>
        new ConceptBlendingSessionService(
            container.get<ConceptBlendingSessionStore>('conceptBlendingSessionStore'),
            container.get<ConceptBlendingPipeline>('conceptBlendingPipeline'),
        ),
    );
};
