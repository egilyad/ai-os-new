import { describe, expect, it } from 'vitest';
import type { TopicResearchSessionRecord } from '../../contracts/topic-research-persistence';
import type { CoverageMatrixSnapshot } from '../../contracts/topic-research-system';
import type { ContradictionCoverageSnapshot } from './contradiction-coverage-matrix';
import type { ResearchFollowUpReviewHistory } from './research-follow-up-review';
import { buildResearchFollowUpCycle } from './research-follow-up-cycle';

const session = {
  id: 's1', revision: 3, status: 'ready',
  profile: { version: 1, nodes: [{ id: 'p1', title: 'Direction', tags: [] }] },
  grid: { nodes: [{
    id: 'q1', topicId: 't1', profileNodeId: 'p1', dimension: 'evidence', text: 'Research evidence',
    dependsOn: [], epistemicStatus: 'answered_unverified', executionState: 'pending',
    disposition: 'none', priority: 0.5,
  }] },
  answerRevisions: [], sources: [],
} as unknown as TopicResearchSessionRecord;
const coverage = {
  id: 'cov1', sessionId: 's1', cycleNumber: 2, profileVersion: 1, gridVersion: 1,
  calculationVersion: 1, calculatedAt: '2026-12-21T01:00:00Z',
  dimensions: ['evidence'], knownUnknowns: [],
  cells: [{
    id: 'evidence', profileNodeId: 'p1', dimension: 'evidence', state: 'gap',
    questionIds: ['q1'], answerRevisionIds: [], claimIds: [], sourceRefIds: [],
    explanation: 'No evidence', knownUnknowns: [],
  }],
} as unknown as CoverageMatrixSnapshot;
const contradictions = {
  id: 'conflicts', sessionId: 's1', sessionRevision: 3, calculatedAt: '2026-12-21T01:00:00Z',
  cells: [], totals: { open: 0, resolved: 0, scopeDifference: 0 },
} as ContradictionCoverageSnapshot;
const acceptedHistory: ResearchFollowUpReviewHistory = {
  id: 'review-1', sessionId: 's1', sessionRevision: 2, queueId: 'older-queue',
  reviewedAt: '2026-12-21T00:30:00Z',
  entries: [{
    id: 'review-1:gap', taskId: 'research-follow-up:v1:fill_coverage_gap:p1:evidence',
    kind: 'fill_coverage_gap', disposition: 'accepted', executionStatus: 'completed',
    acceptedCriteria: ['evidence_linked'], missingCriteria: [], answerRevisionIds: ['a1'],
    sourceIds: ['s1'], resolutionHistoryEntryIds: [], detail: 'Accepted in earlier cycle.',
    reviewedAt: '2026-12-21T00:30:00Z',
  }],
};

describe('research follow-up cycle', () => {
  it('composes prioritization, historical feedback and dependency planning', () => {
    const cycle = buildResearchFollowUpCycle({
      session, coverage, contradictions, reviewHistories: [acceptedHistory],
      calculatedAt: '2026-12-21T02:00:00Z', maxTasksPerWave: 4,
    });
    expect(cycle.freshQueue.tasks).toHaveLength(1);
    expect(cycle.feedback.retryTaskIds).toEqual(['research-follow-up:v1:fill_coverage_gap:p1:evidence']);
    expect(cycle.feedback.queue.tasks[0].signals).toContain('review_accepted_signal_persists');
    expect(cycle.plan.waves.flatMap(wave => wave.taskIds)).toEqual(cycle.feedback.queue.tasks.map(task => task.id));
    expect(cycle.plan.sessionRevision).toBe(session.revision);
  });

  it('rejects stale contradiction coverage before producing a plan', () => {
    expect(() => buildResearchFollowUpCycle({
      session, coverage, contradictions: { ...contradictions, sessionRevision: 2 },
      reviewHistories: [], calculatedAt: '2026-12-21T02:00:00Z',
    })).toThrow(/stale/);
  });
});
