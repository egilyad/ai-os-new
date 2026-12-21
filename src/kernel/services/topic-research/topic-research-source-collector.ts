import type { ResearchSource, SourceType } from '../../contracts/research-engine';
import type { TopicResearchSessionRecord, TopicSourceReference } from '../../contracts/topic-research-persistence';
import type { SourceAdapterRegistry } from '../research-adapters/source-adapter-registry';

export interface TopicSourceCandidate {
  readonly reference: TopicSourceReference;
  readonly snippet: string;
  readonly sourceType: SourceType;
}

/** Search results are candidates, not verified evidence. Never promote epistemic status here. */
export class TopicResearchSourceCollector {
  constructor(private readonly registry: Pick<SourceAdapterRegistry, 'searchBySource' | 'getConfig'>) {}

  async collect(input: {
    query: string; sourceTypes: readonly SourceType[]; at: string;
    session: Pick<TopicResearchSessionRecord, 'sources'>; limit?: number; signal?: AbortSignal;
  }): Promise<readonly TopicSourceCandidate[]> {
    const query = input.query.trim();
    if (!query) throw new Error('Source search requires a query.');
    const enabled = new Set(this.registry.getConfig().enabledSources);
    const types = [...new Set(input.sourceTypes)].filter(type => enabled.has(type));
    if (!types.length) return [];
    const results = await this.registry.searchBySource(query, types, input.signal);
    const existing = new Map(input.session.sources.map(source => [source.uri, source]));
    const seen = new Set<string>();
    const candidates: TopicSourceCandidate[] = [];
    const limit = Math.max(0, Math.min(50, Math.floor(input.limit ?? 12)));
    for (const type of types) {
      for (const source of results.get(type) ?? []) {
        if (candidates.length >= limit) return candidates;
        const uri = canonicalUrl(source);
        if (!uri || seen.has(uri)) continue;
        seen.add(uri);
        const reference = existing.get(uri) ?? {
          id: 'trs-source:' + uri, uri, title: source.title || uri, retrievedAt: input.at,
          metadata: { sourceType: type, category: source.category, retrieval: 'search-snippet' },
        };
        candidates.push({ reference, snippet: source.snippet, sourceType: type });
      }
    }
    return candidates;
  }
}

function canonicalUrl(source: ResearchSource): string | null {
  try {
    const url = new URL(source.url);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
    url.hash = '';
    return url.toString();
  } catch { return null; }
}
