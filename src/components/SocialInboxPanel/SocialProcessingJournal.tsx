import React, { useCallback, useEffect, useRef, useState } from 'react';
import { assistantActionRegistry, toolApprovalService } from '../../kernel/instances/services-core';
import { ASSISTANT_AGENT_ID } from '../../kernel/services/assistant/assistant-agent';

interface JournalItem {
    queueId: string;
    conversationId: string;
    agentId?: string;
    processing: { state: string; startedAt: number; detail?: string } | null;
}

/** Read-only journal plus explicit reconciliation; never starts agent work. */
export const SocialProcessingJournal: React.FC = () => {
    const [items, setItems] = useState<JournalItem[]>([]);
    const [cursor, setCursor] = useState<string | undefined>();
    const [next, setNext] = useState<string | undefined>();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [open, setOpen] = useState(false);
    const requestVersion = useRef(0);

    const load = useCallback(async (afterId?: string) => {
        const version = ++requestVersion.current;
        const result = await assistantActionRegistry.run('social.routing.processing.inspect', { limit: 20, afterId });
        if (!result.ok || !result.evidence) throw new Error(result.detail || 'Журнал недоступен');
        const page = JSON.parse(result.evidence) as { items: JournalItem[]; nextAfterId?: string };
        if (version !== requestVersion.current) return;
        setItems(page.items);
        setCursor(afterId);
        setNext(page.nextAfterId);
    }, []);

    useEffect(() => {
        if (!open) return;
        let active = true;
        setBusy(true);
        load().catch(e => { if (active) setError(String(e)); }).finally(() => { if (active) setBusy(false); });
        return () => { active = false; requestVersion.current++; };
    }, [open, load]);

    const refresh = async (afterId?: string) => {
        setBusy(true); setError('');
        try { await load(afterId); } catch (e) { setError(String(e)); } finally { setBusy(false); }
    };

    const reconcile = async (queueId: string) => {
        setBusy(true); setError('');
        try {
            const approval = await toolApprovalService.request({
                toolId: 'social.routing.processing.reconcile', agentId: ASSISTANT_AGENT_ID,
                action: 'tool:write', resource: 'social.routing.processing.reconcile',
                reason: 'Восстановление черновика из завершённого запуска без повторного выполнения',
                input: { queueId }, timeoutMs: 120_000,
            });
            if (approval !== 'allow') return;
            const result = await assistantActionRegistry.run('social.routing.processing.reconcile', { queueId });
            if (!result.ok) setError(result.detail);
            await load(cursor);
        } catch (e) { setError(String(e)); } finally { setBusy(false); }
    };

    return <section style={{ borderTop: '1px solid var(--border-default)', padding: 8 }}>
        <button onClick={() => setOpen(!open)} aria-expanded={open}>Журнал обработки {open ? '▴' : '▾'}</button>
        {open && <div style={{ maxHeight: 280, overflow: 'auto', fontSize: '0.8rem' }}>
            <p>Восстановление использует только завершённый запуск; повторный запуск и отправка не выполняются.</p>
            <button disabled={busy} onClick={() => void refresh(cursor)}>Обновить</button>
            {cursor && <button disabled={busy} onClick={() => void refresh()}>В начало</button>}
            {next && <button disabled={busy} onClick={() => void refresh(next)}>Далее</button>}
            {error && <p role="alert">{error}</p>}
            {items.length === 0 && <p>Записей нет.</p>}
            {items.map(item => <article key={item.queueId} style={{ padding: 6, borderBottom: '1px solid var(--border-default)', overflowWrap: 'anywhere' }}>
                <strong>{item.processing?.state ?? 'не запускалось'}</strong> · {item.agentId ?? 'без агента'}
                <div>{item.queueId}</div>
                {item.processing?.detail && <div>{item.processing.detail}</div>}
                {(item.processing?.state === 'running' || item.processing?.state === 'uncertain') &&
                    <button disabled={busy} onClick={() => void reconcile(item.queueId)}>Восстановить черновик</button>}
            </article>)}
        </div>}
    </section>;
};
