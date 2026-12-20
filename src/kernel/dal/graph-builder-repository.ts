import type { DatabaseService } from '../services/database-service';
import {
    KnowledgeGraphSchema,
    type KnowledgeGraph,
    type KnowledgeGraphFilter,
} from '../contracts/graph/types';

/** Persistence adapter for user-authored knowledge/mind-map graphs.
 * Kept separate from GraphRepository, which owns workflow/topology graphs.
 */
export class GraphBuilderRepository {
    constructor(private readonly db: DatabaseService) {}

    async create(graph: KnowledgeGraph): Promise<KnowledgeGraph> {
        const validated = KnowledgeGraphSchema.parse(graph);
        await this.db.knowledgeGraphs.add(validated);
        return validated;
    }

    async get(id: string): Promise<KnowledgeGraph | undefined> {
        return this.db.knowledgeGraphs.get(id);
    }

    async list(filter: KnowledgeGraphFilter = {}): Promise<KnowledgeGraph[]> {
        let graphs = await this.db.knowledgeGraphs.toArray();
        if (filter.sourceType) {
            graphs = graphs.filter((graph) => graph.sourceType === filter.sourceType);
        }
        if (filter.tags?.length) {
            const requiredTags = new Set(filter.tags);
            graphs = graphs.filter((graph) =>
                filter.tags!.every((tag) => requiredTags.has(tag)) &&
                (graph.tags ?? []).some((tag) => requiredTags.has(tag)),
            );
        }
        return graphs.sort((a, b) => b.updatedAt - a.updatedAt);
    }

    async update(id: string, changes: Partial<KnowledgeGraph>): Promise<KnowledgeGraph | undefined> {
        const current = await this.db.knowledgeGraphs.get(id);
        if (!current) return undefined;
        const next = KnowledgeGraphSchema.parse({
            ...current,
            ...changes,
            id: current.id,
            createdAt: current.createdAt,
            updatedAt: changes.updatedAt ?? Date.now(),
            version: changes.version ?? current.version + 1,
        });
        await this.db.knowledgeGraphs.put(next);
        return next;
    }

    async delete(id: string): Promise<boolean> {
        const existing = await this.db.knowledgeGraphs.get(id);
        if (!existing) return false;
        await this.db.knowledgeGraphs.delete(id);
        return true;
    }
}
