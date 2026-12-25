import { describe, expect, it } from 'vitest';
import type { TopicResearchSessionRecord } from '../../contracts/topic-research-persistence';
import type { ResearchFollowUpQueue, ResearchFollowUpTask } from './research-follow-up-prioritizer';
import { reviewResearchFollowUpBatch } from './research-follow-up-review';

const task = (id: string, kind: ResearchFollowUpTask['kind'], extra: Partial<ResearchFollowUpTask> = {}): ResearchFollowUpTask => ({
  id, kind, profileNodeId: 'p1', questionIds: ['q1'], contradictionIds: [], sourceIds: [],
  dimensions: ['evidence'], priority: 0.8, explanation: id, signals: [], ...extra,
});
const queue: ResearchFollowUpQueue = {
  id: 'queue-1', sessionId: 's1', sessionRevision: 4, calculatedAt: '2026-12-20T00:00:00Z',
  tasks: [
    task('gap', 'fill_coverage_gap'),
    task('independence', 'improve_source_independence'),
    task('refresh', 'refresh_stale_sources'),
    task('conflict', 'resolve_contradiction', { contradictionIds: ['c1'] }),
    task('unknown', 'investigate_known_unknown'),
  ],
};
const session = {
  id: 's1', revision: 4, status: 'ready', updatedAt: '2026-12-20T00:00:00Z',
  grid: { nodes: [] }, profile: { version: 1, nodes: [] },
  answerRevisions: [{
    id: 'a1', questionId: 'q1', claimIds: ['claim-1'],
    claimSourceLinks: [{ claimId: 'claim-1', sourceRefId: 's1' }],
    sourceRefIds: ['s1'], knownUnknowns: ['mobile'], createdAt: '2026-12-21T01:00:00Z',
  }],
  sources: [
    { id: 's1', uri: 'https://one.example/a', title: 'A', originClusterId: 'origin-a', retrievedAt: '2026-12-21T01:00:00Z' },
    { id: 's2', uri: 'https://one.example/b', title: 'B', originClusterId: 'origin-a', retrievedAt: '2026-12-21T02:00:00Z' },
    { id: 's3', uri: 'https://two.example/a', title: 'C', originClusterId: 'origin-b', retrievedAt: '2026-12-21T03:00:00Z' },
  ],
  resolutionHistory: [{
    id: 'rh1', contradictionId: 'c1', action: 'review', outcome: 'resolved',
    reason: 'Discriminating evidence', reviewedBy: 'reviewer', at: '2026-12-21T04:00:00Z',
    followUpClaimId: 'claim-2', evidenceRefs: [{ sourceRefId: 's3', start: 0, end: 10 }],
  }],
} as unknown as TopicResearchSessionRecord;
const reviewedAt = '2026-12-21T05:00:00Z';

describe('research follow-up review', () => {
  it('accepts completed work only when task-specific evidence is present', () => {
    const result = reviewResearchFollowUpBatch({
      session, queue, reviewedAt, reviewId: 'review-1',
      outcomes: [
        { taskId: 'gap', status: 'completed', answerRevisionIds: ['a1'], sourceIds: ['s1'] },
        { taskId: 'independence', status: 'completed', sourceIds: ['s1', 's3'] },
        { taskId: 'refresh', status: 'completed', sourceIds: ['s1', 's2'] },
        { taskId: 'conflict', status: 'completed', resolutionHistoryEntryIds: ['rh1'] },
        { taskId: 'unknown', status: 'completed', answerRevisionIds: ['a1'], sourceIds: ['s1'] },
      ],
    });
    expect(result.acceptedTaskIds).toEqual(['conflict', 'gap', 'independence', 'refresh', 'unknown']);
    expect(result.needsReviewTaskIds).toEqual([]);
  });

  it('does not trust executor completion without evidence and rejects same-origin URL inflation', () => {
    const result = reviewResearchFollowUpBatch({
      session, queue, reviewedAt, reviewId: 'review-2',
      outcomes: [
        { taskId: 'gap', status: 'completed' },
        { taskId: 'independence', status: 'completed', sourceIds: ['s1', 's2'] },
      ],
    });
    expect(result.needsReviewTaskIds).toEqual(['gap', 'independence']);
    expect(result.history.entries[0].missingCriteria).toContain('at_least_one_answer_has_claims_linked_to_selected_sources');
    expect(result.history.entries[1].missingCriteria).toContain('at_least_two_distinct_source_origin_clusters');
  });

  it('does not accept an unresolved contradiction or alter the underlying resolution history', () => {
    const unresolved = {
      ...session,
      resolutionHistory: [{ ...session.resolutionHistory![0], id: 'rh2', outcome: 'unresolved' }],
    } as unknown as TopicResearchSessionRecord;
    const result = reviewResearchFollowUpBatch({
      session: unresolved, queue, reviewedAt, reviewId: 'review-3',
      outcomes: [{ taskId: 'conflict', status: 'completed', resolutionHistoryEntryIds: ['rh2'] }],
    });
    expect(result.needsReviewTaskIds).toEqual(['conflict']);
    expect(unresolved.resolutionHistory?.[0].outcome).toBe('unresolved');
  });

  it('uses append order, not timestamps, when checking the latest contradiction decision', () => {
    const appendedReopen = {
      ...session,
      resolutionHistory: [
        ...session.resolutionHistory!,
        { id: 'rh-reopen', contradictionId: 'c1', action: 'reopen', outcome: 'unresolved',
          reason: 'New evidence needed', reviewedBy: 'reviewer', at: '2026-12-21T03:00:00Z', evidenceRefs: [] },
      ],
    } as unknown as TopicResearchSessionRecord;
    const result = reviewResearchFollowUpBatch({
      session: appendedReopen, queue, reviewedAt, reviewId: 'review-reopen',
      outcomes: [{ taskId: 'conflict', status: 'completed', resolutionHistoryEntryIds: ['rh1'] }],
    });
    expect(result.needsReviewTaskIds).toEqual(['conflict']);
  });

  it('keeps failure, blocked and skipped outcomes distinct', () => {
    const result = reviewResearchFollowUpBatch({
      session, queue, reviewedAt, reviewId: 'review-4',
      outcomes: [
        { taskId: 'gap', status: 'failed' },
        { taskId: 'independence', status: 'blocked' },
        { taskId: 'refresh', status: 'skipped' },
      ],
    });
    expect(result.rejectedTaskIds).toEqual(['gap']);
    expect(result.blockedTaskIds).toEqual(['independence']);
    expect(result.skippedTaskIds).toEqual(['refresh']);
  });

  it('rejects malformed prior history and generated entry ID collisions', () => {
    const first = reviewResearchFollowUpBatch({
      session, queue, reviewedAt, reviewId: 'review-5',
      outcomes: [{ taskId: 'gap', status: 'partial' }],
    }).history;
    expect(() => reviewResearchFollowUpBatch({
      session, queue, reviewedAt, reviewId: 'review-7',
      previousHistory: { ...first, entries: [null] } as never,
      outcomes: [],
    })).toThrow(/Previous follow-up review history is malformed/);

    expect(() => reviewResearchFollowUpBatch({
      session, queue, reviewedAt, reviewId: 'review-7-duplicate-ids',
      previousHistory: { ...first, entries: [first.entries[0], first.entries[0]] },
      outcomes: [],
    })).toThrow(/Previous follow-up review history is malformed/);

    const previous = reviewResearchFollowUpBatch({
      session, queue, reviewedAt, reviewId: 'review-6',
      outcomes: [{ taskId: 'gap', status: 'partial' }],
    }).history;
    expect(() => reviewResearchFollowUpBatch({
      session, queue, reviewedAt: '2026-12-21T06:00:00Z', reviewId: 'review-6-next',
      previousHistory: { ...previous, entries: [
        ...previous.entries, { ...previous.entries[0], id: 'review-6-next:gap' },
      ] },
      outcomes: [{ taskId: 'gap', status: 'completed' }],
    })).toThrow(/Duplicate follow-up review entry ID/);
  });

  it('rejects malformed runtime outcomes and queue snapshots before reviewing', () => {
    const malformedStatus = [{ taskId: 'gap', status: 'unknown' }];
    expect(() => reviewResearchFollowUpBatch({
      session, queue, reviewedAt, reviewId: 'bad-status',
      outcomes: malformedStatus as never,
    })).toThrow(/invalid task IDs, statuses, or evidence references/);

    const malformedEvidence = [{ taskId: 'gap', status: 'completed', sourceIds: [42] }];
    expect(() => reviewResearchFollowUpBatch({
      session, queue, reviewedAt, reviewId: 'bad-evidence',
      outcomes: malformedEvidence as never,
    })).toThrow(/invalid task IDs, statuses, or evidence references/);

    expect(() => reviewResearchFollowUpBatch({
      session, queue: { ...queue, tasks: [{ ...queue.tasks[0], kind: 'unknown' }] } as never,
      reviewedAt, reviewId: 'bad-task-kind', outcomes: [],
    })).toThrow(/queue snapshot is invalid/);

    expect(() => reviewResearchFollowUpBatch({
      session, queue: { ...queue, tasks: [{ ...queue.tasks[0], questionIds: undefined }] } as never,
      reviewedAt, reviewId: 'bad-task-fields', outcomes: [],
    })).toThrow(/queue snapshot is invalid/);
  });

  it('preserves prior review entries and rejects stale sessions and duplicate outcomes', () => {
    const first = reviewResearchFollowUpBatch({
      session, queue, reviewedAt, reviewId: 'review-5',
      outcomes: [{ taskId: 'gap', status: 'partial' }],
    });
    const second = reviewResearchFollowUpBatch({
      session, queue, reviewedAt: '2026-12-21T06:00:00Z', reviewId: 'review-6',
      previousHistory: first.history, outcomes: [{ taskId: 'refresh', status: 'partial' }],
    });
    expect(second.history.entries.map(entry => entry.id)).toEqual(['review-5:gap', 'review-6:refresh']);
    expect(() => reviewResearchFollowUpBatch({
      session: { ...session, revision: 5 } as TopicResearchSessionRecord,
      queue, reviewedAt, reviewId: 'stale', outcomes: [],
    })).toThrow(/revision mismatch/);
    expect(() => reviewResearchFollowUpBatch({
      session, queue, reviewedAt, reviewId: 'duplicate',
      outcomes: [{ taskId: 'gap', status: 'partial' }, { taskId: 'gap', status: 'completed' }],
    })).toThrow(/Duplicate execution outcome/);
  });
});
