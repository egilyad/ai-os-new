import { describe, expect, it } from 'vitest';
import { EVENTS } from '../../events/event-names';
import type { IEventBus } from '../../types/interfaces';
import { PresenceEventAdapter } from './presence-event-adapter';
import { PresenceStateMachine } from './presence-state-machine';

function fakeBus() {
    const handlers = new Map<string, Set<(data: unknown) => void>>();
    const bus = {
        on(event: string, callback: (data: unknown) => void) {
            const set = handlers.get(event) ?? new Set();
            set.add(callback);
            handlers.set(event, set);
            return () => { set.delete(callback); };
        },
    } as unknown as IEventBus;
    return { bus, emit(event: string, data: unknown) {
        for (const handler of handlers.get(event) ?? []) handler(data);
    } };
}

describe('PresenceEventAdapter', () => {
    it('maps task lifecycle and human approval to isolated agent activities', () => {
        const { bus, emit } = fakeBus();
        const machine = new PresenceStateMachine();
        let time = 1000;
        const adapter = new PresenceEventAdapter(bus, machine, () => time);
        adapter.start();
        adapter.start();
        emit(EVENTS.TASK_STARTED, { crewId: 'c', taskId: 't', assigneeId: 'a' });
        expect(machine.getSnapshot('a')?.state).toBe('working_laptop');
        time++;
        emit(EVENTS.TASK_HITL, { crewId: 'c', taskId: 't' });
        expect(machine.getSnapshot('a')?.state).toBe('awaiting_approval');
        time++;
        emit(EVENTS.TASK_STARTED, { crewId: 'c', taskId: 't', assigneeId: 'a' });
        expect(machine.getSnapshot('a')?.state).toBe('working_laptop');
        time += 3000;
        emit(EVENTS.TASK_COMPLETED, { crewId: 'c', taskId: 't' });
        expect(machine.getSnapshot('a')?.state).toBe('idle');
        adapter.stop();
        emit(EVENTS.TASK_STARTED, { crewId: 'c', taskId: 'other', assigneeId: 'a' });
        expect(machine.getSnapshot('a')?.state).toBe('idle');
    });

    it('ignores approvals without an agent and resolves identified approvals', () => {
        const { bus, emit } = fakeBus();
        const machine = new PresenceStateMachine();
        let time = 1000;
        const adapter = new PresenceEventAdapter(bus, machine, () => time);
        adapter.start();
        emit(EVENTS.TOOL_APPROVAL_REQUESTED, { id: 'x' });
        expect(machine.getSnapshots()).toHaveLength(0);
        emit(EVENTS.TOOL_APPROVAL_REQUESTED, { id: 'x', agentId: 'a' });
        expect(machine.getSnapshot('a')?.state).toBe('awaiting_approval');
        time++;
        emit(EVENTS.TOOL_APPROVAL_RESOLVED, { id: 'x', agentId: 'a' });
        expect(machine.getSnapshot('a')?.state).toBe('idle');
        adapter.stop();
    });
});
