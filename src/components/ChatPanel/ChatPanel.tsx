import { storageAdapter, settingsService, orchestrator, keyService, eventBus, EVENTS } from '../../kernel/instances';
import { resolveAgentIdentity } from '../../kernel/services/agent-identity';
import React, { useState, useEffect, useRef, useCallback } from 'react';

import { X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useSearchParams } from 'react-router-dom';
import { useKeyList, refreshKeyStore } from '../../stores/useKeyStore';
import { useChatStore } from '../../stores/useChatStore';
import { seedChatDemo } from '../../kernel/services/chat-demo-seed';
import { resolveSessionStore } from '../../stores/chat/store-helpers';
import { useUiPreferences } from '../../stores/uiPreferencesStore';
import MessageSearchPanel from '../MessageSearchPanel';
import { useTranslation } from '../../i18n/useTranslation';
import { buildLensGuidance } from '../LensesPanel/lens-guidance';
import { loadActiveLensIds } from '../LensesPanel/lens-stack-store';
import { buildExceptionVeto } from '../ExceptionsPanel/exception-veto';
import ChatSidebar from './ChatSidebar';
import ChatInputArea from './ChatInputArea';
import ChatHeader from './ChatHeader';
import ChatSystemPromptSection from './ChatSystemPromptSection';
import ChatSearchBar from './ChatSearchBar';
import ChatMessagesSection from './ChatMessagesSection';
import ChatStatusToast from './ChatStatusToast';
import ChatDiagnosticsBlock from './ChatDiagnosticsBlock';
import ChatExportOverlay from './ChatExportOverlay';

import { iconBtnMuted } from '../../styles/common';
import { DEFAULT_MODELS } from './chat-panel-utils';
import { markModelsRefreshed, shouldRefreshModels } from './models-refresh-cache';

const ChatPanel: React.FC = () => {
    const { activeKeys } = useKeyList();
    const activeKeysRef = useRef(activeKeys);
    useEffect(() => {
        activeKeysRef.current = activeKeys;
    }, [activeKeys]);

    // Авто-discover моделей: ключи без списка или с устаревшим списком
    // обновляются не чаще одного раза в сутки на ключ.
    const modelsRefreshRequestedRef = useRef<Set<string>>(new Set());
    useEffect(() => {
        const stale = activeKeys.filter(
            (k) =>
                !k.availableModels ||
                k.availableModels.length === 0 ||
                shouldRefreshModels(k.id, k.createdAt),
        );
        const fresh = stale.filter((k) => !modelsRefreshRequestedRef.current.has(k.id));
        if (fresh.length === 0) return;
        for (const k of fresh) modelsRefreshRequestedRef.current.add(k.id);
        const timer = setTimeout(() => {
            void Promise.allSettled(fresh.map((k) => keyService.refreshModels(k.id))).then(() => {
                for (const k of fresh) markModelsRefreshed(k.id);
                refreshKeyStore();
            });
        }, 1500);
        return () => clearTimeout(timer);
    }, [activeKeys]);
    const sendMessage = useChatStore((s) => s.sendMessage);
    const activeSessionId = useChatStore((s) => s.activeSessionId);
    const setActiveSessionId = useChatStore((s) => s.setActiveSessionId);
    const setSessions = useChatStore((s) => s.setSessions);
    const createSession = useChatStore((s) => s.createSession);
    const forkSession = useChatStore((s) => s.forkSession);
    const editEntry = useChatStore((s) => s.editEntry);
    const getSessionConfig = useChatStore((s) => s.getSessionConfig);
    const switchModel = useChatStore((s) => s.switchModel);
    const switchKey = useChatStore((s) => s.switchKey);
    const setAgent = useChatStore((s) => s.setAgent);
    const setModelForKey = useChatStore((s) => s.setModelForKey);
    const currentAgentId = useChatStore(
        (s) => s.sessions.find((x) => x.id === s.activeSessionId)?.currentAgentId ?? null,
    );
    // T2: global default key/model for new chats (per-chat override persists on session)
    const globalDefaults = (() => {
        try {
            const s = settingsService.getSettings();
            return {
                provider: s.chatDefaultProvider || '',
                model: s.chatDefaultModel || '',
                keyId: s.chatDefaultKeyId || '',
            };
        } catch {
            return { provider: '', model: '', keyId: '' };
        }
    })();
    const systemPrompt = useChatStore((s) => s.systemPrompt);
    const setSystemPrompt = useChatStore((s) => s.setSystemPrompt);
    const isSending = useChatStore((s) => s.activeRequestIds.size > 0);
    // H-10: the deep-link effect below only needs session ids — subscribing to
    // the full array re-rendered the panel on every chunk set; join keeps it stable.
    const sessionIds = useChatStore((s) => s.sessions.map((x) => x.id).join('\n'));
    const isLoaded = useChatStore((s) => s.isLoaded);
    const [searchParams, setSearchParams] = useSearchParams();
    const [, setTopologyRevision] = useState(0);
    useEffect(() => eventBus.on(EVENTS.SYSTEM_TOPOLOGY_MOUNTED, () => {
        setTopologyRevision((revision) => revision + 1);
    }), []);
    // FIX(chat-deep-link): honor ?session=<id> from chat-sessions/session-hub "Open in Chat".
    // Previously the param was ignored and hydration always selected most-recent.
    // Unknown ids are ignored; the param is cleared after handling.
    useEffect(() => {
        if (!isLoaded) return;
        const sid = searchParams.get('session');
        if (!sid) return;
        if (sid !== activeSessionId && sessionIds.split('\n').includes(sid)) {
            setActiveSessionId(sid);
        }
        setSearchParams({}, { replace: true });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [searchParams, isLoaded, sessionIds]);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const defaultKeyFor = useCallback(
        () => {
            if (globalDefaults.keyId) {
                const k = activeKeys.find((x) => x.id === globalDefaults.keyId);
                if (k) return k;
            }
            if (globalDefaults.provider) {
                const k = activeKeys.find(
                    (x) => x.provider.toLowerCase() === globalDefaults.provider.toLowerCase(),
                );
                if (k) return k;
            }
            return activeKeys[0];
        },
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [activeKeys],
    );
    const defaultModelFor = useCallback(
        (key?: { availableModels?: string[]; provider: string }) => {
            if (!key) return '';
            if (globalDefaults.model) return globalDefaults.model;
            return key.availableModels?.[0] || DEFAULT_MODELS[key.provider] || '';
        },
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [],
    );
    const [selectedModelPerKey, setSelectedModelPerKey] = useState<Record<string, string>>({});
    const [selectedKeys, setSelectedKeys] = useState<string[]>(() => {
        const k = defaultKeyFor();
        return k ? [k.id] : [];
    });
    const lastAutoSelectRef = useRef<string[]>([]);
    const [selectedModel, setSelectedModel] = useState<string>(() =>
        defaultModelFor(defaultKeyFor()),
    );
    useEffect(() => {
        if (activeKeys.length === 0) return;
        const activeIds = new Set(activeKeys.map((k) => k.id));
        if (
            lastAutoSelectRef.current.length > 0 &&
            lastAutoSelectRef.current.some((id) => activeIds.has(id))
        ) {
            return;
        }
        const k = defaultKeyFor();
        if (!k) return;
        lastAutoSelectRef.current = [k.id];
        if (selectedKeys.length > 0) return;
        setSelectedKeys(lastAutoSelectRef.current);
        setSelectedModel(defaultModelFor(k));
    }, [activeKeys]); // eslint-disable-line react-hooks/exhaustive-deps
    // T2: restore per-chat override on session switch
    useEffect(() => {
        if (!activeSessionId) return;
        const cfg = getSessionConfig();
        if (!cfg) return;
        if (cfg.keyId) {
            setSelectedKeys([cfg.keyId]);
            if (cfg.model) {
                setSelectedModel(cfg.model);
                setSelectedModelPerKey({ [cfg.keyId]: cfg.model });
            }
        } else if (cfg.model) {
            setSelectedModel(cfg.model);
        }
        if (cfg.modelsByKey && Object.keys(cfg.modelsByKey).length > 0) {
            setSelectedModelPerKey((prev) => ({ ...prev, ...cfg.modelsByKey }));
        }
        // restore agent selection for Poe-style continuation
        // (agent is continuation state, not identity)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeSessionId]);

    // Model Explorer deep-link: ?model=<id>&keyId=<id>&provider=<catalog-id>
    // opens chat with the chosen model pinned to the chosen key.
    useEffect(() => {
        if (!isLoaded) return;
        const urlModel = searchParams.get('model');
        const urlKeyId = searchParams.get('keyId');
        const urlProvider = searchParams.get('provider');
        if (!urlModel && !urlKeyId) return;
        try {
            const targetKey = urlKeyId ? activeKeys.find((k) => k.id === urlKeyId) : undefined;
            if (targetKey) {
                setSelectedKeys([targetKey.id]);
                void switchKey(targetKey.id).catch(() => {});
                if (urlModel) {
                    setSelectedModel(urlModel);
                    setSelectedModelPerKey({ [targetKey.id]: urlModel });
                    void setModelForKey(targetKey.id, urlModel).catch(() => {});
                    if (urlProvider) {
                        void switchModel(urlProvider, urlModel).catch(() => {});
                    }
                }
            } else if (urlModel) {
                setSelectedModel(urlModel);
            }
        } catch {
            /* best-effort: ignore malformed deep-link */
        }
        setSearchParams({}, { replace: true });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [searchParams, isLoaded]);

    // B.3: auto-discover models for keys that have no cached availableModels
    // Temporarily disabled — discovery is on-demand via KeyTable; auto-spam
    // on every activeKeys ref change was suspected to block UI.
    // Manual refresh via Settings > Keys > Refresh still works, and
    // DEFAULT_MODELS fallback ensures Chat remains usable without discovery.
    // Re-enable with debounced single-shot if needed.

    const { t } = useTranslation();
    // 7.9: view prefs survive navigation via persisted ui store (keys and
    // model already restore from global defaults + per-chat overrides).
    const showSidebar = useUiPreferences((s) => s.chatShowSidebar);
    const setShowSidebar = useUiPreferences((s) => s.setChatShowSidebar);
    const displayMode = useUiPreferences((s) => s.chatDisplayMode);
    const setDisplayMode = useUiPreferences((s) => s.setChatDisplayMode);
    const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
    const [editingText, setEditingText] = useState('');
    const [isSplitView, setIsSplitView] = useState(
        () => storageAdapter.getItem('chat-split-view') === 'true',
    );
    const [showSearch, setShowSearch] = useState(false);
    const [showExportOverlay, setShowExportOverlay] = useState(false);
    const [systemPromptDraft, setSystemPromptDraft] = useState(systemPrompt);

    const autoExpandedGroupRef = useRef(false);
    const [showSystemPromptInput, setShowSystemPromptInput] = useState(false);
    const [statusMessage, setStatusMessage] = useState<{
        text: string;
        type: 'success' | 'error' | 'info';
    } | null>(null);
    const statusTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(
        () => () => {
            if (statusTimeoutRef.current) clearTimeout(statusTimeoutRef.current);
        },
        [],
    );
    const sidebarWidth = 280;
    const sidebarRef = useRef<HTMLDivElement>(null);
    const [showSearchWithinChat, setShowSearchWithinChat] = useState(false);
    const [searchWithinQuery, setSearchWithinQuery] = useState('');
    const [searchWithinResults, setSearchWithinResults] = useState<number[]>([]);
    const [searchWithinIndex, setSearchWithinIndex] = useState(0);

    const showStatus = useCallback((text: string, type: 'success' | 'error' | 'info' = 'info') => {
        setStatusMessage({ text, type });
        if (statusTimeoutRef.current) clearTimeout(statusTimeoutRef.current);
        statusTimeoutRef.current = setTimeout(() => setStatusMessage(null), 3000);
    }, []);

    useEffect(() => {
        storageAdapter.setItem('chat-split-view', String(isSplitView));
    }, [isSplitView]);

    const messagesContainerRef = useRef<HTMLDivElement>(null);
    const userScrolledUpRef = useRef(false);

    const handleScroll = useCallback(() => {
        const el = messagesContainerRef.current;
        if (!el) return;
        const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
        userScrolledUpRef.current = distFromBottom > 100;
    }, []);

    const buildTargets = useCallback(() => {
        const cfg = getSessionConfig();
        const ids = selectedKeys.length > 0 ? selectedKeys : cfg?.keyId ? [cfg.keyId] : [];
        const targets: Array<{
            provider: string;
            model: string;
            keyId?: string;
            agentId?: string;
        }> = [];
        for (const id of ids) {
            const key = activeKeys.find((k) => k.id === id);
            const provider = key?.provider ?? cfg?.provider ?? 'auto';
            const model =
                selectedModelPerKey[id] ||
                selectedModel ||
                cfg?.model ||
                defaultModelFor(key) ||
                '';
            if (!model) continue;
            targets.push({
                provider,
                model,
                keyId: id,
                ...(currentAgentId ? { agentId: currentAgentId } : {}),
            });
        }
        return targets;
    }, [
        activeKeys,
        currentAgentId,
        defaultModelFor,
        getSessionConfig,
        selectedKeys,
        selectedModel,
        selectedModelPerKey,
    ]);

    const handleSend = useCallback(
        (text: string) => {
            // M-07: return the promise so the input can restore text on failure.
            const guidance = buildLensGuidance(loadActiveLensIds());
            const veto = buildExceptionVeto();
            const extra = [guidance, veto].filter(Boolean).join('\n\n');
            const finalText = extra ? `${text}\n\n${extra}` : text;
            const targets = buildTargets();
            if (targets.length === 0) {
                showStatus('Нет доступных ключей/моделей для отправки', 'error');
                return Promise.resolve();
            }
            return sendMessage(targets, finalText);
        },
        [buildTargets, sendMessage, showStatus],
    );

    const handleStartEdit = useCallback((id: string, text: string) => {
        setEditingEntryId(id);
        setEditingText(text);
    }, []);

    const handleCancelEdit = useCallback(() => {
        setEditingEntryId(null);
        setEditingText('');
    }, []);

    const handleSaveEdit = useCallback(() => {
        if (editingEntryId && editingText.trim()) {
            editEntry(editingEntryId, editingText);
        }
        setEditingEntryId(null);
        setEditingText('');
    }, [editingEntryId, editingText, editEntry]);

    const activeSessionTitle = useChatStore(
        (s) => s.sessions.find((x) => x.id === s.activeSessionId)?.title ?? '',
    );
    const activeHistoryLen = useChatStore(
        (s) => s.sessions.find((x) => x.id === s.activeSessionId)?.history?.length ?? 0,
    );

    const handleFork = useCallback(
        (entryId: string) => {
            forkSession(entryId);
            showStatus(t('chat.forked'));
        },
        [forkSession, showStatus, t],
    );

    const handleRegenerate = useCallback(
        (entryId: string) => {
            const entry = useChatStore
                .getState()
                .sessions.find((s) => s.id === useChatStore.getState().activeSessionId)
                ?.history?.find((e) => e.id === entryId);
            const originalText = entry?.text || '';
            const guidance = buildLensGuidance(loadActiveLensIds());
            const veto = buildExceptionVeto();
            const extra = [guidance, veto].filter(Boolean).join('\n\n');
            const targets = buildTargets();
            if (targets.length === 0) {
                showStatus('Нет доступных ключей/моделей для отправки', 'error');
                return;
            }
            sendMessage(targets, extra ? `${originalText}\n\n${extra}` : originalText);
        },
        [buildTargets, sendMessage, showStatus],
    );

    const activeConfig = activeSessionId ? getSessionConfig() : undefined;
    const activeModel = activeConfig?.model || selectedModel;

    // Единая диагностика: последняя ошибка в активной сессии.
    const lastChatError = useChatStore((s) => {
        const session = s.sessions.find((x) => x.id === s.activeSessionId);
        if (!session) return null;
        for (let i = session.history.length - 1; i >= 0; i--) {
            const entry = session.history[i]!;
            for (let j = entry.responses.length - 1; j >= 0; j--) {
                const r = entry.responses[j]!;
                if (r.status === 'error' || r.status === 'timeout') {
                    return {
                        message: r.error ?? `${r.status}`,
                        requestId: r.requestId,
                        status: r.status,
                    };
                }
            }
        }
        return null;
    });

    const handleNewChat = useCallback(async () => {
        try {
            const newId = await createSession();
            setActiveSessionId(newId);
            setEditingEntryId(null);
            setShowSidebar(true);
            autoExpandedGroupRef.current = true;
        } catch (e) {
            // Surface instead of swallowing: a dead button is worse than an error.
            showStatus(
                `Failed to create chat: ${e instanceof Error ? e.message : String(e)}`.slice(
                    0,
                    200,
                ),
                'error',
            );
        }
    }, [createSession, setActiveSessionId, setShowSidebar, showStatus]);

    const handleSidebarSessionClick = useCallback(
        (id: string) => {
            setActiveSessionId(id);
            setShowSidebar(false);
        },
        [setActiveSessionId, setShowSidebar],
    );

    const handleSeedDemo = useCallback(async () => {
        const store = resolveSessionStore();
        if (!store) return;
        const id = await seedChatDemo(store);
        const session = await store.getSession(id);
        if (session) {
            setSessions((prev) => [session, ...prev.filter((s) => s.id !== id)]);
            setActiveSessionId(id);
            setShowSidebar(false);
        }
    }, [setSessions, setActiveSessionId, setShowSidebar]);

    useEffect(() => {
        const timer = setTimeout(() => {
            const currentHistory = useChatStore
                .getState()
                .sessions.find((s) => s.id === useChatStore.getState().activeSessionId)?.history;
            if (!searchWithinQuery.trim() || !currentHistory || currentHistory.length === 0) {
                setSearchWithinResults([]);
                return;
            }
            const q = searchWithinQuery.toLowerCase();
            const indices: number[] = [];
            currentHistory.forEach((entry, idx) => {
                const textMatch = entry.text.toLowerCase().includes(q);
                const responseMatch = (entry.responses ?? []).some(
                    (r) => r.content && r.content.toLowerCase().includes(q),
                );
                if (textMatch || responseMatch) indices.push(idx);
            });
            setSearchWithinResults(indices);
            setSearchWithinIndex(0);
        }, 200);
        return () => clearTimeout(timer);
    }, [searchWithinQuery, activeHistoryLen]);

    return (
        <div style={{ display: 'flex', height: '100%', position: 'relative' }}>
            <ChatSidebar
                showSidebar={showSidebar}
                sidebarWidth={sidebarWidth}
                sidebarRef={sidebarRef}
                onNewChat={handleNewChat}
                onSeedDemo={handleSeedDemo}
                onSessionClick={handleSidebarSessionClick}
            />

            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                <ChatHeader
                    showSidebar={showSidebar}
                    onToggleSidebar={() => setShowSidebar(!showSidebar)}
                    activeSessionTitle={activeSessionTitle}
                    activeModel={activeModel}
                    onSearchClick={() => setShowSearch(true)}
                    onToggleSearchWithinChat={() => {
                        setShowSearchWithinChat(!showSearchWithinChat);
                        setSearchWithinQuery('');
                    }}
                    displayMode={displayMode}
                    onToggleDisplayMode={() =>
                        setDisplayMode(displayMode === 'standard' ? 'technical' : 'standard')
                    }
                    isSplitView={isSplitView}
                    onToggleSplitView={() => {
                        setIsSplitView(!isSplitView);
                        showStatus(
                            isSplitView
                                ? t('chat.split_view_disabled')
                                : t('chat.split_view_enabled'),
                            'info',
                        );
                    }}
                    showSystemPromptInput={showSystemPromptInput}
                    onToggleSystemPrompt={() => setShowSystemPromptInput(!showSystemPromptInput)}
                    onExportClick={() => setShowExportOverlay(true)}
                    t={t}
                />

                {showSystemPromptInput && (
                    <ChatSystemPromptSection
                        value={systemPromptDraft}
                        onChange={setSystemPromptDraft}
                        onSave={() => {
                            setSystemPrompt(systemPromptDraft);
                            showStatus(t('chat.system_prompt_saved'), 'success');
                        }}
                        onClear={() => {
                            setSystemPrompt('');
                            setSystemPromptDraft('');
                            showStatus(t('chat.system_prompt_cleared'), 'info');
                        }}
                        t={t}
                    />
                )}

                {showSearchWithinChat && (
                    <ChatSearchBar
                        value={searchWithinQuery}
                        onChange={setSearchWithinQuery}
                        resultCount={searchWithinResults.length}
                        currentIndex={searchWithinIndex}
                        onPrev={() => setSearchWithinIndex((i) => Math.max(0, i - 1))}
                        onNext={() =>
                            setSearchWithinIndex((i) =>
                                Math.min(searchWithinResults.length - 1, i + 1),
                            )
                        }
                        onClose={() => {
                            setSearchWithinQuery('');
                            setSearchWithinResults([]);
                        }}
                        t={t}
                    />
                )}

                <ChatMessagesSection
                    editingEntryId={editingEntryId}
                    editingText={editingText}
                    isSplitView={isSplitView}
                    displayMode={displayMode}
                    onStartEdit={handleStartEdit}
                    onCancelEdit={handleCancelEdit}
                    onSaveEdit={handleSaveEdit}
                    onSetEditText={setEditingText}
                    onFork={handleFork}
                    onRegenerate={handleRegenerate}
                    searchWithinResults={searchWithinResults}
                    searchWithinIndex={searchWithinIndex}
                    messagesContainerRef={messagesContainerRef}
                    onScroll={handleScroll}
                    messagesEndRef={messagesEndRef}
                />

                {/* FIX(chat-agent): optional Agent attach — Poe-style continuation state (above input, always clickable) */}
                <div
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '6px 12px',
                        borderTop: '1px solid rgba(255,255,255,0.06)',
                        borderBottom: '1px solid rgba(255,255,255,0.06)',
                        background: 'rgba(255,255,255,0.02)',
                    }}
                >
                    <span style={{ fontSize: 11, color: 'var(--slate-500)', whiteSpace: 'nowrap' }}>
                        Agent:
                    </span>
                    <select
                        value={currentAgentId ?? ''}
                        onChange={(e) => {
                            const v = e.target.value || null;
                            void setAgent(v)
                                .then(() =>
                                    showStatus(
                                        v ? `Agent ${resolveAgentIdentity(v).displayName} attached` : 'Agent detached',
                                        'success',
                                    ),
                                )
                                .catch(() => showStatus('Failed to set agent', 'error'));
                        }}
                        style={{
                            flex: 1,
                            padding: '4px 8px',
                            borderRadius: 6,
                            border: 'var(--1px solid var(--border-default))',
                            background: 'var(--bg-elevated)',
                            color: 'var(--slate-200)',
                            fontSize: 12,
                        }}
                    >
                        <option value="">— No agent (direct) —</option>
                        {(
                            orchestrator
                                .getActiveTopology()
                                ?.nodes.filter((n) => n.type === 'agent') ?? []
                        ).map((n) => (
                            <option key={n.id} value={n.id}>
                                {resolveAgentIdentity(n.id).displayName}
                            </option>
                        ))}
                    </select>
                    {currentAgentId && (
                        <button
                            onClick={() =>
                                void setAgent(null)
                                    .then(() => showStatus('Agent detached', 'info'))
                                    .catch(() => showStatus('Failed to detach agent', 'error'))
                            }
                            style={{
                                padding: '4px 8px',
                                borderRadius: 6,
                                border: 'var(--1px solid var(--border-default))',
                                background: 'rgba(255,255,255,0.05)',
                                color: 'var(--slate-400)',
                                fontSize: 11,
                                cursor: 'pointer',
                            }}
                        >
                            Detach
                        </button>
                    )}
                </div>

                <ChatDiagnosticsBlock error={lastChatError} />
                <ChatInputArea
                    selectedKeys={selectedKeys}
                    selectedModel={selectedModel}
                    selectedModelPerKey={selectedModelPerKey}
                    onSend={handleSend}
                    isSending={isSending}
                    onError={(msg) => showStatus(msg, 'error')}
                    onKeysChange={(ids) => {
                        setSelectedKeys(ids);
                        // T2: persist per-chat override (first selected key)
                        const first = ids[0];
                        if (ids.length > 0 && first !== undefined && first !== selectedKeys[0]) {
                            void switchKey(first).catch(() => {
                                showStatus('Failed to persist key override', 'error');
                            });
                        }
                    }}
                    onModelChange={(m) => {
                        setSelectedModel(m);
                        const kid = selectedKeys[0];
                        const provider = activeKeys.find((k) => k.id === kid)?.provider ?? 'auto';
                        void switchModel(provider, m).catch(() => {
                            showStatus('Failed to persist model override', 'error');
                        });
                    }}
                    onSelectedModelsChange={(models) => {
                        setSelectedModelPerKey(models);
                        const kid = selectedKeys[0];
                        const m = kid ? models[kid] : undefined;
                        if (kid && m) {
                            const provider =
                                activeKeys.find((k) => k.id === kid)?.provider ?? 'auto';
                            void switchModel(provider, m).catch(() => {
                                showStatus('Failed to persist model override', 'error');
                            });
                            void setModelForKey(kid, m).catch(() => {
                                showStatus('Failed to persist per-key model', 'error');
                            });
                        }
                    }}
                />
            </div>

            <AnimatePresence>
                {showSearch && (
                    <motion.div
                        initial={{ width: 0, opacity: 0 }}
                        animate={{ width: 320, opacity: 1 }}
                        exit={{ width: 0, opacity: 0 }}
                        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                        style={{
                            overflow: 'hidden',
                            flexShrink: 0,
                            borderLeft: '1px solid var(--border)',
                            background: 'var(--bg-panel)',
                        }}
                    >
                        <div
                            style={{
                                width: 320,
                                display: 'flex',
                                flexDirection: 'column',
                                height: '100%',
                            }}
                        >
                            <div
                                style={{
                                    padding: '1rem',
                                    borderBottom: '1px solid var(--border)',
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                }}
                            >
                                <span style={{ fontWeight: 700, fontSize: '0.85rem' }}>
                                    {t('chat.message_search')}
                                </span>
                                <button
                                    onClick={() => setShowSearch(false)}
                                    style={iconBtnMuted}
                                    aria-label={t('common.close')}
                                >
                                    <X size={16} />
                                </button>
                            </div>
                            <div style={{ flex: 1, overflow: 'auto' }}>
                                <MessageSearchPanel />
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            <ChatStatusToast message={statusMessage?.text ?? null} type={statusMessage?.type} />

            {showExportOverlay && (
                <ChatExportOverlay onClose={() => setShowExportOverlay(false)} t={t} />
            )}
        </div>
    );
};

export default ChatPanel;
