import { describe, expect, it, vi } from 'vitest';
import { createAssistantSocialActions } from './assistant-social-actions';

describe('createAssistantSocialActions', () => {
    it('declares read and mutation permissions separately', () => {
        const actions = createAssistantSocialActions({});
        expect(actions.find((a) => a.id === 'social.conversations.list')?.action).toBe('tool:read');
        expect(actions.find((a) => a.id === 'social.telegram.send_text')?.action).toBe('tool:net');
        expect(actions.find((a) => a.id === 'social.telegram.polling.start')?.action).toBe('tool:write');
        expect(actions.find((a) => a.id === 'social.conversation.assignment.get')?.action).toBe('tool:read');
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
});
