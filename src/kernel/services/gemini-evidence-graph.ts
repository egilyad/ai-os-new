import type { GeminiEvidenceIntegrityReport } from '../contracts/gemini-research';

export type GeminiEvidenceGraphNodeType = 'claim' | 'evidence' | 'source_cluster' | 'tension' | 'position' | 'anomaly';
export type GeminiEvidenceGraphEdgeType = 'supported_by' | 'belongs_to_cluster' | 'has_position' | 'cites' | 'affects';

export interface GeminiEvidenceGraphNode {
    id: string;
    type: GeminiEvidenceGraphNodeType;
    label: string;
    detail?: string;
    status?: string;
}

export interface GeminiEvidenceGraphEdge {
    id: string;
    from: string;
    to: string;
    type: GeminiEvidenceGraphEdgeType;
}

export interface GeminiEvidenceGraphDiagnostic {
    code: 'missing_reference' | 'duplicate_node_id';
    severity: 'warning';
    reference: string;
    message: string;
}

export interface GeminiEvidenceDependencyGraph {
    nodes: GeminiEvidenceGraphNode[];
    edges: GeminiEvidenceGraphEdge[];
    diagnostics: GeminiEvidenceGraphDiagnostic[];
}

export interface GeminiEvidenceGraphFilter {
    query?: string;
    type?: GeminiEvidenceGraphNodeType | 'all';
}

export function filterGeminiEvidenceDependencyGraph(
    graph: GeminiEvidenceDependencyGraph,
    filter: GeminiEvidenceGraphFilter = {},
): GeminiEvidenceDependencyGraph {
    const query = filter.query?.trim().toLowerCase() ?? '';
    const nodes = graph.nodes.filter((node) =>
        (!filter.type || filter.type === 'all' || node.type === filter.type)
        && (!query || [node.id, node.label, node.detail, node.status]
            .some((value) => value?.toLowerCase().includes(query))),
    );
    const visibleIds = new Set(nodes.map((node) => node.id));
    const edges = graph.edges.filter((edge) => visibleIds.has(edge.from) && visibleIds.has(edge.to));
    return { nodes, edges, diagnostics: graph.diagnostics };
}

export interface GeminiEvidenceGraphTrace {
    rootNodeId: string;
    nodes: GeminiEvidenceGraphNode[];
    edges: GeminiEvidenceGraphEdge[];
}

/**
 * Returns a deterministic breadth-first trace of the connected component around a node.
 * Traversal treats recorded relationships as navigable in either direction; edge direction
 * and type remain unchanged in the returned records.
 */
export function traceGeminiEvidenceDependencyGraph(
    graph: GeminiEvidenceDependencyGraph,
    startNodeId: string,
): GeminiEvidenceGraphTrace | null {
    const root = graph.nodes.find((node) => node.id === startNodeId);
    if (!root) return null;

    const nodeById = new Map(graph.nodes.map((node) => [node.id, node]));
    const visited = new Set<string>([startNodeId]);
    const queue = [startNodeId];
    const nodes: GeminiEvidenceGraphNode[] = [root];

    while (queue.length > 0) {
        const currentId = queue.shift()!;
        for (const edge of graph.edges) {
            const neighborId = edge.from === currentId
                ? edge.to
                : edge.to === currentId ? edge.from : null;
            if (!neighborId || visited.has(neighborId)) continue;
            const neighbor = nodeById.get(neighborId);
            if (!neighbor) continue;
            visited.add(neighborId);
            queue.push(neighborId);
            nodes.push(neighbor);
        }
    }

    // Keep every recorded relationship inside the component, including cycles
    // and multiple typed links that do not discover a new BFS node.
    const edges = graph.edges.filter((edge) => visited.has(edge.from) && visited.has(edge.to));
    return { rootNodeId: startNodeId, nodes, edges };
}

/**
 * Builds a deterministic, request-local dependency graph from validated report references.
 * Edges describe recorded references only; they do not assert truth or causal relationships.
 */
export function buildGeminiEvidenceDependencyGraph(
    report: GeminiEvidenceIntegrityReport,
): GeminiEvidenceDependencyGraph {
    const nodes: GeminiEvidenceGraphNode[] = [];
    const edges: GeminiEvidenceGraphEdge[] = [];
    const nodeIds = new Set<string>();
    const edgeKeys = new Set<string>();
    const diagnostics: GeminiEvidenceGraphDiagnostic[] = [];

    const addNode = (node: GeminiEvidenceGraphNode, allowShared = false) => {
        if (nodeIds.has(node.id)) {
            if (!allowShared) diagnostics.push({
                code: 'duplicate_node_id',
                severity: 'warning',
                reference: node.id,
                message: `Duplicate node identifier: ${node.id}`,
            });
            return;
        }
        nodeIds.add(node.id);
        nodes.push(node);
    };

    const addEdge = (from: string, to: string, type: GeminiEvidenceGraphEdgeType) => {
        if (!nodeIds.has(from) || !nodeIds.has(to)) {
            const missing = !nodeIds.has(from) ? from : to;
            diagnostics.push({
                code: 'missing_reference',
                severity: 'warning',
                reference: missing,
                message: `Relationship ${type} references a missing node: ${missing}`,
            });
            return;
        }
        const key = `${from}->${to}:${type}`;
        if (edgeKeys.has(key)) return;
        edgeKeys.add(key);
        edges.push({ id: `edge:${edges.length + 1}`, from, to, type });
    };

    for (const claim of report.claims) {
        addNode({ id: `claim:${claim.claimId}`, type: 'claim', label: claim.claim, status: claim.assessment });
    }
    for (const evidence of report.evidence) {
        addNode({ id: `evidence:${evidence.integrityId}`, type: 'evidence', label: `[${evidence.integrityId}] ${evidence.title}`, detail: evidence.uri });
        addNode({
            id: `cluster:${evidence.sourceClusterId}`,
            type: 'source_cluster',
            label: evidence.sourceClusterId,
            detail: evidence.sourceClusterReason,
        }, true);
        addEdge(`evidence:${evidence.integrityId}`, `cluster:${evidence.sourceClusterId}`, 'belongs_to_cluster');
    }
    for (const claim of report.claims) {
        for (const evidenceId of claim.integrityEvidenceIds) {
            addEdge(`claim:${claim.claimId}`, `evidence:${evidenceId}`, 'supported_by');
        }
    }
    report.tensions.forEach((tension, tensionIndex) => {
        const tensionId = `tension:${tensionIndex + 1}`;
        addNode({ id: tensionId, type: 'tension', label: tension.topic, detail: 'Disagreement remains unresolved.', status: tension.status });
        tension.positions.forEach((position, positionIndex) => {
            const positionId = `position:${tensionIndex + 1}:${positionIndex + 1}`;
            addNode({ id: positionId, type: 'position', label: position.label, detail: position.summary });
            addEdge(tensionId, positionId, 'has_position');
            for (const evidenceId of position.integrityEvidenceIds) {
                addEdge(positionId, `evidence:${evidenceId}`, 'cites');
            }
        });
    });
    report.anomalies.forEach((anomaly, anomalyIndex) => {
        const anomalyId = `anomaly:${anomalyIndex + 1}`;
        addNode({
            id: anomalyId,
            type: 'anomaly',
            label: `${anomaly.type} · ${anomaly.severity}`,
            detail: anomaly.description,
            status: anomaly.evidenceBasis,
        });
        for (const evidenceId of anomaly.integrityEvidenceIds) {
            addEdge(anomalyId, `evidence:${evidenceId}`, 'cites');
        }
        for (const claimId of anomaly.affectedClaimIds) {
            addEdge(anomalyId, `claim:${claimId}`, 'affects');
        }
    });

    return { nodes, edges, diagnostics };
}


export interface GeminiEvidenceGraphInsight {
    code: 'cross_type_connector' | 'isolated_node' | 'claim_no_evidence' | 'claim_single_evidence' | 'unresolved_tension' | 'anomaly_impact';
    nodeId: string;
    title: string;
    detail: string;
    metric: number;
}

export interface GeminiEvidenceGraphInsights {
    nodeCount: number;
    edgeCount: number;
    connectedNodeCount: number;
    isolatedNodeCount: number;
    connectorCount: number;
    claimsWithoutEvidence: number;
    claimsWithSingleEvidence: number;
    insights: GeminiEvidenceGraphInsight[];
}

/**
 * Describes graph structure only. Degree and neighbor-type diversity are not
 * measures of truth, evidence quality, source independence, or causal importance.
 */
export function analyzeGeminiEvidenceGraph(
    graph: GeminiEvidenceDependencyGraph,
): GeminiEvidenceGraphInsights {
    const nodeById = new Map(graph.nodes.map((node) => [node.id, node]));
    const neighbors = new Map<string, Set<string>>(graph.nodes.map((node) => [node.id, new Set<string>()]));
    const claimEvidenceCounts = new Map<string, number>();

    for (const edge of graph.edges) {
        if (!nodeById.has(edge.from) || !nodeById.has(edge.to)) continue;
        neighbors.get(edge.from)?.add(edge.to);
        neighbors.get(edge.to)?.add(edge.from);
        if (edge.type === 'supported_by' && nodeById.get(edge.from)?.type === 'claim'
            && nodeById.get(edge.to)?.type === 'evidence') {
            claimEvidenceCounts.set(edge.from, (claimEvidenceCounts.get(edge.from) ?? 0) + 1);
        }
    }

    const insights: GeminiEvidenceGraphInsight[] = [];
    let connectorCount = 0;
    let isolatedNodeCount = 0;
    let claimsWithoutEvidence = 0;
    let claimsWithSingleEvidence = 0;

    for (const node of graph.nodes) {
        const adjacentIds = [...(neighbors.get(node.id) ?? [])];
        const adjacentTypes = new Set(adjacentIds
            .map((id) => nodeById.get(id)?.type)
            .filter((type): type is GeminiEvidenceGraphNodeType => Boolean(type)));

        if (adjacentIds.length === 0) {
            isolatedNodeCount += 1;
            insights.push({
                code: 'isolated_node', nodeId: node.id, title: 'Isolated graph node',
                detail: 'No recorded relationship connects this node to another graph node.',
                metric: 0,
            });
        }

        if (adjacentIds.length >= 2 && adjacentTypes.size >= 2) {
            connectorCount += 1;
            insights.push({
                code: 'cross_type_connector', nodeId: node.id, title: 'Cross-type connector',
                detail: `Connects to ${adjacentIds.length} distinct nodes across ${adjacentTypes.size} node types.`,
                metric: adjacentIds.length,
            });
        }

        if (node.type === 'claim') {
            const count = claimEvidenceCounts.get(node.id) ?? 0;
            if (count === 0) {
                claimsWithoutEvidence += 1;
                insights.push({
                    code: 'claim_no_evidence', nodeId: node.id, title: 'Claim without linked evidence',
                    detail: 'No supported_by edge links this claim to a unified evidence record.',
                    metric: 0,
                });
            } else if (count === 1) {
                claimsWithSingleEvidence += 1;
                insights.push({
                    code: 'claim_single_evidence', nodeId: node.id, title: 'Claim with one linked record',
                    detail: 'Only one unified evidence record is linked; this is a coverage observation, not a quality score.',
                    metric: 1,
                });
            }
        }

        if (node.type === 'tension' && node.status === 'unresolved') {
            insights.push({
                code: 'unresolved_tension', nodeId: node.id, title: 'Unresolved disagreement',
                detail: `${adjacentIds.length} direct relationship(s) are recorded for this unresolved tension.`,
                metric: adjacentIds.length,
            });
        }

        if (node.type === 'anomaly') {
            const affectedClaims = adjacentIds.filter((id) => nodeById.get(id)?.type === 'claim').length;
            if (affectedClaims > 0) {
                insights.push({
                    code: 'anomaly_impact', nodeId: node.id, title: 'Anomaly linked to claims',
                    detail: `References ${affectedClaims} affected claim(s) in the graph.`,
                    metric: affectedClaims,
                });
            }
        }
    }

    const connectedNodeCount = graph.nodes.length - isolatedNodeCount;
    return {
        nodeCount: graph.nodes.length,
        edgeCount: graph.edges.filter((edge) => nodeById.has(edge.from) && nodeById.has(edge.to)).length,
        connectedNodeCount,
        isolatedNodeCount,
        connectorCount,
        claimsWithoutEvidence,
        claimsWithSingleEvidence,
        insights,
    };
}
