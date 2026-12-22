import type { IEventBus } from '../../types/interfaces';
import { EVENTS } from '../../events/event-registry';
import { getDexieDb } from '../database-service';
import { rootLogger } from '../logger-service';
import type { TelegramService } from '../telegram-service';

const LOGGER = rootLogger.child('TelegramUpdates');
const LEASE_TTL_MS = 90_000;
const LEASE_RENEW_INTERVAL_MS = 20_000;
let ownerSequence = 0;

function isSafeInteger(value: unknown): value is number {
    return typeof value === 'number' && Number.isSafeInteger(value);
}

function createLeaseOwner(agentId: string): string {
    ownerSequence += 1;
    const random = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : Math.random().toString(36).slice(2);
    return `telegram-poller:${agentId}:${Date.now().toString(36)}:${ownerSequence}:${random}`;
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
 * Polling is opt-in and guarded by a durable IndexedDB lease, so only one
 * browser tab/window should poll a given bot account at a time.
 */
export class TelegramUpdateService {
    private readonly pollers = new Map<string, AbortController>();

    constructor(
        private readonly telegram: Pick<TelegramService, 'getUpdates'>,
        private readonly eventBus: IEventBus,
    ) {}

    async pollOnce(agentId: string, timeoutSeconds = 25, signal?: AbortSignal): Promise<number> {
        return this.pollOnceInternal(agentId, timeoutSeconds, signal);
    }

    private async pollOnceInternal(
        agentId: string,
        timeoutSeconds: number,
        signal?: AbortSignal,
        leaseOwner?: string,
    ): Promise<number> {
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
            db.socialRoutingQueue,
            async () => {
                const currentCursor = await db.socialUpdateCursors.get(cursorId);
                if (leaseOwner && currentCursor?.leaseOwner !== leaseOwner) {
                    throw new Error('Telegram polling lease was lost before updates could be committed');
                }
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

                    // Queue insertion shares the ingestion transaction. If the
                    // app closes before EventBus delivery, routing can resume later.
                    await db.socialRoutingQueue.put({
                        id: `telegram:${agentId}:${conversationId}:${platformMessageId}`,
                        platform: 'telegram',
                        accountId: agentId,
                        conversationId,
                        platformMessageId,
                        status: 'queued',
                        attempts: 0,
                        createdAt: receivedAt,
                        updatedAt: receivedAt,
                    });

                    const conversation = await db.socialConversations.get(conversationId);
                    const title = message.chat.title
                        || (message.chat.username ? `@${message.chat.username}` : undefined)
                        || [message.chat.first_name, message.chat.last_name].filter(Boolean).join(' ')
                        || senderName;
                    const updated = {
                        // Preserve assignment and other conversation metadata on new inbound messages.
                        ...conversation,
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
                    ...currentCursor,
                    id: cursorId,
                    platform: 'telegram',
                    accountId: agentId,
                    nextOffset,
                    updatedAt: receivedAt,
                });
            },
        );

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
        return true;
    }

    isPolling(agentId: string): boolean {
        return this.pollers.has(agentId);
    }

    private async claimLease(agentId: string, owner: string): Promise<boolean> {
        const db = getDexieDb();
        const id = `telegram:${agentId}`;
        const now = Date.now();
        return db.transaction('rw', db.socialUpdateCursors, async () => {
            const current = await db.socialUpdateCursors.get(id);
            if (current?.leaseOwner && current.leaseOwner !== owner &&
                (current.leaseExpiresAt ?? 0) > now) return false;
            await db.socialUpdateCursors.put({
                ...current,
                id,
                platform: 'telegram',
                accountId: agentId,
                nextOffset: current?.nextOffset ?? 0,
                updatedAt: now,
                leaseOwner: owner,
                leaseExpiresAt: now + LEASE_TTL_MS,
            });
            return true;
        });
    }

    private async renewLease(agentId: string, owner: string): Promise<boolean> {
        const db = getDexieDb();
        const id = `telegram:${agentId}`;
        const now = Date.now();
        return db.transaction('rw', db.socialUpdateCursors, async () => {
            const current = await db.socialUpdateCursors.get(id);
            if (current?.leaseOwner !== owner) return false;
            await db.socialUpdateCursors.put({
                ...current,
                leaseExpiresAt: now + LEASE_TTL_MS,
                updatedAt: now,
            });
            return true;
        });
    }

    private async releaseLease(agentId: string, owner: string): Promise<void> {
        const db = getDexieDb();
        const id = `telegram:${agentId}`;
        await db.transaction('rw', db.socialUpdateCursors, async () => {
            const current = await db.socialUpdateCursors.get(id);
            if (current?.leaseOwner !== owner) return;
            const released = { ...current };
            delete released.leaseOwner;
            delete released.leaseExpiresAt;
            await db.socialUpdateCursors.put({ ...released, updatedAt: Date.now() });
        });
    }

    private async maintainLease(agentId: string, owner: string, controller: AbortController): Promise<void> {
        while (!controller.signal.aborted) {
            await abortableDelay(LEASE_RENEW_INTERVAL_MS, controller.signal);
            if (controller.signal.aborted) break;
            try {
                const renewed = await this.renewLease(agentId, owner);
                if (!renewed) {
                    LOGGER.warn('TelegramUpdates', 'polling lease was lost; stopping this poller', { agentId });
                    controller.abort();
                    break;
                }
            } catch (error) {
                LOGGER.error('TelegramUpdates', 'could not renew polling lease; stopping to avoid concurrent polling', {
                    agentId,
                    error: error instanceof Error ? error.message : String(error),
                });
                controller.abort();
                break;
            }
        }
    }

    private async runPollLoop(agentId: string, timeoutSeconds: number, controller: AbortController): Promise<void> {
        const owner = createLeaseOwner(agentId);
        let heartbeat: Promise<void> | undefined;
        let leaseClaimed = false;
        try {
            leaseClaimed = await this.claimLease(agentId, owner);
            if (!leaseClaimed) {
                LOGGER.warn('TelegramUpdates', 'another browser context owns this bot polling lease', { agentId });
                return;
            }
            heartbeat = this.maintainLease(agentId, owner, controller);
            while (!controller.signal.aborted) {
                try {
                    await this.pollOnceInternal(agentId, timeoutSeconds, controller.signal, owner);
                } catch (error) {
                    if (controller.signal.aborted) break;
                    LOGGER.warn('TelegramUpdates', 'long-poll request failed; retrying', {
                        agentId,
                        error: error instanceof Error ? error.message : String(error),
                    });
                    await abortableDelay(1500, controller.signal);
                }
            }
        } catch (error) {
            if (!controller.signal.aborted) {
                LOGGER.error('TelegramUpdates', 'poller could not acquire or maintain its lease', {
                    agentId,
                    error: error instanceof Error ? error.message : String(error),
                });
            }
        } finally {
            controller.abort();
            if (heartbeat) await heartbeat;
            if (leaseClaimed) {
                try {
                    await this.releaseLease(agentId, owner);
                } catch (error) {
                    LOGGER.warn('TelegramUpdates', 'failed to release polling lease; it will expire automatically', {
                        agentId,
                        error: error instanceof Error ? error.message : String(error),
                    });
                }
            }
            if (this.pollers.get(agentId) === controller) this.pollers.delete(agentId);
        }
    }

    destroy(): void {
        for (const controller of this.pollers.values()) controller.abort();
    }
}
