import React, { useCallback, useEffect, useState } from 'react';
import { Download, RefreshCw, Search, Layers } from 'lucide-react';
import { topicResearchSessionStore } from '../../kernel/instances';
import type { TopicResearchSessionRecord } from '../../kernel/contracts/topic-research-persistence';
import { exportTopicResearchMarkdown } from '../../kernel/services/topic-research/topic-research-export';

const TopicResearchPanel: React.FC = () => {
    const [sessions, setSessions] = useState<readonly TopicResearchSessionRecord[]>([]);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const refresh = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const records = await topicResearchSessionStore.list();
            setSessions(records);
            setSelectedId((current) => current && records.some((item) => item.id === current)
                ? current : records[0]?.id ?? null);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Unable to load research sessions.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { void refresh(); }, [refresh]);

    const selected = sessions.find((item) => item.id === selectedId) ?? null;

    const handleExport = () => {
        if (!selected) return;
        const content = exportTopicResearchMarkdown(selected);
        const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = 'topic-research-' + selected.id + '.md';
        anchor.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div style={{ maxWidth: 1120, margin: '0 auto', padding: '1.5rem', color: 'var(--slate-200)' }}>
            <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 20 }}>
                <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: '1.2rem', fontWeight: 750 }}>
                        <Layers size={21} color="#8b5cf6" /> Topic Research System
                    </div>
                    <div style={{ color: 'var(--slate-500)', fontSize: '0.82rem', marginTop: 5 }}>
                        Persistent research sessions, question grids, evidence and coverage history.
                    </div>
                </div>
                <button type="button" onClick={() => void refresh()} disabled={loading}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '8px 11px', borderRadius: 8,
                        border: '1px solid var(--border-default)', background: 'var(--surface-secondary)', color: 'var(--slate-300)', cursor: 'pointer' }}>
                    <RefreshCw size={14} /> Refresh
                </button>
            </header>

            {error && <div role="alert" style={{ padding: 12, marginBottom: 14, borderRadius: 8, color: '#fca5a5', background: 'rgba(239,68,68,.08)' }}>{error}</div>}
            {loading ? <div style={{ color: 'var(--slate-500)', padding: 24 }}>Loading persisted sessions…</div> : (
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(230px, 0.8fr) minmax(0, 2fr)', gap: 16 }}>
                    <aside style={{ border: '1px solid var(--border-default)', borderRadius: 10, padding: 12, minHeight: 220 }}>
                        <div style={{ fontSize: 12, color: 'var(--slate-500)', textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 10 }}>
                            Sessions · {sessions.length}
                        </div>
                        {sessions.length === 0 ? <div style={{ color: 'var(--slate-500)', fontSize: 13 }}>No persisted research sessions yet.</div> : sessions.map((session) => (
                            <button key={session.id} type="button" onClick={() => setSelectedId(session.id)}
                                aria-pressed={selectedId === session.id}
                                style={{ width: '100%', textAlign: 'left', display: 'block', padding: 10, marginBottom: 6, borderRadius: 8,
                                    border: selectedId === session.id ? '1px solid var(--accent)' : '1px solid transparent',
                                    background: selectedId === session.id ? 'var(--accent-tint)' : 'transparent',
                                    color: 'var(--slate-200)', cursor: 'pointer' }}>
                                <div style={{ fontSize: 13, fontWeight: 650 }}>{session.title}</div>
                                <div style={{ fontSize: 11, color: 'var(--slate-500)', marginTop: 4 }}>{session.status} · rev {session.revision}</div>
                            </button>
                        ))}
                    </aside>
                    <main style={{ border: '1px solid var(--border-default)', borderRadius: 10, padding: 16, minWidth: 0 }}>
                        {!selected ? <div style={{ color: 'var(--slate-500)' }}>Select a session to inspect its persisted research state.</div> : (
                            <>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                                    <div>
                                        <h2 style={{ margin: 0, fontSize: '1.05rem' }}>{selected.title}</h2>
                                        <div style={{ color: 'var(--slate-500)', fontSize: 12, marginTop: 5 }}>{selected.id} · {selected.status} · revision {selected.revision}</div>
                                    </div>
                                    <button type="button" onClick={handleExport}
                                        style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '8px 11px', borderRadius: 8,
                                            border: '1px solid var(--border-default)', background: 'var(--surface-secondary)', color: 'var(--slate-200)', cursor: 'pointer' }}>
                                        <Download size={14} /> Export Markdown
                                    </button>
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(110px,1fr))', gap: 9, marginTop: 18 }}>
                                    {[
                                        ['Profile nodes', selected.profile.nodes.length],
                                        ['Questions', selected.grid.nodes.length],
                                        ['Answer revisions', selected.answerRevisions.length],
                                        ['Sources', selected.sources.length],
                                        ['Coverage snapshots', selected.coverageSnapshots.length],
                                        ['Cycles', selected.cycles.length],
                                    ].map(([label, value]) => (
                                        <div key={label} style={{ padding: 11, borderRadius: 8, background: 'var(--surface-secondary)' }}>
                                            <div style={{ color: 'var(--slate-500)', fontSize: 11 }}>{label}</div>
                                            <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4 }}>{value}</div>
                                        </div>
                                    ))}
                                </div>
                                <h3 style={{ fontSize: 13, marginTop: 22 }}>Question grid</h3>
                                {selected.grid.nodes.length === 0 ? <div style={{ color: 'var(--slate-500)', fontSize: 12 }}>No questions recorded.</div> : (
                                    <div style={{ display: 'grid', gap: 7 }}>
                                        {selected.grid.nodes.map((question) => (
                                            <div key={question.id} style={{ padding: 10, borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
                                                <div style={{ fontSize: 13 }}>{question.text}</div>
                                                <div style={{ color: 'var(--slate-500)', fontSize: 11, marginTop: 5 }}>
                                                    {question.epistemicStatus} · {question.executionState} · {question.disposition}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                                <h3 style={{ fontSize: 13, marginTop: 22 }}>Coverage snapshots</h3>
                                {selected.coverageSnapshots.length === 0 ? <div style={{ color: 'var(--slate-500)', fontSize: 12 }}>No coverage snapshots recorded.</div> : selected.coverageSnapshots.map((snapshot) => (
                                    <div key={snapshot.id} style={{ padding: 10, borderRadius: 8, border: '1px solid var(--border-subtle)', marginBottom: 7 }}>
                                        <div style={{ fontSize: 12, fontWeight: 650 }}>Cycle {snapshot.cycleNumber} · {snapshot.cells.length} cells</div>
                                        <div style={{ color: 'var(--slate-500)', fontSize: 11, marginTop: 4 }}>{snapshot.calculatedAt} · {snapshot.knownUnknowns.length} known unknowns</div>
                                    </div>
                                ))}
                            </>
                        )}
                    </main>
                </div>
            )}
        </div>
    );
};

export default TopicResearchPanel;
