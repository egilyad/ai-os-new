import type { PresenceTransition } from '../../contracts/presence';

export interface PresenceTransitionStoreOptions {
    capacity?: number;
}

export interface PresenceTransitionQuery {
    agentId?: string;
    limit?: number;
}

export interface SequencedPresenceTransition extends PresenceTransition {
    sequence: number;
}

/**
 * Bounded append-only runtime journal. It records committed state changes;
 * PresenceStore remains the separate source for current UI snapshots.
 */
export class PresenceTransitionStore {
    private readonly capacity: number;
    private entries: readonly SequencedPresenceTransition[] = [];
    private listeners = new Set<() => void>();
    private nextSequence = 1;

    constructor(options: PresenceTransitionStoreOptions = {}) {
        const requested = options.capacity ?? 1_000;
        if (!Number.isInteger(requested) || requested < 1) {
            throw new Error('Presence transition journal capacity must be a positive integer');
        }
        this.capacity = requested;
    }

    getSnapshot = (): readonly SequencedPresenceTransition[] => this.entries;

    subscribe = (listener: () => void): (() => void) => {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    };

    append(transition: PresenceTransition): SequencedPresenceTransition {
        const entry: SequencedPresenceTransition = {
            ...transition,
            sequence: this.nextSequence++,
        };
        const next = [...this.entries, entry];
        this.entries = next.length > this.capacity ? next.slice(next.length - this.capacity) : next;
        this.notify();
        return { ...entry };
    }

    query(query: PresenceTransitionQuery = {}): SequencedPresenceTransition[] {
        let result = this.entries as readonly SequencedPresenceTransition[];
        if (query.agentId !== undefined) {
            result = result.filter((entry) => entry.agentId === query.agentId);
        }
        const limit = query.limit;
        if (limit !== undefined) {
            if (!Number.isInteger(limit) || limit < 0) {
                throw new Error('Presence transition query limit must be a non-negative integer');
            }
            result = result.slice(Math.max(0, result.length - limit));
        }
        return result.map((entry) => ({ ...entry }));
    }

    clear(): void {
        if (this.entries.length === 0) return;
        this.entries = [];
        this.notify();
    }

    private notify(): void {
        for (const listener of [...this.listeners]) listener();
    }
}
