import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
    conversations: new Map<string, any>(),
    transactionTail: Promise.resolve(),
}));

vi.mock('../database-service', () => {
    const table = {
        get: async (id: string) => state.conversations.get(id),
        put: async (record: { id: string }) => {
            state.conversations.set(record.id, record);
            return record.id;
        },
    };
    return {
        getDexieDb: () => ({
            socialConversations: table,
            transaction: async (...args: any[]) => {
                const run = state.transactionTail.then(() => args[args.length - 1]());
                state.transactionTail = run.then(() => undefined, () => undefined);
                return run;
            },
        }),
    };
});

import { EVENTS } from '../../events/event-registry';
import { SocialRoutingService } from './social-routing-service';

describe('SocialRoutingService', () => {
    let handlers: Map<string, (payload: any) => void>;
    let emit: ReturnType<typeof vi.fn>;
    let service: SocialRoutingService;

    beforeEach(() => {
        state.conversations.clear();
        state.transactionTail = Promise.resolve();
        handlers = new Map();
        emit = vi.fn();
        const eventBus = {
            on: vi.fn((event: string, callback: (payload: any) => void) => {
                handlers.set(event, callback);
                return () => handlers.delete(event);
            }),
            emit,
        };
        service = new SocialRoutingService(eventBus as never);
        state.conversations.set('c1', {
            id: 'c1', platform: 'telegram', accountId: 'bot-1', recipientId: '123',
            lastMessageAt: 10, unreadCount: 1, createdAt: 1, updatedAt: 10,
        });
    });

    it('persists assignment and supports reassignment and unassignment', async () => {
        await expect(service.assignConversation('c1', 'agent-a', 'user'))
            .resolves.toMatchObject({ assignedAgentId: 'agent-a', updatedBy: 'user' });
        await expect(service.assignConversation('c1', 'agent-b', 'user'))
            .resolves.toMatchObject({ assignedAgentId: 'agent-b' });
        await expect(service.unassignConversation('c1', 'user'))
            .resolves.toMatchObject({ assignedAgentId: null, updatedBy: 'user' });
        expect(state.conversations.get('c1').assignedAgentId).toBeUndefined();
    });

    it('returns null for a missing conversation and rejects invalid assignment input', async () => {
        await expect(service.getAssignment('missing')).resolves.toBeNull();
        await expect(service.assignConversation('missing', 'agent-a', 'user')).rejects.toThrow('not found');
        await expect(service.assignConversation('c1', ' ', 'user')).rejects.toThrow('agentId is required');
    });

    it('routes inbound messages to the assigned agent without sending or starting an agent', async () => {
        await service.assignConversation('c1', 'agent-a', 'user');
        const message = {
            platform: 'telegram' as const, accountId: 'bot-1', conversationId: 'c1',
            platformMessageId: 'm-1', recipientId: '123', senderId: 'user-1',
            text: 'hello', sentAt: 11, receivedAt: 12,
        };
        handlers.get(EVENTS.SOCIAL_MESSAGE_RECEIVED)!(message);
        await Promise.resolve();
        await Promise.resolve();
        expect(emit).toHaveBeenCalledWith(EVENTS.SOCIAL_MESSAGE_ROUTED, expect.objectContaining({
            conversationId: 'c1', platformMessageId: 'm-1',
            assignedAgentId: 'agent-a', routingStatus: 'assigned',
        }));
        expect(emit).not.toHaveBeenCalledWith(EVENTS.SOCIAL_MESSAGE_ACCEPTED, expect.anything());
    });

    it('routes to the explicit unassigned fallback when no agent is assigned', async () => {
        const result = await service.routeInboundMessage({
            platform: 'telegram', accountId: 'bot-1', conversationId: 'c1', platformMessageId: 'm-2',
        });
        expect(result).toMatchObject({ assignedAgentId: null, routingStatus: 'unassigned' });
        expect(emit).toHaveBeenCalledWith(EVENTS.SOCIAL_MESSAGE_ROUTED, result);
    });

    it('unsubscribes on destroy', () => {
        service.destroy();
        expect(handlers.has(EVENTS.SOCIAL_MESSAGE_RECEIVED)).toBe(false);
    });
});
