import type { CoverageCell, CoverageMap, ExtractedClaim } from '../../contracts/kgd';
export interface CoverageThresholds { readonly minSourcesForCovered: number; readonly minConfidenceForCovered: number; }
const DEFAULT_THRESHOLDS: CoverageThresholds = { minSourcesForCovered: 2, minConfidenceForCovered: 0.65 };

export function buildCoverageMap(input: {
  corpusId: string; snapshotId: string; topicIds: readonly string[]; dimensions: readonly string[];
  claims: readonly ExtractedClaim[]; thresholds?: Partial<CoverageThresholds>; now?: string;
}): CoverageMap {
  if (!input.corpusId.trim() || !input.snapshotId.trim()) throw new Error('KGD corpus and snapshot IDs are required.');
  if (new Set(input.topicIds).size !== input.topicIds.length || new Set(input.dimensions).size !== input.dimensions.length) {
    throw new Error('KGD topic and dimension identifiers must be unique.');
  }
  const thresholds: CoverageThresholds = { ...DEFAULT_THRESHOLDS, ...input.thresholds };
  if (!Number.isInteger(thresholds.minSourcesForCovered) || thresholds.minSourcesForCovered < 1 ||
      !Number.isFinite(thresholds.minConfidenceForCovered) || thresholds.minConfidenceForCovered < 0 ||
      thresholds.minConfidenceForCovered > 1) throw new Error('KGD coverage thresholds are invalid.');
  for (const claim of input.claims) {
    if (!Number.isFinite(claim.confidence) || claim.confidence < 0 || claim.confidence > 1) {
      throw new Error(`Claim confidence must be between 0 and 1: ${claim.claimId}`);
    }
  }
  const cells: CoverageCell[] = [];
  for (const topicId of input.topicIds) {
    for (const dimension of input.dimensions) {
      const matching = input.claims.filter((claim) => claim.topicId === topicId && claim.dimension === dimension);
      const uniqueSources = new Set(matching.map((claim) => claim.sourceId));
      const avgConfidence = matching.length ? matching.reduce((sum, claim) => sum + claim.confidence, 0) / matching.length : 0;
      const hasContradiction = matching.some((claim) => (claim.contradictsClaimIds?.length ?? 0) > 0);
      let status: CoverageCell['status'] = 'covered';
      if (!matching.length) status = 'missing';
      else if (hasContradiction) status = 'contradictory';
      else if (uniqueSources.size < thresholds.minSourcesForCovered || avgConfidence < thresholds.minConfidenceForCovered) status = 'thin';
      cells.push({ topicId, dimension, claimCount: matching.length, uniqueSourceCount: uniqueSources.size, avgConfidence, hasContradiction, status });
    }
  }
  return { corpusId: input.corpusId, snapshotId: input.snapshotId, dimensions: [...input.dimensions], cells, generatedAt: input.now ?? new Date().toISOString() };
}
