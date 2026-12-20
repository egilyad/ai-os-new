/** Phase 113 — Agent Presence runtime state and read-only EventBus bridge. */
import type { Phase } from './helpers';
import type { IEventBus } from '../types/interfaces';
import { PresenceStateMachine } from '../services/presence/presence-state-machine';
import { PresenceEventAdapter } from '../services/presence/presence-event-adapter';

export const registerPhase113: Phase = ({ register }) => {
    register('presenceStateMachine', () => new PresenceStateMachine());
    register(
        'presenceEventAdapter',
        (container) =>
            new PresenceEventAdapter(
                container.get<IEventBus>('eventBus'),
                container.get<PresenceStateMachine>('presenceStateMachine'),
            ),
    );
};
