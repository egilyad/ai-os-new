import { describe, expect, it } from 'vitest';
import { buildExecutionWaves } from './question-grid-planner';
import { computeCoverageMatrix } from './coverage-matrix';
import type { QuestionGrid } from '../../contracts/topic-research-system';

describe('Topic Research System planner & coverage matrix', () => {
  it('plans DAG waves respecting dependencies and detects cycles', () => {
    const waves = buildExecutionWaves([
      { id: 'q1', topicId: 't1', dimension: 'arch', text: 'Core?', dependsOn: [], status: 'answered', priority: 10 },
      { id: 'q2', topicId: 't1', dimension: 'cost', text: 'Cost?', dependsOn: ['q1'], status: 'pending', priority: 5, checkpointRequired: true },
    ]);
    expect(waves).toHaveLength(2);
    expect(waves[0]?.nodeIds).toEqual(['q1']);
    expect(waves[1]?.requiresCheckpoint).toBe(true);
    expect(() => buildExecutionWaves([
      { id: 'a', topicId: 't', dimension: 'd', text: 'A', dependsOn: ['b'], status: 'pending', priority: 1 },
      { id: 'b', topicId: 't', dimension: 'd', text: 'B', dependsOn: ['a'], status: 'pending', priority: 1 },
    ])).toThrow(/Cycle detected/);
  });
  it('rejects missing dependency references', () => {
    expect(() => buildExecutionWaves([
      { id: 'a', topicId: 't', dimension: 'd', text: 'A', dependsOn: ['missing'], status: 'pending', priority: 1 },
    ])).toThrow(/Missing QuestionGrid dependency/);
  });
  it('computes coverage ratio and deduplicates knownUnknowns', () => {
    const grid: QuestionGrid = {
      id: 'g1', topicTitle: 'Browser Agents', dimensions: ['security', 'ux'],
      createdAt: '2026-12-21T00:00:00Z', updatedAt: '2026-12-21T00:00:00Z',
      nodes: [
        { id: 'q1', topicId: 't', dimension: 'security', text: 'Auth?', dependsOn: [], status: 'answered', priority: 1, knownUnknowns: ['Mobile cookie persistence'] },
        { id: 'q2', topicId: 't', dimension: 'ux', text: 'Takeover?', dependsOn: [], status: 'pending', priority: 1, knownUnknowns: ['Mobile cookie persistence'] },
      ],
    };
    const matrix = computeCoverageMatrix(grid);
    expect(matrix.coverageRatio).toBe(0.5);
    expect(matrix.knownUnknowns).toEqual(['Mobile cookie persistence']);
  });
});
