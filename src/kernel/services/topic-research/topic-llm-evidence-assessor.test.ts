import { describe, expect, it, vi } from 'vitest';
import { TopicLlmEvidenceAssessor } from './topic-llm-evidence-assessor';
import { verifyTopicEvidence } from './topic-evidence-verification';
import type { TopicClaimEvidenceMatch } from './topic-claim-evidence-matcher';
import type { StochasticRunExecutor } from '../stochastic-search/stochastic-run-executor';

const claim = { id: 'c1', text: 'X is available.' };
const evidence: TopicClaimEvidenceMatch = { claimId: 'c1', sourceRefId: 's1', quote: 'X is available.',
  status: 'exact_match', start: 0, end: 15, uri: 'https://example.org', retrievedAt: '2026-12-21' };
const options = { provider: 'test', model: 'test-model' };
function mockExecutor(content: string) {
  const execute = vi.fn(async () => ({ content }));
  return { execute, executor: { execute } as unknown as Pick<StochasticRunExecutor, 'execute'> };
}
describe('LLM evidence assessor', () => {
  it('uses the shared executor and validates through the verification engine', async () => {
    const response = JSON.stringify([{ claimId: 'c1', sourceRefId: 's1', start: 0, end: 15,
      relation: 'supports', rationale: 'Explicit statement.' }]);
    const { execute, executor } = mockExecutor(response);
    const assessor = new TopicLlmEvidenceAssessor(executor, options);
    expect((await verifyTopicEvidence([claim], [evidence], assessor))[0]?.status).toBe('supported');
    expect(execute).toHaveBeenCalledOnce();
    const request = execute.mock.calls[0] as unknown as unknown[];
    expect(request).toBeDefined();
  });
  it('does not call the model without evidence', async () => {
    const { execute, executor } = mockExecutor('[]');
    expect(await new TopicLlmEvidenceAssessor(executor, options).assess(claim, [])).toEqual([]);
    expect(execute).not.toHaveBeenCalled();
  });
  it('rejects invalid JSON and mismatched claim evidence', async () => {
    const { executor } = mockExecutor('not json');
    const assessor = new TopicLlmEvidenceAssessor(executor, options);
    await expect(assessor.assess(claim, [evidence])).rejects.toThrow('invalid JSON');
    await expect(assessor.assess(claim, [{ ...evidence, claimId: 'other' }])).rejects.toThrow('belong');
  });
  it('rejects fabricated references in the verification layer', async () => {
    const { executor } = mockExecutor(JSON.stringify([{ claimId: 'c1', sourceRefId: 'fake',
      start: 0, end: 15, relation: 'supports', rationale: 'Claimed support.' }]));
    await expect(verifyTopicEvidence([claim], [evidence], new TopicLlmEvidenceAssessor(executor, options)))
      .rejects.toThrow('invalid evidence');
  });
});
