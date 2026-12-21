import { describe, expect, it } from 'vitest';
import { exportTopicResearchMarkdown } from './topic-research-export';
import type { TopicResearchSessionRecord } from '../../contracts/topic-research-persistence';

const session: TopicResearchSessionRecord = {
  id: 'session-1', title: 'Research | topic', status: 'completed', revision: 4,
  createdAt: '2026-12-21T10:00:00.000Z', updatedAt: '2026-12-21T11:00:00.000Z',
  profile: { version: 1, createdAt: '2026-12-21T10:00:00.000Z', updatedAt: '2026-12-21T10:00:00.000Z',
    nodes: [{ id: 'p1', title: 'Core topic', description: 'Description', tags: ['main'] }] },
  grid: { id: 'g1', topicTitle: 'Research | topic', createdAt: '2026-12-21T10:00:00.000Z',
    updatedAt: '2026-12-21T10:30:00.000Z', dimensions: ['evidence'], nodes: [{
      id: 'q1', topicId: 'p1', profileNodeId: 'p1', dimension: 'evidence', text: 'What is known?',
      dependsOn: [], epistemicStatus: 'answered_shallow', executionState: 'pending',
      disposition: 'none', priority: 1, knownUnknowns: ['Unknown | detail'],
    }] },
  answerRevisions: [{
    id: 'a1', questionId: 'q1', revision: 1, epistemicStatus: 'answered_shallow',
    content: 'Answer body', claimIds: ['c1'], claimSourceLinks: [{ claimId: 'c1', sourceRefId: 's1' }],
    sourceRefIds: ['s1'], depthLevel: 1, perspectiveTags: ['technical'],
    implementationEvidenceIds: [], unresolvedContradictionIds: ['contradiction-1'],
    crossCheckRecorded: false, knownUnknowns: ['Unknown | detail'],
    createdAt: '2026-12-21T10:40:00.000Z', createdBy: 'executor',
  }],
  sources: [{ id: 's1', uri: 'https://example.com/a', title: 'Example source',
    retrievedAt: '2026-12-21T10:35:00.000Z', originClusterId: 'origin-1' }],
  coverageSnapshots: [{ id: 'cm1', sessionId: 'session-1', cycleNumber: 1, profileVersion: 1,
    gridVersion: 1, calculationVersion: 1, calculatedAt: '2026-12-21T10:50:00.000Z',
    dimensions: ['topic', 'uncertainty'], knownUnknowns: ['Unknown | detail'], cells: [{
      id: 'cell-1', profileNodeId: 'p1', dimension: 'uncertainty', state: 'supported',
      questionIds: ['q1'], answerRevisionIds: ['a1'], claimIds: ['c1'], sourceRefIds: ['s1'],
      explanation: 'Recorded explicitly', knownUnknowns: ['Unknown | detail'],
    }] }],
  cycles: [{ cycleNumber: 1, status: 'completed', gridVersion: 1,
    startedAt: '2026-12-21T10:00:00.000Z', updatedAt: '2026-12-21T11:00:00.000Z',
    completedAt: '2026-12-21T11:00:00.000Z', checkpoint: { processedQuestionIds: ['q1'] } }],
};

describe('exportTopicResearchMarkdown', () => {
  it('exports persisted provenance, answer history, coverage, unknowns and cycles', () => {
    const markdown = exportTopicResearchMarkdown(session);
    expect(markdown).toContain('# Topic Research Report');
    expect(markdown).toContain('Research \\| topic');
    expect(markdown).toContain('Answer body');
    expect(markdown).toContain('origin-1');
    expect(markdown).toContain('Unresolved contradiction IDs: contradiction-1');
    expect(markdown).toContain('Known unknowns: Unknown \\| detail');
    expect(markdown).toContain('| p1 | uncertainty | supported | q1 | a1 | c1 | s1 | Recorded explicitly |');
    expect(markdown).not.toMatch(/coverageRatio|overallCompleteness|topic completeness/i);
  });

  it('is byte-for-byte deterministic for the same persisted snapshot', () => {
    expect(exportTopicResearchMarkdown(session)).toBe(exportTopicResearchMarkdown(session));
  });

  it('does not mutate the persisted session snapshot', () => {
    const before = JSON.stringify(session);
    exportTopicResearchMarkdown(session);
    expect(JSON.stringify(session)).toBe(before);
  });
});
