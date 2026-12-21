import type { TopicResearchSessionRecord } from '../../contracts/topic-research-persistence';
import type { CoverageEvidenceRecord } from '../../contracts/topic-research-system';
import { projectSessionContradictions } from './contradiction-state-projection';

/**
 * Projects immutable persisted answer/source records into the pure Coverage Matrix
 * input shape. Questions without a profileNodeId are intentionally excluded:
 * they do not belong to a profile-direction cell.
 */
export function buildCoverageEvidenceRecords(
  session: TopicResearchSessionRecord,
): readonly CoverageEvidenceRecord[] {
  const questions = new Map(session.grid.nodes.map((node) => [node.id, node]));
  const sources = new Map(session.sources.map((source) => [source.id, source]));
  const projectedStates = projectSessionContradictions(session);
  const stateById = new Map(projectedStates.map(state => [state.contradictionId, state]));

  return session.answerRevisions.flatMap((answer) => {
    const question = questions.get(answer.questionId);
    if (!question?.profileNodeId) return [];

    const answerSources = answer.sourceRefIds.map((sourceId) => {
      const source = sources.get(sourceId);
      if (!source) throw new Error(`Coverage evidence references missing source: ${sourceId}`);
      return {
        sourceId: source.id,
        ...(source.originClusterId ? { originClusterId: source.originClusterId } : {}),
        ...(source.publicationDate ? { publicationDate: source.publicationDate } : {}),
      };
    });

    return [{
      profileNodeId: question.profileNodeId,
      questionId: answer.questionId,
      epistemicStatus: answer.epistemicStatus,
      answerRevisionId: answer.id,
      claimIds: [...answer.claimIds],
      claimSourceLinks: answer.claimSourceLinks.map((link) => ({
        claimId: link.claimId, sourceId: link.sourceRefId,
      })),
      sources: answerSources,
      depthLevel: answer.depthLevel,
      perspectiveTags: [...answer.perspectiveTags],
      implementationEvidenceIds: [...answer.implementationEvidenceIds],
      knownUnknowns: [...answer.knownUnknowns],
      unresolvedContradictionIds: [...new Set([
        ...answer.unresolvedContradictionIds.filter(id => !stateById.has(id) || stateById.get(id)?.state === 'open'),
        ...(answer.contradictions ?? []).filter(conflict => stateById.get(conflict.id)?.state === 'open').map(conflict => conflict.id),
      ])],
      crossCheckRecorded: answer.crossCheckRecorded,
    }];
  });
}
