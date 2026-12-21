import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const { snapshots } = vi.hoisted(() => ({
    snapshots: [] as Array<{
        agentId: string;
        state: 'idle' | 'working_laptop' | 'awaiting_approval' | 'offline';
        priority: number;
        enteredAt: number;
        lastEventAt: number;
        sourceEvent: string;
        minHoldUntil: number;
        reason?: string;
    }>,
}));

vi.mock('../../kernel/services/agent-identity', () => ({
    UNKNOWN_AGENT_LABEL: 'Unknown Agent',
    resolveAgentIdentity: (id: string) => ({
        id,
        displayName: id === 'agent-alpha' ? 'Alpha' : id === 'agent-gamma' ? 'Gamma' : 'Beta',
        baseRole: id === 'agent-alpha' ? 'Researcher' : '',
        specializations: [],
        lensIds: [],
        lensNames: [],
        avatar: { emoji: '🧭', color: '#64748b' },
    }),
}));

vi.mock('../../kernel/instances/services-core', () => ({
    presenceStore: {
        subscribe: () => () => {},
        getSnapshot: () => snapshots,
    },
}));

import PresencePanel from './PresencePanel';

describe('PresencePanel', () => {
    afterEach(() => {
        cleanup();
        snapshots.length = 0;
    });

    it('shows an empty state before runtime snapshots are available', () => {
        render(<PresencePanel />);
        expect(screen.getByText('No presence snapshots yet')).toBeDefined();
    });

    it('renders independent agent cards and active count from the shared store', () => {
        snapshots.push(
            {
                agentId: 'agent-alpha',
                state: 'working_laptop',
                priority: 6,
                enteredAt: 1000,
                lastEventAt: 2000,
                sourceEvent: 'task:started',
                minHoldUntil: 3000,
                reason: 'Executing task',
            },
            {
                agentId: 'agent-beta',
                state: 'idle',
                priority: 1,
                enteredAt: 1000,
                lastEventAt: 1500,
                sourceEvent: 'runtime:hydration',
                minHoldUntil: 1000,
            },
        );

        render(<PresencePanel />);
        expect(screen.getByText('2 agents')).toBeDefined();
        expect(screen.getByText('1 active')).toBeDefined();
        expect(screen.getByText('Alpha')).toBeDefined();
        expect(screen.getByRole('img', { name: 'Alpha' })).toBeDefined();
        expect(screen.getByText('Researcher')).toBeDefined();
        expect(screen.getByText('Working')).toBeDefined();
        expect(screen.getByText('Executing task')).toBeDefined();
        expect(screen.getByText('Beta')).toBeDefined();
        expect(screen.getByText('Idle')).toBeDefined();
    });

    it('filters snapshots by active, idle and offline categories', () => {
        snapshots.push(
            {
                agentId: 'agent-alpha',
                state: 'working_laptop',
                priority: 6,
                enteredAt: 1000,
                lastEventAt: 2000,
                sourceEvent: 'task:started',
                minHoldUntil: 3000,
            },
            {
                agentId: 'agent-beta',
                state: 'idle',
                priority: 1,
                enteredAt: 1000,
                lastEventAt: 1500,
                sourceEvent: 'runtime:hydration',
                minHoldUntil: 1000,
            },
            {
                agentId: 'agent-gamma',
                state: 'offline',
                priority: 0,
                enteredAt: 1000,
                lastEventAt: 1500,
                sourceEvent: 'runtime:hydration',
                minHoldUntil: 1000,
            },
        );

        render(<PresencePanel />);
        expect(screen.getByText('Alpha')).toBeDefined();
        expect(screen.getByText('Beta')).toBeDefined();

        fireEvent.click(screen.getByRole('button', { name: 'Active (1)' }));
        expect(screen.getByText('Alpha')).toBeDefined();
        expect(screen.queryByText('Beta')).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Offline (1)' }));
        expect(screen.getByText('Gamma')).toBeDefined();
        expect(screen.queryByText('Alpha')).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Idle (1)' }));
        expect(screen.getByText('Beta')).toBeDefined();
        expect(screen.queryByText('Gamma')).toBeNull();
    });

    it('shows a helpful empty state when a selected filter has no matches', () => {
        snapshots.push({
            agentId: 'agent-alpha',
            state: 'working_laptop',
            priority: 6,
            enteredAt: 1000,
            lastEventAt: 2000,
            sourceEvent: 'task:started',
            minHoldUntil: 3000,
        });

        render(<PresencePanel />);
        fireEvent.click(screen.getByRole('button', { name: 'Offline (0)' }));
        expect(screen.getByText('No agents in this filter')).toBeDefined();
    });

});
