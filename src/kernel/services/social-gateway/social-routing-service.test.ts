import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
    conversations: new Map<string, any>(),
    routingQueue: new Map<string, any>(),
    transactionTail: Promise.resolve(),
}));

vi.mock('../database-service', () => {
    const conversationTable = {
        get: async (id: string) => state.conversations.get(id),
        put: async (record: { id: string }) => {
            state.conversations.set(record.id, record);
            return record.id;
        },
    };
    const queueTable = {
        get: async (id: string) => state.routingQueue.get(id),
        put: async (record: { id: string }) => {
            state.routingQueue.set(record.id, record);
            return record.id;
        },
        update: async (id: string, changes: Record<string, unknown>) => {
            const current = state.routingQueue.get(id);
            if (current) state.routingQueue.set(id, { ...current, ...changes });
            return current ? 1 : 0;
        },
        orderBy: () => ({ toArray: async () => [...state.routingQueue.values()].sort((a, b) => a.createdAt - b.createdAt) }),
        where: (field: string) => ({
            equals: (value: unknown) => ({
                sortBy: async () => [...state.routingQueue.values()].filter((item) => item[field] === value).sort((a, b) => a.createdAt - b.createdAt),
            }),
        }),
    };
    return {
        getDexieDb: () => ({
            socialConversations: conversationTable,
            socialRoutingQueue: queueTable,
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
        state.routingQueue.clear();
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
        expect([...state.routingQueue.values()]).toHaveLength(1);
        expect([...state.routingQueue.values()][0]).toMatchObject({ status: 'routed', assignedAgentId: 'agent-a' });
    });

    it('routes to the explicit unassigned fallback when no agent is assigned', async () => {
        const result = await service.routeInboundMessage({
            platform: 'telegram', accountId: 'bot-1', conversationId: 'c1', platformMessageId: 'm-2',
        });
        expect(result).toMatchObject({ assignedAgentId: null, routingStatus: 'unassigned' });
        expect(emit).toHaveBeenCalledWith(EVENTS.SOCIAL_MESSAGE_ROUTED, result);
    });


    it('recovers a durable queued record after the original event is gone', async () => {
        state.routingQueue.set('telegram:bot-1:c1:m-recover', {
            id: 'telegram:bot-1:c1:m-recover',
            platform: 'telegram',
            accountId: 'bot-1',
            conversationId: 'c1',
            platformMessageId: 'm-recover',
            status: 'queued',
            attempts: 0,
            createdAt: 20,
            updatedAt: 20,
        });
        const result = await service.processPending();
        expect(result).toEqual({ processed: 1, failed: 0 });
        expect(state.routingQueue.get('telegram:bot-1:c1:m-recover')).toMatchObject({
            status: 'routed',
            routingStatus: undefined,
            assignedAgentId: undefined,
            attempts: 1,
        });
        expect(emit).toHaveBeenCalledWith(EVENTS.SOCIAL_MESSAGE_ROUTED, expect.objectContaining({
            conversationId: 'c1',
            platformMessageId: 'm-recover',
            routingStatus: 'unassigned',
        }));
    });

    it('does not emit a second routed event when a queue record is already routed', async () => {
        const message = {
            platform: 'telegram' as const,
            accountId: 'bot-1',
            conversationId: 'c1',
            platformMessageId: 'm-idempotent',
        };
        const first = await service.routeInboundMessage(message);
        const eventCount = emit.mock.calls.filter(([event]) => event === EVENTS.SOCIAL_MESSAGE_ROUTED).length;
        const second = await service.routeInboundMessage(message);
        expect(second).toEqual(first);
        expect(emit.mock.calls.filter(([event]) => event === EVENTS.SOCIAL_MESSAGE_ROUTED)).toHaveLength(eventCount);
    });

    it('unsubscribes on destroy', () => {
        service.destroy();
        expect(handlers.has(EVENTS.SOCIAL_MESSAGE_RECEIVED)).toBe(false);
    });
});
