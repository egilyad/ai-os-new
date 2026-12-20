import { describe, expect, it, vi } from 'vitest';
import { RoleService, type RoleServiceDeps } from './role-service';

function deferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (reason?: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return { promise, resolve, reject };
}

function createDeps(count: () => Promise<number>) {
    const unsubscribe = vi.fn();
    const on = vi.fn(() => unsubscribe());
    const deps = {
        eventBus: {
            on,
            emit: vi.fn(),
            emitOnce: vi.fn(() => true),
        },
        rolesStore: {
            count,
            toArray: vi.fn(async () => []),
            bulkAdd: vi.fn(async () => undefined),
            bulkPut: vi.fn(async () => undefined),
            loadAll: vi.fn(async () => []),
            saveAll: vi.fn(async () => undefined),
            clear: vi.fn(async () => undefined),
            exportAll: vi.fn(async () => '[]'),
            importAll: vi.fn(async () => undefined),
        },
        keyValue: {
            get: vi.fn(async () => undefined),
            put: vi.fn(async () => undefined),
        },
        toolService: { getTools: vi.fn(() => []) },
        orchestrator: {
            getActiveTopology: vi.fn(() => null),
            mount: vi.fn(),
        },
    } as unknown as RoleServiceDeps;

    return { deps, on, unsubscribe };
}

describe('RoleService initialization lifecycle', () => {
    it('makes concurrent init and whenReady callers await one role-store load', async () => {
        const gate = deferred<number>();
        const count = vi.fn(() => gate.promise);
        const { deps, on } = createDeps(count);
        const service = new RoleService(deps);

        const init = service.init();
        const ready = service.whenReady();

        await Promise.resolve();

        expect(count).toHaveBeenCalledTimes(1);
        expect(on).toHaveBeenCalledTimes(1);

        let initSettled = false;
        let readySettled = false;
        void init.then(() => {
            initSettled = true;
        });
        void ready.then(() => {
            readySettled = true;
        });

        await Promise.resolve();
        expect(initSettled).toBe(false);
        expect(readySettled).toBe(false);

        gate.resolve(1);
        await Promise.all([init, ready]);

        expect(initSettled).toBe(true);
        expect(readySettled).toBe(true);
        expect(count).toHaveBeenCalledTimes(1);

        await service.init();
        expect(count).toHaveBeenCalledTimes(1);
        expect(on).toHaveBeenCalledTimes(1);

        service.destroy();
    });

    it('cleans up listeners and allows a retry when initialization fails', async () => {
        const count = vi.fn(async () => 1);
        const { deps, on, unsubscribe } = createDeps(count);
        const keyValue = deps.keyValue as unknown as { get: ReturnType<typeof vi.fn> };
        keyValue.get
            .mockRejectedValueOnce(new Error('temporary storage failure'))
            .mockResolvedValueOnce(undefined);
        const service = new RoleService(deps);

        await expect(service.init()).rejects.toThrow('temporary storage failure');
        expect(unsubscribe).toHaveBeenCalledTimes(1);

        await service.whenReady();

        expect(count).toHaveBeenCalledTimes(2);
        expect(on).toHaveBeenCalledTimes(2);

        service.destroy();
    });
});
