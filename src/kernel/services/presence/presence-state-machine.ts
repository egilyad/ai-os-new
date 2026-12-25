import {
    PRESENCE_STATE_MIN_HOLD_MS,
    PresenceSignalSchema,
    type PresenceSignal,
    type PresenceSnapshot,
    type PresenceState,
    type PresenceTransition,
} from '../../contracts/presence';

interface PresenceEntry {
    activityId: string;
    state: PresenceState;
    priority: number;
    startedAt: number;
    sourceEvent: string;
    minHoldMs: number;
    phase?: string;
    reason?: string;
    expiresAt?: number;
}

interface AgentPresenceRuntime {
    activities: Map<string, PresenceEntry>;
    pulses: Map<string, PresenceEntry>;
    seenEventIds: Set<string>;
    snapshot: PresenceSnapshot;
}

export interface PresenceStateMachineOptions {
    maxSeenEventIds?: number;
}

const DEFAULT_MAX_SEEN_EVENT_IDS = 512;
const IDLE_PRIORITY = 1;

function cloneSnapshot(snapshot: PresenceSnapshot): PresenceSnapshot {
    return { ...snapshot };
}

/**
 * Pure per-agent presence reducer.
 *
 * It accepts normalized signals only. EventBus subscriptions, timers, UI stores
 * and animation rendering belong to later integration layers.
 */
export class PresenceStateMachine {
    private readonly agents = new Map<string, AgentPresenceRuntime>();
    private readonly maxSeenEventIds: number;

    constructor(options: PresenceStateMachineOptions = {}) {
        this.maxSeenEventIds = Math.max(16, options.maxSeenEventIds ?? DEFAULT_MAX_SEEN_EVENT_IDS);
    }

    apply(input: PresenceSignal): PresenceTransition | null {
        const parsed = PresenceSignalSchema.safeParse(input);
        if (!parsed.success) {
            throw new Error(`Invalid presence signal: ${parsed.error.message}`);
        }

        const signal = parsed.data;
        const agent = this.getOrCreateAgent(signal.agentId, signal.occurredAt);

        if (signal.eventId && agent.seenEventIds.has(signal.eventId)) return null;
        if (signal.occurredAt < agent.snapshot.lastEventAt) return null;
        if (signal.eventId) this.rememberEventId(agent, signal.eventId);

        let forceTransition = this.expirePulses(agent, signal.occurredAt).includes(
            agent.snapshot.activityId ?? '',
        );

        switch (signal.kind) {
            case 'start': {
                agent.activities.set(signal.activityId, this.entryFromSignal(signal));
                break;
            }
            case 'end': {
                const ended = agent.activities.get(signal.activityId);
                if (ended) {
                    agent.activities.delete(signal.activityId);
                    if (agent.snapshot.activityId === signal.activityId) {
                        if (agent.snapshot.minHoldUntil > signal.occurredAt && !signal.force) {
                            const holdId = `hold:${signal.activityId}`;
                            agent.pulses.set(holdId, {
                                ...ended,
                                activityId: holdId,
                                startedAt: signal.occurredAt,
                                sourceEvent: signal.sourceEvent,
                                reason: 'Minimum visual hold after activity completion',
                                minHoldMs: 0,
                                expiresAt: agent.snapshot.minHoldUntil,
                            });
                        } else {
                            forceTransition = true;
                        }
                    }
                } else {
                    agent.pulses.delete(`pulse:${signal.activityId}`);
                }
                break;
            }
            case 'pulse': {
                const pulseId =
                    signal.activityId ??
                    `pulse:${signal.eventId ?? `${signal.sourceEvent}:${signal.occurredAt}`}`;
                const key = pulseId.startsWith('pulse:') ? pulseId : `pulse:${pulseId}`;
                agent.pulses.set(key, {
                    activityId: key,
                    state: signal.state,
                    priority: signal.priority,
                    startedAt: signal.occurredAt,
                    sourceEvent: signal.sourceEvent,
                    phase: signal.phase,
                    reason: signal.reason,
                    minHoldMs: 0,
                    expiresAt: signal.occurredAt + signal.ttlMs,
                });
                break;
            }
            case 'replace': {
                agent.activities.clear();
                agent.pulses.clear();
                agent.activities.set(signal.activityId, this.entryFromSignal(signal));
                forceTransition = true;
                break;
            }
        }

        return this.commit(agent, signal.occurredAt, forceTransition);
    }

    /** Expire one-shot/hold pulses using an explicit clock supplied by caller. */
    expire(now: number): PresenceTransition[] {
        if (!Number.isFinite(now) || now < 0) {
            throw new Error('Presence expiry time must be a finite non-negative number');
        }

        const transitions: PresenceTransition[] = [];
        for (const agent of this.agents.values()) {
            const expired = this.expirePulses(agent, now);
            if (expired.length === 0) continue;
            const force = expired.includes(agent.snapshot.activityId ?? '');
            const transition = this.commit(agent, now, force);
            if (transition) transitions.push(transition);
        }
        return transitions;
    }

    getSnapshot(agentId: string): PresenceSnapshot | undefined {
        const agent = this.agents.get(agentId);
        return agent ? cloneSnapshot(agent.snapshot) : undefined;
    }

    getSnapshots(): PresenceSnapshot[] {
        return [...this.agents.values()]
            .map((agent) => cloneSnapshot(agent.snapshot))
            .sort((a, b) => a.agentId.localeCompare(b.agentId));
    }

    clearAgent(agentId: string): boolean {
        return this.agents.delete(agentId);
    }

    clearAll(): void {
        this.agents.clear();
    }

    private getOrCreateAgent(agentId: string, at: number): AgentPresenceRuntime {
        const existing = this.agents.get(agentId);
        if (existing) return existing;

        const runtime: AgentPresenceRuntime = {
            activities: new Map(),
            pulses: new Map(),
            seenEventIds: new Set(),
            snapshot: {
                agentId,
                state: 'idle',
                priority: IDLE_PRIORITY,
                enteredAt: at,
                lastEventAt: at,
                sourceEvent: 'presence:initial',
                minHoldUntil: at,
            },
        };
        this.agents.set(agentId, runtime);
        return runtime;
    }

    private entryFromSignal(
        signal: Extract<PresenceSignal, { kind: 'start' | 'replace' }>,
    ): PresenceEntry {
        return {
            activityId: signal.activityId,
            state: signal.state,
            priority: signal.priority,
            startedAt: signal.occurredAt,
            sourceEvent: signal.sourceEvent,
            phase: signal.phase,
            reason: signal.reason,
            minHoldMs:
                signal.minHoldMs ?? PRESENCE_STATE_MIN_HOLD_MS[signal.state] ?? 0,
        };
    }

    private rememberEventId(agent: AgentPresenceRuntime, eventId: string): void {
        agent.seenEventIds.add(eventId);
        while (agent.seenEventIds.size > this.maxSeenEventIds) {
            const oldest = agent.seenEventIds.values().next().value as string | undefined;
            if (oldest === undefined) break;
            agent.seenEventIds.delete(oldest);
        }
    }

    private expirePulses(agent: AgentPresenceRuntime, now: number): string[] {
        const expired: string[] = [];
        for (const [key, entry] of agent.pulses) {
            if (entry.expiresAt !== undefined && entry.expiresAt <= now) {
                agent.pulses.delete(key);
                expired.push(key);
            }
        }
        return expired;
    }

    private selectCandidate(agent: AgentPresenceRuntime, now: number): PresenceEntry {
        const candidates = [...agent.activities.values(), ...agent.pulses.values()];
        if (candidates.length === 0) {
            return {
                activityId: '__idle__',
                state: 'idle',
                priority: IDLE_PRIORITY,
                startedAt: now,
                sourceEvent: 'presence:idle',
                minHoldMs: 0,
            };
        }

        candidates.sort((a, b) => {
            if (a.priority !== b.priority) return b.priority - a.priority;
            if (a.startedAt !== b.startedAt) return b.startedAt - a.startedAt;
            return a.activityId.localeCompare(b.activityId);
        });
        return candidates[0]!;
    }

    private commit(
        agent: AgentPresenceRuntime,
        at: number,
        forceTransition: boolean,
    ): PresenceTransition | null {
        const previous = agent.snapshot;
        const candidate = this.selectCandidate(agent, at);

        if (
            !forceTransition &&
            previous.minHoldUntil > at &&
            candidate.priority < previous.priority
        ) {
            agent.snapshot = { ...previous, lastEventAt: at };
            return null;
        }

        if (candidate.state === previous.state) {
            agent.snapshot = {
                ...previous,
                priority: candidate.priority,
                lastEventAt: at,
                sourceEvent: candidate.sourceEvent,
                activityId: candidate.activityId === '__idle__' ? undefined : candidate.activityId,
                phase: candidate.phase,
                reason: candidate.reason,
                minHoldUntil: Math.max(
                    previous.minHoldUntil,
                    candidate.startedAt + candidate.minHoldMs,
                ),
            };
            return null;
        }

        const next: PresenceSnapshot = {
            agentId: previous.agentId,
            state: candidate.state,
            priority: candidate.priority,
            enteredAt: at,
            lastEventAt: at,
            sourceEvent: candidate.sourceEvent,
            activityId: candidate.activityId === '__idle__' ? undefined : candidate.activityId,
            phase: candidate.phase,
            reason: candidate.reason,
            minHoldUntil: at + candidate.minHoldMs,
        };

        agent.snapshot = next;
        return {
            agentId: previous.agentId,
            from: previous.state,
            to: next.state,
            at,
            priority: next.priority,
            sourceEvent: next.sourceEvent,
            activityId: next.activityId,
            reason: next.reason ?? `${next.sourceEvent} mapped to ${next.state}`,
        };
    }
}
