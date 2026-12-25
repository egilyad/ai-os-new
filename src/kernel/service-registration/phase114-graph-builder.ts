/** Phase 114 — AI Graph Builder (user-owned knowledge graph domain). */
import type { Phase } from './helpers';
import type { IEventBus } from '../types/interfaces';
import type { IContainer } from '../container';
import type { BrowserUseService } from '../services/browser/browser-use-service';
import type { ILLMClientService } from '../contracts/provider-adapter';
import type { IMemoryEngine } from '../contracts/memory';
import type { DatabaseService } from '../services/database-service';
import { GraphBuilderRepository } from '../dal/graph-builder-repository';
import { GraphBuilderService } from '../services/graph-builder/graph-builder-service';

export const registerPhase114: Phase = ({ register }) => {
    register('graphBuilderRepository', (container) => {
        const database = container.get<DatabaseService>('database');
        return new GraphBuilderRepository(database);
    });
    register('graphBuilderService', (container: IContainer) => {
        const llm = container.has('llmClientService')
            ? container.get<ILLMClientService>('llmClientService')
            : undefined;
        const sourceBrowser = container.has('browserUseService')
            ? container.get<BrowserUseService>('browserUseService')
            : undefined;
        return new GraphBuilderService({
            repository: container.get<GraphBuilderRepository>('graphBuilderRepository'),
            eventBus: container.get<IEventBus>('eventBus'),
            llm,
            memory: container.has('memoryService') ? container.get<IMemoryEngine>('memoryService') : undefined,
            sourceBrowser,
        });
    });
};
