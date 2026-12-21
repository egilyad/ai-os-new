import { describe, expect, it, vi } from 'vitest';
import type { ISocialAdapter } from '../../contracts/social-gateway';
import { SocialChannelRegistry } from './social-channel-registry';
import { SocialGatewayService } from './social-gateway-service';

function makeAdapter(platform: 'telegram' | 'facebook' | 'instagram' | 'whatsapp'): ISocialAdapter {
    return {
        platform,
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

        expect(registry.has('telegram')).toBe(true);
        expect(registry.get('telegram')).toBe(adapter);
        expect(registry.listPlatforms()).toEqual(['telegram']);
        expect(registry.unregister('telegram')).toBe(true);
        expect(registry.has('telegram')).toBe(false);
        expect(registry.unregister('telegram')).toBe(false);
    });

    it('rejects duplicate adapters for the same platform', () => {
        const registry = new SocialChannelRegistry();
        registry.register(makeAdapter('telegram'));

        expect(() => registry.register(makeAdapter('telegram'))).toThrow(
            'Social adapter already registered: telegram',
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
            recipientId: 'chat-1',
            text: 'hello',
        });

        expect(adapter.sendText).toHaveBeenCalledWith({
            recipientId: 'chat-1',
            text: 'hello',
        });
        expect(result.status).toBe('accepted');
        expect(emit).toHaveBeenCalledWith('SOCIAL_MESSAGE_ACCEPTED', {
            platform: 'telegram',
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
            service.sendText('instagram', { recipientId: 'user-1', text: 'hello' }),
        ).rejects.toThrow('Platform instagram does not support text sending');
    });
});
