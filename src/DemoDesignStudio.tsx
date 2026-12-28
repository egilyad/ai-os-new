import { useState } from 'react';

type StudioKind = 'planner' | 'scratchpad' | 'prompts' | 'roles';
type Draft = { title: string; body: string; steps: { text: string; done: boolean }[] };
type Drafts = Record<StudioKind, Draft>;

const initialDrafts = (): Drafts => ({
    planner: { title: 'Sample research plan', body: 'Explore a fictional topic.', steps: [
        { text: 'Define the question', done: false }, { text: 'Compare perspectives', done: false },
    ] },
    scratchpad: { title: 'Sample notes', body: 'A place to explore ideas in this demo session.', steps: [] },
    prompts: { title: 'Sample prompt', body: 'Compare two approaches to a fictional problem.', steps: [] },
    roles: { title: 'Sample role: Reviewer', body: 'Review assumptions and identify gaps.', steps: [] },
});

export function isStudioKind(id: string): id is StudioKind {
    return id === 'planner' || id === 'scratchpad' || id === 'prompts' || id === 'roles';
}

export function useDemoDrafts() {
    return useState<Drafts>(initialDrafts);
}

export function DemoDesignStudio({ kind, drafts, setDrafts }: {
    kind: StudioKind;
    drafts: Drafts;
    setDrafts: React.Dispatch<React.SetStateAction<Drafts>>;
}) {
    const [newStep, setNewStep] = useState('');
    const draft = drafts[kind];
    const update = (patch: Partial<Draft>) => setDrafts(prev => ({ ...prev, [kind]: { ...prev[kind], ...patch } }));
    const labels: Record<StudioKind, string> = { planner: 'Plan designer', scratchpad: 'Scratchpad', prompts: 'Prompt designer', roles: 'Role designer' };
    return <section className="demo-studio">
        <p className="demo-eyebrow">BROWSER DESIGN STUDIO · SESSION ONLY</p>
        <h1>{labels[kind]}</h1>
        <p>Edit the fictional example below. Changes stay in this open page session and reset on reload. No AI calls, keys or local files.</p>
        <label>Title<input value={draft.title} onChange={e => update({ title: e.target.value })} /></label>
        <label>{kind === 'roles' ? 'Responsibilities' : kind === 'prompts' ? 'Prompt text' : 'Notes'}<textarea rows={6} value={draft.body} onChange={e => update({ body: e.target.value })} /></label>
        {kind === 'planner' && <div>
            <h2>Steps</h2>
            {draft.steps.map((step, index) => <div className="demo-studio-step" key={index}>
                <label><input type="checkbox" checked={step.done} onChange={e => update({ steps: draft.steps.map((s, i) => i === index ? { ...s, done: e.target.checked } : s) })} /> {step.text}</label>
                <button type="button" onClick={() => update({ steps: draft.steps.filter((_, i) => i !== index) })}>Remove</button>
            </div>)}
            <form onSubmit={e => { e.preventDefault(); if (newStep.trim()) { update({ steps: [...draft.steps, { text: newStep.trim(), done: false }] }); setNewStep(''); } }}>
                <input aria-label="New step" placeholder="New step" value={newStep} onChange={e => setNewStep(e.target.value)} />
                <button type="submit">Add step</button>
            </form>
        </div>}
        <button type="button" onClick={() => setDrafts(prev => ({ ...prev, [kind]: initialDrafts()[kind] }))}>Reset example</button>
    </section>;
}
