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


export interface SocialConversationGraphNode {
    id: string;
    kind: 'conversation' | 'message';
    label: string;
    timestamp: number;
    data: Record<string, string | number>;
}

export interface SocialConversationGraphEdge {
    id: string;
    from: string;
    to: string;
    kind: 'contains' | 'precedes';
}

export interface SocialConversationGraph {
    conversationId: string;
    nodes: SocialConversationGraphNode[];
    edges: SocialConversationGraphEdge[];
    hasMoreMessages: boolean;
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

    /** Resolve an explicit inbound source for a routed handoff. */
    async getInboundMessage(conversationId: string, messageId: string): Promise<SocialMessageRecord | null> {
        if (!conversationId.trim() || !messageId.trim()) throw new Error('Conversation and message IDs are required');
        const message = await getDexieDb().socialMessages.get(messageId);
        return message?.conversationId === conversationId && message.direction === 'inbound' ? message : null;
    }

    /** Latest inbound independently of outbound traffic and page size. */
    async getLatestInboundMessage(conversationId: string): Promise<SocialMessageRecord | null> {
        if (!conversationId.trim()) throw new Error('conversationId is required');
        const rows = await getDexieDb().socialMessages
            .orderBy('sentAt')
            .reverse()
            .filter((row) => row.conversationId === conversationId && row.direction === 'inbound')
            .toArray();
        return rows.sort((a, b) => b.sentAt - a.sentAt || b.id.localeCompare(a.id))[0] ?? null;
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

        // The extra row is a pagination sentinel, not part of the returned page.
        // Trim in descending order before presenting the page chronologically.
        const items = rows.slice(0, limit).sort((a, b) => a.sentAt - b.sentAt || a.id.localeCompare(b.id));
        return { items, hasMore: rows.length > limit };
    }


    /**
     * Build a deterministic graph projection for an inbox conversation.
     * The projection is derived from persisted inbox records; it does not
     * create a second source of truth or mutate the underlying messages.
     */
    async getConversationGraph(
        conversationId: string,
        options: ListSocialMessagesOptions = {},
    ): Promise<SocialConversationGraph | null> {
        if (!conversationId.trim()) throw new Error('conversationId is required');
        const conversation = await getDexieDb().socialConversations.get(conversationId);
        if (!conversation) return null;

        const page = await this.listMessages(conversationId, options);
        const nodes: SocialConversationGraphNode[] = [{
            id: conversation.id,
            kind: 'conversation',
            label: conversation.title || conversation.recipientId,
            timestamp: conversation.createdAt,
            data: {
                platform: conversation.platform,
                accountId: conversation.accountId,
                recipientId: conversation.recipientId,
                unreadCount: conversation.unreadCount,
                lastMessageAt: conversation.lastMessageAt,
            },
        }];
        const edges: SocialConversationGraphEdge[] = [];
        let previousMessageId: string | undefined;

        for (const message of page.items) {
            nodes.push({
                id: message.id,
                kind: 'message',
                label: message.text.slice(0, 160),
                timestamp: message.sentAt,
                data: {
                    direction: message.direction,
                    senderId: message.senderId,
                    platformMessageId: message.platformMessageId,
                    sentAt: message.sentAt,
                },
            });
            edges.push({
                id: `contains:${conversation.id}:${message.id}`,
                from: conversation.id,
                to: message.id,
                kind: 'contains',
            });
            if (previousMessageId) {
                edges.push({
                    id: `precedes:${previousMessageId}:${message.id}`,
                    from: previousMessageId,
                    to: message.id,
                    kind: 'precedes',
                });
            }
            previousMessageId = message.id;
        }

        return {
            conversationId,
            nodes,
            edges,
            hasMoreMessages: page.hasMore,
        };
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
