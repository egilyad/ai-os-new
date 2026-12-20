import type { ILifecycle } from './lifecycle';
import type {
    CreateKnowledgeGraphInput,
    KnowledgeGraph,
    KnowledgeGraphFilter,
} from './graph/types';
import type { KnowledgeGraphLayout, KnowledgeGraphStyle } from './graph/types';

export interface GenerateGraphOptions {
    style?: KnowledgeGraphStyle;
    layout?: KnowledgeGraphLayout;
    tags?: string[];
}

export interface IGraphBuilderService extends ILifecycle {
    create(input: CreateKnowledgeGraphInput): Promise<KnowledgeGraph>;
    generateFromPrompt(prompt: string, options?: GenerateGraphOptions): Promise<KnowledgeGraph>;
    get(id: string): Promise<KnowledgeGraph | undefined>;
    list(filter?: KnowledgeGraphFilter): Promise<KnowledgeGraph[]>;
    update(id: string, changes: Partial<KnowledgeGraph>): Promise<KnowledgeGraph | undefined>;
    delete(id: string): Promise<boolean>;
}
