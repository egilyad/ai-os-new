import type { CoverageMatrixSummary, QuestionGrid } from '../../contracts/topic-research-system';
export function computeCoverageMatrix(grid: QuestionGrid): CoverageMatrixSummary {
  const totalQuestions = grid.nodes.length;
  const answeredQuestions = grid.nodes.filter((node) => node.epistemicStatus !== 'unresearched').length;
  const byDimension: Record<string, { total: number; answered: number; ratio: number }> = {};
  const knownUnknowns = new Set<string>();
  for (const dimension of grid.dimensions) byDimension[dimension] = { total: 0, answered: 0, ratio: 0 };
  for (const node of grid.nodes) {
    byDimension[node.dimension] ??= { total: 0, answered: 0, ratio: 0 };
    byDimension[node.dimension]!.total += 1;
    if (node.epistemicStatus !== 'unresearched') byDimension[node.dimension]!.answered += 1;
    for (const unknown of node.knownUnknowns ?? []) {
      const normalized = unknown.trim();
      if (normalized) knownUnknowns.add(normalized);
    }
  }
  for (const entry of Object.values(byDimension)) entry.ratio = entry.total ? entry.answered / entry.total : 0;
  return {
    totalQuestions, answeredQuestions,
    coverageRatio: totalQuestions ? answeredQuestions / totalQuestions : 0,
    byDimension, knownUnknowns: [...knownUnknowns],
  };
}
