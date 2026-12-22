import type { IEventBus } from '../../types/interfaces';
import { EVENTS } from '../../events/event-registry';
import { getDexieDb } from '../database-service';
import type { SocialConversationRecord } from './social-storage';

export interface SocialConversationAssignment {
    conversationId: string;
    assignedAgentId: string | null;
    updatedAt: number | null;
    updatedBy: string | null;
}

export interface SocialRoutingResult {
    platform: SocialConversationRecord['platform'];
    accountId: string;
    conversationId: string;
    platformMessageId: string;
    assignedAgentId: string | null;
    routingStatus: 'assigned' | 'unassigned';
    routedAt: number;
}

/**
 * Resolves inbound social messages to an explicitly assigned agent.
 * Assignment is persisted on the conversation record. Routing never starts
 * an agent, drafts a reply, or sends a message.
 */
export class SocialRoutingService {
    private readonly unsubscribe: () => void;
    private destroyed = false;

    constructor(private readonly eventBus: IEventBus) {
        this.unsubscribe = eventBus.on(
            EVENTS.SOCIAL_MESSAGE_RECEIVED,
            (message) => {
                void this.routeInboundMessage(message).catch((error) => {
                    this.eventBus.emit(EVENTS.SOCIAL_ROUTING_FAILED, {
                        conversationId: message.conversationId,
                        platformMessageId: message.platformMessageId,
                        error: error instanceof Error ? error.message : String(error),
                    });
                });
            },
        );
    }

    async assignConversation(
        conversationId: string,
        agentId: string,
        updatedBy: string,
    ): Promise<SocialConversationAssignment> {
        if (!conversationId.trim()) throw new Error('conversationId is required');
        if (!agentId.trim()) throw new Error('agentId is required');
        if (!updatedBy.trim()) throw new Error('updatedBy is required');
        const db = getDexieDb();
        const now = Date.now();
        const updated = await db.transaction('rw', db.socialConversations, async () => {
            const current = await db.socialConversations.get(conversationId);
            if (!current) return null;
            const next = {
                ...current,
                assignedAgentId: agentId,
                assignmentUpdatedAt: now,
                assignmentUpdatedBy: updatedBy,
                updatedAt: now,
            };
            await db.socialConversations.put(next);
            return next;
        });
        if (!updated) throw new Error('Social conversation was not found');
        this.eventBus.emit(EVENTS.SOCIAL_CONVERSATION_UPDATED, {
            platform: updated.platform,
            accountId: updated.accountId,
            conversationId: updated.id,
            recipientId: updated.recipientId,
            lastMessageAt: updated.lastMessageAt,
            unreadCount: updated.unreadCount,
        });
        return this.toAssignment(updated);
    }

    async unassignConversation(
        conversationId: string,
        updatedBy: string,
    ): Promise<SocialConversationAssignment> {
        if (!conversationId.trim()) throw new Error('conversationId is required');
        if (!updatedBy.trim()) throw new Error('updatedBy is required');
        const db = getDexieDb();
        const now = Date.now();
        const updated = await db.transaction('rw', db.socialConversations, async () => {
            const current = await db.socialConversations.get(conversationId);
            if (!current) return null;
            const next = { ...current };
            delete next.assignedAgentId;
            next.assignmentUpdatedAt = now;
            next.assignmentUpdatedBy = updatedBy;
            next.updatedAt = now;
            await db.socialConversations.put(next);
            return next;
        });
        if (!updated) throw new Error('Social conversation was not found');
        this.eventBus.emit(EVENTS.SOCIAL_CONVERSATION_UPDATED, {
            platform: updated.platform,
            accountId: updated.accountId,
            conversationId: updated.id,
            recipientId: updated.recipientId,
            lastMessageAt: updated.lastMessageAt,
            unreadCount: updated.unreadCount,
        });
        return this.toAssignment(updated);
    }

    async getAssignment(conversationId: string): Promise<SocialConversationAssignment | null> {
        if (!conversationId.trim()) throw new Error('conversationId is required');
        const conversation = await getDexieDb().socialConversations.get(conversationId);
        return conversation ? this.toAssignment(conversation) : null;
    }

    async routeInboundMessage(message: {
        platform: SocialConversationRecord['platform'];
        accountId: string;
        conversationId: string;
        platformMessageId: string;
    }): Promise<SocialRoutingResult> {
        const conversation = await getDexieDb().socialConversations.get(message.conversationId);
        if (!conversation) throw new Error('Social conversation was not found during routing');
        const result: SocialRoutingResult = {
            platform: message.platform,
            accountId: message.accountId,
            conversationId: message.conversationId,
            platformMessageId: message.platformMessageId,
            assignedAgentId: conversation.assignedAgentId ?? null,
            routingStatus: conversation.assignedAgentId ? 'assigned' : 'unassigned',
            routedAt: Date.now(),
        };
        this.eventBus.emit(EVENTS.SOCIAL_MESSAGE_ROUTED, result);
        return result;
    }

    destroy(): void {
        if (this.destroyed) return;
        this.destroyed = true;
        this.unsubscribe();
    }

    private toAssignment(conversation: SocialConversationRecord): SocialConversationAssignment {
        return {
            conversationId: conversation.id,
            assignedAgentId: conversation.assignedAgentId ?? null,
            updatedAt: conversation.assignmentUpdatedAt ?? null,
            updatedBy: conversation.assignmentUpdatedBy ?? null,
        };
    }
}
