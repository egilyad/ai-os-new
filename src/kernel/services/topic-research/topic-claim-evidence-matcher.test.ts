import { describe, expect, it, vi } from 'vitest';
import { matchTopicClaimEvidence } from './topic-claim-evidence-matcher';
import { TopicSourceContentExtractor } from './topic-research-source-content';
import { TopicResearchLlmExecutor } from './topic-research-llm-executor';
import type { TopicResearchSessionRecord } from '../../contracts/topic-research-persistence';

const at = '2026-12-21T00:00:00Z';
const doc = { sourceRefId: 's1', uri: 'https://example.org/', retrievedAt: at, text: 'Alpha beta gamma.', truncated: false };
const proposal = { claimId: 'c1', sourceRefId: 's1', quote: 'beta' };
describe('claim evidence matching', () => {
  it('records exact offsets and provenance, deduplicating proposals', () => {
    const result = matchTopicClaimEvidence([proposal, proposal], [doc]);
    expect(result.matches).toEqual([{ ...proposal, status: 'exact_match', start: 6, end: 10, uri: doc.uri, retrievedAt: at }]);
    expect(result.rejected).toEqual([]);
  });
  it('rejects missing, ambiguous and nonmatching documents', () => {
    expect(matchTopicClaimEvidence([proposal], []).rejected[0]?.reason).toBe('missing_document');
    expect(matchTopicClaimEvidence([proposal], [doc, doc]).rejected[0]?.reason).toBe('ambiguous_document');
    expect(matchTopicClaimEvidence([{ ...proposal, quote: 'Beta' }], [doc]).rejected[0]?.reason).toBe('quote_not_found');
  });
  it('persists only matching quotations without promoting epistemic status', async () => {
    const reference = { id: 's1', uri: doc.uri, title: 'Example', retrievedAt: at };
    const collector = { collect: vi.fn().mockResolvedValue([{ reference, snippet: 'snippet', sourceType: 'duckduckgo' }]) };
    const extractor = new TopicSourceContentExtractor({ read: vi.fn().mockResolvedValue({ uri: doc.uri, text: doc.text }) });
    const execute = vi.fn().mockResolvedValue({ content: JSON.stringify({ content: 'Answer', knownUnknowns: [],
      claims: [{ text: 'Claim', sourceIds: ['s1'], quotes: [{ sourceId: 's1', quote: 'beta' }, { sourceId: 's1', quote: 'invented' }] }] }) });
    const session = { updatedAt: at, grid: { topicTitle: 'Test' }, answerRevisions: [] } as unknown as TopicResearchSessionRecord;
    const question = { text: 'Question', dimension: 'test', dependsOn: [] } as never;
    const executor = new TopicResearchLlmExecutor({ execute }, { provider: 'test', model: 'test', sourceTypes: ['duckduckgo'], readSourceContent: true }, collector as never, extractor);
    const result = await executor.execute({ session, question, idempotencyKey: 'op' });
    expect(result.answer.epistemicStatus).toBe('answered_unverified');
    expect(result.answer.quoteEvidence).toHaveLength(1);
    expect(result.answer.quoteEvidence?.[0]).toMatchObject({ claimId: 'op:claim:0', quote: 'beta', start: 6, end: 10 });
  });
});
