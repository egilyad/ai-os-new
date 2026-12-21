import { describe, expect, it } from 'vitest';
import { EnrichmentService } from './enrichment-service';

describe('EnrichmentService', () => {
  it('fails closed when retrieval is not approved', async () => {
    const service = new EnrichmentService({
      async search() { throw new Error('should not be called'); },
      async fetch() { throw new Error('should not be called'); },
    }, { async approveQuery() { return false; } });
    const result = await service.enrichGap({ corpusId: 'c1', gapId: 'g1', query: 'test query', category: 'primary_evidence' });
    expect(result.approved).toBe(false);
    expect(result.materials).toEqual([]);
  });

  it('clusters syndicated copies and preserves provenance', async () => {
    const service = new EnrichmentService({
      async search() { return [
        { url: 'https://a.example/post', title: 'Same press release', snippet: 'alpha beta' },
        { url: 'https://a.example/repost', title: 'Same press release', snippet: 'alpha beta' },
      ]; },
      async fetch(url) { return { url, title: 'Same press release title', text: 'Identical syndicated article text about benchmark results across systems.' }; },
    }, { async approveQuery() { return true; } });
    const result = await service.enrichGap({ corpusId: 'c1', gapId: 'g1', query: 'benchmark', category: 'quantitative' });
    expect(result.approved).toBe(true);
    expect(result.materials).toHaveLength(2);
    expect(result.materials[0]?.clusterId).toBe(result.materials[1]?.clusterId);
    expect(result.materials[0]?.provenance.gapId).toBe('g1');
  });

  it('rejects insecure source URLs before fetching', async () => {
    const service = new EnrichmentService({
      async search() { return [{ url: 'http://insecure.example/a', title: 'x', snippet: 'x' }]; },
      async fetch() { throw new Error('must not fetch insecure URL'); },
    }, { async approveQuery() { return true; } });
    await expect(service.enrichGap({ corpusId: 'c', gapId: 'g', query: 'q', category: 'contextual' })).rejects.toThrow('HTTPS');
  });
});
