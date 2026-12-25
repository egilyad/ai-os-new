import { describe, it, expect, vi } from 'vitest';
import { TopicResearchSourceCollector } from './topic-research-source-collector';
import type { ResearchSource } from '../../contracts/research-engine';

const source = (url: string): ResearchSource => ({
  id: 'external', title: 'Example', url, snippet: 'Search snippet',
  category: 'web', sourceType: 'duckduckgo', relevanceScore: 0.5, timestamp: 1,
});

describe('TopicResearchSourceCollector', () => {
  it('uses enabled adapters only, deduplicates URLs and rejects unsafe schemes', async () => {
    const searchBySource = vi.fn().mockResolvedValue(new Map([
      ['duckduckgo', [source('https://example.org/a#one'), source('https://example.org/a#two'), source('javascript:alert(1)'), source('https://user:pass@example.org/')]],
    ]));
    const collector = new TopicResearchSourceCollector({
      getConfig: () => ({ apiKeys: {}, enabledSources: ['duckduckgo'], rateLimits: {} }),
      searchBySource,
    });
    const result = await collector.collect({
      query: ' topic ', sourceTypes: ['duckduckgo', 'openalex'], at: '2026-01-01T00:00:00Z', session: { sources: [] },
    });
    expect(searchBySource).toHaveBeenCalledWith('topic', ['duckduckgo'], undefined);
    expect(result).toHaveLength(1);
    expect(result[0]?.reference.uri).toBe('https://example.org/a');
    expect(result[0]?.reference.metadata?.retrieval).toBe('search-snippet');
  });

  it('reuses existing references rather than creating conflicting identities', async () => {
    const reference = { id: 'existing', uri: 'https://example.org/', title: 'Old', retrievedAt: '2025-01-01T00:00:00Z' };
    const collector = new TopicResearchSourceCollector({
      getConfig: () => ({ apiKeys: {}, enabledSources: ['duckduckgo'], rateLimits: {} }),
      searchBySource: vi.fn().mockResolvedValue(new Map([['duckduckgo', [source('https://example.org/')]]])),
    });
    const result = await collector.collect({ query: 'topic', sourceTypes: ['duckduckgo'], at: '2026-01-01T00:00:00Z', session: { sources: [reference] } });
    expect(result[0]?.reference).toBe(reference);
  });

  it('does not search when no requested adapter is enabled', async () => {
    const searchBySource = vi.fn();
    const collector = new TopicResearchSourceCollector({
      getConfig: () => ({ apiKeys: {}, enabledSources: [], rateLimits: {} }), searchBySource,
    });
    expect(await collector.collect({ query: 'topic', sourceTypes: ['openalex'], at: '2026-01-01T00:00:00Z', session: { sources: [] } })).toEqual([]);
    expect(searchBySource).not.toHaveBeenCalled();
  });
});
