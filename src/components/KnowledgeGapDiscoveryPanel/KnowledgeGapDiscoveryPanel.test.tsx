import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import KnowledgeGapDiscoveryPanel from './KnowledgeGapDiscoveryPanel';

const mocks = vi.hoisted(() => ({
  listPages: vi.fn(),
  listSources: vi.fn(),
  listAnalyses: vi.fn(),
  run: vi.fn(),
  updateGapStatus: vi.fn(),
  keys: [{ id: 'key-1', provider: 'openai', key: 'configured', status: 'active', availableModels: ['gpt-test-model'], stats: {} }],
}));

vi.mock('../../stores/useKeyStore', () => ({
  useKeyStore: (selector: (state: { keys: typeof mocks.keys; isLoaded: boolean }) => unknown) => selector({ keys: mocks.keys, isLoaded: true }),
}));

vi.mock('../../kernel/instances', () => ({
  kgdPipeline: { run: mocks.run },
  kgdService: { listAnalyses: mocks.listAnalyses, updateGapStatus: mocks.updateGapStatus },
  wikiBrainService: { store: { listPages: mocks.listPages, listSources: mocks.listSources } },
}));

describe('KnowledgeGapDiscoveryPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listPages.mockResolvedValue([{
      id: 'page-1',
      slug: 'agent-memory',
      frontmatter: {
        slug: 'agent-memory', title: 'Agent Memory', type: 'concept', sources: [],
        aliases: [], tags: ['agents'], language: 'en',
        createdAt: '2026-12-21T00:00:00.000Z', updatedAt: '2026-12-21T01:00:00.000Z',
        reviewState: 'approved', graphIn: 0, graphOut: 0,
      },
      body: 'A graph stores durable agent memory.',
      sha256: 'page-hash',
      rawMarkdown: '# Agent Memory\n\nA graph stores durable agent memory.',
    }]);
    mocks.listSources.mockResolvedValue([{
      id: 'source-1', kind: 'plain', title: 'Memory Notes', origin: 'local',
      sha256: 'source-hash', sizeBytes: 20, language: 'en',
      contentText: 'Memory notes describe persistence.', meta: {},
      importedAt: '2026-12-21T00:00:00.000Z',
    }]);
    mocks.listAnalyses.mockResolvedValue([]);
  });

  it('loads Wiki-Brain pages and imported sources into the selectable corpus', async () => {
    render(<KnowledgeGapDiscoveryPanel />);
    expect(await screen.findByText('Agent Memory')).toBeTruthy();
    expect(screen.getByText('Memory Notes')).toBeTruthy();
    expect(screen.getByText('Knowledge Gap Discovery')).toBeTruthy();
    expect(document.body.textContent).toContain('Available items: 2');
    expect(document.body.textContent).toContain('Selected: 0');
    expect(screen.getByRole('button', { name: 'Run Knowledge Gap Analysis' })).toBeDisabled();
    await waitFor(() => expect(mocks.listAnalyses).toHaveBeenCalledOnce());
  });

  it('exposes a failed initial load and recovers when Refresh corpus is retried', async () => {
    mocks.listAnalyses
      .mockRejectedValueOnce(new Error('history database unavailable'))
      .mockResolvedValueOnce([]);

    render(<KnowledgeGapDiscoveryPanel />);
    expect(await screen.findByRole('alert')).toHaveTextContent('history database unavailable');
    expect(screen.getByRole('button', { name: 'Refresh corpus' })).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: 'Refresh corpus' }));
    expect(await screen.findByText('Agent Memory')).toBeTruthy();
    expect(screen.getByText('Memory Notes')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(mocks.listAnalyses).toHaveBeenCalledTimes(2);
  });

  it('reloads saved analyses and persisted gap status after remount', async () => {
    const savedAnalysis = {
      analysisId: 'analysis-persisted',
      corpus: {
        corpusId: 'wiki-brain', snapshotId: 'snapshot-persisted',
        sourceIds: ['page:page-1'], documentCount: 1,
        createdAt: '2026-12-21T00:00:00.000Z',
      },
      topicIds: ['agents'],
      coverageMap: {
        corpusId: 'wiki-brain', snapshotId: 'snapshot-persisted',
        dimensions: ['architecture'],
        cells: [{
          topicId: 'agents', dimension: 'architecture', claimCount: 0,
          uniqueSourceCount: 0, avgConfidence: 0, hasContradiction: false, status: 'missing',
        }],
        generatedAt: '2026-12-21T01:00:00.000Z',
      },
      gaps: [{
        gapId: 'gap-persisted', corpusId: 'wiki-brain', topicId: 'agents',
        dimension: 'architecture', kind: 'missing_coverage', severity: 'high',
        reason: 'No architecture evidence.', suggestedQuery: 'agent architecture evidence',
        status: 'open', createdAt: '2026-12-21T01:00:00.000Z',
      }],
      evidence: {
        claims: { claims: [], provider: 'openai', model: 'gpt-test-model', extractedAt: '2026-12-21T01:00:00.000Z' },
        crossCheck: { assessments: [], provider: 'openai', model: 'gpt-test-model', assessedAt: '2026-12-21T01:00:00.000Z' },
      },
      createdAt: '2026-12-21T01:00:00.000Z',
      updatedAt: '2026-12-21T01:00:00.000Z',
    };
    let persisted = structuredClone(savedAnalysis);
    mocks.listAnalyses.mockImplementation(async () => [structuredClone(persisted)]);
    mocks.updateGapStatus.mockImplementation(async (_analysisId: string, gapId: string, status: string) => {
      persisted = {
        ...persisted,
        gaps: persisted.gaps.map((gap) => gap.gapId === gapId ? { ...gap, status } : gap),
        updatedAt: '2026-12-21T02:00:00.000Z',
      };
      return structuredClone(persisted);
    });

    const firstMount = render(<KnowledgeGapDiscoveryPanel />);
    expect(await screen.findByRole('option', { name: /analysis-persisted/ })).toBeTruthy();
    expect(await screen.findByText('No architecture evidence.')).toBeTruthy();
    expect(screen.getByText('missing_coverage · high · open')).toBeTruthy();

    // The status write succeeds, but the subsequent history refresh is temporarily unavailable.
    mocks.listAnalyses
      .mockRejectedValueOnce(new Error('history refresh unavailable'))
      .mockImplementation(async () => [structuredClone(persisted)]);

    fireEvent.click(screen.getByRole('button', { name: 'resolved' }));
    await waitFor(() => expect(mocks.updateGapStatus).toHaveBeenCalledWith(
      'analysis-persisted', 'gap-persisted', 'resolved',
    ));
    await waitFor(() => expect(persisted.gaps[0]?.status).toBe('resolved'));
    expect(await screen.findByRole('alert')).toHaveTextContent('history refresh unavailable');
    expect(screen.getByText('missing_coverage · high · resolved')).toBeTruthy();
    firstMount.unmount();

    render(<KnowledgeGapDiscoveryPanel />);
    expect(await screen.findByText('No architecture evidence.')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('missing_coverage · high · resolved')).toBeTruthy());
    expect(mocks.listAnalyses).toHaveBeenCalledTimes(3);
  });

  it('requires explicit provider and model before starting analysis', async () => {
    render(<KnowledgeGapDiscoveryPanel />);
    await screen.findByText('Agent Memory');

    fireEvent.change(screen.getByLabelText('Provider'), { target: { value: 'openai' } });
    expect(screen.getByText(/1 model\(s\) available from active keys/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Select all' }));
    fireEvent.click(screen.getByRole('button', { name: 'Run Knowledge Gap Analysis' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('specify provider and exact model');
    expect(mocks.run).not.toHaveBeenCalled();
  });
});
