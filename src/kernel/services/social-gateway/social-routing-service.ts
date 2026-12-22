import type { IEventBus } from '../../types/interfaces';
import { EVENTS } from '../../events/event-registry';
import { getDexieDb } from '../database-service';
import type { SocialConversationRecord, SocialRoutingQueueRecord } from './social-storage';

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

export interface SocialRoutingQueuePage {
    items: SocialRoutingQueueRecord[];
    hasMore: boolean;
}

function normalizeLimit(limit: number | undefined): number {
    if (limit === undefined) return 50;
    if (!Number.isSafeInteger(limit) || limit < 1) throw new Error('Routing queue limit must be a positive safe integer');
    return Math.min(limit, 100);
}

/**
 * Durable routing state for inbound social messages.
 * Routing only resolves an assignment and records a decision; it never starts
 * an agent, drafts a reply, or sends a message.
 */
export class SocialRoutingService {
    private readonly unsubscribe: () => void;
    private destroyed = false;
    private processing = false;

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

    async assignConversation(conversationId: string, agentId: string, updatedBy: string): Promise<SocialConversationAssignment> {
        if (!conversationId.trim()) throw new Error('conversationId is required');
        if (!agentId.trim()) throw new Error('agentId is required');
        if (!updatedBy.trim()) throw new Error('updatedBy is required');
        const db = getDexieDb();
        const now = Date.now();
        const updated = await db.transaction('rw', db.socialConversations, async () => {
            const current = await db.socialConversations.get(conversationId);
            if (!current) return null;
            const next = { ...current, assignedAgentId: agentId, assignmentUpdatedAt: now, assignmentUpdatedBy: updatedBy, updatedAt: now };
            await db.socialConversations.put(next);
            return next;
        });
        if (!updated) throw new Error('Social conversation was not found');
        this.emitConversationUpdated(updated);
        return this.toAssignment(updated);
    }

    async unassignConversation(conversationId: string, updatedBy: string): Promise<SocialConversationAssignment> {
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
        this.emitConversationUpdated(updated);
        return this.toAssignment(updated);
    }

    async getAssignment(conversationId: string): Promise<SocialConversationAssignment | null> {
        if (!conversationId.trim()) throw new Error('conversationId is required');
        const conversation = await getDexieDb().socialConversations.get(conversationId);
        return conversation ? this.toAssignment(conversation) : null;
    }

    async listQueue(options: { status?: SocialRoutingQueueRecord['status']; limit?: number } = {}): Promise<SocialRoutingQueuePage> {
        const limit = normalizeLimit(options.limit);
        const rows = await getDexieDb().socialRoutingQueue.orderBy('createdAt').toArray();
        const filtered = rows.filter((row) => !options.status || row.status === options.status);
        return { items: filtered.slice(0, limit), hasMore: filtered.length > limit };
    }

    async routeInboundMessage(message: {
        platform: SocialConversationRecord['platform'];
        accountId: string;
        conversationId: string;
        platformMessageId: string;
    }): Promise<SocialRoutingResult> {
        if (this.destroyed) throw new Error('Social routing service is destroyed');
        const queueId = this.queueId(message);
        const now = Date.now();
        const db = getDexieDb();
        await db.transaction('rw', db.socialRoutingQueue, async () => {
            const existing = await db.socialRoutingQueue.get(queueId);
            if (!existing) {
                await db.socialRoutingQueue.put({
                    id: queueId,
                    ...message,
                    status: 'queued',
                    attempts: 0,
                    createdAt: now,
                    updatedAt: now,
                });
            }
        });
        return this.processQueueItem(queueId);
    }

    /** Replays queued and failed routing records; does not dispatch agent work. */
    async processPending(limit?: number): Promise<{ processed: number; failed: number }> {
        if (this.processing) return { processed: 0, failed: 0 };
        this.processing = true;
        let processed = 0;
        let failed = 0;
        try {
            const page = await this.listQueue({ limit });
            for (const item of page.items) {
                if (item.status === 'routed') continue;
                try {
                    await this.processQueueItem(item.id);
                    processed += 1;
                } catch {
                    failed += 1;
                }
            }
        } finally {
            this.processing = false;
        }
        return { processed, failed };
    }

    private async processQueueItem(queueId: string): Promise<SocialRoutingResult> {
        const db = getDexieDb();
        const queueItem = await db.socialRoutingQueue.get(queueId);
        if (!queueItem) throw new Error('Routing queue item was not found');
        if (queueItem.status === 'routed') {
            return {
                platform: queueItem.platform,
                accountId: queueItem.accountId,
                conversationId: queueItem.conversationId,
                platformMessageId: queueItem.platformMessageId,
                assignedAgentId: queueItem.assignedAgentId ?? null,
                routingStatus: queueItem.assignedAgentId ? 'assigned' : 'unassigned',
                routedAt: queueItem.routedAt ?? queueItem.updatedAt,
            };
        }
        const conversation = await db.socialConversations.get(queueItem.conversationId);
        if (!conversation) {
            await db.socialRoutingQueue.update(queueId, {
                status: 'failed',
                attempts: queueItem.attempts + 1,
                updatedAt: Date.now(),
                lastError: 'Social conversation was not found during routing',
            });
            throw new Error('Social conversation was not found during routing');
        }
        const routedAt = Date.now();
        const result: SocialRoutingResult = {
            platform: queueItem.platform,
            accountId: queueItem.accountId,
            conversationId: queueItem.conversationId,
            platformMessageId: queueItem.platformMessageId,
            assignedAgentId: conversation.assignedAgentId ?? null,
            routingStatus: conversation.assignedAgentId ? 'assigned' : 'unassigned',
            routedAt,
        };
        await db.socialRoutingQueue.update(queueId, {
            status: 'routed',
            attempts: queueItem.attempts + 1,
            ...(conversation.assignedAgentId ? { assignedAgentId: conversation.assignedAgentId } : {}),
            updatedAt: routedAt,
            routedAt,
            lastError: undefined,
        });
        this.eventBus.emit(EVENTS.SOCIAL_MESSAGE_ROUTED, result);
        return result;
    }

    destroy(): void {
        if (this.destroyed) return;
        this.destroyed = true;
        this.unsubscribe();
    }

    private queueId(message: { platform: string; accountId: string; conversationId: string; platformMessageId: string }): string {
        return `${message.platform}:${message.accountId}:${message.conversationId}:${message.platformMessageId}`;
    }

    private emitConversationUpdated(updated: SocialConversationRecord): void {
        this.eventBus.emit(EVENTS.SOCIAL_CONVERSATION_UPDATED, {
            platform: updated.platform,
            accountId: updated.accountId,
            conversationId: updated.id,
            recipientId: updated.recipientId,
            lastMessageAt: updated.lastMessageAt,
            unreadCount: updated.unreadCount,
        });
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
