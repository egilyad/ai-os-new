import { describe, expect, it, vi } from 'vitest';
import { TopicResearchLlmExecutor } from './topic-research-llm-executor';
import type { TopicResearchSessionRecord } from '../../contracts/topic-research-persistence';

const at = '2026-12-21T10:00:00.000Z';
const question = {
  id: 'q1', topicId: 't1', dimension: 'architecture', text: 'How does it work?',
  dependsOn: [], epistemicStatus: 'unresearched' as const,
  executionState: 'pending' as const, disposition: 'none' as const, priority: 0.5,
};
const session: TopicResearchSessionRecord = {
  id: 's1', title: 'Test', status: 'ready',
  profile: { version: 1, nodes: [], createdAt: at, updatedAt: at },
  grid: { id: 'g1', topicTitle: 'Test', nodes: [question], dimensions: ['architecture'], createdAt: at, updatedAt: at },
  answerRevisions: [], sources: [], coverageSnapshots: [], cycles: [], revision: 1, createdAt: at, updatedAt: at,
};

describe('TopicResearchLlmExecutor', () => {
  it('returns a provisional answer without fabricated evidence', async () => {
    const execute = vi.fn().mockResolvedValue({ content: '{"content":"A provisional answer","knownUnknowns":["Needs verification"]}' });
    const executor = new TopicResearchLlmExecutor({ execute }, { provider: 'test', model: 'test-model' });
    const result = await executor.execute({ session, question, idempotencyKey: 'op1' });
    expect(result.answer.epistemicStatus).toBe('answered_unverified');
    expect(result.answer.crossCheckRecorded).toBe(false);
    expect(result.sources).toEqual([]);
    expect(execute).toHaveBeenCalledWith(expect.objectContaining({ provider: 'test', model: 'test-model' }));
  });
  it('rejects malformed output and missing model configuration', async () => {
    const execute = vi.fn().mockResolvedValue({ content: 'not JSON' });
    const executor = new TopicResearchLlmExecutor({ execute }, { provider: 'test', model: 'test-model' });
    await expect(executor.execute({ session, question, idempotencyKey: 'op1' })).rejects.toThrow('invalid JSON');
    const invalid = new TopicResearchLlmExecutor({ execute }, { provider: '', model: '' });
    await expect(invalid.execute({ session, question, idempotencyKey: 'op1' })).rejects.toThrow('explicit provider');
    expect(execute).toHaveBeenCalledTimes(1);
  });
});

describe('research claim attribution', () => {
  const reference = { id: 'source-1', uri: 'https://example.org/', title: 'Example', retrievedAt: at };
  const collector = { collect: vi.fn().mockResolvedValue([{ reference, snippet: 'A snippet', sourceType: 'duckduckgo' }]) };
  it('links proposed claims to supplied candidates without verifying them', async () => {
    const execute = vi.fn().mockResolvedValue({ content: JSON.stringify({
      content: 'Provisional', knownUnknowns: [], claims: [{ text: 'A claim', sourceIds: ['source-1'] }],
    }) });
    const executor = new TopicResearchLlmExecutor({ execute }, { provider: 'test', model: 'test', sourceTypes: ['duckduckgo'] }, collector as never);
    const result = await executor.execute({ session, question, idempotencyKey: 'op1' });
    expect(result.answer.epistemicStatus).toBe('answered_unverified');
    expect(result.answer.claimSourceLinks).toEqual([{ claimId: 'op1:claim:0', sourceRefId: 'source-1' }]);
    expect(result.sources).toEqual([reference]);
    expect(result.answer.content).toContain('A claim');
  });
  it('rejects invented source identifiers', async () => {
    const execute = vi.fn().mockResolvedValue({ content: JSON.stringify({
      content: 'Provisional', knownUnknowns: [], claims: [{ text: 'A claim', sourceIds: ['invented'] }],
    }) });
    const executor = new TopicResearchLlmExecutor({ execute }, { provider: 'test', model: 'test', sourceTypes: ['duckduckgo'] }, collector as never);
    await expect(executor.execute({ session, question, idempotencyKey: 'op2' })).rejects.toThrow('unknown source');
  });
});
