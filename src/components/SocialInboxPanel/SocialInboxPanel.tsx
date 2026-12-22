import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { eventBus, EVENTS } from '../../kernel/instances/events';
import {
    socialGatewayService,
    socialInboxService,
    socialDraftService,
    ensureTelegramSocialAdapter,
    telegramUpdateService,
    toolApprovalService,
    assistantActionRegistry,
} from '../../kernel/instances/services-core';
import { ASSISTANT_AGENT_ID } from '../../kernel/services/assistant/assistant-agent';
import type { SocialConversationRecord, SocialMessageRecord, SocialDraftRecord } from '../../kernel/services/social-gateway/social-storage';

type PlatformFilter = 'all' | 'telegram' | 'facebook' | 'instagram' | 'whatsapp';

const panelStyle: React.CSSProperties = {
    display: 'flex',
    gap: '0.75rem',
    minHeight: 520,
    height: 'calc(100vh - 190px)',
    maxHeight: 900,
    color: 'var(--text-primary)',
};
const cardStyle: React.CSSProperties = {
    border: '1px solid var(--border-default)',
    borderRadius: 10,
    background: 'var(--surface)',
    minWidth: 0,
};
const buttonStyle: React.CSSProperties = {
    border: '1px solid var(--border-default)',
    borderRadius: 7,
    padding: '0.45rem 0.7rem',
    color: 'var(--text-primary)',
    background: 'var(--surface-alt)',
    cursor: 'pointer',
    fontSize: '0.8rem',
};
const inputStyle: React.CSSProperties = {
    border: '1px solid var(--border-default)',
    borderRadius: 7,
    padding: '0.55rem 0.65rem',
    color: 'var(--text-primary)',
    background: 'var(--surface)',
    minWidth: 0,
};

function formatTime(value: number): string {
    return new Date(value).toLocaleString();
}

import { SocialProcessingJournal } from './SocialProcessingJournal';

const SocialInboxPanel: React.FC = () => {
    const [conversations, setConversations] = useState<SocialConversationRecord[]>([]);
    const [messages, setMessages] = useState<SocialMessageRecord[]>([]);
    const [responseDrafts, setResponseDrafts] = useState<SocialDraftRecord[]>([]);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [filter, setFilter] = useState<PlatformFilter>('all');
    const [accountId, setAccountId] = useState('');
    const [draft, setDraft] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [, setPollingRevision] = useState(0);

    const selected = useMemo(
        () => conversations.find((item) => item.id === selectedId) ?? null,
        [conversations, selectedId],
    );

    const refreshConversations = useCallback(async () => {
        try {
            const page = await socialInboxService.listConversations({
                platform: filter === 'all' ? undefined : filter,
                limit: 100,
            });
            setConversations(page.items);
            setSelectedId((current) =>
                current && page.items.some((item) => item.id === current)
                    ? current
                    : page.items[0]?.id ?? null,
            );
            setError(null);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        }
    }, [filter]);

    const refreshDrafts = useCallback(async (conversationId: string | null) => {
        if (!conversationId) {
            setResponseDrafts([]);
            return;
        }
        try {
            setResponseDrafts(await socialDraftService.list(conversationId, 20));
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        }
    }, []);

    const refreshMessages = useCallback(async (conversationId: string | null) => {
        if (!conversationId) {
            setMessages([]);
            return;
        }
        try {
            const page = await socialInboxService.listMessages(conversationId, { limit: 100 });
            setMessages(page.items);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        }
    }, []);

    useEffect(() => {
        void refreshConversations();
    }, [refreshConversations]);

    useEffect(() => {
        void refreshMessages(selectedId);
        void refreshDrafts(selectedId);
    }, [refreshMessages, refreshDrafts, selectedId]);

    useEffect(() => {
        const refresh = () => {
            void refreshConversations();
            if (selectedId) {
                void refreshMessages(selectedId);
                void refreshDrafts(selectedId);
            }
        };
        const offConversation = eventBus.on(EVENTS.SOCIAL_CONVERSATION_UPDATED, refresh);
        const offMessage = eventBus.on(EVENTS.SOCIAL_MESSAGE_RECEIVED, refresh);
        const offAccepted = eventBus.on(EVENTS.SOCIAL_MESSAGE_ACCEPTED, refresh);
        const offDraftCreated = eventBus.on(EVENTS.SOCIAL_DRAFT_CREATED, refresh);
        const offDraftUpdated = eventBus.on(EVENTS.SOCIAL_DRAFT_UPDATED, refresh);
        return () => {
            offConversation();
            offMessage();
            offAccepted();
            offDraftCreated();
            offDraftUpdated();
        };
    }, [refreshConversations, refreshMessages, refreshDrafts, selectedId]);

    const handleMarkRead = async () => {
        if (!selected) return;
        setBusy(true);
        setError(null);
        try {
            await socialInboxService.markRead(selected.id);
            await refreshConversations();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setBusy(false);
        }
    };

    const handleHandoff = async () => {
        if (!selected?.assignedAgentId) return;
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
            const approval = await toolApprovalService.request({
                toolId: 'social.conversation.handoff',
                agentId: ASSISTANT_AGENT_ID,
                action: 'tool:write',
                resource: 'social.conversation.handoff',
                reason: `Передача последнего входящего сообщения агенту ${selected.assignedAgentId}`,
                input: { conversationId: selected.id },
                timeoutMs: 120_000,
            });
            if (approval !== 'allow') {
                setNotice('Передача агенту отменена или не получила подтверждение.');
                return;
            }
            const result = await assistantActionRegistry.run('social.conversation.handoff', {
                conversationId: selected.id,
            });
            if (!result.ok) {
                setError(result.detail);
                return;
            }
            setNotice(`${result.detail}. ${result.evidence ?? ''}`);
            await refreshDrafts(selected.id);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setBusy(false);
        }
    };

    const handleDraftSend = async (item: SocialDraftRecord) => {
        if (!selected || selected.id !== item.conversationId || selected.platform !== 'telegram') return;
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
            const approval = await toolApprovalService.request({
                toolId: 'social.draft.send',
                agentId: ASSISTANT_AGENT_ID,
                action: 'tool:net',
                resource: 'telegram.sendText',
                reason: `Отправка одобренного черновика в Telegram, чат ${selected.recipientId}`,
                input: { draftId: item.id, conversationId: selected.id, text: item.content },
                timeoutMs: 120_000,
            });
            if (approval !== 'allow') {
                setNotice('Отправка отменена или не получила подтверждение.');
                return;
            }
            const result = await assistantActionRegistry.run('social.draft.send', { draftId: item.id });
            if (!result.ok) setError(result.detail);
            else setNotice(result.detail);
            await refreshDrafts(item.conversationId);
            await refreshMessages(item.conversationId);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setBusy(false);
        }
    };

    const handleDraftReview = async (item: SocialDraftRecord, status: 'approved' | 'rejected') => {
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
            const approval = await toolApprovalService.request({
                toolId: 'social.draft.review',
                agentId: ASSISTANT_AGENT_ID,
                action: 'tool:write',
                resource: 'social.draft.review',
                reason: `${status === 'approved' ? 'Одобрение' : 'Отклонение'} черновика ответа для диалога ${item.conversationId}`,
                input: { draftId: item.id, status },
                timeoutMs: 120_000,
            });
            if (approval !== 'allow') {
                setNotice('Изменение статуса черновика отменено или не получило подтверждение.');
                return;
            }
            const result = await assistantActionRegistry.run('social.draft.review', { draftId: item.id, status });
            if (!result.ok) setError(result.detail);
            else setNotice(result.detail);
            await refreshDrafts(selectedId);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setBusy(false);
        }
    };

    const handleSend = async () => {
        if (!selected || !draft.trim()) return;
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
            const approval = await toolApprovalService.request({
                toolId: 'social.telegram.send_text',
                agentId: selected.accountId,
                action: 'tool:net',
                resource: 'telegram.sendText',
                reason: `Отправка сообщения в Telegram-чат ${selected.recipientId}`,
                input: { accountId: selected.accountId, recipientId: selected.recipientId, text: draft.trim() },
                timeoutMs: 120_000,
            });
            if (approval !== 'allow') {
                setNotice('Отправка отменена или не получила подтверждение.');
                return;
            }
            ensureTelegramSocialAdapter(selected.accountId);
            const result = await socialGatewayService.sendText('telegram', {
                accountId: selected.accountId,
                recipientId: selected.recipientId,
                text: draft.trim(),
            });
            setDraft('');
            setNotice(`Telegram API принял сообщение (${result.platformMessageId}); доставка не подтверждена.`);
            await refreshMessages(selected.id);
            await refreshConversations();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setBusy(false);
        }
    };

    const togglePolling = () => {
        const id = accountId.trim();
        if (!id) {
            setError('Укажите accountId Telegram-бота (agentId).');
            return;
        }
        try {
            if (telegramUpdateService.isPolling(id)) {
                telegramUpdateService.stopPolling(id);
                setNotice(`Остановка polling запрошена для ${id}.`);
            } else {
                telegramUpdateService.startPolling(id);
                setNotice(`Polling запущен для ${id}.`);
            }
            setPollingRevision((revision) => revision + 1);
            setError(null);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        }
    };

    const pollingActive = accountId.trim() ? telegramUpdateService.isPolling(accountId.trim()) : false;

    return (
        <section style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <SocialProcessingJournal />
            <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div>
                    <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Unified Social Inbox</h2>
                    <p style={{ margin: '0.25rem 0 0', color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
                        Единый список диалогов. Сейчас подключён входящий и исходящий Telegram-поток.
                    </p>
                </div>
                <button style={buttonStyle} onClick={() => void refreshConversations()} disabled={busy}>Обновить</button>
            </header>

            <div style={{ ...cardStyle, padding: '0.75rem', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <label htmlFor="social-account-id" style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Telegram accountId</label>
                <input
                    id="social-account-id"
                    style={{ ...inputStyle, flex: '1 1 180px' }}
                    value={accountId}
                    onChange={(event) => setAccountId(event.target.value)}
                    placeholder="agentId настроенного бота"
                />
                <button style={buttonStyle} onClick={togglePolling} disabled={busy}>
                    {pollingActive ? 'Остановить polling' : 'Запустить polling'}
                </button>
                <span style={{ fontSize: '0.75rem', color: pollingActive ? 'var(--success)' : 'var(--text-secondary)' }}>
                    {pollingActive ? 'Polling активен в этом окне' : 'Polling выключен'}
                </span>
            </div>

            {error && <div role="alert" style={{ color: 'var(--error)', fontSize: '0.82rem' }}>{error}</div>}
            {notice && <div role="status" style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>{notice}</div>}

            <div style={panelStyle}>
                <aside style={{ ...cardStyle, width: 310, flex: '0 0 310px', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                    <div style={{ padding: '0.7rem', borderBottom: '1px solid var(--border-default)', display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <strong style={{ fontSize: '0.85rem' }}>Диалоги ({conversations.length})</strong>
                        <select aria-label="Фильтр платформы" value={filter} onChange={(event) => setFilter(event.target.value as PlatformFilter)} style={{ ...inputStyle, padding: '0.25rem', fontSize: '0.75rem' }}>
                            <option value="all">Все</option>
                            <option value="telegram">Telegram</option>
                            <option value="facebook">Facebook</option>
                            <option value="instagram">Instagram</option>
                            <option value="whatsapp">WhatsApp</option>
                        </select>
                    </div>
                    <div style={{ overflowY: 'auto', flex: 1 }}>
                        {conversations.length === 0 && <p style={{ padding: '0.8rem', color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Диалогов пока нет. Укажите accountId и вручную запустите Telegram polling.</p>}
                        {conversations.map((conversation) => (
                            <button
                                key={conversation.id}
                                onClick={() => { setSelectedId(conversation.id); setNotice(null); }}
                                style={{
                                    width: '100%', textAlign: 'left', border: 0,
                                    borderBottom: '1px solid var(--border-default)',
                                    padding: '0.7rem', cursor: 'pointer',
                                    color: 'var(--text-primary)',
                                    background: selectedId === conversation.id ? 'var(--surface-alt)' : 'transparent',
                                }}
                            >
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                                    <strong style={{ fontSize: '0.82rem' }}>{conversation.title || conversation.recipientId}</strong>
                                    {conversation.unreadCount > 0 && <span style={{ borderRadius: 99, padding: '0.1rem 0.4rem', background: 'var(--accent)', color: 'white', fontSize: '0.68rem' }}>{conversation.unreadCount}</span>}
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4, color: 'var(--text-secondary)', fontSize: '0.7rem' }}>
                                    <span>{conversation.platform} · {conversation.accountId}</span>
                                    <span>{formatTime(conversation.lastMessageAt)}</span>
                                </div>
                            </button>
                        ))}
                    </div>
                </aside>

                <main style={{ ...cardStyle, flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                    {selected ? (
                        <>
                            <div style={{ padding: '0.7rem', borderBottom: '1px solid var(--border-default)', display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                                <div>
                                    <strong>{selected.title || selected.recipientId}</strong>
                                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>{selected.platform} · {selected.accountId} · chat {selected.recipientId}</div>
                                </div>
                                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                    {selected.assignedAgentId && (
                                        <button style={buttonStyle} onClick={() => void handleHandoff()} disabled={busy}>
                                            {busy ? 'Обработка…' : `Передать агенту · ${selected.assignedAgentId}`}
                                        </button>
                                    )}
                                    <button style={buttonStyle} onClick={() => void handleMarkRead()} disabled={busy || selected.unreadCount === 0}>
                                        Отметить прочитанным ({selected.unreadCount})
                                    </button>
                                </div>
                            </div>
                            <div style={{ padding: '0.75rem', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
                                {messages.length === 0 && <p style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Сообщений пока нет.</p>}
                                {messages.map((message) => (
                                    <article key={message.id} style={{ alignSelf: message.direction === 'outbound' ? 'flex-end' : 'flex-start', maxWidth: '85%', padding: '0.55rem 0.7rem', borderRadius: 9, background: message.direction === 'outbound' ? 'var(--surface-alt)' : 'var(--bg-main)', border: '1px solid var(--border-default)' }}>
                                        <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', marginBottom: 3 }}>
                                            {message.direction === 'outbound' ? 'Вы / система' : message.senderName || message.senderId} · {formatTime(message.sentAt)}
                                        </div>
                                        <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: '0.84rem' }}>{message.text}</div>
                                    </article>
                                ))}
                            </div>
                            <section style={{ padding: '0.7rem', borderTop: '1px solid var(--border-default)', maxHeight: 260, overflowY: 'auto' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                                    <strong style={{ fontSize: '0.82rem' }}>Черновики агентов ({responseDrafts.length})</strong>
                                    <button style={buttonStyle} onClick={() => void refreshDrafts(selected.id)} disabled={busy}>Обновить черновики</button>
                                </div>
                                {responseDrafts.length === 0 && <p style={{ color: 'var(--text-secondary)', fontSize: '0.78rem' }}>Сохранённых ответов пока нет. Передача диалога назначенному агенту создаст черновик после завершения его работы.</p>}
                                {responseDrafts.map((item) => (
                                    <article key={item.id} style={{ border: '1px solid var(--border-default)', borderRadius: 8, padding: '0.6rem', marginBottom: 7, background: 'var(--surface-alt)' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                                            <strong style={{ fontSize: '0.76rem' }}>Агент {item.agentId} · {item.status}</strong>
                                            <span style={{ color: 'var(--text-secondary)', fontSize: '0.68rem' }}>{formatTime(item.createdAt)}</span>
                                        </div>
                                        <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: '0.82rem', marginTop: 6 }}>{item.content}</div>
                                        {item.status === 'draft' && (
                                            <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                                                <button style={buttonStyle} onClick={() => void handleDraftReview(item, 'approved')} disabled={busy}>Одобрить</button>
                                                <button style={buttonStyle} onClick={() => void handleDraftReview(item, 'rejected')} disabled={busy}>Отклонить</button>
                                            </div>
                                        )}
                                        {item.status === 'approved' && selected.platform === 'telegram' && (
                                            <button style={{ ...buttonStyle, marginTop: 8 }} onClick={() => void handleDraftSend(item)} disabled={busy}>Отправить в Telegram</button>
                                        )}
                                        {item.status === 'approved' && selected.platform !== 'telegram' && <p>Отправка для этой платформы пока недоступна.</p>}
                                        {(item.status === 'sending' || item.status === 'send_uncertain') && <p>Исход отправки требует проверки. Повторная отправка заблокирована.</p>}
                                        {item.status === 'sent' && <p>Telegram принял сообщение. Доставка и прочтение не подтверждены.</p>}
                                    </article>
                                ))}
                            </section>
                            {selected.platform === 'telegram' ? (
                                <div style={{ padding: '0.65rem', borderTop: '1px solid var(--border-default)', display: 'flex', gap: 8, alignItems: 'flex-end' }}>
                                    <textarea
                                        aria-label="Текст сообщения"
                                        value={draft}
                                        onChange={(event) => { setDraft(event.target.value.slice(0, 4096)); }}
                                        placeholder="Ответить в Telegram…"
                                        rows={2}
                                        style={{ ...inputStyle, flex: 1, resize: 'vertical', fontFamily: 'inherit' }}
                                    />
                                    <button style={buttonStyle} onClick={() => void handleSend()} disabled={busy || !draft.trim()}>
                                        {busy ? 'Отправка…' : 'Отправить'}
                                    </button>
                                </div>
                            ) : (
                                <div style={{ padding: '0.7rem', color: 'var(--text-secondary)', fontSize: '0.78rem', borderTop: '1px solid var(--border-default)' }}>
                                    Отправка для этой платформы ещё не подключена.
                                </div>
                            )}
                        </>
                    ) : (
                        <div style={{ display: 'grid', placeItems: 'center', flex: 1, color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                            Выберите диалог слева.
                        </div>
                    )}
                </main>
            </div>
        </section>
    );
};

export default SocialInboxPanel;
