import type { GraphEdge, GraphNode, KnowledgeGraph, KnowledgeGraphLayout, KnowledgeGraphStyle } from '../../contracts/graph/types';
import { genId } from '../../../utils/gen-id';

export const GRAPH_BUILDER_TOOLS = [
    {
        name: 'create_graph',
        description: 'Create a new empty knowledge graph with one root topic. This switches the chat to the new graph.',
        parameters: { type: 'object', properties: { title: { type: 'string' }, rootTitle: { type: 'string' }, style: { type: 'string', enum: ['classic', 'outline', 'sticky', 'editorial'] }, layout: { type: 'string', enum: ['radial', 'hierarchical', 'force', 'manual'] }, tags: { type: 'array', items: { type: 'string' } } }, required: ['title', 'rootTitle'] },
    },
    {
        name: 'add_node',
        description: 'Add one child topic under an existing node in the active knowledge graph.',
        parameters: { type: 'object', properties: { parentId: { type: 'string' }, title: { type: 'string' }, content: { type: 'string' } }, required: ['parentId', 'title'] },
    },
    {
        name: 'expand_node',
        description: 'Expand an existing node by adding several child topics.',
        parameters: { type: 'object', properties: { nodeId: { type: 'string' }, children: { type: 'array', items: { type: 'object', properties: { title: { type: 'string' }, content: { type: 'string' } }, required: ['title'] } } }, required: ['nodeId', 'children'] },
    },
    {
        name: 'update_node',
        description: 'Update the title or notes of an existing node.',
        parameters: { type: 'object', properties: { nodeId: { type: 'string' }, title: { type: 'string' }, content: { type: 'string' } }, required: ['nodeId'] },
    },
    {
        name: 'delete_node',
        description: 'Delete an existing non-root node and its descendants.',
        parameters: { type: 'object', properties: { nodeId: { type: 'string' } }, required: ['nodeId'] },
    },
    {
        name: 'reorganize',
        description: 'Move an existing non-root node under another node. Cycles are rejected.',
        parameters: { type: 'object', properties: { nodeId: { type: 'string' }, newParentId: { type: 'string' } }, required: ['nodeId', 'newParentId'] },
    },
    {
        name: 'set_style',
        description: 'Change the visual style of the active graph.',
        parameters: { type: 'object', properties: { style: { type: 'string', enum: ['classic', 'outline', 'sticky', 'editorial'] } }, required: ['style'] },
    },
    {
        name: 'set_layout',
        description: 'Change the layout of the active graph.',
        parameters: { type: 'object', properties: { layout: { type: 'string', enum: ['radial', 'hierarchical', 'force', 'manual'] } }, required: ['layout'] },
    },
    {
        name: 'get_subtree',
        description: 'Read a node and its descendants as a bounded nested outline.',
        parameters: { type: 'object', properties: { nodeId: { type: 'string' }, maxDepth: { type: 'integer', minimum: 0, maximum: 12 } }, required: ['nodeId'] },
    },
    {
        name: 'summarize_graph',
        description: 'Return a factual structural summary of the active graph, including node counts, branches and tags.',
        parameters: { type: 'object', properties: {} },
    },
    {
        name: 'auto_expand',
        description: 'Prepare an Auto-Expand preview only. It does not apply changes; the user must review and accept the preview in the panel.',
        parameters: { type: 'object', properties: { maxSteps: { type: 'integer', minimum: 1, maximum: 5 }, maxDepth: { type: 'integer', minimum: 1, maximum: 3 }, maxChildrenPerStep: { type: 'integer', minimum: 1, maximum: 3 } } },
    },
    {
        name: 'list_nodes',
        description: 'Read the active graph node outline and IDs.',
        parameters: { type: 'object', properties: {} },
    },
] as const;

type ToolArgs = Record<string, unknown>;

function requiredString(args: ToolArgs, key: string): string {
    const value = args[key];
    if (typeof value !== 'string' || !value.trim()) throw new Error(`'${key}' must be a non-empty string.`);
    return value.trim();
}

function descendantsOf(graph: KnowledgeGraph, startId: string): Set<string> {
    const found = new Set<string>();
    const stack = [startId];
    while (stack.length) {
        const id = stack.pop()!;
        if (found.has(id)) continue;
        found.add(id);
        stack.push(...(graph.nodes[id]?.children ?? []));
    }
    return found;
}

function boundedInteger(value: unknown, fallback: number, min: number, max: number): number {
    if (value === undefined) return fallback;
    if (typeof value !== 'number' || !Number.isInteger(value)) throw new Error('Auto-Expand limits must be integers.');
    return Math.max(min, Math.min(max, value));
}

export interface GraphBuilderToolResult {
    graph: KnowledgeGraph;
    message: string;
}

export interface GraphBuilderToolContext {
    createGraph?: (input: {
        title: string;
        rootId: string;
        nodes: Record<string, GraphNode>;
        edges: GraphEdge[];
        style: KnowledgeGraphStyle;
        layout: KnowledgeGraphLayout;
        sourceType: 'chat';
        tags: string[];
    }) => Promise<KnowledgeGraph>;
    previewAutoExpand?: (options: { maxSteps: number; maxDepth: number; maxChildrenPerStep: number }) => Promise<unknown>;
}

/** Executes bounded, graph-scoped mutations. The service remains the persistence authority. */
export async function executeGraphBuilderTool(
    graph: KnowledgeGraph,
    name: string,
    args: ToolArgs,
    persist: (changes: Partial<KnowledgeGraph>) => Promise<KnowledgeGraph | undefined>,
    context: GraphBuilderToolContext = {},
): Promise<GraphBuilderToolResult> {
    if (!GRAPH_BUILDER_TOOLS.some((tool) => tool.name === name)) throw new Error(`Unknown graph tool: ${name}`);

    if (name === 'create_graph') {
        if (!context.createGraph) throw new Error('Creating a graph is unavailable in this chat context.');
        const title = requiredString(args, 'title').slice(0, 200);
        const rootTitle = requiredString(args, 'rootTitle').slice(0, 200);
        const rootId = genId('node');
        const style = ['classic', 'outline', 'sticky', 'editorial'].includes(String(args.style)) ? args.style as KnowledgeGraphStyle : 'classic';
        const layout = ['radial', 'hierarchical', 'force', 'manual'].includes(String(args.layout)) ? args.layout as KnowledgeGraphLayout : 'hierarchical';
        const tags = Array.isArray(args.tags) ? args.tags.filter((tag): tag is string => typeof tag === 'string').map(tag => tag.trim()).filter(Boolean).slice(0, 30) : [];
        const created = await context.createGraph({
            title, rootId,
            nodes: { [rootId]: { id: rootId, parentId: null, title: rootTitle, children: [], metadata: { source: 'chat', createdBy: 'ai' } } },
            edges: [], style, layout, sourceType: 'chat', tags,
        });
        return { graph: created, message: 'Created and switched to graph "' + created.title + '" (' + created.id + ').' };
    }

    if (name === 'auto_expand') {
        if (!context.previewAutoExpand) throw new Error('Auto-Expand preview is unavailable in this chat context.');
        const preview = await context.previewAutoExpand({
            maxSteps: boundedInteger(args.maxSteps, 5, 1, 5),
            maxDepth: boundedInteger(args.maxDepth, 3, 1, 3),
            maxChildrenPerStep: boundedInteger(args.maxChildrenPerStep, 3, 1, 3),
        });
        return { graph, message: 'AUTO_EXPAND_PREVIEW_ONLY — no changes were saved. Review this proposal in the AI Graph Builder panel before accepting:\n' + JSON.stringify(preview) };
    }

    if (name === 'list_nodes') {
        const outline = Object.values(graph.nodes).map((node) => ({ id: node.id, parentId: node.parentId, title: node.title }));
        return { graph, message: JSON.stringify(outline) };
    }
    if (name === 'get_subtree') {
        const nodeId = requiredString(args, 'nodeId');
        if (!graph.nodes[nodeId]) throw new Error('Node was not found in the active graph.');
        const maxDepth = boundedInteger(args.maxDepth, 8, 0, 12);
        const build = (id: string, depth: number, seen: Set<string>): unknown => {
            const node = graph.nodes[id];
            if (!node || seen.has(id)) return null;
            const nextSeen = new Set(seen).add(id);
            return {
                id: node.id, title: node.title, content: node.content ?? '',
                children: depth < maxDepth ? node.children.map(childId => build(childId, depth + 1, nextSeen)).filter(Boolean) : [],
                ...(depth < maxDepth && node.children.length ? {} : node.children.length ? { truncated: true } : {}),
            };
        };
        return { graph, message: JSON.stringify(build(nodeId, 0, new Set())) };
    }
    if (name === 'summarize_graph') {
        const roots = graph.nodes[graph.rootId]?.children ?? [];
        const byDepth = new Map<number, number>();
        const visited = new Set<string>();
        const walk = (id: string, depth: number) => {
            if (visited.has(id) || !graph.nodes[id]) return;
            visited.add(id);
            byDepth.set(depth, (byDepth.get(depth) ?? 0) + 1);
            for (const child of graph.nodes[id]!.children) walk(child, depth + 1);
        };
        walk(graph.rootId, 0);
        const summary = {
            title: graph.title, graphId: graph.id, version: graph.version,
            nodeCount: Object.keys(graph.nodes).length, edgeCount: graph.edges.length,
            reachableNodeCount: visited.size, maxDepth: Math.max(0, ...byDepth.keys()),
            branches: roots.map(id => ({ id, title: graph.nodes[id]?.title, childCount: graph.nodes[id]?.children.length ?? 0 })),
            tags: graph.tags ?? [], style: graph.style, layout: graph.layout,
        };
        return { graph, message: JSON.stringify(summary) };
    }

    if (name === 'set_style' || name === 'set_layout') {
        const field = name === 'set_style' ? 'style' : 'layout';
        const allowed = name === 'set_style'
            ? ['classic', 'outline', 'sticky', 'editorial']
            : ['radial', 'hierarchical', 'force', 'manual'];
        const value = requiredString(args, field);
        if (!allowed.includes(value)) throw new Error(`'${field}' must be one of: ${allowed.join(', ')}.`);
        const updated = await persist({ [field]: value } as Partial<KnowledgeGraph>);
        if (!updated) throw new Error('The active graph no longer exists.');
        return { graph: updated, message: `Updated graph ${field} to "${value}".` };
    }

    const nodes: Record<string, GraphNode> = { ...graph.nodes };
    let edges: GraphEdge[] = [...graph.edges];
    let message = '';

    if (name === 'add_node') {
        const parentId = requiredString(args, 'parentId');
        const title = requiredString(args, 'title');
        const parent = nodes[parentId];
        if (!parent) throw new Error('Parent node was not found in the active graph.');
        const id = genId('node');
        nodes[parentId] = { ...parent, children: [...parent.children, id] };
        nodes[id] = {
            id, parentId, title, children: [],
            ...(typeof args.content === 'string' ? { content: args.content.slice(0, 5000) } : {}),
            metadata: { source: 'chat', createdBy: 'ai' },
        };
        edges.push({ id: genId('edge'), source: parentId, target: id, type: 'hierarchy' });
        message = `Added "${title}" (${id}) under "${parent.title}".`;
    } else if (name === 'expand_node') {
        const nodeId = requiredString(args, 'nodeId');
        const parent = nodes[nodeId];
        if (!parent) throw new Error('Node was not found in the active graph.');
        if (!Array.isArray(args.children) || args.children.length < 1 || args.children.length > 12) {
            throw new Error('children must contain between 1 and 12 items.');
        }
        const ids: string[] = [];
        for (const raw of args.children) {
            if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Each child must be an object.');
            const childInput = raw as Record<string, unknown>;
            const title = requiredString(childInput, 'title');
            const id = genId('node');
            ids.push(id);
            nodes[id] = {
                id, parentId: nodeId, title, children: [],
                ...(typeof childInput.content === 'string' ? { content: childInput.content.slice(0, 5000) } : {}),
                metadata: { source: 'chat', createdBy: 'ai' },
            };
            edges.push({ id: genId('edge'), source: nodeId, target: id, type: 'hierarchy' });
        }
        nodes[nodeId] = { ...parent, children: [...parent.children, ...ids] };
        message = `Expanded "${parent.title}" with ${ids.length} child topics.`;
    } else if (name === 'update_node') {
        const nodeId = requiredString(args, 'nodeId');
        const node = nodes[nodeId];
        if (!node) throw new Error('Node was not found in the active graph.');
        const changes: Partial<GraphNode> = {};
        if (typeof args.title === 'string' && args.title.trim()) changes.title = args.title.trim().slice(0, 500);
        if (typeof args.content === 'string') changes.content = args.content.slice(0, 20_000);
        if (!Object.keys(changes).length) throw new Error('Provide a non-empty title or content change.');
        nodes[nodeId] = { ...node, ...changes };
        message = `Updated node "${nodes[nodeId]!.title}".`;
    } else if (name === 'delete_node') {
        const nodeId = requiredString(args, 'nodeId');
        if (nodeId === graph.rootId) throw new Error('The root node cannot be deleted.');
        const node = nodes[nodeId];
        if (!node) throw new Error('Node was not found in the active graph.');
        const remove = descendantsOf(graph, nodeId);
        const parent = node.parentId ? nodes[node.parentId] : undefined;
        if (parent) nodes[parent.id] = { ...parent, children: parent.children.filter((id) => !remove.has(id)) };
        for (const id of remove) delete nodes[id];
        edges = edges.filter((edge) => !remove.has(edge.source) && !remove.has(edge.target));
        message = `Deleted "${node.title}" and ${remove.size - 1} descendant(s).`;
    } else if (name === 'reorganize') {
        const nodeId = requiredString(args, 'nodeId');
        const newParentId = requiredString(args, 'newParentId');
        const node = nodes[nodeId];
        const nextParent = nodes[newParentId];
        if (!node || !nextParent) throw new Error('Both nodes must exist in the active graph.');
        if (nodeId === graph.rootId) throw new Error('The root node cannot be moved.');
        if (descendantsOf(graph, nodeId).has(newParentId)) throw new Error('Move rejected: it would create a cycle.');
        if (node.parentId && nodes[node.parentId]) {
            const oldParent = nodes[node.parentId]!;
            nodes[oldParent.id] = { ...oldParent, children: oldParent.children.filter((id) => id !== nodeId) };
        }
        nodes[newParentId] = { ...nodes[newParentId]!, children: [...nodes[newParentId]!.children.filter((id) => id !== nodeId), nodeId] };
        nodes[nodeId] = { ...node, parentId: newParentId };
        edges = edges.filter((edge) => !(edge.type === 'hierarchy' && edge.target === nodeId));
        edges.push({ id: genId('edge'), source: newParentId, target: nodeId, type: 'hierarchy' });
        message = `Moved "${node.title}" under "${nextParent.title}".`;
    }

    const updated = await persist({ nodes, edges });
    if (!updated) throw new Error('The active graph no longer exists.');
    return { graph: updated, message };
}
