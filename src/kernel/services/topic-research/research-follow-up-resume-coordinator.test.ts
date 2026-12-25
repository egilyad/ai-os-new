import { describe, expect, it, vi } from 'vitest';
import type { TopicResearchSessionRecord, TopicResearchSessionStore } from '../../contracts/topic-research-persistence';
import type { ResearchFollowUpPersistence, ResearchFollowUpCycleRecord, ResearchFollowUpFinalizationRecord } from '../../contracts/topic-research-follow-up-persistence';
import { ResearchFollowUpRecoveryService } from './research-follow-up-recovery';
import { ResearchFollowUpResumeCoordinator } from './research-follow-up-resume-coordinator';
import type { ResearchFollowUpCycle } from './research-follow-up-cycle';

const session = {
  id: 'resume-1', title: 'Resume', status: 'ready', revision: 2,
  profile: { version: 1, nodes: [{ id: 'p1', title: 'Direction', tags: [], createdAt: '2026-12-20T00:00:00Z' }], createdAt: '2026-12-20T00:00:00Z', updatedAt: '2026-12-20T00:00:00Z' },
  grid: { id: 'g1', topicTitle: 'Topic', nodes: [{
    id: 'q1', topicId: 't1', profileNodeId: 'p1', dimension: 'evidence', text: 'Find evidence',
    dependsOn: [], epistemicStatus: 'unresearched', executionState: 'pending', disposition: 'none', priority: 0.5,
  }], dimensions: ['evidence'], createdAt: '2026-12-20T00:00:00Z', updatedAt: '2026-12-20T00:00:00Z' },
  answerRevisions: [], sources: [], coverageSnapshots: [],
  cycles: [{ cycleNumber: 1, status: 'paused', gridVersion: 1, startedAt: '2026-12-20T00:00:00Z', updatedAt: '2026-12-20T00:00:00Z' }],
  createdAt: '2026-12-20T00:00:00Z', updatedAt: '2026-12-20T00:00:00Z',
} as unknown as TopicResearchSessionRecord;

function setup(current: TopicResearchSessionRecord = session, finalizations: readonly ResearchFollowUpFinalizationRecord[] = [], cycles: readonly ResearchFollowUpCycleRecord[] = []) {
  const sessions: TopicResearchSessionStore = {
    create: vi.fn(async () => undefined), get: vi.fn(async () => current), list: vi.fn(async () => [current]),
    saveCheckpoint: vi.fn(async () => undefined), claimForRun: vi.fn(async () => null),
    recoverRunningSession: vi.fn(async () => null), saveOwned: vi.fn(async () => false),
  };
  let seq = cycles.at(-1)?.sequence ?? 0;
  const persisted: ResearchFollowUpPersistence = {
    appendReviewHistory: vi.fn(), listReviewHistories: vi.fn(async () => []),
    listCycles: vi.fn(async () => cycles),
    appendFinalization: vi.fn(), listFinalizations: vi.fn(async () => finalizations),
    appendCycle: vi.fn(async (cycle: ResearchFollowUpCycle, expected: number) => {
      expect(expected).toBe(seq);
      seq += 1;
      return {
        id: cycle.id, sessionId: cycle.sessionId, sessionRevision: cycle.sessionRevision,
        sequence: seq, calculatedAt: cycle.calculatedAt, cycle,
      } satisfies ResearchFollowUpCycleRecord;
    }),
  };
  const recovery = new ResearchFollowUpRecoveryService(persisted);
  return { sessions, persisted, coordinator: new ResearchFollowUpResumeCoordinator(sessions, recovery, persisted) };
}

describe('ResearchFollowUpResumeCoordinator', () => {
  it('loads the live session, rebuilds coverage and persists one cycle snapshot', async () => {
    const { sessions, persisted, coordinator } = setup();
    const result = await coordinator.resume({
      sessionId: 'resume-1', calculatedAt: '2026-12-21T03:00:00Z', freshnessWindowDays: 365,
    });
    expect(sessions.get).toHaveBeenCalledWith('resume-1');
    expect(result.coverage.sessionId).toBe('resume-1');
    expect(result.coverage.gridVersion).toBe(1);
    expect(result.cycle.sessionRevision).toBe(2);
    expect(result.persistedCycle.sequence).toBe(1);
    expect(persisted.appendCycle).toHaveBeenCalledTimes(1);
  });

  it('does not persist when the session is missing or terminal', async () => {
    const missing = setup();
    vi.mocked(missing.sessions.get).mockResolvedValue(null);
    await expect(missing.coordinator.resume({
      sessionId: 'missing', calculatedAt: '2026-12-21T03:00:00Z', freshnessWindowDays: 365,
    })).rejects.toThrow(/not found/);
    const terminal = setup({ ...session, status: 'completed' });
    await expect(terminal.coordinator.resume({
      sessionId: 'resume-1', calculatedAt: '2026-12-21T03:00:00Z', freshnessWindowDays: 365,
    })).rejects.toThrow(/terminal/);
    expect(missing.persisted.appendCycle).not.toHaveBeenCalled();
    expect(terminal.persisted.appendCycle).not.toHaveBeenCalled();
  });

  it('requires the prior session cycle to have a durable finalization before starting the next', async () => {
    const previousCycle = { ...session, cycles: [
      ...session.cycles, { cycleNumber: 2, status: 'paused', gridVersion: 1, startedAt: '2026-12-20T00:00:00Z', updatedAt: '2026-12-20T00:00:00Z' },
    ] } as unknown as TopicResearchSessionRecord;
    const { coordinator, persisted } = setup(previousCycle);
    await expect(coordinator.resume({
      sessionId: 'resume-1', calculatedAt: '2026-12-21T03:00:00Z', freshnessWindowDays: 365,
    })).rejects.toThrow(/Previous Topic Research cycle/);
    expect(persisted.appendCycle).not.toHaveBeenCalled();
  });

  it('allows the next cycle after the previous cycle has a durable finalization', async () => {
    const previousCycle = { ...session, cycles: [
      ...session.cycles, { cycleNumber: 2, status: 'paused', gridVersion: 1, startedAt: '2026-12-20T00:00:00Z', updatedAt: '2026-12-20T00:00:00Z' },
    ] } as unknown as TopicResearchSessionRecord;
    const finalized = {
      id: 'final-1', sessionId: 'resume-1', cycleNumber: 1, cycleId: 'cycle-1', planId: 'plan-1', queueId: 'queue-1',
      sessionRevision: 2, planSessionRevision: 2, sequence: 1, status: 'completed', finalizedAt: '2026-12-21T02:00:00Z',
      taskCounts: { total: 0, accepted: 0, skipped: 0, needsReview: 0, rejected: 0, blocked: 0, failed: 0 },
      taskIds: [], reasons: [],
    } as ResearchFollowUpFinalizationRecord;
    const previousSnapshot = {
      id: 'cycle-1', sessionId: 'resume-1', sessionRevision: 2, sequence: 1,
      calculatedAt: '2026-12-21T02:00:00Z',
      cycle: {
        id: 'cycle-1', sessionId: 'resume-1', sessionRevision: 2, calculatedAt: '2026-12-21T02:00:00Z',
        freshQueue: { id: 'fresh-1', sessionId: 'resume-1', sessionRevision: 2, calculatedAt: '2026-12-21T02:00:00Z', tasks: [] },
        feedback: {}, plan: { id: 'plan-1', queueId: 'queue-1', sessionId: 'resume-1', sessionRevision: 2 },
      },
    } as unknown as ResearchFollowUpCycleRecord;
    const { coordinator, persisted } = setup(previousCycle, [finalized], [previousSnapshot]);
    const result = await coordinator.resume({
      sessionId: 'resume-1', calculatedAt: '2026-12-21T03:00:00Z', freshnessWindowDays: 365,
    });
    expect(result.cycle.sessionRevision).toBe(2);
    expect(persisted.appendCycle).toHaveBeenCalledTimes(1);
  });

  it('refuses to resume a cycle that already has an immutable finalization', async () => {
    const finalized = {
      id: 'final-1', sessionId: 'resume-1', cycleNumber: 1, cycleId: 'cycle-1', planId: 'plan-1', queueId: 'queue-1', sessionRevision: 2, planSessionRevision: 2,
      sequence: 1, status: 'completed', finalizedAt: '2026-12-21T02:00:00Z',
      taskCounts: { total: 0, accepted: 0, skipped: 0, needsReview: 0, rejected: 0, blocked: 0, failed: 0 },
      taskIds: [], reasons: [],
    } as ResearchFollowUpFinalizationRecord;
    const { coordinator, persisted } = setup(session, [finalized]);
    await expect(coordinator.resume({
      sessionId: 'resume-1', calculatedAt: '2026-12-21T03:00:00Z', freshnessWindowDays: 365,
    })).rejects.toThrow(/already finalized/);
    expect(persisted.appendCycle).not.toHaveBeenCalled();
  });

  it('rejects invalid freshness settings before persistence', async () => {
    const { coordinator, persisted } = setup();
    await expect(coordinator.resume({
      sessionId: 'resume-1', calculatedAt: '2026-12-21T03:00:00Z', freshnessWindowDays: 0,
    })).rejects.toThrow(/freshnessWindowDays/);
    expect(persisted.appendCycle).not.toHaveBeenCalled();
  });
});
