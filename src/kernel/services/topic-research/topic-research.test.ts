import { describe, expect, it } from 'vitest';
import { buildExecutionPlan } from './question-grid-planner';
import { computeCoverageMatrix } from './coverage-matrix';
import type { QuestionNode } from '../../contracts/topic-research-system';

const question = (overrides: Partial<QuestionNode> & Pick<QuestionNode, 'id'>): QuestionNode => ({
  id: overrides.id,
  topicId: 'topic-1',
  dimension: 'architecture',
  text: `Question ${overrides.id}?`,
  dependsOn: [],
  epistemicStatus: 'unresearched',
  executionState: 'pending',
  disposition: 'none',
  priority: 0.5,
  ...overrides,
});

describe('Topic Research System Question Grid planner', () => {
  it('plans only the currently runnable wave and sorts by priority then ID', () => {
    const plan = buildExecutionPlan([
      question({ id: 'q-b', priority: 0.8 }),
      question({ id: 'q-a', priority: 0.8 }),
      question({ id: 'q-low', priority: 0.2 }),
    ]);
    expect(plan.waves).toHaveLength(1);
    expect(plan.waves[0]?.nodeIds).toEqual(['q-a', 'q-b', 'q-low']);
    expect(plan.blocked).toEqual([]);
  });

  it('does not release a dependent question merely because its prerequisite is in the same or prior planned wave', () => {
    const plan = buildExecutionPlan([
      question({ id: 'q1', epistemicStatus: 'answered_unverified', executionState: 'running' }),
      question({ id: 'q2', dependsOn: [{ questionId: 'q1', kind: 'answer_dependency' }] }),
    ]);
    expect(plan.waves).toEqual([]);
    expect(plan.blocked).toHaveLength(1);
    expect(plan.blocked[0]).toMatchObject({
      nodeId: 'q2',
      dependencyId: 'q1',
      reason: 'dependency_not_satisfied',
    });
  });

  it('releases a dependent only after its prerequisite has an accepted persisted result', () => {
    const plan = buildExecutionPlan([
      question({ id: 'q1', epistemicStatus: 'complete', executionState: 'pending' }),
      question({ id: 'q2', dependsOn: [{ questionId: 'q1', kind: 'answer_dependency' }] }),
    ]);
    expect(plan.waves[0]?.nodeIds).toEqual(['q2']);
    expect(plan.blocked).toEqual([]);
  });

  it('does not accept a completed label while its prerequisite operation is active or failed', () => {
    for (const executionState of ['queued', 'running', 'failed'] as const) {
      const plan = buildExecutionPlan([
        question({ id: 'q1', epistemicStatus: 'complete', executionState }),
        question({ id: 'q2', dependsOn: [{ questionId: 'q1', kind: 'answer_dependency' }] }),
      ]);
      expect(plan.blocked).toHaveLength(1);
      expect(plan.blocked[0]?.reason).toBe(executionState === 'failed' ? 'dependency_failed' : 'dependency_not_satisfied');
    }
  });

  it('supports verified_multi only when explicitly accepted on the edge', () => {
    const prerequisite = question({ id: 'q1', epistemicStatus: 'verified_multi' });
    const defaultPolicy = buildExecutionPlan([
      prerequisite,
      question({ id: 'q2', dependsOn: [{ questionId: 'q1', kind: 'answer_dependency' }] }),
    ]);
    expect(defaultPolicy.blocked[0]?.reason).toBe('dependency_not_satisfied');

    const explicitPolicy = buildExecutionPlan([
      prerequisite,
      question({
        id: 'q2',
        dependsOn: [{
          questionId: 'q1',
          kind: 'answer_dependency',
          acceptEpistemicStatuses: ['verified_multi'],
        }],
      }),
    ]);
    expect(explicitPolicy.blocked).toEqual([]);
    expect(explicitPolicy.waves[0]?.nodeIds).toEqual(['q2']);
  });

  it('does not allow not_found to satisfy a dependency unless explicitly accepted', () => {
    const prerequisite = question({ id: 'q1', disposition: 'not_found' });
    const denied = buildExecutionPlan([
      prerequisite,
      question({ id: 'q2', dependsOn: [{ questionId: 'q1', kind: 'answer_dependency' }] }),
    ]);
    expect(denied.blocked[0]?.reason).toBe('dependency_not_found_not_accepted');

    const accepted = buildExecutionPlan([
      prerequisite,
      question({
        id: 'q2',
        dependsOn: [{ questionId: 'q1', kind: 'answer_dependency', acceptNotFound: true }],
      }),
    ]);
    expect(accepted.blocked).toEqual([]);
  });

  it.each([
    ['failed', 'dependency_failed'],
    ['paused', 'dependency_paused'],
    ['blocked', 'dependency_blocked'],
    ['skipped', 'dependency_skipped'],
  ] as const)('blocks dependent when prerequisite execution state is %s', (executionState, reason) => {
    const plan = buildExecutionPlan([
      question({ id: 'q1', executionState }),
      question({ id: 'q2', dependsOn: [{ questionId: 'q1', kind: 'context_dependency' }] }),
    ]);
    expect(plan.blocked[0]?.reason).toBe(reason);
  });

  it.each([
    ['contradicted', 'dependency_contradicted'],
    ['partial', 'dependency_partial'],
    ['outdated', 'dependency_outdated'],
    ['unresearched', 'dependency_unresearched'],
  ] as const)('blocks dependent when prerequisite epistemic status is %s', (epistemicStatus, reason) => {
    const plan = buildExecutionPlan([
      question({ id: 'q1', epistemicStatus }),
      question({ id: 'q2', dependsOn: [{ questionId: 'q1', kind: 'answer_dependency' }] }),
    ]);
    expect(plan.blocked[0]?.reason).toBe(reason);
  });

  it('rejects duplicate IDs, duplicate edges, missing dependencies and cycles', () => {
    expect(() => buildExecutionPlan([question({ id: 'x' }), question({ id: 'x' })])).toThrow(/Duplicate QuestionGrid node ID/);
    expect(() => buildExecutionPlan([
      question({ id: 'x', dependsOn: [
        { questionId: 'y', kind: 'answer_dependency' },
        { questionId: 'y', kind: 'context_dependency' },
      ] }),
      question({ id: 'y' }),
    ])).toThrow(/Duplicate QuestionGrid dependency/);
    expect(() => buildExecutionPlan([
      question({ id: 'x', dependsOn: [{ questionId: 'missing', kind: 'answer_dependency' }] }),
    ])).toThrow(/Missing QuestionGrid dependency/);
    expect(() => buildExecutionPlan([
      question({ id: 'x', dependsOn: [{ questionId: 'y', kind: 'answer_dependency' }] }),
      question({ id: 'y', dependsOn: [{ questionId: 'x', kind: 'answer_dependency' }] }),
    ])).toThrow(/Cycle detected/);
  });

  it('does not schedule completed or terminally disposed question revisions again', () => {
    const plan = buildExecutionPlan([
      question({ id: 'already-complete', epistemicStatus: 'complete' }),
      question({ id: 'multi-verified', epistemicStatus: 'verified_multi' }),
      question({ id: 'not-found', disposition: 'not_found' }),
      question({ id: 'still-open', epistemicStatus: 'verified_single' }),
    ]);
    expect(plan.waves[0]?.nodeIds).toEqual(['still-open']);
    expect(plan.deferredNodeIds).toEqual(['already-complete', 'multi-verified', 'not-found']);
  });
});

describe('Topic Research System nine-dimension Coverage Matrix', () => {
  const baseInput = {
    sessionId: 'session-1',
    cycleNumber: 1,
    profileVersion: 2,
    gridVersion: 3,
    calculatedAt: '2026-12-21T00:00:00.000Z',
    freshnessWindowDays: 365,
    profileNodeIds: ['profile-a', 'profile-b'],
    evidence: [{
      profileNodeId: 'profile-a',
      questionId: 'question-a',
      epistemicStatus: 'verified_multi' as const,
      answerRevisionId: 'answer-a-r1',
      claimIds: ['claim-b', 'claim-a'],
      claimSourceLinks: [
        { claimId: 'claim-a', sourceId: 'source-a' },
        { claimId: 'claim-b', sourceId: 'source-b' },
      ],
      sources: [
        { sourceId: 'source-a', originClusterId: 'publisher-a', publicationDate: '2026-03-01T00:00:00.000Z' },
        { sourceId: 'source-b', originClusterId: 'publisher-b', publicationDate: '2026-01-01T00:00:00.000Z' },
      ],
      depthLevel: 3 as const,
      perspectiveTags: ['practitioner', 'researcher'],
      implementationEvidenceIds: ['test-run-1'],
      knownUnknowns: ['Mobile persistence', '  Mobile persistence  '],
      unresolvedContradictionIds: [],
      crossCheckRecorded: true,
    }],
  };

  it('emits all nine dimensions per profile node with traceable evidence and no aggregate completeness scalar', () => {
    const snapshot = computeCoverageMatrix(baseInput);
    expect(snapshot.dimensions).toHaveLength(9);
    expect(snapshot.cells).toHaveLength(18);
    const cellFor = (nodeId: string, dimension: string) =>
      snapshot.cells.find((cell) => cell.profileNodeId === nodeId && cell.dimension === dimension);
    expect(cellFor('profile-a', 'source')?.state).toBe('supported');
    expect(cellFor('profile-a', 'evidence')?.state).toBe('supported');
    expect(cellFor('profile-a', 'depth')?.state).toBe('supported');
    expect(cellFor('profile-a', 'perspective')?.state).toBe('supported');
    expect(cellFor('profile-a', 'temporal')?.state).toBe('supported');
    expect(cellFor('profile-a', 'implementation')?.state).toBe('supported');
    expect(cellFor('profile-a', 'uncertainty')?.state).toBe('supported');
    expect(cellFor('profile-b', 'topic')?.state).toBe('gap');
    expect(cellFor('profile-b', 'temporal')?.state).toBe('unknown');
    expect(snapshot.knownUnknowns).toEqual(['Mobile persistence']);
    expect(cellFor('profile-a', 'evidence')?.sourceRefIds).toEqual(['source-a', 'source-b']);
    expect(snapshot).not.toHaveProperty('coverageRatio');
    expect(snapshot).not.toHaveProperty('overallCompleteness');
  });

  it('treats a single origin cluster as partial even when there are multiple URLs', () => {
    const input = {
      ...baseInput,
      evidence: [{
        ...baseInput.evidence[0],
        claimIds: ['claim-a'],
        claimSourceLinks: [{ claimId: 'claim-a', sourceId: 'copy-a' }],
        sources: [
          { sourceId: 'copy-a', originClusterId: 'same-publisher' },
          { sourceId: 'copy-b', originClusterId: 'same-publisher' },
        ],
      }],
    };
    const snapshot = computeCoverageMatrix(input);
    expect(snapshot.cells.find((cell) => cell.dimension === 'source' && cell.profileNodeId === 'profile-a')?.state).toBe('partial');
  });

  it('marks stale sources and unknown publication dates without assuming freshness', () => {
    const staleInput = {
      ...baseInput,
      evidence: [{
        ...baseInput.evidence[0],
        claimIds: [], claimSourceLinks: [],
        sources: [{ sourceId: 'old', originClusterId: 'old-publisher', publicationDate: '2020-01-01T00:00:00.000Z' }],
      }],
    };
    const unknownInput = {
      ...baseInput,
      evidence: [{
        ...baseInput.evidence[0],
        claimIds: [], claimSourceLinks: [],
        sources: [{ sourceId: 'undated', originClusterId: 'unknown-date-publisher' }],
      }],
    };
    const stale = computeCoverageMatrix(staleInput);
    const unknown = computeCoverageMatrix(unknownInput);
    expect(stale.cells.find((cell) => cell.dimension === 'temporal' && cell.profileNodeId === 'profile-a')?.state).toBe('stale');
    expect(unknown.cells.find((cell) => cell.dimension === 'temporal' && cell.profileNodeId === 'profile-a')?.state).toBe('unknown');
  });

  it('marks unresolved contradictions and rejects evidence for unknown profile nodes', () => {
    const conflictInput = {
      ...baseInput,
      evidence: [{
        ...baseInput.evidence[0],
        unresolvedContradictionIds: ['conflict-1'],
      }],
    };
    const conflict = computeCoverageMatrix(conflictInput);
    expect(conflict.cells.find((cell) => cell.dimension === 'uncertainty' && cell.profileNodeId === 'profile-a')?.state).toBe('conflicted');
    expect(() => computeCoverageMatrix({
      ...baseInput,
      evidence: [{ ...baseInput.evidence[0], profileNodeId: 'missing-profile' }],
    })).toThrow(/unknown profile node/);
  });

  it('is deterministic for identical persisted input and validates snapshot policy', () => {
    const first = computeCoverageMatrix(baseInput);
    const second = computeCoverageMatrix(baseInput);
    expect(first).toEqual(second);
    expect(() => computeCoverageMatrix({ ...baseInput, freshnessWindowDays: 0 })).toThrow(/freshnessWindowDays/);
  });
});

});
