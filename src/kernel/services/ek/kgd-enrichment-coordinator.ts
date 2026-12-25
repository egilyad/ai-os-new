import type { EnrichmentCategory, EnrichmentMaterial } from '../../contracts/ek';
import type { GapRecord } from '../../contracts/kgd';
import type { KgdService } from '../kgd/kgd-service';
import type { EnrichmentService } from './enrichment-service';

export interface KgdEnrichmentResult {
  readonly analysisId: string;
  readonly gap: GapRecord;
  readonly approved: boolean;
  readonly materials: readonly EnrichmentMaterial[];
}

/**
 * Read a concrete KGD gap and request evidence through EK's approval boundary.
 * Retrieval is not verification: a gap is never marked resolved here.
 */
export class KgdEnrichmentCoordinator {
  constructor(
    private readonly kgd: Pick<KgdService, 'getAnalysis'>,
    private readonly enrichment: Pick<EnrichmentService, 'enrichGap'>,
  ) {}

  async enrich(input: {
    analysisId: string; gapId: string; category: EnrichmentCategory;
    maxResults?: number; signal?: AbortSignal;
  }): Promise<KgdEnrichmentResult> {
    const analysis = await this.kgd.getAnalysis(input.analysisId);
    if (!analysis) throw new Error('KGD analysis not found.');
    const gap = analysis.gaps.find((item) => item.gapId === input.gapId);
    if (!gap || gap.corpusId !== analysis.corpus.corpusId) throw new Error('KGD gap not found in corpus.');
    if (gap.status !== 'open' && gap.status !== 'queued_for_enrichment') {
      throw new Error('Only open or queued KGD gaps can be enriched.');
    }
    const result = await this.enrichment.enrichGap({
      corpusId: analysis.corpus.corpusId, gapId: gap.gapId,
      query: gap.suggestedQuery, category: input.category,
      maxResults: input.maxResults, signal: input.signal,
    });
    return { analysisId: analysis.analysisId, gap, ...result };
  }
}
