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

        try {
            const result = await adapter.sendText(input);
            this.eventBus.emit(EVENTS.SOCIAL_MESSAGE_ACCEPTED, {
                platform,
                accountId: input.accountId,
                recipientId: input.recipientId,
                platformMessageId: result.platformMessageId,
                acceptedAt: result.acceptedAt,
            });
            return result;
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
    }

    destroy(): void {
        // Adapter lifecycle is owned by SocialChannelRegistry.
    }
}
