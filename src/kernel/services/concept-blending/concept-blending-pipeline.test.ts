import { describe, expect, it } from 'vitest';
import { ConceptBlendingPipeline } from './concept-blending-pipeline';
import { exportSessionToMarkdown } from './concept-blending-exporter';
import type { ConceptBlendingLlmPort } from '../../contracts/concept-blending-pipeline';

describe('ConceptBlendingPipeline', () => {
  it('runs all six phases, ranks candidates and exports markdown', async () => {
    const phaseCalls: Array<{ providerId?: string; modelId?: string }> = [];
    const llm: ConceptBlendingLlmPort = {
      async runPhase({ phase, providerId, modelId }) {
        phaseCalls.push({ providerId, modelId });
        return {
          content: `Output for ${phase}`,
          candidates: phase === 'elaboration' ? [
            { id: 'c1', title: 'Conservative blend', summary: 'Safe option', noveltyScore: 0.4, feasibilityScore: 0.9, coherenceScore: 0.8, risks: ['low differentiation'] },
            { id: 'c2', title: 'Breakthrough blend', summary: 'High leverage option', noveltyScore: 0.95, feasibilityScore: 0.75, coherenceScore: 0.85, risks: ['needs prototyping'] },
          ] : undefined,
        };
      },
    };
    const pipeline = new ConceptBlendingPipeline(llm);
    const session = pipeline.createSession({ id: 'cb-1', goal: 'Hybrid agent memory', inputConcepts: ['Ebbinghaus decay', 'Git DAG'], providerId: 'gemini', modelId: 'gemini-test' });
    const completed = await pipeline.runFromCheckpoint(session);
    expect(completed.status).toBe('completed');
    expect(completed.phaseOutputs).toHaveLength(6);
    expect(phaseCalls).toHaveLength(6);
    expect(phaseCalls.every((call) => call.providerId === 'gemini' && call.modelId === 'gemini-test')).toBe(true);
    expect(completed.selectedCandidateId).toBe('c2');
    expect(exportSessionToMarkdown(completed)).toContain('Breakthrough blend (selected)');
  });

  it('pauses at the last completed checkpoint and resumes without repeating phases', async () => {
    let calls = 0;
    let failProjection = true;
    const pipeline = new ConceptBlendingPipeline({
      async runPhase({ phase }) {
        calls += 1;
        if (phase === 'projection' && failProjection) { failProjection = false; throw new Error('temporary'); }
        return { content: phase };
      },
    });
    const session = pipeline.createSession({ id: 'cb-2', goal: 'test', inputConcepts: ['A', 'B'] });
    const paused = await pipeline.runFromCheckpoint(session);
    expect(paused.status).toBe('failed');
    expect(paused.currentPhaseIndex).toBe(1);
    const resumed = await pipeline.runFromCheckpoint({ ...paused, status: 'paused', errorMessage: undefined });
    expect(resumed.status).toBe('completed');
    expect(resumed.phaseOutputs).toHaveLength(6);
    expect(calls).toBe(7);
  });

  it('rejects a checkpoint whose output sequence is inconsistent', async () => {
    const pipeline = new ConceptBlendingPipeline({ async runPhase() { return { content: 'x' }; } });
    const session = pipeline.createSession({ id: 'cb-3', goal: 'test', inputConcepts: ['A', 'B'] });
    await expect(pipeline.runFromCheckpoint({ ...session, currentPhaseIndex: 1 })).rejects.toThrow('checkpoint outputs');
  });

  it('propagates checkpoint persistence errors without corrupting phase state', async () => {
    const pipeline = new ConceptBlendingPipeline({ async runPhase({ phase }) { return { content: phase }; } });
    const session = pipeline.createSession({ id: 'cb-4', goal: 'test', inputConcepts: ['A', 'B'] });
    const checkpoints: number[] = [];
    await expect(pipeline.runFromCheckpoint(session, {
      onCheckpoint(checkpoint) {
        checkpoints.push(checkpoint.currentPhaseIndex);
        throw new Error('storage unavailable');
      },
    })).rejects.toThrow('storage unavailable');
    expect(checkpoints).toEqual([1]);
  });
  it('uses strictly increasing checkpoint revisions even with a frozen clock', async () => {
    const pipeline = new ConceptBlendingPipeline(
      { async runPhase({ phase }) { return { content: phase }; } },
      () => '2026-12-26T00:00:00.000Z',
    );
    const session = pipeline.createSession({ id: 'cb-clock', goal: 'test', inputConcepts: ['A', 'B'] });
    const revisions: number[] = [Date.parse(session.updatedAt)];
    await pipeline.runFromCheckpoint(session, {
      onCheckpoint(checkpoint) { revisions.push(Date.parse(checkpoint.updatedAt)); },
    });
    expect(revisions).toHaveLength(8);
    expect(revisions.every((revision, index) => index === 0 || revision > revisions[index - 1]!)).toBe(true);
  });
  it('rejects more than four concepts at creation and checkpoint resume', async () => {
    const pipeline = new ConceptBlendingPipeline({ async runPhase() { return { content: 'x' }; } });
    const input = { id: 'cb-bounds', goal: 'test', inputConcepts: ['A', 'B', 'C', 'D'] };
    const session = pipeline.createSession(input);
    expect(session.inputConcepts).toHaveLength(4);
    const tooMany = [...input.inputConcepts, 'E'];
    expect(() => pipeline.createSession({ ...input, inputConcepts: tooMany })).toThrow('two to four');
    await expect(pipeline.runFromCheckpoint({ ...session, inputConcepts: tooMany })).rejects.toThrow('two to four');
  });

  it('drops a previous selection when a later phase replaces candidates', async () => {
    const candidate = { id: 'old', title: 'Old', summary: 'S', noveltyScore: 0.5, feasibilityScore: 0.5, coherenceScore: 0.5, risks: [] };
    const replacement = { ...candidate, id: 'new', title: 'New' };
    const pipeline = new ConceptBlendingPipeline({
      async runPhase({ phase }) {
        return { content: phase, ...(phase === 'unblending' ? { candidates: [replacement] } : {}) };
      },
    });
    const session = pipeline.createSession({ id: 'cb-replace', goal: 'test', inputConcepts: ['A', 'B'] });
    const checkpoints: Array<{ selected?: string }> = [];
    const completed = await pipeline.runFromCheckpoint({
      ...session, candidates: [candidate], selectedCandidateId: 'old',
    }, { onCheckpoint(checkpoint) { checkpoints.push({ selected: checkpoint.selectedCandidateId }); } });
    expect(checkpoints[checkpoints.length - 2]?.selected).toBeUndefined();
    expect(completed.selectedCandidateId).toBe('new');
  });
});
