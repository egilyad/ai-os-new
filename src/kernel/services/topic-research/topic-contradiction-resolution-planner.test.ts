import { describe, expect, it } from 'vitest';
import { proposeContradictionQuestions } from './topic-contradiction-resolution-planner';
import type { TopicContradiction } from './topic-contradiction-detector';

const conflict: TopicContradiction = {
  id: 'conflict:c1', claimId: 'c1', status: 'open',
  supporting: [{ sourceRefId: 's1', start: 0, end: 4 }],
  opposing: [{ sourceRefId: 's2', start: 2, end: 6 }],
  followUpQuestion: 'Which source is applicable to this version?',
};

describe('contradiction resolution proposals', () => {
  it('creates stable, checkpointed unresearched questions without changing the conflict', () => {
    const before = JSON.stringify(conflict);
    const context = { topicId: 'topic:1', profileNodeId: 'p1' };
    const [proposal] = proposeContradictionQuestions([conflict], context);
    expect(proposal?.question).toMatchObject({
      id: 'resolution:topic%3A1:conflict%3Ac1', topicId: 'topic:1', profileNodeId: 'p1',
      epistemicStatus: 'unresearched', executionState: 'pending', disposition: 'none',
      checkpointRequired: true, dependsOn: [], text: conflict.followUpQuestion,
    });
    expect(proposal?.evidence).toEqual({ supporting: conflict.supporting, opposing: conflict.opposing });
    expect(proposeContradictionQuestions([conflict], context)).toEqual([proposal]);
    expect(JSON.stringify(conflict)).toBe(before);
  });
  it('rejects duplicate IDs, missing evidence and invalid priorities', () => {
    expect(() => proposeContradictionQuestions([conflict, conflict], { topicId: 't' })).toThrow();
    expect(() => proposeContradictionQuestions([{ ...conflict, opposing: [] }], { topicId: 't' })).toThrow();
    expect(() => proposeContradictionQuestions([conflict], { topicId: 't', priority: NaN })).toThrow();
    expect(() => proposeContradictionQuestions([conflict], { topicId: ' ' })).toThrow();
  });
  it('keeps topic namespaces distinct', () => {
    const a = proposeContradictionQuestions([conflict], { topicId: 'a' });
    const b = proposeContradictionQuestions([conflict], { topicId: 'b' });
    expect(a[0]?.question.id).not.toBe(b[0]?.question.id);
  });
});
