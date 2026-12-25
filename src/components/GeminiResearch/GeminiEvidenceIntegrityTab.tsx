import React, { useCallback, useState } from 'react';
import { AlertTriangle, Database, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import type {
    GeminiEvidenceIntegrityReport,
    GeminiResearchTension,
    IGeminiResearchService,
} from '../../kernel/contracts/gemini-research';
import { buildGeminiEvidenceIntegrityReport } from '../../kernel/services/gemini-evidence-integrity';
import { analyzeGeminiEvidenceGraph, buildGeminiEvidenceDependencyGraph, filterGeminiEvidenceDependencyGraph, traceGeminiEvidenceDependencyGraph } from '../../kernel/services/gemini-evidence-graph';
import type { GeminiEvidenceGraphNode, GeminiEvidenceGraphNodeType } from '../../kernel/services/gemini-evidence-graph';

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
    const [graphQuery, setGraphQuery] = useState('');
    const [graphType, setGraphType] = useState<GeminiEvidenceGraphNodeType | 'all'>('all');
    const [selectedGraphNodeId, setSelectedGraphNodeId] = useState<string | null>(null);
    const [traceRootId, setTraceRootId] = useState<string | null>(null);
    const graph = report ? buildGeminiEvidenceDependencyGraph(report) : null;
    const graphInsights = graph ? analyzeGeminiEvidenceGraph(graph) : null;
    const filteredGraph = graph ? filterGeminiEvidenceDependencyGraph(graph, { query: graphQuery, type: graphType }) : null;
    const visibleGraphNodes = filteredGraph?.nodes ?? [];
    const visibleGraphEdges = filteredGraph?.edges ?? [];
    const selectedGraphNode = graph?.nodes.find((node) => node.id === selectedGraphNodeId) ?? null;
    const selectedGraphEdges = selectedGraphNode
        ? graph?.edges.filter((edge) => edge.from === selectedGraphNode.id || edge.to === selectedGraphNode.id) ?? []
        : [];
    const graphNodeById = new Map<string, GeminiEvidenceGraphNode>(graph?.nodes.map((node) => [node.id, node] as const) ?? []);
    const graphTrace = graph && traceRootId ? traceGeminiEvidenceDependencyGraph(graph, traceRootId) : null;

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
                            {graphInsights && (
                                <div style={{ marginBottom: 14, padding: 12, borderRadius: 8, border: '1px solid var(--border-subtle)', background: 'rgba(255,255,255,0.025)' }}>
                                    <strong style={{ color: 'var(--slate-200)', fontSize: '0.82rem' }}>Graph insights</strong>
                                    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', margin: '8px 0', color: 'var(--slate-400)', fontSize: '0.7rem' }}>
                                        <span>{graphInsights.connectedNodeCount} connected</span>
                                        <span>{graphInsights.isolatedNodeCount} isolated</span>
                                        <span>{graphInsights.connectorCount} cross-type connectors</span>
                                        <span>{graphInsights.claimsWithoutEvidence} claims without evidence links</span>
                                        <span>{graphInsights.claimsWithSingleEvidence} claims with one evidence link</span>
                                    </div>
                                    <div style={{ color: 'var(--slate-500)', fontSize: '0.68rem', marginBottom: 8 }}>
                                        Structural signals only. Connector degree does not measure importance; evidence-link counts do not assess truth, source quality or independence.
                                    </div>
                                    {graphInsights.insights.length === 0 && (
                                        <div style={{ color: 'var(--slate-500)', fontSize: '0.72rem' }}>No structural insights for this graph.</div>
                                    )}
                                    {graphInsights.insights.map((insight, index) => (
                                        <div key={`${insight.code}:${insight.nodeId}:${index}`} style={{ display: 'flex', alignItems: 'center', gap: 8, borderTop: '1px solid var(--border-subtle)', padding: '7px 0' }}>
                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                <div style={{ color: 'var(--slate-300)', fontSize: '0.72rem', fontWeight: 600 }}>{insight.title} · {insight.nodeId}</div>
                                                <div style={{ color: 'var(--slate-500)', fontSize: '0.68rem' }}>{insight.detail}</div>
                                            </div>
                                            <button type="button" onClick={() => setSelectedGraphNodeId(insight.nodeId)} style={{ border: 'none', background: 'transparent', color: 'var(--accent)', cursor: 'pointer', fontSize: '0.68rem' }}>Inspect</button>
                                        </div>
                                    ))}
                                </div>
                            )}
                            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
                                <input
                                    aria-label="Search graph nodes"
                                    type="search"
                                    value={graphQuery}
                                    onChange={(event) => setGraphQuery(event.target.value)}
                                    placeholder="Search IDs, labels, details..."
                                    style={{ flex: '1 1 220px', minWidth: 180, padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border-subtle)', background: 'var(--surface-secondary)', color: 'var(--slate-200)' }}
                                />
                                <select
                                    aria-label="Filter graph node type"
                                    value={graphType}
                                    onChange={(event) => setGraphType(event.target.value as GeminiEvidenceGraphNodeType | 'all')}
                                    style={{ flex: '0 1 190px', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border-subtle)', background: 'var(--surface-secondary)', color: 'var(--slate-200)' }}
                                >
                                    <option value="all">All node types</option>
                                    <option value="claim">Claims</option>
                                    <option value="evidence">Evidence</option>
                                    <option value="source_cluster">Source clusters</option>
                                    <option value="tension">Tensions</option>
                                    <option value="position">Positions</option>
                                    <option value="anomaly">Anomalies</option>
                                </select>
                                <button
                                    type="button"
                                    onClick={() => { setGraphQuery(''); setGraphType('all'); setSelectedGraphNodeId(null); setTraceRootId(null); }}
                                    style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border-subtle)', background: 'transparent', color: 'var(--slate-300)', cursor: 'pointer' }}
                                >
                                    Reset
                                </button>
                            </div>
                            <div style={{ color: 'var(--slate-500)', fontSize: '0.7rem', marginBottom: 8 }}>
                                Showing {visibleGraphNodes.length} of {graph?.nodes.length ?? 0} nodes and {visibleGraphEdges.length} of {graph?.edges.length ?? 0} links. Select a node to inspect its direct relationships.
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
                                <div>
                                    <strong style={{ color: 'var(--slate-300)', fontSize: '0.78rem' }}>Nodes</strong>
                                    {visibleGraphNodes.length === 0 && <div style={{ color: 'var(--slate-500)', fontSize: '0.75rem', marginTop: 6 }}>No nodes match this filter.</div>}
                                    {visibleGraphNodes.map((node) => (
                                        <button
                                            type="button"
                                            key={node.id}
                                            aria-pressed={selectedGraphNodeId === node.id}
                                            onClick={() => setSelectedGraphNodeId(selectedGraphNodeId === node.id ? null : node.id)}
                                            style={{
                                                display: 'block', width: '100%', textAlign: 'left',
                                                border: selectedGraphNodeId === node.id ? '1px solid var(--accent)' : '1px solid var(--border-subtle)',
                                                background: selectedGraphNodeId === node.id ? 'rgba(13,148,136,0.12)' : 'transparent',
                                                borderRadius: 8, padding: 8, marginTop: 6, cursor: 'pointer',
                                            }}
                                        >
                                            <div style={{ color: 'var(--slate-200)', fontSize: '0.74rem', fontWeight: 600 }}>
                                                {node.type.replace('_', ' ')} · {node.id}
                                            </div>
                                            <div style={{ color: 'var(--slate-400)', fontSize: '0.74rem', overflowWrap: 'anywhere' }}>{node.label}</div>
                                            {node.status && <div style={{ color: 'var(--slate-500)', fontSize: '0.66rem' }}>Status: {node.status}</div>}
                                        </button>
                                    ))}
                                </div>
                                <div>
                                    <strong style={{ color: 'var(--slate-300)', fontSize: '0.78rem' }}>Relationships</strong>
                                    {visibleGraphEdges.length === 0 && <div style={{ color: 'var(--slate-500)', fontSize: '0.75rem', marginTop: 6 }}>No links between the visible nodes.</div>}
                                    {visibleGraphEdges.map((edge) => (
                                        <div key={edge.id} style={{ borderTop: '1px solid var(--border-subtle)', padding: '7px 0', marginTop: 5 }}>
                                            <div style={{ color: 'var(--slate-400)', fontSize: '0.7rem' }}>{edge.type.replace('_', ' ')}</div>
                                            <div style={{ color: 'var(--slate-200)', fontSize: '0.72rem', overflowWrap: 'anywhere' }}>
                                                {edge.from} → {edge.to}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                            {selectedGraphNode && (
                                <div style={{ marginTop: 14, padding: 12, borderRadius: 8, background: 'rgba(13,148,136,0.08)', border: '1px solid var(--border-subtle)' }}>
                                    <strong style={{ color: 'var(--slate-200)', fontSize: '0.8rem' }}>Selected: {selectedGraphNode.type} · {selectedGraphNode.id}</strong>
                                    <div style={{ color: 'var(--slate-300)', fontSize: '0.78rem', marginTop: 5 }}>{selectedGraphNode.label}</div>
                                    {selectedGraphNode.detail && <div style={{ color: 'var(--slate-500)', fontSize: '0.72rem', marginTop: 4, overflowWrap: 'anywhere' }}>{selectedGraphNode.detail}</div>}
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                                        <button
                                            type="button"
                                            onClick={() => setTraceRootId(selectedGraphNode.id)}
                                            style={{ padding: '6px 9px', borderRadius: 7, border: '1px solid var(--border-subtle)', background: 'rgba(13,148,136,0.12)', color: 'var(--accent)', cursor: 'pointer', fontSize: '0.7rem' }}
                                        >
                                            Trace connected evidence
                                        </button>
                                        {traceRootId && (
                                            <button type="button" onClick={() => setTraceRootId(null)} style={{ border: 'none', background: 'transparent', color: 'var(--slate-400)', cursor: 'pointer', fontSize: '0.7rem' }}>
                                                Clear trace
                                            </button>
                                        )}
                                    </div>
                                    <div style={{ color: 'var(--slate-400)', fontSize: '0.72rem', marginTop: 8 }}>Direct relationships ({selectedGraphEdges.length})</div>
                                    {selectedGraphEdges.length === 0 && <div style={{ color: 'var(--slate-500)', fontSize: '0.72rem' }}>No direct relationships.</div>}
                                    {selectedGraphEdges.map((edge) => {
                                        const neighborId = edge.from === selectedGraphNode.id ? edge.to : edge.from;
                                        const neighbor = graphNodeById.get(neighborId);
                                        return (
                                            <div key={edge.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '5px 0', borderTop: '1px solid var(--border-subtle)' }}>
                                                <span style={{ color: 'var(--slate-500)', fontSize: '0.68rem', flex: 1 }}>
                                                    {edge.from === selectedGraphNode.id ? '→' : '←'} {edge.type.replace('_', ' ')} · {neighbor?.label ?? neighborId}
                                                </span>
                                                {neighbor && (
                                                    <button type="button" onClick={() => setSelectedGraphNodeId(neighbor.id)} style={{ border: 'none', background: 'transparent', color: 'var(--accent)', cursor: 'pointer', fontSize: '0.68rem' }}>
                                                        Open
                                                    </button>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                            {graphTrace && (
                                <div style={{ marginTop: 14, padding: 12, borderRadius: 8, border: '1px solid var(--border-subtle)' }} aria-label="Evidence trace">
                                    <strong style={{ color: 'var(--slate-200)', fontSize: '0.8rem' }}>Connected trace from {graphTrace.rootNodeId}</strong>
                                    <div style={{ color: 'var(--slate-500)', fontSize: '0.68rem', marginTop: 4 }}>
                                        Breadth-first traversal of the recorded connected component · {graphTrace.nodes.length} nodes · {graphTrace.edges.length} traversed links. Relationships are navigated in either direction; their original direction is retained.
                                    </div>
                                    {graphTrace.nodes.map((node, index) => {
                                        const incomingTraceEdge = graphTrace.edges[index - 1];
                                        return (
                                            <div key={node.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 0', borderTop: '1px solid var(--border-subtle)' }}>
                                                <span style={{ color: 'var(--slate-500)', fontSize: '0.68rem', width: 18 }}>{index + 1}.</span>
                                                <div style={{ flex: 1, minWidth: 0 }}>
                                                    <div style={{ color: 'var(--slate-200)', fontSize: '0.74rem' }}>{node.type.replace('_', ' ')} · {node.label}</div>
                                                    {index > 0 && incomingTraceEdge && <div style={{ color: 'var(--slate-500)', fontSize: '0.66rem' }}>via {incomingTraceEdge.type.replace('_', ' ')}</div>}
                                                </div>
                                                <button type="button" onClick={() => setSelectedGraphNodeId(node.id)} style={{ border: 'none', background: 'transparent', color: 'var(--accent)', cursor: 'pointer', fontSize: '0.68rem' }}>Inspect</button>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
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
