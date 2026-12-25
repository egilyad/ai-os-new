import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import EnrichedKnowledgePanel from './EnrichedKnowledgePanel';

const { list } = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../../kernel/instances', () => ({
  kgdService: { listAnalyses: async () => [] },
  ekMaterialStore: { list: (...args: unknown[]) => list(...args) },
}));

describe('EnrichedKnowledgePanel', () => {
  beforeEach(() => {
    list.mockReset();
    list.mockResolvedValue([{
      materialId: 'mat:test-1',
      url: 'https://example.org/evidence',
      title: 'Evidence source',
      excerpt: 'A persisted evidence excerpt.',
      domain: 'example.org',
      category: 'primary_evidence',
      trustScore: 0.9,
      provenance: {
        corpusId: 'wiki-brain',
        gapId: 'gap-1',
        query: 'test query',
        materialId: 'mat:test-1',
      },
      fetchedAt: '2026-12-23T12:00:00.000Z',
    }]);
  });

  it('loads persisted materials and exposes their provenance', async () => {
    render(<EnrichedKnowledgePanel />);
    expect(await screen.findAllByText('Evidence source')).toHaveLength(2);
    expect(screen.getByText('A persisted evidence excerpt.')).toBeTruthy();
    await waitFor(() => expect(list).toHaveBeenCalledWith());
    expect(screen.getByText('gap-1')).toBeTruthy();
    expect(screen.getByText('test query')).toBeTruthy();
  });

  it('explains the snippet-only retrieval boundary', async () => {
    render(<EnrichedKnowledgePanel />);
    expect(await screen.findByText(/full-page fetching and independent trust assessment are not enabled/)).toBeTruthy();
  });
});
