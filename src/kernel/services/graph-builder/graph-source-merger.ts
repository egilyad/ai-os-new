import type {
    CreateKnowledgeGraphInput,
    GraphEdge,
    GraphEvidence,
    GraphNode,
    KnowledgeGraph,
    KnowledgeGraphSource,
} from '../../contracts/graph/types';
import { KnowledgeGraphSchema } from '../../contracts/graph/types';

export interface GraphSourceMergeResult {
    nodes: Record<string, GraphNode>;
    edges: GraphEdge[];
    sources: KnowledgeGraphSource[];
    tags: string[];
    addedNodes: number;
    mergedNodes: number;
    addedEdges: number;
    addedReferences: number;
    addedEvidence: number;
    skippedEvidence: number;
}

export interface GraphSourceMergeOptions {
    createId: (prefix: string) => string;
}

function normalizeText(value: string): string {
    return value.normalize('NFKC').toLowerCase().trim().replace(/[^\p{L}\p{N}]+/gu, ' ');
}

function tokenSet(value: string | undefined): Set<string> {
    return new Set(
        normalizeText(value ?? '')
            .split(/\s+/u)
            .filter((token) => token.length >= 3),
    );
}

function jaccardSimilarity(left: string | undefined, right: string | undefined): number {
    const a = tokenSet(left);
    const b = tokenSet(right);
    if (!a.size || !b.size) return 0;
    let intersection = 0;
    for (const token of a) if (b.has(token)) intersection += 1;
    return intersection / (a.size + b.size - intersection);
}

function hasStrongEvidenceOverlap(left: GraphNode, right: GraphNode): boolean {
    const leftQuotes = new Set((left.metadata?.evidence ?? []).map((item) => normalizeText(item.quote)).filter((quote) => quote.length >= 48));
    return (right.metadata?.evidence ?? []).some((item) => leftQuotes.has(normalizeText(item.quote)));
}

function matchStrength(existing: GraphNode, incoming: GraphNode, mappedParentId: string): number {
    if (normalizeText(existing.title) !== normalizeText(incoming.title)) return 0;

    const leftContent = normalizeText(existing.content ?? '');
    const rightContent = normalizeText(incoming.content ?? '');
    const exactContent = Boolean(leftContent && rightContent && leftContent === rightContent);
    const overlap = jaccardSimilarity(existing.content, incoming.content);
    const enoughSharedContent = tokenSet(existing.content).size >= 4 &&
        tokenSet(incoming.content).size >= 4 && overlap >= 0.82;
    const exactEvidence = hasStrongEvidenceOverlap(existing, incoming);
    const strongMatch = exactContent || exactEvidence || enoughSharedContent;

    // A title match alone is deliberately insufficient. When the parent differs,
    // only exact content or a long, exact evidence quote can justify a merge.
    if (!strongMatch) return 0;
    if (existing.parentId !== mappedParentId && !exactContent && !exactEvidence) return 0;

    return exactContent ? 3 : exactEvidence ? 2 : 1 + overlap;
}

function orderedNodeIds(graph: CreateKnowledgeGraphInput): string[] {
    const ordered: string[] = [];
    const visited = new Set<string>();
    const visit = (id: string) => {
        if (visited.has(id) || !graph.nodes[id]) return;
        visited.add(id);
        ordered.push(id);
        for (const childId of graph.nodes[id]!.children) visit(childId);
    };
    visit(graph.rootId);
    for (const id of Object.keys(graph.nodes)) visit(id);
    return ordered;
}

function evidenceKey(item: GraphEvidence): string {
    return JSON.stringify({
        sourceId: item.sourceId,
        quote: item.quote,
        locator: item.locator,
        location: item.location ?? null,
    });
}

function uniqueId(prefix: string, used: Set<string>, createId: (prefix: string) => string): string {
    const base = createId(prefix);
    let candidate = base;
    let suffix = 2;
    while (used.has(candidate)) candidate = base + '-' + suffix++;
    used.add(candidate);
    return candidate;
}

/**
 * Conservatively merges an imported source graph into a user-owned graph.
 * Nodes are deduplicated only when normalized titles AND strong content/evidence
 * signals agree; a title-only match never merges two concepts.
 */
export function mergeSourceIntoGraph(
    existing: KnowledgeGraph,
    incoming: CreateKnowledgeGraphInput,
    options: GraphSourceMergeOptions,
): GraphSourceMergeResult {
    // Validate source snapshots and evidence before allowing them to influence
    // identity matching or enter the existing graph.
    KnowledgeGraphSchema.parse({
        ...incoming,
        id: 'source-merge-validation',
        version: 1,
        createdAt: 0,
        updatedAt: 0,
    });
    const nodes: Record<string, GraphNode> = Object.fromEntries(
        Object.entries(existing.nodes).map(([id, node]) => [
            id,
            {
                ...node,
                children: [...node.children],
                ...(node.metadata ? {
                    metadata: {
                        ...node.metadata,
                        ...(node.metadata.evidence ? { evidence: [...node.metadata.evidence] } : {}),
                        ...(node.metadata.sourceIds ? { sourceIds: [...node.metadata.sourceIds] } : {}),
                        ...(node.metadata.tags ? { tags: [...node.metadata.tags] } : {}),
                        ...(node.metadata.images ? { images: [...node.metadata.images] } : {}),
                    },
                } : {}),
            },
        ]),
    );
    const edges: GraphEdge[] = existing.edges.map((edge) => ({ ...edge }));
    const sources: KnowledgeGraphSource[] = [...(existing.sources ?? [])];
    const usedNodeIds = new Set(Object.keys(nodes));
    const usedEdgeIds = new Set(edges.map((edge) => edge.id));
    const usedSourceIds = new Set(sources.map((source) => source.id));
    const sourceIdMap = new Map<string, string>();

    for (const source of incoming.sources ?? []) {
        const id = usedSourceIds.has(source.id)
            ? uniqueId('graph-source', usedSourceIds, options.createId)
            : source.id;
        usedSourceIds.add(id);
        sourceIdMap.set(source.id, id);
        sources.push({ ...source, id });
    }

    const idMap = new Map<string, string>();
    let addedNodes = 0;
    let mergedNodes = 0;
    let addedEvidence = 0;
    let skippedEvidence = 0;

    const remapEvidence = (items: GraphEvidence[] | undefined): GraphEvidence[] =>
        (items ?? []).flatMap((item) => {
            const sourceId = sourceIdMap.get(item.sourceId) ??
                (usedSourceIds.has(item.sourceId) ? item.sourceId : undefined);
            return sourceId ? [{ ...item, sourceId }] : [];
        });

    for (const incomingId of orderedNodeIds(incoming)) {
        const incomingNode = incoming.nodes[incomingId]!;
        const mappedParentId = incomingId === incoming.rootId
            ? existing.rootId
            : incomingNode.parentId
                ? idMap.get(incomingNode.parentId) ?? existing.rootId
                : existing.rootId;
        let bestId: string | undefined;
        let bestStrength = 0;

        for (const candidate of Object.values(nodes)) {
            if (incomingId === incoming.rootId && candidate.id !== existing.rootId) continue;
            const strength = matchStrength(candidate, incomingNode, mappedParentId);
            if (strength > bestStrength) {
                bestStrength = strength;
                bestId = candidate.id;
            }
        }

        const rawEvidenceCount = incomingNode.metadata?.evidence?.length ?? 0;
        const incomingEvidence = remapEvidence(incomingNode.metadata?.evidence);
        skippedEvidence += rawEvidenceCount - incomingEvidence.length;
        const incomingSourceIds = (incomingNode.metadata?.sourceIds ?? [])
            .map((id) => sourceIdMap.get(id) ?? id)
            .filter((id) => usedSourceIds.has(id));
        if (bestId) {
            const target = nodes[bestId]!;
            const evidence = [...(target.metadata?.evidence ?? [])];
            const seenEvidence = new Set(evidence.map(evidenceKey));
            for (const item of incomingEvidence) {
                const key = evidenceKey(item);
                if (seenEvidence.has(key)) continue;
                if (evidence.length >= 20) {
                    skippedEvidence += 1;
                    continue;
                }
                seenEvidence.add(key);
                evidence.push(item);
                addedEvidence += 1;
            }
            const sourceIds = [...new Set([
                ...(target.metadata?.sourceIds ?? []),
                ...incomingSourceIds,
                ...incomingEvidence.map((item) => item.sourceId),
            ])].slice(0, 200);
            nodes[bestId] = {
                ...target,
                content: target.content ?? incomingNode.content,
                metadata: {
                    ...target.metadata,
                    source: target.metadata?.source ?? incomingNode.metadata?.source,
                    sourceRef: target.metadata?.sourceRef ?? incomingNode.metadata?.sourceRef,
                    createdBy: target.metadata?.createdBy ?? incomingNode.metadata?.createdBy,
                    confidence: Math.max(target.metadata?.confidence ?? 0, incomingNode.metadata?.confidence ?? 0) || undefined,
                    tags: [...new Set([...(target.metadata?.tags ?? []), ...(incomingNode.metadata?.tags ?? [])])],
                    images: [...new Set([...(target.metadata?.images ?? []), ...(incomingNode.metadata?.images ?? [])])],
                    sourceIds,
                    ...(evidence.length ? { evidence } : {}),
                },
            };
            idMap.set(incomingId, bestId);
            mergedNodes += 1;
        } else {
            const id = uniqueId('source-node', usedNodeIds, options.createId);
            const evidence = incomingEvidence.slice(0, 20);
            skippedEvidence += Math.max(0, incomingEvidence.length - evidence.length);
            addedEvidence += evidence.length;
            const sourceIds = [...new Set([
                ...incomingSourceIds,
                ...incomingEvidence.map((item) => item.sourceId),
            ])].slice(0, 200);
            nodes[id] = {
                ...incomingNode,
                id,
                parentId: incomingId === incoming.rootId ? existing.rootId : mappedParentId,
                children: [],
                metadata: {
                    ...incomingNode.metadata,
                    sourceIds,
                    ...(evidence.length ? { evidence } : {}),
                },
            };
            idMap.set(incomingId, id);
            addedNodes += 1;
        }
    }

    let addedEdges = 0;
    let addedReferences = 0;
    const edgeKeys = new Set(edges.map((edge) =>
        [edge.source, edge.target, edge.type ?? '', normalizeText(edge.label ?? '')].join('|'),
    ));
    const addEdge = (candidate: Omit<GraphEdge, 'id'>) => {
        if (candidate.source === candidate.target || !nodes[candidate.source] || !nodes[candidate.target]) return;
        const key = [candidate.source, candidate.target, candidate.type ?? '', normalizeText(candidate.label ?? '')].join('|');
        if (edgeKeys.has(key)) return;
        edgeKeys.add(key);
        edges.push({ ...candidate, id: uniqueId('source-edge', usedEdgeIds, options.createId) });
        addedEdges += 1;
        if (candidate.type === 'reference') addedReferences += 1;
        if (candidate.type === 'hierarchy') {
            const parent = nodes[candidate.source]!;
            if (!parent.children.includes(candidate.target)) {
                nodes[candidate.source] = { ...parent, children: [...parent.children, candidate.target] };
            }
        }
    };

    // Preserve the incoming hierarchy even when a concept was deduplicated.
    // A second parent is represented as a reference edge instead of reparenting it.
    for (const incomingId of orderedNodeIds(incoming)) {
        const incomingNode = incoming.nodes[incomingId]!;
        const targetId = idMap.get(incomingId);
        if (!targetId) continue;
        const parentId = incomingId === incoming.rootId
            ? existing.rootId
            : incomingNode.parentId
                ? idMap.get(incomingNode.parentId) ?? existing.rootId
                : existing.rootId;
        if (parentId === targetId) continue;
        const targetNode = nodes[targetId]!;
        const isExistingParent = targetNode.parentId === parentId;
        addEdge({
            source: parentId,
            target: targetId,
            type: isExistingParent ? 'hierarchy' : 'reference',
            ...(!isExistingParent ? { label: 'also related through imported source' } : {}),
        });
    }

    for (const edge of incoming.edges) {
        const source = idMap.get(edge.source);
        const target = idMap.get(edge.target);
        if (!source || !target || source === target) continue;
        const targetNode = nodes[target]!;
        const isHierarchy = edge.type === 'hierarchy' && targetNode.parentId === source;
        addEdge({
            source,
            target,
            type: edge.type === 'hierarchy' && !isHierarchy ? 'reference' : edge.type,
            ...(!isHierarchy && edge.type === 'hierarchy'
                ? { label: edge.label ?? 'also related through imported source' }
                : edge.label ? { label: edge.label } : {}),
        });
    }

    return {
        nodes,
        edges,
        sources,
        tags: [...new Set([...(existing.tags ?? []), ...(incoming.tags ?? [])])],
        addedNodes,
        mergedNodes,
        addedEdges,
        addedReferences,
        addedEvidence,
        skippedEvidence,
    };
}
