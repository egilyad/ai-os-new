import { describe, expect, it } from 'vitest';
import type { GeminiEvidenceIntegrityReport } from '../contracts/gemini-research';
import { buildGeminiEvidenceDependencyGraph, filterGeminiEvidenceDependencyGraph, traceGeminiEvidenceDependencyGraph } from './gemini-evidence-graph';

const baseReport: GeminiEvidenceIntegrityReport = {
    status: 'complete',
    evidence: [{
        integrityId: 'EI1', title: 'Study one', uri: 'https://example.org/study',
        snippet: 'Evidence snippet', sourceType: 'arxiv', retrievedAt: 1,
        corroboration: 'not_independently_verified', ageDays: 1, freshness: 'fresh',
        sourceClusterId: 'SC1', sourceClusterReason: 'domain', references: [],
    }],
    claims: [{
        claimId: 'C1', claim: 'The result improved.', assessment: 'supported', confidence: 0.7,
        evidenceContext: { citedSourceCount: 1, distinctDomainCount: 1, sourceDiversity: 'single_domain', freshness: 'fresh' },
        integrityEvidenceIds: ['EI1'],
    }],
    tensions: [{
        topic: 'Effectiveness', status: 'unresolved',
        positions: [
            { label: 'Positive', summary: 'Improvement reported.', integrityEvidenceIds: ['EI1'] },
            { label: 'Neutral', summary: 'No clear effect.', integrityEvidenceIds: ['missing-evidence'] },
        ],
    }],
    anomalies: [{
        type: 'contradiction', severity: 'warning', evidenceBasis: 'inferred',
        description: 'The records may conflict.', integrityEvidenceIds: ['EI1', 'orphan'],
        affectedClaimIds: ['C1', 'missing-claim'], unresolvedQuestions: [],
    }],
};

describe('buildGeminiEvidenceDependencyGraph', () => {
    it('builds deterministic typed nodes and only edges to existing nodes', () => {
        const first = buildGeminiEvidenceDependencyGraph(baseReport);
        const second = buildGeminiEvidenceDependencyGraph(baseReport);
        expect(first).toEqual(second);
        expect(first.nodes.map((node) => node.id)).toEqual(expect.arrayContaining([
            'claim:C1', 'evidence:EI1', 'cluster:SC1', 'tension:1', 'position:1:1', 'position:1:2', 'anomaly:1',
        ]));
        expect(first.edges).toEqual(expect.arrayContaining([
            expect.objectContaining({ from: 'claim:C1', to: 'evidence:EI1', type: 'supported_by' }),
            expect.objectContaining({ from: 'evidence:EI1', to: 'cluster:SC1', type: 'belongs_to_cluster' }),
            expect.objectContaining({ from: 'tension:1', to: 'position:1:1', type: 'has_position' }),
            expect.objectContaining({ from: 'position:1:1', to: 'evidence:EI1', type: 'cites' }),
            expect.objectContaining({ from: 'anomaly:1', to: 'claim:C1', type: 'affects' }),
        ]));
        const ids = new Set(first.nodes.map((node) => node.id));
        expect(first.edges.every((edge) => ids.has(edge.from) && ids.has(edge.to))).toBe(true);
        expect(first.edges.some((edge) => edge.to.includes('missing'))).toBe(false);
        expect(first.edges.some((edge) => edge.to.includes('orphan'))).toBe(false);
        expect(first.diagnostics.map((item) => item.reference)).toEqual(expect.arrayContaining([
            'evidence:missing-evidence', 'evidence:orphan', 'claim:missing-claim',
        ]));
        expect(first.diagnostics.every((item) => item.code === 'missing_reference')).toBe(true);
    });

    it('keeps competing positions separate and the tension unresolved', () => {
        const graph = buildGeminiEvidenceDependencyGraph(baseReport);
        const tension = graph.nodes.find((node) => node.id === 'tension:1');
        const positions = graph.nodes.filter((node) => node.type === 'position');
        expect(tension?.status).toBe('unresolved');
        expect(positions.map((node) => node.label)).toEqual(['Positive', 'Neutral']);
        expect(graph.edges.filter((edge) => edge.from === 'tension:1' && edge.type === 'has_position')).toHaveLength(2);
    });

    it('returns an empty graph for an empty report', () => {
        expect(buildGeminiEvidenceDependencyGraph({
            status: 'inconclusive', evidence: [], claims: [], tensions: [], anomalies: [],
        })).toEqual({ nodes: [], edges: [], diagnostics: [] });
    });
    it('filters graph nodes by case-insensitive query and node type', () => {
        const graph = buildGeminiEvidenceDependencyGraph(baseReport);
        const byQuery = filterGeminiEvidenceDependencyGraph(graph, { query: 'STUDY ONE' });
        expect(byQuery.nodes.map((node) => node.id)).toEqual(['evidence:EI1']);
        expect(byQuery.edges).toHaveLength(0);

        const byType = filterGeminiEvidenceDependencyGraph(graph, { type: 'position' });
        expect(byType.nodes.map((node) => node.type)).toEqual(['position', 'position']);
        expect(byType.edges).toHaveLength(0);
    });

    it('keeps only relationships whose endpoints remain visible', () => {
        const graph = buildGeminiEvidenceDependencyGraph(baseReport);
        const filtered = filterGeminiEvidenceDependencyGraph(graph);
        expect(filtered.nodes).toEqual(graph.nodes);
        expect(filtered.edges).toEqual(graph.edges);
        expect(filtered.edges.every((edge) =>
            filtered.nodes.some((node) => node.id === edge.from)
            && filtered.nodes.some((node) => node.id === edge.to),
        )).toBe(true);
        expect(filtered.diagnostics).toEqual(graph.diagnostics);
    });

    it('traces the connected evidence component from a selected claim', () => {
        const graph = buildGeminiEvidenceDependencyGraph(baseReport);
        const trace = traceGeminiEvidenceDependencyGraph(graph, 'claim:C1');
        expect(trace?.rootNodeId).toBe('claim:C1');
        expect(trace?.nodes.map((node) => node.id)).toEqual([
            'claim:C1', 'evidence:EI1', 'anomaly:1', 'cluster:SC1', 'position:1:1', 'tension:1',
        ]);
        expect(trace?.edges).toEqual(graph.edges.filter((edge) =>
            trace?.nodes.some((node) => node.id === edge.from)
            && trace?.nodes.some((node) => node.id === edge.to),
        ));
        // This relationship closes a cycle back to the root and must survive BFS.
        expect(trace?.edges).toContainEqual(expect.objectContaining({
            from: 'anomaly:1', to: 'claim:C1', type: 'affects',
        }));
        expect(trace?.nodes.some((node) => node.id === 'position:1:2')).toBe(false);
    });

    it('returns null when the trace root does not exist', () => {
        expect(traceGeminiEvidenceDependencyGraph(
            buildGeminiEvidenceDependencyGraph(baseReport),
            'claim:missing',
        )).toBeNull();
    });

});


describe('analyzeGeminiEvidenceGraph', () => {
    it('identifies cross-type connectors, isolated nodes and structural claim coverage', async () => {
        const { analyzeGeminiEvidenceGraph } = await import('./gemini-evidence-graph');
        const graph = buildGeminiEvidenceDependencyGraph({
            ...baseReport,
            claims: [
                ...baseReport.claims,
                {
                    claimId: 'C2', claim: 'A claim with no evidence.', assessment: 'unverifiable', confidence: 0,
                    evidenceContext: { citedSourceCount: 0, distinctDomainCount: 0, sourceDiversity: 'none', freshness: 'unknown' },
                    integrityEvidenceIds: [],
                },
                {
                    claimId: 'C3', claim: 'A claim with one record.', assessment: 'partially_supported', confidence: 0.2,
                    evidenceContext: { citedSourceCount: 1, distinctDomainCount: 1, sourceDiversity: 'single_domain', freshness: 'fresh' },
                    integrityEvidenceIds: ['EI1'],
                },
            ],
        });
        const insights = analyzeGeminiEvidenceGraph(graph);
        expect(insights.connectorCount).toBeGreaterThan(0);
        expect(insights.claimsWithoutEvidence).toBe(1);
        expect(insights.claimsWithSingleEvidence).toBe(2);
        expect(insights.insights.some((item) => item.code === 'isolated_node' && item.nodeId === 'claim:C2')).toBe(true);
        expect(insights.insights.some((item) => item.code === 'claim_no_evidence' && item.nodeId === 'claim:C2')).toBe(true);
        expect(insights.insights.some((item) => item.code === 'unresolved_tension' && item.nodeId === 'tension:1')).toBe(true);
        expect(insights.insights.some((item) => item.code === 'anomaly_impact' && item.nodeId === 'anomaly:1')).toBe(true);
    });

    it('returns stable empty insights for an empty graph', async () => {
        const { analyzeGeminiEvidenceGraph } = await import('./gemini-evidence-graph');
        expect(analyzeGeminiEvidenceGraph({ nodes: [], edges: [], diagnostics: [] })).toEqual({
            nodeCount: 0, edgeCount: 0, connectedNodeCount: 0, isolatedNodeCount: 0,
            connectorCount: 0, claimsWithoutEvidence: 0, claimsWithSingleEvidence: 0, insights: [],
        });
    });

    it('is deterministic and ignores dangling edges when counting structure', async () => {
        const { analyzeGeminiEvidenceGraph } = await import('./gemini-evidence-graph');
        const graph = buildGeminiEvidenceDependencyGraph(baseReport);
        const withDangling = { ...graph, edges: [...graph.edges, { id: 'bad', from: 'claim:missing', to: 'evidence:EI1', type: 'supported_by' as const }] };
        expect(analyzeGeminiEvidenceGraph(withDangling)).toEqual(analyzeGeminiEvidenceGraph(withDangling));
        expect(analyzeGeminiEvidenceGraph(withDangling).edgeCount).toBe(graph.edges.length);
    });
});
