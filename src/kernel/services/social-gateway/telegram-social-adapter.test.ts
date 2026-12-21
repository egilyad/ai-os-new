import { describe, expect, it, vi } from 'vitest';
import { TelegramSocialAdapter } from './telegram-social-adapter';

describe('TelegramSocialAdapter', () => {
    it('maps a Telegram API acceptance into the common social result', async () => {
        const telegram = {
            sendTextToChat: vi.fn(async () => ({
                platformMessageId: '987',
                acceptedAt: 1234,
            })),
            checkBotHealth: vi.fn(async () => ({ healthy: true })),
        };
        const adapter = new TelegramSocialAdapter(telegram, 'agent-telegram-1');

        const result = await adapter.sendText({
            accountId: 'agent-telegram-1',
            recipientId: '-100123456',
            text: 'hello',
        });

        expect(telegram.sendTextToChat).toHaveBeenCalledWith(
            'agent-telegram-1',
            'hello',
            '-100123456',
        );
        expect(result).toEqual({
            status: 'accepted',
            platformMessageId: '987',
            acceptedAt: 1234,
        });
    });

    it('rejects a mismatched account identity', async () => {
        const adapter = new TelegramSocialAdapter({
            sendTextToChat: vi.fn(),
            checkBotHealth: vi.fn(),
        }, 'agent-telegram-1');

        await expect(adapter.sendText({
            accountId: 'another-agent',
            recipientId: '42',
            text: 'hello',
        })).rejects.toThrow('Telegram adapter accountId mismatch');
    });

    it('declares only capabilities implemented by this adapter', () => {
        const adapter = new TelegramSocialAdapter({
            sendTextToChat: vi.fn(),
            checkBotHealth: vi.fn(),
        }, 'agent-telegram-1');

        expect(adapter.getCapabilities()).toEqual({
            sendText: true,
            receiveMessages: false,
            sendMedia: false,
            editMessages: false,
            deleteMessages: false,
            readConversationHistory: false,
        });
    });

    it('maps health results and preserves failure reasons', async () => {
        const adapter = new TelegramSocialAdapter({
            sendTextToChat: vi.fn(),
            checkBotHealth: vi.fn(async () => ({ healthy: false, reason: 'Vault locked' })),
        }, 'agent-telegram-1');

        await expect(adapter.checkHealth()).resolves.toMatchObject({
            healthy: false,
            reason: 'Vault locked',
        });
    });

    it('rejects an empty account identity', () => {
        expect(() => new TelegramSocialAdapter({
            sendTextToChat: vi.fn(),
            checkBotHealth: vi.fn(),
        }, '  ')).toThrow('Telegram adapter requires an agentId');
    });
});
