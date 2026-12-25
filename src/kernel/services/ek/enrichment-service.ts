import type {
  EkApprovalPort, EkSourceFetchPort, EkTrustPort, EnrichmentCategory, EnrichmentMaterial,
} from '../../contracts/ek';
import { clusterSyndicatedMaterials } from './syndication-cluster';

function parseHttpsUrl(value: string): URL {
  const url = new URL(value);
  if (url.protocol !== 'https:') throw new Error('Enrichment sources must use HTTPS.');
  if (url.username || url.password) throw new Error('Enrichment URLs must not contain embedded credentials.');
  return url;
}
function extractDomain(url: string): string { return parseHttpsUrl(url).hostname.replace(/^www\./, '').toLowerCase(); }

export class EnrichmentService {
  constructor(
    private readonly sourcePort: EkSourceFetchPort,
    private readonly approvalPort: EkApprovalPort,
    private readonly trustPort?: EkTrustPort,
    private readonly now: () => string = () => new Date().toISOString(),
  ) {}

  async enrichGap(input: {
    corpusId: string; gapId: string; query: string; category: EnrichmentCategory;
    maxResults?: number; signal?: AbortSignal;
  }): Promise<{ approved: boolean; materials: EnrichmentMaterial[] }> {
    if (!input.corpusId.trim() || !input.gapId.trim() || !input.query.trim()) throw new Error('Enrichment corpus, gap and query are required.');
    const maxResults = input.maxResults ?? 5;
    if (!Number.isInteger(maxResults) || maxResults < 1 || maxResults > 20) throw new Error('Enrichment maxResults must be between 1 and 20.');
    if (input.signal?.aborted) throw new DOMException('Enrichment aborted', 'AbortError');
    const approved = await this.approvalPort.approveQuery({ gapId: input.gapId, query: input.query, category: input.category });
    if (!approved) return { approved: false, materials: [] };
    if (input.signal?.aborted) throw new DOMException('Enrichment aborted', 'AbortError');

    const hits = (await this.sourcePort.search(input.query, input.signal)).slice(0, maxResults);
    const rawMaterials: EnrichmentMaterial[] = [];
    for (let i = 0; i < hits.length; i += 1) {
      if (input.signal?.aborted) throw new DOMException('Enrichment aborted', 'AbortError');
      const hit = hits[i]!;
      const hitUrl = parseHttpsUrl(hit.url);
      const fetched = await this.sourcePort.fetch(hitUrl.toString(), input.signal);
      const fetchedUrl = parseHttpsUrl(fetched.url);
      if (fetchedUrl.origin !== hitUrl.origin) throw new Error('Enrichment fetch redirected outside the approved source origin.');
      const materialId = `mat:${globalThis.crypto.randomUUID()}`;
      const domain = extractDomain(fetchedUrl.toString());
      const dossier = await this.trustPort?.getDossier({ url: fetchedUrl.toString(), title: fetched.title || hit.title });
      const trustScore = dossier?.trustScore ?? 0.5;
      if (!Number.isFinite(trustScore) || trustScore < 0 || trustScore > 1) throw new Error('Source trust score must be between 0 and 1.');
      rawMaterials.push({
        materialId, url: fetchedUrl.toString(), title: (fetched.title || hit.title).slice(0, 500),
        excerpt: fetched.text.slice(0, 1200), domain, category: input.category, trustScore,
        ...(dossier ? { trustDossier: dossier } : {}),
        provenance: { corpusId: input.corpusId, gapId: input.gapId, query: input.query, materialId },
        fetchedAt: this.now(),
      });
    }
    return { approved: true, materials: clusterSyndicatedMaterials(rawMaterials) };
  }
}
