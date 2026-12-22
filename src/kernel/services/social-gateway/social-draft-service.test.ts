import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SocialDraftService } from './social-draft-service';

const state = vi.hoisted(() => ({
    messages: new Map<string, any>(),
    sessions: new Map<string, any>(),
    drafts: new Map<string, any>(),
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
        transaction: async (_mode: string, ...args: any[]) => args[args.length - 1](),
    };
    return { getDexieDb: () => db };
});

describe('SocialDraftService', () => {
    beforeEach(() => {
        state.messages.clear();
        state.sessions.clear();
        state.drafts.clear();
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
        const second = await service.createFromInvocation({ ...input, invocationId: 'inv-duplicate' });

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
});
