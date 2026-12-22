import { describe, expect, it, vi } from 'vitest';
import { InvocationExecutionDelegate } from './invocation-execution-delegate';

describe('InvocationExecutionDelegate social message context', () => {
    it('uses the bounded social task reason as the ConversationDirector topic', async () => {
        const scenario = {
            id: 'scenario-social-1',
            name: 'Invocation · chat',
            description: 'social handoff',
            topic: 'unused',
            participants: [{ id: 'agent-1', role: 'support' }],
            turns: [],
        };
        const repo = { create: vi.fn(async (input: typeof scenario) => ({ ...input, ...scenario })) };
        const director = {
            loadScenario: vi.fn(async () => scenario),
            run: vi.fn(async () => undefined),
            getSession: vi.fn(() => ({ id: 'director-session-1' })),
        };
        const debate = { startDebate: vi.fn(), getRunCompletion: vi.fn() };
        const delegate = new InvocationExecutionDelegate(
            repo as never,
            director as never,
            debate as never,
        );
        const task = 'Process inbound message from Telegram: please explain pricing.';
        const result = await delegate.start(
            [{ id: 'agent-1', role: 'support' }],
            { type: 'social-message', ref: 'conversation-1' },
            'chat',
            'invocation-1',
            task,
        );
        expect(repo.create).toHaveBeenCalledWith(expect.objectContaining({ topic: task }));
        expect(director.loadScenario).toHaveBeenCalledWith('scenario-social-1', 'invocation-1');
        expect(result.target).toEqual({ kind: 'conversation', ref: 'director-session-1' });
    });
});
