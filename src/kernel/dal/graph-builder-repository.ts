import type { DatabaseService } from '../services/database-service';
import {
    KnowledgeGraphSchema,
    KnowledgeGraphVersionSchema,
    type KnowledgeGraph,
    type KnowledgeGraphFilter,
    type KnowledgeGraphVersion,
} from '../contracts/graph/types';

/** Persistence adapter for user-authored knowledge/mind-map graphs.
 * Kept separate from GraphRepository, which owns workflow/topology graphs.
 */
export class GraphBuilderRepository {
    private static readonly MAX_HISTORY = 20;

    constructor(private readonly db: Pick<DatabaseService, 'knowledgeGraphs' | 'knowledgeGraphVersions'>) {}

    private async saveVersion(graph: KnowledgeGraph): Promise<void> {
        const record = KnowledgeGraphVersionSchema.parse({
            id: graph.id + '::v' + graph.version,
            graphId: graph.id,
            version: graph.version,
            snapshot: graph,
            createdAt: graph.updatedAt,
        });
        await this.db.knowledgeGraphVersions.put(record);
        const versions = await this.db.knowledgeGraphVersions.where('graphId').equals(graph.id).sortBy('version');
        const expired = versions.slice(0, Math.max(0, versions.length - GraphBuilderRepository.MAX_HISTORY));
        if (expired.length) await this.db.knowledgeGraphVersions.bulkDelete(expired.map((item) => item.id));
    }

    async create(graph: KnowledgeGraph): Promise<KnowledgeGraph> {
        const validated = KnowledgeGraphSchema.parse(graph);
        await this.db.knowledgeGraphs.db.transaction(
            'rw',
            this.db.knowledgeGraphs,
            this.db.knowledgeGraphVersions,
            async () => {
                await this.db.knowledgeGraphs.add(validated);
                await this.saveVersion(validated);
            },
        );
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
            graphs = graphs.filter((graph) =>
                filter.tags!.every((tag) => (graph.tags ?? []).includes(tag)),
            );
        }
        return graphs.sort((a, b) => b.updatedAt - a.updatedAt);
    }

    async listVersions(graphId: string): Promise<KnowledgeGraphVersion[]> {
        const versions = await this.db.knowledgeGraphVersions.where('graphId').equals(graphId).sortBy('version');
        return versions.reverse();
    }

    async update(id: string, changes: Partial<KnowledgeGraph>): Promise<KnowledgeGraph | undefined> {
        return this.db.knowledgeGraphs.db.transaction(
            'rw',
            this.db.knowledgeGraphs,
            this.db.knowledgeGraphVersions,
            async () => {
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
                await this.saveVersion(next);
                return next;
            },
        );
    }

    async restoreVersion(id: string, version: number): Promise<KnowledgeGraph | undefined> {
        return this.db.knowledgeGraphs.db.transaction(
            'rw',
            this.db.knowledgeGraphs,
            this.db.knowledgeGraphVersions,
            async () => {
                const current = await this.db.knowledgeGraphs.get(id);
                if (!current) return undefined;
                const record = await this.db.knowledgeGraphVersions.get(id + '::v' + version);
                if (!record || record.graphId !== id) return undefined;
                const restored = KnowledgeGraphSchema.parse({
                    ...record.snapshot,
                    id,
                    createdAt: current.createdAt,
                    version: current.version + 1,
                    updatedAt: Date.now(),
                });
                await this.db.knowledgeGraphs.put(restored);
                await this.saveVersion(restored);
                return restored;
            },
        );
    }

    async delete(id: string): Promise<boolean> {
        return this.db.knowledgeGraphs.db.transaction(
            'rw',
            this.db.knowledgeGraphs,
            this.db.knowledgeGraphVersions,
            async () => {
                const existing = await this.db.knowledgeGraphs.get(id);
                if (!existing) return false;
                await this.db.knowledgeGraphs.delete(id);
                const versions = await this.db.knowledgeGraphVersions.where('graphId').equals(id).primaryKeys();
                if (versions.length) await this.db.knowledgeGraphVersions.bulkDelete(versions);
                return true;
            },
        );
    }
}
