import type { EkApprovalPort } from '../../contracts/ek';
import type { KgdAnalysisStore } from '../../contracts/kgd';

/** Treats KGD's explicit queued_for_enrichment transition as the user approval boundary. */
export class KgdQueuedGapApprovalAdapter implements EkApprovalPort {
  constructor(private readonly kgdStore: KgdAnalysisStore) {}

  async approveQuery(input: {
    analysisId: string;
    corpusId: string;
    gapId: string;
    query: string;
  }): Promise<boolean> {
    const analysis = await this.kgdStore.get(input.analysisId);
    if (!analysis || analysis.corpus.corpusId !== input.corpusId) return false;
    const gap = analysis.gaps.find((item) => item.gapId === input.gapId);
    return Boolean(gap && gap.status === 'queued_for_enrichment' && gap.suggestedQuery === input.query);
  }
}
