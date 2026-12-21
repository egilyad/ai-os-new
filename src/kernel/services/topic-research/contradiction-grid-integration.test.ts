import { describe, expect, it, vi } from 'vitest';
import { acceptContradictionQuestions } from './contradiction-grid-integration';
import type { TopicResearchSessionRecord, TopicResearchSessionCommandService } from '../../contracts/topic-research-persistence';

const conflict = { id: 'conflict:c1', claimId: 'c1', status: 'open' as const,
  supporting: [{ sourceRefId: 's1', start: 0, end: 4 }],
  opposing: [{ sourceRefId: 's2', start: 1, end: 5 }], followUpQuestion: 'Compare sources.' };
const at = '2026-12-21T12:00:00.000Z';
function fixture(): TopicResearchSessionRecord {
  return { id: 'session', revision: 2, grid: { id: 'grid', topicTitle: 'T', nodes: [], dimensions: ['topic'], createdAt: at, updatedAt: at },
    answerRevisions: [{ contradictions: [conflict], unresolvedContradictionIds: [conflict.id] }] } as unknown as TopicResearchSessionRecord;
}
function commands(session: TopicResearchSessionRecord) {
  return { updateQuestionGrid: vi.fn(async () => session) } as unknown as TopicResearchSessionCommandService;
}
const input = { expectedRevision: 2, contradictionIds: [conflict.id], topicId: 'topic', at };
describe('contradiction grid integration', () => {
  it('submits only explicitly selected questions through the grid command', async () => {
    const session = fixture(), command = commands(session);
    await acceptContradictionQuestions(session, command, input);
    expect(command.updateQuestionGrid).toHaveBeenCalledOnce();
    const call = vi.mocked(command.updateQuestionGrid).mock.calls[0]![0];
    expect(call.expectedRevision).toBe(2);
    expect(call.grid.nodes[0]).toMatchObject({ text: 'Compare sources.', checkpointRequired: true, epistemicStatus: 'unresearched' });
    expect(session.grid.nodes).toHaveLength(0);
  });
  it('rejects stale, duplicate and unknown selections before writing', async () => {
    const session = fixture(), command = commands(session);
    for (const change of [{ expectedRevision: 1 }, { contradictionIds: [] }, { contradictionIds: ['missing'] }, { contradictionIds: [conflict.id, conflict.id] }]) {
      await expect(acceptContradictionQuestions(session, command, { ...input, ...change })).rejects.toThrow();
    }
    expect(command.updateQuestionGrid).not.toHaveBeenCalled();
  });
  it('rejects already integrated questions', async () => {
    const session = fixture(), command = commands(session);
    const id = 'resolution:topic:conflict%3Ac1';
    const duplicate = { ...session, grid: { ...session.grid, nodes: [{ id } as never] } };
    await expect(acceptContradictionQuestions(duplicate, command, input)).rejects.toThrow('already exists');
    expect(command.updateQuestionGrid).not.toHaveBeenCalled();
  });
});
