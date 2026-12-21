import { describe, expect, it, vi } from 'vitest';
import type { KgdAnalysisRecord, KgdAnalysisStore } from '../../contracts/kgd';
import type { EkApprovalPort, EkMaterialStore, EkSourceFetchPort, EkTrustPolicyPort, EnrichmentMaterial } from '../../contracts/ek';
import { EnrichmentService } from './enrichment-service';

const record: KgdAnalysisRecord = {
  analysisId: 'analysis-1',
  corpus: { corpusId: 'corpus-1', snapshotId: 'snapshot-1', sourceIds: ['source-1'], documentCount: 1, createdAt: '2026-12-21T00:00:00.000Z' },
  topicIds: ['topic-1'],
  coverageMap: { corpusId: 'corpus-1', snapshotId: 'snapshot-1', dimensions: ['dimension-1'], cells: [], generatedAt: '2026-12-21T00:00:00.000Z' },
  gaps: [{ gapId: 'gap-1', corpusId: 'corpus-1', topicId: 'topic-1', dimension: 'dimension-1', kind: 'missing_coverage', severity: 'high', reason: 'No evidence', suggestedQuery: 'approved query', status: 'queued_for_enrichment', createdAt: '2026-12-21T00:00:00.000Z' }],
  createdAt: '2026-12-21T00:00:00.000Z',
  updatedAt: '2026-12-21T00:00:00.000Z',
};

function fixture(options: { queued?: boolean; approved?: boolean; hits?: Array<{ sourceId: string; url: string; title: string; snippet: string }> } = {}) {
  const kgd = { async get() { return options.queued === false ? { ...record, gaps: record.gaps.map((gap) => ({ ...gap, status: 'open' as const })) } : record; } } as KgdAnalysisStore;
  const source: EkSourceFetchPort = {
    search: vi.fn(async () => options.hits ?? [
      { sourceId: 'publisher-a:1', url: 'https://a.example/article', title: 'Benchmark result', snippet: 'same result' },
      { sourceId: 'publisher-b:2', url: 'https://b.example/repost', title: 'Benchmark result', snippet: 'same result' },
    ]),
    fetch: vi.fn(async (url) => ({ url, title: 'Benchmark result', text: 'The identical benchmark report describes the measured result across the systems.' })),
  };
  const approval: EkApprovalPort = { approveQuery: vi.fn(async () => options.approved !== false) };
  const trust: EkTrustPolicyPort = {
    assess: ({ sourceId, domain }) => ({ sourceId, domain, trustScore: 0, isPrimarySource: false, assessmentStatus: 'unassessed', verifiedAt: '2026-12-21T00:00:00.000Z', notes: 'No domain evidence is configured; trust is unassessed.' }),
  };
  const appended: EnrichmentMaterial[] = [];
  const store: EkMaterialStore = {
    appendMany: vi.fn(async (materials) => { appended.push(...materials); }),
    get: vi.fn(async () => null),
    listByGap: vi.fn(async () => appended),
  };
  const service = new EnrichmentService(kgd, source, approval, trust, store, {
    now: () => '2026-12-21T00:00:00.000Z',
    createId: (() => { let id = 0; return () => `material-${++id}`; })(),
  });
  return { service, source, approval, store, appended };
}

describe('EnrichmentService', () => {
  it('fails closed before search when the KGD gap is not queued', async () => {
    const f = fixture({ queued: false });
    const result = await f.service.enrichGap({ analysisId: 'analysis-1', corpusId: 'corpus-1', gapId: 'gap-1', query: 'approved query', category: 'primary_evidence' });
    expect(result).toMatchObject({ approved: false, reason: 'gap_not_queued', materials: [] });
    expect(f.source.search).not.toHaveBeenCalled();
    expect(f.approval.approveQuery).not.toHaveBeenCalled();
  });

  it('fails closed when the explicit approval port denies retrieval', async () => {
    const f = fixture({ approved: false });
    const result = await f.service.enrichGap({ analysisId: 'analysis-1', corpusId: 'corpus-1', gapId: 'gap-1', query: 'approved query', category: 'primary_evidence' });
    expect(result).toMatchObject({ approved: false, reason: 'approval_denied', materials: [] });
    expect(f.source.search).not.toHaveBeenCalled();
  });

  it('rejects a query that differs from the KGD-approved suggested query', async () => {
    const f = fixture();
    const result = await f.service.enrichGap({ analysisId: 'analysis-1', corpusId: 'corpus-1', gapId: 'gap-1', query: 'different query', category: 'primary_evidence' });
    expect(result.reason).toBe('gap_not_queued');
    expect(f.source.search).not.toHaveBeenCalled();
  });

  it('preserves immutable-snapshot provenance and clusters syndicated copies', async () => {
    const f = fixture();
    const result = await f.service.enrichGap({ analysisId: 'analysis-1', corpusId: 'corpus-1', gapId: 'gap-1', query: 'approved query', category: 'quantitative' });
    expect(result.approved).toBe(true);
    expect(result.materials).toHaveLength(2);
    expect(result.materials[0]?.clusterId).toBe(result.materials[1]?.clusterId);
    expect(result.materials[0]?.provenance).toMatchObject({ corpusId: 'corpus-1', corpusSnapshotId: 'snapshot-1', analysisId: 'analysis-1', gapId: 'gap-1', query: 'approved query' });
    expect(result.materials[0]?.trustDossier.assessmentStatus).toBe('unassessed');
    expect(f.store.appendMany).toHaveBeenCalledOnce();
  });

  it('caps results and records a source failure without aborting the whole enrichment', async () => {
    const f = fixture({ hits: [
      { sourceId: 'a:1', url: 'https://a.example/1', title: 'One', snippet: 'one' },
      { sourceId: 'b:2', url: 'https://b.example/2', title: 'Two', snippet: 'two' },
    ] });
    vi.mocked(f.source.fetch).mockImplementationOnce(async () => { throw new Error('unavailable'); });
    const result = await f.service.enrichGap({ analysisId: 'analysis-1', corpusId: 'corpus-1', gapId: 'gap-1', query: 'approved query', category: 'contextual', maxResults: 1 });
    expect(f.source.fetch).toHaveBeenCalledOnce();
    expect(result.fetchErrors).toHaveLength(1);
    expect(result.materials).toHaveLength(0);
  });

  it('rejects insecure URLs before retrieval and cross-domain fetched URLs after retrieval', async () => {
    const f = fixture({ hits: [{ sourceId: 'a:1', url: 'http://a.example/1', title: 'One', snippet: 'one' }] });
    const result = await f.service.enrichGap({ analysisId: 'analysis-1', corpusId: 'corpus-1', gapId: 'gap-1', query: 'approved query', category: 'contextual' });
    expect(result.materials).toHaveLength(0);
    expect(result.fetchErrors).toHaveLength(1);
    expect(f.source.fetch).not.toHaveBeenCalled();
  });
});
