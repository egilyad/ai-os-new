import { describe, expect, it, vi } from 'vitest';
import { createAssistantSocialActions } from './assistant-social-actions';

describe('createAssistantSocialActions', () => {
    it('declares read and mutation permissions separately', () => {
        const actions = createAssistantSocialActions({});
        expect(actions.find((a) => a.id === 'social.conversations.list')?.action).toBe('tool:read');
        expect(actions.find((a) => a.id === 'social.telegram.send_text')?.action).toBe('tool:net');
        expect(actions.find((a) => a.id === 'social.telegram.polling.start')?.action).toBe('tool:write');
        expect(actions.find((a) => a.id === 'social.conversation.assignment.get')?.action).toBe('tool:read');
        expect(actions.find((a) => a.id === 'social.conversation.handoff')?.action).toBe('tool:write');
        expect(actions.find((a) => a.id === 'social.drafts.list')?.action).toBe('tool:read');
        expect(actions.find((a) => a.id === 'social.draft.review')?.action).toBe('tool:write');
        expect(actions.find((a) => a.id === 'social.conversation.assignment.set')?.action).toBe('tool:write');
        expect(actions.find((a) => a.id === 'social.conversation.assignment.clear')?.action).toBe('tool:write');
        expect(actions.find((a) => a.id === 'social.routing.agent_availability.get')?.action).toBe('tool:read');
        expect(actions.find((a) => a.id === 'social.routing.history.list')?.action).toBe('tool:read');
        expect(actions.find((a) => a.id === 'social.routing.rules.list')?.action).toBe('tool:read');
        expect(actions.find((a) => a.id === 'social.routing.rules.create')?.action).toBe('tool:write');
        expect(actions.find((a) => a.id === 'social.routing.rules.update')?.action).toBe('tool:write');
        expect(actions.find((a) => a.id === 'social.routing.rules.delete')?.action).toBe('tool:write');
        expect(actions.find((a) => a.id === 'social.routing.queue.list')?.action).toBe('tool:read');
        expect(actions.find((a) => a.id === 'social.routing.queue.recover')?.action).toBe('tool:write');
    });

    it('reads inbox conversations through the inbox service', async () => {
        const inbox = { listConversations: vi.fn(async () => ({
            items: [{
                platform: 'telegram', accountId: 'agent-1', recipientId: '123',
                title: 'Test chat', unreadCount: 2, lastMessageAt: 1000,
            }],
            hasMore: false,
        })) };
        const action = createAssistantSocialActions({ inbox: inbox as never })
            .find((item) => item.id === 'social.conversations.list')!;
        const result = await action.run({});
        expect(inbox.listConversations).toHaveBeenCalled();
        expect(result.ok).toBe(true);
        expect(result.evidence).toContain('telegram/agent-1/123');
    });


    it('exposes the conversation graph as a read-only Assistant action', async () => {
        const graph = {
            conversationId: 'c1',
            nodes: [
                { id: 'c1', kind: 'conversation', label: 'Support chat', timestamp: 1, data: {} },
                { id: 'm1', kind: 'message', label: 'hello', timestamp: 2, data: {} },
            ],
            edges: [{ id: 'contains:c1:m1', from: 'c1', to: 'm1', kind: 'contains' }],
            hasMoreMessages: false,
        };
        const getConversationGraph = vi.fn(async () => graph);
        const action = createAssistantSocialActions({
            inbox: { getConversationGraph } as never,
        }).find((item) => item.id === 'social.conversation.graph')!;
        expect(action.action).toBe('tool:read');
        const result = await action.run({ conversationId: 'c1', limit: 25 });
        expect(getConversationGraph).toHaveBeenCalledWith('c1', { limit: 25 });
        expect(result.ok).toBe(true);
        expect(result.evidence).toContain('c1 -[contains]-> m1');
    });

    it('hands the latest inbound message to the assigned agent through Invocation without sending a reply', async () => {
        const previousOutbound = {
            id: 'message-0', platform: 'telegram', accountId: 'bot-1', conversationId: 'conversation-1',
            recipientId: '123', direction: 'outbound', platformMessageId: 'tg-54', senderId: 'agent-support',
            senderName: 'Support', text: 'Which plan are you interested in?', sentAt: 900, receivedAt: 900,
        };
        const inbound = {
            id: 'message-1', platform: 'telegram', accountId: 'bot-1', conversationId: 'conversation-1',
            recipientId: '123', direction: 'inbound', platformMessageId: 'tg-55', senderId: 'user-9',
            senderName: 'Visitor', text: 'Can you explain the pricing?', sentAt: 1000, receivedAt: 1100,
        };
        const listMessages = vi.fn(async () => ({ items: [previousOutbound, inbound], hasMore: false }));
        const getLatestInboundMessage = vi.fn(async () => inbound);
        const getAssignment = vi.fn(async () => ({
            conversationId: 'conversation-1', assignedAgentId: 'agent-support', updatedAt: 900, updatedBy: 'user',
        }));
        const findByCaller = vi.fn(async () => undefined);
        const invoke = vi.fn(async (request: Record<string, unknown>) => ({
            id: 'inv-social-1', status: 'done' as const, sessionRef: { kind: 'conversation' as const, ref: 'scenario-1' },
            request,
        }));
        const actions = createAssistantSocialActions({
            inbox: { listMessages, getLatestInboundMessage } as never,
            routing: { getAssignment } as never,
            invocation: { invoke, findByCaller } as never,
        });
        const action = actions.find((item) => item.id === 'social.conversation.handoff')!;
        const result = await action.run({ conversationId: 'conversation-1' });
        expect(action.action).toBe('tool:write');
        expect(getAssignment).toHaveBeenCalledWith('conversation-1');
        expect(listMessages).toHaveBeenCalledWith('conversation-1', { limit: 100 });
        expect(invoke).toHaveBeenCalledWith(expect.objectContaining({
            source: 'social-inbox',
            target: { agentId: 'agent-support' },
            context: { type: 'social-message', ref: 'conversation-1' },
            reason: expect.stringContaining('Can you explain the pricing?'),
        }));
        expect((invoke.mock.calls[0]?.[0] as { reason: string }).reason).toContain('Which plan are you interested in?');
        expect(result).toMatchObject({ ok: true, detail: expect.stringContaining('no outbound message was sent') });
    });

    it('does not create a second invocation for an inbound message already handed off', async () => {
        const invoke = vi.fn();
        const findByCaller = vi.fn(async () => ({
            id: 'inv-existing', status: 'done' as const, resolvedAgents: [{ id: 'agent-1' }], sessionRef: { kind: 'conversation' as const, ref: 'scenario-existing' },
        }));
        const action = createAssistantSocialActions({
            inbox: { getLatestInboundMessage: vi.fn(async () => ({ id: 'm1', platform: 'telegram', accountId: 'bot', conversationId: 'c1', recipientId: '1', direction: 'inbound', platformMessageId: 'tg-1', senderId: 'u1', text: 'hello', sentAt: 1, receivedAt: 2 })), listMessages: vi.fn(async () => ({ items: [{
                id: 'm1', platform: 'telegram', accountId: 'bot', conversationId: 'c1', recipientId: '1',
                direction: 'inbound', platformMessageId: 'tg-1', senderId: 'u1', text: 'hello', sentAt: 1, receivedAt: 2,
            }], hasMore: false })) } as never,
            routing: { getAssignment: vi.fn(async () => ({ conversationId: 'c1', assignedAgentId: 'agent-1' })) } as never,
            invocation: { findByCaller, invoke } as never,
        }).find((item) => item.id === 'social.conversation.handoff')!;
        const result = await action.run({ conversationId: 'c1' });
        expect(findByCaller).toHaveBeenCalledWith('social-inbox', 'social:c1:tg-1');
        expect(result).toMatchObject({ ok: false, detail: expect.stringContaining('already has a handoff') });
        expect(invoke).not.toHaveBeenCalled();
    });

    it('recovers a missing draft from an already completed invocation without invoking the agent again', async () => {
        const invoke = vi.fn();
        const createFromInvocation = vi.fn(async () => ({
            id: 'social-draft:m1', status: 'draft', sessionId: 'director-session-1',
        }));
        const action = createAssistantSocialActions({
            inbox: { listMessages: vi.fn(async () => ({ items: [{
                id: 'm1', platform: 'telegram', accountId: 'bot', conversationId: 'c1', recipientId: '1',
                direction: 'inbound', platformMessageId: 'tg-1', senderId: 'u1', text: 'hello', sentAt: 1, receivedAt: 2,
            }], hasMore: false })) } as never,
            routing: { getAssignment: vi.fn(async () => ({ conversationId: 'c1', assignedAgentId: 'agent-1' })) } as never,
            invocation: {
                findByCaller: vi.fn(async () => ({
                    id: 'inv-existing', status: 'done' as const, resolvedAgents: [{ id: 'agent-1' }],
                    sessionRef: { kind: 'conversation' as const, ref: 'director-session-1' },
                })),
                invoke,
            } as never,
            drafts: { createFromInvocation } as never,
        }).find((item) => item.id === 'social.conversation.handoff')!;

        const result = await action.run({ conversationId: 'c1' });
        expect(createFromInvocation).toHaveBeenCalledWith({
            conversationId: 'c1', inboundMessageId: 'm1', invocationId: 'inv-existing',
            sessionId: 'director-session-1', agentId: 'agent-1',
        });
        expect(invoke).not.toHaveBeenCalled();
        expect(result).toMatchObject({ ok: true, detail: expect.stringContaining('recovered as draft') });
    });

    it('does not invoke an agent when the conversation is unassigned', async () => {
        const invoke = vi.fn();
        const action = createAssistantSocialActions({
            inbox: { listMessages: vi.fn() } as never,
            routing: { getAssignment: vi.fn(async () => ({ conversationId: 'c1', assignedAgentId: null })) } as never,
            invocation: { invoke } as never,
        }).find((item) => item.id === 'social.conversation.handoff')!;
        await expect(action.run({ conversationId: 'c1' })).resolves.toMatchObject({ ok: false });
        expect(invoke).not.toHaveBeenCalled();
    });

    it('sends only to the explicit Telegram chat and ensures the adapter exists', async () => {
        const sendText = vi.fn(async () => ({ status: 'accepted' as const, platformMessageId: '55', acceptedAt: 1000 }));
        const ensureTelegramAdapter = vi.fn();
        const action = createAssistantSocialActions({
            gateway: { sendText } as never,
            ensureTelegramAdapter,
        }).find((item) => item.id === 'social.telegram.send_text')!;
        const result = await action.run({ accountId: 'agent-1', recipientId: '123', text: 'hello' });
        expect(ensureTelegramAdapter).toHaveBeenCalledWith('agent-1');
        expect(sendText).toHaveBeenCalledWith('telegram', { accountId: 'agent-1', recipientId: '123', text: 'hello' });
        expect(result.ok).toBe(true);
        await expect(action.run({ accountId: 'agent-1', recipientId: 'chat-name', text: 'hello' })).resolves.toMatchObject({ ok: false });
    });

    it('refuses to recover another agent handoff', async () => {
        const invoke = vi.fn();
        const createFromInvocation = vi.fn();
        const action = createAssistantSocialActions({
            inbox: {
                getLatestInboundMessage: vi.fn(async () => ({
                    id: 'm1', platformMessageId: 'tg-1', text: 'hello',
                })),
                listMessages: vi.fn(async () => ({ items: [], hasMore: false })),
            } as never,
            routing: { getAssignment: vi.fn(async () => ({ assignedAgentId: 'new-agent' })) } as never,
            invocation: {
                findByCaller: vi.fn(async () => ({
                    id: 'inv-old', status: 'done', resolvedAgents: [{ id: 'old-agent' }],
                    sessionRef: { kind: 'conversation', ref: 'session-old' },
                })),
                invoke,
            } as never,
            drafts: { createFromInvocation } as never,
        }).find((item) => item.id === 'social.conversation.handoff')!;
        const result = await action.run({ conversationId: 'c1' });
        expect(result).toMatchObject({ ok: false, detail: expect.stringContaining('different agent') });
        expect(invoke).not.toHaveBeenCalled();
        expect(createFromInvocation).not.toHaveBeenCalled();
    });

    describe('processing recovery', () => {
        const queueId = 'telegram:bot:c1:7';
        const item = {
            id: queueId, conversationId: 'c1', platformMessageId: '7', platform: 'telegram',
            accountId: 'bot', assignedAgentId: 'worker', processing: { state: 'uncertain', agentId: 'worker' },
        };
        const inbound = { id: 'c1:7', platform: 'telegram', accountId: 'bot' };
        const invocation = {
            id: 'inv-1', status: 'done', source: 'social-inbox', contextType: 'social-message',
            contextRef: 'c1', resolvedAgents: [{ id: 'worker' }],
            sessionRef: { kind: 'conversation', ref: 'assistant:inv-1' },
        };

        it('recovers a completed assistant invocation without executing or sending', async () => {
            vi.stubGlobal('navigator', { locks: { request: async (_name: string, _options: unknown, cb: (lock: object) => unknown) => cb({}) } });
            try {
                const invoke = vi.fn();
                const findByCaller = vi.fn(async () => invocation);
                const reconcileProcessing = vi.fn(async () => {});
                const createFromAssistantInvocation = vi.fn(async () => ({ id: 'social-draft:c1:7' }));
                const sendApproved = vi.fn();
                const action = createAssistantSocialActions({
                    routing: { getQueueItem: vi.fn(async () => item), reconcileProcessing } as never,
                    inbox: { getInboundMessage: vi.fn(async () => inbound) } as never,
                    invocation: { findByCaller, invoke } as never,
                    drafts: { createFromAssistantInvocation, sendApproved } as never,
                }).find(a => a.id === 'social.routing.processing.reconcile')!;
                expect(action.action).toBe('tool:write');
                expect(await action.run({ queueId })).toMatchObject({ ok: true });
                expect(findByCaller).toHaveBeenCalledWith('social-inbox', 'social:c1:7');
                expect(createFromAssistantInvocation).toHaveBeenCalledWith({
                    conversationId: 'c1', inboundMessageId: 'c1:7', invocationId: 'inv-1',
                    sessionId: 'assistant:inv-1', agentId: 'worker',
                });
                expect(reconcileProcessing).toHaveBeenCalledWith(queueId, 'worker', 'social-draft:c1:7');
                expect(invoke).not.toHaveBeenCalled();
                expect(sendApproved).not.toHaveBeenCalled();
            } finally { vi.unstubAllGlobals(); }
        });

        it('retains the claim when invocation provenance does not match', async () => {
            vi.stubGlobal('navigator', { locks: { request: async (_name: string, _options: unknown, cb: (lock: object) => unknown) => cb({}) } });
            try {
                const createFromAssistantInvocation = vi.fn();
                const reconcileProcessing = vi.fn();
                const action = createAssistantSocialActions({
                    routing: { getQueueItem: vi.fn(async () => item), reconcileProcessing } as never,
                    inbox: { getInboundMessage: vi.fn(async () => inbound) } as never,
                    invocation: { findByCaller: vi.fn(async () => ({ ...invocation, resolvedAgents: [{ id: 'other' }] })), invoke: vi.fn() } as never,
                    drafts: { createFromAssistantInvocation } as never,
                }).find(a => a.id === 'social.routing.processing.reconcile')!;
                expect(await action.run({ queueId })).toMatchObject({ ok: false, detail: expect.stringContaining('claim retained') });
                expect(createFromAssistantInvocation).not.toHaveBeenCalled();
                expect(reconcileProcessing).not.toHaveBeenCalled();
            } finally { vi.unstubAllGlobals(); }
        });

        it('does not recover while another tab holds the processing lock', async () => {
            vi.stubGlobal('navigator', { locks: { request: async (_name: string, _options: unknown, cb: (lock: null) => unknown) => cb(null) } });
            try {
                const getQueueItem = vi.fn();
                const action = createAssistantSocialActions({
                    routing: { getQueueItem } as never, inbox: {} as never,
                    invocation: {} as never, drafts: {} as never,
                }).find(a => a.id === 'social.routing.processing.reconcile')!;
                expect(await action.run({ queueId })).toMatchObject({ ok: false, detail: expect.stringContaining('already running') });
                expect(getQueueItem).not.toHaveBeenCalled();
            } finally { vi.unstubAllGlobals(); }
        });
    });
});
