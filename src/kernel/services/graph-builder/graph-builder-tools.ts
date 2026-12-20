import type { GraphEdge, GraphNode, KnowledgeGraph } from '../../contracts/graph/types';
import { genId } from '../../../utils/gen-id';

export const GRAPH_BUILDER_TOOLS = [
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
        name: 'list_nodes',
        description: 'Read the active graph node outline and IDs.',
        parameters: { type: 'object', properties: {} },
    },
] as const;

type ToolName = typeof GRAPH_BUILDER_TOOLS[number]['name'];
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

export interface GraphBuilderToolResult {
    graph: KnowledgeGraph;
    message: string;
}

/** Executes bounded, graph-scoped mutations. The service remains the persistence authority. */
export async function executeGraphBuilderTool(
    graph: KnowledgeGraph,
    name: string,
    args: ToolArgs,
    persist: (changes: Partial<KnowledgeGraph>) => Promise<KnowledgeGraph | undefined>,
): Promise<GraphBuilderToolResult> {
    if (!GRAPH_BUILDER_TOOLS.some((tool) => tool.name === name)) throw new Error(`Unknown graph tool: ${name}`);
    if (name === 'list_nodes') {
        const outline = Object.values(graph.nodes).map((node) => ({ id: node.id, parentId: node.parentId, title: node.title }));
        return { graph, message: JSON.stringify(outline) };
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
            ...(typeof args.content === 'string' ? { content: args.content } : {}),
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
                ...(typeof childInput.content === 'string' ? { content: childInput.content } : {}),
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
        if (typeof args.title === 'string' && args.title.trim()) changes.title = args.title.trim();
        if (typeof args.content === 'string') changes.content = args.content;
        if (!Object.keys(changes).length) throw new Error('Provide a non-empty title or content change.');
        nodes[nodeId] = { ...node, ...changes };
        message = `Updated node "${nodes[nodeId].title}".`;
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
