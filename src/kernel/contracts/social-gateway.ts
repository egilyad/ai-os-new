/**
 * Platform-neutral contracts for external social and messaging channels.
 * Secrets and persisted account records deliberately do not belong here.
 */
export type SocialPlatform = 'telegram' | 'facebook' | 'instagram' | 'whatsapp';

export interface SocialCapabilities {
    sendText: boolean;
    receiveMessages: boolean;
    sendMedia: boolean;
    editMessages: boolean;
    deleteMessages: boolean;
    readConversationHistory: boolean;
}

export interface SocialSendMessageInput {
    /** Stable local account identifier selecting the configured platform identity. */
    accountId: string;
    /** Platform-native recipient identifier; never infer it from display names. */
    recipientId: string;
    text: string;
    /** Optional caller-provided key for adapter-level duplicate protection. */
    idempotencyKey?: string;
}

export interface SocialSendMessageResult {
    /** accepted means the platform API accepted the request, not that a user read it. */
    status: 'accepted';
    platformMessageId: string;
    acceptedAt: number;
}

export interface SocialHealthResult {
    healthy: boolean;
    checkedAt: number;
    reason?: string;
}

export interface ISocialAdapter {
    readonly platform: SocialPlatform;
    readonly accountId: string;
    getCapabilities(): Readonly<SocialCapabilities>;
    sendText(input: SocialSendMessageInput): Promise<SocialSendMessageResult>;
    checkHealth(): Promise<SocialHealthResult>;
}

export interface ISocialChannelRegistry {
    register(adapter: ISocialAdapter): void;
    unregister(platform: SocialPlatform, accountId: string): boolean;
    get(platform: SocialPlatform, accountId: string): ISocialAdapter | undefined;
    has(platform: SocialPlatform, accountId: string): boolean;
    listPlatforms(): SocialPlatform[];
}
