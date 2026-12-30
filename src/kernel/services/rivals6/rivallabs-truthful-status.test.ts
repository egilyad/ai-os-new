import { describe, it, expect, vi } from 'vitest';
import type { DataAccessLayer } from '../../dal/types';
import type { IEventBus } from '../../types/interfaces';
import type { IToolRunnerService } from '../../contracts/parity';
import { DelphiService } from '../rivals18/delphi-service';
import { MetaKbService } from '../rivals18/metakb-service';
import { SensorService } from './sensor-service';

function fakeDal() {
    const store = new Map<string, unknown>();
    return {
        dal: { kv: {
            get: async (key: string) => store.get(key) ?? null,
            set: async (key: string, value: unknown) => { store.set(key, value); },
            list: async (prefix: string) => [...store.entries()]
                .filter(([key]) => key.startsWith(prefix)).map(([id, value]) => ({ id, value })),
        } } as unknown as DataAccessLayer,
    };
}

describe('Delphi consensus', () => {
    it('does not report consensus with no estimates', async () => {
        expect(await new DelphiService().round({})).toEqual({ median: 0, iqr: 0, consensus: false });
    });
    it('uses the midpoint for an even number of estimates', async () => {
        expect(await new DelphiService().round({ a: 2, b: 4 })).toEqual({ median: 3, iqr: 2, consensus: false });
    });
});

describe('MetaKB relevance', () => {
    it('returns no results for an empty or unmatched query', async () => {
        const { dal } = fakeDal(); const svc = new MetaKbService(dal);
        await svc.put('one', 'The project stores useful knowledge.');
        expect(await svc.query('')).toEqual([]);
        expect(await svc.query('nonexistent-term')).toEqual([]);
    });
    it('tokenizes non-Latin words without losing Unicode letters', async () => {
        const { dal } = fakeDal(); const svc = new MetaKbService(dal);
        await svc.put('unicode', 'A café serves crème brûlée.');
        expect(await svc.query('café')).toEqual(['A café serves crème brûlée.']);
    });
    it('ranks documents by the proportion of matched query terms', async () => {
        const { dal } = fakeDal(); const svc = new MetaKbService(dal);
        await svc.put('partial', 'alpha is present');
        await svc.put('full', 'alpha beta gamma');
        const result = await svc.query('alpha beta');
        expect(result[0]).toBe('alpha beta gamma');
        expect(result).toHaveLength(2);
    });
});

describe('Sensor tool failures', () => {
    it('never reports a thrown tool call as success when expect is empty', async () => {
        const emit = vi.fn();
        const tools = { callTool: vi.fn().mockRejectedValue(new Error('provider offline')) } as unknown as IToolRunnerService;
        const svc = new SensorService({ emit } as unknown as IEventBus, tools);
        const result = await svc.poke({ tool: 'probe', expect: '' });
        expect(result.ok).toBe(false);
        expect(result.last).toContain('provider offline');
        expect(emit).not.toHaveBeenCalled();
    });
});
