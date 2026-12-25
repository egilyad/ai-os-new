import { describe, expect, it, vi } from 'vitest';
import { RunHistoryService } from './run-history-service';
import type { RunHistoryRecord } from '../../contracts/run-history';

function fakeDatabase() {
    const store = new Map<string, unknown>();
    return {
        store,
        deleteKv: vi.fn(async (id: string): Promise<void> => { store.delete(id); }),
        getKv: async <T>(id: string): Promise<T | null> => (store.get(id) as T) ?? null,
        setKv: vi.fn(async <T>(id: string, value: T): Promise<void> => {
            store.set(id, value);
        }),
    };
}

function record(runId: string, finishedAt: number): RunHistoryRecord {
    return {
        runId,
        goal: 'goal',
        status: 'completed',
        startedAt: finishedAt - 10,
        finishedAt,
        steps: [
            {
                nodeId: 'research',
                input: {},
                output: { research: 'x'.repeat(3000) },
                timestamp: finishedAt - 5,
            },
        ],
        artifacts: [
            {
                nodeId: 'research',
                type: 'report',
                content: 'y'.repeat(3000),
                createdAt: finishedAt - 5,
            },
        ],
    };
}

describe('RunHistoryService', () => {
    it('сохраняет запись по runId и возвращает её через get/list', async () => {
        const db = fakeDatabase();
        const service = new RunHistoryService({
            database: db as unknown as ConstructorParameters<typeof RunHistoryService>[0]['database'] as unknown as {
                getKv<T>(id: string): Promise<T | null>;
                setKv<T>(id: string, value: T): Promise<void>;
            },
        });
        await service.save(record('run-1', 100));

        const loaded = await service.get('run-1');
        expect(loaded?.runId).toBe('run-1');
        expect(loaded?.status).toBe('completed');
        expect(await service.get('missing')).toBeNull();
        expect((await service.list()).map((r) => r.runId)).toEqual(['run-1']);
    });

    it('ограничивает размер контента и хранит индекс без дублей', async () => {
        const db = fakeDatabase();
        const service = new RunHistoryService({
            database: db as unknown as ConstructorParameters<typeof RunHistoryService>[0]['database'] as unknown as {
                getKv<T>(id: string): Promise<T | null>;
                setKv<T>(id: string, value: T): Promise<void>;
            },
        });
        await service.save(record('run-1', 100));
        await service.save(record('run-1', 200));
        await service.save(record('run-2', 300));

        const loaded = await service.get('run-1');
        expect(loaded?.artifacts[0]!.content).toHaveLength(2000);
        expect(db.store.get('run-history:index')).toEqual(['run-1', 'run-2']);
        expect((await service.list()).map((r) => r.runId)).toEqual(['run-2', 'run-1']);
    });


    it('ограничивает количество артефактов на запуск', async () => {
        const db = fakeDatabase();
        const service = new RunHistoryService({ database: db });
        const base = record('many-artifacts', 100);
        await service.save({
            ...base,
            artifacts: Array.from({ length: 205 }, (_, index) => ({
                nodeId: `node-${index}`,
                type: 'report',
                content: `artifact-${index}`,
                createdAt: index,
            })),
        });
        const loaded = await service.get('many-artifacts');
        expect(loaded?.artifacts).toHaveLength(200);
        expect(loaded?.artifacts[0]?.nodeId).toBe('node-5');
        expect(loaded?.artifacts.at(-1)?.nodeId).toBe('node-204');
    });

    it('находит неудачные шаги с фильтром по причине', async () => {
        const db = fakeDatabase();
        const service = new RunHistoryService({ database: db as unknown as ConstructorParameters<typeof RunHistoryService>[0]['database'] });
        await service.save({
            ...record('run-1', 100),
            status: 'failed',
            steps: [
                {
                    nodeId: 'research',
                    input: {},
                    output: { error: 'provider timeout' },
                    timestamp: 90,
                },
                { nodeId: 'draft', input: {}, output: { draft: 'ok' }, timestamp: 95 },
            ],
        });
        await service.save({
            ...record('run-2', 200),
            steps: [
                { nodeId: 'verify', input: {}, output: { error: 'rate limit' }, timestamp: 195 },
            ],
        });

        const all = await service.listFailures();
        expect(all).toHaveLength(2);
        expect(all[0]).toMatchObject({ runId: 'run-2', nodeId: 'verify', error: 'rate limit' });
        expect((await service.listFailures('timeout')).map((f) => f.runId)).toEqual(['run-1']);
    });

    it('сохраняет индекс при параллельных запусках', async () => {
        const db = fakeDatabase();
        const service = new RunHistoryService({ database: db });
        await Promise.all([
            service.save(record('run-1', 100)),
            service.save(record('run-2', 200)),
            service.save(record('run-3', 300)),
        ]);
        expect(db.store.get('run-history:index')).toEqual(['run-1', 'run-2', 'run-3']);
        expect((await service.list()).map((r) => r.runId)).toEqual(['run-3', 'run-2', 'run-1']);
    });

    it('откатывает новую запись при ошибке индекса', async () => {
        const db = fakeDatabase();
        const service = new RunHistoryService({ database: db });
        await service.save(record('existing', 100));
        const original = db.setKv.getMockImplementation()!;
        db.setKv.mockImplementation(async (id, value) => {
            if (id === 'run-history:index') throw new Error('index write failed');
            await original(id, value);
        });
        await service.save(record('new', 200));
        expect(await service.get('new')).toBeNull();
        expect((await service.list()).map((r) => r.runId)).toEqual(['existing']);
        expect(db.deleteKv).toHaveBeenCalledWith('run-history:new');
    });

    it('восстанавливает существующую запись при ошибке индекса', async () => {
        const db = fakeDatabase();
        const previous = record('orphan', 100);
        db.store.set('run-history:orphan', previous);
        const original = db.setKv.getMockImplementation()!;
        db.setKv.mockImplementation(async (id, value) => {
            if (id === 'run-history:index') throw new Error('index write failed');
            await original(id, value);
        });
        const service = new RunHistoryService({ database: db });
        await service.save(record('orphan', 200));
        expect(await service.get('orphan')).toEqual(previous);
        expect(await service.list()).toEqual([]);
        expect(db.deleteKv).not.toHaveBeenCalled();
    });

    it('защищает индекс от зарезервированного runId', async () => {
        const db = fakeDatabase();
        const service = new RunHistoryService({ database: db });
        await service.save(record('valid', 100));
        await service.save(record('index', 200));
        expect(db.store.get('run-history:index')).toEqual(['valid']);
        expect((await service.list()).map((r) => r.runId)).toEqual(['valid']);
    });

    it('удаляет вытесненные записи после обновления индекса', async () => {
        const db = fakeDatabase();
        const service = new RunHistoryService({ database: db });
        for (let i = 0; i <= 200; i++) {
            await service.save(record(`run-${i}`, i));
        }
        expect(await service.get('run-0')).toBeNull();
        expect(await service.get('run-1')).not.toBeNull();
        expect(await service.list()).toHaveLength(200);
        expect(db.deleteKv).toHaveBeenCalledWith('run-history:run-0');
    });

    it('продолжает сохранения после ошибки хранилища', async () => {
        const db = fakeDatabase();
        db.setKv.mockRejectedValueOnce(new Error('indexeddb down'));
        const service = new RunHistoryService({ database: db });
        await Promise.all([
            service.save(record('failed-save', 100)),
            service.save(record('next-save', 200)),
        ]);
        expect(await service.get('failed-save')).toBeNull();
        expect((await service.list()).map((r) => r.runId)).toEqual(['next-save']);
    });

    it('не ломается при ошибке хранилища', async () => {
        const db = fakeDatabase();
        db.setKv.mockRejectedValueOnce(new Error('indexeddb down'));
        const service = new RunHistoryService({ database: db as unknown as ConstructorParameters<typeof RunHistoryService>[0]['database'] });
        await expect(service.save(record('run-1', 100))).resolves.toBeUndefined();
        expect(await service.get('run-1')).toBeNull();
    });
});
