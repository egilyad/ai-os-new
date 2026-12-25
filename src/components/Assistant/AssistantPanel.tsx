import './assistant-paper.css';
import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
    Mic,
    MicOff,
    Send,
    Square,
    Volume2,
    VolumeX,
    Trash2,
    Loader2,
    ShieldCheck,
    BookOpen,
    History,
    Plus,
    Globe,
    RefreshCw,
} from 'lucide-react';
import { useAssistantStore, type AssistantMessage } from '../../stores/assistant-store';
import { useKeyStore } from '../../stores/useKeyStore';
import { MarkdownRenderer } from '../ChatPanel/MarkdownRenderer';
import AssistantModelSelect from './AssistantModelSelect';
import { buildLensGuidance } from '../LensesPanel/lens-guidance';
import { loadActiveLensIds } from '../LensesPanel/lens-stack-store';
import { buildExceptionVeto } from '../ExceptionsPanel/exception-veto';
import {
    assistantNavigationService,
    capabilityTrustService,
    presenceStore,
} from '../../kernel/instances/services-core';
import { eventBus, EVENTS } from '../../kernel/instances';
import { ensureAssistantWiring } from './assistant-wiring';
import { useSpeech } from './use-speech';
import PresenceAvatarRenderer, { type AssistantFaceStyle } from './PresenceAvatarRenderer';
import { ASSISTANT_AGENT_ID } from '../../kernel/services/assistant/assistant-agent';
import type { PresenceState } from '../../kernel/contracts/presence';
import { browserUseService } from '../../kernel/instances/services-extras';

type FaceState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'error';

interface TrustRow {
    id: string;
    trust: string;
    stale: boolean;
}

const AssistantFace: React.FC<{ state: PresenceState; faceStyle: AssistantFaceStyle }> = ({ state, faceStyle }) => (
    <PresenceAvatarRenderer state={state} faceStyle={faceStyle} label="Project assistant presence" />
);

const ActionChips: React.FC<{ actions: AssistantMessage['actions'] }> = ({ actions }) => {
    if (actions.length === 0) return null;
    return (
        <div className="assistant-actions">
            {actions.map((a) => (
                <span
                    key={`${a.action}-${a.status}`}
                    className={`assistant-action assistant-action--${a.status}`}
                    title={a.detail ?? a.action}
                >
                    {a.action}
                </span>
            ))}
        </div>
    );
};

const SUGGESTIONS = [
    'Что ты умеешь?',
    'Где находится панель памяти и что её обслуживает?',
    'Сколько у меня ключей и все ли они живы?',
    'Кто сейчас в топологии агентов?',
    'Открой панель агентов',
    'Прочитай текущую страницу в Browser Use',
];

const AssistantPanel: React.FC = () => {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const { messages, busy, error, send, clear, cancel } = useAssistantStore();
    const keyId = useAssistantStore((s) => s.keyId);
    const setKey = useAssistantStore((s) => s.setKey);
    const modelId = useAssistantStore((s) => s.modelId);
    const setModel = useAssistantStore((s) => s.setModel);
    const sessionList = useAssistantStore((s) => s.sessionList);
    const sessionId = useAssistantStore((s) => s.sessionId);
    const loadSession = useAssistantStore((s) => s.loadSession);
    const newSession = useAssistantStore((s) => s.newSession);
    const deleteSession = useAssistantStore((s) => s.deleteSession);
    const [faceStyle, setFaceStyle] = useState<AssistantFaceStyle>(() => {
        try {
            const saved = localStorage.getItem('assistant.faceStyle');
            return saved === 'robot' || saved === 'orb' || saved === 'muse' || saved === 'anthropic' ? saved : 'classic';
        } catch { return 'classic'; }
    });
    useEffect(() => {
        try { localStorage.setItem('assistant.faceStyle', faceStyle); } catch { /* storage unavailable */ }
    }, [faceStyle]);
    const [showHistory, setShowHistory] = useState(false);
    const [showBrowserControls, setShowBrowserControls] = useState(false);
    const [browserSidecarUrl, setBrowserSidecarUrl] = useState(() => {
        try { return localStorage.getItem('browserUse.sidecarUrl') || 'http://localhost:3100/execute'; }
        catch { return 'http://localhost:3100/execute'; }
    });
    const [browserHealth, setBrowserHealth] = useState<{ ok: boolean; via: string; detail?: string } | null>(null);
    const [browserChecking, setBrowserChecking] = useState(false);
    const keys = useKeyStore((s) => s.keys);
    const [input, setInput] = useState('');
    const [autoSpeak, setAutoSpeak] = useState<boolean>(() => {
        try {
            return localStorage.getItem('assistant.autoSpeak') === '1';
        } catch {
            return false;
        }
    });
    const [trustRows, setTrustRows] = useState<TrustRow[]>([]);
    const scrollRef = useRef<HTMLDivElement | null>(null);
    const spokenRef = useRef<string>('');
    const submitRef = useRef<(text: string) => void>(() => {});

    useEffect(() => {
        try {
            localStorage.setItem('assistant.autoSpeak', autoSpeak ? '1' : '0');
        } catch {
            /* storage may be unavailable (private mode) */
        }
    }, [autoSpeak]);

    useEffect(() => {
        ensureAssistantWiring();
    }, []);

    // Model Explorer deep-link: ?keyId=<id> pins the assistant key.
    const handledKeyLinkRef = useRef(false);
    useEffect(() => {
        if (handledKeyLinkRef.current || keys.length === 0) return;
        const urlKeyId = searchParams.get('keyId');
        if (!urlKeyId) {
            handledKeyLinkRef.current = true;
            return;
        }
        const k = keys.find((x) => x.id === urlKeyId);
        if (k) {
            setKey(k.id);
            handledKeyLinkRef.current = true;
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [keys, searchParams]);

    // The trust ledger: what is verified, what is only documented.
    useEffect(() => {
        const read = () => {
            try {
                const rows = capabilityTrustService
                    .list()
                    .slice(0, 12)
                    .map((r) => ({ id: r.id, trust: r.trust, stale: r.stale }));
                setTrustRows(rows);
            } catch {
                setTrustRows([]);
            }
        };
        read();
        const unsub = eventBus.on(EVENTS.CAPABILITY_TRUST_CHANGED, read);
        return () => {
            unsub();
        };
    }, []);

    // The diary: what the assistant learned recently.
    const diaryRows = useAssistantStore((s) => s.diary);
    const self = useAssistantStore((s) => s.self);
    const refreshSelf = useAssistantStore((s) => s.refreshSelf);

    useEffect(() => {
        refreshSelf();
    }, [refreshSelf]);

    useEffect(() => {
        const unsub = eventBus.on(
            EVENTS.ASSISTANT_NAVIGATION,
            (payload?: { id?: string; route?: string }) => {
                if (!payload?.id || !payload.route) return;
                navigate(payload.route);
                assistantNavigationService.confirm(payload.id);
            },
        );
        return () => {
            unsub();
        };
    }, [navigate]);

    const speech = useSpeech({
        onFinalTranscript: (text) => submitRef.current(text),
    });
    const stopSpeaking = speech.stopSpeaking;

    const submit = useCallback(
        (text: string) => {
            const trimmed = text.trim();
            if (!trimmed) return;
            stopSpeaking();
            setInput('');
            const guidance = buildLensGuidance(loadActiveLensIds());
            const veto = buildExceptionVeto();
            const extra = [guidance, veto].filter(Boolean).join('\n\n');
            void send(extra ? `${trimmed}\n\n${extra}` : trimmed);
        },
        [send, stopSpeaking],
    );

    useEffect(() => {
        submitRef.current = submit;
    }, [submit]);

    const checkBrowserConnection = useCallback(async () => {
        const candidate = browserSidecarUrl.trim();
        let parsed: URL;
        try { parsed = new URL(candidate); }
        catch { setBrowserHealth({ ok: false, via: 'sidecar', detail: 'Укажи корректный адрес sidecar.' }); return; }
        if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || parsed.username || parsed.password || parsed.search || parsed.hash) {
            setBrowserHealth({ ok: false, via: 'sidecar', detail: 'Нужен HTTP(S)-адрес без логина, пароля, query и fragment.' });
            return;
        }
        setBrowserChecking(true);
        try {
            localStorage.setItem('browserUse.sidecarUrl', candidate);
            const health = await browserUseService.health();
            setBrowserHealth(health);
        } catch (cause) {
            setBrowserHealth({ ok: false, via: 'sidecar', detail: cause instanceof Error ? cause.message : String(cause) });
        } finally {
            setBrowserChecking(false);
        }
    }, [browserSidecarUrl]);

    const readCurrentBrowserPage = useCallback(() => {
        setShowBrowserControls(false);
        submit('Прочитай текущую страницу в Browser Use. Используй только read-only чтение и кратко сообщи, какая страница открыта и что на ней видно.');
    }, [submit]);



    const lastAssistant = useMemo(
        () => [...messages].reverse().find((m) => m.role === 'assistant' && !m.pending),
        [messages],
    );

    useEffect(() => {
        if (!autoSpeak || !lastAssistant || lastAssistant.id === spokenRef.current) return;
        spokenRef.current = lastAssistant.id;
        speech.speak(lastAssistant.content);
    }, [autoSpeak, lastAssistant, speech]);

    useEffect(() => {
        const node = scrollRef.current;
        if (node) node.scrollTop = node.scrollHeight;
    }, [messages]);

    const faceState: FaceState = speech.speaking
        ? 'speaking'
        : speech.listening
          ? 'listening'
          : busy
            ? 'thinking'
            : error
              ? 'error'
              : 'idle';
    const presenceSnapshots = useSyncExternalStore(
        presenceStore.subscribe,
        presenceStore.getSnapshot,
        presenceStore.getSnapshot,
    );
    const assistantPresence = presenceSnapshots.find(
        (snapshot) => snapshot.agentId === ASSISTANT_AGENT_ID,
    );
    const visualState: PresenceState =
        faceState === 'error'
            ? 'diagnosing'
            : faceState === 'idle' && assistantPresence
              ? assistantPresence.state
              : faceState;

    return (
        <div className="assistant-panel sa-assistant-paper">
            <div className="assistant-keybar">
                <span className="assistant-keybar__label">Ключ</span>
                <select
                    className="assistant-keybar__select"
                    value={keyId ?? ''}
                    onChange={(e) => setKey(e.target.value || null)}
                    disabled={busy}
                    aria-label="Ключ помощника"
                    title="Ключ, через который помощник отвечает"
                >
                    <option value="">Авто — первый активный</option>
                    {keys.map((k) => (
                        <option key={k.id} value={k.id}>
                            {k.label || k.id.slice(0, 8)} · {k.provider} ({k.status})
                        </option>
                    ))}
                </select>
                <span className="assistant-keybar__label">Модель</span>
                <AssistantModelSelect
                    keys={keys}
                    keyId={keyId}
                    modelId={modelId}
                    onModelChange={setModel}
                    disabled={busy}
                    ariaLabel="Модель помощника"
                />
            </div>
            <header className="assistant-head">
                <AssistantFace state={visualState} faceStyle={faceStyle} />
                <div className="assistant-head__text">
                    <h1>Помощник проекта</h1>
                    <p>
                        {faceState === 'listening'
                            ? 'Слушаю…'
                            : faceState === 'thinking'
                              ? 'Думаю и проверяю по коду…'
                              : faceState === 'speaking'
                                ? 'Отвечаю вслух'
                                : faceState === 'error'
                                  ? 'Не получилось — причина ниже'
                                  : 'Спросите про систему — отвечу по факту, а не по догадке'}
                    </p>
                    {self && (
                        <p
                            className="assistant-self"
                            title={`preset ${self.preset}${
                                self.denials > 0 ? `, ${self.denials} отказов подряд` : ''
                            }`}
                        >
                            агент <code>{self.id}</code> · {self.status} · {self.mode}
                        </p>
                    )}
                </div>
                <div className="assistant-head__controls">
                    <label>
                        Лицо
                        <select aria-label="Лицо ассистента" value={faceStyle}
                            onChange={(e) => setFaceStyle(e.target.value as AssistantFaceStyle)}>
                            <option value="classic">Classic</option>
                            <option value="robot">Robot</option>
                            <option value="orb">Orb</option>
                            <option value="muse">Muse</option>
                            <option value="anthropic">Anthropic</option>
                        </select>
                    </label>
                    <button
                        className={`assistant-icon-btn${speech.supported ? '' : ' is-disabled'}`}
                        onClick={speech.toggleListening}
                        disabled={!speech.supported}
                        aria-label={speech.listening ? 'Остановить запись' : 'Говорить'}
                        title={
                            speech.supported
                                ? 'Голосовой ввод (браузер)'
                                : 'Голосовой ввод не поддерживается'
                        }
                    >
                        {speech.listening ? <Mic size={18} /> : <MicOff size={18} />}
                    </button>
                    {speech.speaking && (
                        <button
                            className="assistant-icon-btn is-active"
                            onClick={speech.stopSpeaking}
                            aria-label="Остановить озвучку"
                            title="Остановить озвучку"
                        >
                            <Square size={16} />
                        </button>
                    )}
                    <button
                        className="assistant-icon-btn"
                        onClick={() => {
                            if (autoSpeak) {
                                speech.stopSpeaking();
                                setAutoSpeak(false);
                            } else {
                                setAutoSpeak(true);
                            }
                        }}
                        aria-label={autoSpeak ? 'Отключить озвучку' : 'Включить озвучку'}
                        title={autoSpeak ? 'Озвучка включена' : 'Озвучка выключена'}
                    >
                        {autoSpeak ? <Volume2 size={18} /> : <VolumeX size={18} />}
                    </button>
                    {busy && (
                        <button
                            className="assistant-icon-btn is-active"
                            onClick={cancel}
                            aria-label="Остановить генерацию"
                            title="Остановить генерацию"
                        >
                            <Square size={16} />
                        </button>
                    )}
                    <button
                        className="assistant-icon-btn"
                        onClick={() => setShowHistory((v) => !v)}
                        aria-label="История диалогов"
                        title="История диалогов"
                    >
                        <History size={18} />
                    </button>
                    <button
                        className="assistant-icon-btn assistant-browser-toggle"
                        onClick={() => setShowBrowserControls((value) => !value)}
                        aria-label="Browser Use"
                        aria-expanded={showBrowserControls}
                        title={browserHealth?.ok ? 'Browser Use подключён' : 'Открыть управление Browser Use'}
                    >
                        <Globe size={18} />
                        <span>Browser Use</span>
                    </button>
                    <button
                        className="assistant-icon-btn"
                        onClick={() => void newSession()}
                        aria-label="Новый диалог"
                        title="Новый диалог"
                    >
                        <Plus size={18} />
                    </button>
                    <button
                        className="assistant-icon-btn"
                        onClick={clear}
                        disabled={messages.length === 0}
                        aria-label="Очистить диалог"
                        title="Очистить диалог"
                    >
                        <Trash2 size={18} />
                    </button>
                </div>
            </header>

            {showBrowserControls && (
                <section
                    className="assistant-browser-controls"
                    aria-label="Управление Browser Use"
                    style={{ padding: 12, margin: '8px 0', border: '1px solid var(--border)', borderRadius: 10, background: 'var(--bg-panel)' }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                        <strong style={{ display: 'flex', alignItems: 'center', gap: 7 }}><Globe size={16} /> Browser Use</strong>
                        <span role="status" aria-live="polite" style={{ fontSize: 12, color: browserHealth?.ok ? 'var(--success, #16803c)' : 'var(--text-muted, #777)' }}>
                            {browserChecking ? 'Проверка…' : browserHealth?.ok ? 'Подключён · ' + browserHealth.via : browserHealth ? 'Нет соединения · ' + (browserHealth.detail || 'ошибка') : 'Не проверено'}
                        </span>
                    </div>
                    <label style={{ display: 'block', marginTop: 10, fontSize: 12, color: 'var(--text-muted, #777)' }} htmlFor="assistant-browser-sidecar-url">Адрес Browser Use sidecar</label>
                    <input
                        id="assistant-browser-sidecar-url"
                        value={browserSidecarUrl}
                        onChange={(event) => { setBrowserSidecarUrl(event.target.value); setBrowserHealth(null); }}
                        placeholder="http://localhost:3100/execute"
                        spellCheck={false}
                        style={{ width: '100%', boxSizing: 'border-box', marginTop: 4, padding: '9px 10px', border: '1px solid var(--border)', borderRadius: 7, background: 'var(--bg-panel)', color: 'var(--text-main)' }}
                    />
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                        <button type="button" className="assistant-icon-btn" onClick={() => void checkBrowserConnection()} disabled={browserChecking} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, width: 'auto', padding: '7px 10px' }}>
                            <RefreshCw size={14} /> {browserChecking ? 'Проверяю…' : 'Сохранить и проверить'}
                        </button>
                        <button type="button" className="assistant-icon-btn" onClick={readCurrentBrowserPage} disabled={!browserHealth?.ok || busy} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, width: 'auto', padding: '7px 10px' }}>
                            <Globe size={14} /> Прочитать текущую страницу
                        </button>
                    </div>
                    <p style={{ margin: '9px 0 0', fontSize: 12, color: 'var(--text-muted, #777)' }}>
                        Чтение страницы не меняет её. Переходы по ссылкам и заполнение полей выполняются Assistant отдельно и требуют подтверждения каждого действия.
                    </p>
                </section>
            )}

            {showHistory && (
                <div className="assistant-history">
                    <span className="assistant-history__label">История:</span>
                    <select
                        value={sessionId ?? ''}
                        onChange={(e) => e.target.value && void loadSession(e.target.value)}
                        aria-label="История диалогов"
                    >
                        <option value="">— выбрать диалог —</option>
                        {sessionList.map((s) => (
                            <option key={s.id} value={s.id}>
                                {s.title}
                            </option>
                        ))}
                    </select>
                    {sessionId && (
                        <button
                            className="assistant-icon-btn"
                            onClick={() => void deleteSession(sessionId)}
                            aria-label="Удалить текущий диалог"
                            title="Удалить текущий диалог"
                        >
                            <Trash2 size={14} />
                        </button>
                    )}
                </div>
            )}

            <div className="assistant-thread" ref={scrollRef}>
                {messages.length === 0 && (
                    <div className="assistant-empty" role="region" aria-label="Начало диалога">
                        <div className="sa-assistant-empty-mark" aria-hidden="true"><BookOpen size={22} /></div>
                        <p>Я знаю этот проект: панели, роуты, компоненты, тесты и статьи.</p>
                        <p>
                            Могу открыть панель, создать агента, проверить ключи, найти решение в
                            памяти. Изменения — только с вашего подтверждения.
                        </p>
                        <div className="assistant-suggestions">
                            {SUGGESTIONS.map((s) => (
                                <button key={s} onClick={() => submit(s)}>
                                    {s}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {messages.map((m) => (
                    <article
                        key={m.id}
                        className={`assistant-msg assistant-msg--${m.role}${
                            m.pending ? ' is-pending' : ''
                        }`}
                    >
                        {m.role === 'assistant' && <ActionChips actions={m.actions} />}
                        <div className="assistant-msg__body">
                            {m.browserActivity && m.browserActivity.length > 0 && (
                                <details className="assistant-browser-activity" style={{ margin: '8px 0', fontSize: 12 }}>
                                    <summary style={{ cursor: 'pointer', opacity: 0.8 }}>
                                        Действия браузера · {m.browserActivity.length}
                                    </summary>
                                    <ol style={{ margin: '6px 0 6px 18px', padding: 0 }}>
                                        {m.browserActivity.map((step) => (
                                            <li key={step.index} style={{ margin: '3px 0' }}>
                                                {step.label}
                                                {step.origin && (
                                                    <span style={{ opacity: 0.7 }}> · {step.origin}</span>
                                                )}
                                            </li>
                                        ))}
                                    </ol>
                                </details>
                            )}
                            {m.browserPreview && (
                                <figure className="assistant-browser-preview" style={{ margin: '12px 0', maxWidth: '100%' }}>
                                    <img
                                        src={m.browserPreview.dataUrl}
                                        alt={m.browserPreview.alt ?? 'Скриншот браузера'}
                                        loading="lazy"
                                        style={{ display: 'block', maxWidth: '100%', maxHeight: 480, objectFit: 'contain', borderRadius: 8, border: '1px solid var(--border-color, #888)' }}
                                    />
                                    <figcaption style={{ fontSize: 12, opacity: 0.7, marginTop: 4 }}>Последний скриншот браузера</figcaption>
                                </figure>
                            )}
                            {m.content ? (
                                m.role === 'assistant' ? (
                                    <MarkdownRenderer content={m.content} isStreaming={m.pending} />
                                ) : (
                                    <span style={{ whiteSpace: 'pre-wrap' }}>{m.content}</span>
                                )
                            ) : m.pending ? (
                                <span className="assistant-typing">
                                    <Loader2 size={14} className="assistant-spin" />
                                    работаю…
                                </span>
                            ) : null}
                        </div>
                    </article>
                ))}
            </div>

            {error && <div className="assistant-error">Ошибка: {error}</div>}

            {diaryRows.length > 0 && (
                <div className="assistant-diary">
                    <BookOpen size={14} />
                    <span>Дневник:</span>
                    {diaryRows.map((d) => (
                        <span key={d.id} className="assistant-diary__entry" title={d.text}>
                            {d.kind}: {d.text.slice(0, 48)}
                            {d.text.length > 48 ? '…' : ''}
                        </span>
                    ))}
                </div>
            )}

            {trustRows.length > 0 && (
                <div className="assistant-trust">
                    <ShieldCheck size={14} />
                    <span>Возможности:</span>
                    {trustRows.map((r) => (
                        <span
                            key={r.id}
                            className={`assistant-trust__badge assistant-trust__badge--${r.trust}${
                                r.stale ? ' is-stale' : ''
                            }`}
                            title={r.id}
                        >
                            {r.id.replace(/^(action|panel):/, '')} · {r.trust}
                        </span>
                    ))}
                </div>
            )}

            <form
                className="assistant-input"
                onSubmit={(e) => {
                    e.preventDefault();
                    submit(input);
                }}
            >
                <input
                    value={speech.interim || input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder={
                        speech.listening
                            ? 'Говорите…'
                            : 'Спросите про проект или попросите действие'
                    }
                    aria-label="Вопрос помощнику"
                    disabled={busy}
                />
                <button
                    type="submit"
                    className="assistant-send"
                    disabled={busy || !input.trim()}
                    aria-label="Отправить"
                >
                    {busy ? <Loader2 size={18} className="assistant-spin" /> : <Send size={18} />}
                </button>
            </form>
        </div>
    );
};

export default AssistantPanel;
