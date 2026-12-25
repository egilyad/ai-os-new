import type { EkSourceFetchPort } from '../../contracts/ek';
import type { ISourceAdapter, SourceAdapterConfig } from '../../contracts/research-adapter';
import { fetchResearchSourceUrl } from '../research-adapters/source-adapters';

/** Read-only bridge from existing Research source adapters into EK retrieval. */
export class ResearchAdapterEkSourcePort implements EkSourceFetchPort {
  constructor(
    private readonly adapters: readonly ISourceAdapter[],
    private readonly config: SourceAdapterConfig,
    private readonly fetcher: typeof fetchResearchSourceUrl = fetchResearchSourceUrl,
  ) {}

  async search(query: string, signal?: AbortSignal): Promise<readonly { url: string; title: string; snippet: string }[]> {
    if (!query.trim()) throw new Error('EK search query is required.');
    if (signal?.aborted) throw new DOMException('EK search aborted', 'AbortError');
    const adapters = this.adapters.filter((adapter) =>
      !adapter.isRestricted && this.config.enabledSources.includes(adapter.name));
    const results = await Promise.allSettled(adapters.map((adapter) => adapter.search(query, this.config, signal)));
    const seen = new Set<string>();
    const hits: { url: string; title: string; snippet: string }[] = [];
    for (const result of results) {
      if (result.status !== 'fulfilled') continue;
      for (const source of result.value) {
        if (!source.url || !source.title) continue;
        let url: URL;
        try { url = new URL(source.url); } catch { continue; }
        if (url.protocol !== 'https:' || seen.has(url.toString())) continue;
        seen.add(url.toString());
        hits.push({ url: url.toString(), title: source.title.slice(0, 500), snippet: source.snippet.slice(0, 1_000) });
        if (hits.length >= 50) return hits;
      }
    }
    return hits;
  }

  fetch(url: string, signal?: AbortSignal): Promise<{ url: string; title: string; text: string }> {
    return this.fetcher(url, signal);
  }
}
