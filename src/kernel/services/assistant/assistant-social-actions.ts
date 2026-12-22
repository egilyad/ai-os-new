import type { AssistantAction, AssistantActionResult } from '../../contracts/assistant';
import type { SocialPlatform } from '../../contracts/social-gateway';
import type { SocialGatewayService } from '../social-gateway/social-gateway-service';
import type { SocialInboxService } from '../social-gateway/social-inbox-service';
import type { TelegramUpdateService } from '../social-gateway/telegram-update-service';
import type { SocialRoutingService } from '../social-gateway/social-routing-service';

export interface AssistantSocialActionDeps {
    gateway?: SocialGatewayService;
    inbox?: SocialInboxService;
    telegramUpdates?: TelegramUpdateService;
    routing?: SocialRoutingService;
    actorId?: string;
    ensureTelegramAdapter?: (accountId: string) => unknown;
}

function str(value: unknown): string {
    return typeof value === 'string' ? value.trim() : '';
}

function ok(detail: string, evidence?: string): AssistantActionResult {
    return { ok: true, detail, evidence, verification: 'verified' };
}

function fail(detail: string): AssistantActionResult {
    return { ok: false, detail, verification: 'discovered' };
}

function platform(value: unknown): SocialPlatform | undefined {
    return value === 'telegram' || value === 'facebook' || value === 'instagram' || value === 'whatsapp'
        ? value
        : undefined;
}

/** Assistant-facing social operations. Mutations declare tool:write/tool:net so
 * AssistantService's normal permission waterfall requests human approval. */
export function createAssistantSocialActions(deps: AssistantSocialActionDeps): AssistantAction[] {
    return [
        {
            id: 'social.conversations.list',
            group: 'work',
            description: 'Read recent conversations in the unified social inbox. Optional filters: platform and accountId.',
            parameters: {
                type: 'object',
                properties: {
                    platform: { type: 'string', enum: ['telegram', 'facebook', 'instagram', 'whatsapp'] },
                    accountId: { type: 'string' },
                    limit: { type: 'integer', minimum: 1, maximum: 100 },
                },
            },
            action: 'tool:read',
            run: async (args) => {
                if (!deps.inbox) return fail('Unified social inbox is not available');
                const selectedPlatform = args['platform'] === undefined ? undefined : platform(args['platform']);
                if (args['platform'] !== undefined && !selectedPlatform) return fail('Unsupported social platform');
                const page = await deps.inbox.listConversations({
                    platform: selectedPlatform,
                    accountId: str(args['accountId']) || undefined,
                    limit: typeof args['limit'] === 'number' ? args['limit'] : undefined,
                });
                return ok(
                    `${page.items.length} conversation(s)${page.hasMore ? ' (more available)' : ''}`,
                    page.items.map((item) =>
                        `${item.platform}/${item.accountId}/${item.recipientId}: ${item.title ?? 'Conversation'}, unread ${item.unreadCount}, last activity ${new Date(item.lastMessageAt).toISOString()}`,
                    ).join(' | ') || 'No conversations',
                );
            },
        },
        {
            id: 'social.messages.list',
            group: 'work',
            description: 'Read messages from one conversation in chronological order. Requires its conversationId.',
            parameters: {
                type: 'object',
                properties: {
                    conversationId: { type: 'string' },
                    limit: { type: 'integer', minimum: 1, maximum: 100 },
                },
                required: ['conversationId'],
            },
            action: 'tool:read',
            run: async (args) => {
                if (!deps.inbox) return fail('Unified social inbox is not available');
                const conversationId = str(args['conversationId']);
                if (!conversationId) return fail('conversationId is required');
                const page = await deps.inbox.listMessages(conversationId, {
                    limit: typeof args['limit'] === 'number' ? args['limit'] : undefined,
                });
                return ok(
                    `${page.items.length} message(s)${page.hasMore ? ' (older messages available)' : ''}`,
                    page.items.map((item) =>
                        `[${item.direction}] ${new Date(item.sentAt).toISOString()} ${item.senderName ?? item.senderId}: ${item.text}`,
                    ).join('\n') || 'No messages',
                );
            },
        },

        {
            id: 'social.conversation.graph',
            group: 'work',
            description: 'Read a graph projection of one social conversation: conversation node, message nodes, containment and chronological edges.',
            parameters: {
                type: 'object',
                properties: {
                    conversationId: { type: 'string' },
                    limit: { type: 'integer', minimum: 1, maximum: 100 },
                },
                required: ['conversationId'],
            },
            action: 'tool:read',
            run: async (args) => {
                if (!deps.inbox) return fail('Unified social inbox is not available');
                const conversationId = str(args['conversationId']);
                if (!conversationId) return fail('conversationId is required');
                const graph = await deps.inbox.getConversationGraph(conversationId, {
                    limit: typeof args['limit'] === 'number' ? args['limit'] : undefined,
                });
                if (!graph) return fail('Conversation was not found');
                return ok(
                    `Conversation graph: ${graph.nodes.length} node(s), ${graph.edges.length} edge(s)${graph.hasMoreMessages ? '; older messages available' : ''}`,
                    graph.nodes.map((node) =>
                        `${node.kind} ${node.id}: ${node.label}`,
                    ).join(' | ') + ' || ' + graph.edges.map((edge) =>
                        `${edge.from} -[${edge.kind}]-> ${edge.to}`,
                    ).join(' | '),
                );
            },
        },
        {
            id: 'social.conversation.mark_read',
            group: 'work',
            description: 'Mark a social conversation as read. This changes local inbox state and requires approval.',
            parameters: {
                type: 'object',
                properties: { conversationId: { type: 'string' } },
                required: ['conversationId'],
            },
            action: 'tool:write',
            run: async (args) => {
                if (!deps.inbox) return fail('Unified social inbox is not available');
                const conversationId = str(args['conversationId']);
                if (!conversationId) return fail('conversationId is required');
                const changed = await deps.inbox.markRead(conversationId);
                return ok(changed ? 'Conversation marked as read' : 'Conversation was already read or does not exist', conversationId);
            },
        },
        {
            id: 'social.conversation.assignment.get',
            group: 'work',
            description: 'Read the assigned agent for a social conversation; null means unassigned.',
            parameters: {
                type: 'object',
                properties: { conversationId: { type: 'string' } },
                required: ['conversationId'],
            },
            action: 'tool:read',
            run: async (args) => {
                if (!deps.routing) return fail('Social routing service is not available');
                const conversationId = str(args['conversationId']);
                if (!conversationId) return fail('conversationId is required');
                const assignment = await deps.routing.getAssignment(conversationId);
                if (!assignment) return fail('Conversation was not found');
                return ok(
                    assignment.assignedAgentId ? `Assigned to ${assignment.assignedAgentId}` : 'Conversation is unassigned',
                    JSON.stringify(assignment),
                );
            },
        },
        {
            id: 'social.conversation.assignment.set',
            group: 'work',
            description: 'Assign or reassign a social conversation to an agent. This changes local routing state and requires approval.',
            parameters: {
                type: 'object',
                properties: {
                    conversationId: { type: 'string' },
                    agentId: { type: 'string' },
                },
                required: ['conversationId', 'agentId'],
            },
            action: 'tool:write',
            run: async (args) => {
                if (!deps.routing) return fail('Social routing service is not available');
                const conversationId = str(args['conversationId']);
                const agentId = str(args['agentId']);
                if (!conversationId || !agentId) return fail('conversationId and agentId are required');
                const assignment = await deps.routing.assignConversation(conversationId, agentId, deps.actorId ?? 'assistant');
                return ok(`Conversation assigned to ${agentId}`, JSON.stringify(assignment));
            },
        },
        {
            id: 'social.conversation.assignment.clear',
            group: 'work',
            description: 'Remove the assigned agent from a social conversation. This changes local routing state and requires approval.',
            parameters: {
                type: 'object',
                properties: {
                    conversationId: { type: 'string' },
                },
                required: ['conversationId'],
            },
            action: 'tool:write',
            run: async (args) => {
                if (!deps.routing) return fail('Social routing service is not available');
                const conversationId = str(args['conversationId']);
                if (!conversationId) return fail('conversationId is required');
                const assignment = await deps.routing.unassignConversation(conversationId, deps.actorId ?? 'assistant');
                return ok('Conversation is now unassigned', JSON.stringify(assignment));
            },
        },
        {
            id: 'social.routing.queue.list',
            group: 'work',
            description: 'Read durable social routing queue records without dispatching agent work.',
            parameters: {
                type: 'object',
                properties: {
                    status: { type: 'string', enum: ['queued', 'routed', 'failed'] },
                    limit: { type: 'integer', minimum: 1, maximum: 100 },
                },
            },
            action: 'tool:read',
            run: async (args) => {
                if (!deps.routing) return fail('Social routing service is not available');
                const status = args['status'];
                if (status !== undefined && status !== 'queued' && status !== 'routed' && status !== 'failed') {
                    return fail('Unsupported routing queue status');
                }
                const page = await deps.routing.listQueue({
                    status: status as 'queued' | 'routed' | 'failed' | undefined,
                    limit: typeof args['limit'] === 'number' ? args['limit'] : undefined,
                });
                return ok(
                    `${page.items.length} routing record(s)${page.hasMore ? ' (more available)' : ''}`,
                    page.items.map((item) => `${item.status}: ${item.platform}/${item.accountId}/${item.conversationId}/${item.platformMessageId} attempts=${item.attempts}`).join(' | ') || 'Routing queue is empty',
                );
            },
        },
        {
            id: 'social.routing.queue.recover',
            group: 'work',
            description: 'Retry queued or failed routing records. This only resolves assignments and never starts agents or sends replies.',
            parameters: {
                type: 'object',
                properties: { limit: { type: 'integer', minimum: 1, maximum: 100 } },
            },
            action: 'tool:write',
            run: async (args) => {
                if (!deps.routing) return fail('Social routing service is not available');
                const result = await deps.routing.processPending(
                    typeof args['limit'] === 'number' ? args['limit'] : undefined,
                );
                return ok(`Routing recovery processed ${result.processed}; failed ${result.failed}`, JSON.stringify(result));
            },
        },
        {
            id: 'social.telegram.send_text',
            group: 'work',
            description: 'Send a Telegram text message to an explicit numeric chat ID. The Assistant permission gate asks for human approval before sending.',
            parameters: {
                type: 'object',
                properties: {
                    accountId: { type: 'string', description: 'Configured Telegram bot owner/agent ID.' },
                    recipientId: { type: 'string', description: 'Explicit numeric Telegram chat ID.' },
                    text: { type: 'string', maxLength: 4096 },
                },
                required: ['accountId', 'recipientId', 'text'],
            },
            action: 'tool:net',
            run: async (args) => {
                if (!deps.gateway) return fail('Social Gateway is not available');
                const accountId = str(args['accountId']);
                const recipientId = str(args['recipientId']);
                const text = typeof args['text'] === 'string' ? args['text'] : '';
                if (!accountId || !recipientId || !text.trim()) return fail('accountId, recipientId and non-empty text are required');
                if (!/^-?\d+$/.test(recipientId)) return fail('Telegram recipientId must be a numeric chat ID');
                deps.ensureTelegramAdapter?.(accountId);
                const result = await deps.gateway.sendText('telegram', { accountId, recipientId, text });
                return ok('Telegram API accepted the message; delivery/read status is not confirmed', `messageId=${result.platformMessageId}; acceptedAt=${new Date(result.acceptedAt).toISOString()}`);
            },
        },
        {
            id: 'social.telegram.polling.start',
            group: 'work',
            description: 'Start Telegram inbound polling for a configured account. Polling is opt-in and this action requires approval.',
            parameters: {
                type: 'object',
                properties: {
                    accountId: { type: 'string', description: 'Configured Telegram bot owner/agent ID.' },
                    timeoutSeconds: { type: 'integer', minimum: 0, maximum: 50 },
                },
                required: ['accountId'],
            },
            action: 'tool:write',
            run: async (args) => {
                if (!deps.telegramUpdates) return fail('Telegram update service is not available');
                const accountId = str(args['accountId']);
                if (!accountId) return fail('accountId is required');
                const started = deps.telegramUpdates.startPolling(
                    accountId,
                    typeof args['timeoutSeconds'] === 'number' ? args['timeoutSeconds'] : 25,
                );
                return ok(started ? 'Telegram polling started' : 'Telegram polling is already active in this window', accountId);
            },
        },
        {
            id: 'social.telegram.polling.stop',
            group: 'work',
            description: 'Stop Telegram inbound polling for a configured account. This action requires approval.',
            parameters: {
                type: 'object',
                properties: { accountId: { type: 'string' } },
                required: ['accountId'],
            },
            action: 'tool:write',
            run: async (args) => {
                if (!deps.telegramUpdates) return fail('Telegram update service is not available');
                const accountId = str(args['accountId']);
                if (!accountId) return fail('accountId is required');
                const stopped = deps.telegramUpdates.stopPolling(accountId);
                return ok(stopped ? 'Telegram polling stop requested' : 'Telegram polling was not active in this window', accountId);
            },
        },
    ];
}
