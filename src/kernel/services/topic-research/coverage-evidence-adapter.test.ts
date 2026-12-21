import { describe, expect, it } from 'vitest';
import type { TopicResearchSessionRecord } from '../../contracts/topic-research-persistence';
import { buildCoverageEvidenceRecords } from './coverage-evidence-adapter';

const session: TopicResearchSessionRecord = {
  id: 'trs-coverage', title: 'Coverage adapter', status: 'ready',
  profile: {
    version: 1, nodes: [{ id: 'profile-a', title: 'Architecture', tags: [] }],
    createdAt: '2026-12-21T10:00:00.000Z', updatedAt: '2026-12-21T10:00:00.000Z',
  },
  grid: {
    id: 'grid-1', topicTitle: 'Coverage adapter',
    nodes: [{
      id: 'q1', topicId: 'topic-1', profileNodeId: 'profile-a', dimension: 'architecture',
      text: 'How is persistence handled?', dependsOn: [], epistemicStatus: 'complete',
      executionState: 'pending', disposition: 'none', priority: 0.5,
    }],
    dimensions: ['architecture'], createdAt: '2026-12-21T10:00:00.000Z',
    updatedAt: '2026-12-21T10:00:00.000Z',
  },
  answerRevisions: [{
    id: 'answer-r1', questionId: 'q1', revision: 1, epistemicStatus: 'verified_multi',
    content: 'Answer', claimIds: ['claim-a'],
    claimSourceLinks: [{ claimId: 'claim-a', sourceRefId: 'source-a' }],
    sourceRefIds: ['source-a'], depthLevel: 3, perspectiveTags: ['researcher', 'practitioner'],
    implementationEvidenceIds: ['test-run-1'], unresolvedContradictionIds: [],
    crossCheckRecorded: true, knownUnknowns: ['Mobile persistence'],
    createdAt: '2026-12-21T10:01:00.000Z', createdBy: 'agent-a',
  }],
  sources: [{
    id: 'source-a', uri: 'https://example.test/source', title: 'Source',
    originClusterId: 'publisher-a', publicationDate: '2026-12-01T00:00:00.000Z',
    retrievedAt: '2026-12-21T10:01:00.000Z',
  }],
  coverageSnapshots: [], cycles: [], revision: 1,
  createdAt: '2026-12-21T10:00:00.000Z', updatedAt: '2026-12-21T10:01:00.000Z',
};

describe('buildCoverageEvidenceRecords', () => {
  it('preserves answer provenance and source independence metadata', () => {
    expect(buildCoverageEvidenceRecords(session)).toEqual([{
      profileNodeId: 'profile-a', questionId: 'q1', epistemicStatus: 'verified_multi',
      answerRevisionId: 'answer-r1', claimIds: ['claim-a'],
      claimSourceLinks: [{ claimId: 'claim-a', sourceId: 'source-a' }],
      sources: [{
        sourceId: 'source-a', originClusterId: 'publisher-a',
        publicationDate: '2026-12-01T00:00:00.000Z',
      }],
      depthLevel: 3, perspectiveTags: ['researcher', 'practitioner'],
      implementationEvidenceIds: ['test-run-1'], knownUnknowns: ['Mobile persistence'],
      unresolvedContradictionIds: [], crossCheckRecorded: true,
    }]);
  });

  it('does not assign unprofiled questions to an arbitrary profile direction', () => {
    const unprofiled = {
      ...session,
      grid: { ...session.grid, nodes: session.grid.nodes.map(({ profileNodeId: _profileNodeId, ...node }) => node) },
    };
    expect(buildCoverageEvidenceRecords(unprofiled)).toEqual([]);
  });
});
