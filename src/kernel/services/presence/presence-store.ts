import type { PresenceSnapshot } from '../../contracts/presence';

/**
 * Small external store for UI consumers. The state machine remains the
 * authority; this store publishes immutable snapshots and owns no timers.
 */
export class PresenceStore {
    private snapshots: readonly PresenceSnapshot[] = Object.freeze([]);
    private listeners = new Set<() => void>();

    getSnapshot = (): readonly PresenceSnapshot[] => this.snapshots;

    subscribe = (listener: () => void): (() => void) => {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    };

    replaceAll(snapshots: readonly PresenceSnapshot[]): void {
        this.snapshots = Object.freeze(
            snapshots
                .map((snapshot) => Object.freeze({ ...snapshot }))
                .sort((a, b) => a.agentId.localeCompare(b.agentId)),
        );
        this.notify();
    }

    set(snapshot: PresenceSnapshot | undefined, agentId: string): void {
        const next = this.snapshots.filter((item) => item.agentId !== agentId);
        if (snapshot) next.push(Object.freeze({ ...snapshot }));
        next.sort((a, b) => a.agentId.localeCompare(b.agentId));
        this.snapshots = Object.freeze(next);
        this.notify();
    }

    clear(): void {
        if (this.snapshots.length === 0) return;
        this.snapshots = Object.freeze([]);
        this.notify();
    }

    private notify(): void {
        for (const listener of [...this.listeners]) listener();
    }
}
