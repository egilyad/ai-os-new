import { describe, expect, it, vi } from 'vitest';
import type { PresenceTransition } from '../../contracts/presence';
import { PresenceTransitionStore } from './presence-transition-store';

function transition(overrides: Partial<PresenceTransition> = {}): PresenceTransition {
    return {
        agentId: 'agent-a',
        from: 'idle',
        to: 'thinking',
        at: 100,
        priority: 7,
        sourceEvent: 'debate:thinking',
        reason: 'Agent started thinking',
        ...overrides,
    };
}

describe('PresenceTransitionStore', () => {
    it('appends in order and assigns monotonically increasing sequence numbers', () => {
        const store = new PresenceTransitionStore();
        expect(store.append(transition()).sequence).toBe(1);
        expect(store.append(transition({ at: 200, to: 'observing_debate' })).sequence).toBe(2);
        expect(store.getSnapshot().map((entry) => entry.sequence)).toEqual([1, 2]);
    });

    it('keeps only the newest entries when capacity is exceeded', () => {
        const store = new PresenceTransitionStore({ capacity: 2 });
        store.append(transition());
        store.append(transition({ at: 200 }));
        store.append(transition({ at: 300 }));
        expect(store.getSnapshot().map((entry) => entry.sequence)).toEqual([2, 3]);
    });

    it('filters by agent and returns the most recent limited entries', () => {
        const store = new PresenceTransitionStore();
        store.append(transition({ agentId: 'agent-a' }));
        store.append(transition({ agentId: 'agent-b', at: 200 }));
        store.append(transition({ agentId: 'agent-a', at: 300 }));
        expect(store.query({ agentId: 'agent-a' }).map((entry) => entry.sequence)).toEqual([1, 3]);
        expect(store.query({ limit: 2 }).map((entry) => entry.sequence)).toEqual([2, 3]);
    });

    it('returns defensive copies from append and query', () => {
        const store = new PresenceTransitionStore();
        const entry = store.append(transition());
        entry.reason = 'mutated';
        const queried = store.query();
        queried[0]!.reason = 'also mutated';
        expect(store.getSnapshot()[0]?.reason).toBe('Agent started thinking');
    });

    it('exposes a frozen snapshot and frozen entries', () => {
        const store = new PresenceTransitionStore();
        store.append(transition());
        expect(Object.isFrozen(store.getSnapshot())).toBe(true);
        expect(Object.isFrozen(store.getSnapshot()[0])).toBe(true);
    });

    it('notifies subscribers and supports unsubscribe', () => {
        const store = new PresenceTransitionStore();
        const listener = vi.fn();
        const unsubscribe = store.subscribe(listener);
        store.append(transition());
        unsubscribe();
        store.append(transition({ at: 200 }));
        expect(listener).toHaveBeenCalledTimes(1);
    });

    it('clears entries without resetting the sequence', () => {
        const store = new PresenceTransitionStore();
        store.append(transition());
        store.clear();
        expect(store.getSnapshot()).toHaveLength(0);
        expect(store.append(transition({ at: 200 })).sequence).toBe(2);
    });

    it('rejects invalid capacities and limits', () => {
        expect(() => new PresenceTransitionStore({ capacity: 0 })).toThrow();
        const store = new PresenceTransitionStore();
        expect(() => store.query({ limit: -1 })).toThrow();
    });

    it('rejects malformed transition records', () => {
        const store = new PresenceTransitionStore();
        expect(() => store.append({ ...transition(), priority: 99 })).toThrow();
    });
});
