import { describe, expect, it } from 'vitest';
import { RoleBudgetTracker } from './role-budget-tracker';

describe('RoleBudgetTracker', () => {
    it('reserves before provider work and enforces the combined token budget', () => {
        const tracker = new RoleBudgetTracker({
            maxRuns: 4,
            maxInputTokens: 500,
            maxOutputTokens: 500,
            maxTotalTokens: 600,
        });
        const first = tracker.reserve(250, 200);
        expect(first.allowed).toBe(true);
        expect(tracker.snapshot()).toMatchObject({ runs: 1, inputTokens: 250, outputTokens: 200, totalTokens: 450 });

        const blocked = tracker.reserve(100, 100);
        expect(blocked).toEqual({ allowed: false, exceededReason: 'max_total_tokens' });
        expect(tracker.snapshot().runs).toBe(1);
    });

    it('settles estimated reservations with actual usage and detects provider overruns', () => {
        const tracker = new RoleBudgetTracker({
            maxRuns: 2,
            maxInputTokens: 500,
            maxOutputTokens: 500,
            maxTotalTokens: 300,
            maxCostUsd: 1,
        });
        const reserved = tracker.reserve(100, 100);
        expect(reserved.reservation).toBeDefined();
        const check = tracker.settle(reserved.reservation!.id, 180, 160, 0.25);
        expect(check).toEqual({ allowed: false, exceededReason: 'max_total_tokens' });
        expect(tracker.snapshot()).toMatchObject({
            runs: 1, inputTokens: 180, outputTokens: 160, totalTokens: 340, costUsd: 0.25,
        });
    });

    it('releases reservations when a run was never claimed', () => {
        const tracker = new RoleBudgetTracker({
            maxRuns: 1, maxInputTokens: 100, maxOutputTokens: 100, maxTotalTokens: 200,
        });
        const reservation = tracker.reserve(80, 80).reservation!;
        expect(tracker.cancel(reservation.id)).toBe(true);
        expect(tracker.snapshot()).toMatchObject({ runs: 0, inputTokens: 0, outputTokens: 0, totalTokens: 0 });
        expect(tracker.reserve(80, 80).allowed).toBe(true);
    });

    it('restores durable usage and rejects invalid budget values', () => {
        const tracker = new RoleBudgetTracker(
            { maxRuns: 3, maxInputTokens: 300, maxOutputTokens: 300, maxTotalTokens: 500 },
            { runs: 1, inputTokens: 100, outputTokens: 100, costUsd: 0.1 },
        );
        expect(tracker.snapshot()).toMatchObject({ runs: 1, totalTokens: 200 });
        expect(() => new RoleBudgetTracker({
            maxRuns: 1, maxInputTokens: -1, maxOutputTokens: 1,
        })).toThrow('non-negative finite number');
    });
});
