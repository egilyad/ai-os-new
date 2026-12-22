import type { IEventBus } from '../../types/interfaces';
import { EVENTS } from '../../events/event-registry';
import { getDexieDb } from '../database-service';
import type { SocialConversationRecord, SocialMessageRecord } from './social-storage';

export interface SocialInboxConversationPage {
    items: SocialConversationRecord[];
    hasMore: boolean;
}

export interface SocialInboxMessagePage {
    items: SocialMessageRecord[];
    hasMore: boolean;
}

export interface ListSocialConversationsOptions {
    accountId?: string;
    platform?: SocialConversationRecord['platform'];
    before?: number;
    limit?: number;
}

export interface ListSocialMessagesOptions {
    before?: number;
    limit?: number;
}

function normalizeLimit(limit: number | undefined, fallback = 50): number {
    if (limit === undefined) return fallback;
    if (!Number.isSafeInteger(limit) || limit < 1) {
        throw new Error('Social inbox limit must be a positive safe integer');
    }
    return Math.min(limit, 100);
}

/**
 * Read model for the unified social inbox. UI panels should depend on this
 * service rather than accessing Dexie tables directly.
 */
export class SocialInboxService {
    constructor(private readonly eventBus: IEventBus) {}

    async listConversations(
        options: ListSocialConversationsOptions = {},
    ): Promise<SocialInboxConversationPage> {
        const limit = normalizeLimit(options.limit);
        const rows = await getDexieDb().socialConversations
            .orderBy('lastMessageAt')
            .reverse()
            .filter((row) =>
                (!options.accountId || row.accountId === options.accountId) &&
                (!options.platform || row.platform === options.platform) &&
                (options.before === undefined || row.lastMessageAt < options.before),
            )
            .limit(limit + 1)
            .toArray();

        rows.sort((a, b) =>
            b.lastMessageAt - a.lastMessageAt || b.id.localeCompare(a.id),
        );
        return { items: rows.slice(0, limit), hasMore: rows.length > limit };
    }

    async listMessages(
        conversationId: string,
        options: ListSocialMessagesOptions = {},
    ): Promise<SocialInboxMessagePage> {
        if (!conversationId.trim()) throw new Error('conversationId is required');
        const limit = normalizeLimit(options.limit);
        const rows = await getDexieDb().socialMessages
            .orderBy('sentAt')
            .reverse()
            .filter((row) =>
                row.conversationId === conversationId &&
                (options.before === undefined || row.sentAt < options.before),
            )
            .limit(limit + 1)
            .toArray();

        rows.sort((a, b) => a.sentAt - b.sentAt || a.id.localeCompare(b.id));
        return { items: rows.slice(0, limit), hasMore: rows.length > limit };
    }

    async markRead(conversationId: string): Promise<boolean> {
        if (!conversationId.trim()) throw new Error('conversationId is required');
        const db = getDexieDb();
        const updated = await db.transaction('rw', db.socialConversations, async () => {
            const current = await db.socialConversations.get(conversationId);
            if (!current || current.unreadCount === 0) return null;
            const next: SocialConversationRecord = { ...current, unreadCount: 0, updatedAt: Date.now() };
            await db.socialConversations.put(next);
            return next;
        });

        if (!updated) return false;
        this.eventBus.emit(EVENTS.SOCIAL_CONVERSATION_UPDATED, {
            platform: updated.platform,
            accountId: updated.accountId,
            conversationId: updated.id,
            recipientId: updated.recipientId,
            lastMessageAt: updated.lastMessageAt,
            unreadCount: 0,
        });
        return true;
    }
}
