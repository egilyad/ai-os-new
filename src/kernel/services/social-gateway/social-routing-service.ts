import type { IEventBus } from '../../types/interfaces';
import { EVENTS } from '../../events/event-registry';
import { getDexieDb } from '../database-service';
import type { SocialConversationRecord, SocialRoutingQueueRecord, SocialRoutingRuleRecord } from './social-storage';
import { SocialRoutingRuleRecordSchema } from './social-storage';

export interface SocialConversationAssignment {
    conversationId: string;
    assignedAgentId: string | null;
    updatedAt: number | null;
    updatedBy: string | null;
}

export type SocialAgentAvailabilityStatus = 'available' | 'busy' | 'paused' | 'unavailable' | 'unknown';

export interface SocialAgentAvailabilitySnapshot {
    agentId: string;
    status: SocialAgentAvailabilityStatus;
    observedAt: number;
    source: 'agent-service' | 'invocation-engine' | 'crew-service' | 'council-service' | 'tool-runner-service' | 'chat-executor' | 'assistant-service' | 'conversation-director' | 'debate-sync-manager' | 'unavailable';
}

export interface ISocialAgentAvailabilityProvider {
    getAvailability(agentId: string): SocialAgentAvailabilitySnapshot;
}

export interface SocialRoutingResult {
    platform: SocialConversationRecord['platform'];
    accountId: string;
    conversationId: string;
    platformMessageId: string;
    assignedAgentId: string | null;
    routingStatus: 'assigned' | 'unassigned';
    decisionSource: 'manual' | 'rule' | 'fallback';
    matchedRuleId: string | null;
    availabilityStatus: SocialAgentAvailabilityStatus;
    availabilityObservedAt: number;
    availabilitySource: 'agent-service' | 'invocation-engine' | 'crew-service' | 'council-service' | 'tool-runner-service' | 'chat-executor' | 'assistant-service' | 'conversation-director' | 'debate-sync-manager' | 'unavailable';
    routedAt: number;
}

export interface SocialRoutingQueuePage {
    items: SocialRoutingQueueRecord[];
    hasMore: boolean;
}

export interface SocialRoutingRuleInput {
    id?: string;
    name: string;
    platform?: SocialConversationRecord['platform'];
    accountId?: string;
    eventType?: 'message_received';
    targetAgentId: string;
    priority?: number;
    enabled?: boolean;
    overrideManualAssignment?: boolean;
    availabilityPolicy?: 'any' | 'available_only';
    createdBy?: string;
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

    constructor(
        private readonly eventBus: IEventBus,
        private readonly availabilityProvider?: ISocialAgentAvailabilityProvider,
    ) {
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

    async listQueue(options: { status?: SocialRoutingQueueRecord['status']; limit?: number; afterId?: string } = {}): Promise<SocialRoutingQueuePage> {
        const limit = normalizeLimit(options.limit);
        const table = getDexieDb().socialRoutingQueue;
        const rows = options.status
            ? await table.where('status').equals(options.status).sortBy('createdAt')
            : await table.orderBy('createdAt').toArray();
        // Stable keyset cursor: timestamps alone are not unique.
        rows.sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
        const cursor = options.afterId ? rows.find((row) => row.id === options.afterId) : undefined;
        if (options.afterId && !cursor) throw new Error('Routing queue cursor was not found');
        const remaining = cursor
            ? rows.filter((row) => row.createdAt > cursor.createdAt ||
                (row.createdAt === cursor.createdAt && row.id.localeCompare(cursor.id) > 0))
            : rows;
        return { items: remaining.slice(0, limit), hasMore: remaining.length > limit };
    }

    /** Atomically claim a routed record before invoking an agent. A previous
     * running/uncertain/completed claim is never automatically retried. */
    async claimProcessing(queueId: string, agentId: string): Promise<boolean> {
        const db = getDexieDb();
        return db.transaction('rw', db.socialRoutingQueue, db.socialConversations, async () => {
            const item = await db.socialRoutingQueue.get(queueId);
            if (!item || item.status !== 'routed' || item.assignedAgentId !== agentId || item.processing) return false;
            const conversation = await db.socialConversations.get(item.conversationId);
            if (!conversation || !this.matchesRoutingAssignment(item, conversation)) return false;
            const now = Date.now();
            await db.socialRoutingQueue.put({ ...item, processing: { state: 'running', agentId, startedAt: now }, updatedAt: now });
            return true;
        });
    }

    /** Resolve only a live claim whose routing decision still matches the
     * conversation assignment. Rule decisions do not overwrite manual ownership. */
    async resolveProcessingAgent(queueId: string, conversationId: string, platformMessageId: string): Promise<string | null> {
        const db = getDexieDb();
        return db.transaction('r', db.socialRoutingQueue, db.socialConversations, async () => {
            const item = await db.socialRoutingQueue.get(queueId);
            if (!item || item.status !== 'routed' || item.conversationId !== conversationId
                || item.platformMessageId !== platformMessageId || !item.assignedAgentId
                || item.processing?.state !== 'running' || item.processing.agentId !== item.assignedAgentId) return null;
            const conversation = await db.socialConversations.get(conversationId);
            return conversation && this.matchesRoutingAssignment(item, conversation) ? item.assignedAgentId : null;
        });
    }

    private matchesRoutingAssignment(item: SocialRoutingQueueRecord, conversation: SocialConversationRecord): boolean {
        if (!item.assignedAgentId) return false;
        if (item.decisionSource !== 'rule') return conversation.assignedAgentId === item.assignedAgentId;
        // Old rule decisions without a snapshot must be reviewed, not dispatched.
        return Boolean(item.matchedRuleId && item.assignmentSnapshot
            && item.assignmentSnapshot.agentId === (conversation.assignedAgentId ?? null)
            && item.assignmentSnapshot.updatedAt === (conversation.assignmentUpdatedAt ?? null));
    }

    /** Reconcile an existing claim only after a durable draft has been verified.
     * This never releases the claim for another agent execution. */
    async getQueueItem(queueId: string): Promise<SocialRoutingQueueRecord | undefined> {
        return getDexieDb().socialRoutingQueue.get(queueId);
    }

    async reconcileProcessing(queueId: string, agentId: string, draftId: string): Promise<void> {
        const db = getDexieDb();
        await db.transaction('rw', db.socialRoutingQueue, db.socialDrafts, async () => {
            const item = await db.socialRoutingQueue.get(queueId);
            if (!item?.processing || item.processing.agentId !== agentId
                || !['running', 'uncertain'].includes(item.processing.state)
                || item.assignedAgentId !== agentId) {
                throw new Error('No matching recoverable processing claim');
            }
            const draft = await db.socialDrafts.get(draftId);
            const inboundId = `${item.conversationId}:${item.platformMessageId}`;
            if (!draft || draft.conversationId !== item.conversationId
                || draft.inboundMessageId !== inboundId || draft.agentId !== agentId) {
                throw new Error('Matching durable draft is required');
            }
            const now = Date.now();
            await db.socialRoutingQueue.put({ ...item, processing: {
                ...item.processing, state: 'completed', finishedAt: now,
                detail: `Manually reconciled with draft ${draftId}`,
            }, updatedAt: now });
        });
    }

    async finishProcessing(queueId: string, agentId: string, state: 'completed' | 'uncertain', detail: string): Promise<void> {
        const db = getDexieDb();
        await db.transaction('rw', db.socialRoutingQueue, async () => {
            const item = await db.socialRoutingQueue.get(queueId);
            if (!item?.processing || item.processing.state !== 'running' || item.processing.agentId !== agentId) {
                throw new Error('Social processing claim is missing or changed');
            }
            const now = Date.now();
            await db.socialRoutingQueue.put({ ...item, processing: { ...item.processing, state, finishedAt: now, detail: detail.slice(0, 4000) }, updatedAt: now });
        });
    }

    getAgentAvailability(agentId: string): SocialAgentAvailabilitySnapshot {
        if (!agentId.trim()) throw new Error('agentId is required');
        return this.availabilityProvider?.getAvailability(agentId) ?? {
            agentId,
            status: 'unknown',
            observedAt: Date.now(),
            source: 'unavailable',
        };
    }

    async listDecisionHistory(options: { conversationId: string; limit?: number }): Promise<SocialRoutingQueueRecord[]> {
        const conversationId = options.conversationId.trim();
        if (!conversationId) throw new Error('conversationId is required');
        const limit = normalizeLimit(options.limit);
        const rows = await getDexieDb().socialRoutingQueue
            .where('conversationId')
            .equals(conversationId)
            .toArray();
        return rows
            .filter((item) => item.status === 'routed')
            .sort((a, b) => (b.routedAt ?? b.updatedAt) - (a.routedAt ?? a.updatedAt) || a.id.localeCompare(b.id))
            .slice(0, limit);
    }

    async listRules(options: { enabled?: boolean; limit?: number } = {}): Promise<SocialRoutingRuleRecord[]> {
        const limit = normalizeLimit(options.limit);
        const rows = await getDexieDb().socialRoutingRules.toArray();
        return rows
            .filter((rule) => options.enabled === undefined || rule.enabled === options.enabled)
            .sort((a, b) => b.priority - a.priority || a.createdAt - b.createdAt || a.id.localeCompare(b.id))
            .slice(0, limit);
    }

    async createRule(input: SocialRoutingRuleInput): Promise<SocialRoutingRuleRecord> {
        const now = Date.now();
        const rule = SocialRoutingRuleRecordSchema.parse({
            id: input.id?.trim() || crypto.randomUUID(),
            name: input.name,
            platform: input.platform,
            accountId: input.accountId,
            eventType: input.eventType ?? 'message_received',
            targetAgentId: input.targetAgentId,
            priority: input.priority ?? 0,
            enabled: input.enabled ?? true,
            overrideManualAssignment: input.overrideManualAssignment ?? false,
            availabilityPolicy: input.availabilityPolicy ?? 'any',
            createdAt: now,
            updatedAt: now,
            createdBy: input.createdBy,
        });
        await getDexieDb().socialRoutingRules.add(rule);
        return rule;
    }

    async updateRule(ruleId: string, patch: Partial<SocialRoutingRuleInput>): Promise<SocialRoutingRuleRecord> {
        if (!ruleId.trim()) throw new Error('ruleId is required');
        const table = getDexieDb().socialRoutingRules;
        const current = await table.get(ruleId);
        if (!current) throw new Error('Social routing rule was not found');
        const next = SocialRoutingRuleRecordSchema.parse({
            ...current,
            ...patch,
            id: current.id,
            createdAt: current.createdAt,
            updatedAt: Date.now(),
        });
        await table.put(next);
        return next;
    }

    async deleteRule(ruleId: string): Promise<boolean> {
        if (!ruleId.trim()) throw new Error('ruleId is required');
        const table = getDexieDb().socialRoutingRules;
        const current = await table.get(ruleId);
        if (!current) return false;
        await table.delete(ruleId);
        return true;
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
            const [queuedPage, failedPage] = await Promise.all([
                this.listQueue({ status: 'queued', limit }),
                this.listQueue({ status: 'failed', limit }),
            ]);
            const pending = [...queuedPage.items, ...failedPage.items]
                .sort((a, b) => a.createdAt - b.createdAt)
                .slice(0, normalizeLimit(limit));
            for (const item of pending) {
                if (item.status === 'routed') continue;
                try {
                    await this.processQueueItem(item.id);
                    processed += 1;
                } catch (error) {
                    failed += 1;
                    this.eventBus.emit(EVENTS.SOCIAL_ROUTING_FAILED, {
                        conversationId: item.conversationId,
                        platformMessageId: item.platformMessageId,
                        error: error instanceof Error ? error.message : String(error),
                    });
                }
            }
        } finally {
            this.processing = false;
        }
        return { processed, failed };
    }

    private async processQueueItem(queueId: string): Promise<SocialRoutingResult> {
        const db = getDexieDb();
        const outcome = await db.transaction('rw', db.socialRoutingQueue, db.socialConversations, db.socialRoutingRules, async () => {
            const queueItem = await db.socialRoutingQueue.get(queueId);
            if (!queueItem) throw new Error('Routing queue item was not found');
            if (queueItem.status === 'routed') {
                return {
                    result: {
                        platform: queueItem.platform,
                        accountId: queueItem.accountId,
                        conversationId: queueItem.conversationId,
                        platformMessageId: queueItem.platformMessageId,
                        assignedAgentId: queueItem.assignedAgentId ?? null,
                        routingStatus: queueItem.assignedAgentId ? 'assigned' as const : 'unassigned' as const,
                        decisionSource: queueItem.decisionSource ?? (queueItem.assignedAgentId ? 'manual' as const : 'fallback' as const),
                        matchedRuleId: queueItem.matchedRuleId ?? null,
                        availabilityStatus: queueItem.availabilityStatus ?? 'unknown',
                        availabilityObservedAt: queueItem.availabilityObservedAt ?? queueItem.routedAt ?? queueItem.updatedAt,
                        availabilitySource: queueItem.availabilitySource ?? 'unavailable',
                        routedAt: queueItem.routedAt ?? queueItem.updatedAt,
                    },
                    alreadyRouted: true,
                };
            }
            const conversation = await db.socialConversations.get(queueItem.conversationId);
            if (!conversation) {
                await db.socialRoutingQueue.put({
                    ...queueItem,
                    status: 'failed',
                    attempts: queueItem.attempts + 1,
                    updatedAt: Date.now(),
                    lastError: 'Social conversation was not found during routing',
                });
                return { result: null, alreadyRouted: false };
            }
            const matchingRules = (await db.socialRoutingRules.toArray())
                .filter((rule) => rule.enabled
                    && rule.eventType === 'message_received'
                    && (!rule.platform || rule.platform === queueItem.platform)
                    && (!rule.accountId || rule.accountId === queueItem.accountId))
                .sort((a, b) => b.priority - a.priority || a.createdAt - b.createdAt || a.id.localeCompare(b.id));
            const hasManualAssignment = Boolean(conversation.assignedAgentId);
            // A manual assignment is preserved unless an explicitly overriding rule matches.
            const eligibleRules = hasManualAssignment
                ? matchingRules.filter((rule) => rule.overrideManualAssignment)
                : matchingRules;
            let matchingRuleAvailability: SocialAgentAvailabilitySnapshot | null = null;
            const matchingRule = eligibleRules.find((rule) => {
                const snapshot = this.getAgentAvailability(rule.targetAgentId);
                if (rule.availabilityPolicy === 'available_only' && snapshot.status !== 'available') {
                    return false;
                }
                // Keep the exact snapshot used to accept this rule; do not query
                // availability again and persist a different state for the same decision.
                matchingRuleAvailability = snapshot;
                return true;
            });
            const useRule = Boolean(matchingRule);
            const assignedAgentId = hasManualAssignment && !useRule
                ? conversation.assignedAgentId!
                : useRule ? matchingRule!.targetAgentId : null;
            const availabilitySnapshot = useRule && matchingRuleAvailability
                ? matchingRuleAvailability
                : assignedAgentId
                    ? this.getAgentAvailability(assignedAgentId)
                    : { agentId: '', status: 'unknown' as const, observedAt: Date.now(), source: 'unavailable' as const };
            const availabilityStatus = availabilitySnapshot.status;
            const decisionSource: SocialRoutingResult['decisionSource'] = hasManualAssignment && !useRule
                ? 'manual'
                : useRule ? 'rule' : 'fallback';
            const matchedRuleId = useRule ? matchingRule!.id : null;
            const routedAt = Date.now();
            const result: SocialRoutingResult = {
                platform: queueItem.platform,
                accountId: queueItem.accountId,
                conversationId: queueItem.conversationId,
                platformMessageId: queueItem.platformMessageId,
                assignedAgentId,
                routingStatus: assignedAgentId ? 'assigned' : 'unassigned',
                decisionSource,
                matchedRuleId,
                availabilityStatus,
                availabilityObservedAt: availabilitySnapshot.observedAt,
                availabilitySource: availabilitySnapshot.source,
                routedAt,
            };
            const updated = {
                ...queueItem,
                status: 'routed' as const,
                attempts: queueItem.attempts + 1,
                assignedAgentId: assignedAgentId ?? undefined,
                matchedRuleId: matchedRuleId ?? undefined,
                decisionSource,
                assignmentSnapshot: {
                    agentId: conversation.assignedAgentId ?? null,
                    updatedAt: conversation.assignmentUpdatedAt ?? null,
                },
                availabilityStatus,
                availabilityObservedAt: availabilitySnapshot.observedAt,
                availabilitySource: availabilitySnapshot.source,
                updatedAt: routedAt,
                routedAt,
                lastError: undefined,
            };
            await db.socialRoutingQueue.put(updated);
            return { result, alreadyRouted: false };
        });
        if (!outcome.result) throw new Error('Social conversation was not found during routing');
        if (!outcome.alreadyRouted) this.eventBus.emit(EVENTS.SOCIAL_MESSAGE_ROUTED, outcome.result);
        return outcome.result;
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
