import type { DemoNavigationItem } from './demo-navigation';

export type DemoItemPresentation = 'curated-read-only' | 'disabled-placeholder' | 'local-only-info';
export interface DemoItemPresentationInfo { status: DemoItemPresentation; label: string; description: string; }

const CURATED_ITEM_DETAILS: Record<string, { label: string; description: string }> = {
 dashboard:{label:'Dashboard',description:'A high-level overview of the workspace and entry points into the product.'},
 assistant:{label:'Assistant',description:'The primary conversational workspace for interacting with the SuperAgents OS environment.'},
 director:{label:'Director',description:'A coordination surface for organizing work across projects and agent-driven activities.'},
 projects:{label:'Projects',description:'A project-oriented area for grouping work, context and related resources.'},
 scheduler:{label:'Scheduler',description:'A scheduling area for time-based tasks and planned activities.'},
 planner:{label:'Planner',description:'A planning surface for structuring work into steps and trackable plans.'},
 debate:{label:'Debate Arena',description:'A workspace for structured multi-perspective debate and the examination of competing arguments.'},
 'debate-live':{label:'Live Debate',description:'A live-oriented debate surface for following an active structured discussion.'},
 'debate-replay':{label:'Debate Replay',description:'A review surface for revisiting the stages and outcomes of a recorded debate.'},
 agents:{label:'Agents',description:'The directory of agent entities represented in the local application.'},
 roles:{label:'Roles',description:'Role definitions that describe the responsibilities and operating perspectives available to agents.'},
 'agent-journal':{label:'Agent Journal',description:'A journal-oriented view of agent activity and recorded events.'},
 wiki:{label:'Public Wiki',description:'A curated, read-only guide to the product. It is separate from the editable local Wiki.'},
 'memory-center':{label:'Memory Center',description:'A central area for exploring memory-related collections and knowledge context.'},
 'graph-studio':{label:'Graph Studio',description:'A visual workspace for exploring and working with knowledge-graph structures.'},
 'research-cockpit':{label:'Research Cockpit',description:'A research workspace that brings together discovery, investigation and research outputs.'},
 mcp:{label:'MCP Servers',description:'An integration area for Model Context Protocol server connections and exposed capabilities.'},
 plugins:{label:'Plugin SDK',description:'An extension-development area for plugin-related capabilities; live plugin operations are unavailable in this demo.'},
 settings:{label:'Settings',description:'Application configuration and preference areas; this public demo does not apply changes.'},
 approvals:{label:'Approvals',description:'A review area for actions that require explicit authorization in the local application.'},
 logs:{label:'Logs',description:'A diagnostics view for inspecting application log activity in the local runtime.'},
 health:{label:'Health',description:'A system-health area for viewing operational status in the local application.'},
 bookmarks:{label:'Bookmarks',description:'A place for keeping quick references to useful items and returning to them later.'},
 scratchpad:{label:'Scratchpad',description:'A lightweight space for temporary notes, ideas and working thoughts.'},
 live:{label:'Live Workspace',description:'A live interaction area associated with ongoing workspace activity.'},
 tools:{label:'Tools',description:'An entry point for utility tools available within the local application.'},
 editors:{label:'Editors',description:'Editing surfaces for working with text, prompts and other project content.'},
 aquarium:{label:'Aquarium',description:'A visual, exploratory workspace represented in the product navigation.'},
 files:{label:'Files',description:'A file-oriented workspace for browsing and working with project materials in the local application.'},
 sop:{label:'Standard Operating Procedures',description:'A workspace for documenting repeatable procedures and structured operating steps.'},
 'run-queue':{label:'Run Queue',description:'A queue-oriented view of work awaiting or undergoing execution.'},
 issues:{label:'Issues',description:'A place to track issues and work items associated with projects and execution.'},
 runs:{label:'Runs',description:'A history and status area for recorded workflow or task runs.'},
 'agent-tasks':{label:'Agent Tasks',description:'Tasks associated with agent-driven work and task coordination.'},
 workflows:{label:'Workflows',description:'A catalog and workspace for describing multi-step workflows.'},
 batch:{label:'Batch Processing',description:'A workspace for grouping and tracking batch-oriented work.'},
 forum:{label:'Forum',description:'A discussion-oriented space for topics and threaded exchanges.'},
 room:{label:'Room',description:'A shared interaction space represented in the workspace navigation.'},
 channels:{label:'Channels',description:'A channel-based organization for ongoing conversations and activity.'},
 'group-chat':{label:'Group Chat',description:'A group conversation surface for multi-participant discussions.'},
 chat:{label:'Chat',description:'A conversational interface for messages and assistant interactions.'},
 'chat-sessions':{label:'Chat Sessions',description:'A view for organizing and revisiting separate chat sessions.'},
 'session-hub':{label:'Session Hub',description:'A central area for navigating session-oriented work and context.'},
 'synthesis':{label:'Synthesis',description:'A workspace entry for bringing together findings and perspectives into a consolidated view.'},
 'debate-workspace':{label:'Debate Rooms',description:'A navigation area for organizing separate debate spaces and their associated work.'},
 'debate-tournament':{label:'Debate Tournament',description:'A tournament-oriented area for structuring debates as a set of comparative rounds or matchups.'},
 audience:{label:'Audience',description:'An audience-focused view associated with the participants or observers of a debate.'},
 'argument-graph':{label:'Argument Graph',description:'A graph-oriented view for representing relationships between claims and arguments.'},
 'strategy-builder':{label:'Strategy Builder',description:'A workspace for assembling structured strategies for debate and argument exploration.'},
 'debate-analysis':{label:'Debate Analysis',description:'An analysis area for examining debate content, argument structure and discussion outcomes.'},
 'debate-history':{label:'Debate History',description:'A history view for revisiting previously recorded debates.'},
 'debates-manager':{label:'Debates Manager',description:'A management area for organizing debate records and related debate work.'},
 topics:{label:'Debate Topics',description:'A topic-oriented area for organizing subjects used in debate sessions.'},
 'debate-templates':{label:'Debate Templates',description:'A collection area for reusable structures that can serve as starting points for debates.'},
 'debate-quality':{label:'Debate Quality',description:'A quality-focused view for examining the structure and characteristics of debates.'},
 'quality-impact':{label:'Quality Impact',description:'A view focused on the relationship between quality assessments and their reported impact.'},
 experimental:{label:'Experimental Methods',description:'An area for experimental reasoning and evaluation features that are part of the product map.'},
 steelman:{label:'Steelman',description:'A reasoning method focused on formulating the strongest fair version of an opposing position.'},
 'bayesian-judge':{label:'Bayesian Judge',description:'A judgment-oriented tool name associated with Bayesian reasoning and evidence-based evaluation.'},
 'blind-eval':{label:'Blind Evaluation',description:'An evaluation area whose name indicates assessment designed to reduce the influence of identifying context.'},
 credibility:{label:'Credibility',description:'A reasoning area concerned with assessing credibility in claims or information sources.'},
 entanglement:{label:'Entanglement',description:'A reasoning entry for exploring relationships and dependencies between connected ideas.'},
 anchoring:{label:'Anchoring',description:'A reasoning entry associated with the anchoring effect and its influence on judgment.'},
 'belief-mining':{label:'Belief Mining',description:'An exploration area for identifying and examining underlying beliefs in a discussion or position.'},
 'expert-witness':{label:'Expert Witness',description:'An expert-perspective entry for examining a topic through a specialist evidence lens.'},
 rhetoric:{label:'Rhetoric',description:'A reasoning area for examining persuasive language and rhetorical structure.'},
 'bias-profiler':{label:'Bias Profiler',description:'A tool area focused on identifying potential biases in reasoning or argumentation.'},
 'incentive-detector':{label:'Incentive Detector',description:'An analysis entry focused on recognizing incentives that may shape positions or decisions.'},
 'ai-graph-builder':{label:'AI Graph Builder',description:'A graph-authoring workspace for building knowledge graphs from source material, editing nodes and relationships, and reviewing source evidence.'},
 'topic-graph':{label:'Topic Graph',description:'A visual exploration of topic relationships, with multiple graph-oriented views for examining how subjects connect.'},
 'nav-graph':{label:'Navigation Graph',description:'A graph view of the product navigation that makes relationships between navigation sections and destinations easier to inspect.'},
 'universal-graph':{label:'Universal Graph',description:'A combined graph exploration surface that brings project and knowledge structures into a navigable visual view.'},
 junctions:{label:'Knowledge Junctions',description:'A workspace for inspecting connected knowledge points and the relationships that link information across sources.'},
 'knowledge-gap-discovery':{label:'Knowledge Gap Discovery',description:'An analysis workspace for reviewing knowledge coverage, identifying missing areas and examining evidence across a source corpus.'},
 'research-cockpit':{label:'Research Cockpit',description:'A central research workspace that brings together research activity, source coverage and investigation context.'},
 lenses:{label:'Cognitive Lenses',description:'A workspace for selecting and composing interpretive lenses that shape how a task or subject is examined.'},
 exceptions:{label:'Exceptions and Vetoes',description:'A rule-oriented area for defining exception templates and veto conditions that constrain selected application behavior.'},
 'defect-map':{label:'Defect Map',description:'A lightweight issue-mapping area for recording defects by module, class and severity, and tracking their resolution state.'},
};
function humanize(id:string):string{return id.split(/[-_]/g).filter(Boolean).map((part)=>part.charAt(0).toUpperCase()+part.slice(1)).join(' ');}

export function getDemoItemPresentation(item:DemoNavigationItem):DemoItemPresentationInfo {
 if(item.kind==='plugin-placeholder') return {status:'disabled-placeholder',label:'Extension catalog',description:'The extension catalog is listed for orientation only. Runtime plugin discovery, installation and activation are not available here.'};
 if(item.kind==='component-passport') return {status:'curated-read-only',label:'Component Registry',description:'A curated public summary with separate documentation, repository-audit, implementation and menu status fields.'};
 if(item.id==='wiki') return {status:'curated-read-only',label:'Public Wiki',description:'A small public knowledge guide. It is separate from the editable, local application Wiki.'};
 if(item.kind==='generated-technique') return {status:'local-only-info',label:humanize(item.id),description:'A named reasoning technique in the product map. Its operational implementation is not mounted in the public explorer.'};
 const details=CURATED_ITEM_DETAILS[item.id];
 if(details) return {status:'local-only-info',label:details.label,description:details.description};
 return {status:'local-only-info',label:humanize(item.id),description:'This entry maps to a product area in the local application. The public explorer does not mount its operational panel or connect to its runtime.'};
}
export function getCuratedDemoItemIds():string[]{return Object.keys(CURATED_ITEM_DETAILS).sort();}
