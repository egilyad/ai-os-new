import { describe, expect, it, vi } from 'vitest';
import { EkWorkflow } from './ek-workflow';
import type { KgdService } from '../kgd/kgd-service';
import type { EkMaterialStore } from './dexie-ek-material-store';

describe('EK workflow', () => {
  function setup() {
    const gap = { gapId: 'g', corpusId: 'c', suggestedQuery: 'evidence', status: 'open' };
    const kgd = { getAnalysis: vi.fn().mockResolvedValue({
      analysisId: 'a', corpus: { corpusId: 'c' }, gaps: [gap],
    }) };
    const store = { putBatch: vi.fn().mockResolvedValue(undefined), list: vi.fn() };
    const source = {
      search: vi.fn().mockResolvedValue([{ url: 'https://example.org/a', title: 'A', snippet: '' }]),
      fetch: vi.fn().mockResolvedValue({ url: 'https://example.org/a', title: 'A', text: 'Evidence' }),
    };
    const approval = { approveQuery: vi.fn().mockResolvedValue(true) };
    const workflow = new EkWorkflow(kgd as unknown as Pick<KgdService, 'getAnalysis'>, store as EkMaterialStore);
    return { workflow, source, approval, store };
  }
  const input = { analysisId: 'a', gapId: 'g', category: 'primary_evidence' } as const;
  it('persists approved evidence without resolving the gap', async () => {
    const { workflow, source, approval, store } = setup();
    const result = await workflow.run(input, { source, approval });
    expect(result.materials).toHaveLength(1);
    expect(store.putBatch).toHaveBeenCalledWith(result.materials);
    expect(result.gap.status).toBe('open');
  });
  it('does not search or persist after denial', async () => {
    const { workflow, source, approval, store } = setup();
    approval.approveQuery.mockResolvedValue(false);
    expect((await workflow.run(input, { source, approval })).approved).toBe(false);
    expect(source.search).not.toHaveBeenCalled();
    expect(store.putBatch).not.toHaveBeenCalled();
  });
  it('uses distinct material IDs for repeated runs', async () => {
    const { workflow, source, approval } = setup();
    const first = await workflow.run(input, { source, approval });
    const second = await workflow.run(input, { source, approval });
    expect(first.materials[0]?.materialId).not.toBe(second.materials[0]?.materialId);
  });
});
