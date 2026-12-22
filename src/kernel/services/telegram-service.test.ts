import { describe, it, expect, vi, beforeEach } from 'vitest';

const vaultState = vi.hoisted(() => ({ locked: false, encryptionFails: false }));
type Row = { id?: number; content: string };
const rows: Row[] = [];

vi.mock('../service-helper', () => ({
    lazyService: () => ({
        isLocked: () => vaultState.locked,
        encryptKey: async (value: string) =>
            vaultState.encryptionFails ? null : `vault:${value}`,
        decryptKey: async (value: string) =>
            vaultState.locked || !value.startsWith('vault:') ? null : value.slice(6),
    }),
}));

vi.mock('./database-service', () => ({
    getDexieDb: () => ({
        agentMemory: {
            where: () => ({
                equals: () => ({
                    toArray: async () => rows,
                }),
            }),
            add: async (row: Row) => {
                rows.push({ ...row, id: rows.length + 1 });
            },
            update: async (id: number, changes: Partial<Row>) => {
                const row = rows.find((item) => item.id === id);
                if (!row) return 0;
                Object.assign(row, changes);
                return 1;
            },
        },
    }),
}));

import { telegramService, isValidBotToken } from './telegram-service';

const GOOD_TOKEN = '123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11';

describe('isValidBotToken (C-3)', () => {
    it('accepts BotFather-shaped tokens', () => {
        expect(isValidBotToken(GOOD_TOKEN)).toBe(true);
        expect(isValidBotToken('  ' + GOOD_TOKEN + '  ')).toBe(true);
    });

    it('rejects malformed tokens', () => {
        for (const bad of ['', 'not-a-token', 'abc:short', ':nokey', '123456:', 42, null, undefined, {}, []]) {
            expect(isValidBotToken(bad)).toBe(false);
        }
    });
});

describe('TelegramService secure bot storage', () => {
    beforeEach(() => {
        rows.length = 0;
        vaultState.locked = false;
        vaultState.encryptionFails = false;
    });

    it('refuses malformed tokens without writing memory', async () => {
        await expect(telegramService.setBot('a1', { botToken: 'evil' })).rejects.toThrow(
            /invalid telegram bot token/i,
        );
        expect(rows).toHaveLength(0);
    });

    it('rejects malformed allowlists before storing a bot', async () => {
        await expect(telegramService.setBot('a1', {
            botToken: GOOD_TOKEN,
            allowedChatIds: [123, Number.NaN] as number[],
        })).rejects.toThrow(/allowed chat IDs/i);
        expect(rows).toHaveLength(0);
    });

    it('stores only encrypted tokens', async () => {
        await telegramService.setBot('a1', { botToken: GOOD_TOKEN });
        expect(rows).toHaveLength(1);
        const stored = JSON.parse(rows[0]!.content) as { botToken: { encrypted: boolean; data: string } };
        expect(stored.botToken).toEqual({ encrypted: true, data: `vault:${GOOD_TOKEN}` });
        expect(rows[0]!.content).not.toContain(GOOD_TOKEN);
    });

    it('fails closed when the vault is locked or unavailable for encryption', async () => {
        vaultState.locked = true;
        await expect(telegramService.setBot('a1', { botToken: GOOD_TOKEN })).rejects.toThrow(/vault is locked/i);
        vaultState.locked = false;
        vaultState.encryptionFails = true;
        await expect(telegramService.setBot('a1', { botToken: GOOD_TOKEN })).rejects.toThrow(/encryption failed/i);
        expect(rows).toHaveLength(0);
    });

    it('migrates legacy plaintext only when unlocked and persists ciphertext', async () => {
        rows.push({
            id: 41,
            content: JSON.stringify({ kind: 'telegram', botToken: GOOD_TOKEN, channelId: 'channel-1' }),
        });

        const bot = await telegramService.getBot('a1');

        expect(bot?.botToken).toBe(GOOD_TOKEN);
        const stored = JSON.parse(rows[0]!.content) as { botToken: { encrypted: boolean; data: string } };
        expect(stored.botToken).toEqual({ encrypted: true, data: `vault:${GOOD_TOKEN}` });
        expect(rows[0]!.content).not.toContain(GOOD_TOKEN);
    });

    it('does not read or migrate legacy plaintext while locked', async () => {
        vaultState.locked = true;
        rows.push({
            id: 42,
            content: JSON.stringify({ kind: 'telegram', botToken: GOOD_TOKEN }),
        });

        await expect(telegramService.getBot('a1')).resolves.toBeNull();
        expect(rows[0]!.content).toContain(GOOD_TOKEN);
    });

    it('reads encrypted tokens only while unlocked', async () => {
        rows.push({
            id: 43,
            content: JSON.stringify({
                kind: 'telegram',
                botToken: { encrypted: true, data: `vault:${GOOD_TOKEN}` },
            }),
        });
        await expect(telegramService.getBot('a1')).resolves.toMatchObject({ botToken: GOOD_TOKEN });
        vaultState.locked = true;
        await expect(telegramService.getBot('a1')).resolves.toBeNull();
    });

    it('skips poisoned rows and returns the newest valid bot', async () => {
        rows.push({ id: 44, content: JSON.stringify({ kind: 'telegram', botToken: { encrypted: true, data: 'vault:' + GOOD_TOKEN } }) });
        rows.push({ id: 45, content: JSON.stringify({ kind: 'telegram', botToken: 'attacker-junk' }) });
        rows.push({ id: 46, content: 'not json at all' });
        await expect(telegramService.getBot('a1')).resolves.toMatchObject({ botToken: GOOD_TOKEN });
    });

    it('returns null when only poisoned rows exist', async () => {
        rows.push({ id: 47, content: JSON.stringify({ kind: 'telegram', botToken: 'junk' }) });
        await expect(telegramService.getBot('a1')).resolves.toBeNull();
    });
});

describe('TelegramService explicit chat sending', () => {
    beforeEach(() => {
        rows.length = 0;
        vaultState.locked = false;
        vi.unstubAllGlobals();
    });

    it('returns the Telegram platform message ID for the exact requested chat', async () => {
        await telegramService.setBot('agent-send', { botToken: GOOD_TOKEN, allowedChatIds: [-100123456] });
        const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => ({
            ok: true,
            status: 200,
            json: async () => ({ ok: true, result: { message_id: 987 } }),
        }));
        vi.stubGlobal('fetch', fetchMock);

        const result = await telegramService.sendTextToChat('agent-send', 'hello', '-100123456');

        expect(result.platformMessageId).toBe('987');
        expect(result.acceptedAt).toBeGreaterThan(0);
        expect(JSON.parse(String((fetchMock.mock.calls[0]?.[1] as RequestInit)?.body))).toMatchObject({
            chat_id: -100123456,
            text: 'hello',
        });
    });

    it('rejects invalid or non-whitelisted chat IDs before making a request', async () => {
        await telegramService.setBot('agent-send', { botToken: GOOD_TOKEN, allowedChatIds: [7] });
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);

        await expect(telegramService.sendTextToChat('agent-send', 'hello', 'not-a-chat'))
            .rejects.toThrow(/numeric chat ID/i);
        await expect(telegramService.sendTextToChat('agent-send', 'hello', '8'))
            .rejects.toThrow(/not whitelisted/i);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('does not retry ambiguous network failures or server errors', async () => {
        await telegramService.setBot('agent-send', { botToken: GOOD_TOKEN });
        const networkFailure = vi.fn(async (_url: string, _init?: RequestInit): Promise<never> => {
            throw new Error('connection reset');
        });
        vi.stubGlobal('fetch', networkFailure);
        await expect(telegramService.sendTextToChat('agent-send', 'hello', '42'))
            .rejects.toThrow(/connection reset/i);
        expect(networkFailure).toHaveBeenCalledTimes(1);

        const serverFailure = vi.fn(async (_url: string, _init?: RequestInit) => ({
            ok: false,
            status: 503,
            json: async () => ({ ok: false, description: 'temporary server failure' }),
        }));
        vi.stubGlobal('fetch', serverFailure);
        await expect(telegramService.sendTextToChat('agent-send', 'hello', '42'))
            .rejects.toThrow(/temporary server failure/i);
        expect(serverFailure).toHaveBeenCalledTimes(1);
    });

    it('treats Telegram API ok:false as a failed send even when HTTP is 200', async () => {
        await telegramService.setBot('agent-send', { botToken: GOOD_TOKEN });
        vi.stubGlobal('fetch', vi.fn(async () => ({
            ok: true,
            status: 200,
            json: async () => ({ ok: false, description: 'chat not found' }),
        })));

        await expect(telegramService.sendTextToChat('agent-send', 'hello', '42'))
            .rejects.toThrow(/chat not found/i);
    });
});

describe('TelegramService inbound updates', () => {
    beforeEach(() => {
        rows.length = 0;
        vaultState.locked = false;
        vi.unstubAllGlobals();
    });

    it('requests message updates and redacts non-whitelisted chat content while preserving offsets', async () => {
        await telegramService.setBot('agent-inbound', {
            botToken: GOOD_TOKEN,
            allowedChatIds: [123],
        });
        const allowed = {
            update_id: 10,
            message: { message_id: 1, date: 100, chat: { id: 123, type: 'private' }, text: 'allowed' },
        };
        const blocked = {
            update_id: 11,
            message: { message_id: 2, date: 101, chat: { id: 999, type: 'private' }, text: 'private content' },
        };
        const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => ({
            ok: true,
            status: 200,
            json: async () => ({ ok: true, result: [allowed, blocked, { update_id: 'invalid' }] }),
        }));
        vi.stubGlobal('fetch', fetchMock);

        const updates = await telegramService.getUpdates('agent-inbound', 8, 12);

        expect(updates).toEqual([allowed, { update_id: 11 }]);
        expect(JSON.parse(String((fetchMock.mock.calls[0]?.[1] as RequestInit)?.body))).toEqual({
            offset: 8,
            timeout: 12,
            allowed_updates: ['message'],
        });
    });

    it('validates offsets and long-poll timeout bounds before fetching', async () => {
        await telegramService.setBot('agent-inbound', { botToken: GOOD_TOKEN });
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);

        await expect(telegramService.getUpdates('agent-inbound', -1)).rejects.toThrow(/offset/i);
        await expect(telegramService.getUpdates('agent-inbound', 0, 51)).rejects.toThrow(/timeout/i);
        expect(fetchMock).not.toHaveBeenCalled();
    });
});

describe('TelegramService bridgeMessage', () => {
    beforeEach(() => {
        rows.length = 0;
        vaultState.locked = false;
        vi.unstubAllGlobals();
    });

    async function seedBot(overrides = {}) {
        await telegramService.setBot('a1', { botToken: GOOD_TOKEN, ...overrides });
    }

    it('POSTs to Bot API with the decrypted configured token', async () => {
        await seedBot();
        const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => ({
            ok: true,
            json: async () => ({ ok: true }),
        }));
        vi.stubGlobal('fetch', fetchMock);
        await telegramService.bridgeMessage('a1', 'hello', 42);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
            `https://api.telegram.org/bot${GOOD_TOKEN}/sendMessage`,
        );
        expect(JSON.parse(String((fetchMock.mock.calls[0]?.[1] as RequestInit)?.body))).toMatchObject({
            chat_id: '42',
            text: 'hello',
        });
    });

    it('throws on HTTP error and on network failure', async () => {
        await seedBot();
        vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 401 })));
        await expect(telegramService.bridgeMessage('a1', 'hi', 1)).rejects.toThrow(/HTTP 401/);
        vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('down'); }));
        await expect(telegramService.bridgeMessage('a1', 'hi', 1)).rejects.toThrow(/send failed/);
    });

    it('throws without fetching when no bot or chat not whitelisted', async () => {
        const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({}) }));
        vi.stubGlobal('fetch', fetchMock);
        await expect(telegramService.bridgeMessage('nobody', 'hi', 1)).rejects.toThrow(/no bot/i);
        await seedBot({ allowedChatIds: [7] });
        await expect(telegramService.bridgeMessage('a1', 'hi', 8)).rejects.toThrow(/whitelist/);
        expect(fetchMock).not.toHaveBeenCalled();
    });
});
