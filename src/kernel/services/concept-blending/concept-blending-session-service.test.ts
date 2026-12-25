import { describe, expect, it } from 'vitest';
import type { ConceptBlendingSession, ConceptBlendingSessionStore } from '../../contracts/concept-blending-pipeline';
import { ConceptBlendingPipeline } from './concept-blending-pipeline';
import { ConceptBlendingSessionService } from './concept-blending-session-service';

function memoryStore(): ConceptBlendingSessionStore {
    const sessions = new Map<string, ConceptBlendingSession>();
    return {
        async create(session) { if (sessions.has(session.id)) throw new Error('duplicate'); sessions.set(session.id, session); },
        async get(id) { return sessions.get(id) ?? null; },
        async list() { return [...sessions.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)); },
        async saveCheckpoint(session, expectedUpdatedAt: string) {
            const current = sessions.get(session.id);
            if (!current) throw new Error('missing');
            if (expectedUpdatedAt !== undefined && current.updatedAt !== expectedUpdatedAt) throw new Error('stale version');
            if (session.currentPhaseIndex < current.currentPhaseIndex) throw new Error('stale');
            sessions.set(session.id, session);
        },
    };
}

describe('ConceptBlendingSessionService', () => {
    it('creates and runs a persisted six-phase session', async () => {
        const store = memoryStore();
        const pipeline = new ConceptBlendingPipeline({
            async runPhase({ phase }) { return { content: `done:${phase}` }; },
        });
        const service = new ConceptBlendingSessionService(store, pipeline, {
            now: () => '2026-12-21T10:00:00.000Z',
            createId: () => 'cb-session-1',
        });
        const created = await service.createSession({
            goal: 'Create hybrid memory', inputConcepts: ['Ebbinghaus decay', 'Git DAG'],
            providerId: 'openai', modelId: 'gpt-test',
        });
        expect(created.status).toBe('draft');
        const completed = await service.runSession(created.id);
        expect(completed.status).toBe('completed');
        expect(completed.phaseOutputs).toHaveLength(6);
        expect((await service.listSessions())[0]?.id).toBe(created.id);
    });

    it('pauses after the current phase and resumes from the persisted checkpoint', async () => {
        const store = memoryStore();
        let markStarted!: () => void;
        let release!: () => void;
        const started = new Promise<void>((resolve) => { markStarted = resolve; });
        const gate = new Promise<void>((resolve) => { release = resolve; });
        const pipeline = new ConceptBlendingPipeline({
            async runPhase({ phase }) {
                if (phase === 'input_space') { markStarted(); await gate; }
                return { content: phase };
            },
        });
        const service = new ConceptBlendingSessionService(store, pipeline);
        const created = await service.createSession({ goal: 'g', inputConcepts: ['A', 'B'] });
        const running = service.runSession(created.id);
        await started;
        expect(await service.pauseSession(created.id)).toBe(true);
        release();
        const paused = await running;
        expect(paused.status).toBe('paused');
        expect(paused.currentPhaseIndex).toBe(1);
        const completed = await service.resumeSession(created.id);
        expect(completed.status).toBe('completed');
        expect(completed.phaseOutputs).toHaveLength(6);
    });

    it('recovers a stale running record only when its checkpoint timestamp matches', async () => {
        const store = memoryStore();
        const pipeline = new ConceptBlendingPipeline({ async runPhase() { return { content: 'x' }; } });
        const service = new ConceptBlendingSessionService(store, pipeline, {
            now: () => '2026-12-21T12:00:00.000Z', createId: () => 'cb-recover',
        });
        const created = await service.createSession({ goal: 'g', inputConcepts: ['A', 'B'] });
        const running = { ...created, status: 'running' as const, updatedAt: '2026-12-21T11:00:00.000Z' };
        await store.saveCheckpoint(running, created.updatedAt);
        expect(await service.recoverAbandonedSession(created.id, 'stale-timestamp')).toBe(false);
        expect(await service.recoverAbandonedSession(created.id, running.updatedAt)).toBe(true);
        expect((await service.getSession(created.id))?.status).toBe('paused');
    });

    it('allows only one concurrent session claim across service instances', async () => {
        const store = memoryStore();
        let phaseCalls = 0;
        const pipeline = new ConceptBlendingPipeline({
            async runPhase({ phase }) { phaseCalls += 1; return { content: phase }; },
        });
        const firstService = new ConceptBlendingSessionService(store, pipeline, { createId: () => 'cb-shared' });
        const secondService = new ConceptBlendingSessionService(store, pipeline, { createId: () => 'unused' });
        const created = await firstService.createSession({ goal: 'g', inputConcepts: ['A', 'B'] });
        const results = await Promise.allSettled([
            firstService.runSession(created.id),
            secondService.runSession(created.id),
        ]);
        expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
        expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
        expect(phaseCalls).toBe(6);
    });

    it('allows selecting only a candidate present in the session', async () => {
        const store = memoryStore();
        const pipeline = new ConceptBlendingPipeline({ async runPhase() { return { content: 'x' }; } });
        const service = new ConceptBlendingSessionService(store, pipeline, { createId: () => 'cb-candidate' });
        const created = await service.createSession({ goal: 'g', inputConcepts: ['A', 'B'] });
        const withCandidate = {
            ...created,
            candidates: [{ id: 'c1', title: 'Blend', summary: 'S', noveltyScore: 0.9, feasibilityScore: 0.8, coherenceScore: 0.9, risks: [] }],
        };
        await store.saveCheckpoint(withCandidate, created.updatedAt);
        expect((await service.selectCandidate(created.id, 'c1')).selectedCandidateId).toBe('c1');
        await expect(service.selectCandidate(created.id, 'missing')).rejects.toThrow('not found');
    });
});
