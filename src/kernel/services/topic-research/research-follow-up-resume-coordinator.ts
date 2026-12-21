import type {
  TopicResearchSessionRecord,
  TopicResearchSessionStore,
} from '../../contracts/topic-research-persistence';
import type {
  ResearchFollowUpPersistence,
  ResearchFollowUpCycleRecord,
} from '../../contracts/topic-research-follow-up-persistence';
import type { CoverageMatrixSnapshot } from '../../contracts/topic-research-system';
import { buildCoverageEvidenceRecords } from './coverage-evidence-adapter';
import { buildContradictionCoverage } from './contradiction-coverage-matrix';
import { computeCoverageMatrix } from './coverage-matrix';
import {
  ResearchFollowUpRecoveryService,
  type ResearchFollowUpRecoveryResult,
} from './research-follow-up-recovery';

export interface ResearchFollowUpResumeResult extends ResearchFollowUpRecoveryResult {
  readonly coverage: CoverageMatrixSnapshot;
  readonly persistedCycle: ResearchFollowUpCycleRecord;
}

/**
 * Coordinates session loading, live coverage projections, cycle recovery and
 * snapshot persistence. It deliberately does not execute follow-up tasks or
 * mutate the Topic Research session/Grid.
 */
export class ResearchFollowUpResumeCoordinator {
  constructor(
    private readonly sessions: TopicResearchSessionStore,
    private readonly recovery: ResearchFollowUpRecoveryService,
    private readonly persistence: ResearchFollowUpPersistence,
  ) {}

  async resume(input: {
    readonly sessionId: string;
    readonly calculatedAt: string;
    readonly freshnessWindowDays: number;
    readonly maxTasksPerWave?: number;
  }): Promise<ResearchFollowUpResumeResult> {
    const sessionId = input.sessionId.trim();
    if (!sessionId) throw new Error('Follow-up resume requires a session ID.');
    if (!Number.isFinite(Date.parse(input.calculatedAt))) {
      throw new Error('Follow-up resume requires a valid calculation timestamp.');
    }
    if (!Number.isFinite(input.freshnessWindowDays) || input.freshnessWindowDays <= 0) {
      throw new Error('Follow-up resume freshnessWindowDays must be positive.');
    }

    const session = await this.sessions.get(sessionId);
    if (!session) throw new Error(`Topic Research session not found: ${sessionId}`);
    if (session.status === 'completed' || session.status === 'failed') {
      throw new Error('Follow-up resume is unavailable for a terminal Topic Research session.');
    }

    const latestCycle = session.cycles.at(-1);
    const latestCoverage = session.coverageSnapshots.at(-1);
    const cycleNumber = latestCycle?.cycleNumber ?? latestCoverage?.cycleNumber ?? 0;
    const gridVersion = latestCycle?.gridVersion ?? latestCoverage?.gridVersion ?? 1;
    if (!Number.isInteger(gridVersion) || gridVersion < 1) {
      throw new Error('Follow-up resume found an invalid Question Grid version.');
    }
    const finalizations = await this.persistence.listFinalizations(session.id);
    if (finalizations.some(item => item.cycleNumber === cycleNumber)) {
      throw new Error('Follow-up cycle is already finalized; advance the Topic Research session cycle before resuming.');
    }
    const previousSessionCycleExists = session.cycles.some(cycle => cycle.cycleNumber === cycleNumber - 1);
    if (previousSessionCycleExists && !finalizations.some(item => item.cycleNumber === cycleNumber - 1)) {
      throw new Error('Previous Topic Research cycle must be durably finalized before the next follow-up cycle can start.');
    }

    const coverage = computeCoverageMatrix({
      sessionId: session.id,
      cycleNumber,
      profileVersion: session.profile.version,
      gridVersion,
      calculatedAt: input.calculatedAt,
      freshnessWindowDays: input.freshnessWindowDays,
      profileNodeIds: session.profile.nodes.map(node => node.id),
      evidence: buildCoverageEvidenceRecords(session),
    });
    const contradictions = buildContradictionCoverage(session, input.calculatedAt);
    const recovered = await this.recovery.recover({
      session, coverage, contradictions,
      calculatedAt: input.calculatedAt,
      maxTasksPerWave: input.maxTasksPerWave,
    });

    // appendCycle performs a transactional session-revision check and sequence CAS.
    // A concurrent session edit therefore rejects this snapshot instead of saving stale work.
    const persistedCycle = await this.persistence.appendCycle(
      recovered.cycle, recovered.expectedNextSequence,
    );
    return { ...recovered, coverage, persistedCycle };
  }
}
