import React, { useCallback, useEffect, useState } from 'react';
import { Download, RefreshCw, Layers } from 'lucide-react';
import { topicResearchSessionStore, topicResearchSessionService, topicResearchRunService } from '../../kernel/instances';
import type { TopicResearchSessionRecord } from '../../kernel/contracts/topic-research-persistence';
import { buildExecutionPlan } from '../../kernel/services/topic-research/question-grid-planner';
import type { QuestionNode } from '../../kernel/contracts/topic-research-system';
import { exportTopicResearchMarkdown } from '../../kernel/services/topic-research/topic-research-export';

const TopicResearchPanel: React.FC = () => {
    const [sessions, setSessions] = useState<readonly TopicResearchSessionRecord[]>([]);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [showCreate, setShowCreate] = useState(false);
    const [newTitle, setNewTitle] = useState('');
    const [newTopic, setNewTopic] = useState('');
    const [questionText, setQuestionText] = useState('');
    const [questionDimension, setQuestionDimension] = useState('architecture');
    const [editedQuestions, setEditedQuestions] = useState<Record<string, string>>({});
    const [commandBusy, setCommandBusy] = useState(false);
    const [provider, setProvider] = useState('');
    const [model, setModel] = useState('');
    const [sourceSearch, setSourceSearch] = useState(false);
    const [runResult, setRunResult] = useState<string | null>(null);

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
    const plan = selected ? buildExecutionPlan(selected.grid.nodes) : null;


    const handleCreateSession = async () => {
        if (!newTitle.trim() || !newTopic.trim()) {
            setError('Session title and research topic are required.');
            return;
        }
        setCommandBusy(true);
        setError(null);
        try {
            const at = new Date().toISOString();
            const created = await topicResearchSessionService.createSession({
                id: crypto.randomUUID(),
                gridId: crypto.randomUUID(),
                profileNodeId: crypto.randomUUID(),
                title: newTitle.trim(),
                topicTitle: newTopic.trim(),
                at,
            });
            setSelectedId(created.id);
            setNewTitle('');
            setNewTopic('');
            setShowCreate(false);
            await refresh();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Unable to create research session.');
        } finally {
            setCommandBusy(false);
        }
    };

    const updateGrid = async (nodes: readonly QuestionNode[]) => {
        if (!selected) return false;
        setCommandBusy(true);
        setError(null);
        try {
            const at = new Date(Math.max(Date.now(), Date.parse(selected.grid.updatedAt) + 1)).toISOString();
            await topicResearchSessionService.updateQuestionGrid({
                sessionId: selected.id,
                expectedRevision: selected.revision,
                at,
                grid: { ...selected.grid, nodes, updatedAt: at },
            });
            await refresh();
            return true;
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Unable to update Question Grid.');
            return false;
        } finally {
            setCommandBusy(false);
        }
    };

    const handleAddQuestion = async () => {
        if (!selected || !questionText.trim() || !questionDimension.trim()) return;
        const profileNodeId = selected.profile.nodes[0]?.id;
        if (!profileNodeId) {
            setError('The session has no profile node to attach this question to.');
            return;
        }
        const node: QuestionNode = {
            id: crypto.randomUUID(),
            topicId: profileNodeId,
            profileNodeId,
            dimension: questionDimension.trim(),
            text: questionText.trim(),
            dependsOn: [],
            epistemicStatus: 'unresearched',
            executionState: 'pending',
            disposition: 'none',
            priority: 0.5,
        };
        if (await updateGrid([...selected.grid.nodes, node])) setQuestionText('');
    };

    const handleSaveQuestion = async (question: QuestionNode) => {
        const text = editedQuestions[question.id]?.trim();
        if (!text || text === question.text) return;
        const saved = await updateGrid(selected!.grid.nodes.map((node) => node.id === question.id
            ? { ...node, text } : node));
        if (!saved) return;
        setEditedQuestions((current) => {
            const next = { ...current };
            delete next[question.id];
            return next;
        });
    };

    const handleDependency = async (question: QuestionNode, prerequisiteId: string, enabled: boolean, acceptNotFound = false) => {
        if (!selected) return;
        const edges = question.dependsOn.filter((edge) => edge.questionId !== prerequisiteId);
        const existing = question.dependsOn.find((edge) => edge.questionId === prerequisiteId);
        if (enabled) edges.push({
            questionId: prerequisiteId,
            kind: existing?.kind ?? 'answer_dependency',
            acceptEpistemicStatuses: existing?.acceptEpistemicStatuses,
            acceptNotFound,
        });
        await updateGrid(selected.grid.nodes.map((node) => node.id === question.id ? { ...node, dependsOn: edges } : node));
    };

    const handleRemoveQuestion = async (questionId: string) => {
        if (!selected) return;
        if (selected.grid.nodes.some(node => node.dependsOn.some(edge => edge.questionId === questionId))) {
            setError('Remove dependent question links before deleting this question.');
            return;
        }
        await updateGrid(selected.grid.nodes.filter((node) => node.id !== questionId));
    };

    const handleRun = async () => {
        if (!selected || !provider.trim() || !model.trim()) return;
        setCommandBusy(true);
        setError(null);
        setRunResult(null);
        try {
            const now = Date.now();
            const result = await topicResearchRunService.runCycle({
                sessionId: selected.id, ownerId: crypto.randomUUID(),
                startedAt: new Date(now).toISOString(),
                staleBefore: new Date(now - 5 * 60 * 1000).toISOString(),
                model: { provider: provider.trim(), model: model.trim(), sourceTypes: sourceSearch ? ['duckduckgo', 'openalex'] : [] },
            });
            setRunResult(`${result.status} · processed ${result.processedQuestionIds.length} · blocked ${result.blockedQuestionIds.length}`);
            if (result.error) setError(result.error);
            await refresh();
            if (result.error) setError(result.error);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Unable to run research cycle.');
        } finally {
            setCommandBusy(false);
        }
    };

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
        <div style={{ maxWidth: 1120, margin: '0 auto', padding: '1.5rem', color: 'var(--text-main)' }}>
            <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 20 }}>
                <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: '1.2rem', fontWeight: 750 }}>
                        <Layers size={21} color="#8b5cf6" /> Topic Research System
                    </div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.82rem', marginTop: 5 }}>
                        Persistent research sessions, question grids, evidence and coverage history.
                    </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" onClick={() => setShowCreate((value) => !value)} disabled={commandBusy}
                        style={{ padding: '8px 11px', borderRadius: 8, border: '1px solid var(--accent)', background: 'var(--accent-tint)', color: 'var(--slate-100)', cursor: 'pointer' }}>
                        New session
                    </button>
                    <button type="button" onClick={() => void refresh()} disabled={loading || commandBusy}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '8px 11px', borderRadius: 8,
                            border: '1px solid var(--border-default)', background: 'var(--surface-alt)', color: 'var(--text-main)', cursor: 'pointer' }}>
                        <RefreshCw size={14} /> Refresh
                    </button>
                </div>
            </header>

            {showCreate && <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 9, padding: 13, marginBottom: 14, border: '1px solid var(--border-default)', borderRadius: 9 }}>
                <input aria-label="Session title" placeholder="Session title" value={newTitle} onChange={(event) => setNewTitle(event.target.value)} />
                <input aria-label="Research topic" placeholder="Research topic" value={newTopic} onChange={(event) => setNewTopic(event.target.value)} />
                <button type="button" onClick={() => void handleCreateSession()} disabled={commandBusy || !newTitle.trim() || !newTopic.trim()}>Create session</button>
            </section>}
            {error && <div role="alert" style={{ padding: 12, marginBottom: 14, borderRadius: 8, color: '#fca5a5', background: 'rgba(239,68,68,.08)' }}>{error}</div>}
            {loading ? <div style={{ color: 'var(--text-muted)', padding: 24 }}>Loading persisted sessions…</div> : (
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(230px, 0.8fr) minmax(0, 2fr)', gap: 16 }}>
                    <aside style={{ border: '1px solid var(--border-default)', borderRadius: 10, padding: 12, minHeight: 220 }}>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 10 }}>
                            Sessions · {sessions.length}
                        </div>
                        {sessions.length === 0 ? <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>No persisted research sessions yet.</div> : sessions.map((session) => (
                            <button key={session.id} type="button" onClick={() => setSelectedId(session.id)}
                                aria-pressed={selectedId === session.id}
                                style={{ width: '100%', textAlign: 'left', display: 'block', padding: 10, marginBottom: 6, borderRadius: 8,
                                    border: selectedId === session.id ? '1px solid var(--accent)' : '1px solid transparent',
                                    background: selectedId === session.id ? 'var(--accent-tint)' : 'transparent',
                                    color: 'var(--text-main)', cursor: 'pointer' }}>
                                <div style={{ fontSize: 13, fontWeight: 650 }}>{session.title}</div>
                                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>{session.status} · rev {session.revision}</div>
                            </button>
                        ))}
                    </aside>
                    <main style={{ border: '1px solid var(--border-default)', borderRadius: 10, padding: 16, minWidth: 0 }}>
                        {!selected ? <div style={{ color: 'var(--text-muted)' }}>Select a session to inspect its persisted research state.</div> : (
                            <>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                                    <div>
                                        <h2 style={{ margin: 0, fontSize: '1.05rem' }}>{selected.title}</h2>
                                        <div style={{ color: 'var(--text-muted)', fontSize: 12, marginTop: 5 }}>{selected.id} · {selected.status} · revision {selected.revision}</div>
                                    </div>
                                    <button type="button" onClick={handleExport}
                                        style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '8px 11px', borderRadius: 8,
                                            border: '1px solid var(--border-default)', background: 'var(--surface-alt)', color: 'var(--text-main)', cursor: 'pointer' }}>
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
                                        <div key={label} style={{ padding: 11, borderRadius: 8, background: 'var(--surface-alt)' }}>
                                            <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>{label}</div>
                                            <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4 }}>{value}</div>
                                        </div>
                                    ))}
                                </div>
                                <section style={{ marginTop: 16, padding: 10, border: '1px solid var(--border-subtle)', borderRadius: 8 }}>
                                    <strong>Research cycle</strong>
                                    <div style={{ fontSize: 12, margin: '5px 0' }}>Provisional answers; search snippets are not verified evidence.</div>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
                                        <input aria-label="Research provider" placeholder="Provider ID" value={provider} onChange={(event) => setProvider(event.target.value)} disabled={commandBusy} />
                                        <input aria-label="Research model" placeholder="Model ID" value={model} onChange={(event) => setModel(event.target.value)} disabled={commandBusy} />
                                        <button type="button" onClick={() => void handleRun()} disabled={commandBusy || !provider.trim() || !model.trim() || !plan?.waves.length}>Run cycle</button>
                                    </div>
                                    <label style={{ display: 'block', marginTop: 6 }}>
                                        <input type="checkbox" checked={sourceSearch} onChange={event => setSourceSearch(event.target.checked)} disabled={commandBusy} />
                                        Search source candidates (DuckDuckGo, OpenAlex)
                                    </label>
                                    {runResult && <div role="status">{runResult}</div>}
                                </section>
                                <h3 style={{ fontSize: 13, marginTop: 22 }}>Question grid</h3>
                                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(160px,2fr) minmax(120px,1fr) auto', gap: 7, marginBottom: 10 }}>
                                    <input aria-label="Question text" placeholder="Add a research question…" value={questionText} onChange={(event) => setQuestionText(event.target.value)} />
                                    <input aria-label="Question dimension" placeholder="Dimension" value={questionDimension} onChange={(event) => setQuestionDimension(event.target.value)} />
                                    <button type="button" onClick={() => void handleAddQuestion()} disabled={commandBusy || !questionText.trim() || !questionDimension.trim()}>Add question</button>
                                </div>
                                {selected.grid.nodes.length === 0 ? <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>No questions recorded.</div> : (
                                    <div style={{ display: 'grid', gap: 7 }}>
                                        {selected.grid.nodes.map((question) => (
                                            <div key={question.id} style={{ padding: 10, borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
                                                <div style={{ display: 'flex', gap: 7, alignItems: 'center' }}>
                                                    <input aria-label={`Edit question ${question.id}`} value={editedQuestions[question.id] ?? question.text}
                                                        onChange={(event) => setEditedQuestions((current) => ({ ...current, [question.id]: event.target.value }))}
                                                        disabled={commandBusy || selected.answerRevisions.some((answer) => answer.questionId === question.id)}
                                                        style={{ flex: 1, minWidth: 0 }} />
                                                    <button type="button" onClick={() => void handleSaveQuestion(question)}
                                                        disabled={commandBusy || !editedQuestions[question.id]?.trim() || editedQuestions[question.id]?.trim() === question.text}>Save</button>
                                                    <button type="button" onClick={() => void handleRemoveQuestion(question.id)}
                                                        disabled={commandBusy || selected.answerRevisions.some((answer) => answer.questionId === question.id) || selected.grid.nodes.some(node => node.dependsOn.some(edge => edge.questionId === question.id))}
                                                        title={selected.grid.nodes.some(node => node.dependsOn.some(edge => edge.questionId === question.id)) ? 'Remove dependent links first' : 'Remove question'}>Remove</button>
                                                </div>
                                                <details style={{ marginTop: 8, fontSize: 12 }}>
                                                    <summary>Dependencies ({question.dependsOn.length})</summary>
                                                    {selected.grid.nodes.filter((other) => other.id !== question.id).map((other) => {
                                                        const edge = question.dependsOn.find((item) => item.questionId === other.id);
                                                        const locked = commandBusy || selected.answerRevisions.some((answer) => answer.questionId === question.id);
                                                        return <div key={other.id} style={{ marginTop: 6 }}>
                                                            <label><input type="checkbox" checked={Boolean(edge)} disabled={locked}
                                                                onChange={(event) => void handleDependency(question, other.id, event.target.checked)} /> {other.text}</label>
                                                            {edge && <label style={{ marginLeft: 14 }}><input type="checkbox" checked={Boolean(edge.acceptNotFound)} disabled={locked}
                                                                onChange={(event) => void handleDependency(question, other.id, true, event.target.checked)} /> Accept not_found</label>}
                                                        </div>;
                                                    })}
                                                </details>
                                                <div style={{ color: 'var(--text-muted)', fontSize: 11, marginTop: 5 }}>
                                                    {question.dimension} · {question.epistemicStatus} · {question.executionState} · {question.disposition}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                                {plan && <section style={{ marginTop: 16, fontSize: 12 }}>
                                    <strong>Execution plan</strong>
                                    <div>Ready now: {plan.waves.flatMap((wave) => wave.nodeIds).length} · Blocked: {plan.blocked.length} · Deferred: {plan.deferredNodeIds.length}</div>
                                    {plan.blocked.map((block) => <div key={block.nodeId}>{block.nodeId}: {block.detail}</div>)}
                                </section>}
                                <section aria-label="Coverage Matrix details" style={{ marginTop: 22 }}>
                                    <h3 style={{ fontSize: 13, margin: '0 0 10px' }}>Coverage Matrix · detailed cells</h3>
                                    {selected.coverageSnapshots.length === 0 ? (
                                        <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>No coverage snapshots recorded.</div>
                                    ) : selected.coverageSnapshots.map((snapshot) => (
                                        <div key={snapshot.id} style={{ padding: 12, borderRadius: 8, border: '1px solid var(--border-subtle)', marginBottom: 12, background: 'var(--surface-alt)' }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', fontSize: 12, fontWeight: 650 }}>
                                                <span>Cycle {snapshot.cycleNumber} · {snapshot.cells.length} cells</span>
                                                <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>{snapshot.calculatedAt} · {snapshot.knownUnknowns.length} known unknowns</span>
                                            </div>
                                            <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
                                                {snapshot.cells.length === 0 ? (
                                                    <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>This snapshot contains no assessed cells.</div>
                                                ) : snapshot.cells.map((cell) => {
                                                    const profileNode = selected.profile.nodes.find((node) => node.id === cell.profileNodeId);
                                                    return (
                                                        <article key={cell.id} style={{ border: '1px solid var(--border-default)', borderRadius: 7, padding: 10, background: 'var(--bg-panel)' }}>
                                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                                                                <strong style={{ fontSize: 12 }}>{cell.dimension} · {profileNode?.title ?? cell.profileNodeId}</strong>
                                                                <span data-coverage-state={cell.state} aria-label={`Coverage state: ${cell.state.replaceAll('_', ' ')}`} style={{ fontSize: 11, padding: '3px 7px', borderRadius: 999, border: '1px solid var(--border-default)', color: 'var(--text-main)' }}>
                                                                    {cell.state.replaceAll('_', ' ')}
                                                                </span>
                                                            </div>
                                                            <p style={{ fontSize: 12, lineHeight: 1.5, margin: '7px 0', color: 'var(--text-main)' }}>{cell.explanation || 'No explanation recorded.'}</p>
                                                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, color: 'var(--text-muted)', fontSize: 11 }}>
                                                                <span>Questions: {cell.questionIds.length ? cell.questionIds.join(', ') : '—'}</span>
                                                                <span>Claims: {cell.claimIds.length ? cell.claimIds.join(', ') : '—'}</span>
                                                                <span>Sources: {cell.sourceRefIds.length ? cell.sourceRefIds.join(', ') : '—'}</span>
                                                                <span>Answer revisions: {cell.answerRevisionIds.length ? cell.answerRevisionIds.join(', ') : '—'}</span>
                                                            </div>
                                                            {cell.knownUnknowns.length > 0 && (
                                                                <ul style={{ margin: '7px 0 0', paddingLeft: 18, color: 'var(--text-main)', fontSize: 11 }}>
                                                                    {cell.knownUnknowns.map((item, index) => <li key={index}>{item}</li>)}
                                                                </ul>
                                                            )}
                                                        </article>
                                                    );
                                                })}
                                            </div>
                                            {snapshot.knownUnknowns.length > 0 && (
                                                <div style={{ marginTop: 10, paddingTop: 9, borderTop: '1px solid var(--border-default)' }}>
                                                    <strong style={{ fontSize: 11 }}>Snapshot known unknowns</strong>
                                                    <ul style={{ margin: '5px 0 0', paddingLeft: 18, color: 'var(--text-main)', fontSize: 11 }}>
                                                        {snapshot.knownUnknowns.map((item, index) => <li key={index}>{item}</li>)}
                                                    </ul>
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </section>
                            </>
                        )}
                    </main>
                </div>
            )}
        </div>
    );
};

export default TopicResearchPanel;
