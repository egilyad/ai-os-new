import { useState } from 'react';

type StudioKind = 'frame-tracker' | 'stance-drift' | 'anchoring' | 'belief-mining' | 'expert-witness' | 'justification' | 'steelman' | 'calibration' | 'consistency' | 'lenses' | 'exceptions' | 'defect-map' | 'stakeholder' | 'persona-mixer' | 'simulation' | 'roles-consortia' | 'fleet' | 'fleet-persona' | 'what-if' | 'counterfactual' | 'logical-form' | 'persona-picker' | 'fleet-crews' | 'fleet-councils' | 'sop' | 'topics' | 'strategy-builder' | 'builder' | 'agents' | 'mission' | 'skills' | 'workflows' | 'tasks' | 'hypothesis-gen' | 'concept-blender' | 'agent-comparison' | 'agent-protocol' | 'planner' | 'scratchpad' | 'prompts' | 'roles' | 'debate-templates' | 'projects' | 'research-cockpit';
type Draft = { title: string; body: string; steps: { text: string; done: boolean }[] };
type Drafts = Record<StudioKind, Draft>;

const initialDrafts = (): Drafts => ({
    'frame-tracker': { title: 'Sample frame tracker', body: 'Track how a fictional question is framed across revisions.', steps: [{"text":"Initial frame","done":false},{"text":"Changed assumptions","done":false},{"text":"Frame shift","done":false}] },
    'stance-drift': { title: 'Sample stance drift', body: 'Compare fictional positions across a sequence of review points.', steps: [{"text":"Starting position","done":false},{"text":"Review point","done":false},{"text":"Observed change","done":false}] },
    'anchoring': { title: 'Sample anchoring review', body: 'Inspect a fictional decision for an initial-anchor effect.', steps: [{"text":"Initial reference","done":false},{"text":"Independent estimate","done":false},{"text":"Adjustment rationale","done":false}] },
    'belief-mining': { title: 'Sample belief map', body: 'Map fictional beliefs, supporting reasons and uncertainty.', steps: [{"text":"Belief statement","done":false},{"text":"Supporting reasons","done":false},{"text":"Uncertainty and alternatives","done":false}] },
    'expert-witness': { title: 'Sample expert review', body: 'Structure a fictional expert assessment without asserting real expertise.', steps: [{"text":"Question under review","done":false},{"text":"Relevant knowledge","done":false},{"text":"Limits and uncertainty","done":false}] },
    'justification': { title: 'Sample justification', body: 'Organize a fictional claim, reasons and supporting evidence.', steps: [{"text":"Claim","done":false},{"text":"Reasons","done":false},{"text":"Evidence and caveats","done":false}] },
    steelman: { title: 'Sample steelman', body: 'Reconstruct a fictional opposing position fairly.', steps: [{ text: 'Original position', done: false }, { text: 'Strongest interpretation', done: false }, { text: 'Fairness review', done: false }] },
    calibration: { title: 'Sample calibration', body: 'Plan a fictional confidence assessment; no scoring engine runs.', steps: [{ text: 'Claim and confidence', done: false }, { text: 'Evidence', done: false }, { text: 'Revision criteria', done: false }] },
    consistency: { title: 'Sample consistency review', body: 'Compare fictional claims for possible contradictions.', steps: [{ text: 'Claims', done: false }, { text: 'Shared assumptions', done: false }, { text: 'Potential conflicts', done: false }] },
    lenses: { title: 'Sample cognitive lens', body: 'Design a fictional perspective for examining a question.', steps: [{ text: 'Perspective', done: false }, { text: 'Questions', done: false }, { text: 'Limitations', done: false }] },
    exceptions: { title: 'Sample exception rule', body: 'Outline a fictional exception; no runtime policy is changed.', steps: [{ text: 'Condition', done: false }, { text: 'Veto rationale', done: false }, { text: 'Review criteria', done: false }] },
    'defect-map': { title: 'Sample defect map', body: 'Plan a fictional issue review.', steps: [{ text: 'Affected module', done: false }, { text: 'Severity', done: false }, { text: 'Resolution criteria', done: false }] },
    stakeholder: { title: 'Sample stakeholder map', body: 'Map fictional interests around a shared decision.', steps: [{ text: 'Stakeholder interests', done: false }, { text: 'Influence', done: false }, { text: 'Concerns', done: false }] },
    'persona-mixer': { title: 'Sample persona mix', body: 'Design a fictional combination of perspectives.', steps: [{ text: 'Perspective A', done: false }, { text: 'Perspective B', done: false }, { text: 'Combined traits', done: false }] },
    simulation: { title: 'Sample simulation plan', body: 'Outline a fictional scenario; no simulation is executed.', steps: [{ text: 'Initial conditions', done: false }, { text: 'Assumptions', done: false }, { text: 'Expected outcomes', done: false }] },
    'roles-consortia': { title: 'Sample consortium', body: 'Design a fictional collaboration between roles.', steps: [{ text: 'Participating roles', done: false }, { text: 'Shared objective', done: false }, { text: 'Decision rules', done: false }] },
    fleet: { title: 'Sample fleet', body: 'Outline a fictional collection of agents and teams.', steps: [{ text: 'Teams', done: false }, { text: 'Responsibilities', done: false }, { text: 'Coordination', done: false }] },
    'fleet-persona': { title: 'Sample fleet persona', body: 'Describe a fictional persona for a fleet member.', steps: [{ text: 'Identity', done: false }, { text: 'Role', done: false }, { text: 'Boundaries', done: false }] },
    'what-if': { title: 'Sample scenario', body: 'Explore a fictional change without running a simulation.', steps: [{ text: 'Baseline', done: false }, { text: 'Changed assumption', done: false }, { text: 'Possible outcome', done: false }] },
    counterfactual: { title: 'Sample counterfactual', body: 'Describe an alternative to a fictional event.', steps: [{ text: 'Observed event', done: false }, { text: 'Alternative condition', done: false }, { text: 'Expected consequence', done: false }] },
    'logical-form': { title: 'Sample argument', body: 'Outline a fictional argument and its logical structure.', steps: [{ text: 'Premise', done: false }, { text: 'Inference', done: false }, { text: 'Conclusion', done: false }] },
    'persona-picker': { title: 'Sample persona', body: 'Describe a fictional agent persona.', steps: [{ text: 'Identity', done: false }, { text: 'Communication style', done: false }, { text: 'Boundaries', done: false }] },
    'fleet-crews': { title: 'Sample crew', body: 'Design a fictional team of agents.', steps: [{ text: 'Coordinator', done: false }, { text: 'Specialist', done: false }, { text: 'Reviewer', done: false }] },
    'fleet-councils': { title: 'Sample council', body: 'Outline a fictional council and its decision process.', steps: [{ text: 'Participants', done: false }, { text: 'Decision rules', done: false }, { text: 'Review', done: false }] },
    sop: { title: 'Sample procedure', body: 'Design a fictional repeatable procedure.', steps: [{ text: 'Prerequisites', done: false }, { text: 'Procedure', done: false }, { text: 'Verification', done: false }] },
    topics: { title: 'Sample debate topic', body: 'Explore a fictional debate question.', steps: [{ text: 'Position A', done: false }, { text: 'Position B', done: false }, { text: 'Open questions', done: false }] },
    'strategy-builder': { title: 'Sample debate strategy', body: 'Outline a fictional argument strategy.', steps: [{ text: 'Claim', done: false }, { text: 'Evidence', done: false }, { text: 'Counterargument', done: false }] },
    builder: { title: 'Sample cognitive process', body: 'Design a fictional cognitive process without executing it.', steps: [{ text: 'Input', done: false }, { text: 'Reasoning stage', done: false }, { text: 'Output', done: false }] },
    agents: { title: 'Sample agent', body: 'Describe a fictional agent and its responsibilities.', steps: [{ text: 'Role', done: false }, { text: 'Capabilities', done: false }, { text: 'Boundaries', done: false }] },
    mission: { title: 'Sample mission', body: 'Describe a fictional mission and its success criteria.', steps: [{ text: 'Objective', done: false }, { text: 'Constraints', done: false }, { text: 'Success criteria', done: false }] },
    skills: { title: 'Sample skill', body: 'Describe a fictional reusable skill.', steps: [{ text: 'Inputs', done: false }, { text: 'Procedure', done: false }, { text: 'Expected output', done: false }] },
    workflows: { title: 'Sample workflow', body: 'Design a fictional sequence. No tasks are executed.', steps: [{ text: 'Collect inputs', done: false }, { text: 'Review draft', done: false }, { text: 'Finish', done: false }] },
    tasks: { title: 'Sample task list', body: 'Plan fictional tasks for this session.', steps: [{ text: 'Define scope', done: false }, { text: 'Review result', done: false }] },
    'hypothesis-gen': { title: 'Sample hypothesis', body: 'State a fictional hypothesis and plan how to evaluate it.', steps: [{ text: 'Assumptions', done: false }, { text: 'Evidence needed', done: false }, { text: 'Falsification criteria', done: false }] },
    'concept-blender': { title: 'Sample concept blend', body: 'Combine two fictional ideas into a new hypothesis.', steps: [{ text: 'Concept A', done: false }, { text: 'Concept B', done: false }, { text: 'Emergent idea', done: false }] },
    'agent-comparison': { title: 'Sample agent comparison', body: 'Compare fictional agents using the same criteria.', steps: [{ text: 'Agent A', done: false }, { text: 'Agent B', done: false }, { text: 'Comparison criteria', done: false }] },
    'agent-protocol': { title: 'Sample agent protocol', body: 'Define a fictional handoff between agents.', steps: [{ text: 'Input contract', done: false }, { text: 'Handoff', done: false }, { text: 'Output contract', done: false }] },
    'debate-templates': { title: 'Sample debate', body: 'Compare two perspectives on a fictional question.', steps: [{ text: 'Opening positions', done: false }, { text: 'Rebuttals', done: false }, { text: 'Synthesis', done: false }] },
    projects: { title: 'Sample project', body: 'A fictional project brief.', steps: [{ text: 'Define scope', done: false }, { text: 'Review outcome', done: false }] },
    'research-cockpit': { title: 'Sample research brief', body: 'Investigate a fictional question.', steps: [{ text: 'Define question', done: false }, { text: 'Review evidence', done: false }] },
    planner: { title: 'Sample research plan', body: 'Explore a fictional topic.', steps: [
        { text: 'Define the question', done: false }, { text: 'Compare perspectives', done: false },
    ] },
    scratchpad: { title: 'Sample notes', body: 'A place to explore ideas in this demo session.', steps: [] },
    prompts: { title: 'Sample prompt', body: 'Compare two approaches to a fictional problem.', steps: [] },
    roles: { title: 'Sample role: Reviewer', body: 'Review assumptions and identify gaps.', steps: [] },
});

export function isStudioKind(id: string): id is StudioKind {
    return id === 'frame-tracker' || id === 'stance-drift' || id === 'anchoring' || id === 'belief-mining' || id === 'expert-witness' || id === 'justification' || id === 'steelman' || id === 'calibration' || id === 'consistency' || id === 'lenses' || id === 'exceptions' || id === 'defect-map' || id === 'stakeholder' || id === 'persona-mixer' || id === 'simulation' || id === 'roles-consortia' || id === 'fleet' || id === 'fleet-persona' || id === 'what-if' || id === 'counterfactual' || id === 'logical-form' || id === 'persona-picker' || id === 'fleet-crews' || id === 'fleet-councils' || id === 'sop' || id === 'topics' || id === 'strategy-builder' || id === 'builder' || id === 'agents' || id === 'mission' || id === 'skills' || id === 'workflows' || id === 'tasks' || id === 'hypothesis-gen' || id === 'concept-blender' || id === 'agent-comparison' || id === 'agent-protocol' || id === 'debate-templates' || id === 'projects' || id === 'research-cockpit' || id === 'planner' || id === 'scratchpad' || id === 'prompts' || id === 'roles';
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
    const labels: Record<StudioKind, string> = { 'frame-tracker': 'frame designer', 'stance-drift': 'stance designer', 'anchoring': 'anchoring designer', 'belief-mining': 'belief designer', 'expert-witness': 'expert designer', 'justification': 'justification designer', steelman: 'Steelman designer', calibration: 'Calibration designer', consistency: 'Consistency review designer', lenses: 'Cognitive lens designer', exceptions: 'Exception rule designer', 'defect-map': 'Defect map designer', stakeholder: 'Stakeholder map designer', 'persona-mixer': 'Persona mix designer', simulation: 'Simulation plan designer', 'roles-consortia': 'Consortium designer', fleet: 'Fleet designer', 'fleet-persona': 'Fleet persona designer', 'what-if': 'What-if scenario designer', counterfactual: 'Counterfactual designer', 'logical-form': 'Logical argument designer', 'persona-picker': 'Persona designer', 'fleet-crews': 'Crew designer', 'fleet-councils': 'Council designer', sop: 'Procedure designer', topics: 'Debate topic designer', 'strategy-builder': 'Argument strategy designer', builder: 'Cognitive process designer', agents: 'Agent designer', mission: 'Mission designer', skills: 'Skill designer', workflows: 'Workflow designer', tasks: 'Task planner', 'hypothesis-gen': 'Hypothesis designer', 'concept-blender': 'Concept blend designer', 'agent-comparison': 'Agent comparison designer', 'agent-protocol': 'Agent protocol designer', planner: 'Plan designer', scratchpad: 'Scratchpad', prompts: 'Prompt designer', roles: 'Role designer', 'debate-templates': 'Debate template designer', projects: 'Project designer', 'research-cockpit': 'Research brief designer' };
    return <section className="demo-studio">
        <p className="demo-eyebrow">BROWSER DESIGN STUDIO · SESSION ONLY</p>
        <h1>{labels[kind]}</h1>
        <p>Edit the fictional example below. Changes stay in this open page session and reset on reload. No AI calls, keys or local files.</p>
        <label>Title<input value={draft.title} onChange={e => update({ title: e.target.value })} /></label>
        <label>{kind === 'roles' ? 'Responsibilities' : kind === 'prompts' ? 'Prompt text' : 'Notes'}<textarea rows={6} value={draft.body} onChange={e => update({ body: e.target.value })} /></label>
        {(kind === 'frame-tracker' || kind === 'stance-drift' || kind === 'anchoring' || kind === 'belief-mining' || kind === 'expert-witness' || kind === 'justification' || kind === 'steelman' || kind === 'calibration' || kind === 'consistency' || kind === 'lenses' || kind === 'exceptions' || kind === 'defect-map' || kind === 'stakeholder' || kind === 'persona-mixer' || kind === 'simulation' || kind === 'roles-consortia' || kind === 'fleet' || kind === 'fleet-persona' || kind === 'what-if' || kind === 'counterfactual' || kind === 'logical-form' || kind === 'persona-picker' || kind === 'fleet-crews' || kind === 'fleet-councils' || kind === 'sop' || kind === 'topics' || kind === 'strategy-builder' || kind === 'builder' || kind === 'agents' || kind === 'mission' || kind === 'skills' || kind === 'workflows' || kind === 'tasks' || kind === 'hypothesis-gen' || kind === 'concept-blender' || kind === 'agent-comparison' || kind === 'agent-protocol' || kind === 'planner' || kind === 'debate-templates' || kind === 'projects' || kind === 'research-cockpit') && <div>
            <h2>{kind === 'builder' ? 'Process stages' : kind === 'agents' ? 'Agent profile' : kind === 'mission' ? 'Mission criteria' : kind === 'skills' ? 'Skill structure' : kind === 'debate-templates' ? 'Debate stages' : kind === 'hypothesis-gen' ? 'Validation plan' : kind === 'workflows' ? 'Workflow stages' : kind === 'concept-blender' ? 'Concepts and hypothesis' : kind === 'agent-comparison' ? 'Comparison items' : kind === 'agent-protocol' ? 'Protocol stages' : 'Steps'}</h2>
            {draft.steps.map((step, index) => <div className="demo-studio-step" key={index}>
                <label><input type="checkbox" aria-label={'Mark step ' + (index + 1) + ' complete'} checked={step.done} onChange={e => update({ steps: draft.steps.map((s, i) => i === index ? { ...s, done: e.target.checked } : s) })} /> </label>
                <input aria-label={'Step ' + (index + 1)} value={step.text} onChange={e => update({ steps: draft.steps.map((s, i) => i === index ? { ...s, text: e.target.value } : s) })} />
                <button type="button" aria-label={'Move step ' + (index + 1) + ' up'} disabled={index === 0} onClick={() => {
                    const steps = [...draft.steps];
                    const previous = steps[index - 1];
                    const current = steps[index];
                    if (previous && current) {
                        steps[index - 1] = current;
                        steps[index] = previous;
                        update({ steps });
                    }
                }}>↑</button>
                <button type="button" aria-label={'Move step ' + (index + 1) + ' down'} disabled={index === draft.steps.length - 1} onClick={() => {
                    const steps = [...draft.steps];
                    const current = steps[index];
                    const next = steps[index + 1];
                    if (current && next) {
                        steps[index] = next;
                        steps[index + 1] = current;
                        update({ steps });
                    }
                }}>↓</button>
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
