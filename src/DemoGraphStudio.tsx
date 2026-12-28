import { useState } from 'react';

type Node = { id: number; label: string };
type Edge = { from: number; to: number };
type Graph = { nodes: Node[]; edges: Edge[] };
const initial = (): Graph => ({
    nodes: [{ id: 1, label: 'Question' }, { id: 2, label: 'Evidence' }, { id: 3, label: 'Conclusion' }],
    edges: [{ from: 1, to: 2 }, { from: 2, to: 3 }],
});

export function useDemoGraph() { return useState<Graph>(initial); }

export function DemoGraphStudio({ graph, setGraph }: {
    graph: Graph;
    setGraph: React.Dispatch<React.SetStateAction<Graph>>;
}) {
    const [label, setLabel] = useState('');
    const [from, setFrom] = useState('');
    const [to, setTo] = useState('');
    const valid = from !== '' && to !== '' && from !== to &&
        graph.nodes.some(n => n.id === Number(from)) && graph.nodes.some(n => n.id === Number(to)) &&
        !graph.edges.some(e => e.from === Number(from) && e.to === Number(to));
    const name = (id: number) => graph.nodes.find(n => n.id === id)?.label ?? 'Unknown';
    return <section className="demo-studio">
        <p className="demo-eyebrow">BROWSER DESIGN STUDIO · SESSION ONLY</p>
        <h1>Graph Studio</h1>
        <p>Build a small fictional graph. Changes last until the page reloads. No source ingestion, AI calls or local files.</p>
        <h2>Nodes</h2>
        {graph.nodes.map(node => <div className="demo-studio-step" key={node.id}>
            <input aria-label={'Node ' + node.id} value={node.label} onChange={e => {
                const value = e.target.value;
                setGraph(g => ({ ...g, nodes: g.nodes.map(n => n.id === node.id ? { ...n, label: value } : n) }));
            }} />
            <button type="button" onClick={() => setGraph(g => ({
                nodes: g.nodes.filter(n => n.id !== node.id),
                edges: g.edges.filter(e => e.from !== node.id && e.to !== node.id),
            }))}>Remove</button>
        </div>)}
        <form onSubmit={e => {
            e.preventDefault();
            if (!label.trim()) return;
            setGraph(g => ({ ...g, nodes: [...g.nodes, { id: Math.max(0, ...g.nodes.map(n => n.id)) + 1, label: label.trim() }] }));
            setLabel('');
        }}>
            <input aria-label="New node" placeholder="New node" value={label} onChange={e => setLabel(e.target.value)} />
            <button type="submit">Add node</button>
        </form>
        <h2>Relationships</h2>
        {graph.edges.map((edge, i) => <div className="demo-studio-step" key={edge.from + ':' + edge.to}>
            <span>{name(edge.from)} → {name(edge.to)}</span>
            <button type="button" onClick={() => setGraph(g => ({ ...g, edges: g.edges.filter((_, j) => j !== i) }))}>Remove</button>
        </div>)}
        <form onSubmit={e => {
            e.preventDefault();
            if (valid) { setGraph(g => ({ ...g, edges: [...g.edges, { from: Number(from), to: Number(to) }] })); setFrom(''); setTo(''); }
        }}>
            <select aria-label="From node" value={from} onChange={e => setFrom(e.target.value)}>
                <option value="">From</option>{graph.nodes.map(n => <option key={n.id} value={n.id}>{n.label || 'Untitled'}</option>)}
            </select>
            <select aria-label="To node" value={to} onChange={e => setTo(e.target.value)}>
                <option value="">To</option>{graph.nodes.map(n => <option key={n.id} value={n.id}>{n.label || 'Untitled'}</option>)}
            </select>
            <button type="submit" disabled={!valid}>Connect</button>
        </form>
        <button type="button" onClick={() => { setGraph(initial()); setLabel(''); setFrom(''); setTo(''); }}>Reset example</button>
    </section>;
}
