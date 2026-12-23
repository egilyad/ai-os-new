import type {
  TopicResearchOperationJournal,
  TopicResearchSessionStore,
} from '../../contracts/topic-research-persistence';
import type { ResearchFollowUpPlan } from './research-follow-up-planner';
import type {
  ResearchFollowUpQueue,
  ResearchFollowUpTask,
} from './research-follow-up-prioritizer';
import type { ResearchFollowUpExecutionOutcome } from './research-follow-up-review';

export type ResearchFollowUpDispatchStatus =
  | 'result_ready'
  | 'completed'
  | 'busy'
  | 'failed'
  | 'blocked';

export interface ResearchFollowUpDispatchItem {
  readonly taskId: string;
  readonly status: ResearchFollowUpDispatchStatus;
  readonly operationKey: string;
  readonly ownerId?: string;
  readonly fencingEpoch?: number;
  readonly outcome?: ResearchFollowUpExecutionOutcome;
  readonly detail?: string;
}

export interface ResearchFollowUpDispatchResult {
  readonly sessionId: string;
  readonly planId: string;
  readonly waveIndex: number;
  readonly items: readonly ResearchFollowUpDispatchItem[];
}

/**
 * Runs one explicitly selected follow-up wave through a caller-supplied task
 * executor. The journal owns idempotency/fencing; result_ready is an intentional
 * hand-off state so the caller can checkpoint the outcome before acknowledge().
 *
 * This service never starts work during recovery, mutates the Grid, or assumes
 * that an executor's "completed" result has already been projected into session
 * evidence. Call acknowledge() only after that projection is durable.
 */
export class ResearchFollowUpExecutionDispatcher {
  constructor(
    private readonly sessions: TopicResearchSessionStore,
    private readonly journal: TopicResearchOperationJournal,
  ) {}

  private operationKey(sessionId: string, cycleNumber: number, planId: string, taskId: string): string {
    return `trs:follow-up:v1:${sessionId}:c${cycleNumber}:p${encodeURIComponent(planId)}:t${encodeURIComponent(taskId)}`;
  }

  async dispatchWave(input: {
    readonly sessionId: string;
    readonly ownerId: string;
    readonly at: string;
    readonly staleBefore: string;
    readonly queue: ResearchFollowUpQueue;
    readonly plan: ResearchFollowUpPlan;
    readonly waveIndex: number;
    readonly maxAttempts?: number;
    readonly execute: (task: ResearchFollowUpTask, idempotencyKey: string) => Promise<ResearchFollowUpExecutionOutcome>;
  }): Promise<ResearchFollowUpDispatchResult> {
    const sessionId = input.sessionId.trim();
    const ownerId = input.ownerId.trim();
    if (!sessionId || !ownerId) throw new Error('Follow-up dispatch requires session and owner IDs.');
    if (!Number.isFinite(Date.parse(input.at)) || !Number.isFinite(Date.parse(input.staleBefore))) {
      throw new Error('Follow-up dispatch requires valid timestamps.');
    }
    if (Date.parse(input.staleBefore) > Date.parse(input.at)) {
      throw new Error('Follow-up staleBefore cannot be later than dispatch time.');
    }
    if (input.queue.sessionId !== sessionId || input.plan.sessionId !== sessionId
        || input.queue.sessionRevision !== input.plan.sessionRevision
        || input.plan.queueId !== input.queue.id) {
      throw new Error('Follow-up dispatch rejected: queue, plan and session identity do not match.');
    }
    if (!Number.isInteger(input.waveIndex) || input.waveIndex < 0) {
      throw new Error('Follow-up waveIndex must be a non-negative integer.');
    }
    const wave = input.plan.waves[input.waveIndex];
    if (!wave) throw new Error(`Follow-up plan has no wave at index ${input.waveIndex}.`);

    const maxAttempts = input.maxAttempts ?? 3;
    if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 20) {
      throw new Error('Follow-up maxAttempts must be an integer between 1 and 20.');
    }
    const session = await this.sessions.get(sessionId);
    if (!session) throw new Error(`Topic Research session not found: ${sessionId}`);
    if (session.revision !== input.plan.sessionRevision) {
      throw new Error('Follow-up dispatch rejected: plan is stale for the live session revision.');
    }
    if (session.status === 'running' || session.status === 'completed' || session.status === 'failed') {
      throw new Error('Follow-up dispatch requires a non-running, non-terminal Topic Research session.');
    }

    const taskById = new Map(input.queue.tasks.map(task => [task.id, task]));
    if (taskById.size !== input.queue.tasks.length) throw new Error('Follow-up queue contains duplicate task IDs.');
    const waveTasks = wave.taskIds.map(id => {
      const task = taskById.get(id);
      if (!task) throw new Error(`Follow-up plan references unknown task: ${id}`);
      return task;
    });
    const cycleNumber = Math.max(0, ...session.cycles.map(cycle => cycle.cycleNumber));
    const records = await this.journal.listBySession(sessionId);

    const dependencies = new Map(input.plan.dependencies.map(item => [item.taskId, item.dependsOnTaskIds]));
    const items: ResearchFollowUpDispatchItem[] = [];

    for (const task of waveTasks) {
      const priorTaskRecords = records.filter(record => record.cycleNumber === cycleNumber && record.questionId === task.id);
      const priorAttempts = priorTaskRecords.reduce((total, record) => total + record.attempts, 0);
      const latestPrior = [...priorTaskRecords].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
        || b.idempotencyKey.localeCompare(a.idempotencyKey))[0];
      const key = this.operationKey(sessionId, cycleNumber, input.plan.id, task.id);
      if (priorAttempts >= maxAttempts) {
        items.push({ taskId: task.id, status: 'blocked', operationKey: key,
          detail: `Retry limit reached (${priorAttempts}/${maxAttempts}) for this task in the current cycle.` });
        continue;
      }
      if (latestPrior?.status === 'failed' && latestPrior.retryable !== true) {
        items.push({ taskId: task.id, status: 'blocked', operationKey: key,
          detail: 'The latest journal failure is not explicitly retryable.' });
        continue;
      }
      const dependencyIds = dependencies.get(task.id) ?? [];
      const incompleteDependency = dependencyIds.find(dependencyId => {
        // A checkpoint may advance the session revision and cause the caller to
        // rebuild the plan. Dependency completion belongs to the session cycle,
        // not to a particular immutable plan snapshot.
        return !records.some(record => record.cycleNumber === cycleNumber
          && record.questionId === dependencyId && record.status === 'completed');
      });
      if (incompleteDependency) {
        items.push({
          taskId: task.id, status: 'blocked', operationKey: key,
          detail: `Prerequisite follow-up task ${incompleteDependency} has not been durably acknowledged.`,
        });
        continue;
      }

      const requestHash = stableHash({
        planId: input.plan.id, queueId: input.queue.id, task,
        sessionRevision: session.revision,
      });
      const acquired = await this.journal.acquire<ResearchFollowUpExecutionOutcome>({
        idempotencyKey: key, sessionId, cycleNumber, questionId: task.id,
        requestHash, ownerId, at: input.at, staleBefore: input.staleBefore,
      });
      if (acquired.kind === 'completed') {
        items.push({
          taskId: task.id, status: 'completed', operationKey: key,
          ownerId: acquired.record.ownerId, fencingEpoch: acquired.record.fencingEpoch,
          outcome: acquired.record.result,
        });
        continue;
      }
      if (acquired.kind === 'busy') {
        items.push({ taskId: task.id, status: 'busy', operationKey: key, detail: 'Another live dispatcher owns this task.' });
        continue;
      }
      if (acquired.kind === 'failed') {
        items.push({
          taskId: task.id, status: 'failed', operationKey: key,
          detail: acquired.record.error ?? 'A non-retryable journal failure blocks this task.',
        });
        continue;
      }
      if (acquired.kind === 'result_ready') {
        items.push({
          taskId: task.id, status: 'result_ready', operationKey: key,
          ownerId: acquired.record.ownerId, fencingEpoch: acquired.record.fencingEpoch,
          outcome: acquired.record.result,
          detail: 'Recovered a durable result; checkpoint it before acknowledge().',
        });
        continue;
      }

      try {
        const outcome = await input.execute(task, key);
        if (outcome.taskId !== task.id) throw new Error('Follow-up executor returned an outcome for a different task.');
        if (outcome.status === 'failed') {
          const message = outcome.detail?.trim() || 'Follow-up task execution failed.';
          await this.journal.fail(key, ownerId, acquired.record.fencingEpoch, message, true, input.at);
          items.push({
            taskId: task.id, status: 'failed', operationKey: key,
            ownerId, fencingEpoch: acquired.record.fencingEpoch, outcome, detail: message,
          });
          continue;
        }
        const saved = await this.journal.saveResult(
          key, ownerId, acquired.record.fencingEpoch, outcome, input.at,
        );
        if (!saved) {
          items.push({
            taskId: task.id, status: 'busy', operationKey: key,
            detail: 'Journal ownership was lost before the result could be persisted.',
          });
          continue;
        }
        items.push({
          taskId: task.id, status: 'result_ready', operationKey: key,
          ownerId, fencingEpoch: acquired.record.fencingEpoch, outcome,
          detail: 'Result is durable; checkpoint it before acknowledge().',
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await this.journal.fail(key, ownerId, acquired.record.fencingEpoch, message, true, input.at);
        items.push({
          taskId: task.id, status: 'failed', operationKey: key,
          ownerId, fencingEpoch: acquired.record.fencingEpoch, detail: message,
        });
      }
    }

    return { sessionId, planId: input.plan.id, waveIndex: input.waveIndex, items };
  }

  /** Mark a result complete only after its session/evidence checkpoint is durable. */
  async acknowledge(input: {
    readonly operationKey: string;
    readonly ownerId: string;
    readonly fencingEpoch: number;
    readonly resultRef: string;
    readonly at: string;
  }): Promise<boolean> {
    if (!input.operationKey.trim() || !input.ownerId.trim() || !input.resultRef.trim()
        || !Number.isInteger(input.fencingEpoch) || input.fencingEpoch < 1
        || !Number.isFinite(Date.parse(input.at))) {
      throw new Error('Follow-up acknowledgement input is invalid.');
    }
    return this.journal.complete(
      input.operationKey, input.ownerId, input.fencingEpoch, input.resultRef, input.at,
    );
  }
}

function stableHash(value: unknown): string {
  const serialized = JSON.stringify(value);
  let left = 2166136261;
  let right = 0x9e3779b9;
  for (let index = 0; index < serialized.length; index += 1) {
    const code = serialized.charCodeAt(index);
    left = Math.imul(left ^ code, 16777619);
    right = Math.imul(right ^ (code + index), 0x85ebca6b);
  }
  return (left >>> 0).toString(16).padStart(8, '0')
    + (right >>> 0).toString(16).padStart(8, '0');
}
