import type {
  TopicResearchSessionRecord,
  TopicResolutionHistoryEntry,
  TopicAnswerRevision,
  TopicSourceReference,
} from '../../contracts/topic-research-persistence';
import type { ResearchFollowUpQueue, ResearchFollowUpTask } from './research-follow-up-prioritizer';

export type ResearchFollowUpExecutionStatus = 'completed' | 'partial' | 'failed' | 'blocked' | 'skipped';

export interface ResearchFollowUpExecutionOutcome {
  readonly taskId: string;
  readonly status: ResearchFollowUpExecutionStatus;
  readonly answerRevisionIds?: readonly string[];
  readonly sourceIds?: readonly string[];
  readonly resolutionHistoryEntryIds?: readonly string[];
  readonly detail?: string;
}

export type ResearchFollowUpReviewDisposition = 'accepted' | 'needs_review' | 'rejected' | 'blocked' | 'skipped';

export interface ResearchFollowUpReviewEntry {
  readonly id: string;
  readonly taskId: string;
  readonly kind: ResearchFollowUpTask['kind'];
  readonly disposition: ResearchFollowUpReviewDisposition;
  readonly executionStatus: ResearchFollowUpExecutionStatus;
  readonly acceptedCriteria: readonly string[];
  readonly missingCriteria: readonly string[];
  readonly answerRevisionIds: readonly string[];
  readonly sourceIds: readonly string[];
  readonly resolutionHistoryEntryIds: readonly string[];
  readonly detail: string;
  readonly reviewedAt: string;
}

export interface ResearchFollowUpReviewHistory {
  readonly id: string;
  readonly sessionId: string;
  readonly sessionRevision: number;
  readonly queueId: string;
  readonly reviewedAt: string;
  readonly entries: readonly ResearchFollowUpReviewEntry[];
}

export interface ResearchFollowUpReviewResult {
  readonly history: ResearchFollowUpReviewHistory;
  readonly acceptedTaskIds: readonly string[];
  readonly needsReviewTaskIds: readonly string[];
  readonly rejectedTaskIds: readonly string[];
  readonly blockedTaskIds: readonly string[];
  readonly skippedTaskIds: readonly string[];
}

const unique = (values: readonly string[] = []): string[] =>
  [...new Set(values.map(value => value.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));

function latestResolution(history: readonly TopicResolutionHistoryEntry[], contradictionId: string) {
  // Append order is authoritative, matching the contradiction-state projection.
  return history.filter(entry => entry.contradictionId === contradictionId).at(-1);
}

function reviewTask(
  task: ResearchFollowUpTask,
  outcome: ResearchFollowUpExecutionOutcome,
  session: TopicResearchSessionRecord,
  queue: ResearchFollowUpQueue,
  reviewedAt: string,
  reviewId: string,
): ResearchFollowUpReviewEntry {
  const answers = new Map(session.answerRevisions.map(answer => [answer.id, answer]));
  const sources = new Map(session.sources.map(source => [source.id, source]));
  const history = session.resolutionHistory ?? [];
  const answerRevisionIds = unique(outcome.answerRevisionIds);
  const sourceIds = unique(outcome.sourceIds);
  const resolutionHistoryEntryIds = unique(outcome.resolutionHistoryEntryIds);
  const accepted: string[] = [];
  const missing: string[] = [];
  const require = (condition: boolean, criterion: string) => (condition ? accepted : missing).push(criterion);
  const validAnswers = answerRevisionIds.map(id => answers.get(id)).filter((item): item is TopicAnswerRevision => Boolean(item));
  const validSources = sourceIds.map(id => sources.get(id)).filter((item): item is TopicSourceReference => Boolean(item));
  const validSourceIds = new Set(validSources.map(source => source.id));
  const linkedAnswer = (answer: TopicAnswerRevision) =>
    answer.claimIds.length > 0 && answer.claimSourceLinks.some(link =>
      answer.claimIds.includes(link.claimId) && validSourceIds.has(link.sourceRefId));

  if (outcome.status === 'failed' || outcome.status === 'blocked' || outcome.status === 'skipped') {
    const disposition = outcome.status === 'failed' ? 'rejected' : outcome.status;
    return {
      id: reviewId, taskId: task.id, kind: task.kind, disposition,
      executionStatus: outcome.status, acceptedCriteria: [], missingCriteria: [],
      answerRevisionIds, sourceIds, resolutionHistoryEntryIds,
      detail: outcome.detail?.trim() || `Execution ended with status: ${outcome.status}.`, reviewedAt,
    };
  }

  require(answerRevisionIds.every(id => answers.has(id)), 'all_answer_revision_refs_exist');
  require(sourceIds.every(id => sources.has(id)), 'all_source_refs_exist');

  switch (task.kind) {
    case 'resolve_contradiction': {
      const selected = new Set(resolutionHistoryEntryIds);
      const reviewed = task.contradictionIds.map(id => latestResolution(history, id));
      require(task.contradictionIds.length > 0 && reviewed.every(entry => Boolean(entry && selected.has(entry.id)
        && entry.action === 'review' && entry.outcome !== 'unresolved')),
      'each_contradiction_has_an_explicit_non_unresolved_review');
      break;
    }
    case 'fill_coverage_gap':
    case 'investigate_known_unknown':
      require(validAnswers.some(linkedAnswer), 'at_least_one_answer_has_claims_linked_to_selected_sources');
      require(validAnswers.some(answer => task.questionIds.includes(answer.questionId)), 'answer_revision_matches_task_question');
      break;
    case 'refresh_stale_sources':
      require(validSources.length > 0 && validSources.every(source =>
        Date.parse(source.retrievedAt) > Date.parse(queue.calculatedAt)),
      'selected_sources_were_retrieved_after_queue_snapshot');
      break;
    case 'improve_source_independence': {
      const clusters = unique(validSources.flatMap(source => source.originClusterId ? [source.originClusterId] : []));
      require(clusters.length >= 2, 'at_least_two_distinct_source_origin_clusters');
      break;
    }
  }

  const disposition: ResearchFollowUpReviewDisposition = missing.length === 0 && outcome.status === 'completed'
    ? 'accepted' : 'needs_review';
  return {
    id: reviewId, taskId: task.id, kind: task.kind, disposition,
    executionStatus: outcome.status, acceptedCriteria: accepted, missingCriteria: missing,
    answerRevisionIds, sourceIds, resolutionHistoryEntryIds,
    detail: missing.length ? (outcome.detail?.trim() || 'Execution is not accepted; required evidence is missing or invalid.')
      : (outcome.detail?.trim() || 'All task-specific acceptance criteria are supported by session records.'),
    reviewedAt,
  };
}

/**
 * Deterministic, read-only acceptance review. Executor status is never sufficient
 * by itself: task-specific evidence must resolve against the supplied session.
 * The returned history is append-only data for a caller to persist explicitly.
 */
export function reviewResearchFollowUpBatch(input: {
  readonly session: TopicResearchSessionRecord;
  readonly queue: ResearchFollowUpQueue;
  readonly outcomes: readonly ResearchFollowUpExecutionOutcome[];
  readonly previousHistory?: ResearchFollowUpReviewHistory;
  readonly reviewedAt: string;
  readonly reviewId: string;
  /** Allows a newer session revision only when a caller has checkpointed task outcomes first. */
  readonly allowSessionRevisionAdvance?: boolean;
}): ResearchFollowUpReviewResult {
  if (!input || typeof input !== 'object') throw new Error('Follow-up review input is invalid.');
  const { session, queue, outcomes, reviewedAt, reviewId } = input;
  const nonEmpty = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
  const stringList = (value: unknown): value is readonly string[] =>
    Array.isArray(value) && value.every(nonEmpty);
  const taskKinds = ['resolve_contradiction', 'fill_coverage_gap', 'refresh_stale_sources',
    'improve_source_independence', 'investigate_known_unknown'];
  const dimensions = ['topic', 'question', 'evidence', 'source', 'depth',
    'perspective', 'temporal', 'implementation', 'uncertainty'];
  const statuses = ['completed', 'partial', 'failed', 'blocked', 'skipped'];
  const validTask = (task: unknown): boolean => {
    if (!task || typeof task !== 'object') return false;
    const item = task as ResearchFollowUpTask;
    return nonEmpty(item.id) && taskKinds.includes(item.kind) &&
      nonEmpty(item.profileNodeId) && stringList(item.questionIds) &&
      stringList(item.contradictionIds) && stringList(item.sourceIds) &&
      Array.isArray(item.dimensions) && item.dimensions.every(dimension => dimensions.includes(dimension)) &&
      Number.isFinite(item.priority) && item.priority >= 0 && item.priority <= 1 &&
      nonEmpty(item.explanation) && stringList(item.signals) &&
      (item.knownUnknown === undefined || typeof item.knownUnknown === 'string');
  };
  if (!session || typeof session !== 'object' || !nonEmpty(session.id) ||
      !Number.isSafeInteger(session.revision) || session.revision < 1 ||
      !Array.isArray(session.answerRevisions) || !Array.isArray(session.sources) ||
      (session.resolutionHistory !== undefined && !Array.isArray(session.resolutionHistory))) {
    throw new Error('Follow-up review session snapshot is invalid.');
  }
  if (!queue || typeof queue !== 'object' || !nonEmpty(queue.id) ||
      !nonEmpty(queue.sessionId) || !Number.isSafeInteger(queue.sessionRevision) ||
      queue.sessionRevision < 1 || !Number.isFinite(Date.parse(queue.calculatedAt)) ||
      !Array.isArray(queue.tasks) || queue.tasks.some(task => !validTask(task))) {
    throw new Error('Follow-up review queue snapshot is invalid.');
  }
  if (!Array.isArray(outcomes) || outcomes.some(outcome => !outcome || typeof outcome !== 'object' ||
      !nonEmpty(outcome.taskId) || !statuses.includes(outcome.status) ||
      (outcome.answerRevisionIds !== undefined && !stringList(outcome.answerRevisionIds)) ||
      (outcome.sourceIds !== undefined && !stringList(outcome.sourceIds)) ||
      (outcome.resolutionHistoryEntryIds !== undefined && !stringList(outcome.resolutionHistoryEntryIds)) ||
      (outcome.detail !== undefined && typeof outcome.detail !== 'string'))) {
    throw new Error('Follow-up review outcomes contain invalid task IDs, statuses, or evidence references.');
  }
  if (!Number.isFinite(Date.parse(reviewedAt))) throw new Error('Follow-up review requires a valid timestamp.');
  if (!nonEmpty(reviewId)) throw new Error('Follow-up review ID must be non-empty.');
  if (input.allowSessionRevisionAdvance !== undefined && typeof input.allowSessionRevisionAdvance !== 'boolean') {
    throw new Error('Follow-up review revision-advance flag must be boolean.');
  }
  if (queue.sessionId !== session.id || (input.allowSessionRevisionAdvance
      ? queue.sessionRevision > session.revision
      : queue.sessionRevision !== session.revision)) {
    throw new Error('Follow-up review rejected: queue/session revision mismatch.');
  }
  if (input.previousHistory) {
    const previous = input.previousHistory;
    if (!nonEmpty(previous.id) || !nonEmpty(previous.sessionId) ||
        !Number.isSafeInteger(previous.sessionRevision) || previous.sessionRevision < 1 ||
        !nonEmpty(previous.queueId) || !Number.isFinite(Date.parse(previous.reviewedAt)) ||
        !Array.isArray(previous.entries) || previous.entries.some(entry =>
          !entry || typeof entry !== 'object' || !nonEmpty(entry.id) || !nonEmpty(entry.taskId)) ||
        new Set(previous.entries.map(entry => entry.id)).size !== previous.entries.length) {
      throw new Error('Previous follow-up review history is malformed.');
    }
    if (previous.sessionId !== session.id || previous.sessionRevision !== session.revision ||
        previous.queueId !== queue.id) {
      throw new Error('Previous follow-up review history belongs to another session, revision or queue.');
    }
    if (previous.id === reviewId) throw new Error('Duplicate follow-up review ID.');
  }
  const tasks = new Map(queue.tasks.map(task => [task.id, task]));
  if (tasks.size !== queue.tasks.length) throw new Error('Follow-up queue contains duplicate task IDs.');
  const seen = new Set<string>();
  for (const outcome of outcomes) {
    if (seen.has(outcome.taskId)) throw new Error(`Duplicate execution outcome for task ${outcome.taskId}.`);
    if (!tasks.has(outcome.taskId)) throw new Error(`Unknown follow-up task: ${outcome.taskId}.`);
    seen.add(outcome.taskId);
  }
  const previousEntryIds = new Set((input.previousHistory?.entries ?? []).map(entry => entry.id));
  const entries = outcomes.map(outcome => {
    const id = `${reviewId}:${outcome.taskId}`;
    if (previousEntryIds.has(id)) throw new Error(`Duplicate follow-up review entry ID: ${id}.`);
    return reviewTask(tasks.get(outcome.taskId)!, outcome, session, queue, reviewedAt, id);
  });
  const history: ResearchFollowUpReviewHistory = {
    id: reviewId, sessionId: session.id, sessionRevision: session.revision,
    queueId: queue.id, reviewedAt,
    entries: [...(input.previousHistory?.entries ?? []), ...entries],
  };
  const ids = (disposition: ResearchFollowUpReviewDisposition) =>
    entries.filter(entry => entry.disposition === disposition).map(entry => entry.taskId).sort();
  return {
    history, acceptedTaskIds: ids('accepted'), needsReviewTaskIds: ids('needs_review'),
    rejectedTaskIds: ids('rejected'), blockedTaskIds: ids('blocked'), skippedTaskIds: ids('skipped'),
  };
}
