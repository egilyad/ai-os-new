import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
    messages: new Map<string, any>(),
    conversations: new Map<string, any>(),
    transactionTail: Promise.resolve(),
}));

vi.mock('../database-service', () => {
    const table = (map: Map<string, any>) => ({
        get: async (id: string) => map.get(id),
        put: async (record: { id: string }) => {
            map.set(record.id, record);
            return record.id;
        },
    });
    const db = {
        socialMessages: table(state.messages),
        socialConversations: table(state.conversations),
        transaction: async (...args: any[]) => {
            const run = state.transactionTail.then(() => args[args.length - 1]());
            state.transactionTail = run.then(() => undefined, () => undefined);
            return run;
        },
    };
    return { getDexieDb: () => db };
});
import type { ISocialAdapter } from '../../contracts/social-gateway';
import { SocialChannelRegistry } from './social-channel-registry';
import { SocialGatewayService } from './social-gateway-service';
import { EVENTS } from '../../events/event-registry';

function makeAdapter(platform: 'telegram' | 'facebook' | 'instagram' | 'whatsapp'): ISocialAdapter {
    return {
        platform,
        accountId: 'agent-1',
        getCapabilities: () => ({
            sendText: true,
            receiveMessages: false,
            sendMedia: false,
            editMessages: false,
            deleteMessages: false,
            readConversationHistory: false,
        }),
        sendText: vi.fn(async () => ({
            status: 'accepted' as const,
            platformMessageId: 'platform-message-1',
            acceptedAt: 123,
        })),
        checkHealth: vi.fn(async () => ({ healthy: true, checkedAt: 123 })),
    };
}

beforeEach(() => { state.messages.clear(); state.conversations.clear(); state.transactionTail = Promise.resolve(); });

describe('SocialChannelRegistry', () => {
    it('registers, retrieves, lists and unregisters adapters', () => {
        const registry = new SocialChannelRegistry();
        const adapter = makeAdapter('telegram');

        registry.register(adapter);

        expect(registry.has('telegram', 'agent-1')).toBe(true);
        expect(registry.get('telegram', 'agent-1')).toBe(adapter);
        expect(registry.listPlatforms()).toEqual(['telegram']);
        expect(registry.unregister('telegram', 'agent-1')).toBe(true);
        expect(registry.has('telegram', 'agent-1')).toBe(false);
        expect(registry.unregister('telegram', 'agent-1')).toBe(false);
    });


    it('keeps multiple accounts for the same platform isolated', () => {
        const registry = new SocialChannelRegistry();
        const first = makeAdapter('telegram');
        const second = { ...makeAdapter('telegram'), accountId: 'agent-2' };
        registry.register(first);
        registry.register(second);
        expect(registry.get('telegram', 'agent-1')).toBe(first);
        expect(registry.get('telegram', 'agent-2')).toBe(second);
        expect(registry.listPlatforms()).toEqual(['telegram']);
    });

    it('rejects duplicate adapters for the same platform and account', () => {
        const registry = new SocialChannelRegistry();
        registry.register(makeAdapter('telegram'));

        expect(() => registry.register(makeAdapter('telegram'))).toThrow(
            'Social adapter already registered: telegram/agent-1',
        );
    });
});

describe('SocialGatewayService', () => {
    it('routes text sends and emits an accepted event without claiming delivery', async () => {
        const registry = new SocialChannelRegistry();
        const adapter = makeAdapter('telegram');
        registry.register(adapter);
        const emit = vi.fn();
        const service = new SocialGatewayService(registry, { emit } as never);

        const result = await service.sendText('telegram', {
            accountId: 'agent-1',
            recipientId: 'chat-1',
            text: 'hello',
        });

        expect(adapter.sendText).toHaveBeenCalledWith({
            accountId: 'agent-1',
            recipientId: 'chat-1',
            text: 'hello',
        });
        expect(result.status).toBe('accepted');
        expect(state.messages.get('telegram:agent-1:chat-1:platform-message-1')).toMatchObject({
            direction: 'outbound',
            text: 'hello',
            platformMessageId: 'platform-message-1',
        });
        expect(state.conversations.get('telegram:agent-1:chat-1')).toMatchObject({
            unreadCount: 0,
            lastMessageAt: 123,
        });
        expect(emit).toHaveBeenCalledWith(EVENTS.SOCIAL_MESSAGE_ACCEPTED, {
            platform: 'telegram',
            accountId: 'agent-1',
            recipientId: 'chat-1',
            platformMessageId: 'platform-message-1',
            acceptedAt: 123,
        });
    });

    it('rejects sends when the adapter does not advertise text capability', async () => {
        const registry = new SocialChannelRegistry();
        const adapter = makeAdapter('instagram');
        adapter.getCapabilities = () => ({
            sendText: false,
            receiveMessages: false,
            sendMedia: false,
            editMessages: false,
            deleteMessages: false,
            readConversationHistory: false,
        });
        registry.register(adapter);
        const service = new SocialGatewayService(registry, { emit: vi.fn() } as never);

        await expect(
            service.sendText('instagram', { accountId: 'agent-1', recipientId: 'user-1', text: 'hello' }),
        ).rejects.toThrow('Platform instagram does not support text sending');
    });
});
