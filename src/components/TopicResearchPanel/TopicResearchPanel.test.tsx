import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { TopicResearchSessionRecord } from '../../kernel/contracts/topic-research-persistence';

const mocks = vi.hoisted(() => ({
  records: [] as TopicResearchSessionRecord[],
  list: vi.fn(),
  createSession: vi.fn(),
  updateQuestionGrid: vi.fn(),
  runCycle: vi.fn(),
}));

vi.mock('../../kernel/instances', () => ({
  topicResearchSessionStore: { list: mocks.list },
  topicResearchRunService: { runCycle: mocks.runCycle },
  topicResearchSessionService: {
    createSession: mocks.createSession,
    updateQuestionGrid: mocks.updateQuestionGrid,
  },
}));

vi.mock('../../kernel/services/topic-research/topic-research-export', () => ({
  exportTopicResearchMarkdown: vi.fn(() => '# Research'),
}));

const makeSession = (): TopicResearchSessionRecord => ({
  id: 'session-1',
  title: 'Local-first research',
  status: 'draft',
  profile: {
    version: 1,
    nodes: [{ id: 'profile-1', title: 'Local-first systems', tags: ['topic'] }],
    createdAt: '2026-12-21T10:00:00.000Z',
    updatedAt: '2026-12-21T10:00:00.000Z',
  },
  grid: {
    id: 'grid-1',
    topicTitle: 'Local-first systems',
    nodes: [],
    dimensions: ['topic'],
    createdAt: '2026-12-21T10:00:00.000Z',
    updatedAt: '2026-12-21T10:00:00.000Z',
  },
  answerRevisions: [],
  sources: [],
  coverageSnapshots: [],
  cycles: [],
  revision: 1,
  createdAt: '2026-12-21T10:00:00.000Z',
  updatedAt: '2026-12-21T10:00:00.000Z',
});

afterEach(cleanup);

describe('TopicResearchPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.records = [];
    mocks.list.mockImplementation(async () => [...mocks.records]);
    mocks.createSession.mockImplementation(async (input) => {
      const created: TopicResearchSessionRecord = {
        ...makeSession(),
        id: input.id,
        title: input.title,
        profile: {
          ...makeSession().profile,
          nodes: [{ id: input.profileNodeId, title: input.topicTitle, tags: ['topic'] }],
        },
        grid: { ...makeSession().grid, id: input.gridId, topicTitle: input.topicTitle },
        createdAt: input.at,
        updatedAt: input.at,
      };
      mocks.records = [created, ...mocks.records];
      return created;
    });
    mocks.updateQuestionGrid.mockImplementation(async (input) => {
      const current = mocks.records.find((item) => item.id === input.sessionId)!;
      const updated = {
        ...current,
        status: 'ready' as const,
        grid: input.grid,
        revision: current.revision + 1,
        updatedAt: input.at,
      };
      mocks.records = mocks.records.map((item) => item.id === input.sessionId ? updated : item);
      return updated;
    });
  });

  it('creates a persisted session and selects it in the panel', async () => {
    const { default: Panel } = await import('./TopicResearchPanel');
    render(<Panel />);
    fireEvent.click(screen.getByRole('button', { name: 'New session' }));
    fireEvent.change(screen.getByLabelText('Session title'), { target: { value: 'Local-first research' } });
    fireEvent.change(screen.getByLabelText('Research topic'), { target: { value: 'Local-first systems' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create session' }));

    await waitFor(() => expect(mocks.createSession).toHaveBeenCalledTimes(1));
    expect(await screen.findAllByText('Local-first research')).toBeDefined();
    expect(screen.getByText(/revision 1/)).toBeDefined();
  });

  it('adds a question through the command service and renders the persisted grid', async () => {
    mocks.records = [makeSession()];
    const { default: Panel } = await import('./TopicResearchPanel');
    render(<Panel />);
    await screen.findAllByText('Local-first research');
    fireEvent.change(screen.getByLabelText('Question text'), {
      target: { value: 'How is data persisted locally?' },
    });
    fireEvent.change(screen.getByLabelText('Question dimension'), {
      target: { value: 'persistence' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add question' }));

    await waitFor(() => expect(mocks.updateQuestionGrid).toHaveBeenCalledTimes(1));
    expect(await screen.findByDisplayValue('How is data persisted locally?')).toBeDefined();
    expect(mocks.updateQuestionGrid.mock.calls[0]?.[0].grid.nodes[0]?.dimension).toBe('persistence');
  });
  it('adds a dependency and displays the blocked question in the execution plan', async () => {
    const session = makeSession();
    const base = {
      topicId: 'profile-1', profileNodeId: 'profile-1', dimension: 'topic',
      dependsOn: [], epistemicStatus: 'unresearched' as const,
      executionState: 'pending' as const, disposition: 'none' as const, priority: 0.5,
    };
    mocks.records = [{ ...session, grid: { ...session.grid, nodes: [
      { ...base, id: 'q1', text: 'Find primary sources' },
      { ...base, id: 'q2', text: 'Compare findings' },
    ] } }];
    const { default: Panel } = await import('./TopicResearchPanel');
    render(<Panel />);
    await screen.findByLabelText('Edit question q2');
    const summaries = screen.getAllByText('Dependencies (0)');
    summaries[1]!.closest('details')!.open = true;
    const checkboxes = screen.getAllByRole('checkbox', { name: 'Find primary sources' });
    fireEvent.click(checkboxes[0]!);
    await waitFor(() => expect(mocks.updateQuestionGrid).toHaveBeenCalledTimes(1));
    expect(mocks.updateQuestionGrid.mock.calls[0]?.[0].grid.nodes[1]?.dependsOn[0]?.questionId).toBe('q1');
    expect(await screen.findByText(/q2: Dependency q1/)).toBeDefined();
  });

  it('runs a cycle only with explicit model configuration', async () => {
    const session = makeSession();
    mocks.records = [{ ...session, grid: { ...session.grid, nodes: [{
      id: 'q1', topicId: 'profile-1', profileNodeId: 'profile-1', dimension: 'topic',
      text: 'What is known?', dependsOn: [], epistemicStatus: 'unresearched',
      executionState: 'pending', disposition: 'none', priority: 0.5,
    }] } }];
    mocks.runCycle.mockResolvedValue({ status: 'completed', processedQuestionIds: ['q1'], blockedQuestionIds: [] });
    const { default: Panel } = await import('./TopicResearchPanel');
    render(<Panel />);
    await screen.findByLabelText('Research provider');
    const button = screen.getByRole('button', { name: 'Run cycle' });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Research provider'), { target: { value: 'test-provider' } });
    fireEvent.change(screen.getByLabelText('Research model'), { target: { value: 'test-model' } });
    fireEvent.click(button);
    await waitFor(() => expect(mocks.runCycle).toHaveBeenCalledWith(expect.objectContaining({
      sessionId: 'session-1', model: expect.objectContaining({ provider: 'test-provider', model: 'test-model' }),
    })));
    expect((await screen.findByRole('status')).textContent).toContain('processed 1');
  });

});
