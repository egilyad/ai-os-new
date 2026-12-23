import { describe, it, expect, vi } from 'vitest';
import { createAssistantActions, createAssistantUiActions, type AssistantActionDeps } from './assistant-actions';

function actions(extra: Partial<AssistantActionDeps> = {}) {
    const deps: AssistantActionDeps = {
        knowledge: {} as AssistantActionDeps['knowledge'],
        navigation: {} as AssistantActionDeps['navigation'],
        ...extra,
    };
    return [...createAssistantActions(deps), ...createAssistantUiActions(deps)];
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

describe('SES, blending and stochastic inspection', () => {
    it('reports unavailable ports', async () => {
        for (const id of ['research.ses.sessions', 'research.blending.sessions', 'research.rss.list', 'research.rss.findings']) {
            const action = find({}, id);
            expect(action.action).toBe('tool:read');
            expect((await action.run({})).ok).toBe(false);
        }
    });
    it('summarizes SES and blending without starting work', async () => {
        const ses = { list: vi.fn().mockResolvedValue([{ id: 's', status: 'paused', accepted: [1], totalAttempts: 2, stopReason: 'aborted' }]), get: vi.fn() };
        const blending = { list: vi.fn().mockResolvedValue([{ id: 'b', goal: 'G', status: 'draft', currentPhaseIndex: 0, candidates: [] }]), get: vi.fn() };
        const a = await find({ ses, blending }, 'research.ses.sessions').run({});
        expect(JSON.parse(a.evidence!)[0].stopReason).toBe('aborted');
        const b = await find({ ses, blending }, 'research.blending.sessions').run({});
        expect(JSON.parse(b.evidence!)[0].currentPhaseIndex).toBe(0);
    });
    it('checks research existence before reading findings', async () => {
        const stochastic = { listResearches: vi.fn().mockResolvedValue([]), getResearch: vi.fn().mockResolvedValue(undefined), getRuns: vi.fn(), getFindings: vi.fn().mockResolvedValue([{ category: 'hypothesis' }]) };
        const action = find({ stochastic }, 'research.rss.findings');
        expect((await action.run({ researchId: 'missing' })).ok).toBe(false);
        expect(stochastic.getFindings).not.toHaveBeenCalled();
        stochastic.getResearch.mockResolvedValue({ id: 'r' });
        const result = await action.run({ researchId: 'r' });
        expect(JSON.parse(result.evidence!)[0].category).toBe('hypothesis');
        expect(stochastic.getFindings).toHaveBeenCalledWith('r');
    });
});
