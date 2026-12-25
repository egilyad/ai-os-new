import { describe, expect, it } from 'vitest';
import type { KgdAnalysisRecord, KgdAnalysisStore } from '../../contracts/kgd';
import { KgdService } from './kgd-service';

class MemoryKgdStore implements KgdAnalysisStore {
  readonly records = new Map<string, KgdAnalysisRecord>();
  async create(record: KgdAnalysisRecord) {
    if (this.records.has(record.analysisId)) throw new Error('duplicate analysis');
    this.records.set(record.analysisId, record);
  }
  async get(id: string) { return this.records.get(id) ?? null; }
  async list() { return [...this.records.values()]; }
  async save(record: KgdAnalysisRecord, expectedUpdatedAt: string) {
    const current = this.records.get(record.analysisId);
    if (!current || current.updatedAt !== expectedUpdatedAt) throw new Error('stale write');
    this.records.set(record.analysisId, record);
  }
}

const corpus = {
  corpusId: 'wiki-main',
  snapshotId: 'snapshot-2026-12-21',
  sourceIds: ['article-1', 'article-2'],
  documentCount: 2,
  createdAt: '2026-12-21T08:00:00.000Z',
};

describe('KgdService', () => {
  it('creates and persists a snapshot-scoped coverage map and ordered gaps', async () => {
    const store = new MemoryKgdStore();
    const service = new KgdService(store, {
      now: () => '2026-12-21T10:00:00.000Z',
      createId: () => 'kgd-1',
    });
    const record = await service.analyze({
      corpus,
      topicIds: ['memory', 'agents'],
      dimensions: ['architecture', 'evaluation'],
      claims: [
        { claimId: 'c1', topicId: 'memory', dimension: 'architecture', text: 'Graph-backed memory', sourceId: 'article-1', confidence: 0.9 },
        { claimId: 'c2', topicId: 'memory', dimension: 'architecture', text: 'Versioned graph memory', sourceId: 'article-2', confidence: 0.85 },
      ],
    });
    expect(record.analysisId).toBe('kgd-1');
    expect(record.coverageMap.snapshotId).toBe(corpus.snapshotId);
    expect(record.coverageMap.cells).toHaveLength(4);
    expect(record.coverageMap.cells.find((cell) => cell.topicId === 'memory' && cell.dimension === 'architecture')?.status).toBe('covered');
    expect(record.gaps[0]?.severity).toBe('high');
    expect(await service.getAnalysis('kgd-1')).toEqual(record);
    expect(await service.listAnalyses()).toEqual([record]);
  });

  it('rejects a corpus document count that differs from its source IDs', async () => {
    const service = new KgdService(new MemoryKgdStore(), { createId: () => 'kgd-count' });
    await expect(service.analyze({
      corpus: { ...corpus, documentCount: 1 },
      topicIds: ['memory'],
      dimensions: ['architecture'],
      claims: [],
    })).rejects.toThrow(/documentCount must equal the unique source ID count/);
  });

  it('rejects claims outside the immutable corpus snapshot', async () => {
    const service = new KgdService(new MemoryKgdStore(), { createId: () => 'kgd-x' });
    await expect(service.analyze({
      corpus,
      topicIds: ['memory'],
      dimensions: ['architecture'],
      claims: [{
        claimId: 'foreign', topicId: 'memory', dimension: 'architecture',
        text: 'Untrusted source claim', sourceId: 'not-in-snapshot', confidence: 0.9,
      }],
    })).rejects.toThrow(/outside the selected corpus snapshot/);
  });

  it('rejects unknown contradiction references and duplicate claim IDs', async () => {
    const service = new KgdService(new MemoryKgdStore(), { createId: () => 'kgd-x' });
    await expect(service.analyze({
      corpus, topicIds: ['memory'], dimensions: ['architecture'],
      claims: [{
        claimId: 'c1', topicId: 'memory', dimension: 'architecture',
        text: 'Claim', sourceId: 'article-1', confidence: 0.9, contradictsClaimIds: ['missing'],
      }],
    })).rejects.toThrow(/unknown claim/);

    await expect(service.analyze({
      corpus, topicIds: ['memory'], dimensions: ['architecture'],
      claims: [
        { claimId: 'same', topicId: 'memory', dimension: 'architecture', text: 'A', sourceId: 'article-1', confidence: 0.9 },
        { claimId: 'same', topicId: 'memory', dimension: 'architecture', text: 'B', sourceId: 'article-2', confidence: 0.8 },
      ],
    })).rejects.toThrow(/unique/);
  });

  it('updates only the selected gap status while preserving snapshot evidence', async () => {
    const store = new MemoryKgdStore();
    let tick = 0;
    const service = new KgdService(store, {
      createId: () => 'kgd-status',
      now: () => `2026-12-21T10:00:0${tick++}.000Z`,
    });
    const created = await service.analyze({
      corpus, topicIds: ['memory'], dimensions: ['architecture', 'evaluation'], claims: [],
    });
    const target = created.gaps[0]!;
    const updated = await service.updateGapStatus(created.analysisId, target.gapId, 'queued_for_enrichment');
    expect(updated.gaps.find((gap) => gap.gapId === target.gapId)?.status).toBe('queued_for_enrichment');
    expect(updated.coverageMap).toEqual(created.coverageMap);
    expect(updated.corpus.snapshotId).toBe(created.corpus.snapshotId);
  });

  it('advances updatedAt monotonically when the clock returns the same timestamp', async () => {
    const store = new MemoryKgdStore();
    const fixedNow = '2026-12-21T10:00:00.000Z';
    const service = new KgdService(store, { createId: () => 'kgd-monotonic', now: () => fixedNow });
    const created = await service.analyze({
      corpus, topicIds: ['memory'], dimensions: ['architecture'], claims: [],
    });
    const gap = created.gaps[0]!;
    const first = await service.updateGapStatus(created.analysisId, gap.gapId, 'resolved');
    const second = await service.updateGapStatus(created.analysisId, gap.gapId, 'open');
    expect(first.updatedAt).toBe('2026-12-21T10:00:00.001Z');
    expect(second.updatedAt).toBe('2026-12-21T10:00:00.002Z');
  });

  it('persists immutable extraction and cross-check evidence with the analysis', async () => {
    const store = new MemoryKgdStore();
    const service = new KgdService(store, { createId: () => 'kgd-evidence', now: () => '2026-12-21T12:00:00.000Z' });
    const evidence = {
      claims: {
        claims: [{
          claimId: 'claim-1', topicId: 'memory', dimension: 'architecture',
          text: 'Graph memory', sourceId: 'article-1', confidence: 0.9,
          category: 'fact' as const, normalizedText: 'graph memory', qualifiers: null,
          evidence: { quote: 'Graph memory', startOffset: 0, endOffset: 12, sourceVersion: 'v1', sourceHash: 'sha256:abc' },
          extraction: { provider: 'test-provider', model: 'test-model', extractedAt: '2026-12-21T11:00:00.000Z' },
        }, {
          claimId: 'claim-2', topicId: 'memory', dimension: 'architecture',
          text: 'Graph memory supports persistence', sourceId: 'article-1', confidence: 0.8,
          category: 'fact' as const, normalizedText: 'graph memory persistence', qualifiers: null,
          evidence: { quote: 'Graph memory', startOffset: 0, endOffset: 12, sourceVersion: 'v1', sourceHash: 'sha256:abc' },
          extraction: { provider: 'test-provider', model: 'test-model', extractedAt: '2026-12-21T11:00:00.000Z' },
        }],
        provider: 'test-provider', model: 'test-model', extractedAt: '2026-12-21T11:00:00.000Z',
      },
      crossCheck: {
        assessments: [{
          assessmentId: 'assessment-1', leftClaimId: 'claim-1', rightClaimId: 'claim-2',
          relation: 'insufficient_evidence' as const, rationale: 'No comparison available.',
          confidence: 0.2, provider: 'test-provider', model: 'test-model', assessedAt: '2026-12-21T11:01:00.000Z',
        }],
        provider: 'test-provider', model: 'test-model', assessedAt: '2026-12-21T11:01:00.000Z',
      },
    };
    const record = await service.analyze({
      corpus, topicIds: ['memory'], dimensions: ['architecture'], claims: [
        { claimId: 'claim-1', topicId: 'memory', dimension: 'architecture', text: 'Graph memory', sourceId: 'article-1', confidence: 0.9 },
        { claimId: 'claim-2', topicId: 'memory', dimension: 'architecture', text: 'Graph memory supports persistence', sourceId: 'article-1', confidence: 0.8 },
      ],
      evidence,
    });
    expect(record.evidence).toEqual(evidence);
    expect(await service.getAnalysis(record.analysisId)).toEqual(record);
    expect(await service.updateGapStatus(record.analysisId, record.gaps[0]!.gapId, 'resolved')).toMatchObject({
      evidence,
    });
  });

  it('refuses status changes for unknown gaps and analyses', async () => {
    const service = new KgdService(new MemoryKgdStore(), { createId: () => 'kgd-empty' });
    await expect(service.updateGapStatus('missing', 'gap', 'resolved')).rejects.toThrow(/analysis not found/);
  });
});
