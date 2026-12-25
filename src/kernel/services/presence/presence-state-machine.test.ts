import { describe, expect, it } from 'vitest';
import { PRESENCE_STATES, PresenceSignalSchema, type PresenceSignal } from '../../contracts/presence';
import { PresenceStateMachine } from './presence-state-machine';

type StartSignal = Extract<PresenceSignal, { kind: 'start' }>;
type EndSignal = Extract<PresenceSignal, { kind: 'end' }>;
type PulseSignal = Extract<PresenceSignal, { kind: 'pulse' }>;
type ReplaceSignal = Extract<PresenceSignal, { kind: 'replace' }>;

function startSignal(overrides: Partial<StartSignal> = {}): StartSignal {
    return {
        kind: 'start',
        agentId: 'agent-a',
        activityId: 'task-1',
        state: 'working_laptop',
        priority: 6,
        occurredAt: 100,
        sourceEvent: 'task:started',
        ...overrides,
    };
}

function endSignal(overrides: Partial<EndSignal> = {}): EndSignal {
    return {
        kind: 'end',
        agentId: 'agent-a',
        activityId: 'task-1',
        occurredAt: 500,
        sourceEvent: 'task:completed',
        ...overrides,
    };
}

function pulseSignal(overrides: Partial<PulseSignal> = {}): PulseSignal {
    return {
        kind: 'pulse',
        agentId: 'agent-a',
        activityId: 'milestone-1',
        state: 'milestone_reached',
        priority: 8,
        occurredAt: 200,
        ttlMs: 1_000,
        sourceEvent: 'task:completed',
        ...overrides,
    };
}

function replaceSignal(overrides: Partial<ReplaceSignal> = {}): ReplaceSignal {
    return {
        kind: 'replace',
        agentId: 'agent-a',
        activityId: 'runtime',
        state: 'offline',
        priority: 9,
        occurredAt: 900,
        sourceEvent: 'agent:lifecycle:change',
        ...overrides,
    };
}

describe('PresenceStateMachine', () => {
    it('defines exactly sixteen canonical logical states', () => {
        expect(PRESENCE_STATES).toHaveLength(16);
        expect(new Set(PRESENCE_STATES).size).toBe(16);
    });

    it('validates normalized signals and rejects out-of-range priorities', () => {
        expect(PresenceSignalSchema.safeParse(startSignal()).success).toBe(true);
        expect(
            PresenceSignalSchema.safeParse(startSignal({ priority: 10 })).success,
        ).toBe(false);
    });

    it('allows a higher-priority approval state to interrupt research', () => {
        const machine = new PresenceStateMachine();
        machine.apply(
            startSignal({
                activityId: 'research-1',
                state: 'researching',
                priority: 5,
            }),
        );

        const transition = machine.apply(
            startSignal({
                activityId: 'approval-1',
                state: 'awaiting_approval',
                priority: 9,
                occurredAt: 200,
                sourceEvent: 'tool:approval:requested',
                minHoldMs: 0,
            }),
        );

        expect(transition).toMatchObject({
            from: 'researching',
            to: 'awaiting_approval',
            priority: 9,
        });
    });

    it('keeps the highest-priority active activity when a lower one starts', () => {
        const machine = new PresenceStateMachine();
        machine.apply(startSignal({ activityId: 'task-1', state: 'working_laptop', priority: 6 }));
        const transition = machine.apply(
            startSignal({
                activityId: 'research-1',
                state: 'researching',
                priority: 5,
                occurredAt: 200,
                sourceEvent: 'research:session:updated',
            }),
        );

        expect(transition).toBeNull();
        expect(machine.getSnapshot('agent-a')?.state).toBe('working_laptop');
    });

    it('holds a completed visible activity until its minimum visual hold expires', () => {
        const machine = new PresenceStateMachine();
        machine.apply(startSignal({ minHoldMs: 2_000 }));

        const endTransition = machine.apply(endSignal({ occurredAt: 500 }));
        expect(endTransition).toBeNull();
        expect(machine.getSnapshot('agent-a')?.state).toBe('working_laptop');

        expect(machine.expire(2_099)).toHaveLength(0);
        expect(machine.expire(2_100)).toMatchObject([
            { from: 'working_laptop', to: 'idle' },
        ]);
    });

    it('allows explicit terminal releases to bypass the visual hold', () => {
        const machine = new PresenceStateMachine();
        machine.apply(startSignal({ minHoldMs: 2_000 }));

        expect(machine.apply(endSignal({ occurredAt: 500, force: true }))).toMatchObject({
            from: 'working_laptop',
            to: 'idle',
        });
        expect(machine.getSnapshot('agent-a')?.state).toBe('idle');
    });

    it('returns from a one-shot milestone pulse to the underlying activity', () => {
        const machine = new PresenceStateMachine();
        machine.apply(
            startSignal({
                activityId: 'research-1',
                state: 'researching',
                priority: 5,
                minHoldMs: 0,
            }),
        );

        expect(machine.apply(pulseSignal())).toMatchObject({
            from: 'researching',
            to: 'milestone_reached',
        });
        expect(machine.expire(1_200)).toMatchObject([
            { from: 'milestone_reached', to: 'researching' },
        ]);
    });

    it('returns to the next active activity when the top activity ends', () => {
        const machine = new PresenceStateMachine();
        machine.apply(
            startSignal({
                activityId: 'research-1',
                state: 'researching',
                priority: 5,
                minHoldMs: 0,
            }),
        );
        machine.apply(
            startSignal({
                activityId: 'approval-1',
                state: 'awaiting_approval',
                priority: 9,
                occurredAt: 200,
                minHoldMs: 0,
            }),
        );

        expect(machine.apply(endSignal({ activityId: 'approval-1', occurredAt: 300 }))).toMatchObject({
            from: 'awaiting_approval',
            to: 'researching',
        });
    });

    it('ignores duplicate and out-of-order events', () => {
        const machine = new PresenceStateMachine();
        machine.apply(startSignal({ eventId: 'event-1' }));
        expect(machine.apply(startSignal({ eventId: 'event-1', occurredAt: 200 }))).toBeNull();
        expect(
            machine.apply(endSignal({ occurredAt: 99, sourceEvent: 'late:task:completed' })),
        ).toBeNull();
        expect(machine.getSnapshot('agent-a')?.state).toBe('working_laptop');
    });

    it('isolates state by agent id', () => {
        const machine = new PresenceStateMachine();
        machine.apply(startSignal({ agentId: 'agent-a' }));
        machine.apply(
            startSignal({
                agentId: 'agent-b',
                activityId: 'research-b',
                state: 'researching',
                priority: 5,
            }),
        );

        expect(machine.getSnapshot('agent-a')?.state).toBe('working_laptop');
        expect(machine.getSnapshot('agent-b')?.state).toBe('researching');
        expect(machine.getSnapshots().map((snapshot) => snapshot.agentId)).toEqual([
            'agent-a',
            'agent-b',
        ]);
    });

    it('clears previous activities on authoritative offline replacement', () => {
        const machine = new PresenceStateMachine();
        machine.apply(startSignal({ minHoldMs: 0 }));

        expect(machine.apply(replaceSignal())).toMatchObject({
            from: 'working_laptop',
            to: 'offline',
        });
        expect(machine.apply(endSignal({ occurredAt: 1_000 }))).toBeNull();
        expect(machine.getSnapshot('agent-a')?.state).toBe('offline');
    });

    it('returns defensive snapshot copies and supports clearing an agent', () => {
        const machine = new PresenceStateMachine();
        machine.apply(startSignal());
        const snapshot = machine.getSnapshot('agent-a');
        expect(snapshot).toBeDefined();
        if (snapshot) snapshot.state = 'offline';

        expect(machine.getSnapshot('agent-a')?.state).toBe('working_laptop');
        expect(machine.clearAgent('agent-a')).toBe(true);
        expect(machine.getSnapshot('agent-a')).toBeUndefined();
    });
});
