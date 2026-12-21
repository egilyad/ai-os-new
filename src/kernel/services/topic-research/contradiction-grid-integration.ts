import type { QuestionGrid } from '../../contracts/topic-research-system';
import type { TopicResearchSessionRecord, TopicResearchSessionCommandService } from '../../contracts/topic-research-persistence';
import { proposeContradictionQuestions } from './topic-contradiction-resolution-planner';

/** Explicit approval boundary. Reconstruct proposals from persisted evidence,
 * rather than trusting client-supplied question text. */
export async function acceptContradictionQuestions(
  session: TopicResearchSessionRecord,
  command: TopicResearchSessionCommandService,
  input: { readonly expectedRevision: number; readonly contradictionIds: readonly string[];
    readonly topicId: string; readonly profileNodeId?: string; readonly at: string },
): Promise<TopicResearchSessionRecord> {
  if (session.revision !== input.expectedRevision) throw new Error('Stale session revision.');
  if (!input.contradictionIds.length) throw new Error('Select at least one contradiction.');
  if (new Set(input.contradictionIds).size !== input.contradictionIds.length) throw new Error('Duplicate selection.');
  const wanted = new Set(input.contradictionIds);
  const found = new Map<string, NonNullable<typeof session.answerRevisions[number]['contradictions']>[number]>();
  for (const answer of session.answerRevisions) {
    for (const conflict of answer.contradictions ?? []) {
      if (!wanted.has(conflict.id) || !answer.unresolvedContradictionIds.includes(conflict.id)) continue;
      if (found.has(conflict.id)) throw new Error('Ambiguous contradiction ID: ' + conflict.id);
      found.set(conflict.id, conflict);
    }
  }
  const conflicts = input.contradictionIds.map(id => {
    const conflict = found.get(id);
    if (!conflict) throw new Error('Unknown or resolved contradiction: ' + id);
    return conflict;
  });
  const proposals = proposeContradictionQuestions(conflicts, input);
  const existing = new Set(session.grid.nodes.map(n => n.id));
  for (const proposal of proposals) {
    if (existing.has(proposal.question.id)) throw new Error('Question already exists: ' + proposal.question.id);
    existing.add(proposal.question.id);
  }
  const grid: QuestionGrid = { ...session.grid, updatedAt: input.at,
    nodes: [...session.grid.nodes, ...proposals.map(p => p.question)] };
  // The command service checks revision, session state, profile references and DAG.
  return command.updateQuestionGrid({ sessionId: session.id, expectedRevision: input.expectedRevision, grid, at: input.at });
}
