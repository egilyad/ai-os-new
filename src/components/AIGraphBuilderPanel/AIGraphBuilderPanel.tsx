import { useTranslation } from '../../i18n/useTranslation';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, FilePlus2, FolderPlus, Network, Plus, RefreshCw, Save, Sparkles, Trash2 } from 'lucide-react';
import { graphBuilderService } from '../../kernel/instances/services-extras';
import { genId } from '../../utils/gen-id';
import type { GraphNode, KnowledgeGraph, KnowledgeGraphLayout, KnowledgeGraphStyle } from '../../kernel/contracts/graph/types';
import type { AutoExpandPreview, GraphSourceKind } from '../../kernel/contracts/graph-builder';
import type { KnowledgeGraphVersion } from '../../kernel/contracts/graph/types';
import GraphCanvas, { buildGraphCanvasElements } from './GraphCanvas';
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
    const { t } = useTranslation();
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
    const [autoPreview, setAutoPreview] = useState<AutoExpandPreview | null>(null);
    const [autoUndoToken, setAutoUndoToken] = useState<string | null>(null);
    const [sourceKind, setSourceKind] = useState<GraphSourceKind>('url');
    const [sourceUrl, setSourceUrl] = useState('');
    const [sourceFile, setSourceFile] = useState<File | null>(null);
    const [sourceBusy, setSourceBusy] = useState(false);
    const [mergeSourceIntoCurrent, setMergeSourceIntoCurrent] = useState(false);
    const [memoryIndexing, setMemoryIndexing] = useState(false);
    const [memoryStatus, setMemoryStatus] = useState('');
    const [graphVersions, setGraphVersions] = useState<KnowledgeGraphVersion[]>([]);
    const autoExpandController = useRef<AbortController | null>(null);

    const selectedNode = graph?.nodes[selectedNodeId] ?? null;

    const loadGraphs = useCallback(async (preferredId?: string) => {
        setLoading(true);
        setError('');
        try {
            const items = await graphBuilderService.list();
            if (preferredId) {
                setAutoPreview(null);
                setAutoUndoToken(null);
            }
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

    useEffect(() => {
        if (!graph) {
            setGraphVersions([]);
            return;
        }
        let active = true;
        void graphBuilderService.listVersions(graph.id).then((versions) => {
            if (active) setGraphVersions(versions);
        }).catch((cause) => {
            if (active) setError(cause instanceof Error ? cause.message : String(cause));
        });
        return () => { active = false; };
    }, [graph?.id, graph?.version]);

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

    const importSource = async () => {
        if (sourceBusy || saving) return;
        setSourceBusy(true);
        setError('');
        try {
            let input: Parameters<typeof graphBuilderService.generateFromSource>[0];
            if (sourceKind === 'url' || sourceKind === 'youtube') {
                if (!sourceUrl.trim()) throw new Error(t('graphBuilder.errorEnterUrl'));
                input = { kind: sourceKind, sourceRef: sourceUrl.trim(), url: sourceUrl.trim() };
            } else {
                if (!sourceFile) throw new Error(t('graphBuilder.errorChooseFile'));
                if (sourceFile.size > 20 * 1024 * 1024) throw new Error(t('graphBuilder.errorFileTooLarge'));
                const mimeType = sourceFile.type || (sourceFile.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : '');
                const dataUrl = await new Promise<string>((resolve, reject) => {
                    const reader = new FileReader();
                    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error(t('graphBuilder.errorReadFile')));
                    reader.onerror = () => reject(new Error(t('graphBuilder.errorReadFile')));
                    reader.readAsDataURL(sourceFile);
                });
                const dataB64 = dataUrl.split(',')[1];
                if (!dataB64) throw new Error(t('graphBuilder.errorUnreadableFile'));
                input = { kind: sourceKind, sourceRef: sourceFile.name, title: sourceFile.name, mimeType, dataB64 };
            }
            if (mergeSourceIntoCurrent && graph) input.targetGraphId = graph.id;
            const created = await graphBuilderService.generateFromSource(input);
            setGraph(created);
            setGraphs((current) => [created, ...current.filter((item) => item.id !== created.id)]);
            setSelectedNodeId(created.rootId);
            setExpanded(new Set([created.rootId]));
            setAutoPreview(null);
            setAutoUndoToken(null);
            setSourceUrl('');
            setSourceFile(null);
            setMergeSourceIntoCurrent(false);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setSourceBusy(false);
        }
    };

    const startAutoExpand = async () => {
        if (!graph || autoExpanding || saving) return;
        const controller = new AbortController();
        autoExpandController.current = controller;
        setAutoExpanding(true);
        setAutoProgress(t('graphBuilder.preparingPreview'));
        setAutoPreview(null);
        setError('');
        try {
            const preview = await graphBuilderService.previewAutoExpand(graph.id, {
                maxSteps: 5, maxDepth: 3, maxChildrenPerStep: 3, signal: controller.signal,
            });
            if (!controller.signal.aborted) {
                setAutoPreview(preview);
                setAutoProgress(t('graphBuilder.previewReady', { nodes: preview.nodesProposed, steps: preview.stepsPlanned }));
            } else {
                setAutoProgress(t('graphBuilder.previewCancelled'));
            }
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            autoExpandController.current = null;
            setAutoExpanding(false);
        }
    };

    const acceptAutoExpandPreview = async () => {
        if (!autoPreview || saving) return;
        setSaving(true);
        setError('');
        try {
            const result = await graphBuilderService.acceptAutoExpand(autoPreview);
            setGraph(result.graph);
            setGraphs((current) => current.map((item) => item.id === result.graph.id ? result.graph : item));
            setAutoUndoToken(result.undoToken);
            setAutoPreview(null);
            setAutoProgress(t('graphBuilder.accepted', { count: result.nodesAdded }));
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setSaving(false);
        }
    };

    const undoAutoExpand = async () => {
        if (!graph || !autoUndoToken || saving) return;
        setSaving(true);
        setError('');
        try {
            const updated = await graphBuilderService.undoAutoExpand(graph.id, autoUndoToken);
            if (updated) {
                setGraph(updated);
                setGraphs((current) => current.map((item) => item.id === updated.id ? updated : item));
            }
            setAutoUndoToken(null);
            setAutoProgress(t('graphBuilder.undoComplete'));
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setSaving(false);
        }
    };

    const stopAutoExpand = () => {
        autoExpandController.current?.abort();
        setAutoProgress(t('graphBuilder.stoppingPreview'));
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
        if (!graph || !window.confirm(t('graphBuilder.confirmDelete', { title: graph.title }))) return;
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
        setSaving(true);
        setError('');
        void graphBuilderService.update(graph.id, {
            nodes: { ...graph.nodes, [nodeId]: { ...node, position } },
            layout: 'manual',
        }).then((updated) => {
            if (!updated) throw new Error('The selected graph no longer exists.');
            setGraph(updated);
            setGraphs((current) => current.map((item) => item.id === updated.id ? updated : item));
        }).catch((cause) => {
            setError(cause instanceof Error ? cause.message : String(cause));
        }).finally(() => setSaving(false));
    }, [graph]);

    const updateGraphView = async (changes: Partial<Pick<KnowledgeGraph, 'style' | 'layout'>>) => {
        if (!graph || saving) return;
        setSaving(true);
        setError('');
        try {
            const updated = await graphBuilderService.update(graph.id, changes);
            if (!updated) throw new Error('The selected graph no longer exists.');
            setGraph(updated);
            setGraphs((current) => current.map((item) => item.id === updated.id ? updated : item));
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setSaving(false);
        }
    };

    const restoreGraphVersion = async (version: number) => {
        if (!graph || saving) return;
        setSaving(true);
        setError('');
        try {
            const restored = await graphBuilderService.restoreVersion(graph.id, version);
            if (!restored) throw new Error('The selected graph version is no longer available.');
            setGraph(restored);
            setGraphs((current) => current.map((item) => item.id === restored.id ? restored : item));
            setAutoPreview(null);
            setAutoUndoToken(null);
            setAutoProgress(t('graphBuilder.restoredVersion', { old: version, current: restored.version }));
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setSaving(false);
        }
    };

    const indexGraphInMemory = async () => {
        if (!graph || memoryIndexing || saving) return;
        setMemoryIndexing(true);
        setMemoryStatus('');
        setError('');
        try {
            const result = await graphBuilderService.indexInMemory(graph.id);
            setMemoryStatus(t('graphBuilder.memoryIndexed', { indexed: result.indexed, total: Object.keys(graph.nodes).length, version: result.version }));
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            setMemoryIndexing(false);
        }
    };

    const downloadGraphExport = async (format: 'json' | 'markdown') => {
        if (!graph || saving) return;
        setError('');
        try {
            const content = format === 'json'
                ? await graphBuilderService.exportJSON(graph.id)
                : await graphBuilderService.exportMarkdown(graph.id);
            const blob = new Blob([content], { type: format === 'json' ? 'application/json;charset=utf-8' : 'text/markdown;charset=utf-8' });
            const objectUrl = URL.createObjectURL(blob);
            const anchor = document.createElement('a');
            const safeTitle = graph.title.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'knowledge-graph';
            anchor.href = objectUrl;
            anchor.download = safeTitle + (format === 'json' ? '.json' : '.md');
            document.body.appendChild(anchor);
            anchor.click();
            anchor.remove();
            URL.revokeObjectURL(objectUrl);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        }
    };

    const downloadGraphPng = async () => {
        if (!graph || saving) return;
        setError('');
        let svgUrl = '';
        try {
            await graphBuilderService.requestExport(graph.id, 'png');
            const elements = buildGraphCanvasElements(graph, selectedNodeId);
            const nodeById = new Map(elements.nodes.map((node) => [node.id, node]));
            const padding = 48;
            const nodeWidth = 190;
            const nodeHeight = 68;
            const minX = elements.nodes.reduce((value, node) => Math.min(value, node.position.x), 0);
            const minY = elements.nodes.reduce((value, node) => Math.min(value, node.position.y), 0);
            const maxX = elements.nodes.reduce((value, node) => Math.max(value, node.position.x + nodeWidth), nodeWidth);
            const maxY = elements.nodes.reduce((value, node) => Math.max(value, node.position.y + nodeHeight), nodeHeight);
            const width = Math.max(640, Math.ceil(maxX - minX + padding * 2));
            const height = Math.max(420, Math.ceil(maxY - minY + padding * 2));
            const xmlEntities: Record<string, string> = {
                '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
            };
            const esc = (value: string) => value.replace(/[&<>"']/g, (char) => xmlEntities[char] ?? char);
            const fill = graph.style === 'sticky' ? '#fff4c2' : graph.style === 'outline' ? '#f8fafc' : '#ffffff';
            const font = graph.style === 'editorial' ? 'Georgia, serif' : 'Arial, sans-serif';
            const edgeSvg = elements.edges.map((edge) => {
                const source = nodeById.get(edge.source);
                const target = nodeById.get(edge.target);
                if (!source || !target) return '';
                const x1 = source.position.x - minX + padding + nodeWidth / 2;
                const y1 = source.position.y - minY + padding + nodeHeight / 2;
                const x2 = target.position.x - minX + padding + nodeWidth / 2;
                const y2 = target.position.y - minY + padding + nodeHeight / 2;
                return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="#94a3b8" stroke-width="2" />';
            }).join('');
            const nodeSvg = elements.nodes.map((node) => {
                const x = node.position.x - minX + padding;
                const y = node.position.y - minY + padding;
                const label = esc(String(node.data.label));
                const stroke = node.selected ? '#6366f1' : '#94a3b8';
                const radius = graph.style === 'sticky' ? 4 : graph.style === 'editorial' ? 2 : 10;
                const border = graph.style === 'outline' ? '5 4' : '';
                return '<g><rect x="' + x + '" y="' + y + '" width="' + nodeWidth + '" height="' + nodeHeight + '" rx="' + radius + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + (node.selected ? 3 : 1.5) + '"' + (border ? ' stroke-dasharray="' + border + '"' : '') + '/><text x="' + (x + 12) + '" y="' + (y + 38) + '" fill="#1f2937" font-family="' + font + '" font-size="14">' + label + '</text></g>';
            }).join('');
            const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + ' ' + height + '"><rect width="100%" height="100%" fill="#ffffff"/>' + edgeSvg + nodeSvg + '</svg>';
            const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
            svgUrl = URL.createObjectURL(svgBlob);
            const image = new Image();
            await new Promise<void>((resolve, reject) => {
                image.onload = () => resolve();
                image.onerror = () => reject(new Error('Could not render the graph snapshot.'));
                image.src = svgUrl;
            });
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const context = canvas.getContext('2d');
            if (!context) throw new Error('Canvas rendering is unavailable in this browser.');
            context.fillStyle = '#ffffff';
            context.fillRect(0, 0, width, height);
            context.drawImage(image, 0, 0);
            const pngBlob = await new Promise<Blob>((resolve, reject) => {
                canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Could not encode PNG snapshot.')), 'image/png');
            });
            const pngUrl = URL.createObjectURL(pngBlob);
            const anchor = document.createElement('a');
            const safeTitle = graph.title.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'knowledge-graph';
            anchor.href = pngUrl;
            anchor.download = safeTitle + '.png';
            document.body.appendChild(anchor);
            anchor.click();
            anchor.remove();
            URL.revokeObjectURL(pngUrl);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            if (svgUrl) URL.revokeObjectURL(svgUrl);
        }
    };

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
                        aria-label={t(isExpanded ? 'graphBuilder.collapseBranch' : 'graphBuilder.expandBranch')}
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
                        title={t('graphBuilder.addChildTopic')}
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
                    <p style={{ margin: '5px 0 0', color: 'var(--text-secondary)', fontSize: 13 }}>{t('graphBuilder.subtitle')}</p>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button type="button" style={buttonStyle} onClick={() => void loadGraphs()} disabled={loading || saving}><RefreshCw size={14} /> {t('graphBuilder.refresh')}</button>
                    <button type="button" style={buttonStyle} onClick={() => void createBlankGraph()} disabled={saving}><FilePlus2 size={14} /> {t('graphBuilder.newGraph')}</button>
                </div>
            </header>

            <section aria-label={t('graphBuilder.sourceTitle')} style={{ ...panelCard, padding: 14, display: 'flex', flexDirection: 'column', gap: 9 }}>
                <strong style={{ fontSize: 13 }}>{t('graphBuilder.sourceTitle')}</strong>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <select aria-label={t('graphBuilder.sourceType')} value={sourceKind} onChange={(event) => { setSourceKind(event.target.value as GraphSourceKind); setSourceFile(null); }} style={{ ...inputStyle, width: 'auto', minWidth: 130 }}>
                        <option value="url">{t('graphBuilder.sourceUrl')}</option>
                        <option value="youtube">{t('graphBuilder.sourceYoutube')}</option>
                        <option value="pdf">{t('graphBuilder.sourcePdf')}</option>
                        <option value="image">{t('graphBuilder.sourceImage')}</option>
                    </select>
                    {(sourceKind === 'url' || sourceKind === 'youtube') ? (
                        <input aria-label={t('graphBuilder.sourceUrlLabel')} value={sourceUrl} onChange={(event) => setSourceUrl(event.target.value)} placeholder={sourceKind === 'youtube' ? 'https://www.youtube.com/watch?v=…' : 'https://example.com/article'} style={{ ...inputStyle, flex: '1 1 280px' }} />
                    ) : (
                        <input aria-label={t('graphBuilder.sourceFile')} type="file" accept={sourceKind === 'pdf' ? '.pdf,application/pdf' : 'image/png,image/jpeg,image/webp,image/gif'} onChange={(event) => setSourceFile(event.target.files?.[0] ?? null)} style={{ ...inputStyle, flex: '1 1 280px' }} />
                    )}
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12, color: 'var(--text-secondary)' }}>
                        <input type="checkbox" checked={mergeSourceIntoCurrent} onChange={(event) => setMergeSourceIntoCurrent(event.target.checked)} disabled={!graph || sourceBusy || saving} />
                        {t('graphBuilder.mergeCurrent')}
                    </label>
                    <button type="button" style={{ ...buttonStyle, background: 'var(--accent)', color: 'white', borderColor: 'var(--accent)' }} onClick={() => void importSource()} disabled={sourceBusy || saving || ((sourceKind === 'url' || sourceKind === 'youtube') ? !sourceUrl.trim() : !sourceFile)}>
                        <FilePlus2 size={14} /> {sourceBusy ? t('graphBuilder.importing') : t('graphBuilder.buildGraph')}
                    </button>
                </div>
                <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>
                    {t('graphBuilder.sourceHelp')}
                </span>
            </section>

            <div style={{ ...panelCard, padding: 14, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <Sparkles size={17} color="var(--accent)" />
                <input
                    aria-label={t('graphBuilder.describeGraph')}
                    value={prompt}
                    onChange={(event) => setPrompt(event.target.value)}
                    onKeyDown={(event) => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) void generateGraph(); }}
                    placeholder={t('graphBuilder.promptPlaceholder')}
                    style={{ ...inputStyle, flex: '1 1 300px' }}
                />
                <button type="button" style={{ ...buttonStyle, background: 'var(--accent)', color: 'white', borderColor: 'var(--accent)' }} onClick={() => void generateGraph()} disabled={saving || !prompt.trim()}>
                    <Sparkles size={14} /> {t('graphBuilder.generate')}
                </button>
            </div>

            {error && <div role="alert" style={{ padding: 11, borderRadius: 8, border: '1px solid var(--error)', color: 'var(--error)', fontSize: 13 }}>{error}</div>}
            {loading ? (
                <div style={{ ...panelCard, padding: 24, color: 'var(--text-secondary)' }}>{t('graphBuilder.loading')}</div>
            ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 0.9fr) minmax(280px, 1.4fr)', gap: 14, alignItems: 'start' }}>
                    <aside style={{ ...panelCard, padding: 12 }}>
                        <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 7 }}>{t('graphBuilder.selectGraph')}</label>
                        <select
                            aria-label={t('graphBuilder.selectGraph')}
                            value={graph?.id ?? ''}
                            onChange={(event) => {
                                const next = graphOptions.find((item) => item.id === event.target.value) ?? null;
                                setGraph(next);
                                setAutoPreview(null);
                                setAutoUndoToken(null);
                                setSelectedNodeId(next?.rootId ?? '');
                                setExpanded(next ? new Set([next.rootId]) : new Set());
                            }}
                            style={inputStyle}
                        >
                            <option value="">{t('graphBuilder.noGraph')}</option>
                            {graphOptions.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
                        </select>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '14px 2px 8px' }}>
                            <strong style={{ fontSize: 13 }}>{t('graphBuilder.outline')}</strong>
                            <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{graph ? Object.keys(graph.nodes).length : 0} {t('graphBuilder.nodes')}</span>
                        </div>
                        {graph ? <div role="tree" aria-label={t('graphBuilder.graphOutline')}>{renderNode(graph.rootId)}</div> : (
                            <div style={{ padding: '22px 8px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: 13 }}>
                                {t('graphBuilder.noGraphs')}
                            </div>
                        )}
                        {graph && (
                            <button type="button" style={{ ...buttonStyle, width: '100%', justifyContent: 'center', marginTop: 12 }} onClick={() => void deleteCurrentGraph()} disabled={saving}>
                                <Trash2 size={14} /> {t('graphBuilder.deleteGraph')}
                            </button>
                        )}
                    </aside>

                    <main style={{ ...panelCard, padding: 16, minHeight: 260, display: 'flex', flexDirection: 'column', gap: 14 }}>
                        {graph && (
                            <section aria-label={t('graphBuilder.visualEditor')} style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                                    <div>
                                        <strong style={{ fontSize: 14 }}>{t('graphBuilder.canvas')}</strong>
                                        <div style={{ color: 'var(--text-tertiary)', fontSize: 11 }}>{t('graphBuilder.canvasHint')}</div>
                                    </div>
                                    <span style={{ color: 'var(--text-tertiary)', fontSize: 11 }}>{Object.keys(graph.nodes).length} {t('graphBuilder.nodes')} · {graph.edges.length} {t('graphBuilder.edges')}</span>
                                    <div style={{ display: 'flex', gap: 7, alignItems: 'center', flexWrap: 'wrap' }}>
                                        <label style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{t('graphBuilder.style')}
                                            <select aria-label={t('graphBuilder.style')} value={graph.style} onChange={(event) => void updateGraphView({ style: event.target.value as KnowledgeGraphStyle })} disabled={saving} style={{ ...inputStyle, width: 'auto', padding: '6px 8px', marginLeft: 5 }}>
                                                <option value="classic">{t('graphBuilder.styleClassic')}</option>
                                                <option value="outline">{t('graphBuilder.styleOutline')}</option>
                                                <option value="sticky">{t('graphBuilder.styleSticky')}</option>
                                                <option value="editorial">{t('graphBuilder.styleEditorial')}</option>
                                            </select>
                                        </label>
                                        <label style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{t('graphBuilder.layout')}
                                            <select aria-label={t('graphBuilder.layout')} value={graph.layout} onChange={(event) => void updateGraphView({ layout: event.target.value as KnowledgeGraphLayout })} disabled={saving} style={{ ...inputStyle, width: 'auto', padding: '6px 8px', marginLeft: 5 }}>
                                                <option value="hierarchical">{t('graphBuilder.layoutHierarchical')}</option>
                                                <option value="radial">{t('graphBuilder.layoutRadial')}</option>
                                                <option value="force">{t('graphBuilder.layoutForce')}</option>
                                                <option value="manual">{t('graphBuilder.layoutManual')}</option>
                                            </select>
                                        </label>
                                        <button type="button" style={buttonStyle} onClick={() => void downloadGraphExport('json')} disabled={saving}>{t('graphBuilder.exportJson')}</button>
                                        <button type="button" style={buttonStyle} onClick={() => void downloadGraphExport('markdown')} disabled={saving}>{t('graphBuilder.exportMarkdown')}</button>
                                        <button type="button" style={buttonStyle} onClick={() => void downloadGraphPng()} disabled={saving}>{t('graphBuilder.exportPng')}</button>
                                        <button type="button" style={buttonStyle} onClick={() => void indexGraphInMemory()} disabled={saving || memoryIndexing}>{memoryIndexing ? t('graphBuilder.indexing') : t('graphBuilder.indexMemory')}</button>
                                        <button type="button" style={{ ...buttonStyle, background: autoExpanding ? 'var(--bg-secondary)' : 'var(--accent)', color: autoExpanding ? 'var(--text-primary)' : 'white', borderColor: autoExpanding ? 'var(--border-default)' : 'var(--accent)' }} onClick={() => void startAutoExpand()} disabled={autoExpanding || saving || Boolean(autoPreview)}>
                                            <Sparkles size={14} /> {t('graphBuilder.autoExpand')}
                                        </button>
                                        {autoExpanding && <button type="button" style={buttonStyle} onClick={stopAutoExpand}>{t('graphBuilder.stop')}</button>}
                                        {autoUndoToken && <button type="button" style={buttonStyle} onClick={() => void undoAutoExpand()} disabled={saving}>{t('graphBuilder.undoLast')}</button>}
                                    </div>
                                </div>
                                {autoProgress && <div role="status" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{autoProgress}</div>}
                                {memoryStatus && <div role="status" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{memoryStatus}</div>}
                                {autoPreview && (
                                    <div role="region" aria-label={t('graphBuilder.autoPreview')} style={{ border: '1px solid var(--border-default)', borderRadius: 9, padding: 12, display: 'flex', flexDirection: 'column', gap: 9 }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                                            <strong style={{ fontSize: 13 }}>{t('graphBuilder.proposedChanges')} · {autoPreview.nodesProposed} {t('graphBuilder.topics')}</strong>
                                            <span style={{ color: 'var(--text-tertiary)', fontSize: 11 }}>{t('graphBuilder.graphVersion')} {autoPreview.baseVersion}</span>
                                        </div>
                                        {autoPreview.proposals.map((proposal, index) => (
                                            <div key={proposal.parentNodeId + '-' + index} style={{ fontSize: 12 }}>
                                                <strong>{proposal.parentTitle}</strong>
                                                {proposal.rationale && <span style={{ color: 'var(--text-secondary)' }}> — {proposal.rationale}</span>}
                                                <ul style={{ margin: '5px 0 4px', paddingLeft: 20 }}>
                                                    {proposal.children.map((child, childIndex) => <li key={childIndex}>{child.title}{child.content ? <span style={{ color: 'var(--text-tertiary)' }}> — {child.content}</span> : null}</li>)}
                                                </ul>
                                            </div>
                                        ))}
                                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                            <button type="button" style={{ ...buttonStyle, background: 'var(--accent)', color: 'white', borderColor: 'var(--accent)' }} onClick={() => void acceptAutoExpandPreview()} disabled={saving || autoPreview.nodesProposed === 0}>{t('graphBuilder.acceptAll')}</button>
                                            <button type="button" style={buttonStyle} onClick={() => { setAutoPreview(null); setAutoProgress(t('graphBuilder.previewDiscarded')); }}>{t('graphBuilder.discard')}</button>
                                        </div>
                                    </div>
                                )}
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
                                        <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{t('graphBuilder.nodeDetails')}</div>
                                        <h2 style={{ margin: '4px 0 0', fontSize: 17 }}>{selectedNode.title}</h2>
                                    </div>
                                    <button type="button" style={buttonStyle} onClick={() => void addChild(selectedNode.id)} disabled={saving}><FolderPlus size={14} /> {t('graphBuilder.addChild')}</button>
                                </div>
                                <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>{t('graphBuilder.title')}</label>
                                <input aria-label={t('graphBuilder.nodeTitle')} value={draftTitle} onChange={(event) => setDraftTitle(event.target.value)} style={inputStyle} />
                                {selectedNode.metadata?.evidence?.length ? (
                                    <section aria-label={t('graphBuilder.sourceEvidence')} style={{ marginTop: 14, padding: 12, border: '1px solid var(--border-subtle)', borderRadius: 8 }}>
                                        <h3 style={{ margin: '0 0 8px', fontSize: 13 }}>{t('graphBuilder.sourceEvidence')}</h3>
                                        {selectedNode.metadata.evidence.map((item) => {
                                            const sourceSnapshot = graph.sources?.find((source) => source.id === item.sourceId);
                                            const locator = item.locator;
                                            const evidenceText = locator.kind === 'pdf_page'
                                                ? sourceSnapshot?.pages?.find((page) => page.pageNumber === locator.pageNumber)?.text
                                                : sourceSnapshot?.extractedText;
                                            const contextStart = Math.max(0, locator.startOffset - 160);
                                            const contextEnd = Math.min(evidenceText?.length ?? 0, locator.endOffset + 160);
                                            const sourceContext = evidenceText?.slice(contextStart, contextEnd) ?? '';
                                            return (
                                                <div key={item.id} style={{ marginBottom: 10 }}>
                                                    <blockquote style={{ margin: '0 0 6px', paddingLeft: 10, borderLeft: '3px solid var(--accent)', fontSize: 12, lineHeight: 1.5 }}>{item.quote}</blockquote>
                                                    <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{item.locator.kind === 'pdf_page' ? (item.locator.kind === 'pdf_page' ? t('graphBuilder.pdfPage', { page: item.locator.pageNumber }) + ' · ' + t('graphBuilder.pageOffsets') + ': ' : t('graphBuilder.textOffsets') + ': ')}{item.locator.startOffset}–{item.locator.endOffset}</div>
                                                    {sourceContext && (
                                                        <details style={{ marginTop: 6 }}>
                                                            <summary style={{ cursor: 'pointer', fontSize: 11, color: 'var(--text-secondary)' }}>{t('graphBuilder.showSourceContext')}</summary>
                                                            <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: 220, overflow: 'auto', margin: '6px 0', padding: 8, borderRadius: 6, background: 'var(--bg-secondary)', fontSize: 11 }}>{sourceContext}</pre>
                                                        </details>
                                                    )}
                                                    <a href={item.sourceRef} target="_blank" rel="noreferrer" style={{ fontSize: 11, color: 'var(--accent)' }}>{t('graphBuilder.openSource')}</a>
                                                </div>
                                            );
                                        })}
                                    </section>
                                ) : null}
                                <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', margin: '13px 0 6px' }}>{t('graphBuilder.notes')}</label>
                                <textarea aria-label={t('graphBuilder.nodeNotes')} value={draftContent} onChange={(event) => setDraftContent(event.target.value)} rows={9} style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.5 }} />
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginTop: 12 }}>
                                    <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>ID: {selectedNode.id}</span>
                                    <button type="button" style={{ ...buttonStyle, background: 'var(--accent)', color: 'white', borderColor: 'var(--accent)' }} onClick={() => void saveSelectedNode()} disabled={saving || !draftTitle.trim()}>
                                        <Save size={14} /> {saving ? t('graphBuilder.saving') : t('graphBuilder.save')}
                                    </button>
                                </div>
                            </>
                        ) : (
                            <div style={{ minHeight: 230, display: 'grid', placeItems: 'center', textAlign: 'center', color: 'var(--text-secondary)', fontSize: 13 }}>
                                {t('graphBuilder.selectNodeHint')}
                            </div>
                        )}
                        {graph && (
                            <details aria-label={t('graphBuilder.graphHistory')} style={{ border: '1px solid var(--border-subtle)', borderRadius: 9, padding: 10 }}>
                                <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>{t('graphBuilder.versionHistory')} · {graphVersions.length} / 20</summary>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginTop: 10 }}>
                                    {graphVersions.length === 0 ? (
                                        <span style={{ color: 'var(--text-tertiary)', fontSize: 12 }}>{t('graphBuilder.noVersions')}</span>
                                    ) : graphVersions.map((item) => (
                                        <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: 12 }}>
                                            <span>v{item.version} · {item.snapshot.title} · {new Date(item.createdAt).toLocaleString()}</span>
                                            <button type="button" aria-label={t('graphBuilder.restoreVersion') + ' ' + item.version} style={buttonStyle} onClick={() => void restoreGraphVersion(item.version)} disabled={saving || item.version === graph.version}>{t('graphBuilder.restore')}</button>
                                        </div>
                                    ))}
                                </div>
                            </details>
                        )}
                        {graph && (
                            <GraphChatSidebar
                                graph={graph}
                                disabled={saving}
                                onGraphChange={(updated) => {
                                    setGraph(updated);
                                    setGraphs((current) => [updated, ...current.filter((item) => item.id !== updated.id)]);
                                    setSelectedNodeId(updated.rootId);
                                    setExpanded(new Set([updated.rootId]));
                                }}
                                onAutoExpandPreview={(preview) => {
                                    setAutoPreview(preview);
                                    setAutoUndoToken(null);
                                    setAutoProgress(t('graphBuilder.chatPreviewReady', { count: preview.nodesProposed }));
                                }}
                            />
                        )}
                    </main>
                </div>
            )}
            <div style={{ color: 'var(--text-tertiary)', fontSize: 11 }}>{saving ? t('graphBuilder.savingChanges') : graph ? t('graphBuilder.versionUpdated', { version: graph.version, date: new Date(graph.updatedAt).toLocaleString() }) : t('graphBuilder.localStorage')}</div>
        </section>
    );
};

export default AIGraphBuilderPanel;
