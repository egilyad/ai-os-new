import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Download, FileJson, FileText, Layers3, Pause, Play, RefreshCw, RotateCcw } from 'lucide-react';
import { adapterRegistry, conceptBlendingService, keyService } from '../../kernel/instances';
import type { ConceptBlendingSession } from '../../kernel/contracts/concept-blending-pipeline';
import { BLENDING_PHASE_ORDER } from '../../kernel/contracts/concept-blending-pipeline';
import { rankCandidates } from '../../kernel/services/concept-blending/concept-blending-pipeline';
import {
    exportSessionToJson,
    exportSessionToMarkdown,
} from '../../kernel/services/concept-blending/concept-blending-exporter';
import { Button } from '../Common';

const fieldStyle: React.CSSProperties = {
    width: '100%', padding: '8px 10px', borderRadius: 8,
    background: 'var(--slate-900)', color: 'var(--slate-100)',
    border: '1px solid var(--border-default)', fontSize: 13,
};
const cardStyle: React.CSSProperties = {
    padding: 14, borderRadius: 10, background: 'rgba(15,23,42,0.58)',
    border: '1px solid var(--border-subtle)',
};
const labelStyle: React.CSSProperties = {
    display: 'flex', flexDirection: 'column', gap: 5,
    color: 'var(--slate-300)', fontSize: 12, minWidth: 0,
};

function downloadText(filename: string, text: string, mime: string) {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
}

function statusColor(status: ConceptBlendingSession['status']): string {
    if (status === 'completed') return 'var(--success)';
    if (status === 'failed') return 'var(--error)';
    if (status === 'running') return '#60a5fa';
    if (status === 'paused') return 'var(--warning)';
    return 'var(--slate-400)';
}

export const ConceptBlendingPipelineSection: React.FC = () => {
    const providers = useMemo(() => [...new Set(
        keyService.getKeys()
            .filter((key) => key.status === 'active' && key.key)
            .map((key) => key.provider),
    )].sort(), []);
    const [provider, setProvider] = useState(providers[0] ?? '');
    const [model, setModel] = useState('');
    const [models, setModels] = useState<string[]>([]);
    const [loadingModels, setLoadingModels] = useState(false);
    const [goal, setGoal] = useState('');
    const [conceptsText, setConceptsText] = useState('');
    const [sessions, setSessions] = useState<ConceptBlendingSession[]>([]);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [error, setError] = useState('');
    const [recoveryConfirmed, setRecoveryConfirmed] = useState(false);

    const selected = useMemo(
        () => sessions.find((session) => session.id === selectedId) ?? null,
        [sessions, selectedId],
    );
    const concepts = useMemo(
        () => conceptsText.split('\n').map((value) => value.trim()).filter(Boolean),
        [conceptsText],
    );

    const refresh = useCallback(async (preferredId?: string) => {
        try {
            const next = await conceptBlendingService.listSessions();
            const ordered = [...next].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
            setSessions(ordered);
            const nextId = preferredId ?? selectedId ?? ordered[0]?.id ?? null;
            setSelectedId(nextId && ordered.some((session) => session.id === nextId) ? nextId : null);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        }
    }, [selectedId]);

    useEffect(() => { void refresh(); }, [refresh]);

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
                        try { available = await adapter.getAvailableModels(keys[0].key); }
                        catch { /* Fall back to models already recorded on the key. */ }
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
        if (selected?.status !== 'running') return;
        const timer = window.setInterval(() => { void refresh(selected.id); }, 1_500);
        return () => window.clearInterval(timer);
    }, [selected?.id, selected?.status, refresh]);

    const handleCreate = async () => {
        setError('');
        if (!goal.trim() || concepts.length < 2 || !provider || !model) return;
        setBusyId('create');
        try {
            const session = await conceptBlendingService.createSession({
                goal: goal.trim(), inputConcepts: concepts, providerId: provider, modelId: model,
            });
            setGoal('');
            setConceptsText('');
            await refresh(session.id);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setBusyId(null);
        }
    };

    const run = async (sessionId: string, resume: boolean) => {
        setError('');
        setBusyId(sessionId);
        try {
            if (resume) await conceptBlendingService.resumeSession(sessionId);
            else await conceptBlendingService.runSession(sessionId);
            await refresh(sessionId);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
            await refresh(sessionId);
        } finally {
            setBusyId(null);
        }
    };

    const pause = async (sessionId: string) => {
        setError('');
        try {
            const paused = await conceptBlendingService.pauseSession(sessionId);
            if (!paused) setError('No active local worker was found to pause.');
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        }
        await refresh(sessionId);
    };

    const recover = async () => {
        if (!selected || !recoveryConfirmed) return;
        setBusyId(selected.id);
        setError('');
        try {
            const recovered = await conceptBlendingService.recoverAbandonedSession(selected.id, selected.updatedAt);
            if (!recovered) setError('Recovery refused: the session changed or is active in this application instance.');
            setRecoveryConfirmed(false);
            await refresh(selected.id);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setBusyId(null);
        }
    };

    const selectCandidate = async (candidateId: string) => {
        if (!selected) return;
        setBusyId(selected.id);
        setError('');
        try {
            await conceptBlendingService.selectCandidate(selected.id, candidateId);
            await refresh(selected.id);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setBusyId(null);
        }
    };

    const exportMarkdown = () => {
        if (selected) downloadText(`concept-blending-${selected.id}.md`, exportSessionToMarkdown(selected), 'text/markdown;charset=utf-8');
    };
    const exportJson = () => {
        if (selected) downloadText(`concept-blending-${selected.id}.json`, exportSessionToJson(selected), 'application/json;charset=utf-8');
    };

    const ranked = selected ? rankCandidates(selected) : [];

    return (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: 16, borderRadius: 12, border: '1px solid rgba(168,85,247,0.25)', background: 'rgba(88,28,135,0.08)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Layers3 size={18} color="#c4b5fd" />
                <h3 style={{ margin: 0, color: 'var(--slate-100)', fontSize: 15 }}>Six-phase Concept Blending</h3>
                <span style={{ fontSize: 10, color: '#c4b5fd', border: '1px solid rgba(196,181,253,0.3)', borderRadius: 5, padding: '2px 6px' }}>CHECKPOINTED</span>
                <span style={{ marginLeft: 'auto', color: 'var(--slate-500)', fontSize: 11 }}>Input spaces → projection → composition → completion → elaboration → unblending</span>
            </div>

            <div style={{ ...cardStyle, display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 10 }}>
                <label style={labelStyle}>
                    Goal
                    <input value={goal} onChange={(event) => setGoal(event.target.value)} placeholder="What should the blended concept achieve?" style={fieldStyle} />
                </label>
                <label style={labelStyle}>
                    Provider
                    <select value={provider} onChange={(event) => setProvider(event.target.value)} style={fieldStyle}>
                        {providers.map((item) => <option key={item} value={item}>{item}</option>)}
                    </select>
                </label>
                <label style={labelStyle}>
                    Model
                    <select value={model} onChange={(event) => setModel(event.target.value)} disabled={loadingModels || !models.length} style={fieldStyle}>
                        {models.map((item) => <option key={item} value={item}>{item}</option>)}
                    </select>
                </label>
                <label style={{ ...labelStyle, gridColumn: '1 / -1' }}>
                    Input concepts (one per line; at least two)
                    <textarea value={conceptsText} onChange={(event) => setConceptsText(event.target.value)} rows={3} placeholder={'Example:\nEbbinghaus forgetting curve\nGit commit graph'} style={{ ...fieldStyle, resize: 'vertical' }} />
                </label>
                <div style={{ display: 'flex', alignItems: 'end', gap: 8, flexWrap: 'wrap' }}>
                    <Button variant="primary" onClick={handleCreate} disabled={busyId !== null || !goal.trim() || concepts.length < 2 || !provider || !model || loadingModels}>
                        <Layers3 size={14} /> Create session
                    </Button>
                    {!providers.length && <span style={{ color: 'var(--warning)', fontSize: 11 }}>No active provider keys found.</span>}
                </div>
            </div>

            {error && <div role="alert" style={{ color: 'var(--error)', fontSize: 12, padding: '8px 10px', borderRadius: 8, background: 'rgba(239,68,68,0.08)' }}>{error}</div>}

            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(220px,0.7fr) minmax(0,1.3fr)', gap: 12, alignItems: 'start' }}>
                <div style={cardStyle}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                        <strong style={{ color: 'var(--slate-200)', fontSize: 12 }}>Saved sessions ({sessions.length})</strong>
                        <button onClick={() => void refresh()} title="Refresh sessions" style={{ background: 'transparent', border: 0, color: 'var(--slate-400)', cursor: 'pointer' }}><RefreshCw size={14} /></button>
                    </div>
                    {!sessions.length ? <div style={{ color: 'var(--slate-500)', fontSize: 12 }}>No sessions yet.</div> : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            {sessions.map((session) => (
                                <button key={session.id} onClick={() => { setSelectedId(session.id); setRecoveryConfirmed(false); }} style={{
                                    textAlign: 'left', padding: '9px 10px', borderRadius: 8, cursor: 'pointer',
                                    border: selectedId === session.id ? '1px solid rgba(196,181,253,0.55)' : '1px solid var(--border-subtle)',
                                    background: selectedId === session.id ? 'rgba(168,85,247,0.12)' : 'rgba(255,255,255,0.02)',
                                    color: 'var(--slate-200)',
                                }}>
                                    <div style={{ fontSize: 12, fontWeight: 650 }}>{session.goal}</div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, marginTop: 4, fontSize: 10 }}>
                                        <span style={{ color: statusColor(session.status) }}>{session.status}</span>
                                        <span style={{ color: 'var(--slate-500)' }}>{session.currentPhaseIndex}/6 phases</span>
                                    </div>
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                <div style={cardStyle}>
                    {!selected ? <div style={{ color: 'var(--slate-500)', fontSize: 12 }}>Select a saved session to inspect its checkpoints and candidates.</div> : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                            <div style={{ display: 'flex', alignItems: 'start', gap: 10, flexWrap: 'wrap' }}>
                                <div style={{ flex: 1, minWidth: 180 }}>
                                    <strong style={{ color: 'var(--slate-100)', fontSize: 14 }}>{selected.goal}</strong>
                                    <div style={{ color: 'var(--slate-500)', fontSize: 10, marginTop: 3 }}>{selected.providerId} / {selected.modelId} · {selected.id}</div>
                                    <div style={{ color: 'var(--slate-400)', fontSize: 11, marginTop: 4 }}>{selected.inputConcepts.join(' + ')}</div>
                                </div>
                                <span style={{ color: statusColor(selected.status), fontSize: 11, fontWeight: 700 }}>{selected.status.toUpperCase()}</span>
                            </div>

                            <div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--slate-400)', fontSize: 10, marginBottom: 5 }}>
                                    <span>Phase progress</span><span>{selected.currentPhaseIndex}/6</span>
                                </div>
                                <div style={{ height: 6, borderRadius: 4, background: 'var(--border-subtle)', overflow: 'hidden' }}>
                                    <div style={{ width: `${selected.currentPhaseIndex / 6 * 100}%`, height: '100%', background: 'var(--success)', transition: 'width 160ms ease' }} />
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6,minmax(0,1fr))', gap: 4, marginTop: 6 }}>
                                    {BLENDING_PHASE_ORDER.map((phase, index) => (
                                        <div key={phase} title={phase} style={{ fontSize: 9, textAlign: 'center', color: index < selected.currentPhaseIndex ? 'var(--success)' : 'var(--slate-500)', overflowWrap: 'anywhere' }}>
                                            {index < selected.currentPhaseIndex ? <CheckCircle2 size={12} style={{ display: 'block', margin: '0 auto 2px' }} /> : null}
                                            {phase.replace('_', ' ')}
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
                                {selected.status === 'draft' && <Button variant="primary" onClick={() => void run(selected.id, false)} disabled={busyId !== null}><Play size={13} /> Run</Button>}
                                {(selected.status === 'paused' || selected.status === 'failed') && <Button variant="primary" onClick={() => void run(selected.id, true)} disabled={busyId !== null}><RotateCcw size={13} /> Resume</Button>}
                                {selected.status === 'running' && <Button variant="secondary" onClick={() => void pause(selected.id)} disabled={busyId !== null}><Pause size={13} /> Pause</Button>}
                                {selected.status === 'running' && busyId !== selected.id && (
                                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10, color: 'var(--warning)' }}>
                                        <input type="checkbox" checked={recoveryConfirmed} onChange={(event) => setRecoveryConfirmed(event.target.checked)} />
                                        Confirm no worker is still active
                                    </label>
                                )}
                                {selected.status === 'running' && busyId !== selected.id && <Button variant="ghost" onClick={() => void recover()} disabled={!recoveryConfirmed || busyId !== null}>Recover abandoned</Button>}
                                <Button variant="ghost" onClick={exportMarkdown} disabled={!selected.phaseOutputs.length}><FileText size={13} /> Markdown</Button>
                                <Button variant="ghost" onClick={exportJson}><FileJson size={13} /> JSON</Button>
                            </div>
                            {selected.errorMessage && <div style={{ color: 'var(--error)', fontSize: 11 }}>{selected.errorMessage}</div>}

                            {ranked.length > 0 && (
                                <div>
                                    <strong style={{ color: 'var(--slate-200)', fontSize: 12 }}>Ranked blend candidates</strong>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginTop: 7 }}>
                                        {ranked.map((candidate, index) => (
                                            <div key={candidate.id} style={{ padding: 10, borderRadius: 8, border: candidate.id === selected.selectedCandidateId ? '1px solid rgba(34,197,94,0.55)' : '1px solid var(--border-subtle)', background: candidate.id === selected.selectedCandidateId ? 'rgba(34,197,94,0.06)' : 'rgba(255,255,255,0.02)' }}>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                                                    <strong style={{ color: 'var(--slate-100)', fontSize: 12 }}>{index + 1}. {candidate.title}</strong>
                                                    <Button variant={candidate.id === selected.selectedCandidateId ? 'secondary' : 'ghost'} onClick={() => void selectCandidate(candidate.id)} disabled={busyId !== null}>
                                                        {candidate.id === selected.selectedCandidateId ? 'Selected' : 'Select'}
                                                    </Button>
                                                </div>
                                                <p style={{ margin: '5px 0', color: 'var(--slate-300)', fontSize: 11, lineHeight: 1.45 }}>{candidate.summary}</p>
                                                <div style={{ color: 'var(--slate-500)', fontSize: 10 }}>Novelty {candidate.noveltyScore.toFixed(2)} · Feasibility {candidate.feasibilityScore.toFixed(2)} · Coherence {candidate.coherenceScore.toFixed(2)}</div>
                                                {!!candidate.risks.length && <div style={{ color: 'var(--warning)', fontSize: 10, marginTop: 4 }}>Risks: {candidate.risks.join('; ')}</div>}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div>
                                <strong style={{ color: 'var(--slate-200)', fontSize: 12 }}>Phase outputs ({selected.phaseOutputs.length})</strong>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 7 }}>
                                    {selected.phaseOutputs.map((output) => (
                                        <details key={output.phase} style={{ border: '1px solid var(--border-subtle)', borderRadius: 7, padding: '7px 9px' }}>
                                            <summary style={{ color: 'var(--slate-300)', fontSize: 11, cursor: 'pointer' }}>{output.phase.replace('_', ' ')} · {new Date(output.completedAt).toLocaleString()}</summary>
                                            <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', color: 'var(--slate-400)', fontSize: 11, lineHeight: 1.45 }}>{output.content}</pre>
                                        </details>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>
            <div style={{ color: 'var(--slate-500)', fontSize: 10 }}>
                Each phase is checkpointed in Dexie. Recovery is explicit: it preserves the last committed phase and may repeat an interrupted provider call.
            </div>
        </section>
    );
};

export default ConceptBlendingPipelineSection;
