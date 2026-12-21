import { describe, expect, it } from 'vitest';
import { buildExecutionPlan, buildExecutionWaves } from './question-grid-planner';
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
    expect(plan.waves[0]?.nodeIds).toEqual(['q1', 'q2']);
    expect(plan.blocked).toEqual([]);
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
    expect(explicitPolicy.waves[0]?.nodeIds).toEqual(['q1', 'q2']);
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

  it('keeps the deprecated wave helper state-aware', () => {
    const waves = buildExecutionWaves([
      question({ id: 'q1', epistemicStatus: 'answered_unverified', executionState: 'running' }),
      question({ id: 'q2', dependsOn: [{ questionId: 'q1', kind: 'answer_dependency' }] }),
    ]);
    expect(waves).toEqual([]);
  });
});
