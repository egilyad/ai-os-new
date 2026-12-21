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
} as const;
