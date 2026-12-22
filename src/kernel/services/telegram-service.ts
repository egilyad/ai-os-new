import { getDexieDb } from './database-service';
import { rootLogger } from './logger-service';
import { lazyService } from '../service-helper';
import type { IKeyVaultService } from '../contracts/key-vault';

const LOGGER = rootLogger.child('Telegram');

// Telegram bot tokens are stored only as KeyVault ciphertext. Legacy plaintext
// rows are migrated on read only while the vault is unlocked; they are never
// returned directly or used as a fallback.
const vault = lazyService<IKeyVaultService>('keyVault');

export interface TelegramIncomingMessage {
    message_id: number;
    date: number;
    chat: {
        id: number;
        type: string;
        title?: string;
        username?: string;
        first_name?: string;
        last_name?: string;
    };
    from?: {
        id: number;
        is_bot?: boolean;
        first_name?: string;
        last_name?: string;
        username?: string;
    };
    text?: string;
    caption?: string;
}

export interface TelegramUpdate {
    update_id: number;
    message?: TelegramIncomingMessage;
}

export interface TelegramBridge {
    agentId: string;
    botToken: string;
    channelId?: string;
    allowedChatIds?: number[];
}

/**
 * Minimal Telegram per-agent bridge — stores botToken in Dexie agentMemory
 * and delivers via Bot API sendMessage.
 */

// C-3: BotFather tokens look like `123456:ABC-DEF...` (digits, colon, 35-char
// secret). Memory rows are attacker-writable, so shape-check on write AND on
// read; malformed rows are skipped, never used.
const BOT_TOKEN_RE = /^\d{5,}:[A-Za-z0-9_-]{20,}$/;

export function isValidBotToken(token: unknown): token is string {
    return typeof token === 'string' && BOT_TOKEN_RE.test(token.trim());
}

function isValidAllowedChatIds(value: unknown): value is number[] | undefined {
    return value === undefined || (Array.isArray(value) && value.every((id) => Number.isSafeInteger(id)));
}
export class TelegramService {
    private async sealToken(token: string): Promise<{ encrypted: true; data: string }> {
        // Never persist a secret unless the vault is available and unlocked.
        let locked: boolean;
        try {
            locked = vault.isLocked();
        } catch {
            throw new Error('Telegram token cannot be stored: Key Vault is unavailable');
        }
        if (locked) throw new Error('Telegram token cannot be stored: Key Vault is locked');

        let sealed: string | null;
        try {
            sealed = await vault.encryptKey(token);
        } catch {
            throw new Error('Telegram token encryption failed');
        }
        if (!sealed) throw new Error('Telegram token encryption failed');
        return { encrypted: true, data: sealed };
    }

    private async unsealToken(payload: { encrypted: boolean; data: string }): Promise<string | null> {
        if (!payload || payload.encrypted !== true || typeof payload.data !== 'string') return null;
        try {
            if (vault.isLocked()) return null;
            return await vault.decryptKey(payload.data);
        } catch {
            return null;
        }
    }

    async setBot(agentId: string, cfg: { botToken: string; allowedChatIds?: number[]; channelId?: string }): Promise<void> {
        if (!isValidBotToken(cfg.botToken)) {
            throw new Error('Invalid Telegram bot token shape');
        }
        if (!isValidAllowedChatIds(cfg.allowedChatIds)) {
            throw new Error('Invalid Telegram allowed chat IDs');
        }
        const tokenPayload = await this.sealToken(cfg.botToken);
        await getDexieDb().agentMemory.add({
            agentId,
            type: 'KNOWLEDGE',
            content: JSON.stringify({ kind: 'telegram', ...cfg, botToken: tokenPayload }),
            createdAt: Date.now(),
        } as never);
        LOGGER.info('Telegram', 'bot set', { agentId });
    }

    async getBot(agentId: string): Promise<TelegramBridge | null> {
        const table = getDexieDb().agentMemory;
        const rows = (await table.where('agentId').equals(agentId).toArray()) as Array<{
            id?: number;
            content: string;
        }>;
        for (let i = rows.length - 1; i >= 0; i--) {
            const row = rows[i]!;
            try {
                const obj = JSON.parse(row.content) as TelegramBridge & {
                    kind?: string;
                    botToken?: unknown;
                };
                if (obj.kind !== 'telegram') continue;
                if (!isValidAllowedChatIds(obj.allowedChatIds)) continue;

                if (typeof obj.botToken === 'object' && obj.botToken !== null) {
                    const payload = obj.botToken as { encrypted?: unknown; data?: unknown };
                    if (payload.encrypted !== true || typeof payload.data !== 'string') continue;
                    const unsealed = await this.unsealToken({ encrypted: true, data: payload.data });
                    if (unsealed && isValidBotToken(unsealed)) {
                        return {
                            agentId,
                            botToken: unsealed,
                            channelId: obj.channelId,
                            allowedChatIds: obj.allowedChatIds,
                        };
                    }
                    continue;
                }

                // Legacy plaintext is never returned directly. Migrate it only
                // while the vault is unlocked; otherwise leave it untouched.
                if (typeof obj.botToken === 'string' && isValidBotToken(obj.botToken)) {
                    const sealed = await this.sealToken(obj.botToken);
                    if (typeof row.id !== 'number') {
                        LOGGER.warn('Telegram', 'legacy token row has no primary key; migration skipped', { agentId });
                        continue;
                    }
                    await table.update(row.id, {
                        content: JSON.stringify({ ...obj, botToken: sealed }),
                    });
                    return {
                        agentId,
                        botToken: obj.botToken.trim(),
                        channelId: obj.channelId,
                        allowedChatIds: obj.allowedChatIds,
                    };
                }
            } catch {
                // Locked/unavailable vault, malformed rows and failed migration
                // are skipped. No plaintext fallback is permitted.
            }
        }
        return null;
    }

    /**
     * Send to an explicit Telegram chat and return the platform message ID.
     * Unlike bridgeMessage(), this method never substitutes the configured
     * legacy channelId for the requested recipient.
     */
    async sendTextToChat(
        agentId: string,
        text: string,
        recipientId: string,
    ): Promise<{ platformMessageId: string; acceptedAt: number }> {
        if (!recipientId || !/^-?\\d+$/.test(recipientId)) {
            throw new Error('Telegram recipientId must be a numeric chat ID');
        }
        const chatId = Number(recipientId);
        if (!Number.isSafeInteger(chatId)) throw new Error('Telegram recipientId is outside the safe integer range');
        if (!text.trim()) throw new Error('Telegram message text is required');

        const bot = await this.getBot(agentId);
        if (!bot) throw new Error(`No bot for agent ${agentId}`);
        if (bot.allowedChatIds && !bot.allowedChatIds.includes(chatId)) {
            throw new Error(`Chat ${chatId} not whitelisted`);
        }

        const url = `https://api.telegram.org/bot${bot.botToken}/sendMessage`;
        const body = JSON.stringify({ chat_id: chatId, text: text.slice(0, 4096) });
        let lastError: unknown;

        for (let attempt = 0; attempt < 3; attempt++) {
            try {
                const response = await fetch(url, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body,
                    signal: AbortSignal.timeout(8000),
                });
                const payload = await response.json().catch(() => null) as
                    | { ok?: boolean; result?: { message_id?: number }; description?: string; parameters?: { retry_after?: number } }
                    | null;

                if (response.ok && payload?.ok === true && typeof payload.result?.message_id === 'number') {
                    return {
                        platformMessageId: String(payload.result.message_id),
                        acceptedAt: Date.now(),
                    };
                }

                const status = response.status;
                lastError = new Error(payload?.description || `Telegram send failed: HTTP ${status}`);
                // Retry only an explicit Telegram 429 rejection. A timeout,
                // network error or 5xx may have happened after Telegram accepted
                // the message, so retrying could create a duplicate.
                if (status !== 429 || attempt >= 2) break;
                const retryAfterMs = Math.min(
                    Math.max((payload?.parameters?.retry_after ?? 1) * 1000, 200),
                    5000,
                );
                await new Promise((resolve) => setTimeout(resolve, retryAfterMs));
                continue;
            } catch (error) {
                lastError = error;
                // Transport failures are ambiguous: do not automatically resend.
                break;
            }
        }

        throw new Error(
            `Telegram send failed: ${lastError instanceof Error ? lastError.message : String(lastError)}`,
            { cause: lastError },
        );
    }

    async checkBotHealth(agentId: string): Promise<{ healthy: boolean; reason?: string }> {
        const bot = await this.getBot(agentId);
        if (!bot) return { healthy: false, reason: 'Bot is not configured or Key Vault is locked' };
        try {
            const response = await fetch(`https://api.telegram.org/bot${bot.botToken}/getMe`, {
                method: 'GET',
                signal: AbortSignal.timeout(8000),
            });
            const payload = await response.json().catch(() => null) as { ok?: boolean; description?: string } | null;
            if (response.ok && payload?.ok === true) return { healthy: true };
            return { healthy: false, reason: payload?.description || `Telegram API HTTP ${response.status}` };
        } catch (error) {
            return { healthy: false, reason: error instanceof Error ? error.message : String(error) };
        }
    }

    /**
     * Fetch one Telegram long-poll batch. The caller owns durable offset
     * management and must only advance it after persisting the batch.
     */
    async getUpdates(
        agentId: string,
        offset?: number,
        timeoutSeconds = 25,
        signal?: AbortSignal,
    ): Promise<TelegramUpdate[]> {
        if (offset !== undefined && (!Number.isSafeInteger(offset) || offset < 0)) {
            throw new Error('Telegram update offset must be a non-negative safe integer');
        }
        if (!Number.isInteger(timeoutSeconds) || timeoutSeconds < 0 || timeoutSeconds > 50) {
            throw new Error('Telegram long-poll timeout must be between 0 and 50 seconds');
        }
        const bot = await this.getBot(agentId);
        if (!bot) throw new Error(`No bot for agent ${agentId}`);

        const response = await fetch(`https://api.telegram.org/bot${bot.botToken}/getUpdates`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                ...(offset !== undefined ? { offset } : {}),
                timeout: timeoutSeconds,
                allowed_updates: ['message'],
            }),
            ...(signal ? { signal } : { signal: AbortSignal.timeout((timeoutSeconds + 15) * 1000) }),
        });
        const payload = await response.json().catch(() => null) as
            | { ok?: boolean; result?: unknown; description?: string }
            | null;
        if (!response.ok || payload?.ok !== true || !Array.isArray(payload.result)) {
            throw new Error(payload?.description || `Telegram getUpdates failed: HTTP ${response.status}`);
        }

        const updates = payload.result.filter((item): item is TelegramUpdate => {
            if (!item || typeof item !== 'object') return false;
            const update = item as Partial<TelegramUpdate>;
            return Number.isSafeInteger(update.update_id) && (update.update_id as number) >= 0;
        });
        // Preserve update_id for non-whitelisted chats so the ingestion layer
        // can advance the durable offset without persisting their content.
        return bot.allowedChatIds
            ? updates.map((update) =>
                update.message && (!Number.isSafeInteger(update.message.chat?.id) || !bot.allowedChatIds!.includes(update.message.chat.id))
                    ? { update_id: update.update_id }
                    : update,
            )
            : updates;
    }

    async bridgeMessage(agentId: string, text: string, chatId: number): Promise<void> {
        const bot = await this.getBot(agentId);
        if (!bot) throw new Error(`No bot for agent ${agentId}`);
        if (bot.allowedChatIds && !bot.allowedChatIds.includes(chatId)) throw new Error(`Chat ${chatId} not whitelisted`);
        // P-HIGH-6: real delivery (was a log-only stub). The token was
        // shape-validated on write and re-validated on read in getBot().
        const target = bot.channelId ?? String(chatId);
        // P-RES-1: bounded retry with backoff + timeout so a hung/transient
        // Telegram API doesn't leave the promise pending or drop the message.
        const url = `https://api.telegram.org/bot${bot.botToken}/sendMessage`;
        const body = JSON.stringify({ chat_id: target, text: text.slice(0, 4096) });
        let lastError: unknown;
        for (let attempt = 0; attempt < 3; attempt++) {
            try {
                const res = await fetch(url, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body,
                    signal: AbortSignal.timeout(8000),
                });
                if (res.ok) {
                    LOGGER.info('Telegram', 'bridge send', { agentId, chatId, len: text.length });
                    return;
                }
                lastError = new Error(`Telegram send failed: HTTP ${res.status}`);
                if (res.status !== 429 && (res.status < 500 || res.status > 599)) break;
            } catch (e) {
                lastError = e;
                if (e instanceof DOMException && e.name === 'TimeoutError') break;
            }
            if (attempt < 2) {
                await new Promise((r) => setTimeout(r, 200 * 2 ** attempt));
            }
        }
        throw new Error(
            `Telegram send failed: ${lastError instanceof Error ? lastError.message : String(lastError)}`,
            { cause: lastError },
        );
    }

    destroy(): void {
        // No long-lived timers/subscriptions; retry timeouts are request-scoped.
    }
}

export const telegramService = new TelegramService();
