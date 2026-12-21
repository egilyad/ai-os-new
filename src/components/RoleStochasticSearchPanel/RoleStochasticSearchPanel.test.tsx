import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const state = vi.hoisted(() => ({
    roles: [
        { id: 'role-analyst', name: 'Analyst' },
        { id: 'role-architect', name: 'Architect' },
    ],
    experiments: [] as Array<Record<string, any>>,
    createExperiment: vi.fn(),
    executeExperiment: vi.fn(),
    requestStop: vi.fn(),
    resumeExperiment: vi.fn(),
    retryFailedRun: vi.fn(),
    recoverAbandonedRun: vi.fn(),
}));

vi.mock('../../kernel/instances', () => ({
    keyService: {
        getKeys: () => [{ provider: 'gemini', status: 'active', key: 'test-key' }],
    },
    roleService: {
        whenReady: async () => undefined,
        getAllRoles: () => state.roles,
    },
    roleExperimentRunner: {
        createExperiment: state.createExperiment,
        executeExperiment: state.executeExperiment,
        requestStop: state.requestStop,
        resumeExperiment: state.resumeExperiment,
        retryFailedRun: state.retryFailedRun,
        recoverAbandonedRun: state.recoverAbandonedRun,
    },
    roleExperimentStore: {
        listExperiments: async () => state.experiments,
        listRuns: async () => [],
    },
}));

import RoleStochasticSearchPanel from './RoleStochasticSearchPanel';

describe('RoleStochasticSearchPanel', () => {
    beforeEach(() => {
        state.experiments = [];
        vi.clearAllMocks();
        state.createExperiment.mockImplementation(async (config: Record<string, unknown>) => {
            const record = {
                experimentId: 'rss-1',
                createdAt: '2026-12-21T10:00:00.000Z',
                status: 'created',
                config,
                budgetUsage: { runs: 0, totalTokens: 0 },
            };
            state.experiments = [record];
            return record;
        });
    });

    it('creates a persisted role experiment from frozen role selections and explicit model target', async () => {
        render(<RoleStochasticSearchPanel />);

        fireEvent.change(await screen.findByPlaceholderText('Existing agent ID'), {
            target: { value: 'agent-research' },
        });
        fireEvent.change(screen.getByPlaceholderText('Exact model ID'), {
            target: { value: 'gemini-test-model' },
        });
        fireEvent.change(screen.getByPlaceholderText('What should the role perspectives investigate?'), {
            target: { value: 'Compare graph and vector retrieval strategies.' },
        });
        fireEvent.click(screen.getByLabelText('Analyst'));
        fireEvent.click(screen.getByLabelText('Architect'));

        const create = screen.getByRole('button', { name: 'Create experiment' });
        await waitFor(() => expect(create).not.toBeDisabled());
        fireEvent.click(create);

        await waitFor(() => expect(state.createExperiment).toHaveBeenCalledTimes(1));
        expect(state.createExperiment.mock.calls[0][0]).toMatchObject({
            agentId: 'agent-research',
            providerId: 'gemini',
            modelId: 'gemini-test-model',
            query: 'Compare graph and vector retrieval strategies.',
            roleIds: ['role-analyst', 'role-architect'],
            totalRuns: 8,
            scheduleMode: 'round_robin',
            runner: { concurrency: 1 },
        });
        expect(await screen.findByText('created · 8 planned')).toBeDefined();
    });
});
