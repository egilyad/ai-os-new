import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SocialDraftService } from './social-draft-service';

const state = vi.hoisted(() => ({
    messages: new Map<string, any>(),
    sessions: new Map<string, any>(),
    drafts: new Map<string, any>(),
    conversations: new Map<string, any>(),
    invocations: new Map<string, any>(),
    transactionTail: Promise.resolve(),
}));

vi.mock('../database-service', () => {
    const table = (map: Map<string, any>) => ({
        get: async (id: string) => map.get(id),
        add: async (record: { id: string }) => {
            if (map.has(record.id)) throw new Error('ConstraintError');
            map.set(record.id, record);
            return record.id;
        },
        put: async (record: { id: string }) => {
            map.set(record.id, record);
            return record.id;
        },
        where: (field: string) => ({
            equals: (value: unknown) => ({
                toArray: async () => [...map.values()].filter((row) => row[field] === value),
            }),
        }),
    });
    const db = {
        socialMessages: table(state.messages),
        directorSessions: table(state.sessions),
        socialDrafts: table(state.drafts),
        socialConversations: table(state.conversations),
        invocations: table(state.invocations),
        transaction: async (_mode: string, ...args: any[]) => {
            const run = state.transactionTail.then(() => args[args.length - 1]());
            state.transactionTail = run.then(() => undefined, () => undefined);
            return run;
        },
    };
    return { getDexieDb: () => db };
});

describe('SocialDraftService', () => {
    beforeEach(() => {
        state.messages.clear();
        state.sessions.clear();
        state.drafts.clear();
        state.conversations.clear();
        state.invocations.clear();
        state.transactionTail = Promise.resolve();
    });

    it('creates one durable draft from the last successful text result of a completed Director session', async () => {
        state.messages.set('in-1', {
            id: 'in-1', direction: 'inbound', conversationId: 'conv-1',
        });
        state.sessions.set('session-1', {
            id: 'session-1',
            status: 'completed',
            results: [
                { success: true, content: 'First response' },
                { success: false, error: 'intermediate failure' },
                { success: true, content: '  Final response  ' },
            ],
        });
        const emit = vi.fn();
        const service = new SocialDraftService({ emit } as never);
        const input = {
            conversationId: 'conv-1',
            inboundMessageId: 'in-1',
            invocationId: 'inv-1',
            sessionId: 'session-1',
            agentId: 'agent-1',
        };

        const first = await service.createFromInvocation(input);
        const second = await service.createFromInvocation(input);
        await expect(service.createFromInvocation({ ...input, invocationId: 'inv-duplicate' }))
            .rejects.toThrow('different handoff provenance');

        expect(first.content).toBe('Final response');
        expect(first.status).toBe('draft');
        expect(second.id).toBe(first.id);
        expect(second.invocationId).toBe('inv-1');
        expect(state.drafts.size).toBe(1);
        expect(emit).toHaveBeenCalledTimes(1);
    });

    it('refuses to create a draft from a session that is not completed', async () => {
        state.messages.set('in-1', { id: 'in-1', direction: 'inbound', conversationId: 'conv-1' });
        state.sessions.set('session-1', { id: 'session-1', status: 'running', results: [{ success: true, content: 'Not final' }] });
        const service = new SocialDraftService({ emit: vi.fn() } as never);

        await expect(service.createFromInvocation({
            conversationId: 'conv-1',
            inboundMessageId: 'in-1',
            invocationId: 'inv-1',
            sessionId: 'session-1',
            agentId: 'agent-1',
        })).rejects.toThrow('completed persisted Conversation Director session');
        expect(state.drafts.size).toBe(0);
    });

    it('reviews a draft once and emits only after the persisted status changes', async () => {
        state.drafts.set('draft-1', {
            id: 'draft-1', conversationId: 'conv-1', inboundMessageId: 'in-1',
            invocationId: 'inv-1', sessionId: 'session-1', agentId: 'agent-1',
            content: 'Reply', status: 'draft', createdAt: 1, updatedAt: 1,
        });
        const emit = vi.fn(() => {
            expect(state.drafts.get('draft-1').status).toBe('approved');
        });
        const service = new SocialDraftService({ emit } as never);

        const updated = await service.review('draft-1', 'approved');
        expect(updated.status).toBe('approved');
        expect(emit).toHaveBeenCalledTimes(1);
        await expect(service.review('draft-1', 'rejected')).rejects.toThrow('Only draft items can be reviewed');
    });

    it('sends only an approved draft and records API acceptance once', async () => {
        state.conversations.set('conv-1', { id: 'conv-1', platform: 'telegram', accountId: 'bot', recipientId: '123' });
        state.drafts.set('d', { id: 'd', conversationId: 'conv-1', content: 'Reply', status: 'approved' });
        const sendText = vi.fn(async () => ({ status: 'accepted', platformMessageId: '42', acceptedAt: 123 }));
        const service = new SocialDraftService({ emit: vi.fn() } as never);
        const gateway = { sendText } as never;
        const sent = await service.sendApproved('d', gateway);
        expect(sent.status).toBe('sent');
        expect(sent.sentPlatformMessageId).toBe('42');
        expect(sendText).toHaveBeenCalledWith('telegram', {
            accountId: 'bot', recipientId: '123', text: 'Reply', idempotencyKey: 'd',
        });
        await expect(service.sendApproved('d', gateway)).rejects.toThrow('Only approved');
        expect(sendText).toHaveBeenCalledTimes(1);
    });

    it('blocks unapproved drafts and does not retry ambiguous sends', async () => {
        state.conversations.set('conv-1', { id: 'conv-1', platform: 'telegram', accountId: 'bot', recipientId: '123' });
        state.drafts.set('d', { id: 'd', conversationId: 'conv-1', content: 'Reply', status: 'draft' });
        const sendText = vi.fn(async () => { throw new Error('timeout'); });
        const service = new SocialDraftService({ emit: vi.fn() } as never);
        const gateway = { sendText } as never;
        await expect(service.sendApproved('d', gateway)).rejects.toThrow('Only approved');
        expect(sendText).not.toHaveBeenCalled();
        state.drafts.set('d', { ...state.drafts.get('d'), status: 'approved' });
        await expect(service.sendApproved('d', gateway)).rejects.toThrow('reconciliation');
        expect(state.drafts.get('d').status).toBe('send_uncertain');
        await expect(service.sendApproved('d', gateway)).rejects.toThrow('Only approved');
        expect(sendText).toHaveBeenCalledTimes(1);
    });

    it('recovers a completed assistant response without a Director session', async () => {
        state.messages.set('in-1', { id: 'in-1', direction: 'inbound', conversationId: 'conv-1', platformMessageId: '42' });
        state.invocations.set('inv-1', {
            id: 'inv-1', status: 'done', source: 'social-inbox', contextType: 'social-message',
            contextRef: 'conv-1', callerId: 'social:conv-1:42',
            sessionRef: { kind: 'conversation', ref: 'assistant:inv-1' },
            resolvedAgents: [{ id: 'agent-1' }], assistantResponse: '  Full answer  ',
        });
        const service = new SocialDraftService({ emit: vi.fn() } as never);
        const input = { conversationId: 'conv-1', inboundMessageId: 'in-1', invocationId: 'inv-1',
            sessionId: 'assistant:inv-1', agentId: 'agent-1' };
        const draft = await service.createFromAssistantInvocation(input);
        expect(draft.content).toBe('Full answer');
        expect(draft.status).toBe('draft');
        expect((await service.createFromAssistantInvocation(input)).id).toBe(draft.id);
        expect(state.drafts.size).toBe(1);
    });

    it('rejects an assistant response with mismatched provenance', async () => {
        state.messages.set('in-1', { id: 'in-1', direction: 'inbound', conversationId: 'conv-1', platformMessageId: '42' });
        state.invocations.set('inv-1', {
            id: 'inv-1', status: 'done', source: 'social-inbox', contextType: 'social-message',
            contextRef: 'other', callerId: 'social:conv-1:42',
            sessionRef: { kind: 'conversation', ref: 'assistant:inv-1' },
            resolvedAgents: [{ id: 'agent-1' }], assistantResponse: 'Answer',
        });
        const service = new SocialDraftService({ emit: vi.fn() } as never);
        await expect(service.createFromAssistantInvocation({
            conversationId: 'conv-1', inboundMessageId: 'in-1', invocationId: 'inv-1',
            sessionId: 'assistant:inv-1', agentId: 'agent-1',
        })).rejects.toThrow('matching completed assistant invocation');
        expect(state.drafts.size).toBe(0);
    });
    it('claims an approved draft once when two sends race', async () => {
        state.conversations.set('conv-1', { id: 'conv-1', platform: 'telegram', accountId: 'bot', recipientId: '123' });
        state.drafts.set('d', { id: 'd', conversationId: 'conv-1', content: 'Reply', status: 'approved' });
        const sendText = vi.fn(async () => ({ status: 'accepted', platformMessageId: '42', acceptedAt: 123 }));
        const service = new SocialDraftService({ emit: vi.fn() } as never);
        const gateway = { sendText } as never;
        const results = await Promise.allSettled([
            service.sendApproved('d', gateway),
            service.sendApproved('d', gateway),
        ]);
        expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
        expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);
        expect(sendText).toHaveBeenCalledTimes(1);
        expect(state.drafts.get('d').status).toBe('sent');
    });

});
