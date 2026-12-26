import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { conceptBlendingService, keyService } from '../../kernel/instances';
import type { ConceptBlendingSession } from '../../kernel/contracts/concept-blending-pipeline';
import {
    exportSessionToJson,
    exportSessionToMarkdown,
} from '../../kernel/services/concept-blending/concept-blending-exporter';

const inputStyle: React.CSSProperties = {
    width: '100%', boxSizing: 'border-box', padding: '9px 11px',
    border: '1px solid var(--border-default)', borderRadius: 8,
    background: 'var(--surface)', color: 'var(--text-primary)',
};
const buttonStyle: React.CSSProperties = {
    border: '1px solid var(--border-default)', borderRadius: 8,
    padding: '8px 12px', background: 'var(--surface)', color: 'var(--text-primary)',
    cursor: 'pointer', fontWeight: 600,
};
const cardStyle: React.CSSProperties = {
    border: '1px solid var(--border-default)', borderRadius: 10,
    padding: 14, background: 'var(--surface)',
};

function errorText(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}
function formatDate(value: string): string {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

const PHASE_LABELS = [
    '1. Input space',
    '2. Projection',
    '3. Composition',
    '4. Completion',
    '5. Elaboration',
    '6. Unblending',
];

const StandaloneConceptBlendingWorkspace: React.FC<{ onBack: () => void }> = ({ onBack }) => {
    const [sessions, setSessions] = useState<ConceptBlendingSession[]>([]);
    const [selectedId, setSelectedId] = useState('');
    const [goal, setGoal] = useState('');
    const [conceptText, setConceptText] = useState('');
    const [providerId, setProviderId] = useState(() =>
        keyService.getKeys().find((key) => key.status === 'active' && key.key)?.provider ?? '',
    );
    const [modelId, setModelId] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [exportText, setExportText] = useState('');
    const [exportFormat, setExportFormat] = useState<'markdown' | 'json'>('markdown');

    const selected = useMemo(
        () => sessions.find((session) => session.id === selectedId) ?? null,
        [sessions, selectedId],
    );

    const refresh = useCallback(async (preferredId?: string) => {
        try {
            const next = await conceptBlendingService.listSessions();
            setSessions(next);
            const target = preferredId ?? selectedId ?? next[0]?.id ?? '';
            setSelectedId(next.some((session) => session.id === target) ? target : (next[0]?.id ?? ''));
        } catch (cause) {
            setError(errorText(cause));
        }
    }, [selectedId]);

    useEffect(() => { void refresh(); }, [refresh]);

    const handleCreate = async () => {
        if (busy) return;
        const inputConcepts = conceptText.split(/[\n,;]+/).map((item) => item.trim()).filter(Boolean);
        if (!goal.trim() || inputConcepts.length < 2 || inputConcepts.length > 4 || !providerId.trim() || !modelId.trim()) {
            setError('Enter a goal, two to four concepts, and an explicit provider/model.');
            return;
        }
        setBusy(true);
        setError('');
        try {
            const created = await conceptBlendingService.createSession({
                goal: goal.trim(), inputConcepts, providerId: providerId.trim(), modelId: modelId.trim(),
            });
            setGoal('');
            setConceptText('');
            setExportText('');
            await refresh(created.id);
        } catch (cause) {
            setError(errorText(cause));
        } finally {
            setBusy(false);
        }
    };

    const handleRun = async (session: ConceptBlendingSession) => {
        if (busy) return;
        setBusy(true);
        setError('');
        try {
            const execution = session.status === 'paused' || session.status === 'failed'
                ? conceptBlendingService.resumeSession(session.id)
                : conceptBlendingService.runSession(session.id);
            await refresh(session.id);
            await execution;
        } catch (cause) {
            setError(errorText(cause));
        } finally {
            setBusy(false);
            await refresh(session.id);
        }
    };

    const handlePause = async (sessionId: string) => {
        try {
            const paused = await conceptBlendingService.pauseSession(sessionId);
            if (!paused) setError('This session is not running in the current application instance.');
        } catch (cause) {
            setError(errorText(cause));
        }
        await refresh(sessionId);
    };

    const handleRecover = async (session: ConceptBlendingSession) => {
        if (busy || !window.confirm(
            'Recover this session left running after reload? The unfinished phase may be repeated.',
        )) return;
        setBusy(true);
        setError('');
        try {
            const recovered = await conceptBlendingService.recoverAbandonedSession(session.id, session.updatedAt);
            if (!recovered) throw new Error('Recovery was refused because the session changed or is active in this tab.');
            await conceptBlendingService.resumeSession(session.id);
        } catch (cause) {
            setError(errorText(cause));
        } finally {
            setBusy(false);
            await refresh(session.id);
        }
    };

    const handleSelectCandidate = async (session: ConceptBlendingSession, candidateId: string) => {
        setBusy(true);
        setError('');
        try {
            await conceptBlendingService.selectCandidate(session.id, candidateId);
            await refresh(session.id);
        } catch (cause) {
            setError(errorText(cause));
        } finally {
            setBusy(false);
        }
    };

    const handleExport = (session: ConceptBlendingSession, format: 'markdown' | 'json') => {
        setExportFormat(format);
        setExportText(format === 'markdown'
            ? exportSessionToMarkdown(session)
            : exportSessionToJson(session));
    };

    useEffect(() => {
        if (!busy || !selectedId) return;
        const timer = window.setInterval(() => { void refresh(selectedId); }, 1_000);
        return () => window.clearInterval(timer);
    }, [busy, selectedId, refresh]);

    const phaseCount = selected?.currentPhaseIndex ?? 0;
    const isRunningHere = Boolean(selected && selected.status === 'running' && busy);

    return (
        <div style={{ maxWidth: 1180, margin: '0 auto', padding: 20, display: 'grid', gap: 14, color: 'var(--text-primary)' }}>
            <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <div>
                    <h2 style={{ margin: 0, fontSize: 20 }}>Concept Blending · Six-phase workspace</h2>
                    <p style={{ margin: '5px 0 0', color: 'var(--text-secondary)', fontSize: 13 }}>
                        Independent concept integration with persisted checkpoints, candidate ranking and export.
                    </p>
                </div>
                <button type="button" onClick={onBack} style={buttonStyle}>Back to debate helper</button>
            </header>

            {error && <div role="alert" style={{ color: 'var(--error, #ef4444)' }}>{error}</div>}

            <section style={cardStyle}>
                <h3 style={{ margin: '0 0 12px' }}>Create a blending session</h3>
                <div style={{ display: 'grid', gap: 10 }}>
                    <label style={{ display: 'grid', gap: 5 }}>
                        Goal
                        <textarea value={goal} onChange={(event) => setGoal(event.target.value)} rows={2} maxLength={4000}
                            placeholder="What should the combined concept achieve?" style={inputStyle} />
                    </label>
                    <label style={{ display: 'grid', gap: 5 }}>
                        Input concepts (2–4, one per line)
                        <textarea value={conceptText} onChange={(event) => setConceptText(event.target.value)} rows={3}
                            placeholder={'Ebbinghaus decay\nGit DAG'} style={inputStyle} />
                    </label>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 10 }}>
                        <label style={{ display: 'grid', gap: 5 }}>
                            Provider ID
                            <input value={providerId} onChange={(event) => setProviderId(event.target.value)}
                                list="concept-blending-providers" style={inputStyle} placeholder="e.g. gemini" />
                            <datalist id="concept-blending-providers">
                                {[...new Set(keyService.getKeys().filter((key) => key.status === 'active' && key.key).map((key) => key.provider))]
                                    .map((provider) => <option key={provider} value={provider} />)}
                            </datalist>
                        </label>
                        <label style={{ display: 'grid', gap: 5 }}>
                            Exact model ID
                            <input value={modelId} onChange={(event) => setModelId(event.target.value)}
                                style={inputStyle} placeholder="Exact model ID" />
                        </label>
                    </div>
                    <div>
                        <button type="button" disabled={busy} onClick={() => void handleCreate()} style={{ ...buttonStyle, opacity: busy ? 0.6 : 1 }}>
                            Create session
                        </button>
                    </div>
                </div>
            </section>

            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(220px,0.7fr) minmax(0,2fr)', gap: 14 }}>
                <section style={cardStyle}>
                    <h3 style={{ margin: '0 0 10px' }}>Sessions</h3>
                    {!sessions.length && <p style={{ color: 'var(--text-secondary)' }}>No sessions yet.</p>}
                    <div style={{ display: 'grid', gap: 7 }}>
                        {sessions.map((session) => (
                            <button key={session.id} type="button" onClick={() => { setSelectedId(session.id); setExportText(''); }}
                                style={{ ...buttonStyle, textAlign: 'left', background: session.id === selectedId ? 'var(--surface-hover)' : 'transparent' }}>
                                <b style={{ display: 'block' }}>{session.goal.slice(0, 52)}</b>
                                <small>{session.status} · {session.currentPhaseIndex}/6</small>
                            </button>
                        ))}
                    </div>
                </section>

                <section style={{ ...cardStyle, minWidth: 0 }}>
                    {!selected ? <p style={{ color: 'var(--text-secondary)' }}>Select or create a session.</p> : <>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', flexWrap: 'wrap', gap: 10 }}>
                            <div>
                                <h3 style={{ margin: 0 }}>{selected.goal}</h3>
                                <p style={{ margin: '5px 0 0', color: 'var(--text-secondary)', fontSize: 12 }}>
                                    {selected.providerId} / {selected.modelId} · {selected.status} · {formatDate(selected.updatedAt)}
                                </p>
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
                                {(selected.status === 'draft' || selected.status === 'paused' || selected.status === 'failed') && (
                                    <button type="button" disabled={busy} onClick={() => void handleRun(selected)} style={buttonStyle}>
                                        {selected.status === 'draft' ? 'Run six phases' : 'Resume'}
                                    </button>
                                )}
                                {selected.status === 'running' && <>
                                    <button type="button" onClick={() => void handlePause(selected.id)} style={buttonStyle}>Pause</button>
                                    {!busy && <button type="button" onClick={() => void handleRecover(selected)} style={{ ...buttonStyle, borderColor: 'var(--warning, #d97706)' }}>
                                        Recover after reload
                                    </button>}
                                </>}
                            </div>
                        </div>
                        <div style={{ display: 'flex', gap: 12, marginTop: 12, color: 'var(--text-secondary)', fontSize: 12 }}>
                            <span>Completed phases: <b>{phaseCount}/6</b></span>
                            <span>Candidate count: <b>{selected.candidates.length}</b></span>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6,minmax(0,1fr))', gap: 4, marginTop: 10 }}>
                            {PHASE_LABELS.map((label, index) => (
                                <div key={label} title={label} style={{ height: 6, borderRadius: 5, background: index < phaseCount ? 'var(--success, #16a34a)' : 'var(--border-default)' }} />
                            ))}
                        </div>
                        <div style={{ display: 'grid', gap: 8, marginTop: 14 }}>
                            {selected.phaseOutputs.map((output) => (
                                <article key={output.phase} style={{ padding: 10, borderRadius: 8, background: 'var(--surface-hover)' }}>
                                    <b>{output.phase}</b>
                                    <p style={{ whiteSpace: 'pre-wrap', margin: '6px 0 0', fontSize: 13 }}>{output.content}</p>
                                </article>
                            ))}
                        </div>
                        {!!selected.candidates.length && <div style={{ marginTop: 16 }}>
                            <h4 style={{ margin: '0 0 8px' }}>Candidate comparison</h4>
                            <div style={{ display: 'grid', gap: 8 }}>
                                {[...selected.candidates].sort((a, b) =>
                                    (b.noveltyScore * 0.4 + b.feasibilityScore * 0.35 + b.coherenceScore * 0.25) -
                                    (a.noveltyScore * 0.4 + a.feasibilityScore * 0.35 + a.coherenceScore * 0.25),
                                ).map((candidate) => (
                                    <article key={candidate.id} style={{ padding: 10, borderRadius: 8, border: '1px solid var(--border-default)' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                                            <b>{candidate.title}</b>
                                            <button type="button" disabled={busy || selected.selectedCandidateId === candidate.id}
                                                onClick={() => void handleSelectCandidate(selected, candidate.id)} style={buttonStyle}>
                                                {selected.selectedCandidateId === candidate.id ? 'Selected' : 'Select'}
                                            </button>
                                        </div>
                                        <p style={{ margin: '5px 0', fontSize: 13 }}>{candidate.summary}</p>
                                        <small style={{ color: 'var(--text-secondary)' }}>
                                            Novelty {candidate.noveltyScore.toFixed(2)} · Feasibility {candidate.feasibilityScore.toFixed(2)} · Coherence {candidate.coherenceScore.toFixed(2)}
                                        </small>
                                        {!!candidate.risks.length && <p style={{ margin: '5px 0 0', fontSize: 12, color: 'var(--text-secondary)' }}>Risks: {candidate.risks.join('; ')}</p>}
                                    </article>
                                ))}
                            </div>
                        </div>}
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginTop: 14 }}>
                            <button type="button" disabled={!selected.phaseOutputs.length} onClick={() => handleExport(selected, 'markdown')} style={buttonStyle}>Prepare Markdown</button>
                            <button type="button" disabled={!selected.phaseOutputs.length} onClick={() => handleExport(selected, 'json')} style={buttonStyle}>Prepare JSON</button>
                        </div>
                        {exportText && <label style={{ display: 'grid', gap: 5, marginTop: 10 }}>
                            Export preview ({exportFormat})
                            <textarea readOnly value={exportText} rows={12} style={{ ...inputStyle, fontFamily: 'monospace', fontSize: 12 }} />
                        </label>}
                        {selected.errorMessage && <p role="alert" style={{ color: 'var(--error, #ef4444)' }}>{selected.errorMessage}</p>}
                        {isRunningHere && <small style={{ color: 'var(--text-secondary)' }}>A phase is executing in this tab.</small>}
                    </>}
                </section>
            </div>
        </div>
    );
};

export default StandaloneConceptBlendingWorkspace;
