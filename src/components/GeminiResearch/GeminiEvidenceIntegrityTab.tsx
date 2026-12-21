import React, { useCallback, useState } from 'react';
import { AlertTriangle, Database, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import type {
    GeminiEvidenceIntegrityReport,
    GeminiResearchTension,
    IGeminiResearchService,
} from '../../kernel/contracts/gemini-research';
import { buildGeminiEvidenceIntegrityReport } from '../../kernel/services/gemini-evidence-integrity';
import { buildGeminiEvidenceDependencyGraph } from '../../kernel/services/gemini-evidence-graph';

interface Props {
    service: IGeminiResearchService;
    sessionId: string;
    tensions?: GeminiResearchTension[];
}

const cardStyle: React.CSSProperties = {
    background: 'rgba(255,255,255,0.04)',
    borderRadius: 12,
    border: 'var(--1px solid var(--border-subtle))',
    padding: 16,
    marginBottom: 12,
};

export const GeminiEvidenceIntegrityTab: React.FC<Props> = ({ service, sessionId, tensions = [] }) => {
    const [report, setReport] = useState<GeminiEvidenceIntegrityReport | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const graph = report ? buildGeminiEvidenceDependencyGraph(report) : null;

    const handleRun = useCallback(async () => {
        if (!sessionId || !service || loading) return;
        setLoading(true);
        setError(null);
        try {
            const [claims, anomalies] = await Promise.all([
                service.analyzeClaims(sessionId),
                service.detectAnomalies(sessionId),
            ]);
            setReport(buildGeminiEvidenceIntegrityReport(claims, anomalies, tensions));
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Evidence integrity analysis failed.');
            setReport(null);
        } finally {
            setLoading(false);
        }
    }, [sessionId, service, tensions, loading]);

    return (
        <div>
            <div style={{ ...cardStyle, display: 'flex', alignItems: 'center', gap: 10 }}>
                <ShieldCheck size={18} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                <div style={{ flex: 1, color: 'var(--slate-400)', fontSize: '0.8rem', lineHeight: 1.5 }}>
                    Unifies Fact-Check, contradiction positions and anomaly findings into one request-local evidence register.
                    Existing source records are deduplicated by canonical HTTP(S) URL. Freshness describes when the adapter retrieved a record, not when its publication was written. Domain clusters are hints, not proof of independent publishers; no new model call is made for the merge.
                </div>
                <button
                    onClick={handleRun}
                    disabled={!sessionId || loading || !service}
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '8px 12px',
                        borderRadius: 8,
                        border: 'none',
                        background: '#0d9488',
                        color: '#fff',
                        cursor: 'pointer',
                        opacity: !sessionId || loading ? 0.5 : 1,
                        whiteSpace: 'nowrap',
                    }}
                >
                    {loading ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
                    {loading ? 'Analyzing...' : 'Build integrity report'}
                </button>
            </div>

            {!sessionId && (
                <div style={{ ...cardStyle, color: 'var(--slate-400)' }}>
                    Select a research session to build its evidence integrity report.
                </div>
            )}
            {error && (
                <div role="alert" style={{ ...cardStyle, color: 'var(--error)' }}>{error}</div>
            )}
            {report && (
                <>
                    <div style={{ ...cardStyle, display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            {report.status === 'complete'
                                ? <ShieldCheck size={20} style={{ color: 'var(--success)' }} />
                                : <AlertTriangle size={20} style={{ color: 'var(--warning)' }} />}
                            <strong style={{ color: 'var(--slate-200)' }}>
                                {report.status === 'complete' ? 'Evidence review completed' : 'Evidence review inconclusive'}
                            </strong>
                        </div>
                        <span style={{ color: 'var(--slate-400)', fontSize: '0.8rem' }}>
                            {report.evidence.length} unique sources
                        </span>
                        <span style={{ color: 'var(--slate-400)', fontSize: '0.8rem' }}>
                            {report.claims.length} claims
                        </span>
                        <span style={{ color: 'var(--slate-400)', fontSize: '0.8rem' }}>
                            {report.tensions.length} tensions
                        </span>
                        <span style={{ color: 'var(--slate-400)', fontSize: '0.8rem' }}>
                            {report.anomalies.length} anomalies
                        </span>
                    </div>


                    {graph && (
                        <section style={cardStyle} aria-label="Evidence dependency graph">
                            <h3 style={{ margin: '0 0 6px', color: 'var(--slate-200)', fontSize: '0.95rem' }}>
                                Evidence dependency graph
                            </h3>
                            <div style={{ color: 'var(--slate-500)', fontSize: '0.72rem', marginBottom: 12 }}>
                                Request-local relationship view · {graph.nodes.length} nodes · {graph.edges.length} links.
                                Links represent recorded references, not proof of truth or causality.
                                {graph.diagnostics.length > 0 && (
                                    <div role="status" style={{ marginTop: 8, color: 'var(--warning)', fontSize: '0.72rem' }}>
                                        {graph.diagnostics.length} graph integrity warning(s): {graph.diagnostics.map((item) => item.message).join(' · ')}
                                    </div>
                                )}
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
                                <div>
                                    <strong style={{ color: 'var(--slate-300)', fontSize: '0.78rem' }}>Nodes</strong>
                                    {graph.nodes.length === 0 && <div style={{ color: 'var(--slate-500)', fontSize: '0.75rem', marginTop: 6 }}>No graph nodes.</div>}
                                    {graph.nodes.map((node) => (
                                        <div key={node.id} style={{ borderTop: '1px solid var(--border-subtle)', padding: '7px 0', marginTop: 5 }}>
                                            <div style={{ color: 'var(--slate-200)', fontSize: '0.76rem', fontWeight: 600 }}>
                                                {node.type.replace('_', ' ')} · {node.id}
                                            </div>
                                            <div style={{ color: 'var(--slate-400)', fontSize: '0.74rem', overflowWrap: 'anywhere' }}>{node.label}</div>
                                            {node.detail && <div style={{ color: 'var(--slate-500)', fontSize: '0.68rem', overflowWrap: 'anywhere' }}>{node.detail}</div>}
                                            {node.status && <div style={{ color: 'var(--slate-500)', fontSize: '0.66rem' }}>Status: {node.status}</div>}
                                        </div>
                                    ))}
                                </div>
                                <div>
                                    <strong style={{ color: 'var(--slate-300)', fontSize: '0.78rem' }}>Relationships</strong>
                                    {graph.edges.length === 0 && <div style={{ color: 'var(--slate-500)', fontSize: '0.75rem', marginTop: 6 }}>No validated links.</div>}
                                    {graph.edges.map((edge) => (
                                        <div key={edge.id} style={{ borderTop: '1px solid var(--border-subtle)', padding: '7px 0', marginTop: 5 }}>
                                            <div style={{ color: 'var(--slate-400)', fontSize: '0.7rem' }}>{edge.type.replace('_', ' ')}</div>
                                            <div style={{ color: 'var(--slate-200)', fontSize: '0.72rem', overflowWrap: 'anywhere' }}>
                                                {edge.from} → {edge.to}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </section>
                    )}

                    {report.evidence.length > 0 && (
                        <section style={cardStyle}>
                            <h3 style={{ margin: '0 0 12px', color: 'var(--slate-200)', fontSize: '0.95rem' }}>
                                <Database size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                                Unified evidence register
                            </h3>
                            {report.evidence.map((item) => (
                                <div key={item.integrityId} style={{ padding: '10px 0', borderTop: '1px solid var(--border-subtle)' }}>
                                    <div style={{ color: 'var(--slate-200)', fontWeight: 600, fontSize: '0.82rem' }}>
                                        [{item.integrityId}] {item.title}
                                    </div>
                                    <div style={{ color: 'var(--slate-500)', fontSize: '0.72rem', marginTop: 3, overflowWrap: 'anywhere' }}>
                                        {item.uri}
                                    </div>
                                    <div style={{ color: 'var(--slate-400)', fontSize: '0.78rem', marginTop: 5 }}>
                                        {item.snippet}
                                    </div>
                                    <div style={{ color: 'var(--slate-500)', fontSize: '0.68rem', marginTop: 5 }}>
                                        {item.sourceType} · record age: {item.ageDays === null ? 'unknown' : `${item.ageDays}d`} ({item.freshness}) · cluster {item.sourceClusterId} ({item.sourceClusterReason}) · not independently corroborated · {item.references.length} references
                                    </div>
                                </div>
                            ))}
                        </section>
                    )}

                    <section style={cardStyle}>
                        <h3 style={{ margin: '0 0 10px', color: 'var(--slate-200)', fontSize: '0.95rem' }}>Fact-check results</h3>
                        {report.claims.length === 0 && <div style={{ color: 'var(--slate-500)', fontSize: '0.8rem' }}>No claim analyses were returned.</div>}
                        {report.claims.map((claim) => (
                            <div key={claim.claimId} style={{ padding: '8px 0', borderTop: '1px solid var(--border-subtle)' }}>
                                <div style={{ color: 'var(--slate-200)', fontSize: '0.82rem' }}>{claim.claim}</div>
                                <div style={{ color: 'var(--slate-400)', fontSize: '0.72rem', marginTop: 4 }}>
                                    {claim.assessment} · {Math.round(claim.confidence * 100)}% model confidence (not calibrated) · {claim.evidenceContext.citedSourceCount} cited records · {claim.evidenceContext.distinctDomainCount} domains ({claim.evidenceContext.sourceDiversity}) · record freshness: {claim.evidenceContext.freshness} · {claim.integrityEvidenceIds.map((id) => `[${id}]`).join(', ') || 'no linked evidence'}
                                </div>
                            </div>
                        ))}
                    </section>

                    {report.tensions.length > 0 && (
                        <section style={cardStyle}>
                            <h3 style={{ margin: '0 0 10px', color: 'var(--slate-200)', fontSize: '0.95rem' }}>Retrieved-source disagreements</h3>
                            {report.tensions.map((tension, index) => (
                                <div key={`${tension.topic}:${index}`} style={{ padding: '8px 0', borderTop: '1px solid var(--border-subtle)' }}>
                                    <strong style={{ color: 'var(--slate-200)', fontSize: '0.82rem' }}>{tension.topic}</strong>
                                    {tension.positions.map((position, positionIndex) => (
                                        <div key={positionIndex} style={{ marginTop: 6, color: 'var(--slate-400)', fontSize: '0.78rem' }}>
                                            {position.label}: {position.summary} · {position.integrityEvidenceIds.map((id) => `[${id}]`).join(', ')}
                                        </div>
                                    ))}
                                    <div style={{ color: 'var(--slate-500)', fontSize: '0.68rem', marginTop: 5 }}>Unresolved; disagreement is not adjudicated.</div>
                                </div>
                            ))}
                        </section>
                    )}

                    <section style={cardStyle}>
                        <h3 style={{ margin: '0 0 10px', color: 'var(--slate-200)', fontSize: '0.95rem' }}>Anomaly findings</h3>
                        {report.anomalies.length === 0 && <div style={{ color: 'var(--slate-500)', fontSize: '0.8rem' }}>No validated anomaly findings in this scan.</div>}
                        {report.anomalies.map((anomaly, index) => (
                            <div key={index} style={{ padding: '8px 0', borderTop: '1px solid var(--border-subtle)' }}>
                                <div style={{ color: 'var(--slate-200)', fontSize: '0.82rem', fontWeight: 600 }}>
                                    {anomaly.type} · {anomaly.severity} · {anomaly.evidenceBasis}
                                </div>
                                <div style={{ color: 'var(--slate-400)', fontSize: '0.78rem', marginTop: 4 }}>{anomaly.description}</div>
                                <div style={{ color: 'var(--slate-500)', fontSize: '0.7rem', marginTop: 4 }}>
                                    Evidence: {anomaly.integrityEvidenceIds.map((id) => `[${id}]`).join(', ') || 'none'} · Claims: {anomaly.affectedClaimIds.join(', ') || 'none'}
                                </div>
                            </div>
                        ))}
                    </section>
                </>
            )}
        </div>
    );
};
