import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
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

  it('requires explicit provider and model before starting analysis', async () => {
    render(<KnowledgeGapDiscoveryPanel />);
    await screen.findByText('Agent Memory');
    expect(screen.getByText(/KGD uses only the provider and model entered here/)).toBeTruthy();
    expect(screen.getByText(/1 model\(s\) available from active keys/)).toBeTruthy();
    expect(mocks.run).not.toHaveBeenCalled();
  });
});
