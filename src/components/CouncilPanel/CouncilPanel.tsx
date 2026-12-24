/**
 * CouncilPanel — D2.1 Fleet — Councils canonical wiring.
 *
 * Path: Fleet — Councils → councilStore → CouncilService → Dexie councilSessions/Messages/Votes.
 * No new runtime, no ArgTech, no Provenance — wiring only.
 * Mobile: stacked via ResponsiveShell (isMobile ? 1fr : 380px 1fr).
 */

import React, { useEffect, useState } from 'react';
import { useAutoClearError } from '../../hooks/useAutoClearError';
import { useCouncilStore } from '../../stores/councilStore';
import { useResponsive } from '../Layout/ResponsiveShell';
import { lazyService } from '../../kernel/service-helper';
import { invalidateLazyServiceNotFound } from '../../kernel/service-helper';
import type { ICouncilService } from '../../kernel/contracts/council';
import { seedCouncilDemo } from '../../kernel/services/council/council-demo-seed';
import type { CouncilSession, CouncilRoleKind } from '../../kernel/types/council-types';
import type { RoleVisualKind } from '../../kernel/types/role-types';
import { RoleCharacter } from '../Common/RoleCharacter';
import { AgentDisplay } from '../Common/AgentDisplay';
import { orchestrator } from '../../kernel/instances';
import { resolveAgentIdentity, UNKNOWN_AGENT_LABEL } from '../../kernel/services/agent-identity';

const councilService = lazyService<ICouncilService>('councilService');

const COUNCIL_ASSIGNABLE_ROLES = [
    'proponent',
    'opponent',
    'researcher',
    'fact_checker',
] as const satisfies readonly CouncilRoleKind[];
const COUNCIL_ROLE_DEFAULT_NAMES: Record<(typeof COUNCIL_ASSIGNABLE_ROLES)[number], string> = {
    proponent: 'Proponent',
    opponent: 'Opponent',
    researcher: 'Researcher',
    fact_checker: 'Fact Checker',
};

const COUNCIL_ROLE_VISUAL: Record<CouncilRoleKind, RoleVisualKind> = {
    proponent: 'creative',
    opponent: 'analysis',
    researcher: 'research',
    fact_checker: 'chemistry',
    judge: 'management',
    moderator: 'general',
};

const btn: React.CSSProperties = {
    padding: '0.4rem 0.8rem',
    borderRadius: 6,
    cursor: 'pointer',
    border: '1px solid var(--border-default)',
    background: 'transparent',
    color: 'inherit',
};
const primaryBtn: React.CSSProperties = {
    ...btn,
    background: 'var(--accent)',
    color: 'var(--on-accent)',
    fontWeight: 700,
};
const card: React.CSSProperties = {
    border: '1px solid var(--border-default)',
    borderRadius: 8,
    padding: '0.6rem 0.8rem',
    marginBottom: '0.5rem',
};
const inputStyle: React.CSSProperties = {
    padding: '0.4rem 0.6rem',
    borderRadius: 6,
    border: '1px solid var(--border-default)',
    background: 'var(--surface)',
    color: 'var(--text-main)',
    width: '100%',
    boxSizing: 'border-box',
};

export const CouncilPanel: React.FC = () => {
    const { isMobile } = useResponsive();
    const [agentByRole, setAgentByRole] = useState<Partial<Record<CouncilRoleKind, string>>>({});
    const [judgeAgentId, setJudgeAgentId] = useState('');
    let topology: ReturnType<typeof orchestrator.getActiveTopology> | null = null;
    try {
        topology = orchestrator.getActiveTopology();
    } catch {
        // Councils can render before the orchestration service is registered.
    }
    const availableAgents = (topology?.nodes ?? [])
        .filter((node) => node && (node.type === 'agent' || node.type === 'router'))
        .map((node) => {
            const identity = resolveAgentIdentity(node.id);
            return {
                id: node.id,
                name: identity.displayName !== UNKNOWN_AGENT_LABEL
                    ? identity.displayName
                    : (node.label?.trim() || UNKNOWN_AGENT_LABEL),
            };
        });
    const sessions = useCouncilStore((s) => s.sessions);
    const activeId = useCouncilStore((s) => s.activeSessionId);
    const refresh = useCouncilStore((s) => s.refresh);
    const select = useCouncilStore((s) => s.select);
    const [topic, setTopic] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const clearError = useAutoClearError(setError);
    const [detail, setDetail] = useState<CouncilSession | null>(null);
    const [msgBody, setMsgBody] = useState('');
    const [factClaim, setFactClaim] = useState('');

    useEffect(() => {
        void refresh();
    }, [refresh]);

    useEffect(() => {
        if (!activeId) {
            setDetail(null);
            return;
        }
        try {
            councilService
                .getSession(activeId)
                .then(setDetail)
                .catch((e) => {
                    setError(e instanceof Error ? e.message : String(e));
                    clearError();
                });
        } catch (e) {
            // The lazy proxy can throw synchronously (unregistered service) —
            // that path never reaches the promise .catch above.
            setDetail(null);
            setError(e instanceof Error ? e.message : String(e));
            clearError();
        }
    }, [activeId, sessions, clearError]);

    const run = async (fn: () => Promise<unknown>) => {
        setBusy(true);
        setError(null);
        try {
            await fn();
            await refresh();
            if (activeId) {
                const d = await councilService.getSession(activeId);
                setDetail(d);
            }
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
            clearError();
        } finally {
            setBusy(false);
        }
    };

    const create = async () => {
        if (!topic.trim()) return;
        await run(async () => {
            const hasAgentAssignments = COUNCIL_ASSIGNABLE_ROLES.some((kind) => Boolean(agentByRole[kind]));
            const participants = hasAgentAssignments
                ? COUNCIL_ASSIGNABLE_ROLES.map((kind) => {
                      const agent = availableAgents.find((candidate) => candidate.id === agentByRole[kind]);
                      return {
                          name: agent?.name ?? COUNCIL_ROLE_DEFAULT_NAMES[kind],
                          ...(agent ? { agentId: agent.id } : {}),
                          kind,
                      };
                  })
                : [];
            const s = await councilService.createSession({
                topic: topic.trim(),
                participants,
                judges: judgeAgentId
                    ? [{
                          agentId: judgeAgentId,
                          name: availableAgents.find((agent) => agent.id === judgeAgentId)?.name ?? 'Judge',
                      }]
                    : undefined,
                config: { topic: topic.trim(), doubleBlind: true, factGathering: true },
            });
            setAgentByRole({});
            setJudgeAgentId('');
            select(s.id);
            setTopic('');
        });
    };

    const seedDemo = async () => {
        await run(async () => {
            // The councilService lazy proxy can throw ServiceNotRegisteredError
            // if the first resolution attempt raced container init (dev HMR /
            // slow boot): drop the negative cache and retry — the factory
            // itself is unconditional, so a retry resolves it.
            let lastError: unknown = null;
            for (let attempt = 0; attempt < 3; attempt++) {
                try {
                    invalidateLazyServiceNotFound('councilService');
                    const s = await seedCouncilDemo(councilService);
                    select(s.id);
                    return;
                } catch (e) {
                    lastError = e;
                    const msg = e instanceof Error ? e.message : String(e);
                    if (!msg.includes('ServiceNotRegisteredError')) throw e;
                    await new Promise((r) => setTimeout(r, 500));
                }
            }
            throw lastError;
        });
    };

    return (
        <div
            style={{
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.75rem',
                overflow: 'hidden',
                padding: '0.75rem 0',
            }}
        >
            <div>
                <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Fleet — Councils</h2>
                <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', opacity: 0.6 }}>
                    Canonical wiring: Store → CouncilService → Dexie (no new runtime, no
                    ArgTech/Provenance)
                </p>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <input
                    style={{ ...inputStyle, flex: '1 1 260px' }}
                    placeholder="Topic — e.g. Should we prioritize X?"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                />
                <button
                    style={btn}
                    disabled={busy}
                    onClick={() => void seedDemo()}
                    title="Load demo council"
                    aria-label="Load demo council"
                >
                    ☕
                </button>
                <button
                    style={primaryBtn}
                    disabled={busy || !topic.trim()}
                    onClick={() => void create()}
                >
                    Create Council
                </button>
                <button style={btn} disabled={busy} onClick={() => void refresh()}>
                    Refresh
                </button>
            </div>

            {availableAgents.length > 0 && (
                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(4, minmax(0, 1fr))', gap: '0.45rem' }}>
                    {COUNCIL_ASSIGNABLE_ROLES.map((kind) => (
                        <label key={kind} style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.72rem', opacity: 0.9 }}>
                            <span>{kind.replace('_', ' ')}</span>
                            <select
                                aria-label={`${kind.replace('_', ' ')} agent`}
                                value={agentByRole[kind] ?? ''}
                                onChange={(event) => setAgentByRole((current) => ({ ...current, [kind]: event.target.value || undefined }))}
                                style={inputStyle}
                                disabled={busy}
                            >
                                <option value="">Default role character</option>
                                {availableAgents.map((agent) => (
                                    <option key={agent.id} value={agent.id}>{agent.name}</option>
                                ))}
                            </select>
                        </label>
                    ))}
                </div>
            )}
            {availableAgents.length > 0 && (
                <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', maxWidth: isMobile ? '100%' : 280, fontSize: '0.72rem' }}>
                    <span>Judge agent</span>
                    <select
                        aria-label="Judge agent"
                        value={judgeAgentId}
                        onChange={(event) => setJudgeAgentId(event.target.value)}
                        style={inputStyle}
                        disabled={busy}
                    >
                        <option value="">Default judge</option>
                        {availableAgents.map((agent) => (
                            <option key={agent.id} value={agent.id}>{agent.name}</option>
                        ))}
                    </select>
                </label>
            )}
            {error && <p style={{ color: 'var(--error)', margin: 0 }}>{error}</p>}

            <div
                style={{
                    flex: 1,
                    display: 'grid',
                    gridTemplateColumns: isMobile ? '1fr' : '380px 1fr',
                    gap: '0.75rem',
                    minHeight: 0,
                    overflow: 'hidden',
                }}
            >
                {/* List */}
                <div
                    style={{
                        overflowY: 'auto',
                        border: '1px solid var(--border-default)',
                        borderRadius: 8,
                        padding: '0.5rem',
                    }}
                >
                    <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: '0.5rem' }}>
                        Sessions ({sessions.length})
                    </div>
                    {sessions.length === 0 && (
                        <p style={{ opacity: 0.5, fontSize: '0.85rem' }}>
                            No councils yet — create one.
                        </p>
                    )}
                    {sessions.map((s) => (
                        <div
                            key={s.id}
                            onClick={() => select(s.id)}
                            style={{
                                ...card,
                                cursor: 'pointer',
                                background:
                                    activeId === s.id ? 'var(--purple-tint)' : 'transparent',
                                borderColor: activeId === s.id ? 'var(--accent)' : 'var(--border-default)',
                            }}
                        >
                            <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                                {(s.topic ?? '').slice(0, 80)}
                            </div>
                            <div style={{ fontSize: '0.75rem', opacity: 0.6 }}>
                                {s.phase} · {s.status} · {(s.messages ?? []).length} msgs ·{' '}
                                {(s.facts ?? []).length} facts · {(s.scores ?? []).length} judges{' '}
                                {s.winnerId ? `· winner ${s.winnerId.slice(0, 8)}` : ''}
                            </div>
                        </div>
                    ))}
                </div>

                {/* Detail */}
                <div
                    style={{
                        overflowY: 'auto',
                        border: '1px solid var(--border-default)',
                        borderRadius: 8,
                        padding: '0.75rem',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.6rem',
                    }}
                >
                    {!detail && (
                        <p style={{ opacity: 0.5 }}>Select a council to see detail / act.</p>
                    )}
                    {detail && (
                        <>
                            <div style={{ fontWeight: 700 }}>{detail.topic}</div>
                            <div style={{ fontSize: '0.75rem', opacity: 0.7 }}>
                                {detail.phase} · {detail.status} · aliases:{' '}
                                {detail.aliases ? Object.values(detail.aliases).join(', ') : '—'}
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.55rem' }}>
                                <span style={{ fontSize: '0.75rem', opacity: 0.7 }}>Participants:</span>
                                {(detail.participants ?? []).length === 0 && (
                                    <span style={{ fontSize: '0.75rem', opacity: 0.6 }}>—</span>
                                )}
                                {(detail.participants ?? []).map((participant) => (
                                    <div
                                        key={participant.id}
                                        title={`${participant.kind}${participant.lensId ? ` · ${participant.lensId}` : ''}`}
                                        style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '0.35rem',
                                            padding: '0.2rem 0.45rem 0.2rem 0.2rem',
                                            border: '1px solid var(--border-default)',
                                            borderRadius: 999,
                                            background: 'var(--surface-alt)',
                                            fontSize: '0.75rem',
                                        }}
                                    >
                                        {participant.agentId ? (
                                            <AgentDisplay
                                                agentId={participant.agentId}
                                                variant="compact"
                                                size={30}
                                                showModel={false}
                                                showProvider={false}
                                            />
                                        ) : (
                                            <>
                                                <RoleCharacter
                                                    seed={participant.id}
                                                    kind={COUNCIL_ROLE_VISUAL[participant.kind]}
                                                    size={30}
                                                    label={participant.name}
                                                />
                                                <span style={{ fontWeight: 600 }}>{participant.name}</span>
                                            </>
                                        )}
                                        <span style={{ opacity: 0.6 }}>{participant.kind.replace('_', ' ')}</span>
                                    </div>
                                ))}
                            </div>
                            <div style={{ fontSize: '0.75rem', opacity: 0.7 }}>
                                Judges:{' '}
                                {(detail.judges ?? []).length > 0 ? (
                                    (detail.judges ?? []).map((judge) => (
                                        <span key={judge.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginRight: 8 }}>
                                            {judge.agentId ? (
                                                <AgentDisplay agentId={judge.agentId} variant="compact" size={22} showModel={false} showProvider={false} />
                                            ) : judge.name}
                                            <span>w{judge.weight ?? 1}</span>
                                        </span>
                                    ))
                                ) : '—'}{' '}
                                {detail.winnerId ? `→ winner ${detail.winnerId}` : ''}
                            </div>
                            {detail.summary && (
                                <div
                                    style={{
                                        fontSize: '0.8rem',
                                        background: 'var(--purple-tint)',
                                        padding: '0.5rem',
                                        borderRadius: 6,
                                    }}
                                >
                                    {detail.summary}
                                </div>
                            )}

                            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                                <button
                                    style={btn}
                                    disabled={busy}
                                    onClick={() =>
                                        void run(() => councilService.advancePhase(detail.id))
                                    }
                                >
                                    Advance Phase
                                </button>
                                <button
                                    style={primaryBtn}
                                    disabled={busy}
                                    onClick={() =>
                                        void run(() => councilService.conclude(detail.id))
                                    }
                                >
                                    Conclude (tally)
                                </button>
                                <button
                                    style={btn}
                                    disabled={busy}
                                    onClick={() => void run(() => councilService.abort(detail.id))}
                                >
                                    Abort
                                </button>
                            </div>

                            <div
                                style={{
                                    borderTop: '1px solid var(--border-default)',
                                    paddingTop: '0.5rem',
                                    marginTop: '0.25rem',
                                }}
                            >
                                <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                                    Forum / Whisper (double-blind)
                                </div>
                                <div
                                    style={{
                                        maxHeight: 160,
                                        overflowY: 'auto',
                                        marginTop: '0.4rem',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: '0.3rem',
                                    }}
                                >
                                    {(detail.messages ?? []).length === 0 && (
                                        <span style={{ opacity: 0.5, fontSize: '0.8rem' }}>
                                            No messages
                                        </span>
                                    )}
                                    {(detail.messages ?? []).slice(-20).map((m) => (
                                        <div
                                            key={m.id}
                                            style={{
                                                fontSize: '0.78rem',
                                                background:
                                                    m.channel === 'whisper'
                                                        ? 'rgba(245,158,11,0.08)'
                                                        : 'var(--surface-alt)',
                                                padding: '0.35rem 0.5rem',
                                                borderRadius: 6,
                                            }}
                                        >
                                            <b>{m.channel}</b> {(m.authorId ?? '?').slice(0, 8)}→
                                            {m.toId?.slice(0, 8) ?? 'forum'}:{' '}
                                            {(m.body ?? '').slice(0, 200)}
                                        </div>
                                    ))}
                                </div>
                                <div
                                    style={{ display: 'flex', gap: '0.4rem', marginTop: '0.4rem' }}
                                >
                                    <input
                                        style={{ ...inputStyle, flex: 1 }}
                                        placeholder="Forum message (first participant)"
                                        value={msgBody}
                                        onChange={(e) => setMsgBody(e.target.value)}
                                    />
                                    <button
                                        style={btn}
                                        disabled={busy || !msgBody.trim()}
                                        onClick={() => {
                                            const author = detail.participants[0]?.id;
                                            if (!author) return;
                                            void run(() =>
                                                councilService
                                                    .postMessage(detail.id, author, msgBody.trim())
                                                    .then(() => setMsgBody('')),
                                            );
                                        }}
                                    >
                                        Post
                                    </button>
                                </div>
                            </div>

                            <div style={{ borderTop: '1px solid var(--border-default)', paddingTop: '0.5rem' }}>
                                <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                                    Facts ({(detail.facts ?? []).length})
                                </div>
                                {(detail.facts ?? []).slice(-5).map((f) => (
                                    <div key={f.id} style={{ fontSize: '0.78rem', opacity: 0.8 }}>
                                        {f.verdict} — {(f.claim ?? '').slice(0, 120)}{' '}
                                        {f.sources?.length ? `· sources ${f.sources.length}` : ''}
                                    </div>
                                ))}
                                <div
                                    style={{ display: 'flex', gap: '0.4rem', marginTop: '0.4rem' }}
                                >
                                    <input
                                        style={{ ...inputStyle, flex: 1 }}
                                        placeholder="Fact claim (researcher)"
                                        value={factClaim}
                                        onChange={(e) => setFactClaim(e.target.value)}
                                    />
                                    <button
                                        style={btn}
                                        disabled={busy || !factClaim.trim()}
                                        onClick={() => {
                                            const researcher =
                                                detail.participants.find(
                                                    (p) =>
                                                        p.kind === 'researcher' ||
                                                        p.kind === 'fact_checker',
                                                )?.id ?? detail.participants[0]?.id;
                                            if (!researcher) return;
                                            void run(() =>
                                                councilService
                                                    .submitFact(
                                                        detail.id,
                                                        researcher,
                                                        factClaim.trim(),
                                                        'unverifiable',
                                                        [],
                                                    )
                                                    .then(() => setFactClaim('')),
                                            );
                                        }}
                                    >
                                        Add Fact
                                    </button>
                                </div>
                            </div>

                            <div style={{ borderTop: '1px solid var(--border-default)', paddingTop: '0.5rem' }}>
                                <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                                    Judging ({(detail.scores ?? []).length})
                                </div>
                                {(detail.scores ?? []).slice(-5).map((score, i) => {
                                    const judge = detail.judges.find((candidate) => candidate.id === score.judgeId);
                                    return (
                                        <div key={i} style={{ fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                                            {judge?.agentId ? (
                                                <AgentDisplay agentId={judge.agentId} variant="compact" size={20} showModel={false} showProvider={false} />
                                            ) : (
                                                <span>{judge?.name ?? 'Judge'}</span>
                                            )}
                                            <span>→ {score.winnerId} {score.blind ? '(blind)' : ''}</span>
                                        </div>
                                    );
                                })}
                                <button
                                    style={btn}
                                    disabled={busy}
                                    onClick={() => {
                                        const judge = detail.judges[0]?.id;
                                        const pick = detail.participants[0]?.id;
                                        if (!judge || !pick) return;
                                        void run(() =>
                                            councilService.submitJudgeScore(
                                                detail.id,
                                                judge,
                                                pick,
                                                {},
                                                'wiring check',
                                            ),
                                        );
                                    }}
                                >
                                    Judge (first judge → first participant)
                                </button>
                            </div>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
};

export default CouncilPanel;
