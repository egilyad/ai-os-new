import type { ExecutionWave, QuestionNode } from '../../contracts/topic-research-system';

/** Topologically groups a question DAG into sequential execution waves. */
export function buildExecutionWaves(nodes: readonly QuestionNode[]): ExecutionWave[] {
  const byId = new Map<string, QuestionNode>();
  for (const node of nodes) {
    if (!node.id.trim()) throw new Error('QuestionGrid node IDs must be non-empty.');
    if (byId.has(node.id)) throw new Error(`Duplicate QuestionGrid node ID: ${node.id}`);
    byId.set(node.id, node);
  }
  for (const node of nodes) {
    for (const dependency of node.dependsOn) {
      if (!byId.has(dependency)) throw new Error(`Missing QuestionGrid dependency ${dependency} referenced by ${node.id}.`);
      if (dependency === node.id) throw new Error(`Cycle detected in QuestionGrid dependencies: ${node.id}`);
    }
  }
  const remaining = new Set(nodes.map((node) => node.id));
  const completed = new Set<string>();
  const waves: ExecutionWave[] = [];
  let waveIndex = 0;
  while (remaining.size) {
    const ready = [...remaining].map((id) => byId.get(id)!)
      .filter((node) => node.dependsOn.every((dependency) => completed.has(dependency)))
      .sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));
    if (!ready.length) throw new Error(`Cycle detected in QuestionGrid dependencies: ${[...remaining].join(', ')}`);
    waves.push({ waveIndex, nodeIds: ready.map((node) => node.id), requiresCheckpoint: ready.some((node) => Boolean(node.checkpointRequired)) });
    for (const node of ready) { remaining.delete(node.id); completed.add(node.id); }
    waveIndex += 1;
  }
  return waves;
}
