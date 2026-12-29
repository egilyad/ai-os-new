import { afterEach, describe, expect, it, vi } from 'vitest';
import { awaitResearchAbortable, createResearchAbortScope } from './research-abort-scope';

describe('createResearchAbortScope', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it('propagates an external abort reason', () => {
        const parent = new AbortController();
        const scope = createResearchAbortScope([parent.signal], 30_000);
        const reason = new Error('caller cancelled');

        parent.abort(reason);

        expect(scope.signal.aborted).toBe(true);
        expect(scope.signal.reason).toBe(reason);
        scope.dispose();
    });

    it('aborts when the timeout expires and releases the timer on dispose', () => {
        vi.useFakeTimers();
        const scope = createResearchAbortScope([], 30_000);

        vi.advanceTimersByTime(30_000);

        expect(scope.signal.aborted).toBe(true);
        expect(String(scope.signal.reason)).toContain('timed out');
        scope.dispose();
        expect(vi.getTimerCount()).toBe(0);
    });

    it('rejects promptly when aborted even if provider work never settles', async () => {
        const parent = new AbortController();
        const scope = createResearchAbortScope([parent.signal], 30_000);
        const neverSettles = new Promise<string>(() => undefined);
        const pending = awaitResearchAbortable(neverSettles, scope.signal);

        parent.abort(new Error('cancelled'));

        await expect(pending).rejects.toThrow('cancelled');
        scope.dispose();
    });

    it('honors a parent signal that was already aborted', () => {
        const parent = new AbortController();
        parent.abort(new Error('already cancelled'));

        const scope = createResearchAbortScope([parent.signal], 30_000);

        expect(scope.signal.aborted).toBe(true);
        expect(scope.signal.reason).toBeInstanceOf(Error);
        expect((scope.signal.reason as Error).message).toBe('already cancelled');
        scope.dispose();
    });
});
