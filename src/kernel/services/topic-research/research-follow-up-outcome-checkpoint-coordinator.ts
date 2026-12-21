import type {
  TopicResearchSessionRecord,
  TopicResearchSessionStore,
} from '../../contracts/topic-research-persistence';
import type { ResearchFollowUpExecutionDispatcher, ResearchFollowUpDispatchItem } from './research-follow-up-execution-dispatcher';
import type { ResearchFollowUpExecutionOutcome } from './research-follow-up-review';

export type ResearchFollowUpCheckpointStatus =
  | 'checkpointed'
  | 'already_checkpointed'
  | 'acknowledgement_pending'
  | 'not_checkpointable';

export interface ResearchFollowUpCheckpointResult {
  readonly taskId: string;
  readonly status: ResearchFollowUpCheckpointStatus;
  readonly sessionRevision?: number;
  readonly resultRef?: string;
  readonly detail?: string;
}

/**
 * Projects a durable executor result into the append-only Topic Research
 * session record, then acknowledges the operation journal under its fencing
 * token. The projection callback is deliberately explicit: this coordinator
 * does not invent answer/source/resolution records or promote epistemic status.
 */
export class ResearchFollowUpOutcomeCheckpointCoordinator {
  constructor(
    private readonly sessions: TopicResearchSessionStore,
    private readonly dispatcher: Pick<ResearchFollowUpExecutionDispatcher, 'acknowledge'>,
  ) {}

  async checkpoint(input: {
    readonly sessionId: string;
    readonly item: ResearchFollowUpDispatchItem;
    readonly at: string;
    readonly project: (
      session: TopicResearchSessionRecord,
      outcome: ResearchFollowUpExecutionOutcome,
    ) => TopicResearchSessionRecord;
  }): Promise<ResearchFollowUpCheckpointResult> {
    const sessionId = input.sessionId.trim();
    if (!sessionId || !Number.isFinite(Date.parse(input.at))) {
      throw new Error('Follow-up checkpoint requires a session ID and valid timestamp.');
    }
    const item = input.item;
    if (item.status !== 'result_ready' || !item.outcome || !item.ownerId
        || !Number.isInteger(item.fencingEpoch) || !item.operationKey.trim()) {
      return {
        taskId: item.taskId, status: 'not_checkpointable',
        detail: 'Only a durable result_ready item with ownership metadata can be checkpointed.',
      };
    }
    if (item.outcome.taskId !== item.taskId
        || !['completed', 'partial'].includes(item.outcome.status)) {
      return {
        taskId: item.taskId, status: 'not_checkpointable',
        detail: 'Only matching completed or partial outcomes can be projected into the session.',
      };
    }

    let session = await this.sessions.get(sessionId);
    if (!session) throw new Error(`Topic Research session not found: ${sessionId}`);
    const alreadyPresent = this.hasOutcomeReferences(session, item.outcome);
    let checkpointStatus: 'checkpointed' | 'already_checkpointed';
    if (alreadyPresent) {
      checkpointStatus = 'already_checkpointed';
    } else {
      const next = input.project(session, item.outcome);
      this.validateProjection(session, next, item.outcome, input.at);
      await this.sessions.saveCheckpoint(next, session.revision);
      session = next;
      checkpointStatus = 'checkpointed';
    }

    const resultRef = this.resultReference(session, item.outcome);
    const acknowledged = await this.dispatcher.acknowledge({
      operationKey: item.operationKey,
      ownerId: item.ownerId,
      fencingEpoch: item.fencingEpoch!,
      resultRef,
      at: input.at,
    });
    return {
      taskId: item.taskId,
      status: acknowledged ? checkpointStatus : 'acknowledgement_pending',
      sessionRevision: session.revision,
      resultRef,
      detail: acknowledged
        ? (checkpointStatus === 'already_checkpointed'
          ? 'Outcome references already exist in the session; journal acknowledgement completed.'
          : 'Outcome projected and saved before journal acknowledgement.')
        : 'Session checkpoint is durable, but journal ownership changed; retry acknowledgement through a newly reclaimed result_ready record.',
    };
  }

  private hasOutcomeReferences(
    session: TopicResearchSessionRecord,
    outcome: ResearchFollowUpExecutionOutcome,
  ): boolean {
    const answers = new Set(session.answerRevisions.map(item => item.id));
    const sources = new Set(session.sources.map(item => item.id));
    const resolutions = new Set((session.resolutionHistory ?? []).map(item => item.id));
    const answerIds = outcome.answerRevisionIds ?? [];
    const sourceIds = outcome.sourceIds ?? [];
    const resolutionIds = outcome.resolutionHistoryEntryIds ?? [];
    const all = [...answerIds, ...sourceIds, ...resolutionIds];
    return all.length > 0
      && answerIds.every(id => answers.has(id))
      && sourceIds.every(id => sources.has(id))
      && resolutionIds.every(id => resolutions.has(id));
  }

  private validateProjection(
    current: TopicResearchSessionRecord,
    next: TopicResearchSessionRecord,
    outcome: ResearchFollowUpExecutionOutcome,
    at: string,
  ): void {
    if (next.id !== current.id || next.revision !== current.revision + 1 || next.updatedAt !== at) {
      throw new Error('Follow-up projection must preserve session identity, increment revision once and use the checkpoint timestamp.');
    }
    if (JSON.stringify(next.profile) !== JSON.stringify(current.profile)
        || JSON.stringify(next.grid) !== JSON.stringify(current.grid)
        || next.status !== current.status
        || JSON.stringify(next.cycles) !== JSON.stringify(current.cycles)) {
      throw new Error('Follow-up outcome projection cannot rewrite profile, Question Grid, session status or cycle state.');
    }
    this.assertAppendOnly(current.answerRevisions, next.answerRevisions, 'answer revisions');
    this.assertAppendOnly(current.sources, next.sources, 'sources');
    this.assertAppendOnly(current.resolutionHistory ?? [], next.resolutionHistory ?? [], 'resolution history');
    if (!this.hasOutcomeReferences(next, outcome)) {
      throw new Error('Follow-up projection did not persist every answer, source and resolution reference returned by the executor.');
    }
  }

  private assertAppendOnly<T>(before: readonly T[], after: readonly T[], label: string): void {
    if (after.length < before.length
        || before.some((item, index) => JSON.stringify(item) !== JSON.stringify(after[index]))) {
      throw new Error(`Follow-up projection must preserve append-only ${label}.`);
    }
  }

  private resultReference(
    session: TopicResearchSessionRecord,
    outcome: ResearchFollowUpExecutionOutcome,
  ): string {
    const refs = [
      ...(outcome.answerRevisionIds ?? []).map(id => `answer:${encodeURIComponent(id)}`),
      ...(outcome.sourceIds ?? []).map(id => `source:${encodeURIComponent(id)}`),
      ...(outcome.resolutionHistoryEntryIds ?? []).map(id => `resolution:${encodeURIComponent(id)}`),
    ].sort();
    if (!refs.length) throw new Error('A checkpointable follow-up outcome must reference at least one durable record.');
    return `topic-research-session:${encodeURIComponent(session.id)}:${refs.join('|')}`;
  }
}
