import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
    messages: new Map<string, any>(),
    conversations: new Map<string, any>(),
    cursors: new Map<string, any>(),
    routingQueue: new Map<string, any>(),
    transactionTail: Promise.resolve(),
}));

vi.mock('../database-service', () => {
    const table = (map: Map<string, any>) => ({
        get: async (id: string) => map.get(id),
        put: async (record: { id: string }) => {
            map.set(record.id, record);
            return record.id;
        },
    });
    const db = {
        socialMessages: table(state.messages),
        socialConversations: table(state.conversations),
        socialUpdateCursors: table(state.cursors),
        socialRoutingQueue: table(state.routingQueue),
        transaction: async (...args: any[]) => {
            const run = state.transactionTail.then(() => args[args.length - 1]());
            state.transactionTail = run.then(() => undefined, () => undefined);
            return run;
        },
    };
    return { getDexieDb: () => db };
});

import { TelegramUpdateService } from './telegram-update-service';

function messageUpdate(updateId: number, messageId: number, chatId = 123) {
    return {
        update_id: updateId,
        message: {
            message_id: messageId,
            date: 1_800_000_000,
            chat: { id: chatId, type: 'private', first_name: 'Alex' },
            from: { id: 456, first_name: 'Alex', username: 'alex' },
            text: `message-${messageId}`,
        },
    };
}

describe('TelegramUpdateService', () => {
    beforeEach(() => {
        state.messages.clear();
        state.conversations.clear();
        state.cursors.clear();
        state.routingQueue.clear();
        state.transactionTail = Promise.resolve();
    });

    it('persists incoming messages and advances the durable update offset', async () => {
        const telegram = { getUpdates: vi.fn(async () => [messageUpdate(40, 7)]) };
        const emit = vi.fn();
        const service = new TelegramUpdateService(telegram as never, { emit } as never);

        await expect(service.pollOnce('agent-1', 15)).resolves.toBe(1);

        expect(state.messages.get('telegram:agent-1:123:7')).toMatchObject({
            platform: 'telegram',
            accountId: 'agent-1',
            conversationId: 'telegram:agent-1:123',
            recipientId: '123',
            direction: 'inbound',
            platformMessageId: '7',
            senderId: '456',
            senderName: '@alex',
            text: 'message-7',
        });
        expect(state.conversations.get('telegram:agent-1:123')).toMatchObject({
            unreadCount: 1,
            title: 'Alex',
        });
        expect(state.cursors.get('telegram:agent-1')).toMatchObject({ nextOffset: 41 });
        expect(state.routingQueue.get('telegram:agent-1:telegram:agent-1:123:7')).toMatchObject({ status: 'queued', attempts: 0 });
        expect(emit).toHaveBeenCalledTimes(2);
    });

    it('deduplicates repeated platform messages without increasing unread count', async () => {
        const update = messageUpdate(40, 7);
        const telegram = { getUpdates: vi.fn(async () => [update]) };
        const service = new TelegramUpdateService(telegram as never, { emit: vi.fn() } as never);

        await service.pollOnce('agent-1');
        await service.pollOnce('agent-1');

        expect(state.messages.size).toBe(1);
        expect(state.conversations.get('telegram:agent-1:123')?.unreadCount).toBe(1);
        expect(state.cursors.get('telegram:agent-1')?.nextOffset).toBe(41);
        expect(telegram.getUpdates).toHaveBeenNthCalledWith(2, 'agent-1', 41, 25, undefined);
    });

    it('advances the offset for unsupported updates without creating fake messages', async () => {
        const telegram = {
            getUpdates: vi.fn(async () => [{ update_id: 90 }, messageUpdate(91, 8).message ? {
                update_id: 91,
                message: { ...messageUpdate(91, 8).message, text: undefined, caption: undefined },
            } : { update_id: 91 }]),
        };
        const service = new TelegramUpdateService(telegram as never, { emit: vi.fn() } as never);

        await expect(service.pollOnce('agent-1')).resolves.toBe(0);
        expect(state.messages.size).toBe(0);
        expect(state.cursors.get('telegram:agent-1')?.nextOffset).toBe(92);
    });


    it('prevents a second service instance from polling the same account and releases the lease on stop', async () => {
        const makeTelegram = () => ({
            getUpdates: vi.fn((_agentId: string, _offset?: number, _timeout?: number, signal?: AbortSignal) =>
                signal?.aborted
                    ? Promise.reject(new DOMException('Aborted', 'AbortError'))
                    : new Promise<never>((_resolve, reject) => {
                        signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
                    })),
        });
        const telegramA = makeTelegram();
        const telegramB = makeTelegram();
        const serviceA = new TelegramUpdateService(telegramA as never, { emit: vi.fn() } as never);
        const serviceB = new TelegramUpdateService(telegramB as never, { emit: vi.fn() } as never);

        expect(serviceA.startPolling('shared-agent')).toBe(true);
        await vi.waitFor(() => expect(telegramA.getUpdates).toHaveBeenCalledTimes(1));

        expect(serviceB.startPolling('shared-agent')).toBe(true);
        await vi.waitFor(() => expect(serviceB.isPolling('shared-agent')).toBe(false));
        expect(telegramB.getUpdates).not.toHaveBeenCalled();

        expect(serviceA.stopPolling('shared-agent')).toBe(true);
        await vi.waitFor(() => expect(serviceA.isPolling('shared-agent')).toBe(false));

        expect(serviceB.startPolling('shared-agent')).toBe(true);
        await vi.waitFor(() => expect(telegramB.getUpdates).toHaveBeenCalledTimes(1));
        serviceB.stopPolling('shared-agent');
        await vi.waitFor(() => expect(serviceB.isPolling('shared-agent')).toBe(false));
        serviceA.destroy();
        serviceB.destroy();
    });

    it('keeps polling opt-in and supports stopping an active poller', async () => {
        const service = new TelegramUpdateService({
            getUpdates: vi.fn((_agentId: string, _offset?: number, _timeout?: number, signal?: AbortSignal) =>
                signal?.aborted
                    ? Promise.reject(new DOMException('Aborted', 'AbortError'))
                    : new Promise<never>((_resolve, reject) => {
                        signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
                    })),
        } as never, { emit: vi.fn() } as never);

        expect(service.isPolling('agent-1')).toBe(false);
        expect(service.startPolling('agent-1')).toBe(true);
        expect(service.startPolling('agent-1')).toBe(false);
        expect(service.isPolling('agent-1')).toBe(true);
        expect(service.stopPolling('agent-1')).toBe(true);
        await vi.waitFor(() => expect(service.isPolling('agent-1')).toBe(false));
        service.destroy();
    });
    it('preserves manual assignment when a new message arrives', async () => {
        const telegram = { getUpdates: vi.fn()
            .mockResolvedValueOnce([messageUpdate(40, 7)])
            .mockResolvedValueOnce([messageUpdate(41, 8)]) };
        const service = new TelegramUpdateService(telegram as never, { emit: vi.fn() } as never);
        await service.pollOnce('agent-1');
        const id = 'telegram:agent-1:123';
        state.conversations.set(id, {
            ...state.conversations.get(id), assignedAgentId: 'worker-1',
            assignmentUpdatedAt: 123, assignmentUpdatedBy: 'user',
        });
        await service.pollOnce('agent-1');
        expect(state.conversations.get(id)).toMatchObject({
            assignedAgentId: 'worker-1', assignmentUpdatedAt: 123,
            assignmentUpdatedBy: 'user', unreadCount: 2,
        });
        expect(state.routingQueue.size).toBe(2);
    });

});
