import type { KgdAnalysisStore } from '../../contracts/kgd';
import type {
  EkApprovalPort,
  EkMaterialStore,
  EkSourceFetchPort,
  EkTrustPolicyPort,
  EnrichmentCategory,
  EnrichmentMaterial,
} from '../../contracts/ek';
import { clusterSyndicatedMaterials } from './syndication-cluster';

function requireText(value: string, label: string): void {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`EK ${label} is required.`);
}

function domainOf(rawUrl: string): string {
  let url: URL;
  try { url = new URL(rawUrl); } catch { throw new Error('EK source URL is invalid.'); }
  if (url.protocol !== 'https:' || url.username || url.password) {
    throw new Error('EK accepts only public HTTPS source URLs without embedded credentials.');
  }
  const host = url.hostname.toLowerCase();
  if (!host.includes('.') || host === 'localhost' || host.endsWith('.localhost') ||
      host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.test') ||
      /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(':')) {
    throw new Error('EK source URL must use a public DNS hostname.');
  }
  return host.replace(/^www\./, '');
}

export interface EnrichGapInput {
  readonly analysisId: string;
  readonly corpusId: string;
  readonly gapId: string;
  readonly query: string;
  readonly category: EnrichmentCategory;
  readonly maxResults?: number;
  readonly signal?: AbortSignal;
}

export interface EnrichGapResult {
  readonly approved: boolean;
  readonly reason?: 'gap_not_queued' | 'approval_denied';
  readonly materials: readonly EnrichmentMaterial[];
  readonly fetchErrors: readonly { sourceId: string; message: string }[];
}

/** Enrichment is append-only and can run only for a gap explicitly queued in KGD. */
export class EnrichmentService {
  constructor(
    private readonly kgdStore: KgdAnalysisStore,
    private readonly sourcePort: EkSourceFetchPort,
    private readonly approvalPort: EkApprovalPort,
    private readonly trustPolicy: EkTrustPolicyPort,
    private readonly materialStore: EkMaterialStore,
    private readonly options: { now?: () => string; createId?: () => string; maxResults?: number } = {},
  ) {}

  async enrichGap(input: EnrichGapInput): Promise<EnrichGapResult> {
    requireText(input.analysisId, 'analysis ID');
    requireText(input.corpusId, 'corpus ID');
    requireText(input.gapId, 'gap ID');
    requireText(input.query, 'query');
    if (!['primary_evidence', 'counter_evidence', 'methodological', 'quantitative', 'contextual'].includes(input.category)) {
      throw new Error('EK enrichment category is invalid.');
    }

    const analysis = await this.kgdStore.get(input.analysisId);
    const gap = analysis?.gaps.find((item) => item.gapId === input.gapId);
    if (!analysis || analysis.corpus.corpusId !== input.corpusId || !gap ||
        gap.status !== 'queued_for_enrichment' || input.query !== gap.suggestedQuery) {
      return { approved: false, reason: 'gap_not_queued', materials: [], fetchErrors: [] };
    }

    const approved = await this.approvalPort.approveQuery({
      analysisId: input.analysisId,
      corpusId: input.corpusId,
      gapId: input.gapId,
      query: input.query,
      category: input.category,
    });
    if (!approved) return { approved: false, reason: 'approval_denied', materials: [], fetchErrors: [] };

    const maxResults = Math.min(10, Math.max(1, Math.floor(input.maxResults ?? this.options.maxResults ?? 5)));
    const hits = (await this.sourcePort.search(input.query, input.signal))
      .filter((hit) => hit.sourceId.trim() && hit.title.trim())
      .slice(0, maxResults);
    const now = this.options.now ?? (() => new Date().toISOString());
    const createId = this.options.createId ?? (() => globalThis.crypto.randomUUID());
    const materials: EnrichmentMaterial[] = [];
    const fetchErrors: { sourceId: string; message: string }[] = [];

    for (const hit of hits) {
      if (input.signal?.aborted) throw input.signal.reason ?? new Error('EK enrichment was cancelled.');
      try {
        const domain = domainOf(hit.url);
        const fetched = await this.sourcePort.fetch(hit.url, input.signal);
        const fetchedDomain = domainOf(fetched.url);
        if (fetchedDomain !== domain) throw new Error('Fetched source changed domain; provenance was rejected.');
        if (!fetched.text.trim()) throw new Error('Fetched source contains no readable text.');
        const materialId = createId();
        const dossier = this.trustPolicy.assess({ sourceId: hit.sourceId, domain, url: fetched.url });
        if (dossier.sourceId !== hit.sourceId || dossier.domain !== domain ||
            !Number.isFinite(dossier.trustScore) || dossier.trustScore < 0 || dossier.trustScore > 1) {
          throw new Error('EK trust policy returned an invalid source dossier.');
        }
        materials.push({
          materialId,
          sourceId: hit.sourceId,
          url: fetched.url,
          title: (fetched.title || hit.title).slice(0, 500),
          excerpt: fetched.text.trim().slice(0, 4000),
          domain,
          category: input.category,
          trustScore: dossier.trustScore,
          trustDossier: dossier,
          provenance: {
            corpusId: analysis.corpus.corpusId,
            corpusSnapshotId: analysis.corpus.snapshotId,
            analysisId: input.analysisId,
            gapId: input.gapId,
            query: input.query,
            materialId,
          },
          fetchedAt: now(),
        });
      } catch (error) {
        fetchErrors.push({
          sourceId: hit.sourceId,
          message: error instanceof Error ? error.message : 'Source retrieval failed.',
        });
      }
    }

    const clustered = clusterSyndicatedMaterials(materials);
    if (clustered.length) await this.materialStore.appendMany(clustered);
    return { approved: true, materials: clustered, fetchErrors };
  }
}
