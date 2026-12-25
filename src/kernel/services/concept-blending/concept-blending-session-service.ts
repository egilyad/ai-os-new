import type {
    ConceptBlendingSession,
    ConceptBlendingSessionStore,
} from '../../contracts/concept-blending-pipeline';
import { ConceptBlendingPipeline } from './concept-blending-pipeline';

export class ConceptBlendingSessionService {
    private readonly activeControllers = new Map<string, AbortController>();
    private readonly now: () => string;
    private readonly createId: () => string;

    private nextUpdatedAt(previous?: string): string {
        const nowMs = Date.parse(this.now());
        const previousMs = previous ? Date.parse(previous) : 0;
        const safeNow = Number.isFinite(nowMs) ? nowMs : Date.now();
        return new Date(Math.max(safeNow, (Number.isFinite(previousMs) ? previousMs : 0) + 1)).toISOString();
    }

    constructor(
        private readonly store: ConceptBlendingSessionStore,
        private readonly pipeline: ConceptBlendingPipeline,
        options: { now?: () => string; createId?: () => string } = {},
    ) {
        this.now = options.now ?? (() => new Date().toISOString());
        this.createId = options.createId ?? (() => globalThis.crypto.randomUUID());
    }

    async createSession(input: {
        goal: string;
        inputConcepts: readonly string[];
        providerId?: string;
        modelId?: string;
    }): Promise<ConceptBlendingSession> {
        const session = this.pipeline.createSession({
            id: this.createId(),
            ...input,
        });
        await this.store.create(session);
        return session;
    }

    listSessions(): Promise<ConceptBlendingSession[]> {
        return this.store.list();
    }

    getSession(sessionId: string): Promise<ConceptBlendingSession | null> {
        return this.store.get(sessionId);
    }

    async runSession(sessionId: string, externalSignal?: AbortSignal): Promise<ConceptBlendingSession> {
        if (this.activeControllers.has(sessionId)) {
            throw new Error('Concept Blending session is already running in this application instance.');
        }
        const session = await this.store.get(sessionId);
        if (!session) throw new Error(`Concept Blending session not found: ${sessionId}`);
        if (session.status === 'completed') return session;
        if (session.status === 'running') {
            throw new Error('Session is marked running. Recover it explicitly before resuming.');
        }

        const controller = new AbortController();
        const abortFromCaller = () => controller.abort(externalSignal?.reason);
        if (externalSignal?.aborted) abortFromCaller();
        else externalSignal?.addEventListener('abort', abortFromCaller, { once: true });
        this.activeControllers.set(sessionId, controller);
        let expectedUpdatedAt = session.updatedAt;
        try {
            const runningSession: ConceptBlendingSession = {
                ...session,
                status: 'running',
                updatedAt: this.nextUpdatedAt(session.updatedAt),
            };
            await this.store.saveCheckpoint(runningSession, expectedUpdatedAt);
            expectedUpdatedAt = runningSession.updatedAt;
            return await this.pipeline.runFromCheckpoint(runningSession, {
                signal: controller.signal,
                onCheckpoint: async (checkpoint) => {
                    await this.store.saveCheckpoint(checkpoint, expectedUpdatedAt);
                    expectedUpdatedAt = checkpoint.updatedAt;
                },
            });
        } finally {
            externalSignal?.removeEventListener('abort', abortFromCaller);
            if (this.activeControllers.get(sessionId) === controller) {
                this.activeControllers.delete(sessionId);
            }
        }
    }

    async pauseSession(sessionId: string): Promise<boolean> {
        const controller = this.activeControllers.get(sessionId);
        if (controller) {
            controller.abort(new Error('Concept Blending pause requested.'));
            return true;
        }
        return false;
    }

    async resumeSession(sessionId: string, signal?: AbortSignal): Promise<ConceptBlendingSession> {
        const session = await this.store.get(sessionId);
        if (!session) throw new Error(`Concept Blending session not found: ${sessionId}`);
        if (session.status !== 'paused' && session.status !== 'failed') {
            throw new Error(`Only paused or failed sessions can resume (current: ${session.status}).`);
        }
        return this.runSession(sessionId, signal);
    }

    async recoverAbandonedSession(sessionId: string, expectedUpdatedAt: string): Promise<boolean> {
        if (this.activeControllers.has(sessionId)) return false;
        const session = await this.store.get(sessionId);
        if (!session || session.status !== 'running' || session.updatedAt !== expectedUpdatedAt) return false;
        await this.store.saveCheckpoint({
            ...session,
            status: 'paused',
            errorMessage: 'Recovered after restart. The outcome of the in-flight phase is unknown; resuming may repeat that phase.',
            updatedAt: this.nextUpdatedAt(session.updatedAt),
        }, expectedUpdatedAt);
        return true;
    }

    async selectCandidate(sessionId: string, candidateId: string): Promise<ConceptBlendingSession> {
        const session = await this.store.get(sessionId);
        if (!session) throw new Error(`Concept Blending session not found: ${sessionId}`);
        if (session.status === 'running') {
            throw new Error('Candidate selection is unavailable while a Concept Blending session is running.');
        }
        if (!session.candidates.some((candidate) => candidate.id === candidateId)) {
            throw new Error(`Concept Blending candidate not found: ${candidateId}`);
        }
        const updated = { ...session, selectedCandidateId: candidateId, updatedAt: this.nextUpdatedAt(session.updatedAt) };
        await this.store.saveCheckpoint(updated, session.updatedAt);
        return updated;
    }
}
