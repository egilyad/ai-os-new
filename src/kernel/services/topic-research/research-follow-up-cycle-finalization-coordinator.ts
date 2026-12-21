import type {
  ResearchFollowUpPersistence,
  ResearchFollowUpFinalization,
  ResearchFollowUpFinalizationRecord,
  ResearchFollowUpFinalizationStatus,
} from '../../contracts/topic-research-follow-up-persistence';
import type { ResearchFollowUpCycleLifecycleSnapshot } from './research-follow-up-cycle-execution-lifecycle';

const TERMINAL_TASK_STATUSES = new Set([
  'accepted', 'skipped', 'needs_review', 'rejected', 'blocked', 'failed',
]);

/**
 * Converts a fully inspected execution lifecycle into one immutable terminal
 * record. It never dispatches work, changes the session, or closes evidence gaps.
 */
export class ResearchFollowUpCycleFinalizationCoordinator {
  constructor(private readonly persistence: ResearchFollowUpPersistence) {}

  async finalize(input: {
    readonly snapshot: ResearchFollowUpCycleLifecycleSnapshot;
    readonly cycleId: string;
    readonly cycleNumber: number;
    readonly finalizedAt: string;
  }): Promise<ResearchFollowUpFinalizationRecord> {
    const { snapshot } = input;
    if (!snapshot.sessionId.trim() || !snapshot.planId.trim() || !snapshot.queueId.trim()
        || !input.cycleId.trim() || !Number.isInteger(input.cycleNumber) || input.cycleNumber < 0
        || !Number.isInteger(snapshot.sessionRevision) || snapshot.sessionRevision < 1
        || !Number.isInteger(snapshot.liveSessionRevision) || snapshot.liveSessionRevision < snapshot.sessionRevision
        || !Number.isFinite(Date.parse(input.finalizedAt))) {
      throw new Error('Follow-up finalization requires valid cycle identity, revision and timestamp.');
    }
    if (!['completed', 'needs_review', 'blocked', 'failed'].includes(snapshot.status)) {
      throw new Error(`Follow-up cycle is not terminal and cannot be finalized: ${snapshot.status}.`);
    }
    const taskIds = snapshot.tasks.map(task => task.taskId);
    if (taskIds.some(id => !id.trim()) || new Set(taskIds).size !== taskIds.length) {
      throw new Error('Follow-up finalization requires unique, non-empty task identities.');
    }
    const derivedStatus = snapshot.tasks.length === 0
      || snapshot.tasks.every(task => task.status === 'accepted' || task.status === 'skipped')
      ? 'completed'
      : snapshot.tasks.some(task => task.status === 'needs_review' || task.status === 'rejected')
        ? 'needs_review'
        : snapshot.tasks.some(task => task.status === 'blocked')
          ? 'blocked'
          : snapshot.tasks.some(task => task.status === 'failed')
            ? 'failed'
            : 'ready';
    if (derivedStatus !== snapshot.status) {
      throw new Error(`Follow-up finalization status does not match task outcomes: expected ${derivedStatus}, received ${snapshot.status}.`);
    }
    const nonTerminal = snapshot.tasks.filter(task => !TERMINAL_TASK_STATUSES.has(task.status));
    if (nonTerminal.length) {
      throw new Error(`Follow-up finalization rejected non-terminal tasks: ${nonTerminal.map(task => task.taskId).join(', ')}.`);
    }
    const retryable = snapshot.tasks.filter(task => task.retryAssessment.decision === 'retry_eligible');
    if (retryable.length) {
      throw new Error(`Follow-up finalization rejected tasks with retries remaining: ${retryable.map(task => task.taskId).join(', ')}.`);
    }

    const taskCounts = {
      total: snapshot.tasks.length,
      accepted: snapshot.tasks.filter(task => task.status === 'accepted').length,
      skipped: snapshot.tasks.filter(task => task.status === 'skipped').length,
      needsReview: snapshot.tasks.filter(task => task.status === 'needs_review').length,
      rejected: snapshot.tasks.filter(task => task.status === 'rejected').length,
      blocked: snapshot.tasks.filter(task => task.status === 'blocked').length,
      failed: snapshot.tasks.filter(task => task.status === 'failed').length,
    };
    const status: ResearchFollowUpFinalizationStatus = snapshot.status === 'completed' ? 'completed'
      : snapshot.status === 'needs_review' ? 'needs_review'
        : snapshot.status === 'blocked' ? 'blocked' : 'failed';
    const finalization: ResearchFollowUpFinalization = {
      id: `research-follow-up-finalization:v1:${snapshot.sessionId}:c${input.cycleNumber}:${input.cycleId}`,
      sessionId: snapshot.sessionId,
      cycleNumber: input.cycleNumber,
      cycleId: input.cycleId,
      planId: snapshot.planId,
      queueId: snapshot.queueId,
      sessionRevision: snapshot.liveSessionRevision,
      planSessionRevision: snapshot.sessionRevision,
      status,
      finalizedAt: input.finalizedAt,
      taskCounts,
      taskIds: snapshot.tasks.map(task => task.taskId).sort(),
      reasons: snapshot.tasks
        .filter(task => task.status !== 'accepted' && task.status !== 'skipped')
        .map(task => `${task.taskId}: ${task.detail ?? task.retryAssessment.reason}`)
        .sort(),
    };

    const [cycles, finalizations] = await Promise.all([
      this.persistence.listCycles(snapshot.sessionId),
      this.persistence.listFinalizations(snapshot.sessionId),
    ]);
    const cycle = cycles.find(item => item.id === input.cycleId);
    if (!cycle || cycle.sessionRevision !== snapshot.sessionRevision
        || cycle.cycle.plan.id !== snapshot.planId || cycle.cycle.plan.queueId !== snapshot.queueId) {
      throw new Error('Follow-up finalization requires the matching persisted cycle snapshot.');
    }
    const existing = finalizations.find(item => item.id === finalization.id);
    if (existing) {
      const { sequence: _sequence, ...stored } = existing;
      if (JSON.stringify(stored) !== JSON.stringify(finalization)) {
        throw new Error('Follow-up finalization retry conflicts with the immutable prior result.');
      }
      return existing;
    }
    const expectedSequence = finalizations.at(-1)?.sequence ?? 0;
    return this.persistence.appendFinalization(finalization, expectedSequence);
  }
}
