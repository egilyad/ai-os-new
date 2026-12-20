/** Phase 114 — AI Graph Builder (user-owned knowledge graph domain). */
import type { Phase } from './helpers';
import type { IEventBus } from '../types/interfaces';
import type { ILLMClientService } from '../contracts/provider-adapter';
import type { DatabaseService } from '../services/database-service';
import { GraphBuilderRepository } from '../dal/graph-builder-repository';
import { GraphBuilderService } from '../services/graph-builder/graph-builder-service';

export const registerPhase114: Phase = ({ register }) => {
    register('graphBuilderRepository', (container) => {
        const database = container.get<DatabaseService>('database');
        return new GraphBuilderRepository(database);
    });
    register('graphBuilderService', (container) => {
        const llm = container.has('llmClientService')
            ? container.get<ILLMClientService>('llmClientService')
            : undefined;
        return new GraphBuilderService({
            repository: container.get<GraphBuilderRepository>('graphBuilderRepository'),
            eventBus: container.get<IEventBus>('eventBus'),
            llm,
        });
    });
};
