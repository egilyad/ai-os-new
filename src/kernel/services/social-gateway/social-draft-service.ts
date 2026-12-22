import type { IEventBus } from '../../types/interfaces';
import { EVENTS } from '../../events/event-registry';
import { getDexieDb } from '../database-service';
import type { SocialGatewayService } from './social-gateway-service';
import type { SocialDraftRecord, SocialDraftStatus } from './social-storage';

export interface CreateSocialDraftInput {
    conversationId: string;
    inboundMessageId: string;
    invocationId: string;
    sessionId: string;
    agentId: string;
}

const MAX_DRAFT_LENGTH = 20000;

/** Idempotency must not silently return a draft belonging to another handoff. */
function assertDraftProvenance(draft: SocialDraftRecord, input: CreateSocialDraftInput): void {
    if (draft.conversationId !== input.conversationId.trim()
        || draft.inboundMessageId !== input.inboundMessageId.trim()
        || draft.invocationId !== input.invocationId.trim()
        || draft.sessionId !== input.sessionId.trim()
        || draft.agentId !== input.agentId.trim()) {
        throw new Error('Existing social draft has different handoff provenance');
    }
}

/**
 * Durable projection of a completed agent response for the Social Inbox.
 * It reads the persisted Director session; it never reads the mutable
 * ConversationDirectorService singleton and never sends outbound messages.
 */
export class SocialDraftService {
    constructor(private readonly eventBus: IEventBus) {}

    async createFromInvocation(input: CreateSocialDraftInput): Promise<SocialDraftRecord> {
        const conversationId = input.conversationId.trim();
        const inboundMessageId = input.inboundMessageId.trim();
        const invocationId = input.invocationId.trim();
        const sessionId = input.sessionId.trim();
        const agentId = input.agentId.trim();
        if (!conversationId || !inboundMessageId || !invocationId || !sessionId || !agentId) {
            throw new Error('Social draft provenance fields are required');
        }

        const db = getDexieDb();
        const existingId = `social-draft:${inboundMessageId}`;
        const outcome = await db.transaction(
            'rw',
            db.socialDrafts,
            db.socialMessages,
            db.directorSessions,
            async () => {
                const existing = await db.socialDrafts.get(existingId);
                if (existing) {
                    assertDraftProvenance(existing, input);
                    return { draft: existing, created: false };
                }

                const [message, session] = await Promise.all([
                    db.socialMessages.get(inboundMessageId),
                    db.directorSessions.get(sessionId),
                ]);
                if (!message || message.direction !== 'inbound' || message.conversationId !== conversationId) {
                    throw new Error('Draft source must be an inbound message in the requested conversation');
                }
                if (!session || session.status !== 'completed') {
                    throw new Error('A completed persisted Conversation Director session is required');
                }

                const content = [...session.results]
                    .reverse()
                    .find((result) => result.success && typeof result.content === 'string' && result.content.trim())
                    ?.content?.trim()
                    .slice(0, MAX_DRAFT_LENGTH);
                if (!content) throw new Error('Completed session contains no successful text response');

                const now = Date.now();
                const draft: SocialDraftRecord = {
                    id: existingId,
                    conversationId,
                    inboundMessageId,
                    invocationId,
                    sessionId,
                    agentId,
                    content,
                    status: 'draft',
                    createdAt: now,
                    updatedAt: now,
                };
                await db.socialDrafts.add(draft);
                return { draft, created: true };
            },
        );
        if (outcome.created) {
            this.eventBus.emit(EVENTS.SOCIAL_DRAFT_CREATED, {
                draftId: outcome.draft.id,
                conversationId,
                inboundMessageId,
                status: outcome.draft.status,
            });
        }
        return outcome.draft;
    }

    /** Recover the full assistant answer from the completed invocation record. */
    async createFromAssistantInvocation(input: CreateSocialDraftInput): Promise<SocialDraftRecord> {
        const db = getDexieDb();
        const id = `social-draft:${input.inboundMessageId}`;
        const outcome = await db.transaction('rw', db.socialDrafts, db.socialMessages, db.invocations, async () => {
            const existing = await db.socialDrafts.get(id);
            if (existing) {
                    assertDraftProvenance(existing, input);
                    return { draft: existing, created: false };
                }
            const [message, invocation] = await Promise.all([
                db.socialMessages.get(input.inboundMessageId),
                db.invocations.get(input.invocationId),
            ]);
            if (!message || message.direction !== 'inbound' || message.conversationId !== input.conversationId) {
                throw new Error('Draft source must be an inbound message in the requested conversation');
            }
            if (!invocation || invocation.status !== 'done' || invocation.source !== 'social-inbox'
                || invocation.contextType !== 'social-message' || invocation.contextRef !== input.conversationId
                || invocation.callerId !== `social:${input.conversationId}:${message.platformMessageId}`
                || invocation.sessionRef?.ref !== input.sessionId
                || !invocation.resolvedAgents.some((agent) => agent.id === input.agentId)
                || !input.sessionId.startsWith('assistant:')) {
                throw new Error('A matching completed assistant invocation is required');
            }
            const content = invocation.assistantResponse?.trim().slice(0, MAX_DRAFT_LENGTH);
            if (!content) throw new Error('Completed assistant invocation contains no text response');
            const now = Date.now();
            const draft: SocialDraftRecord = {
                id, conversationId: input.conversationId, inboundMessageId: input.inboundMessageId,
                invocationId: input.invocationId, sessionId: input.sessionId, agentId: input.agentId,
                content, status: 'draft', createdAt: now, updatedAt: now,
            };
            await db.socialDrafts.add(draft);
            return { draft, created: true };
        });
        if (outcome.created) this.eventBus.emit(EVENTS.SOCIAL_DRAFT_CREATED, {
            draftId: outcome.draft.id, conversationId: input.conversationId,
            inboundMessageId: input.inboundMessageId, status: outcome.draft.status,
        });
        return outcome.draft;
    }

    async get(draftId: string): Promise<SocialDraftRecord | undefined> {
        return getDexieDb().socialDrafts.get(draftId);
    }

    async list(conversationId: string, limit = 20): Promise<SocialDraftRecord[]> {
        if (!conversationId.trim()) throw new Error('conversationId is required');
        if (!Number.isSafeInteger(limit) || limit < 1) throw new Error('limit must be a positive safe integer');
        const rows = await getDexieDb().socialDrafts
            .where('conversationId')
            .equals(conversationId)
            .toArray();
        return rows.sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id)).slice(0, Math.min(limit, 100));
    }

    /**
     * Explicit send only. Claim before network I/O, across tabs, so a crash or
     * ambiguous transport error cannot silently cause a duplicate send.
     * A stuck 'sending' record requires manual reconciliation.
     */
    async sendApproved(
        draftId: string,
        gateway: SocialGatewayService,
        ensureTelegramAdapter?: (accountId: string) => unknown,
    ): Promise<SocialDraftRecord> {
        const db = getDexieDb();
        const claimed = await db.transaction('rw', db.socialDrafts, db.socialConversations, async () => {
            const draft = await db.socialDrafts.get(draftId);
            if (!draft) throw new Error('Social draft was not found');
            if (draft.status !== 'approved') throw new Error('Only approved drafts can be sent');
            const conversation = await db.socialConversations.get(draft.conversationId);
            if (!conversation || conversation.platform !== 'telegram') {
                throw new Error('An existing Telegram conversation is required');
            }
            if (!/^-?\d+$/.test(conversation.recipientId) || draft.content.length > 4096) {
                throw new Error('Invalid Telegram recipient or message length');
            }
            const now = Date.now();
            const next: SocialDraftRecord = { ...draft, status: 'sending', sendAttemptAt: now, updatedAt: now };
            await db.socialDrafts.put(next);
            return { draft: next, conversation };
        });
        this.eventBus.emit(EVENTS.SOCIAL_DRAFT_UPDATED, {
            draftId, conversationId: claimed.draft.conversationId, status: 'sending',
        });
        try {
            ensureTelegramAdapter?.(claimed.conversation.accountId);
            const result = await gateway.sendText('telegram', {
                accountId: claimed.conversation.accountId,
                recipientId: claimed.conversation.recipientId,
                text: claimed.draft.content,
                idempotencyKey: draftId,
            });
            const sent: SocialDraftRecord = {
                ...claimed.draft, status: 'sent', sentAt: result.acceptedAt,
                sentPlatformMessageId: result.platformMessageId, updatedAt: Date.now(),
            };
            await db.socialDrafts.put(sent);
            this.eventBus.emit(EVENTS.SOCIAL_DRAFT_UPDATED, {
                draftId, conversationId: sent.conversationId, status: 'sent',
            });
            return sent;
        } catch (error) {
            // Even a local write failure after API acceptance is ambiguous.
            // Never automatically retry this draft.
            const uncertain: SocialDraftRecord = {
                ...claimed.draft, status: 'send_uncertain', updatedAt: Date.now(),
                sendError: error instanceof Error ? error.message : String(error),
            };
            await db.socialDrafts.put(uncertain);
            this.eventBus.emit(EVENTS.SOCIAL_DRAFT_UPDATED, {
                draftId, conversationId: uncertain.conversationId, status: 'send_uncertain',
            });
            throw new Error('Send outcome requires reconciliation; do not retry automatically');
        }
    }

    async review(draftId: string, status: Extract<SocialDraftStatus, 'approved' | 'rejected'>): Promise<SocialDraftRecord> {
        const db = getDexieDb();
        const updated = await db.transaction('rw', db.socialDrafts, async () => {
            const draft = await db.socialDrafts.get(draftId);
            if (!draft) throw new Error('Social draft was not found');
            if (draft.status !== 'draft') throw new Error(`Only draft items can be reviewed (current status: ${draft.status})`);
            const now = Date.now();
            const next: SocialDraftRecord = {
                ...draft,
                status,
                reviewedAt: now,
                updatedAt: now,
            };
            await db.socialDrafts.put(next);
            return next;
        });
        this.eventBus.emit(EVENTS.SOCIAL_DRAFT_UPDATED, {
            draftId,
            conversationId: updated.conversationId,
            status,
        });
        return updated;
    }
}
