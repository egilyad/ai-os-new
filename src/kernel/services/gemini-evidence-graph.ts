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
    const edges: GeminiEvidenceGraphEdge[] = [];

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
            edges.push(edge);
        }
    }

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
