/** Phase 113 — Agent Presence runtime state, hydration and read-only EventBus bridge. */
import type { Phase } from './helpers';
import type { IEventBus } from '../types/interfaces';
import { AgentService } from '../services/agent-service';
import { CrewService } from '../services/crew/crew-service';
import { PresenceStateMachine } from '../services/presence/presence-state-machine';
import { PresenceEventAdapter } from '../services/presence/presence-event-adapter';
import { PresenceStore } from '../services/presence/presence-store';
import { PresenceTransitionStore } from '../services/presence/presence-transition-store';

export const registerPhase113: Phase = ({ register }, ctx) => {
    register('presenceStateMachine', () => new PresenceStateMachine());
    register('presenceStore', () => new PresenceStore());
    register('presenceTransitionStore', () => new PresenceTransitionStore({ capacity: 1_000 }));
    register('presenceEventAdapter', (container) => {
        const machine = container.get<PresenceStateMachine>('presenceStateMachine');
        const store = container.get<PresenceStore>('presenceStore');
        const transitionStore = container.get<PresenceTransitionStore>('presenceTransitionStore');
        const agentService = container.get<AgentService>('agentService');
        const crewService = container.get<CrewService>('crewService');
        const adapter = new PresenceEventAdapter(
            container.get<IEventBus>('eventBus'),
            machine,
            Date.now,
            (transition) => {
                transitionStore.append(transition);
                store.set(machine.getSnapshot(transition.agentId), transition.agentId);
            },
            (snapshots) => store.replaceAll(snapshots),
            async () => {
                // AgentService.init() is shared with all other consumers.
                await agentService.init();
                return agentService.getAgents();
            },
            async () => {
                await crewService.init();
                const crews = await crewService.listCrews();
                const roleAgentIds = new Map<string, string>();
                for (const crew of crews) {
                    for (const role of crew.roles) {
                        if (role.agentId) roleAgentIds.set(role.id, role.agentId);
                    }
                }
                return roleAgentIds;
            },
            async () => {
                await crewService.init();
                const crews = await crewService.listCrews();
                const activeTasks: Array<{
                    crewId: string;
                    taskId: string;
                    assigneeId: string;
                    status: 'running' | 'awaiting_human';
                }> = [];
                for (const crew of crews) {
                    const tasks = await crewService.listTasks(crew.id);
                    for (const task of tasks) {
                        if (task.status === 'running' || task.status === 'awaiting_human') {
                            activeTasks.push({
                                crewId: task.crewId,
                                taskId: task.id,
                                assigneeId: task.assigneeId,
                                status: task.status,
                            });
                        }
                    }
                }
                return activeTasks;
            },
            (onResume) => {
                // Reconcile once when a backgrounded app becomes visible again.
                // No timer/polling: the adapter coalesces this with RUNTIME_READY.
                if (typeof document === 'undefined') return () => {};
                const onVisibilityChange = () => {
                    if (document.visibilityState === 'visible') onResume();
                };
                document.addEventListener('visibilitychange', onVisibilityChange);
                return () => document.removeEventListener('visibilitychange', onVisibilityChange);
            },
        );
        return adapter;
    });

    // Resolve once during service registration so the lifecycle manager owns
    // startup/shutdown even when no Presence UI is mounted.
    ctx.container.get('presenceEventAdapter');
};
