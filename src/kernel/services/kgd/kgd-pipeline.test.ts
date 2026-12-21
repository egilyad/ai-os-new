import { describe, expect, it, vi } from 'vitest';
import type { KgdClaimsExtractionResult, KgdCrossCheckResult } from '../../contracts/kgd';
import { KgdPipeline } from './kgd-pipeline';
import type { KgdClaimsExtractor } from './kgd-claims-extractor';
import type { KgdCrossCheckVerifier } from './kgd-cross-check-verifier';
import type { KgdService } from './kgd-service';

const corpus = {
  corpusId: 'wiki',
  snapshotId: 'snapshot-1',
  sourceIds: ['doc-1', 'doc-2'],
  documentCount: 2,
  createdAt: '2026-12-21T00:00:00.000Z',
};
const sources = [
  { sourceId: 'doc-1', text: 'The store is append-only.' },
  { sourceId: 'doc-2', text: 'The store allows mutation.' },
];
const extraction: KgdClaimsExtractionResult = {
  claims: [
    { claimId: 'a', topicId: 'storage', dimension: 'architecture', text: 'Append-only store', sourceId: 'doc-1', confidence: 0.9, category: 'fact', normalizedText: 'append-only', qualifiers: null, evidence: { quote: 'The store is append-only.', startOffset: 0, endOffset: 25 }, extraction: { provider: 'mock', model: 'm1', extractedAt: 'now' } },
    { claimId: 'b', topicId: 'storage', dimension: 'architecture', text: 'Mutable store', sourceId: 'doc-2', confidence: 0.8, category: 'fact', normalizedText: 'mutable', qualifiers: null, evidence: { quote: 'The store allows mutation.', startOffset: 0, endOffset: 26 }, extraction: { provider: 'mock', model: 'm1', extractedAt: 'now' } },
  ],
  provider: 'mock', model: 'm1', extractedAt: 'now',
};
const crossCheck: KgdCrossCheckResult = {
  assessments: [{ assessmentId: 'x', leftClaimId: 'a', rightClaimId: 'b', relation: 'contradicts', rationale: 'Incompatible storage behavior', confidence: 0.9, provider: 'mock', model: 'm1', assessedAt: 'now' }],
  provider: 'mock', model: 'm1', assessedAt: 'now',
};

describe('KgdPipeline', () => {
  it('runs extraction, cross-check and snapshot analysis in order', async () => {
    const extractor = { extract: vi.fn().mockResolvedValue(extraction) };
    const verifier = { verify: vi.fn().mockResolvedValue(crossCheck) };
    const analysisService = { analyze: vi.fn().mockResolvedValue({ analysisId: 'analysis-1' }) };
    const pipeline = new KgdPipeline(
      extractor as unknown as KgdClaimsExtractor,
      verifier as unknown as KgdCrossCheckVerifier,
      analysisService as unknown as KgdService,
    );
    const result = await pipeline.run({
      corpus, sources, topicIds: ['storage'], dimensions: ['architecture'],
      provider: 'mock', model: 'm1',
    });
    expect(extractor.extract).toHaveBeenCalledOnce();
    expect(verifier.verify).toHaveBeenCalledOnce();
    expect(analysisService.analyze).toHaveBeenCalledWith(expect.objectContaining({
      corpus, topicIds: ['storage'], dimensions: ['architecture'],
      claims: expect.arrayContaining([
        expect.objectContaining({ claimId: 'a', contradictsClaimIds: ['b'] }),
        expect.objectContaining({ claimId: 'b', contradictsClaimIds: ['a'] }),
      ]),
      evidence: expect.objectContaining({
        claims: expect.objectContaining({
          claims: expect.arrayContaining([
            expect.objectContaining({ claimId: 'a', contradictsClaimIds: ['b'] }),
            expect.objectContaining({ claimId: 'b', contradictsClaimIds: ['a'] }),
          ]),
        }),
        crossCheck,
      }),
    }));
    expect(result).toEqual({ analysis: { analysisId: 'analysis-1' }, extraction, crossCheck });
  });

  it('does not persist a partial analysis when extraction fails', async () => {
    const failure = new Error('chunk extraction failed');
    const extractor = { extract: vi.fn().mockRejectedValue(failure) };
    const verifier = { verify: vi.fn() };
    const analysisService = { analyze: vi.fn() };
    const pipeline = new KgdPipeline(
      extractor as unknown as KgdClaimsExtractor,
      verifier as unknown as KgdCrossCheckVerifier,
      analysisService as unknown as KgdService,
    );

    await expect(pipeline.run({
      corpus, sources, topicIds: ['storage'], dimensions: ['architecture'],
      provider: 'mock', model: 'm1',
    })).rejects.toBe(failure);
    expect(verifier.verify).not.toHaveBeenCalled();
    expect(analysisService.analyze).not.toHaveBeenCalled();
  });

  it('does not persist a partial analysis when cross-check fails', async () => {
    const failure = new Error('cross-check batch failed');
    const extractor = { extract: vi.fn().mockResolvedValue(extraction) };
    const verifier = { verify: vi.fn().mockRejectedValue(failure) };
    const analysisService = { analyze: vi.fn() };
    const pipeline = new KgdPipeline(
      extractor as unknown as KgdClaimsExtractor,
      verifier as unknown as KgdCrossCheckVerifier,
      analysisService as unknown as KgdService,
    );

    await expect(pipeline.run({
      corpus, sources, topicIds: ['storage'], dimensions: ['architecture'],
      provider: 'mock', model: 'm1',
    })).rejects.toBe(failure);
    expect(extractor.extract).toHaveBeenCalledOnce();
    expect(analysisService.analyze).not.toHaveBeenCalled();
  });

  it('rejects source sets that do not exactly match the immutable snapshot before model calls', async () => {
    const extractor = { extract: vi.fn() };
    const verifier = { verify: vi.fn() };
    const analysisService = { analyze: vi.fn() };
    const pipeline = new KgdPipeline(
      extractor as unknown as KgdClaimsExtractor,
      verifier as unknown as KgdCrossCheckVerifier,
      analysisService as unknown as KgdService,
    );
    await expect(pipeline.run({
      corpus, sources: [sources[0]!], topicIds: ['storage'],
      dimensions: ['architecture'], provider: 'mock', model: 'm1',
    })).rejects.toThrow(/exactly match/);
    expect(extractor.extract).not.toHaveBeenCalled();
    expect(verifier.verify).not.toHaveBeenCalled();
    expect(analysisService.analyze).not.toHaveBeenCalled();
  });
});
