import type { CoverageMap, GapKind, GapRecord, GapSeverity } from '../../contracts/kgd';
const SEVERITY_RANK: Record<GapSeverity, number> = { critical: 4, high: 3, medium: 2, low: 1 };
export function detectGapsFromCoverage(map: CoverageMap, now = new Date().toISOString()): GapRecord[] {
  const gaps: GapRecord[] = [];
  for (const cell of map.cells) {
    if (cell.status === 'covered') continue;
    let kind: GapKind; let severity: GapSeverity; let reason: string;
    if (cell.status === 'missing') {
      kind = 'missing_coverage'; severity = 'high'; reason = 'No verified claims found for this topic/dimension cell.';
    } else if (cell.status === 'contradictory') {
      kind = 'contradiction'; severity = 'critical'; reason = 'Conflicting claims detected across corpus sources.';
    } else if (cell.uniqueSourceCount < 2) {
      kind = 'single_source_bias'; severity = 'medium'; reason = 'Only one unique source supports this cell.';
    } else {
      kind = 'low_confidence'; severity = 'low'; reason = `Average claim confidence (${cell.avgConfidence.toFixed(2)}) is below threshold.`;
    }
    gaps.push({
      gapId: `gap:${map.corpusId}:${cell.topicId}:${cell.dimension}:${kind}`,
      corpusId: map.corpusId, topicId: cell.topicId, dimension: cell.dimension, kind, severity, reason,
      suggestedQuery: `${cell.topicId} ${cell.dimension} ${kind === 'contradiction' ? 'evidence comparison' : 'primary source'}`,
      status: 'open', createdAt: now,
    });
  }
  return gaps.sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]);
}
