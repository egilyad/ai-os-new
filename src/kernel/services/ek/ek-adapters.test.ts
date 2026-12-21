import { describe, expect, it } from 'vitest';
import type { KgdAnalysisStore } from '../../contracts/kgd';
import { KgdQueuedGapApprovalAdapter } from './kgd-gap-approval-adapter';
import { ConfiguredEkDomainTrustPolicy } from './domain-trust-policy';

describe('EK approval and trust adapters', () => {
  it('approves only the exact suggested query for a queued gap in the same corpus', async () => {
    const store = {
      async get() {
        return {
          analysisId: 'a1',
          corpus: { corpusId: 'c1', snapshotId: 's1', sourceIds: [], documentCount: 0, createdAt: '2026-01-01T00:00:00.000Z' },
          gaps: [{ gapId: 'g1', corpusId: 'c1', topicId: 't1', dimension: 'd1', kind: 'missing_coverage', severity: 'high', reason: 'missing', suggestedQuery: 'exact query', status: 'queued_for_enrichment', createdAt: '2026-01-01T00:00:00.000Z' }],
          topicIds: ['t1'], coverageMap: { corpusId: 'c1', snapshotId: 's1', dimensions: ['d1'], cells: [], generatedAt: '2026-01-01T00:00:00.000Z' },
          createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
        };
      },
    } as KgdAnalysisStore;
    const approval = new KgdQueuedGapApprovalAdapter(store);
    const input = { analysisId: 'a1', corpusId: 'c1', gapId: 'g1', query: 'exact query', category: 'primary_evidence' as const };
    expect(await approval.approveQuery(input)).toBe(true);
    expect(await approval.approveQuery({ ...input, query: 'modified query' })).toBe(false);
    expect(await approval.approveQuery({ ...input, corpusId: 'other' })).toBe(false);
  });

  it('marks unknown domains unassessed instead of assigning a default trust score', () => {
    const policy = new ConfiguredEkDomainTrustPolicy([], () => '2026-12-21T00:00:00.000Z');
    expect(policy.assess({ sourceId: 'x', domain: 'unknown.example', url: 'https://unknown.example' })).toMatchObject({
      trustScore: 0, assessmentStatus: 'unassessed', isPrimarySource: false,
    });
  });

  it('uses explicit domain rules and rejects duplicate rules', () => {
    const policy = new ConfiguredEkDomainTrustPolicy([
      { domain: 'www.example.org', trustScore: 0.82, isPrimarySource: true, notes: 'Explicitly curated rule.' },
    ], () => '2026-12-21T00:00:00.000Z');
    expect(policy.assess({ sourceId: 'x', domain: 'example.org', url: 'https://example.org' })).toMatchObject({
      trustScore: 0.82, assessmentStatus: 'assessed', isPrimarySource: true,
    });
    expect(() => new ConfiguredEkDomainTrustPolicy([
      { domain: 'example.org', trustScore: 0.8, isPrimarySource: false },
      { domain: 'www.example.org', trustScore: 0.7, isPrimarySource: false },
    ])).toThrow('Duplicate');
  });
});
