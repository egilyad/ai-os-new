import type { IEventBus } from '../../types/interfaces';
import type {
    ISocialAdapter,
    ISocialChannelRegistry,
    SocialPlatform,
    SocialSendMessageInput,
    SocialSendMessageResult,
} from '../../contracts/social-gateway';
import { rootLogger } from '../logger-service';
import { EVENTS } from '../../events/event-registry';
import { getDexieDb } from '../database-service';
import type { SocialConversationRecord, SocialMessageRecord } from './social-storage';

const LOGGER = rootLogger.child('SocialGateway');

export class SocialGatewayService {
    constructor(
        private readonly registry: ISocialChannelRegistry,
        private readonly eventBus: IEventBus,
    ) {}

    getAdapter(platform: SocialPlatform, accountId: string): ISocialAdapter | undefined {
        return this.registry.get(platform, accountId);
    }

    listPlatforms(): SocialPlatform[] {
        return this.registry.listPlatforms();
    }

    private async persistAcceptedMessage(
        platform: SocialPlatform,
        input: SocialSendMessageInput,
        result: SocialSendMessageResult,
    ): Promise<void> {
        const db = getDexieDb();
        const conversationId = `${platform}:${input.accountId}:${input.recipientId}`;
        const messageId = `${conversationId}:${result.platformMessageId}`;
        const acceptedAt = result.acceptedAt;

        const conversationEvent = await db.transaction(
            'rw',
            db.socialMessages,
            db.socialConversations,
            async () => {
                const existing = await db.socialMessages.get(messageId);
                if (existing) return null;

                const message: SocialMessageRecord = {
                    id: messageId,
                    platform,
                    accountId: input.accountId,
                    conversationId,
                    recipientId: input.recipientId,
                    direction: 'outbound',
                    platformMessageId: result.platformMessageId,
                    senderId: input.accountId,
                    text: input.text,
                    sentAt: acceptedAt,
                    receivedAt: Date.now(),
                };
                await db.socialMessages.put(message);

                const current = await db.socialConversations.get(conversationId);
                const updated: SocialConversationRecord = {
                    ...current,
                    id: conversationId,
                    platform,
                    accountId: input.accountId,
                    recipientId: input.recipientId,
                    ...(current?.title ? { title: current.title } : {}),
                    lastMessageAt: Math.max(current?.lastMessageAt ?? 0, acceptedAt),
                    unreadCount: current?.unreadCount ?? 0,
                    createdAt: current?.createdAt ?? acceptedAt,
                    updatedAt: acceptedAt,
                };
                await db.socialConversations.put(updated);
                return {
                    platform,
                    accountId: input.accountId,
                    conversationId,
                    recipientId: input.recipientId,
                    lastMessageAt: updated.lastMessageAt,
                    unreadCount: updated.unreadCount,
                };
            },
        );

        if (conversationEvent) {
            this.eventBus.emit(EVENTS.SOCIAL_CONVERSATION_UPDATED, conversationEvent);
        }
    }

    async sendText(
        platform: SocialPlatform,
        input: SocialSendMessageInput,
    ): Promise<SocialSendMessageResult> {
        if (!input.accountId?.trim()) throw new Error('accountId is required');
        const adapter = this.registry.get(platform, input.accountId);
        if (!adapter) throw new Error(`No social adapter registered for ${platform}/${input.accountId}`);

        const capabilities = adapter.getCapabilities();
        if (!capabilities.sendText) {
            throw new Error(`Platform ${platform} does not support text sending`);
        }
        if (!input.recipientId.trim()) throw new Error('recipientId is required');
        if (!input.text.trim()) throw new Error('Message text is required');

        let result: SocialSendMessageResult;
        try {
            result = await adapter.sendText(input);
        } catch (error) {
            LOGGER.warn('SocialGateway', 'message send failed', {
                platform,
                accountId: input.accountId,
                error: error instanceof Error ? error.message : String(error),
            });
            this.eventBus.emit(EVENTS.SOCIAL_MESSAGE_SEND_FAILED, {
                platform,
                accountId: input.accountId,
                recipientId: input.recipientId,
                error: error instanceof Error ? error.message : String(error),
            });
            throw error;
        }

        // API acceptance is authoritative. A local persistence error must not
        // turn an accepted platform send into a reported send failure.
        try {
            await this.persistAcceptedMessage(platform, input, result);
        } catch (error) {
            LOGGER.error('SocialGateway', 'accepted outbound message could not be persisted', {
                platform,
                accountId: input.accountId,
                platformMessageId: result.platformMessageId,
                error: error instanceof Error ? error.message : String(error),
            });
        }

        this.eventBus.emit(EVENTS.SOCIAL_MESSAGE_ACCEPTED, {
            platform,
            accountId: input.accountId,
            recipientId: input.recipientId,
            platformMessageId: result.platformMessageId,
            acceptedAt: result.acceptedAt,
        });
        return result;
    }

    destroy(): void {
        // Adapter lifecycle is owned by SocialChannelRegistry.
    }
}
