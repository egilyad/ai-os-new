/** Phase 113 — Agent Presence runtime state, hydration and read-only EventBus bridge. */
import type { Phase } from './helpers';
import type { IEventBus } from '../types/interfaces';
import { AgentService } from '../services/agent-service';
import { PresenceStateMachine } from '../services/presence/presence-state-machine';
import { PresenceEventAdapter } from '../services/presence/presence-event-adapter';
import { PresenceStore } from '../services/presence/presence-store';

export const registerPhase113: Phase = ({ register }, ctx) => {
    register('presenceStateMachine', () => new PresenceStateMachine());
    register('presenceStore', () => new PresenceStore());
    register('presenceEventAdapter', (container) => {
        const machine = container.get<PresenceStateMachine>('presenceStateMachine');
        const store = container.get<PresenceStore>('presenceStore');
        const agentService = container.get<AgentService>('agentService');
        return new PresenceEventAdapter(
            container.get<IEventBus>('eventBus'),
            machine,
            Date.now,
            (transition) => store.set(machine.getSnapshot(transition.agentId), transition.agentId),
            (snapshots) => store.replaceAll(snapshots),
            async () => {
                // AgentService.init() is shared with all other consumers. The
                // lifecycle manager calls this only after resolving dependencies.
                await agentService.init();
                return agentService.getAgents();
            },
        );
    });

    // Resolve once during service registration so the lifecycle manager owns
    // startup/shutdown even when no Presence UI is mounted.
    ctx.container.get('presenceEventAdapter');
};
