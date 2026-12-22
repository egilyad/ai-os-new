import type { IEventBus } from '../../types/interfaces';
import { EVENTS } from '../../events/event-registry';
import { getDexieDb } from '../database-service';
import { rootLogger } from '../logger-service';
import type { TelegramService, TelegramUpdate } from '../telegram-service';

const LOGGER = rootLogger.child('TelegramUpdates');

function isSafeInteger(value: unknown): value is number {
    return typeof value === 'number' && Number.isSafeInteger(value);
}

function abortableDelay(ms: number, signal: AbortSignal): Promise<void> {
    if (signal.aborted) return Promise.resolve();
    return new Promise((resolve) => {
        const timer = setTimeout(done, ms);
        function done() {
            clearTimeout(timer);
            signal.removeEventListener('abort', done);
            resolve();
        }
        signal.addEventListener('abort', done, { once: true });
    });
}

/**
 * Telegram inbound ingestion. Offset advancement, message deduplication and
 * conversation updates are committed in one Dexie transaction.
 *
 * Polling is opt-in: registering this service never starts network activity.
 */
export class TelegramUpdateService {
    private readonly pollers = new Map<string, AbortController>();

    constructor(
        private readonly telegram: Pick<TelegramService, 'getUpdates'>,
        private readonly eventBus: IEventBus,
    ) {}

    async pollOnce(agentId: string, timeoutSeconds = 25, signal?: AbortSignal): Promise<number> {
        if (!agentId.trim()) throw new Error('Telegram update polling requires an agentId');
        const cursorId = `telegram:${agentId}`;
        const db = getDexieDb();
        const cursor = await db.socialUpdateCursors.get(cursorId);
        const updates = await this.telegram.getUpdates(agentId, cursor?.nextOffset, timeoutSeconds, signal);
        if (updates.length === 0) return 0;

        const receivedAt = Date.now();
        const insertedMessages: Array<{
            platform: 'telegram';
            accountId: string;
            conversationId: string;
            recipientId: string;
            platformMessageId: string;
            senderId: string;
            text: string;
            sentAt: number;
            receivedAt: number;
        }> = [];
        const updatedConversations = new Map<string, {
            platform: 'telegram';
            accountId: string;
            conversationId: string;
            recipientId: string;
            lastMessageAt: number;
            unreadCount: number;
        }>();

        await db.transaction(
            'rw',
            db.socialMessages,
            db.socialConversations,
            db.socialUpdateCursors,
            async () => {
                const currentCursor = await db.socialUpdateCursors.get(cursorId);
                let nextOffset = currentCursor?.nextOffset ?? 0;

                for (const update of [...updates].sort((a, b) => a.update_id - b.update_id)) {
                    if (!isSafeInteger(update.update_id) || update.update_id < 0) continue;
                    nextOffset = Math.max(nextOffset, update.update_id + 1);

                    const message = update.message;
                    if (!message || !isSafeInteger(message.message_id) ||
                        !isSafeInteger(message.chat?.id) || !isSafeInteger(message.date)) continue;

                    const text = typeof message.text === 'string'
                        ? message.text
                        : typeof message.caption === 'string' ? message.caption : '';
                    if (!text.trim()) continue;

                    const recipientId = String(message.chat.id);
                    const conversationId = `telegram:${agentId}:${recipientId}`;
                    const platformMessageId = String(message.message_id);
                    const messageId = `${conversationId}:${platformMessageId}`;
                    const existing = await db.socialMessages.get(messageId);
                    if (existing) continue;

                    const sentAt = message.date * 1000;
                    const senderId = String(message.from?.id ?? message.chat.id);
                    const senderName = message.from?.username
                        ? `@${message.from.username}`
                        : [message.from?.first_name, message.from?.last_name].filter(Boolean).join(' ') || undefined;

                    await db.socialMessages.put({
                        id: messageId,
                        platform: 'telegram',
                        accountId: agentId,
                        conversationId,
                        recipientId,
                        direction: 'inbound',
                        platformMessageId,
                        senderId,
                        ...(senderName ? { senderName } : {}),
                        text,
                        sentAt,
                        receivedAt,
                    });

                    const conversation = await db.socialConversations.get(conversationId);
                    const title = message.chat.title
                        || (message.chat.username ? `@${message.chat.username}` : undefined)
                        || [message.chat.first_name, message.chat.last_name].filter(Boolean).join(' ')
                        || senderName;
                    const updated = {
                        id: conversationId,
                        platform: 'telegram' as const,
                        accountId: agentId,
                        recipientId,
                        ...(title ? { title } : {}),
                        lastMessageAt: Math.max(conversation?.lastMessageAt ?? 0, sentAt),
                        unreadCount: (conversation?.unreadCount ?? 0) + 1,
                        createdAt: conversation?.createdAt ?? receivedAt,
                        updatedAt: receivedAt,
                    };
                    await db.socialConversations.put(updated);

                    insertedMessages.push({
                        platform: 'telegram',
                        accountId: agentId,
                        conversationId,
                        recipientId,
                        platformMessageId,
                        senderId,
                        text,
                        sentAt,
                        receivedAt,
                    });
                    updatedConversations.set(conversationId, {
                        platform: 'telegram',
                        accountId: agentId,
                        conversationId,
                        recipientId,
                        lastMessageAt: updated.lastMessageAt,
                        unreadCount: updated.unreadCount,
                    });
                }

                await db.socialUpdateCursors.put({
                    id: cursorId,
                    platform: 'telegram',
                    accountId: agentId,
                    nextOffset,
                    updatedAt: receivedAt,
                });
            },
        );

        // Publish only after the database transaction commits. Event consumers
        // can safely query the persisted records when they receive the event.
        for (const message of insertedMessages) {
            this.eventBus.emit(EVENTS.SOCIAL_MESSAGE_RECEIVED, message);
        }
        for (const conversation of updatedConversations.values()) {
            this.eventBus.emit(EVENTS.SOCIAL_CONVERSATION_UPDATED, conversation);
        }

        return insertedMessages.length;
    }

    startPolling(agentId: string, timeoutSeconds = 25): boolean {
        if (!agentId.trim()) throw new Error('Telegram update polling requires an agentId');
        if (this.pollers.has(agentId)) return false;

        const controller = new AbortController();
        this.pollers.set(agentId, controller);
        void this.runPollLoop(agentId, timeoutSeconds, controller);
        return true;
    }

    stopPolling(agentId: string): boolean {
        const controller = this.pollers.get(agentId);
        if (!controller) return false;
        controller.abort();
        // Keep the slot until the in-flight request observes abort and the
        // loop's finally block runs; this prevents overlapping getUpdates calls.
        return true;
    }

    isPolling(agentId: string): boolean {
        return this.pollers.has(agentId);
    }

    private async runPollLoop(agentId: string, timeoutSeconds: number, controller: AbortController): Promise<void> {
        try {
            while (!controller.signal.aborted) {
                try {
                    await this.pollOnce(agentId, timeoutSeconds, controller.signal);
                } catch (error) {
                    if (controller.signal.aborted) break;
                    LOGGER.warn('TelegramUpdates', 'long-poll request failed; retrying', {
                        agentId,
                        error: error instanceof Error ? error.message : String(error),
                    });
                    await abortableDelay(1500, controller.signal);
                }
            }
        } finally {
            if (this.pollers.get(agentId) === controller) this.pollers.delete(agentId);
        }
    }

    destroy(): void {
        for (const controller of this.pollers.values()) controller.abort();
        this.pollers.clear();
    }
}
