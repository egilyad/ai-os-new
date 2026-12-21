import type { TopicResearchSessionRecord, TopicSourceReference } from '../../contracts/topic-research-persistence';
import type { CoverageDimension, CoverageMatrixSnapshot } from '../../contracts/topic-research-system';
import type { ContradictionCoverageSnapshot } from './contradiction-coverage-matrix';

export type ResearchFollowUpKind =
  | 'resolve_contradiction'
  | 'fill_coverage_gap'
  | 'refresh_stale_sources'
  | 'improve_source_independence'
  | 'investigate_known_unknown';

export interface ResearchFollowUpTask {
  readonly id: string;
  readonly kind: ResearchFollowUpKind;
  readonly profileNodeId: string;
  readonly questionIds: readonly string[];
  readonly contradictionIds: readonly string[];
  readonly sourceIds: readonly string[];
  readonly dimensions: readonly CoverageDimension[];
  readonly knownUnknown?: string;
  /** Deterministic heuristic in [0, 1], not a probability. */
  readonly priority: number;
  readonly explanation: string;
  readonly signals: readonly string[];
}

export interface ResearchFollowUpQueue {
  readonly id: string;
  readonly sessionId: string;
  readonly sessionRevision: number;
  readonly calculatedAt: string;
  readonly tasks: readonly ResearchFollowUpTask[];
}

const GAP_STATES = new Set(['gap', 'partial', 'unknown', 'conflicted', 'not_assessed']);
const DIMENSION_WEIGHT: Record<CoverageDimension, number> = {
  topic: 0.45, question: 0.75, evidence: 0.85, source: 0.8, depth: 0.55,
  perspective: 0.5, temporal: 0.7, implementation: 0.45, uncertainty: 0.9,
};
const clamp = (value: number): number => Math.max(0, Math.min(1, value));
const unique = (values: readonly string[]): string[] =>
  [...new Set(values.map(value => value.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
const taskId = (kind: ResearchFollowUpKind, profile: string, scope: readonly string[]): string =>
  `research-follow-up:v1:${kind}:${encodeURIComponent(profile)}:${scope.map(encodeURIComponent).join(',')}`;

/**
 * Produces a deterministic, reviewable queue from persisted research signals.
 * It never edits the grid, starts execution, promotes epistemic status or treats
 * multiple URLs in one origin cluster as independent corroboration.
 */
export function prioritizeResearchFollowUps(input: {
  readonly session: TopicResearchSessionRecord;
  readonly coverage: CoverageMatrixSnapshot;
  readonly contradictions: ContradictionCoverageSnapshot;
  readonly calculatedAt: string;
}): ResearchFollowUpQueue {
  const { session, coverage, contradictions, calculatedAt } = input;
  if (!Number.isFinite(Date.parse(calculatedAt))) throw new Error('Follow-up prioritizer requires a valid timestamp.');
  if (coverage.sessionId !== session.id || contradictions.sessionId !== session.id) {
    throw new Error('Follow-up snapshots must belong to the supplied session.');
  }
  if (contradictions.sessionRevision !== session.revision) {
    throw new Error('Contradiction coverage is stale for the supplied session revision.');
  }

  const tasks: ResearchFollowUpTask[] = [];
  const questionsByProfile = new Map<string, string[]>();
  for (const question of session.grid.nodes) {
    if (!question.profileNodeId) continue;
    const list = questionsByProfile.get(question.profileNodeId) ?? [];
    list.push(question.id);
    questionsByProfile.set(question.profileNodeId, list);
  }
  const sourceById = new Map(session.sources.map(source => [source.id, source]));
  const contradictionCells = new Map(contradictions.cells.map(cell => [cell.profileNodeId, cell]));

  for (const cell of contradictions.cells) {
    for (const id of unique(cell.openIds)) {
      tasks.push({
        id: taskId('resolve_contradiction', cell.profileNodeId, [id]),
        kind: 'resolve_contradiction', profileNodeId: cell.profileNodeId,
        questionIds: unique(cell.questionIds), contradictionIds: [id], sourceIds: [], dimensions: ['uncertainty'],
        priority: clamp(0.92 + Math.min(0.08, Math.max(0, cell.priority) * 0.08)),
        explanation: 'An unresolved contradiction remains open; gather discriminating evidence and review its resolution.',
        signals: ['open_contradiction'],
      });
    }
  }

  for (const cell of coverage.cells) {
    if (cell.dimension === 'temporal' && cell.state === 'stale') {
      const sourceIds = unique(cell.sourceRefIds).filter(id => sourceById.has(id));
      tasks.push({
        id: taskId('refresh_stale_sources', cell.profileNodeId, sourceIds.length ? sourceIds : cell.questionIds),
        kind: 'refresh_stale_sources', profileNodeId: cell.profileNodeId,
        questionIds: unique(cell.questionIds), contradictionIds: [], sourceIds, dimensions: ['temporal'],
        priority: 0.78, explanation: cell.explanation, signals: ['stale_temporal_coverage'],
      });
      continue;
    }
    if (cell.dimension === 'source' && (cell.state === 'partial' || cell.state === 'unknown' || cell.state === 'gap')) {
      const sources = unique(cell.sourceRefIds).map(id => sourceById.get(id)).filter((source): source is TopicSourceReference => Boolean(source));
      const knownClusters = unique(sources.flatMap(source => source.originClusterId ? [source.originClusterId] : []));
      const signal = knownClusters.length === 1 ? 'single_origin_cluster'
        : knownClusters.length === 0 && sources.length ? 'origin_cluster_unknown' : 'no_source_evidence';
      tasks.push({
        id: taskId('improve_source_independence', cell.profileNodeId, cell.questionIds),
        kind: 'improve_source_independence', profileNodeId: cell.profileNodeId,
        questionIds: unique(cell.questionIds), contradictionIds: [], sourceIds: unique(cell.sourceRefIds),
        dimensions: ['source'], priority: knownClusters.length === 1 ? 0.82 : 0.72,
        explanation: knownClusters.length === 1
          ? 'Only one source-origin cluster is represented; additional URLs from that same cluster do not establish independent corroboration.'
          : cell.explanation,
        signals: [signal],
      });
      continue;
    }
    if (GAP_STATES.has(cell.state) && cell.dimension !== 'temporal' && cell.dimension !== 'source') {
      tasks.push({
        id: taskId('fill_coverage_gap', cell.profileNodeId, [cell.dimension]),
        kind: 'fill_coverage_gap', profileNodeId: cell.profileNodeId,
        questionIds: unique(cell.questionIds.length ? cell.questionIds : questionsByProfile.get(cell.profileNodeId) ?? []),
        contradictionIds: unique(contradictionCells.get(cell.profileNodeId)?.openIds ?? []),
        sourceIds: unique(cell.sourceRefIds), dimensions: [cell.dimension],
        priority: clamp(DIMENSION_WEIGHT[cell.dimension] + (cell.state === 'conflicted' ? 0.08 : cell.state === 'gap' ? 0.05 : 0)),
        explanation: cell.explanation, signals: [`coverage_${cell.state}`, `dimension_${cell.dimension}`],
      });
    }
  }

  const profileByQuestion = new Map(session.grid.nodes.map(question => [question.id, question.profileNodeId]));
  for (const answer of session.answerRevisions) {
    const profileNodeId = profileByQuestion.get(answer.questionId);
    if (!profileNodeId) continue;
    for (const unknown of unique(answer.knownUnknowns)) {
      tasks.push({
        id: taskId('investigate_known_unknown', profileNodeId, [answer.questionId, unknown]),
        kind: 'investigate_known_unknown', profileNodeId, questionIds: [answer.questionId],
        contradictionIds: [], sourceIds: unique(answer.sourceRefIds), dimensions: ['uncertainty'],
        knownUnknown: unknown, priority: 0.68,
        explanation: `Explicitly recorded unknown: ${unknown}`,
        signals: ['explicit_known_unknown'],
      });
    }
  }

  const deduped = [...new Map(tasks.map(task => [task.id, task])).values()];
  deduped.sort((a, b) => b.priority - a.priority || a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id));
  return {
    id: `research-follow-up-queue:v1:${session.id}:r${session.revision}:c${coverage.cycleNumber}`,
    sessionId: session.id, sessionRevision: session.revision, calculatedAt, tasks: deduped,
  };
}
