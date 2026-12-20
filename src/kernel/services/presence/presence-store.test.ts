import { describe, expect, it } from 'vitest';
import type { PresenceSnapshot } from '../../contracts/presence';
import { PresenceStore } from './presence-store';

function snapshot(agentId: string, state: PresenceSnapshot['state'] = 'idle'): PresenceSnapshot {
    return {
        agentId,
        state,
        priority: state === 'idle' ? 1 : 6,
        enteredAt: 10,
        lastEventAt: 10,
        sourceEvent: 'test',
        minHoldUntil: 10,
    };
}

describe('PresenceStore', () => {
    it('publishes immutable sorted snapshots and notifies subscribers', () => {
        const store = new PresenceStore();
        let notifications = 0;
        const unsubscribe = store.subscribe(() => notifications++);
        store.replaceAll([snapshot('b'), snapshot('a', 'working_laptop')]);

        expect(store.getSnapshot().map((item) => item.agentId)).toEqual(['a', 'b']);
        expect(store.getSnapshot()[0]?.state).toBe('working_laptop');
        expect(notifications).toBe(1);

        store.set(undefined, 'a');
        expect(store.getSnapshot().map((item) => item.agentId)).toEqual(['b']);
        expect(notifications).toBe(2);
        unsubscribe();
        store.clear();
        expect(notifications).toBe(2);
    });

    it('freezes the published array and snapshot objects', () => {
        const store = new PresenceStore();
        expect(Object.isFrozen(store.getSnapshot())).toBe(true);
        store.replaceAll([snapshot('a')]);
        expect(Object.isFrozen(store.getSnapshot())).toBe(true);
        expect(Object.isFrozen(store.getSnapshot()[0])).toBe(true);
        expect(() => {
            (store.getSnapshot() as unknown as PresenceSnapshot[]).push(snapshot('b'));
        }).toThrow();
        expect(store.getSnapshot()).toHaveLength(1);
        store.clear();
        expect(Object.isFrozen(store.getSnapshot())).toBe(true);
    });

    it('does not expose mutable internal snapshot objects', () => {
        const store = new PresenceStore();
        const source = snapshot('a');
        store.replaceAll([source]);
        source.state = 'offline';
        expect(store.getSnapshot()[0]?.state).toBe('idle');
    });
});
