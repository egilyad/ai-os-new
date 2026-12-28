import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Network } from 'vis-network/standalone';

export interface VisGraphNode {
    id: string;
    label: string;
    type?: string;
    color?: string;
    borderColor?: string;
    size?: number;
    title?: string;
    openTarget?: string;
    /** Optional image URL for a node; other nodes retain their dot shape. */
    image?: string;
    [key: string]: unknown;
}

export interface VisGraphEdge {
    id: string;
    from: string;
    to: string;
    color?: string;
    width?: number;
    title?: string;
}

interface Props {
    nodes: VisGraphNode[];
    edges: VisGraphEdge[];
    onClickNode?: (node: VisGraphNode) => void;
    height?: number;
    physics?: boolean;
    hierarchical?: boolean;
    interactionOptions?: {
        hover?: boolean;
        dragNodes?: boolean;
        dragView?: boolean;
        zoomView?: boolean;
    };
    physicsOptions?: Record<string, unknown>;
    onReady?: (ref: {
        focus(id: string): void;
        fit(): void;
        stabilize(iterations?: number): void;
    }) => void;
}

/** Универсальный интерактивный граф на vis-network: зум, панорамирование,
 *  тултипы и клик по узлам. */
const VisGraph: React.FC<Props> = ({
    nodes,
    edges,
    onClickNode,
    height = 420,
    physics = true,
    hierarchical = false,
    interactionOptions,
    physicsOptions,
    onReady,
}) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const [theme, setTheme] = useState('light');
    const [loadError, setLoadError] = useState(false);

    useEffect(() => {
        const root = document.documentElement;
        const syncTheme = () => setTheme(root.getAttribute('data-theme') || 'light');
        const observer = new MutationObserver(syncTheme);
        observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
        syncTheme();
        return () => observer.disconnect();
    }, []);
    const netRef = useRef<Network | null>(null);
    const onClickNodeRef = useRef(onClickNode);
    useEffect(() => {
        onClickNodeRef.current = onClickNode;
    }, [onClickNode]);

    // P1-17: пред-вычисленные наборы и индекс узлов — сеть пересоздаётся
    // только при смене опций, данные обновляются через setData (без destroy).
    const netNodes = useMemo(
        () => {
            const css = typeof window !== 'undefined' ? getComputedStyle(document.documentElement) : null;
            const token = (name: string, fallback: string) => css?.getPropertyValue(name).trim() || fallback;
            const darkTheme = theme === 'dark';
            const accent = token('--accent', darkTheme ? '#60a5fa' : '#2563eb');
            const accentTint = token('--accent-tint', darkTheme ? 'rgba(96, 165, 250, 0.16)' : 'rgba(37, 99, 235, 0.1)');
            const border = token('--border-strong', darkTheme ? '#475569' : '#cbd5e1');
            const text = token('--text-main', darkTheme ? '#f8fafc' : '#0f172a');
            return nodes.map((n) => ({
                id: n.id,
                label: n.label,
                title: n.title ?? n.label,
                shape: n.image ? 'circularImage' as const : 'dot' as const,
                ...(n.image ? { image: n.image } : {}),
                size: n.size ?? 14,
                color: {
                    background: n.color ?? accentTint,
                    border: n.borderColor ?? border,
                    highlight: { background: accentTint, border: accent },
                },
                font: { color: text, size: 12 },
                borderWidth: n.borderColor ? 3 : 2,
                shadow: true,
                ...(typeof n.x === 'number' && typeof n.y === 'number'
                    ? {
                          x: n.x,
                          y: n.y,
                          fixed: { x: true, y: true },
                      }
                    : {}),
            }));
        },
        [nodes, theme],
    );

    const netEdges = useMemo(
        () =>
            edges.map((e) => ({
                id: e.id,
                from: e.from,
                to: e.to,
                color: { color: e.color ?? 'var(--border-strong)', opacity: 0.5 },
                width: e.width ?? 1.2,
                title: e.title,
                smooth: { enabled: true, type: 'continuous' as const, roundness: 0.35 },
            })),
        [edges],
    );

    const nodeById = useMemo(() => new Map(nodes.map((n) => [n.id, n] as const)), [nodes]);

    const nodeByIdRef = useRef(nodeById);
    useEffect(() => {
        nodeByIdRef.current = nodeById;
    }, [nodeById]);
    const dataRef = useRef({ nodes: netNodes, edges: netEdges });
    useEffect(() => {
        dataRef.current = { nodes: netNodes, edges: netEdges };
    }, [netNodes, netEdges]);

    useEffect(() => {
        if (!containerRef.current) return;
        const container = containerRef.current;
        let cancelled = false;
        let instance: Network | null = null;
        setLoadError(false);
        // The network engine is not needed until a graph is actually mounted.
        void import('vis-network/standalone').then(({ Network }) => {
            if (cancelled) return;
            const net = new Network(
                container,
                { nodes: [], edges: [] },
                {
                    nodes: { chosen: true },
                    edges: { arrowStrikethrough: false },
                    layout: { hierarchical: { enabled: hierarchical } },
                    physics:
                        physicsOptions ??
                        (physics
                            ? {
                                  stabilization: { iterations: 200 },
                                  barnesHut: {
                                      gravitationalConstant: -3500,
                                      centralGravity: 0.25,
                                      springLength: 160,
                                      springConstant: 0.04,
                                      damping: 0.09,
                                  },
                              }
                            : { enabled: false }),
                    interaction: interactionOptions ?? {
                        hover: true,
                        tooltipDelay: 150,
                        dragView: true,
                        zoomView: true,
                    },
                },
            );

            instance = net;
            netRef.current = net;
            net.setData(dataRef.current);
            net.on('click', (params: { nodes?: string[] }) => {
                const nodeIds = params.nodes;
                if (nodeIds && nodeIds.length > 0) {
                    const node = nodeByIdRef.current.get(nodeIds[0]!);
                    if (node) onClickNodeRef.current?.(node);
                }
            });
            onReady?.({
                focus: (id) => net.focus(id, { scale: 1.4 }),
                fit: () => net.fit(),
                stabilize: (iterations) => net.stabilize(iterations),
            });


        }).catch(() => {
            if (!cancelled) setLoadError(true);
        });
        return () => {
            cancelled = true;
            instance?.destroy();
            if (netRef.current === instance) netRef.current = null;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hierarchical, physics]);

    useEffect(() => {
        if (!physicsOptions) return;
        netRef.current?.setOptions({ physics: physicsOptions });
    }, [physicsOptions]);

    useEffect(() => {
        if (!interactionOptions) return;
        netRef.current?.setOptions({ interaction: interactionOptions });
    }, [interactionOptions]);

    useEffect(() => {
        netRef.current?.setData({ nodes: netNodes, edges: netEdges });
    }, [netNodes, netEdges]);

    return (
        <div
            ref={containerRef}
            data-visgraph
            style={{
                width: '100%',
                height,
                border: '1px solid var(--border)',
                borderRadius: 12,
                background: 'var(--bg-main)',
            }}
        >
            {loadError && <span role="alert">Graph engine could not be loaded. Reopen the graph to retry.</span>}
        </div>
    );
};

export default VisGraph;
