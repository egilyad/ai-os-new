import type { IEventBus } from '../../types/interfaces';
import { EVENTS } from '../../events/event-registry';
import { getDexieDb } from '../database-service';
import type { SocialDraftRecord, SocialDraftStatus } from './social-storage';

export interface CreateSocialDraftInput {
    conversationId: string;
    inboundMessageId: string;
    invocationId: string;
    sessionId: string;
    agentId: string;
}

const MAX_DRAFT_LENGTH = 20000;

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
                if (existing) return { draft: existing, created: false };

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
