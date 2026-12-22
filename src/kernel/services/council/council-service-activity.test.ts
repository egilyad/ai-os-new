import { describe, expect, it, vi } from 'vitest';
import { CouncilService } from './council-service';

describe('CouncilService active agent tracking', () => {
    it('tracks only an explicitly linked agent while the advisory LLM draft is running', async () => {
        const sessions = new Map<string, any>();
        const repository = {
            putSession: vi.fn(async (session: any) => { sessions.set(session.id, session); }),
            getSession: vi.fn(async (id: string) => sessions.get(id) ?? null),
            listSessions: vi.fn(async () => [...sessions.values()]),
        };
        let resolveDraft!: (value: string) => void;
        const llm = {
            draftStance: vi.fn(() => new Promise<string>((resolve) => { resolveDraft = resolve; })),
            judgeRound: vi.fn(),
        };
        const service = new CouncilService({
            repository: repository as never,
            eventBus: { emit: vi.fn() } as never,
            llm,
        });
        const session = await service.createSession({
            topic: 'Test',
            participants: [{ name: 'Proponent', kind: 'proponent', agentId: 'agent-42' }],
        });
        const participant = session.participants[0]!;
        const submission = service.submitProposal(session.id, participant.id, 'Initial stance');

        expect(service.getActiveAgentIds()).toEqual(['agent-42']);
        resolveDraft('advisory draft');
        await submission;
        expect(service.getActiveAgentIds()).toEqual([]);
    });

    it('does not report synthetic participants as registered agents', async () => {
        const service = new CouncilService({
            repository: {} as never,
            eventBus: { emit: vi.fn() } as never,
        });
        expect(service.getActiveAgentIds()).toEqual([]);
    });
});
