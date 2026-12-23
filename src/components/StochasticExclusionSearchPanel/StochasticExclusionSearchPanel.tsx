import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from '../../i18n/useTranslation';
import { tokens } from '../../styles/tokens';
import { adapterRegistry, keyService, sesSessionService } from '../../kernel/instances';
import type { SesConfig, SesPersistedSession, SesExecutionSettings } from '../../kernel/contracts/ses';
import type { AnalysisDatasetItem, AnalysisDatasetMeta } from '../../kernel/contracts/stochastic-analysis-dataset-port';

const fieldStyle: React.CSSProperties = {
    width: '100%',
    boxSizing: 'border-box',
    padding: '0.55rem 0.65rem',
    background: tokens.surface,
    border: '1px solid ' + tokens.borderDefault,
    borderRadius: 8,
    color: tokens.slate[100],
};
const buttonStyle: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    padding: '0.5rem 0.8rem',
    border: '1px solid ' + tokens.borderDefault,
    borderRadius: 8,
    background: tokens.surfaceAlt,
    color: tokens.slate[100],
    cursor: 'pointer',
    fontWeight: 600,
};
const cardStyle: React.CSSProperties = {
    border: '1px solid ' + tokens.borderDefault,
    borderRadius: 10,
    background: tokens.surface,
    padding: 12,
};

function createSessionId(): string {
    const cryptoApi = globalThis.crypto;
    return cryptoApi?.randomUUID
        ? 'ses-' + cryptoApi.randomUUID()
        : 'ses-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

function formatDate(value: string): string {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

const StochasticExclusionSearchPanel: React.FC = () => {
    const { t } = useTranslation();
    const [sessions, setSessions] = useState<SesPersistedSession[]>([]);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [providers] = useState<string[]>(() =>
        [...new Set(keyService.getKeys()
            .filter((key) => key.status === 'active' && key.key)
            .map((key) => key.provider))].sort(),
    );
    const [provider, setProvider] = useState(() => providers[0] ?? '');
    const [model, setModel] = useState('');
    const [models, setModels] = useState<string[]>([]);
    const [loadingModels, setLoadingModels] = useState(false);
    const [question, setQuestion] = useState('');
    const [targetCount, setTargetCount] = useState(8);
    const [maxAttemptsPerStep, setMaxAttemptsPerStep] = useState(3);
    const [maxTotalAttempts, setMaxTotalAttempts] = useState(24);
    const [maxHistoryItems, setMaxHistoryItems] = useState(8);
    const [minScoreThreshold, setMinScoreThreshold] = useState(0.7);
    const [similarityDuplicateThreshold, setSimilarityDuplicateThreshold] = useState(0.82);
    const [maxTokens, setMaxTokens] = useState(1200);
    const [requestsPerMinute, setRequestsPerMinute] = useState(30);
    const [tokensPerMinute, setTokensPerMinute] = useState(30000);
    const [temperature, setTemperature] = useState(0.7);
    const [topP, setTopP] = useState(0.95);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [error, setError] = useState('');
    const [datasets, setDatasets] = useState<AnalysisDatasetMeta[]>([]);
    const [referenceDatasetId, setReferenceDatasetId] = useState('');
    const [selectedDatasetId, setSelectedDatasetId] = useState('');
    const [datasetItems, setDatasetItems] = useState<AnalysisDatasetItem[]>([]);

    const selected = useMemo(
        () => sessions.find((session) => session.id === selectedId) ?? null,
        [sessions, selectedId],
    );

    const refresh = useCallback(async (preferredId?: string) => {
        try {
            const [nextSessions, nextDatasets] = await Promise.all([
                sesSessionService.listSessions(),
                sesSessionService.listDatasets(),
            ]);
            const ordered = [...nextSessions].sort((a, b) =>
                Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
            );
            setSessions(ordered);
            setDatasets([...nextDatasets]);
            const nextId = preferredId ?? selectedId ?? ordered[0]?.id ?? null;
            if (nextId && ordered.some((session) => session.id === nextId)) setSelectedId(nextId);
            else if (!ordered.length) setSelectedId(null);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        }
    }, [selectedId]);

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            if (!provider) {
                setModels([]);
                setModel('');
                return;
            }
            setLoadingModels(true);
            try {
                const keys = keyService.getKeys().filter(
                    (key) => key.provider === provider && key.status === 'active' && key.key,
                );
                let available = [...new Set(keys.flatMap((key) => key.availableModels ?? []))];
                if (!available.length && keys[0]) {
                    const adapter = adapterRegistry.getAdapter(provider);
                    if (adapter) {
                        try {
                            available = await adapter.getAvailableModels(keys[0].key);
                        } catch {
                            // Keep models already recorded for this provider key.
                        }
                    }
                }
                if (!available.length) {
                    available = [...new Set(keys.flatMap((key) =>
                        [key.model, key.stats.lastModel].filter((value): value is string => Boolean(value)),
                    ))];
                }
                if (!cancelled) {
                    const sorted = available.filter(Boolean).sort();
                    setModels(sorted);
                    setModel((current) => sorted.includes(current) ? current : (sorted[0] ?? ''));
                }
            } catch (cause) {
                if (!cancelled) setError(cause instanceof Error ? cause.message : String(cause));
            } finally {
                if (!cancelled) setLoadingModels(false);
            }
        };
        void load();
        return () => { cancelled = true; };
    }, [provider]);

    useEffect(() => {
        void refresh();
    }, [refresh]);

    useEffect(() => {
        if (selected?.status !== 'running') return;
        const timer = window.setInterval(() => { void refresh(selected.id); }, 1200);
        return () => window.clearInterval(timer);
    }, [selected?.id, selected?.status, refresh]);

    const loadDataset = useCallback(async (datasetId: string) => {
        setSelectedDatasetId(datasetId);
        if (!datasetId) {
            setDatasetItems([]);
            return;
        }
        try {
            const items = await sesSessionService.readDatasetItems(datasetId, { limit: 12 });
            setDatasetItems([...items]);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
            setDatasetItems([]);
        }
    }, []);

    const runOrResume = async (session: SesPersistedSession, resume: boolean) => {
        if (busyId) return;
        setBusyId(session.id);
        setError('');
        setSessions((current) => current.map((item) =>
            item.id === session.id ? { ...item, status: 'running' as const } : item,
        ));
        try {
            if (resume) {
                const currentStep = session.accepted.length + 1;
                const usedForStep = session.attempts.filter((attempt) => attempt.step === currentStep).length;
                await sesSessionService.resumeSession(session.id, {
                    maxAttemptsPerStep: Math.max(maxAttemptsPerStep, session.config.maxAttemptsPerStep, usedForStep + 1),
                    maxTotalAttempts: Math.max(maxTotalAttempts, session.config.maxTotalAttempts, session.totalAttempts + 1),
                });
            } else {
                await sesSessionService.runSession(session.id);
            }
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setBusyId(null);
            await refresh(session.id);
        }
    };

    const handleCreate = async () => {
        if (busyId || !question.trim() || !provider || !model) return;
        setError('');
        const id = createSessionId();
        const config: SesConfig = {
            targetCount,
            maxAttemptsPerStep,
            maxTotalAttempts,
            maxHistoryItems,
            minScoreThreshold,
            similarityDuplicateThreshold,
        };
        const execution: SesExecutionSettings = {
            question: question.trim(),
            provider,
            model,
            maxTokens,
            requestsPerMinute,
            tokensPerMinute,
            temperature,
            topP,
            ...(referenceDatasetId ? { referenceDatasetId } : {}),
        };
        try {
            const created = await sesSessionService.createSession(id, config, execution);
            setQuestion('');
            await refresh(created.id);
            await runOrResume(created, false);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        }
    };

    const handleSubmit = (event: React.FormEvent) => {
        event.preventDefault();
        void handleCreate();
    };

    const handleStop = (sessionId: string) => {
        if (!sesSessionService.stopSession(sessionId)) {
            setError(t('ses.stop_unavailable'));
        }
    };

    const handleRecover = async (session: SesPersistedSession) => {
        if (busyId || !window.confirm(
            'Take over this running session? The previous tab will be fenced from saving results. An in-flight provider request may still finish.',
        )) return;
        setBusyId(session.id);
        setError('');
        try {
            await sesSessionService.recoverStaleSession(
                session.id, session.runLease?.fencingEpoch ?? 0,
            );
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setBusyId(null);
            await refresh(session.id);
        }
    };

    const statusLabel = (status: SesPersistedSession['status']) => t('ses.status.' + status);
    const isBusy = Boolean(busyId);

    return (
        <div style={{ maxWidth: 1180, margin: '0 auto', padding: '1.25rem', color: 'var(--text-main)' }}>
            <header style={{ marginBottom: 18 }}>
                <h1 style={{ margin: 0, fontSize: '1.35rem' }}>{t('ses.title')}</h1>
                <p style={{ color: 'var(--text-muted)', margin: '0.35rem 0 0' }}>{t('ses.subtitle')}</p>
            </header>
            {error && <div role="alert" style={{ marginBottom: 12, color: tokens.error }}>{error}</div>}

            <form onSubmit={handleSubmit} style={{ ...cardStyle, display: 'grid', gap: 12, marginBottom: 18 }}>
                <h2 style={{ margin: 0, fontSize: '1rem' }}>{t('ses.new_session')}</h2>
                <label style={{ display: 'grid', gap: 5 }}>
                    <span>{t('ses.task')}</span>
                    <textarea value={question} onChange={(event) => setQuestion(event.target.value)} rows={3} maxLength={4000} required style={{ ...fieldStyle, resize: 'vertical' }} />
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 10 }}>
                    <label style={{ display: 'grid', gap: 5 }}>
                        <span>{t('stochastic_search.provider')}</span>
                        <select value={provider} onChange={(event) => setProvider(event.target.value)} style={fieldStyle}>
                            {providers.map((item) => <option key={item} value={item}>{item}</option>)}
                        </select>
                    </label>
                    <label style={{ display: 'grid', gap: 5 }}>
                        <span>{t('stochastic_search.model')}</span>
                        <select value={model} onChange={(event) => setModel(event.target.value)} disabled={loadingModels || !models.length} style={fieldStyle}>
                            {models.map((item) => <option key={item} value={item}>{item}</option>)}
                        </select>
                    </label>
                    <label style={{ display: 'grid', gap: 5 }}>
                        <span>{t('ses.reference_dataset')}</span>
                        <select value={referenceDatasetId} onChange={(event) => setReferenceDatasetId(event.target.value)} style={fieldStyle}>
                            <option value="">{t('ses.no_reference_dataset')}</option>
                            {datasets.map((dataset) => <option key={dataset.datasetId} value={dataset.datasetId}>
                                {dataset.sourceKind} · {dataset.title} ({dataset.totalItems})
                            </option>)}
                        </select>
                    </label>
                    <label style={{ display: 'grid', gap: 5 }}>
                        <span>{t('ses.target_count')}</span>
                        <input type="number" min={1} max={200} value={targetCount} onChange={(event) => setTargetCount(Number(event.target.value))} style={fieldStyle} />
                    </label>
                    <label style={{ display: 'grid', gap: 5 }}>
                        <span>{t('ses.max_attempts_per_step')}</span>
                        <input type="number" min={1} max={50} value={maxAttemptsPerStep} onChange={(event) => setMaxAttemptsPerStep(Number(event.target.value))} style={fieldStyle} />
                    </label>
                    <label style={{ display: 'grid', gap: 5 }}>
                        <span>{t('ses.max_total_attempts')}</span>
                        <input type="number" min={1} max={2000} value={maxTotalAttempts} onChange={(event) => setMaxTotalAttempts(Number(event.target.value))} style={fieldStyle} />
                    </label>
                    <label style={{ display: 'grid', gap: 5 }}>
                        <span>{t('ses.max_history_items')}</span>
                        <input type="number" min={1} max={100} value={maxHistoryItems} onChange={(event) => setMaxHistoryItems(Number(event.target.value))} style={fieldStyle} />
                    </label>
                    <label style={{ display: 'grid', gap: 5 }}>
                        <span>{t('ses.min_score')}</span>
                        <input type="number" min={0} max={1} step={0.05} value={minScoreThreshold} onChange={(event) => setMinScoreThreshold(Number(event.target.value))} style={fieldStyle} />
                    </label>
                    <label style={{ display: 'grid', gap: 5 }}>
                        <span>{t('ses.duplicate_threshold')}</span>
                        <input type="number" min={0.01} max={1} step={0.01} value={similarityDuplicateThreshold} onChange={(event) => setSimilarityDuplicateThreshold(Number(event.target.value))} style={fieldStyle} />
                    </label>
                </div>
                <details>
                    <summary style={{ cursor: 'pointer', color: 'var(--text-muted)' }}>{t('ses.advanced_settings')}</summary>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 10, marginTop: 10 }}>
                        <label style={{ display: 'grid', gap: 5 }}>
                            <span>{t('stochastic_search.max_tokens')}</span>
                            <input type="number" min={1} max={32000} value={maxTokens} onChange={(event) => setMaxTokens(Number(event.target.value))} style={fieldStyle} />
                        </label>
                        <label style={{ display: 'grid', gap: 5 }}>
                            <span>{t('stochastic_search.rpm_limit')}</span>
                            <input type="number" min={1} value={requestsPerMinute} onChange={(event) => setRequestsPerMinute(Number(event.target.value))} style={fieldStyle} />
                        </label>
                        <label style={{ display: 'grid', gap: 5 }}>
                            <span>{t('stochastic_search.tpm_limit')}</span>
                            <input type="number" min={1} value={tokensPerMinute} onChange={(event) => setTokensPerMinute(Number(event.target.value))} style={fieldStyle} />
                        </label>
                        <label style={{ display: 'grid', gap: 5 }}>
                            <span>{t('stochastic_search.temperature')}</span>
                            <input type="number" min={0} max={2} step={0.1} value={temperature} onChange={(event) => setTemperature(Number(event.target.value))} style={fieldStyle} />
                        </label>
                        <label style={{ display: 'grid', gap: 5 }}>
                            <span>{t('stochastic_search.top_p')}</span>
                            <input type="number" min={0.01} max={1} step={0.05} value={topP} onChange={(event) => setTopP(Number(event.target.value))} style={fieldStyle} />
                        </label>
                    </div>
                </details>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                    <button type="submit" disabled={isBusy || !question.trim() || !provider || !model || loadingModels} style={{ ...buttonStyle, opacity: isBusy ? 0.6 : 1 }}>
                        {t('ses.create_and_run')}
                    </button>
                    {!providers.length && <span style={{ color: tokens.warning }}>{t('stochastic_search.no_providers')}</span>}
                </div>
            </form>

            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(220px,0.75fr) minmax(0,2fr)', gap: 14 }}>
                <section style={cardStyle}>
                    <h2 style={{ margin: '0 0 10px', fontSize: '1rem' }}>{t('ses.sessions')}</h2>
                    {!sessions.length && <p style={{ color: 'var(--text-muted)' }}>{t('ses.no_sessions')}</p>}
                    <div style={{ display: 'grid', gap: 7 }}>
                        {sessions.map((session) => (
                            <button key={session.id} type="button" onClick={() => setSelectedId(session.id)} style={{
                                ...buttonStyle,
                                display: 'grid',
                                textAlign: 'left',
                                justifyContent: 'stretch',
                                background: session.id === selectedId ? tokens.surfaceAlt : 'transparent',
                                borderColor: session.id === selectedId ? tokens.accent : tokens.borderDefault,
                            }}>
                                <span style={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{session.execution.question.slice(0, 58)}</span>
                                <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                                    {statusLabel(session.status)} · {session.accepted.length}/{session.config.targetCount}
                                </span>
                            </button>
                        ))}
                    </div>
                </section>

                <section style={{ display: 'grid', gap: 12, minWidth: 0 }}>
                    {!selected && <div style={cardStyle}><p style={{ color: 'var(--text-muted)' }}>{t('ses.select_session')}</p></div>}
                    {selected && <>
                        <div style={cardStyle}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                                <div style={{ minWidth: 0 }}>
                                    <h2 style={{ margin: 0, fontSize: '1rem' }}>{selected.execution.question}</h2>
                                    <p style={{ margin: '6px 0 0', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                                        {selected.execution.provider} / {selected.execution.model} · {statusLabel(selected.status)} · {formatDate(selected.updatedAt)}
                                    </p>
                                </div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, alignItems: 'center' }}>
                                    {selected.status === 'running' && (
                                        <>
                                            <button type="button" onClick={() => handleStop(selected.id)} style={buttonStyle}>{t('ses.stop')}</button>
                                            {!busyId && (
                                                <button
                                                    type="button"
                                                    onClick={() => void handleRecover(selected)}
                                                    style={{ ...buttonStyle, borderColor: tokens.warning }}
                                                    title="Explicitly take over a run that was left active by another tab or app reload."
                                                >
                                                    Recover stale run
                                                </button>
                                            )}
                                        </>
                                    )}
                                    {(selected.status === 'created' || selected.status === 'paused' || selected.status === 'failed') && (
                                        <button type="button" disabled={isBusy} onClick={() => void runOrResume(selected, selected.status !== 'created')} style={buttonStyle}>
                                            {selected.status === 'created' ? t('ses.run') : t('ses.resume')}
                                        </button>
                                    )}
                                </div>
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginTop: 12, color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                                <span>{t('ses.accepted')}: <b>{selected.accepted.length}/{selected.config.targetCount}</b></span>
                                <span>{t('ses.attempts')}: <b>{selected.totalAttempts}/{selected.config.maxTotalAttempts}</b></span>
                                <span>{t('ses.duplicates')}: <b>{selected.rejectedDuplicates}</b></span>
                                {selected.stopReason && <span>{t('ses.stop_reason')}: <b>{selected.stopReason}</b></span>}
                            </div>
                            {selected.errorMessage && <p role="alert" style={{ color: tokens.error }}>{selected.errorMessage}</p>}
                            {selected.status === 'running' && <div style={{ marginTop: 12, height: 5, borderRadius: 5, background: tokens.surfaceAlt, overflow: 'hidden' }}>
                                <div style={{ width: Math.min(100, (selected.totalAttempts / selected.config.maxTotalAttempts) * 100) + '%', height: '100%', background: tokens.accent }} />
                            </div>}
                        </div>

                        <div style={cardStyle}>
                            <h3 style={{ margin: '0 0 10px', fontSize: '0.95rem' }}>{t('ses.accepted_history')}</h3>
                            {!selected.accepted.length && <p style={{ color: 'var(--text-muted)' }}>{t('ses.no_accepted_items')}</p>}
                            <div style={{ display: 'grid', gap: 8 }}>
                                {selected.accepted.map((item) => (
                                    <article key={item.id} style={{ padding: 10, borderRadius: 8, background: tokens.surfaceAlt }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                                            <b>{item.step}. {item.summary}</b>
                                            <span style={{ color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{item.score.toFixed(2)}</span>
                                        </div>
                                        <p style={{ margin: '6px 0', whiteSpace: 'pre-wrap', fontSize: '0.85rem' }}>{item.content}</p>
                                        <small style={{ color: 'var(--text-muted)' }}>{formatDate(item.acceptedAt)}</small>
                                    </article>
                                ))}
                            </div>
                        </div>

                        {selected.referenceItems?.length ? (
                            <div style={cardStyle}>
                                <h3 style={{ margin: '0 0 10px', fontSize: '0.95rem' }}>{t('ses.reference_snapshot')}</h3>
                                <div style={{ display: 'grid', gap: 7 }}>
                                    {selected.referenceItems.map((item) => (
                                        <div key={item.sourceKind + ':' + item.itemId} style={{ padding: 9, borderRadius: 8, background: tokens.surfaceAlt, fontSize: '0.82rem' }}>
                                            <b>{item.sourceKind} · {item.status} · {item.itemId}</b>
                                            <p style={{ margin: '5px 0 0', whiteSpace: 'pre-wrap' }}>{item.outputText.slice(0, 900)}</p>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ) : null}
                        <div style={cardStyle}>
                            <h3 style={{ margin: '0 0 10px', fontSize: '0.95rem' }}>{t('ses.attempt_history')}</h3>
                            <div style={{ display: 'grid', gap: 7 }}>
                                {[...selected.attempts].reverse().slice(0, 30).map((attempt) => {
                                    const isError = attempt.rejectionReason?.startsWith('executor_error:') || attempt.rejectionReason?.startsWith('invalid_candidate:') || attempt.rejectionReason?.startsWith('aborted_before');
                                    return (
                                    <div key={attempt.step + ':' + attempt.attempt} style={{ padding: 9, borderRadius: 8, background: tokens.surfaceAlt, fontSize: '0.82rem' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                                            <b>{attempt.step}.{attempt.attempt} · {attempt.candidateSummary || t('ses.no_candidate')}</b>
                                            <span style={{ color: attempt.accepted ? tokens.success : isError ? tokens.error : 'var(--text-muted)' }}>
                                                {attempt.accepted ? t('ses.accepted_label') : isError ? t('ses.error_label') : t('ses.rejected_label')}
                                            </span>
                                        </div>
                                        {attempt.rejectionReason && <p style={{ margin: '5px 0 0', color: 'var(--text-muted)' }}>{attempt.rejectionReason}</p>}
                                    </div>
                                    );
                                })}
                            </div>
                        </div>
                    </>}
                </section>
            </div>

            <section style={{ ...cardStyle, marginTop: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                    <h2 style={{ margin: 0, fontSize: '1rem' }}>{t('ses.datasets')}</h2>
                    <select value={selectedDatasetId} onChange={(event) => void loadDataset(event.target.value)} style={{ ...fieldStyle, maxWidth: 420 }}>
                        <option value="">{t('ses.select_dataset')}</option>
                        {datasets.map((dataset) => <option key={dataset.datasetId} value={dataset.datasetId}>
                            {dataset.sourceKind} · {dataset.title} ({dataset.totalItems})
                        </option>)}
                    </select>
                </div>
                <p style={{ margin: '6px 0 10px', color: 'var(--text-muted)', fontSize: '0.8rem' }}>{t('ses.datasets_read_only_note')}</p>
                {datasetItems.map((item) => (
                    <div key={item.itemId} style={{ padding: '8px 0', borderTop: '1px solid ' + tokens.borderDefault, fontSize: '0.82rem' }}>
                        <b>{item.status}</b> · {item.score === undefined ? '—' : item.score.toFixed(2)} · {item.outputText.slice(0, 240)}
                    </div>
                ))}
                {selectedDatasetId && !datasetItems.length && <p style={{ color: 'var(--text-muted)' }}>{t('ses.empty_dataset')}</p>}
            </section>
        </div>
    );
};

export default StochasticExclusionSearchPanel;
