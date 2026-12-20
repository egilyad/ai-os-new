import React, { useEffect, useMemo } from 'react';
import {
    Background,
    Controls,
    MiniMap,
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
    const queue: Array<{ id: string; depth: number }> = [{ id: graph.rootId, depth: 0 }];
    const visited = new Set<string>();

    while (queue.length > 0) {
        const current = queue.shift()!;
        if (visited.has(current.id) || !graph.nodes[current.id]) continue;
        visited.add(current.id);
        depthById.set(current.id, current.depth);
        for (const childId of graph.nodes[current.id]!.children) {
            if (!visited.has(childId) && graph.nodes[childId]) {
                queue.push({ id: childId, depth: current.depth + 1 });
            }
        }
    }

    const nodes: GraphCanvasNode[] = Object.values(graph.nodes).map((node) => {
        const depth = depthById.get(node.id) ?? 0;
        const row = rowsByDepth.get(depth) ?? 0;
        rowsByDepth.set(depth, row + 1);
        const selected = node.id === selectedNodeId;
        return {
            id: node.id,
            type: 'default',
            position: node.position ?? { x: depth * 260, y: row * 132 },
            data: { label: node.title },
            selected,
            style: {
                width: 190,
                padding: 10,
                borderRadius: 10,
                border: selected ? '2px solid var(--accent)' : '1px solid var(--border-default)',
                background: 'var(--bg-elevated)',
                color: 'var(--text-primary)',
                fontSize: 13,
                fontWeight: selected ? 650 : 500,
            },
        };
    });

    const edges: Edge[] = graph.edges
        .filter((edge) => Boolean(graph.nodes[edge.source] && graph.nodes[edge.target]))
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

interface GraphCanvasProps {
    graph: KnowledgeGraph;
    selectedNodeId?: string;
    onSelectNode: (nodeId: string) => void;
    onNodePositionChange: (nodeId: string, position: { x: number; y: number }) => void;
}

export const GraphCanvas: React.FC<GraphCanvasProps> = ({
    graph,
    selectedNodeId,
    onSelectNode,
    onNodePositionChange,
}) => {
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
            aria-label="Knowledge graph canvas"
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
                elementsSelectable
                proOptions={{ hideAttribution: true }}
            >
                <Background color="var(--border-subtle)" gap={20} />
                <MiniMap
                    pannable
                    zoomable
                    nodeColor={(node) => node.id === selectedNodeId ? 'var(--accent)' : 'var(--border-strong)'}
                    maskColor="rgba(0, 0, 0, 0.12)"
                />
                <Controls />
            </ReactFlow>
        </div>
    );
};

export default GraphCanvas;
