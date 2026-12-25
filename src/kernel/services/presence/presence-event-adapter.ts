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
    private debateAgents = new Map<string, Set<string>>();
    private initPromise: Promise<void> | null = null;
    private destroyed = false;
    private lifecycleGeneration = 0;
    private roleAgentIds = new Map<string, string>();
    private knownAgentIds = new Set<string>();
    private hasHydratedAgents = false;
    private eventRevision = 0;
    private reconciliationPromise: Promise<void> | null = null;
    private reconcileAgain = false;
    private resumeUnsubscribe: (() => void) | null = null;

    constructor(
        private readonly bus: IEventBus,
        private readonly machine: PresenceStateMachine,
        private readonly now: () => number = Date.now,
        private readonly onTransition: (transition: PresenceTransition) => void = () => {},
        private readonly onSnapshotsChanged: (snapshots: ReturnType<PresenceStateMachine['getSnapshots']>) => void = () => {},
        private readonly loadAgents?: () => Promise<ReadonlyArray<{ id: string; status: string }>>,
        private readonly loadRoleAgentIds?: () => Promise<ReadonlyMap<string, string>>,
        private readonly loadActiveTasks?: () => Promise<ReadonlyArray<{
            crewId: string;
            taskId: string;
            assigneeId: string;
            status: 'running' | 'awaiting_human';
        }>>,
        private readonly subscribeToResume?: (listener: () => void) => () => void,
    ) {}

    /** Lifecycle hook: hydrate authoritative agent state, then subscribe to live events. */
    init(): Promise<void> {
        if (this.initPromise) return this.initPromise;
        this.destroyed = false;
        const generation = ++this.lifecycleGeneration;
        this.initPromise = (async () => {
            if (this.loadAgents) {
                const agents = await this.loadAgents();
                if (this.destroyed || generation !== this.lifecycleGeneration) return;
                this.hydrateAgents(agents);
            }
            if (this.loadRoleAgentIds) {
                const roleAgentIds = await this.loadRoleAgentIds();
                if (this.destroyed || generation !== this.lifecycleGeneration) return;
                this.roleAgentIds = new Map(roleAgentIds);
            }
            if (this.destroyed || generation !== this.lifecycleGeneration) return;
            const activeTasks = this.loadActiveTasks ? await this.loadActiveTasks() : [];
            if (this.destroyed || generation !== this.lifecycleGeneration) return;
            this.hydrateActiveTasks(activeTasks);
            this.start();
        })();
        return this.initPromise;
    }

    destroy(): void {
        this.destroyed = true;
        this.lifecycleGeneration++;
        this.stop();
        this.initPromise = null;
        this.reconciliationPromise = null;
        this.reconcileAgain = false;
    }

    /**
     * Reconcile durable runtime snapshots without polling. Concurrent triggers
     * share one read; a snapshot is discarded if live events arrive mid-read.
     */
    async reconcile(): Promise<void> {
        if (!this.loadAgents || this.destroyed) return;
        if (this.reconciliationPromise) return this.reconciliationPromise;

        const generation = this.lifecycleGeneration;
        const revision = this.eventRevision;
        const pending = Promise.all([
            this.loadAgents(),
            this.loadRoleAgentIds?.() ?? Promise.resolve(this.roleAgentIds),
            this.loadActiveTasks?.() ?? Promise.resolve([]),
        ]).then(([agents, roleAgentIds, activeTasks]) => {
            if (
                !this.destroyed &&
                generation === this.lifecycleGeneration &&
                revision === this.eventRevision
            ) {
                this.roleAgentIds = new Map(roleAgentIds);
                this.hydrateAgents(agents);
                this.hydrateActiveTasks(activeTasks);
            }
        });

        this.reconciliationPromise = pending;
        try {
            await pending;
        } finally {
            if (this.reconciliationPromise === pending) {
                this.reconciliationPromise = null;
                if (this.reconcileAgain && !this.destroyed) {
                    this.reconcileAgain = false;
                    void this.reconcile();
                }
            }
        }
    }

    /** A role mutation during a read requires one fresh authoritative pass. */
    private reconcileAfterRoleMutation(): void {
        if (this.reconciliationPromise) {
            this.reconcileAgain = true;
            return;
        }
        void this.reconcile();
    }

    /**
     * Rebuild from AgentService's authoritative live topology after its async
     * initialization. This intentionally drops stale IDs and transient event
     * activities; the EventBus subscription is started immediately afterward.
     */
    hydrateAgents(agents: ReadonlyArray<{ id: string; status: string }>): void {
        this.machine.clearAll();
        this.knownAgentIds = new Set(agents.map((agent) => agent.id).filter(Boolean));
        this.hasHydratedAgents = true;
        const now = this.now();
        for (const agent of agents) {
            if (!agent.id) continue;
            const status = agent.status.toLowerCase();
            const state =
                status === 'terminated' ? 'offline' :
                status === 'initializing' ? 'waking' :
                status === 'busy' ? 'working_laptop' :
                status === 'degraded' || status === 'errored' || status === 'error' ? 'diagnosing' :
                'idle';
            const priority = PRESENCE_STATE_PRIORITY[state];
            this.machine.apply({
                kind: 'replace',
                agentId: agent.id,
                activityId: 'runtime:hydrated',
                state,
                priority,
                occurredAt: now,
                sourceEvent: 'presence:runtime-hydration',
                reason: status === 'paused' ? 'Agent is paused in AgentService' : `AgentService status: ${status}`,
                minHoldMs: 0,
            });
        }
        this.onSnapshotsChanged(this.machine.getSnapshots());
    }

    /**
     * Restore durable Crew task leases after a lossy EventBus interval.
     * Hydration is a snapshot, not a runtime transition, so it is not journaled.
     */
    private hydrateActiveTasks(tasks: ReadonlyArray<{
        crewId: string;
        taskId: string;
        assigneeId: string;
        status: 'running' | 'awaiting_human';
    }>): void {
        this.taskOwners.clear();
        const occurredAt = this.now();
        for (const task of tasks) {
            const mappedAgentId = this.roleAgentIds.get(task.assigneeId);
            const agentId = mappedAgentId ?? task.assigneeId;
            if (!agentId) continue;
            if (this.hasHydratedAgents && !this.knownAgentIds.has(agentId)) continue;
            const key = JSON.stringify([task.crewId, task.taskId]);
            this.taskOwners.set(key, agentId);
            const base = {
                agentId,
                occurredAt,
                sourceEvent: 'presence:crew-task-hydration',
            };
            this.machine.apply({
                ...base,
                kind: 'start',
                activityId: 'task:' + key,
                state: 'working_laptop',
                priority: PRESENCE_STATE_PRIORITY.working_laptop,
                minHoldMs: 0,
            });
            if (task.status === 'awaiting_human') {
                this.machine.apply({
                    ...base,
                    kind: 'start',
                    activityId: 'hitl:' + key,
                    state: 'awaiting_approval',
                    priority: PRESENCE_STATE_PRIORITY.awaiting_approval,
                    minHoldMs: 0,
                });
            }
        }
        this.onSnapshotsChanged(this.machine.getSnapshots());
    }

    start(): void {
        if (this.unsubscribers.length) return;
        if (this.subscribeToResume && !this.resumeUnsubscribe) {
            this.resumeUnsubscribe = this.subscribeToResume(() => {
                void this.reconcile();
            });
        }
        const taskKey = (crewId: string, taskId: string) => JSON.stringify([crewId, taskId]);
        const send = (signal: PresenceSignal) => {
            this.eventRevision++;
            const transition = this.machine.apply(signal);
            if (transition) this.onTransition(transition);
            this.onSnapshotsChanged(this.machine.getSnapshots());
        };
        const endTask = (crewId: string, taskId: string, sourceEvent: string) => {
            const key = taskKey(crewId, taskId);
            const agentId = this.taskOwners.get(key);
            if (!agentId) return;
            this.taskOwners.delete(key);
            const base = { agentId, occurredAt: this.now(), sourceEvent };
            send({ ...base, kind: 'end', activityId: 'task:' + key, force: true });
            send({ ...base, kind: 'end', activityId: 'hitl:' + key, force: true });
        };
        const clearCrewTasks = (crewId: string, sourceEvent: string, taskIds?: string[]) => {
            const selected = taskIds ? new Set(taskIds) : null;
            for (const key of [...this.taskOwners.keys()]) {
                let identity: unknown;
                try {
                    identity = JSON.parse(key);
                } catch {
                    continue;
                }
                if (
                    !Array.isArray(identity) ||
                    identity[0] !== crewId ||
                    (selected && !selected.has(String(identity[1])))
                ) continue;
                endTask(crewId, String(identity[1]), sourceEvent);
            }
        };
        const clearTrackedActivities = (agentId: string) => {
            for (const [key, ownerId] of this.taskOwners) {
                if (ownerId === agentId) this.taskOwners.delete(key);
            }
            for (const [sessionId, agents] of this.debateAgents) {
                agents.delete(agentId);
                if (agents.size === 0) this.debateAgents.delete(sessionId);
            }
        };
        this.unsubscribers = [
            // Bootstrap emits RUNTIME_READY only after topology mount and lifecycle
            // start. Refresh here because AgentService.getAgents() can be empty
            // during the earlier service-init tier.
            this.bus.on(EVENTS.RUNTIME_READY, () => {
                void this.reconcile();
            }),
            // Role-to-agent links can change independently of runtime readiness.
            // Rebuild the canonical mapping and active-task ownership on each
            // authoritative role mutation event.
            this.bus.on(EVENTS.ROLES_UPDATED, () => {
                this.reconcileAfterRoleMutation();
            }),
            this.bus.on(EVENTS.ROLE_ASSIGNED, () => {
                this.reconcileAfterRoleMutation();
            }),
            this.bus.on(EVENTS.ROLE_UNASSIGNED, () => {
                this.reconcileAfterRoleMutation();
            }),
            this.bus.on(EVENTS.TASK_STARTED, ({ crewId, taskId, assigneeId }) => {
                if (!assigneeId) return;
                // CrewService emits AgentRole.id as assigneeId. Resolve it to
                // the linked canonical agentId when the role has one; direct
                // agent IDs from other producers remain supported.
                const mappedAgentId = this.roleAgentIds.get(assigneeId);
                const resolvedAgentId = mappedAgentId ?? assigneeId;
                if (this.hasHydratedAgents && !this.knownAgentIds.has(resolvedAgentId)) return;
                const key = taskKey(crewId, taskId);
                const previousOwner = this.taskOwners.get(key);
                if (previousOwner && previousOwner !== resolvedAgentId) {
                    const previousBase = {
                        agentId: previousOwner,
                        occurredAt: this.now(),
                        sourceEvent: EVENTS.TASK_STARTED,
                    };
                    send({ ...previousBase, kind: 'end', activityId: 'task:' + key, force: true });
                    send({ ...previousBase, kind: 'end', activityId: 'hitl:' + key, force: true });
                }
                this.taskOwners.set(key, resolvedAgentId);
                const base = { agentId: resolvedAgentId, occurredAt: this.now(), sourceEvent: EVENTS.TASK_STARTED };
                send({ ...base, kind: 'end', activityId: 'hitl:' + key, force: true });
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
            this.bus.on(EVENTS.TASKS_RESET, ({ crewId, taskIds }) =>
                clearCrewTasks(crewId, EVENTS.TASKS_RESET, taskIds)),
            this.bus.on(EVENTS.CREW_DELETED, ({ crewId }) =>
                clearCrewTasks(crewId, EVENTS.CREW_DELETED)),
            this.bus.on(EVENTS.TOOL_APPROVAL_REQUESTED, ({ id, agentId }) => {
                if (!agentId) return;
                send({ agentId, occurredAt: this.now(), sourceEvent: EVENTS.TOOL_APPROVAL_REQUESTED,
                    kind: 'start', activityId: 'approval:' + id, state: 'awaiting_approval',
                    priority: PRESENCE_STATE_PRIORITY.awaiting_approval });
            }),
            this.bus.on(EVENTS.TOOL_APPROVAL_RESOLVED, ({ id, agentId }) => {
                if (!agentId) return;
                send({ agentId, occurredAt: this.now(), sourceEvent: EVENTS.TOOL_APPROVAL_RESOLVED,
                    kind: 'end', activityId: 'approval:' + id, force: true });
            }),
            this.bus.on(EVENTS.AGENT_LIFECYCLE_CHANGE, ({ id, to }) => {
                const base = { agentId: id, occurredAt: this.now(), sourceEvent: EVENTS.AGENT_LIFECYCLE_CHANGE };
                if (to === 'terminated') {
                    clearTrackedActivities(id);
                    send({ ...base, kind: 'replace', activityId: 'runtime:offline', state: 'offline',
                        priority: PRESENCE_STATE_PRIORITY.offline, minHoldMs: 0 });
                } else if (to === 'initializing') {
                    clearTrackedActivities(id);
                    send({ ...base, kind: 'replace', activityId: 'runtime:lifecycle', state: 'waking',
                        priority: PRESENCE_STATE_PRIORITY.waking, minHoldMs: 0 });
                } else if (to === 'degraded') {
                    send({ ...base, kind: 'start', activityId: 'runtime:lifecycle', state: 'diagnosing',
                        priority: PRESENCE_STATE_PRIORITY.diagnosing });
                } else {
                    send({ ...base, kind: 'end', activityId: 'runtime:lifecycle' });
                }
            }),
            this.bus.on(EVENTS.AGENT_RESTARTED, ({ id }) => {
                clearTrackedActivities(id);
                send({ agentId: id, occurredAt: this.now(), sourceEvent: EVENTS.AGENT_RESTARTED,
                    kind: 'replace', activityId: 'runtime:lifecycle', state: 'waking',
                    priority: PRESENCE_STATE_PRIORITY.waking, minHoldMs: 0 });
            }),
            this.bus.on(EVENTS.DEBATE_AGENT_THINKING, ({ sessionId, agentId }) => {
                const agents = this.debateAgents.get(sessionId) ?? new Set<string>();
                agents.add(agentId);
                this.debateAgents.set(sessionId, agents);
                send({ agentId, occurredAt: this.now(), sourceEvent: EVENTS.DEBATE_AGENT_THINKING,
                    kind: 'start', activityId: 'debate:' + sessionId, state: 'thinking',
                    priority: PRESENCE_STATE_PRIORITY.thinking });
            }),
            this.bus.on(EVENTS.DEBATE_AGENT_RESPONDED, ({ sessionId, agentId }) => {
                const agents = this.debateAgents.get(sessionId) ?? new Set<string>();
                agents.add(agentId);
                this.debateAgents.set(sessionId, agents);
                send({ agentId, occurredAt: this.now(), sourceEvent: EVENTS.DEBATE_AGENT_RESPONDED,
                    kind: 'start', activityId: 'debate:' + sessionId, state: 'observing_debate',
                    priority: PRESENCE_STATE_PRIORITY.observing_debate });
            }),
            this.bus.on(EVENTS.DEBATE_SESSION_COMPLETED, ({ sessionId }) => {
                const agents = this.debateAgents.get(sessionId);
                if (!agents) return;
                for (const agentId of agents) {
                    send({ agentId, occurredAt: this.now(), sourceEvent: EVENTS.DEBATE_SESSION_COMPLETED,
                        kind: 'end', activityId: 'debate:' + sessionId, force: true });
                }
                this.debateAgents.delete(sessionId);
            }),
        ];
    }

    /** Unsubscribe only; the owner controls machine lifetime and hydration. */
    stop(): void {
        for (const unsubscribe of this.unsubscribers) unsubscribe();
        this.unsubscribers = [];
        this.resumeUnsubscribe?.();
        this.resumeUnsubscribe = null;
        this.taskOwners.clear();
        this.debateAgents.clear();
    }
}
