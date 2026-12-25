import type {
  BlockedQuestion,
  EpistemicResearchStatus,
  QuestionDependency,
  QuestionExecutionPlan,
  QuestionNode,
} from '../../contracts/topic-research-system';

const RUNNABLE_EXECUTION_STATES = new Set(['pending', 'queued']);

function dependencySatisfaction(
  dependency: QuestionDependency,
  prerequisite: QuestionNode,
): { satisfied: true } | { satisfied: false; reason: BlockedQuestion['reason']; detail: string } {
  const stateReason: Partial<Record<QuestionNode['executionState'], BlockedQuestion['reason']>> = {
    failed: 'dependency_failed',
    paused: 'dependency_paused',
    blocked: 'dependency_blocked',
    skipped: 'dependency_skipped',
  };
  const reason = stateReason[prerequisite.executionState];
  if (reason) {
    return { satisfied: false, reason, detail: `Dependency ${prerequisite.id} is ${prerequisite.executionState}.` };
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

  const epistemicReason: Partial<Record<EpistemicResearchStatus, BlockedQuestion['reason']>> = {
    contradicted: 'dependency_contradicted',
    partial: 'dependency_partial',
    outdated: 'dependency_outdated',
    unresearched: 'dependency_unresearched',
  };
  const epistemicBlock = epistemicReason[prerequisite.epistemicStatus];
  if (epistemicBlock) {
    return {
      satisfied: false,
      reason: epistemicBlock,
      detail: `Dependency ${prerequisite.id} has epistemic status ${prerequisite.epistemicStatus}.`,
    };
  }

  return {
    satisfied: false,
    reason: 'dependency_not_satisfied',
    detail: `Dependency ${prerequisite.id} is ${prerequisite.epistemicStatus} / ${prerequisite.executionState}; accepted status: ${accepted.join(', ')}.`,
  };
}

/** Validates all DAG references and rejects cycles independently of node state. */
function validateDag(nodes: readonly QuestionNode[]): Map<string, QuestionNode> {
  const byId = new Map<string, QuestionNode>();
  for (const node of nodes) {
    if (!node.id.trim()) throw new Error('QuestionGrid node IDs must be non-empty.');
    if (byId.has(node.id)) throw new Error(`Duplicate QuestionGrid node ID: ${node.id}`);
    if (!Number.isFinite(node.priority) || node.priority < 0 || node.priority > 1) {
      throw new Error(`QuestionGrid priority for ${node.id} must be between 0 and 1.`);
    }
    byId.set(node.id, node);
  }

  for (const node of nodes) {
    const seenDependencies = new Set<string>();
    for (const edge of node.dependsOn) {
      if (!edge.questionId.trim()) throw new Error(`QuestionGrid dependency ID for ${node.id} must be non-empty.`);
      if (seenDependencies.has(edge.questionId)) {
        throw new Error(`Duplicate QuestionGrid dependency ${edge.questionId} referenced by ${node.id}.`);
      }
      seenDependencies.add(edge.questionId);
      if (!byId.has(edge.questionId)) {
        throw new Error(`Missing QuestionGrid dependency ${edge.questionId} referenced by ${node.id}.`);
      }
      if (edge.questionId === node.id) {
        throw new Error(`Cycle detected in QuestionGrid dependencies: ${node.id}`);
      }
      if (edge.acceptEpistemicStatuses?.some((status) => !['complete', 'verified_multi'].includes(status))) {
        throw new Error(`Unsupported accepted epistemic status on dependency ${edge.questionId} → ${node.id}.`);
      }
    }
  }

  const indegree = new Map<string, number>(nodes.map((node) => [node.id, node.dependsOn.length]));
  const dependents = new Map<string, string[]>();
  for (const node of nodes) {
    for (const edge of node.dependsOn) {
      const list = dependents.get(edge.questionId) ?? [];
      list.push(node.id);
      dependents.set(edge.questionId, list);
    }
  }
  const queue = [...nodes].filter((node) => indegree.get(node.id) === 0).map((node) => node.id);
  let visited = 0;
  while (queue.length) {
    const id = queue.shift()!;
    visited += 1;
    for (const dependentId of dependents.get(id) ?? []) {
      const next = (indegree.get(dependentId) ?? 0) - 1;
      indegree.set(dependentId, next);
      if (next === 0) queue.push(dependentId);
    }
  }
  if (visited !== nodes.length) {
    const cycleNodes = [...indegree].filter(([, degree]) => degree > 0).map(([id]) => id);
    throw new Error(`Cycle detected in QuestionGrid dependencies: ${cycleNodes.join(', ')}`);
  }
  return byId;
}

/**
 * Produces the currently runnable wave only. Call again after wave outcomes
 * have been persisted; merely placing a prerequisite in a wave never
 * satisfies a dependent question.
 */
export function buildExecutionPlan(nodes: readonly QuestionNode[]): QuestionExecutionPlan {
  const byId = validateDag(nodes);
  const ready: QuestionNode[] = [];
  const blocked: BlockedQuestion[] = [];
  const deferredNodeIds: string[] = [];

  for (const node of nodes) {
    const terminalResearchResult = node.epistemicStatus === 'complete'
      || node.epistemicStatus === 'verified_multi'
      || node.disposition === 'not_found'
      || node.disposition === 'out_of_scope'
      || node.disposition === 'dismissed';
    if (!RUNNABLE_EXECUTION_STATES.has(node.executionState) || terminalResearchResult) {
      deferredNodeIds.push(node.id);
      continue;
    }

    let firstBlock: BlockedQuestion | undefined;
    for (const edge of node.dependsOn) {
      const prerequisite = byId.get(edge.questionId)!;
      const result = dependencySatisfaction(edge, prerequisite);
      if (!result.satisfied) {
        firstBlock = {
          nodeId: node.id,
          dependencyId: prerequisite.id,
          reason: result.reason,
          detail: result.detail,
        };
        break;
      }
    }
    if (firstBlock) blocked.push(firstBlock);
    else ready.push(node);
  }

  ready.sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));
  const waves = ready.length
    ? [{ waveIndex: 0, nodeIds: ready.map((node) => node.id), requiresCheckpoint: ready.some((node) => Boolean(node.checkpointRequired)) }]
    : [];

  return { waves, blocked, deferredNodeIds };
}
