import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ConceptBlendingSession } from '../../kernel/contracts/concept-blending-pipeline';

const state = vi.hoisted(() => ({
    sessions: [] as Array<Record<string, any>>,
    createSession: vi.fn(),
    runSession: vi.fn(),
    resumeSession: vi.fn(),
    pauseSession: vi.fn(),
    recoverAbandonedSession: vi.fn(),
    selectCandidate: vi.fn(),
    listSessions: vi.fn(),
}));

vi.mock('../../kernel/instances', () => ({
    keyService: {
        getKeys: () => [{ provider: 'gemini', status: 'active', key: 'test-key' }],
    },
    conceptBlendingService: {
        createSession: state.createSession,
        listSessions: state.listSessions,
        runSession: state.runSession,
        resumeSession: state.resumeSession,
        pauseSession: state.pauseSession,
        recoverAbandonedSession: state.recoverAbandonedSession,
        selectCandidate: state.selectCandidate,
    },
}));

import StandaloneConceptBlendingWorkspace from './StandaloneConceptBlendingWorkspace';

const completedSession: ConceptBlendingSession = {
    id: 'cb-1',
    goal: 'Hybrid agent memory',
    inputConcepts: ['Ebbinghaus decay', 'Git DAG'],
    providerId: 'gemini',
    modelId: 'gemini-test',
    currentPhaseIndex: 6,
    status: 'completed',
    phaseOutputs: [{
        phase: 'input_space', content: 'Mapped the source concepts.', completedAt: '2026-12-21T10:00:00.000Z',
    }],
    candidates: [{
        id: 'blend-1', title: 'Adaptive memory graph', summary: 'A graph with decaying confidence.',
        noveltyScore: 0.9, feasibilityScore: 0.8, coherenceScore: 0.85, risks: ['calibration'],
    }],
    selectedCandidateId: 'blend-1',
    createdAt: '2026-12-21T09:00:00.000Z',
    updatedAt: '2026-12-21T10:00:00.000Z',
};

describe('StandaloneConceptBlendingWorkspace', () => {
    beforeEach(() => {
        state.sessions = [];
        vi.clearAllMocks();
        state.listSessions.mockImplementation(async () => state.sessions);
        state.createSession.mockImplementation(async (input: Record<string, unknown>) => {
            const created = {
                ...completedSession, ...input, id: 'cb-created', status: 'draft',
                currentPhaseIndex: 0, phaseOutputs: [], candidates: [], selectedCandidateId: undefined,
            };
            state.sessions = [created];
            return created;
        });
    });

    it('creates a standalone session with explicit provider/model and concept inputs', async () => {
        render(<StandaloneConceptBlendingWorkspace onBack={vi.fn()} />);
        fireEvent.change(screen.getByPlaceholderText('What should the combined concept achieve?'), {
            target: { value: 'Build a self-evolving knowledge memory.' },
        });
        fireEvent.change(screen.getByPlaceholderText('Ebbinghaus decay\nGit DAG'), {
            target: { value: 'Ebbinghaus decay\nGit DAG' },
        });
        fireEvent.change(screen.getByPlaceholderText('Exact model ID'), {
            target: { value: 'gemini-test' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Create session' }));

        await waitFor(() => expect(state.createSession).toHaveBeenCalledWith({
            goal: 'Build a self-evolving knowledge memory.',
            inputConcepts: ['Ebbinghaus decay', 'Git DAG'],
            providerId: 'gemini',
            modelId: 'gemini-test',
        }));
        expect(await screen.findByText(/cb-created|Build a self-evolving/)).toBeTruthy();
    });

    it('renders phase output and candidate comparison and prepares Markdown export', async () => {
        state.sessions = [completedSession as unknown as Record<string, any>];
        render(<StandaloneConceptBlendingWorkspace onBack={vi.fn()} />);
        expect(await screen.findByText('Mapped the source concepts.')).toBeTruthy();
        expect(screen.getByText('Adaptive memory graph')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Prepare Markdown' }));
        expect(screen.getByDisplayValue(/Concept Blending: Hybrid agent memory/)).toBeTruthy();
    });

    it('returns to the existing debate helper when requested', () => {
        const onBack = vi.fn();
        render(<StandaloneConceptBlendingWorkspace onBack={onBack} />);
        fireEvent.click(screen.getByRole('button', { name: 'Back to debate helper' }));
        expect(onBack).toHaveBeenCalledTimes(1);
    });
});
