import { describe, expect, it, vi } from 'vitest';
import type { KgdAnalysisRecord } from '../../contracts/kgd';
import type { KgdService } from '../kgd/kgd-service';
import type { EnrichmentService } from './enrichment-service';
import { KgdEnrichmentCoordinator } from './kgd-enrichment-coordinator';

const gap = {
  gapId: 'g1', corpusId: 'c1', topicId: 't1', dimension: 'd1',
  kind: 'missing_coverage', severity: 'high', reason: 'missing',
  suggestedQuery: 'primary evidence', status: 'open', createdAt: '2026-12-22T00:00:00Z',
} as const;
const analysis = { analysisId: 'a1', corpus: { corpusId: 'c1' }, gaps: [gap] } as unknown as KgdAnalysisRecord;

function setup(record: KgdAnalysisRecord | null) {
  const getAnalysis = vi.fn().mockResolvedValue(record);
  const enrichGap = vi.fn().mockResolvedValue({ approved: true, materials: [] });
  return { getAnalysis, enrichGap, coordinator: new KgdEnrichmentCoordinator(
    { getAnalysis } as Pick<KgdService, 'getAnalysis'>,
    { enrichGap } as Pick<EnrichmentService, 'enrichGap'>,
  ) };
}

describe('KGD enrichment coordinator', () => {
  it('uses the stored gap query and corpus, without resolving the gap', async () => {
    const { coordinator, enrichGap } = setup(analysis);
    const result = await coordinator.enrich({ analysisId: 'a1', gapId: 'g1', category: 'primary_evidence' });
    expect(enrichGap).toHaveBeenCalledWith(expect.objectContaining({
      corpusId: 'c1', gapId: 'g1', query: 'primary evidence', category: 'primary_evidence',
    }));
    expect(result.gap.status).toBe('open');
    expect(result.approved).toBe(true);
  });
  it('does not fetch for missing, foreign or closed gaps', async () => {
    for (const record of [null, { ...analysis, gaps: [] },
      { ...analysis, gaps: [{ ...gap, corpusId: 'other' }] },
      { ...analysis, gaps: [{ ...gap, status: 'resolved' as const }] }]) {
      const { coordinator, enrichGap } = setup(record);
      await expect(coordinator.enrich({ analysisId: 'a1', gapId: 'g1', category: 'contextual' })).rejects.toThrow();
      expect(enrichGap).not.toHaveBeenCalled();
    }
  });
  it('preserves a denied approval', async () => {
    const { coordinator, enrichGap } = setup(analysis);
    enrichGap.mockResolvedValue({ approved: false, materials: [] });
    expect((await coordinator.enrich({ analysisId: 'a1', gapId: 'g1', category: 'contextual' })).approved).toBe(false);
  });
});
