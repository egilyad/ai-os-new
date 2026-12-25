import { describe, it, expect, vi } from 'vitest';
import { createEkSnippetSource } from './ek-snippet-source';
import type { SourceAdapterRegistry } from '../research-adapters/source-adapter-registry';

function fixture() {
  const search = vi.fn(async () => [
    { url: 'https://example.org/paper', title: 'Paper', snippet: 'Abstract' },
    { url: 'http://example.org/insecure', title: 'Bad', snippet: '' },
    { url: 'https://user:pass@example.org/private', title: 'Bad', snippet: '' },
  ]);
  const adapter = { name: 'openalex', isRestricted: false, search };
  const registry = { getEnabledAdapters: () => [adapter], getConfig: () => ({}) } as unknown as SourceAdapterRegistry;
  return { search, registry };
}
describe('EK snippet source', () => {
  it('uses only returned HTTPS snippets, without fetching arbitrary URLs', async () => {
    const { registry, search } = fixture();
    const port = createEkSnippetSource(registry, 'openalex');
    expect(search).not.toHaveBeenCalled();
    const hits = await port.search('query');
    expect(hits).toHaveLength(1);
    expect(await port.fetch(hits[0]!.url)).toEqual({ url: 'https://example.org/paper', title: 'Paper', text: 'Abstract' });
    await expect(port.fetch('https://example.org/other')).rejects.toThrow();
  });
  it('rejects cancelled searches and disabled sources', async () => {
    const { registry, search } = fixture();
    const abort = new AbortController(); abort.abort();
    await expect(createEkSnippetSource(registry, 'openalex').search('query', abort.signal)).rejects.toThrow();
    await expect(createEkSnippetSource(registry, 'pubmed').search('query')).rejects.toThrow();
    expect(search).not.toHaveBeenCalled();
  });
});
