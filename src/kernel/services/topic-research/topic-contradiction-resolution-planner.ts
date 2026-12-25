import type { QuestionNode } from '../../contracts/topic-research-system';
import type { TopicContradiction } from './topic-contradiction-detector';

export interface ContradictionResolutionProposal {
  readonly contradictionId: string;
  readonly claimId: string;
  readonly question: QuestionNode;
  readonly evidence: Pick<TopicContradiction, 'supporting' | 'opposing'>;
}

/** Proposals only: no grid mutation, execution, or epistemic promotion. */
export function proposeContradictionQuestions(
  conflicts: readonly TopicContradiction[],
  context: { readonly topicId: string; readonly profileNodeId?: string; readonly priority?: number },
): readonly ContradictionResolutionProposal[] {
  const priority = context.priority ?? 0.8;
  if (!context.topicId.trim()) throw new Error('Topic ID is required.');
  if (!Number.isFinite(priority) || priority < 0 || priority > 1) throw new Error('Invalid priority.');
  const seen = new Set<string>();
  return conflicts.map(conflict => {
    if (!conflict.id.trim() || seen.has(conflict.id)) throw new Error('Invalid or duplicate contradiction ID.');
    if (!conflict.supporting.length || !conflict.opposing.length) throw new Error('Both evidence sides are required.');
    seen.add(conflict.id);
    return {
      contradictionId: conflict.id,
      claimId: conflict.claimId,
      evidence: { supporting: conflict.supporting, opposing: conflict.opposing },
      question: {
        id: 'resolution:' + encodeURIComponent(context.topicId) + ':' + encodeURIComponent(conflict.id),
        topicId: context.topicId,
        ...(context.profileNodeId ? { profileNodeId: context.profileNodeId } : {}),
        dimension: 'uncertainty',
        text: conflict.followUpQuestion,
        dependsOn: [],
        epistemicStatus: 'unresearched',
        executionState: 'pending',
        disposition: 'none',
        priority,
        checkpointRequired: true,
      },
    };
  });
}
