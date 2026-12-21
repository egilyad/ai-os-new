import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { SesConfig, SesExecutionSettings } from '../../kernel/contracts/ses';

const mocks = vi.hoisted(() => ({
    sessions: [] as Array<Record<string, unknown>>,
    createSession: vi.fn(),
    runSession: vi.fn(),
    resumeSession: vi.fn(),
    stopSession: vi.fn(),
    recoverStaleSession: vi.fn(),
    listDatasets: vi.fn(),
    readDatasetItems: vi.fn(),
}));

vi.mock('../../i18n/useTranslation', () => ({
    useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('../../kernel/instances', () => ({
    keyService: {
        getKeys: () => [{
            provider: 'openai',
            status: 'active',
            key: 'test-key',
            availableModels: ['model-a'],
            stats: { lastModel: 'model-a' },
        }],
    },
    adapterRegistry: {
        getAdapter: () => ({ getAvailableModels: async () => ['model-a'] }),
    },
    sesSessionService: {
        listSessions: async () => mocks.sessions,
        listDatasets: mocks.listDatasets,
        readDatasetItems: mocks.readDatasetItems,
        createSession: mocks.createSession,
        runSession: mocks.runSession,
        resumeSession: mocks.resumeSession,
        stopSession: mocks.stopSession,
        recoverStaleSession: mocks.recoverStaleSession,
    },
}));

import StochasticExclusionSearchPanel from './StochasticExclusionSearchPanel';

describe('StochasticExclusionSearchPanel', () => {
    beforeEach(() => {
        mocks.sessions = [];
        mocks.listDatasets.mockResolvedValue([{
            datasetId: 'role-experiment:experiment-1',
            sourceKind: 'role-experiment',
            title: 'Role research',
            createdAt: '2026-12-20T10:00:00.000Z',
            updatedAt: '2026-12-20T10:01:00.000Z',
            totalItems: 1,
            acceptedItems: 0,
        }]);
        mocks.readDatasetItems.mockResolvedValue([]);
        mocks.createSession.mockImplementation(async (id: string, config: SesConfig, execution: SesExecutionSettings) => {
            const created = {
                id, config, execution, status: 'created',
                accepted: [], attempts: [], totalAttempts: 0, rejectedDuplicates: 0,
                referenceItems: execution.referenceDatasetId ? [{
                    sourceKind: 'role-experiment', itemId: 'run-1', status: 'pending',
                    outputText: 'Role output used as external reference only.',
                    createdAt: '2026-12-20T10:01:00.000Z',
                }] : [],
                createdAt: '2026-12-21T10:00:00.000Z',
                updatedAt: '2026-12-21T10:00:00.000Z',
            };
            mocks.sessions = [created];
            return created;
        });
        mocks.runSession.mockImplementation(async (id: string) => {
            const completed = {
                ...mocks.sessions.find((session) => session.id === id),
                status: 'completed',
                accepted: [{
                    id: 'accepted-1', step: 1, summary: 'Candidate alpha',
                    fingerprint: 'candidate|alpha', score: 0.91,
                    content: 'A distinct accepted candidate.',
                    acceptedAt: '2026-12-21T10:01:00.000Z',
                }],
                attempts: [{
                    step: 1, attempt: 1, candidateSummary: 'Candidate alpha',
                    candidateContent: 'A distinct accepted candidate.',
                    fingerprint: 'candidate|alpha', score: 0.91,
                    accepted: true, attemptedAt: '2026-12-21T10:01:00.000Z',
                }],
                totalAttempts: 1,
                updatedAt: '2026-12-21T10:01:00.000Z',
                stopReason: 'target_reached',
            };
            mocks.sessions = [completed];
            return completed;
        });
    });

    it('offers explicit recovery for a persisted running session and passes its fencing epoch', async () => {
        const stale = {
            id: 'ses-stale',
            config: {
                targetCount: 1, maxAttemptsPerStep: 2, maxTotalAttempts: 4,
                maxHistoryItems: 3, minScoreThreshold: 0.5, similarityDuplicateThreshold: 0.8,
            },
            execution: {
                question: 'Recover a run left active after reload.',
                provider: 'openai', model: 'model-a', maxTokens: 512,
                requestsPerMinute: 30, tokensPerMinute: 20000,
            },
            status: 'running',
            runLease: { ownerId: 'old-tab', fencingEpoch: 7, acquiredAt: '2026-12-21T10:00:00.000Z' },
            accepted: [], attempts: [], totalAttempts: 0, rejectedDuplicates: 0,
            createdAt: '2026-12-21T10:00:00.000Z',
            updatedAt: '2026-12-21T10:00:00.000Z',
        };
        mocks.sessions = [stale];
        mocks.recoverStaleSession.mockImplementation(async (id: string, epoch: number) => {
            const recovered = {
                ...stale, status: 'completed',
                runLease: { ownerId: 'new-tab', fencingEpoch: epoch + 1, acquiredAt: '2026-12-21T10:02:00.000Z' },
            };
            mocks.sessions = [recovered];
            return recovered;
        });
        const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
        render(<StochasticExclusionSearchPanel />);

        fireEvent.click(await screen.findByRole('button', { name: /Recover a run left active/ }));
        fireEvent.click(await screen.findByRole('button', { name: 'Recover stale run' }));

        await waitFor(() => expect(mocks.recoverStaleSession).toHaveBeenCalledWith('ses-stale', 7));
        confirm.mockRestore();
    });

    it('creates a persisted SES session, runs it and renders accepted history', async () => {
        render(<StochasticExclusionSearchPanel />);
        const task = await screen.findByLabelText('ses.task');
        fireEvent.change(task, { target: { value: 'Find a distinct local-first retrieval method.' } });

        fireEvent.change(screen.getByLabelText('stochastic_search.provider'), { target: { value: 'openai' } });
        const modelSelect = await screen.findByLabelText('stochastic_search.model');
        fireEvent.change(modelSelect, { target: { value: 'model-a' } });
        const referenceSelect = await screen.findByLabelText('ses.reference_dataset');
        fireEvent.change(referenceSelect, { target: { value: 'role-experiment:experiment-1' } });
        const createButton = await screen.findByRole('button', { name: 'ses.create_and_run' });
        await waitFor(() => expect(createButton).not.toBeDisabled());
        const form = createButton.closest('form');
        expect(form).not.toBeNull();
        fireEvent.submit(form!);

        await waitFor(() => expect(mocks.createSession).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(mocks.runSession).toHaveBeenCalledTimes(1));
        expect(mocks.createSession.mock.calls[0][1]).toMatchObject({
            targetCount: 8,
            maxAttemptsPerStep: 3,
            maxTotalAttempts: 24,
        });
        expect(mocks.createSession.mock.calls[0][2]).toMatchObject({
            question: 'Find a distinct local-first retrieval method.',
            provider: 'openai',
            model: 'model-a',
            referenceDatasetId: 'role-experiment:experiment-1',
        });
        expect((await screen.findAllByText(/Candidate alpha/)).length).toBeGreaterThan(0);
        expect(screen.getByText('ses.accepted_history')).toBeTruthy();
        expect(screen.getByText('ses.reference_snapshot')).toBeTruthy();
        expect(screen.getByText(/Role output used as external reference only/)).toBeTruthy();
    });
});
