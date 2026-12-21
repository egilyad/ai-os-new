import type { EkFetchedSource, EkSearchHit, EkSourceFetchPort } from '../../contracts/ek';
import type { SourceAdapterRegistry } from '../research-adapters/source-adapter-registry';
import { fetchResearchSourceUrl } from '../research-adapters/source-adapters';

/** Bridges existing search adapters to the EK search+fetch port without duplicating a registry. */
export class ResearchRegistryEkSourcePort implements EkSourceFetchPort {
  constructor(private readonly registry: SourceAdapterRegistry) {}

  async search(query: string, signal?: AbortSignal): Promise<readonly EkSearchHit[]> {
    const results = await this.registry.searchAll(query, undefined, signal);
    const hits: EkSearchHit[] = [];
    const seenUrls = new Set<string>();
    for (const [sourceType, sources] of results) {
      const adapter = this.registry.getAdapter(sourceType);
      if (!adapter || adapter.isRestricted) continue;
      for (const source of sources) {
        let url: URL;
        try { url = new URL(source.url); } catch { continue; }
        if (url.protocol !== 'https:' || url.username || url.password) continue;
        const normalizedUrl = url.toString();
        if (seenUrls.has(normalizedUrl)) continue;
        seenUrls.add(normalizedUrl);
        hits.push({
          sourceId: `${sourceType}:${source.id}`,
          url: normalizedUrl,
          title: source.title || url.hostname,
          snippet: source.snippet || '',
        });
      }
    }
    return hits;
  }

  fetch(url: string, signal?: AbortSignal): Promise<EkFetchedSource> {
    return fetchResearchSourceUrl(url, signal);
  }
}
