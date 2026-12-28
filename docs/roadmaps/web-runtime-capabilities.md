# Web / Mobile capability map

## Boundary
Public Web/Mobile is an explorer and design environment, not the operational PC runtime. Use fictional examples only; no real user records, credentials, provider calls or local process connections. Keep existing desktop navigation intact.

## Browser capabilities
- Navigation, curated Wiki and search, public component passports: implemented in demo.
- Planner, scratchpad, prompt and role designers: initial session-only editable examples in DemoDesignStudio. State survives navigation within the page, resets on reload. These are not the full desktop panels.
- Graph Studio: session-only node and directed relationship editing, with removal and reset. No source ingestion.
- Projects, Debate Templates and Research Cockpit: initial session-only brief and stage editors using the shared design studio. These are synthetic examples, not operational project, debate or research engines.
- Concept Blender, Agent Comparison and Agent Protocol: session-only editable design outlines in DemoDesignStudio. No blending engine, agent execution or protocol transport. Stage labels can now be edited in all design studios.
- Workflows, Tasks and Hypothesis Generator: session-only editable outlines for workflow stages, task lists and hypothesis validation. No execution, scheduling or research calls.
- Cognitive Builder, Agents, Mission and Skills: fictional session-only design outlines. Process stages, agent profiles, mission criteria and skill structures can be edited; no agent runtime or execution. All studio stages can be reordered.
- Procedures (SOP), debate topics and argument strategies: editable fictional session-only outlines in DemoDesignStudio; no execution or debate engine.
- Persona Picker, Fleet Crews and Fleet Councils: fictional session-only design outlines; no agent activation or coordination.
- What-if, Counterfactual and Logical Form: fictional session-only scenario and argument outlines; no simulation or reasoning engine.
- Role Consortia, Fleet and Fleet Persona: session-only fictional design outlines; no coordination or agent execution.
- Further browser-compatible panels: candidates for dependency and side-effect review before extraction.
- React/TypeScript compile to browser JavaScript; Node is needed for the build, not for serving static output.

- Stakeholder, Persona Mixer and Simulation: session-only fictional design outlines; no live simulation or agent execution.

- Cognitive Lenses, Exceptions and Vetoes, Defect Map: session-only fictional design outlines. No policy changes or live issue tracking.

- Steelman, Calibration and Consistency: fictional session-only review outlines; no automated scoring or reasoning engine.

- Frame Tracker, Stance Drift, Anchoring, Belief Mining, Expert Witness and Justification: fictional session-only cognitive review outlines. They organize editable prompts and stages only; no inference, evidence retrieval, expert validation or automated scoring is performed.

## Local runtime
- CLI, process execution, browser automation, unrestricted filesystem and local model hosting require a local runtime or host bridge (Node, Python or equivalent).
- Provider execution and credentials remain outside public demo. Browser APIs have permission and platform limits.
- Operational agents and research workflows may combine browser-side orchestration with external execution; review each dependency individually.

## Verification
These extractions have not yet been verified in deployed mobile browsers. Check navigation, editing, reset and no network calls from the studio; check production build and Pages deployment. Do not infer operational readiness from a visible menu entry.
