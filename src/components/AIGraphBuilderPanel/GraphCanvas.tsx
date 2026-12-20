import React, { useEffect, useMemo } from 'react';
import { useTranslation } from '../../i18n/useTranslation';
import {
    Background,
    Controls,
    MiniMap,
    Panel,
    ReactFlow,
    useEdgesState,
    useNodesState,
    type Edge,
    type Node,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import type { KnowledgeGraph } from '../../kernel/contracts/graph/types';

type GraphCanvasNodeData = { label: string };
type GraphCanvasNode = Node<GraphCanvasNodeData>;

export interface GraphCanvasElements {
    nodes: GraphCanvasNode[];
    edges: Edge[];
}

/** Convert the persisted knowledge graph into stable React Flow elements. */
export function buildGraphCanvasElements(
    graph: KnowledgeGraph,
    selectedNodeId?: string,
): GraphCanvasElements {
    const rowsByDepth = new Map<number, number>();
    const depthById = new Map<string, number>();
    const visited = new Set<string>();
    const roots = [graph.rootId, ...Object.values(graph.nodes)
        .filter((node) => node.id !== graph.rootId && (!node.parentId || !graph.nodes[node.parentId]))
        .map((node) => node.id)];

    for (const rootId of roots) {
        const queue: Array<{ id: string; depth: number }> = [{ id: rootId, depth: 0 }];
        while (queue.length > 0) {
            const current = queue.shift()!;
            if (visited.has(current.id) || !graph.nodes[current.id]) continue;
            visited.add(current.id);
            depthById.set(current.id, current.depth);
            const currentNode = graph.nodes[current.id]!;
            if (currentNode.style?.collapsed) continue;
            for (const childId of currentNode.children) {
                if (!visited.has(childId) && graph.nodes[childId]) {
                    queue.push({ id: childId, depth: current.depth + 1 });
                }
            }
        }
    }
    // Keep malformed/cyclic leftovers visible instead of silently dropping data.
    for (const node of Object.values(graph.nodes)) {
        if (!visited.has(node.id)) {
            visited.add(node.id);
            depthById.set(node.id, 0);
        }
    }

    const hiddenIds = new Set<string>();
    for (const ancestor of Object.values(graph.nodes)) {
        if (!ancestor.style?.collapsed) continue;
        const descendants = [...ancestor.children];
        while (descendants.length > 0) {
            const descendantId = descendants.pop()!;
            if (hiddenIds.has(descendantId)) continue;
            hiddenIds.add(descendantId);
            descendants.push(...(graph.nodes[descendantId]?.children ?? []));
        }
    }

    const visibleNodes = Object.values(graph.nodes).filter((node) =>
        visited.has(node.id) && !hiddenIds.has(node.id));
    const countsByDepth = new Map<number, number>();
    for (const node of visibleNodes) {
        const depth = depthById.get(node.id) ?? 0;
        countsByDepth.set(depth, (countsByDepth.get(depth) ?? 0) + 1);
    }

    const nodes: GraphCanvasNode[] = visibleNodes.map((node) => {
        const depth = depthById.get(node.id) ?? 0;
        const row = rowsByDepth.get(depth) ?? 0;
        rowsByDepth.set(depth, row + 1);
        const selected = node.id === selectedNodeId;
        const radialAngle = (row / Math.max(1, countsByDepth.get(depth) ?? 1)) * Math.PI * 2;
        const computedPosition = graph.layout === 'radial'
            ? (node.id === graph.rootId
                ? { x: 0, y: 0 }
                : {
                    x: Math.cos(depth === 0 ? (row / Math.max(1, (countsByDepth.get(0) ?? 1) - 1)) * Math.PI * 2 : radialAngle) * (depth === 0 ? 160 : depth * 250),
                    y: Math.sin(depth === 0 ? (row / Math.max(1, (countsByDepth.get(0) ?? 1) - 1)) * Math.PI * 2 : radialAngle) * (depth === 0 ? 160 : depth * 250),
                })
            : graph.layout === 'force'
                ? (node.id === graph.rootId
                    ? { x: 0, y: 0 }
                    : {
                        x: Math.cos((row + depth * 0.618) * 2.399) * (170 + depth * 90),
                        y: Math.sin((row + depth * 0.618) * 2.399) * (170 + depth * 90),
                    })
                : { x: depth * 260, y: row * 132 };
        const visualStyle = graph.style === 'sticky'
            ? { background: 'var(--bg-secondary)', borderRadius: 4, boxShadow: '0 3px 10px rgba(0,0,0,0.12)' }
            : graph.style === 'editorial'
                ? { background: 'var(--bg-elevated)', borderRadius: 2, borderLeft: '4px solid var(--accent)', fontFamily: 'Georgia, serif' }
                : graph.style === 'outline'
                    ? { background: 'transparent', borderRadius: 4, borderStyle: 'dashed' }
                    : { background: 'var(--bg-elevated)', borderRadius: 10 };
        return {
            id: node.id,
            type: 'default',
            position: graph.layout === 'manual' ? (node.position ?? computedPosition) : computedPosition,
            data: { label: node.title },
            selected,
            style: {
                width: 190,
                padding: 10,
                border: selected ? '2px solid var(--accent)' : '1px solid var(--border-default)',
                color: 'var(--text-primary)',
                fontSize: 13,
                fontWeight: selected ? 650 : 500,
                ...visualStyle,
                ...(node.style?.color ? { color: node.style.color } : {}),
            },
        };
    });

    const edges: Edge[] = graph.edges
        .filter((edge) => Boolean(nodes.some((node) => node.id === edge.source) && nodes.some((node) => node.id === edge.target)))
        .map((edge) => ({
            id: edge.id,
            source: edge.source,
            target: edge.target,
            label: edge.label,
            type: 'smoothstep',
            animated: false,
            style: { stroke: 'var(--border-strong, #64748b)', strokeWidth: 1.5 },
            labelStyle: { fill: 'var(--text-secondary)', fontSize: 11 },
        }));

    return { nodes, edges };
}


/** Render a standalone SVG snapshot using the same node positions and styles as the canvas. */
export function buildGraphExportSvg(graph: KnowledgeGraph, selectedNodeId?: string): string {
    const elements = buildGraphCanvasElements(graph, selectedNodeId);
    const nodeWidth = 190;
    const nodeHeight = 76;
    const padding = 48;
    const minX = elements.nodes.reduce((value, node) => Math.min(value, node.position.x), 0);
    const minY = elements.nodes.reduce((value, node) => Math.min(value, node.position.y), 0);
    const maxX = elements.nodes.reduce((value, node) => Math.max(value, node.position.x + nodeWidth), nodeWidth);
    const maxY = elements.nodes.reduce((value, node) => Math.max(value, node.position.y + nodeHeight), nodeHeight);
    const width = Math.max(640, Math.ceil(maxX - minX + padding * 2));
    const height = Math.max(420, Math.ceil(maxY - minY + padding * 2));
    const esc = (value: string) => value.replace(/[&<>"']/g, (char) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
    })[char] ?? char);
    const textLines = (value: string, maxChars = 23): string[] => {
        const words = value.split(/\s+/).filter(Boolean);
        const lines: string[] = [];
        let line = '';
        for (const word of words) {
            const next = line ? line + ' ' + word : word;
            if (next.length > maxChars && line) {
                lines.push(line);
                line = word;
            } else {
                line = next;
            }
        }
        if (line) lines.push(line);
        return lines.length ? lines.slice(0, 3) : [''];
    };
    const nodeById = new Map(elements.nodes.map((node) => [node.id, node]));
    const edgeSvg = elements.edges.map((edge) => {
        const source = nodeById.get(edge.source);
        const target = nodeById.get(edge.target);
        if (!source || !target) return '';
        const x1 = source.position.x - minX + padding + nodeWidth / 2;
        const y1 = source.position.y - minY + padding + nodeHeight / 2;
        const x2 = target.position.x - minX + padding + nodeWidth / 2;
        const y2 = target.position.y - minY + padding + nodeHeight / 2;
        const midX = (x1 + x2) / 2;
        const label = edge.label ? '<text x="' + midX + '" y="' + ((y1 + y2) / 2 - 7) + '" text-anchor="middle" fill="#64748b" font-family="Arial, sans-serif" font-size="11">' + esc(String(edge.label)) + '</text>' : '';
        return '<path d="M ' + x1 + ' ' + y1 + ' C ' + midX + ' ' + y1 + ', ' + midX + ' ' + y2 + ', ' + x2 + ' ' + y2 + '" fill="none" stroke="#94a3b8" stroke-width="1.8"/>' + label;
    }).join('');
    const nodeSvg = elements.nodes.map((node) => {
        const x = node.position.x - minX + padding;
        const y = node.position.y - minY + padding;
        const sourceNode = graph.nodes[node.id];
        const selected = node.selected === true;
        const fill = graph.style === 'sticky' ? '#fff4c2'
            : graph.style === 'outline' ? '#ffffff'
            : graph.style === 'editorial' ? '#f8fafc' : '#ffffff';
        const stroke = selected ? '#6366f1' : graph.style === 'editorial' ? '#6366f1' : '#94a3b8';
        const radius = graph.style === 'sticky' ? 4 : graph.style === 'editorial' ? 2 : 10;
        const dash = graph.style === 'outline' ? ' stroke-dasharray="5 4"' : '';
        const color = esc(sourceNode?.style?.color ?? '#1f2937');
        const font = graph.style === 'editorial' ? 'Georgia, serif' : 'Arial, sans-serif';
        const lines = textLines(String(node.data.label));
        const text = lines.map((line, index) => '<tspan x="' + (x + 12) + '" dy="' + (index === 0 ? 0 : 17) + '">' + esc(line) + '</tspan>').join('');
        return '<g><rect x="' + x + '" y="' + y + '" width="' + nodeWidth + '" height="' + nodeHeight + '" rx="' + radius + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + (selected ? 3 : 1.5) + '"' + dash + '/><text x="' + (x + 12) + '" y="' + (y + (lines.length > 1 ? 26 : 42)) + '" fill="' + color + '" font-family="' + font + '" font-size="13" font-weight="' + (selected ? 650 : 500) + '">' + text + '</text></g>';
    }).join('');
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + ' ' + height + '"><rect width="100%" height="100%" fill="#ffffff"/>' + edgeSvg + nodeSvg + '</svg>';
}

interface GraphCanvasProps {
    graph: KnowledgeGraph;
    selectedNodeId?: string;
    onSelectNode: (nodeId: string) => void;
    onNodePositionChange: (nodeId: string, position: { x: number; y: number }) => void;
    onNodeCollapseChange: (nodeId: string, collapsed: boolean) => void;
}

export const GraphCanvas: React.FC<GraphCanvasProps> = ({
    graph,
    selectedNodeId,
    onSelectNode,
    onNodePositionChange,
    onNodeCollapseChange,
}) => {
    const { t } = useTranslation();
    const elements = useMemo(
        () => buildGraphCanvasElements(graph, selectedNodeId),
        [graph, selectedNodeId],
    );
    const [nodes, setNodes, onNodesChange] = useNodesState(elements.nodes);
    const [edges, setEdges, onEdgesChange] = useEdgesState(elements.edges);

    useEffect(() => {
        setNodes(elements.nodes);
        setEdges(elements.edges);
    }, [elements, setEdges, setNodes]);

    return (
        <div
            aria-label={t('graphBuilder.visualEditor')}
            style={{
                width: '100%',
                height: 'min(62vh, 620px)',
                minHeight: 380,
                border: '1px solid var(--border-subtle)',
                borderRadius: 10,
                overflow: 'hidden',
                background: 'var(--bg-secondary)',
            }}
        >
            <ReactFlow
                nodes={nodes}
                edges={edges}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onNodeClick={(_, node) => onSelectNode(node.id)}
                onNodeDragStop={(_, node) => onNodePositionChange(node.id, node.position)}
                fitView
                fitViewOptions={{ padding: 0.2 }}
                minZoom={0.15}
                maxZoom={2}
                nodesConnectable={false}
                edgesFocusable={false}
                edgesReconnectable={false}
                elementsSelectable
                deleteKeyCode={null}
            >
                <Background color="var(--border-subtle)" gap={20} />
                <MiniMap
                    pannable
                    zoomable
                    nodeColor={(node) => node.id === selectedNodeId ? 'var(--accent)' : 'var(--border-strong)'}
                    maskColor="rgba(0, 0, 0, 0.12)"
                />
                <Panel position="top-right">
                    {selectedNodeId && graph.nodes[selectedNodeId]?.children.some((id) => graph.nodes[id]) && (
                        <button
                            type="button"
                            onClick={() => onNodeCollapseChange(
                                selectedNodeId,
                                !graph.nodes[selectedNodeId]?.style?.collapsed,
                            )}
                            style={{
                                border: '1px solid var(--border-default)',
                                borderRadius: 7,
                                padding: '6px 9px',
                                background: 'var(--bg-elevated)',
                                color: 'var(--text-primary)',
                                cursor: 'pointer',
                                fontSize: 12,
                            }}
                        >
                            {graph.nodes[selectedNodeId]?.style?.collapsed ? t('graphBuilder.expandBranch') : t('graphBuilder.collapseBranch')}
                        </button>
                    )}
                </Panel>
                <Controls />
            </ReactFlow>
        </div>
    );
};

export default GraphCanvas;
