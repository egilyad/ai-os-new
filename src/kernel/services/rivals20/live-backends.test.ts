import { describe, it, expect } from 'vitest';
import type { DataAccessLayer } from '../../dal/types';
import type { ICodeExecService } from '../../contracts/rivals5';
import type { ICodexService } from '../../contracts/rivals20';
import { InterpreterService, MiniSweService } from './interpreter-services';
import { PortkeyService, LangfuseService } from './infra-services';

function fakeDal() {
    const store = new Map<string, unknown>();
    return {
        store,
        dal: {
            kv: {
                get: async (key: string) => (store.has(key) ? store.get(key) : null),
                set: async (key: string, value: unknown) => { store.set(key, value); },
                list: async (prefix: string) => [...store.entries()]
                    .filter(([k]) => k.startsWith(prefix)).map(([id, value]) => ({ id, value })),
            },
        } as unknown as DataAccessLayer,
    };
}
function fakeCodeExec(impl: Partial<ICodeExecService>): ICodeExecService {
    return { submit: async () => 't1', result: async () => 'done: ok', setExecutor: () => {}, ...impl } as ICodeExecService;
}

describe('InterpreterService live handoff', () => {
    it('does not claim execution when CodeExec is not configured', async () => {
        const svc = new InterpreterService();
        const out = await svc.exec('print(1)', 'python');
        expect(out).toContain('not-configured');
        expect(out).not.toContain('→ ok');
    });
    it('hands off to CodeExec tickets and reports a completed result', async () => {
        const calls: Array<[string, string]> = [];
        const svc = new InterpreterService(undefined, undefined, fakeCodeExec({
            submit: async (lang: string, code: string) => { calls.push([lang, code]); return 'ticket-7'; },
            result: async (id: string) => `done: ${id}`,
        }));
        const out = await svc.exec('print(1)', 'python');
        expect(calls).toEqual([['python', 'print(1)']]);
        expect(out).toContain('ticket-7');
    });
    it('does not mark a queued handoff as completed', async () => {
        const events: unknown[] = [];
        const svc = new InterpreterService({ emit: (_event: string, payload: unknown) => events.push(payload) } as never,
            undefined, fakeCodeExec({ result: async () => 'queued — no external executor attached' }));
        expect(await svc.exec('print(1)', 'python')).toContain('queued');
        expect(events).toEqual([expect.objectContaining({ ok: false })]);
    });
    it('does not mark a rejected executor result as successful', async () => {
        const events: unknown[] = [];
        const svc = new InterpreterService({ emit: (_event: string, payload: unknown) => events.push(payload) } as never,
            undefined, fakeCodeExec({ result: async () => 'rejected: runtime unavailable' }));
        expect(await svc.exec('print(1)', 'python')).toContain('rejected');
        expect(events).toEqual([expect.objectContaining({ ok: false })]);
    });
    it('reports result lookup exceptions as failed, not queued success', async () => {
        const events: unknown[] = [];
        const svc = new InterpreterService({ emit: (_event: string, payload: unknown) => events.push(payload) } as never,
            undefined, fakeCodeExec({ result: async () => { throw new Error('executor offline'); } }));
        const out = await svc.exec('print(1)', 'python');
        expect(out).toContain('exec failed');
        expect(out).toContain('executor offline');
        expect(events).toEqual([expect.objectContaining({ ok: false })]);
    });
    it('surfaces CodeExec validation errors', async () => {
        const svc = new InterpreterService(undefined, undefined, fakeCodeExec({
            submit: async () => { throw new Error('Banned identifier in code ticket: eval'); },
        }));
        expect(await svc.exec('eval(x)', 'python')).toContain('exec failed');
    });
});

describe('MiniSweService truthful verification', () => {
    it('does not mark a generated fallback patch as tested', async () => {
        const res = await new MiniSweService().solve('crash on start');
        expect(res.patch).toContain('crash on start');
        expect(res.passed).toBe(false);
    });
    it('does not equate an applied diff with passing tests', async () => {
        const codex = { prompt: async () => ({ diff: '--- a/f\n+++ b/f\n+ fixed', applied: true }) } as unknown as ICodexService;
        const res = await new MiniSweService(undefined, undefined, codex).solve('crash on start');
        expect(res.patch).toContain('+ fixed');
        expect(res.passed).toBe(false);
    });
    it('does not pass when Codex only proposes a diff', async () => {
        const codex = { prompt: async () => ({ diff: 'no changes', applied: false }) } as unknown as ICodexService;
        expect((await new MiniSweService(undefined, undefined, codex).solve('nothing to do')).passed).toBe(false);
    });
});

describe('LangfuseService eval', () => {
    it('returns null when no scored traces exist', async () => {
        const { dal } = fakeDal();
        expect(await new LangfuseService(dal).eval('ds')).toBeNull();
    });
    it('averages real observation scores per dataset', async () => {
        const { dal } = fakeDal(); const svc = new LangfuseService(dal);
        await svc.trace('ds', JSON.stringify({ text: 'a', score: 0.5 }));
        await svc.trace('ds', JSON.stringify({ text: 'b', score: 1.0 }));
        await svc.trace('ds', 'plain text, no score');
        await svc.trace('other', JSON.stringify({ text: 'c', score: 0.0 }));
        expect(await svc.eval('ds')).toBeCloseTo(0.75, 5);
    });
});

describe('PortkeyService routes', () => {
    it('keeps legacy string configs and openai fallback', async () => {
        const { dal } = fakeDal(); const svc = new PortkeyService(dal);
        await dal.kv.set('portkey/gpt', 'azure');
        expect(await svc.route('gpt')).toBe('azure');
        expect(await svc.route('unknown')).toBe('openai');
        expect(await svc.fallbacks('unknown')).toEqual([]);
    });
    it('supports setRoute object configs with fallbacks', async () => {
        const { dal } = fakeDal(); const svc = new PortkeyService(dal);
        await svc.setRoute('claude', 'anthropic', ['aws', 'gcp']);
        expect(await svc.route('claude')).toBe('anthropic');
        expect(await svc.fallbacks('claude')).toEqual(['aws', 'gcp']);
    });
});
