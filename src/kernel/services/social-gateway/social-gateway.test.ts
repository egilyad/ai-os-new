import { describe, expect, it, vi } from 'vitest';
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
