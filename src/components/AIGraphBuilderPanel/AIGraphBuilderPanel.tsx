import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, FilePlus2, FolderPlus, Network, Plus, RefreshCw, Save, Sparkles, Trash2 } from 'lucide-react';
import { graphBuilderService } from '../../kernel/instances/services-extras';
import { genId } from '../../utils/gen-id';
import type { GraphNode, KnowledgeGraph } from '../../kernel/contracts/graph/types';
import GraphCanvas from './GraphCanvas';
import GraphChatSidebar from './GraphChatSidebar';

const buttonStyle: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 7,
    border: '1px solid var(--border-default)',
    borderRadius: 8,
    padding: '8px 11px',
    background: 'var(--bg-elevated)',
    color: 'var(--text-primary)',
    cursor: 'pointer',
    fontSize: 13,
};

const inputStyle: React.CSSProperties = {
    width: '100%',
    boxSizing: 'border-box',
    border: '1px solid var(--border-default)',
    borderRadius: 8,
    padding: '9px 11px',
    background: 'var(--bg-secondary)',
    color: 'var(--text-primary)',
    fontSize: 13,
};

const panelCard: React.CSSProperties = {
    border: '1px solid var(--border-subtle)',
    borderRadius: 12,
    background: 'var(--bg-elevated)',
    minWidth: 0,
};

export const AIGraphBuilderPanel: React.FC = () => {
    const [graphs, setGraphs] = useState<KnowledgeGraph[]>([]);
    const [graph, setGraph] = useState<KnowledgeGraph | null>(null);
    const [selectedNodeId, setSelectedNodeId] = useState('');
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    const [prompt, setPrompt] = useState('');
    const [draftTitle, setDraftTitle] = useState('');
    const [draftContent, setDraftContent] = useState('');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [autoExpanding, setAutoExpanding] = useState(false);
    const [autoProgress, setAutoProgress] = useState('');
    const autoExpandController = useRef<AbortController | null>(null);

    const selectedNode = graph?.nodes[selectedNodeId] ?? null;

    const loadGraphs = useCallback(async (preferredId?: string) => {
        setLoading(true);
        setError('');
        try {
            const items = await graphBuilderService.list();
            setGraphs(items);
            const next = items.find((item) => item.id === preferredId) ?? items[0] ?? null;
            setGraph(next);
            setSelectedNodeId(next?.rootId ?? '');
            setExpanded(next ? new Set([next.rootId]) : new Set());
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void loadGraphs();
    }, [loadGraphs]);

    useEffect(() => {
        setDraftTitle(selectedNode?.title ?? '');
        setDraftContent(selectedNode?.content ?? '');
    }, [selectedNodeId, graph?.id, selectedNode?.title, selectedNode?.content]);

    const persistNodes = useCallback(async (nodes: Record<string, GraphNode>) => {
        if (!graph) return;
        setSaving(true);
        setError('');
        try {
            const updated = await graphBuilderService.update(graph.id, { nodes });
            if (!updated) throw new Error('The selected graph no longer exists.');
            setGraph(updated);
            setGraphs((current) => current.map((item) => item.id === updated.id ? updated : item));
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setSaving(false);
        }
    }, [graph]);

    const startAutoExpand = async () => {
        if (!graph || autoExpanding || saving) return;
        const controller = new AbortController();
        autoExpandController.current = controller;
        setAutoExpanding(true);
        setAutoProgress('Preparing branch analysis…');
        setError('');
        try {
            const result = await graphBuilderService.autoExpand(graph.id, {
                maxSteps: 5, maxDepth: 3, maxChildrenPerStep: 3, signal: controller.signal,
                onStep: (step) => setAutoProgress('Step ' + step.step + ': ' + step.nodeTitle + ' · added ' + step.added + ' topic(s)'),
            });
            const latest = await graphBuilderService.get(graph.id);
            if (latest) {
                setGraph(latest);
                setGraphs((current) => current.map((item) => item.id === latest.id ? latest : item));
            }
            setAutoProgress(result.stopped ? 'Stopped · ' + result.nodesAdded + ' topic(s) added' : 'Finished · ' + result.nodesAdded + ' topic(s) added in ' + result.stepsCompleted + ' step(s)');
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            autoExpandController.current = null;
            setAutoExpanding(false);
        }
    };

    const stopAutoExpand = () => {
        autoExpandController.current?.abort();
        setAutoProgress('Stopping after the current provider response…');
    };

    useEffect(() => () => autoExpandController.current?.abort(), []);
    const createBlankGraph = async () => {
        setSaving(true);
        setError('');
        try {
            const rootId = genId('node');
            const created = await graphBuilderService.create({
                title: 'New knowledge graph',
                rootId,
                nodes: {
                    [rootId]: {
                        id: rootId,
                        parentId: null,
                        title: 'New knowledge graph',
                        children: [],
                        metadata: { source: 'chat', createdBy: 'user' },
                    },
                },
                edges: [],
                style: 'outline',
                layout: 'hierarchical',
                sourceType: 'chat',
                tags: [],
            });
            await loadGraphs(created.id);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setSaving(false);
        }
    };

    const generateGraph = async () => {
        if (!prompt.trim()) return;
        setSaving(true);
        setError('');
        try {
            const created = await graphBuilderService.generateFromPrompt(prompt);
            setPrompt('');
            await loadGraphs(created.id);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setSaving(false);
        }
    };

    const saveSelectedNode = async () => {
        if (!graph || !selectedNode) return;
        const nodes = {
            ...graph.nodes,
            [selectedNode.id]: { ...selectedNode, title: draftTitle.trim() || selectedNode.title, content: draftContent },
        };
        await persistNodes(nodes);
    };

    const addChild = async (parentId: string) => {
        if (!graph) return;
        const id = genId('node');
        const parent = graph.nodes[parentId];
        if (!parent) return;
        const child: GraphNode = {
            id,
            parentId,
            title: 'New topic',
            children: [],
            metadata: { source: 'chat', createdBy: 'user' },
        };
        const nodes = {
            ...graph.nodes,
            [parentId]: { ...parent, children: [...parent.children, id] },
            [id]: child,
        };
        const edges = [...graph.edges, { id: genId('edge'), source: parentId, target: id, type: 'hierarchy' as const }];
        setSelectedNodeId(id);
        setExpanded((current) => new Set([...current, parentId]));
        setSaving(true);
        setError('');
        try {
            const updated = await graphBuilderService.update(graph.id, { nodes, edges });
            if (!updated) throw new Error('The selected graph no longer exists.');
            setGraph(updated);
            setGraphs((current) => current.map((item) => item.id === updated.id ? updated : item));
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setSaving(false);
        }
    };

    const deleteCurrentGraph = async () => {
        if (!graph || !window.confirm(`Delete “${graph.title}” and all its nodes?`)) return;
        setSaving(true);
        setError('');
        try {
            await graphBuilderService.delete(graph.id);
            await loadGraphs();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setSaving(false);
        }
    };

    const saveNodePosition = useCallback((nodeId: string, position: { x: number; y: number }) => {
        if (!graph) return;
        const node = graph.nodes[nodeId];
        if (!node) return;
        if (node.position?.x === position.x && node.position?.y === position.y) return;
        void persistNodes({
            ...graph.nodes,
            [nodeId]: { ...node, position },
        });
    }, [graph, persistNodes]);

    const graphOptions = useMemo(() => [...graphs].sort((a, b) => b.updatedAt - a.updatedAt), [graphs]);

    const renderNode = (nodeId: string, depth = 0, ancestors = new Set<string>()): React.ReactNode => {
        if (!graph) return null;
        const node = graph.nodes[nodeId];
        if (!node || ancestors.has(nodeId)) return null;
        const nextAncestors = new Set(ancestors);
        nextAncestors.add(nodeId);
        const hasChildren = node.children.some((childId) => Boolean(graph.nodes[childId]));
        const isExpanded = expanded.has(nodeId);
        return (
            <React.Fragment key={nodeId}>
                <div
                    role="treeitem"
                    aria-selected={selectedNodeId === nodeId}
                    aria-expanded={hasChildren ? isExpanded : undefined}
                    onClick={() => setSelectedNodeId(nodeId)}
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 7,
                        padding: '7px 8px',
                        paddingLeft: 8 + depth * 18,
                        borderRadius: 7,
                        cursor: 'pointer',
                        background: selectedNodeId === nodeId ? 'var(--accent-tint, rgba(99,102,241,0.14))' : 'transparent',
                        color: selectedNodeId === nodeId ? 'var(--text-primary)' : 'var(--text-secondary)',
                        minWidth: 0,
                    }}
                >
                    <button
                        type="button"
                        aria-label={isExpanded ? 'Collapse branch' : 'Expand branch'}
                        disabled={!hasChildren}
                        onClick={(event) => {
                            event.stopPropagation();
                            setExpanded((current) => {
                                const next = new Set(current);
                                if (next.has(nodeId)) next.delete(nodeId);
                                else next.add(nodeId);
                                return next;
                            });
                        }}
                        style={{ border: 0, padding: 0, background: 'transparent', color: 'inherit', cursor: hasChildren ? 'pointer' : 'default', display: 'flex' }}
                    >
                        {hasChildren ? (isExpanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />) : <span style={{ width: 15 }} />}
                    </button>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1, fontSize: 13 }}>{node.title}</span>
                    <button
                        type="button"
                        title="Add child topic"
                        aria-label={`Add child to ${node.title}`}
                        onClick={(event) => {
                            event.stopPropagation();
                            void addChild(nodeId);
                        }}
                        style={{ border: 0, padding: 2, background: 'transparent', color: 'var(--text-tertiary)', cursor: 'pointer', display: 'flex' }}
                    >
                        <Plus size={14} />
                    </button>
                </div>
                {hasChildren && isExpanded && node.children.map((childId) => renderNode(childId, depth + 1, nextAncestors))}
            </React.Fragment>
        );
    };

    return (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 16, padding: 'clamp(12px, 2vw, 24px)', color: 'var(--text-primary)' }}>
            <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <div>
                    <h1 style={{ margin: 0, fontSize: 22, display: 'flex', alignItems: 'center', gap: 9 }}><Network size={21} /> AI Graph Builder</h1>
                    <p style={{ margin: '5px 0 0', color: 'var(--text-secondary)', fontSize: 13 }}>Build knowledge graphs in an outline and a visual canvas.</p>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button type="button" style={buttonStyle} onClick={() => void loadGraphs()} disabled={loading || saving}><RefreshCw size={14} /> Refresh</button>
                    <button type="button" style={buttonStyle} onClick={() => void createBlankGraph()} disabled={saving}><FilePlus2 size={14} /> New graph</button>
                </div>
            </header>

            <div style={{ ...panelCard, padding: 14, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <Sparkles size={17} color="var(--accent)" />
                <input
                    aria-label="Describe a graph to generate"
                    value={prompt}
                    onChange={(event) => setPrompt(event.target.value)}
                    onKeyDown={(event) => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) void generateGraph(); }}
                    placeholder="Describe a topic or system to turn into a graph…"
                    style={{ ...inputStyle, flex: '1 1 300px' }}
                />
                <button type="button" style={{ ...buttonStyle, background: 'var(--accent)', color: 'white', borderColor: 'var(--accent)' }} onClick={() => void generateGraph()} disabled={saving || !prompt.trim()}>
                    <Sparkles size={14} /> Generate
                </button>
            </div>

            {error && <div role="alert" style={{ padding: 11, borderRadius: 8, border: '1px solid var(--error)', color: 'var(--error)', fontSize: 13 }}>{error}</div>}
            {loading ? (
                <div style={{ ...panelCard, padding: 24, color: 'var(--text-secondary)' }}>Loading knowledge graphs…</div>
            ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 0.9fr) minmax(280px, 1.4fr)', gap: 14, alignItems: 'start' }}>
                    <aside style={{ ...panelCard, padding: 12 }}>
                        <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 7 }}>Knowledge graph</label>
                        <select
                            aria-label="Select knowledge graph"
                            value={graph?.id ?? ''}
                            onChange={(event) => {
                                const next = graphOptions.find((item) => item.id === event.target.value) ?? null;
                                setGraph(next);
                                setSelectedNodeId(next?.rootId ?? '');
                                setExpanded(next ? new Set([next.rootId]) : new Set());
                            }}
                            style={inputStyle}
                        >
                            <option value="">No graph selected</option>
                            {graphOptions.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
                        </select>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '14px 2px 8px' }}>
                            <strong style={{ fontSize: 13 }}>Outline</strong>
                            <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{graph ? Object.keys(graph.nodes).length : 0} nodes</span>
                        </div>
                        {graph ? <div role="tree" aria-label="Knowledge graph outline">{renderNode(graph.rootId)}</div> : (
                            <div style={{ padding: '22px 8px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: 13 }}>
                                No graphs yet. Create one or generate it from a prompt.
                            </div>
                        )}
                        {graph && (
                            <button type="button" style={{ ...buttonStyle, width: '100%', justifyContent: 'center', marginTop: 12 }} onClick={() => void deleteCurrentGraph()} disabled={saving}>
                                <Trash2 size={14} /> Delete graph
                            </button>
                        )}
                    </aside>

                    <main style={{ ...panelCard, padding: 16, minHeight: 260, display: 'flex', flexDirection: 'column', gap: 14 }}>
                        {graph && (
                            <section aria-label="Visual graph editor" style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                                    <div>
                                        <strong style={{ fontSize: 14 }}>Canvas</strong>
                                        <div style={{ color: 'var(--text-tertiary)', fontSize: 11 }}>Select a node or drag it to save its position.</div>
                                    </div>
                                    <span style={{ color: 'var(--text-tertiary)', fontSize: 11 }}>{Object.keys(graph.nodes).length} nodes · {graph.edges.length} edges</span>
                                    <div style={{ display: 'flex', gap: 7, alignItems: 'center' }}>
                                        <button type="button" style={{ ...buttonStyle, background: autoExpanding ? 'var(--bg-secondary)' : 'var(--accent)', color: autoExpanding ? 'var(--text-primary)' : 'white', borderColor: autoExpanding ? 'var(--border-default)' : 'var(--accent)' }} onClick={() => void startAutoExpand()} disabled={autoExpanding || saving || !graph}>
                                            <Sparkles size={14} /> Auto-Expand
                                        </button>
                                        {autoExpanding && <button type="button" style={buttonStyle} onClick={stopAutoExpand}>Stop</button>}
                                    </div>
                                </div>
                                {autoProgress && <div role="status" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{autoProgress}</div>}
                                <GraphCanvas
                                    graph={graph}
                                    selectedNodeId={selectedNodeId}
                                    onSelectNode={setSelectedNodeId}
                                    onNodePositionChange={saveNodePosition}
                                    onNodeCollapseChange={(nodeId, collapsed) => {
                                        const node = graph.nodes[nodeId];
                                        if (!node) return;
                                        void persistNodes({
                                            ...graph.nodes,
                                            [nodeId]: { ...node, style: { ...node.style, collapsed } },
                                        });
                                    }}
                                />
                            </section>
                        )}
                        {graph && selectedNode ? (
                            <>
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', marginBottom: 14 }}>
                                    <div>
                                        <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>NODE DETAILS</div>
                                        <h2 style={{ margin: '4px 0 0', fontSize: 17 }}>{selectedNode.title}</h2>
                                    </div>
                                    <button type="button" style={buttonStyle} onClick={() => void addChild(selectedNode.id)} disabled={saving}><FolderPlus size={14} /> Add child</button>
                                </div>
                                <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>Title</label>
                                <input aria-label="Node title" value={draftTitle} onChange={(event) => setDraftTitle(event.target.value)} style={inputStyle} />
                                <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', margin: '13px 0 6px' }}>Notes</label>
                                <textarea aria-label="Node notes" value={draftContent} onChange={(event) => setDraftContent(event.target.value)} rows={9} style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.5 }} />
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginTop: 12 }}>
                                    <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>ID: {selectedNode.id}</span>
                                    <button type="button" style={{ ...buttonStyle, background: 'var(--accent)', color: 'white', borderColor: 'var(--accent)' }} onClick={() => void saveSelectedNode()} disabled={saving || !draftTitle.trim()}>
                                        <Save size={14} /> {saving ? 'Saving…' : 'Save node'}
                                    </button>
                                </div>
                            </>
                        ) : (
                            <div style={{ minHeight: 230, display: 'grid', placeItems: 'center', textAlign: 'center', color: 'var(--text-secondary)', fontSize: 13 }}>
                                Select a node in the outline to edit its title and notes.
                            </div>
                        )}
                        {graph && (
                            <GraphChatSidebar
                                graph={graph}
                                disabled={saving}
                                onGraphChange={(updated) => {
                                    setGraph(updated);
                                    setGraphs((current) => current.map((item) => item.id === updated.id ? updated : item));
                                }}
                            />
                        )}
                    </main>
                </div>
            )}
            <div style={{ color: 'var(--text-tertiary)', fontSize: 11 }}>{saving ? 'Saving changes…' : graph ? `Version ${graph.version} · Updated ${new Date(graph.updatedAt).toLocaleString()}` : 'Local-first storage · IndexedDB'}</div>
        </section>
    );
};

export default AIGraphBuilderPanel;
