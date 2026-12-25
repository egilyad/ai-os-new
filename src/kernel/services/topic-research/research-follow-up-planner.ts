import type { TopicResearchSessionRecord } from '../../contracts/topic-research-persistence';
import type { QuestionDependency, QuestionNode } from '../../contracts/topic-research-system';
import type { ResearchFollowUpQueue, ResearchFollowUpTask } from './research-follow-up-prioritizer';

export interface ResearchFollowUpWave {
  readonly waveIndex: number;
  readonly taskIds: readonly string[];
  readonly requiresCheckpoint: boolean;
  readonly priorityRange: { readonly highest: number; readonly lowest: number };
}
export interface ResearchFollowUpBlockedTask {
  readonly taskId: string;
  readonly dependencyQuestionId: string;
  readonly reason: 'dependency_not_satisfied' | 'dependency_failed' | 'dependency_paused'
    | 'dependency_blocked' | 'dependency_skipped' | 'dependency_contradicted'
    | 'dependency_partial' | 'dependency_outdated' | 'dependency_unresearched'
    | 'dependency_not_found_not_accepted';
  readonly detail: string;
}
export interface ResearchFollowUpPlan {
  readonly id: string;
  readonly sessionId: string;
  readonly sessionRevision: number;
  readonly queueId: string;
  readonly calculatedAt: string;
  readonly waves: readonly ResearchFollowUpWave[];
  readonly blocked: readonly ResearchFollowUpBlockedTask[];
  readonly deferredTaskIds: readonly string[];
  readonly dependencies: readonly { readonly taskId: string; readonly dependsOnTaskIds: readonly string[] }[];
}

function dependencySatisfaction(
  dependency: QuestionDependency,
  prerequisite: QuestionNode,
): { satisfied: true } | { satisfied: false; reason: ResearchFollowUpBlockedTask['reason']; detail: string } {
  const stateReason: Partial<Record<QuestionNode['executionState'], ResearchFollowUpBlockedTask['reason']>> = {
    failed: 'dependency_failed',
    paused: 'dependency_paused',
    blocked: 'dependency_blocked',
    skipped: 'dependency_skipped',
  };
  const stateBlock = stateReason[prerequisite.executionState];
  if (stateBlock) {
    return { satisfied: false, reason: stateBlock, detail: `Dependency ${prerequisite.id} is ${prerequisite.executionState}.` };
  }
  if (prerequisite.executionState === 'running' || prerequisite.executionState === 'queued') {
    return {
      satisfied: false,
      reason: 'dependency_not_satisfied',
      detail: `Dependency ${prerequisite.id} is still ${prerequisite.executionState}; persisted completion is not established.`,
    };
  }
  if (prerequisite.disposition === 'not_found') {
    return dependency.acceptNotFound
      ? { satisfied: true }
      : {
          satisfied: false,
          reason: 'dependency_not_found_not_accepted',
          detail: `Dependency ${prerequisite.id} ended with not_found; this edge does not accept not_found.`,
        };
  }
  const accepted = dependency.acceptEpistemicStatuses ?? ['complete'];
  if (accepted.includes(prerequisite.epistemicStatus as 'complete' | 'verified_multi')) {
    return { satisfied: true };
  }
  const epistemicReason: Partial<Record<QuestionNode['epistemicStatus'], ResearchFollowUpBlockedTask['reason']>> = {
    contradicted: 'dependency_contradicted',
    partial: 'dependency_partial',
    outdated: 'dependency_outdated',
    unresearched: 'dependency_unresearched',
  };
  const reason = epistemicReason[prerequisite.epistemicStatus];
  return {
    satisfied: false,
    reason: reason ?? 'dependency_not_satisfied',
    detail: `Dependency ${prerequisite.id} has epistemic status ${prerequisite.epistemicStatus}; accepted status: ${accepted.join(', ')}.`,
  };
}
function unique(values: readonly string[]): string[] {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b));
}

const FOLLOW_UP_KINDS = new Set<ResearchFollowUpTask['kind']>([
  'resolve_contradiction', 'fill_coverage_gap', 'refresh_stale_sources',
  'improve_source_independence', 'investigate_known_unknown',
]);
const COVERAGE_DIMENSIONS = new Set([
  'topic', 'question', 'evidence', 'source', 'depth', 'perspective',
  'temporal', 'implementation', 'uncertainty',
]);

function validateQuestionDependencies(session: TopicResearchSessionRecord): void {
  if (!session || typeof session.id !== 'string' || !session.id.trim()
    || !Number.isSafeInteger(session.revision) || session.revision < 0
    || !session.grid || !Array.isArray(session.grid.nodes)) {
    throw new Error('Question Grid session metadata or nodes are malformed.');
  }
  for (const question of session.grid.nodes) {
    if (!question || typeof question.id !== 'string' || !question.id.trim()
      || !Array.isArray(question.dependsOn)) {
      throw new Error('Question Grid contains a malformed question or dependency list.');
    }
    for (const edge of question.dependsOn) {
      if (!edge || typeof edge.questionId !== 'string' || !edge.questionId.trim()
        || (edge.kind !== 'answer_dependency' && edge.kind !== 'context_dependency')
        || (edge.acceptNotFound !== undefined && typeof edge.acceptNotFound !== 'boolean')
        || (edge.acceptEpistemicStatuses !== undefined
          && (!Array.isArray(edge.acceptEpistemicStatuses)
            || edge.acceptEpistemicStatuses.some((status: unknown) => status !== 'complete' && status !== 'verified_multi')))) {
        throw new Error(`Question ${question.id} contains a malformed dependency edge.`);
      }
    }
  }
}

function validateTask(task: ResearchFollowUpTask): void {
  if (!task || typeof task !== 'object' || typeof task.id !== 'string' || !task.id.trim()
    || typeof task.profileNodeId !== 'string' || !task.profileNodeId.trim()
    || !FOLLOW_UP_KINDS.has(task.kind)
    || typeof task.explanation !== 'string' || !task.explanation.trim()
    || !Number.isFinite(task.priority) || task.priority < 0 || task.priority > 1) {
    throw new Error('Follow-up queue contains a malformed task identity, kind, explanation or priority.');
  }
  const stringArrays: readonly (readonly string[] | undefined)[] = [
    task.questionIds, task.contradictionIds, task.sourceIds, task.signals,
  ];
  if (stringArrays.some(values => !Array.isArray(values)
    || values.some(value => typeof value !== 'string' || !value.trim()))
    || !Array.isArray(task.dimensions)
    || task.dimensions.some(dimension => !COVERAGE_DIMENSIONS.has(dimension))
    || (task.knownUnknown !== undefined && typeof task.knownUnknown !== 'string')) {
    throw new Error(`Follow-up task ${task.id} contains malformed scope arrays or dimensions.`);
  }
}

/**
 * Converts a prioritized queue into deterministic dependency-aware waves.
 * It only plans proposed tasks: it does not execute them or mutate the Grid.
 */
export function planResearchFollowUps(input: {
  readonly session: TopicResearchSessionRecord;
  readonly queue: ResearchFollowUpQueue;
  readonly calculatedAt: string;
  readonly maxTasksPerWave?: number;
}): ResearchFollowUpPlan {
  const { session, queue, calculatedAt } = input;
  const maxTasksPerWave = input.maxTasksPerWave ?? 8;
  if (!Number.isFinite(Date.parse(calculatedAt))) throw new Error('Follow-up planner requires a valid timestamp.');
  if (!Number.isInteger(maxTasksPerWave) || maxTasksPerWave < 1 || maxTasksPerWave > 100) {
    throw new Error('maxTasksPerWave must be an integer between 1 and 100.');
  }
  validateQuestionDependencies(session);
  if (!queue || typeof queue.id !== 'string' || !queue.id.trim()
    || !Array.isArray(queue.tasks)
    || !Number.isSafeInteger(queue.sessionRevision) || queue.sessionRevision < 0
    || !Number.isFinite(Date.parse(queue.calculatedAt))) {
    throw new Error('Follow-up queue metadata or task list is malformed.');
  }
  if (queue.sessionId !== session.id || queue.sessionRevision !== session.revision) {
    throw new Error('Follow-up queue is stale or belongs to another session.');
  }

  const questions = new Map(session.grid.nodes.map(question => [question.id, question]));
  if (questions.size !== session.grid.nodes.length) throw new Error('Question Grid contains duplicate question IDs.');
  const tasks = new Map<string, ResearchFollowUpTask>();
  for (const task of queue.tasks) {
    validateTask(task);
    if (tasks.has(task.id)) throw new Error('Follow-up queue contains duplicate task IDs.');
    tasks.set(task.id, task);
  }
  const tasksByQuestion = new Map<string, string[]>();
  for (const task of queue.tasks) {
    for (const questionId of task.questionIds) {
      if (!questions.has(questionId)) throw new Error(`Follow-up task ${task.id} references missing question ${questionId}.`);
      const ids = tasksByQuestion.get(questionId) ?? [];
      ids.push(task.id);
      tasksByQuestion.set(questionId, ids);
    }
  }

  const blocked: ResearchFollowUpBlockedTask[] = [];
  const dependencies = new Map<string, Set<string>>();
  const blockedTasks = new Set<string>();
  for (const task of queue.tasks) {
    const deps = new Set<string>();
    for (const questionId of task.questionIds) {
      const question = questions.get(questionId)!;
      for (const edge of question.dependsOn) {
        const prerequisite = questions.get(edge.questionId);
        if (!prerequisite) throw new Error(`Question ${question.id} references missing dependency ${edge.questionId}.`);
        // A satisfied prerequisite must not wait for unrelated follow-up
        // work that happens to target the same question.
        const satisfaction = dependencySatisfaction(edge, prerequisite);
        if (satisfaction.satisfied) continue;
        const candidates = tasksByQuestion.get(prerequisite.id) ?? [];
        if (candidates.length) {
          // Keep self-dependencies in the graph: silently dropping one would
          // make a cyclic task look ready and allow it into an execution wave.
          for (const candidate of candidates) deps.add(candidate);
          continue;
        }
        blockedTasks.add(task.id);
        blocked.push({
          taskId: task.id, dependencyQuestionId: prerequisite.id, reason: satisfaction.reason,
          detail: `${satisfaction.detail} No queued follow-up task can satisfy this dependency.`,
        });
      }
    }
    dependencies.set(task.id, deps);
  }

  // A task depending on blocked prerequisite work is deferred as well; this is
  // a dependency block, not a graph cycle.
  let propagated = true;
  while (propagated) {
    propagated = false;
    for (const task of queue.tasks) {
      if (blockedTasks.has(task.id)) continue;
      const blockedDependency = [...(dependencies.get(task.id) ?? [])].find(id => blockedTasks.has(id));
      if (!blockedDependency) continue;
      blockedTasks.add(task.id);
      propagated = true;
      const dependencyQuestionId = task.questionIds.flatMap((questionId: string) =>
        (questions.get(questionId)?.dependsOn ?? [])
          .filter(edge => (tasksByQuestion.get(edge.questionId) ?? []).includes(blockedDependency))
          .map(edge => edge.questionId))[0];
      blocked.push({
        taskId: task.id,
        dependencyQuestionId: dependencyQuestionId ?? task.questionIds[0] ?? '',
        reason: 'dependency_not_satisfied',
        detail: `A prerequisite follow-up task (${blockedDependency}) is itself blocked.`,
      });
    }
  }

  const active = new Set([...tasks.keys()].filter(id => !blockedTasks.has(id)));
  const emitted = new Set<string>();
  const waves: ResearchFollowUpWave[] = [];
  while (emitted.size < active.size) {
    const ready = [...active].filter(id => !emitted.has(id)
      && [...(dependencies.get(id) ?? [])].every(dep => emitted.has(dep)))
      .map(id => tasks.get(id)!)
      .sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));
    if (!ready.length) {
      const cycleIds = [...active].filter(id => !emitted.has(id));
      throw new Error(`Cycle detected in follow-up task dependencies: ${cycleIds.join(', ')}`);
    }
    const batch = ready.slice(0, maxTasksPerWave);
    const ids = batch.map(task => task.id);
    ids.forEach(id => emitted.add(id));
    waves.push({
      waveIndex: waves.length, taskIds: ids,
      requiresCheckpoint: batch.some(task => task.kind === 'resolve_contradiction' || task.kind === 'investigate_known_unknown'),
      priorityRange: { highest: Math.max(...batch.map(task => task.priority)), lowest: Math.min(...batch.map(task => task.priority)) },
    });
  }

  const orderedDependencies = [...dependencies].map(([taskId, deps]) => ({
    taskId, dependsOnTaskIds: unique([...deps]),
  })).sort((a, b) => a.taskId.localeCompare(b.taskId));
  const deferredTaskIds = [...blockedTasks].sort((a, b) => a.localeCompare(b));
  return {
    id: `research-follow-up-plan:v1:${session.id}:r${session.revision}:${queue.id}`,
    sessionId: session.id, sessionRevision: session.revision, queueId: queue.id,
    calculatedAt, waves, blocked: blocked.sort((a, b) => a.taskId.localeCompare(b.taskId)
      || a.dependencyQuestionId.localeCompare(b.dependencyQuestionId)),
    deferredTaskIds, dependencies: orderedDependencies,
  };
}
