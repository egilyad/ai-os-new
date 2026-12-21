import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { KgdAnalysisRecord } from '../../contracts/kgd';
import { DexieKgdAnalysisStore } from './dexie-kgd-analysis-store';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  put: vi.fn(),
  toArray: vi.fn(),
  transaction: vi.fn(async (_mode: string, _table: unknown, callback: () => Promise<void>) => callback()),
}));

vi.mock('../database-service', () => ({
  getDexieDb: () => ({
    keyValue: { get: mocks.get, put: mocks.put, toArray: mocks.toArray },
    transaction: mocks.transaction,
  }),
}));

const record: KgdAnalysisRecord = {
  analysisId: 'analysis-1',
  corpus: {
    corpusId: 'wiki-brain', snapshotId: 'snapshot-1',
    sourceIds: ['page:1'], documentCount: 1, createdAt: '2026-12-21T10:00:00.000Z',
  },
  topicIds: ['memory'],
  coverageMap: {
    corpusId: 'wiki-brain', snapshotId: 'snapshot-1', dimensions: ['architecture'],
    cells: [{
      topicId: 'memory', dimension: 'architecture', claimCount: 0, uniqueSourceCount: 0,
      avgConfidence: 0, hasContradiction: false, status: 'missing',
    }],
    generatedAt: '2026-12-21T10:01:00.000Z',
  },
  gaps: [{
    gapId: 'gap-1', corpusId: 'wiki-brain', topicId: 'memory', dimension: 'architecture',
    kind: 'missing_coverage', severity: 'high', reason: 'No claims.',
    suggestedQuery: 'memory architecture primary source', status: 'open',
    createdAt: '2026-12-21T10:01:00.000Z',
  }],
  createdAt: '2026-12-21T10:01:00.000Z',
  updatedAt: '2026-12-21T10:01:00.000Z',
};

describe('DexieKgdAnalysisStore', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.get.mockResolvedValue({ id: 'kgd:analysis:analysis-1', value: record, version: 1 });
    mocks.toArray.mockResolvedValue([{ id: 'kgd:analysis:analysis-1', value: record, version: 1 }]);
  });

  it('rejects corrupted records and key/value identity mismatches at the storage boundary', async () => {
    mocks.get.mockResolvedValueOnce({ id: 'kgd:analysis:analysis-1', value: { ...record, gaps: [{ ...record.gaps[0], status: 'broken' }] } });
    await expect(new DexieKgdAnalysisStore().get('analysis-1')).rejects.toThrow(/corrupted or incompatible/);

    mocks.toArray.mockResolvedValueOnce([{ id: 'kgd:analysis:analysis-1', value: { ...record, analysisId: 'another-id' } }]);
    await expect(new DexieKgdAnalysisStore().list()).rejects.toThrow(/corrupted or incompatible/);
  });

  it('rejects internally inconsistent coverage and evidence relationships', async () => {
    const baseEvidence = {
      claims: { claims: [], provider: 'test-provider', model: 'test-model', extractedAt: '2026-12-21T10:01:00.000Z' },
      crossCheck: { assessments: [], provider: 'test-provider', model: 'test-model', assessedAt: '2026-12-21T10:01:00.000Z' },
    };

    mocks.get.mockResolvedValueOnce({
      id: 'kgd:analysis:analysis-1',
      value: {
        ...record,
        coverageMap: {
          ...record.coverageMap,
          cells: [{ ...record.coverageMap.cells[0], claimCount: 1, uniqueSourceCount: 1 }],
        },
        evidence: baseEvidence,
      },
    });
    await expect(new DexieKgdAnalysisStore().get('analysis-1')).rejects.toThrow(/corrupted or incompatible/);

    mocks.get.mockResolvedValueOnce({
      id: 'kgd:analysis:analysis-1',
      value: {
        ...record,
        evidence: {
          ...baseEvidence,
          claims: {
            ...baseEvidence.claims,
            claims: [{
              claimId: 'foreign-claim', topicId: 'memory', dimension: 'architecture',
              text: 'Claim', sourceId: 'not-in-snapshot', confidence: 0.8,
              category: 'fact', normalizedText: 'claim', qualifiers: null,
              evidence: { quote: 'Claim', startOffset: 0, endOffset: 5 },
              extraction: { provider: 'test-provider', model: 'test-model', extractedAt: '2026-12-21T10:01:00.000Z' },
            }],
          },
        },
      },
    });
    await expect(new DexieKgdAnalysisStore().get('analysis-1')).rejects.toThrow(/corrupted or incompatible/);

    mocks.get.mockResolvedValueOnce({
      id: 'kgd:analysis:analysis-1',
      value: {
        ...record,
        evidence: {
          ...baseEvidence,
          crossCheck: {
            ...baseEvidence.crossCheck,
            assessments: [{
              assessmentId: 'orphan-assessment', leftClaimId: 'missing-a', rightClaimId: 'missing-b',
              relation: 'related', rationale: 'Unknown claims.', confidence: 0.5,
              provider: 'test-provider', model: 'test-model', assessedAt: '2026-12-21T10:01:00.000Z',
            }],
          },
        },
      },
    });
    await expect(new DexieKgdAnalysisStore().get('analysis-1')).rejects.toThrow(/corrupted or incompatible/);
  });

  it('rejects thin-gap classifications that disagree with source coverage', async () => {
    const thinRecord: KgdAnalysisRecord = {
      ...record,
      coverageMap: {
        ...record.coverageMap,
        cells: [{
          topicId: 'memory', dimension: 'architecture', claimCount: 1,
          uniqueSourceCount: 1, avgConfidence: 0.8, hasContradiction: false, status: 'thin',
        }],
      },
      gaps: [{
        ...record.gaps[0]!,
        kind: 'low_confidence',
        severity: 'low',
        reason: 'Incorrectly classified as low confidence.',
      }],
    };
    mocks.get.mockResolvedValueOnce({
      id: 'kgd:analysis:analysis-1', value: thinRecord, version: 1,
    });

    await expect(new DexieKgdAnalysisStore().get('analysis-1'))
      .rejects.toThrow(/corrupted or incompatible/);
  });

  it('accepts a coherent contradiction graph and matching coverage aggregates', async () => {
    const contradictoryRecord: KgdAnalysisRecord = {
      ...record,
      coverageMap: {
        ...record.coverageMap,
        cells: [{
          topicId: 'memory', dimension: 'architecture', claimCount: 2,
          uniqueSourceCount: 1, avgConfidence: 0.8, hasContradiction: true, status: 'contradictory',
        }],
      },
      gaps: [{
        ...record.gaps[0]!,
        kind: 'contradiction',
        severity: 'critical',
        reason: 'Conflicting claims detected.',
        suggestedQuery: 'memory architecture evidence comparison',
      }],
      evidence: {
        claims: {
          claims: [{
            claimId: 'claim-a', topicId: 'memory', dimension: 'architecture',
            text: 'The store is append-only.', sourceId: 'page:1', confidence: 0.9,
            category: 'fact', normalizedText: 'append-only', qualifiers: null,
            evidence: { quote: 'One', startOffset: 0, endOffset: 3 },
            contradictsClaimIds: ['claim-b'],
            extraction: { provider: 'test-provider', model: 'test-model', extractedAt: '2026-12-21T10:01:00.000Z' },
          }, {
            claimId: 'claim-b', topicId: 'memory', dimension: 'architecture',
            text: 'The store is mutable.', sourceId: 'page:1', confidence: 0.7,
            category: 'fact', normalizedText: 'mutable', qualifiers: null,
            evidence: { quote: 'Two', startOffset: 4, endOffset: 7 },
            contradictsClaimIds: ['claim-a'],
            extraction: { provider: 'test-provider', model: 'test-model', extractedAt: '2026-12-21T10:01:00.000Z' },
          }],
          provider: 'test-provider', model: 'test-model', extractedAt: '2026-12-21T10:01:00.000Z',
        },
        crossCheck: {
          assessments: [{
            assessmentId: 'assessment-a-b', leftClaimId: 'claim-a', rightClaimId: 'claim-b',
            relation: 'contradicts', rationale: 'The statements conflict.', confidence: 0.9,
            provider: 'test-provider', model: 'test-model', assessedAt: '2026-12-21T10:02:00.000Z',
          }],
          provider: 'test-provider', model: 'test-model', assessedAt: '2026-12-21T10:02:00.000Z',
        },
      },
    };
    mocks.get.mockResolvedValueOnce({
      id: 'kgd:analysis:analysis-1', value: contradictoryRecord, version: 1,
    });

    await expect(new DexieKgdAnalysisStore().get('analysis-1')).resolves.toEqual(contradictoryRecord);
  });

  it('allows gap status changes while preserving immutable snapshot metadata', async () => {
    const updated: KgdAnalysisRecord = {
      ...record,
      gaps: record.gaps.map((gap) => ({ ...gap, status: 'resolved' })),
      updatedAt: '2026-12-21T10:02:00.000Z',
    };

    await new DexieKgdAnalysisStore().save(updated, record.updatedAt);

    expect(mocks.put).toHaveBeenCalledWith(expect.objectContaining({ value: updated, version: 2 }));
  });

  it('rejects changes to corpus source membership even when the snapshot ID is unchanged', async () => {
    const tampered: KgdAnalysisRecord = {
      ...record,
      corpus: { ...record.corpus, sourceIds: ['page:1', 'page:2'], documentCount: 2 },
      updatedAt: '2026-12-21T10:02:00.000Z',
    };

    await expect(new DexieKgdAnalysisStore().save(tampered, record.updatedAt))
      .rejects.toThrow(/snapshot, topics, creation time, coverage, evidence and gap metadata are immutable/);
    expect(mocks.put).not.toHaveBeenCalled();
  });

  it('rejects changes to gap rationale or suggested query while allowing status-only updates', async () => {
    const tampered: KgdAnalysisRecord = {
      ...record,
      gaps: record.gaps.map((gap) => ({ ...gap, reason: 'Changed rationale.' })),
      updatedAt: '2026-12-21T10:02:00.000Z',
    };

    await expect(new DexieKgdAnalysisStore().save(tampered, record.updatedAt))
      .rejects.toThrow(/gap metadata are immutable/);
    expect(mocks.put).not.toHaveBeenCalled();
  });
});
