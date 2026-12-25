import type {
  TopicResearchSessionRecord,
} from '../../contracts/topic-research-persistence';
import type {
  ResearchFollowUpPersistence,
  ResearchFollowUpCycleRecord,
  ResearchFollowUpFinalizationRecord,
} from '../../contracts/topic-research-follow-up-persistence';
import type { CoverageMatrixSnapshot } from '../../contracts/topic-research-system';
import type { ContradictionCoverageSnapshot } from './contradiction-coverage-matrix';
import {
  buildResearchFollowUpCycle,
  type ResearchFollowUpCycle,
} from './research-follow-up-cycle';
import type { ResearchFollowUpReviewHistory } from './research-follow-up-review';

export type ResearchFollowUpRecoveryStatus = 'fresh' | 'replayed' | 'rebuilt';

export interface ResearchFollowUpRecoveryResult {
  readonly status: ResearchFollowUpRecoveryStatus;
  /** Newly calculated cycle; never the persisted plan reused as executable work. */
  readonly cycle: ResearchFollowUpCycle;
  readonly reviewHistories: readonly ResearchFollowUpReviewHistory[];
  readonly finalizations: readonly ResearchFollowUpFinalizationRecord[];
  readonly latestPersistedCycle?: ResearchFollowUpCycleRecord;
  readonly persistedCycleCount: number;
  readonly expectedNextSequence: number;
}

/**
 * Rehydrates append-only history and recalculates a plan against current inputs.
 * Persisted plans are audit snapshots only: recovery never executes or persists.
 */
export class ResearchFollowUpRecoveryService {
  constructor(private readonly persistence: ResearchFollowUpPersistence) {}

  async recover(input: {
    readonly session: TopicResearchSessionRecord;
    readonly coverage: CoverageMatrixSnapshot;
    readonly contradictions: ContradictionCoverageSnapshot;
    readonly calculatedAt: string;
    readonly maxTasksPerWave?: number;
  }): Promise<ResearchFollowUpRecoveryResult> {
    const { session, coverage, contradictions, calculatedAt } = input;
    if (!session.id.trim() || !Number.isInteger(session.revision) || session.revision < 1) {
      throw new Error('Follow-up recovery requires a valid current session.');
    }
    if (coverage.sessionId !== session.id) {
      throw new Error('Follow-up recovery rejected coverage from another session.');
    }
    if (contradictions.sessionId !== session.id || contradictions.sessionRevision !== session.revision) {
      throw new Error('Follow-up recovery rejected stale or foreign contradiction coverage.');
    }

    const [storedReviews, storedCycles, storedFinalizations] = await Promise.all([
      this.persistence.listReviewHistories(session.id),
      this.persistence.listCycles(session.id),
      this.persistence.listFinalizations(session.id),
    ]);
    const reviewIds = new Set<string>();
    for (const history of storedReviews) {
      if (!history.id.trim() || reviewIds.has(history.id) || history.sessionId !== session.id ||
          !Number.isInteger(history.sessionRevision) || history.sessionRevision < 1 ||
          history.sessionRevision > session.revision || !Number.isFinite(Date.parse(history.reviewedAt))) {
        throw new Error('Follow-up recovery found invalid, duplicate, future, or foreign review history.');
      }
      reviewIds.add(history.id);
    }

    let previousSequence = 0;
    for (const record of storedCycles) {
      if (record.sessionId !== session.id || record.cycle.sessionId !== session.id ||
          record.id !== record.cycle.id || record.sessionRevision !== record.cycle.sessionRevision ||
          !Number.isInteger(record.sequence) || record.sequence !== previousSequence + 1 ||
          !Number.isInteger(record.sessionRevision) || record.sessionRevision < 1 ||
          record.sessionRevision > session.revision || !Number.isFinite(Date.parse(record.calculatedAt)) ||
          record.calculatedAt !== record.cycle.calculatedAt ||
          record.cycle.plan.sessionId !== session.id || record.cycle.plan.sessionRevision !== record.sessionRevision ||
          record.cycle.freshQueue.sessionId !== session.id || record.cycle.freshQueue.sessionRevision !== record.sessionRevision) {
        throw new Error('Follow-up recovery found a corrupted, unordered, future, or foreign cycle snapshot.');
      }
      previousSequence = record.sequence;
    }

    const cycleById = new Map(storedCycles.map(record => [record.id, record]));
    let previousFinalizationSequence = 0;
    let previousFinalizedCycleNumber = -1;
    const finalizationIds = new Set<string>();
    const finalizedCycleNumbers = new Set<number>();
    for (const record of storedFinalizations) {
      const cycle = cycleById.get(record.cycleId);
      if (!record.id.trim() || finalizationIds.has(record.id) || record.sessionId !== session.id
          || !Number.isInteger(record.cycleNumber) || record.cycleNumber < 0
          || !Number.isInteger(record.sessionRevision) || record.sessionRevision < 1
          || record.sessionRevision > session.revision
          || !Number.isInteger(record.planSessionRevision) || record.planSessionRevision < 1
          || record.planSessionRevision > record.sessionRevision
          || !Number.isInteger(record.sequence) || record.sequence !== previousFinalizationSequence + 1
          || !Number.isFinite(Date.parse(record.finalizedAt)) || !cycle
          || Date.parse(record.finalizedAt) < Date.parse(cycle.calculatedAt)
          || record.cycleNumber <= previousFinalizedCycleNumber
          || finalizedCycleNumbers.has(record.cycleNumber)
          || cycle.sessionRevision !== record.planSessionRevision
          || cycle.cycle.plan.id !== record.planId || cycle.cycle.plan.queueId !== record.queueId
          || !session.cycles.some(item => item.cycleNumber === record.cycleNumber)) {
        throw new Error('Follow-up recovery found a corrupted, unordered, future, or foreign finalization record.');
      }
      finalizationIds.add(record.id);
      finalizedCycleNumbers.add(record.cycleNumber);
      previousFinalizedCycleNumber = record.cycleNumber;
      previousFinalizationSequence = record.sequence;
    }

    const latestPersistedCycle = storedCycles.at(-1);
    const cycle = buildResearchFollowUpCycle({
      session, coverage, contradictions, reviewHistories: storedReviews,
      calculatedAt, maxTasksPerWave: input.maxTasksPerWave,
    });
    return {
      status: !latestPersistedCycle ? 'fresh'
        : latestPersistedCycle.sessionRevision === session.revision ? 'replayed' : 'rebuilt',
      cycle,
      reviewHistories: storedReviews,
      finalizations: storedFinalizations,
      latestPersistedCycle,
      persistedCycleCount: storedCycles.length,
      expectedNextSequence: latestPersistedCycle?.sequence ?? 0,
    };
  }
}
