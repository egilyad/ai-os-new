import type { EkSourceFetchPort } from '../../contracts/ek';
import type { SourceType } from '../../contracts/research-engine';
import type { SourceAdapterRegistry } from '../research-adapters/source-adapter-registry';

/** Search metadata only. No arbitrary URL fetch: the stored excerpt is the adapter's snippet. */
export function createEkSnippetSource(registry: SourceAdapterRegistry, sourceType: SourceType): EkSourceFetchPort {
  const snippets = new Map<string, { url: string; title: string; text: string }>();
  return {
    async search(query, signal) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const adapter = registry.getEnabledAdapters().find(a => a.name === sourceType && !a.isRestricted);
      if (!adapter) throw new Error('Search source is not enabled.');
      const hits = await adapter.search(query, registry.getConfig(), signal);
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      snippets.clear();
      return hits.filter(hit => {
        try {
          const url = new URL(hit.url);
          return url.protocol === 'https:' && !url.username && !url.password;
        } catch { return false; }
      }).map(hit => {
        const url = new URL(hit.url).toString();
        snippets.set(url, { url, title: hit.title, text: hit.snippet });
        return { url, title: hit.title, snippet: hit.snippet };
      });
    },
    async fetch(url, signal) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const hit = snippets.get(url);
      if (!hit) throw new Error('Source was not returned by the approved search.');
      return hit;
    },
  };
}
