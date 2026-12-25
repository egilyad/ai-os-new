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
    it('maps agent lifecycle and debate activity without leaking sessions', () => {
        const { bus, emit } = fakeBus();
        const machine = new PresenceStateMachine();
        let time = 2000;
        const adapter = new PresenceEventAdapter(bus, machine, () => time);
        adapter.start();
        emit(EVENTS.AGENT_LIFECYCLE_CHANGE, { id: 'a', from: 'ready', to: 'degraded' });
        expect(machine.getSnapshot('a')?.state).toBe('diagnosing');
        time++;
        emit(EVENTS.AGENT_LIFECYCLE_CHANGE, { id: 'a', from: 'degraded', to: 'terminated' });
        expect(machine.getSnapshot('a')?.state).toBe('offline');
        time++;
        emit(EVENTS.AGENT_LIFECYCLE_CHANGE, { id: 'a', from: 'terminated', to: 'initializing' });
        expect(machine.getSnapshot('a')?.state).toBe('waking');

        // Runtime initialization completes before debate work begins.
        time++;
        emit(EVENTS.AGENT_LIFECYCLE_CHANGE, { id: 'a', from: 'initializing', to: 'ready' });
        expect(machine.getSnapshot('a')?.state).toBe('idle');

        time++;
        emit(EVENTS.DEBATE_AGENT_THINKING, { sessionId: 's1', agentId: 'a' });
        expect(machine.getSnapshot('a')?.state).toBe('thinking');
        time += 600;
        emit(EVENTS.DEBATE_AGENT_RESPONDED, { sessionId: 's1', agentId: 'a', content: 'done' });
        expect(machine.getSnapshot('a')?.state).toBe('observing_debate');
        time += 3000;
        emit(EVENTS.DEBATE_SESSION_COMPLETED, { sessionId: 's1' });
        expect(machine.getSnapshot('a')?.state).toBe('idle');
        adapter.stop();
    });

    it('keeps concurrent tasks, debate sessions and approvals independent', () => {
        const { bus, emit } = fakeBus();
        const machine = new PresenceStateMachine();
        let time = 4000;
        const adapter = new PresenceEventAdapter(bus, machine, () => time);
        adapter.start();

        emit(EVENTS.TASK_STARTED, { crewId: 'c', taskId: 'task-a', assigneeId: 'agent-a' });
        time++;
        emit(EVENTS.TASK_STARTED, { crewId: 'c', taskId: 'task-b', assigneeId: 'agent-a' });
        time++;
        emit(EVENTS.DEBATE_AGENT_THINKING, { sessionId: 'debate-a', agentId: 'agent-a' });
        time++;
        emit(EVENTS.DEBATE_AGENT_THINKING, { sessionId: 'debate-b', agentId: 'agent-a' });
        time++;
        emit(EVENTS.TOOL_APPROVAL_REQUESTED, { id: 'approval-a', agentId: 'agent-a' });
        time++;
        emit(EVENTS.TOOL_APPROVAL_REQUESTED, { id: 'approval-b', agentId: 'agent-a' });
        expect(machine.getSnapshot('agent-a')?.state).toBe('awaiting_approval');

        time++;
        emit(EVENTS.TOOL_APPROVAL_RESOLVED, { id: 'approval-b', agentId: 'agent-a' });
        expect(machine.getSnapshot('agent-a')?.state).toBe('awaiting_approval');

        time++;
        emit(EVENTS.TOOL_APPROVAL_RESOLVED, { id: 'approval-a', agentId: 'agent-a' });
        expect(machine.getSnapshot('agent-a')?.state).toBe('thinking');

        time++;
        emit(EVENTS.DEBATE_SESSION_COMPLETED, { sessionId: 'debate-b' });
        expect(machine.getSnapshot('agent-a')?.state).toBe('thinking');

        time++;
        emit(EVENTS.DEBATE_SESSION_COMPLETED, { sessionId: 'debate-a' });
        expect(machine.getSnapshot('agent-a')?.state).toBe('working_laptop');

        time++;
        emit(EVENTS.TASK_COMPLETED, { crewId: 'c', taskId: 'task-a' });
        expect(machine.getSnapshot('agent-a')?.state).toBe('working_laptop');

        time++;
        emit(EVENTS.TASK_COMPLETED, { crewId: 'c', taskId: 'task-b' });
        time += 3000;
        machine.expire(time);
        expect(machine.getSnapshot('agent-a')?.state).toBe('idle');
        adapter.stop();
    });

    it('releases the previous owner when a task is reassigned', () => {
        const { bus, emit } = fakeBus();
        const machine = new PresenceStateMachine();
        let time = 5000;
        const adapter = new PresenceEventAdapter(bus, machine, () => time);
        adapter.start();

        emit(EVENTS.TASK_STARTED, { crewId: 'c', taskId: 'shared-task', assigneeId: 'agent-a' });
        time++;
        emit(EVENTS.TASK_STARTED, { crewId: 'c', taskId: 'shared-task', assigneeId: 'agent-b' });

        expect(machine.getSnapshot('agent-a')?.state).toBe('idle');
        expect(machine.getSnapshot('agent-b')?.state).toBe('working_laptop');

        time++;
        emit(EVENTS.TASK_COMPLETED, { crewId: 'c', taskId: 'shared-task' });
        time += 3000;
        machine.expire(time);
        expect(machine.getSnapshot('agent-b')?.state).toBe('idle');
        expect(machine.getSnapshot('agent-a')?.state).toBe('idle');
        adapter.stop();
    });

    it('clears tracked task and debate activities on restart and termination', () => {
        const { bus, emit } = fakeBus();
        const machine = new PresenceStateMachine();
        let time = 3000;
        const adapter = new PresenceEventAdapter(bus, machine, () => time);
        adapter.start();

        emit(EVENTS.TASK_STARTED, { crewId: 'c', taskId: 'restart-task', assigneeId: 'restart-agent' });
        time++;
        emit(EVENTS.DEBATE_AGENT_THINKING, { sessionId: 'restart-session', agentId: 'restart-agent' });
        time++;
        emit(EVENTS.AGENT_RESTARTED, { id: 'restart-agent' });
        expect(machine.getSnapshot('restart-agent')?.state).toBe('waking');

        time++;
        emit(EVENTS.TASK_COMPLETED, { crewId: 'c', taskId: 'restart-task' });
        emit(EVENTS.DEBATE_SESSION_COMPLETED, { sessionId: 'restart-session' });
        expect(machine.getSnapshot('restart-agent')?.state).toBe('waking');

        emit(EVENTS.TASK_STARTED, { crewId: 'c', taskId: 'terminated-task', assigneeId: 'terminated-agent' });
        time++;
        emit(EVENTS.DEBATE_AGENT_THINKING, { sessionId: 'terminated-session', agentId: 'terminated-agent' });
        time++;
        emit(EVENTS.AGENT_LIFECYCLE_CHANGE, { id: 'terminated-agent', from: 'ready', to: 'terminated' });
        expect(machine.getSnapshot('terminated-agent')?.state).toBe('offline');

        time++;
        emit(EVENTS.TASK_COMPLETED, { crewId: 'c', taskId: 'terminated-task' });
        emit(EVENTS.DEBATE_SESSION_COMPLETED, { sessionId: 'terminated-session' });
        expect(machine.getSnapshot('terminated-agent')?.state).toBe('offline');
        adapter.stop();
    });

    it('does not let an in-flight reconciliation overwrite newer live task events', async () => {
        const { bus, emit } = fakeBus();
        const machine = new PresenceStateMachine();
        let loadCount = 0;
        let time = 9700;
        let resolveTasks!: (tasks: ReadonlyArray<{
            crewId: string;
            taskId: string;
            assigneeId: string;
            status: 'running' | 'awaiting_human';
        }>) => void;
        const adapter = new PresenceEventAdapter(
            bus,
            machine,
            () => time,
            () => {},
            () => {},
            async () => [{ id: 'agent-live', status: 'ready' }],
            async () => new Map(),
            async () => {
                loadCount++;
                if (loadCount === 1) return [];
                return new Promise((resolve) => { resolveTasks = resolve; });
            },
        );

        await adapter.init();
        emit(EVENTS.RUNTIME_READY, { timestamp: 9701 });
        emit(EVENTS.TASK_STARTED, {
            crewId: 'crew-live',
            taskId: 'task-live',
            assigneeId: 'agent-live',
        });
        time++;
        resolveTasks([]);
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(machine.getSnapshot('agent-live')?.state).toBe('working_laptop');
        time += 3000;
        emit(EVENTS.TASK_COMPLETED, { crewId: 'crew-live', taskId: 'task-live' });
        expect(machine.getSnapshot('agent-live')?.state).toBe('idle');
        adapter.destroy();
    });

    it('drops ephemeral debate leases on resume but restores durable Crew tasks', async () => {
        const { bus, emit } = fakeBus();
        const machine = new PresenceStateMachine();
        let triggerResume: (() => void) | undefined;
        const adapter = new PresenceEventAdapter(
            bus,
            machine,
            () => 9920,
            () => {},
            () => {},
            async () => [
                { id: 'agent-debate-only', status: 'ready' },
                { id: 'agent-durable-task', status: 'ready' },
            ],
            async () => new Map(),
            async () => [{
                crewId: 'crew-resume',
                taskId: 'task-resume',
                assigneeId: 'agent-durable-task',
                status: 'running' as const,
            }],
            (listener) => {
                triggerResume = listener;
                return () => {};
            },
        );

        await adapter.init();
        emit(EVENTS.DEBATE_AGENT_THINKING, {
            sessionId: 'debate-hidden',
            agentId: 'agent-debate-only',
        });
        expect(machine.getSnapshot('agent-debate-only')?.state).toBe('thinking');
        expect(machine.getSnapshot('agent-durable-task')?.state).toBe('working_laptop');

        triggerResume?.();
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(machine.getSnapshot('agent-debate-only')?.state).toBe('idle');
        expect(machine.getSnapshot('agent-durable-task')?.state).toBe('working_laptop');
        adapter.destroy();
    });

    it('reconciles when the app becomes visible and removes the listener on destroy', async () => {
        const { bus } = fakeBus();
        const machine = new PresenceStateMachine();
        let taskLoads = 0;
        let triggerResume: (() => void) | undefined;
        let unsubscribeCount = 0;
        const adapter = new PresenceEventAdapter(
            bus,
            machine,
            () => 9900,
            () => {},
            () => {},
            async () => [{ id: 'agent-resume', status: 'ready' }],
            async () => new Map(),
            async () => {
                taskLoads++;
                return [];
            },
            (listener) => {
                triggerResume = listener;
                return () => { unsubscribeCount++; };
            },
        );

        await adapter.init();
        expect(triggerResume).toBeTypeOf('function');
        triggerResume?.();
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(taskLoads).toBe(2);

        adapter.destroy();
        expect(unsubscribeCount).toBe(1);
    });

    it('does not let a destroyed reconciliation block a new lifecycle', async () => {
        const { bus, emit } = fakeBus();
        const machine = new PresenceStateMachine();
        let taskLoads = 0;
        let resolveOld!: (tasks: ReadonlyArray<{
            crewId: string;
            taskId: string;
            assigneeId: string;
            status: 'running' | 'awaiting_human';
        }>) => void;
        const adapter = new PresenceEventAdapter(
            bus,
            machine,
            () => 9850,
            () => {},
            () => {},
            async () => [{ id: 'agent-restarted', status: 'ready' }],
            async () => new Map(),
            async () => {
                taskLoads++;
                if (taskLoads === 2) {
                    return new Promise((resolve) => { resolveOld = resolve; });
                }
                return [];
            },
        );

        await adapter.init();
        emit(EVENTS.RUNTIME_READY, { timestamp: 9851 });
        expect(taskLoads).toBe(2);

        adapter.destroy();
        await adapter.init();
        emit(EVENTS.RUNTIME_READY, { timestamp: 9852 });
        expect(taskLoads).toBe(4);

        resolveOld([{
            crewId: 'crew-old',
            taskId: 'task-old',
            assigneeId: 'agent-restarted',
            status: 'running',
        }]);
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(machine.getSnapshot('agent-restarted')?.state).toBe('idle');
        adapter.destroy();
    });

    it('coalesces concurrent runtime-ready reconciliation triggers', async () => {
        const { bus, emit } = fakeBus();
        const machine = new PresenceStateMachine();
        let taskLoads = 0;
        let resolveTasks!: (tasks: ReadonlyArray<{
            crewId: string;
            taskId: string;
            assigneeId: string;
            status: 'running' | 'awaiting_human';
        }>) => void;
        const adapter = new PresenceEventAdapter(
            bus,
            machine,
            () => 9800,
            () => {},
            () => {},
            async () => [{ id: 'agent-singleflight', status: 'ready' }],
            async () => new Map(),
            async () => {
                taskLoads++;
                if (taskLoads === 1) return [];
                return new Promise((resolve) => { resolveTasks = resolve; });
            },
        );

        await adapter.init();
        emit(EVENTS.RUNTIME_READY, { timestamp: 9801 });
        emit(EVENTS.RUNTIME_READY, { timestamp: 9802 });
        expect(taskLoads).toBe(2);

        resolveTasks([]);
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(machine.getSnapshot('agent-singleflight')?.state).toBe('idle');
        adapter.destroy();
    });

    it('reconciles running and human-gated Crew tasks from durable state', async () => {
        const { bus, emit } = fakeBus();
        const machine = new PresenceStateMachine();
        let activeTasks: Array<{
            crewId: string;
            taskId: string;
            assigneeId: string;
            status: 'running' | 'awaiting_human';
        }> = [];
        const adapter = new PresenceEventAdapter(
            bus,
            machine,
            () => 9600,
            () => {},
            () => {},
            async () => [{ id: 'agent-running', status: 'ready' }, { id: 'agent-human', status: 'ready' }],
            async () => new Map([
                ['role-running', 'agent-running'],
                ['role-human', 'agent-human'],
            ]),
            async () => activeTasks,
        );

        await adapter.init();
        expect(machine.getSnapshots()).toHaveLength(2);

        // Simulate task state changing while the corresponding EventBus events are lost.
        activeTasks = [
            { crewId: 'crew-1', taskId: 'task-running', assigneeId: 'role-running', status: 'running' },
            { crewId: 'crew-1', taskId: 'task-human', assigneeId: 'role-human', status: 'awaiting_human' },
        ];
        emit(EVENTS.RUNTIME_READY, { timestamp: 9601 });
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(machine.getSnapshot('agent-running')?.state).toBe('working_laptop');
        expect(machine.getSnapshot('agent-human')?.state).toBe('awaiting_approval');

        // The adapter rebuilt task ownership, so later completion still releases the right lease.
        emit(EVENTS.TASK_COMPLETED, { crewId: 'crew-1', taskId: 'task-running' });
        expect(machine.getSnapshot('agent-running')?.state).toBe('idle');
        adapter.destroy();
    });

    it('resolves Crew role IDs to canonical agent IDs before tracking tasks', async () => {
        const { bus, emit } = fakeBus();
        const machine = new PresenceStateMachine();
        let time = 9500;
        const adapter = new PresenceEventAdapter(
            bus,
            machine,
            () => time,
            () => {},
            () => {},
            async () => [{ id: 'canonical-agent', status: 'ready' }],
            async () => new Map([
                ['role-123', 'canonical-agent'],
                ['role-stale', 'deleted-agent'],
            ]),
        );

        await adapter.init();
        emit(EVENTS.TASK_STARTED, {
            crewId: 'crew-1',
            taskId: 'task-1',
            assigneeId: 'role-123',
        });

        expect(machine.getSnapshot('canonical-agent')?.state).toBe('working_laptop');
        expect(machine.getSnapshot('role-123')).toBeUndefined();

        emit(EVENTS.TASK_STARTED, {
            crewId: 'crew-1',
            taskId: 'unlinked-role-task',
            assigneeId: 'role-without-agent-link',
        });
        expect(machine.getSnapshot('role-without-agent-link')).toBeUndefined();

        emit(EVENTS.TASK_STARTED, {
            crewId: 'crew-1',
            taskId: 'stale-role-task',
            assigneeId: 'role-stale',
        });
        expect(machine.getSnapshot('deleted-agent')).toBeUndefined();

        time += 3000;
        emit(EVENTS.TASK_COMPLETED, { crewId: 'crew-1', taskId: 'task-1' });
        expect(machine.getSnapshot('canonical-agent')?.state).toBe('idle');
        adapter.destroy();
    });

    it('uses lifecycle init for one-time hydration and event subscription', async () => {
        const { bus, emit } = fakeBus();
        const machine = new PresenceStateMachine();
        let loads = 0;
        let published: readonly { agentId: string; state: string }[] = [];
        const adapter = new PresenceEventAdapter(
            bus,
            machine,
            () => 9000,
            () => {},
            (snapshots) => { published = snapshots; },
            async () => {
                loads++;
                return [{ id: 'assistant', status: 'ready' }];
            },
        );

        await Promise.all([adapter.init(), adapter.init()]);
        expect(loads).toBe(1);
        expect(machine.getSnapshot('assistant')?.state).toBe('idle');
        expect(published).toHaveLength(1);

        emit(EVENTS.TASK_STARTED, { crewId: 'c', taskId: 't', assigneeId: 'assistant' });
        expect(machine.getSnapshot('assistant')?.state).toBe('working_laptop');

        adapter.destroy();
        emit(EVENTS.TASK_COMPLETED, { crewId: 'c', taskId: 't' });
        expect(machine.getSnapshot('assistant')?.state).toBe('working_laptop');
    });

    it('does not subscribe after destroy while initial hydration is pending', async () => {
        const { bus, emit } = fakeBus();
        const machine = new PresenceStateMachine();
        let resolveAgents!: (agents: ReadonlyArray<{ id: string; status: string }>) => void;
        const pendingAgents = new Promise<ReadonlyArray<{ id: string; status: string }>>((resolve) => {
            resolveAgents = resolve;
        });
        const adapter = new PresenceEventAdapter(
            bus,
            machine,
            () => 8000,
            () => {},
            () => {},
            () => pendingAgents,
        );

        const initialization = adapter.init();
        adapter.destroy();
        resolveAgents([{ id: 'late-agent', status: 'ready' }]);
        await initialization;

        expect(machine.getSnapshots()).toHaveLength(0);
        emit(EVENTS.TASK_STARTED, { crewId: 'c', taskId: 't', assigneeId: 'late-agent' });
        expect(machine.getSnapshots()).toHaveLength(0);
    });

    it('ignores stale hydration from a previous lifecycle after restart', async () => {
        const { bus, emit } = fakeBus();
        const machine = new PresenceStateMachine();
        const resolvers: Array<(agents: ReadonlyArray<{ id: string; status: string }>) => void> = [];
        const adapter = new PresenceEventAdapter(
            bus,
            machine,
            () => 8100,
            () => {},
            () => {},
            () => new Promise((resolve) => resolvers.push(resolve)),
        );

        const firstInit = adapter.init();
        adapter.destroy();
        const secondInit = adapter.init();
        expect(resolvers).toHaveLength(2);

        resolvers[1]!([{ id: 'current-agent', status: 'ready' }]);
        await secondInit;
        resolvers[0]!([{ id: 'stale-agent', status: 'ready' }]);
        await firstInit;

        expect(machine.getSnapshot('current-agent')?.state).toBe('idle');
        expect(machine.getSnapshot('stale-agent')).toBeUndefined();
        emit(EVENTS.TASK_STARTED, { crewId: 'c', taskId: 't', assigneeId: 'current-agent' });
        expect(machine.getSnapshot('current-agent')?.state).toBe('working_laptop');
        adapter.destroy();
    });

    it('re-hydrates after runtime readiness when topology mounts after service init', async () => {
        const { bus, emit } = fakeBus();
        const machine = new PresenceStateMachine();
        let ready = false;
        const adapter = new PresenceEventAdapter(
            bus,
            machine,
            () => 7000,
            () => {},
            () => {},
            async () => ready ? [{ id: 'mounted-agent', status: 'ready' }] : [],
        );

        await adapter.init();
        expect(machine.getSnapshots()).toHaveLength(0);
        ready = true;
        emit(EVENTS.RUNTIME_READY, { timestamp: 7001 });
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(machine.getSnapshot('mounted-agent')?.state).toBe('idle');
        adapter.destroy();
    });

    it('hydrates from authoritative runtime agents and removes stale snapshots', () => {
        const { bus } = fakeBus();
        const machine = new PresenceStateMachine();
        let published: readonly { agentId: string; state: string }[] = [];
        const adapter = new PresenceEventAdapter(
            bus,
            machine,
            () => 5000,
            () => {},
            (snapshots) => { published = snapshots; },
        );
        machine.apply({
            kind: 'replace',
            agentId: 'stale-agent',
            activityId: 'runtime',
            state: 'offline',
            priority: 9,
            occurredAt: 100,
            sourceEvent: 'test',
            minHoldMs: 0,
        });

        adapter.hydrateAgents([
            { id: 'busy-agent', status: 'busy' },
            { id: 'paused-agent', status: 'paused' },
            { id: 'broken-agent', status: 'degraded' },
            { id: 'new-agent', status: 'initializing' },
        ]);

        expect(machine.getSnapshot('stale-agent')).toBeUndefined();
        expect(machine.getSnapshot('busy-agent')?.state).toBe('working_laptop');
        expect(machine.getSnapshot('paused-agent')?.state).toBe('idle');
        expect(machine.getSnapshot('broken-agent')?.state).toBe('diagnosing');
        expect(machine.getSnapshot('new-agent')?.state).toBe('waking');
        expect(published.map((item) => item.agentId)).toEqual([
            'broken-agent', 'busy-agent', 'new-agent', 'paused-agent',
        ]);
    });


    it('rejects unknown assignees after an authoritative empty agent hydration', async () => {
        const { bus, emit } = fakeBus();
        const machine = new PresenceStateMachine();
        const adapter = new PresenceEventAdapter(
            bus,
            machine,
            () => 6000,
            () => {},
            () => {},
            async () => [],
            async () => new Map(),
            async () => [
                { crewId: 'crew-empty', taskId: 'durable-unknown', assigneeId: 'role-or-agent-unknown', status: 'running' },
            ],
        );

        await adapter.init();
        expect(machine.getSnapshots()).toHaveLength(0);

        emit(EVENTS.TASK_STARTED, {
            crewId: 'crew-empty',
            taskId: 'live-unknown',
            assigneeId: 'role-or-agent-unknown',
        });
        expect(machine.getSnapshots()).toHaveLength(0);
        adapter.destroy();
    });

    it('reconciles active task ownership when a role is reassigned to another agent', async () => {
        const { bus, emit } = fakeBus();
        const machine = new PresenceStateMachine();
        let roleAgentIds = new Map([['role-worker', 'agent-before']]);
        const activeTasks = [
            { crewId: 'crew-reassign', taskId: 'task-reassign', assigneeId: 'role-worker', status: 'running' as const },
        ];
        const adapter = new PresenceEventAdapter(
            bus,
            machine,
            () => 7000,
            () => {},
            () => {},
            async () => [
                { id: 'agent-before', status: 'ready' },
                { id: 'agent-after', status: 'ready' },
            ],
            async () => roleAgentIds,
            async () => activeTasks,
        );

        await adapter.init();
        expect(machine.getSnapshot('agent-before')?.state).toBe('working_laptop');
        expect(machine.getSnapshot('agent-after')?.state).toBe('idle');

        roleAgentIds = new Map([['role-worker', 'agent-after']]);
        emit(EVENTS.ROLE_ASSIGNED, { roleId: 'role-worker', agentId: 'agent-after' });
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(machine.getSnapshot('agent-before')?.state).toBe('idle');
        expect(machine.getSnapshot('agent-after')?.state).toBe('working_laptop');
        expect(machine.getSnapshot('role-worker')).toBeUndefined();
        adapter.destroy();
    });

    it('re-runs reconciliation when a role changes during an in-flight read', async () => {
        const { bus, emit } = fakeBus();
        const machine = new PresenceStateMachine();
        let currentMapping = new Map([['role-race', 'agent-old']]);
        let roleLoads = 0;
        let resolveStaleMapping!: (mapping: ReadonlyMap<string, string>) => void;
        const activeTasks = [{
            crewId: 'crew-race',
            taskId: 'task-race',
            assigneeId: 'role-race',
            status: 'running' as const,
        }];
        const adapter = new PresenceEventAdapter(
            bus,
            machine,
            () => 7100,
            () => {},
            () => {},
            async () => [
                { id: 'agent-old', status: 'ready' },
                { id: 'agent-new', status: 'ready' },
            ],
            async () => {
                roleLoads++;
                if (roleLoads === 1) return currentMapping;
                if (roleLoads === 2) {
                    return new Promise((resolve) => { resolveStaleMapping = resolve; });
                }
                return currentMapping;
            },
            async () => activeTasks,
        );

        await adapter.init();
        expect(machine.getSnapshot('agent-old')?.state).toBe('working_laptop');

        emit(EVENTS.ROLE_ASSIGNED, { roleId: 'role-race', agentId: 'agent-intermediate' });
        await Promise.resolve();
        expect(roleLoads).toBe(2);

        currentMapping = new Map([['role-race', 'agent-new']]);
        emit(EVENTS.ROLE_ASSIGNED, { roleId: 'role-race', agentId: 'agent-new' });
        resolveStaleMapping(new Map([['role-race', 'agent-intermediate']]));

        await new Promise((resolve) => setTimeout(resolve, 0));
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(roleLoads).toBe(3);
        expect(machine.getSnapshot('agent-old')?.state).toBe('idle');
        expect(machine.getSnapshot('agent-intermediate')).toBeUndefined();
        expect(machine.getSnapshot('agent-new')?.state).toBe('working_laptop');
        adapter.destroy();
    });


    it('releases only reset task leases and all leases when a crew is deleted', () => {
        const { bus, emit } = fakeBus();
        const machine = new PresenceStateMachine();
        let time = 8200;
        const adapter = new PresenceEventAdapter(bus, machine, () => time);
        adapter.start();

        emit(EVENTS.TASK_STARTED, { crewId: 'crew-reset', taskId: 'task-a', assigneeId: 'agent-a' });
        time++;
        emit(EVENTS.TASK_STARTED, { crewId: 'crew-reset', taskId: 'task-b', assigneeId: 'agent-a' });
        time++;
        emit(EVENTS.TASKS_RESET, { crewId: 'crew-reset', taskIds: ['task-a'] });
        expect(machine.getSnapshot('agent-a')?.state).toBe('working_laptop');

        time++;
        emit(EVENTS.TASKS_RESET, { crewId: 'crew-reset', taskIds: ['task-b'] });
        expect(machine.getSnapshot('agent-a')?.state).toBe('idle');

        time++;
        emit(EVENTS.TASK_STARTED, { crewId: 'crew-delete', taskId: 'task-c', assigneeId: 'agent-a' });
        expect(machine.getSnapshot('agent-a')?.state).toBe('working_laptop');
        time++;
        emit(EVENTS.CREW_DELETED, { crewId: 'crew-delete' });
        expect(machine.getSnapshot('agent-a')?.state).toBe('idle');
        adapter.stop();
    });

});
