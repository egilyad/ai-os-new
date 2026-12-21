import type {
  TopicResearchSessionRecord,
  TopicResearchSessionStore,
} from '../../contracts/topic-research-persistence';
import type { ResearchFollowUpPersistence } from '../../contracts/topic-research-follow-up-persistence';
import type { ResearchFollowUpQueue } from './research-follow-up-prioritizer';
import {
  reviewResearchFollowUpBatch,
  type ResearchFollowUpExecutionOutcome,
  type ResearchFollowUpReviewDisposition,
  type ResearchFollowUpReviewHistory,
  type ResearchFollowUpReviewResult,
} from './research-follow-up-review';

function unique(values: readonly string[] = []): string[] {
  return [...new Set(values.map(value => value.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

function resultFromHistory(history: ResearchFollowUpReviewHistory): ResearchFollowUpReviewResult {
  const ids = (disposition: ResearchFollowUpReviewDisposition) =>
    history.entries.filter(entry => entry.disposition === disposition).map(entry => entry.taskId).sort();
  return {
    history,
    acceptedTaskIds: ids('accepted'),
    needsReviewTaskIds: ids('needs_review'),
    rejectedTaskIds: ids('rejected'),
    blockedTaskIds: ids('blocked'),
    skippedTaskIds: ids('skipped'),
  };
}

function assertSameSubmission(
  existing: ResearchFollowUpReviewHistory,
  queue: ResearchFollowUpQueue,
  outcomes: readonly ResearchFollowUpExecutionOutcome[],
  reviewedAt: string,
): void {
  if (existing.queueId !== queue.id || existing.reviewedAt !== reviewedAt) {
    throw new Error('Follow-up review ID collision: the persisted review belongs to another submission.');
  }
  const expected = [...outcomes].sort((a, b) => a.taskId.localeCompare(b.taskId));
  const actual = [...existing.entries].sort((a, b) => a.taskId.localeCompare(b.taskId));
  if (expected.length !== actual.length || expected.some((outcome, index) => {
    const entry = actual[index];
    return !entry || outcome.taskId !== entry.taskId || outcome.status !== entry.executionStatus
      || JSON.stringify(unique(outcome.answerRevisionIds)) !== JSON.stringify(entry.answerRevisionIds)
      || JSON.stringify(unique(outcome.sourceIds)) !== JSON.stringify(entry.sourceIds)
      || JSON.stringify(unique(outcome.resolutionHistoryEntryIds)) !== JSON.stringify(entry.resolutionHistoryEntryIds)
      || (Boolean(outcome.detail?.trim()) && outcome.detail!.trim() !== entry.detail);
  })) {
    throw new Error('Follow-up review ID collision: the persisted review contains different outcomes.');
  }
}

/**
 * Reviews only durable session evidence and appends the resulting immutable
 * batch. A queue may predate the session revision because checkpointing the
 * dispatched outcomes necessarily advances that revision.
 */
export class ResearchFollowUpReviewCoordinator {
  constructor(
    private readonly sessions: TopicResearchSessionStore,
    private readonly persistence: ResearchFollowUpPersistence,
  ) {}

  async listHistories(sessionId: string): Promise<readonly ResearchFollowUpReviewHistory[]> {
    const id = sessionId.trim();
    if (!id) throw new Error('Follow-up review history lookup requires a session ID.');
    return this.persistence.listReviewHistories(id);
  }

  async review(input: {
    readonly sessionId: string;
    readonly queue: ResearchFollowUpQueue;
    readonly outcomes: readonly ResearchFollowUpExecutionOutcome[];
    readonly reviewedAt: string;
    readonly reviewId: string;
  }): Promise<ResearchFollowUpReviewResult> {
    const sessionId = input.sessionId.trim();
    if (!sessionId || input.queue.sessionId !== sessionId || !input.reviewId.trim()
        || !Number.isFinite(Date.parse(input.reviewedAt))) {
      throw new Error('Follow-up review coordinator requires matching session/queue IDs, a review ID and valid timestamp.');
    }

    const session = await this.sessions.get(sessionId);
    if (!session) throw new Error(`Topic Research session not found: ${sessionId}`);
    if (input.queue.sessionRevision > session.revision) {
      throw new Error('Follow-up review rejected: queue belongs to a future session revision.');
    }

    const existing = (await this.persistence.listReviewHistories(sessionId))
      .find(history => history.id === input.reviewId);
    if (existing) {
      assertSameSubmission(existing, input.queue, input.outcomes, input.reviewedAt);
      return resultFromHistory(existing);
    }

    const answerIds = new Set(session.answerRevisions.map(item => item.id));
    const sourceIds = new Set(session.sources.map(item => item.id));
    const resolutionIds = new Set((session.resolutionHistory ?? []).map(item => item.id));
    for (const outcome of input.outcomes) {
      if (outcome.status !== 'completed' && outcome.status !== 'partial') continue;
      const refs = [
        ...(outcome.answerRevisionIds ?? []),
        ...(outcome.sourceIds ?? []),
        ...(outcome.resolutionHistoryEntryIds ?? []),
      ];
      if (!refs.length) {
        throw new Error(`Follow-up outcome ${outcome.taskId} has not been checkpointed into the session.`);
      }
      if (!(outcome.answerRevisionIds ?? []).every(id => answerIds.has(id))
          || !(outcome.sourceIds ?? []).every(id => sourceIds.has(id))
          || !(outcome.resolutionHistoryEntryIds ?? []).every(id => resolutionIds.has(id))) {
        throw new Error(`Follow-up outcome ${outcome.taskId} references evidence that is not checkpointed in the session.`);
      }
    }

    const result = reviewResearchFollowUpBatch({
      session,
      queue: input.queue,
      outcomes: input.outcomes,
      reviewedAt: input.reviewedAt,
      reviewId: input.reviewId,
      allowSessionRevisionAdvance: true,
    });
    await this.persistence.appendReviewHistory(result.history);
    return result;
  }
}
