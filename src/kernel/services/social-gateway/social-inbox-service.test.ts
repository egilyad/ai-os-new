import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
    conversations: new Map<string, any>(),
    messages: new Map<string, any>(),
    transactionTail: Promise.resolve(),
}));

vi.mock('../database-service', () => {
    const table = (map: Map<string, any>, sortField: string) => ({
        get: async (id: string) => map.get(id),
        put: async (record: { id: string }) => {
            map.set(record.id, record);
            return record.id;
        },
        orderBy: (_field: string) => {
            let rows = [...map.values()].sort((a, b) => a[sortField] - b[sortField]);
            return {
                reverse() {
                    rows = [...rows].reverse();
                    return this;
                },
                filter(predicate: (row: any) => boolean) {
                    rows = rows.filter(predicate);
                    return this;
                },
                limit(count: number) {
                    rows = rows.slice(0, count);
                    return this;
                },
                toArray: async () => rows,
            };
        },
    });
    const db = {
        socialConversations: table(state.conversations, 'lastMessageAt'),
        socialMessages: table(state.messages, 'sentAt'),
        transaction: async (...args: any[]) => {
            const run = state.transactionTail.then(() => args[args.length - 1]());
            state.transactionTail = run.then(() => undefined, () => undefined);
            return run;
        },
    };
    return { getDexieDb: () => db };
});

import { EVENTS } from '../../events/event-registry';
import { SocialInboxService } from './social-inbox-service';

describe('SocialInboxService', () => {
    beforeEach(() => {
        state.conversations.clear();
        state.messages.clear();
        state.transactionTail = Promise.resolve();
    });

    it('lists conversations newest first with filters and bounded pagination', async () => {
        state.conversations.set('c1', { id: 'c1', platform: 'telegram', accountId: 'a1', recipientId: '1', lastMessageAt: 10, unreadCount: 2 });
        state.conversations.set('c2', { id: 'c2', platform: 'whatsapp', accountId: 'a1', recipientId: '2', lastMessageAt: 30, unreadCount: 0 });
        state.conversations.set('c3', { id: 'c3', platform: 'telegram', accountId: 'a2', recipientId: '3', lastMessageAt: 20, unreadCount: 1 });
        const service = new SocialInboxService({ emit: vi.fn() } as never);

        const page = await service.listConversations({ accountId: 'a1', limit: 1 });
        expect(page.items.map((row) => row.id)).toEqual(['c2']);
        expect(page.hasMore).toBe(true);
    });

    it('returns conversation messages in chronological display order', async () => {
        state.messages.set('m2', { id: 'm2', conversationId: 'c1', sentAt: 20, text: 'second' });
        state.messages.set('m1', { id: 'm1', conversationId: 'c1', sentAt: 10, text: 'first' });
        state.messages.set('other', { id: 'other', conversationId: 'c2', sentAt: 30, text: 'other' });
        const service = new SocialInboxService({ emit: vi.fn() } as never);

        const page = await service.listMessages('c1');
        expect(page.items.map((row) => row.text)).toEqual(['first', 'second']);
        expect(page.hasMore).toBe(false);
    });


    it('builds a stable conversation graph with chronological message edges', async () => {
        state.conversations.set('c1', {
            id: 'c1', platform: 'telegram', accountId: 'a1', recipientId: '123',
            title: 'Support chat', lastMessageAt: 20, unreadCount: 1, createdAt: 1, updatedAt: 20,
        });
        state.messages.set('m2', {
            id: 'm2', platform: 'telegram', accountId: 'a1', conversationId: 'c1',
            recipientId: '123', direction: 'outbound', platformMessageId: '2',
            senderId: 'a1', text: 'reply', sentAt: 20, receivedAt: 21,
        });
        state.messages.set('m1', {
            id: 'm1', platform: 'telegram', accountId: 'a1', conversationId: 'c1',
            recipientId: '123', direction: 'inbound', platformMessageId: '1',
            senderId: 'user-1', text: 'hello', sentAt: 10, receivedAt: 11,
        });
        const service = new SocialInboxService({ emit: vi.fn() } as never);

        const graph = await service.getConversationGraph('c1');
        expect(graph?.nodes.map((node) => node.id)).toEqual(['c1', 'm1', 'm2']);
        expect(graph?.edges).toEqual([
            { id: 'contains:c1:m1', from: 'c1', to: 'm1', kind: 'contains' },
            { id: 'contains:c1:m2', from: 'c1', to: 'm2', kind: 'contains' },
            { id: 'precedes:m1:m2', from: 'm1', to: 'm2', kind: 'precedes' },
        ]);
        expect(graph?.nodes[1].data.direction).toBe('inbound');
        expect(graph?.hasMoreMessages).toBe(false);
        await expect(service.getConversationGraph('missing')).resolves.toBeNull();
    });

    it('marks a conversation read transactionally and emits the updated unread count', async () => {
        state.conversations.set('c1', {
            id: 'c1', platform: 'telegram', accountId: 'a1', recipientId: '1',
            lastMessageAt: 10, unreadCount: 3, createdAt: 1, updatedAt: 1,
        });
        const emit = vi.fn();
        const service = new SocialInboxService({ emit } as never);

        await expect(service.markRead('c1')).resolves.toBe(true);
        expect(state.conversations.get('c1').unreadCount).toBe(0);
        expect(emit).toHaveBeenCalledWith(EVENTS.SOCIAL_CONVERSATION_UPDATED, expect.objectContaining({
            conversationId: 'c1',
            unreadCount: 0,
        }));
        await expect(service.markRead('c1')).resolves.toBe(false);
    });

    it('rejects invalid pagination input', async () => {
        const service = new SocialInboxService({ emit: vi.fn() } as never);
        await expect(service.listConversations({ limit: 0 })).rejects.toThrow('positive safe integer');
        await expect(service.listMessages('c1', { limit: -1 })).rejects.toThrow('positive safe integer');
    });
});
