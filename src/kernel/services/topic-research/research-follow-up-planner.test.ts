import { describe, expect, it } from 'vitest';
import type { TopicResearchSessionRecord } from '../../contracts/topic-research-persistence';
import type { ResearchFollowUpQueue, ResearchFollowUpTask } from './research-follow-up-prioritizer';
import { planResearchFollowUps } from './research-follow-up-planner';

const task = (id: string, questionId: string, priority: number): ResearchFollowUpTask => ({
  id, kind: 'fill_coverage_gap', profileNodeId: 'p1', questionIds: [questionId],
  contradictionIds: [], sourceIds: [], dimensions: ['evidence'], priority,
  explanation: id, signals: [],
});
const session = {
  id: 's1', revision: 5,
  grid: { nodes: [
    { id: 'q1', topicId: 't', dimension: 'x', text: 'Prerequisite', dependsOn: [], epistemicStatus: 'answered_unverified', executionState: 'pending', disposition: 'none', priority: 0.5 },
    { id: 'q2', topicId: 't', dimension: 'x', text: 'Dependent', dependsOn: [{ questionId: 'q1', kind: 'answer_dependency' }], epistemicStatus: 'answered_unverified', executionState: 'pending', disposition: 'none', priority: 0.5 },
    { id: 'q3', topicId: 't', dimension: 'x', text: 'Independent', dependsOn: [], epistemicStatus: 'answered_unverified', executionState: 'pending', disposition: 'none', priority: 0.5 },
    { id: 'q4', topicId: 't', dimension: 'x', text: 'Downstream', dependsOn: [{ questionId: 'q2', kind: 'answer_dependency' }], epistemicStatus: 'answered_unverified', executionState: 'pending', disposition: 'none', priority: 0.5 },
  ] },
} as unknown as TopicResearchSessionRecord;
const queue: ResearchFollowUpQueue = {
  id: 'queue-1', sessionId: 's1', sessionRevision: 5, calculatedAt: '2026-12-21T00:00:00Z',
  tasks: [task('task-q2', 'q2', 0.99), task('task-q1', 'q1', 0.7), task('task-q3', 'q3', 0.8)],
};

describe('research follow-up planner', () => {
  it('places prerequisites before dependent tasks and sorts ready tasks by priority', () => {
    const plan = planResearchFollowUps({ session, queue, calculatedAt: '2026-12-21T01:00:00Z', maxTasksPerWave: 2 });
    expect(plan.waves.map(wave => wave.taskIds)).toEqual([['task-q3', 'task-q1'], ['task-q2']]);
    expect(plan.dependencies.find(item => item.taskId === 'task-q2')?.dependsOnTaskIds).toEqual(['task-q1']);
  });
  it('blocks downstream tasks when an unfinished prerequisite has no queued work', () => {
    const noPrerequisiteTask = { ...queue, tasks: [task('task-q2', 'q2', 0.9), task('task-q3', 'q3', 0.5), task('task-q4', 'q4', 0.4)] };
    const plan = planResearchFollowUps({ session, queue: noPrerequisiteTask, calculatedAt: '2026-12-21T01:00:00Z' });
    expect(plan.blocked).toHaveLength(2);
    expect(plan.blocked).toEqual(expect.arrayContaining([
      expect.objectContaining({ taskId: 'task-q2', dependencyQuestionId: 'q1', reason: 'dependency_not_satisfied' }),
      expect.objectContaining({ taskId: 'task-q4', dependencyQuestionId: 'q2', reason: 'dependency_not_satisfied' }),
    ]));
    expect(plan.deferredTaskIds).toEqual(['task-q2', 'task-q4']);
    expect(plan.waves.flatMap(wave => wave.taskIds)).toEqual(['task-q3']);
  });
  it('matches Question Grid execution semantics for terminal dispositions and execution states', () => {
    const cases = [
      { executionState: 'failed', epistemicStatus: 'complete', disposition: 'none', reason: 'dependency_failed' },
      { executionState: 'running', epistemicStatus: 'complete', disposition: 'none', reason: 'dependency_not_satisfied' },
      { executionState: 'pending', epistemicStatus: 'answered_unverified', disposition: 'out_of_scope', reason: 'dependency_not_satisfied' },
      { executionState: 'pending', epistemicStatus: 'answered_unverified', disposition: 'dismissed', reason: 'dependency_not_satisfied' },
    ] as const;
    for (const scenario of cases) {
      const scenarioSession = {
        ...session,
        grid: {
          nodes: session.grid.nodes.map(question => question.id === 'q1'
            ? { ...question, ...scenario }
            : question),
        },
      } as unknown as TopicResearchSessionRecord;
      const plan = planResearchFollowUps({
        session: scenarioSession,
        queue: { ...queue, tasks: [task('dependent-q2', 'q2', 0.9)] },
        calculatedAt: '2026-12-21T01:00:00Z',
      });
      expect(plan.blocked).toEqual([
        expect.objectContaining({ taskId: 'dependent-q2', dependencyQuestionId: 'q1', reason: scenario.reason }),
      ]);
    }
  });

  it('does not make dependents wait for unrelated work on an already-satisfied prerequisite', () => {
    const satisfiedSession = {
      ...session,
      grid: {
        nodes: session.grid.nodes.map(question => question.id === 'q1'
          ? { ...question, epistemicStatus: 'complete' }
          : question),
      },
    } as unknown as TopicResearchSessionRecord;
    const plan = planResearchFollowUps({
      session: satisfiedSession,
      queue: { ...queue, tasks: [task('extra-q1-work', 'q1', 0.7), task('dependent-q2', 'q2', 0.9)] },
      calculatedAt: '2026-12-21T01:00:00Z',
    });
    expect(plan.dependencies.find(item => item.taskId === 'dependent-q2')?.dependsOnTaskIds).toEqual([]);
    expect(plan.waves).toHaveLength(1);
    expect(plan.waves[0].taskIds).toEqual(['dependent-q2', 'extra-q1-work']);
  });

  it('detects a task that depends on its own question instead of treating it as ready', () => {
    const selfDependentSession = {
      ...session,
      grid: {
        nodes: session.grid.nodes.map(question => question.id === 'q1'
          ? { ...question, dependsOn: [{ questionId: 'q1', kind: 'answer_dependency' }] }
          : question),
      },
    } as unknown as TopicResearchSessionRecord;
    expect(() => planResearchFollowUps({
      session: selfDependentSession,
      queue: { ...queue, tasks: [task('self-dependent', 'q1', 0.9)] },
      calculatedAt: '2026-12-21T01:00:00Z',
    })).toThrow(/Cycle detected/);
  });

  it('rejects malformed dependency edge acceptance rules', () => {
    const malformedSession = {
      ...session,
      grid: {
        nodes: session.grid.nodes.map(question => question.id === 'q2'
          ? { ...question, dependsOn: [{ questionId: 'q1', kind: 'answer_dependency', acceptEpistemicStatuses: 'complete' }] }
          : question),
      },
    } as unknown as TopicResearchSessionRecord;
    expect(() => planResearchFollowUps({
      session: malformedSession, queue, calculatedAt: '2026-12-21T01:00:00Z',
    })).toThrow(/malformed dependency edge/);
  });

  it('rejects malformed task snapshots before building dependency maps', () => {
    const malformedTasks = [
      { ...task('missing-questions', 'q1', 0.5), questionIds: undefined },
      { ...task('invalid-priority', 'q1', 0.5), priority: Number.NaN },
      { ...task('invalid-dimension', 'q1', 0.5), dimensions: ['unknown'] },
    ];
    for (const malformed of malformedTasks) {
      expect(() => planResearchFollowUps({
        session, queue: { ...queue, tasks: [malformed] as unknown as ResearchFollowUpTask[] },
        calculatedAt: '2026-12-21T01:00:00Z',
      })).toThrow(/malformed|scope arrays|priority/i);
    }
  });

  it('rejects a queue from an older session revision', () => {
    expect(() => planResearchFollowUps({
      session, queue: { ...queue, sessionRevision: 4 }, calculatedAt: '2026-12-21T01:00:00Z',
    })).toThrow(/stale/);
  });
});
