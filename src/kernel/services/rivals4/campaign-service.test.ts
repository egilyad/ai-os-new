import { describe, it, expect } from 'vitest';
import type { DataAccessLayer } from '../../dal/types';
import type { IEventBus } from '../../types/interfaces';
import { CampaignService } from './campaign-service';

function fakeDal() {
    const store = new Map<string, unknown>();
    return {
        kv: {
            get: async (key: string) => store.get(key) ?? null,
            set: async (key: string, value: unknown) => { store.set(key, value); },
            list: async (prefix: string) => [...store.entries()].filter(([key]) => key.startsWith(prefix))
                .map(([id, value]) => ({ id, value })),
        },
    } as unknown as DataAccessLayer;
}

describe('CampaignService delivery accounting', () => {
    it('does not count audience entries as delivered without a gateway', async () => {
        const dal = fakeDal();
        const svc = new CampaignService(dal, { emit: () => {} } as unknown as IEventBus);
        const id = await svc.createCampaign('test', 'hello', ['user-1', 'user-2']);
        expect(await svc.preview(id)).toEqual({
            id, name: 'test', message: 'hello', audienceCount: 2, recipientLimit: 2,
        });
        expect(await svc.broadcast(id)).toEqual({ delivered: 0 });
        expect(await svc.stats(id)).toEqual({ delivered: 0, opened: 0 });
    });
    it('counts only successful gateway ingress calls', async () => {
        const dal = fakeDal();
        let calls = 0;
        const gateway = { ingress: async () => { calls += 1; if (calls === 2) throw new Error('offline'); } };
        const svc = new CampaignService(dal, { emit: () => {} } as unknown as IEventBus, gateway as never);
        const id = await svc.createCampaign('test', 'hello', ['one', 'two', 'three']);
        expect(await svc.broadcast(id)).toEqual({ delivered: 2 });
    });
});
