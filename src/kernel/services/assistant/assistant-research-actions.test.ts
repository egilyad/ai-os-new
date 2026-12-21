import { describe, it, expect, vi } from 'vitest';
import { createAssistantActions, type AssistantActionDeps } from './assistant-actions';

function actions(extra: Partial<AssistantActionDeps> = {}) {
    return createAssistantActions({
        knowledge: {} as AssistantActionDeps['knowledge'],
        navigation: {} as AssistantActionDeps['navigation'],
        ...extra,
    });
}
function find(extra: Partial<AssistantActionDeps>, id: string) {
    const action = actions(extra).find(a => a.id === id);
    if (!action) throw new Error('Missing action ' + id);
    return action;
}
describe('local research inspection actions', () => {
    it('reports unavailable ports instead of pretending to have results', async () => {
        expect((await find({}, 'research.kgd.list').run({})).ok).toBe(false);
        expect((await find({}, 'research.ek.materials').run({ corpusId: 'c' })).ok).toBe(false);
    });
    it('lists KGD metadata without changing analysis', async () => {
        const listAnalyses = vi.fn().mockResolvedValue([
            { analysisId: 'a', corpus: { corpusId: 'c', snapshotId: 's' }, gaps: [1, 2] },
        ]);
        const kgd = { listAnalyses } as unknown as AssistantActionDeps['kgd'];
        const action = find({ kgd }, 'research.kgd.list');
        expect(action.action).toBe('tool:read');
        const result = await action.run({});
        expect(result.ok).toBe(true);
        expect(JSON.parse(result.evidence!)).toEqual([{ analysisId: 'a', corpusId: 'c', snapshotId: 's', gaps: 2 }]);
    });
    it('requires a corpus and forwards the optional gap filter', async () => {
        const list = vi.fn().mockResolvedValue([]);
        const ek = { list };
        const action = find({ ek }, 'research.ek.materials');
        expect(action.action).toBe('tool:read');
        expect((await action.run({})).ok).toBe(false);
        expect((await action.run({ corpusId: 'c', gapId: '' })).ok).toBe(false);
        expect(list).not.toHaveBeenCalled();
        expect((await action.run({ corpusId: 'c', gapId: 'g' })).ok).toBe(true);
        expect(list).toHaveBeenCalledWith('c', 'g');
    });
});

describe('topic research inspection', () => {
    it('reports missing store and invalid or unknown session IDs', async () => {
        expect((await find({}, 'research.trs.sessions').run({})).ok).toBe(false);
        const topicResearch = { list: vi.fn(), get: vi.fn().mockResolvedValue(null) };
        const action = find({ topicResearch }, 'research.trs.session');
        expect(action.action).toBe('tool:read');
        expect((await action.run({})).ok).toBe(false);
        expect(topicResearch.get).not.toHaveBeenCalled();
        expect((await action.run({ sessionId: 'missing' })).ok).toBe(false);
    });
    it('reads session metadata and preserves epistemic status', async () => {
        const session = { id: 's', title: 'Topic', status: 'ready', revision: 1,
            grid: { nodes: [] }, answerRevisions: [{ id: 'a', questionId: 'q', revision: 1,
                epistemicStatus: 'hypothesis', content: 'Draft', sourceRefIds: [], knownUnknowns: [] }],
            sources: [], cycles: [] };
        const topicResearch = { list: vi.fn().mockResolvedValue([session]), get: vi.fn().mockResolvedValue(session) };
        const list = await find({ topicResearch }, 'research.trs.sessions').run({});
        expect(JSON.parse(list.evidence!)[0].id).toBe('s');
        const detail = await find({ topicResearch }, 'research.trs.session').run({ sessionId: 's' });
        expect(JSON.parse(detail.evidence!).answers[0].epistemicStatus).toBe('hypothesis');
        expect(topicResearch.get).toHaveBeenCalledWith('s');
    });
});
