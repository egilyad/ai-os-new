import { describe, expect, it, vi } from 'vitest';
import type { ILLMClientService } from '../../contracts/provider-adapter';
import { KgdClaimsExtractionError, KgdClaimsExtractor } from './kgd-claims-extractor';

const sourceText = 'The system stores versioned graph memory. It may improve retrieval.';

function mockLlm(payload: unknown) {
  const chat = vi.fn<ILLMClientService['chat']>(async () => ({
    content: JSON.stringify(payload), latency: 1, tokens: 10,
  }));
  return { chat, service: { chat } as unknown as ILLMClientService };
}

describe('KgdClaimsExtractor', () => {
  it('extracts claims with exact source offsets and explicit provenance', async () => {
    const { chat, service } = mockLlm({ claims: [{
      text: 'The system stores versioned graph memory.',
      normalizedText: 'system stores versioned graph memory',
      category: 'fact',
      qualifiers: null,
      quote: 'The system stores versioned graph memory.',
      startOffset: 0,
      endOffset: 41,
      topicId: 'memory',
      dimension: 'architecture',
      confidence: 0.94,
    }] });
    const extractor = new KgdClaimsExtractor(service, {
      now: () => '2026-12-21T12:00:00.000Z',
      createId: () => 'claim-1',
    });
    const result = await extractor.extract({
      sources: [{ sourceId: 'doc-1', text: sourceText, version: 'v3', contentHash: 'sha256:abc' }],
      topicIds: ['memory'],
      dimensions: ['architecture'],
      provider: 'mock',
      model: 'mock-model',
    });
    expect(result.claims[0]).toMatchObject({
      claimId: 'claim-1', sourceId: 'doc-1', category: 'fact',
      evidence: { quote: 'The system stores versioned graph memory.', startOffset: 0, endOffset: 41, sourceVersion: 'v3', sourceHash: 'sha256:abc' },
      extraction: { provider: 'mock', model: 'mock-model' },
    });
    expect(chat).toHaveBeenCalledTimes(1);
  });

  it('rejects fabricated quotes even when the JSON schema is valid', async () => {
    const { service } = mockLlm({ claims: [{
      text: 'A fabricated fact.', normalizedText: 'fabricated fact', category: 'fact',
      qualifiers: null, quote: 'This text is not in the source.', startOffset: 0,
      endOffset: 31, topicId: 'memory', dimension: 'architecture', confidence: 0.8,
    }] });
    const extractor = new KgdClaimsExtractor(service);
    await expect(extractor.extract({
      sources: [{ sourceId: 'doc-1', text: sourceText }],
      topicIds: ['memory'], dimensions: ['architecture'], provider: 'mock', model: 'm1',
    })).rejects.toBeInstanceOf(KgdClaimsExtractionError);
  });

  it('rejects unknown topic/dimension and malformed output', async () => {
    const { service } = mockLlm({ claims: [{
      text: 'The system stores versioned graph memory.', normalizedText: 'memory',
      category: 'fact', qualifiers: null, quote: 'The system stores versioned graph memory.',
      startOffset: 0, endOffset: 41, topicId: 'unknown', dimension: 'architecture', confidence: 0.9,
    }] });
    const extractor = new KgdClaimsExtractor(service);
    await expect(extractor.extract({
      sources: [{ sourceId: 'doc-1', text: sourceText }],
      topicIds: ['memory'], dimensions: ['architecture'], provider: 'mock', model: 'm1',
    })).rejects.toBeInstanceOf(KgdClaimsExtractionError);

    const malformed = new KgdClaimsExtractor(mockLlm({ nope: [] }).service);
    await expect(malformed.extract({
      sources: [{ sourceId: 'doc-1', text: sourceText }],
      topicIds: ['memory'], dimensions: ['architecture'], provider: 'mock', model: 'm1',
    })).rejects.toBeInstanceOf(KgdClaimsExtractionError);
  });

  it('chunks long documents, translates offsets and deduplicates overlap claims', async () => {
    const quote = 'TARGET CLAIM.';
    const longText = 'x'.repeat(9500) + quote + 'y'.repeat(2_000);
    let callIndex = 0;
    const chat = vi.fn<ILLMClientService['chat']>(async () => {
      const startOffset = callIndex++ === 0 ? 9_500 : 700;
      return {
        content: JSON.stringify({ claims: [{
          text: quote, normalizedText: 'target claim', category: 'fact',
          qualifiers: null, quote, startOffset, endOffset: startOffset + quote.length,
          topicId: 'memory', dimension: 'architecture', confidence: 0.9,
        }] }),
        latency: 1, tokens: 10,
      };
    });
    const extractor = new KgdClaimsExtractor({ chat } as unknown as ILLMClientService, {
      createId: () => 'long-claim',
    });

    const result = await extractor.extract({
      sources: [{ sourceId: 'long-doc', text: longText }],
      topicIds: ['memory'], dimensions: ['architecture'],
      provider: 'mock', model: 'm1',
    });

    expect(chat).toHaveBeenCalledTimes(2);
    expect(result.claims).toHaveLength(1);
    expect(result.claims[0]?.evidence).toMatchObject({
      quote, startOffset: 9_500, endOffset: 9_500 + quote.length,
    });
    expect(longText.slice(
      result.claims[0]!.evidence.startOffset,
      result.claims[0]!.evidence.endOffset,
    )).toBe(quote);
  });

  it('fails the whole source extraction when a later chunk remains invalid after retry', async () => {
    const longText = 'a'.repeat(11_000);
    let call = 0;
    const chat = vi.fn<ILLMClientService['chat']>(async () => {
      call++;
      if (call === 1) return { content: JSON.stringify({ claims: [] }), latency: 1, tokens: 1 };
      return { content: '{invalid json', latency: 1, tokens: 1 };
    });
    const extractor = new KgdClaimsExtractor({ chat } as unknown as ILLMClientService);
    await expect(extractor.extract({
      sources: [{ sourceId: 'partial-doc', text: longText }],
      topicIds: ['memory'], dimensions: ['architecture'], provider: 'mock', model: 'm1',
    })).rejects.toMatchObject({ sourceId: 'partial-doc', chunkIndex: 1 });
    expect(chat).toHaveBeenCalledTimes(3);
  });

  it('requires an explicit provider and model', async () => {
    const extractor = new KgdClaimsExtractor(mockLlm({ claims: [] }).service);
    await expect(extractor.extract({
      sources: [{ sourceId: 'doc-1', text: sourceText }],
      topicIds: ['memory'], dimensions: ['architecture'], provider: '', model: 'm1',
    })).rejects.toThrow(/explicit provider and model/);
  });
});
