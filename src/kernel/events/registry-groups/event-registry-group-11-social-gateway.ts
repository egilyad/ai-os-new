import { z } from 'zod';

function event<N extends string, S extends z.ZodType>(name: N, schema: S) {
    return { name, schema } as const;
}

export const EVENT_REGISTRY_GROUP_11 = {
    SOCIAL_MESSAGE_ACCEPTED: event(
        'social:message-accepted',
        z.object({
            platform: z.enum(['telegram', 'facebook', 'instagram', 'whatsapp']),
            accountId: z.string(),
            recipientId: z.string(),
            platformMessageId: z.string(),
            acceptedAt: z.number(),
        }),
    ),
    SOCIAL_MESSAGE_SEND_FAILED: event(
        'social:message-send-failed',
        z.object({
            platform: z.enum(['telegram', 'facebook', 'instagram', 'whatsapp']),
            accountId: z.string(),
            recipientId: z.string(),
            error: z.string(),
        }),
    ),
    SOCIAL_MESSAGE_RECEIVED: event(
        'social:message-received',
        z.object({
            platform: z.enum(['telegram', 'facebook', 'instagram', 'whatsapp']),
            accountId: z.string(),
            conversationId: z.string(),
            recipientId: z.string(),
            platformMessageId: z.string(),
            senderId: z.string(),
            text: z.string(),
            sentAt: z.number(),
            receivedAt: z.number(),
        }),
    ),
    SOCIAL_MESSAGE_ROUTED: event(
        'social:message-routed',
        z.object({
            platform: z.enum(['telegram', 'facebook', 'instagram', 'whatsapp']),
            accountId: z.string(),
            conversationId: z.string(),
            platformMessageId: z.string(),
            assignedAgentId: z.string().nullable(),
            routingStatus: z.enum(['assigned', 'unassigned']),
            routedAt: z.number(),
        }),
    ),
    SOCIAL_ROUTING_FAILED: event(
        'social:routing-failed',
        z.object({
            conversationId: z.string(),
            platformMessageId: z.string(),
            error: z.string(),
        }),
    ),
    SOCIAL_DRAFT_CREATED: event(
        'social:draft-created',
        z.object({
            draftId: z.string(),
            conversationId: z.string(),
            inboundMessageId: z.string(),
            status: z.enum(['draft', 'approved', 'rejected', 'sent']),
        }),
    ),
    SOCIAL_DRAFT_UPDATED: event(
        'social:draft-updated',
        z.object({
            draftId: z.string(),
            conversationId: z.string(),
            status: z.enum(['draft', 'approved', 'rejected', 'sent']),
        }),
    ),
    SOCIAL_CONVERSATION_UPDATED: event(
        'social:conversation-updated',
        z.object({
            platform: z.enum(['telegram', 'facebook', 'instagram', 'whatsapp']),
            accountId: z.string(),
            conversationId: z.string(),
            recipientId: z.string(),
            lastMessageAt: z.number(),
            unreadCount: z.number().int().nonnegative(),
        }),
    ),
} as const;
