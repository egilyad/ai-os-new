import type {
    ISocialAdapter,
    SocialCapabilities,
    SocialHealthResult,
    SocialSendMessageInput,
    SocialSendMessageResult,
} from '../../contracts/social-gateway';
import type { TelegramService } from '../telegram-service';

/**
 * One adapter instance represents one configured bot identity (agentId).
 * Recipient IDs are Telegram chat IDs and are always passed explicitly.
 */
export class TelegramSocialAdapter implements ISocialAdapter {
    readonly platform = 'telegram' as const;
    readonly accountId: string;

    private readonly capabilities: Readonly<SocialCapabilities> = Object.freeze({
        sendText: true,
        receiveMessages: false,
        sendMedia: false,
        editMessages: false,
        deleteMessages: false,
        readConversationHistory: false,
    });

    constructor(
        private readonly telegram: Pick<TelegramService, 'sendTextToChat' | 'checkBotHealth'>,
        private readonly agentId: string,
    ) {
        this.accountId = agentId;
        if (!agentId.trim()) throw new Error('Telegram adapter requires an agentId');
    }

    getCapabilities(): Readonly<SocialCapabilities> {
        return this.capabilities;
    }

    async sendText(input: SocialSendMessageInput): Promise<SocialSendMessageResult> {
        if (input.accountId !== this.accountId) {
            throw new Error('Telegram adapter accountId mismatch');
        }
        const result = await this.telegram.sendTextToChat(
            this.agentId,
            input.text,
            input.recipientId,
        );
        return {
            status: 'accepted',
            platformMessageId: result.platformMessageId,
            acceptedAt: result.acceptedAt,
        };
    }

    async checkHealth(): Promise<SocialHealthResult> {
        const result = await this.telegram.checkBotHealth(this.agentId);
        return {
            healthy: result.healthy,
            checkedAt: Date.now(),
            ...(result.reason ? { reason: result.reason } : {}),
        };
    }
}
