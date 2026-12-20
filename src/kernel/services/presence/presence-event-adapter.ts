import { EVENTS } from '../../events/event-names';
import type { IEventBus } from '../../types/interfaces';
import { PRESENCE_STATE_PRIORITY, type PresenceSignal, type PresenceTransition } from '../../contracts/presence';
import { PresenceStateMachine } from './presence-state-machine';

/**
 * Read-only bridge for the first verified event subset. No producer is modified.
 * Task completion events lack assigneeId, so ownership is remembered only after
 * TASK_STARTED. Unknown owners and approvals without agentId are deliberately ignored.
 * The bus is lossy: callers must hydrate authoritative runtime state separately.
 */
export class PresenceEventAdapter {
    private unsubscribers: Array<() => void> = [];
    private taskOwners = new Map<string, string>();

    constructor(
        private readonly bus: IEventBus,
        private readonly machine: PresenceStateMachine,
        private readonly now: () => number = Date.now,
        private readonly onTransition: (transition: PresenceTransition) => void = () => {},
    ) {}

    start(): void {
        if (this.unsubscribers.length) return;
        const taskKey = (crewId: string, taskId: string) => JSON.stringify([crewId, taskId]);
        const send = (signal: PresenceSignal) => {
            const transition = this.machine.apply(signal);
            if (transition) this.onTransition(transition);
        };
        const endTask = (crewId: string, taskId: string, sourceEvent: string) => {
            const key = taskKey(crewId, taskId);
            const agentId = this.taskOwners.get(key);
            if (!agentId) return;
            this.taskOwners.delete(key);
            const base = { agentId, occurredAt: this.now(), sourceEvent };
            send({ ...base, kind: 'end', activityId: 'task:' + key });
            send({ ...base, kind: 'end', activityId: 'hitl:' + key });
        };
        this.unsubscribers = [
            this.bus.on(EVENTS.TASK_STARTED, ({ crewId, taskId, assigneeId }) => {
                if (!assigneeId) return;
                const key = taskKey(crewId, taskId);
                this.taskOwners.set(key, assigneeId);
                const base = { agentId: assigneeId, occurredAt: this.now(), sourceEvent: EVENTS.TASK_STARTED };
                send({ ...base, kind: 'end', activityId: 'hitl:' + key });
                send({ ...base, kind: 'start', activityId: 'task:' + key,
                    state: 'working_laptop', priority: PRESENCE_STATE_PRIORITY.working_laptop });
            }),
            this.bus.on(EVENTS.TASK_HITL, ({ crewId, taskId }) => {
                const key = taskKey(crewId, taskId);
                const agentId = this.taskOwners.get(key);
                if (!agentId) return;
                send({ agentId, occurredAt: this.now(), sourceEvent: EVENTS.TASK_HITL,
                    kind: 'start', activityId: 'hitl:' + key, state: 'awaiting_approval',
                    priority: PRESENCE_STATE_PRIORITY.awaiting_approval });
            }),
            this.bus.on(EVENTS.TASK_COMPLETED, ({ crewId, taskId }) =>
                endTask(crewId, taskId, EVENTS.TASK_COMPLETED)),
            this.bus.on(EVENTS.TASK_FAILED, ({ crewId, taskId }) =>
                endTask(crewId, taskId, EVENTS.TASK_FAILED)),
            this.bus.on(EVENTS.TOOL_APPROVAL_REQUESTED, ({ id, agentId }) => {
                if (!agentId) return;
                send({ agentId, occurredAt: this.now(), sourceEvent: EVENTS.TOOL_APPROVAL_REQUESTED,
                    kind: 'start', activityId: 'approval:' + id, state: 'awaiting_approval',
                    priority: PRESENCE_STATE_PRIORITY.awaiting_approval });
            }),
            this.bus.on(EVENTS.TOOL_APPROVAL_RESOLVED, ({ id, agentId }) => {
                if (!agentId) return;
                send({ agentId, occurredAt: this.now(), sourceEvent: EVENTS.TOOL_APPROVAL_RESOLVED,
                    kind: 'end', activityId: 'approval:' + id });
            }),
        ];
    }

    /** Unsubscribe only; the owner controls machine lifetime and hydration. */
    stop(): void {
        for (const unsubscribe of this.unsubscribers) unsubscribe();
        this.unsubscribers = [];
        this.taskOwners.clear();
    }
}
