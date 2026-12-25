import { beforeEach, describe, expect, it } from 'vitest';
import { GraphBuilderRepository } from './graph-builder-repository';
import { createTestDb, type TestDb } from './_test-harness';
import type { KnowledgeGraph } from '../contracts/graph/types';

function graph(id: string, updatedAt: number, overrides: Partial<KnowledgeGraph> = {}): KnowledgeGraph {
    return {
        id,
        title: `Graph ${id}`,
        rootId: 'root',
        nodes: {
            root: { id: 'root', parentId: null, title: 'Root', children: [] },
        },
        edges: [],
        style: 'classic',
        layout: 'hierarchical',
        sourceType: 'prompt',
        version: 1,
        createdAt: 10,
        updatedAt,
        ...overrides,
    };
}

describe('GraphBuilderRepository', () => {
    let testDb: TestDb;
    let repository: GraphBuilderRepository;

    beforeEach(async () => {
        testDb = await createTestDb();
        await testDb.clearAll();
        repository = new GraphBuilderRepository(testDb.db);
    });

    it('creates and retrieves a validated knowledge graph', async () => {
        const created = await repository.create(graph('g1', 100));
        expect(created.id).toBe('g1');
        expect(await repository.get('g1')).toEqual(created);
    });

    it('lists graphs newest first and filters by source type and tags', async () => {
        await repository.create(graph('g1', 100, { tags: ['agents', 'research'] }));
        await repository.create(graph('g2', 300, { sourceType: 'youtube', tags: ['agents'] }));
        await repository.create(graph('g3', 200, { tags: ['research'] }));

        expect((await repository.list()).map((item) => item.id)).toEqual(['g2', 'g3', 'g1']);
        expect((await repository.list({ sourceType: 'prompt' })).map((item) => item.id))
            .toEqual(['g3', 'g1']);
        expect((await repository.list({ tags: ['agents', 'research'] })).map((item) => item.id))
            .toEqual(['g1']);
    });

    it('updates graph data and increments its version', async () => {
        await repository.create(graph('g1', 100));
        const updated = await repository.update('g1', { title: 'Updated graph' });
        expect(updated?.title).toBe('Updated graph');
        expect(updated?.version).toBe(2);
        expect(updated?.createdAt).toBe(10);
    });

    it('returns false when deleting a missing graph and deletes an existing graph', async () => {
        expect(await repository.delete('missing')).toBe(false);
        await repository.create(graph('g1', 100));
        expect(await repository.delete('g1')).toBe(true);
        expect(await repository.get('g1')).toBeUndefined();
    });

    it('stores snapshots, restores a prior version as a new version, and retains history', async () => {
        await repository.create(graph('g1', 100));
        await repository.update('g1', { title: 'Version two' });
        const restored = await repository.restoreVersion('g1', 1);
        expect(restored?.title).toBe('Graph g1');
        expect(restored?.version).toBe(3);
        const history = await repository.listVersions('g1');
        expect(history.map((item) => item.version)).toEqual([3, 2, 1]);
        expect(history[0]?.snapshot.title).toBe('Graph g1');
    });

    it('keeps only the latest 20 graph snapshots', async () => {
        await repository.create(graph('g1', 100));
        for (let version = 2; version <= 22; version += 1) {
            await repository.update('g1', { title: 'Version ' + version });
        }
        const history = await repository.listVersions('g1');
        expect(history).toHaveLength(20);
        expect(history[0]?.version).toBe(22);
        expect(history[history.length - 1]?.version).toBe(3);
    });

    it('rejects invalid graph records before persistence', async () => {
        const invalid = { ...graph('bad', 100), nodes: {} };
        await expect(repository.create(invalid)).rejects.toThrow();
        expect(await testDb.dexie.knowledgeGraphs.get('bad')).toBeUndefined();
    });
});
