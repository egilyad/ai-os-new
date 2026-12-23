import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { keyService, roleService, roleExperimentRunner, roleExperimentStore } from '../../kernel/instances';
import type { Role } from '../../kernel/types/role-types';
import type { RoleExperimentRecord, RoleRunRecord } from '../../kernel/contracts/role-stochastic-search';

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

const RoleStochasticSearchPanel: React.FC = () => {
    const [roles, setRoles] = useState<Role[]>([]);
    const [providers, setProviders] = useState<string[]>([]);
    const [experiments, setExperiments] = useState<RoleExperimentRecord[]>([]);
    const [runs, setRuns] = useState<RoleRunRecord[]>([]);
    const [selectedId, setSelectedId] = useState('');
    const [agentId, setAgentId] = useState('');
    const [providerId, setProviderId] = useState('');
    const [modelId, setModelId] = useState('');
    const [query, setQuery] = useState('');
    const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
    const [totalRuns, setTotalRuns] = useState(8);
    const [concurrency, setConcurrency] = useState(1);
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const controllers = useRef(new Map<string, AbortController>());
    const selectedIdRef = useRef('');

    useEffect(() => { selectedIdRef.current = selectedId; }, [selectedId]);

    const selected = useMemo(
        () => experiments.find((experiment) => experiment.experimentId === selectedId) ?? null,
        [experiments, selectedId],
    );

    const refresh = useCallback(async (preferredId?: string) => {
        try {
            const next = await roleExperimentStore.listExperiments();
            next.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
            setExperiments(next);
            const id = preferredId ?? (selectedIdRef.current || next[0]?.experimentId || '');
            const exists = next.some((item) => item.experimentId === id);
            const activeId = exists ? id : (next[0]?.experimentId ?? '');
            selectedIdRef.current = activeId;
            setSelectedId(activeId);
            setRuns(activeId ? await roleExperimentStore.listRuns(activeId) : []);
            setError('');
        } catch (cause) {
            setError(errorText(cause));
        }
    }, []);

    useEffect(() => {
        let cancelled = false;
        const controllersToAbort = controllers.current;
        void (async () => {
            try {
                await roleService.whenReady();
                const [availableRoles, keys] = await Promise.all([
                    Promise.resolve(roleService.getAllRoles()),
                    Promise.resolve(keyService.getKeys()),
                ]);
                if (cancelled) return;
                setRoles(availableRoles);
                const activeProviders = [...new Set(
                    keys.filter((key) => key.status === 'active' && Boolean(key.key)).map((key) => key.provider),
                )].sort();
                setProviders(activeProviders);
                setProviderId((current) => current || activeProviders[0] || '');
                await refresh();
            } catch (cause) {
                if (!cancelled) setError(errorText(cause));
            }
        })();
        return () => {
            cancelled = true;
            for (const controller of controllersToAbort.values()) controller.abort();
            controllersToAbort.clear();
        };
    }, [refresh]);

    const withBusy = async (id: string, action: () => Promise<void>) => {
        setBusy(id);
        setError('');
        try {
            await action();
        } catch (cause) {
            setError(errorText(cause));
        } finally {
            setBusy('');
            await refresh(selectedIdRef.current || undefined);
        }
    };

    const createExperiment = () => withBusy('create', async () => {
        const record = await roleExperimentRunner.createExperiment({
            agentId: agentId.trim(),
            providerId,
            modelId: modelId.trim(),
            query: query.trim(),
            roleIds: selectedRoles,
            totalRuns,
            scheduleMode: 'round_robin',
            generation: { temperature: 0.7, topP: 0.95, maxOutputTokens: 900 },
            runner: { concurrency, rpmLimit: 30, tpmLimit: 30000 },
            budget: {
                maxRuns: totalRuns * 2,
                maxInputTokens: 40000,
                maxOutputTokens: 20000,
                maxTotalTokens: 60000,
            },
        });
        selectedIdRef.current = record.experimentId;
        setSelectedId(record.experimentId);
        await refresh(record.experimentId);
    });

    const startExperiment = (experimentId: string, resume = false) => withBusy(experimentId, async () => {
        const controller = new AbortController();
        controllers.current.set(experimentId, controller);
        try {
            if (resume) await roleExperimentRunner.resumeExperiment(experimentId, controller.signal);
            else await roleExperimentRunner.executeExperiment(experimentId, controller.signal);
        } finally {
            if (controllers.current.get(experimentId) === controller) controllers.current.delete(experimentId);
        }
        await refresh(experimentId);
    });

    const stopExperiment = (experimentId: string) => withBusy('stop:' + experimentId, async () => {
        await roleExperimentRunner.requestStop(experimentId);
        controllers.current.get(experimentId)?.abort();
        await refresh(experimentId);
    });

    const recoverRun = (run: RoleRunRecord) => {
        const confirmed = window.confirm(
            'Recover this abandoned run? The provider outcome is unknown. Recovery will not repeat the request; a later retry may incur a second provider charge.',
        );
        if (!confirmed) return Promise.resolve();
        return withBusy('recover:' + run.runId, async () => {
            const recovered = await roleExperimentRunner.recoverAbandonedRun(run.runId, run.claimToken);
            if (!recovered) throw new Error('Run ownership changed; recovery was not applied.');
            await refresh(run.experimentId);
        });
    };

    const retryRun = (run: RoleRunRecord) => withBusy('retry:' + run.runId, async () => {
        const controller = new AbortController();
        await roleExperimentRunner.retryFailedRun(run.runId, controller.signal);
        await refresh(run.experimentId);
    });

    const toggleRole = (roleId: string) => {
        setSelectedRoles((current) => current.includes(roleId)
            ? current.filter((id) => id !== roleId)
            : [...current, roleId]);
    };

    return (
        <div style={{ height: '100%', overflow: 'auto', padding: 18, display: 'flex', flexDirection: 'column', gap: 16, color: 'var(--text-primary)' }}>
            <header>
                <h2 style={{ margin: 0, fontSize: 20 }}>Role Stochastic Search</h2>
                <p style={{ margin: '5px 0 0', color: 'var(--text-secondary)', fontSize: 13 }}>
                    Compare frozen role perspectives across a persisted experiment schedule.
                </p>
            </header>

            {error && <div role="alert" style={{ ...cardStyle, borderColor: 'var(--error)', color: 'var(--error)' }}>{error}</div>}

            <section style={cardStyle}>
                <h3 style={{ marginTop: 0 }}>Create experiment</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
                    <label style={{ fontSize: 12 }}>Agent ID
                        <input style={inputStyle} value={agentId} onChange={(event) => setAgentId(event.target.value)} placeholder="Existing agent ID" />
                    </label>
                    <label style={{ fontSize: 12 }}>Provider
                        <select style={inputStyle} value={providerId} onChange={(event) => setProviderId(event.target.value)}>
                            {providers.map((provider) => <option key={provider} value={provider}>{provider}</option>)}
                        </select>
                    </label>
                    <label style={{ fontSize: 12 }}>Model ID
                        <input style={inputStyle} value={modelId} onChange={(event) => setModelId(event.target.value)} placeholder="Exact model ID" />
                    </label>
                    <label style={{ fontSize: 12 }}>Total runs
                        <input style={inputStyle} type="number" min={1} max={200} value={totalRuns} onChange={(event) => setTotalRuns(Number(event.target.value))} />
                    </label>
                    <label style={{ fontSize: 12 }}>Concurrency
                        <input style={inputStyle} type="number" min={1} max={10} value={concurrency} onChange={(event) => setConcurrency(Number(event.target.value))} />
                    </label>
                </div>
                <label style={{ display: 'block', fontSize: 12, marginTop: 10 }}>Research query
                    <textarea style={{ ...inputStyle, minHeight: 82, resize: 'vertical' }} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="What should the role perspectives investigate?" />
                </label>
                <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {roles.map((role) => (
                        <label key={role.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 9px', border: '1px solid var(--border-default)', borderRadius: 8, fontSize: 12 }}>
                            <input type="checkbox" checked={selectedRoles.includes(role.id)} onChange={() => toggleRole(role.id)} />
                            {role.name}
                        </label>
                    ))}
                </div>
                <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <button style={buttonStyle} disabled={busy !== '' || !agentId.trim() || !providerId || !modelId.trim() || !query.trim() || selectedRoles.length < 2 || totalRuns < selectedRoles.length || totalRuns > 200 || concurrency < 1 || concurrency > 10} onClick={() => void createExperiment()}>
                        {busy === 'create' ? 'Creating…' : 'Create experiment'}
                    </button>
                    <span style={{ color: 'var(--text-secondary)', fontSize: 12 }}>Choose 2–12 roles. Role prompts are snapshotted when the experiment is created.</span>
                </div>
            </section>

            <section style={cardStyle}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <h3 style={{ margin: 0 }}>Experiments</h3>
                    <button style={buttonStyle} onClick={() => void refresh()} disabled={busy !== ''}>Refresh</button>
                </div>
                {experiments.length === 0 ? (
                    <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>No role experiments yet.</p>
                ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 8, marginTop: 12 }}>
                        {experiments.map((experiment) => (
                            <button key={experiment.experimentId} onClick={() => { selectedIdRef.current = experiment.experimentId; setSelectedId(experiment.experimentId); void roleExperimentStore.listRuns(experiment.experimentId).then(setRuns).catch((cause) => setError(errorText(cause))); }}
                                style={{ ...buttonStyle, textAlign: 'left', borderColor: selectedId === experiment.experimentId ? 'var(--accent)' : 'var(--border-default)' }}>
                                <strong>{experiment.config.query.slice(0, 72)}</strong>
                                <span style={{ display: 'block', fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>{experiment.status} · {experiment.config.totalRuns} planned</span>
                            </button>
                        ))}
                    </div>
                )}
            </section>

            {selected && (
                <section style={cardStyle}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
                        <div>
                            <h3 style={{ margin: 0 }}>{selected.config.query}</h3>
                            <p style={{ margin: '5px 0 0', color: 'var(--text-secondary)', fontSize: 12 }}>
                                {selected.status} · {selected.config.providerId}/{selected.config.modelId}
                            </p>
                        </div>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            {['created', 'completed_with_errors'].includes(selected.status) && <button style={buttonStyle} disabled={busy !== ''} onClick={() => void startExperiment(selected.experimentId)}>Run</button>}
                            {selected.status === 'stopped' && <button style={buttonStyle} disabled={busy !== ''} onClick={() => void startExperiment(selected.experimentId, true)}>Resume</button>}
                            {['running', 'stopping'].includes(selected.status) && <button style={buttonStyle} disabled={busy !== ''} onClick={() => void stopExperiment(selected.experimentId)}>Stop</button>}
                        </div>
                    </div>
                    <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', margin: '12px 0', fontSize: 12, color: 'var(--text-secondary)' }}>
                        <span>Runs: {selected.budgetUsage?.runs ?? 0}</span>
                        <span>Tokens: {selected.budgetUsage?.totalTokens ?? 0}</span>
                        <span>Budget: {selected.config.budget.maxTotalTokens} tokens</span>
                    </div>
                    <div style={{ display: 'grid', gap: 8 }}>
                        {runs.map((run) => (
                            <article key={run.runId} style={{ border: '1px solid var(--border-default)', borderRadius: 8, padding: 10 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                                    <strong>#{run.slotSeq} · {run.roleName}</strong>
                                    <span style={{ fontSize: 12, color: run.status === 'succeeded' ? 'var(--success)' : run.status === 'failed' ? 'var(--error)' : 'var(--text-secondary)' }}>{run.status}</span>
                                </div>
                                {run.answer && <p style={{ whiteSpace: 'pre-wrap', fontSize: 13, margin: '8px 0' }}>{run.answer}</p>}
                                {run.errorText && <p style={{ color: 'var(--error)', fontSize: 12 }}>{run.errorText}</p>}
                                <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                                    {run.status === 'failed' && <button style={buttonStyle} disabled={busy !== ''} onClick={() => void retryRun(run)}>Retry failed slot</button>}
                                    {run.status === 'running' && <button style={buttonStyle} disabled={busy !== ''} onClick={() => void recoverRun(run)}>Recover abandoned slot…</button>}
                                </div>
                            </article>
                        ))}
                    </div>
                </section>
            )}
        </div>
    );
};

export default RoleStochasticSearchPanel;
