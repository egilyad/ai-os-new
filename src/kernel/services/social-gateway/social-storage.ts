import { z } from 'zod';
import type { SocialPlatform } from '../../contracts/social-gateway';

export interface SocialConversationRecord {
    id: string;
    platform: SocialPlatform;
    accountId: string;
    recipientId: string;
    title?: string;
    lastMessageAt: number;
    unreadCount: number;
    createdAt: number;
    updatedAt: number;
    assignedAgentId?: string;
    assignmentUpdatedAt?: number;
    assignmentUpdatedBy?: string;
}

export interface SocialMessageRecord {
    id: string;
    platform: SocialPlatform;
    accountId: string;
    conversationId: string;
    recipientId: string;
    direction: 'inbound' | 'outbound';
    platformMessageId: string;
    senderId: string;
    senderName?: string;
    text: string;
    sentAt: number;
    receivedAt: number;
}

export interface SocialUpdateCursorRecord {
    id: string;
    platform: SocialPlatform;
    accountId: string;
    nextOffset: number;
    updatedAt: number;
    leaseOwner?: string;
    leaseExpiresAt?: number;
}

export const SocialConversationRecordSchema = z.object({
    id: z.string().min(1),
    platform: z.enum(['telegram', 'facebook', 'instagram', 'whatsapp']),
    accountId: z.string().min(1),
    recipientId: z.string().min(1),
    title: z.string().optional(),
    lastMessageAt: z.number().finite(),
    unreadCount: z.number().int().nonnegative(),
    createdAt: z.number().finite(),
    updatedAt: z.number().finite(),
    assignedAgentId: z.string().min(1).optional(),
    assignmentUpdatedAt: z.number().finite().optional(),
    assignmentUpdatedBy: z.string().min(1).optional(),
});

export const SocialMessageRecordSchema = z.object({
    id: z.string().min(1),
    platform: z.enum(['telegram', 'facebook', 'instagram', 'whatsapp']),
    accountId: z.string().min(1),
    conversationId: z.string().min(1),
    recipientId: z.string().min(1),
    direction: z.enum(['inbound', 'outbound']),
    platformMessageId: z.string().min(1),
    senderId: z.string().min(1),
    senderName: z.string().optional(),
    text: z.string(),
    sentAt: z.number().finite(),
    receivedAt: z.number().finite(),
});

export const SocialUpdateCursorRecordSchema = z.object({
    id: z.string().min(1),
    platform: z.enum(['telegram', 'facebook', 'instagram', 'whatsapp']),
    accountId: z.string().min(1),
    nextOffset: z.number().int().nonnegative(),
    updatedAt: z.number().finite(),
    leaseOwner: z.string().min(1).optional(),
    leaseExpiresAt: z.number().finite().optional(),
});


export interface SocialRoutingQueueRecord {
    id: string;
    platform: SocialPlatform;
    accountId: string;
    conversationId: string;
    platformMessageId: string;
    status: 'queued' | 'routed' | 'failed';
    attempts: number;
    assignedAgentId?: string;
    matchedRuleId?: string;
    decisionSource?: 'manual' | 'rule' | 'fallback';
    availabilityStatus?: 'available' | 'busy' | 'paused' | 'unavailable' | 'unknown';
    availabilityObservedAt?: number;
    availabilitySource?: 'agent-service' | 'invocation-engine' | 'crew-service' | 'council-service' | 'tool-runner-service' | 'chat-executor' | 'assistant-service' | 'conversation-director' | 'debate-sync-manager' | 'unavailable';
    createdAt: number;
    updatedAt: number;
    routedAt?: number;
    assignmentSnapshot?: { agentId: string | null; updatedAt: number | null };
    processing?: {
        state: 'running' | 'completed' | 'uncertain';
        agentId: string;
        startedAt: number;
        finishedAt?: number;
        detail?: string;
    };
    lastError?: string;
}

export const SocialRoutingQueueRecordSchema = z.object({
    id: z.string().min(1),
    platform: z.enum(['telegram', 'facebook', 'instagram', 'whatsapp']),
    accountId: z.string().min(1),
    conversationId: z.string().min(1),
    platformMessageId: z.string().min(1),
    status: z.enum(['queued', 'routed', 'failed']),
    attempts: z.number().int().nonnegative(),
    assignedAgentId: z.string().min(1).optional(),
    matchedRuleId: z.string().min(1).optional(),
    decisionSource: z.enum(['manual', 'rule', 'fallback']).optional(),
    availabilityStatus: z.enum(['available', 'busy', 'paused', 'unavailable', 'unknown']).optional(),
    availabilityObservedAt: z.number().finite().optional(),
    availabilitySource: z.enum(['agent-service', 'invocation-engine', 'crew-service', 'council-service', 'tool-runner-service', 'chat-executor', 'assistant-service', 'conversation-director', 'debate-sync-manager', 'unavailable']).optional(),
    createdAt: z.number().finite(),
    updatedAt: z.number().finite(),
    routedAt: z.number().finite().optional(),
    assignmentSnapshot: z.object({
        agentId: z.string().min(1).nullable(),
        updatedAt: z.number().finite().nullable(),
    }).optional(),
    processing: z.object({
        state: z.enum(['running', 'completed', 'uncertain']),
        agentId: z.string().min(1),
        startedAt: z.number().finite(),
        finishedAt: z.number().finite().optional(),
        detail: z.string().optional(),
    }).optional(),
    lastError: z.string().optional(),
});


export interface SocialRoutingRuleRecord {
    id: string;
    name: string;
    platform?: SocialPlatform;
    accountId?: string;
    eventType: 'message_received';
    targetAgentId: string;
    priority: number;
    enabled: boolean;
    overrideManualAssignment: boolean;
    availabilityPolicy: 'any' | 'available_only';
    createdAt: number;
    updatedAt: number;
    createdBy?: string;
}

export const SocialRoutingRuleRecordSchema = z.object({
    id: z.string().min(1),
    name: z.string().trim().min(1).max(120),
    platform: z.enum(['telegram', 'facebook', 'instagram', 'whatsapp']).optional(),
    accountId: z.string().min(1).optional(),
    eventType: z.literal('message_received'),
    targetAgentId: z.string().min(1),
    priority: z.number().int().min(-10000).max(10000),
    enabled: z.boolean(),
    overrideManualAssignment: z.boolean(),
    availabilityPolicy: z.enum(['any', 'available_only']).default('any'),
    createdAt: z.number().finite(),
    updatedAt: z.number().finite(),
    createdBy: z.string().min(1).optional(),
});


export type SocialDraftStatus = 'draft' | 'approved' | 'rejected' | 'sending' | 'send_uncertain' | 'sent';

export interface SocialDraftRecord {
    id: string;
    conversationId: string;
    inboundMessageId: string;
    invocationId: string;
    sessionId: string;
    agentId: string;
    content: string;
    status: SocialDraftStatus;
    createdAt: number;
    updatedAt: number;
    reviewedAt?: number;
    sentAt?: number;
    sentPlatformMessageId?: string;
    sendAttemptAt?: number;
    sendError?: string;
}

export const SocialDraftRecordSchema = z.object({
    id: z.string().min(1),
    conversationId: z.string().min(1),
    inboundMessageId: z.string().min(1),
    invocationId: z.string().min(1),
    sessionId: z.string().min(1),
    agentId: z.string().min(1),
    content: z.string().trim().min(1).max(20000),
    status: z.enum(['draft', 'approved', 'rejected', 'sending', 'send_uncertain', 'sent']),
    createdAt: z.number().finite(),
    updatedAt: z.number().finite(),
    reviewedAt: z.number().finite().optional(),
    sentAt: z.number().finite().optional(),
    sentPlatformMessageId: z.string().min(1).optional(),
    sendAttemptAt: z.number().finite().optional(),
    sendError: z.string().optional(),
});
